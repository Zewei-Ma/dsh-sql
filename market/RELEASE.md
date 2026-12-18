# 发布与 DSH 市场投稿

## 1. 校验和打包

使用符合 `engines.node` 的 Node.js，在本项目根目录运行：

```sh
npm ci --ignore-scripts
npm test
npm audit --omit=dev
npm pack --dry-run
npm pack
```

在「数据库管理」表单中用合成 SQLite 草稿验证「测试连接」：有效文件返回只读检查成功；不存在或损坏的文件返回对应类别；测试后确认没有保存新连接。远程连接另验证环境变量未设置、证书不匹配和错误认证的提示，以及密码输入为掩码、已保存密码不回传、留空保留、替换和移除旧凭据、失败的配置写入不会留下可见记录。确认纯查看页面和模型工具结果中不含密码值。在 Web 对话输入 `@db:`，检查「数据库管理」分组、键盘选择和 `@db:合成连接别名` 的发送内容。用中文别名 `本地合成数据库` 核对中文可保存、可选择，且 `@db:本地合成数据库` 原样发送。确认仅选中时不发起数据库操作，原生文件和会话提及仍可用。

验证包中有宿主和浏览器入口、三个引擎使用的运行时模块、SQLite Worker、补丁、图标、中英文详情和许可证。正式发布前，用打包结果在 DSH `0.3.0-rc.3` 的独立测试配置中试装：检查左侧主导航的「数据库管理」入口和右侧栏入口列表中的同名入口都能打开管理页，切换语言后名称同步，并确认插件组件的「配置」入口仍可用。用表单保存一条合成 SQLite 连接并重新打开核对，然后在工具中检查连通、列出表、执行只读查询。要验证生产环境的 MySQL/PostgreSQL，请分别检查 TLS 与数据库最小权限账号下的真实连接。

不改动当前 DSH profile 的宿主冒烟测试（真实 Cordis / DSH 工具注册与执行组件，不含界面渲染）：

```sh
npm install --ignore-scripts --no-package-lock --no-save --prefix .verify-dsh-rc3 @deepseek-ai/cordis@4.2.1 @deepseek-ai/dsh-tools@0.3.0-rc.3 @deepseek-ai/dsh-tool-registry-native@0.3.0-rc.3 ./mazewei7956-dsh-sql-0.3.1.tgz
node market/verify-host.mjs
```

## 2. 公开仓库和 npm

- 推送源码到公开仓库 `https://github.com/Zewei-Ma/dsh-sql`，设置 GitHub 主题 `dsh-plugin`。若使用不同仓库地址，同时修改 `package.json` 的 `repository` 和投稿文件的 `url`、`name`、文件名。
- 用拥有 `@mazewei` 发布权限的 npm 身份发布；本地 `pack` 成功不等于有权限发布。如果 npm 要求双因素认证或可信发布，按账户策略完成。

```sh
npm whoami
npm publish --access public --dry-run
npm publish --access public
npm view @mazewei7956/dsh-sql@0.3.1 version repository.url
```

## 3. 提交市场目录

按 [awesome-dsh-plugin 贡献指南](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)，公开仓库创建满一天后，向目录仓库提交一个 PR：把 `market/Zewei-Ma__dsh-sql.yml` 放到目录仓库的 `data/plugins/Zewei-Ma__dsh-sql.yml`。不要手改目录生成的 README，也不要添加 `npm:` 字段。目录通过 npm 的 `repository` 关联发布包；如果无法从源码安装，按指南通过 GitHub Release 提供 `.tgz` 并配置 `tarball:`。

原版已经被收录，投稿需说明可验证的区别：使用 DSH 插槽提供连接表单，仅允许宿主所有者的已认证 Web 客户端访问配置接口；读取以数据库只读模式或事务为基础；写入默认关闭并使用当前 DSH 审批服务逐次确认。提交实际试装证据，不把这些差异表述为市场已同意收录。
