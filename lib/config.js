import path from 'node:path';
import z from '@deepseek-ai/schemastery';
import { isValidAlias } from './alias.js';
import { isPasswordCredential } from './credentials.js';

const field = (schema, description) => schema.description(description);
const connection = z.object({
  name: field(z.string().required(), 'Connection alias: up to 48 letters (including Chinese), digits, underscores or hyphens; starts with a letter.'),
  engine: field(z.union(['sqlite', 'mysql', 'postgresql']).required(), 'Database engine.'),
  file: field(z.string(), 'SQLite only: absolute path to an existing database file on the DSH host.'),
  host: field(z.string(), 'MySQL/PostgreSQL host.'),
  port: field(z.number(), 'Optional; defaults to 3306 for MySQL and 5432 for PostgreSQL.'),
  user: field(z.string(), 'Database username. Use a least-privilege account.'),
  database: field(z.string(), 'MySQL database or PostgreSQL database name.'),
  passwordEnv: field(z.string(), 'Name of an environment variable on the DSH host, not the password.'),
  passwordCredential: field(z.string(), 'Opaque DSH credential record identifier managed by Database management; not a password.'),
  tls: field(z.boolean().default(true), 'Require TLS with certificate verification for a network database.'),
  allowWrite: field(z.boolean().default(false), 'Permit INSERT, UPDATE and DELETE only after DSH approval.'),
});

export const Config = z.object({
  connections: field(z.array(connection).default([]), 'Configured database connections.'),
  maxRows: field(z.number().min(1).max(500).default(100), 'Maximum rows per result (1–500).'),
  timeoutMs: field(z.number().min(100).max(30000).default(8000), 'Database operation deadline in milliseconds (100–30000).'),
});

function integer(value, min, max, key) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${key} must be an integer from ${min} to ${max}.`);
  return value;
}

function requiredText(value, key) {
  if (typeof value !== 'string' || !value.trim() || value.length > 512 || /[\u0000-\u001f\u007f]/u.test(value)) {
    throw new Error(`${key} must be non-empty text without control characters (at most 512 characters).`);
  }
  return value;
}

export function resolveConfig(config = {}) {
  const { connections = [], maxRows = 100, timeoutMs = 8000 } = config;
  if (!Array.isArray(connections) || connections.length > 40) throw new Error('Configure at most 40 database connections.');
  const byName = new Map();
  for (const raw of connections) {
    const { name, engine, allowWrite = false, tls = true } = raw;
    if (!isValidAlias(name)) throw new Error('Invalid database connection alias. Use up to 48 letters (including Chinese), digits, underscores or hyphens, starting with a letter.');
    if (byName.has(name)) throw new Error(`Duplicate database connection alias: ${name}.`);
    if (typeof allowWrite !== 'boolean' || typeof tls !== 'boolean') throw new Error(`Invalid boolean option for ${name}.`);
    if (!['sqlite', 'mysql', 'postgresql'].includes(engine)) throw new Error(`Unsupported database engine for ${name}.`);
    if (engine === 'sqlite') {
      const file = requiredText(raw.file, `${name}.file`);
      if (!path.isAbsolute(file)) throw new Error(`${name}.file must be an absolute host path.`);
      byName.set(name, { name, engine, file, allowWrite });
    } else {
      const { host, user, database, passwordEnv, passwordCredential, port = engine === 'mysql' ? 3306 : 5432 } = raw;
      if (passwordEnv !== undefined && (typeof passwordEnv !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(passwordEnv))) {
        throw new Error(`${name}.passwordEnv must be an environment variable name.`);
      }
      if (passwordCredential !== undefined && !isPasswordCredential(passwordCredential)) {
        throw new Error(`${name}.passwordCredential must be an identifier created by Database management.`);
      }
      byName.set(name, {
        name, engine, allowWrite, tls, passwordEnv, ...(passwordCredential === undefined ? {} : { passwordCredential }),
        host: requiredText(host, `${name}.host`), user: requiredText(user, `${name}.user`),
        database: requiredText(database, `${name}.database`), port: integer(port, 1, 65535, `${name}.port`),
      });
    }
  }
  return { byName, maxRows: integer(maxRows, 1, 500, 'maxRows'), timeoutMs: integer(timeoutMs, 100, 30000, 'timeoutMs') };
}
