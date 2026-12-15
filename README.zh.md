# dsh-plugin-design-preview

DSH Web 的设计稿预览与审阅回路插件：设计稿会作为**对话回复里的内嵌卡片**出现，带设备框、元素标注，以及兼容 Codex 的变体轮播和设计控件；右栏的标签页保留为直接打开文件时的兜底。

预览以审阅为先：紧凑头部显示版本、设备/主题、审阅状态和最新代理备注；浮动工具栏可以画框、箭头和画笔；批注支持回复线程、解决/重新打开、代理备注，以及按内容版本记录的历史、差异和恢复。Agent 通过 `design_preview` 工具读取同一份审阅状态并作答，还可以用 `design_preview_qa` 视觉检查工具（无头 Chromium 截图 + 控制台错误、异常、横向溢出、资源加载和可访问性检查）验证实际渲染结果。

v0.6 增加了完整的 **Tweak 工作室**（撤销/重做、对比/默认值、JSON 与链接分享、把当前控件状态存入批注）、**设计纵深**（多屏幕设计与可点击原型、组件状态、设计令牌）、**工作区审阅镜像**（浏览器读取状态不再在对话里留下 `design-preview` 命令行）、QA 的 WCAG 可访问性检查，以及关键界面状态的**截图回归基线**。

内置示例是 **Aurora 星图 · 运营看板**：左侧导航、KPI 卡、收入趋势、渠道占比、订单表和团队动态，带 **21 个实时 Tweak 控件**，并有三个屏幕（总览 / 订单 / 分析）、四种组件状态（default / loading / empty / error）和 CSS/属性设计令牌。写一个自包含的 `*.design.html`，让 Agent 展示它，然后像审阅截图一样在回复里审阅——点选元素或在预览上直接画，试试状态和屏幕，在回复线程里讨论，把已修好的批注标记为已解决，再把待处理的意见一次填进聊天输入框。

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
  --spec "git+https://github.com/eudjdh/dsh-plugin-design-preview.git#v0.6.0"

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
   - **批注**：每条批注保留定位标记、元素快照、标注时的视图（视口、主题、变体、屏幕、组件状态、Tweak 值和交互，定位时恢复这些设置）、标注证据和回复线程。可以回复、带说明地解决或重新打开；列表可按 全部 / 待处理 / 已解决 筛选。元素无法唯一定位时，用「重新选点」保留原批注文字。
   - **标注证据**：带图形或元素框的批注会显示缩略图。对话框按标注时的视口渲染 SVG（元素框和图形），支持下载 SVG/PNG 和复制图片。预览运行在沙箱里，无法截取设计像素；实际渲染截图由 Agent 的视觉检查工具完成。
   - **代理备注**：Agent 针对某个内容版本写下的备注，最新在前，显示版本、最新标记和解决的批注；最新备注也会出现在头部。
   - **版本**：按内容版本列出历史（最新在前），显示版本号、批注数和已解决数。打开某个版本只读查看它的批注、代理备注以及与当前审阅的差异（当前新增、旧版遗留、已解决、重新打开、新增回复、修改、代理备注）。可以在旧版本里重新打开一条已解决的批注，或把旧版本的待处理批注带回当前版本。
   - **快捷键**：`R` 审阅/交互 · `C` 批注 · `V` 版本 · `N` 代理备注 · `P` 选元素 · `B` 框选 · `A` 箭头 · `F` 画笔 · `S` 截图 · `Esc` 取消或关闭；输入文本时忽略。Tweak 工作室里支持 Ctrl/⌘+Z 撤销、Shift+Ctrl/⌘+Z 或 Ctrl+Y 重做、Esc 关闭、Tab 留在对话框内。标注证据对话框是模态的，打开时聚焦关闭按钮，Esc 关闭后把焦点还给缩略图。
   - **设备**：铺满 / 390×844 / 768×1024 / 1280×800，支持缩放和适配宽度。
   - **屏幕与原型**：设计稿声明屏幕后，工具条下方会出现屏幕栏（Aurora：总览 / 订单 / 分析），包含上一个/下一个、`1 / 3` 计数和历史**返回**。帧内 `data-dp-goto` 链接或 `a[href="#screen"]` 可点击切换并压入历史；审阅模式下这些点击会被当作标注选点而不会跳转。批注记录当前屏幕，定位或返回预览视图时恢复。详见[设计纵深](#设计纵深屏幕原型状态与令牌)。
   - **组件状态**：声明 `data-dp-states` 的设计稿会显示状态选择器（Aurora：default / loading / empty / error）。切换状态会重新渲染画面、跨屏幕保持，错误状态提供重试；批注记录当前状态，定位时恢复。
   - **设计令牌**：**设计令牌**按钮打开令牌面板：CSS `--dp-token-*` 属性、`data-dp-tokens` 属性令牌和只读的 Tweak 当前值。可编辑值（简单 `#rrggbb` 显示取色器）、复制/导出 JSON、粘贴并应用 JSON，或重置为设计稿声明的令牌；无效 JSON 会被拒绝且不会改动画面。
   - **Tweak 工作室**：**设计控件**按钮打开完整工作室，保留 Aurora 示例的三组 21 个控件：
      - **页面外观**：主题色、圆角、界面密度、字号缩放、卡片风格、侧栏、团队动态、主视觉渐变、指标迷你图。
      - **收入趋势**：图表类型（面积/柱状/折线）、时间范围（7/30/90 天）、图表高度、目标线、网格、图表色、图例。
      - **最近订单**：显示行数、行密度、客户头像、来源列、订单状态筛选。
     滑块同时提供范围与数字输入，颜色同时提供取色器与十六进制输入；每次修改都会进入撤销历史（按钮 + Ctrl/⌘+Z / Shift+Ctrl/⌘+Z 或 Ctrl+Y），连续的滑块/输入修改会合并成一步；**全部复位**与每组**复位**可恢复默认值。**JSON** 导出/导入/下载控件状态，**链接**把改动后的控件编码进 URL hash，**对比**把当前值与设计稿默认值做差异、预览默认值，并捕获 A/B 快照（同时恢复变体）。**存入批注**把当前 Tweak/控件状态写进当前批注或草稿，定位时恢复。详见 [Tweak 工作室](#tweak-工作室)。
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

### Tweak 工作室

**设计控件**打开一个对话框（`role="dialog"`，打开后焦点进入、Tab 被限制在框内、Esc 关闭并把焦点还给触发按钮）。它保留 Codex 兼容的旧界面（`.dp-tweaks`、`.dp-tweak-group`、相同的控件顺序：第一个 range = 圆角、第一个 color = 主题色、第一个 checkbox = 团队动态、第 4 个 `select` = 图表类型、最后一个 `select` = 订单状态、每组**复位**、关闭按钮**关闭**），并增加：

- **撤销 / 重做**：工具条按钮以及 Ctrl/⌘+Z / Shift+Ctrl/⌘+Z（Ctrl+Y 也可重做）。600ms 内连续的滑块、数字和十六进制修改合并成一步；在文本输入、textarea 和 select 中不触发快捷键。
- **复位**：**全部复位**恢复所有控件；每组保留自己的**复位**。复位也会压入撤销历史。
- **双输入**：滑块的 range 与数字输入、颜色的取色器与十六进制输入双向同步；滑块数值会按声明的 min/max 收敛。
- **对比**：列出与设计稿默认值不同的控件；可预览默认值（预览时暂停编辑，退出后恢复当前值）；可捕获快照 A（当前值 + 变体）用于比较或恢复。
- **JSON**：导出可读文档 `{"v":1,"design":"<basename>","tokens"?:{...},"tweaks":{"<controlId>":value,...},"screen"?:...,"state"?:...}`（2 空格缩进；下载文件名为 `<stem>-tweaks.json`），支持复制、从文件导入和粘贴应用。也接受旧版/紧凑格式（`{version:1,design?,controls:{...}}`、`{v:1,d,c}`）；未知控件忽略、滑块收敛、select 校验、颜色统一为小写 `#rrggbb`。状态消息包括 `已应用 N 项，忽略 M 项。`、`JSON 格式无效。`、`JSON 中没有匹配的控件。`、`已复制 JSON`。
- **链接**：把改动后的控件编码进 URL hash `#dp-tweak=<base64url(UTF-8 JSON {v:1,d,c})>`，保留 query 和其他 hash 参数。载荷带有设计稿 basename，只有与当前设计稿匹配时才应用；也接受 `?dp-tweak=` 以及原始/百分号编码的 JSON。打开该区域时地址栏跟随当前状态；**复制链接**复制 URL，**从 URL 移除**清除它。打开或粘贴匹配的链接会恢复控件并提示 `已从链接恢复 N 项设计控件`；超过 4096 个编码字符时提示改用 JSON 导出。hash 不会发送到服务器。
- **存入批注**：有活动草稿或选中的批注时，**存入批注**把当前 Tweak 与控件状态写进批注的 `interaction`（提示 `已把当前设计控件捕获到批注 N` / `草稿`）；定位该批注时恢复。没有目标时按钮禁用并显示 `未选中目标`。

工作室宽 360px，头部固定、控件区滚动；窄面板下变成底部抽屉。带草稿打开工作室时，关闭后会回到草稿/批注面板。

### 设计纵深：屏幕、原型、状态与令牌

当帧桥接上报纵深数据时，工具条下方会出现紧凑的纵深栏，宿主渲染对应控件。设计稿通过声明式属性选择启用；单屏简单设计稿不需要任何改动。

**屏幕与原型**

- 根元素声明 `data-dp-screens="switch"` 与 `data-dp-screens-layout`（例如 `switch`）；每个画板是 `[data-dp-screen="<id>"][data-dp-screen-label="<label>"]`。同一时间只显示一个屏幕；根元素带 `data-dp-screen-active`，画板带 `data-dp-screen-active="true|false"`。
- 宿主纵深栏：`[data-dp-screens]`，包含命名项 `[data-dp-screen-item="id"]`（`aria-pressed`）、上一个/下一个（`[data-dp-screen-prev|next]`）、`1 / 3` 计数（`[data-dp-screen-count]`）和返回历史（`[data-dp-screen-back]`，历史起点禁用）。
- 帧内原型链接使用 `data-dp-goto="<id>"` 或 `a[href="#<id>"]`，会压入历史；宿主的屏幕项/上一个/下一个也压入历史，内容修改/重新加载会重置历史。**审阅**模式下这些点击被当作标注选点——屏幕不跳转，并在该元素上创建草稿批注。
- 批注记录 `view.screen` 与 `view.state`；定位时切换到记录的屏幕/状态，**返回预览视图**恢复定位前的屏幕/状态。定位标记（pins）也会把这些字段带给 Agent 读取。

**组件状态**

- 在设计稿根元素声明 `data-dp-states="default,loading,empty,error"`，并用 `data-dp-state` 暴露当前状态。宿主显示 `[data-dp-states-selector]`，其中 `<select data-dp-state-select>` 切换后发送 `state-set`，同步 `data-dp-state` 与选择器的 `data-dp-state-active`。
- 状态在屏幕间全局保持；Aurora 在非 default 状态显示 `#au-state-banner` 与确定文案，错误状态提供 `#au-state-retry`，订单行在加载/空/错误状态下替换为对应文案。

**设计令牌**

- `:root` 上的 CSS 自定义属性 `--dp-token-*`（Aurora 使用 `light-dark()` 值）和/或属性 JSON `data-dp-tokens='{"color-chart":"#16b8a6","shadow-card":"...","motion-fast":"0.15s"}'` 会成为可编辑令牌；设计稿照常用 `var(--accent)`、`var(--dp-token-color-ok, 回退值)` 读取。Tweak 控件在「Tweak 当前值」下以只读的 `tweak.<group>.<control>` 列出。
- **设计令牌**打开 `.dp-tokens[data-dp-tokens-panel][role="dialog"]`：按组显示行（`[data-dp-token="<id>"]`，`data-dp-token-source="css|attribute|tweak"`）、色块、文本输入（`[data-dp-token-input]`，简单 `#rrggbb` 另有颜色输入），以及 JSON 文档 `{"v":1,"tokens":{"--dp-token-...":"..."}}` 的导出/复制/应用/重置/刷新操作。编辑后立即更新帧内 `:root` 属性及派生颜色（如状态/涨跌色）；无效 JSON 提示 `JSON 无效：...` 且不改动画面；重置恢复设计稿值。包含 `;`、`{`、`}` 或换行的值会被拒绝。令牌修改只作用于预览，不会写回设计稿文件。

**Aurora 示例**

`designs/aurora-dashboard.design.html` 现在包含 `总览`、`订单`、`分析` 三个屏幕、全部四种状态、原型链接（总览 → 订单 → 分析 → 返回）、完整订单列表上的状态筛选、20 个可编辑令牌（17 个 CSS + 3 个属性）以及原有的 21 个 Tweak 控件。默认渲染在桌面/平板/手机上通过结构与可访问性 QA；订单/分析屏幕由 e2e 交互检查和 `screens-prototype` 截图基线覆盖。

### 可访问性

- **键盘与焦点**：审阅快捷键（`R C V N P B A F S Esc`）在输入时忽略；`Esc` 按「工具 → 重新选点 → 令牌 → 审阅模式 → 打开的浮层」逐级退出。Tweak 工作室限制 Tab、Esc 关闭并把焦点还给触发按钮。标注证据预览是模态的（`role="dialog"`、`aria-modal="true"`），聚焦关闭按钮，Esc 关闭后把焦点还给缩略图。头部、标注工具栏、屏幕、状态、令牌与工作室控件都提供 `aria-label`、`aria-pressed`/`aria-expanded`/`aria-keyshortcuts` 和可见焦点环。
- **移动端 / 窄面板**：审阅浮层使用容器查询：底部批注抽屉、紧凑标注工具栏、隐藏的工具条文字、底部抽屉式的 Tweak/令牌面板；390×844 视口下的对话内卡片由 `mobile` e2e 检查（无横向溢出、工具栏标签、24px 最小目标、Esc 分层）与 `mobile` 截图基线覆盖。
- **自动化检查**：`design_preview_qa` 报告 WCAG AA 对比度、24px 最小目标尺寸（附 44px 触控建议）、图片 alt 问题和字体加载；详见[视觉检查工具](#视觉检查工具)。自动化结果是回归保护，不是完整 WCAG 审计：动态/悬停状态和非活动屏幕不会被扫描，仍需人工审阅。

### 审阅回路与 Agent

浏览器 UI 读取状态/版本时优先使用**工作区审阅镜像**（见[存储与同步](#存储与同步)），写入则通过 `design-preview` 会话命令（`ctx.remote.commands.execute`）调用宿主；Agent 调用 `design_preview` 工具。两者写入同一个宿主审阅存储，不存在第二套操作路径。`wait` 仍走命令（长轮询），镜像缺失或损坏时会透明回退到命令。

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
- 浏览器的读取（挂载、焦点/可见性、浮层或草稿打开时的轮询、版本详情、同步前预读）通过 DSH 的 workspace-files Remote 读取镜像，因此不会在对话里新增 `design-preview` 命令行；写入（`sync`、`thread`、`resolve`、防抖的 `presence`）与 `wait` 仍走命令并产生命令行。
- 宿主环境变量 `DSH_DESIGN_PREVIEW_MIRROR=0` 可关闭镜像写入用于回退测试；删除或损坏镜像也会走命令回退，下一次写入会重建镜像。

### 视觉检查工具

`design_preview_qa({ path, viewport, theme, fullPage })` 用无头 Chromium 渲染工作区里的一个 HTML 文件，返回文字报告和 PNG 截图。

- **视口**：`desktop` 1280×800、`tablet` 768×1024、`mobile` 390×844。
- **主题**：`light` 或 `dark`（模拟 `prefers-color-scheme`、强制 `color-scheme`，与预览的 `light-dark()` 行为一致）。
- **截图范围**：默认只截视口；`fullPage: true` 截取整个可滚动页面。
- **检查项**：控制台错误、未捕获页面异常、加载失败/HTTP 错误的子资源、加载失败或未完成的图片、指定宽度下的横向溢出（含越界元素列表）、页面加载超时，以及下面的可访问性检查。结果包含 `ok` 和各项原始列表/计数。
- **可访问性**（`value.accessibility`，必需）：
  - **对比度**：可见文本满足 WCAG AA：普通文本 4.5:1、大号文本 3.0:1（≥24px，或 ≥18.66px 粗体）。条目包含选择器、文本、前景/背景色、四舍五入到两位的比值、字号、要求比值、大号标记和字重；列表最多 12 条，真实总数在 `counts.contrastFailures`。
  - **目标尺寸**：可见交互元素至少 24×24 CSS px（行内文字链接跳过）；条目包含选择器、可选标签、rect 和 `threshold: 24`。`touchGuidance` 报告 `{ minimum: 24, recommended: 44, underRecommended }`，其中 `underRecommended` 统计小于 44px 触控建议的控件；它只是建议，不会导致失败。列表最多 10 条，真实总数在 `counts.smallTargets`。
  - **图片 alt**：标记缺少 `alt`、链接内图片的空 `alt`、无名称的 `role="img"`；链接外的装饰性 `alt=""` 允许。`counts.imageAltIssues`，最多列出 10 条。
  - **字体**：标记 `@font-face` 加载失败，以及声明字体族但计算样式回退（`document.fonts.check`）的文本；通用/系统字体栈不会误报。`counts.fontIssues`，最多列出 10 条。
  - `checks` 与工具参数保持不变；**只有全部结构检查通过且四类可访问性计数均为 0 时 `ok` 才为 true**。文字报告在适用时增加 `Contrast failures`、`Small targets`、`Touch guidance:`、`Image alt issues`、`Font issues` 段落，并在 `FAILED — ...` 标题中点名；干净运行包含 `Accessibility: contrast, target sizes, image alt, and fonts passed.`。
- **图片**：结果先返回文字报告，再返回一个 `ImageBlock`，其附件来自 DSH 的 `attachments` 服务。附件服务不可用或拒绝图片时，检查结果仍会返回，PNG 保存到 `$DSH_HOME/cache/design-preview/qa`。
- **Chromium**：用 `DSH_DESIGN_PREVIEW_CHROMIUM` 指定 Chrome/Chromium 可执行文件，或交给自动发现（Playwright 缓存、系统 Chrome/Chromium/Edge）。
- **范围**：QA 只扫描指定视口/主题下**实际渲染**的页面。隐藏内容——包括多屏幕设计里非活动的屏幕（`[hidden]`）——以及悬停/动态状态会被跳过；要检查另一个屏幕，请先把它切成活动屏幕（或像 e2e 对 Aurora 订单/分析屏幕那样，用交互检查和截图基线覆盖）。

在声称视觉修复完成前，先用它验证设计稿（包括内置示例）；`ok` 为 false 时按失败列表逐项排查。内置 Aurora 示例在桌面/浅色、桌面/深色、平板/浅色和手机/浅色下均干净（可访问性计数全 0；16–17 个控件低于 44px 触控建议，仅作提示）。

### 存储与同步

- **工作区审阅镜像**：宿主每次写入设计稿审阅状态（`sync`、thread、resolve、note、presence）时，都会把该设计稿的条目原子地镜像到设计稿旁：`<designDir>/.design-preview/<basename>.review.json`，格式 `{v:1, designPath, versions, states}`（`states` 按内容版本键控）。浏览器通过 Session 的 workspace-files Remote 从该文件读取状态和版本详情，因此挂载/焦点/轮询/版本读取不会新增 `design-preview` 命令行。镜像缺失、不可读或损坏时会回退到命令；下一次写入会重建镜像。镜像写入是尽力而为的（目录不可写不会影响命令/工具路径），内容包含批注、回复线程、解决状态、代理备注和在线计数——不包含草稿文字或标注证据。`DSH_DESIGN_PREVIEW_MIRROR=0` 可关闭宿主的镜像写入以测试回退。
- **宿主审阅存储**：`$DSH_HOME/cache/design-preview/reviews.json`。按设计稿绝对路径分组，再按内容版本保存：每个版本的批注（文字、元素快照、标注视图、图形、回复、解决状态）、代理备注、在线状态和 `listening`；每个设计稿还有一份版本账本（最多保留 40 个版本），记录版本号、批注/解决数和更新时间。写入是原子的，浏览器刷新和宿主重启后仍然保留。
- **浏览器本地副本**：预览把批注列表保存在 `localStorage`，按文件**和内容版本**区分（`dsh.designPreview.comments:<key>`），所以编辑即时生效、离线也可用。浏览器在打开、窗口获得焦点、打开审阅面板以及主动审阅期间合并宿主管理的字段（回复、解决、代理备注、版本）。宿主命令不可用时，头部显示「仅本地」并提供重试；改动先落在本地，服务恢复后再推送。审阅读取优先走镜像（见上）；写入和 `wait` 仍走命令。
- **内容版本**：修改设计稿内容会开始新版本（`v1` → `v2` → …），新版本有独立的批注列表；旧批注保留在「版本」里，可按需重新打开或恢复到当前版本。浏览器 UI 和 Agent 工具操作的是同一个版本。
- **标注时的视图**：批注保留视口、主题、变体、屏幕、组件状态、Tweak 值和控件状态，定位时恢复；把 Tweak 状态存入批注会把控件值写进批注的 `interaction`（含定位用的绑定键）。捕获的 Tweak/链接状态本身不存到宿主；链接状态在存入批注前只存在于浏览器 URL hash。
- **标注证据**保存在客户端（按几何信息生成 SVG/PNG）；QA 截图保存在 DSH 附件存储（或上面的 QA 缓存目录）。
- 草稿内容不会上传到宿主，只上报草稿数量作为在线状态。

### 设计稿可以用的东西

- 自包含 HTML/CSS/JS；片段（不带 `<html>`）或完整文档都行。标签页、筛选、开关等内联 JavaScript 会在沙箱里执行——主要交互要做成真的，不要只做静态截图。
- 白名单 CDN：`cdn.tailwindcss.com`、`cdn.jsdelivr.net`、`unpkg.com`、`esm.sh`、`fonts.googleapis.com`、`fonts.gstatic.com`。
- `.viz-carousel` + `data-variant` 子元素——前后按钮、计数、命名选择器由预览提供（Aurora 示例没有用轮播，功能仍可用）。
- `new Tweak({ container, onChange })`——设计稿只声明控件，面板由预览渲染。Aurora 示例用了 3 组 21 个控件，覆盖页面外观、实时图表和表格筛选。
- **屏幕/画板**——根元素 `data-dp-screens="switch"`，画板 `[data-dp-screen="<id>"][data-dp-screen-label="<label>"]`（同一时间只显示一个）；`data-dp-goto="<id>"` 或 `a[href="#<id>"]` 可点击切换并压入历史。审阅模式下宿主会把这些点击用于标注。原型历史是会话内的，不是 URL 路由，也不会跨刷新保留。
- **组件状态**——设计稿根元素声明 `data-dp-states="default,loading,empty,error"`，用 `data-dp-state` 反映当前状态；宿主渲染选择器并跨屏幕保持。各状态的具体文案由设计稿决定（Aurora 用横幅和订单行文案）。
- **设计令牌**——`:root` 上的 CSS 自定义属性 `--dp-token-*`（主题相关值使用 `light-dark()`）和/或 `data-dp-tokens='{"color-chart":"#16b8a6",...}'`，设计稿通过 `var(...)` 使用；Tweak 控件在令牌面板中只读列出。编辑令牌只更新预览的 `:root`，不会改写设计稿文件。
- **共享设置 JSON**——令牌面板和 Tweak 工作室接受组合文档 `{v:1, tokens?, tweaks?, screen?, state?}`；导入时会在可用范围内同时应用令牌、Tweak 值、屏幕和状态。
- `window.openai`——`theme`、`widgetState`/`setWidgetState`、`sendFollowUpMessage`、`openExternal`。

设计稿可以用 `openai.setWidgetState` 记录页内筛选或导航状态，并通过 `openai:set_globals` 的 `detail.globals.widgetState` 在定位批注时恢复 UI。插件会在逐条反馈中列出当时的 Tweak 值。Widget 状态保存在本地，用于恢复设计稿。

### 不做什么

- 不加载同目录的 `.css`/`.js`、CSS `url()` 资源、ES module 相对导入或运行时 `fetch`。检测到相对资源会提示，并可一键切到内置 HTML 预览。
- 不预览 dev server / localhost。
- 预览沙箱本身不截取设计像素：标注证据由元素框和图形几何生成；渲染截图来自 `design_preview_qa`。
- 超过 32 MiB 的文件拒绝读取；非 UTF-8 会明确报错。
- 对话内卡片只读取围栏指向的工作区 HTML 文件，不会把设计稿粘进消息，也不会执行围栏里的其他内容。
- 审阅在线状态只记录数量（查看者、可见性、草稿数）；不做多人协同编辑或共享光标。
- 原型导航是帧内画板切换 + 会话内历史，不是浏览器路由，不改变 URL，刷新后重置；Tweak 值、组件状态和令牌是预览状态，不会写回设计稿（需要跨刷新携带时，把它们存入批注或用 URL/JSON 分享）。
- 自动化可访问性检查只覆盖当前渲染的活动屏幕和指定视口/主题下的静态样式；隐藏屏幕、悬停/焦点状态和完整 WCAG 合规仍需人工审阅。
- 工作区审阅镜像是普通工作区文件；能读设计稿文件的人也能读它的批注/代理备注，不要把机密写进批注。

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

v0.6 的**工作区审阅镜像**会通过同一个工作区文件系统写到设计稿旁：`<designDir>/.design-preview/<basename>.review.json`，包含该设计稿的批注、线程、代理备注和在线计数（不含草稿或证据），可读性与设计稿文件相同；它尽力而为，并可用 `DSH_DESIGN_PREVIEW_MIRROR=0` 关闭。

Tweak JSON/链接状态和令牌编辑都按数据处理：JSON 导入会校验/收敛数值，令牌值拒绝不安全的 CSS 文本，URL 载荷有长度上限且从不发送到服务器，原型 `data-dp-goto` / `a[href="#id"]` 只切换已声明的屏幕；设计稿仍在上述沙箱/CSP 中运行。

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

直接运行 e2e：

```bash
node scripts/e2e.mjs --port 3097                      # 对比截图基线
node scripts/e2e.mjs --port 3097 --update-baselines   # 仅在有意修改界面后重建基线
```

e2e 在独立的临时 DSH profile 和工作区中运行，复制 Aurora 示例、审阅回路与 QA 夹具和边界测试文件。`--home <目录>` 指定临时目录的父目录，`--keep` 保留本次运行创建的目录。脚本会导入一段固定的助手回复，测试对话卡片和右栏的交互及共享批注，无需调用模型。DSH 0.3 起，DeepSeek 聊天记录的导入入口在「设置 → 通用 → 数据管理」（账户菜单 → 设置 → 通用 → 导入 → 上传 ZIP 文件）；导入后会出现带「完成」按钮的结果对话框，e2e 会关闭它，并处理引导弹层、编辑框上方的模式提示，以及审阅 UI 和探针命令在聊天里产生的 `command/run` + `command/done` 行。DSH 0.3 有时要刷新页面后才会列出刚导入的会话，e2e 在需要时会自动刷新。

脚本还会导入一个在内存中生成的审阅回路会话导出（用不压缩的 store 方式写 ZIP，不改动仓库里的夹具）；它的回复里展示审阅夹具卡片，e2e 把卡片在右栏打开，并在该真实会话里执行工具和 QA 命令。e2e 在 0.4.0/0.5.0 覆盖之上，v0.6 共运行 **189 项检查**：

- **Tweak 工作室**（Aurora）：结构与禁用态、打开聚焦 + Esc + 焦点归还 + Tab 限制、数字↔范围与十六进制↔取色同步、连续范围修改合并、撤销/重做按钮与 Ctrl/Shift+Ctrl 快捷键、全部/分组复位、对比差异、显示默认值预览、A/B 捕获/应用/清除、JSON 导出/下载/复制/无效/未知/收敛/刷新、URL 编码/复制/清除与 hashchange 往返（保留 `keep=1`）及无效载荷回退、存入批注 + 定位恢复、无目标时禁用捕获。
- **设计纵深**（Aurora）：屏幕导航列表/标签/计数/上一个/下一个/返回、帧内原型点击与历史返回、宿主屏幕项切换、订单屏幕筛选、审阅模式下原型点击转为标注、组件状态（default/loading/empty/error、重试、跨屏幕保持）、令牌面板（CSS/属性/Tweak 行、编辑→根变量与派生颜色、导出/复制/应用/无效/重置）、屏幕+状态批注捕获、定位恢复与返回预览恢复。
- **镜像 / 不写日志的读取**：通过探针的 `session-stats` 动作从实时 Session 事件日志统计 `design-preview` 命令行（只看 state/versions 行；防抖的 presence 写入允许）。挂载、焦点刷新、打开审阅面板时的轮询、加载旧版本都新增 0 条 state/versions 行；写入仍产生行；镜像损坏或缺失时回退到命令，之后的写入会重建镜像。
- **可访问性 QA**：Aurora 桌面端干净运行（`ok:true`、可访问性计数全 0、报告行、PNG 附件）与移动端（390×844、干净、PNG）；一个失败夹具验证对比度（`p#low-contrast` 4.48）、目标尺寸（`button#tiny-btn` 20×20）、图片 alt（`img#missing-alt`）、字体（`QA Missing` 加载失败 + 回退）、真实计数、触控建议与全部失败段落/标题片段。
- **键盘/焦点/移动端可访问性**：标注证据对话框模态、聚焦关闭按钮、Esc 关闭并把焦点还给缩略图；`C`/Esc 与 `R` 快捷键；在批注框输入时忽略快捷键；390×844 下的对话内卡片无横向溢出、标注工具栏有标签、24px 最小目标、批注底部抽屉、Esc 分层，以及 `mobile` 截图基线。
- **截图回归**：四个稳定状态的元素截图与 `scripts/e2e-baselines/` 对比；失败时把 actual/baseline/diff PNG 和 diff JSON 写到 `.test-artifacts/screenshots/`。

0.5.0 在专用夹具上的审阅回路覆盖继续保留：

- **审阅优先 UI**：头部、审阅状态、同步状态、模式切换与标注工具栏、批注/版本/代理备注面板、筛选和标注证据对话框。
- **标注与草稿**：在同一草稿上画框、箭头、画笔，上报在线草稿数；验证「添加」与「发送到对话」的区别以及填入输入框的 Markdown。
- **线程与解决**：用户和 Agent 回复、带说明的解决、带说明的重新打开，以及每一步的宿主存储检查。
- **Agent 工具**：测试专用的 `e2e-tool` 会话命令（只在临时 profile 的 `--patch` 覆盖层里注入）通过 `ctx.tools.execute` 调用真实注册的 `design_preview` 和 `design_preview_qa` 工具，无需模型调用；覆盖 `read`、`versions`、`reply`、`resolve`、`reopen`、`note`、`wait`/`listening`（由用户回复唤醒）、工作区相对路径和省略版本。
- **版本**：真实修改文件内容产生带独立批注的 `v2`；夹具再通过 `design-preview` 命令同步一个旧版本，验证版本列表、所有差异分组、旧版本内重新打开、恢复到当前版本，以及只读查看当前版本。
- **视觉检查**：一次干净的 Aurora 运行（检查通过 + PNG 附件写入 DSH 附件存储），以及一个故意触发控制台错误、未捕获异常、资源加载失败、图片失败和横向溢出的夹具。
- **宿主状态**：检查审阅存储文件中浏览器的绝对设计路径键、真实版本键（无占位）、版本、回复、解决状态和备注。

#### 截图基线

`scripts/e2e-baselines/` 保存提交的基线 PNG 与 `manifest.json`：

| 基线 | 捕获状态 | 尺寸 |
| --- | --- | --- |
| `review-first.png` | 全新审阅夹具，审阅模式 + 标注工具栏 | 647×862 |
| `tweak-studio.png` | Aurora 标签页打开 Tweak 工作室，处于默认值（历史 1/1） | 647×862 |
| `screens-prototype.png` | 通过原型点击到达 Aurora 分析屏幕（返回可用） | 647×862 |
| `mobile.png` | 390×844 视口下的对话内 Aurora 卡片，审阅模式 + 紧凑工具栏 | 319×442 |

每张 PNG 是预览根元素（`mobile` 为对话内卡片）在界面稳定后的元素截图。对比在本地确定性完成：尺寸必须完全一致，逐像素 RGB 通道与 `channelTolerance`（默认 **12**）比较；超过 `maxDiffRatio`（默认 **0.003**，即 0.3%）的像素不一致即失败。manifest 记录宽高、字节数、SHA-256 与容差。失败时会写 `<name>-actual.png`、`<name>-baseline.png`、`<name>-diff.png` 和 `<name>-diff.json` 到 `.test-artifacts/screenshots/`。只有有意修改界面时才用 `--update-baselines`（或 `E2E_UPDATE_BASELINES=1`）重建基线，人工检查新 PNG 并随改动一起提交。由于光栅化依赖 Chromium、字体和操作系统，基线差异应先检查实际/基线再决定是否更新，不要仅为消除差异而刷新基线。每次运行结束都会重写 manifest。

#### DSH 0.3 适配

- 已有：通过「设置 → 通用 → 数据管理」导入聊天（关闭「完成」结果框，会话列表未刷新时重载）、关闭编辑框上方的模式提示、容忍审阅同步和探针命令产生的 `command/run` + `command/done` 行。
- 新增：测试专用 `e2e-tool` 探针的 `session-stats` 动作读取实时 Session 事件日志（带参数的 `command/run` 行），而不是会虚拟化的聊天 DOM；`commandRows` 让镜像断言不依赖聊天视图。
- 新增：工作区相对路径由 `useSessions` 槽位属性（工作目录）从绝对文件路径剥离得到，保证镜像读取能解析；`reviewMirrorPath` 也把绝对路径作为安全网兼容。
- 新增：为复制 JSON/链接检查授予 Playwright 剪贴板权限（存储失败测试仍会覆盖 `navigator.clipboard` 以走回退路径）。
- 新增：`submitComposerLine` 把 Esc 发给编辑框而不是窗口，避免关闭斜杠菜单时触发审阅 Esc 快捷键而关掉已打开的版本/批注浮层。

#### 发布检查清单

```bash
npm run check                                        # 类型检查 + 单测
node scripts/check-dsh.mjs --version 0.3.0-rc.2      # 兼容性套件
node scripts/e2e.mjs --port 3097 --update-baselines  # 仅在有意修改界面时
node scripts/e2e.mjs --port 3097                     # 正常基线对比运行
```

发布标签从发布提交打出（`v0.6.0`）；[安装](#安装) 中的命令固定该标签。测试套件不会创建或推送标签。v0.6 最终验证：类型检查干净、**370 个单测 / 21 个文件**、DSH `0.3.0-rc.2` 兼容性套件干净、**189 项 e2e 检查 / 0 失败**、四个截图基线（`review-first`、`tweak-studio`、`screens-prototype`、`mobile`）。镜像 e2e 确认焦点/轮询/版本读取产生 0 条 `design-preview` state/versions 命令行；Aurora 在桌面/浅色、桌面/深色、平板/浅色和手机/浅色下均通过 QA。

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
10. 新会话里确认 `dsh-design-mockup` skill 出现；
11. 打开 Tweak 工作室：撤销/重做（按钮 + 快捷键）、全部/分组复位、范围↔数字、取色↔十六进制、JSON 导出/下载/复制/导入、链接复制/清除/恢复、对比/显示默认值/A-B、存入批注并定位；
12. 打开多屏幕 Aurora：屏幕列表/上一个/下一个/返回、帧内原型点击与历史、审阅模式防护、订单筛选；
13. 切换组件状态（loading/empty/error + 重试、跨屏幕）并验证带屏幕+状态的批注捕获/定位/返回；
14. 编辑设计令牌并检查派生颜色，导出/复制/应用无效/重置令牌；复制 Tweak 链接并重新打开；
15. 删除/重命名/损坏工作区镜像，确认回退到命令，且镜像完好时焦点/轮询/版本读取不新增 state 命令行；
16. 对干净 Aurora（桌面 + 手机）和有问题的夹具运行 `design_preview_qa`，检查计数、报告段落、触控建议和截图；
17. 运行正常 e2e 基线对比；确认有意修改界面会失败并写出 diff 产物，`--update-baselines` 能更新 manifest；
18. 检查键盘/焦点/移动端：证据对话框 Esc/焦点归还、输入时忽略快捷键、工作室焦点限制、390×844 对话内卡片。

契约变了，改动应集中在 `src/client/platform.ts`、`src/client/bridge/` 或 `src/host/` 里的结构化适配层。

## 许可

MIT
