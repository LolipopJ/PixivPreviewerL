# Spec Delta

## MODIFIED Requirements

### Requirement: In-memory GraphQL indexing and top-left like metadata
X 适配器 SHALL 被动解析拦截到的 GraphQL 响应中的推文节点，在带容量上限的内存 LRU 索引中记录推文的 `favorited`（是否已爱心）、`favoriteCount`（爱心数）与媒体列表；悬浮预览时通过异步 `loadMeta` 从内存索引（及 React Fiber 兜底）读取并在左上角展示爱心数与自己爱心状态，且爱心数受配置面板开关控制；点击爱心徽章时，若当前预览推文在页面中存在归属唯一且当前状态与预览一致的原生点赞/取消点赞按钮，适配器 SHALL 优先通过代理点击该原生按钮触发 X 原生点赞流程并等待结果确认，以同步页面原生按钮状态与计数；若原生按钮不存在、节点已脱离文档、归属存在歧义（如引用推文内嵌图片）或当前原生按钮状态与目标操作冲突，适配器 SHALL 拒绝误触原生按钮并安全回退为直接调用 X 的 `FavoriteTweet` 或 `UnfavoriteTweet` 操作，随后更新内存索引与徽章状态。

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