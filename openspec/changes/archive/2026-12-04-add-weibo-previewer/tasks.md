# Tasks

## 1. 桌面网页与静图预览

- [x] 1.1 在桌面微博的首页信息流与用户相册核对实际路由、普通图片和 Live 图的媒体关系，以及 `woo-panel-main` 中回顶项的结构。记录能区分两类页面、画廊项与回顶锚点的依据，后续用同一组场景验收。
- [x] 1.2 建立 `apps/weibo` 工作区包、锁文件条目、tsdown 元数据和 `document-start` 入口。以 `pnpm --filter weibo-previewer run build --out-dir <temporary-directory>` 验证单文件 CJS 产物及 `chrome107` 目标。
- [x] 1.3 接通页面图片识别、被动响应索引、画廊映射与 Core 静图预览。分别在首页和相册验证悬停第 N 张、翻页、关闭、再从悬停图片打开，确认当次页码和翻页可用。补齐微博中英文 README 中的页面范围和页码行为。

## 2. Live 图

- [x] 2.1 让 Core 将当前页交给自定义媒体渲染器，并让选择保留多图翻页的画廊在动效播放时继续显示页码和下载入口。在现有预览测试中验证页间切换、过期回调清理、封面回退和 Pixiv 独立动图行为。
- [x] 2.2 在微博适配层接入当前页的 Live 动效和静态封面。用首页和相册样本验证单张 Live、静图与 Live 混排、静音播放、动效不可用时显示该页封面，以及翻页和关闭时停止播放。将 Live 预览及静态原图下载规则写入微博中英文 README。

## 3. 原生浮动栏

- [x] 3.1 在 Core 增加可选的内联 Dock 挂载点，使实际按钮保持点击、焦点、隐藏和下载忙碌状态。通过现有 Core 宿主与相关按钮检查验证默认固定栏及内联挂载方式。
- [x] 3.2 将下载按钮放在微博 `woo-panel-main` 的回顶项上方，并用微博浮动项的 `woo-box-flex` 外壳和 `woo-font` 下载图标呈现。验证首页和相册的「下载管理 → 回到顶部」，检查回顶行为、键盘访问，以及 SPA 往返和组件替换后都只挂一组。将按钮行为写入微博中英文 README。

## 4. 下载、设置与独立版本

- [x] 4.1 接入当前页静态原图下载、记录跳转与微博请求选项。验证普通图与 Live 图封面下载的文件对应当前页，并在下载管理中显示进度和结果。
- [x] 4.2 接入 Tampermonkey 设置菜单、独立设置存储和微博国际化术语。验证随页面语言切换的设置文案、点赞状态展示及保存后配置生效，更新微博中英文 README 的操作说明。
- [x] 4.3 在 `scripts/release.mjs` 和发布工作流登记 `weibo`。增加微博 `CHANGELOG.md` 的 `Unreleased` 记录并更新根中英文 README 的平台、构建、发布和 Tampermonkey 验收入口。以 `node scripts/release.mjs --app weibo --version <next-version> --dry-run` 验证应用版本、产物路径和标签指向微博。

## 5. 跨平台验收

- [x] 5.1 运行 `pnpm install --frozen-lockfile`、`pnpm typecheck`、`pnpm lint`、`pnpm format:check`、`pnpm test` 和 `pnpm --filter pixiv-previewer-l verify:regression`。将三个应用分别构建到临时目录，检查各自产出单个用户脚本。
- [x] 5.2 在 Chrome 和 Tampermonkey 中验收微博两类页面的预览、Live 图、原生按钮样式与顺序、站内导航和下载。同时验证 Pixiv 的 Ugoira、页码记忆与按钮顺序，以及 X 的照片页记忆、浮动栏回顶与下载缩略图预览。记录各项实机结果和未覆盖的场景。
