# 方案复核：v1 决策之后

> **状态：已被 [implementation-plan.md](implementation-plan.md) 取代（2026-12-01 定稿）。** 本文保留为过程记录，方案性结论以定稿为准。


> 复核时间：2026-12-01 ｜ 环境：DSH `0.2.1-rc.3`，Web profile，GUI `http://192.168.119.128:3080`
> 输入决策：① 只做静态设计稿 ② 接受自包含 HTML 限制 ③ 批注预填聊天框 ④ 中英双语、暗色主题、Codex `Tweak`/carousel 均为 v1 必选 ⑤ 发布到市场
> 本文复核并**取代** [frontend-preview-research.md](frontend-preview-research.md) 的第 5–8 节；第 1–4 节的调研结论仍然有效，但其中“注册 `.html` 文档渲染器”的架构判断需要推翻。

---

## 0. 结论

方向成立，但三处需要修正：

1. **不要注册 `.html` 文档渲染器。** 改为注册两个 Tab 类型：资源类型 `*.design.html`（自动接管），加一个页面类型「Design 画布」（从任意 HTML Tab 的菜单里显式打开）。原方案“复用文档预览 80%”的收益被高估，而“接管全部 HTML 预览”的代价被低估。
2. **“发布到市场”不是上架商店。** DSH 没有中心市场：需要 npm 发布 + 自托管一份 format-1 index JSON；而且 Discover 页默认不启用，安装主路径仍是 `dsh plugin add`。
3. **工期从 1 周修正为约 3 周（全职）**。④ 把原本可延后的兼容层变成必选，⑤ 追加了发布、文档、干净环境验证；精简版可以压回 2–2.5 周。

---

## 1. 五条决策分别改变了什么

| 决策 | 对方案的影响 | 是否改变原结论 |
|---|---|---|
| ① 只做静态设计稿 | 删除 v2 全部内容：反向代理、CDP、HMR 转发、SSRF 白名单、跨源注入。CSP 可以收紧到 `connect-src 'none'`。 | 收敛，不改架构 |
| ② 接受自包含限制 | 不做相邻 `.js`/`.css` 打包。但**必须检测并提示**相对资源未加载，否则用户会以为插件坏了。 | 收敛，但新增一个降级提示 |
| ③ 批注预填 | 已验证可用，且存在比 `setDraft` 更合适的入口（见 §4.8）。 | 不改架构 |
| ④ 双语 + 暗色 + Tweak/carousel 全部必选 | 兼容层从 M3 可选变成必选；同时意味着**必须提供模型侧指引（skill）**，否则模型不会写 `Tweak`/`.viz-carousel`，兼容层就是死代码。 | **扩大范围**，且把 Host 半边从“可选”变成“建议必选” |
| ⑤ 发布到市场 | 包名/版本/`engines`/图标/双语 README/index JSON/干净 profile 安装验证/发布流程。 | **扩大范围**，并改变分发假设 |

---

## 2. 为什么放弃“接管 `.html` 渲染器”

原判断基于“文档预览已有 80% 基建”，但真正核对注册表后，这个前提只对了一半。

**证据一：渲染器注册表只能按扩展名匹配。**

```ts
interface DocumentPreviewDefinition {
  id: string
  extensions: readonly string[]        // 唯一的匹配维度
  binaryExtensions?: readonly string[]
  priority?: 'builtin' | 'extension'   // extension 排在 builtin 前
  title: () => string
  loading: 'text-pages' | 'bytes-complete' | 'renderer'
  wrap?: boolean
}
```

没有 `canOpen(address)`、没有按文件谓词、没有“只对带标记的文件生效”。注册 `html` 的后果是：**所有** HTML 预览默认都由我们渲染，且无法按文件撤销——用户只能在渲染器下拉里手动切回 “HTML”。对一个要发布到市场的插件，这等于静默接管一个高频基础功能。

复合后缀是可行的逃生门（匹配实现是 `name.endsWith('.' + extension)`，`design.html` 会胜过 `html`），但那样又回到“只能靠文件名约定”，且仍然拿不到“任意 HTML 以设计稿打开”的能力。

**证据二：文档 Tab 的头部会和设计工具条叠成两条 bar。**

文档预览的 header（路径、渲染器下拉、Reload、wrap）由它的 Tab 类型拥有，我们的 body 只是 pane 内容。设计稿需要的是 Codex 那种“画布 + 一条浮动工具条”，叠在路径行下面会很重。

**证据三：功能回退风险。**

内置 HTML 渲染器在 Coding Tools 开启时支持同目录 `.js`/`.css`（单文件 4 MiB / 总计 32 MiB / 64 个资源）。我们的 v1 只支持自包含 HTML，如果抢了 `.html`，就是**用能力更弱的渲染器替换了能力更强的**——这在市场评论里是致命的。

**替代方案：注册 Tab 类型。**

Tab 注册表比渲染器注册表能力强得多：

```ts
interface SidebarRightTabDefinition {
  id: string
  kind: string
  patterns?: readonly string[]      // 资源类型：glob 匹配地址
  canOpen?: (address: string) => boolean
  priority?: 'extension' | 'builtin' | 'fallback'
  title: (address: string) => string
  multiple?: boolean
  guide?: readonly SidebarRightGuideEntry[]
}
```

- `*.design.html` 作为资源类型自动接管，`canOpen` 还能再加一道校验；
- body 注册时 `inject: (sessionId, actions) => ...` **直接拿到 sessionId**，不必从地址里猜；
- 所有 slot 组件都收到 `useResource`，右栏还会为打开的 Tab pin 住地址，文件变更通知是现成的；
- 内容读取走 `ctx.remote.workspaceFiles.readBytes(sessionId, path, {}, signal)`，与文档预览同一个公开 Remote；
- 整个 pane 归我们，工具条、画布、空/错状态完全自主。

代价是自己写文件加载与刷新，约 150 行（`readBytes` + `useResource` 的 `version` 变化触发重读 + 请求作废）。换来的是一分不影响别人、可以精确路由、可以显式 opt-in 的产品。

**对比：**

| | 文档渲染器 | 独立 Tab 类型 |
|---|---|---|
| 文件读取 / 自动刷新 | 免写 | ~150 行公开 API |
| Tab 标题 / 路径 | 复用 header | 自注册 `title` + 自绘工具条 |
| 路由精度 | 仅扩展名 | glob + `canOpen`，可精确到文件名 |
| 对普通 `.html` | 全局接管，不可撤销 | 零影响 |
| 任意 HTML opt-in | 做不到 | Tab 菜单加一项即可 |
| 头部 UI | 与 doc header 叠加 | 完全自主 |
| 结论 | 省 2–3 天，产品不可接受 | **推荐** |

**修订后的打开路径：**

1. Agent 写 `login.design.html` → `present` / 文件树点击 → 地址命中 `*.design.html` → 直接进 Design 画布；
2. 普通 `index.html` → 仍是内置 HTML 预览；用户在该 Tab 的 `⋯` 菜单点「Design preview」→ 以页面类型（params 携带原地址）打开同一份文件；
3. 后者是 Codex 旧产物（`.html`）不用改名的关键，成本只有约 1 天。

---

## 3. “发布到市场”到底意味着什么

DSH 的市场是一个**可选实验能力**，不是应用商店：

- `pluginMarket` 服务与 Discover 页（`dsh-client-ui-plugin-market`）只由 `dsh-experimental-plugin-market-bundle` 挂载。当前 profile 的 bundles 只有 `dsh-base` + `dsh-web-app`，**Discover 页不存在**；
- 即使启用，也**没有任何默认索引源**，用户必须手动添加 URL；
- 索引是 format 1 的单个 JSON：`title`/`description`（`LocalizedText`）+ `metadata`（categories / labels / sortKeys）+ `plugins[]`；
- 每个 plugin 需要 `name`、可选 `title`/`description`/`icon`/`author`/`homepage`/`repository`，以及非空的 `versions[]`；
- 每个 version 需要精确 SemVer、`publishTimestamp`（Unix 秒）、`source`（`npm` 或 `git` + commit SHA）、`engines.dsh`；
- 安装动作是 profile 目录里的 `pnpm add name@version`，带 bundle patch 的包安装后**默认启用**；
- `engines.dsh` 在安装前和启动时都会校验，prerelease 参与范围匹配；不满足时拒绝加载该插件，应用不会崩。

所以发布的真实工作项是：

1. npm 公开发布（包名、scope、`files`、`engines`、`peerDependencies`、LICENSE）；
2. 图标（`package.json.icon`，≤256 KiB；索引里可用相对 URL 或 ≤32 KiB 的 data URL）；
3. 双语 README + 安装一行命令 + 安全说明 + 限制说明；
4. 托管一份 `index.json`（HTTPS，GitHub Pages / 自有域名均可），并用 `parseMarketIndex` 自检；
5. 在一个**干净的 profile** 里从 npm 安装、重启、验证渲染器/菜单/发送，再卸载验证无残留；
6. 版本策略：RC 阶段 `engines.dsh: ">=0.2.1-rc.3 <0.3.0"`，每次 DSH 升级前跑冒烟。

**不要**把“发布”理解成提交给某个中心仓库——目前不存在这样的流程。

---

## 4. 复核中新发现的技术约束

### 4.1 类型包不在 CLI 安装里

`@deepseek-ai/dsh-client-ui-slots`、`-primitives`、`dsh-client-store`、`dsh-client-ui-dockkit` 在已安装的 DSH 里**不存在**（它们被编进 Web shell，运行时通过平台模块表提供）。外部插件要编译，必须从 npm 装这些包作为 devDependencies，并锁到 `0.2.1-rc.3`；运行时的 `require` 仍然只能解析平台模块表。

### 4.2 构建产物必须是手写的 ModuleLoader 包装

`lib/client.js` 的形态是固定的：

```js
window.__ModuleLoader__.load({
  id: "<npm 包名>",
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    // ...bundle 内容，require("react")、require("@deepseek-ai/dsh-client-ui-primitives")...
    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
```

`package.json` 需要 `dsh.bundle.patch` + `dsh.client: { platform: 'web', inject: [...] }` + `exports["./client"]`，并确保 `files` 带上 `lib/client.js`。这是 M0 的第一件事。

### 4.3 版本闸门

`engines.dsh` 一旦声明，`peerDependencies` 就被忽略；范围不匹配时插件在启动阶段被拒载。RC 期间这是保护，也是摩擦：0.3.0 发布当天插件会“消失”。缓解：范围写 `>=0.2.1-rc.3 <0.3.0`，发布前在最新 RC 上跑一次冒烟；README 明确写支持范围。

### 4.4 主题是两套机制

- 应用侧：`ctx.theme` 发布 `ThemeSnapshot`，`active.colorScheme` 给出解析后的 `light`/`dark`；样式令牌是 `--dsw-alias-*`，暗色由 `body[data-ds-dark-theme]` 切换；
- iframe 侧：沙箱文档里的 `prefers-color-scheme` 跟随**操作系统**，不跟随应用主题。

所以 bridge 必须在设计稿脚本之前：设置 `:root { color-scheme }`、写 `data-theme`，并包一层 `matchMedia` 让 `(prefers-color-scheme: dark)` 返回应用主题。否则“暗色主题”只对宿主 UI 生效，预览里的设计稿仍是亮的——这正是 ④ 要求的能力。

### 4.5 脚本策略要与既有开关一致

文档预览用 `ctx.configForms.developerTools.enabled` 决定 HTML 是否允许脚本（关闭时是 DOMPurify 静态渲染）。设计稿必须有脚本（`Tweak`、交互态），但**不应该在用户关掉“交互预览”后偷偷重新打开**。v1 应读取同一开关：关闭时降级为静态渲染 + 一条说明，或直接提示“请先开启交互预览”。

### 4.6 沙箱里 localStorage 不可用

`<iframe sandbox="allow-scripts">` 是 opaque origin，`localStorage` 访问会抛异常。因此：

- `window.openai.widgetState` 的持久化只能放在父页面；
- 批注持久化也只能在父页面（`localStorage` 按 `absolutePath` 存）；
- 任何“设计稿自己存状态”的写法都要降级为内存。

CSP 建议：`default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' <CDN 白名单>; style-src 'unsafe-inline' <fonts>; img-src data: blob: https:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'`。注意 `connect-src 'none'` 会让 `fetch` 类 mock 失效，需在 README 说明；Tailwind CDN 需要 `cdn.tailwindcss.com` 在 `script-src`。

### 4.7 标注的坐标系与事件捕获

- 缩放用外层 `transform: scale()` 时，**不要在父页面换算坐标**：事件发生在 iframe 内，bridge 拿到的已经是文档 CSS px，天然正确；父页面只负责缩放视觉。
- 标注层不能用一个全屏覆盖 div 接管指针——会挡住设计稿的滚动。正确做法：`pointer-events: none` 的 Shadow DOM overlay + 在 `document` 上捕获阶段监听 `pointermove`/`click`/`keydown`，命中用 `document.elementFromPoint`，选中时 `preventDefault + stopImmediatePropagation`。
- selector 漂移必须有降级：`#id` → `[data-testid]` → 唯一 class → 结构路径；再失败就用快照文本匹配，仍失败标 `stale`，绝不静默错位。

### 4.8 预填有更合适的入口

`SessionInput` 同时提供 `setDraft` 和 `focus`，但会话输入还有专门为“打开前写入”设计的接口：

```ts
const ref = ctx.sessions.retain(sessionId, { source: 'designPreview' })
const binding = await ref.ready
const result = ctx.conversation.input.requestDraftInitialization(binding, {
  prompt: feedback,
  whenDraftExists: 'append',   // 不覆盖用户已输入的内容
})
ctx.conversation.input.for(binding.ctx).focus()
ref.release()
```

`requestDraftInitialization` 不需要 React 已经挂载输入框，语义也比 `setDraft` 明确（`replace` / `append` / `keep`）。返回 `blocked` 时降级为剪贴板 + 提示。`SessionReferenceSource` 是合并扩展的接口，插件需要 `declare module` 增补自己的 source 名。

---

## 5. 修订后的 v1 范围

**做：**

- `*.design.html` 资源 Tab：自动路由、标题、加载/空/错状态、手动 + 自动刷新；
- 任意 HTML 的「Design preview」菜单项（页面类型 + 地址参数）；
- 画布：Fill / Mobile 390×844 / Tablet 768×1024 / Desktop 1280×800、缩放（25%–200%）、适配宽度；
- 主题：跟随应用明暗，注入 `color-scheme` + `prefers-color-scheme` 补丁；
- 标注：hover 高亮、点击选元素、选中详情（标签/文本/关键样式）、pins、批注列表（增删改、定位）、`stale` 提示；
- 持久化：父页 `localStorage`，键为 `absolutePath`，同源多 Tab 同步；
- Tweak：`addSlider` / `addColorPicker` / `addToggle` / `addSelect`，分组、重置、`supported`、`dispose`；
- `.viz-carousel`：前后按钮、计数、命名选择、切换保留 DOM；`.viz-dotted-background`；
- `window.openai`：`widgetState` / `setWidgetState`（内存）/ `sendFollowUpMessage`（转预填）/ `theme` / `openExternal`（可选）；
- 反馈：Markdown 组织 + 预填 + 成功/失败提示；
- 双语（`ctx.locale.register(ns, { zh, en })`，两套必须齐全）；
- Host 半边：一条**内嵌 skill**，教模型写 Codex 兼容设计稿（`.design.html` 命名、fragment 规则、CDN 白名单、Tweak/carousel 用法、不要写导航 JS）。

**不做（v1）：**

- 接管普通 `.html` 预览；
- 相邻 `.js`/`.css` 打包（检测到相对资源时提示切换内置预览）；
- 区域框选标注（只做元素标注）——见 §6 精简版；
- 批注线程/回复、截图导出、跨设备同步（`localStorage` 只在本浏览器）；
- localhost / dev server / CDP（已由 ① 排除）；
- 设计稿侧 `fetch`、ES module 相对导入、CSS `url()` 本地资源。

---

## 6. 修订后的里程碑

| 阶段 | 内容 | 人天 | 验收 |
|---|---|---|---|
| M0 | 包骨架、构建包装、link 安装、Tab 注册、读字节、刷新 | 1–1.5 | 6 条 spike 清单全过（§9） |
| M1 | 画布：blob iframe、CSP、bridge 握手、设备/缩放、主题、刷新、错误态 | 2.5–3 | 4 设备 × 2 主题下 3 种设计稿正确渲染，改文件 1s 内刷新 |
| M2 | 标注：hover/选中/selector/快照/pins/列表/持久化/stale | 3.5–4 | 10 个元素选中准确率 100%，改结构后 stale 不误导 |
| M3 | Tweak、carousel、openai shim、预填、i18n | 3–3.5 | Codex 三个官方示例原样打开可用 |
| M4 | 测试、README 双语、截图、CHANGELOG | 1.5–2 | 单测覆盖 selector/formatter/schema/CSP |
| M5 | npm 发布、index + 托管、干净 profile 安装/卸载验证 | 2–2.5 | 新 profile 一条命令装好并可用 |
| **合计** | | **14–17.5** | 约 3–3.5 周全职 |

**精简版（2–2.5 周）：** 去掉区域框选（−1）、去掉页面类型/菜单项（−1）、去掉多 Tab 同步（−0.3）、`window.openai` 只保留 `sendFollowUpMessage`（−0.5）→ 约 11–14 人天。代价是 Codex 旧 `.html` 产物必须改名。

---

## 7. 风险登记（按影响排序）

| 风险 | 概率 | 影响 | 缓解 |
|---|---|---|---|
| DSH RC 迭代导致 Tab/服务 API 漂移 | 高 | 插件拒载或编译失败 | `engines.dsh` 收窄；CI 对最新 RC 跑冒烟；只用公开服务，不 import 兄弟包 |
| 标注 selector 漂移 | 高 | 批注错位，用户失去信任 | 多级兜底 + 快照 + `stale` 显式提示；绝不静默 |
| 主题补丁不完整 | 中 | 暗色下设计稿仍是亮的 | bridge 先于脚本执行；`matchMedia` + `color-scheme` + `data-theme` 三件套；示例矩阵测试 |
| 市场无人发现 | 高 | 发布≈没发布 | 主路径写成 `npx dsh plugin add` 一行；README 顶部放 GIF；索引作为加分项而非依赖 |
| 脚本策略与内置开关冲突 | 中 | 安全预期不一致 | 复用 `ctx.configForms.developerTools.enabled`，关闭时降级并说明 |
| 大文件/DOM 卡顿 | 低 | 标注掉帧 | 32 MiB 上限、批注数上限、`requestAnimationFrame` 合并高亮 |
| 预填接口在目标会话不可用 | 低 | 反馈发不出去 | `requestDraftInitialization` 返回非 applied 时降级剪贴板 |

---

## 8. 待确认

1. **命名约定**：确认用 `*.design.html`（推荐），还是要求插件接管全部 `.html`（不建议）？
2. **Host 半边 + skill 是否进 v1**：我建议进——没有它，④ 的 Tweak/carousel 不会被模型使用，等于白做。
3. **发布身份**：npm 用个人 scope 还是组织 scope？index 托管在 GitHub Pages 还是自有域名？是否同时给 DSH 提一个官方可选 bundle？

---

## 9. M0 spike 验收清单

1. `dsh plugin --profile web add link:<repo>` 后，profile 的 `package.json` 出现依赖且 bundles 选中该包；
2. 重启/热重载后，`lib/client.js` 被加载（浏览器 Network 出现 `/plugins/<pkg>/client.js`），无 `__ModuleLoader__` 报错；
3. 打开 `foo.design.html` 时，地址被我们的类型接管（而不是文档预览）；
4. body 拿到正确 `sessionId` 与地址，`readBytes` 返回 UTF-8 内容；
5. 保存文件后 1 秒内触发重读（`useResource` 的 `version` 变化），且旧请求被 abort；
6. 同一文件在普通 HTML 预览里的表现完全不变（无回归）。
