# core-downloads Specification

## Purpose

提供基于独立存储键与浏览器锁协调的跨标签下载引擎（原图与本地生成文件）、基于实际下载进度的 30 秒停滞超时与基于浏览器锁的跨标签存活判定、页面内最多 5 条并发传输的排队机制，以及固定于页面右下角的下载列表管理面板。

## Requirements

### Requirement: Per-record cross-tab storage and lock coordination
下载引擎 SHALL 按平台命名空间与页面来源（`location.origin`）隔离下载记录与变更通知键，使 GM 存储的作用域与 Web Locks 一致：同一来源的标签页共享记录，不同来源（如 `weibo.com` 与 `www.weibo.com`）互不可见；引擎 SHALL 为每条下载任务分配独立 GM 存储键并通过 `navigator.locks` 串行化启动、重试与清理操作；状态变更时 SHALL 通知其他同源标签页实时同步，避免多标签同时下载不同图片时发生记录互相覆盖。

#### Scenario: Concurrent downloads across two tabs
- **WHEN** 用户在两个同源标签页几乎同时发起不同图片的原图下载
- **THEN** 两条下载记录 SHALL 独立持久化并在两个标签页的下载列表中均正确显示，互不覆盖

#### Scenario: Prevent duplicate retry from two tabs
- **WHEN** 两个标签页同时对同一条待重试记录点击重试
- **THEN** 仅获取锁的标签页 SHALL 发起网络传输，另一标签页不重复下载

#### Scenario: Different origins never claim each other's transfers
- **WHEN** 同一脚本在 `weibo.com` 与 `www.weibo.com` 两个来源上同时运行
- **THEN** 两个来源 SHALL 各自维护独立的记录与锁，任一侧都不得把另一侧仍在进行的下载判为中断，也不得重复发起或覆盖对方的记录

### Requirement: Progress-driven 30s stall timeout and lock-based cross-tab liveness
下载传输期间，每当已下载字节数 `loaded` 发生正向推进时，引擎 SHALL 重置 30 秒（或配置值）的本地停滞计时器；若进度（含首包等待）停滞在同一字节数满 30 秒仍无推进，引擎 SHALL 主动中止请求并将记录标记为 `failed`（超时）。记录的存活 SHALL 以该任务的浏览器锁为准：仍被持有的 `downloading` 记录视为进行中，锁已释放的记录 SHALL 立即视为 `interrupted` 可重试而不等待任何过期时间；仅在存在非本页面持有的 `downloading` 记录时按固定间隔复查锁状态，不引入空闲轮询；关闭非 bfcache 页面时 SHALL 立即将本页活动下载标为 `interrupted`。

#### Scenario: Long download with steady progress succeeds
- **WHEN** 某张大图总耗时 60 秒，但每隔 2 秒均有新的字节进度推进
- **THEN** 停滞计时器持续顺延，下载 SHALL 正常完成而不会被 30 秒限制误杀

#### Scenario: Stalled download aborts after 30s without progress
- **WHEN** 下载在首包前或传输中途连续 30 秒字节进度停滞不变
- **THEN** 引擎 SHALL 中止请求，将任务状态更新为超时失败并允许用户后续重试

#### Scenario: Reloaded tab shows its unfinished download as interrupted
- **WHEN** 下载仍处于进行中状态时用户刷新页面
- **THEN** 重新加载后的下载列表 SHALL 立即把该记录显示为中断状态并提供重试操作

#### Scenario: Owner tab closed interrupts download for other tabs
- **WHEN** 正在下载的标签页被用户关闭（或触发卸载）
- **THEN** 记录 SHALL 转为中断状态，其他已打开的标签页立即看到可重试操作

### Requirement: Five concurrent transfers including batch retry
下载引擎 SHALL 在同一页面内最多同时执行 5 条原图传输；超出并发上限的新建与重试任务 SHALL 按启动顺序排队，并在已占用槽位释放后继续；下载面板的「重试所有失败项」SHALL 复用同一队列一次提交全部失败任务，而不是预先分批等待。

#### Scenario: Queue downloads beyond the concurrency limit
- **WHEN** 用户连续发起 6 条原图下载且当前没有其他传输
- **THEN** 引擎 SHALL 立即开始其中 5 条，并在任一槽位释放后再启动第 6 条

#### Scenario: Retry all failed downloads through the same queue
- **WHEN** 下载面板存在超过 5 条失败记录且用户点击「重试所有失败项」
- **THEN** 引擎 SHALL 同时重试 5 条，其余失败记录保持待重试并在槽位释放后自动继续

### Requirement: Pluggable transport, save mode, and link resolution
下载引擎 SHALL 允许平台配置请求头（如 `Referer`）或匿名模式、可选子目录保存路径（可用时通过 `GM_download` 保存至子目录并保留降级回退方案），以及自定义记录跳转链接解析；引擎 SHALL 按配置上限自动裁剪历史已完成和待重试记录而不影响进行中的下载。

#### Scenario: Save with custom headers or anonymous mode
- **WHEN** 不同平台分别配置防盗链请求头或匿名无 Cookie 下载模式
- **THEN** 引擎发起原图请求时 SHALL 严格应用平台指定的请求策略

#### Scenario: Trim oldest terminal records at capacity
- **WHEN** 已完成记录数量超过配置上限
- **THEN** 引擎 SHALL 仅淘汰最旧的已完成记录，保持正在下载与可重试记录不受影响

### Requirement: Locally generated downloads join the same history
下载引擎 SHALL 支持以异步生成任务创建下载记录：任务开始即写入 `downloading` 记录并上报 0-100 进度，生成完成后经同一保存与子目录回退流程写入磁盘并标记 `completed`；此类记录 SHALL NOT 出现在重试流程中，但仍可通过单条移除或历史裁剪清理。

#### Scenario: Generated GIF appears with conversion progress
- **WHEN** 平台以生成任务发起一个无法预先确定字节数的文件下载，并上报 40% 进度
- **THEN** 下载列表 SHALL 立即显示该记录、百分比进度与取消操作，生成完成后显示文件大小与完成时间

#### Scenario: Generated download failure is not retried
- **WHEN** 生成任务失败或被取消
- **THEN** 记录 SHALL 保留失败/取消状态并允许单条移除，但「重试所有失败项」与单条重试 SHALL NOT 尝试重新执行生成任务

### Requirement: Bottom-right download dock button and management panel
当下载管理界面启用时，底座 SHALL 在右下角 Dock 挂载带活动下载计数徽章及异常红点提醒的入口按钮；点击后打开下载列表面板，展示汇总计数、单条进度条与取消/重试/移除操作，以及批量清空已完成、重试失败项、忽略待重试项按钮，支持 Escape 与点击面板外关闭。

#### Scenario: Badge and panel reflect live download states
- **WHEN** 有 1 项下载进行中且另有 1 项失败
- **THEN** 入口按钮 SHALL 显示数字 `1` 与待处理红点，打开面板后可查看实时百分比进度并对失败项点击重试

#### Scenario: Hide download dock when disabled on media sub-host
- **WHEN** 脚本运行在仅需预览而无需下载面板的媒体直链页面并禁用下载面板挂载
- **THEN** 右下角 SHALL 不渲染下载入口按钮，而预览功能照常工作

### Requirement: Optional download thumbnails with hover preview
下载记录 SHALL 可携带平台提供的缩略图地址（例如动图封面帧），否则由平台从下载地址推导；当平台为下载记录提供缩略图与预览大图地址时，下载列表 SHALL 在每条记录前显示缩略图，并在鼠标悬浮缩略图时于面板旁展示受视口约束定位的大图预览；无法解析出图片地址的记录 SHALL 隐藏缩略图，未提供地址解析的平台 SHALL 保持纯文本列表。

#### Scenario: Hover a download thumbnail
- **WHEN** 用户在下载列表中将鼠标移入某条图片记录的缩略图
- **THEN** 面板旁 SHALL 显示该记录的预览大图，离开缩略图、滚动列表、改变窗口尺寸或关闭面板时 SHALL 隐藏

#### Scenario: Animated downloads use a static thumbnail
- **WHEN** 平台为一条 GIF 或动图生成记录提供了静态封面帧地址
- **THEN** 下载列表 SHALL 使用该封面帧作为缩略图，而不在缩略图中播放动画

### Requirement: Configurable sensitive content subdirectory routing and Browser API mode guard
下载底座 SHALL 提供与平台无关的敏感内容分级（`none`、`sensitive`、`extreme`）与可组合设置片段，供各平台按需接入并在设置页面配置：
- 开关字段 `separateSensitiveDownloads`（布尔值，默认 `false`），控制是否将敏感内容保存到独立子目录；
- 目录字段 `sensitiveDownloadDirectory`（文本，默认空字符串，留空回退至 `sensitive`）与 `extremeDownloadDirectory`（文本，默认空字符串，留空回退至 `extreme`），允许用户自定义相对浏览器默认下载路径的子目录名（支持多层相对路径，自动将 `\` 规范化为 `/` 并去除首尾斜杠）。
路径校验 SHALL 拒绝绝对路径、`.` 或 `..` 路径穿越段及操作系统非法文件名字符（如 `< > : " | ? *` 与控制字符）。用户在设置面板中将 `separateSensitiveDownloads` 从关闭切换为开启（或提交启用草稿）时，底座 SHALL 检测当前是否处于 Tampermonkey 浏览器 API 下载模式（`typeof GM_download === "function" && GM_info?.downloadMode === "browser"`）；若不满足，SHALL 阻止开启并在对应设置项下方显示错误提示，指引用户切换至「浏览器 API」下载模式后刷新页面。若此前已开启但运行环境后续切回非浏览器 API 模式，系统 SHALL 允许用户关闭该开关或保存其他无关设置，且实际下载时沿用现有回退机制保存至默认下载目录。开关关闭或敏感级别为 `none` 时，目录解析 SHALL 返回 `undefined`（保存至常规默认下载目录）。

#### Scenario: Block enabling sensitive directories outside Browser API mode
- **WHEN** 当前 Tampermonkey 下载模式为 `native` 或 `disabled`，用户在设置面板尝试勾选开启「敏感内容单独存放」
- **THEN** 系统 SHALL 阻止该开关变为开启状态，并在设置项下方显示要求切换至「浏览器 API」下载模式的错误提示

#### Scenario: Resolve custom or default relative subdirectories when enabled
- **WHEN** 用户在「浏览器 API」模式下开启敏感内容单独存放，且 `sensitiveDownloadDirectory` 留空、`extremeDownloadDirectory` 设为 `nsfw/g`
- **THEN** `sensitive` 级别下载 SHALL 解析到相对子目录 `sensitive`，`extreme` 级别下载 SHALL 解析到 `nsfw/g`，`none` 级别下载 SHALL 保存至常规默认下载目录

#### Scenario: Reject unsafe or absolute custom directory paths
- **WHEN** 用户在自定义目录输入框填入包含 `..`、绝对路径前缀（如 `/r18` 或 `C:/r18`）或非法字符的值并保存
- **THEN** 设置校验 SHALL 拒绝保存并在对应目录字段下提示路径不合法

#### Scenario: Fall back cleanly if Browser API mode is later disabled
- **WHEN** 用户曾开启敏感内容单独存放，但后续将 Tampermonkey 切回 `native` 模式
- **THEN** 下载任务 SHALL 自动回退到常规默认下载目录且不阻塞下载，用户在设置面板中仍可正常关闭该开关或修改其他配置
