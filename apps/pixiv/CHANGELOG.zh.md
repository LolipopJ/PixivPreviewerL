# 更新日志

[English](CHANGELOG.md)

本文件记录 PixivPreviewerL 的重要变更。格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，工作区发布采用日历版本号。

1.9.0 及更早版本请参阅 [Greasy Fork 版本历史](https://greasyfork.org/zh-CN/scripts/533844-pixiv-previewer-l/versions)。

## [Unreleased]

## [2026.1214.0] - 2026-12-14

### 变更

- 在 Pixiv 预览适配器与动图渲染器中复用 `@previewer/core/infra/async` 的 `raceWithSignal`，移除重复实现。
- 将隐藏已收藏作品的样式读取与 DOM 隐藏拆分为两阶段批处理，避免逐项触发强制同步回流，并为本地标签 DOM 监听防抖增加 `maxWait` 上限，避免连续滚动期间长期不挂载。
- 将识别为竖长图的默认高宽比阈值（`longImageAspectRatio`）从 `3` 调整为 `4`。

### 修复

- 按发布时间排序时，即使接口返回顺序打乱，也会从新到旧排列作品。
- 清理会话存储、本地标签详情或翻译缓存失败时，提示清理失败。
- 悬浮查看标签或查询翻译时，保留上次访问标签页的作品总数。
- 排序时遇到作品已删除或无权访问等永久错误会立即结束该请求，即使重试次数设为不限。网络异常、限流和临时服务错误仍按设置重试。
- 导出 APNG 时通过 Canvas 重编码索引色或带透明色的 PNG 帧，避免丢失颜色和透明度。
- 下载动图 ZIP 时，即使总大小未知或显示的百分比不变，只要仍在接收数据就不会误判为超时。
- 原生收藏按作品 ID 确认，取消收藏按收藏 ID 确认，避免并发操作串用结果。
- 按账号隔离作品详情缓存，升级 IndexedDB 时重建已有缓存表。
- 详情请求晚于收藏或取消收藏操作返回时，保留最新的收藏状态并同步修正收藏数。

## [2026.1209.0] - 2026-12-09

### 新增

- 支持通过快捷键下载当前图片（`Ctrl`/`Meta`+`D`，或在单手固定模式下按 `D`），并显示多语言快捷键提示。
- 通过 `@previewer/core/preview` 支持静图与动图全屏预览：点击右上角全屏按钮（位于页码计数器左侧），或在按住 `Ctrl`/`Meta` 或处于单手固定模式时按 `Shift`，即可切换为保持宽高比、纯黑不透明背景的全屏视图（进入时自动锁定；按 `Shift` 或点击右上角按钮退出全屏，按 `Esc` 或点击黑色背景关闭预览）。
- 在全部 8 种语言的预览设置面板中新增 **下载原图时自动收藏**（`autoFavoriteOnDownload`，默认关闭）设置，从预览下载原图或动图时会自动收藏未收藏作品。
- 在预览设置面板中新增可配置的收藏角标颜色档位（`favoriteColorTiers`，默认 4 个档位：`1000`、`5000`、`10000`、`50000` 及上限溢出颜色），支持增删档位与自定义每一档颜色。

### 变更

- 将收藏数角标着色交由 `@previewer/core/preview` 处理，不再在 Pixiv 预览适配器中硬编码阈值。
- 将 Pixiv 设置字段分组与跨字段校验拆分至 `adapters/settings-schema.ts`，并抽离纯函数形式的 IndexedDB 缓存策略/淘汰与事务工具（`databases/cache-policy.ts`、`deleteCacheKeys`、`runReadOnlyQuery`），不改变存储键或 IndexedDB 架构版本。
- 将 Pixiv 本地标签拆分为网络拦截（`local-tags-interceptor.ts`）、访问与跨标签页持久化（`local-tags-store.ts`）、UI 控制器（`local-tags-ui.ts`）及编排层（`local-tags.ts`），并补充纯解析、访问去重与弹层定位的单元测试。
- 将 Pixiv 作品排序解耦为纯管道工具（`sort-pipeline.ts`）、DOM 选择器与渲染工具（`sort-dom.ts`）及编排层（`sort.ts`），用语义回退链替代脆弱的 styled-components 哈希类选择器，并补充单元测试。
- 将新发布作品的默认 IndexedDB 不缓存窗口（`newIllustrationNoCacheMs`）从 1 小时提高至 12 小时，并在同标签页会话内使用 `sessionStorage` 缓存新作品详情以供复用。
- 将 IndexedDB 缓存表升级至架构版本 4，新增 `lastAccessedAt` 索引以支持近似 LRU 淘汰（通过空闲时间批量更新访问时间），微批量写入作品详情、防抖持久化标签翻译，并在浏览器空闲时调度动图帧缓存清理。
- 当 IndexedDB 中已存在缓存的动图帧时跳过 `/ajax/illust/:id/ugoira_meta` 网络请求，对并发的图片页与动图元数据请求去重，并在切换收藏时就地修补缓存的 `bookmarkId` 且将可变字段标记为过期。
- 在启动与设置清理阶段修剪过期的本地标签 `metadata` 缓存，并在执行“清除缓存”时剥离缓存的标签 `metadata` 而保留已保存的本地标签。

## [2026.1207.0] - 2026-12-07

### 变更

- 从悬浮预览角标切换收藏状态时，若该作品存在唯一且状态匹配的原生收藏按钮，则代理点击 Pixiv 原生收藏按钮，并确认 `/ajax/illusts/bookmarks/add` 或 `/ajax/illusts/bookmarks/delete` 响应以保持页面按钮、本地收藏状态（含 `last_bookmark_id`）及预览角标同步；对于排序卡片（`.pp-sort-bookmark`）、已脱离或缺失的控件以及状态冲突场景，则回退至直接调用 `toggleBookmark`。

## [2026.1206.0] - 2026-12-06

### 变更

- 排序时在请求作品详情前预过滤已删除、已收藏、AI 生成、AI 辅助及含排除标签的作品。
- 在 GitHub Actions 发布工作流中，先执行工作区类型检查、单元测试与 Pixiv 回归验证，通过后再构建油猴脚本。

### 移除

- 移除未使用的 Pixiv 导出（`getSearchNovelRequestUrl`、`IllustCategory`、`LanguageOption`、`UserSettings`、`UserSettingKey` 与 `TextKey`）。

### 修复

- 使用最新的 Pixiv 作品详情校准页面内记忆的收藏状态（并在进入作品页时清除），保留较新的脚本收藏切换操作，且在保持已收藏状态时更新收藏按钮 ID。
- 在 `requestWithRetry` 中对瞬时连接错误进行重试，同时在取消请求时仍立即中止。
- 通过 `navigator.locks` 与 `GM_addValueChangeListener` 在跨标签页间锁定并失效 Pixiv 标签翻译缓存，并在缓存清理时等待翻译修剪完成，避免清理或并发更新丢失。
- 在原生下载模式下为动图导出传递 `"sent"` 下载状态。

## [2026.1204.0] - 2026-12-04

### 新增

- 在下载列表每条记录前显示缩略图，悬浮缩略图可预览大图；动图 GIF 记录使用作品封面帧作为缩略图。
- 在动图悬浮预览中新增 **下载动图** 按钮，通过 Tampermonkey `@require` 加载 `fflate` 与 `gifenc` 并结合原生 `ImageDecoder` API 在浏览器端将动图转换为 GIF；仅在依赖可用时显示该按钮，并将转换进度与已保存的 GIF 记录在下载历史中。
- 支持点击悬浮预览中的收藏数角标切换作品收藏状态，并同步更新收藏数、状态与颜色。
- 在原图加载完成前，根据缓存的作品页面尺寸对悬浮预览进行预占位。
- 通过手动触发的 GitHub Actions 工作流使用工作区共享版本号发布 Pixiv。
- 新增 **显示收藏数**（`showFavoriteCount`）设置，用于控制悬浮预览中的收藏数角标，同时保留 `R-18`/`R-18G`、动图与 AI 角标显示。
- 新增 **动图下载格式**（`ugoiraDownloadFormat`，默认 `gif`）设置，支持 GIF 与 APNG；APNG 在可能时复用原始 PNG 帧，否则回退至原生 PNG 编码。
- 将脚本版本元数据隔离至独立存储键 `pixiv-previewer-l.internal.version`。
- 使用 Husky 和 lint-staged 在提交前对暂存文件运行 ESLint 与 Prettier。

### 变更

- 长按进度环仅在达到设定长按延迟的一半（上限 200 ms）后才显示，避免单击误闪预览模式动画。
- 悬浮预览切换页面时保留半透明遮罩，将中心加载转圈替换为顶部进度条，并保持展开后的预占位窗口不显示中心转圈。
- 在动图悬浮预览中保留原图下载按钮以保存封面帧原图，并将 GIF 下载按钮置于其左侧。
- 一旦预获取尺寸确定了悬浮预览大小，立即显示页码计数与原图下载按钮，无需等待图片解码完成。
- 暂时隐藏悬浮预览中的作品标签行，保留分级、动图、AI 与收藏角标。
- 将原图下载并发上限设为 5（包含 **重试失败项**）。
- 在 IndexedDB 页面缓存中存储作品页面尺寸，并以架构版本 3 重建缓存。
- 复用 `@previewer/core` 中的异步、DOM、格式化、日志、导航与对象工具函数，并移除未使用的 Pixiv 辅助模块。
- 通过预览引擎的画廊上下文传递已解析的作品详情，取代适配器侧缓存。
- 将 Pixiv 的 UI 宿主、竖排 Dock、设置存储与面板、8 语种本地化、原图下载管理器与面板、按需隐藏已收藏过滤器、悬浮预览引擎（含直出与延迟识别动图的自定义渲染及全跨度四向定位）以及 `/ajax/search/top/<tag>` 网络拦截迁移至 `@previewer/core`。
- 在全部匹配的 `www.pixiv.net` 页面无 jQuery 渲染 Shadow DOM 竖排 Dock（`right: 28px`、`bottom: 96px`）、设置面板与升级提示；隐藏已收藏改为在所有匹配页面每次点击单向执行。
- 以 `downloadStallTimeoutMs`（默认 `30s`）替代 `downloadHeartbeatMs` 与 `downloadOwnerTimeoutMs`，并保持 `downloadProgressPersistMs <= downloadStallTimeoutMs`。
- 将 `IllustSortOrder` 从数字枚举值改为 `"bookmark"` / `"date"` 字符串值。
- 使用油猴批量存储 API 读写设置、本地标签与下载记录。

### 移除

- 移除旧版工具栏探测（`#pp-toolbar`、`._toolmenu`、`toolbarProbeIntervalMs`、`toolbarProbeMaxAttempts`）以及重复的 Pixiv 预览、下载、设置、防抖与事件工具。
- **破坏性变更：** 放弃对旧存储 `PIXIV_PREVIEWER_L_SETTINGS` 与 `pp-downloads` 的兼容与迁移；现有 Pixiv 设置与下载历史将在 `@previewer/core` 的按键独立存储下重置为默认值。
- 移除未使用的页面分类与动图播放模式及事件。

### 修复

- 通过复用缓存的预览帧并在帧间让出主线程，减少导出动图时的主线程卡顿与重复计算；每帧使用独立调色板量化，保留首帧之后出现的新颜色。
- 当 **最低收藏数** 为 `0` 时保留未能加载收藏数的排序作品，当最低收藏数为正数而排除了此类作品时显示部分结果提示，并在下次排序开始时清除该提示。
- 将排序卡片的收藏按钮与悬浮预览统一路由至共享收藏服务，保持按钮与收藏数同步，并让在请求进行期间打开的预览复用该结果而不再重复发请求。
- IndexedDB 架构改为直接存储数字时间戳，移除旧的 `Date` 转换逻辑。
- 悬浮预览在下一页解码完成前保持上一页的宽高比，不再提前拉伸至预获取尺寸。
- 加载中的预览改为放置在可用空间最大的一侧，而非总是放在光标右侧，使其朝最终预览方向展开。
- 移除背景模糊并合并布局更新，使图片加载期间预览移动保持流畅。
- 当画廊页加载失败时保留当前图片、页码与预览尺寸，并提供该页的重试按钮。
- 在 Tampermonkey 写入文件期间保持跨标签页子目录下载的活跃状态。
- 将升级提示链接指向工作区中的 Pixiv 更新日志。
- 保存本地标签时跨标签页合并编辑内容。
- 在排序卡片上原样保留作者名，并对排序请求中的搜索词进行编码。
- 支持在预览图片加载中或不可用时直接下载当前选中的画廊页。
- 立即启动原图下载，仅当作品详情已到达时应用按分级划分的子目录，避免等待详情请求阻塞下载。
- 在站内导航后正确应用作品缓存失效与已删除作品链接处理。
- 关闭动图预览时取消未完成的 ZIP 请求。
- 在浏览期间执行作品详情与页面缓存上限控制。

## [1.10.2] - 2026-11-30

### 新增

- 当 Pixiv 对排序触发限流时显示停止按钮，并对并行请求的警告进行防抖处理。
- 在排序后的作品缩略图上新增收藏爱心按钮，用于添加和取消收藏；图标背景透明并与收藏数底部对齐。

### 变更

- 下一页作品列表渲染完成后自动进行排序。
- 在排序限流警告中显示重试次数。

### 修复

- 跨标签页安全持久化下载历史快照，确保已清除的完成记录保持删除状态，且浏览器重启后不丢失新失败或更新的记录。
- 仅在支持的 Pixiv 路由上显示排序与下一页控件，并在导航时更新。
- 排序失败时在右下角提示并附带 GitHub Issues 链接，并在排序前记录作品列表异常。
- 当 Pixiv 返回无效响应或意外空作品页时停止排序并保留原列表。

## [1.10.1] - 2026-11-21

### 变更

- 更新升级提示，链接指向 GitHub 上的项目更新日志。

### 修复

- 提升下载期间作品预览的响应流畅度，并缩短打开大型下载历史的耗时。

## [1.10.0] - 2026-11-19

本节涵盖 Greasy Fork 上的 `1.10.0-20261119` 脚本版本，包含 Git 标签之后补充的语言翻译。

### 新增

- 在简体中文之外新增英语、日语、韩语、繁体中文、俄语、德语和法语界面翻译。
- 新增 **语言** 设置用于手动切换；默认跟随 Pixiv 页面语言，不支持的语言回退至英语。
- 在中文 README 之外新增英文 README。

### 变更

- 更新脚本页面多语言功能介绍，并在脚本元数据中声明支持 Chrome 107+。
- 本地化下载历史时间戳与常见错误信息。

### 修复

- 修复英语、日语和韩语 Pixiv 标签页中缺失本地标签控件的问题。

[unreleased]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1214.0...master
[2026.1214.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1211.0...v2026.1214.0
[2026.1209.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1207.0...v2026.1209.0
[2026.1207.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1206.0...v2026.1207.0
[2026.1206.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1204.0...v2026.1206.0
[2026.1204.0]: https://github.com/LolipopJ/PixivPreviewerL/releases/tag/v2026.1204.0
[1.10.2]: https://github.com/LolipopJ/PixivPreviewerL/compare/1.10.1...1.10.2
[1.10.1]: https://github.com/LolipopJ/PixivPreviewerL/compare/1.10.0...1.10.1
[1.10.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/1.9.0...1.10.0
