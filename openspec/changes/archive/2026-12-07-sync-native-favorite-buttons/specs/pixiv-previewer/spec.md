# Spec Delta

## MODIFIED Requirements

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
