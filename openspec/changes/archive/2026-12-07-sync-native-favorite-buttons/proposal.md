# Proposal

## Why

在 `sync-x-native-like-button` 中，X Previewer 已验证“严格归属校验 + 点击前状态防反转 + 代理点击原生按钮 + 网络回包与 DOM 回滚确认 + 不可用时安全回退”的同步方案。目前 Pixiv 与微博在预览窗口点击收藏/点赞徽章时，仍直接调用站点后端接口并仅更新脚本自身缓存或内存索引，页面上的原生收藏/点赞按钮（红心/点赞态与计数）不会同步变化，导致关闭预览后页面状态割裂。

同时，原生按钮在线与可用态检查、操作前状态冲突判定、`interceptNetwork` 回包等待、`MutationObserver` 翻转/回滚观察、`AbortSignal` 取消与超时控制属于三端通用的基础设施，若在 X、Pixiv、微博中各自复制维护，会带来重复代码与行为漂移，应下沉至 `@previewer/core` 统一提供。

## What Changes

- 在 `@previewer/core/infra/native-favorite` 中抽象并导出通用的原生收藏/点赞按钮解析与代理点击确认引擎（`resolveNativeFavoriteButton`、`clickNativeFavoriteButton`），同时兼容乐观更新与响应后更新两类站点 UI。
- 重构 `apps/x/src/likes.ts` 复用 `@previewer/core/infra/native-favorite`，保持 X 既有归属规则、回包确认与测试零回归。
- 在 `apps/pixiv` 预览收藏切换流程中接入原生收藏按钮代理点击：透传悬停作品链接 `target`，校验单作品卡片归属并排除脚本自绘的 `.pp-sort-bookmark` 按钮，在点击前校验当前收藏态与登录态，点击后监听 `/ajax/illusts/bookmarks/add` 与 `/ajax/illusts/bookmarks/delete` 回包并回写 `last_bookmark_id` 到本地收藏状态机；在排序卡片、无按钮或状态冲突时安全回退 `toggleBookmark`。
- 在 `apps/weibo` 预览点赞切换流程中接入原生点赞按钮代理点击：透传悬停图片节点 `target`，在信息流与详情页唯一定位归属当前微博的原生点赞按钮，严格隔离转发微博内嵌卡片以防误点外层转发帖点赞按钮，排除相册网格与评论区，点击后监听 `/ajax/statuses/setLike` 与 `/ajax/statuses/cancelLike` 回包（`ok === 1`）并同步 `StatusIndex`；不可用或状态冲突时安全回退 `setStatusLike`。

## Capabilities

### New Capabilities

（无新增独立能力，在既有 `core-preview` 中扩展共享原生按钮代理能力）

### Modified Capabilities

- `core-preview`: 新增通用原生收藏/点赞按钮解析与代理点击确认能力要求，供多平台适配器复用。
- `pixiv-previewer`: 更新预览窗口收藏数徽章点击行为，在存在唯一归属且状态一致的 Pixiv 原生收藏按钮时优先代理点击并同步 `last_bookmark_id`，明确排序卡片、无按钮及状态冲突时的安全回退规则。
- `weibo-previewer`: 更新非评论区预览点赞徽章点击行为，在信息流/详情页存在唯一归属且状态一致的原生点赞按钮时优先代理点击，明确转发微博隔离、相册网格与状态冲突时的安全回退规则。

## Impact

- 共享底座：`packages/core/src/infra/native-favorite.ts`（经现有 `./infra/*` 导出）及 `packages/core/test/native-favorite.test.mjs`。
- X 适配器：`apps/x/src/likes.ts` 重构复用 `@previewer/core/infra/native-favorite`。
- Pixiv 适配器：`apps/pixiv/src/adapters/preview.ts`、`apps/pixiv/src/services/bookmark.ts`、原生按钮解析模块及单测、`apps/pixiv/README.md` 与 `apps/pixiv/README.zh.md`。
- 微博适配器：`apps/weibo/src/preview.ts`、`apps/weibo/src/likes.ts`、单测及 `apps/weibo/README.md` 与 `apps/weibo/README.zh.md`。
