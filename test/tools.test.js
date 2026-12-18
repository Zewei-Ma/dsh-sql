import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { Config, resolveConfig } from '../lib/config.js';
import { apply } from '../lib/index.js';
import { validateSql } from '../lib/policy.js';
import { buildTools } from '../lib/tools.js';

const call = () => ({ agent: { id: 'test' }, callId: 'test-call', signal: new AbortController().signal });

test('Config defaults to zero connections and checks names and required fields', () => {
  assert.deepEqual(resolveConfig(Config({})), { byName: new Map(), maxRows: 100, timeoutMs: 8000 });
  assert.throws(() => resolveConfig({ connections: [{ name: 'sample', engine: 'sqlite', file: 'relative.db' }] }), /absolute host path/);
  const remote = { name: 'sample', engine: 'postgresql', host: 'localhost', user: 'reader', database: 'sample', passwordEnv: 'DB_PASSWORD' };
  const cfg = resolveConfig(Config({ connections: [remote] }));
  assert.equal(cfg.byName.get('sample').port, 5432);
  assert.equal(cfg.byName.get('sample').tls, true);
  assert.equal(cfg.byName.get('sample').allowWrite, false);
  assert.throws(() => resolveConfig({ connections: [remote, remote] }), /Duplicate/);
  assert.throws(() => resolveConfig({ connections: [{ ...remote, passwordEnv: 'here is my secret' }] }), /environment variable name/);
});

test('SQL validation allows literals and bind placeholders, not unsafe statement forms', () => {
  assert.equal(validateSql("select 'it''s; fine', $1;", 'read', 'postgresql').sql, "select 'it''s; fine', $1");
  assert.equal(validateSql('UPDATE "items" SET label = ?;','write','sqlite').operation, 'UPDATE');
  for (const sql of [
    'SELECT 1; SELECT 2', 'WITH rows AS (SELECT 1) SELECT * FROM rows', 'SELECT 1 /* comment */',
    'SELECT "load_extension"(?)', 'SELECT pg_read_file($1)', 'SELECT 1 INTO result',
    'SELECT * FROM items FOR UPDATE', "SELECT E'bad'", 'SELECT $name$SELECT 1$name$', 'SELECT @user',
  ]) assert.throws(() => validateSql(sql, 'read', 'postgresql'), undefined, sql);
  for (const sql of ['DROP TABLE items', 'SELECT 1', 'DELETE FROM items; DELETE FROM products', 'UPDATE items SET item = 1 -- comment', 'DELETE FROM items RETURNING id']) {
    assert.throws(() => validateSql(sql, 'write', 'sqlite'), undefined, sql);
  }
});

test('write approval fails closed before the driver is opened', async () => {
  let attempted = 0;
  let approvals = 0;
  let decision = 'rejected';
  const controller = new AbortController();
  const ctxTools = buildTools({
    config: { timeoutMs: 1000, maxRows: 10, byName: new Map([['reader', { name: 'reader', engine: 'sqlite', allowWrite: false }], ['writer', { name: 'writer', engine: 'sqlite', allowWrite: true }]]) },
    signal: controller.signal,
    getApproval: () => ({ request: async (request) => {
      approvals++;
      assert.equal(request.toolName, 'maze_sql_exec');
      assert.match(request.displayReason.zh, /writer/);
      assert.doesNotMatch(request.reason, /sensitive-value/);
      return decision;
    } }),
    createDriver: async () => ({ close() {}, exec: async () => { attempted++; return { changes: 1 }; } }),
  });
  const write = ctxTools.find(tool => tool.name === 'maze_sql_exec');
  const args = { connection: 'writer', sql: 'UPDATE items SET label = ?', params: ['sensitive-value'] };
  await assert.rejects(write.execute({ ...args, connection: 'reader' }, call()), /read-only/);
  await assert.rejects(write.execute({ ...args, sql: 'DROP TABLE items' }, call()), /only/);
  await assert.rejects(write.execute(args, { ...call(), agent: undefined }), /unavailable/);
  for (const denied of ['cancelled', 'rejected', 'unavailable']) {
    decision = denied;
    await assert.rejects(write.execute(args, call()), /not approved/);
  }
  assert.equal(attempted, 0);
  assert.equal(approvals, 3);
  decision = 'allowed-once';
  assert.deepEqual(await write.execute(args, call()), { connection: 'writer', changes: 1 });
  controller.abort();
  await assert.rejects(write.execute(args, call()), /abort/i);
  assert.equal(attempted, 1);
  assert.equal(approvals, 4);
});

test('host entry registers, exercises and cleans up SQLite tools', async () => {
  const dir = await mkdtemp(path.join(process.cwd(), '.maze-sql-test-'));
  const file = path.join(dir, 'data.sqlite');
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE items(id INTEGER PRIMARY KEY, label TEXT); INSERT INTO items VALUES (1, 'one'), (2, 'two');");
  db.close();
  const tools = new Map();
  let dispose;
  try {
    apply({
      effect(setup) { dispose = setup(); },
      tools: { register(tool) { tools.set(tool.name, tool); return () => tools.delete(tool.name); } },
      get: () => undefined,
    }, Config({ connections: [{ name: 'inventory', engine: 'sqlite', file }], timeoutMs: 5000 }));
    const dbCall = (tool, args) => tools.get(`maze_sql_${tool}`).execute({ connection: 'inventory', ...args }, call());
    assert.equal(tools.size, 6);
    assert.deepEqual(await dbCall('list'), { connections: [{ name: 'inventory', engine: 'sqlite', allowWrite: false }] });
    assert.equal((await dbCall('health')).reachable, true);
    assert.deepEqual((await dbCall('schema')).rows, [['items', 'table']]);
    assert.deepEqual((await dbCall('schema', { table: 'items' })).rows.map(row => row[0]), ['id', 'label']);
    assert.equal(Number((await dbCall('stats', { table: 'items' })).rows[0][0]), 2);
    const result = await dbCall('query', { sql: 'SELECT label AS item, id AS item FROM items WHERE id > ? ORDER BY id', params: [0], limit: 1 });
    assert.deepEqual(result.columns, ['item', 'item']);
    assert.equal(result.rows[0][0], 'one');
    assert.equal(result.truncated, true);
  } finally {
    dispose?.();
    await rm(dir, { recursive: true, force: true });
  }
  assert.equal(tools.size, 0);
});
