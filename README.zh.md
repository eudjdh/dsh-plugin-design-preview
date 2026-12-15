# dsh-plugin-design-preview

DSH Web 的设计稿预览插件：设计稿会作为**对话回复里的内嵌卡片**出现，带设备框、元素标注，以及兼容 Codex 的变体轮播和设计控件；右栏的标签页保留为直接打开文件时的兜底。

内置示例是 **Aurora 星图 · 运营看板**：左侧导航、KPI 卡、收入趋势、渠道占比、订单表和团队动态，带 **21 个实时 Tweak 控件**。写一个自包含的 `*.design.html`，让 Agent 展示它，然后像审阅截图一样在回复里审阅——点选元素、留下批注，再把整份意见一次填进聊天输入框。

![Aurora 星图 · 运营看板](docs/images/design-preview.png)

## 环境要求

- DSH Web `0.3.0-rc.2` 或 0.3.x 内的更新版本（插件声明 `engines.dsh: "^0.3.0-rc.2"`）。
  客户端预览运行在 React 19 上，读取标准的 `useTheme` 槽位属性，并跟随 DSH 的 Node.js 要求（`^24.22.3 || >=26.13.1`）。
- `pnpm`（`corepack enable pnpm`）。
- Chromium 内核浏览器。

## 安装

仓库已公开。直接从 GitHub 的 release tag 安装；`dsh plugin add` 会安装依赖并选中 bundle，这个脚本负责执行并校验选中结果：

```bash
corepack enable pnpm

# 从 release tag 安装
node scripts/install.mjs --profile web \
  --spec "git+https://github.com/eudjdh/dsh-plugin-design-preview.git#v0.4.0"

# 或本地开发时用 link
node scripts/install.mjs --profile web \
  --spec "link:/absolute/path/to/this/repo"
```

脚本会执行 `dsh plugin --profile web add <spec>`，并确保包名出现在
`$DSH_HOME/profiles/web/package.json` 的 `dsh.profile.bundles` 中。重启一次
`dsh web`，之后改动会热更新。

基于 git 的安装请用 CLI：Web 端的安装对话框在净化环境里运行包管理器。

## 使用

示例文件是 [`designs/aurora-dashboard.design.html`](designs/aurora-dashboard.design.html)。可以让 Agent 展示这个文件，或让它按同样的风格写一份新的。

1. 让 Agent 写一份设计稿；它会在回复末尾追加一个 `design-preview` 围栏，卡片就直接出现在回复里（内置 skill 会教它格式）。
2. 在回复里审阅这张卡片：
   - **设备**：铺满 / 390×844 / 768×1024 / 1280×800，支持缩放和适配宽度。
   - **标注**：点击元素添加批注。点「返回交互」或按 Esc，可继续使用设计稿里的按钮、筛选和切换。
   - **批注**：新批注记录当时的视口、主题、变体和设计控件值，定位时恢复这些设置。目标无法唯一定位时，可以用「重新选点」保留原批注文字。每个文件版本各自保存批注，升级前保存的未分版本批注可从「旧版批注」导入。
   - **复制批注**：用「复制 Markdown」导出反馈。浏览器无法写入存储时，预览会提示改动暂时留在当前页面，并提供重试保存和复制入口。
   - **设计控件**：Tweak 面板。Aurora 示例声明了 3 组共 21 个控件：
     - **页面外观**：主题色、圆角、界面密度、字号缩放、卡片风格、侧栏、团队动态、主视觉渐变、指标迷你图。
     - **收入趋势**：图表类型（面积/柱状/折线）、时间范围（7/30/90 天）、图表高度、目标线、网格、图表色、图例。
     - **最近订单**：显示行数、行密度、客户头像、来源列、订单状态筛选。
   - **发送到对话**：按钮在批注面板底部，点击后把整理好的 Markdown 填入聊天输入框。
   - **展开**：把卡片放大到视口的 75%，再点一次收起。
3. 同一个文件也可以直接在右栏的「设计稿预览」标签里打开（兜底）。普通 `.html` 仍走内置预览；在该 Tab 的右键菜单里选「以设计稿预览打开」即可切到本插件。

### 对话内卡片

卡片由助手回复里的 `design-preview` 围栏渲染。Aurora 示例用的是：

````
```design-preview
path: designs/aurora-dashboard.design.html
title: Aurora 星图 · 运营看板
```
````

围栏正文是相对工作区根目录的路径；也可以写可选的 `title: ...`、`height: 360-900`，或一个带 `path`、`title`、`height` 的 JSON 对象。围栏正文不是工作区 `.html` 路径时退回普通代码块；路径合法但文件不存在时，卡片显示带「重试」的错误。卡片属于回复的一部分，所以刷新、恢复和 fork 都会从会话日志里还原它；窗口重新获得焦点时卡片会重读文件，工具栏里也有「重新加载」。

同一条路径的卡片会读取该文件的当前内容。需要对照两轮设计时，可以分别保存 `login.design.html` 和 `login-v2.design.html`，让每条回复引用各自的文件。

卡片的宽度就是对话列宽度。展开只增加高度、不增加宽度——需要更宽时请收起右侧栏，或点卡片头部的「在右栏打开」用完整的「设计稿预览」标签查看。

### 设计稿可以用的东西

- 自包含 HTML/CSS/JS；片段（不带 `<html>`）或完整文档都行。标签页、筛选、开关等内联 JavaScript 会在沙箱里执行——主要交互要做成真的，不要只做静态截图。
- 白名单 CDN：`cdn.tailwindcss.com`、`cdn.jsdelivr.net`、`unpkg.com`、`esm.sh`、`fonts.googleapis.com`、`fonts.gstatic.com`。
- `.viz-carousel` + `data-variant` 子元素——前后按钮、计数、命名选择器由预览提供（Aurora 示例没有用轮播，功能仍可用）。
- `new Tweak({ container, onChange })`——设计稿只声明控件，面板由预览渲染。Aurora 示例用了 3 组 21 个控件，覆盖页面外观、实时图表和表格筛选。
- `window.openai`——`theme`、`widgetState`/`setWidgetState`、`sendFollowUpMessage`、`openExternal`。

设计稿可以用 `openai.setWidgetState` 记录页内筛选或导航状态，并通过 `openai:set_globals` 的 `detail.globals.widgetState` 在定位批注时恢复 UI。插件会在逐条反馈中列出当时的 Tweak 值。Widget 状态保存在本地，用于恢复设计稿。

### 不做什么

- 不加载同目录的 `.css`/`.js`、CSS `url()` 资源、ES module 相对导入或运行时 `fetch`。检测到相对资源会提示，并可一键切到内置 HTML 预览。
- 不预览 dev server / localhost，不做浏览器自动化，不截图。
- 超过 32 MiB 的文件拒绝读取；非 UTF-8 会明确报错。
- 对话内卡片只读取围栏指向的工作区 HTML 文件，不会把设计稿粘进消息，也不会执行围栏里的其他内容。

### 主题

预览会用 DSH 主题强制设定 `color-scheme`，所以 `light-dark()` 和
`data-dsh-theme` 都跟随应用。CSS 的 `@media (prefers-color-scheme)` 任何宿主都无法覆盖——它仍然跟随操作系统——因此设计稿应使用 `light-dark()` 或
`[data-dsh-theme="dark"]`。

### 语言

预览自身的界面——工具条、面板、横幅、Toast、对话内卡片的头部和反馈模板——默认 **中文**，可在工具条最右侧的语言选择器切换为 English，选择按浏览器保存。设计稿通过 `Tweak` 提供的标签（`aria-label`、控件标签、下拉选项）属于设计内容，保持作者写法；生成时请使用用户的语言。

## 安全

设计稿是不可信内容。`design-preview` 围栏只提供一个工作区路径，文件通过 Session 授权的 workspace-files Remote 读取。设计稿在 `sandbox="allow-scripts"`（没有 `allow-same-origin`）的
iframe 里运行，拿不到应用 DOM、cookie、存储或 DSH API。CSP 只放行白名单 CDN，并设置
`connect-src 'none'`，因此帧内没有 `fetch`、XHR 或 WebSocket 出网。插件本身不向任何地方发送数据。

脚本预览遵循 DSH 的「开发者工具」设置；关闭时 Tab 会说明原因，而不是偷偷执行脚本。

遇到「能显示但不能操作」时，可以展开相对资源提示查看文件路径。如果出现「标注和设计控件未连接」，点「重试」重建预览。

## 开发

```bash
npm install
npm run build        # 生成 lib/index.js 与 lib/client.js
npm run watch        # 改动重建，client-HMR 自动替换
npm run typecheck
npm test
npm run e2e          # 用临时 profile 跑无头端到端
```

e2e 在独立的临时 DSH profile 和工作区中运行，复制 Aurora 示例及边界测试文件，并生成一个小型轮播示例。`--home <目录>` 指定临时目录的父目录，`--keep` 保留本次运行创建的目录。脚本会导入一段固定的助手回复，测试对话卡片和右栏的交互及共享批注，无需调用模型。测试还覆盖批注的版本切换、Tab 菜单入口、非法 UTF-8、完整文档和相对资源兜底。DSH 0.3 起，DeepSeek 聊天记录的导入入口在「设置 → 通用 → 数据管理」（账户菜单 → 设置 → 通用 → 导入 → 上传 ZIP 文件）；e2e 已跟随该路径。

`lib/` 是刻意提交的：Git 依赖由 pnpm 安装，而 pnpm 会拦截依赖的构建脚本，所以仓库必须自带构建产物。**不要**加 `prepare` 脚本。

### 适配新的 DSH

```bash
node scripts/check-dsh.mjs --version 0.3.0-rc.2
```

脚本把目标版本的类型包装进 `.compat/`，跑类型检查和单测，能发现服务、slot、签名的重命名；之后按计划里的运行时清单走一遍：

1. 让 Agent 写一份设计稿，确认回复里出现 `design-preview` 卡片；
2. 直接打开一个 `*.design.html`，确认右栏标签兜底；
3. 打开普通 `.html`，用「以设计稿预览打开」；
4. 在两种承载面里各标注一个元素并发送反馈；
5. 切换明暗，确认 `light-dark()` 设计稿跟随；
6. 新会话里确认 `dsh-design-mockup` skill 出现。

契约变了，改动应集中在 `src/client/platform.ts` 或 `src/client/bridge/`。

## 许可

MIT
