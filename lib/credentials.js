import { randomUUID } from 'node:crypto';

// Plugin-owned records never overlap the user's model credentials or environment
// refs. DSH's credentials plugin stores records without masking previews; this
// module only exchanges the value with a database driver, never with its caller.
const scope = 'mazewei-sql';
const credentialPattern = /^db-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const maxPasswordLength = 4096;

function credentialError(code, message) {
  return Object.assign(new Error(message), { code });
}

export function isPasswordCredential(value) {
  return typeof value === 'string' && credentialPattern.test(value);
}

export function newPasswordCredential() {
  return `db-${randomUUID()}`;
}

function recordKey(id) {
  if (!isPasswordCredential(id)) throw new Error('Invalid saved database password identifier.');
  return `${scope}/${id}`;
}

function store(getCredentials) {
  const service = getCredentials?.();
  if (!service || typeof service.readRecord !== 'function' || typeof service.modifyRecord !== 'function' ||
      typeof service.deleteRecord !== 'function') {
    throw credentialError('SQL_PASSWORD_CREDENTIAL_UNAVAILABLE', 'DSH credential storage is unavailable.');
  }
  return service;
}

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length === 0 || password.length > maxPasswordLength) {
    throw new Error('Enter a non-empty password of at most 4096 characters.');
  }
  return password;
}

// The password is deliberately never put in Config, a tool result, an error
// message, or a URL. Each new secret gets a fresh identifier so a failed Config
// edit can be rolled back by deleting only the unreferenced record.
export async function savePassword(getCredentials, password, id = newPasswordCredential()) {
  validatePassword(password);
  const service = store(getCredentials);
  const key = recordKey(id);
  await service.modifyRecord(key, async current => {
    if (current !== undefined) throw new Error('Saved database password identifier already exists.');
    return { kind: 'api-key', key: password };
  });
  return id;
}

export async function discardPassword(getCredentials, id) {
  if (id === undefined) return;
  const service = store(getCredentials);
  await service.deleteRecord(recordKey(id));
}

export async function readPassword(getCredentials, id) {
  try {
    const record = await store(getCredentials).readRecord(recordKey(id));
    if (record?.kind !== 'api-key' || typeof record.key !== 'string' || record.key.length === 0) {
      throw new Error('Saved database password record is missing or invalid.');
    }
    return record.key;
  } catch (error) {
    // Provider diagnostics may quote their input. Only this fixed code reaches
    // tools, log-facing error handlers, or the connection test classifier.
    throw credentialError('SQL_PASSWORD_CREDENTIAL_UNAVAILABLE',
      'The saved database password could not be read from DSH credential storage.');
  }
}

// Keep password resolution out of the drivers: those stay usable directly by
// tests and with passwordEnv, while Host operations get a read-only value only
// for the lifetime of the driver call.
export function createCredentialDriver({ getCredentials, createDriver }) {
  return async function openDriver(connection, options) {
    if (connection.passwordCredential === undefined) return createDriver(connection, options);
    const password = await readPassword(getCredentials, connection.passwordCredential);
    return createDriver(connection, { ...options, password });
  };
}
