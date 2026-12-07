# Tasks

## 1. 原生点赞按钮归属定位与状态校验

- [x] 1.1 在 `apps/x/src/likes.ts` 中实现原生点赞按钮解析与归属校验（检查 `target`/`article` 在线连接、匹配 `article` 主推文 ID 与目标 `tweetId`、排除引用推文内嵌卡片、唯一定位 `[data-testid="like"]`/`[data-testid="unlike"]` 并校验按钮可用态与操作前状态），并在 `apps/x/test/likes.test.mjs` 中补充普通推文命中、引用推文排除、无按钮/脱离文档返回空及状态冲突识别的单测，运行 `pnpm --filter x-previewer test` 验证全部通过。

## 2. 代理点击结果确认与网络回包监听

- [x] 2.1 在 `apps/x/src/likes.ts`（及 `apps/x/src/tweets.ts` 如需复用拦截器）中实现 `FavoriteTweet` / `UnfavoriteTweet` GraphQL 响应监听与原生按钮代理点击确认逻辑（支持 `AbortSignal`、超时与 DOM 状态回滚检测，确认成功后返回结果、失败或未确认时 reject），并在 `apps/x/test/likes.test.mjs` 中覆盖成功确认、GraphQL 错误/非 `Done` 拒绝、按钮未翻转或回滚、请求取消/超时等单测，运行 `pnpm --filter x-previewer test` 验证通过。

## 3. 预览适配器接入与安全降级

- [x] 3.1 在 `apps/x/src/index.ts` 中通过 `resolveGallery` 的 `context` 透传悬停 `target` 锚点，在 `toggleFavorite` 中优先尝试原生按钮代理点击并同步更新 `tweets` 内存索引，在找不到唯一按钮、引用推文或状态冲突等场景安全回退至 `setTweetLike` 直调逻辑；同步更新 `apps/x/README.md` 与 `apps/x/README.zh.md` 的点赞说明，运行 `pnpm --filter x-previewer test` 验证通过。

## 4. 全量静态检查与临时构建验证

- [x] 4.1 运行 `pnpm --filter x-previewer typecheck`、`pnpm --filter x-previewer lint`、`pnpm --filter x-previewer test`、`pnpm format:check`，并执行 `pnpm --filter x-previewer run build --no-clean --out-dir <临时目录>` 验证打包无误且不污染 `dist/`。