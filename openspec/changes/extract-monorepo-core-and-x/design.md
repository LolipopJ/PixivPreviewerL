# Design

## Context

动机与阶段规划见 [proposal.md](proposal.md)。当前两处已有代码构成了本次设计的直接基线：

- **`PixivPreviewerL`**：基于 `@require jquery` 与向 `document.head` 注入样式的 Light DOM 架构；具备成熟的双阶段预览（先开窗/出图，再异步补详情）、四象限自适应定位、长按单手模式、LRU 缓存、Schema 驱动的 `SettingsDraftSession` 面板（已由 `runtime-settings` / `settings-panel` 规范约束）、多语种热切换，以及 `scripts/release-files.mjs` / `scripts/verify-regression.ts`；但下载记录采用单键数组合并，且 `hide-favorites.ts` 仅 41 行页面一次性红心 SVG 扫描。
- **`XPreviewer`**：零 jQuery + Shadow DOM（`adoptedStyleSheets`）架构，采用 `pointer` 事件流；下载引擎采用「每条记录独立 GM 存储键 + `navigator.locks`」并发协调模型，彻底消除了多标签数组覆盖竞争，并带有 `test/photos.test.mjs` 原生 Node 测试；但缺少响应拦截、左上角爱心元信息、`/media` 页过滤及 Schema 化配置面板。

两者的运行环境均为 Chrome >= 107 的 Tampermonkey，目标包由 `tsdown` 打包为单文件 `.user.js`。

## Goals / Non-Goals

**Goals:**

- 原地建立 pnpm workspace Monorepo，实现 `packages/core` 零依赖 Shadow DOM 底座与 `apps/x`、`apps/pixiv` 的类型/样式/构建/发布隔离。
- 以显式模块装配替代中心化插件容器，使平台只打包自己接入的底座切片，保证 `apps/x` 极简无冗余体积。
- 定义清晰的平台适配器契约（预览、下载、按需过滤、配置 Schema、i18n 术语覆写），同步兼顾后续阶段 2（Pixiv 接入）与阶段 3（微博接入）的需求。

**Non-Goals:**

- 阶段 1 不改造 `apps/pixiv` 内部对 `packages/core` 的调用（保留其 jQuery 与原有运行时行为至阶段 2）。
- 阶段 1 不实现 `apps/weibo` 业务代码（阶段 3）。
- 阶段 1 不渲染预览窗口左上角正文 `#标签` 内容，仅保留数据结构字段与 UI 插槽（阶段 4）。
- 不向 npm 发布 `@previewer/core`，不保留根目录旧 `dist/` 构建副本。

## Decisions

### 1. Monorepo 目录与独立应用发布机制

```text
PixivPreviewerL/
+-- pnpm-workspace.yaml               # packages: ["packages/*", "apps/*"]
+-- package.json                      # 根脚本: typecheck / lint / format:check / test / build
+-- tsconfig.base.json                # strict, chrome107 target, bundler resolution, dom + es2023
+-- eslint.config.mjs                 # 统一 ESLint + Prettier + simple-import-sort; 仅 apps/pixiv 允许 jquery
+-- scripts/release.mjs               # 参数化发布脚本: --app <name> --version <semver>
+-- .github/workflows/release.yml     # workflow_dispatch(app, version)
+-- packages/
|   +-- core/                         # @previewer/core (仅源码导出，tsdown 直接打包内联)
+-- apps/
    +-- pixiv/                        # 原 src/ dist/ tsdown.config.ts CHANGELOG.md scripts/verify-regression.ts 迁入
    +-- x/                            # XPreviewer 迁入并接入 @previewer/core
```

- **内部源码包模式**：`packages/core/package.json` 的 `exports` 直接指向 `./src/*/index.ts`（或 `./src/index.ts`），各应用通过 `workspace:*` 引用并由各自 `tsdown` 打包内联进单文件 `.user.js`，避免多一层预编译产物同步成本。
- **类型隔离**：`tsconfig.base.json` 仅包含 `["node", "tampermonkey"]`；`apps/pixiv/tsconfig.json` 单独追加 `"jquery"`，确保 `packages/core` 与 `apps/x` 在编译期彻底禁止意外引用 `$`。
- **多应用发布**：由于 GitHub 仓库仅有一个 `releases/latest`，`scripts/release.mjs` 与工作流接收 `app` 参数：
  - 版本校验、更新 `apps/<app>/package.json`、`apps/<app>/CHANGELOG.md` 与 `apps/<app>/dist/<name>.user.js`；
  - 创建 `<app>-v<version>` Tag 并发布对应资产；
  - `@updateURL` / `@downloadURL` 指向对应 `apps/<app>/dist/<name>.user.js` 的 raw 地址。
- **备选方案权衡**：若保留多 Git 仓库并通过 npm 发布 `core`，在阶段 1~3 快速演进接口期间会产生高频发版与跨仓同步开销，因此采用单仓 Monorepo。

### 2. 显式模块装配替代中心化插件框架

```text
apps/<platform>/src/index.ts
  |-- attachNetworkInterceptor(...)           [document-start]
  +-- onDomReady(() => {
        const host = createUiHost(...)
        const i18n = createI18n(...)
        const settings = createSettingsStore(...)
        const dock = createDock(host, ...)
        mountSettingsPanel(host, settings, i18n, ...)
        createPreviewEngine(host, previewAdapter, ...)
        createDownloadManager / mountDownloadPanel(...)
        createFavoriteFilter(dock, favFilterAdapter, ...)
      })
```

- **子路径导出**：`packages/core` 按能力拆为子路径导出：`host`、`preview`、`downloads`、`fav-filter`、`settings`、`i18n`、`infra/network-interceptor`、`infra/request`、`infra/lru`、`infra/dom`、`infra/logger`、`infra/idb`。
- **为什么不用 `createPreviewerApp({ plugins })`**：三个平台在生命周期上存在本质差异（如 Pixiv 复用 `Stacc` 页面自带工具栏、`X` 在 `pbs.twimg.com` 隐藏下载与过滤 Dock），显式装配几行胶水代码比维护框架级生命周期钩子和上下文逃生舱更清晰，且能让 `tsdown` 对未引入的 `idb` 等模块实现零字节 tree-shaking。

### 3. 悬浮预览引擎与双阶段适配器契约 (`core/preview`)

预览沿用 `XPreviewer` 验证过的 `pointer` 事件流 + Shadow DOM 结构，吸收 `PixivPreviewerL` 的四象限最大可用面积缩放、LRU 解码缓存、预加载窗口、页码记忆与翻页延迟毛玻璃遮罩，并通过适配器将站点差异剥离：

```text
+---------------------------------------------------------------+
| [topLeft: favoriteBadge? | customBadges* | (reserved tags)]   |
|                                  [topRight: page | download]  |
+---------------------------------------------------------------+
|  <img> / CustomMediaElement (renderCustomMedia?)              |
|  + delayed blur loading overlay                               |
+---------------------------------------------------------------+
```

核心契约草图：

```ts
export interface PreviewGalleryItem {
  previewUrl?: string;
  originalUrl: string;
  filename?: string;
  directory?: string;
  loadImage?: (signal: AbortSignal) => Promise<HTMLImageElement | undefined>;
}

export interface PreviewGallery {
  id: string;
  items: PreviewGalleryItem[];
  initialIndex?: number;
}

export interface PreviewMeta {
  favorite?: { count: number; favorited: boolean };
  badges?: Array<{ text: string; tone?: "neutral" | "accent" | "danger" | "info" }>;
  /** 阶段 4 预留：阶段 1 暂不渲染 */
  tags?: Array<{ name: string; label?: string }>;
}

export interface PreviewAdapter<TTarget extends Element = Element> {
  findTarget(eventTarget: EventTarget | null): TTarget | null;
  getTargetId(target: TTarget): string | null;
  resolveGallery(target: TTarget, signal: AbortSignal): PreviewGallery | Promise<PreviewGallery | null>;
  loadMeta?(target: TTarget, galleryId: string, signal: AbortSignal): Promise<PreviewMeta | null>;
  renderCustomMedia?(ctx: {
    galleryId: string;
    container: HTMLElement;
    signal: AbortSignal;
    onReady: (width: number, height: number) => void;
    onError: () => void;
  }): (() => void) | false;
  onHoverTarget?(target: TTarget): void;
}
```

- **非阻塞渲染**：`resolveGallery` 就绪即加载并显示首图；`loadMeta` 并发发起，返回后校验当前预览 ID 仍匹配再更新左上角 DOM；`showFavoriteCount` 配置项关闭时不渲染 `favorite` 徽章。
- **扩展预留**：`PreviewMeta.tags` 仅存在于类型接口和顶栏占位容器中，阶段 1 不生成标签 DOM；`renderCustomMedia` 返回销毁函数或 `false`（回退默认 `<img>`），供阶段 2 Pixiv 动图 `ZipImagePlayer` 接入。

### 4. 下载引擎并发模型与进度驱动 30s 停滞超时 (`core/downloads`)

延续 `XPreviewer` 的「每条记录独立 GM Key（`<namespace>.download.<id>`）+ `<namespace>.downloads.changed` + `navigator.locks`」方案，彻底避免数组整块读写竞争，并扩展以下机制：

- **停滞超时状态机**：
  1. 启动传输时记录 `lastLoaded = 0`，启动 `stallTimeoutMs`（默认 `30_000` ms）本地定时器，并写入 `expiresAt = now + stallTimeoutMs + graceMs`。
  2. `onprogress` 每次收到 `loaded > lastLoaded` 时：更新 `lastLoaded = loaded`，**重置本地 30s 停滞定时器**；按节流间隔持久化新进度并顺延 `expiresAt = now + stallTimeoutMs + graceMs`。
  3. 若进度（包括首包等待）连续 30s 未增长，定时器触发 `abort()` 并将记录标记为 `failed`（`error: "timeout"`）。
  4. 远端标签页读取存储时，若 `record.status === "downloading"` 且 `Date.now() >= record.expiresAt`，直接按 `interrupted` 呈现并安排单次延时刷新，无需全局心跳轮询。
- **传输与保存策略**：适配器提供 `buildRequestOptions(record)`（X 使用 `{ anonymous: true }`；Pixiv/微博注入对应 `Referer`）和可选 `resolveRecordLink(record)`；若记录携带 `directory` 且 Tampermonkey 支持 `GM_download`，优先保存至子目录并在失败时静默回退 `<a download>`。

### 5. 旁路网络拦截器与单向按需「过滤已收藏」(`core/infra/network-interceptor` + `core/fav-filter`)

- **单次被动包装**：在 `@run-at document-start` 对 `unsafeWindow.fetch` 与 `unsafeWindow.XMLHttpRequest` 各安装一次轻量旁路钩子。`fetch` 通过 `response.clone().json()` 异步读取；`XHR` 在 `load` 事件读取 `response`/`responseText` 解析 JSON。所有异常吞吐隔离，绝不篡改原始返回值或影响请求时序。
- **单向按需过滤**：
  - `createFavoriteFilter` 监听路由变化（`popstate`、包装 `history.pushState`/`replaceState`、可选 `window.onurlchange`），通过 `adapter.isSupportedPage(url)` 控制右下角按钮 `hidden` 属性。
  - 点击按钮时仅调用一次 `adapter.hideFavoritedItems()`，对当前页面命中的作品容器设置 `hidden` 与标记属性；**不建立常驻开关状态，也不开启 `MutationObserver` 自动隐藏**，用户向下滚动加载新内容后再次按需点击即可。

### 6. 可组合 Schema 配置与跨标签合并 (`core/settings` + `core/i18n`)

- **模块化 Schema**：`core/preview`、`core/downloads` 等各自导出 `FieldDescriptor` 片段与默认值；平台调用 `composeSettingsSchema([...slices, ...platformFields], crossValidators)` 自动推导强类型 `Settings` 与 `UserSettings`。
- **草稿与面板**：完整复用 `PixivPreviewerL` 已验证的 `SettingsDraftSession`（草稿隔离、单字段恢复/撤销、全量恢复、远端保存保留本地已编辑字段）。UI 使用纯 DOM 渲染在右下角 Shadow DOM 非模态面板中；仅当存在 `section === "advanced"` 的字段时才渲染「高级设置」折叠区块，否则完全省略以保持 X / 微博面板简洁。
- **可扩展 i18n**：`core/i18n` 提供语言解析（`auto` 跟随页面语言或手动覆盖）与公共词条；平台传入补充词条与覆写词条（如将通用「收藏」文本覆写为 X 的「喜欢/爱心」）。

### 7. `apps/x` 响应索引与数据提取策略

- **内存索引**：在 `apps/x` 中维护容量上限（如 1000 条）的 LRU `Map<tweetId, XTweetRecord>`，存储 `favorited`、`favoriteCount`、媒体列表（`asset`, `format`, `alt`）及预留 `hashtags` 数组。
- **防御性 GraphQL 提取**：由于 X 的 GraphQL 端点（`UserMedia`、`HomeTimeline`、`TweetDetail`、`Bookmarks`、`Likes`、`SearchTimeline` 等）响应层级多变，解析器通过白名单 URL 过滤后递归遍历 JSON 节点，识别带 `rest_id` 与 `legacy`（或包裹在 `tweet_results.result.tweet` 内）的推文对象提取字段。
- **双源兜底**：预览 `loadMeta` 与 `/media` 页 `hideFavoritedItems` 优先查内存 LRU 索引；若命中首屏 SSR/水合推文（未经过 XHR/fetch GraphQL），回退沿用 `XPreviewer` 已有的 `__reactFiber$` 读取 Redux `entities.tweets.entities[id]`，两者均无数据时优雅跳过而不报错。

## Risks / Trade-offs

- **[X GraphQL 字段路径变更]** → 防御性遍历多形态推文节点（兼容 `TweetWithVisibilityResults`），并以 React Fiber Redux 状态作为兜底；字段缺失时降级为不展示爱心数或跳过该项隐藏。
- **[X `/media` 虚拟滚动复用节点]** → X 时间线/媒体网格在极端长列表滚动下可能复用列表项节点；采用单向按需点击隐藏（`style.display = "none"` 或 `hidden`）且避免破坏外层虚拟列表占位容器（如仅隐藏内部卡片容器或待实机验证具体外层包裹元素），如有布局异常仅需调整 `apps/x` 适配器选择器，不涉及 `core` 改动。
- **[`document-start` 与 `document.body` 时序]** → 拦截器在 `document-start` 同步挂载，Shadow DOM 宿主与 Dock 严格等待 `document.readyState !== "loading"` 或 `DOMContentLoaded` / `body` 就绪后挂载。
- **[仓库迁移丢失 Git 历史]** → 实施时使用 `git mv` 迁移 `PixivPreviewerL` 原有文件至 `apps/pixiv/`，保持历史记录可追溯。

## Migration Plan

1. 原地搭建 `pnpm-workspace.yaml` 与根配置，`git mv` 迁移 `PixivPreviewerL` 至 `apps/pixiv/` 并验证构建/类型检查/现有回归测试全部通过。
2. 分层建设 `packages/core`（基础设施与宿主 → Schema 配置 → 下载引擎 → 预览引擎与过滤器）并编写 Node 原生单元测试覆盖纯逻辑核心（停滞超时、草稿合并、拦截器）。
3. 迁入 `XPreviewer` 至 `apps/x` 并接入 `@previewer/core`，运行跨包 `typecheck`/`lint`/`format:check`/单测与临时构建验证产物。
4. 在浏览器 Tampermonkey 中实机验收 `apps/x`（与 `apps/pixiv` 回归）后合入，随后按计划推进阶段 2（Pixiv 接入 Core）、阶段 3（Weibo）、阶段 4（左上角正文 `#标签`）。
