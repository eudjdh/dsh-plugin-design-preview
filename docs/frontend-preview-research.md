# DSH 前端设计稿预览插件：调研与方案

> **状态：已被 [implementation-plan.md](implementation-plan.md) 取代（2026-12-01 定稿）。** 本文保留为过程记录，方案性结论以定稿为准。


> 状态：调研稿（尚未开始写插件）
> 环境：DSH `0.2.1-rc.3`，Web profile，GUI `http://192.168.119.128:3080`
> 目标：在 DSH Web GUI 里复刻 Codex 的“前端设计稿/页面预览 + 视觉批注”体验

---

## 1. 结论摘要

1. **不需要从零做一个新的预览面板。** DSH 的右栏文档预览（`@deepseek-ai/dsh-client-ui-sidebar-documentpreview`）已经具备：
   - 文件打开、右栏 Tab、标题、自动刷新、手动刷新、渲染器下拉；
   - 在 `sandbox="allow-scripts"` 的 iframe 里渲染 HTML；
   - **可插拔的文档渲染器注册表**：外部插件可以给 `.html` 注册更高优先级的渲染器，并接管预览主体。

   这意味着插件的核心可以是一个“设计稿渲染器”，而不是复制整套文件预览基础设施。

2. **Codex 的“前端预览”其实是两个相邻能力**：
   - **In-app browser**：在应用内打开 localhost / 文件 / 公网页面，支持元素/区域批注、样式反馈，并让 Agent 通过 Browser 插件操作页面。
   - **Visualize / mockups**：Agent 生成 HTML 片段，应用在沙箱 iframe 里内联展示，提供 `Tweak` 设计控件、变体轮播和宿主桥。
   两者共用的交互模型是：**隔离的渲染面 + 宿主桥 + 把视觉反馈带回对话**。

3. **建议 v1 先做静态 HTML 设计稿**（自包含 HTML 或片段），复用文档预览渲染器：
   - 设备尺寸、主题、缩放；
   - 元素/区域标注、批注列表、批注持久化；
   - “发送到对话”（预填聊天输入框，或直接发送）；
   - 兼容 Codex 的 `Tweak`、`.viz-carousel`、`window.openai` 约定；
   - 文件改动后自动刷新，批注跟着文件走。

4. **localhost 运行中应用的“实时页面 + 批注”放到 v2**。DSH 已有 `ui-sidebar-browser`（Web profile 默认关闭），但它只是普通 iframe，无法向跨源页面注入批注脚本；要复刻 Codex 的 in-app browser，需要反向代理注入脚本，或走 CDP/Playwright，属于另一个量级的工程。

---

## 2. DSH 插件开发约定

### 2.1 Profile、Bundle、Plugin

- **Profile**：`$DSH_HOME/profiles/<name>/`，持有 `package.json`（依赖 + `dsh.profile.bundles` 有序列表）和 `cordis.patch.yml`（用户覆盖层）。
- **Bundle**：一个带 `dsh.bundle.patch` 声明的包。它的 patch 文件按顺序叠加到 profile 组合树上，用来插入/禁用/覆盖插件行。一个包可以同时是 bundle 和 plugin。
- **Plugin**：Cordis 插件，通常是一个包：

```jsonc
{
  "name": "dsh-plugin-design-preview",
  "type": "module",
  "main": "lib/index.js",
  "exports": {
    ".": "./lib/index.js",
    "./client": "./lib/client.js",
    "./cordis.patch.yml": "./cordis.patch.yml",
    "./package.json": "./package.json"
  },
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": {
      "platform": "web",
      "inject": [
        "@deepseek-ai/dsh-client-ui-sidebar-documentpreview",
        "@deepseek-ai/dsh-api-workspace-files",
        "@deepseek-ai/dsh-client-resources",
        "@deepseek-ai/dsh-client-ui-conversation",
        "@deepseek-ai/dsh-api-session-controller"
      ]
    }
  }
}
```

`dsh.client.inject` 是**模块加载顺序**（这些包要先于本插件进入浏览器模块图），不是运行时服务注入。运行时服务注入是 client 入口里 `export const inject = [...]`。

### 2.2 一个插件的“两半”

- **Host 半边**：包入口 `lib/index.js`，普通 ESM Cordis 插件（`export function apply(ctx)` / `export const inject` / `Config`）。它能访问文件系统、进程、工具、系统提示等 Host 服务。
- **Client 半边**：`lib/client.js`，由 `dsh-client-modules` 作为浏览器 bundle 提供。它必须是一个自注册工厂：

```js
window.__ModuleLoader__.load({
  id: "dsh-plugin-design-preview",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    // bundle 内容，require("react")、require("@deepseek-ai/dsh-client-ui-primitives") 等
    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  }
});
```

- Client bundle 的运行时 `require` **只能解析平台模块表**：React、`react/jsx-runtime`、`react-dom`、`@deepseek-ai/cordis`、`@deepseek-ai/dsh-client-store`、`@deepseek-ai/dsh-client-ui-slots`、`@deepseek-ai/dsh-client-ui-primitives`、`@deepseek-ai/dsh-client-ui-dockkit` 等。
- 对其他 DSH 客户端包**只能 `import type`**；所有运行时协作通过 Cordis 服务（`ctx.xxx`）完成。这是外部插件能稳定工作的关键约束。
- 因此本插件可以只依赖平台模块 + 类型包，编译时把 React/primitive 标成 external。

### 2.3 UI 扩展：Slots

DSH 的 UI 组合是 Slot 系统：

- 四种 Slot：`single`、`list`、`keyed`、`chain`；
- 声明 Slot 的包拥有它；其他包通过 `ctx.slots.register` 往里注册；
- 通过 `ctx.slots.inject(name, cb)` 等待 Slot 声明存在再注册，声明消失时自动清理；
- Slot 组件会收到框架注入的 props：runtime（owner/tab/session）、`renderSlot`、store、inject face、locale `t`；
- 典型注册：

```ts
ctx.effect(
  () => ctx.slots.inject("sidebar.right.tab.document", () =>
    ctx.slots.register(
      { name: "sidebar.right.tab.document", key: "design-preview", locale: "designPreview" },
      DesignBody,
    ),
  ),
  "design-preview: body",
);
```

### 2.4 数据访问

- **文件内容**：`ctx.remote.workspaceFiles.readBytes(sessionId, path, {}, signal)`；文件元数据通过 `useResource<'file'>(address)` 订阅。
- **文件地址**：`dsh-resource://file/session/<sessionId>/<path>`；`absolute/<path>` 没有授权 Session，会失败。
- **自动刷新**：文档预览已经按根文件建立 `ResourceGroup`；文件变化会触发重新读取。我们不需要自己写 `fs.watch`。
- **会话/输入**：`ctx.sessions.using(sessionId, { source }, cb)` → `reference.binding.ctx` → `ctx.conversation.input.for(binding.ctx)` → `setDraft` / `focus`；或 `ctx.conversation.sendSession(binding.session, text, [], 'queue')` 直接发送。
- **本地持久化**：`localStorage` 足够存批注/设备偏好；跨浏览器/跨设备持久化以后再上 Host 存储。

### 2.5 安装与开发循环

```bash
# 1) 本地包链接进 profile
dsh plugin --profile web add link:/home/tom/Documents/Project/DSH-Plugin_Frontend_Preview

# 2) 因为包带 dsh.bundle.patch，安装后会被选为 bundle；
#    如果没有自动启用，在 ~/.dsh/profiles/web/cordis.patch.yml 里加：
#    - id: ui-design-preview
#      disabled: false

# 3) 重启 dsh web，或依赖 HMR 重组合
```

开发时：

- Host 侧代码改动：`dsh-hmr` 监听 profile 配置和链接包文件；必要时重启。
- Client 侧 `lib/client.js` 改动：`dsh-client-hmr` 会轮询每个 client 入口产物的 mtime/size，重建后可热替换；如果没有触发，刷新页面即可拿到新 revision。
- 插件管理器会检查 `engines`/peer 版本；开发期建议 pin 到 `0.2.1-rc.3`，避免 API 漂移。

### 2.6 安全与版本

- Host 插件在进程内执行，拥有用户权限；Client 插件在应用同源页面执行。设计稿内容必须当成**不可信 HTML**。
- 版本：当前安装是 `0.2.1-rc.3`，npm 上同版本可装；DSH 迭代很快，插件要显式声明兼容范围。

---

## 3. Codex 前端预览拆解

### 3.1 In-app browser（应用内浏览器）

官方文档：<https://developers.openai.com/codex/app/browser>

要点：

- 在线程内打开 localhost dev server、file-backed preview、无需登录的公网页面；
- 打开方式：工具栏、点 URL、手动导航、`Cmd/Ctrl+Shift+B`；
- 不支持登录态、浏览器 profile、cookie、扩展、已有标签页；
- **Annotation mode**：选元素或区域（Shift+点击选区域），提交 comment；支持样式微调（字体、文字、间距、颜色）并即时预览；
- 批注留在页面上，用户在对话里让 Codex 处理；
- **Browser use**：Browser 插件让 Agent 点击、输入、检查渲染状态、截图、下载资源、执行只读页面 JS；受允许/阻止站点管理；
- **Developer mode**：受控 CDP，检查 console/network/DOM/styles。

实现形态（从本机 Codex 产物推断）：Electron 应用内 webview + 独立会话/权限 + 注入的批注层 + 把批注作为对话上下文。这不是一个普通 iframe 能做到的。

### 3.2 Visualize / mockups（设计稿/可视化）

本机产物：

- Skill：`/home/tom/.codex/plugins/cache/openai-bundled/visualize/1.0.97/skills/visualize/SKILL.md`
- Mockup 指南：同目录 `mockups.md`
- 宿主桥：`assets/standalone-shell.js`、`assets/standalone-host-bridge.js`
- 真实产物：`/home/tom/.codex/visualizations/2026/11/20/01a1f68d-9343-7071-9e5c-f5c76d354e08/chat-composer-preview.html`

模型约定：

- 写一个 **HTML fragment**（不要 `<!doctype>`/`<html>`/`<head>`/`<body>`），带唯一根 id；
- 资源只允许 CDN 白名单；
- 在最终回复里用一个特殊 content reference 指向文件，宿主把它渲染进对话；
- 宿主提供 `Tweak` 设计控件：`addSlider` / `addColorPicker` / `addToggle` / `addSelect`；
- 宿主提供 `.viz-carousel` 变体轮播：每个 `[data-variant]` 是完整设计，宿主负责前后按钮、计数、命名选择器；
- 宿主提供 `window.openai`：`widgetState`、`setWidgetState`、`sendFollowUpMessage`；
- 渲染面是 **sandbox iframe + CSP**，宿主通过 MessageChannel 与 iframe 通信，iframe 内不能访问宿主。

这部分和 DSH 的“右栏文档预览”非常契合：我们缺的是 **设计稿专用渲染器 + 批注/控件层**，而不是渲染容器本身。

---

## 4. DSH 现状与差距

### 4.1 已有的

| 能力 | DSH 现状 |
|---|---|
| 右栏文件预览 | `ui-sidebar-documentpreview` 已内置，支持 Markdown/代码/图片/PDF/Office/HTML/纯文本 |
| HTML 渲染 | 已有内置 renderer：静态模式 DOMPurify + 无脚本 iframe；交互模式 Blob iframe + `sandbox="allow-scripts"`，可打包直接 `.js`/`.css` |
| 可插拔渲染器 | `ctx.documentPreviews.register({ id, extensions, priority, loading, title })` + `sidebar.right.tab.document` keyed slot |
| 文件自动刷新 | 文档预览按根文件建立 ResourceGroup，文件变化自动重读 |
| URL 页面预览 | `ui-sidebar-browser` 支持 HTTP(S)/localhost，Web 默认关闭；取消禁用即可用 |
| 会话输入 | `ctx.conversation.input` / `ctx.sessions` 可以预填或直接发送消息 |
| UI 组件 | `ui-primitives`：Button、Switch、Pill、SegmentedControl、Menu、Tooltip、Input、InlineEditor、Tag、StateDot 等 |

### 4.2 缺的

- 设计稿专用渲染器：设备尺寸、主题、缩放、全屏画布；
- 元素/区域选择、标注 pins、批注列表、批注持久化；
- 把批注组织成 Agent 可执行的反馈并回传对话；
- Codex 兼容层：`Tweak`、`.viz-carousel`、`window.openai`；
- localhost 运行中页面的批注（需要代理/CDP，v2）。

### 4.3 关键架构判断

**不要新开一个“Design”Tab 类型。** 新 Tab 需要自己解决文件地址、读取、观察、标题、生命周期、右栏布局，几乎是把文档预览重写一遍。正确做法是：

> 注册一个 `priority: 'extension'` 的 `.html` 文档渲染器，接管“设计稿”的展示；保留文档预览的 Tab、标题、刷新、渲染器下拉和文件观察。

---

## 5. 推荐方案：`dsh-plugin-design-preview`

### 5.1 v1 范围

输入：

- 自包含 HTML 文件（内联 CSS/JS，或 CDN 资源）；
- Codex 风格的 HTML fragment（无 `<html>` 包裹，自动包一层）；
- 可选：同目录直接 `.css` / 经典 `.js` 资源（沿用文档预览的打包思路）；
- 不承诺：ES module 相对导入、CSS `url()` 本地资源、运行时 `fetch`、完整前端工程。

不做：

- 不启动 dev server；
- 不代理 localhost；
- 不执行 Agent 侧浏览器操作（点击/截图）；
- 不替换系统浏览器/预览应用。

### 5.2 用户流程

1. Agent 写 `login-design.html`（或 3 个变体 + `Tweak`），调用 `present`；
2. 用户点交付卡片/文件链接 → 右栏文档 Tab；
3. 插件以“设计预览”渲染器打开：
   - 顶部浮动工具条：设备（Fill/Mobile/Tablet/Desktop）、主题、缩放、标注、批注数、设计控件、发送；
   - 画布：居中设备框 + 真实 iframe；
   - 标注模式：hover 高亮，点击选元素，Shift+拖拽选区域；
   - 批注面板：列表、编辑、删除、定位；pins 在页面内；
   - 变体：如果检测到 `.viz-carousel`，工具条出现上一个/下一个/命名选择；
   - 设计控件：如果设计里 `new Tweak(...)`，工具条出现“Design”面板；
4. 点“发送到对话”：
   - 组织 Markdown（文件路径、视口、变体、Tweak 值、每条批注的 selector/文本/样式）；
   - 预填当前会话聊天输入框（推荐），或直接 `sendSession`；
5. Agent 修改文件 → 文档预览自动刷新 → 批注 pins 按 selector 重新定位；用户继续标注。

### 5.3 渲染与隔离

```
Parent (DSH app origin)
  └─ DesignBody (React)
       ├─ 工具条 / 批注面板 / Tweak 面板
       └─ <iframe sandbox="allow-scripts" src=blobURL>
            └─ bootstrap 文档
                 ├─ CSP meta
                 ├─ 设计稿 HTML
                 └─ bridge.js (annotation overlay / Tweak / carousel / openai shim)
```

- iframe **不带 `allow-same-origin`**：设计稿脚本无法读取父页面 DOM、cookie、localStorage、DSH API；
- 父页面不向 iframe 传任何函数/对象，只通过 `MessageChannel` 端口通信；
- 父页面校验 `event.source === iframe.contentWindow`，并用严格 schema 校验消息；
- 设计稿 HTML 用 Blob URL 加载，避免 `srcdoc` 转义和长度问题；
- CSP 建议（与 Codex 类似）：
  - `default-src 'none'`
  - `script-src 'unsafe-inline' 'unsafe-eval'` + CDN 白名单（esm.sh/jsdelivr/unpkg/cdnjs/cdn.tailwindcss.com）
  - `style-src 'unsafe-inline'` + Google Fonts
  - `img-src data: blob: https:`（或收窄到白名单）
  - `connect-src 'none'`（禁止设计稿发网络请求）
  - `frame-src 'none'`、`form-action 'none'`
- 设计稿里的 `<a target="_top">`、下载、弹窗、表单提交都被 sandbox 拦住。

### 5.4 批注模型

```ts
type DesignComment = {
  id: string;
  kind: "element" | "area";
  selector?: string;          // element: CSS path
  area?: { x: number; y: number; w: number; h: number }; // 相对文档归一化
  label: string;              // 元素文本/标签，用于列表展示
  note: string;               // 用户批注
  snapshot?: ElementSnapshot; // tag/text/classes/styles，用于 selector 漂移时兜底
  viewport: { width: number; height: number };
  createdAt: number;
  stale?: boolean;
};
```

- selector 生成策略：`#id` → `[data-testid]` → 唯一 class 组合 → 从最近的稳定祖先往下 `tag:nth-of-type(n)`；
- 覆盖层放在 iframe 内的 **Shadow DOM** 里，避免设计稿 CSS 影响 pins；
- 文件刷新后，bridge 重新查找 selector；找不到标 `stale`，列表提示“设计已变，请重新定位”；
- 持久化 key：`sessionId + absolutePath`，存 `localStorage`；同一文件多 Tab 用 `storage` 事件同步。

### 5.5 Codex 兼容层

在 bridge 里提供：

- `window.Tweak`：实现 `addSlider` / `addColorPicker` / `addToggle` / `addSelect`，把控件描述 `postMessage` 给父页面；父页面渲染控件并回传值；`onChange` 仍在 iframe 内执行；
- `.viz-carousel`：检测直接子元素 `[data-variant]`，初始只显示第一个，父页面渲染 prev/next/计数器/命名选择；
- `.viz-dotted-background`：点阵背景；
- `window.openai`：`widgetState` / `setWidgetState` / `sendFollowUpMessage` 的内存或 localStorage shim；`sendFollowUpMessage` 变成“预填一条对话消息”；
- `light-dark()` / `prefers-color-scheme`：父页面主题切换时向 iframe 发送 `set-theme`。

这样，Codex 的 visualize 产物基本可以原样在 DSH 里打开。

### 5.6 发送反馈的格式

```md
我在设计预览里留了 3 条批注，请只改这些地方，保持其他结构不变。

文件：`frontend/design/login.html`
视口：Mobile 390×844，主题：light，变体：Compact
设计控件：radius=18, accent=#7c3aed

1. `button.cta`（文本 “Get started”）
   - 批注：移动端太宽，请改成全宽，但保持卡片高度不变。
   - 快照：display=flex; width=320px; padding=12px 20px; font-size=15px

2. `section.pricing > div:nth-of-type(2)`（文本 “Pro”）
   - 批注：这个卡片的间距太紧，和左右卡片不一致。

3. 区域（x=0.12, y=0.44, w=0.76, h=0.18）
   - 批注：这个 tooltip 遮住了图表，请移到图表边界内。
```

预填实现：

```ts
const ref = ctx.sessions.retain(sessionId, { source: "designPreview" });
const binding = await ref.ready;
const input = ctx.conversation.input.for(binding.ctx);
const current = input.state.getSnapshot().draft;
input.setDraft(current ? `${current}\n\n---\n\n${feedback}` : feedback);
input.focus();
ref.release();
```

如果 `input.for` 不可用，退化为 `ctx.conversation.sendSession(binding.session, feedback, [], "queue")` 或复制到剪贴板。

### 5.7 为什么不做 localhost 实时批注（v1）

DSH 的 `ui-sidebar-browser` 是普通 iframe：跨源页面无法注入脚本，拿不到 DOM、元素坐标、样式。要复刻 Codex 的 in-app browser 批注，需要：

- **反向代理注入**：本地起一个只监听 loopback 的代理，转发目标 dev server，重写 HTML 注入 bridge，处理 HMR WebSocket、cookie、CSP、绝对路径、SSRF 白名单；或
- **CDP/Playwright**：Host 侧跑无头 Chromium，把页面截图/元素树暴露给前端，批注通过 CDP `DOM.getNodeForLocation` 完成。

两者都比 v1 大一个量级。建议 v2 单独做，并先明确只支持 loopback。

---

## 6. 实施路线

| 阶段 | 内容 | 预估 |
|---|---|---|
| M0 | 包骨架、esbuild + ModuleLoader wrapper、bundle patch、link 安装、注册一个 Hello renderer | 0.5–1 天 |
| M1 | DesignBody：Blob iframe、CSP、设备/主题/缩放、bridge 基础消息、自动刷新 | 1–2 天 |
| M2 | 元素/区域选择、Shadow DOM overlay、批注列表、localStorage、发送到对话 | 2–3 天 |
| M3 | Tweak、`.viz-carousel`、`window.openai` 兼容、i18n、空/错/大文件状态 | 1–2 天 |
| M4 | 测试、文档、打包、可选系统提示/技能（教模型怎么写设计稿） | 1–2 天 |
| v2 | localhost 代理 + 批注 / CDP 浏览器控制 | 另议 |

---

## 7. 风险与备选

- **DSH 版本漂移**：`0.2.1-rc.3` 是 RC；document preview 的 slot/registry API 可能变。锁定版本，类型检查 + 启动 smoke test。
- **外部渲染器 API 的稳定性**：目前是公开 README 描述的扩展点，但仍是客户端内部契约；需要在实际版本上做 M0 spike 验证。
- **CSP/CDN 兼容**：设计稿常用 Tailwind CDN、Google Fonts、esm.sh；白名单要够用但不能放开 `connect-src`。
- **批注 selector 漂移**：设计稿改动后元素路径可能变；用 snapshot + 文本兜底，标 stale，不要静默错位。
- **发送反馈的输入接口**：`input.for(binding.ctx)` 是可行路径，但属于较深 API；准备 `sendSession` / 剪贴板降级。
- **大文件/大量 DOM**：32 MiB 上限、iframe 重载成本；必要时限制批注数量/频率。
- **多 Tab 同步**：localStorage + storage 事件；同一文件在两个 Tab 的批注要一致。

---

## 8. 待确认

1. 你要的是 **静态设计稿**（HTML mockup，Codex visualize 风格），还是 **localhost 运行中的应用**（Codex in-app browser 风格）？
2. v1 是否接受“只支持自包含 HTML / 片段，相对资源有限”？
3. 批注回传：预填聊天框（推荐，用户可改）还是直接发送？
4. 是否需要中英双语、暗色主题、Codex `Tweak`/carousel 兼容作为 v1 必选？
5. 插件是只给自己用，还是要发布到 npm / 插件市场（影响包名、版本兼容、构建产物）？
