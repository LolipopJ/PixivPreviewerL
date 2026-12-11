# pixiv-previewer Specification

## Purpose

定义基于 `@previewer/core` 装配的 Pixiv 平台用户脚本行为，涵盖全页隔离 Shadow DOM Dock、Pixiv 预览与动图渲染适配、带防盗链与可配置敏感分级子目录的原图下载、全页单向按需过滤已收藏、网络拦截复用及多语种集成。

## Requirements

### Requirement: Unified Shadow DOM host and vertical dock across Pixiv pages
系统 SHALL 在所有匹配的 `www.pixiv.net` 页面通过 `@previewer/core/host` 挂载隔离的 Shadow DOM 宿主与右下角垂直浮动 Dock（保留底部安全间距以免遮挡站点返回顶部按钮），统一承载排序与下一页按钮（仅可排序页显示）、隐藏已收藏按钮及下载管理入口按钮，不再依赖页面自带旧工具栏探测；版本更新弹窗 SHALL 同步在 Shadow DOM 内渲染且不依赖 jQuery。

#### Scenario: Mount dock on dynamic or non-sort Pixiv pages
- **WHEN** 用户访问 Pixiv 作品详情页、动态页或首页等匹配页面
- **THEN** 脚本 SHALL 在右下角挂载垂直浮动 Dock 并立即可见隐藏已收藏与下载入口按钮，且不等待或探测页面自带旧工具栏

#### Scenario: Toggle sort buttons on sortable pages
- **WHEN** 当前页面支持作品排序（如搜索页、排行榜、画师主页）或 SPA 导航离开支持页
- **THEN** Dock 中的排序与下一页按钮 SHALL 随路由状态自动显示或隐藏，且不影响下载与隐藏已收藏按钮

### Requirement: Pixiv preview adapter with metadata and Ugoira custom renderer
Pixiv 预览适配 SHALL 通过 `@previewer/core/preview` 提供 `/artworks/<id>(#<page>)` 作品悬浮预览，始终启用按作品记忆上次页码，支持内存与 IndexedDB 分页缓存（缓存原始宽高用于首图加载前预渲染窗口）及异步加载占位窗、URL `#page` 锚点优先于页码记忆、动态 `previewPreloadCount` 预加载与派生解码缓存、非阻塞 `loadMeta` 渲染 R-18/R-18G/动图/AI 徽章与分档配色收藏数（受 `showFavoriteCount` 控制），并允许点击收藏数徽章切换作品收藏；点击收藏数徽章时，若当前预览作品在页面中存在唯一归属该 `illustId`、非脚本自绘排序按钮（`.pp-sort-bookmark`）且当前收藏态与预览一致的 Pixiv 原生收藏按钮，适配器 SHALL 优先通过 `@previewer/core/infra/native-favorite` 代理点击该原生按钮并监听 `/ajax/illusts/bookmarks/add` 或 `/ajax/illusts/bookmarks/delete` 回包确认结果，同步更新本地收藏状态机（含新增收藏返回的 `last_bookmark_id`）、失效详情缓存与预览徽章；若原生按钮不存在、节点已脱离文档、卡片归属存在歧义、属于脚本自绘排序卡片或当前原生按钮状态与目标操作冲突，适配器 SHALL 安全回退至直接调用 `toggleBookmark`；同时以纯 DOM 管理新标签页打开属性。

#### Scenario: Prioritize URL page anchor over remembered page
- **WHEN** 用户悬停于带有 `#5` 页码锚点的多图作品链接（如从下载记录跳转）
- **THEN** 预览窗口 SHALL 直接定位到第 5 页而非该作品此前记忆的其他页码

#### Scenario: Pre-size preview from cached page dimensions
- **WHEN** 作品分页接口或缓存已返回当前页的原始宽高，原图尚未下载完成，且预览窗口尚未显示图像
- **THEN** 预览窗口 SHALL 先按原始比例渲染尺寸，原图解码完成后再显示图像；翻页时 SHALL 在新图就绪前保持当前图像的比例

#### Scenario: Toggle bookmark from the favorite badge
- **WHEN** 用户在列表页或作品详情页悬浮预览某作品并点击预览窗口左上角的收藏数徽章，且页面存在唯一归属该作品、状态与预览一致的 Pixiv 原生收藏按钮
- **THEN** 适配器 SHALL 代理点击该原生按钮并在确认 `/ajax/illusts/bookmarks/add` 或 `delete` 成功后同步更新页面原生红心、本地收藏状态（含 `last_bookmark_id`）及徽章计数与配色，不额外发送重复的直调收藏请求

#### Scenario: Fall back to direct bookmark API on sort cards or when native button is unavailable
- **WHEN** 用户在脚本排序渲染的卡片（仅含 `.pp-sort-bookmark`）、无原生收藏按钮的页面区域或原节点已脱离文档时点击预览窗口收藏数徽章
- **THEN** 适配器 SHALL 不代理点击排序按钮或无关按钮，而是直接调用 `toggleBookmark` 完成收藏切换，并通过既有 `subscribeBookmark` 通知同步徽章与排序按钮

#### Scenario: Prevent accidental state inversion when Pixiv native bookmark button disagrees
- **WHEN** 用户点击预览窗口收藏数徽章，但页面上对应作品的 Pixiv 原生收藏按钮状态已与预览预期操作前状态不一致
- **THEN** 适配器 SHALL NOT 盲目代理点击该原生按钮导致状态反转，而 SHALL 安全回退至直调 `toggleBookmark`

#### Scenario: Keep previous preview state when Pixiv native bookmark request fails or rolls back
- **WHEN** 代理点击 Pixiv 原生收藏按钮后，收藏接口返回错误、未确认、超时或原生按钮状态回滚至点击前状态
- **THEN** 预览窗口徽章 SHALL 保持操作前的收藏状态、计数与配色，不将失败操作写入成功态

#### Scenario: Render graded favorite count and badges asynchronously
- **WHEN** 作品分页链接就绪而详情接口稍后返回，且开启了显示收藏数
- **THEN** 预览窗口 SHALL 先展示图像，待详情返回后在左上角补渲染对应分级配色收藏数及 R-18/AI/动图徽章

### Requirement: Ugoira playback through custom media hook
Pixiv 动图预览 SHALL 通过预览引擎的 `renderCustomMedia` 扩展点挂载动图播放器，支持封面直出动图与详情返回后由静态封面无缝切换至动图 Canvas；进入动图渲染时 SHALL 隐藏分页计数并保留下载封面帧原图的原图下载按钮，同时在 `fflate`、`gifenc` 经 Tampermonkey `@require` 加载成功且原生 `ImageDecoder` 可用后，于原图下载按钮左侧显示下载动图按钮，将动图转换为设置所选的 GIF 或 APNG 写入下载记录并保存到本地；依赖不可用时 SHALL NOT 显示下载动图按钮。用户关闭动图预览开关时 SHALL 立即关闭正在加载或播放的动图窗口。

#### Scenario: Late-detected Ugoira transitions from static image to Canvas
- **WHEN** 某作品悬停时封面未带播放标记，先以静图打开预览，随后详情返回表明其属于动图且动图预览开启
- **THEN** 预览窗口 SHALL 保持静图展示直至动图首帧解码就绪再无缝切换为 Canvas 播放，同时隐藏分页计数并保留原图下载按钮

#### Scenario: Download the cover frame's original image
- **WHEN** 动图预览显示期间用户点击原图下载按钮
- **THEN** 系统 SHALL 下载该动图封面帧的原图；封面直出的动图 SHALL 按需请求作品分页取得封面原图

#### Scenario: Download Ugoira in the selected format after CDN dependencies load
- **WHEN** 动图预览已显示，且 `fflate`、`gifenc` 经 `@require` 加载成功并具备原生 `ImageDecoder`
- **THEN** 原图下载按钮左侧 SHALL 显示下载动图按钮，点击后 SHALL 下载动图 ZIP、逐帧解码并编码为设置所选的 GIF 或 APNG，转换进度与保存结果 SHALL 写入下载列表

#### Scenario: Hide the GIF action when dependencies fail
- **WHEN** `@require` 加载失败或 `ImageDecoder` 不可用
- **THEN** 预览窗口 SHALL NOT 显示下载动图按钮，但仍保留下载封面帧原图的原图下载按钮

#### Scenario: Disable anime preview while Ugoira is active
- **WHEN** 正在播放动图预览时用户在设置面板关闭动图预览开关并保存
- **THEN** 正在展示的动图预览窗口 SHALL 立即关闭并停止播放器

### Requirement: Pixiv downloads via core download manager
Pixiv 原图下载 SHALL 接入 `@previewer/core/downloads`，自动附带 `https://www.pixiv.net/` Referer、接入底座可配置敏感内容分目录策略（默认关闭，用户需在设置页面开启且满足浏览器 API 下载模式；含 `R-18G` 标签映射为 `extreme`、含 `R-18` 标签映射为 `sensitive`，同时命中时 `extreme` 优先于 `sensitive`，留空分别使用默认子目录 `sensitive` 与 `extreme`，并支持自定义相对路径；关闭、普通作品或子目录不可用/失败时保存至常规默认下载目录并按需输出告警日志）、规范化原图文件名、将列表记录跳转链接解析为 `/artworks/<id>#<page>`，并动态采用配置中的历史保留上限、进度落盘间隔与 30 秒进度停滞超时；动图生成下载（GIF/APNG）SHALL 复用同一管理器的生成下载通道与敏感目录路由规则，记录百分比进度与保存结果，且记录链接指向对应作品页。下载列表 SHALL 为原图记录显示由原图地址推导的缩略图，并在悬浮缩略图时预览中等尺寸大图；动图生成记录 SHALL 使用作品封面帧作为缩略图。

#### Scenario: Download R-18 and R-18G artworks to configured subdirectories
- **WHEN** 用户在浏览器 API 模式下开启敏感内容单独存放（目录留空使用默认值），并分别下载带有 `R-18` 标签作品第 3 页与带有 `R-18G` 标签的作品原图
- **THEN** `R-18` 作品 SHALL 保存至 `sensitive` 子目录且记录跳转链接指向 `/artworks/<id>#3`，`R-18G` 作品 SHALL 保存至 `extreme` 子目录，且均受 30 秒进度停滞超时与跨标签同步保护

#### Scenario: Keep R-18 downloads in default directory when feature is disabled
- **WHEN** 敏感内容单独存放处于默认关闭状态，用户下载带有 `R-18` 或 `R-18G` 标签的作品原图或动图
- **THEN** 下载任务 SHALL 保存至浏览器常规默认下载目录而非敏感子目录

#### Scenario: Show thumbnails for originals and Ugoira GIFs
- **WHEN** 用户打开下载列表，其中包含一张原图记录与一条已完成的动图 GIF 记录
- **THEN** 两条记录 SHALL 在文件名前显示缩略图，悬浮缩略图时 SHALL 在面板旁显示预览大图，动图 GIF 的缩略图 SHALL 为静态封面帧

#### Scenario: Record the Ugoira download in the download list
- **WHEN** 用户点击下载动图并在转换过程中打开下载记录
- **THEN** 下载列表 SHALL 显示该动图记录的百分比进度，完成后显示文件大小，且记录链接指向对应作品页

### Requirement: One-way on-demand hide favorites on all Pixiv pages
Pixiv 隐藏已收藏功能 SHALL 通过 `@previewer/core/fav-filter` 在所有匹配页面显示右下角操作按钮；每次用户点击按钮时以纯 DOM 扫描并单向隐藏当前页面中已收藏作品条目，不维持常驻开关状态、不监听滚动自动隐藏，也不因再次点击取消已隐藏条目。

#### Scenario: Click filter button across all matched Pixiv pages
- **WHEN** 用户在任意匹配页面点击右下角隐藏已收藏按钮，随后加载更多内容并再次点击
- **THEN** 两次点击均 SHALL 仅单向隐藏当时可见的已收藏作品，原有已隐藏条目保持隐藏

### Requirement: Shared network interception and multi-locale integration
Pixiv 本地标签的标签搜索总数统计 SHALL 通过 `@previewer/core/infra/network-interceptor` 订阅 `/ajax/search/top/<tag>` JSON 响应，移除手动 `unsafeWindow.fetch` 覆写；既有 8 种语言词条 SHALL 接入 `@previewer/core/i18n`，支持随站点语言或用户配置动态切换全部底座与 Pixiv 专属界面文案。

#### Scenario: Switch language dynamically across core and Pixiv UI
- **WHEN** 用户在配置面板将语言从跟随页面切换为其他已支持语种（如繁体中文或英语）并保存
- **THEN** 下载面板、配置面板、预览提示、工具栏标题及本地标签界面 SHALL 立即刷新为目标语种无需刷新页面
