# pixiv-previewer Specification

## Purpose

定义基于 `@previewer/core` 装配的 Pixiv 平台用户脚本行为，涵盖全页隔离 Shadow DOM Dock、Pixiv 预览与动图渲染适配、带防盗链与分级子目录的原图下载、全页单向按需过滤已收藏、网络拦截复用及多语种集成。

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
Pixiv 预览适配 SHALL 通过 `@previewer/core/preview` 提供 `/artworks/<id>(#<page>)` 作品悬浮预览，始终启用按作品记忆上次页码，支持内存与 IndexedDB 分页缓存（缓存原始宽高用于首图加载前预渲染窗口）及异步加载占位窗、URL `#page` 锚点优先于页码记忆、动态 `previewPreloadCount` 预加载与派生解码缓存、非阻塞 `loadMeta` 渲染 R-18/R-18G/动图/AI 徽章与分档配色收藏数（受 `showFavoriteCount` 控制），并允许点击收藏数徽章切换作品收藏；同时以纯 DOM 管理新标签页打开属性。

#### Scenario: Prioritize URL page anchor over remembered page
- **WHEN** 用户悬停于带有 `#5` 页码锚点的多图作品链接（如从下载记录跳转）
- **THEN** 预览窗口 SHALL 直接定位到第 5 页而非该作品此前记忆的其他页码

#### Scenario: Pre-size preview from cached page dimensions
- **WHEN** 作品分页接口或缓存已返回当前页的原始宽高，原图尚未下载完成，且预览窗口尚未显示图像
- **THEN** 预览窗口 SHALL 先按原始比例渲染尺寸，原图解码完成后再显示图像；翻页时 SHALL 在新图就绪前保持当前图像的比例

#### Scenario: Toggle bookmark from the favorite badge
- **WHEN** 用户点击预览窗口左上角的收藏数徽章
- **THEN** 适配器 SHALL 调用 Pixiv 收藏或取消收藏接口，并在成功后更新徽章计数、爱心状态与配色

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
Pixiv 原图下载 SHALL 接入 `@previewer/core/downloads`，自动附带 `https://www.pixiv.net/` Referer、按作品标签计算 `r18` 或 `r18-g` 保存子目录（不可用或失败时回退默认下载目录并输出告警日志）、规范化原图文件名、将列表记录跳转链接解析为 `/artworks/<id>#<page>`，并动态采用配置中的历史保留上限、进度落盘间隔与 30 秒进度停滞超时；动图生成下载（GIF/APNG）SHALL 复用同一管理器的生成下载通道记录百分比进度与保存结果，且记录链接指向对应作品页。下载列表 SHALL 为原图记录显示由原图地址推导的缩略图，并在悬浮缩略图时预览中等尺寸大图；动图生成记录 SHALL 使用作品封面帧作为缩略图。

#### Scenario: Download R-18 artwork to subdirectory and link back to page
- **WHEN** 用户在带有 `R-18` 标签的作品第 3 页点击下载原图
- **THEN** 下载任务 SHALL 以 `r18` 子目录保存，下载列表记录的跳转链接指向 `/artworks/<id>#3`，且受 30 秒进度停滞超时与跨标签同步保护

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
