# Spec Delta

## MODIFIED Requirements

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
