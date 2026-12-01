# DSH 设计稿预览插件：实施方案（定稿）

> 复核时间：2026-12-01 ｜ 目标环境：DSH `0.2.1-rc.3`，Web profile，GUI `http://192.168.119.128:3080`
> 本文**取代** [frontend-preview-research.md](frontend-preview-research.md) 与 [frontend-preview-reassessment.md](frontend-preview-reassessment.md) 中所有方案性结论。
> 决策输入：① 只做静态设计稿 ② 接受自包含 HTML ③ 批注预填聊天框 ④ 双语/暗色/Tweak/carousel 均 v1 ⑤ 私有 GitHub 仓库分发，不上 npm。

**复核方法**：不依赖记忆和 README 转述。逐条读安装包里 `lib/types` 的类型声明与 `lib/client.js` 的实际实现；把 `dsh-client-ui-slots / primitives / store / dockkit` 从 npm 取同版本到临时目录核对真实类型；用 DSH 自带的 semver 跑版本范围边界。凡是本文写成“已核验”的，都附了证据位置；凡是没核验的，集中列在第 10 节，并给出关闭方式。

---

## 0. 结论

**一个 Tab 类型 + 一个菜单项 + 一个 Host skill。** 不注册文档渲染器，不新增页面类型，不做市场索引。

- 路由：文件名为 `*.design.html` 时由我们的资源 Tab 类型接管；普通 `.html` 保持内置预览，通过 Tab 菜单显式「以设计稿打开」。
- 画布：单个 `<iframe sandbox="allow-scripts" src=blob:>`，帧内注入 bridge；标注层用帧内 Shadow DOM。
- 反馈：组织 Markdown → `requestDraftInitialization` 追加到聊天输入框；失败降级 `setDraft`，再降级剪贴板。
- 分发：私有 git 仓库 + 提交构建产物 `lib/`；安装 = `dsh plugin add` + 选中 bundle。
- 工期：**14–17 人天（约 3 周全职）**；第 8.5 人天左右有第一个可用版本。兼容性工具占约 1 天。

---

## 1. 已核验事实

| # | 结论 | 证据 |
|---|---|---|
| 1 | Tab 类型注册表支持 `patterns`（glob）+ `canOpen(address)` + `priority: extension/builtin/fallback` | `dsh-client-ui-sidebar-right/lib/types/client/tab-registry.d.ts:141-195` |
| 2 | 优先级实际取值 extension=3 > builtin=2 > fallback=1；文档预览是 `fallback` | 同包 `lib/client.js` 的 `RANKS`；documentpreview README 第 31 行 |
| 3 | 无 `:` 的 pattern 用 picomatch 以 **basename** 匹配，`nocase:true, dot:true`；`*.design.html` 可命中任意目录 | `sidebar-right/lib/client.js` 的 `matcherFor()` |
| 4 | 指定 `kind` 打开时**跳过 glob**，只跑 `canOpen`；打开的 tab `contentId` 就是地址 | 同包 `claim()` |
| 5 | 资源 Tab 的去重键是 `(contentId, kind)`：同地址不同 kind **不会**互相 reveal | 同包 `openContent` 里的 `findContentTab(state, contentId, kind)` |
| 6 | `openResource(address, { kind, revealIfOpened, replaceTab })` 是公开 API | `sidebar-right/lib/types/client/service.d.ts:124-134,161` |
| 7 | Tab body 在 session 作用域渲染，标准 props 含 `sessionId`；注册时 `inject: (sessionId, actions?) => face` | `dsh-client-ui-session/.../index.d.ts:80-89`；`dsh-client-ui-slots`（npm）`lib/types/index.d.ts:487` |
| 8 | 每个 slot 组件都收到 `useResource` | `dsh-client-resources/lib/types/client/contract.d.ts:21-24` |
| 9 | session 作用域组件还收到 `useInput` / `inputActions`（含 `setDraft`） | `dsh-client-ui-conversation/lib/types/client/contract/slots.d.ts:423-429` |
| 10 | `ctx.slots.register` 走调用者 fiber 的 effect，插件卸载自动级联清理；`ctx.slots.inject(name, cb)` 等声明出现 | `dsh-client-ui-renderer/lib/types/client/registry.d.ts:74-90,111` |
| 11 | Tab 菜单扩展点 `sidebar.right.tab.menu.item`（list，owner={tab, dismiss}），条目需带 `role="menuitem"` | `sidebar-right/.../contract/slots.d.ts:111-115,210-221`；dockkit `contract/adapter.d.ts:59-62` |
| 12 | `tab.actions.bindCommands({ refresh })` 可把刷新接到 Tab 条 | `sidebar-right/.../contract/slots.d.ts:143-146` |
| 13 | 读字节：`ctx.remote.workspaceFiles.readBytes(sessionId, path, options, signal)`，返回 `{data, absolutePath, version, bytes, eof}` | 文档预览 `readRelated` 实现；`dsh-api-workspace-files/lib/types/types.d.ts:56-91` |
| 14 | 完整文件 32 MiB 上限，超限报 `workspace-file/too-large` | `dsh-api-workspace-files/README.md:65,73` |
| 15 | 右栏会为打开的 Tab pin 住地址，文件变更通过 `useResource` 的 `version` 到达 | `dsh-client-resources/README.md`（hold a resource open） |
| 16 | 主题：`ctx.theme.getTheme()` + `theme/change` 事件；`active.colorScheme` 为 light/dark；令牌 `--dsw-alias-*` | `dsh-client-ui-theme/lib/types/client/index.d.ts:112-137`；README |
| 17 | `ctx.configForms.developerTools.enabled` 是 `ObservableSnapshot<boolean>`，默认 **true**（schema 注释：“New installations and missing values enable the full interface”） | `dsh-client-ui-settings/lib/types/developer-tools-settings.d.ts`；`.../client/developer-tools.d.ts` |
| 18 | 本地化：`ctx.locale.register(ns, { zh, en })` 类型化形式，两语言必须齐全 | `dsh-client-locale/lib/types/client/index.d.ts:196-209` |
| 19 | `ctx.skills.register({ name, description, source, content })` 注册内嵌 skill；base 已挂 `skill` + `tool-skill` | `dsh-skill/lib/types/index.d.ts:78-84`；`lib/index.js:198`；`dsh-base/cordis.patch.yml:308-315` |
| 20 | 预填：`ctx.conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists: 'append' })`；`for(binding.ctx).focus()` | `dsh-client-ui-conversation/lib/types/client/contract/input.d.ts:171-214` |
| 21 | `ctx.sessions.retain(id, { source })` → `await ref.ready` → `binding.ctx`；`SessionReferenceSource` 可模块增强 | `dsh-api-session-controller/lib/types/client/sessions/service.d.ts:52,79-85`；`index.d.ts:18-25` |
| 22 | `engines.dsh` 在启动/安装时校验，prerelease 参与匹配；不满足=拒载该插件，应用不崩 | `dsh-app-boot/README.md:52`；`lib/index.js:276-292`（`satisfies(..., {includePrerelease:true})`） |
| 23 | `dsh plugin add` 安装后会把新 bundle 追加进 `dsh.profile.bundles`（0.2.1-rc.3 实测）；脚本仍做一次校验 | `dsh-plugin-manager/lib/types/operations.js:95-122`（`reconcileBundles`）；实测 profile manifest |
| 24 | 客户端 bundle 必须是 `window.__ModuleLoader__.load({ id, factory })`；`dsh.client` 只需 `platform` | 发行包 `lib/client.js` 头部；`dsh-client-modules/lib/index.js` `parseDshClient` |
| 25 | `dsh-client-ui-slots` / `-primitives` / `dsh-client-store` / `dsh-client-ui-dockkit` **不在** DSH 安装目录（其余 `dsh-client-*` 在），但 npm 上有精确版本 | 实测：`find` 无这四个目录；`npm view ...@0.2.1-rc.3` 全部命中（含 sidebar-right/session/theme/locale/settings/resources/conversation） |
| 26 | 当前环境**未找到 pnpm**（`which pnpm` 为空，常见安装路径也没有）；corepack 可下载 pnpm 12.25.1；profile 目录无 `node_modules` | 实测（若你的交互 shell 已装 pnpm 可忽略） |
| 27 | profile 使用 `nodeLinker: hoisted`、`autoInstallPeers: false` | `~/.dsh/profiles/web/pnpm-workspace.yaml` |
| 28 | `engines.dsh: ">=0.2.1-rc.3 <0.3.0-0"` 对 0.2.1-rc.3/0.2.1/0.2.2 为 true，对 0.3.0-rc.1/0.3.0 为 false | 用 `dsh-app-boot` 自带 semver 实测 |
| 29 | 交付卡片/文件链接通过 `openResource(fileAddressFor(...))` 打开 | `dsh-client-ui-deliverables/lib/client.js:1966` |
| 30 | HMR 会替换“已安装包与 link 包目标”中变化的插件文件；client HMR 以 500ms 轮询 bundle 产物 | `dsh-hmr/README.md:49,65`；`dsh-client-hmr/README.md:42` |

**这轮复核修正的两处细节**（都是简化，不动架构）：

1. **不再需要“页面类型”**。上一版计划用「资源类型 + 页面类型」两种 kind 覆盖“任意 .html 以设计稿打开”。核验第 4、5、6 条后确认：`openResource(address, { kind })` 可以强制指定类型、跳过 glob，且去重键含 kind——所以一个资源类型 + 一个菜单项就够了。
2. **主题的能力边界要说清**。帧内 CSS 的 `@media (prefers-color-scheme)` 无法被外部覆盖（只能影响 `color-scheme`、`light-dark()`、JS 的 `matchMedia`）。这是浏览器限制，Codex 也一样；不影响插件自身 UI 的暗色，但设计稿若用媒体查询写暗色，只能跟随操作系统。见 §3.8。

---

## 2. 最终架构

### 2.1 路由

```
文件树 / 交付卡片 / 聊天文件链接
  └─ openResource(dsh-resource://file/session/<sid>/<path>)
       └─ 注册表按 band → pattern 长度 → 注册顺序排序
            ├─ 文件名 *.design.html → 我们的 Tab（extension）
            └─ 其余 .html          → 内置文档预览（fallback）

任意 HTML Tab 的 ⋯ 菜单
  └─ 「以设计稿打开」→ openResource(address, { kind: 'design-preview' })
       └─ 跳过 glob，只跑 canOpen；同地址不同 kind 另开一个 Tab
```

注册代码（形状已按类型核对）：

```ts
export const inject = [
  'slots', 'locale', 'sidebarRightTabs', 'sidebarRight',
  'resources', 'remote', 'remote.workspaceFiles', 'configForms',
]

ctx.effect(() => ctx.sidebarRightTabs.register({
  id: 'dsh-plugin-design-preview',
  kind: 'design-preview',
  patterns: ['*.design.html'],
  priority: 'extension',
  keepMounted: true,
  title: (address) => basenameOf(address),   // 取 basename 并 decodeURIComponent
  canOpen: (address) => address.startsWith('dsh-resource://file/'),
}), 'design-preview: tab type')

// body 的注册键是类型定义里的 id；sessionId 本来就是标准 props，不需要 inject
ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () =>
  ctx.slots.register(
    { name: 'sidebar.right.pane.tab', key: 'dsh-plugin-design-preview',
      locale: 'designPreview' },
    DesignTab,
  )), 'design-preview: body')
```

`theme` / `sessions` / `conversation` **不进** `inject`（缺了会拖死整个插件），用 `ctx.inject(['theme'], ...)` 或在用到时 `ctx.get('conversation')` 取；取不到就降级。

菜单项：

```ts
ctx.slots.inject('sidebar.right.tab.menu.item', () =>
  ctx.slots.register(
    { name: 'sidebar.right.tab.menu.item', id: 'design-preview.open', order: 50 },
    OpenAsDesignItem,   // owner: { tab, dismiss } + 标准 props（含 sessionId）
  ))
```

`OpenAsDesignItem` 的显示条件：`tab.contentId` 是 `dsh-resource://file/` 地址、路径以 `.html`/`.htm` 结尾、`tab.kind !== 'design-preview'`，且 `sessionId === ctx.sidebarRight.mounted.getSnapshot()`。点击后 `ctx.sidebarRight.openResource(tab.contentId, { kind: 'design-preview' })` 再 `dismiss()`。

### 2.2 数据流

```
useResource(tab.contentId) ──> { status, value: {absolutePath, version, bytes} }
        │ version 变化
        ▼
   readBytes(sessionId, path, {}, signal)  ──> Uint8Array
        ▼
   TextDecoder('utf-8', {fatal:true})  ──> html
        ▼
   buildFrameDocument(html, payload)  ──> Blob URL  ──> iframe
        │
        └─ 帧内 bridge ←MessageChannel→ 父页面
```

- 地址从 `useTabInfo().tab.contentId` 取；`sessionId` 是标准 prop，不需要从地址里猜。
- 请求作废：每次读取持有 `AbortController`，`version` 变化或卸载时 abort；旧结果用代次号丢弃。
- 自动刷新：`annotateMode` 或存在未保存批注时**不自动重载**，显示「文件已更新，点击刷新」；否则自动重载并保留滚动位置。
- 手动刷新：`tab.actions.bindCommands({ refresh })` + 工具栏按钮。
- 卸载：`AbortController.abort()`、`URL.revokeObjectURL(blobUrl)`、关闭 MessagePort、清掉 `storage` 监听。

### 2.3 组件树

```
DesignTab (session 作用域 body)
├─ DesignToolbar        设备 / 缩放 / 标注 / 批注数 / 变体 / 设计控件 / 发送
├─ DesignStage
│   └─ DeviceFrame      宽度、高度、缩放、居中、滚动
│       └─ <iframe sandbox="allow-scripts" />
├─ CommentSheet         底部抽屉：列表、编辑、删除、定位
├─ TweakPopover         锚定「设计控件」按钮的浮层
├─ EmptyState           脚本被禁用 / 无法渲染 / 文件过大 / 非 UTF-8
└─ Toast
```

状态全部在 body 内：`device / zoom / annotate / panel / doc / bridge / comments`。不新增 store 座位，避免和右栏 store 生命周期耦合。批注持久化到父页面 `localStorage`。

### 2.4 帧内 bridge

bridge 是独立编译的 IIFE，构建时内联成字符串，由父页面写进帧文档的 `<head>` **最前面**（先于设计稿脚本）。它负责：

1. `matchMedia` 包装：让 `(prefers-color-scheme)` 跟随应用主题；
2. `:root { color-scheme }` + `data-dsh-theme` 写入；
3. `window.Tweak`（若设计稿使用）；
4. `window.openai` shim + `openai:set_globals` 事件；
5. `.viz-carousel` 识别与帧内导航（底部居中，Shadow DOM）；
6. `.viz-dotted-background` 样式；
7. 标注：`pointermove`/`click`/`keydown` 捕获监听、`elementFromPoint` 命中、outline 与 pins 绘制（Shadow DOM，`pointer-events:none`）；
8. selector 生成与快照；
9. 相对资源检测并上报；
10. `window.onerror` / `unhandledrejection` 上报；
11. 与父页面的 MessageChannel 握手。

**帧文档组装**：

- fragment（无 `<!doctype`/`<html`）→ 直接拼 `<!doctype html><html><head>{meta+bridge}</head><body>{fragment}</body></html>`；
- 完整文档 → `DOMParser` 解析 → 删除已有的 CSP `<meta>` → 在 `<head>` 最前面插入 meta 与两个 `<script>`（payload、bridge）→ 重新序列化 → Blob。
- payload 用 `JSON.stringify(...).replace(/</g, '\\u003c')` 内联，避免 base64 膨胀（自包含场景不需要 base64）。
- CSP 作为 `<meta http-equiv>` 放在 head 最前，先于任何设计稿脚本生效。

### 2.5 消息协议

`{ v: 1, type, ... }`，父页面校验 `event.source === iframe.contentWindow`，bridge 校验 `event.source === parent`；两条方向各自做字段白名单校验。端口建立前只接受 `hello`。

| 方向 | type | 作用 |
|---|---|---|
| frame→parent | `hello` | 请求建立通道 |
| parent→frame | `init`（带 port） | 下发主题、模式、初始批注 |
| frame→parent | `ready` | bridge 就绪 + 能力（carousel/tweaks） |
| frame→parent | `pick` | v1 只发元素：`{kind:'element', selector, snapshot, rect}`；`area` 预留给 v1.1 |
| parent→frame | `mode` | browse / annotate |
| frame→parent | `tweaks` | 控件组描述 + 当前值 |
| parent→frame | `tweak-set` / `tweak-reset` | 改值 / 复位 |
| frame→parent | `variant` | 当前变体名、总数 |
| parent→frame | `scroll-to` / `flash` | 定位批注 |
| parent→frame | `theme` | 切换主题 |
| frame→parent | `relative-assets` | 计数与示例 |
| frame→parent | `follow-up` / `open-external` / `widget-state` | `window.openai` |
| frame→parent | `error` | 未捕获错误摘要 |

---

## 3. 交互规格

### 3.1 画布

- 设备：Fill（铺满）/ 390×844 / 768×1024 / 1280×800；切换只改 iframe 尺寸，不重载。
- 缩放：25%–200%，默认按宽度适配（≤100%）；用外层 `transform: scale()` + 占位尺寸，保证滚动与居中正确。
- 暗色背景：画布底色读 `--dsw-alias-bg-document-preview`，设备框加细边框与阴影。
- 工具栏在窄栏（<360px）折叠为两行或收进「更多」菜单；所有按钮有 `aria-label` 与 tooltip。
- 控件优先用 `@deepseek-ai/dsh-client-ui-primitives`（Button / Tooltip / SegmentedControl / Switch / MenuItemButton），画布、设备框、pins 自绘 CSS；样式由插件注入并在卸载时移除。

### 3.2 标注与批注

- 标注模式下：hover 画 1px 高亮 + 标签名；点击选中并**拦截事件**（`preventDefault` + `stopImmediatePropagation`）；按 Esc 退出。
- 命中用 `document.elementFromPoint`；overlay 与 pins 都在 Shadow DOM，`pointer-events:none`，不影响滚动。
- selector 优先级：`#id`（唯一）→ `[data-testid]` → 唯一 class 组合 → 从最近稳定祖先起的 `tag:nth-of-type` 链；生成后用 `querySelectorAll` 验证唯一，不唯一就继续降级。
- 快照：tag、文本前 80 字、class、关键样式（display/width/height/padding/margin/font-size/color/background-color/border-radius）。
- 持久化：`localStorage` 键 `dsh.designPreview.comments:<absolutePath>`，值 `{v:1, viewport, comments}`；`storage` 事件做多 Tab 同步。
- 刷新后：按 selector 重新定位；找不到则用「同 tag + 同文本」兜底；仍失败标记 `stale`，列表显示「设计已变化，请重新定位」，不静默错位。
- 区域标注（Shift+拖拽）**不在 v1**，接口留好 `kind:'area'`。

### 3.3 Tweak

按 Codex 文档的语义实现（不复制其代码）：

- 构造 `new Tweak({ container, onChange })`；`addSlider(o, prop, {min,max,step=1,unit,label,reference})`、`addColorPicker`、`addToggle`、`addSelect`；
- 改值时**先写回对象属性，再调用 `onChange`**；初始值取当前对象值；每组件 ≤12 控件、select ≤12 选项（超出忽略并上报）；
- `tweak.supported` 为 true；`dispose()` 移除；
- 父页面按 `container` 分组（组名取 `aria-label`），只显示可见变体内的控件；支持复位（回到初始值）；
- 设计稿替换 DOM 导致 `container` 脱离时，隐藏该组而不是崩溃。

### 3.4 Carousel

- 识别 `.viz-carousel` 的直接子元素 `[data-variant]`；只显示第一个，其余 `hidden`（不改 DOM 结构）；
- 帧内底部居中渲染「‹ 2/3 · Compact ›」+ 命名选择；支持 `data-previous-label` / `data-next-label`；
- 切换时上报 `variant`，反馈里带上当前变体名；
- 不做自动播放，不在切换时提交任何东西。

### 3.5 `window.openai`

- `theme` / `visualizationTheme` 随应用主题变化；
- `widgetState` + `setWidgetState`：帧内内存 + 上报父页面（父页面仅保存到 `sessionStorage`，页面级）；返回 resolved Promise；
- `sendFollowUpMessage({ prompt })`：上报父页面，走同一套预填（`prompt` 直接进输入框）；
- `openExternal({ href })`：仅允许 http(s)，`noopener,noreferrer`；
- 主题变化时派发 `openai:set_globals`。

### 3.6 反馈与预填

格式（中文环境示例，英文用对应字典）：

```md
我在设计稿预览里留了 3 条批注，请只改这些地方，其他结构保持不变。

文件：`frontend/design/login.design.html`
视口：Mobile 390×844（缩放 85%），主题：dark，变体：Compact
设计控件：radius=18; accent=#7c3aed

1. `button.cta`（“Get started”）
   - 批注：移动端太宽，请改成全宽，但保持卡片高度不变。
   - 参考样式：display=flex; width=320px; padding=12px 20px

2. `section.pricing > div:nth-of-type(2)`（“Pro”）
   - 批注：这张卡片和左右不一致，请对齐间距。
```

文件路径优先用地址里的工作区相对路径；拿不到再用 `absolutePath`。（区域框选是 v1.1，协议里保留 `kind:'area'`，v1 不产生。）

发送链路：

```ts
const ref = ctx.get('sessions')?.retain(sessionId, { source: 'designPreview' })
if (!ref) return copyToClipboard(merged)
try {
  const binding = await ref.ready
  const input = ctx.get('conversation')?.input
  const result = typeof input?.requestDraftInitialization === 'function'
    ? input.requestDraftInitialization(binding, { prompt: merged, whenDraftExists: 'append' })
    : 'blocked'
  if (result !== 'applied') input?.for(binding.ctx)?.setDraft(merged)  // 降级
  input?.for(binding.ctx)?.focus()
} finally {
  ref.release()
}
```

再失败则 `navigator.clipboard.writeText(merged)` + Toast。成功时 Toast「已填入输入框」并把焦点交给输入框。

### 3.7 降级与空状态

| 情况 | 表现 |
|---|---|
| `developerTools.enabled === false` | 空白状态 + 说明「脚本预览已在设置中关闭」，给设置入口文案；**不**静默执行脚本 |
| 非 UTF-8 / 读取失败 / >32 MiB | 错误态 + 原因 + 「用内置预览打开」/「重试」 |
| 相对资源存在 | 顶部横幅「N 个相对资源未加载」+ 一键切到内置预览 |
| 设计稿脚本抛错 | 画布仍显示；工具栏出现「脚本错误」提示，可展开看首条错误 |
| 文件被删除 | 保留最后内容 + 「文件已不可用」横幅 |
| 无批注 | 面板空态引导进入标注模式 |
| 窄栏 | 工具栏折叠；面板全宽 |

### 3.8 主题的能力边界（预期管理）

应用主题只能通过三条通道进入设计稿，能力有限，这是浏览器机制决定的，Codex 的宿主也一样：

| 通道 | 能否跟随应用主题 | 说明 |
|---|---|---|
| 插件自身 UI（工具栏/面板） | ✅ | 直接用 `--dsw-alias-*` 令牌 |
| CSS `light-dark()`、表单控件、滚动条 | ✅ | bridge 设置 `:root { color-scheme }` 与 `data-dsh-theme` |
| JS `matchMedia('(prefers-color-scheme: dark)')` | ✅ | bridge 包装 `matchMedia`，在脚本执行前生效 |
| CSS `@media (prefers-color-scheme: dark)` | ❌ | 无法覆盖；只能跟随操作系统 |

因此 skill 里明确要求设计稿用 `light-dark()` 或 `[data-dsh-theme]` 写双主题；README 也写清这一点。不承诺“任意设计稿的媒体查询跟随应用主题”。

---

## 4. 安全模型

1. iframe `sandbox="allow-scripts"`，**不加** `allow-same-origin`：设计稿拿不到父页面 DOM、cookie、DSH API、`localStorage`。
2. CSP（meta 注入，先于设计稿脚本）：
   ```
   default-src 'none';
   script-src 'unsafe-inline' 'unsafe-eval' https://cdn.tailwindcss.com https://cdn.jsdelivr.net https://unpkg.com https://esm.sh;
   style-src 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://unpkg.com;
   font-src https://fonts.gstatic.com data:;
   img-src data: blob: https:; media-src data: blob: https:;
   connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'
   ```
   `connect-src 'none'` 断掉 fetch/XHR/WebSocket；CDN 白名单集中在 `src/client/model/csp.ts` 一处。
3. 父页面只通过 MessagePort 通信，校验 `source` 与消息 schema；不向帧内传函数/对象。
4. 批注文本一律按纯文本渲染，绝不 `innerHTML`。
5. 外部链接仅 http(s)，`noopener,noreferrer`。
6. README 明确写：设计稿是**不可信内容**，允许脚本与白名单 CDN，可能通过 `<img>` 发起网络请求；插件不上传任何数据。

---

## 5. 工程与构建

### 5.1 仓库结构

```
├─ package.json
├─ cordis.patch.yml
├─ tsconfig.json
├─ vitest.config.ts
├─ scripts/build.mjs          # esbuild 四步构建
├─ scripts/install.mjs        # 安装 + 选中 bundle
├─ scripts/check-dsh.mjs      # 对指定 DSH 版本做类型矩阵检查
├─ src/host/platform.ts       # 同上，Host 侧适配层
├─ src/host/index.ts          # 只注册 skill
├─ src/host/skill.ts          # 读 skill/SKILL.md 生成的字符串
├─ src/client/platform.ts     # 唯一接触 DSH 客户端 API 的适配层
├─ src/client/index.ts        # inject / apply / 注册
├─ src/client/tab.tsx
├─ src/client/components/*.tsx
├─ src/client/model/*.ts      # address / frame-doc / comments / feedback / protocol / csp
├─ src/client/bridge/index.ts # 独立 IIFE，构建成字符串
├─ src/client/locales.ts
├─ skill/SKILL.md
├─ fixtures/*.design.html    # 基础稿 / carousel / Tweak / light-dark 四个样例
├─ tests/*.test.ts
├─ lib/                       # 提交进仓库的构建产物
└─ README.md / README.zh.md / CHANGELOG.md / LICENSE
```

### 5.2 `package.json`（关键字段）

```jsonc
{
  "name": "dsh-plugin-design-preview",
  "version": "0.1.0",
  "description": "Design mockup preview with device frames, annotations and Codex-compatible controls",
  "license": "MIT",
  "type": "module",
  "main": "lib/index.js",
  "files": ["lib", "cordis.patch.yml", "README.md", "README.zh.md", "LICENSE"],
  "exports": {
    ".": "./lib/index.js",
    "./client": "./lib/client.js",
    "./cordis.patch.yml": "./cordis.patch.yml",
    "./package.json": "./package.json"
  },
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": { "platform": "web" }
  },
  "engines": { "dsh": ">=0.2.1-rc.3 <0.3.0-0" },
  "scripts": { "build": "...", "test": "...", "typecheck": "..." }
}
```

- **不要** `prepare` / `postinstall`（pnpm 会拦截 git 依赖的构建脚本）。
- 不声明运行时 `dependencies`；宿主与客户端都没有第三方运行时依赖。
- `peerDependencies` 留空（`engines.dsh` 存在时 peer 检查被忽略；运行时也不需要）。

`cordis.patch.yml`：

```yaml
- insert:
    - id: design-preview
      name: 'dsh-plugin-design-preview'
```

### 5.3 构建

（共四步）1. `src/host/index.ts` → `lib/index.js`（ESM，`--packages=external`）；
2. `src/client/bridge/index.ts` → `.build/bridge.js`（IIFE，`target=chrome120`）；
3. 生成 `src/client/generated/bridge-code.ts`（把 bridge 源码作为字符串常量）；
4. `src/client/index.tsx` → CJS（external: `react`、`react/jsx-runtime`、`@deepseek-ai/dsh-client-ui-primitives`）；
5. 套 `window.__ModuleLoader__.load({ id, factory })` 外壳写 `lib/client.js`（`id` 必须是包名）；
6. 校验 `lib/client.js` 不含未声明的 `require(...)`。

`scripts/build.mjs` 末尾做一次自检：扫描产物里的 `require("...")`，只允许白名单。CI 里 `build` 后 `git diff --exit-code lib/`，防止提交的产物与源码漂移。

**适配层规则**：`src/client/platform.ts` 与 `src/host/platform.ts` 之外，任何文件不得直接出现 DSH 的服务名、slot key、地址前缀或主题事件名。这条规则让版本升级的改动集中在一两个文件（见 §12）。

### 5.4 类型依赖（全部为 devDependencies，精确 `0.2.1-rc.3`）

`@deepseek-ai/cordis`（~4.0.5）、`dsh-client-ui-slots`、`dsh-client-ui-primitives`、`dsh-client-store`、`dsh-client-ui-sidebar-right`、`dsh-client-ui-dockkit`、`dsh-client-ui-session`、`dsh-api-session-controller`、`dsh-client-resources`、`dsh-client-locale`、`dsh-client-ui-theme`、`dsh-client-ui-settings`、`dsh-client-ui-conversation`、`dsh-api-workspace-files`、`dsh-skill`、`react` / `@types/react`、`typescript`、`esbuild`、`vitest`、`jsdom`。

这些包在 npm 上都有 `0.2.1-rc.3`（已逐个核对）。

---

## 6. 安装与开发循环

### 6.1 前提

- **pnpm 需要先装好**：当前环境未找到（实测）；`corepack enable pnpm` 或 `npm i -g pnpm`，corepack 可下载 12.25.1。
- profile 目前没有 `node_modules`，首次安装会创建。

### 6.2 安装（私有仓库）

```bash
# 一条命令：安装依赖 + 选中 bundle
node scripts/install.mjs --profile web \
  --spec "git+ssh://git@github.com/<you>/dsh-plugin-design-preview.git#v0.1.0"

# 本地开发用 link：
node scripts/install.mjs --profile web \
  --spec link:/home/tom/Documents/Project/DSH-Plugin_Frontend_Preview

# 然后重启 dsh web；HMR 在多数情况下免重启
```

`scripts/install.mjs` 做两件事：在 profile 目录调用 `dsh plugin --profile web add <spec>`；把包名追加到 `~/.dsh/profiles/web/package.json` 的 `dsh.profile.bundles`（去重、保留格式）。`dsh plugin add` 会把新 bundle 追加进 `dsh.profile.bundles`（已实测）；脚本再做一次幂等校验，兼容只有依赖、没有选中的旧状态。

私有仓库必须用 CLI 安装：Web UI 的服务端安装使用净化环境，SSH agent/凭据通常不可用。

M0–M4 全程用 `link:` 本地开发；M5 才需要私有仓库地址与 tag，届时 `git init` 并推送即可。

> 为什么必须提交 `lib/`：git 依赖的 `prepare` 会被 pnpm 拦截（plugin-manager 会提示 `allowBuilds`）。我们不提供 `prepare`，安装即用。

### 6.3 开发循环

- `node scripts/build.mjs --watch` → 写 `lib/client.js`；
- `dsh-client-hmr` 500ms 轮询产物，mtime/size 变化即热替换（页面无需刷新；异常时刷新一次）；
- Host 侧（skill 文案）改动由 `dsh-hmr` 在下次重组时替换；
- 改 `package.json`/`cordis.patch.yml` 会触发重新组合；
- 类型检查 `tsc --noEmit`，单测 `vitest`。

### 6.4 版本与发布

- 打 tag `v0.1.0`（M2 可用）、`v0.2.0`（M3 功能完整）、`v1.0.0`（M5 验收后）。
- 每次发布前跑 `pnpm check`（typecheck + test + build + `git diff --exit-code lib/`）。
- 私有仓库的安装 spec 固定 tag，不使用分支名。

---

## 7. 里程碑与验收

> “验收”都是可执行动作，不是描述。任一验收不过，先按 §8 的回退处理，不改变架构。

### M0 — 骨架与路由证明（1.5 人天）

构建链、包骨架、bundle patch、Tab 类型、读字节、刷新、预填探针。

**验收（全部通过才进 M1）**
1. `lib/client.js` 被加载：Network 出现 `/plugins/dsh-plugin-design-preview/client.js`，控制台无 `__ModuleLoader__` 错误；
2. 打开 `foo.design.html` 进入我们的 Tab（不是文档预览）；
3. body 拿到正确 `sessionId` 与地址，`readBytes` 返回文本；
4. 外部修改文件后 ≤1s 触发重读（`version` 变化），旧请求被 abort；
5. 普通 `bar.html` 打开后，其 Tab 菜单出现「以设计稿打开」，点击后以我们的 Tab 打开同一文件；
6. 「发送测试」把一段文本追加进聊天输入框（会话已打开）。

### M1 — 画布（3 人天）

**验收**
- 4 个设备预设 + 缩放 + 适配宽度正确；窄栏不溢出；
- 明/暗切换后，用 `light-dark()` 写的设计稿跟随变化；插件自身 UI 无对比度问题；
- CSP 生效：设计稿里 `fetch('https://example.com')` 被拒；白名单 CDN 的脚本可加载；
- 5 MB 设计稿首屏 <1.5s；32 MiB 以上给出明确错误；
- 相对资源场景出现横幅且「切到内置预览」可用；
- 关闭 developer tools 后显示空状态且不执行脚本。

### M2 — 标注与批注（4 人天）→ **首个可用版本**

**验收**
- 20 个元素的测试稿，逐个点选，selector 唯一率 100%；
- pins 在滚动、缩放、设备切换后位置正确（误差 ≤2px）；
- 新增/编辑/删除/定位批注正常；刷新页面后批注仍在；
- 改动设计稿删除被标注元素 → 该条标 `stale`，其余仍定位正确；
- 同一文件两个 Tab，批注互相同步；
- 标注模式下设计稿自身按钮不被触发；退出后恢复可交互。

### M3 — 控件、兼容、反馈、i18n、skill（3.5 人天）

**验收**
- Codex 风格样例（3 变体 + 4 类 Tweak）原样打开：变体切换保留 DOM 状态；Tweak 改值即时生效、复位正确；
- 反馈预填包含文件、视口、主题、变体、控件值与每条批注；
- 预填失败时降级到剪贴板并提示；
- 中英切换即时生效，无残留英文；
- skill 出现在模型技能列表，能在新会话中按指引发出一份 `*.design.html`（skill 名用 `dsh-design-mockup`，避免与用户技能重名）。

### M4 — 测试与文档（2.5 人天）

**验收**
- `pnpm check` 全绿；单测覆盖 address/frame-doc/selector/feedback/protocol/CSP；
- README 双语、截图、限制与安全说明齐全；
- 新克隆仓库 → `pnpm install` → `pnpm build` → `lib/` 无 diff；
- `pnpm check:dsh --version 0.2.1-rc.3` 通过，且对不存在的版本给出清晰失败。

### M5 — 打包与安装验证（2 人天）

**验收**
- 在干净 profile（或删掉依赖后）按 README 装好，重启后可用；
- 卸载后无残留（`package.json`、bundles、node_modules）；
- `engines.dsh` 不匹配时插件被拒载但应用正常启动；
- 打 tag 并从 tag 安装成功；
- 按 §12.5 的升级清单完整走一遍，记录耗时。

**合计：14–17 人天（表中为基准 16.5，约 3 周全职）。** 第一个可用版本在 M2 结束，约 8.5 人天。

---

## 8. 风险与回退

| 风险 | 概率 | 影响 | 回退（不改架构） |
|---|---|---|---|
| Tab/服务 API 与 RC 版本不符 | 低 | 编译或运行失败 | M0 第一天暴露；`engines.dsh` 收窄；只依赖本文列出的公开面 |
| `requestDraftInitialization` 在目标会话不生效 | 中 | 反馈发不出去 | 降级 `setDraft`；再降级剪贴板（已内置） |
| 帧内 CSS 媒体查询不跟应用主题 | 高 | 部分设计稿暗色不对 | 已在 §3.8 说明；skill 里要求用 `light-dark()` / `data-dsh-theme`；不承诺媒体查询跟随 |
| 标注坐标在缩放/滚动下偏移 | 中 | 体验受损 | 坐标全部在帧内计算；固定 4 设备 × 3 缩放的手测矩阵 |
| 设计稿脚本报错导致桥不可用 | 中 | 只能看不能标注 | bridge 独立 script，互不影响；显示错误横幅 |
| CDN 白名单不够用 | 中 | 某些设计稿资源被拦 | 白名单集中在 `csp.ts`，加一行即可发版 |
| 大文件卡顿 | 低 | 交互迟滞 | 32 MiB 上限；>8 MiB 时提示；pins 用 rAF 合并更新 |
| pnpm 环境缺失 | 高（本机） | 装不上 | README 第一步给 corepack 命令；`install.mjs` 先检查 |
| 私有仓库凭据 | 中 | git 安装失败 | 只用 CLI 安装（继承 SSH agent）；README 给 SSH 与 token 两种写法 |

---

## 9. 明确不做

- 不接管普通 `.html` 预览；不替换内置 HTML 渲染器；
- 不打包相邻 `.js`/`.css`（检测到就提示切内置预览）；
- 不做区域框选（v1.1）、批注线程/回复、截图导出、跨设备同步；
- 不做 localhost / dev server / CDP / 反向代理；
- 不做 npm 发布与市场 index（按 ⑤ 的决定）；
- 不写系统提示，只注册一条按需加载的 skill。

---

## 10. 剩余未知（全部在 M0 关闭）

| 未知 | 关闭方式 | 若不成立 |
|---|---|---|
| 手写 ModuleLoader 外壳能否被加载 | M0 验收 1 | 用官方 `tsdown` 客户端预设产物对照修正 |
| 我们的 Tab 是否真的抢到 `*.design.html` | M0 验收 2 | 检查 pattern 与 band；必要时改 `canOpen` |
| `readBytes` + `useResource` 的实际刷新时序 | M0 验收 4 | 手动 `ctx.resources.source(address)` 订阅兜底 |
| Blob iframe 在应用页 CSP 下可导航 | M0 验收 2 后加一步 | 内置 HTML 预览已用同一手法，风险低；必要时改 `srcdoc` |
| `requestDraftInitialization` 对已打开会话的行为 | M0 验收 6 | 按 §8 降级链 |
| pnpm + link 安装在本机可行 | M0 前置步骤 | 手工 symlink 到 profile `node_modules` 并选中 bundle |

---

## 11. 决策记录（后续不再重开）

| 编号 | 决策 | 理由 |
|---|---|---|
| D1 | 文件名约定 `*.design.html`，不接管 `.html` | 渲染器注册表只能按扩展名匹配，接管不可按文件撤销；内置 HTML 支持相邻资源，我们是功能子集 |
| D2 | 一个资源 Tab 类型 + 一个菜单项，不做页面类型 | `openResource({kind})` 可强制类型且去重键含 kind（已核验） |
| D3 | 不注册 `documentPreviews` 渲染器 | 会与文档 Tab 头部叠加，且拿不到整块画布 |
| D4 | 标注层在帧内 Shadow DOM | 父页面无法访问跨源/沙箱帧 DOM；帧内坐标天然正确 |
| D5 | 预填优先 `requestDraftInitialization` | 语义明确（append），不覆盖用户草稿；有 `setDraft`/剪贴板降级 |
| D6 | 私有 git + 提交 `lib/`，无 `prepare` | pnpm 拦截依赖构建脚本；安装即用 |
| D7 | 尊重 `developerTools.enabled` | 与内置预览的安全预期一致，不静默执行脚本 |
| D8 | Host 半边只做 skill | 无需工具与文件系统权限，评审面最小 |
| D9 | 所有 DSH API 调用收敛到 `platform.ts`，并配类型矩阵 | 升级 DSH 时改动可定位；见 §12 |
| D10 | `engines.dsh` 只挡 0.3 及以上的破坏性升级，0.2.x 靠测试保证 | 私有单用户场景下，过窄的闸门只会让每次补丁升级都要发版 |

---

## 12. 版本适配策略

方案按 `0.2.1-rc.3` 拟订，但**没有把版本号写死进架构**：真正依赖 DSH 的地方被收敛到 14 个契约（其中 4 个是核心，缺了就不能工作），并全部经过 `platform.ts`。升级的代价是“改一两个文件 + 跑两类检查”，不是重写。

### 12.1 耦合面清单

| 契约 | 用途 | 稳定度 | 失效表现 | 兜底 |
|---|---|---|---|---|
| `ctx.sidebarRightTabs.register` + `SidebarRightTabDefinition` | 注册 Tab 类型 | 公开扩展点 | Tab 打不开 | 无（核心） |
| `sidebar.right.pane.tab` slot + 标准 props | 渲染 body | 公开扩展点 | body 空白 | 无（核心） |
| `sidebar.right.tab.menu.item` slot | 「以设计稿打开」 | 公开扩展点 | 菜单项消失 | 只支持 `*.design.html` |
| `ctx.slots.register` / `inject` | 全部注册 | 公开 | 插件不工作 | 无（核心） |
| `ctx.sidebarRight.openResource({ kind })` | 显式打开普通 `.html` | 公开 | 菜单项失效 | 提示改名 |
| `useResource` + `file` 地址语法 | 元数据与自动刷新 | 公开 | 停在加载态 | 手动刷新按钮 |
| `remote.workspaceFiles.readBytes` | 读文件 | 内部 Remote（文档预览同款） | 读不到内容 | 错误态 + 用内置预览 |
| `conversation.input.*`（`requestDraftInitialization`/`setDraft`） | 预填 | 输入契约头部标注 “Frozen” | 预填失败 | `setDraft` → 剪贴板 |
| `theme` 服务（`getTheme` / `theme/change`） | 明暗同步 | 公开 | 恒为亮色 | 读 `body[data-ds-dark-theme]` |
| `locale.register` | 双语 | 公开 | 只剩英文 | 英文兜底 |
| `skills.register` | 内嵌 skill | 公开 | skill 不出现 | README 说明 |
| `configForms.developerTools` | 脚本策略 | 半内部 | 策略失效 | 默认允许 + 显式提示 |
| `dsh.client` + ModuleLoader 外壳 | 加载 | 协议 | 插件不加载 | 无（核心） |
| `--dsw-alias-*` 令牌 | 配色 | 半内部 | 视觉退化 | `var(--token, fallback)` |

### 12.2 版本闸门

- 现在写 `engines.dsh: ">=0.2.1-rc.3 <0.3.0-0"`。**它覆盖整个 0.2.x**，所以 0.2.2/0.2.5 这类补丁与次版本升级不需要改范围、不需要重新发版；只有 0.3 才需要动。
- 不满足时 DSH 在启动阶段**拒载该插件**，应用照常运行（已核验）。这是一次“安全消失”，不会把主程序带崩。
- 上界写成 `<0.3.0-0` 是为了把 `0.3.0-rc.*` 也挡在外面；`<0.3.0` 会放行 RC，已用 DSH 自带 semver 验证。
- 不用 `peerDependencies` 表达 DSH 版本：一旦声明 `engines.dsh`，peer 检查就被忽略，两套规则只会互相干扰。

### 12.3 适配层

`src/client/platform.ts` 与 `src/host/platform.ts` 是唯一允许出现 DSH 名字的文件：

```ts
// 客户端适配层对外的形状（示意）
export const designTab = (ctx) => ({ register, open, observeMode })
export const fileOf = (address: string) => ({ sessionId, path, absolutePath? })
export const readDesign = (ctx, file, signal) => Promise<Uint8Array>
export const themeOf = (ctx) => ({ scheme, subscribe })
export const prefill = (ctx, sessionId, text) => Promise<'applied' | 'copied' | 'failed'>
```

其余代码只认这些函数和本地类型。升级时如果某个契约变了，只需要改这里并补一条单测。

同时保留**特性探测**，让部分变化只降级不瘫痪：

- `ctx.get('conversation')` 为空 → 预填走剪贴板；
- `ctx.get('theme')` 为空 → 读 `body[data-ds-dark-theme]`；
- `ctx.get('configForms')` 为空 → 不启用脚本策略闸门，改为默认允许并在工具栏提示；
- 菜单 slot 注入失败 → 只保留 `*.design.html` 路由，不影响主功能。

### 12.4 自动化检查

| 检查 | 频率 | 作用 |
|---|---|---|
| `pnpm check`（typecheck + 单测 + build diff） | 每次提交 | 自身回归 |
| `pnpm check:dsh --version <v>` | 每次 DSH 升级、发布前 | 在隔离 worktree 里把 devDeps 重钉到目标版本的 DSH 类型包，跑 `tsc --noEmit` + 纯逻辑单测。类型重命名、签名变化会在这里暴露 |
| GitHub Actions 定时任务 | 每周 | 取 npm 上最新的 `0.2.x`，自动跑 `check:dsh`；失败即说明有新版需要适配 |
| 运行时清单（§12.5） | 每次升级 | 类型检查覆盖不到的行为变化 |

类型矩阵只能证明“签名还对得上”；渲染、刷新、预填这些行为必须靠运行时清单。两者缺一不可，这也是为什么清单只有 6 步、10 分钟能走完。

### 12.5 升级清单（每次 DSH 升级）

1. `pnpm check:dsh --version <新版本>`；
2. 启动应用，打开 `fixtures/basic.design.html`，确认 Tab、渲染、刷新；
3. 打开一个普通 `.html`，用菜单「以设计稿打开」；
4. 标注一个元素，发送反馈，确认预填；
5. 切明暗，确认 `light-dark()` 样例跟随；
6. 新会话里确认 skill 在列表中。  
记录到 `CHANGELOG.md` 的 “Tested with DSH x.y.z”。

### 12.6 破坏时的处理成本

| 破坏类型 | 预计修复 | 说明 |
|---|---|---|
| 服务/类型重命名 | 0.5 天 | 改 `platform.ts` + 一处类型 |
| slot key 或 props 变化 | 1–2 天 | 改 Tab/body 注册与 props 取用 |
| 文件读取 API 变化 | 1 天 | 换读取实现，保留降级 |
| 输入/预填协议变化 | 0.5–1 天 | 降级链已经兜住最坏情况 |
| 清单/加载协议变化 | 1–2 天 | `dsh.client`、ModuleLoader 外壳 |
| 扩展点被移除 | 需重新评估 | 但所有外部插件都会受影响，概率低 |

旧版本不会丢：git tag 保留历史版本，需要时可以把安装 spec 钉回旧 tag。

### 12.7 多版本并行支持

暂不做。私有单用户场景下，策略是“向前修”：只用最新版，旧 tag 保底。如果将来要给团队或市场用，再在 `platform.ts` 里做按版本分支，并保留 N-1 支持窗口。

---

## 13. 实施状态（2026-12-01）

| 阶段 | 状态 | 说明 |
|---|---|---|
| M0 骨架与路由 | ✅ | 手写 ModuleLoader 外壳加载成功；`*.design.html` 路由、`readBytes`、刷新、菜单项、预填均验证 |
| M1 画布 | ✅ | Blob iframe、CSP、设备/缩放、主题（含 `light-dark()` 强制）、错误态、相对资源提示 |
| M2 标注与批注 | ✅ | selector 唯一性、pins、批注 CRUD、持久化、stale、同页多实例同步 |
| M3 控件与兼容 | ✅ | Tweak 四类控件 + 复位、carousel、`window.openai`、反馈预填、中英字典、skill |
| M4 测试与文档 | ✅ | 38 个单测、`check-lib`、`check-dsh`（对 0.2.1-rc.3 跑通）、双语文档、截图 |
| M5 打包与安装 | ✅（本机） | 真实 `pnpm add link:` + bundle 选中验证；e2e 用全新 profile 跑 14 项检查；私有远程推送待用户执行 |

验证命令与结果：

- `npm run check`：typecheck + 38 单测 + 构建 + 产物检查全部通过。
- `node scripts/check-dsh.mjs --version 0.2.1-rc.3`：隔离安装该版本类型包后类型检查与单测通过。
- `node scripts/e2e.mjs`：全新 profile 启动真实 `dsh web`，14 项检查通过（路由、bridge、主题、标注、预填、openai、carousel、控件、菜单项、无页面错误）。
- `dsh plugin --profile web add link:<repo>`：pnpm 真实安装，依赖与 `dsh.profile.bundles` 均正确。

未执行：把仓库推送到私有 GitHub 远程（需要用户的仓库地址与凭据）；因此 `git+ssh` 形式的安装尚待首次推送后验证。
