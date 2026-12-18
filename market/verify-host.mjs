// Run with the packed bundle and pinned DSH verification packages staged as
// described in RELEASE.md. No profile, provider, browser or network DB is used.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';

const staging = new URL('../.verify-dsh-rc3/', import.meta.url);
const resolve = createRequire(new URL('package.json', staging)).resolve;
const load = name => import(pathToFileURL(resolve(name)).href);
const [{ Context }, { ToolsService }, registry, plugin] = await Promise.all([
  load('@deepseek-ai/cordis'), load('@deepseek-ai/dsh-tools'),
  load('@deepseek-ai/dsh-tool-registry-native'), load('@mazewei7956/dsh-sql'),
]);

const packageRoot = new URL('../', pathToFileURL(resolve('@mazewei7956/dsh-sql')));
const manifest = JSON.parse(await readFile(new URL('package.json', packageRoot), 'utf8'));
const patch = await readFile(new URL(manifest.dsh.bundle.patch, packageRoot), 'utf8');
assert.ok(patch.includes(`id: mazewei-sql\n      name: '${manifest.name}'`), 'bundle patch selects the packaged plugin identity');
const icon = await readFile(resolve('@mazewei7956/dsh-sql/icon'), 'utf8');
assert.match(icon, /<svg\b[^>]*viewBox="0 0 36 36"/);
for (const locale of ['en', 'zh']) {
  const { meta } = JSON.parse(await readFile(resolve(`@mazewei7956/dsh-sql/locale/${locale}.json`), 'utf8'));
  assert.ok(meta.title && meta.description && meta.detail);
  assert.match(await readFile(new URL(meta.detail, packageRoot), 'utf8'), /^# /);
}

const dir = await mkdtemp(fileURLToPath(new URL('maze-smoke-', staging)));
const file = path.join(dir, 'fixture.sqlite');
const db = new DatabaseSync(file);
db.exec("CREATE TABLE items (name TEXT); INSERT INTO items VALUES ('fixture');");
db.close();

const ctx = new Context();
const fibers = [];
try {
  // Stub only the prompt dependency: Cordis and both DSH tool layers are real.
  ctx.provide('systemPrompt', { tools() {} });
  fibers.push(await ctx.plugin(ToolsService));
  fibers.push(await ctx.plugin(registry));
  fibers.push(await ctx.plugin(plugin, { connections: [{ name: 'sample', engine: 'sqlite', file, allowWrite: true }] }));
  assert.equal(ctx.tools.getAll().filter(tool => tool.name.startsWith('maze_sql_')).length, 6);

  let sequence = 0;
  async function dispatch(name, args) {
    const { results } = await ctx.tools.execute({
      signal: AbortSignal.timeout(10000),
      calls: [{ type: 'tool-call', id: `smoke-${++sequence}`, name: `maze_sql_${name}`, arguments: JSON.stringify(args) }],
    });
    return results[0].result;
  }
  const result = await dispatch('query', { connection: 'sample', sql: 'SELECT name FROM items WHERE name = ?', params: ['fixture'] });
  assert.equal(result.isError, false, JSON.stringify(result));
  assert.deepEqual(result.value, { columns: ['name'], rows: [['fixture']], returnedRows: 1, truncated: false });
  const write = await dispatch('exec', { connection: 'sample', sql: 'DELETE FROM items' });
  assert.equal(write.isError, true);
  assert.match(JSON.stringify(write), /approval is unavailable/);
  const sqlite = new DatabaseSync(file, { readOnly: true });
  try { assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM items').get().n, 1); }
  finally { sqlite.close(); }
  await fibers.pop().dispose();
  assert.equal(ctx.tools.getAll().length, 0);
  console.log(`DSH 0.3.0-rc.3 host smoke passed for packed ${manifest.name}@${manifest.version}.`);
} finally {
  for (const fiber of fibers.reverse()) await fiber.dispose();
  await rm(dir, { recursive: true, force: true });
}
