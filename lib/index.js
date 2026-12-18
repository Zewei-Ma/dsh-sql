import { Config, resolveConfig } from './config.js';
import { createConfigUiRoute } from './config-ui.js';
import { createDriver } from './drivers.js';
import { buildTools } from './tools.js';
import { createCredentialDriver } from './credentials.js';

export { Config };
export const name = 'mazewei-sql';
export const inject = ['tools'];

export function apply(ctx, rawConfig) {
  const config = resolveConfig(rawConfig);
  const entry = ctx.fiber?.entry;
  const getCredentials = () => ctx.get?.('credentials');
  // Connection owns both admission and the owner-only check for exact /api routes.
  // The browser's Configure action targets the bundle's declared row, not an extra instance.
  if (entry?.options.id === 'mazewei-sql') ctx.inject(['connection'], (transport) => {
    transport.connection.fetch.register(createConfigUiRoute({
      entry,
      config,
      getEditor: () => transport.get('configEditor'),
      getCredentials,
    }));
  });
  ctx.effect(() => {
    const lifecycle = new AbortController();
    const cleanups = [];
    const openDriver = createCredentialDriver({ getCredentials, createDriver });
    const tools = buildTools({ config, signal: lifecycle.signal, getApproval: () => ctx.get('approval'), createDriver: openDriver });
    try {
      for (const tool of tools) cleanups.push(ctx.tools.register(tool));
    } catch (error) {
      lifecycle.abort();
      for (const cleanup of cleanups.reverse()) cleanup();
      throw error;
    }
    return () => {
      lifecycle.abort();
      for (const cleanup of cleanups.reverse()) cleanup();
    };
  });
}
