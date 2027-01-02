<div align="center">
  <a href="https://greasyfork.org/zh-CN/scripts/608992">
    <img src="https://img.shields.io/badge/tampermonkey-%2300485B.svg?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Tampermonkey">
  </a>
  <a href="https://github.com/LolipopJ/PixivPreviewerL">
    <img src="https://img.shields.io/github/stars/LolipopJ/PixivPreviewerL" alt="Github">
  </a>
</div>

---

Pixiv Previewer ([GitHub](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/pixiv/README.zh.md) · [Tampermonkey](https://greasyfork.org/zh-CN/scripts/533844)) | **X Previewer** | Weibo Previewer ([GitHub](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/weibo/README.zh.md) · [Tampermonkey](https://greasyfork.org/zh-CN/scripts/608994))

# XPreviewer

[English](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/x/README.md) | **中文**

XPreviewer 为 X（Twitter）网页添加图片悬浮预览：打开推文原图画廊，点赞、过滤已爱心推文，并跨标签页管理下载。

## 功能

- **原图画廊。** 悬停推文图片或 GIF（含嵌入/引用他人媒体的 GIF 及图文混排推文）即可打开该推文的原图画廊，并从当前悬浮的媒体开始；普通视频不触发预览。
- **单手模式。** 按住 `Ctrl`/`Command` 或长按鼠标左键保持预览窗口显示。这时可以在页面任意位置滚动滚轮翻页，也可以使用方向键或点击预览图片翻页；按 `Esc` 或点击预览窗口外部退出。
- **纯净看图模式。** 预览期间按住 `Alt`（macOS 为 `Option`）隐藏顶部栏等覆盖元素，只显示图片本身；预览快捷键仍正常生效。
- **竖长图预览。** 遇到高宽比达到阈值（默认 `3.0`）且高度超出视口的竖长图时，悬浮预览会按清晰可读的宽度从顶部展示并附底部渐隐提示；进入单手模式或全屏模式后，可用滚轮或 `↑`/`↓` 键纵向滚动浏览全图（到边界停住不误翻页），使用 `←`/`→` 键或点击图片切换画廊页。
- **加载失败重试。** 画廊翻页加载失败时会保留上一张图片，并显示重试按钮。
- **点赞。** 预览窗口显示推文当前的爱心数与本人点赞状态，点击爱心数即可点赞或取消点赞；当页面存在归属明确且状态一致的推文原生爱心按钮时，会优先代理点击原生按钮以同步页面红心与计数，在 `/media` 网格或引用推文等场景下自动回退至直调接口。
- **记忆页码。** 在个人主页的 `/media` 页，预览会按推文记住上次查看的页码；其他页面从当前悬浮的图片开始。
- **过滤已爱心。** 在个人主页的 `/media` 页点击「过滤已爱心」隐藏当前已加载的爱心推文，滚动加载更多后再次点击即可继续过滤。
- **跨标签页下载。** 预览窗口的下载按钮保存当前选中的原图，加载期间也可以点击。GIF 默认通过 WebCodecs 在后台 Worker 中转码为动态 `.gif` 下载，也可在设置中的「GIF 下载格式」切换为直接保存原始 `.mp4` 文件。右下角工具栏的「下载管理」按钮打开下载记录，可查看进度、取消或重试；列表为每条记录显示静态缩略图，悬浮缩略图即可预览大图。重新打开页面后也可重试 GIF 转码，重试沿用原下载格式。包括「全部重试」在内，下载最多同时进行五条。
- **原图地址。** 响应为空或无效时会尝试下一种可用格式。保存失败后重试会优先使用上次下载成功的地址，其余地址各尝试一次。
- **回到顶部。** 宽屏时工具栏位于 X 自带右下角浮动按钮（Grok、聊天、私信）上方 12 像素，并沿用它们的尺寸、圆角、配色与阴影；没有这些按钮时保持 Pixiv 风格的 48 像素圆形按钮，固定在右下角（右侧 28 像素、底部偏移 48 像素）。回到顶部按钮保持可见，页面向下滚动 400 像素后才可用。
- **设置。** 在 Tampermonkey 菜单打开「设置」，可调整预览开关、悬停延迟、长按时长、翻页加载进度条延迟、下载提示时长、爱心数显示、爱心徽章颜色层级、语言，以及「高级设置」中的长图高宽比阈值（最低 `2.5`）。界面默认跟随页面语言，支持 English、简体中文、繁體中文、日本語、한국어、Русский、Deutsch 和 Français。

## 兼容性

Chrome 107 或更新版本。支持 X、Twitter、移动版 Twitter 和 `pbs.twimg.com/media/` 图片直链。

## 安装

在 Greasy Fork 安装 [XPreviewer](https://greasyfork.org/zh-CN/scripts/608992)，或直接在 Tampermonkey 中导入已打包的脚本 [`dist/x-previewer.user.js`](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/x/dist/x-previewer.user.js)。

## 限制

- 预览仅针对推文中的图片和 GIF，暂不支持普通视频内容。无法确定所属推文的内嵌 GIF 会跳过预览。
- `pbs.twimg.com/media/` 图片直链页面只提供预览；点赞、过滤、下载和回到顶部仅在 X 站内可用。

## 开发

在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm --filter x-previewer typecheck
pnpm --filter x-previewer lint
pnpm --filter x-previewer test
pnpm --filter x-previewer run build
```

在本目录编辑 [X 源码](src/) 和 [油猴脚本元数据](tsdown.config.ts)。构建结果为 [X 油猴脚本](dist/x-previewer.user.js)。参见 [更新日志](CHANGELOG.zh.md) 和 [工作区发布说明](../../README.zh.md#发布)。
