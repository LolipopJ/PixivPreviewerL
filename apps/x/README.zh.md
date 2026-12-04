# XPreviewer

[English](README.md) · [更新日志](CHANGELOG.md)

XPreviewer 需要 Chrome 107 更新版本，支持 X、Twitter、移动版 Twitter 和 `pbs.twimg.com/media/` 图片直链。

[安装 XPreviewer](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/x/dist/x-previewer.user.js)

- 悬停推文图片即可查看原图画廊。按住 Ctrl/Meta 或长按缩略图可操作预览窗口。这时可以在页面任意位置滚动鼠标，也可以用方向键或点击预览图片翻页。
- 画廊翻页加载失败时会保留上一张图片，并显示重试按钮。
- 在个人主页的 `/media` 页，预览窗口会按推文记住上次查看的页码；其他页面以当前悬停的图片页码为准。
- 预览窗口可以显示当前爱心数及自己的爱心状态，点击爱心数即可点赞或取消点赞。在 Tampermonkey 菜单打开「设置」可调整显示选项、语言和预览时长。
- 预览窗口的下载按钮会保存当前选中的原图，加载期间也可以点击。右下角的下载按钮可打开跨标签下载管理，查看进度或取消下载；列表会为每条图片记录显示缩略图，悬浮缩略图即可预览大图。包括「重试失败项」在内，下载最多同时进行五条。
- 在个人主页的 `/media` 页点击「过滤已爱心」即可隐藏当前已加载的爱心作品。滚动加载更多作品后可以再次点击。
- 右下角悬浮按钮与 Pixiv 保持相同的按钮尺寸和右侧对齐（底部偏移 48 像素），页面向下滚动前回到顶部按钮保持置灰。

## 开发

在仓库根目录运行 `pnpm --filter x-previewer test` 检查画廊和时间线解析，或运行 `pnpm --filter x-previewer run build` 生成脚本。参见 [发布流程](../../README.zh.md#发布) 和 [Tampermonkey 实机验收清单](../../README.zh.md#tampermonkey-实机验收)。
