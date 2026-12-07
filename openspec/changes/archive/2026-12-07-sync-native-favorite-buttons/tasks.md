# Tasks

## 1. 共享底座抽象与 X 适配器迁移

- [x] 1.1 在 `packages/core/src/infra/native-favorite.ts` 中实现通用的 `resolveNativeFavoriteButton` 与 `clickNativeFavoriteButton`（支持在线连接、容器排除、唯一可用按钮校验、状态冲突识别、`interceptNetwork` 回包确认、`MutationObserver` 翻转/回滚检测、可选乐观翻转超时、`AbortSignal` 与总超时清理），在 `packages/core/test/native-favorite.test.mjs` 补充完整单测，运行 `pnpm --filter @previewer/core test` 验证通过。
- [x] 1.2 重构 `apps/x/src/likes.ts` 复用 `@previewer/core/infra/native-favorite`，保持 X 既有归属规则、错误信息与行为不变，运行 `pnpm --filter x-previewer test` 验证全部单测无回归。

## 2. Pixiv 原生收藏按钮同步

- [x] 2.1 在 `apps/pixiv/src/services/bookmark.ts` 中拆分登录态校验、新增 `syncNativeBookmark` 状态同步，并实现 Pixiv 原生收藏按钮解析与代理点击确认（单作品卡片归属、排除 `.pp-sort-bookmark`、心形状态读取、`/ajax/illusts/bookmarks/add|delete` 回包确认与 `last_bookmark_id` 提取）；补充单测覆盖普通卡片命中、排序卡片排除、多作品容器/无按钮/脱离文档返回空、状态冲突识别、成功同步 `last_bookmark_id` 及失败/回滚/超时/取消拒绝，运行 `pnpm --filter pixiv-previewer test` 验证通过。
- [x] 2.2 在 `apps/pixiv/src/adapters/preview.ts` 中通过 `PixivGalleryContext` 透传悬停 `target`，在 `toggleFavorite` 中优先尝试原生按钮代理点击并在不可用或状态冲突时安全回退 `toggleBookmark`；同步更新 `apps/pixiv/README.md` 与 `apps/pixiv/README.zh.md` 的收藏说明，运行 `pnpm --filter pixiv-previewer test` 验证通过。

## 3. 微博原生点赞按钮同步

- [x] 3.1 在 `apps/weibo/src/likes.ts` 中复用 `@previewer/core/infra/native-favorite` 实现微博原生点赞按钮解析与代理点击确认（信息流/详情页归属校验、严禁转发内嵌图误触外层按钮、相册与评论区排除、`woo-like` 状态读取、`/ajax/statuses/setLike|cancelLike` `ok === 1` 确认）；补充单测覆盖普通微博命中、转发微博隔离、相册/无按钮/脱离文档返回空、状态冲突识别及成功/错误/回滚/超时/取消场景，运行 `pnpm --filter weibo-previewer test` 验证通过。
- [x] 3.2 在 `apps/weibo/src/preview.ts` 中通过 `WeiboPreviewContext` 透传悬停 `target`，在 `toggleFavorite` 中优先尝试原生按钮代理点击并同步更新 `StatusIndex`，在转发隔离、相册网格、无按钮或状态冲突时安全回退 `setStatusLike`；同步更新 `apps/weibo/README.md` 与 `apps/weibo/README.zh.md` 的点赞说明，运行 `pnpm --filter weibo-previewer test` 验证通过。

## 4. 全量静态检查与临时构建验证

- [x] 4.1 运行 `pnpm --filter @previewer/core typecheck`、`pnpm --filter @previewer/core lint`、`pnpm --filter @previewer/core test`，以及 `x-previewer`、`pixiv-previewer`、`weibo-previewer` 的 `typecheck`、`lint`、`test` 与根级 `pnpm format:check`，并分别以 `--no-clean --out-dir <临时目录>` 验证三端打包无误且不污染 `dist/`。
