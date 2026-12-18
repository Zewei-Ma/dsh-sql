import { validateSql } from './policy.js';

const sqlParam = { type: 'string', description: 'One statement. Bind values via params instead of interpolating them.' };
const paramsParam = { type: 'array', items: { oneOf: ['string', 'number', 'null'].map(type => ({ type })) }, description: 'Positional bind values; ? for SQLite/MySQL, $1, $2, … for PostgreSQL.' };
const connectionParam = { type: 'string', description: 'Configured connection alias. For a user reference @db:alias, pass exactly alias (without @db:). If unavailable, report it rather than substituting a different connection. Use maze_sql_list to discover aliases.' };
const tableParam = { type: 'string', description: 'Exact, unqualified table name in the current database/schema.' };
const int = { type: 'integer' };
const str = { type: 'string' };
const bool = { type: 'boolean' };
const record = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
const tableOutput = record({ columns: { type: 'array', items: str }, rows: { type: 'array', items: { type: 'array', items: {} } }, returnedRows: int, truncated: bool });
const MAX_RESULT_BYTES = 32 * 1024;

function asValues(args = {}) {
  const values = args.params === undefined ? [] : args.params;
  if (!Array.isArray(values) || values.length > 100 || values.some(value => value !== null && !(typeof value === 'number' && Number.isFinite(value)) && !(typeof value === 'string' && value.length <= 8192))) {
    throw new Error('params must contain at most 100 strings, finite numbers or nulls. Each string may contain up to 8192 characters.');
  }
  return values;
}

function cell(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) return value;
  if (typeof value === 'bigint') return String(value);
  if (value instanceof Uint8Array) return `[binary: ${value.byteLength} bytes]`;
  if (value instanceof Date && Number.isFinite(value.valueOf())) return value.toISOString();
  try { return JSON.stringify(value, (_key, item) => typeof item === 'bigint' ? String(item) : item) ?? null; }
  catch { return '[unserializable value]'; }
}

function boundedTable(result) {
  const columns = result.columns.slice(0, 80).map(name => String(name).slice(0, 160));
  const rows = [];
  let truncated = result.truncated || columns.length < result.columns.length || columns.some((name, index) => name !== result.columns[index]);
  let bytes = Buffer.byteLength(JSON.stringify(columns)) + 128;
  for (const row of result.rows) {
    const values = row.slice(0, columns.length).map(value => {
      const normalized = cell(value);
      if (typeof normalized === 'string' && normalized.length > 2000) {
        truncated = true;
        return `${normalized.slice(0, 1999)}…`;
      }
      return normalized;
    });
    bytes += Buffer.byteLength(JSON.stringify(values)) + 1;
    if (bytes > MAX_RESULT_BYTES) { truncated = true; break; }
    rows.push(values);
  }
  return { columns, rows, returnedRows: rows.length, truncated };
}

function schemaQuery(engine, table) {
  if (engine === 'sqlite') return table === undefined
    ? ["SELECT name, type FROM main.sqlite_schema WHERE type IN ('table', 'view') AND substr(name, 1, 7) <> 'sqlite_' ORDER BY name", []]
    : ['SELECT name, type, "notnull" AS not_null, pk FROM pragma_table_xinfo(?, \'main\') ORDER BY cid', [table]];
  const current = engine === 'mysql' ? 'DATABASE()' : 'current_schema()';
  const bind = engine === 'mysql' ? '?' : '$1';
  return table === undefined
    ? [`SELECT table_name, table_type FROM information_schema.tables WHERE table_schema = ${current} ORDER BY table_name`, []]
    : [`SELECT column_name, data_type, is_nullable, ordinal_position FROM information_schema.columns WHERE table_schema = ${current} AND table_name = ${bind} ORDER BY ordinal_position`, [table]];
}

function tableName(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 128 || /[\u0000-\u001f\u007f]/u.test(value)) throw new Error('Supply a table name of 1–128 characters without control characters.');
  return value;
}

function quoteTable(engine, name) {
  const delimiter = engine === 'mysql' ? '`' : '"';
  const quoted = delimiter + name.replaceAll(delimiter, delimiter + delimiter) + delimiter;
  return engine === 'sqlite' ? `main.${quoted}` : quoted;
}

function tool(name, description, parameters, output, execute, kind = 'read') {
  return {
    name: `maze_sql_${name}`, description, parameters,
    output: { schema: output, render: (_input, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    host: 'independent', timeoutMs: 120000,
    presentCall: (args) => ({ card: 'generic', kind, title: description, ...(kind === 'edit' ? { rawInput: args } : {}) }),
    execute,
  };
}

export function buildTools({ config, signal, getApproval, createDriver }) {
  let pending = 0;
  function connectionOf(args) {
    const conn = config.byName.get(args?.connection);
    if (!conn) throw new Error('Unknown database connection. Run maze_sql_list for available aliases.');
    return conn;
  }

  async function withDriver(conn, run, write, fn) {
    const inputs = [signal, run.signal, AbortSignal.timeout(config.timeoutMs)];
    const operationSignal = AbortSignal.any(inputs);
    operationSignal.throwIfAborted();
    if (pending >= 4) throw new Error('Database operations are busy (four already running). Retry when one finishes.');
    pending++;
    let driver;
    try {
      driver = await createDriver(conn, { timeoutMs: config.timeoutMs });
      operationSignal.throwIfAborted();
      return await fn(driver, operationSignal);
    } catch (error) {
      const code = typeof error?.code === 'string' && /^[A-Z0-9_]{2,48}$/.test(error.code) ? ` [${error.code}]` : '';
      if (operationSignal.aborted || /^ \[(?:ETIMEDOUT|ABORT_ERR|SQL_ABORTED|SQL_TIMEOUT|QUERY_TIMEOUT|57014)\]$/.test(code)) {
        throw new Error(write ? 'Database write timed out or was cancelled. Its outcome may be unknown; verify before retrying.' : 'Database operation timed out or was cancelled.');
      }
      if (error?.code === 'SQL_PASSWORD_ENV_UNSET') throw new Error('The configured password environment variable is not set on the DSH host. No database command was sent.');
      if (error?.code === 'SQL_PASSWORD_CREDENTIAL_UNAVAILABLE') throw new Error('The saved database password is unavailable. Check DSH credential storage or update the connection in Database management. No database command was sent.');
      if (error?.code === 'MYSQL_TLS_HOSTNAME_REQUIRED') throw new Error('Configure a DNS hostname matching the MySQL TLS certificate. No database command was sent.');
      if (write) throw new Error(`Database write failed${code}. Verify whether it took effect before retrying.`);
      throw new Error(`Database operation failed${code}. Check host configuration, access, and SQL syntax.`);
    } finally {
      try { await driver?.close(); } catch { /* Driver cleanup must not obscure the operation outcome. */ }
      pending--;
    }
  }

  async function read(conn, run, sql, params, limit) {
    return withDriver(conn, run, false, async (driver, operationSignal) => boundedTable(await driver.query(sql, params, limit, operationSignal)));
  }

  return [
    tool('list', 'List configured database aliases and access modes.', record({}),
      record({ connections: { type: 'array', items: record({ name: str, engine: str, allowWrite: bool }) } }), async () => ({
        connections: [...config.byName.values()].map(({ name, engine, allowWrite }) => ({ name, engine, allowWrite })),
      })),
    tool('health', 'Check that a database alias accepts a simple read.', record({ connection: connectionParam }),
      record({ connection: str, engine: str, reachable: bool }), async (args, run) => {
        const conn = connectionOf(args);
        await read(conn, run, 'SELECT 1 AS ok', [], 1);
        return { connection: conn.name, engine: conn.engine, reachable: true };
      }),
    tool('schema', 'List tables and views, or inspect one table’s columns.', record({ connection: connectionParam, table: tableParam }, ['connection']), tableOutput, async (args, run) => {
      const conn = connectionOf(args);
      const [sql, params] = schemaQuery(conn.engine, args.table === undefined ? undefined : tableName(args.table));
      return read(conn, run, sql, params, config.maxRows);
    }),
    tool('stats', 'Return an exact row count for a table. This can be slow on large tables.', record({ connection: connectionParam, table: tableParam }), tableOutput, async (args, run) => {
      const conn = connectionOf(args);
      return read(conn, run, `SELECT COUNT(*) AS row_count FROM ${quoteTable(conn.engine, tableName(args.table))}`, [], 1);
    }),
    tool('query', 'Run one read-only SELECT and return bounded tabular results. CTEs and locking reads are not supported.',
      record({ connection: connectionParam, sql: sqlParam, params: paramsParam, limit: { ...int, description: 'Optional maximum rows, from 1 to the configured cap.' } }, ['connection', 'sql']), tableOutput, async (args, run) => {
        const conn = connectionOf(args);
        const { sql } = validateSql(args.sql, 'read', conn.engine);
        const params = asValues(args);
        const limit = args.limit === undefined ? config.maxRows : args.limit;
        if (!Number.isInteger(limit) || limit < 1 || limit > config.maxRows) throw new Error(`limit must be an integer from 1 to ${config.maxRows}.`);
        return read(conn, run, sql, params, limit);
      }),
    tool('exec', 'Run one INSERT, UPDATE or DELETE on a write-enabled connection after DSH approval.',
      record({ connection: connectionParam, sql: sqlParam, params: paramsParam }, ['connection', 'sql']), record({ connection: str, changes: int }), async (args, run) => {
        const conn = connectionOf(args);
        if (!conn.allowWrite) throw new Error('This connection is read-only.');
        const { sql, operation } = validateSql(args.sql, 'write', conn.engine);
        const params = asValues(args);
        const approval = getApproval();
        const approvalSignal = AbortSignal.any([signal, run.signal]);
        approvalSignal.throwIfAborted();
        if (!run.agent || !approval) throw new Error('DSH approval is unavailable; no write was attempted.');
        const preview = sql.slice(0, 240).replace(/\s+/gu, ' ') + (sql.length > 240 ? '…' : '');
        const en = `${operation} on ${conn.name} (${conn.engine}): ${preview} [${params.length} bound parameter(s); see tool call for full input]`;
        const zh = `在 ${conn.name}（${conn.engine}）执行 ${operation}：${preview}［${params.length} 个绑定参数；完整输入见工具调用］`;
        const decision = await approval.request({ agent: run.agent, callId: run.callId, toolName: 'maze_sql_exec', reason: en, displayReason: { en, zh }, signal: approvalSignal });
        if (decision !== 'allowed-once') throw new Error('Database write was not approved; no write was attempted.');
        return withDriver(conn, run, true, async (driver, operationSignal) => {
          const { changes } = await driver.exec(sql, params, operationSignal);
          return { connection: conn.name, changes };
        });
      }, 'edit'),
  ];
}
