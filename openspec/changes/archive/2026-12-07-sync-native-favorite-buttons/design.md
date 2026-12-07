# Design

## Context

`apps/x/src/likes.ts` 已落地 X 原生点赞按钮代理点击与结果确认逻辑。现需将同类能力推广至 `apps/pixiv` 与 `apps/weibo`，并把三端共享的按钮解析校验与代理点击编排提取到 `@previewer/core`，避免多份近似的状态机与观察器代码各自演进。

三端共同特征与差异：
- **共同点**：
  1. 均在 `PreviewGallery.context` 中可透传悬停 `target` DOM 节点，无需改动 `@previewer/core/preview` 引擎签名。
  2. 均已在 `document-start` 或运行时依赖 `@previewer/core/infra/network-interceptor` 观测页面 `fetch` / `XMLHttpRequest` JSON 回包。
  3. 均存在“无原生按钮表面”（X `/media`、Pixiv 排序自绘卡片、微博用户相册）与“嵌套内容防误点”（X 引用推文、Pixiv 多作品外层容器、微博转发内嵌卡片）场景，需要“唯一归属 + 状态防反转 + 失败回退直调”的统一护栏。
- **差异点**：
  - **X**：GraphQL `FavoriteTweet` / `UnfavoriteTweet`，乐观更新 `data-testid="like" | "unlike"`。
  - **Pixiv**：REST `/ajax/illusts/bookmarks/add`（响应带 `body.last_bookmark_id`）与 `/ajax/illusts/bookmarks/delete`；列表页与详情页按钮无稳定 `data-testid`，需结合单作品卡片归属、排除 `.pp-sort-bookmark` 与心形 SVG 颜色/属性判态；Pixiv 部分页面在请求返回后才切换心形状态（非严格点击瞬间乐观翻转）。
  - **微博**：REST `/ajax/statuses/setLike` 与 `/ajax/statuses/cancelLike`（响应 `ok === 1`）；Vue 渲染的信息流/详情页按钮（`.woo-like-main` 等）需排除 `.retweet` / `[class*="_retweet_"]` 转发区与 `.item1 .con1` 评论区。

## Goals / Non-Goals

**Goals:**
- 在 `@previewer/core/infra/native-favorite` 提供零平台耦合的原生按钮解析与代理点击确认工具，并通过单元测试覆盖核心状态机。
- 重构 `apps/x/src/likes.ts` 复用 core 抽象，保持 X 现有行为与全部单测通过。
- 为 Pixiv 与微博实现安全可控的原生收藏/点赞按钮联动，在无法唯一归属或状态冲突时无缝回退既有直调接口。

**Non-Goals:**
- 不修改站点未公开的 React/Redux/Vue/Vuex 内部 store，也不直接篡改原生按钮 DOM 样式伪造同步。
- 不强行在 Pixiv 排序自绘卡片（`.pp-sort-bookmark`）上走原生代理——排序卡片已通过 `subscribeBookmark` 与 `toggleBookmark` 保持实时同步。
- 不为微博评论区增加点赞能力（维持既有 spec：评论区预览不显示点赞徽章）。

## Decisions

### 1. 在 `@previewer/core/infra/native-favorite` 沉淀通用抽象
- **导出路径**：`packages/core/src/infra/native-favorite.ts`，直接通过 `packages/core/package.json` 已有的 `"./infra/*": "./src/infra/*.ts"` 导出，无需新增构建入口或破坏性变更。
- **核心 API**：
  - `resolveNativeFavoriteButton(options)`：接收 `target`、`expectedFavorited`、`findScope(target)`、`isExcludedTarget?(target, scope)`、`verifyScope?(scope)`、`findButtons(scope)`、`readState(button)`。
    - 统一执行 `target.isConnected`、`scope.isConnected`、`candidates.length === 1`、按钮可用态（connected / 非 `disabled` / 非 `aria-disabled="true"` / 可调用 `click`）校验。
    - 返回 `NativeFavoriteButtonMatch | null`：`{ status: "ready" | "conflict", button, favorited }` 或 `null`。
  - `clickNativeFavoriteButton<TResult = void>(options)`：接收 `button`、`favorited`（目标态）、`signal`、`page`、`matchesUrl(url)`、`confirmPayload(payload): TResult`、`readState(button)`、`resolveCurrentButton?()`、`observeTarget?`、`observeOptions?`、`ensureSession?()`、`timeoutMs`（默认 `8_000`）、`flipTimeoutMs`（可选；乐观更新站点如 X 设为 `500`，非乐观或响应后更新站点如 Pixiv 可省略，避免在网络往返期间误判未响应）。
    - 统一处理前置 `ensureSession`、`signal.aborted`、点击前状态复核、`interceptNetwork` 订阅、`MutationObserver` 翻转与回滚检测、超时与资源清理。
    - 当响应确认成功后：若启用了乐观翻转要求（`flipTimeoutMs !== undefined`），核验按钮最终态为 `expectedFavorited`（或已翻转后因虚拟列表卸载）；若未要求点击瞬间乐观翻转，允许在响应确认后等待一个短 settle 窗口（或微任务/观察回调）校验未回滚并放行，将 `confirmPayload` 的返回值（如 Pixiv 的 `last_bookmark_id`）返回给调用方。
- **替代方案**：在 `@previewer/core/preview` 引擎内部硬编码原生按钮点击流程。放弃原因：按钮归属判定、登录后置缓存同步（如 Pixiv `last_bookmark_id`、X `readPostTweet`、微博 `StatusIndex`）属于各站点适配器细节，放在 `infra` 工具层由适配器组合调用更清晰、易测试。

### 2. X 适配器迁移复用 core
- `apps/x/src/likes.ts` 保留 X 专属的 `article` 主推文 ID 解析、`[role="link"]` 引用推文隔离、`data-testid="like"/"unlike"` 判态、`isLikeMutationUrl` 与 `assertLikePayload`，将其余通用校验、监听、观察器与超时逻辑委托给 `resolveNativeFavoriteButton` 与 `clickNativeFavoriteButton`（传入 `flipTimeoutMs: 500`）。

### 3. Pixiv 原生收藏按钮解析与 `last_bookmark_id` 同步
- **上下文透传**：`PixivGalleryContext` 新增 `target: HTMLAnchorElement`，由 `resolveGallery(target)` 写入。
- **容器归属与唯一按钮定位**：
  - 若 `target` 位于脚本排序视图自绘卡片内（容器含 `.pp-sort-bookmark`），直接返回 `null` 回退 `toggleBookmark`。
  - 列表/网格/排行榜/画师页：从 `target` 向上查找包含唯一作品 ID 的最小卡片容器（优先 `li, div.col-span-2, section` 等常见容器或逐级向上直至祖先开始包含其他 `/artworks/<otherId>` 链接前停止），并在该容器内查找唯一的 Pixiv 原生收藏 `<button>`（排除 `.pp-sort-bookmark`）。
  - 作品详情页（`/artworks/<id>`）：当 `target` 指向当前主作品且位于主展示区时，可匹配主操作栏的原生收藏按钮（如 `button.gtm-main-bookmark`）。
- **原生收藏态判定**：
  - 优先检查按钮的 `aria-pressed`（若存在且为 `"true"`/`"false"`）；否则复用 `apps/pixiv/src/adapters/fav-filter.ts` 已验证的信号，读取按钮内爱心 `<svg>` 的计算颜色/填充色（`rgb(255, 64, 96)` / `#ff4060` 判为已收藏，存在心形 `<svg>` 且非红心判为未收藏；无法辨认时返回 `undefined` 触发安全回退）。
- **前置会话校验与回包同步**：
  - 复用 `apps/pixiv/src/services/bookmark.ts` 中的 `__NEXT_DATA__` 登录态与 CSRF token 读取函数作为 `ensureSession`。
  - 拦截 `POST /ajax/illusts/bookmarks/add`（校验 `!body.error` 且提取 `String(body.body.last_bookmark_id)`）与 `/ajax/illusts/bookmarks/delete`（校验 `!body.error`）。
  - 在 `apps/pixiv/src/services/bookmark.ts` 新增 `syncNativeBookmark(illustId, nextBookmarkId)`：递增 `bookmarkVersion`、写入 `knownBookmarks`、失效 IndexedDB 详情缓存并通知 `subscribeBookmark` 订阅者，确保后续取消收藏或再次悬停具备准确的 `bookmarkId`。
- **不启用严格 `flipTimeoutMs`**：Pixiv 部分页面在收藏请求返回后才切换心形颜色，故不设置 500ms 乐观翻转硬超时，改以网络回包确认 + 8s 总超时 + 观察到已翻转后的回滚检测为准。

### 4. 微博原生点赞按钮解析与转发隔离
- **上下文透传**：`WeiboPreviewContext` 新增 `target: WeiboPictureTarget`，由 `buildGallery` 写入。
- **作用域与转发隔离**：
  - 评论区（`context.comment`）与相册页（`findAlbumScope(target)`）直接返回 `null`（评论区维持不可点赞，相册页回退 `setStatusLike`）。
  - 转发微博内嵌图（`findRetweetScope(target)` 命中）：**严格禁止**查找外层 `findPostScope(target)` 的点赞按钮；仅在 `retweetScope` 内部存在明确可点击的原生点赞按钮且该转发区 `findStatusKey` 与目标 `mid`/`statusId` 匹配时才允许代理点击，否则返回 `null` 回退 `setStatusLike`。
  - 普通信息流/详情页微博：在 `findPostScope(target)` 内校验主帖标识（排除 `.retweet` 后）与目标 `mid`/`statusId` 一致，排除 `.retweet` 与 `.item1 .con1` 后唯一定位主操作栏的原生点赞按钮（`button.woo-like-main` 或含 `.woo-like-iconWrap` 的操作按钮）。
- **原生点赞态判定**：
  - 依据按钮或其子节点状态判定：按钮含 `.woo-like-liked`、`aria-pressed="true"`、或 `title` 为已赞文案（如 `"取消赞"`）且无冲突特征判为 `true`；存在 `.woo-like-main` 且无已赞类、`aria-pressed="false"` 或 `title="赞"` 判为 `false`；无法确定时返回 `undefined` 安全回退。
- **前置会话校验与回包确认**：
  - 复用 `apps/weibo/src/likes.ts` 的 `XSRF-TOKEN` 检查作为 `ensureSession`。
  - 拦截 `/ajax/statuses/setLike`（点赞）与 `/ajax/statuses/cancelLike`（取消点赞），复用 `ok === 1` 校验逻辑；确认成功后更新 `index.setLike(record?.id ?? mid, liked, count)`。

## Risks / Trade-offs

- **[Pixiv / 微博前端 DOM 类名或结构变更]** 两站前端均有不定期样式重构风险 → 所有选择器与判态均遵循“宁缺毋滥”原则，任何归属不清、数量不唯一或状态无法识别的场景都会返回 `null` 并无缝回退现有直调接口，保证点赞/收藏核心功能不受影响。
- **[Pixiv 收藏按钮点击触发标签编辑弹窗或非标准交互]** 部分页面或扩展可能改变原生收藏按钮点击行为 → 受 8s 总超时与接口回包确认保护，未产生对应 `add`/`delete` 确认响应时自动 reject，预览徽章维持原状。
- **[微博转发内嵌区操作栏样式差异]** 桌面微博改版后部分转发卡片底部赞按钮为跳转链接而非点赞按钮 → 转发区内仅接受明确的原生点赞按钮元素（排除 `<a>` 跳转链接），不匹配时直接回退 `setStatusLike(mid, liked, signal)`。
- **[并发网络请求串扰]** `interceptNetwork` 仅暴露响应 JSON 不含请求 body 中的 ID → 核心预览引擎在 `toggleFavorite` 期间通过 `favoritePending` 串行锁定当前徽章，并结合按钮最终态核验降低串扰风险。
