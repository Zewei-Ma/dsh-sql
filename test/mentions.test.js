import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { resolveConfig } from '../lib/config.js';
import { createConfigUiRoute } from '../lib/config-ui.js';

const artifact = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const records = [
  { name: 'Inventory', engine: 'sqlite', file: path.resolve('private.sqlite') },
  { name: 'Reporting', engine: 'postgresql', host: 'private-host', user: 'private-user', database: 'private-db', passwordEnv: 'PRIVATE_PASSWORD' },
  { name: '本地MySQL数据库', engine: 'mysql', host: 'private-host', user: 'private-user', database: 'private-db' },
];

function mount(fetch, language = 'zh', available = true) {
  const slots = [];
  const dictionaries = {};
  const sources = new Map();
  const cleanups = [];
  const effect = (fn) => { cleanups.push(fn()); };
  const registry = { registerSource(source) {
    sources.set(source.name, source);
    return () => sources.delete(source.name);
  } };
  runInNewContext(artifact, { fetch, window: { __ModuleLoader__: { load({ id, factory }) {
    assert.equal(id, manifest.name);
    factory(() => ({})).apply({
      locale: { register: (_ns, id, dictionary) => { dictionaries[id] = dictionary; }, bind: () => key => dictionaries[language][key] },
      sidebarRightTabs: { register: () => () => {} },
      slots: { inject: slot => { slots.push(slot); return () => {}; } },
      effect,
      inject(keys, setup) {
        assert.deepEqual(Array.from(keys), ['inputTriggers']);
        if (available) setup({ effect, get: key => key === 'inputTriggers' ? registry : undefined });
      },
    });
  } } } });
  return { slots, sources, dispose: () => cleanups.reverse().forEach(cleanup => cleanup?.()) };
}

const plain = value => JSON.parse(JSON.stringify(value));
const search = (source, query, options = {}) => source.candidates({ sessionId: 'test' }, { query, signal: new AbortController().signal, ...options });

test('database mention source is registered ahead of built-in @ sources', () => {
  const client = mount(() => assert.fail('unexpected request'));
  try {
    const connection = [...client.sources.values()][0];
    assert.equal(connection.order, -1000);
    // DSH sorts @ sources from lowest to highest numeric order; sources without an order default to 0.
    const roster = [{ name: 'file' }, { name: 'plugin', order: 1 }, { name: 'skill' }, connection];
    const sorted = roster.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    assert.equal(sorted[0], connection);
  } finally {
    client.dispose();
  }
});

test('native @ source uses configured aliases, including case, and emits a matching clipboard and prompt reference', async () => {
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-input-trigger'));
  const route = createConfigUiRoute({ config: resolveConfig({ connections: records }) });
  const client = mount((url, options) => {
    assert.equal(url, 'api/mazewei-sql.config');
    assert.equal(options.credentials, 'same-origin');
    assert.deepEqual(JSON.parse(options.body), { action: 'mentions' });
    return route.fetch(new Request(`http://dsh.local/${url}`, options));
  });
  const source = [...client.sources.values()][0];
  assert.equal(source.trigger, '@');
  assert.deepEqual(Array.from(await search(source, ''), item => item.name), ['Inventory', 'Reporting', '本地MySQL数据库']);
  const [candidate] = await search(source, 'DB:vent');
  assert.deepEqual(plain(candidate), { name: 'Inventory', value: 'Inventory', description: 'SQLite', section: '数据库管理' });
  const { insert } = source.onPick({ candidate, action: 'pick' });
  assert.deepEqual(plain(insert), { source: source.name, ref: 'Inventory', label: 'db:Inventory', clipboardText: '@db:Inventory' });
  assert.equal(await source.codec.serialize(insert.ref, new AbortController().signal), insert.clipboardText);
  assert.equal(source.codec.clipboardText(insert.ref), insert.clipboardText);
  assert.equal(source.onPick({ candidate, action: 'drill' }), undefined);
  assert.equal(source.onPick({ candidate: { value: 'wrong\nvalue' }, action: 'pick' }), undefined);
  await assert.rejects(source.codec.serialize('wrong\nvalue', new AbortController().signal), /Invalid Maze SQL connection reference/);
  await assert.rejects(source.codec.serialize(insert.ref, AbortSignal.abort()), { name: 'AbortError' });
  client.dispose();
  assert.equal(client.sources.size, 0);
});

test('Chinese aliases survive filtering, picking and prompt serialization unchanged', async () => {
  const route = createConfigUiRoute({ config: resolveConfig({ connections: records }) });
  const client = mount((url, options) => route.fetch(new Request(`http://dsh.local/${url}`, options)));
  const source = [...client.sources.values()][0];
  for (const query of ['本地', 'DB:mysql', '本地mysql数据库']) {
    const items = await search(source, query);
    assert.deepEqual(Array.from(items, item => item.name), ['本地MySQL数据库'], query);
  }
  assert.equal((await search(source, '本地.数据库')).length, 0);
  const [candidate] = await search(source, '本地');
  assert.equal(candidate.description, 'MySQL');
  const { insert } = source.onPick({ candidate, action: 'pick' });
  assert.equal(insert.ref, '本地MySQL数据库');
  assert.equal(insert.label, 'db:本地MySQL数据库');
  assert.equal(insert.clipboardText, '@db:本地MySQL数据库');
  assert.equal(await source.codec.serialize(insert.ref, new AbortController().signal), '@db:本地MySQL数据库');
  assert.equal(source.codec.clipboardText(insert.ref), '@db:本地MySQL数据库');
});

test('quoted and drilled file mentions are untouched; cancelled and denied requests return no database rows', async () => {
  const controller = new AbortController();
  let calls = 0;
  const client = mount(async (_url, { signal }) => {
    calls++;
    if (signal === controller.signal) {
      controller.abort();
      return Response.json({ connections: [{ name: 'Inventory', engine: 'sqlite' }] });
    }
    return new Response(null, { status: 403 });
  }, 'en');
  const source = [...client.sources.values()][0];
  for (const [query, options] of [['Inventory', { quoted: true }], ['Inventory', { drilled: true }], ['path/to', {}], ['', { signal: AbortSignal.abort() }]]) {
    assert.equal((await search(source, query, options)).length, 0);
  }
  assert.equal(calls, 0);
  assert.equal((await search(source, '', { signal: controller.signal })).length, 0);
  assert.equal((await search(source, '')).length, 0);
  assert.equal(calls, 2);
  const withoutRegistry = mount(() => assert.fail('unexpected request'), 'en', false);
  assert.equal(withoutRegistry.sources.size, 0);
  assert.deepEqual(withoutRegistry.slots, ['sidebar.panellist', 'main', 'plugins.row.config', 'sidebar.right.pane.tab']);
});
