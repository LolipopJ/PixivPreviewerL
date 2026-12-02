# 图片预览油猴脚本

[English](README.md)

这些油猴脚本适用于 Chrome 107 及以上版本。

| 应用              | 功能                                                       | 文档                                                                        |
| ----------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------- |
| Pixiv Previewer L | 悬浮预览插画、漫画和动图，支持收藏排序、原图下载与本地标签 | [Pixiv 说明](apps/pixiv/README.zh.md) · [更新日志](apps/pixiv/CHANGELOG.md) |
| XPreviewer        | 原图画廊、爱心数展示、按需过滤已爱心推文和下载管理         | [X 说明](apps/x/README.zh.md) · [更新日志](apps/x/CHANGELOG.md)             |

## 工作区

`apps/pixiv` 和 `apps/x` 分别维护各自的源码、设置、元数据和发布文件。X 使用 `packages/core` 提供的 Shadow DOM 宿主、预览引擎、下载管理、设置、本地化和收藏过滤。

后续阶段将在 Pixiv 接入 Core，添加微博应用，并在预览窗口渲染推文正文标签。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm --filter pixiv-previewer-l verify:regression
```

运行 `pnpm build` 构建两个脚本。仅验证构建时，可运行 `pnpm --filter x-previewer run build --out-dir <临时目录>`。验证 Pixiv 时将包名换为 `pixiv-previewer-l`。

## 发布

从默认分支打开 **Actions → Release → Run workflow**，选择 `pixiv` 或 `x` 并输入下一个版本号。工作流会更新该应用的包版本和更新日志，构建并验证油猴脚本，再用 `pixiv-v1.10.3` 或 `x-v0.1.1` 形式的标签发布。Tampermonkey 更新地址指向各应用在 `apps/<app>/dist/` 中的文件。标签已推送但 GitHub Release 发布失败时，使用相同应用和版本重跑。

```sh
node scripts/release.mjs --app x --version 0.1.1 --dry-run
```

## Tampermonkey 实机验收

在 Chrome 的 Tampermonkey 中安装本地构建的脚本，然后在站点上检查以下场景。

- 在 X 首页时间线及用户 `/media` 页悬停多图推文，核对原图、翻页、Ctrl/Meta 保持窗口，以及长按固定预览且抬手不跳转。
- 开启爱心数后预览自己点过爱心的推文，核对实心爱心及数量。关闭设置并保存后，确认徽章消失。
- 在两个 X 标签页打开设置。一页保存配置时，确认另一页同步已保存的项目并保留本地未保存的编辑。
- 在 X 下载原图，确认持续有进度时超过 30 秒仍可下载，字节数停滞满 30 秒时进入超时状态，并可在另一标签页重试。
- 在 X `/media` 页点击「过滤已爱心」，滚动加载更多作品后再次点击。确认新加载的已爱心作品在第二次点击时隐藏，之前隐藏的作品继续隐藏。离开照片页后确认按钮消失。
- 直接打开 `pbs.twimg.com/media/…` 图片，检查预览和设置，确认下载和过滤按钮隐藏。
- 在 Pixiv 检查插画、漫画、动图预览、收藏排序、原图下载、隐藏已收藏、本地标签和设置面板。
