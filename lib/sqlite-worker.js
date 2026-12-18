import { statSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { DatabaseSync, constants } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';

const trivia = /(?:[ \t\r\n\f]|--[^\n]*(?:\n|$)|\/\*[^]*?\*\/)/y;

function skipTrivia(sql, offset = 0) {
  trivia.lastIndex = offset;
  let end = offset;
  while (trivia.exec(sql)) end = trivia.lastIndex;
  return end;
}

function execute({ file, kind, sql, params, maxRows, timeoutMs }) {
  if (!isAbsolute(file)) {
    throw new Error('SQLite requires an existing absolute database file');
  }
  let isFile;
  try {
    isFile = statSync(file).isFile();
  } catch (error) {
    if (['ENOENT', 'EACCES', 'EPERM'].includes(error?.code)) {
      throw Object.assign(new Error('SQLite requires an existing absolute database file'), { errcode: 14 });
    }
    throw error;
  }
  if (!isFile) throw Object.assign(new Error('SQLite requires an existing absolute database file'), { errcode: 14 });

  // `mode=rw` makes the open itself fail if the file disappears after stat.
  const uri = `${pathToFileURL(file).href}?mode=${kind === 'query' ? 'ro' : 'rw'}`;
  const db = new DatabaseSync(uri, {
    readOnly: kind === 'query',
    allowExtension: false,
    timeout: timeoutMs,
  });
  try {
    db.enableDefensive?.(true);
    db.exec(kind === 'query' ? 'PRAGMA trusted_schema=OFF; PRAGMA query_only=ON' : 'PRAGMA trusted_schema=OFF');
    // Recent Node versions offer an additional native guard; the public SQL
    // validator must still restrict statement types on all supported versions.
    db.setAuthorizer?.((action) => action === constants.SQLITE_ATTACH || action === constants.SQLITE_DETACH
      ? constants.SQLITE_DENY : constants.SQLITE_OK);

    // Reject cross-file, transaction and PRAGMA statements before SQLite
    // prepares them; metadata can be read via its table-valued PRAGMA functions.
    const first = /^[A-Za-z]+/.exec(sql.slice(skipTrivia(sql)))?.[0].toUpperCase();
    if (!first || ['ATTACH', 'DETACH', 'VACUUM', 'BEGIN', 'COMMIT', 'END', 'ROLLBACK', 'SAVEPOINT', 'RELEASE', 'PRAGMA'].includes(first)) {
      throw new Error('SQLite statement is not allowed in this operation');
    }

    const statement = db.prepare(sql);
    const consumed = statement.sourceSQL;
    if (!sql.startsWith(consumed) || skipTrivia(sql, consumed.length) !== sql.length) {
      throw new Error('Expected a single SQL statement');
    }
    const values = params.map((value) => typeof value === 'boolean' ? Number(value) : value);
    if (kind === 'exec') {
      if (typeof statement.columns === 'function' && statement.columns().length) {
        throw new Error('SQLite exec will not execute statements returning rows');
      }
      return { changes: statement.run(...values).changes };
    }
    if (typeof statement.columns !== 'function' || typeof statement.setReturnArrays !== 'function') {
      throw new Error('SQLite query requires Node.js 22.16 or newer with result metadata support');
    }
    statement.setReturnArrays(true);
    statement.setReadBigInts(true);
    const columns = statement.columns().map(({ name }) => name);
    const rows = [];
    let truncated = false;
    for (const row of statement.iterate(...values)) {
      if (rows.length === maxRows) {
        truncated = true;
        break;
      }
      rows.push(row.map((value) => typeof value === 'bigint'
        ? (Number.isSafeInteger(Number(value)) ? Number(value) : value.toString()) : value));
    }
    return { columns, rows, truncated };
  } finally {
    db.close();
  }
}

try {
  parentPort.postMessage({ result: execute(workerData) });
} catch (error) {
  parentPort.postMessage({
    error: String(error.message).slice(0, 500),
    ...(Number.isInteger(error.errcode) ? { sqliteCode: error.errcode } : {}),
  });
}
