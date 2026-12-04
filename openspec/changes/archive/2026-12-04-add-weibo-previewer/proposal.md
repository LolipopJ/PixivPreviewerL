# Proposal

## Why

Pixiv 与 X 已共用 `packages/core` 的预览、下载和设置能力。阶段 3 将这套能力接入桌面微博，让用户可以在信息流页面和个人相册直接预览原图与 Live 图，并从微博原生浮动栏访问脚本功能。

## What Changes

- 新增 `apps/weibo`，提供依赖本地 `@previewer/core` 的独立 Tampermonkey 用户脚本及按应用发布配置。
- 信息流页面和用户相册的预览每次从悬停的缩略图打开。多图画廊保留当次预览的页码显示和翻页，两类页面都关闭上次页码的读取与记录。
- 在普通图片和 Live 图混排的画廊中播放当前页 Live 图。动效就绪前和无法播放时显示同页封面。原图下载始终对应当前页静态图片。
- 在微博原生 `woo-panel-main` 中，于原生「回到顶部」上方插入下载按钮，并复用微博浮动项的 `woo-box` 外壳与 `woo-font` 图标融入原生控件。设置通过 Tampermonkey 菜单打开。
- 复用 Core 的下载管理和设置能力，并通过 Core 的按需预览接口展示微博点赞信息。

## Capabilities

### New Capabilities

- `weibo-previewer` 覆盖桌面微博信息流页面与用户相册的预览、Live 图、原图下载和原生浮动按钮。

### Modified Capabilities

- `core-preview` 支持站点内联挂载共用按钮，并允许多图画廊在自定义媒体页继续翻页。
- `monorepo-workspace` 将 `apps/weibo` 纳入独立构建、版本管理和按应用发布的工作区。

## Impact

- `apps/weibo` 负责页面识别、媒体和点赞状态解析、微博浮动栏、脚本设置及媒体请求策略。
- `packages/core` 的改动集中在按钮挂载和当前页自定义媒体生命周期，微博页面选择器和媒体解析留在微博适配层。
- 根级发布脚本与工作流增加 `weibo` 输入。根和微博的中英文说明、微博独立版本及变更日志随实现更新。
