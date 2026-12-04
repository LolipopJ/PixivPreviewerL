# 图片预览油猴脚本

[English](README.md)

这些脚本需要 Chrome 107 或更新版本。

| 应用                                                           | 功能                                                       | 文档                                                                  |
| -------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------- |
| [Pixiv Previewer](https://greasyfork.org/zh-CN/scripts/533844) | 悬浮预览插画、漫画和动图，支持收藏排序、原图下载与本地标签 | [介绍](apps/pixiv/README.zh.md) · [更新日志](apps/pixiv/CHANGELOG.md) |
| [X Previewer](https://greasyfork.org/zh-CN/scripts/608992)     | 原图画廊、爱心数展示、按需过滤已爱心推文和下载管理         | [介绍](apps/x/README.zh.md) · [更新日志](apps/x/CHANGELOG.md)         |
| [Weibo Previewer](https://greasyfork.org/zh-CN/scripts/608994) | 微博原图与 Live 图预览、当前页下载和原生浮动快捷按钮       | [介绍](apps/weibo/README.zh.md) · [更新日志](apps/weibo/CHANGELOG.md) |

## 工作区

`apps/pixiv`、`apps/x` 和 `apps/weibo` 分别维护各自的源码、设置、元数据和发布文件。`packages/core` 提供三个应用共用的 Shadow DOM 宿主与浮动 Dock、悬浮预览引擎、下载管理、配置与面板、多语言本地化、按需隐藏已收藏及网络拦截等基础能力。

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

从默认分支打开 **Actions → Release → Run workflow**，选择 `pixiv`、`x` 或 `weibo` 并输入下一个版本号。工作流会更新该应用的包版本和更新日志，构建并验证油猴脚本，再用 `pixiv-v1.10.3`、`x-v0.1.1` 或 `weibo-v0.1.1` 形式的标签发布。Tampermonkey 更新地址指向各应用在 `apps/<app>/dist/` 中的文件。标签已推送但 GitHub Release 发布失败时，使用相同应用和版本重跑。

```sh
node scripts/release.mjs --app weibo --version 0.1.1 --dry-run
```
