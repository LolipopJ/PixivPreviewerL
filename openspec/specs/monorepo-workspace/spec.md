# monorepo-workspace Specification

## Purpose

定义 pnpm workspace Monorepo 的仓库布局、共享日历版本与统一发布流程，以及共享底座与用户脚本应用之间的类型和工具链隔离约定。

## Requirements

### Requirement: pnpm workspace layout
仓库 SHALL 使用 pnpm workspace 组织内部通用底座包与多平台用户脚本应用，将通用底座置于 `packages/core`（内部源码包），将各平台脚本置于 `apps/*`，包括 `apps/pixiv`、`apps/x` 和 `apps/weibo`。后续平台 SHALL 使用相同的目录结构与本地底座依赖。

#### Scenario: Resolve internal core package locally
- **WHEN** 在仓库根目录执行依赖安装或跨包检查
- **THEN** 各平台应用 SHALL 直接解析并打包本地 `packages/core` 源码，无需先向外部包仓库发布底座包

#### Scenario: Relocate Pixiv app without behavior regression
- **WHEN** 完成 Phase 1 仓库改造并检查 Pixiv 应用目录
- **THEN** 原 Pixiv 源码与产物 SHALL 位于 `apps/pixiv/` 下，且原有功能行为、类型检查与回归脚本保持通过

#### Scenario: Build and release Weibo with the workspace
- **WHEN** 通过工作区构建 Weibo，或通过统一发布工作流准备版本
- **THEN** 构建 SHALL 产出单个面向 Chrome 107 及更新版本的微博用户脚本。发布流程 SHALL 使用工作区共享版本、微博的变更日志与产物，并随全部用户脚本一起发布

### Requirement: Shared version and unified release workflow
工作区 SHALL 在根 `package.json` 中维护共享的日历版本 `YYYY.MDD.N`（Asia/Shanghai）；各平台应用 SHALL 维护自己的 `CHANGELOG.md` 与 `apps/<app>/dist/<name>.user.js` 产物，并移除根目录旧的单包构建与 `dist/` 路径；发布脚本与工作流 SHALL 一次更新根版本与全部应用变更日志、构建并验证全部用户脚本，使用单一的 `v<version>` 标签发布，并让每个应用的更新地址指向其自己的产物。

#### Scenario: Release all userscripts together
- **WHEN** 从默认分支触发发布工作流
- **THEN** 更新根 `package.json` 和全部应用的 `CHANGELOG.md`，重新构建并验证全部 `apps/<app>/dist/` 产物，并在同一个 GitHub Release 中以 `v<version>` 标签发布，不保留按应用独立的版本号或 `<app>-v<version>` 标签

#### Scenario: Legacy root build path removed
- **WHEN** 执行仓库构建或检查产物路径
- **THEN** 根目录 SHALL 不再产出或保留重复的用户脚本 `dist/` 副本，脚本更新地址 SHALL 直接指向对应应用的发行文件路径

### Requirement: Strict type and lint isolation
通用底座 `packages/core` 与零依赖平台应用（如 `apps/x`）的 TypeScript 及 ESLint 环境 SHALL 保持完全隔离，不得引入或暴露 jQuery 全局类型；仍保留 jQuery 的应用（如阶段 1 的 `apps/pixiv`）SHALL 仅在其自身包配置中声明相关类型与全局声明。

#### Scenario: Disallow jQuery leakage in core and new apps
- **WHEN** 在 `packages/core` 或 `apps/x` 中误用 `$` 或 jQuery 类型并执行全仓类型检查与代码检查
- **THEN** 检查 SHALL 失败并阻止合并，同时保持 `apps/pixiv` 自身包内的检查正常通过
