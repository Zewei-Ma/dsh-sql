import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const artifact = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

// Exercise the client registration against the public slot contract. The
// sidebar owns navigation and layout; the plugin must not move its DOM.
function mount({ language = 'zh', triggers = false } = {}) {
  const dictionaries = {};
  const registrations = [];
  const injections = [];
  const cleanups = [];
  const rightTabs = [];
  const state = { language };
  const triggerRegistry = { registerSource: () => () => {} };
  const sidebarRightTabs = { register(definition) {
    const registration = { definition, disposed: false };
    rightTabs.push(registration);
    return () => { registration.disposed = true; };
  } };
  const effect = callback => {
    const cleanup = callback();
    if (typeof cleanup === 'function') cleanups.push(cleanup);
  };
  const h = (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat() });
  const React = {
    createElement: h,
    useSyncExternalStore: (_subscribe, read) => read(),
    useId: () => 'maze-sidebar-title',
  };
  let plugin;
  runInNewContext(artifact, { window: { __ModuleLoader__: { load({ factory }) {
    plugin = factory(name => { assert.equal(name, 'react'); return React; });
    plugin.apply({
      locale: {
        register(namespace, id, dictionary) { assert.equal(namespace, 'mazeweiSql'); dictionaries[id] = dictionary; return () => {}; },
        bind: () => key => dictionaries[state.language][key],
        subscribe: () => () => {},
        getSnapshot: () => ({ active: state.language }),
      },
      sidebarRightTabs,
      slots: {
        inject(name, callback) { injections.push(name); return callback(); },
        register(definition, component) {
          const registration = { definition, component };
          registrations.push(registration);
          return () => { registration.disposed = true; };
        },
      },
      effect,
      inject(keys, setup) { if (triggers) setup({ effect, get: () => triggerRegistry }); },
    });
  } } } });
  return {
    state, dictionaries, registrations, injections, plugin, rightTabs,
    registration: name => registrations.find(registration => registration.definition.name === name),
    dispose: () => cleanups.reverse().forEach(cleanup => cleanup()),
  };
}

test('database management uses the public sidebar panel list and opens its matching main panel', () => {
  const mounted = mount();
  try {
    const navigation = mounted.registration('sidebar.panellist');
    const main = mounted.registration('main');
    assert.ok(navigation, 'the navigation entry is registered in sidebar.panellist');
    assert.ok(main, 'the management page is registered in the main layout slot');
    assert.equal(navigation.definition.id, 'mazewei-sql');
    assert.equal(main.definition.key, navigation.definition.id, 'the sidebar id selects the page registered under the same key');
    assert.equal(navigation.definition.locale, 'mazeweiSql');
    assert.equal(main.definition.locale, 'mazeweiSql');
    assert.equal(typeof navigation.definition.label, 'function');
    assert.equal(typeof navigation.component, 'function');
    assert.equal(typeof main.component, 'function');
    assert.deepEqual(Array.from(mounted.injections), ['sidebar.panellist', 'main', 'plugins.row.config', 'sidebar.right.pane.tab']);
    assert.ok(mounted.injections.includes('sidebar.panellist'));
    assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar'));
    assert.equal(artifact.includes('createPortal'), false, 'no placement hack remains');
    assert.equal(artifact.includes('sidebar.footer.action'), false, 'the old footer seat is no longer used');
    assert.equal(artifact.includes('data-maze-sql-placement'), false);
  } finally {
    mounted.dispose();
  }
});

test('the sidebar entry follows the active locale and is a compact database icon', () => {
  const mounted = mount();
  try {
    const { definition, component } = mounted.registration('sidebar.panellist');
    assert.equal(definition.order, 35);
    assert.equal(definition.label(), '数据库管理');
    mounted.state.language = 'en';
    assert.equal(definition.label(), 'Database management');
    const small = component({ size: 16 });
    assert.equal(small.type, 'svg');
    assert.equal(small.props.width, 16);
    assert.equal(small.props.height, 16);
    assert.equal(small.props['aria-hidden'], true);
    assert.equal(small.props.stroke, 'currentColor');
    assert.equal(small.children.length, 3);
    assert.equal(component({}).props.width, 18, 'the icon has a sensible default size');
    const copy = mounted.dictionaries.zh;
    assert.equal(copy.title, '数据库管理');
    assert.equal(copy.add, '添加连接');
    assert.equal(copy.password.includes('明文'), false);
    assert.equal(copy.savedPasswordPlaceholder.includes('password'), false);
  } finally {
    mounted.dispose();
  }
});

test('global database management page and plugin detail render under their registered components', () => {
  const mounted = mount({ triggers: true });
  try {
    const main = mounted.registration('main');
    const page = main.component();
    assert.equal(page.type, 'div');
    assert.equal(page.props.className, 'maze-sql-page');
    assert.equal(page.children[0].type, 'style');
    assert.equal(page.children[1].type, 'section');
    assert.equal(page.children[1].props.className, 'maze-sql-panel');
    assert.equal(page.children[1].props['aria-labelledby'], 'maze-sidebar-title');
    assert.equal(page.children[1].children.length, 2);
    assert.match(page.children[0].children[0], /\.maze-sql-page\{box-sizing:border-box;block-size:100%;min-width:0;overflow:auto;padding:24px 28px;font:inherit\}/);
    assert.equal(typeof page.children[1].children[1].type, 'function', 'the global page exposes the database management panel');

    const config = mounted.registration('plugins.row.config');
    assert.ok(config);
    assert.equal(config.definition.key, '@mazewei7956/dsh-sql#mazewei-sql');
    assert.equal(config.component({ view: 'summary' }), '管理 Maze SQL 可以访问的数据库。');
    const configured = config.component({ view: 'configure' });
    assert.equal(configured.type, 'section');
    assert.equal(configured.props.className, 'maze-sql-panel');
    assert.equal(typeof configured.children[2].type, 'function', 'plugin settings still expose the management panel');
  } finally {
    mounted.dispose();
  }
});

test('database management contributes a right-sidebar guide entry and its matching keyed tab body', () => {
  const mounted = mount({ triggers: true });
  try {
    const [tab] = mounted.rightTabs;
    assert.equal(mounted.rightTabs.length, 1);
    assert.equal(tab.definition.id, '@mazewei7956/dsh-sql');
    assert.equal(tab.definition.kind, 'mazewei-database');
    assert.equal(tab.definition.priority, 'extension');
    assert.equal(tab.definition.title(), '数据库管理');
    const [guide] = tab.definition.guide;
    assert.equal(guide.id, 'manage');
    assert.equal(guide.order, 35);
    assert.equal(guide.title(), '数据库管理');
    assert.equal(guide.description(), '管理 Maze SQL 可以访问的数据库。');
    assert.equal(typeof guide.icon, 'function', 'the guide uses the same database glyph as the left navigation');
    assert.equal(guide.icon({ size: 22 }).props.width, 22);
    const body = mounted.registration('sidebar.right.pane.tab');
    assert.ok(body, 'the body registers in the public right-sidebar tab slot');
    assert.equal(body.definition.key, tab.definition.id, 'the guide kind resolves to the matching registered body');
    assert.equal(typeof body.component, 'function');
    const wrapper = body.component();
    assert.equal(wrapper.type.name, 'ManagementPage');
    assert.equal(wrapper.props.compact, true);
    const tree = wrapper.type(wrapper.props);
    assert.ok(tree.props.className.includes('maze-sql-right-page'), 'the right-sidebar body uses compact padding');
    assert.ok(tree.props.className.includes('maze-sql-page'), 'the right-sidebar body keeps the shared scrollable page surface');
    assert.equal(tree.children[1].props['aria-labelledby'], 'maze-sidebar-title', 'the page title remains the accessible label');
    mounted.state.language = 'en';
    assert.equal(guide.title(), 'Database management');
    assert.equal(guide.description(), 'Choose which databases Maze SQL can access.');
    assert.equal(tab.definition.title(), 'Database management');
    assert.equal(guide.icon({ size: 26 }).props.className, undefined);
    assert.equal(guide.icon({ size: 26, className: 'maze-guide-glyph' }).props.className, 'maze-guide-glyph');
    mounted.dispose();
    assert.equal(tab.disposed, true, 'the right tab registration is disposed with the plugin');
  } finally {
    mounted.dispose();
  }
});

test('client dependency includes the right-sidebar registry', () => {
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'));
  assert.ok(mountedInjections().includes('sidebarRightTabs'));
});

function mountedInjections() {
  const mounted = mount({ triggers: true });
  try { return mounted.plugin.inject; } finally { mounted.dispose(); }
}
