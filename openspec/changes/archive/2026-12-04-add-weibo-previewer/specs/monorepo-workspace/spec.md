# Spec Delta

## MODIFIED Requirements

### Requirement: pnpm workspace layout

仓库 SHALL 使用 pnpm workspace 组织内部通用底座包与多平台用户脚本应用，将通用底座置于 `packages/core`（内部源码包），将各平台脚本置于 `apps/*`，包括 `apps/pixiv`、`apps/x` 和 `apps/weibo`。后续平台 SHALL 使用相同的目录结构与本地底座依赖。

#### Scenario: Resolve internal core package locally

- **WHEN** 在仓库根目录执行依赖安装或跨包检查
- **THEN** 各平台应用 SHALL 直接解析并打包本地 `packages/core` 源码，无需先向外部包仓库发布底座包。

#### Scenario: Relocate Pixiv app without behavior regression

- **WHEN** 完成 Phase 1 仓库改造并检查 Pixiv 应用目录
- **THEN** 原 Pixiv 源码与产物 SHALL 位于 `apps/pixiv/` 下，且原有功能行为、类型检查与回归脚本保持通过。

#### Scenario: Build and release Weibo as a separate application

- **WHEN** 通过工作区单独构建 Weibo，或通过发布工作流以 `weibo` 为目标准备版本
- **THEN** 构建 SHALL 产出单个面向 Chrome 107 及更新版本的微博用户脚本。发布流程 SHALL 使用微博应用的版本、变更日志、产物和 `weibo-v<version>` 标签。
