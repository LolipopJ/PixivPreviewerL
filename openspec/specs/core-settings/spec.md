# core-settings Specification

## Purpose

提供可按平台按需组合的声明式配置架构、隔离草稿与跨标签合并引擎、右下角非模态 Shadow DOM 配置面板，以及可扩展的多语种本地化系统。

## Requirements

### Requirement: Composable schema-driven settings store
底座配置系统 SHALL 允许各功能模块导出独立的字段描述符与默认值片段，由各平台按实际接入的能力组合为完整 Schema 与可选跨字段校验规则；读写持久化配置时 SHALL 基于 Schema 校验并过滤内部元数据（如 `version`），缺省字段自动填充默认值，且所有配置修改保存后立即通知订阅者生效。

#### Scenario: Platform exposes only enabled capability settings
- **WHEN** 某平台仅接入预览、下载与收藏数显示而未接入高级缓存调度配置
- **THEN** 该平台的配置类型、存储校验与面板字段 SHALL 仅包含其组合接入的字段

#### Scenario: Reject invalid candidate before persisting
- **WHEN** 用户提交包含非法的负延时或超出范围的数字配置
- **THEN** 配置仓库 SHALL 拒绝持久化并定位对应字段错误，当前运行配置保持不变

### Requirement: Isolated draft session and cross-tab merge
打开配置面板创建的草稿会话 SHALL 与当前有效配置完全隔离；修改草稿、单项恢复默认、单项撤销修改及全部恢复默认在未保存前均 SHALL NOT 影响持久化存储或运行中功能；多标签页并发修改时，远端标签页的保存 SHALL 实时更新本地未修改字段而保留本地已编辑草稿，保存时与最新持久化状态合并。

#### Scenario: Remote save preserves local edited draft
- **WHEN** 标签页 A 正在编辑悬停延迟但尚未保存，标签页 B 保存了其他配置项
- **THEN** 标签页 A 的运行设置与未编辑字段草稿同步更新，悬停延迟草稿保留，随后 A 保存时不会覆盖 B 的修改

#### Scenario: Discard draft on close
- **WHEN** 用户修改了多个草稿字段后未保存直接关闭面板，随后重新打开
- **THEN** 面板 SHALL 重新从当前有效配置初始化，此前放弃的修改不再保留

### Requirement: Bottom-right non-modal Shadow DOM settings panel
底座 SHALL 提供固定在右下角、支持视口内滚动的 Shadow DOM 非模态配置面板，通过 Tampermonkey「设置」菜单单实例打开或聚焦已打开面板；面板 SHALL 按所属功能分组展示常用配置，且仅当平台注册了 `advanced` 分组字段时才渲染「高级设置」默认折叠区；面板操作区与每个字段均需支持键盘导航与 Escape 关闭。

#### Scenario: Hide advanced section when no advanced fields exist
- **WHEN** X 平台仅注册常用预览与元信息设置而无底层高级字段
- **THEN** 打开配置面板时 SHALL NOT 渲染「高级设置」折叠区块，保持界面简洁

#### Scenario: Expand hidden advanced section on validation error
- **WHEN** 平台包含高级字段且折叠区内的字段存在校验错误时用户点击保存
- **THEN** 面板 SHALL 自动展开「高级设置」并聚焦定位到第一个报错字段

### Requirement: Extensible multi-locale i18n
底座 SHALL 内置多语种解析（支持 `auto` 跟随页面语言或手动覆盖）与公共 UI 文案库，并允许各平台合并追加平台专属词条或覆写通用术语（例如将「收藏」分别映射为 X 的「喜欢」或微博的「点赞」）；当配置语言切换时 SHALL 支持无需刷新页面的动态文案更新。

#### Scenario: Platform overrides domain terminology
- **WHEN** X 平台将基础收藏术语覆写为「喜欢/爱心」，微博平台覆写为「点赞」
- **THEN** 底座渲染的配置标签、提示与面板按钮文案 SHALL 准确呈现对应平台的术语
