# x-previewer Specification

## Purpose

基于 `@previewer/core` 构建的 X（Twitter）平台用户脚本，提供图片悬浮预览、推文元信息内存索引与点赞数显示、`/media` 页单向过滤已爱心作品、原图下载管理及按需配置面板。

## Requirements

### Requirement: Document-start bootstrap and Shadow DOM mounting on X
`apps/x` 脚本 SHALL 在 `x.com`、`twitter.com`、`mobile.twitter.com` 及 `pbs.twimg.com/media/*` 上以 `@run-at document-start` 启动，在 `document-start` 阶段即安装响应拦截器，待 `document.body` 就绪后挂载 Shadow DOM UI 与右下角控制栏；在 `pbs.twimg.com` 图片直链页上 SHALL 仅保留预览与设置功能并隐藏右下角下载与过滤面板。

#### Scenario: Early interception before timeline data arrives
- **WHEN** 用户打开或刷新 X 主页或个人主页，`document.body` 尚未构建完成但首批 GraphQL 时间线请求已发出
- **THEN** 脚本 SHALL 在 `document-start` 已挂载拦截器并能捕获首屏后的推文响应数据

#### Scenario: Direct media page omits dock panels
- **WHEN** 用户访问 `https://pbs.twimg.com/media/...` 页面
- **THEN** 预览引擎正常运行，而右下角下载列表按钮与过滤已爱心按钮 SHALL 不予挂载

### Requirement: X photo gallery resolution and original preview
X 适配器 SHALL 从推文链接 DOM、React Fiber Redux 状态及内存推文索引中解析完整多图画廊顺序、初始页码与媒体原始宽高，将 `pbs.twimg.com/media/*` 图片按原图格式探测回退（原始 hint / `jpg` / `png` + `name=orig`）加载并通过底座预览引擎呈现；仅在个人主页 `/media` 图片网格页启用按推文记忆上次预览页码，其余页面以当前悬停缩略图对应页码为准；已知宽高时预览窗口 SHALL 在原图下载完成前按比例预渲染尺寸。X 使用西文字体栈，预览徽章 SHALL 补偿行框基线，让徽章文字与图标在原高度内视觉垂直居中。

#### Scenario: Resolve multi-photo tweet from media grid tile
- **WHEN** 用户在 X 用户 `/media` 网格页将鼠标悬停于仅渲染了首图缩略图的多图推文卡片上
- **THEN** 预览引擎 SHALL 展示完整的多图画廊并支持翻页浏览该推文下的所有图片原图

#### Scenario: Remember gallery page only on the media grid
- **WHEN** 用户在 `/<handle>/media` 页翻页浏览某条多图推文后再次悬停该推文的任一图片
- **THEN** 预览窗口 SHALL 回到上次查看的页码；在时间线等其他页面 SHALL 以悬停图片对应页码打开

#### Scenario: Pre-size preview from post media dimensions
- **WHEN** 推文 GraphQL 数据或缩略图已提供图片原始宽高，原图尚未下载完成，且预览窗口尚未显示图像
- **THEN** 预览窗口 SHALL 先按该比例渲染尺寸，原图解码完成后再显示图像；翻页时 SHALL 在新图就绪前保持当前图像的比例

### Requirement: In-memory GraphQL indexing and top-left like metadata
X 适配器 SHALL 被动解析拦截到的 GraphQL 响应中的推文节点，在带容量上限的内存 LRU 索引中记录推文的 `favorited`（是否已爱心）、`favoriteCount`（爱心数）、`possibly_sensitive` 标记及媒体列表（含每张媒体的 `sensitive_media_warning` / `ext_sensitive_media_warning` 中的 `adult_content`、`graphic_violence`、`other`）；悬浮预览时通过异步 `loadMeta` 从内存索引（及 React Fiber 兜底）读取并在左上角展示敏感内容徽章与爱心数/自己爱心状态（爱心数受配置面板开关控制）：媒体含 `graphic_violence` 时展示 `EXTREME` 徽章（背景色 `rgb(185, 28, 28)`），含 `adult_content` 时展示 `NSFW` 徽章（背景色 `rgb(255, 64, 96)`），含 `other` 时展示 `SENSITIVE` 徽章（背景色 `rgb(180, 83, 9)`），仅展示优先级最高的一个徽章（`EXTREME` > `NSFW` > `SENSITIVE`），显示在收藏数徽章左侧；仅推文级 `possibly_sensitive` 为真而无上述明确媒体警告时 SHALL NOT 显示敏感徽章；点击爱心徽章时，若当前预览推文在页面中存在归属唯一且当前状态与预览一致的原生点赞/取消点赞按钮，适配器 SHALL 优先通过代理点击该原生按钮触发 X 原生点赞流程并等待结果确认，以同步页面原生按钮状态与计数；若原生按钮不存在、节点已脱离文档、归属存在歧义（如引用推文内嵌图片）或当前原生按钮状态与目标操作冲突，适配器 SHALL 拒绝误触原生按钮并安全回退为直接调用 X 的 `FavoriteTweet` 或 `UnfavoriteTweet` 操作，随后更新内存索引与徽章状态。

#### Scenario: Display like count and self-liked status on preview
- **WHEN** 用户开启「显示爱心数」并悬停在一张自己已点过爱心的推文图片上
- **THEN** 预览窗口左上角 SHALL 显示已填充爱心状态及推文爱心数量，且不阻塞图像加载

#### Scenario: Toggle like from the preview badge
- **WHEN** 用户在时间线或推文详情页悬浮预览某条普通推文的图片并点击预览窗口左上角的爱心徽章，且该推文卡片中存在唯一归属该推文、状态与预览一致的原生点赞/取消点赞按钮
- **THEN** 适配器 SHALL 代理点击该原生按钮并在确认操作成功后同步更新徽章与页面原生按钮的爱心状态及计数，不额外发送重复的直调点赞请求

#### Scenario: Fall back to direct GraphQL mutation for quoted tweet photos
- **WHEN** 用户悬浮预览嵌套在引用推文卡片内的图片并点击预览窗口左上角的爱心徽章，而外层推文卡片的原生点赞按钮属于外层推文而非被引用的推文
- **THEN** 适配器 SHALL NOT 点击外层推文的原生点赞按钮，而是直接对该被引用推文发起 `FavoriteTweet` 或 `UnfavoriteTweet` 请求并更新内存索引与徽章状态

#### Scenario: Fall back to direct GraphQL mutation when native button is unavailable
- **WHEN** 用户在 `/media` 图片网格页或虚拟列表已卸载原推文卡片的情况下点击预览窗口左上角的爱心徽章
- **THEN** 适配器 SHALL 直接对当前推文发起 `FavoriteTweet` 或 `UnfavoriteTweet` 请求，并在成功后更新内存索引与徽章状态

#### Scenario: Prevent accidental state inversion when native button disagrees
- **WHEN** 用户点击预览窗口左上角的爱心徽章，但页面上对应推文的原生按钮当前状态已与预览预期操作前状态不一致（例如已在其他位置切换）
- **THEN** 适配器 SHALL NOT 盲目代理点击该原生按钮导致状态反转，而 SHALL 安全回退至直调幂等接口或同步最新状态

#### Scenario: Keep previous preview state when native like request fails or rolls back
- **WHEN** 代理点击原生按钮后，X 对应的点赞/取消点赞请求返回错误、未确认或原生按钮回滚至点击前状态
- **THEN** 预览窗口徽章 SHALL 保持操作前的爱心状态与计数，不将失败操作写入成功态

#### Scenario: Disable like metadata via settings
- **WHEN** 用户在配置面板关闭「显示爱心数」并保存
- **THEN** 后续悬浮预览左上角 SHALL 不再渲染爱心数徽章，但不影响图片预览本身

#### Scenario: Display classified sensitive badges for media warnings
- **WHEN** 用户悬停在带有 `adult_content`、`graphic_violence` 或 `other` 媒体敏感警告的推文图片上
- **THEN** 预览窗口左上角 SHALL 在收藏数左侧仅渲染优先级最高的一个对应彩色背景徽章（例如同时命中 `adult_content` 与 `other` 时仅显示 `NSFW`）

#### Scenario: Hide sensitive badge for possibly_sensitive tweets without media warnings
- **WHEN** 推文仅标记 `possibly_sensitive: true`，而其媒体未包含 `adult_content`、`graphic_violence` 或 `other` 警告
- **THEN** 预览窗口左上角 SHALL NOT 显示任何敏感内容徽章

### Requirement: One-way on-demand hide-liked filtering on X media pages
X 适配器 SHALL 仅在用户主页照片页（`/<handle>/media`）路由显示右下角过滤按钮；每次用户点击该按钮时，从内存推文索引（并以 React Fiber 状态兜底）核对当前页面渲染的媒体卡片是否已被自己爱心，对命中的卡片 DOM 执行一次单向隐藏，不做自动滚动隐藏监听。

#### Scenario: Filter liked tiles on profile media tab
- **WHEN** 用户进入某位画师的 `/media` 页并点击右下角过滤已爱心按钮
- **THEN** 当前页面上已标记为自己爱心的媒体网格项 SHALL 被隐藏，未爱心的媒体项保持显示

#### Scenario: Hide filter button outside media tab
- **WHEN** 用户从 `/<handle>/media` 切换至首页时间线或推文详情页
- **THEN** 右下角过滤已爱心按钮 SHALL 自动隐藏

### Requirement: X original downloads and schema-driven settings panel
`apps/x` SHALL 使用匿名请求模式（`anonymous: true`）通过底座下载引擎下载 `pbs.twimg.com` 原图并配置 30 秒进度停滞超时，并接入底座可配置敏感内容分目录策略（默认关闭，需在设置页面开启且满足浏览器 API 下载模式，支持自定义相对子目录名，留空分别使用默认 `sensitive` 与 `extreme`）：媒体含 `graphic_violence` 时映射为 `extreme`，含 `adult_content` 或 `other` 时映射为 `sensitive`（同时命中时 `extreme` 优先）；X 设置面板 SHALL 提供默认开启的独立开关 `includePossiblySensitiveDownloads`：开启时仅推文级 `possibly_sensitive: true` 而无上述明确媒体警告的图片也映射为 `sensitive` 并保存至配置好的 `sensitive` 子目录，关闭时映射为 `none` 并下载至常规默认目录；`pbs.twimg.com` 直链页始终映射为 `none`；下载列表 SHALL 为 `pbs.twimg.com` 记录显示 360×360 缩略图，并在悬浮缩略图时预览 `name=large` 大图；Tampermonkey「设置」菜单 SHALL 打开统一配置面板，仅展示 X 平台实际接入的设置项（语言、启用预览、悬停延迟、长按时长、显示爱心数、敏感内容分目录配置等）。

#### Scenario: Open settings panel on X
- **WHEN** 用户点击 Tampermonkey 菜单中的设置入口
- **THEN** 右下角打开 Shadow DOM 配置面板，展示 X 平台已接入的配置字段并隐藏高级设置区，保存后立即生效无需刷新页面

#### Scenario: Route X media with explicit sensitive warnings to configured subdirectories
- **WHEN** 用户在浏览器 API 模式下开启敏感内容单独存放（目录留空使用默认值），并下载带有 `adult_content`、`other` 或 `graphic_violence` 警告的推文图片
- **THEN** `adult_content` 与 `other` 图片 SHALL 保存至 `sensitive` 子目录，`graphic_violence` 图片 SHALL 保存至 `extreme` 子目录

#### Scenario: Control possibly_sensitive tweet routing via dedicated X toggle
- **WHEN** 用户已开启敏感内容单独存放，并下载仅带推文级 `possibly_sensitive: true` 但无明确媒体敏感警告的图片
- **THEN** 当 `includePossiblySensitiveDownloads` 处于默认开启状态时 SHALL 保存至配置好的 `sensitive` 子目录；当用户手动关闭该开关时 SHALL 保存至常规默认下载目录

### Requirement: Native-aware dock buttons and back-to-top on X
X 的垂直 Dock SHALL 在检测到站点右下角浮动按钮（Grok、聊天、私信）时，对齐显示在这些按钮上方 12 像素处，并沿用其按钮尺寸、圆角、背景色、图标颜色与阴影；找不到这些按钮时 SHALL 退回与 Pixiv 相同的 48 像素圆形按钮样式，固定在右下角（右侧 28 像素、底部偏移 48 像素）。过滤已爱心按钮 SHALL 位于下载管理按钮之上，Dock 底部 SHALL 始终显示回到顶部按钮，页面向下滚动一定距离前保持置灰且不可点击，可点击时点击后平滑滚动至页面顶部。

#### Scenario: Dock follows X's floating buttons
- **WHEN** 宽屏布局下 X 在右下角显示 Grok、聊天或私信浮动按钮，且用户在会话间或缩放窗口后改变了可见的浮动按钮
- **THEN** Dock SHALL 移动到底部最上方的浮动按钮之上，右侧对齐，并使用与该按钮一致的尺寸、圆角、配色与阴影

#### Scenario: Dock falls back without floating buttons
- **WHEN** 窄屏布局或页面未显示任何右下角浮动按钮
- **THEN** Dock SHALL 使用 48 像素圆形按钮样式固定在右下角

#### Scenario: Return to top after scrolling
- **WHEN** 用户向下滚动 X 时间线超过一屏后点击 Dock 中的回到顶部按钮
- **THEN** 页面 SHALL 平滑滚动回顶部，回到顶部后该按钮 SHALL 恢复置灰并可再次滚动使用
