# 图片预览油猴脚本

[English](README.md)

这些脚本需要 Chrome 107 或更新版本。

| 应用                                                           | 功能                                                       | 文档                                                                     |
| -------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Pixiv Previewer](https://greasyfork.org/zh-CN/scripts/533844) | 悬浮预览插画、漫画和动图，支持收藏排序、原图下载与本地标签 | [介绍](apps/pixiv/README.zh.md) · [更新日志](apps/pixiv/CHANGELOG.zh.md) |
| [X Previewer](https://greasyfork.org/zh-CN/scripts/608992)     | 原图画廊、爱心数展示、按需过滤已爱心推文和下载管理         | [介绍](apps/x/README.zh.md) · [更新日志](apps/x/CHANGELOG.zh.md)         |
| [Weibo Previewer](https://greasyfork.org/zh-CN/scripts/608994) | 微博原图与 Live 图预览、当前页下载和原生浮动快捷按钮       | [介绍](apps/weibo/README.zh.md) · [更新日志](apps/weibo/CHANGELOG.zh.md) |

## 工作区

`apps/pixiv`、`apps/x` 和 `apps/weibo` 分别维护各自的源码、设置、元数据和发布文件。`packages/core`（[更新日志](packages/core/CHANGELOG.zh.md)）提供三个应用共用的 Shadow DOM 宿主与浮动 Dock、悬浮预览引擎、下载管理、配置与面板、多语言本地化、按需隐藏已收藏及网络拦截等基础能力。

请使用 Node.js 24 和 pnpm 12 进行工作区开发。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm --filter pixiv-previewer-l verify:regression
```

安装依赖时会设置 Husky 的 pre-commit 钩子。提交时，lint-staged 会对暂存的 JavaScript 和 TypeScript 文件运行 ESLint 自动修复，并格式化 Prettier 支持的暂存文件。

运行 `pnpm build` 构建全部脚本。仅验证构建时，可运行 `pnpm --filter x-previewer run build --no-clean --out-dir <临时目录>`。验证 Pixiv 和微博时分别将包名换为 `pixiv-previewer-l` 和 `weibo-previewer`。

## 发布

从默认分支打开 **Actions → Release → Run workflow**。工作流会更新根目录的 `package.json` 以及有变动的更新日志（`packages/core` 和 `apps/*`），构建并验证全部油猴脚本，然后在同一个 GitHub Release 中上传所有脚本。工作流会同步更新中英文更新日志（`CHANGELOG.md` 与 `CHANGELOG.zh.md`）；当 `@previewer/core` 有更新时，其更新日志会放在 GitHub Release 顶部，没有独立更新日志的应用会标注对应标识，中文更新日志会附在 Release 下方。Tampermonkey 更新地址指向各应用在 `apps/<app>/dist/` 中的文件。

版本采用上海时区的 `YYYY.MDD.N`。月份与两位日期合为一个数字，例如 1 月 5 日为 `105`。`N` 每天从 0 开始。以 2026 年 12 月 4 日为例，首次发布为 `v2026.1204.0`，第二次为 `v2026.1204.1`。若标签已推送但发布失败，重跑同一次工作流即可继续发布该版本。

```sh
node scripts/release.mjs --dry-run
```
