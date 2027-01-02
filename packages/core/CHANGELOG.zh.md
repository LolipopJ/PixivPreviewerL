# 更新日志

[English](CHANGELOG.md)

本文件记录 `@previewer/core`（所有 Previewer 油猴脚本共用的基础库）的重要变更。格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，工作区发布采用日历版本号。

## [Unreleased]

### 新增

- 在 `createPreviewEngine` 中支持按住 `Alt`（macOS 为 `Option`）隐藏预览顶部栏、顶部加载进度条与非交互态竖长图底部渐隐遮罩；预览打开期间阻止浏览器和页面的默认 `Alt` 行为，并保留预览自身全部快捷键（含 `D` / `Option+D` 下载）。
- 在 `createPreviewEngine` 中支持 `PreviewGalleryItem` 的分页级 `badges`，在启用 `customMediaPaging` 时支持点击自定义媒体翻页，使用生成任务的 `record.progress` 驱动主下载按钮进度，并让 `readTargetImageSize` 支持读取 `<video>` 尺寸。
- 在 `@previewer/core/preview` 新增共用 `renderLoopingVideo` 渲染器，统一离屏缓冲播放、清理与起播后错误回退静态封面逻辑。
- 让 `createDownloadManager` 通过内部函数 `isMediaBlob` 允许 `video/*` 下载并继续拒绝空响应与非媒体响应，同时为 `startGenerated` 增加可选 `onRecord` 回调。

### 修复

- 翻页后若视频播放和当前封面加载均失败，显示重试按钮，避免把上一页图片当作当前封面。
- 单项和全部重试均支持通过已注册的生成器重新生成文件，全部重试也包含已中断的下载。

## [2026.1231.0] - 2026-12-31

### 新增

- 为 `createPreviewEngine` 的竖长图预览新增边界惯性过滤翻页：滚动到顶部或底部时先吸收残留惯性（通过手势停顿或衰减后重新加速识别新手势），再次滑动即刻切换上一张或下一张，并在切页后继续过滤残留惯性。
- 在 `createPreviewEngine` 中按画廊与图片记忆竖长图上次浏览的纵向滚动位置，在切页返回、切换全屏以及关闭后重新打开预览时自动恢复。

## [2026.1214.0] - 2026-12-14

### 新增

- 在 `@previewer/core/infra/async` 新增 `raceWithSignal`，使单个调用方可在不中止共享 Promise 的前提下响应 `AbortSignal`。
- 在 `@previewer/core/infra/debounce` 新增通用 `throttle` 与 `rafThrottle` 工具（并为 `debounce` 增加 `maxWait` 支持），同时为预览窗口缩放定位、下载面板缩放与并发进度重绘及取色器拖动回调接入 rAF 合并节流。
- 在 `createPreviewEngine` 预览竖长图时，于左上角徽标区显示多语言「长图」标签（`longImage`，覆盖全部 8 种语言）以提示用户可纵向浏览长图。
- 新增可配置的敏感内容分目录下载策略（`createSensitiveDownloadSettings`、`resolveSensitiveDownloadDirectory`、`normalizeDownloadDirectory`、`isBrowserApiDownloadMode`），默认关闭，开启时校验 Tampermonkey「浏览器 API」下载模式并支持自定义 `sensitive` / `extreme` 相对子目录。

### 修复

- 合并同一轮状态变更触发的下载记录全量刷新与历史裁剪，避免批量重试时对存储的读取量随记录数平方增长。
- 预览打开时没有元数据，也能显示随后收到的收藏或点赞数。
- 下载开始后立即关闭预览，仍会按设置自动收藏，同一作品不会重复发起并发收藏请求。
- 悬浮延迟或画廊解析期间，预览会跟随同 ID 的替换节点。
- 拒绝空图片响应，有备用地址时继续尝试下载。
- 重试时优先使用上次下载成功的地址，保留原始地址和其他候选地址，每个地址只尝试一次。
- 生成文件的下载任务在接收字节数增加时重置停滞计时器，无需等待百分比变化。
- 原生收藏确认会核对 fetch 或 XMLHttpRequest 的请求目标，避免并发响应乱序时互相误认。
- 降低 `createPreviewEngine` 悬浮热路径开销：缓存同一目标上的重复 `pointermove` 识别，在同 ID 媒体节点替换时保留当前预览会话，并隔离预览面板布局与加载动画重绘。
- 允许 `interceptNetwork` 对已显式命中 URL 规则的响应在服务端返回非 JSON `Content-Type`（如旧接口返回 `text/html`）时仍解析并派发 JSON 数据。

## [2026.1211.0] - 2026-12-11

### 新增

- 在 `createPreviewEngine` 中优化竖长图预览体验：以高宽比达到阈值且高度超出可用视口判定长图，三态采用统一的定宽滚动容器（悬浮态顶部清晰展示并附底部渐隐提示；锁定态与全屏态支持滚轮和 `↑`/`↓` 纵向滚动且到边界停住，翻页交由 `←`/`→` 或点击；全屏按视口宽度分档居中展示：`>= 1024px` 取 `min(原图宽, 0.4 * 视口宽)`、`>= 768px` 取 `0.6 * 视口宽`、`>= 640px` 取 `0.8 * 视口宽`、`< 640px` 取 `视口宽`），并在高级设置中新增 `longImageAspectRatio` 阈值配置（默认 `3.0`，下限 `2.5`，支持全部 8 种语言）。
- 在 `createPreviewEngine` 中为收藏/点赞角标新增交互与状态切换动画（按下回弹、请求进行中呼吸脉冲、点赞时的弹性放大与角标高光扫过动画，以及取消点赞时的轻柔收缩复原，并兼容 `prefers-reduced-motion`）。

### 修复

- 在 `requestBlob`、`createDownloadManager`、`mountDownloadPanel` 与 `createPreviewEngine` 中将 `GM_xmlhttpRequest` 返回的非正数 `total`（例如响应缺少 `Content-Length` 时返回的 `-1`）统一归一化为 `null`；获取原图大小失败时下载进度仅显示已下载文件大小，并采用左右往复滚动的不确定进度条，避免出现 `-N%` 与 `-1 B`。
- 将 `createPreviewEngine` 默认的 Unicode 爱心文本回退（`❤` / `❤️`）替换为纯色 SVG 爱心图标（未点赞 `favoriteInactiveIcon` 与带白色外框及光泽高光的已点赞 `favoriteActiveIcon`），修复在 X 等站点因字体/Emoji 回退导致未点赞推文显示为已点赞状态的问题。

## [2026.1209.0] - 2026-12-09

### 新增

- 在 `createPreviewEngine` 中支持使用快捷键下载当前图片（`Ctrl`/`Meta`+`D`，或在单手固定模式下按 `D`，同时阻止浏览器默认的书签快捷键，并在开启 `autoFavoriteOnDownload` 时触发自动收藏），下载按钮提示文字包含多语言快捷键说明。
- 在 `createPreviewEngine` 中新增全屏预览模式：点击右上角全屏按钮（`fullscreenIcon`，位于页码计数器左侧），或在按住 `Ctrl`/`Meta` 或处于单手固定模式时按 `Shift`，即可切换为保持宽高比、纯黑不透明背景（`#000`）的全视口预览，并在进入时自动锁定；按 `Shift` 或点击右上角退出全屏按钮（`exitFullscreenIcon`）可返回常规预览，按 `Esc` 或点击黑色背景可关闭预览。
- 在 `createPreviewSettings` 中新增 `autoFavoriteOnDownload` 预览设置（默认 `false`），并在 `createPreviewEngine` 中支持下载原图或触发自定义媒体操作时自动收藏/点赞尚未收藏的项目（会等待进行中的 `loadMeta` 并使用独立的 `AbortController`），提供全部 8 种语言的本地化标签。
- 在 `createPreviewEngine` 中支持自定义 `favoriteIcon` SVG 图标（`active` / `inactive`），以便各平台适配器替换默认的爱心图标。
- 将收藏数角标背景色逻辑（`getFavoriteBadgeColor`、`DEFAULT_FAVORITE_COLOR_CONFIG`）迁入 `@previewer/core/preview`，新增 `color-tiers` 设置控件（`favoriteColorTiers`），默认包含 4 个档位与可编辑的上限溢出颜色（支持增删档位、自定义十六进制颜色与阈值递增校验），并在未提供自定义背景时自动为预览收藏角标着色。

### 变更

- 将 `@previewer/core/settings` 中的面板样式（`settings/styles.ts`）与字段控件渲染器（`settings/controls.ts`）从 `settings/panel.ts` 拆分出去，保持 `mountSettingsPanel` 与对外导出不变。
- 将 `@previewer/core/downloads` 中的存储与跨标签页 Web Locks 协调逻辑拆分为 `downloads/store.ts`，保持 `createDownloadManager` 与对外导出不变。

### 修复

- 修复 `calculatePosition` 因 `.toFixed(3)` 缩放取整导致高分辨率预览图加载完成前顶部出现 2–5 px 细微空隙的问题。

## [2026.1207.0] - 2026-12-07

### 新增

- 新增 `@previewer/core/infra/native-favorite`，用于解析唯一且可用的原生收藏/点赞按钮、执行状态冲突检查，并通过拦截网络响应与观察 DOM 回滚来确认代理点击结果。

## [2026.1206.0] - 2026-12-06

### 变更

- 将共用的下载与翻页 SVG 图标改为 `currentColor`，以便各平台适配器将 Dock 按钮样式调整为与站点原生控件一致。

### 修复

- 使用 Web Locks 立即将因标签页刷新或关闭而遗留的运行中下载标记为已中断，使下载列表无需等待宽限期即可提供重试。
- 将下载记录、变更通知与锁按页面源（origin）隔离，避免多源站点（如 `x.com` / `twitter.com` 与 `weibo.com` / `www.weibo.com`）互相中断或重复触发进行中的下载。
- 等待 `GM_download` 完成后再将保存标记为已完成；当子目录被拒绝时回退至默认下载目录；当原生下载模式或完成状态回调不可用时回退至普通下载链接并标记为独立的 `"Sent to browser"` 状态；收到下载进度时重置超时计时器，并正确取消排队中的本地下载。
- 当目标缩略图在画廊加载完成前从 DOM 移除时，自动关闭悬浮预览。

## [2026.1204.0] - 2026-12-04

### 新增

- 提供跨 Pixiv、X 与微博共用的 Shadow DOM 宿主、浮动 Dock、悬浮预览引擎（支持单手模式、顶部进度条、尺寸预占位、失败重试与自定义媒体操作）、跨标签页下载管理器（5 并发、缩略图、取消与重试）、设置存储与面板、8 语种本地化、按需隐藏已收藏过滤器以及网络/浏览器工具函数。

[unreleased]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1231.0...master
[2026.1231.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1214.0...v2026.1231.0
[2026.1214.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1211.0...v2026.1214.0
[2026.1211.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1209.0...v2026.1211.0
[2026.1209.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1207.0...v2026.1209.0
[2026.1207.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1206.0...v2026.1207.0
[2026.1206.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1204.0...v2026.1206.0
[2026.1204.0]: https://github.com/LolipopJ/PixivPreviewerL/releases/tag/v2026.1204.0
