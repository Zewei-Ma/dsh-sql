window.__ModuleLoader__.load({
  id: '@mazewei7956/dsh-sql',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const namespace = 'mazeweiSql';
    const en = {
      title: 'Database management', intro: 'Choose which databases Maze SQL can access.',
      add: 'Add connection', edit: 'Edit', remove: 'Remove', close: 'Close', cancel: 'Cancel', save: 'Save connection', retry: 'Retry',
      loading: 'Loading connections…', saving: 'Saving connection…', saved: 'Connection saved.', removed: 'Connection removed.',
      emptyTitle: 'No connections yet', empty: 'Add a SQLite, MySQL, or PostgreSQL database. New connections are read-only.',
      list: 'Saved connections', settings: 'Connection details', accessSettings: 'Access permissions',
      alias: 'Connection alias', aliasHint: 'Start with a letter. Use up to 48 letters (including Chinese), digits, underscores or hyphens.',
      engine: 'Database engine', file: 'Absolute SQLite file path on the host', host: 'Host', port: 'Port (optional)',
      user: 'Username', database: 'Database name', password: 'Database password (optional)',
      passwordHint: 'Saved in DSH credential storage, not in plugin settings. It is never returned to this page.',
      savedPasswordHint: 'A password is already saved. Enter a new one to replace it, or leave this blank to keep it.',
      savedPasswordPlaceholder: 'Saved password — leave blank to keep',
      clearPassword: 'Remove the saved password on save',
      clearPasswordHint: 'The saved password will be removed. Leave this unchecked to keep using it.',
      passwordEnv: 'Password environment variable fallback (optional)',
      passwordEnvHint: 'Enter a variable name, not a password. A saved password takes precedence unless you remove it.',
      credentialUnavailable: 'DSH credential storage is unavailable. The connection was not saved.',
      cleanupPending: 'Connection saved, but an old saved password could not be removed from DSH credential storage.',
      tls: 'Require verified TLS', allowWrite: 'Allow writes with per-operation approval',
      readOnly: 'Read-only', writable: 'Writes require approval', editTitle: 'Edit connection', removeTitle: 'Remove this connection?',
      removeHint: 'This removes the saved connection only. It does not delete the database.', failure: 'Operation did not complete.',
      max: 'Up to 40 connections can be saved.', refresh: 'Reload connection list', reloaded: 'Connection list reloaded. Compare it with your draft before resubmitting.',
      uncertain: 'The request did not return a result. Reload the connection list before trying again.',
      removing: 'Removing connection…', duplicate: 'A connection already uses this alias.', missing: 'This connection no longer exists. Reload the list.',
      reloading: 'Reloading connections…',
      access: 'Only the DSH owner can manage these connections.', unavailable: 'This profile cannot save connection settings.',
      test: 'Test connection', testing: 'Testing connection…',
      testSuccess: 'Connection successful. The read-only check completed.',
      testTimeout: 'The test timed out. Check reachability and the configured timeout.',
      testBusy: 'Too many connection tests are running. Wait a moment, then try again.',
      testDns: 'The hostname could not be resolved. Check the host.',
      testRefused: 'Connection was refused. Check the host, port, and database service.',
      testNetwork: 'The network connection was interrupted. Check reachability, then try again.',
      testTls: 'TLS verification failed. Check the certificate, hostname, and trust chain.',
      testTlsHostname: 'MySQL TLS requires a DNS hostname that matches its certificate. No test query was sent.',
      testAuth: 'Authentication failed. Check the username and the password environment variable on this host.',
      testPermission: 'The account cannot run the test query. Check its read access.',
      testMissingDatabase: 'The server rejected the database name. Check that it exists and is accessible.',
      testPasswordEnv: 'The password environment variable is not set on the DSH host. No test query was sent.',
      testCredentialUnavailable: 'The saved password could not be read from DSH credential storage. No test query was sent. Update the connection to enter a new password.',
      testMissing: 'The saved connection no longer exists. Reload the connection list before testing.',
      testSqliteUnavailable: 'SQLite could not open the file. Check the absolute path and host file permissions.',
      testSqliteInvalid: 'The file is not a valid SQLite database.',
      testFailed: 'The connection test failed. Check the details and database permissions.',
      testInvalid: 'Check the connection details. The test was not sent to the database.',
      testRequestFailed: 'The test request did not complete. Check that DSH is running, then try again.',
    };
    const zh = {
      title: '数据库管理', intro: '管理 Maze SQL 可以访问的数据库。',
      add: '添加连接', edit: '编辑', remove: '移除', close: '关闭', cancel: '取消', save: '保存连接', retry: '重试',
      loading: '正在读取连接…', saving: '正在保存连接…', saved: '连接已保存。', removed: '连接已移除。',
      emptyTitle: '还没有数据库连接', empty: '添加 SQLite、MySQL 或 PostgreSQL 数据库。新连接默认只读。',
      list: '已保存的连接', settings: '连接参数', accessSettings: '访问权限',
      alias: '连接别名', aliasHint: '以字母或汉字开头，最多 48 个字符，可使用中文、字母、数字、下划线和连字符。',
      engine: '数据库类型', file: '宿主机上的 SQLite 文件绝对路径', host: '主机地址', port: '端口（可选）',
      user: '用户名', database: '数据库名', password: '数据库密码（可选）',
      passwordHint: '密码交由 DSH 凭据存储保存，不写入插件设置，也不会回传到这个页面。',
      savedPasswordHint: '已保存密码。输入新密码可替换；留空表示保持不变。',
      savedPasswordPlaceholder: '已保存密码，留空保持不变',
      clearPassword: '保存时移除已保存的密码',
      clearPasswordHint: '勾选后将移除已保存密码；不勾选则继续使用它。',
      passwordEnv: '密码环境变量回退（可选）',
      passwordEnvHint: '只填变量名，不要填写密码。移除已保存密码后才会改用环境变量。',
      credentialUnavailable: 'DSH 凭据存储不可用，连接未保存。',
      cleanupPending: '连接已保存，但旧密码未能从 DSH 凭据存储移除。请在凭据管理中检查遗留记录。',
      tls: '要求使用 TLS 并验证证书', allowWrite: '允许写入，但每次操作仍需审批',
      readOnly: '只读', writable: '写入需审批', editTitle: '编辑连接', removeTitle: '移除此连接？',
      removeHint: '只移除已保存的连接，不删除数据库。', failure: '操作未完成。', max: '最多可保存 40 个连接。',
      refresh: '重新读取连接列表', reloaded: '已重新读取连接列表。重新提交前，请先与当前草稿核对。',
      uncertain: '请求未返回结果，无法确认是否保存。请重新读取连接列表再操作。',
      removing: '正在移除连接…', duplicate: '该别名已被其他连接使用。', missing: '此连接已不存在，请重新读取列表。',
      reloading: '正在重新读取连接…',
      access: '只有 DSH 所有者可以管理这些连接。', unavailable: '当前配置无法保存连接设置。',
      test: '测试连接', testing: '正在测试连接…',
      testSuccess: '连接成功，只读检查已完成。',
      testTimeout: '连接测试超时。请检查数据库是否可达，以及配置的超时时间。',
      testBusy: '同时运行的连接测试过多，请稍后重试。',
      testDns: '无法解析主机名，请检查主机地址。',
      testRefused: '连接被拒绝，请检查主机、端口和数据库服务是否正常运行。',
      testNetwork: '网络连接中断，请检查网络是否可达后重试。',
      testTls: 'TLS 验证失败，请检查证书、主机名和信任链。',
      testTlsHostname: 'MySQL 的 TLS 需要使用与证书匹配的 DNS 主机名，尚未发送测试查询。',
      testAuth: '身份验证失败，请检查用户名，以及宿主机上的密码环境变量。',
      testPermission: '该账号没有执行测试查询的权限，请检查只读访问授权。',
      testMissingDatabase: '服务器拒绝了该数据库名，请检查它是否存在且有权访问。',
      testPasswordEnv: '宿主机上未设置该密码环境变量，尚未发送测试查询。',
      testCredentialUnavailable: '无法从 DSH 凭据存储读取已保存的密码，尚未发送测试查询。请编辑连接并输入新密码。',
      testMissing: '已保存的连接不存在了。请重新读取连接列表后再测试。',
      testSqliteUnavailable: 'SQLite 无法打开文件，请检查绝对路径和宿主文件权限。',
      testSqliteInvalid: '这个文件不是有效的 SQLite 数据库。',
      testFailed: '连接测试失败，请检查连接参数和数据库权限。',
      testInvalid: '请检查连接参数。测试请求未发送到数据库。',
      testRequestFailed: '测试请求未完成。请确认 DSH 正在运行后重试。',
    };
    const mentionSource = 'mazewei-sql-connection';
    const testFailureKeys = {
      timeout: 'testTimeout', busy: 'testBusy', 'password-env': 'testPasswordEnv', 'credential-unavailable': 'testCredentialUnavailable', missing: 'testMissing', 'tls-hostname': 'testTlsHostname',
      auth: 'testAuth', permission: 'testPermission', 'missing-database': 'testMissingDatabase',
      dns: 'testDns', refused: 'testRefused', network: 'testNetwork', tls: 'testTls',
      'sqlite-unavailable': 'testSqliteUnavailable', 'sqlite-invalid': 'testSqliteInvalid',
      failed: 'testFailed', testRequestFailed: 'testRequestFailed', invalid: 'testInvalid', access: 'access',
    };
    const aliasPattern = /^\p{L}[\p{L}\p{N}_-]*$/u;
    const aliasChars = /^[\p{L}\p{N}_-]*$/u;
    const matchesWhole = (pattern, value) => pattern.exec(value)?.[0].length === value.length;
    const validAlias = value => typeof value === 'string' && Array.from(value).length <= 48 && matchesWhole(aliasPattern, value);
    const mentionText = alias => `@db:${alias}`;

    function createMentionSource(t) {
      return {
        // Lower order wins in DSH's @ source roster; keep connections above files, skills, and plugins.
        trigger: '@', name: mentionSource, order: -1000, showGroupTitle: false,
        async candidates(_session, { query, quoted, drilled, signal }) {
          // An explicit @db: prefix narrows the search without claiming the native @ menu.
          const filter = query.toLowerCase().replace(/^db:/, '');
          if (quoted || drilled || Array.from(filter).length > 48 || !matchesWhole(aliasChars, filter) || signal.aborted) return [];
          try {
            const response = await fetch('api/mazewei-sql.config', {
              method: 'POST', credentials: 'same-origin', signal,
              headers: { 'content-type': 'application/json', 'x-maze-sql-config': '1' },
              body: JSON.stringify({ action: 'mentions' }),
            });
            if (!response.ok) return [];
            const result = await response.json();
            if (signal.aborted || !Array.isArray(result?.connections)) return [];
            return result.connections.filter(item => validAlias(item?.name) && typeof item.engine === 'string' && Object.hasOwn(engineNames, item.engine) && item.name.toLowerCase().includes(filter))
              .map(({ name, engine }) => ({ name, value: name, description: engineNames[engine], section: t('title') }));
          } catch {
            return []; // An unavailable source must not break file and session mentions.
          }
        },
        onPick({ candidate, action }) {
          const alias = candidate.value;
          if (action !== 'pick' || !validAlias(alias)) return undefined;
          return { insert: { source: mentionSource, ref: alias, label: `db:${alias}`, clipboardText: mentionText(alias) } };
        },
        codec: {
          clipboardText: mentionText,
          async serialize(alias, signal) {
            signal.throwIfAborted();
            if (!validAlias(alias)) throw new Error('Invalid Maze SQL connection reference.');
            return mentionText(alias);
          },
        },
      };
    }
    const css = `
      .maze-sql-panel{container-type:inline-size;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:1.5;min-width:0;--maze-control-radius:8px;--maze-surface-radius:12px}
      .maze-sql-panel :is(h2,h3,p){margin:0}
      .maze-sql-panel h2{font-size:22px;font-weight:650;line-height:1.25;letter-spacing:-.02em;text-wrap:balance}
      .maze-sql-panel h3{font-size:16px;font-weight:650;line-height:1.35;text-wrap:balance;overflow-wrap:anywhere}
      .maze-sql-panel :is(p,small){color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
      .maze-sql-panel small{font-size:12px;line-height:1.45}
      .maze-sql-head,.maze-sql-toolbar,.maze-sql-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
      .maze-sql-head,.maze-sql-toolbar{justify-content:space-between}
      .maze-sql-head{gap:12px;padding:0 0 16px;border-block-end:1px solid var(--dsw-alias-border-l1)}
      .maze-sql-head p{margin-block-start:4px;font-size:13px;max-inline-size:60ch}
      .maze-sql-workspace{display:grid;gap:16px;padding-block-start:16px;min-width:0}
      .maze-sql-layout{display:grid;gap:16px;min-width:0}
      .maze-sql-list-pane,.maze-sql-detail{min-width:0}
      .maze-sql-list-pane{container:list-pane / inline-size;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--maze-surface-radius);background:var(--dsw-alias-bg-layer-1)}
      .maze-sql-toolbar{padding:8px 14px;min-block-size:44px}
      .maze-sql-list-title{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .maze-sql-count,.maze-sql-access{display:inline-block;background:var(--dsw-alias-bg-layer-2);border-radius:var(--maze-control-radius);padding:2px 8px;font-variant-numeric:tabular-nums}
      .maze-sql-list{list-style:none;margin:0;padding:0}
      .maze-sql-layout[data-editing] .maze-sql-list{max-block-size:220px;overflow:auto}
      .maze-sql-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:12px;padding:8px 14px;border-block-start:1px solid var(--dsw-alias-border-l1)}
      .maze-sql-row[data-selected]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,var(--dsw-alias-bg-layer-1))}
      .maze-sql-row-text{min-width:0;overflow-wrap:anywhere}.maze-sql-row-text small{display:block}
      .maze-sql-panel .maze-sql-access[data-writable]{color:var(--dsw-alias-label-primary);font-weight:600}
      .maze-sql-empty,.maze-sql-loading{display:grid;gap:6px;padding:32px 20px;border-block-start:1px solid var(--dsw-alias-border-l1)}
      .maze-sql-empty p{max-inline-size:56ch;font-size:13px}
      .maze-sql-skeleton{display:block;height:12px;background:var(--dsw-alias-bg-layer-2);border-radius:var(--maze-control-radius);inline-size:min(46%,144px)}
      .maze-sql-skeleton + .maze-sql-skeleton{inline-size:min(30%,96px)}
      .maze-sql-detail{background:var(--dsw-alias-bg-layer-1);border-radius:var(--maze-surface-radius);border:1px solid var(--dsw-alias-border-l1);padding:16px;display:grid;align-content:start;gap:16px}
      .maze-sql-detail > h3{font-size:18px}
      .maze-sql-editor-groups{display:grid;gap:16px}
      .maze-sql-group{display:grid;gap:8px;border-block-start:1px solid var(--dsw-alias-border-l1);padding-block-start:12px}
      .maze-sql-fields{display:grid;align-items:start;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,148px),1fr))}
      .maze-sql-field{display:grid;gap:4px;min-width:0;font-size:13px}.maze-sql-field span,.maze-sql-check{font-weight:550}
      .maze-sql-field-wide{grid-column:1/-1}
      .maze-sql-check{display:flex;align-items:center;gap:8px;min-height:44px;font-size:13px;cursor:pointer}
      .maze-sql-check input{flex:none;inline-size:16px;block-size:16px;accent-color:var(--dsw-alias-brand-primary)}
      .maze-sql-field :is(input,select),.maze-sql-button{font:inherit;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);min-height:44px;padding:7px 12px}
      .maze-sql-field :is(input,select){width:100%;min-width:0}.maze-sql-field input::placeholder{color:var(--dsw-alias-label-secondary);opacity:1}
      .maze-sql-field input[aria-invalid=true]{border-color:var(--dsw-alias-state-error-primary)}
      .maze-sql-actions{justify-content:flex-end}.maze-sql-detail > .maze-sql-actions{border-block-start:1px solid var(--dsw-alias-border-l1);padding-block-start:12px}
      .maze-sql-button{cursor:pointer;font-size:13px;line-height:1.25}.maze-sql-button:disabled{opacity:.58;cursor:default}
      .maze-sql-button.maze-sql-quiet{border-color:transparent;background:transparent}
      .maze-sql-button.maze-sql-primary{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);border-color:transparent;font-weight:650}
      .maze-sql-button.maze-sql-danger,.maze-sql-panel .maze-sql-error{color:var(--dsw-alias-state-error-primary)}
      .maze-sql-panel .maze-sql-success{color:var(--dsw-alias-state-success-primary)}
      .maze-sql-feedback{display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap;padding:8px 12px;border-radius:var(--maze-control-radius);background:var(--dsw-alias-bg-layer-2)}
      @media (hover:hover){.maze-sql-button:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}.maze-sql-button.maze-sql-primary:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 88%,var(--dsw-alias-bg-base))}}
      @media (prefers-reduced-motion:no-preference){.maze-sql-button:active:not(:disabled){transform:scale(.98)}}
      .maze-sql-button:focus-visible,.maze-sql-panel :is(input,select,[tabindex]):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
      .maze-sql-dialog{box-sizing:border-box;width:min(900px,calc(100% - 24px));max-height:calc(100dvh - 24px);overflow:auto;padding:24px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--maze-surface-radius);background:var(--dsw-alias-bg-base)}
      .maze-sql-dialog::backdrop{background:color-mix(in srgb,var(--dsw-alias-bg-overlay) 75%,transparent)}
      .maze-sql-page{box-sizing:border-box;block-size:100%;min-width:0;overflow:auto;padding:24px 28px;font:inherit}
      .maze-sql-page .maze-sql-panel{max-inline-size:1120px;margin-inline:auto}
      .maze-sql-page.maze-sql-right-page{padding:16px 16px 24px}
      .maze-sql-right-page .maze-sql-head{padding-block-end:12px}
      .maze-sql-right-page .maze-sql-head h2{font-size:18px}
      .maze-sql-right-page .maze-sql-workspace{padding-block-start:12px;gap:12px}
      @container (min-width:660px){.maze-sql-layout[data-editing]{grid-template-columns:minmax(0,3fr) minmax(0,4fr);align-items:start}}
      @container list-pane (max-width:430px){.maze-sql-row{grid-template-columns:minmax(0,1fr) minmax(0,45%);gap:4px 8px}.maze-sql-access{justify-self:end;max-inline-size:100%;box-sizing:border-box}.maze-sql-row .maze-sql-actions{grid-column:1/-1}.maze-sql-toolbar{padding-inline:12px}}
      @media (max-width:480px){.maze-sql-dialog{padding:14px}}
    `;
    const engineNames = { sqlite: 'SQLite', mysql: 'MySQL', postgresql: 'PostgreSQL' };
    const emptyDraft = () => ({ name: '', engine: 'sqlite', file: '', host: '', port: '', user: '', database: '', password: '', passwordEnv: '', clearPassword: false, hasPassword: false, tls: true, allowWrite: false });
    const button = (label, onClick, extra = {}) => h('button', { type: 'button', onClick, ...extra, className: `maze-sql-button ${extra.className || ''}` }, label);
    function field(label, hint, input, wide = false) {
      const className = `maze-sql-field${wide ? ' maze-sql-field-wide' : ''}`;
      if (!hint) return h('label', { key: label, className }, h('span', null, label), input);
      const hintId = input.props['aria-describedby'];
      const inputId = `${hintId}-input`;
      return h('div', { key: label, className }, h('label', { htmlFor: inputId }, h('span', null, label)),
        React.cloneElement(input, { id: inputId }), h('small', { id: hintId, className: input.props['aria-invalid'] ? 'maze-sql-error' : undefined }, hint));
    }
    function ConnectionForm({ draft, update, busy, writing, blocked, aliasError, onSave, onCancel, editing, feedback, t, api }) {
      const id = React.useId();
      const aliasInput = React.useRef(null);
      const probeRequest = React.useRef(null);
      const probeActive = React.useRef(false);
      const [probe, setProbe] = React.useState({ status: 'idle' });
      React.useEffect(() => { aliasInput.current?.focus(); }, []);
      React.useEffect(() => { if (aliasError) aliasInput.current?.focus(); }, [aliasError]);
      React.useEffect(() => () => probeRequest.current?.abort(), []);
      function change(key, value) {
        if (probe.status !== 'idle') {
          probeRequest.current?.abort();
          probeRequest.current = null;
          probeActive.current = false;
          setProbe({ status: 'idle' });
        }
        if (key === 'clearPassword' && value) update('password', '');
        update(key, value);
      }
      function input(key, props = {}) {
        return h('input', { type: 'text', value: draft[key] ?? '', onChange: event => change(key, event.target.value), ...props });
      }
      function check(key) {
        return h('label', { className: 'maze-sql-check' }, h('input', { type: 'checkbox', checked: draft[key], onChange: event => change(key, event.target.checked) }), t(key));
      }
      async function runProbe(event) {
        if (busy || blocked || probeActive.current) return;
        const form = event.currentTarget.form;
        if (form) {
          // The alias is just a label; testing does not save or resolve it.
          for (const element of form.elements) {
            if (element === aliasInput.current) continue;
            if (typeof element.checkValidity === 'function' && !element.checkValidity()) {
              element.reportValidity();
              return;
            }
          }
        }
        probeActive.current = true;
        const controller = new AbortController();
        probeRequest.current = controller;
        setProbe({ status: 'pending' });
        try {
          const result = await api.test(payload(draft), editing, controller.signal);
          if (!controller.signal.aborted) setProbe(result.ok ? { status: 'success' } : { status: 'failed', code: result.code });
        } catch (error) {
          if (!controller.signal.aborted) setProbe({ status: 'failed', code: Object.hasOwn(testFailureKeys, error?.code) ? error.code : 'testRequestFailed' });
        } finally {
          if (probeRequest.current === controller) {
            probeRequest.current = null;
            probeActive.current = false;
          }
        }
      }
      const formBusy = busy || probe.status === 'pending';
      const probeFeedback = probe.status === 'pending' ? h('p', { id: `${id}-test-result`, role: 'status' }, t('testing'))
        : probe.status === 'success' ? h('div', { id: `${id}-test-result`, role: 'status', className: 'maze-sql-feedback maze-sql-test-result' }, h('p', { className: 'maze-sql-success' }, t('testSuccess')))
        : probe.status === 'failed' ? h('div', { id: `${id}-test-result`, role: 'alert', className: 'maze-sql-feedback maze-sql-test-result' }, h('p', { className: 'maze-sql-error' }, t(testFailureKeys[probe.code] || 'testFailed'))) : null;
      const group = (key, ...children) => h('div', { className: 'maze-sql-group', role: 'group', 'aria-labelledby': `${id}-${key}` },
        h('strong', { id: `${id}-${key}` }, t(key)), ...children);
      return h('form', { className: 'maze-sql-detail', onSubmit: onSave, 'aria-busy': formBusy, 'aria-labelledby': `${id}-edit` },
        h('h3', { id: `${id}-edit` }, editing ? `${t('editTitle')}: ${editing}` : t('add')),
        h('div', { className: 'maze-sql-fields', inert: formBusy ? true : undefined },
          field(t('alias'), aliasError || t('aliasHint'), input('name', { required: true, maxLength: 48, pattern: '[\\p{L}][\\p{L}\\p{N}_\\-]{0,47}', 'aria-describedby': `${id}-alias`, 'aria-invalid': aliasError ? true : undefined, ref: aliasInput })),
          field(t('engine'), null, h('select', { value: draft.engine, onChange: event => change('engine', event.target.value) },
            ...Object.entries(engineNames).map(([engine, text]) => h('option', { key: engine, value: engine }, text))))),
        h('div', { className: 'maze-sql-editor-groups', inert: formBusy ? true : undefined },
          group('settings', h('div', { className: 'maze-sql-fields' }, ...(draft.engine === 'sqlite' ? [field(t('file'), null, input('file', { required: true, maxLength: 512 }), true)] : [
            field(t('host'), null, input('host', { required: true, maxLength: 512 })),
            field(t('port'), null, input('port', { type: 'number', min: 1, max: 65535, placeholder: draft.engine === 'mysql' ? '3306' : '5432' })),
            field(t('user'), null, input('user', { required: true, maxLength: 512, autoComplete: 'off' })),
            field(t('database'), null, input('database', { required: true, maxLength: 512 })),
            field(t('password'), draft.hasPassword && !draft.clearPassword ? t('savedPasswordHint') : draft.clearPassword ? t('clearPasswordHint') : t('passwordHint'),
              input('password', { type: 'password', maxLength: 4096, autoComplete: 'new-password', spellCheck: false, autoCapitalize: 'off', autoCorrect: 'off',
                placeholder: draft.hasPassword && !draft.clearPassword ? t('savedPasswordPlaceholder') : undefined,
                disabled: !!draft.clearPassword, 'aria-describedby': `${id}-password` }), true),
            draft.hasPassword ? h('label', { className: 'maze-sql-check maze-sql-password-clear', style: { gridColumn: '1/-1' } },
              h('input', { type: 'checkbox', checked: !!draft.clearPassword, onChange: event => change('clearPassword', event.target.checked) }), t('clearPassword')) : null,
            field(t('passwordEnv'), t('passwordEnvHint'), input('passwordEnv', { pattern: '[A-Za-z_][A-Za-z0-9_]{0,127}', maxLength: 128, autoComplete: 'off', 'aria-describedby': `${id}-env` }), true),
          ]))),
          group('accessSettings', draft.engine === 'sqlite' ? null : check('tls'), check('allowWrite'))),
        feedback,
        probeFeedback,
        h('div', { className: 'maze-sql-actions' }, button(t('cancel'), () => { probeRequest.current?.abort(); onCancel(); }, { disabled: busy }),
          button(t(probe.status === 'pending' ? 'testing' : 'test'), runProbe, { disabled: busy || blocked || probe.status === 'pending', 'aria-describedby': probe.status === 'idle' ? undefined : `${id}-test-result` }),
          h('button', { className: 'maze-sql-button maze-sql-primary', type: 'submit', disabled: formBusy || blocked }, t(writing ? 'saving' : 'save'))));
    }
    function payload(draft) {
      const common = { name: draft.name.trim(), engine: draft.engine, allowWrite: !!draft.allowWrite };
      if (common.engine === 'sqlite') return { connection: { ...common, file: draft.file.trim() } };
      const connection = { ...common, host: draft.host.trim(), user: draft.user.trim(), database: draft.database.trim(), tls: !!draft.tls,
        ...(draft.port === '' || draft.port == null ? {} : { port: Number(draft.port) }),
        ...(draft.passwordEnv?.trim() ? { passwordEnv: draft.passwordEnv.trim() } : {}) };
      // Never trim a password. The draft stays in component memory only and
      // is cleared when the form closes; saved values never return to it.
      return { connection, ...(typeof draft.password === 'string' && draft.password.length > 0 ? { password: draft.password } : {}),
        ...(draft.hasPassword && draft.clearPassword ? { clearPassword: true } : {}) };
    }
    async function requestConfig(request, t) {
      let response;
      try {
        response = await fetch('api/mazewei-sql.config', {
          method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
          headers: { 'Content-Type': 'application/json', 'X-Maze-Sql-Config': '1' },
          body: JSON.stringify(request), signal: AbortSignal.timeout(20000),
        });
      } catch { throw configError(request.action === 'list' ? 'failure' : 'uncertain', t); }
      const value = await response.json().catch(() => null);
      if (!response.ok) {
        const key = response.status === 401 || response.status === 403 ? 'access'
          : value?.code === 'duplicate-alias' ? 'duplicate'
          : value?.code === 'connection-not-found' ? 'missing'
          : value?.code === 'config-unavailable' ? 'unavailable'
          : value?.code === 'credential-unavailable' ? 'credentialUnavailable' : null;
        throw key ? configError(key, t) : new Error(value?.message || `${t('failure')} (${response.status})`);
      }
      if (!Array.isArray(value?.connections)) throw configError(request.action === 'list' ? 'failure' : 'uncertain', t);
      return value;
    }
    async function requestConnectionTest(data, original, signal) {
      let response;
      try {
        response = await fetch('api/mazewei-sql.config', {
          method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
          headers: { 'Content-Type': 'application/json', 'X-Maze-Sql-Config': '1' },
          body: JSON.stringify({ action: 'test', ...data, ...(original ? { original } : {}) }),
          signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
        });
      } catch (error) {
        throw Object.assign(new Error('Connection test did not complete.'), { code: error?.name === 'TimeoutError' ? 'timeout' : 'testRequestFailed' });
      }
      const value = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) throw Object.assign(new Error('Connection test was not authorized.'), { code: 'access' });
        if (response.status === 429) throw Object.assign(new Error('Connection test capacity reached.'), { code: 'busy' });
        if (value?.code === 'invalid-config') throw Object.assign(new Error('Connection test draft was invalid.'), { code: 'invalid' });
        throw Object.assign(new Error('Connection test did not complete.'), { code: 'testRequestFailed' });
      }
      if (typeof value?.ok !== 'boolean') throw Object.assign(new Error('Connection test returned an invalid result.'), { code: 'testRequestFailed' });
      if (value.ok) return { ok: true };
      return { ok: false, code: typeof value.code === 'string' && Object.hasOwn(testFailureKeys, value.code) ? value.code : 'failed' };
    }
    function configError(code, t) { return Object.assign(new Error(t(code)), { code }); }
    function Panel({ t, api, onWriting }) {
      const [state, setState] = React.useState({ records: null, pending: false, error: '', notice: '' });
      const [writing, setWriting] = React.useState(false);
      const [blocked, setBlocked] = React.useState(false);
      const [draft, setDraft] = React.useState(null);
      const [remove, setRemove] = React.useState(null);
      const [refresh, setRefresh] = React.useState(0);
      const busy = React.useRef(false);
      const focusAfter = React.useRef(null);
      const addButton = React.useRef(null);
      const controls = React.useRef(null);
      const cancelRemove = React.useRef(null);
      const restoreFocus = React.useRef(null);
      const loadGeneration = React.useRef(0);
      React.useEffect(() => {
        const generation = ++loadGeneration.current;
        setState({ records: null, pending: true, error: '', notice: '' });
        Promise.resolve().then(() => api.list()).then(result => {
          if (generation === loadGeneration.current) setState({ records: result.connections, pending: false, error: '', notice: '' });
        }).catch(error => {
          if (generation === loadGeneration.current) setState({ records: null, pending: false, error: error.message || t('failure'), notice: '' });
        });
        return () => { loadGeneration.current++; };
      }, [api, refresh]);
      React.useLayoutEffect(() => {
        if (remove) cancelRemove.current?.focus();
        else if (!draft && restoreFocus.current) {
          const target = restoreFocus.current;
          restoreFocus.current = null;
          (target.isConnected && !target.disabled ? target : addButton.current?.disabled ? controls.current : addButton.current)?.focus();
        }
      }, [draft, remove]);
      function clearForm() {
        restoreFocus.current = focusAfter.current;
        setDraft(null); setRemove(null);
        setState(current => current.errorCode === 'duplicate' ? { ...current, error: '', errorCode: undefined } : current);
      }
      function openForm(event, record) {
        focusAfter.current = event.currentTarget;
        setState(current => ({ ...current, error: '', notice: '' }));
        setRemove(null);
        setDraft({ original: record?.name, value: { ...emptyDraft(), ...record } });
      }
      async function mutate(operation, notice) {
        if (busy.current || blocked) return;
        busy.current = true;
        setWriting(true);
        onWriting?.(true);
        const generation = loadGeneration.current;
        setState(current => ({ ...current, pending: true, error: '', notice: '' }));
        try {
          const result = await operation();
          if (generation !== loadGeneration.current) return;
          setState({ records: result.connections, pending: false, error: '', notice: t(result.cleanupPending ? 'cleanupPending' : notice) });
          clearForm();
        } catch (error) {
          if (generation === loadGeneration.current) {
            if (error.code === 'missing' || error.code === 'uncertain') setBlocked(true);
            setState(current => ({ ...current, pending: false, error: error.message || t('failure'), errorCode: error.code }));
          }
        } finally { busy.current = false; setWriting(false); onWriting?.(false); }
      }
      async function reloadList() {
        if (busy.current) return;
        const generation = loadGeneration.current;
        busy.current = true;
        setState(current => ({ ...current, pending: true, error: '', notice: '' }));
        try {
          const { connections } = await api.list();
          if (generation === loadGeneration.current) {
            setBlocked(false);
            setState({ records: connections, pending: false, error: '', notice: t('reloaded') });
          }
        } catch (error) {
          if (generation === loadGeneration.current) setState(current => ({ ...current, pending: false, error: error.message }));
        } finally { busy.current = false; }
      }
      function save(event) {
        event.preventDefault();
        return mutate(() => api.save(draft.original, payload(draft.value)), 'saved');
      }
      const editMode = !!(draft || remove);
      const aliasError = draft && state.errorCode === 'duplicate' ? state.error : '';
      function updateDraft(key, value) {
        if (key === 'name' && aliasError) setState(current => ({ ...current, error: '', errorCode: undefined }));
        setDraft(current => ({ ...current, value: { ...current.value, [key]: value, ...(key === 'engine' ? { port: '' } : {}) } }));
      }
      const reloadPending = !!state.records && state.pending && !writing;
      const feedback = aliasError ? null : reloadPending ? h('div', { className: 'maze-sql-feedback' }, h('p', { role: 'status' }, t('reloading')))
        : state.error || state.notice ? h('div', { className: 'maze-sql-feedback' },
        h('p', { role: state.error || state.notice === t('cleanupPending') ? 'alert' : 'status', className: state.error || state.notice === t('cleanupPending') ? 'maze-sql-error' : state.notice === t('reloaded') ? undefined : 'maze-sql-success' }, state.error || state.notice),
        state.error && (!state.records || blocked) ? button(t(state.records ? 'refresh' : 'retry'), state.records ? reloadList : () => setRefresh(value => value + 1), { className: 'maze-sql-quiet', disabled: state.pending }) : null) : null;
      return h('div', { className: 'maze-sql-workspace' },
        !editMode ? feedback : null,
        h('div', { className: 'maze-sql-layout', 'data-editing': editMode ? '' : undefined },
          h('section', { className: 'maze-sql-list-pane', 'aria-label': t('list') },
            h('div', { className: 'maze-sql-toolbar', tabIndex: -1, ref: controls },
              h('div', { className: 'maze-sql-list-title' }, h('h3', null, t('list')), state.records ? h('small', { className: 'maze-sql-count' }, state.records.length) : null),
              state.records ? button(t('add'), event => openForm(event), { ref: addButton, className: 'maze-sql-primary', disabled: state.pending || blocked || editMode || state.records.length >= 40 }) : null,
              state.records?.length >= 40 ? h('small', null, t('max')) : null),
            state.records?.length > 0 ? h('ul', { className: 'maze-sql-list', 'aria-label': t('list'), tabIndex: editMode ? 0 : undefined },
          ...state.records.map(record => h('li', { className: 'maze-sql-row', key: record.name, 'data-selected': (draft?.original ?? remove) === record.name ? '' : undefined },
            h('div', { className: 'maze-sql-row-text' }, h('strong', null, record.name), h('small', null, engineNames[record.engine])),
            h('small', { className: 'maze-sql-access', 'data-writable': record.allowWrite ? '' : undefined }, t(record.allowWrite ? 'writable' : 'readOnly')),
            h('div', { className: 'maze-sql-actions' },
              button(t('edit'), event => openForm(event, record), { className: 'maze-sql-quiet', 'aria-label': `${t('edit')} ${record.name}`, disabled: state.pending || blocked || editMode }),
              button(t('remove'), event => {
                focusAfter.current = event.currentTarget;
                setDraft(null); setRemove(record.name);
                setState(current => ({ ...current, error: '', notice: '' }));
              }, { className: 'maze-sql-quiet', 'aria-label': `${t('remove')} ${record.name}`, disabled: state.pending || blocked || editMode }))))) : null,
            state.records?.length === 0 ? h('div', { className: 'maze-sql-empty' }, h('strong', null, t('emptyTitle')), editMode ? null : h('p', null, t('empty'))) : null,
            !state.records && !state.error ? h('div', { className: 'maze-sql-loading' }, h('p', { role: 'status' }, t('loading')),
              h('span', { className: 'maze-sql-skeleton', 'aria-hidden': true }), h('span', { className: 'maze-sql-skeleton', 'aria-hidden': true })) : null),
          draft ? h(ConnectionForm, { key: draft.original ? `edit:${draft.original}` : 'create', draft: draft.value, update: updateDraft, busy: state.pending, writing, blocked, aliasError, onSave: save, onCancel: clearForm, editing: draft.original, feedback, t, api }) : null,
          remove ? h('section', { className: 'maze-sql-detail' }, h('h3', null, t('removeTitle')), h('p', null, h('strong', null, remove)), h('p', null, t('removeHint')), feedback,
            h('div', { className: 'maze-sql-actions' }, button(t('cancel'), clearForm, { ref: cancelRemove, disabled: state.pending }),
              button(t(writing ? 'removing' : 'remove'), () => mutate(() => api.remove(remove), 'removed'), { className: 'maze-sql-danger', disabled: state.pending || blocked }))) : null),
      );
    }
    return {
      inject: ['slots', 'locale', 'sidebarRightTabs'],
      apply(ctx) {
        const t = ctx.locale.bind(namespace);
        const subscribe = listener => ctx.locale.subscribe(listener);
        const snapshot = () => ctx.locale.getSnapshot();
        ctx.effect(() => ctx.locale.register(namespace, 'en', en));
        ctx.effect(() => ctx.locale.register(namespace, 'zh', zh));
        ctx.inject(['inputTriggers'], triggerCtx => {
          triggerCtx.effect(() => triggerCtx.get('inputTriggers').registerSource(createMentionSource(t)), 'Maze SQL database mentions');
        });
        function useLocale() { React.useSyncExternalStore(subscribe, snapshot); return t; }
        const api = {
          list: () => requestConfig({ action: 'list' }, t),
          save: (name, data) => requestConfig(name ? { action: 'update', name, ...data } : { action: 'create', ...data }, t),
          remove: name => requestConfig({ action: 'remove', name }, t),
          test: (data, original, signal) => requestConnectionTest(data, original, signal),
        };
        function Header({ t, title, children }) {
          return h('header', { className: 'maze-sql-head' },
            h('div', null, h('h2', { id: title }, t('title')), h('p', null, t('intro'))), children);
        }
        function ManagementPage({ compact = false } = {}) {
          const t = useLocale();
          const title = React.useId();
          return h('div', { className: compact ? 'maze-sql-page maze-sql-right-page' : 'maze-sql-page' }, h('style', null, css),
            h('section', { className: 'maze-sql-panel', 'aria-labelledby': title }, h(Header, { t, title }), h(Panel, { t, api })));
        }
        function RightSidebarPage() { return h(ManagementPage, { compact: true }); }
        function DatabaseIcon({ size = 18, className }) {
          return h('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false, className },
            h('ellipse', { cx: 12, cy: 5.5, rx: 7, ry: 3 }),
            h('path', { d: 'M5 5.5v6c0 1.66 3.13 3 7 3s7-1.34 7-3v-6' }),
            h('path', { d: 'M5 11.5v6c0 1.66 3.13 3 7 3s7-1.34 7-3v-6' }));
        }
        const panelId = 'mazewei-sql';
        const rightTabId = '@mazewei7956/dsh-sql';
        const rightTabKind = 'mazewei-database';
        function PluginConfig({ view }) {
          const t = useLocale();
          return view === 'summary' ? t('intro') : h('section', { className: 'maze-sql-panel' },
            h('style', null, css), h(Header, { t }), h(Panel, { t, api }));
        }
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: panelId, order: 35, label: () => t('title'), locale: namespace,
        }, DatabaseIcon));
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: panelId, locale: namespace }, ManagementPage));
        ctx.slots.inject('plugins.row.config', () => ctx.slots.register({ name: 'plugins.row.config', key: '@mazewei7956/dsh-sql#mazewei-sql' }, PluginConfig));
        // The right sidebar owns navigation, tabs, and tab persistence. Contribute
        // a guide entry and its body through the public registry and keyed slot.
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: rightTabId, kind: rightTabKind, priority: 'extension', title: () => t('title'),
          guide: [{ id: 'manage', order: 35, title: () => t('title'), description: () => t('intro'), icon: DatabaseIcon }],
        }), 'Maze SQL right sidebar tab');
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
          { name: 'sidebar.right.pane.tab', key: rightTabId, locale: namespace }, RightSidebarPage,
        )), 'Maze SQL right sidebar tab body');
      },
    };
  },
});
