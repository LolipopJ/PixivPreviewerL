# Tasks

## 1. 扩展 `@previewer/core` 基础、配置与下载能力

- [x] 1.1 扩展 `@previewer/core` 的 `infra/lru`（`setMaxSize` / `size` / `maxSize`）、`i18n`（`format()` 与 `zh-TW`/`zh-Hant`/`zh-HK`/`zh-MO` 解析）与 `host`（垂直/水平 Dock、底部/右侧偏移、SVG 图标按钮与 `aria-busy` 脉冲样式）。验证：在 `packages/core/test/` 新增对应单元测试并运行 `pnpm --filter @previewer/core test`、`typecheck` 与 `lint` 全部通过。
- [x] 1.2 扩展 `@previewer/core/settings` 支持 `text` 控件（含 `placeholder`）、数值 `integer` / `exclusiveMin` / `scale` / `allowNullUnlimited`、`description`、多语言 `unit`、`(next, prev, source)` 订阅及面板保存后保持打开并提示成功/标记修改与隐藏默认重置按钮。验证：在 `packages/core/test/settings.test.mjs` 补充整数/正数/缩放/无限空值校验、`source` 区分及跨标签合并测试并运行通过，同时确认 `apps/x` 单测与类型检查无回归。
- [x] 1.3 扩展 `@previewer/core/downloads` 支持运行时函数式读取 `stallTimeoutMs`、`progressPersistMs`、`completedLimit`、`retryableLimit`，补充 `completedAt`、面板文件大小/完成时间/本页他页区分显示、`onDirectoryFallback` 回调与空 MIME `Blob` 校验放宽。验证：在 `packages/core/test/downloads.test.mjs` 补充动态上限裁剪、动态超时边界及 `completedAt` 测试并运行通过。

## 2. 扩展 `@previewer/core` 悬浮预览引擎

- [x] 2.1 将 `packages/core/src/preview` 的定位逻辑升级为四方向全跨度区域，新增异步 `resolveGallery` 加载占位窗、`explicitIndex`、`preloadCount` 动态配置（派生解码容量 `count * 2`）、徽章 `background` 自定义色、`createPreviewSettings(overrides?)` 及返回 `{ dismiss }` 控制句柄。验证：运行 `packages/core` 与 `apps/x` 全量测试、类型检查及 `lint`，并核对定位与派生解码容量边界用例通过。
- [x] 2.2 完善 `packages/core/src/preview` 的 `renderCustomMedia` 扩展点，支持接收 `meta` 并在 `loadMeta` 返回后触发延迟从静图切换至自定义媒体（切换前保持静图显示，就绪后隐藏分页与原图按钮）。验证：编写或扩展 `packages/core/test/` 测试/类型校验确认直接与延迟自定义媒体渲染、中止清理及按钮显隐符合规范。

## 3. 接入 `apps/pixiv` 配置、多语言、Dock 与网络拦截

- [x] 3.1 为 `apps/pixiv/package.json` 添加 `@previewer/core` workspace 依赖，并在 `apps/pixiv/tsdown.config.ts` 补齐 `@grant`（`GM_getValues`、`GM_setValues`、`GM_listValues`、`GM_deleteValue`、`GM_xmlhttpRequest`）。验证：运行 `pnpm install` 后 `apps/pixiv` 可正确解析 `@previewer/core/*` 子路径导出。
- [x] 3.2 实现 `apps/pixiv/src/adapters/i18n.ts`（接入 8 种语言词条）与 `apps/pixiv/src/adapters/settings.ts`（组合 Pixiv Schema 含 `showFavoriteCount` 与 `downloadStallTimeoutMs`，移除 `downloadHeartbeatMs`/`downloadOwnerTimeoutMs`/`toolbarProbe*`，统一字符串枚举 `orderType`，将 `version` 移至独立键 `pixiv-previewer-l.internal.version`）；更新 `sort.ts`、`local-tags.ts`、`services/*`、`databases/*`、`utils/tags.ts` 等调用方并删除旧 `utils/setting.ts` 与 `features/settings-panel.ts`。验证：`apps/pixiv` 类型检查与 `eslint` 通过，所有配置消费者不再引用旧文件。
- [x] 3.3 将 `apps/pixiv/src/features/local-tags.ts` 的标签搜索请求统计改为复用 `@previewer/core/infra/network-interceptor`（删除手写 `unsafeWindow.fetch` 补丁）；更新 `apps/pixiv/src/index.ts` 通过 `@previewer/core/host` 挂载右下角垂直 Dock（排序/下一页由 `host.addDockButton` 挂载）及 Shadow DOM 无 jQuery 升级弹窗 `features/upgrade-notice.ts`，移除 `#pp-toolbar` 与 `._toolmenu` 探测逻辑。验证：`apps/pixiv` 类型检查通过，临时目录构建可执行。

## 4. 接入 `apps/pixiv` 下载、按需过滤与悬浮预览（含动图）

- [x] 4.1 实现 `apps/pixiv/src/adapters/downloads.ts` 接入 `@previewer/core/downloads`（`Referer`、`r18`/`r18-g` 子目录与回退告警、文件名规范化、`/artworks/<id>#<page>` 链接、动态停滞超时与持久化间隔）；删除旧 `apps/pixiv/src/services/download.ts` 与 `apps/pixiv/src/features/downloads.ts`。验证：类型检查与 `eslint` 通过，无旧下载服务残留引用。
- [x] 4.2 实现 `apps/pixiv/src/adapters/fav-filter.ts` 接入 `@previewer/core/fav-filter`（`isSupportedPage: () => true`，纯 DOM 单向隐藏已收藏作品）；删除旧 `apps/pixiv/src/features/hide-favorites.ts`。验证：类型检查与 `eslint` 通过，按钮在所有 Pixiv 页面配置下可见且每次点击单向隐藏一次。
- [x] 4.3 实现 `apps/pixiv/src/adapters/preview.ts`、`apps/pixiv/src/features/ugoira-renderer.ts`（通过 `renderCustomMedia` 接入 `ZipImagePlayer` 与 IndexedDB 帧缓存支持直出与延迟识别动图）与纯 DOM `apps/pixiv/src/utils/artwork-link.ts`；在 `apps/pixiv/src/index.ts` 装配 `createPreviewEngine`（含关闭 `enableAnimePreview` 时调用 `dismiss()`、`linkBlank` 同步、排行榜/动图 `pointer-events` 样式）；删除旧 `features/preview.ts`、`utils/mouse-monitor.ts` 与重复的 `utils/debounce.ts`。验证：`apps/pixiv` 类型检查、`eslint` 与临时目录构建均 0 错误通过。

## 5. 回归测试、跨包验收与文档更新

- [x] 5.1 重写或更新 `apps/pixiv/scripts/verify-regression.ts` 验证迁移后的 Pixiv 配置 Schema、跨标签草稿合并、动态下载/缓存/网络/调度参数、`interceptNetwork` 本地标签开关及派生 LRU 容量计算；在仓库根目录运行 `pnpm typecheck`、`pnpm lint`、`pnpm format:check`、`pnpm test`、`pnpm --filter pixiv-previewer-l verify:regression`，并使用临时输出目录校验 `apps/pixiv` 与 `apps/x` 的构建产物与 Tampermonkey 元数据。验证：全部命令 0 错误通过，无多余构建污染已跟踪 `dist/`。
- [x] 5.2 更新 `apps/pixiv/README.md`、`apps/pixiv/README.zh.md`、`apps/pixiv/CHANGELOG.md`（在 `[Unreleased]` 下按 Keep a Changelog 记录对 `@previewer/core` 的接入、新增 `showFavoriteCount`、30s 停滞超时替代心跳/失联、移除工具栏探测与不保留旧配置/下载数据迁移的破坏性变更）及 `AGENTS.md`（若 Pixiv 架构或检查说明变化）；整理并执行浏览器 Tampermonkey 实机核验清单（Pixiv 全页面 Dock、静图/多图/#页码锚点预览、直出与延迟切换动图、R-18 子目录下载与 30s 停滞超时、全页单向隐藏已收藏、8 语种与跨标签设置同步、排序与本地标签，以及 X 回归检查）。验证：文档与规范、实现完全一致且清单核验结果明确记录。
