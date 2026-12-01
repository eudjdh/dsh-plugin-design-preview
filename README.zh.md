# dsh-plugin-design-preview

DSH Web 右栏的设计稿预览插件：设备框、元素标注，以及兼容 Codex 的变体轮播和设计控件。

写一个自包含的 `*.design.html`，像审阅截图一样审阅设计稿——点选元素、留下批注，然后把整份意见一次填进聊天输入框。

![设计稿预览](docs/images/design-preview.png)

## 环境要求

- DSH Web `0.2.1-rc.3`（插件声明 `engines.dsh: ">=0.2.1-rc.3 <0.3.0-0"`）。
- `pnpm`（`corepack enable pnpm`）。
- Chromium 内核浏览器。

## 安装

插件通过私有 Git 仓库分发。`dsh plugin add` 会安装依赖并选中 bundle；这个脚本负责执行并校验选中结果：

```bash
corepack enable pnpm

# 从 tag 安装
node scripts/install.mjs --profile web \
  --spec "git+ssh://git@github.com/<you>/dsh-plugin-design-preview.git#v0.1.0"

# 或本地开发时用 link
node scripts/install.mjs --profile web \
  --spec "link:/absolute/path/to/this/repo"
```

脚本会执行 `dsh plugin --profile web add <spec>`，并确保包名出现在
`$DSH_HOME/profiles/web/package.json` 的 `dsh.profile.bundles` 中。重启一次
`dsh web`，之后改动会热更新。

私有仓库请用 CLI 安装：Web 端的安装对话框在净化环境里运行包管理器，通常拿不到 SSH agent。

## 使用

1. 让 Agent 写一份设计稿，它会生成 `login.design.html`（内置 skill 会教它格式）。
2. 在「工作区文件」里点击，或从交付卡片打开。以 `.design.html` 结尾的文件会进入「设计稿预览」。
3. 审阅：
   - **设备**：铺满 / 390×844 / 768×1024 / 1280×800，支持缩放和适配宽度。
   - **标注**：点击元素添加批注，Esc 退出。
   - **批注**：编辑、定位、删除；按文件持久化。
   - **设计控件**：设计稿用 `Tweak` 声明的滑块、颜色、开关和下拉。
   - **发送到对话**：按钮在批注面板底部，点击后把整理好的 Markdown 填入聊天输入框。
4. 普通 `.html` 仍走内置预览；在 Tab 的右键菜单里选「以设计稿预览打开」即可切到本插件。

### 设计稿可以用的东西

- 自包含 HTML/CSS/JS；片段（不带 `<html>`）或完整文档都行。
- 白名单 CDN：`cdn.tailwindcss.com`、`cdn.jsdelivr.net`、`unpkg.com`、`esm.sh`、`fonts.googleapis.com`、`fonts.gstatic.com`。
- `.viz-carousel` + `data-variant` 子元素——前后按钮、计数、命名选择器由预览提供。
- `new Tweak({ container, onChange })`——设计稿只声明控件，面板由预览渲染。
- `window.openai`——`theme`、`widgetState`/`setWidgetState`、`sendFollowUpMessage`、`openExternal`。

### 不做什么

- 不加载同目录的 `.css`/`.js`、CSS `url()` 资源、ES module 相对导入或运行时 `fetch`。检测到相对资源会提示，并可一键切到内置 HTML 预览。
- 不预览 dev server / localhost，不做浏览器自动化，不截图。
- 超过 32 MiB 的文件拒绝读取；非 UTF-8 会明确报错。

### 主题

预览会用 DSH 主题强制设定 `color-scheme`，所以 `light-dark()` 和
`data-dsh-theme` 都跟随应用。CSS 的 `@media (prefers-color-scheme)` 任何宿主都无法覆盖——它仍然跟随操作系统——因此设计稿应使用 `light-dark()` 或
`[data-dsh-theme="dark"]`。

### 语言

预览自身的界面——工具条、面板、横幅、Toast 和反馈模板——默认 **中文**，可在工具条最右侧的语言选择器切换为 English，选择按浏览器保存。设计稿通过 `Tweak` 提供的标签（`aria-label`、控件标签、下拉选项）属于设计内容，保持作者写法；生成时请使用用户的语言。

## 安全

设计稿是不可信内容。它在 `sandbox="allow-scripts"`（没有 `allow-same-origin`）的
iframe 里运行，拿不到应用 DOM、cookie、存储或 DSH API。CSP 只放行白名单 CDN，并设置
`connect-src 'none'`，因此帧内没有 `fetch`、XHR 或 WebSocket 出网。插件本身不向任何地方发送数据。

脚本预览遵循 DSH 的「开发者工具」设置；关闭时 Tab 会说明原因，而不是偷偷执行脚本。

## 开发

```bash
npm install
npm run build        # 生成 lib/index.js 与 lib/client.js
npm run watch        # 改动重建，client-HMR 自动替换
npm run typecheck
npm test
npm run e2e          # 用临时 profile 跑无头端到端
```

`lib/` 是刻意提交的：Git 依赖由 pnpm 安装，而 pnpm 会拦截依赖的构建脚本，所以仓库必须自带构建产物。**不要**加 `prepare` 脚本。

### 适配新的 DSH

```bash
node scripts/check-dsh.mjs --version 0.2.2
```

脚本把目标版本的类型包装进 `.compat/`，跑类型检查和单测，能发现服务、slot、签名的重命名；之后按计划里的运行时清单走一遍：

1. 打开一个 `*.design.html`，确认渲染与刷新；
2. 打开普通 `.html`，用「以设计稿预览打开」；
3. 标注一个元素并发送反馈；
4. 切换明暗，确认 `light-dark()` 设计稿跟随；
5. 新会话里确认 `dsh-design-mockup` skill 出现。

契约变了，改动应集中在 `src/client/platform.ts` 或 `src/client/bridge/`。

## 许可

MIT
