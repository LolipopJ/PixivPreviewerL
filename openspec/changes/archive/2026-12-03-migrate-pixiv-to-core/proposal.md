# Proposal

## Why

阶段 1 已完成 Monorepo 骨架、`@previewer/core` 零依赖 Shadow DOM 底座及 `apps/x` 平台验证，但 `apps/pixiv` 仍保留独立的 jQuery 预览外壳、单数组下载同步、jQuery 配置面板、页面工具栏探测与手动 `fetch` 拦截。本阶段将 `apps/pixiv` 的通用能力全面接入 `@previewer/core`，并按需补齐底座能力缺口，使 Pixiv 与 X 共享同一套核心实现，同时在 Pixiv 中移除超过 60% 的 jQuery 用法（排序、本地标签、动图解码器等 Pixiv 独有逻辑的内部 jQuery 留待后续独立清理）。

## What Changes

- **按需扩展 `@previewer/core` 以承接 Pixiv 完整能力（零侵入兼容 `apps/x`）**：
  - `host`：支持 Dock 方向（垂直/水平）与底部/右侧偏移配置以避免遮挡 Pixiv 右下角自带返回顶部按钮，支持 SVG 图标按钮与 `aria-busy` 加载动效。
  - `i18n`：补充 `%1` 占位符插值方法 `format()` 并完善繁体中文（`zh-TW`/`zh-Hant`/`zh-HK`/`zh-MO`）语种解析。
  - `infra/lru`：新增 `setMaxSize()`、`size()`、`maxSize()` 以支持运行期动态收缩缓存容量。
  - `settings`：补充 `text` 控件（含 `placeholder`）、数值 `integer` / `scale`（展示单位与内部毫秒/字节转换）/ `exclusiveMin`（正数约束）/ `allowNullUnlimited`（空值或“不限”存为 `null`）、字段说明 `description` 与多语言 `unit`；`subscribe` 暴露 `(next, prev, source)` 区分本地与远端变更；配置面板保存成功后**保持打开并展示成功状态提示**，并隐藏已为默认值的单字段恢复按钮、标记已修改字段。
  - `preview`：将定位算法升级为**四方向全跨度区域**（左/右全高、上/下全宽，次轴居中并贴边裁剪，大幅提升预览面积，Pixiv 与 X 同步受益）；支持异步 `resolveGallery` 立即弹出加载占位窗；支持 `explicitIndex`（链接 `#页码` 锚点优先于页码记忆）；支持动态 `preloadCount` 与派生 `preloadCount * 2` 解码缓存容量；支持 `PreviewMeta` 自定义徽章背景色（保留 Pixiv 收藏数分档色与 R-18/动图/AI 徽章色）；完善 `renderCustomMedia` 支持在 `loadMeta` 返回后延迟从静图无缝切换至动图 Canvas 并隐藏翻页与原图按钮；返回 `{ dismiss }` 控制句柄。
  - `downloads`：支持运行时动态读取 `stallTimeoutMs`、`progressPersistMs`、独立的 `completedLimit` / `retryableLimit`；记录增加 `completedAt` 并在面板展示文件大小、完成时间与本页/他页下载区分；补充 `onDirectoryFallback` 回调与放宽空 MIME `Blob` 检查。
- **将 `apps/pixiv` 通用能力全面接入 `@previewer/core`**：
  - 统一 Shadow DOM 宿主与右下角垂直浮动 Dock（在所有匹配页面挂载下载与过滤已收藏按钮，在可排序页面额外显示排序与下一页按钮；版本更新弹窗同步迁入 Shadow DOM 并去除 jQuery）。
  - 以薄适配层 `adapters/preview.ts` + `features/ugoira-renderer.ts` 替换原有 `features/preview.ts`，保留全部 Pixiv 特性（缓存分页与详情、四象限预览、预加载与页码记忆、R-18/R-18G/动图/AI 徽章、分档收藏数+新增 `showFavoriteCount` 开关、直出与延迟识别动图播放、原图下载与 `linkBlank` 纯 DOM 实现）。
  - 以 `adapters/downloads.ts` 接入 `@previewer/core/downloads`（`Referer: https://www.pixiv.net/`、`r18`/`r18-g` 子目录保存、文件名规范化、`/artworks/<id>#<page>` 跳转链接、30 秒进度停滞超时），删除旧 `services/download.ts` 与 `features/downloads.ts`。
  - 以 `adapters/fav-filter.ts` 接入 `@previewer/core/fav-filter`：在 Pixiv 所有匹配页面显示按钮，每次点击单向执行一次纯 DOM 隐藏已收藏作品，删除旧 `features/hide-favorites.ts`。
  - 以 `adapters/settings.ts` 组合 `@previewer/core/settings`（保留全部 Pixiv 常用与高级分组及有效配置项，新增 `showFavoriteCount`，将下载心跳/失联配置替换为 `downloadStallTimeoutMs`，移除已废弃的 `toolbarProbe*` 参数，将内部 `version` 移至独立 GM 键），删除旧 `utils/setting.ts` 与 `features/settings-panel.ts`。
  - 将 8 语种词条接入 `@previewer/core/i18n`；将 `local-tags.ts` 的标签搜索请求拦截改为复用 `@previewer/core/infra/network-interceptor`（移除手写 `unsafeWindow.fetch` 补丁）；清理已被底座替代的 `utils/mouse-monitor.ts`、`utils/debounce.ts` 等重复工具。
  - 在 `apps/pixiv/tsdown.config.ts` 中补充 `@previewer/core` 所需的 `@grant`（`GM_getValues`、`GM_setValues`、`GM_listValues`、`GM_deleteValue`、`GM_xmlhttpRequest`）。
- **BREAKING**：
  - `apps/pixiv` 配置存储切换为 `@previewer/core/settings` 按键持久化模型，下载记录切换为 `@previewer/core/downloads` 单记录独立键模型，不保留旧 `PIXIV_PREVIEWER_L_SETTINGS` / `pp-downloads` 双读或数据迁移层。
  - 移除 `downloadHeartbeatMs`、`downloadOwnerTimeoutMs`（由进度停滞超时 `downloadStallTimeoutMs` 替代）以及 `toolbarProbeIntervalMs`、`toolbarProbeMaxAttempts`（Shadow DOM Dock 无需再探测旧版 `._toolmenu`）。
  - `orderType` 持久化值统一为字符串枚举以契合底座 `select` 控件（无旧数字值兼容层）。
- 保留 Pixiv 独有的排序（`sort*.ts`）、本地标签（`local-tags.ts`、`utils/tags*.ts`、`services/tags.ts`）、动图解码器（`ugoira-player.ts`）、IndexedDB 缓存及已删除作品搜索链接。

## Capabilities

### New Capabilities

- `pixiv-previewer`: 基于 `@previewer/core` 装配的 Pixiv 平台能力契约，涵盖全页 Shadow DOM Dock、Pixiv 预览与动图自定义媒体渲染适配、带 Referer 与分级子目录的原图下载适配、全页单向按需隐藏已收藏、网络拦截复用及 8 语种热切换集成。

### Modified Capabilities

- `runtime-settings`: 预览增加 `showFavoriteCount`；高级下载协调由心跳/失联切换为 30 秒进度停滞超时；高级调度移除已废弃的工具栏探测参数；持久化与跨标签同步切换为 `@previewer/core/settings` 独立键与浏览器锁机制，内部版本元数据独立存放。
- `settings-panel`: 面板迁移至 `@previewer/core/settings` 的右下角非模态 Shadow DOM 实现，增加常规/语言分组与多语言文案支持（跟随页面或所选语言），更新高级下载关联校验场景，保留草稿隔离、单项恢复/撤销、全量恢复及保存后保持打开提示成功的交互约定。

## Impact

- `packages/core/src/{host,i18n,settings,preview,downloads,infra/lru}*` 与 `packages/core/test/*.test.mjs`。
- `apps/pixiv/package.json`、`apps/pixiv/tsdown.config.ts`、`apps/pixiv/src/**`、`apps/pixiv/scripts/verify-regression.ts`、`apps/pixiv/README.md`、`apps/pixiv/README.zh.md`、`apps/pixiv/CHANGELOG.md`。
- 无新增运行时第三方依赖，维持 Chrome >= 107 与 `apps/x` 全量测试通过。
