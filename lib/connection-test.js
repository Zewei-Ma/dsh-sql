const failureCodes = new Map([
  ['SQL_PASSWORD_ENV_UNSET', 'password-env'],
  ['SQL_PASSWORD_CREDENTIAL_UNAVAILABLE', 'credential-unavailable'],
  ['MYSQL_TLS_HOSTNAME_REQUIRED', 'tls-hostname'],
  ['ER_ACCESS_DENIED_ERROR', 'auth'], ['28P01', 'auth'], ['28000', 'auth'],
  ['ER_DBACCESS_DENIED_ERROR', 'permission'], ['42501', 'permission'],
  ['ER_BAD_DB_ERROR', 'missing-database'], ['3D000', 'missing-database'],
  ['ENOTFOUND', 'dns'], ['EAI_AGAIN', 'dns'],
  ['ECONNREFUSED', 'refused'],
  ['ECONNRESET', 'network'], ['ECONNABORTED', 'network'], ['EPIPE', 'network'],
  ['EHOSTUNREACH', 'network'], ['ENETUNREACH', 'network'],
  ['ETIMEDOUT', 'timeout'], ['SQL_TIMEOUT', 'timeout'], ['57014', 'timeout'],
  ['CERT_HAS_EXPIRED', 'tls'], ['ERR_TLS_CERT_ALTNAME_INVALID', 'tls'],
  ['DEPTH_ZERO_SELF_SIGNED_CERT', 'tls'], ['SELF_SIGNED_CERT_IN_CHAIN', 'tls'],
  ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'tls'],
]);

// Only fixed categories reach the browser. Driver messages can contain the
// submitted host, username, file path, or server diagnostics.
export function classifyConnectionFailure(error) {
  if (typeof error?.sqliteCode === 'number') {
    if (error.sqliteCode === 26) return 'sqlite-invalid';
    if ([3, 10, 14].includes(error.sqliteCode)) return 'sqlite-unavailable';
  }
  const candidates = [error, ...(Array.isArray(error?.errors) ? error.errors : [])];
  for (const candidate of candidates) {
    if (typeof candidate?.code === 'string' && failureCodes.has(candidate.code)) return failureCodes.get(candidate.code);
  }
  return 'failed';
}

export function createConnectionTester({ createDriver, timeoutMs, maxConcurrent = 2 }) {
  let active = 0;
  return async function testConnection(connection, requestSignal, password) {
    if (active >= maxConcurrent) return { ok: false, code: 'busy' };
    active++;
    const timeoutController = new AbortController();
    const timeoutTimer = setTimeout(() => timeoutController.abort(), timeoutMs);
    const timeoutSignal = timeoutController.signal;
    const signal = requestSignal ? AbortSignal.any([requestSignal, timeoutSignal]) : timeoutSignal;
    let driver;
    try {
      // A probe is always read-only, regardless of the draft's write preference.
      driver = await createDriver({ ...connection, allowWrite: false }, { timeoutMs, ...(password === undefined ? {} : { password }) });
      signal.throwIfAborted();
      await driver.query('SELECT 1 AS ok', [], 1, signal);
      return { ok: true };
    } catch (error) {
      if (timeoutSignal.aborted) return { ok: false, code: 'timeout' };
      if (requestSignal?.aborted) return { ok: false, code: 'failed' };
      return { ok: false, code: classifyConnectionFailure(error) };
    } finally {
      clearTimeout(timeoutTimer);
      try { await driver?.close(); } catch { /* Cleanup must not hide the probe result. */ }
      active--;
    }
  };
}
