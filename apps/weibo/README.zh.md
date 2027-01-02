<div align="center">
  <a href="https://greasyfork.org/zh-CN/scripts/608994">
    <img src="https://img.shields.io/badge/tampermonkey-%2300485B.svg?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Tampermonkey">
  </a>
  <a href="https://github.com/LolipopJ/PixivPreviewerL">
    <img src="https://img.shields.io/github/stars/LolipopJ/PixivPreviewerL" alt="Github">
  </a>
</div>

---

Pixiv Previewer ([GitHub](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/pixiv/README.zh.md) · [Tampermonkey](https://greasyfork.org/zh-CN/scripts/533844)) | X Previewer ([GitHub](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/x/README.zh.md) · [Tampermonkey](https://greasyfork.org/zh-CN/scripts/608992)) | **Weibo Previewer**

# WeiboPreviewer

[English](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/weibo/README.md) | **中文**

WeiboPreviewer 为微博桌面版添加图片悬浮预览：打开微博原图画廊、播放 Live 图，并通过跨标签页下载管理保存当前页原图。

## 页面范围

- 信息流页面按页面结构自动识别，而不依赖路由清单：只要页面渲染微博条目（`article`、`[action-type='feed_list_item']` 或 `.vue-feed-item`），脚本就会启用预览和快捷按钮，因此覆盖首页、推荐、分组（如 `/mygroups?gid=...`）、用户主页信息流、微博详情页以及微博搜索页（`s.weibo.com`）。
- 相册页：带 `?tabtype=album` 的用户主页，包括 `/u/<uid>?tabtype=album`。
- 画廊项包括 `.woo-picture-main` 内的 `img.woo-picture-img`、焦点裁切图 `img[class*="_focusImg_"]`、动图封面 `img[class*="_customPoster_"]`、自动播放动图的 `video[poster]`，以及微博搜索页（`s.weibo.com`）`.media-piclist li` 内的 `.media-piclist img`；头像、播放覆盖层和独立视频不会触发预览。
- 相册图片墙按显示顺序为每个图块匹配一个 `mid`，并按需读取一次微博详情以取得完整画廊、Live 动效和点赞状态。
- 媒体与点赞状态来自微博 JSON（`pic_ids`/`pic_infos`、Live 图的 `video` 和 `attitudes_status`）。
- 评论配图在所在评论内预览：页码只包含这条评论的图片，并且不显示点赞等信息，仅保留页码（多图时）和下载原图按钮。

## 功能

- **原图画廊。** 悬停微博配图即可从当前缩略图打开画廊。首页信息流和相册页不读取或记录上次页码，每次预览都从悬浮的图片开始。
- **单手模式。** 按住 `Ctrl`/`Command` 或长按鼠标左键保持预览窗口显示。这时可以在页面任意位置滚动滚轮翻页，也可以使用方向键或点击预览图片翻页；按 `Esc` 或点击预览窗口外部退出。
- **纯净看图模式。** 预览期间按住 `Alt`（macOS 为 `Option`）隐藏顶部栏等覆盖元素，只显示图片本身；预览快捷键仍正常生效。
- **竖长图预览。** 遇到高宽比达到阈值（默认 `3.0`）且高度超出视口的竖长图时，悬浮预览会按清晰可读的宽度从顶部展示并附底部渐隐提示；进入单手模式或全屏模式后，可用滚轮或 `↑`/`↓` 键纵向滚动浏览全图（到边界停住不误翻页），使用 `←`/`→` 键或点击图片切换画廊页。
- **Live 图。** Live 图作为画廊中的一页。动效就绪后，该页会静音循环播放，同时保留页码、翻页和当前页下载；动效缺失或无法播放时，预览会继续显示静态照片。
- **点赞。** 页面数据提供点赞信息时，预览会显示微博的点赞数和本人点赞状态；点击点赞徽章可直接对原始微博点赞或取消点赞（信息流与详情页存在唯一归属的原生点赞按钮时会优先代理点击以同步页面按钮状态，转发隔离、相册网格或无原生按钮时自动回退直调点赞接口）。
- **跨标签页下载。** 预览窗口的下载按钮保存当前显示页的静态原图，Live 图播放期间也可以点击。原生浮动栏中的「下载管理」按钮打开下载记录，可查看进度、取消或重试；列表为每条记录显示缩略图，悬浮缩略图即可预览大图，GIF 使用静态封面帧作为缩略图。
- **原生快捷按钮。** 「下载管理」按钮直接位于原生「回到顶部」上方，复用微博浮动栏的 `woo-box` 外壳和 `woo-font` 图标，与站点自带控件保持一致。
- **设置。** 在 Tampermonkey 菜单打开「设置」，可调整预览开关、悬停延迟、长按时长、翻页加载进度条延迟、下载提示时长、点赞数显示、点赞徽章颜色层级、语言，以及「高级设置」中的长图高宽比阈值（最低 `2.5`）。界面默认跟随页面语言，支持 English、简体中文、繁體中文、日本語、한국어、Русский、Deutsch 和 Français。

## 兼容性

Chrome 107 或更新版本。支持桌面版 `weibo.com` 与微博搜索页 `s.weibo.com`。

## 安装

在 Greasy Fork 安装 [WeiboPreviewer](https://greasyfork.org/zh-CN/scripts/608994)，或直接在 Tampermonkey 中导入已打包的脚本 [`dist/weibo-previewer.user.js`](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/weibo/dist/weibo-previewer.user.js)。

## 限制

- 不支持移动版 `m.weibo.cn`。
- 预览仅针对微博图片与 Live 图，独立视频不提供预览。

## 开发

在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm --filter weibo-previewer typecheck
pnpm --filter weibo-previewer lint
pnpm --filter weibo-previewer test
pnpm --filter weibo-previewer run build
```

在本目录编辑 [微博源码](src/) 和 [油猴脚本元数据](tsdown.config.ts)。构建结果为 [微博油猴脚本](dist/weibo-previewer.user.js)。使用 `--out-dir <临时目录>` 可在不写入 `dist/` 的情况下检查构建。参见 [更新日志](CHANGELOG.zh.md) 和 [工作区发布说明](../../README.zh.md#发布)。
