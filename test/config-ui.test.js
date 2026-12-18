import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { resolveConfig } from '../lib/config.js';
import { createConfigUiRoute } from '../lib/config-ui.js';
import { apply } from '../lib/index.js';

const sqlite = { name: 'inventory', engine: 'sqlite', file: path.resolve('warehouse.sqlite') };
const postgres = { name: 'reporting', engine: 'postgresql', host: 'localhost', user: 'reader', database: 'inventory', passwordEnv: 'DB_PASSWORD' };

function start(initial = {}, options = {}) {
  let current = initial;
  let attempts = 0;
  const entry = {};
  const editor = {
    async edit(targetEntry, change) {
      assert.strictEqual(targetEntry, entry);
      attempts++;
      const next = change(current);
      if (options.error) throw options.error;
      current = next;
    },
  };
  const route = createConfigUiRoute({
    entry, config: resolveConfig(initial), getEditor: () => options.unavailable ? undefined : editor,
    createDriver: options.createDriver,
  });
  return { route, request: (operation, options) => request(route, operation, options), getCurrent: () => current, attempts: () => attempts };
}

async function request(route, operation, { headers = { 'content-type': 'application/json', 'x-maze-sql-config': '1' }, raw, signal } = {}) {
  const response = await route.fetch(new Request(`http://dsh.local${route.path}`, {
    method: 'POST', headers, body: raw ?? JSON.stringify(operation), signal,
  }));
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return { status: response.status, body: await response.json() };
}

test('Host apply registers the exact route only for the bundle row without adding an agent configuration tool', () => {
  const routes = [];
  const tools = [];
  const host = { connection: { fetch: { register: (route) => { routes.push(route); } } }, get: () => undefined };
  const context = {
    inject(keys, register) { assert.deepEqual(keys, ['connection']); register(host); },
    effect(setup) { setup(); },
    tools: { register(tool) { tools.push(tool.name); return () => {}; } },
    get: () => undefined,
  };
  apply({ ...context, fiber: { entry: { options: { id: 'mazewei-sql' } } } }, {});
  assert.equal(routes.length, 1);
  assert.equal(routes[0].path, '/api/mazewei-sql.config');
  assert.deepEqual(routes[0].methods, ['POST']);
  assert.equal(routes[0].requestBody, 'streaming');
  assert.deepEqual(tools, ['maze_sql_list', 'maze_sql_health', 'maze_sql_schema', 'maze_sql_stats', 'maze_sql_query', 'maze_sql_exec']);
  apply({ ...context, fiber: { entry: { options: { id: 'another-row' } } } }, {});
  assert.equal(routes.length, 1);
});

test('lists only resolved connection fields and never reads the credential environment', async () => {
  const testEnv = 'MAZE_TEST_CONFIG_UI_PASSWORD';
  const oldValue = process.env[testEnv];
  process.env[testEnv] = 'password-in-environment';
  try {
    const host = start({ maxRows: 10, connections: [{ ...postgres, passwordEnv: testEnv, password: 'legacy-password', unknown: 'legacy-field' }] });
    assert.deepEqual(await host.request({ action: 'list' }), {
      status: 200, body: { connections: [{ ...postgres, passwordEnv: testEnv, allowWrite: false, tls: true, port: 5432 }] },
    });
    assert.equal(host.attempts(), 0);
  } finally {
    if (oldValue === undefined) delete process.env[testEnv];
    else process.env[testEnv] = oldValue;
  }
});

test('mention catalog returns only aliases and engines, without editing profile settings', async () => {
  const host = start({ connections: [sqlite, { ...postgres, allowWrite: true }] }, { unavailable: true });
  assert.deepEqual(await host.request({ action: 'mentions' }), { status: 200, body: {
    connections: [{ name: 'inventory', engine: 'sqlite' }, { name: 'reporting', engine: 'postgresql' }],
  } });
  assert.equal((await host.request({ action: 'mentions', name: 'reporting' })).status, 400);
  assert.equal((await host.request({ action: 'mentions' }, { headers: { 'content-type': 'application/json' } })).status, 403);
  assert.equal(host.attempts(), 0);
});

test('creates, renames and removes Chinese connection aliases without losing unrelated settings', async () => {
  const host = start({ maxRows: 25, connections: [] });
  const local = { ...sqlite, name: '本地MySQL数据库' };
  const created = await host.request({ action: 'create', connection: local });
  assert.equal(created.status, 200);
  assert.equal(created.body.connections[0].name, local.name);
  assert.equal(host.getCurrent().maxRows, 25);

  const duplicate = await host.request({ action: 'create', connection: local });
  assert.equal(duplicate.status, 409);
  assert.equal(host.getCurrent().connections.length, 1);

  const renamed = { ...postgres, name: '订单查询' };
  const updated = await host.request({ action: 'update', name: local.name, connection: renamed });
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.body.connections.map(item => item.name), [renamed.name]);
  assert.deepEqual(await start(host.getCurrent()).request({ action: 'mentions' }), {
    status: 200, body: { connections: [{ name: renamed.name, engine: renamed.engine }] },
  });

  const removed = await host.request({ action: 'remove', name: renamed.name });
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.body.connections, []);
  assert.deepEqual(host.getCurrent(), { maxRows: 25, connections: [] });
});

test('creates, edits including rename and engine switch, and removes only the selected connection', async () => {
  const host = start({ maxRows: 25, timeoutMs: 4050, preserved: { setting: true }, connections: [sqlite] });
  const create = await host.request({ action: 'create', connection: postgres });
  assert.deepEqual(create, { status: 200, body: { connections: [{ ...sqlite, allowWrite: false }, { ...postgres, allowWrite: false, tls: true, port: 5432 }] } });
  assert.deepEqual(host.getCurrent().connections, [sqlite, postgres]);

  const replacement = { ...sqlite, name: 'archived', allowWrite: true };
  const update = await host.request({ action: 'update', name: 'reporting', connection: replacement });
  assert.deepEqual(update, { status: 200, body: { connections: [{ ...sqlite, allowWrite: false }, replacement] } });
  assert.deepEqual(host.getCurrent().connections, [sqlite, replacement]);

  const remove = await host.request({ action: 'remove', name: 'inventory' });
  assert.deepEqual(remove, { status: 200, body: { connections: [replacement] } });
  assert.deepEqual(host.getCurrent(), { maxRows: 25, timeoutMs: 4050, preserved: { setting: true }, connections: [replacement] });
});

test('rejects secret and unknown fields, malformed requests and invalid settings before writing', async () => {
  const host = start();
  for (const input of [
    { action: 'create', connection: { ...postgres, password: 'not-for-the-wire' } },
    { action: 'create', connection: { ...postgres, passwordEnv: 'not a variable name' } },
    { action: 'create', connection: { ...postgres, port: 65536 } },
    { action: 'create', connection: { ...sqlite, file: './relative.db' } },
    { action: 'create', connection: { ...sqlite, allowWrite: 'true' } },
    { action: 'create', connection: { ...sqlite, tls: true } },
    { action: 'remove', name: '../profile' },
    { action: 'list', row: 'another-plugin' },
    { action: ['list'] },
    { action: 'toString' },
    null,
  ]) {
    const result = await host.request(input);
    assert.equal(result.status, 400, JSON.stringify(input));
    assert.doesNotMatch(JSON.stringify(result.body), /not-for-the-wire|not a variable name/);
  }
  assert.equal((await host.request(null, { raw: '{invalid' })).status, 400);
  assert.equal((await host.request({ action: 'list' }, { headers: { 'content-type': 'application/json' } })).status, 403);
  assert.equal((await host.request({ action: 'list' }, { headers: { 'content-type': 'text/plain', 'x-maze-sql-config': '1' } })).status, 415);
  assert.equal((await host.request(null, { raw: ' '.repeat(64 * 1024 + 1) })).status, 413);
  assert.equal(host.attempts(), 0);
});

test('rejects conflicts and connection limits without committing', async () => {
  const initial = { connections: [sqlite, postgres] };
  const host = start(initial);
  assert.equal((await host.request({ action: 'create', connection: postgres })).status, 409);
  assert.equal((await host.request({ action: 'update', name: 'reporting', connection: sqlite })).status, 409);
  assert.equal((await host.request({ action: 'remove', name: 'missing' })).status, 404);
  assert.equal((await host.request({ action: 'update', name: 'missing', connection: sqlite })).status, 404);
  assert.strictEqual(host.getCurrent(), initial);

  const atLimit = { connections: Array.from({ length: 40 }, (_, i) => ({ ...sqlite, name: `alias_${i}` })) };
  const full = start(atLimit);
  assert.equal((await full.request({ action: 'create', connection: postgres })).status, 400);
  assert.strictEqual(full.getCurrent(), atLimit);
});

test('reports profile editor unavailability and masks persistence diagnostics', async () => {
  const denied = start({}, { error: new Error('profile contained sensitive-data') });
  const result = await denied.request({ action: 'create', connection: sqlite });
  assert.equal(result.status, 500);
  assert.equal(result.body.code, 'save-failed');
  assert.doesNotMatch(result.body.message, /sensitive-data/);
  assert.deepEqual(denied.getCurrent(), {});

  const unavailable = start({}, { unavailable: true });
  assert.equal((await unavailable.request({ action: 'create', connection: sqlite })).status, 503);
  assert.deepEqual(await unavailable.request({ action: 'list' }), { status: 200, body: { connections: [] } });
  assert.equal(unavailable.attempts(), 0);
});

test('tests an unsaved draft without an alias or editor, using only a read-only probe', async () => {
  let opened;
  let closed = 0;
  const driver = {
    async query(sql, params, limit, signal) {
      assert.equal(sql, 'SELECT 1 AS ok');
      assert.deepEqual(params, []);
      assert.equal(limit, 1);
      assert.ok(signal instanceof AbortSignal);
      return { columns: ['ok'], rows: [[1]], truncated: false };
    },
    async close() { closed++; },
  };
  const host = start({ timeoutMs: 4321 }, {
    unavailable: true,
    createDriver: async (connection, options) => { opened = { connection, options }; return driver; },
  });
  const draft = { ...postgres, name: 'not saved', allowWrite: true };
  assert.deepEqual(await host.request({ action: 'test', connection: draft }), { status: 200, body: { ok: true } });
  assert.deepEqual(opened, {
    connection: { ...postgres, name: 'probe', allowWrite: false, tls: true, port: 5432 },
    options: { timeoutMs: 4321 },
  });
  assert.equal(closed, 1);
  assert.equal(host.attempts(), 0);
  assert.deepEqual(host.getCurrent(), { timeoutMs: 4321 });
});

test('connection tests return fixed failure categories, never driver diagnostics or draft secrets', async () => {
  const secret = 'not-a-real-password-or-host.example';
  const host = start({}, {
    createDriver: async () => ({
      async query() {
        throw Object.assign(new AggregateError([
          Object.assign(new Error(secret), { code: 'ECONNREFUSED' }),
        ], secret), { code: 'ECONNREFUSED' });
      },
      async close() {},
    }),
  });
  const result = await host.request({ action: 'test', connection: postgres });
  assert.deepEqual(result, { status: 200, body: { ok: false, code: 'refused' } });
  assert.doesNotMatch(JSON.stringify(result.body), /not-a-real-password|ECONNREFUSED/);
  assert.equal(host.attempts(), 0);
});

test('a connection test deadline closes the driver and reports only a timeout', async () => {
  let closed = 0;
  const host = start({ timeoutMs: 100 }, {
    createDriver: async () => ({
      query(_sql, _params, _limit, signal) {
        return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('private timeout detail')), { once: true }));
      },
      async close() { closed++; },
    }),
  });
  const result = await host.request({ action: 'test', connection: sqlite });
  assert.deepEqual(result, { status: 200, body: { ok: false, code: 'timeout' } });
  assert.equal(closed, 1);
});

test('invalid drafts and extra fields are rejected before any connection attempt', async () => {
  let opened = 0;
  const host = start({}, { createDriver: async () => { opened++; throw new Error('must not open'); } });
  for (const connection of [
    { ...sqlite, file: './relative.db' },
    { ...sqlite, password: 'must-not-leak' },
    { ...postgres, port: 65536 },
    { ...postgres, passwordEnv: 'not an env name' },
  ]) {
    const result = await host.request({ action: 'test', connection });
    assert.equal(result.status, 400);
    assert.equal(result.body.code, 'invalid-config');
    assert.doesNotMatch(JSON.stringify(result.body), /must-not-leak|not an env name/);
  }
  assert.equal((await host.request({ action: 'test', connection: sqlite, name: 'saved' })).status, 400);
  assert.equal((await host.request({ action: 'test' }, { headers: { 'content-type': 'application/json' } })).status, 403);
  assert.equal(opened, 0);
  assert.deepEqual(host.getCurrent(), {});
});
