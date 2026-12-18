import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { resolveConfig } from '../lib/config.js';
import { createConfigUiRoute } from '../lib/config-ui.js';
import { createCredentialDriver, discardPassword, newPasswordCredential, readPassword, savePassword } from '../lib/credentials.js';
import { apply } from '../lib/index.js';

const pg = { name: 'orders', engine: 'postgresql', host: 'localhost', user: 'reader', database: 'orders', passwordEnv: 'ORDERS_PASSWORD' };
const sqlite = { name: 'local', engine: 'sqlite', file: path.resolve('private.sqlite') };
const secret = 'first " secret ≠ 密码';

function memoryCredentials({ failDelete = false, failRead = false } = {}) {
  const records = new Map();
  return {
    records,
    async modifyRecord(key, mutate) {
      const next = await mutate(records.get(key));
      if (next === undefined) return records.get(key);
      records.set(key, next);
      return next;
    },
    async readRecord(key) {
      if (failRead) throw new Error('diagnostic with private-record-value');
      return records.get(key);
    },
    async deleteRecord(key) {
      if (failDelete) throw new Error('diagnostic with private-delete-failure');
      records.delete(key);
    },
  };
}

function hostFor(initial, { credentials = memoryCredentials(), error, ids, drivers = [] } = {}) {
  let current = initial;
  const entry = {};
  let writes = 0;
  let nextId = 0;
  const editor = {
    async edit(target, change) {
      assert.equal(target, entry);
      writes++;
      const next = change(current);
      if (error) throw error;
      current = next;
    },
  };
  const route = createConfigUiRoute({
    entry, config: resolveConfig(initial), getEditor: () => editor, getCredentials: () => credentials,
    newCredentialId: () => ids?.[nextId++] ?? newPasswordCredential(),
    createDriver: async (connection, options) => {
      drivers.push({ connection, options });
      return { async query() { return { columns: ['ok'], rows: [[1]], truncated: false }; }, async close() {} };
    },
  });
  return {
    route, writes: () => writes, current: () => current, credentials,
    async call(body) {
      const response = await route.fetch(new Request('http://dsh.local/api/mazewei-sql.config', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-maze-sql-config': '1' }, body: JSON.stringify(body),
      }));
      assert.equal(response.headers.get('cache-control'), 'no-store');
      return { status: response.status, body: await response.json() };
    },
  };
}

test('password records use opaque plugin-owned identifiers and round-trip without masking or duplication', async () => {
  const credentials = memoryCredentials();
  const id = newPasswordCredential();
  assert.match(id, /^db-[0-9a-f-]{36}$/);
  assert.equal(await savePassword(() => credentials, secret, id), id);
  assert.deepEqual(credentials.records.get(`mazewei-sql/${id}`), { kind: 'api-key', key: secret });
  assert.equal(await readPassword(() => credentials, id), secret);
  assert.throws(() => resolveConfig({ connections: [{ ...pg, passwordCredential: '../other' }] }), /passwordCredential/);
  assert.equal(resolveConfig({ connections: [{ ...pg, passwordCredential: id }] }).byName.get('orders').passwordCredential, id);
  await assert.rejects(savePassword(() => credentials, 'different', id), /already exists/);
  assert.equal(await readPassword(() => credentials, id), secret);
  await discardPassword(() => credentials, id);
  await discardPassword(() => credentials, id);
  assert.equal(credentials.records.size, 0);
});

test('saved passwords are create-only, stored separately, never returned, replaced by fresh records, and removed with their connection', async () => {
  const ids = ['db-00000000-0000-4000-8000-000000000001', 'db-00000000-0000-4000-8000-000000000002'];
  const host = hostFor({ maxRows: 25, preserved: true, connections: [] }, { ids });
  const created = await host.call({ action: 'create', connection: pg, password: secret });
  assert.equal(created.status, 200);
  assert.deepEqual(created.body.connections[0], { ...pg, allowWrite: false, tls: true, port: 5432, hasPassword: true });
  assert.doesNotMatch(JSON.stringify(created), /first|secret|passwordCredential|db-000|密码/);
  assert.deepEqual([...host.credentials.records.keys()], [`mazewei-sql/${ids[0]}`]);
  assert.deepEqual(host.current().connections[0], { ...pg, passwordCredential: ids[0] });
  assert.equal(host.current().maxRows, 25);
  assert.equal(host.current().preserved, true);

  const listed = await host.call({ action: 'list' });
  assert.doesNotMatch(JSON.stringify(listed), /first|db-000|passwordCredential/);
  assert.equal(listed.body.connections[0].hasPassword, true);

  const renamed = await host.call({ action: 'update', name: 'orders', connection: { ...pg, name: '订单' } });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.connections[0].name, '订单');
  assert.deepEqual(host.current().connections[0], { ...pg, name: '订单', passwordCredential: ids[0] });
  assert.equal(host.credentials.records.get(`mazewei-sql/${ids[0]}`).key, secret);

  const replaced = await host.call({ action: 'update', name: '订单', connection: { ...pg, name: '订单' }, password: 'second secret' });
  assert.equal(replaced.status, 200);
  assert.equal(replaced.body.connections[0].hasPassword, true);
  assert.deepEqual([...host.credentials.records.keys()], [`mazewei-sql/${ids[1]}`]);
  assert.equal(await readPassword(() => host.credentials, ids[1]), 'second secret');
  assert.deepEqual(host.current().connections[0], { ...pg, name: '订单', passwordCredential: ids[1] });

  const kept = await host.call({ action: 'update', name: '订单', connection: { ...pg, name: '订单', allowWrite: true } });
  assert.equal(kept.status, 200);
  assert.deepEqual(host.current().connections[0], { ...pg, name: '订单', allowWrite: true, passwordCredential: ids[1] });

  const cleared = await host.call({ action: 'update', name: '订单', connection: { ...pg, name: '订单' }, clearPassword: true });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.connections[0].hasPassword, undefined);
  assert.equal(host.credentials.records.size, 0);
  assert.deepEqual(host.current().connections[0], { ...pg, name: '订单' });

  assert.equal((await host.call({ action: 'update', name: '订单', connection: pg, password: 'third' })).status, 200);
  assert.equal((await host.call({ action: 'remove', name: 'orders' })).status, 200);
  assert.equal(host.credentials.records.size, 0);
  assert.deepEqual(host.current().connections, []);
});

test('switching to SQLite retires the saved password; rejected writes leave the prior credential intact', async () => {
  const ids = ['db-00000000-0000-4000-8000-000000000003', 'db-00000000-0000-4000-8000-000000000004'];
  const host = hostFor({ connections: [] }, { ids });
  assert.equal((await host.call({ action: 'create', connection: pg, password: secret })).status, 200);
  const switched = await host.call({ action: 'update', name: 'orders', connection: sqlite });
  assert.equal(switched.status, 200);
  assert.deepEqual(switched.body.connections[0], { ...sqlite, allowWrite: false });
  assert.equal(host.credentials.records.size, 0);
  assert.equal(host.current().connections[0].passwordCredential, undefined);

  assert.equal((await host.call({ action: 'update', name: 'local', connection: { ...pg, name: 'local' }, password: 'new' })).status, 200);
  assert.equal(host.credentials.records.size, 1);
  for (const invalid of [
    { action: 'update', name: 'local', connection: { ...pg, name: 'local' }, password: 'discard-me', clearPassword: true },
    { action: 'update', name: 'local', connection: { ...pg, name: 'local', password: 'discard-me' } },
    { action: 'update', name: 'local', connection: { ...pg, name: 'local' }, password: '' },
    { action: 'update', name: 'local', connection: { ...pg, name: 'local' }, password: 'x'.repeat(4097) },
    { action: 'create', connection: sqlite, clearPassword: true },
    { action: 'update', name: 'local', connection: sqlite, clearPassword: true },
    { action: 'update', name: 'missing', connection: pg, password: 'discard-me' },
  ]) {
    const rejected = await host.call(invalid);
    assert.ok([400, 404].includes(rejected.status));
    assert.doesNotMatch(JSON.stringify(rejected), /discard-me|first|secret/);
  }
  assert.equal(host.credentials.records.size, 1);
  assert.equal(host.current().connections[0].passwordCredential, ids[1]);
});

test('unavailable storage, failed config edits, and failed old-secret cleanup expose no secret in responses', async () => {
  const noStorage = hostFor({ connections: [] });
  noStorage.credentials.deleteRecord = undefined;
  const failed = await noStorage.call({ action: 'create', connection: pg, password: secret });
  assert.equal(failed.status, 503);
  assert.equal(failed.body.code, 'credential-unavailable');
  assert.doesNotMatch(JSON.stringify(failed), /first|secret/);

  const credentials = memoryCredentials();
  const ids = ['db-00000000-0000-4000-8000-000000000005', 'db-00000000-0000-4000-8000-000000000006'];
  const denied = hostFor({ connections: [] }, { credentials, ids, error: new Error(`denied ${secret}`) });
  const failedEdit = await denied.call({ action: 'create', connection: pg, password: secret });
  assert.equal(failedEdit.status, 500);
  assert.equal(failedEdit.body.code, 'save-failed');
  assert.doesNotMatch(JSON.stringify(failedEdit), /first|secret|denied/);
  assert.equal(credentials.records.size, 0);
  assert.deepEqual(denied.current(), { connections: [] });

  const old = memoryCredentials();
  const replacement = hostFor({ connections: [] }, { credentials: old, ids });
  assert.equal((await replacement.call({ action: 'create', connection: pg, password: secret })).status, 200);
  old.deleteRecord = async () => { throw new Error('old password could not be deleted'); };
  const cleanup = await replacement.call({ action: 'update', name: 'orders', connection: pg, password: 'second' });
  assert.equal(cleanup.status, 200);
  assert.equal(cleanup.body.cleanupPending, true);
  assert.equal(cleanup.body.connections[0].hasPassword, true);
  assert.doesNotMatch(JSON.stringify(cleanup), /first|second|old password/);
  assert.equal(old.records.size, 2);
});

test('connection tests use the saved record only for an existing connection and never store draft passwords', async () => {
  const credentials = memoryCredentials();
  const ids = ['db-00000000-0000-4000-8000-000000000007'];
  const drivers = [];
  const host = hostFor({ connections: [] }, { credentials, ids, drivers });
  assert.equal((await host.call({ action: 'create', connection: pg, password: secret })).status, 200);
  drivers.length = 0;
  const saved = await host.call({ action: 'test', original: 'orders', connection: { ...pg, name: '' } });
  assert.deepEqual(saved, { status: 200, body: { ok: true } });
  assert.equal(drivers[0].options.password, secret);
  assert.equal(drivers[0].connection.allowWrite, false);

  const draft = await host.call({ action: 'test', original: 'orders', connection: pg, password: 'draft-secret' });
  assert.deepEqual(draft, { status: 200, body: { ok: true } });
  assert.equal(drivers[1].options.password, 'draft-secret');
  assert.equal(credentials.records.size, 1);
  assert.equal(credentials.records.get(`mazewei-sql/${ids[0]}`).key, secret);

  const cleared = await host.call({ action: 'test', original: 'orders', connection: pg, clearPassword: true });
  assert.deepEqual(cleared, { status: 200, body: { ok: true } });
  const previousEnv = process.env.ORDERS_PASSWORD;
  process.env.ORDERS_PASSWORD = 'environment-fallback';
  try {
    assert.deepEqual(await host.call({ action: 'test', original: 'orders', connection: pg, clearPassword: true }), { status: 200, body: { ok: true } });
    assert.equal(drivers[3].options.password, undefined);
  } finally {
    if (previousEnv === undefined) delete process.env.ORDERS_PASSWORD;
    else process.env.ORDERS_PASSWORD = previousEnv;
  }
  assert.deepEqual(await host.call({ action: 'test', original: 'missing', connection: pg }), { status: 200, body: { ok: false, code: 'missing' } });
  credentials.readRecord = async () => { throw new Error(`private ${secret}`); };
  const unavailable = await host.call({ action: 'test', original: 'orders', connection: pg });
  assert.deepEqual(unavailable, { status: 200, body: { ok: false, code: 'credential-unavailable' } });
  assert.doesNotMatch(JSON.stringify(unavailable), /private|first|secret/);
  assert.equal(host.credentials.records.size, 1);
});

test('the driver wrapper resolves only a connection pointer and Host registers no extra tool or secret', async () => {
  const credentials = memoryCredentials();
  const id = await savePassword(() => credentials, secret);
  const calls = [];
  const open = createCredentialDriver({ getCredentials: () => credentials, createDriver: async (connection, options) => { calls.push({ connection, options }); return {}; } });
  await open({ engine: 'postgresql', passwordCredential: id }, { timeoutMs: 2000 });
  assert.equal(calls[0].options.password, secret);
  await open({ engine: 'postgresql', passwordEnv: 'X' }, { timeoutMs: 2000 });
  assert.equal(calls[1].options.password, undefined);
  credentials.records.clear();
  await assert.rejects(open({ engine: 'postgresql', passwordCredential: id }, { timeoutMs: 2000 }), { code: 'SQL_PASSWORD_CREDENTIAL_UNAVAILABLE' });
  await assert.rejects(createCredentialDriver({ getCredentials: () => undefined, createDriver: async () => ({}) })({ passwordCredential: id }, {}), { code: 'SQL_PASSWORD_CREDENTIAL_UNAVAILABLE' });

  const tools = [];
  const routes = [];
  const host = {
    connection: { fetch: { register: route => routes.push(route) } },
    tools: { register: tool => { tools.push(tool); return () => {}; } },
  };
  const context = {
    fiber: { entry: { options: { id: 'mazewei-sql' } } },
    inject(keys, register) { assert.deepEqual(keys, ['connection']); register(host); },
    effect(setup) { setup(); },
    tools: host.tools,
    get(key) { return key === 'credentials' ? credentials : undefined; },
  };
  apply(context, { connections: [{ ...pg, passwordCredential: id }] });
  assert.equal(routes.length, 1);
  assert.deepEqual(tools.map(tool => tool.name), ['maze_sql_list', 'maze_sql_health', 'maze_sql_schema', 'maze_sql_stats', 'maze_sql_query', 'maze_sql_exec']);
  assert.doesNotMatch(JSON.stringify(tools.map(tool => [tool.name, tool.description, tool.parameters, tool.presentCall])), /first|secret|passwordCredential|db-000/);
  assert.deepEqual(await tools[0].execute({}, { agent: { id: 'test' } }), { connections: [{ name: 'orders', engine: 'postgresql', allowWrite: false }] });
});
