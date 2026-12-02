# Spec Delta

## MODIFIED Requirements

### Requirement: Preview and artwork download settings

作品预览 SHALL 提供整个预览功能总开关（默认开启）、动图预览（开启）、显示收藏数（开启）、悬停延迟（300 ms）、新标签页打开作品（开启）、长按固定预览时间（300 ms）、翻页加载遮罩延迟（120 ms）和下载成功提示时长（3 秒）。动图预览与显示收藏数 SHALL 受总开关约束。

#### Scenario: Enable preview after starting disabled

- **WHEN** 页面加载时预览关闭，用户随后保存开启预览
- **THEN** 下一次悬停 SHALL 能触发预览，无需刷新或重新导航

#### Scenario: Disable an active preview

- **WHEN** 正在显示预览或等待悬停计时，用户保存关闭预览
- **THEN** 系统 SHALL 关闭预览并取消待触发计时，且不得中断已经发起的作品原图下载

#### Scenario: Apply a changed hover delay

- **WHEN** 用户保存新的悬停延迟
- **THEN** 待触发的旧悬停计时 SHALL 被取消，下一次悬停 SHALL 使用新延迟

#### Scenario: Turn off forced new-tab navigation

- **WHEN** 用户关闭新标签页打开作品并保存
- **THEN** 脚本 SHALL 不再强制其处理的作品链接在新标签页打开，并撤销此前由脚本增加的相关链接行为，不影响作者和标签链接

#### Scenario: Disable favorite count in preview

- **WHEN** 用户在设置中关闭显示收藏数并保存
- **THEN** 后续悬浮预览左上角 SHALL 不再渲染收藏数徽章，但不影响 R-18/AI/动图徽章与图片预览

### Requirement: Advanced download coordination configuration

高级设置 SHALL 提供已完成及可重试记录上限（各 200 条）、进度持久化间隔（1 秒）和进度停滞超时（30 秒）。进度持久化间隔 SHALL 不大于进度停滞超时。

#### Scenario: Apply record retention without aborting a download

- **WHEN** 用户保存更小的下载记录保留上限，随后发生记录写入或更新
- **THEN** 系统 SHALL 按新上限淘汰旧的对应终态记录，不删除活动下载记录，不中断活动下载

#### Scenario: Change download timing

- **WHEN** 用户保存新的有效进度停滞超时及进度持久化间隔
- **THEN** 后续下载进度写入、停滞超时检测及远端存活边界 SHALL 使用新值，下载进度持续推进时不断连，停滞满超时时间后主动中止为可重试状态

### Requirement: Advanced scheduling configuration

高级设置 SHALL 提供数据库打开超时（10 秒）、通用 DOM 探测间隔/次数（300 ms/10）、标签界面更新防抖（100 ms）、本地标签延迟保存（500 ms）和空闲缓存清理最长等待（3 秒）。已废弃的工具栏探测间隔与次数 SHALL 移除，后续操作 SHALL 使用新值，且不得因修改配置新增持续轮询。

#### Scenario: Change scheduling defaults

- **WHEN** 用户保存新的探测、超时或防抖参数
- **THEN** 后续对应操作 SHALL 使用新参数，不取消已经发出的数据库操作，不重复挂载已有工具栏或标签入口

#### Scenario: Preserve pending local tag writes

- **WHEN** 本地标签有待保存数据，用户修改延迟保存时间或关闭本地标签
- **THEN** 系统 SHALL 保证待保存数据落盘，不得因取消或重建计时器而丢失修改

### Requirement: Persist current configuration without legacy paths

系统 SHALL 通过 `@previewer/core/settings` 按字段键持久化全部有效用户配置，并在后续页面加载时采用它；缺少当前字段时 SHALL 使用其默认值。内部版本元数据 SHALL 存放于独立存储键而不作为用户配置字段。不得增加旧单键配置别名、双读、配置版本迁移或旧菜单回退路径。

#### Scenario: Reload after saving

- **WHEN** 用户保存配置后正常打开另一个 Pixiv 页面
- **THEN** 新页面 SHALL 使用保存后的值，并为尚未存储的当前字段采用默认值

### Requirement: Synchronize settings across Pixiv tabs

一个标签页保存配置后，其他已打开的 Pixiv 标签页 SHALL 无需刷新地采用新有效配置。其他面板中未修改的字段 SHALL 跟随新配置；本地已修改或明确恢复默认的草稿字段 SHALL 保留，并在保存时通过浏览器锁与最新有效配置合并；同一字段以最后一次成功保存为准。

#### Scenario: Remote save preserves local draft changes

- **WHEN** A 标签页已修改悬停延迟但未保存，B 标签页保存新的最低收藏数
- **THEN** A 标签页的运行配置及未编辑的最低收藏数字段 SHALL 更新，悬停延迟草稿 SHALL 保留；A 随后保存不得覆盖 B 的最低收藏数

#### Scenario: Restore all defaults after a remote edit

- **WHEN** A 标签页执行全部恢复默认但未保存，B 标签页随后修改某个配置字段，A 再保存
- **THEN** A SHALL 明确保存全部用户字段的默认值，同时保留独立存储的内部版本元数据和用户数据
