# Proposal

## Why

目前在 X Previewer 预览窗口点击左上角爱心徽章时，脚本直接调用 GraphQL `FavoriteTweet` / `UnfavoriteTweet` 接口并仅更新脚本内存索引，页面上推文自带的原生爱心按钮（红心状态与点赞数）不会同步变化。用户在关闭预览回到时间线或推文详情页时会看到状态割裂，再次点击原生按钮还可能引发状态误操作。

## What Changes

- 在 `apps/x` 预览点赞切换流程中，优先尝试定位当前预览推文在页面 DOM 中归属唯一且状态一致的原生点赞按钮（`[data-testid="like"]` / `[data-testid="unlike"]`），通过代理点击交由 X 原生 React/Redux 状态机完成请求与 UI 同步。
- 为代理点击增加严格护栏：排除引用推文（Quote Tweet）内嵌图误触外层推文按钮、排除虚拟列表卸载或无原生按钮场景（如 `/media` 网格与 `pbs.twimg.com` 直链页），并在点击前校验原生按钮当前态与目标态相反，防止操作反转。
- 监听点击后的原生状态变化与 GraphQL 点赞回包以确认结果；当找不到唯一归属按钮、按钮态不匹配或页面节点已失效时，自动安全回退到现有的直调 `setTweetLike` GraphQL 逻辑。

## Capabilities

### New Capabilities

（无新增独立能力）

### Modified Capabilities

- `x-previewer`: 更新预览窗口爱心徽章点赞/取消点赞行为，要求在可唯一归属且当前状态匹配的原生推文按钮存在时优先通过代理点击同步页面原生状态，并明确嵌套引用推文、无原生按钮页面与状态冲突时的安全降级规则。

## Impact

- 受影响代码：`apps/x/src/index.ts`（在 `resolveGallery` 中传递目标锚点 `context`、在 `toggleFavorite` 中接入原生按钮代理与回退）、`apps/x/src/likes.ts`（新增原生按钮解析、状态校验、代理点击与结果确认逻辑，保留 `setTweetLike` 作为回退）、`apps/x/src/tweets.ts`（视需要协同 `syncNative` 与 `FavoriteTweet`/`UnfavoriteTweet` 拦截监听）。
- 测试与文档：`apps/x/test/likes.test.mjs` 补充 DOM 归属判定、引用推文隔离、状态防反转、回包确认与回退单测；必要时更新 `apps/x/README.md`、`apps/x/README.zh.md`。
- `@previewer/core`：无需破坏性改动，直接复用 `PreviewGallery.context` 与 `interceptNetwork`。