# Proposal

## Why

当前 `PixivPreviewerL` 与独立仓库 `XPreviewer` 已分别实现悬浮预览、原图下载管理与配置面板，后续还需要接入微博平台。继续分仓维护会导致交互状态机、多标签下载同步、配置草稿合并等通用逻辑重复演进。需要将通用能力沉淀为零依赖 Shadow DOM 底座，并将当前仓库原地改造为 pnpm workspace Monorepo，支持多平台按需接入与独立发布。

## What Changes

- **原地改造为 pnpm workspace Monorepo**：建立内部通用底座包 `packages/core`（`@previewer/core`）与独立用户脚本应用目录 `apps/*`（本期包含 `apps/pixiv` 与 `apps/x`，为后续 `apps/weibo` 预留统一规范）；共享根级 TypeScript、ESLint、Prettier 配置，并提供参数化按应用发布脚本与工作流（`workflow_dispatch(app, version)`、Tag `<app>-v<version>`、raw `@updateURL`/`@downloadURL`）。
- **BREAKING**：移除根目录单包构建与旧产物路径 `dist/pixiv-previewer-l.user.js`，不保留兼容层或双路径副本；各应用在 `apps/<app>/dist/` 下维护独立产物、版本号与 `CHANGELOG.md`。
- **抽离零依赖 Shadow DOM 通用底座（`packages/core`）**：采用显式装配的功能模块风格（无中心插件框架，支持 tree-shaking），包含以下按需接入能力：
  - `host`：基于 `all: initial` 与 `adoptedStyleSheets` 的 Shadow DOM 宿主，以及右下角浮动圆形按钮 Dock。
  - `preview`：悬浮预览引擎，提供悬停延迟、Ctrl/Meta 保持、长按单手模式及环形进度条、四象限自动缩放、滚轮/方向键/点击翻页与延迟毛玻璃遮罩、LRU 解码缓存与页码记忆、右上角分页数与原图下载按钮（含进度与结果提示）、异步非阻塞 `loadMeta` 渲染左上角收藏/点赞数与自收藏状态及平台自定义徽章；**在 `loadMeta` 与顶栏结构中预留 `tags` 扩展字段与标签槽位但阶段 1 暂不渲染**，并预留 `renderCustomMedia` 钩子供后续 Pixiv 动图接入。
  - `downloads`：基于每条记录独立 GM 存储键与 `navigator.locks` 的跨标签下载引擎与右下角管理面板；采用**基于实际下载进度的停滞超时判定**（进度每推进重置 30 秒计时并刷新 `expiresAt`，进度停滞同一位置满 30 秒判定超时中止）；支持平台自定义请求头/`anonymous`、可选子目录保存（`GM_download` 回退 `<a download>`）及记录链接解析。
  - `fav-filter` 与 `infra/network-interceptor`：在 `@run-at document-start` 旁路拦截 `fetch`/`XMLHttpRequest` JSON 响应；右下角按需「过滤已收藏」按钮按页面路由控制显隐（Pixiv 所有匹配页面显示，X 仅用户 `/media` 页显示，微博仅用户相片页显示），**每次点击单向执行一次过滤**（不做常驻开关或自动监听模式）。
  - `settings` 与 `i18n`：可组合的声明式 Schema 配置系统（草稿隔离、单字段恢复默认与撤销、全部恢复默认、跨标签合并保留本地草稿、完整校验）、右下角非模态 Shadow DOM 面板（未注册 `advanced` 字段时不渲染高级设置折叠区），以及多语种解析与平台术语覆写。
  - `infra`：按需引入的工具子模块（`network-interceptor`、`request`、`lru`、`debounce`、`dom`、`logger`、可选 `idb`）。
- **迁入并增强 X 平台（`apps/x`）**：将 `XPreviewer` 迁入 `apps/x` 并接入 `@previewer/core`，补齐 `@run-at document-start` GraphQL 响应内存拦截、预览左上角爱心数与自点赞状态展示（可配置开关，预留正文标签扩展点）、用户 `/media` 页右下角单向按需过滤已爱心作品、Schema 配置面板与 Node 原生单元测试。
- **原样迁移 `apps/pixiv` 目录**：阶段 1 仅将现有 Pixiv 源码与产物移至 `apps/pixiv/` 并保持构建、类型检查与回归验证通过，不改变 Pixiv 现有运行时行为（Pixiv 接入 `@previewer/core` 与逐步移除 jQuery 在阶段 2 单独推进）。

> 整体演进分 4 阶段推进：阶段 1（本变更：Monorepo 底座 + X 迁入与增强）→ 阶段 2（Pixiv 接入底座并同步更新既有 `runtime-settings` / `settings-panel` 规范）→ 阶段 3（新增微博平台 `apps/weibo`）→ 阶段 4（实现预览左上角正文 `#标签` 渲染）。

## Capabilities

### New Capabilities

- `monorepo-workspace`: pnpm workspace 目录结构、独立应用构建/版本/发布工作流，以及保证 `packages/core` 与 `apps/x` 不受 jQuery 全局类型污染的工具链隔离机制。
- `core-preview`: 零依赖 Shadow DOM UI 宿主与右下角 Dock、悬浮/按键/单手预览引擎、四象限缩放与翻页缓存、右上角控制栏，以及左上角异步 `loadMeta`（含预留 `tags` 与 `renderCustomMedia` 扩展点）。
- `core-downloads`: 基于每条记录独立 GM 键与 `navigator.locks` 的跨标签下载协调、基于实际进度推进的 30 秒停滞超时机制、可插拔传输/保存策略与右下角下载管理面板。
- `core-fav-filter`: `document-start` 旁路响应拦截器（`fetch` 与 `XMLHttpRequest`）、路由感知的右下角过滤按钮，以及每次点击单向执行一次过滤的控制器。
- `core-settings`: 可组合 Schema 配置仓库、隔离草稿与跨标签合并会话、右下角非模态 Shadow DOM 配置面板，以及可扩展的多语种 i18n 系统。
- `x-previewer`: 基于 `@previewer/core` 的 X 平台用户脚本实现，覆盖画廊解析、GraphQL 内存索引、预览左上角爱心数、`/media` 页单向按需过滤已爱心作品、原图下载与配置面板。

### Modified Capabilities

无。`openspec/specs/runtime-settings/spec.md` 与 `openspec/specs/settings-panel/spec.md` 约束 Pixiv 现有实现，阶段 1 原样迁入 `apps/pixiv/` 后行为不变，将在阶段 2 Pixiv 接入 `@previewer/core` 时统一变更。

## Impact

- 根目录配置与发布脚本：`pnpm-workspace.yaml`、`package.json`、`tsconfig.base.json`、`eslint.config.mjs`、`.github/workflows/release.yml`、`scripts/release.mjs`（替换 `scripts/release-files.mjs`）、`AGENTS.md`、`README.md`、`README.zh.md`。
- 新增源码目录：`packages/core/`、`apps/x/`；迁移动作：`src/`、`dist/`、`tsdown.config.ts`、`CHANGELOG.md`、`scripts/verify-regression.ts` 迁入 `apps/pixiv/`。
- 运行时无新增第三方依赖；所有用户脚本产物构建目标维持 Chrome >= 107。
