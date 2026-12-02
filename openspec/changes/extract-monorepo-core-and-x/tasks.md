# Tasks

## 1. Monorepo 骨架与 `apps/pixiv` 原地迁移

- [x] 1.1 更新根目录 `pnpm-workspace.yaml`、`package.json`、`tsconfig.base.json` 与 `eslint.config.mjs`，隔离 `packages/core` 与 `apps/x` 的 TypeScript/ESLint 环境（禁止 jQuery 全局类型泄漏），仅在 `apps/pixiv` 作用域保留 jQuery。验证：`pnpm install` 成功，跨包脚本（`typecheck` / `lint` / `format:check`）可执行。
- [x] 1.2 使用 `git mv` 将现有 Pixiv 源码（`src/`、`tsdown.config.ts`、`dist/pixiv-previewer-l.user.js`、`CHANGELOG.md`、`scripts/verify-regression.ts`）迁入 `apps/pixiv/`，配置 `apps/pixiv/package.json`（保留现有 `1.10.x` 版本）与 `apps/pixiv/tsconfig.json`，并移除根目录旧 `dist/` 路径。验证：`apps/pixiv` 的 `tsc --noEmit`、`eslint`、现有回归脚本及临时目录构建验证通过。
- [x] 1.3 编写参数化发布脚本 `scripts/release.mjs`（替换 `scripts/release-files.mjs`）并更新 `.github/workflows/release.yml` 以支持 `workflow_dispatch(app, version)`、`<app>-v<version>` 标签与按应用校验产物。验证：通过 dry-run / 静态检查确认对 `pixiv` 与 `x` 各自版本号及 CHANGELOG 路径解析正确且互不干扰。

## 2. `packages/core` 基础设施与 UI 宿主

- [x] 2.1 初始化 `packages/core` 包结构与子路径导出，迁移并精简纯工具模块（`infra/lru`、`infra/debounce`、`infra/dom`、`infra/logger`、`infra/request`、可选 `infra/idb`）。验证：`packages/core` 类型检查与 ESLint 通过，不引入任何 jQuery 或外部运行依赖。
- [x] 2.2 实现 `host`（`all: initial` 隔离 Shadow DOM 宿主、`adoptedStyleSheets` 浅/深色主题变量样式、右下角浮动按钮 Dock）与 `i18n`（`auto`/指定语种解析、公共词条、平台扩展与术语覆写及语言切换回调）。验证：Node 单元测试验证语种解析与平台术语覆写（`收藏`→`喜欢`/`点赞`）正确。
- [x] 2.3 实现 `@run-at document-start` 旁路网络拦截器 `infra/network-interceptor`（对 `unsafeWindow.fetch` 与 `unsafeWindow.XMLHttpRequest` 单次包装，异步克隆/解析 JSON 分发，吞吐隔离消费者异常）。验证：编写 Node 单元测试覆盖 `fetch`/XHR 命中分发、非 JSON 跳过与订阅者抛错时宿主请求不受影响。

## 3. `packages/core` 可组合配置系统与面板

- [x] 3.1 实现 `settings` 可组合 Schema 引擎与 `SettingsDraftSession`（模块片段拼接、默认值推导、单字段恢复默认与撤销、全量恢复、跨标签 GM 合并保留本地未保存草稿、完整校验排除 `version`）。验证：编写 Node 单元测试覆盖草稿隔离、0 值保存、非法值拦截、单字段重置及双标签并发合并场景。
- [x] 3.2 实现零依赖右下角非模态 Shadow DOM 配置面板（Tampermonkey 入口调度、单实例聚焦、按分组渲染、单位与校验错误定位、无 `advanced` 字段时自动隐藏「高级设置」、有隐藏报错时自动展开定位、Escape 与键盘导航）。验证：检查面板对「有高级字段」与「无高级字段」两套 Schema 的 DOM 渲染分支与类型检查通过。

## 4. `packages/core` 通用下载引擎与面板

- [x] 4.1 实现 `downloads` 跨标签存储与协调引擎（平台命名空间隔离、每条记录独立 GM Key、`navigator.locks` 防并发重复、平台请求策略 `headers`/`anonymous`、`directory` 子目录 `GM_download` 回退 `<a download>`、历史条数上限裁剪与 `pagehide`/`pageshow` 处理）。验证：编写 Node 单元测试覆盖多标签并发写互不覆盖与重复重试锁互斥。
- [x] 4.2 实现基于实际下载进度的 30 秒停滞超时机制与远端失联判定（`loaded` 正向推进重置 30s 定时器并节流刷新 `expiresAt`；30s 无进展自动中止并标记 `failed/timeout`；远端标签依据 `expiresAt` 标记 `interrupted` 而无空闲轮询）。验证：编写 Node 单元测试使用模拟时钟验证「持续推进超 60s 不超时」与「进度停滞满 30s 自动中止」。
- [x] 4.3 实现右下角下载 Dock 按钮（活动计数徽章、异常红点）与 Shadow DOM 下载管理面板（汇总、进度条、单条取消/重试/移除、批量清理、可选 `resolveRecordLink` 与语言热更新）。验证：类型检查、ESLint 与样式表构建检查通过。

## 5. `packages/core` 通用悬浮预览引擎与按需已收藏过滤器

- [x] 5.1 实现 `preview` 悬浮预览引擎核心交互与布局（`pointer` 悬停延迟、Ctrl/Meta 保持交互、左键长按环形进度与单手模式、抬手防跳转、四象限自动缩放、滚轮/方向键/点击翻页、页码记忆、翻页延迟毛玻璃遮罩、LRU 解码缓存与预加载）。验证：类型检查与 ESLint 通过，并核对无 jQuery 依赖。
- [x] 5.2 完善 `preview` 顶栏控制与扩展插槽（右上角分页计数与原图下载按钮进度反馈；异步非阻塞 `loadMeta` 渲染左上角收藏/点赞数与自收藏状态及自定义徽章，受显示开关控制；预留 `tags` 字段与顶栏插槽暂不渲染；提供 `renderCustomMedia` 钩子与内置预览配置 Schema 片段）。验证：静态类型检查确认 `loadMeta`、`tags` 预留字段与 `renderCustomMedia` 契约完整可用。
- [x] 5.3 实现 `fav-filter` 路由感知右下角「过滤已收藏」按钮与单向按需触发控制器（监听 SPA 路由变化控制按钮显隐；每次点击仅单向调用一次 `adapter.hideFavoritedItems()`，不保持开关态也不监听滚动）。验证：编写 Node 单元测试验证 SPA 路由显隐切换及多次点击均为单向触发。

## 6. `apps/x` 迁入并接入 `@previewer/core`

- [x] 6.1 迁入原 `XPreviewer` 的 `photos.ts` 与 `test/photos.test.mjs` 至 `apps/x/`，补齐 `@run-at document-start` 的 X GraphQL 响应拦截与有上限内存推文索引（记录 `favorited`、`favoriteCount`、媒体列表及预留 `hashtags` 字段，兼容 `TweetWithVisibilityResults`），并以 React Fiber Redux 状态兜底。验证：`node --test` 验证 X 画廊解析与 GraphQL 多形态提取单元测试全部通过。
- [x] 6.2 在 `apps/x/src/` 接入 `@previewer/core`：装配预览适配器（多图与 `name=orig` 探测 + `loadMeta` 左上角爱心数/状态）、下载适配器（`anonymous: true` + `pbs.twimg.com` 子域隐藏 Dock）、用户 `/media` 页路由匹配与单向按需过滤已爱心适配器、组合配置 Schema（含显示爱心数开关）与中英 i18n 覆写；配置 `apps/x/tsdown.config.ts`（`@run-at document-start`、新 `@grant` 与 `@updateURL`/`@downloadURL`）。验证：`apps/x` 类型检查、ESLint 与单测通过，临时构建检查无错误。

## 7. 跨包验收与文档更新

- [x] 7.1 在仓库根目录运行全仓 `typecheck`、`lint`、`format:check`、所有 `node --test` 单测以及 `apps/pixiv` 回归验证，并使用临时输出目录校验 `apps/pixiv` 与 `apps/x` 的 `chrome107` 目标与 Tampermonkey 元数据头部（在确认发布前不无故改动最终发布版本号）。验证：全部静态检查与测试 0 错误通过。
- [x] 7.2 更新 `AGENTS.md`、根目录及应用级 `README.md` / `README.zh.md` 与 `apps/x/CHANGELOG.md`（说明 Monorepo 结构、底座能力、X 新特性及后续阶段路线），并列明需要在真实浏览器 Tampermonkey 中实机验收的清单（X 首页/`/media` 悬浮预览、左上角爱心数、30s 停滞超时、单向过滤已爱心、设置面板同步，以及 Pixiv 回归检查）。验证：文档链路准确无遗留根路径引用，所有修改处于干净可交付状态。
