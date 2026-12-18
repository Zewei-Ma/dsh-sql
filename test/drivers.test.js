import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createDriver } from '../lib/drivers.js';

function fixture(t) {
  const dir = mkdtempSync(join(process.cwd(), 'sql-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'sample # sqlite.db');
  const db = new DatabaseSync(file);
  try {
    db.exec("CREATE TABLE item(id INTEGER PRIMARY KEY, name TEXT NOT NULL); INSERT INTO item VALUES(1,'one'), (2,'two'), (3,'three')");
  } finally {
    db.close();
  }
  return { engine: 'sqlite', file, allowWrite: true };
}

test('SQLite returns bounded tuple rows with duplicate column labels and empty result metadata', async (t) => {
  const driver = await createDriver(fixture(t), { timeoutMs: 5000 });
  t.after(() => driver.close());
  assert.deepEqual(await driver.query('SELECT id AS c, name AS c FROM item WHERE id > ? ORDER BY id', [0], 2), {
    columns: ['c', 'c'], rows: [[1, 'one'], [2, 'two']], truncated: true,
  });
  assert.deepEqual(await driver.query('SELECT id, name FROM item WHERE id > ?', [10], 3), {
    columns: ['id', 'name'], rows: [], truncated: false,
  });
  assert.deepEqual(await driver.query('SELECT id FROM item ORDER BY id', [], 3), {
    columns: ['id'], rows: [[1], [2], [3]], truncated: false,
  });
});

test('SQLite supports schema queries while disabling trusted schema and extensions', async (t) => {
  const driver = await createDriver(fixture(t), { timeoutMs: 5000 });
  t.after(() => driver.close());
  const tables = await driver.query("SELECT name FROM sqlite_schema WHERE type = 'table'", [], 5);
  assert.deepEqual(tables.rows, [['item']]);
  const fields = await driver.query('SELECT name FROM pragma_table_xinfo(?) ORDER BY cid', ['item'], 5);
  assert.deepEqual(fields.rows, [['id'], ['name']]);
  const safe = await driver.query('SELECT * FROM pragma_trusted_schema', [], 5);
  assert.deepEqual(safe.rows, [[0]]);
  await assert.rejects(driver.query("SELECT load_extension('not-installed')", [], 5), /not authorized/i);
});

test('SQLite separates read-only queries from gated, parameterized writes', async (t) => {
  const config = fixture(t);
  const reader = await createDriver({ ...config, allowWrite: false }, { timeoutMs: 5000 });
  const writer = await createDriver(config, { timeoutMs: 5000 });
  t.after(() => Promise.all([reader.close(), writer.close()]));
  await assert.rejects(reader.exec('DELETE FROM item', []), /write is disabled/);
  await assert.rejects(writer.query('DELETE FROM item RETURNING id', [], 2), /readonly|read.only/i);
  const value = "one'); DELETE FROM item; --";
  assert.deepEqual(await writer.exec('UPDATE item SET name = ? WHERE id = ?; /* comment */', [value, 1]), { changes: 1 });
  assert.deepEqual((await reader.query('SELECT name FROM item WHERE id = ?', [1], 1)).rows, [[value]]);
});

test('SQLite rejects extra statements without executing the first statement', async (t) => {
  const driver = await createDriver(fixture(t), { timeoutMs: 5000 });
  t.after(() => driver.close());
  const sql = 'DELETE FROM item; /* ; inside a comment */ DELETE FROM item';
  await assert.rejects(driver.exec(sql, []), /single SQL statement/);
  await assert.rejects(driver.query('SELECT 1; SELECT 2', [], 1), /single SQL statement/);
  await assert.rejects(driver.query('SELECT 1\0; SELECT 2', [], 1), /Expected a SQL statement/);
  await assert.rejects(driver.exec("ATTACH ':memory:' AS extra", []), /not allowed/);
  assert.deepEqual((await driver.query('SELECT count(*) FROM item', [], 1)).rows, [[3]]);
});

test('SQLite never creates a missing database for query or exec', async (t) => {
  const config = fixture(t);
  const file = join(config.file, '..', 'missing.db');
  const driver = await createDriver({ ...config, file }, { timeoutMs: 5000 });
  t.after(() => driver.close());
  await assert.rejects(driver.query('SELECT 1', [], 1));
  await assert.rejects(driver.exec('CREATE TABLE unexpected(id)', []));
  assert.equal(existsSync(file), false);
});

test('SQLite worker operations honor cancellation, timeout and driver closure', async (t) => {
  const config = fixture(t);
  const driver = await createDriver(config, { timeoutMs: 5000 });
  const short = await createDriver(config, { timeoutMs: 1 });
  const controller = new AbortController();
  const pending = driver.query('SELECT id FROM item', [], 1, controller.signal);
  controller.abort(new Error('caller reason should not leak'));
  await assert.rejects(pending, { code: 'SQL_ABORTED', message: 'SQL operation aborted' });
  await assert.rejects(short.query('SELECT 1', [], 1), { code: 'SQL_TIMEOUT' });
  await short.close();
  const closing = driver.query('SELECT 1', [], 1);
  await driver.close();
  await assert.rejects(closing, { code: 'SQL_DRIVER_CLOSED' });
  await assert.rejects(driver.query('SELECT 1', [], 1), /driver is closed/);
});

for (const engine of ['mysql', 'postgresql']) {
  test(`${engine} driver aborts a stalled handshake and releases its loopback socket`, async (t) => {
    const server = createServer((socket) => socket.resume());
    const sockets = new Set();
    server.on('connection', (socket) => {
      sockets.add(socket);
      socket.once('close', () => sockets.delete(socket));
      socket.on('error', () => {});
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => {
      for (const socket of sockets) socket.destroy();
      server.close();
    });
    const driver = await createDriver({
      engine, host: '127.0.0.1', port: server.address().port, user: 'unused', database: 'unused',
    }, { timeoutMs: 2000 });
    t.after(() => driver.close());
    let operation;
    const controller = new AbortController();
    try {
      const connecting = once(server, 'connection');
      operation = driver.query('SELECT 1', [], 1, controller.signal);
      // Handle rejection immediately even if the fixture fails to connect.
      void operation.catch(() => {});
      const [socket] = await Promise.race([connecting, operation]);
      const disconnected = once(socket, 'close', { signal: AbortSignal.timeout(2000) });
      controller.abort(new Error('caller reason should not leak'));
      await assert.rejects(operation, { code: 'SQL_ABORTED', message: 'SQL operation aborted' });
      await disconnected;
    } finally {
      controller.abort();
      await driver.close();
    }
  });
}
