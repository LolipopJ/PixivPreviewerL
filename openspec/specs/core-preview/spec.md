# core-preview Specification

## Purpose

提供零依赖、样式隔离的 Shadow DOM 宿主容器、右下角浮动功能按钮栏，以及通用的悬浮多图预览引擎和可插拔元信息与媒体扩展能力。

## Requirements

### Requirement: Shadow DOM UI host and bottom-right floating dock
底座 SHALL 在页面挂载单个以 `all: initial` 隔离的预览和管理面板 Shadow DOM 宿主，并通过 `adoptedStyleSheets` 注入支持浅色与深色配色的样式。底座 SHALL 提供固定于右下角的浮动圆形按钮栏供平台按需注册操作按钮，并允许平台在站点原生浮动栏中内联挂载这些按钮。两种挂载方式 SHALL 保持按钮样式隔离、注册顺序与原生页面交互。

#### Scenario: Isolate styles from host page
- **WHEN** 宿主页面包含激进的全局 CSS 规则或切换浅色/深色主题
- **THEN** 预览窗口、右下角按钮栏及管理面板 SHALL 保持一致的视觉样式，且不得污染宿主页面布局

#### Scenario: Mount only opted-in dock buttons
- **WHEN** 某平台在当前页面仅启用下载按钮或部分页面按钮
- **THEN** 右下角浮动栏 SHALL 仅渲染已注册且当前允许显示的按钮，并保持统一间距与可达性

#### Scenario: Embed dock buttons in a site-provided floating panel
- **WHEN** 平台选择把按钮内联挂载到站点浮动栏中的指定位置
- **THEN** 共用按钮 SHALL 在该位置按注册顺序出现并持续反映可见性与忙碌状态，预览和管理面板 SHALL 继续由页面的隔离宿主承载

### Requirement: Hover, modifier-hold, and long-press one-handed interaction
当用户鼠标悬停在目标作品元素并经过配置的悬停延迟后，预览窗口 SHALL 打开并随鼠标移动定位；按住 Ctrl 或 Meta 键时窗口 SHALL 保持打开且可交互；在未固定状态下左键按下后，进度环 SHALL 在 `min(长按时长 / 2, 200 毫秒)` 后出现（避免单击时瞬间闪烁），按住达到设定时长后进入固定单手模式，同时抑制本次抬手触发的链接跳转，按 Escape 或点击窗口外区域可退出。

#### Scenario: Hover trigger and pointer leave dismiss
- **WHEN** 鼠标移入目标作品停留超过悬停延迟后移出到非预览区域，且未按住 Ctrl/Meta 或进入单手模式
- **THEN** 预览窗口 SHALL 立即关闭并取消尚未完成的相关状态

#### Scenario: Long-press enters one-handed mode without navigating
- **WHEN** 用户在预览已显示的缩略图上持续按住左键超过长按阈值
- **THEN** 窗口 SHALL 进入可交互的单手固定模式，且随后松开鼠标按键时 SHALL NOT 打开目标链接或立即关闭预览

#### Scenario: Hold modifier key keeps preview interactive
- **WHEN** 预览显示期间用户按住 Ctrl 或 Meta 键
- **THEN** 预览窗口 SHALL 允许鼠标移入窗口内进行点击翻页或下载操作，松开修饰键且鼠标不在目标上时自动关闭

### Requirement: Four-quadrant auto-fit layout, pagination, loading indicator, and cache
预览引擎 SHALL 在光标四周四个方向中选择可用面积最大的区域按原图比例自适应缩放定位（不超出视口）；多图作品 SHALL 支持滚轮、方向键、点击图片及按钮循环翻页，并可按照平台提供的开关按作品记忆上次预览页码；画廊项在尚未显示图像时提前提供原始宽高，引擎 SHALL 在图片下载完成前按比例预渲染窗口尺寸，且该窗口在原图解码完成前 SHALL 仅显示顶部进度条而不显示居中加载动画；翻页至尚未解码的页面时，引擎 SHALL 在新图就绪前保持当前显示图像的比例与窗口大小，不得提前按预获取尺寸缩放；画廊或图片尺寸尚未解析时，引擎 SHALL 依据光标位置与目标缩略图比例选择空间最大的一侧显示小型加载窗口，并在尺寸就绪后从该侧展开为预览窗口；切换未加载完成的页面超过配置延迟时 SHALL 覆盖半透明遮罩并在预览窗口顶部显示进度条，且不显示居中加载动画，并通过 LRU 解码缓存与预加载窗口加速连续浏览。

#### Scenario: Fit image in largest quadrant around cursor
- **WHEN** 鼠标靠近视口边缘且目标图片尺寸大于邻近空间
- **THEN** 预览引擎 SHALL 自动切换至空间最大的一侧并按比例缩放图像完整呈现于视口内

#### Scenario: Loading window waits on the expansion side
- **WHEN** 画廊元信息仍在解析且预览尺寸未知
- **THEN** 小型加载窗口 SHALL 出现在根据光标位置与目标缩略图比例选出的最大可用一侧，而不是固定显示在鼠标右侧

#### Scenario: Remember page only when the platform enables it
- **WHEN** 多图画廊翻页后再次打开同一画廊，且平台提供的页码记忆开关为开启状态
- **THEN** 预览引擎 SHALL 打开上次查看的页码；开关关闭时 SHALL 使用显式页码或画廊初始页码

#### Scenario: Pre-size the window from known image dimensions
- **WHEN** 画廊项在图片下载完成前已提供原始宽高，且预览窗口尚未显示图像
- **THEN** 预览窗口 SHALL 先按该比例和光标位置渲染尺寸，并在原图解码完成前显示页码计数、原图下载按钮与顶部进度条而不显示居中加载动画，图片就绪后再显示图像

#### Scenario: Keep the displayed page ratio until the next page decodes
- **WHEN** 用户翻页至已提供原始宽高但尚未解码的页面
- **THEN** 预览窗口 SHALL 保持当前显示图像的比例与大小直至新图就绪，在新图显示时再按新图比例调整窗口，避免拉伸旧图

#### Scenario: Delayed loading bar on slow page turn
- **WHEN** 用户翻页至尚未解码完成的大图且耗时超过配置的加载延迟
- **THEN** 预览区 SHALL 覆盖半透明遮罩并在顶部显示进度条直至图片就绪，且不显示居中的加载动画；已经预加载解码完成的页面翻页时 SHALL 无遮罩或进度条闪烁

#### Scenario: Re-layout on viewport resize
- **WHEN** 预览窗口处于打开状态且浏览器视口尺寸发生变化
- **THEN** 预览引擎 SHALL 重新计算最佳尺寸与位置以防止内容溢出屏幕

### Requirement: Top-right pagination counter and original download trigger
预览窗口右上角 SHALL 按需显示当前页码/总页数徽章（单图时自动隐藏）与原图下载按钮，窗口尺寸确认后（包括依据预获取宽高预渲染时）即显示而无需等待原图解码完成；点击下载按钮 SHALL 触发当前页原图下载，实时展示下载进度并在完成或失败后给出状态提示，提示在配置时长后自动恢复；翻页或切换作品时按钮状态 SHALL 重置。自定义媒体替换静态图片时，只要平台提供了当前下载项，原图下载按钮 SHALL 保持可见；平台注册的额外下载操作 SHALL 显示在原图下载按钮左侧，并使用相同的进度与完成提示。

#### Scenario: Download current page with progress feedback
- **WHEN** 用户在多图预览的第 2 页点击右上角原图下载按钮
- **THEN** 系统 SHALL 发起第 2 页原图下载并在按钮上显示进度与结果提示，期间禁止重复触发同一按钮

#### Scenario: Single-page artwork hides pagination badge
- **WHEN** 当前预览的作品仅包含 1 张图片
- **THEN** 右上角页码指示器 SHALL 保持隐藏，仅展示原图下载按钮

#### Scenario: Keep original download beside custom media
- **WHEN** 动图等自定义媒体替换静态图片，且平台能够解析当前作品的原图下载项
- **THEN** 原图下载按钮 SHALL 保持可见，并在点击后下载该下载项，而不是被自定义媒体隐藏

#### Scenario: Render additional custom media download actions
- **WHEN** 平台在依赖就绪后为当前自定义媒体注册额外下载操作
- **THEN** 预览引擎 SHALL 在原图下载按钮左侧显示对应按钮，点击后展示进度并在成功时短暂提示已保存

### Requirement: Asynchronous top-left metadata and extension hooks
预览引擎 SHALL 允许平台提供异步非阻塞元信息加载能力，在图片先就绪的情况下随后向左上角补渲染收藏/点赞数与当前用户已收藏状态及可选自定义徽章，并通过配置控制收藏数显隐；收藏/点赞徽章 SHALL 在平台提供切换回调时渲染为可点击控件，点击后调用平台实现完成收藏/取消收藏或点赞/取消点赞并更新计数与状态；同时提供可选自定义媒体渲染替换钩子以供接入动态媒体。

#### Scenario: Non-blocking metadata arrives after image display
- **WHEN** 图片链接已就绪而元信息接口仍在请求或异步读取中
- **THEN** 预览窗口 SHALL 先展示图像而不阻塞，待元信息返回且仍处于同一作品时再更新左上角收藏数与自定义徽章

#### Scenario: Toggle favorite from the badge
- **WHEN** 平台适配器提供收藏切换回调且用户点击左上角收藏/点赞徽章
- **THEN** 预览引擎 SHALL 在请求期间禁用该徽章，并在平台返回新状态后更新计数、已收藏状态与配色；失败时保留原状态

#### Scenario: Metadata hidden by user setting
- **WHEN** 用户在配置面板关闭显示收藏/点赞数并保存
- **THEN** 后续预览窗口左上角 SHALL NOT 渲染收藏数徽章，但不影响自定义徽章或图片预览本身

### Requirement: Gallery context shared with adapter callbacks
`PreviewAdapter.resolveGallery` MAY 返回平台上下文；预览引擎 SHALL 将同一上下文传给 `loadMeta`、`renderCustomMedia` 与下载回调，使适配器无需在回调之间另建按 `AbortSignal` 或 gallery id 索引的旁路缓存。

#### Scenario: Adapter reuses resolved details across callbacks
- **WHEN** 平台在解析画廊时得到作品详情 Promise 并将其放入 `context`
- **THEN** `loadMeta`、自定义媒体渲染与下载回调 SHALL 收到同一上下文，并可共享已解析的详情

### Requirement: Custom media can play within a pageable gallery
预览引擎 SHALL 向自定义媒体渲染器提供当前画廊页。平台为多图画廊启用自定义媒体翻页时，媒体就绪后的当前页 SHALL 继续提供页码显示、翻页和当前页原图下载。切换页或结束预览时，引擎 SHALL 清理离开的媒体并忽略其迟到的状态更新。

#### Scenario: Keep gallery navigation while custom media plays
- **WHEN** 启用了自定义媒体翻页的画廊进入一张需要自定义解码或播放的图片，用户随即翻到相邻页
- **THEN** 引擎 SHALL 在播放期间显示正确的页码并接受翻页操作。切页后，上一页的媒体 SHALL 停止，下载目标 SHALL 与新页对应

#### Scenario: Preserve standalone custom media controls
- **WHEN** 平台用自定义渲染器展示独立动图，例如 Pixiv Ugoira
- **THEN** 预览 SHALL 隐藏页码，并在平台提供原图时显示原图下载按钮

### Requirement: Shared native favorite button proxy-click and confirmation utility
底座 SHALL 在 `@previewer/core/infra/native-favorite` 提供可跨平台复用的原生收藏/点赞按钮解析与代理点击确认工具。解析阶段 SHALL 校验目标节点与归属容器仍在线连接、排除站点声明的嵌套/无关容器、要求候选原生按钮唯一且处于可点击可用态（非 `disabled` 且非 `aria-disabled="true"`），并依据站点提供的状态读取函数返回 `ready`（与操作前状态一致）、`conflict`（与操作前状态冲突）或 `null`（不可用/有歧义）。代理点击阶段 SHALL 支持前置登录态校验、通过 `@previewer/core/infra/network-interceptor` 监听目标接口响应并由站点校验回包与提取结果、结合 `MutationObserver` 检测按钮翻转与回滚，以及通过 `AbortSignal` 与超时上限安全终止并清理所有监听器与定时器。

#### Scenario: Resolve unique native button and detect state conflict
- **WHEN** 站点适配器调用通用解析函数且容器内存在唯一可用的原生收藏/点赞按钮
- **THEN** 当按钮当前状态与预期操作前状态一致时 SHALL 返回 `ready` 与该按钮；当状态不一致时 SHALL 返回 `conflict` 而不隐式忽略冲突；当节点脱离文档、按钮缺失、多于一个、被禁用或位于排除容器内时 SHALL 返回 `null`

#### Scenario: Confirm proxy click via intercepted response and DOM observation
- **WHEN** 适配器通过通用代理点击函数触发原生按钮，且站点接口返回确认成功的响应且按钮状态未回滚至操作前状态
- **THEN** 函数 SHALL 清理监听与定时器并返回站点回包校验函数提取的结果值

#### Scenario: Reject on error payload, rollback, timeout, or abort
- **WHEN** 代理点击后拦截到的响应包含错误或未确认、原生按钮未按预期响应或回滚至点击前状态、超过超时上限或 `AbortSignal` 被中止
- **THEN** 函数 SHALL 立即清理全部监听与定时器并以错误拒绝，不得将失败操作报告为成功

### Requirement: Responsive viewport breakpoints aligned with Tailwind CSS
底座与各平台在需要基于视口宽度进行离散分档布局时 SHALL 统一采用与 Tailwind CSS 一致的移动优先（`min-width`）视口断点体系：基础档 `< 640px`、`sm >= 640px`、`md >= 768px`、`lg >= 1024px`、`xl >= 1280px`、`2xl >= 1536px`，避免在不同模块中各自引入零散的自定义像素阈值。不需要离散分档的浮层与面板 MAY 继续使用基于 `min()` / `calc(100vw - margin)` 的连续流式约束。

#### Scenario: Reuse canonical Tailwind CSS viewport breakpoints
- **WHEN** 预览引擎或共用 UI 组件需要按不同视口宽度切换展示比例或布局形态
- **THEN** 对应断点阈值 SHALL 从 `640px`（`sm`）、`768px`（`md`）、`1024px`（`lg`）、`1280px`（`xl`）、`1536px`（`2xl`）中选取并按 `viewportWidth >= breakpoint` 语义匹配

#### Scenario: Keep fluid sizing for panels without discrete breakpoints
- **WHEN** 设置面板、下载面板或弹窗仅需防止超出窄屏视口
- **THEN** 组件 SHALL 继续使用连续的 `min()` / `calc()` 视口约束与边距钳制，无需强行套用离散断点

### Requirement: Fullscreen large-image preview and vertical long-image scrollable viewing
预览引擎 SHALL 提供全屏大图预览模式：用户点击右上角全屏按钮，或在按住 `Ctrl`/`Meta` 键或处于单手固定模式时按 `Shift` 键，即可切换至覆盖全视口、纯黑不透明背景（`#000`）的全屏视图并在进入时自动锁定；再次按 `Shift`、点击退出全屏按钮、按 `Escape` 或点击黑色留白背景可退出。针对静态图片，当同时满足 `naturalHeight / naturalWidth >= longImageAspectRatio` 且按可读宽度渲染后的高度超出当前可用视口高度时，引擎 SHALL 进入竖长图阅读模式，并在悬浮态、锁定态与全屏态共用定宽滚动容器模型（不放大超出 `100%` 原图宽度，也不影响 Ugoira 或 Live Photo 等自定义媒体）：
- **悬浮态（未锁定）**：预览框按 `min(原图宽, 可用侧栏宽)` 与可用高度顶部对齐展示图片最上方区域（`scrollTop = 0`），在底部叠加轻量渐隐遮罩提示下方仍有内容，并在左上角徽标区域显示本地化的「长图」标签（非长图时隐藏）。
- **锁定态（非全屏）**：保持与悬浮态一致的窗口尺寸且开启容器内纵向滚动（`overflow-y: auto; overscroll-behavior: contain;`），顶部操作栏固定在预览框顶部。
- **全屏态**：图片水平居中、顶部对齐按原比例自然展开并整屏纵向滚动，最大显示宽度按 Tailwind CSS 断点分档：`lg`（`>= 1024px`）取 `min(原图宽, 0.4 * 视口宽)`、`md`（`>= 768px`）取 `min(原图宽, 0.6 * 视口宽)`、`sm`（`>= 640px`）取 `min(原图宽, 0.8 * 视口宽)`、基础档（`< 640px`）取 `min(原图宽, 视口宽)`。
- **交互优先级**：竖长图处于锁定或全屏态时，鼠标滚轮与 `ArrowUp`/`ArrowDown`/`PageUp`/`PageDown`/`Home`/`End` SHALL 专责容器内纵向滚动并在顶部/底部边界停住，阻止宿主页面滚动或浏览器缩放且 SHALL NOT 自动翻页；`ArrowLeft`/`ArrowRight`、点击图片与点击右上角页码计数器 SHALL 继续执行多图翻页，并在切页、切换全屏或关闭预览时重置 `scrollTop = 0`。非长图 SHALL 保持原有等比缩放与滚轮/方向键翻页行为不变。
- **高级设置项**：`createPreviewSettings` SHALL 在折叠的 `advanced` 分区提供 `longImageAspectRatio` 数值配置（默认 `3.0`，最小值 `2.5`），修改保存后对当前已打开的预览即时生效。

#### Scenario: Clear top preview for vertical long image without affecting normal portraits
- **WHEN** 用户悬停在一张高宽比达到阈值且高度超出视口的竖长图上（如 `800x4000`），以及悬停在普通竖图（如 9:16、9:21）或 1:1 可完整放进视口的细长小图上
- **THEN** 竖长图 SHALL 按可读宽度顶部对齐展示、在左上角显示本地化的「长图」徽章并显示底部渐隐提示；普通竖图与未超出视口高度的小图 SHALL 保持原有整图等比缩放布局且不显示「长图」徽章

#### Scenario: Responsive fullscreen width follows Tailwind CSS breakpoints
- **WHEN** 竖长图进入全屏大图预览且视口宽度分别处于 `>= 1024px`（`lg`）、`768px–1023px`（`md`）、`640px–767px`（`sm`）与 `< 640px`
- **THEN** 图片显示宽度 SHALL 分别受限于 `min(原图宽, 0.4 * 视口宽)`、`min(原图宽, 0.6 * 视口宽)`、`min(原图宽, 0.8 * 视口宽)` 与 `min(原图宽, 视口宽)` 并水平居中展示，且 SHALL NOT 放大超过原图宽度

#### Scenario: Vertical scroll and gallery pagination coexist on long images
- **WHEN** 用户在锁定或全屏态下浏览多图画廊中的竖长图，先后使用滚轮、`ArrowDown`/`ArrowUp` 滚动至底部边界，再按 `ArrowRight` 切换至下一张非长图
- **THEN** 滚轮与上下键 SHALL 仅在长图内纵向滚动并在边界停住而不误翻页；`ArrowRight` SHALL 切换至下一页并重置 `scrollTop = 0`，进入非长图后滚轮 SHALL 恢复原有翻页行为

#### Scenario: Configure long-image aspect ratio in collapsed advanced settings
- **WHEN** 用户在配置面板展开「高级设置」并将 `longImageAspectRatio` 调整为 `2.5`（或尝试输入小于 `2.5` 的值）
- **THEN** 输入小于 `2.5` 时 SHALL 触发最小值校验错误并拒绝保存；保存合法值后预览引擎 SHALL 按新阈值重新判定长图并即时刷新布局
