# Design

## Context

动机见 `proposal.md`。当前 `apps/x` 在 `src/index.ts` 中通过 `setTweetLike` 直调 `FavoriteTweet` / `UnfavoriteTweet` GraphQL 接口，并通过 `tweets.setLike` 在内存索引写入 `likeOverride` 与 `likeBase`；页面上 X 的 React/Redux 状态与原生点赞按钮完全不感知该变更。

现有底座约束：
- `@previewer/core/preview` 的 `PreviewGallery<Context>` 已支持透传任意 `context` 到 `toggleFavorite({ gallery, context, favorite, signal })`，无需改动 `@previewer/core`。
- `@previewer/core/infra/network-interceptor` 已在 `document-start` 包装 `page.fetch` 与 `XMLHttpRequest`，可用于观测 X 原生按钮触发的 `FavoriteTweet` / `UnfavoriteTweet` JSON 响应。
- X 时间线与详情页使用虚拟列表且支持引用推文（Quote Tweet）嵌套，`/media` 网格页与 `pbs.twimg.com` 直链页不渲染原生点赞按钮。

## Goals / Non-Goals

**Goals:**
- 在 X 时间线、用户主页推文流、推文详情页等存在原生按钮的场景下，预览窗点赞/取消点赞优先通过代理点击原生按钮完成，使页面原生红心与点赞数即时同步且与 X 内部状态机一致。
- 严格防止“赞错推文”（引用推文误点外层按钮）与“状态反转”（原生按钮当前态与预览态不一致时误切换）。
- 在任何不满足唯一归属或状态校验的场景下，无缝降级到现有 `setTweetLike` 直调逻辑。

**Non-Goals:**
- 不修改 X 内部未公开的 React/Redux store 或伪造 Redux action。
- 不直接篡改原生按钮的 DOM 样式或文本数字来模拟同步。
- 不覆盖 Pixiv 与 Weibo（两站后续可按各自框架特点单独规划）。
- 不在无原生按钮页面（如 `/media` 网格）强行同步其他不可见标签页或未渲染卡片的 DOM。

## Decisions

### 1. 通过 `PreviewGallery.context` 透传悬停目标锚点
- **选择**：在 `apps/x/src/index.ts` 的 `resolveGallery` 返回 `context: { target }`（即触发预览的 `HTMLAnchorElement`），供 `toggleFavorite` 读取。
- **替代方案**：修改 `@previewer/core/preview` 给 `toggleFavorite` 新增 `target` 参数。放弃原因：`context` 已是官方扩展点，不改 core 可降低跨应用影响面。

### 2. 严格归属校验定位原生点赞按钮
- **选择**：从 `context.target` 向上查找 `article = target.closest("article")`，仅在以下条件全部成立时才认为找到了可代理的原生按钮：
  1. `target.isConnected && article?.isConnected`（节点未被虚拟列表回收）。
  2. `article` 归属的主推文 ID 与 `gallery.id` 一致：优先从 `article` 自身的时间链接（`a[href*="/status/"]` 中包含 `<time>` 或非媒体/非引用卡片内的主状态链接）提取主 `statusId`，并排除位于嵌套引用卡片（如 `[role="link"]` 嵌套卡片或内部含另一条不同 `statusId` 状态链接的容器）中的目标图片。
  3. 在 `article` 的主操作栏中，排除引用卡片后仅能匹配到唯一一个 `[data-testid="like"]` 或 `[data-testid="unlike"]` 按钮。
- **替代方案**：直接取 `article.querySelector('[data-testid="like"], [data-testid="unlike"]')`。放弃原因：引用推文图片位于外层 `article` 内，会误点外层推文的点赞按钮。

### 3. 点击前状态防反转校验
- **选择**：读取按钮的 `data-testid`：`"like"` 表示当前未点赞，`"unlike"` 表示当前已点赞。仅当按钮当前态等于 `favorite.favorited`（即与目标态 `nextFavorited` 相反）时才执行 `button.click()`。
- **若状态不一致**：
  - 若原生按钮已经处于 `nextFavorited`（例如用户在别处点过赞），不盲目点击，避免把目标操作反向切回；回退走直调幂等接口或刷新状态。
  - 若按钮缺少可识别的 `data-testid` 或处于 `disabled`，放弃代理点击，回退 `setTweetLike`。

### 4. 代理点击后的结果确认机制
- **选择**：结合 **DOM 状态变化观察** 与 **GraphQL 响应拦截**：
  - 通过 `interceptNetwork` 订阅 `FavoriteTweet` / `UnfavoriteTweet` 响应，在点击前登记一次挂起的等待器（按期望操作名匹配，并受 `AbortSignal` 与超时上限如 8s 约束）。
  - 调用 `button.click()` 后，若 X 原生未在短时间内切换 `data-testid`（例如未登录弹窗拦截或按钮无效），视为代理未生效并按失败/回退处理。
  - 当拦截到对应 GraphQL 响应确认 `data[resultKey] === "Done"` 且无 `errors` 时，确认成功；随后同步内存索引（不强行覆盖原生基线，或调用 `tweets.syncNative(gallery.id, nextFavorited)` 让后续读取继续信任 X 原生状态）。
  - 若 GraphQL 返回 `errors`、非 `"Done"`、按钮回滚到点击前状态或超时，则 reject，由核心预览引擎保留操作前徽章状态。
- **替代方案**：只看 `button.click()` 后 `data-testid` 立刻变化就当作成功。放弃原因：X 采用乐观更新，点击瞬间按钮就会翻转，若网络请求被 429 限流或失败随后会回滚，仅看即时 DOM 会导致预览窗误报成功。

## Risks / Trade-offs

- **[并发多请求串扰]** 用户在代理点击瞬间若页面恰好触发了另一条推文的同类型点赞请求，`interceptNetwork` 仅收到响应 JSON（不含 `tweet_id`）可能误匹配 → 代理点击期间按钮本身处于 `favoritePending` 锁定态，且结合目标按钮的 `data-testid` 最终态二次核验，降低串扰风险。
- **[X 前端 DOM 结构变更]** 若 X 调整引用推文容器或 `data-testid="like"/"unlike"` 属性，严格校验会判定为“找不到唯一按钮” → 自动无感降级回现有的 `setTweetLike` 直调逻辑，不会破坏点赞可用性，只是暂时失去原生按钮联动。
- **[未登录态点击弹窗]** 未登录时点击原生按钮可能触发 X 登录弹窗 → 点击前复用现有 `ct0` / `auth` 登录态判断（未登录直接报错），且与现有 `setTweetLike` 行为一致。