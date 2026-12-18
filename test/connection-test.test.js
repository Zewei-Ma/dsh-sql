import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { classifyConnectionFailure, createConnectionTester } from '../lib/connection-test.js';
import { createDriver } from '../lib/drivers.js';

test('connection failures map to fixed categories without exposing their text', () => {
  const cases = [
    [{ code: 'SQL_PASSWORD_ENV_UNSET', message: 'secret-env-value' }, 'password-env'],
    [{ code: 'MYSQL_TLS_HOSTNAME_REQUIRED' }, 'tls-hostname'],
    [{ code: 'ER_ACCESS_DENIED_ERROR', message: 'secret-user' }, 'auth'],
    [{ code: '28P01', message: 'secret-password' }, 'auth'],
    [{ code: 'ER_BAD_DB_ERROR', message: 'secret-database' }, 'missing-database'],
    [{ code: '3D000' }, 'missing-database'],
    [{ code: 'ENOTFOUND', hostname: 'private.example' }, 'dns'],
    [{ code: 'ECONNREFUSED', address: '10.0.0.1' }, 'refused'],
    [{ code: 'ECONNRESET', message: 'secret-network-detail' }, 'network'],
    [Object.assign(new AggregateError([{ code: 'EHOSTUNREACH' }], 'secret'), { code: 'UNKNOWN' }), 'network'],
    [{ code: 'ETIMEDOUT' }, 'timeout'],
    [{ code: 'CERT_HAS_EXPIRED' }, 'tls'],
    [{ code: 'ERR_TLS_CERT_ALTNAME_INVALID' }, 'tls'],
    [{ code: 'SELF_SIGNED_CERT_IN_CHAIN' }, 'tls'],
    [{ sqliteCode: 26, message: 'secret-file.sqlite' }, 'sqlite-invalid'],
    [{ sqliteCode: 14, message: 'secret-file.sqlite' }, 'sqlite-unavailable'],
    [{ code: 'ERR_SQLITE_ERROR' }, 'failed'],
    [new Error('secret-unclassified-detail'), 'failed'],
  ];
  for (const [error, expected] of cases) assert.equal(classifyConnectionFailure(error), expected);
});

test('three simultaneous probes honor the concurrency bound and close both drivers', async () => {
  const releases = [];
  let closed = 0;
  const probe = createConnectionTester({
    timeoutMs: 1000, maxConcurrent: 2,
    createDriver: async () => ({
      query: () => new Promise(resolve => releases.push(resolve)),
      close: async () => { closed++; },
    }),
  });
  const first = probe({ engine: 'sqlite' });
  const second = probe({ engine: 'sqlite' });
  assert.deepEqual(await probe({ engine: 'sqlite' }), { ok: false, code: 'busy' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(releases.length, 2);
  for (const release of releases) release({ rows: [[1]] });
  assert.deepEqual(await Promise.all([first, second]), [{ ok: true }, { ok: true }]);
  assert.equal(closed, 2);
});

test('a real SQLite probe succeeds without write permission and handles missing or invalid files', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'mazewei-sql-probe-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const good = join(dir, 'probe.sqlite');
  const db = new DatabaseSync(good);
  db.exec('CREATE TABLE sample (id INTEGER PRIMARY KEY, value TEXT)');
  db.close();
  const tester = createConnectionTester({ createDriver, timeoutMs: 5000 });
  const base = { name: 'probe', engine: 'sqlite', allowWrite: false };
  assert.deepEqual(await tester({ ...base, file: good, allowWrite: true }), { ok: true });
  assert.deepEqual(await tester({ ...base, file: join(dir, 'missing.sqlite') }), { ok: false, code: 'sqlite-unavailable' });
  const bad = join(dir, 'not-a-database.txt');
  const { writeFileSync } = await import('node:fs');
  writeFileSync(bad, 'this is not a sqlite database');
  assert.deepEqual(await tester({ ...base, file: bad }), { ok: false, code: 'sqlite-invalid' });
});
