import { createConnection as connectSocket, isIP } from 'node:net';
import { isAbsolute } from 'node:path';
import { checkServerIdentity } from 'node:tls';
import { Worker } from 'node:worker_threads';

// A synchronous native SQLite call may delay worker termination. Bound how
// many workers can be live even if callers retry after a timeout.
let sqliteWorkers = 0;
const maxSQLiteWorkers = 4;

function sqlError(code, message) {
  return Object.assign(new Error(message), { code });
}

function sqliteOperation(connection, request, timeoutMs, setStop) {
  if (sqliteWorkers >= maxSQLiteWorkers) throw new Error('SQLite worker capacity exhausted');
  const worker = new Worker(new URL('./sqlite-worker.js', import.meta.url), {
    workerData: { file: connection.file, ...request, timeoutMs },
    env: {},
    execArgv: [],
  });
  sqliteWorkers++;
  return new Promise((resolve, reject) => {
    worker.once('exit', () => {
      sqliteWorkers--;
      reject(new Error('SQLite worker exited without a result'));
    });
    worker.once('error', () => reject(new Error('SQLite worker could not start or failed unexpectedly')));
    worker.once('message', ({ result, error, sqliteCode }) => {
      if (!error) return resolve(result);
      const failure = new Error(error);
      if (Number.isInteger(sqliteCode)) failure.sqliteCode = sqliteCode;
      reject(failure);
    });
    setStop(() => {
      void worker.terminate().catch(() => {});
      worker.unref();
    });
  });
}

function mysqlRows(connection, request, discard) {
  return new Promise((resolve, reject) => {
    const rows = [];
    let columns = [];
    let settled = false;
    // PromiseConnection.execute buffers all rows. The same underlying prepared
    // command can instead emit each tuple without building that full buffer.
    const command = connection.connection.execute(request.sql, request.params);
    const finish = (error, truncated = false) => {
      if (settled) return;
      settled = true;
      connection.off('error', finish);
      if (error) reject(error);
      else resolve({ columns, rows, truncated });
    };
    connection.once('error', finish);
    command.on('error', finish);
    command.on('fields', (fields, index) => {
      if (settled) return;
      if (index > 0) {
        discard();
        finish(new Error('MySQL returned multiple result sets'));
      } else if (fields) {
        columns = fields.map(({ name }) => name);
      }
    });
    command.on('result', (row, index) => {
      if (settled || !Array.isArray(row)) return;
      if (index > 0) {
        discard();
        finish(new Error('MySQL returned multiple result sets'));
      } else if (rows.length === request.maxRows) {
        // Do not wait for the rest of the result before closing. MySQL will
        // discard the read-only transaction when it observes the disconnect.
        discard();
        finish(null, true);
      } else {
        rows.push(row);
      }
    });
    command.once('end', () => finish());
    connection.connection.stream.once('close', () => finish(new Error('MySQL connection closed')));
  });
}

async function mysqlOperation(mysql, config, request, timeoutMs, setStop, signal) {
  let connection;
  let socket;
  let discarded = false;
  const discard = () => {
    discarded = true;
    connection?.destroy();
    connection?.connection.stream.destroy();
    socket?.destroy();
  };
  setStop(discard);
  try {
    connection = await mysql.createConnection({
      ...config,
      ssl: config.ssl ? { rejectUnauthorized: true, verifyIdentity: true } : undefined,
      multipleStatements: false,
      flags: '-LOCAL_FILES,-MULTI_STATEMENTS,-MULTI_RESULTS,-PS_MULTI_RESULTS',
      connectTimeout: timeoutMs,
      rowsAsArray: true,
      supportBigNumbers: true,
      dateStrings: true,
      stream: () => (socket = connectSocket({ host: config.host, port: config.port })),
    });
    connection.on('error', () => {});
    signal.throwIfAborted();
    if (request.kind === 'exec') {
      const [result] = await connection.execute(request.sql, request.params);
      return { changes: Number(result?.affectedRows ?? 0) };
    }
    await connection.query('START TRANSACTION READ ONLY');
    signal.throwIfAborted();
    const result = await mysqlRows(connection, request, discard);
    if (!discarded) {
      signal.throwIfAborted();
      await connection.rollback();
    }
    return result;
  } finally {
    if (connection && !discarded) await connection.end().catch(() => {});
    else discard();
  }
}

async function pgOperation(Client, Cursor, config, request, timeoutMs, setStop, signal) {
  const client = new Client({
    ...config,
    // Don't let pg substitute PGPASSWORD or a pgpass file when no password
    // environment key was configured for this connection.
    password: () => config.password,
    ssl: config.ssl ? {
      rejectUnauthorized: true,
      checkServerIdentity: (_name, cert) => checkServerIdentity(config.host, cert),
    } : false,
    connectionTimeoutMillis: timeoutMs,
    statement_timeout: timeoutMs,
    lock_timeout: timeoutMs,
  });
  client.on('error', () => {});
  setStop(() => client.connection.stream.destroy());
  try {
    await client.connect();
    signal.throwIfAborted();
    if (request.kind === 'exec') {
      // Force the extended protocol even with no parameters: simple protocol
      // can accept a semicolon-separated string of unrelated statements.
      const result = await client.query({ text: request.sql, values: request.params, queryMode: 'extended' });
      return { changes: result.rowCount ?? 0 };
    }
    await client.query('BEGIN READ ONLY');
    signal.throwIfAborted();
    const cursor = client.query(new Cursor(request.sql, request.params, { rowMode: 'array' }));
    const { rows, fields } = await new Promise((resolve, reject) => {
      // The callback includes result metadata even when there are no rows.
      cursor.read(request.maxRows + 1, (error, rows, result) => error
        ? reject(error) : resolve({ rows, fields: result?.fields ?? [] }));
    });
    signal.throwIfAborted();
    await cursor.close();
    signal.throwIfAborted();
    await client.query('ROLLBACK');
    return {
      columns: fields.map(({ name }) => name),
      rows: rows.slice(0, request.maxRows),
      truncated: rows.length > request.maxRows,
    };
  } finally {
    await client.end().catch(() => {});
  }
}

// Never return server error text: servers may echo SQL, bound values, or
// connection information. Only allow a fixed set of diagnostic identifiers.
const safeRemoteCodes = new Set([
  'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT',
  'CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID', 'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'ER_PARSE_ERROR',
  'ER_NO_SUCH_TABLE', 'ER_OPTION_PREVENTS_STATEMENT', 'ER_CANT_EXECUTE_IN_READ_ONLY_TRANSACTION',
  '28P01', '3D000', '42501', '42P01', '42601', '25006', '57014',
]);

export async function createDriver(connection, { timeoutMs, password: savedPassword }) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647) {
    throw new Error('Invalid SQL timeout');
  }
  const { engine, allowWrite } = connection;
  let execute;
  if (engine === 'sqlite') {
    if (typeof connection.file !== 'string' || !isAbsolute(connection.file) || connection.file.includes('\0')) {
      throw new Error('SQLite requires an existing absolute database file');
    }
    execute = (request, stop) => sqliteOperation(connection, request, timeoutMs, stop);
  } else if (engine === 'mysql' || engine === 'postgresql') {
    const { host, user, database, passwordEnv, tls } = connection;
    const port = connection.port ?? (engine === 'mysql' ? 3306 : 5432);
    if (![host, user, database].every((value) => typeof value === 'string' && value.trim())
      || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('Invalid SQL server configuration');
    }
    if (engine === 'mysql' && tls === true && isIP(host)) {
      throw sqlError('MYSQL_TLS_HOSTNAME_REQUIRED', 'MySQL TLS requires a hostname to verify the server certificate identity');
    }
    const password = savedPassword !== undefined ? savedPassword : passwordEnv ? process.env[passwordEnv] : '';
    if (password === undefined) throw sqlError('SQL_PASSWORD_ENV_UNSET', 'Configured SQL password environment variable is not set');
    const config = { host, port, user, database, password, ssl: tls === true };
    if (engine === 'mysql') {
      const mysql = await import('mysql2/promise');
      execute = (request, stop, signal) => mysqlOperation(mysql, config, request, timeoutMs, stop, signal);
    } else {
      const [{ Client }, { default: Cursor }] = await Promise.all([import('pg'), import('pg-cursor')]);
      execute = (request, stop, signal) => pgOperation(Client, Cursor, config, request, timeoutMs, stop, signal);
    }
  } else {
    throw new Error('Unsupported SQL engine');
  }

  let closed = false;
  const active = new Set();
  async function run(request, signal) {
    if (closed) throw sqlError('SQL_DRIVER_CLOSED', 'SQL driver is closed');
    if (typeof request.sql !== 'string' || !request.sql.trim() || request.sql.includes('\0') || !Array.isArray(request.params)) {
      throw new Error('Expected a SQL statement and positional parameters');
    }
    const controller = new AbortController();
    const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
    active.add(controller);
    let stop;
    let onAbort;
    const timer = setTimeout(() => controller.abort(sqlError('SQL_TIMEOUT', 'SQL operation timed out')), timeoutMs);
    try {
      const abortError = () => controller.signal.reason ?? sqlError('SQL_ABORTED', 'SQL operation aborted');
      if (combined.aborted) throw abortError();
      const cancelled = new Promise((_, reject) => {
        onAbort = () => {
          try { stop?.(); } catch { /* Cleanup is best effort. */ }
          reject(abortError());
        };
        combined.addEventListener('abort', onAbort, { once: true });
      });
      const work = Promise.resolve().then(() => {
        if (combined.aborted) throw abortError();
        return execute(request, (cancel) => { stop = cancel; }, combined);
      });
      try {
        return await Promise.race([work, cancelled]);
      } catch (error) {
        if (combined.aborted) throw abortError();
        if (engine === 'sqlite') throw error;
        const code = safeRemoteCodes.has(error?.code) ? ` (${error.code})` : '';
        throw sqlError(code ? error.code : 'SQL_REMOTE_ERROR', `${engine === 'mysql' ? 'MySQL' : 'PostgreSQL'} operation failed${code}`);
      }
    } finally {
      clearTimeout(timer);
      if (onAbort) combined.removeEventListener('abort', onAbort);
      active.delete(controller);
    }
  }

  return {
    async query(sql, params, maxRows, signal) {
      if (!Number.isSafeInteger(maxRows) || maxRows < 1 || maxRows >= 2_147_483_647) {
        throw new Error('Invalid SQL row limit');
      }
      return run({ kind: 'query', sql, params, maxRows }, signal);
    },
    async exec(sql, params, signal) {
      if (allowWrite !== true) throw new Error('SQL write is disabled for this connection');
      return run({ kind: 'exec', sql, params }, signal);
    },
    async close() {
      closed = true;
      for (const controller of active) controller.abort(sqlError('SQL_DRIVER_CLOSED', 'SQL driver is closed'));
    },
  };
}
