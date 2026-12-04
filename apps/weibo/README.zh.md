# WeiboPreviewer

[English](README.md) · [更新日志](CHANGELOG.md)

WeiboPreviewer 需要 Chrome 107 或更新版本，支持 `weibo.com` 桌面版的信息流页面和用户主页相册页。

### 页面范围

- 信息流页面按页面结构自动识别，而不是依赖路由清单：只要页面渲染微博条目（`article`、`[action-type='feed_list_item']` 或 `.vue-feed-item`），脚本就会启用预览和快捷按钮，因此覆盖首页、推荐、分组（如 `/mygroups?gid=...`）、用户主页信息流和微博详情页。
- 相册路由：带 `?tabtype=album` 的用户主页，包括 `/u/<uid>?tabtype=album`。
- 画廊项是 `.woo-picture-main` 内的 `img.woo-picture-img`、焦点裁切图 `img[class*="_focusImg_"]`、动图/Live 封面 `img[class*="_customPoster_"]` 或自动播放动图的 `video[poster]`；头像、播放覆盖层和没有静态图片的微博不会触发预览。
- 快捷按钮挂在原生回顶项上方：旧版结构位于 `woo-panel-main[node-type="scrollToTop"]` 内，当前界面则直接定位在当前 `_backTop_` 控件上方，不移动原生控件。按钮复用微博浮动栏的 `woo-box` 外壳和 `woo-font` 图标，与站点自带控件保持一致。
- 相册图片墙按显示顺序为每个图块提供一个 `mid`。脚本把图块限定在 `_album_` 网格内，按该顺序匹配，并按需读取一次微博详情以取得完整画廊、Live 动效和点赞状态。
- 媒体和点赞状态来自微博 JSON（`pic_ids`/`pic_infos`、Live 图的 `video` 和 `attitudes_status`）。

[安装 WeiboPreviewer](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/weibo/dist/weibo-previewer.user.js)

- 悬停微博配图即可从当前缩略图打开画廊。按住 Ctrl/Meta 或长按缩略图可操作预览窗口，这时可以在页面任意位置滚动鼠标，也可以用方向键或点击预览图片翻页。
- 首页信息流和相册页都不读取或记录上次页码，每次预览都从当前悬停的图片开始。
- Live 图作为画廊中的一页。动效就绪后，该页会静音循环播放，同时保留页码、翻页和当前页下载。动效缺失或无法播放时，预览会继续显示静态照片。
- 预览窗口的下载按钮会保存当前显示页的静态原图，Live 图播放期间也可以点击。原生浮动栏中的下载按钮可打开跨标签下载管理，查看进度或取消下载；列表会在每条记录前显示缩略图，悬浮缩略图即可预览大图，GIF 使用静态封面帧作为缩略图。
- 两类页面都在原生「回到顶部」上方直接显示「下载管理」按钮。
- 在 Tampermonkey 菜单打开「设置」可调整显示选项、语言和预览时长。页面数据提供点赞信息时，预览会显示微博的点赞数和本人点赞状态。

## 开发

在仓库根目录运行 `pnpm --filter weibo-previewer test` 检查媒体和会话索引，或运行 `pnpm --filter weibo-previewer run build` 生成脚本。使用 `--out-dir <临时目录>` 可在不写入 `apps/weibo/dist/` 的情况下检查构建。参见 [发布流程](../../README.zh.md#发布) 和 [Tampermonkey 实机验收清单](../../README.zh.md#tampermonkey-实机验收)。
