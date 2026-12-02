# Spec Delta

## MODIFIED Requirements

### Requirement: Bottom-right functional panel

配置面板 SHALL 通过 `@previewer/core/settings` 在 Shadow DOM 中固定显示在页面右下角，并在视口内滚动访问所有字段和底部操作。常用设置 SHALL 按“常规”（语言）、“作品预览”（含作品下载）、“作品排序”、“本地标签”分组；界面文案 SHALL 随站点或所选语言通过 `@previewer/core/i18n` 本地化呈现，字段 SHALL 显示清楚的单位和作用范围。

#### Scenario: Inspect functional settings

- **WHEN** 用户打开面板
- **THEN** 用户 SHALL 能在对应功能分组中找到语言、预览及作品下载行为、排序及排序过滤、本地标签配置，并始终能访问保存、关闭和全部恢复默认操作

### Requirement: Restore one setting

每个用户配置字段 SHALL 提供单独恢复默认值及撤销当前修改的操作（当字段已等于默认值或未偏离当前基线时可对应隐藏或禁用）。操作 SHALL 只修改该字段的草稿，不改变其他草稿字段，且仍需保存后才生效。

#### Scenario: Restore one numeric field

- **WHEN** 用户在多个字段已修改的情况下恢复“悬停延迟”的默认值
- **THEN** 该字段草稿 SHALL 变为 300 ms，其他草稿修改 SHALL 保持，运行中的设置 SHALL 尚未改变

### Requirement: Validate the complete draft

保存前系统 SHALL 校验常用和高级字段的完整候选配置。无效值或字段间关系冲突 SHALL 阻止整个保存，并定位到有本地化说明的对应字段；不得仅保存有效的部分字段。

#### Scenario: Invalid hidden advanced field

- **WHEN** 高级设置中的进度持久化间隔大于进度停滞超时，用户折叠高级设置后点击保存
- **THEN** 系统 SHALL 拒绝保存，展开高级设置并定位错误，且有效配置 SHALL 保持不变

#### Scenario: Zero bookmark threshold is valid

- **WHEN** 用户将最低收藏数设为 0 并保存，其余字段有效
- **THEN** 系统 SHALL 保存 0，不得将其替换为默认的 500

### Requirement: Save and report its outcome

有效草稿 SHALL 通过 `@previewer/core/settings` 锁协调写入完成保存，然后通知当前页面应用新配置。成功后面板 SHALL 保持打开，草稿与有效配置对齐并提示保存成功；写入失败 SHALL 保留草稿，显示失败信息且不提示成功。

#### Scenario: Successful save without navigation

- **WHEN** 用户保存有效配置
- **THEN** 系统 SHALL 持久化并应用新配置，保持当前页面地址、滚动位置及面板，不触发页面刷新

#### Scenario: Storage write fails

- **WHEN** 持久化配置写入失败
- **THEN** 系统 SHALL 保留可编辑草稿和此前有效配置，显示本地化错误提示，允许用户再次保存

### Requirement: Accessible configuration controls

字段 SHALL 具有可识别的本地化标签与说明，分组与展开操作 SHALL 可在 Shadow DOM 内通过键盘访问。焦点位于面板内时，用户 SHALL 能通过关闭按钮或 Escape 关闭面板；面板外的页面交互 SHALL 保持可用。

#### Scenario: Keyboard editing and closing

- **WHEN** 用户仅使用键盘展开高级设置、编辑字段并按 Escape
- **THEN** 操作 SHALL 可完成，面板 SHALL 关闭并放弃未保存修改，焦点 SHALL 返回可用的页面位置
