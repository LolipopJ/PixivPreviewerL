# Design

## Context

[提案](proposal.md)定义了阶段 3 的交付范围。当前 `createUiHost` 将 Dock 和页面浮层放在同一个 Shadow DOM 中，Dock 通过视口偏移固定定位。`rememberLastPage` 已同时控制页码记忆的读写。`renderCustomMedia` 已具备就绪、失败与清理回调，但当前回调没有页索引，自定义媒体显示时 Core 会停用翻页。

Pixiv 依次注册排序、下一页、隐藏已收藏和下载管理，设置入口在 Tampermonkey 菜单。微博浮动栏只保留下载管理。

## Goals / Non-Goals

以微博适配层和两处窄范围的 Core 扩展完成 [微博预览规格](specs/weibo-previewer/spec.md)。平台负责识别路由、配图、点赞状态、媒体来源和浮动栏锚点。Core 负责通用预览、交互状态、下载和设置。阶段 4 负责预览中的正文话题标签。Live 图动效属于预览，下载操作对应静态原图。

## Decisions

### 1. 先接通信息流与相册的静态预览

`apps/weibo` 以 `weibo-previewer` 作为独立包名，通过 `workspace:*` 使用 Core。通过 `@run-at document-start` 使用 Core 的被动 JSON 响应观察，待 DOM 可用后挂载 UI。路由、数据索引和界面装配分属微博适配层。

- 信息流不在路由层写死：以当前页面是否渲染微博条目（`article`、`[action-type='feed_list_item']`、`.vue-feed-item`）或相册网格为准，用 Core 的 `onUrlChange` 和 DOM 观察同步功能范围。页面切换或条目卸载时关闭活动预览，由当前页面重新检查可用的条目和按钮。
- 只从页面已显示的缩略图和页面正常取得的 JSON 识别作品。用微博 ID、图片 ID 和有序媒体项关联缩略图、静态原图、尺寸、Live 图动效及点赞状态。必要时以有上限的会话内索引跨 DOM 和响应匹配资料，避免为每次悬停请求博文详情。
- `resolveGallery` 用当前缩略图对应的媒体 ID 算出 `initialIndex`，有源图尺寸时交给 Core 预排布。只确认到单张图时保持单图预览。同一应用实例省略 `rememberLastPage`，因此信息流和相册都使用 Core 的无记忆路径。

### 2. 用 Core 当前页生命周期承载 Live 图

让 `renderCustomMedia` 接收当前画廊页索引，并给需要播放页内媒体的多图画廊提供保留翻页的选择。微博画廊使用这一选择。Pixiv 独立动图的控制规则由原有默认值覆盖。静态封面继续作为普通 `PreviewGalleryItem`，因此页码、尺寸、预加载和当前页下载仍由 Core 统一计算。

- 微博适配器从正常页面数据提供的 Live 图媒体源创建原生 `video`。当前页的动效有可用画面后切换为 `muted`、`loop`、`playsInline` 的播放，播放器启动失败时回到当前页封面。静音播放适合悬浮触发，也符合 Chrome 的自动播放策略。[Chrome 自动播放策略](https://developer.chrome.com/blog/autoplay)
- 将媒体和回调绑定到 Core 当前页的 `AbortSignal`。翻页、关闭预览或切换路由时暂停并释放视频。晚到的就绪或错误回调只允许更新仍处于活动状态的对应页。

### 3. 将共用按钮挂到微博原生浮动栏

现有固定 Dock 的坐标由视口偏移控制。微博通过 Core 新增的可选 Dock 挂载点，把同一个下载按钮放在 `woo-panel-main` 对应的原生「回到顶部」项上方，沿用微博浮动栏的布局。预览、下载和设置面板继续在页面级 Shadow DOM 中，从而独立于站点浮动栏的层叠与挂载周期。

- 微博创建一个可移动的内联按钮宿主并交给 Core。按钮使用局部 Shadow DOM 保持样式隔离，Core 的下载功能继续操作实际注册的按钮。下载计数、忙碌样式和键盘焦点跟随内联按钮，面板样式留在页面级宿主。
- 按钮沿用微博浮动项的 40×40 尺寸，以及 `--w-sub`、`--w-hover`、`--w-brand` 配色；内容使用 `woo-box-flex` 外壳和 `woo-font` 下载图标。图标字体由站点提供，局部 Shadow DOM 只补充按钮与图标规则。
- 微博用原生回顶控制的特征定位正确的 `woo-panel-main`，限定观察范围并按需把同一个按钮宿主放到新的锚点。找不到有效锚点时等待原生栏挂载，设置仍可从 Tampermonkey 菜单打开。

### 4. 复用下载、设置和版本发布

原图下载使用 Core 下载队列、记录和进度。微博适配器传递当前图片的已确认原图地址、文件名、可用的博文链接，并为确实需要防盗链请求头的来源设置合适的 `Referer`。设置使用应用自己的存储命名空间和 Schema，默认跟随站点语言，提供中文和英文的微博术语。预览通过 `loadMeta` 补充已获得的点赞计数与本人点赞状态。

按现有 tsdown 配置组织单文件构建，目标 `chrome107`，格式 CJS，`minify: false`。在发布脚本和工作流登记 `weibo`，产物名为 `weibo-previewer.user.js`，版本、变更日志和更新地址均归属 `apps/weibo`。

## Risks / Trade-offs

- `woo-panel-main` 可能用于不同组件，也可能随路由重建 → 用回顶项缩小锚点范围。实机检查首次出现、滚动、组件替换和导航返回时的顺序及去重。
- 公开资料未能核实微博登录态中的 Live 图媒体字段 → 实现前核对首页与相册的真实静图和 Live 图样本。对缺失或无法播放的动效使用同页封面。微博的公开帮助介绍了 Live 图播放。[微博客服的 Live 图说明](https://kefu.weibo.com/faqdetail?id=21352)
- 媒体流错误可能与翻页或路由切换交错 → 在 Core 回归用例中覆盖混合画廊的翻页、同页封面回退和旧回调清理，并复跑 Pixiv Ugoira 用例。

## Migration Plan

先在临时目录构建微博脚本并完成 Tampermonkey 实机验收，再使用独立 `weibo` 版本流程发布。
