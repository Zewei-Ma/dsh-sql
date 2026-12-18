import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { isValidAlias } from '../lib/alias.js';
import { Config, resolveConfig } from '../lib/config.js';
import { buildTools } from '../lib/tools.js';

const remote = { engine: 'mysql', host: 'localhost', user: 'reader', database: 'shop' };

test('connection aliases accept Chinese and other Unicode letters while rejecting invalid names', () => {
  for (const name of ['本地MySQL数据库', '订单_2026-冬', 'Inventory', 'café', 'a'.repeat(48), '汉'.repeat(48)]) {
    assert.equal(isValidAlias(name), true, name);
  }
  for (const name of ['', '1本地', '_local', '-local', '本地 数据库', '本地.数据库', '本地/MySQL', '本地:MySQL', '本地@MySQL', '本地\n', '😀数据库', '本地' + 'a'.repeat(47)]) {
    assert.equal(isValidAlias(name), false, JSON.stringify(name));
  }
});

test('configuration preserves case-sensitive Unicode aliases and exposes them in tool listings', async () => {
  const name = '本地MySQL数据库';
  const raw = { connections: [{ ...remote, name }] };
  assert.equal(Config(raw).connections[0].name, name);
  const config = resolveConfig(raw);
  assert.equal(config.byName.get(name).name, name);
  assert.equal(config.byName.has('本地mysql数据库'), false);
  assert.throws(() => resolveConfig({ connections: [{ ...remote, name }, { ...remote, name }] }), /Duplicate/);
  const tools = buildTools({ config, signal: new AbortController().signal, getApproval: () => undefined, createDriver: () => { throw new Error('must not connect'); } });
  const list = tools.find(tool => tool.name === 'maze_sql_list');
  assert.deepEqual(await list.execute({}, {}), { connections: [{ name, engine: 'mysql', allowWrite: false }] });
  assert.match(tools.find(tool => tool.name === 'maze_sql_query').parameters.properties.connection.description, /@db:alias/);
});
