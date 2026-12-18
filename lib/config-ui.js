import { resolveConfig } from './config.js';
import { isValidAlias } from './alias.js';
import { createConnectionTester } from './connection-test.js';
import { createDriver as defaultCreateDriver } from './drivers.js';
import {
  discardPassword, isPasswordCredential, newPasswordCredential, readPassword,
  savePassword, validatePassword,
} from './credentials.js';

const routePath = '/api/mazewei-sql.config';
// A 4096-character password can expand to 24 KiB when JSON escapes each code
// unit. Bound the request, not the password's spelling or Unicode characters.
const maxBodyBytes = 64 * 1024;
const commonFields = ['name', 'engine', 'allowWrite'];
const networkFields = ['host', 'port', 'user', 'database', 'passwordEnv', 'tls'];
const requestFields = {
  list: ['action'],
  mentions: ['action'],
  create: ['action', 'connection', 'password'],
  update: ['action', 'name', 'connection', 'password', 'clearPassword'],
  remove: ['action', 'name'],
  test: ['action', 'connection', 'password', 'clearPassword', 'original'],
};

class UiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const invalid = (message) => new UiError(400, 'invalid-config', message);

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseOperation(input) {
  if (!isRecord(input) || typeof input.action !== 'string' || !Object.hasOwn(requestFields, input.action) ||
      Object.keys(input).some((key) => !requestFields[input.action].includes(key))) {
    throw invalid('Invalid connection operation.');
  }
  const { action, name } = input;
  if ((action === 'update' || action === 'remove') && !isValidAlias(name)) {
    throw invalid('Invalid original database connection alias.');
  }
  if (action !== 'create' && action !== 'update' && action !== 'test') return { action, name };

  const { connection } = input;
  if (!isRecord(connection)) throw invalid('A database connection is required.');
  if (!['sqlite', 'mysql', 'postgresql'].includes(connection.engine)) throw invalid('Unsupported database engine.');
  const fields = [...commonFields, ...(connection.engine === 'sqlite' ? ['file'] : networkFields)];
  if (Object.keys(connection).some((key) => !fields.includes(key))) {
    throw invalid('Unsupported connection field. Use only the engine fields and the dedicated password field.');
  }
  // Validate the submitted connection separately so validation errors do not
  // contain values or field names from the stored profile configuration.
  let password;
  let clearPassword = false;
  try {
    if (Object.hasOwn(input, 'password')) password = validatePassword(input.password);
    if (Object.hasOwn(input, 'clearPassword')) {
      if (typeof input.clearPassword !== 'boolean' || (action === 'create')) throw new Error('Invalid password-clear option.');
      clearPassword = input.clearPassword;
    }
    if (password !== undefined && clearPassword) throw new Error('Choose either a new password or removing the saved password.');
    const candidate = action === 'test' ? { ...connection, name: 'probe' } : connection;
    const resolved = resolveConfig({ connections: [candidate] }).byName.get(candidate.name);
    if (action === 'test') {
      if (Object.hasOwn(input, 'original') && !isValidAlias(input.original)) throw new Error('Invalid original alias.');
      // An unsaved draft need not have a valid alias yet. Test exactly the
      // allowlisted connection fields, with writes disabled.
      return { action, connection: { ...resolved, allowWrite: false }, password, clearPassword, original: input.original };
    }
    if (clearPassword && resolved.engine === 'sqlite') throw new Error('SQLite connections have no saved database password.');
  } catch (error) {
    // Validation errors from credential input can carry secret values. Return
    // one fixed diagnostic instead of reflecting the exception text.
    throw invalid(['Clear the password fields.', 'Enter a non-empty password of at most 4096 characters.'].includes(error.message)
      ? error.message : 'Invalid connection fields, password option, or saved-password operation.');
  }
  return { action, name, connection, password, clearPassword };
}

function resultFor(config) {
  // Only a boolean presence marker crosses the API. The DSH credential record
  // identifier and its value stay on the host; passwordEnv is a variable name.
  return { connections: [...config.byName.values()].map(({ passwordCredential, ...connection }) =>
    passwordCredential === undefined ? connection : { ...connection, hasPassword: true }) };
}

function applyOperation(current, { action, name, connection, password, clearPassword }, newCredential) {
  const connections = [...(current.connections ?? [])];
  const retired = new Set();
  if (action === 'create') {
    if (connections.some((item) => item.name === connection.name)) {
      throw new UiError(409, 'duplicate-alias', 'A connection already has this alias.');
    }
    connections.push(newCredential === undefined ? connection : { ...connection, passwordCredential: newCredential });
  } else {
    const index = connections.findIndex((item) => item.name === name);
    if (index < 0) throw new UiError(404, 'connection-not-found', 'The original connection no longer exists.');
    if (action === 'remove') {
      if (isPasswordCredential(connections[index].passwordCredential)) retired.add(connections[index].passwordCredential);
      connections.splice(index, 1);
    }
    else {
      if (name !== connection.name && connections.some((item) => item.name === connection.name)) {
        throw new UiError(409, 'duplicate-alias', 'A connection already has this alias.');
      }
      const previous = connections[index].passwordCredential;
      const removesSaved = clearPassword || connection.engine === 'sqlite';
      const keepExisting = !removesSaved && newCredential === undefined && password === undefined && isPasswordCredential(previous);
      const nextCredential = removesSaved ? undefined : newCredential ?? (keepExisting ? previous : undefined);
      if (isPasswordCredential(previous) && previous !== nextCredential) retired.add(previous);
      connections[index] = nextCredential === undefined ? connection : { ...connection, passwordCredential: nextCredential };
    }
  }
  const next = { ...current, connections };
  let result;
  try {
    result = resultFor(resolveConfig(next));
  } catch {
    if (connections.length > 40) throw invalid('Configure at most 40 database connections.');
    throw invalid('The resulting database configuration is invalid.');
  }
  return { next, result, retired };
}

async function readJson(request) {
  if (request.headers.get('x-maze-sql-config') !== '1') {
    throw new UiError(403, 'missing-request-header', 'The SQL configuration request header is required.');
  }
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    throw new UiError(415, 'unsupported-media-type', 'Send the configuration request as JSON.');
  }
  if (!request.body) throw invalid('The request body must contain valid JSON.');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBodyBytes) throw new UiError(413, 'request-too-large', 'The connection request is too large.');
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    // Connection closes an unread streaming request after sending the refusal.
    // Canceling its Node-backed stream here could destroy the socket first.
    if (error instanceof UiError) throw error;
    throw invalid('The request body must contain valid JSON.');
  } finally {
    reader.releaseLock();
  }
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

export function createConfigUiRoute({
  entry, config, getEditor, createDriver = defaultCreateDriver,
  getCredentials = () => undefined, newCredentialId = newPasswordCredential,
}) {
  const testConnection = createConnectionTester({ createDriver, timeoutMs: config.timeoutMs });
  let latest = config;
  return {
    path: routePath,
    methods: ['POST'],
    requestBody: 'streaming',
    async fetch(request) {
      try {
        const operation = parseOperation(await readJson(request));
        if (operation.action === 'list') return json(resultFor(latest));
        if (operation.action === 'mentions') {
          return json({ connections: [...latest.byName.values()].map(({ name, engine }) => ({ name, engine })) });
        }
        if (operation.action === 'test') {
          let password = operation.password;
          if (password === undefined && !operation.clearPassword && operation.original !== undefined &&
              operation.connection.engine !== 'sqlite') {
            const original = latest.byName.get(operation.original);
            if (!original) return json({ ok: false, code: 'missing' });
            if (original.passwordCredential !== undefined) {
              try { password = await readPassword(getCredentials, original.passwordCredential); }
              catch { return json({ ok: false, code: 'credential-unavailable' }); }
            }
          }
          return json(await testConnection(operation.connection, request.signal, password));
        }
        const editor = getEditor();
        if (!entry || !editor) {
          throw new UiError(503, 'config-unavailable', 'This profile cannot save database connection configuration.');
        }
        request.signal.throwIfAborted();
        let result;
        let retired = new Set();
        let staged;
        let nextConfig;
        if (operation.password !== undefined) {
          try {
            staged = await savePassword(getCredentials, operation.password, newCredentialId());
          } catch {
            throw new UiError(503, 'credential-unavailable', 'DSH credential storage is unavailable. The connection was not saved.');
          }
        }
        // Always derive the change from the current plugin row under the editor's
        // write lock; ordinary Config fields are reapplied by Loader after save.
        try {
          request.signal.throwIfAborted();
          await editor.edit(entry, (current) => {
            request.signal.throwIfAborted();
            const update = applyOperation(current, operation, staged);
            result = update.result;
            retired = update.retired;
            nextConfig = update.next;
            return update.next;
          });
        } catch (error) {
          // A fresh record is never referenced by Config until this edit commits.
          // Provider diagnostics are ignored: they may include request data.
          if (staged !== undefined) await discardPassword(getCredentials, staged).catch(() => {});
          throw error;
        }
        if (!result) throw new Error('The configuration editor did not derive a result.');
        latest = resolveConfig(nextConfig);
        let cleanupPending = false;
        for (const id of retired) {
          try { await discardPassword(getCredentials, id); }
          catch { cleanupPending = true; }
        }
        return json(cleanupPending ? { ...result, cleanupPending: true } : result);
      } catch (error) {
        if (error instanceof UiError) return json({ code: error.code, message: error.message }, error.status);
        // Editor diagnostics can contain raw config or file contents. Keep them off the wire.
        return json({ code: 'save-failed', message: 'The profile refused the connection change. Reload the connections before retrying.' }, 500);
      }
    },
  };
}
