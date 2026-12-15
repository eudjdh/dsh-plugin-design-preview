# dsh-plugin-design-preview

DSH Web 的设计稿预览与审阅回路插件：设计稿会作为**对话回复里的内嵌卡片**出现，带设备框、元素标注，以及兼容 Codex 的变体轮播和设计控件；右栏的标签页保留为直接打开文件时的兜底。

预览以审阅为先：紧凑头部显示版本、设备/主题、审阅状态和最新代理备注；浮动工具栏可以画框、箭头和画笔；批注支持回复线程、解决/重新打开、代理备注，以及按内容版本记录的历史、差异和恢复。Agent 通过 `design_preview` 工具读取同一份审阅状态并作答，还可以用 `design_preview_qa` 视觉检查工具（无头 Chromium 截图 + 控制台错误、异常、横向溢出和资源加载检查）验证实际渲染结果。

内置示例是 **Aurora 星图 · 运营看板**：左侧导航、KPI 卡、收入趋势、渠道占比、订单表和团队动态，带 **21 个实时 Tweak 控件**。写一个自包含的 `*.design.html`，让 Agent 展示它，然后像审阅截图一样在回复里审阅——点选元素或在预览上直接画，在回复线程里讨论，把已修好的批注标记为已解决，再把待处理的意见一次填进聊天输入框。

![Aurora 星图 · 运营看板](docs/images/design-preview.png)

## 环境要求

- DSH Web `0.3.0-rc.2` 或 0.3.x 内的更新版本（插件声明 `engines.dsh: "^0.3.0-rc.2"`）。
  客户端预览运行在 React 19 上，读取标准的 `useTheme` 槽位属性，并跟随 DSH 的 Node.js 要求（`^24.22.3 || >=26.13.1`）。
- `pnpm`（`corepack enable pnpm`）。
- Chromium 内核浏览器。视觉检查工具还需要运行 `dsh web` 的宿主机上有 Chromium 可执行文件：它会自动发现 Playwright 的 Chromium 缓存和常见的 Chrome/Chromium/Edge 安装，也可以用 `DSH_DESIGN_PREVIEW_CHROMIUM` 指定路径（或执行 `npx playwright-core install chromium`）。

## 安装

仓库已公开。直接从 GitHub 的 release tag 安装；`dsh plugin add` 会安装依赖并选中 bundle，这个脚本负责执行并校验选中结果：

```bash
corepack enable pnpm

# 从 release tag 安装
node scripts/install.mjs --profile web \
  --spec "git+https://github.com/eudjdh/dsh-plugin-design-preview.git#v0.5.0"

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
2. 在回复里审阅这张卡片（或在右栏审阅同一个文件）：
   - **审阅头部**：标题、版本徽标（`v1`、`v2`…）、设备 · 主题、审阅状态（还没有批注 / 草稿中 / 审阅中 / 已全部解决 / 代理等待中）、同步状态（已同步 / 连接中 / 仅本地）、最新代理备注，以及批注/版本/代理备注三个面板入口。
   - **审阅 / 交互模式**：**标注**模式下点选元素、绘制标注；**返回交互**模式下像用户一样操作设计稿。`R` 切换，`Esc` 逐级退出。
   - **标注工具栏**：选元素、框选、箭头、画笔、截图 / 标注图，以及撤销。在预览区域内拖拽即可绘制；图形按标注时视口的 CSS 像素保存。工具栏只在审阅模式且帧桥接已连接时出现。
   - **草稿与发送反馈**：点选元素或画出的图形先成为草稿。「添加」把草稿提交到审阅（同步到宿主并在列表和标注图里显示）；「发送到对话」会自动带上有效草稿，然后把所有**待处理**批注填进聊天输入框。已解决的批注不会发送；「复制 Markdown」只导出当前审阅内容。
   - **批注**：每条批注保留定位标记、元素快照、标注时的视图（视口、主题、变体、Tweak 值和交互，定位时恢复这些设置）、标注证据和回复线程。可以回复、带说明地解决或重新打开；列表可按 全部 / 待处理 / 已解决 筛选。元素无法唯一定位时，用「重新选点」保留原批注文字。
   - **标注证据**：带图形或元素框的批注会显示缩略图。对话框按标注时的视口渲染 SVG（元素框和图形），支持下载 SVG/PNG 和复制图片。预览运行在沙箱里，无法截取设计像素；实际渲染截图由 Agent 的视觉检查工具完成。
   - **代理备注**：Agent 针对某个内容版本写下的备注，最新在前，显示版本、最新标记和解决的批注；最新备注也会出现在头部。
   - **版本**：按内容版本列出历史（最新在前），显示版本号、批注数和已解决数。打开某个版本只读查看它的批注、代理备注以及与当前审阅的差异（当前新增、旧版遗留、已解决、重新打开、新增回复、修改、代理备注）。可以在旧版本里重新打开一条已解决的批注，或把旧版本的待处理批注带回当前版本。
   - **快捷键**：`R` 审阅/交互 · `C` 批注 · `V` 版本 · `N` 代理备注 · `P` 选元素 · `B` 框选 · `A` 箭头 · `F` 画笔 · `S` 截图 · `Esc` 取消或关闭；输入文本时忽略。
   - **设备**：铺满 / 390×844 / 768×1024 / 1280×800，支持缩放和适配宽度。Tweak 面板保留 Aurora 示例的三组 21 个控件：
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

卡片的宽度就是对话列宽度。展开只增加高度、不增加宽度——需要更宽时请收起右侧栏，或点卡片头部的「在右栏打开」用完整的「设计稿预览」标签查看。卡片和右栏的「设计稿预览」标签共享同一个工作区文件的批注与审阅状态。

### 审阅回路与 Agent

浏览器 UI 通过 `design-preview` 会话命令（`ctx.remote.commands.execute`）调用宿主；Agent 调用 `design_preview` 工具。两者写入同一个宿主审阅存储，不存在第二套操作路径。

`design_preview({ action, designPath, ... })`：

| 动作 | 作用 |
| --- | --- |
| `read` | 返回某个版本的批注、回复线程、解决状态、图形、代理备注、版本和在线状态；省略 `revision` 时读取最新的真实版本。 |
| `wait` | 阻塞等待用户下一次反馈改变审阅状态（新增/修改批注、回复、解决/重新打开、代理备注或版本），或等待 `timeoutMs`（1–600 秒，默认 120 秒）。等待期间把设计标记为 `listening`；被唤醒后返回 `waiting: false` 和新状态。「发送到对话」、回复或解决都会唤醒它。 |
| `reply` | 在批注线程里追加 Agent 回复（`commentId`、`text`）。 |
| `resolve` | 解决或重新打开批注（`commentIds`，可选 `note`，`reopen: true`）；记录 `resolvedBy: "agent"` 和说明。 |
| `note` | 给当前版本写代理备注（改了什么），可同时解决 `commentIds` 指定的批注；备注会出现在头部和代理备注面板。 |
| `versions` | 列出设计稿的版本历史。 |

- `designPath` 可以传 Agent 写文件时用的工作区路径（例如 `designs/aurora-dashboard.design.html`），也可以传浏览器同步时使用的绝对路径；两者会解析到同一个存储键。
- 省略 `revision`（或传 `"current"`）都指向最新的真实版本，不会创建占位状态；查看旧版本时请显式传 `revision`。
- 推荐流程：发布设计稿 → `read` → 用户审阅期间 `wait` → 按反馈修改文件 → 用 `note` 写明改动并解决对应批注 → 再 `read` 确认新版本并继续 `wait`。内置 `dsh-design-mockup` skill 会教给模型这套流程。
- 在线状态只记录数量：`viewers`、`visible` 和未提交草稿数，不保存草稿内容。`wait` 未结束时 `listening` 为 true。

### 视觉检查工具

`design_preview_qa({ path, viewport, theme, fullPage })` 用无头 Chromium 渲染工作区里的一个 HTML 文件，返回文字报告和 PNG 截图。

- **视口**：`desktop` 1280×800、`tablet` 768×1024、`mobile` 390×844。
- **主题**：`light` 或 `dark`（模拟 `prefers-color-scheme`、强制 `color-scheme`，与预览的 `light-dark()` 行为一致）。
- **截图范围**：默认只截视口；`fullPage: true` 截取整个可滚动页面。
- **检查项**：控制台错误、未捕获页面异常、加载失败/HTTP 错误的子资源、加载失败或未完成的图片、指定宽度下的横向溢出（含越界元素列表），以及页面加载超时。结果包含 `ok` 和各项原始列表/计数。
- **图片**：结果先返回文字报告，再返回一个 `ImageBlock`，其附件来自 DSH 的 `attachments` 服务。附件服务不可用或拒绝图片时，检查结果仍会返回，PNG 保存到 `$DSH_HOME/cache/design-preview/qa`。
- **Chromium**：用 `DSH_DESIGN_PREVIEW_CHROMIUM` 指定 Chrome/Chromium 可执行文件，或交给自动发现（Playwright 缓存、系统 Chrome/Chromium/Edge）。

在声称视觉修复完成前，先用它验证设计稿（包括内置示例）；`ok` 为 false 时按失败列表逐项排查。

### 存储与同步

- **宿主审阅存储**：`$DSH_HOME/cache/design-preview/reviews.json`。按设计稿绝对路径分组，再按内容版本保存：每个版本的批注（文字、元素快照、标注视图、图形、回复、解决状态）、代理备注、在线状态和 `listening`；每个设计稿还有一份版本账本（最多保留 40 个版本），记录版本号、批注/解决数和更新时间。写入是原子的，浏览器刷新和宿主重启后仍然保留。
- **浏览器本地副本**：预览把批注列表保存在 `localStorage`，按文件**和内容版本**区分（`dsh.designPreview.comments:<key>`），所以编辑即时生效、离线也可用。浏览器在打开、窗口获得焦点、打开审阅面板以及主动审阅期间合并宿主管理的字段（回复、解决、代理备注、版本）。宿主命令不可用时，头部显示「仅本地」并提供重试；改动先落在本地，服务恢复后再推送。
- **内容版本**：修改设计稿内容会开始新版本（`v1` → `v2` → …），新版本有独立的批注列表；旧批注保留在「版本」里，可按需重新打开或恢复到当前版本。浏览器 UI 和 Agent 工具操作的是同一个版本。
- **标注证据**保存在客户端（按几何信息生成 SVG/PNG）；QA 截图保存在 DSH 附件存储（或上面的 QA 缓存目录）。
- 草稿内容不会上传到宿主，只上报草稿数量作为在线状态。

### 设计稿可以用的东西

- 自包含 HTML/CSS/JS；片段（不带 `<html>`）或完整文档都行。标签页、筛选、开关等内联 JavaScript 会在沙箱里执行——主要交互要做成真的，不要只做静态截图。
- 白名单 CDN：`cdn.tailwindcss.com`、`cdn.jsdelivr.net`、`unpkg.com`、`esm.sh`、`fonts.googleapis.com`、`fonts.gstatic.com`。
- `.viz-carousel` + `data-variant` 子元素——前后按钮、计数、命名选择器由预览提供（Aurora 示例没有用轮播，功能仍可用）。
- `new Tweak({ container, onChange })`——设计稿只声明控件，面板由预览渲染。Aurora 示例用了 3 组 21 个控件，覆盖页面外观、实时图表和表格筛选。
- `window.openai`——`theme`、`widgetState`/`setWidgetState`、`sendFollowUpMessage`、`openExternal`。

设计稿可以用 `openai.setWidgetState` 记录页内筛选或导航状态，并通过 `openai:set_globals` 的 `detail.globals.widgetState` 在定位批注时恢复 UI。插件会在逐条反馈中列出当时的 Tweak 值。Widget 状态保存在本地，用于恢复设计稿。

### 不做什么

- 不加载同目录的 `.css`/`.js`、CSS `url()` 资源、ES module 相对导入或运行时 `fetch`。检测到相对资源会提示，并可一键切到内置 HTML 预览。
- 不预览 dev server / localhost。
- 预览沙箱本身不截取设计像素：标注证据由元素框和图形几何生成；渲染截图来自 `design_preview_qa`。
- 超过 32 MiB 的文件拒绝读取；非 UTF-8 会明确报错。
- 对话内卡片只读取围栏指向的工作区 HTML 文件，不会把设计稿粘进消息，也不会执行围栏里的其他内容。
- 审阅在线状态只记录数量（查看者、可见性、草稿数）；不做多人协同编辑或共享光标。

### 主题

预览会用 DSH 主题强制设定 `color-scheme`，所以 `light-dark()` 和
`data-dsh-theme` 都跟随应用。CSS 的 `@media (prefers-color-scheme)` 任何宿主都无法覆盖——它仍然跟随操作系统——因此设计稿应使用 `light-dark()` 或
`[data-dsh-theme="dark"]`。

### 语言

预览自身的界面——头部、标注工具栏、面板、横幅、Toast、对话内卡片的头部和反馈模板——默认 **中文**，可在工具条最右侧的语言选择器切换为 English，选择按浏览器保存。设计稿通过 `Tweak` 提供的标签（`aria-label`、控件标签、下拉选项）属于设计内容，保持作者写法；生成时请使用用户的语言。

## 安全

设计稿是不可信内容。`design-preview` 围栏只提供一个工作区路径，文件通过 Session 授权的 workspace-files Remote 读取。设计稿在 `sandbox="allow-scripts"`（没有 `allow-same-origin`）的
iframe 里运行，拿不到应用 DOM、cookie、存储或 DSH API。CSP 只放行白名单 CDN，并设置
`connect-src 'none'`，因此帧内没有 `fetch`、XHR 或 WebSocket 出网。插件本身不向任何地方发送数据。

脚本预览遵循 DSH 的「开发者工具」设置；关闭时 Tab 会说明原因，而不是偷偷执行脚本。

视觉检查工具在一个独立的无头 Chromium 页面里打开设计稿，它没有 DSH 会话或 API 权限；页面会加载设计稿自己引用的资源，因此对来源不可信的设计稿仍需保持和普通浏览器同等的谨慎。审阅批注、线程、备注和 QA 截图都保存在 DSH 宿主机（`$DSH_HOME`）；附加到工具结果的 QA 截图由 DSH 的附件服务保存。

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

e2e 在独立的临时 DSH profile 和工作区中运行，复制 Aurora 示例、审阅回路与 QA 夹具和边界测试文件。`--home <目录>` 指定临时目录的父目录，`--keep` 保留本次运行创建的目录。脚本会导入一段固定的助手回复，测试对话卡片和右栏的交互及共享批注，无需调用模型。DSH 0.3 起，DeepSeek 聊天记录的导入入口在「设置 → 通用 → 数据管理」（账户菜单 → 设置 → 通用 → 导入 → 上传 ZIP 文件）；导入后会出现带「完成」按钮的结果对话框，e2e 会关闭它，并处理引导弹层、编辑框上方的模式提示，以及审阅 UI 和探针命令在聊天里产生的 `command/run` + `command/done` 行。DSH 0.3 有时要刷新页面后才会列出刚导入的会话，e2e 在需要时会自动刷新。

脚本还会导入一个在内存中生成的审阅回路会话导出（用不压缩的 store 方式写 ZIP，不改动仓库里的夹具）；它的回复里展示审阅夹具卡片，e2e 把卡片在右栏打开，并在该真实会话里执行工具和 QA 命令。e2e 保留 0.4.0 的覆盖（Aurora 渲染与交互、Tweak 控件、轮播、按版本保存的批注、存储恢复、边界夹具、Tab 菜单、对话内卡片），并在专用夹具上运行审阅回路：

- **审阅优先 UI**：头部、审阅状态、同步状态、模式切换与标注工具栏、批注/版本/代理备注面板、筛选和标注证据对话框。
- **标注与草稿**：在同一草稿上画框、箭头、画笔，上报在线草稿数；验证「添加」与「发送到对话」的区别以及填入输入框的 Markdown。
- **线程与解决**：用户和 Agent 回复、带说明的解决、带说明的重新打开，以及每一步的宿主存储检查。
- **Agent 工具**：测试专用的 `e2e-tool` 会话命令（只在临时 profile 的 `--patch` 覆盖层里注入）通过 `ctx.tools.execute` 调用真实注册的 `design_preview` 和 `design_preview_qa` 工具，无需模型调用；覆盖 `read`、`versions`、`reply`、`resolve`、`reopen`、`note`、`wait`/`listening`（由用户回复唤醒）、工作区相对路径和省略版本。
- **版本**：真实修改文件内容产生带独立批注的 `v2`；夹具再通过 `design-preview` 命令同步一个旧版本，验证版本列表、所有差异分组、旧版本内重新打开、恢复到当前版本，以及只读查看当前版本。
- **视觉检查**：一次干净的 Aurora 运行（检查通过 + PNG 附件写入 DSH 附件存储），以及一个故意触发控制台错误、未捕获异常、资源加载失败、图片失败和横向溢出的夹具。
- **宿主状态**：检查审阅存储文件中浏览器的绝对设计路径键、真实版本键（无占位）、版本、回复、解决状态和备注。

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
5. 画框/箭头/画笔并添加，在线程里回复，解决/重新打开，查看代理备注；
6. 让 Agent 对审阅执行 `read`/`wait`/`note`/`resolve`，确认 UI 随之更新；
7. 检查「版本」的差异、重新打开和恢复；
8. 对一个干净设计和一个有问题的设计运行 `design_preview_qa`，检查图片；
9. 切换明暗，确认 `light-dark()` 设计稿跟随；
10. 新会话里确认 `dsh-design-mockup` skill 出现。

契约变了，改动应集中在 `src/client/platform.ts`、`src/client/bridge/` 或 `src/host/` 里的结构化适配层。

## 许可

MIT
