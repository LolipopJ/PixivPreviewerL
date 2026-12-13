# weibo-previewer Specification

## Purpose

为桌面微博的信息流页面与用户相册提供悬浮原图预览、Live 图播放和原图下载，并将脚本快捷操作放入微博原生浮动栏，让用户在当前页面完成浏览和管理。

## Requirements

### Requirement: Weibo userscript entry and supported surfaces
独立的微博 Tampermonkey 用户脚本 SHALL 在桌面 `weibo.com`（包括首页、推荐、分组、用户主页、详情页与用户相册）以及微博搜索页 `s.weibo.com` 上提供图片预览和快捷按钮，并在站内导航或信息流挂载/卸载后按当前页面更新这些功能。信息流页面 SHALL 依据页面渲染的微博条目自动识别，而不是依赖固定路由清单。预览的触发目标 SHALL 是这些页面中的微博配图缩略图。

#### Scenario: Enter and leave a feed page in the same tab
- **WHEN** 用户通过站内导航进入任一信息流页面或用户相册，再切换到没有微博条目的页面
- **THEN** 脚本 SHALL 在进入时启用当前页面的图片预览与快捷按钮，并在离开时关闭尚未结束的预览及隐藏这些快捷按钮

#### Scenario: Ignore non-gallery imagery
- **WHEN** 用户在信息流或相册悬停于头像、表情、独立视频封面或其他界面图片
- **THEN** 脚本 SHALL 保留该目标的原生交互，并且 SHALL NOT 打开图片预览

### Requirement: Feed and album galleries open at the hovered image without page memory
信息流和用户相册的预览 SHALL 按作品内图片的顺序展示画廊，并从当前悬停缩略图对应的图片打开。两类页面均 SHALL NOT 读取或记录上次查看的页码。多图预览 SHALL 显示当次会话的当前页与总页数，并支持翻页。

#### Scenario: Reopen a feed gallery from the hovered page
- **WHEN** 用户悬停于信息流一条多图微博的第 2 张图，翻到第 3 张后关闭预览，再次悬停于第 2 张图
- **THEN** 两次预览 SHALL 都从第 2 张图打开，并在打开时显示第 2 张的页码

#### Scenario: Reopen an album gallery from a different thumbnail
- **WHEN** 用户在相册打开一条多图微博的预览并翻页，随后关闭预览并悬停于该微博的另一张相册缩略图
- **THEN** 新预览 SHALL 从这次悬停的图片打开，先前的翻页位置 SHALL NOT 覆盖该缩略图对应的页码

### Requirement: Live photos play as gallery pages
预览 SHALL 将 Live 图作为一张图片计入画廊。页面提供了可播放的动效时，当前页 SHALL 在动效就绪后静音循环播放。动效就绪前或不可播放时，预览 SHALL 显示同一页的静态封面。

#### Scenario: Turn through a gallery with static and Live photos
- **WHEN** 用户从普通图片翻到 Live 图，再从正在播放的 Live 图翻到相邻图片
- **THEN** 页码、翻页操作及当前页原图下载 SHALL 在整个过程中可用，离开的 Live 图 SHALL 停止播放

#### Scenario: Live motion source fails
- **WHEN** 当前 Live 图的动效缺失、加载失败或无法播放
- **THEN** 预览 SHALL 继续展示当前页静态封面，并允许正常浏览画廊及下载该页原图

#### Scenario: Dismiss or navigate away from a Live preview
- **WHEN** 用户关闭 Live 图预览或通过站内导航离开正在预览的页面
- **THEN** 脚本 SHALL 停止播放。旧媒体的延迟响应 SHALL NOT 恢复已关闭的播放器或改变新预览

### Requirement: Comment photos preview within their comment
评论中的配图 SHALL 在悬停时打开预览，画廊页码 SHALL 只包含该条评论的图片，SHALL NOT 把微博主体或其他评论的图片计入翻页。评论区预览 SHALL NOT 显示点赞数或标签等元数据，仅保留页码（存在多图时）和下载原图按钮。嵌套回复的图片 SHALL 各自归属到所在回复。

#### Scenario: Preview a multi-image comment
- **WHEN** 用户悬停于一条多图评论中的图片
- **THEN** 预览 SHALL 从该图片打开，页码总数等于该评论的图片数，且翻页 SHALL NOT 进入微博主体或其他评论的图片

#### Scenario: Hide post like metadata in comments
- **WHEN** 用户在评论区打开图片预览
- **THEN** 预览 SHALL NOT 显示微博主体的点赞数或点赞状态，只显示页码（存在多图时）和下载原图按钮

### Requirement: Weibo shortcuts sit above the native back-to-top control
脚本 SHALL 将下载快捷按钮放在与原生「回到顶部」关联的 `woo-panel-main` 组件内或其上方，并复用微博浮动项的 `woo-box` 外壳与 `woo-font` 图标呈现。信息流页面和用户相册 SHALL 都只显示「下载管理」「回到顶部」。原生按钮 SHALL 保持可操作。设置 SHALL 通过 Tampermonkey 菜单打开。

#### Scenario: Use the floating panel on either supported surface
- **WHEN** 浮动栏已挂载，用户从首页信息流导航到用户相册并操作「下载管理」
- **THEN** 「下载管理」SHALL 紧邻原生「回到顶部」的上方，按钮 SHALL 保持微博原生浮动项的外观，原生按钮仍能把页面滚回顶部

#### Scenario: Reattach after the native panel is replaced
- **WHEN** `woo-panel-main` 延后挂载或在站内导航中被微博替换
- **THEN** 脚本 SHALL 在找到有效挂载位置后只挂载一组快捷按钮，且 SHALL NOT 在页面其他位置生成悬浮栏

### Requirement: Current-page original downloads and localized Weibo UI
预览 SHALL 将下载请求交给共用下载管理，下载当前页对应的静态原图，并提供进度和结果。下载列表 SHALL 在每条记录前显示缩略图，并在悬浮缩略图时预览大图；GIF 记录 SHALL 使用静态封面帧作为缩略图，无法取得封面时不显示缩略图。Live 图的原图 SHALL 对应其静态照片。脚本 SHALL 默认跟随页面语言，在设置与预览中采用微博的「点赞」用语，并在获得明确的点赞信息时按设置展示点赞计数与本人点赞状态。用户在非评论区预览点击点赞徽章时，若当前预览微博在页面中存在归属唯一、与目标微博标识一致且当前点赞态与预览一致的原生点赞按钮，适配器 SHALL 优先通过 `@previewer/core/infra/native-favorite` 代理点击该原生按钮并监听 `/ajax/statuses/setLike` 或 `/ajax/statuses/cancelLike` 回包确认结果，以同步页面原生按钮状态与计数并更新 `StatusIndex`；若目标位于转发微博内嵌卡片且该内嵌卡片无明确归属的独立点赞按钮，适配器 SHALL NOT 误触外层转发帖点赞按钮；在转发隔离、相册网格、节点脱离文档或原生按钮状态与目标操作冲突时，适配器 SHALL 安全回退为直接调用 `setStatusLike`。

#### Scenario: Download the currently displayed photo
- **WHEN** 用户翻到另一页或在 Live 图播放期间点击原图下载
- **THEN** 下载管理 SHALL 跟踪这次下载，文件 SHALL 对应点击时所在页的静态原图

#### Scenario: Show static GIF covers in the download list
- **WHEN** 用户打开下载列表，其中包含一条 GIF 下载记录
- **THEN** 该记录的缩略图 SHALL 显示 GIF 的静态封面帧而不播放动画，悬浮缩略图时 SHALL 预览大图

#### Scenario: Read available like metadata without delaying the preview
- **WHEN** 当前微博的原图先就绪，点赞信息稍后才可用，且用户启用了点赞数显示
- **THEN** 预览 SHALL 先显示图片，并只为仍在预览的微博更新「点赞」计数与本人点赞状态

#### Scenario: Toggle like on the original post from the preview badge
- **WHEN** 用户在信息流或详情页的非评论区普通微博预览中点击点赞徽章，且该微博卡片中存在唯一归属该微博、状态与预览一致的原生点赞按钮
- **THEN** 脚本 SHALL 代理点击该原生按钮并在确认 `/ajax/statuses/setLike` 或 `cancelLike` 返回 `ok === 1` 后同步更新页面原生按钮、徽章计数、点赞状态及内存索引，不额外发送重复的直调点赞请求；处于评论区预览时 SHALL 保持不可点赞

#### Scenario: Avoid clicking outer repost button for retweeted post photos
- **WHEN** 用户悬浮预览转发微博内嵌原帖的图片并点击预览窗口点赞徽章
- **THEN** 适配器 SHALL NOT 点击外层转发微博的原生点赞按钮；若内嵌原帖无明确归属的独立原生点赞按钮，SHALL 直接向原帖 `mid` 发起 `setStatusLike` 请求并更新内存索引与徽章状态

#### Scenario: Fall back to direct like API on album grids or unmounted cards
- **WHEN** 用户在用户相册网格页或原微博节点已脱离文档的情况下点击预览窗口点赞徽章
- **THEN** 适配器 SHALL 直接向目标微博 `mid` 发起 `setStatusLike` 请求，并在成功后更新内存索引与徽章状态

#### Scenario: Prevent accidental state inversion when Weibo native like button disagrees
- **WHEN** 用户点击预览窗口点赞徽章，但页面上对应微博的原生点赞按钮状态已与预览预期操作前状态不一致
- **THEN** 适配器 SHALL NOT 盲目代理点击该原生按钮导致状态反转，而 SHALL 安全回退至直调 `setStatusLike`

#### Scenario: Keep previous preview state when Weibo native like request fails or rolls back
- **WHEN** 代理点击微博原生点赞按钮后，接口返回非 `ok === 1`、网络异常、超时或原生按钮回滚至点击前状态
- **THEN** 预览窗口徽章 SHALL 保持操作前的点赞状态与计数，不将失败操作写入成功态
