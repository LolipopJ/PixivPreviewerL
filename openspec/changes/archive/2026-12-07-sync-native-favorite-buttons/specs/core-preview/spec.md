# Spec Delta

## ADDED Requirements

### Requirement: Shared native favorite button proxy-click and confirmation utility
底座 SHALL 在 `@previewer/core/infra/native-favorite` 提供可跨平台复用的原生收藏/点赞按钮解析与代理点击确认工具。解析阶段 SHALL 校验目标节点与归属容器仍在线连接、排除站点声明的嵌套/无关容器、要求候选原生按钮唯一且处于可点击可用态（非 `disabled` 且非 `aria-disabled="true"`），并依据站点提供的状态读取函数返回 `ready`（与操作前状态一致）、`conflict`（与操作前状态冲突）或 `null`（不可用/有歧义）。代理点击阶段 SHALL 支持前置登录态校验、通过 `@previewer/core/infra/network-interceptor` 监听目标接口响应并由站点校验回包与提取结果、结合 `MutationObserver` 检测按钮翻转与回滚，以及通过 `AbortSignal` 与超时上限安全终止并清理所有监听器与定时器。

#### Scenario: Resolve unique native button and detect state conflict
- **WHEN** 站点适配器调用通用解析函数且容器内存在唯一可用的原生收藏/点赞按钮
- **THEN** 当按钮当前状态与预期操作前状态一致时 SHALL 返回 `ready` 与该按钮；当状态不一致时 SHALL 返回 `conflict` 而不隐式忽略冲突；当节点脱离文档、按钮缺失、多于一个、被禁用或位于排除容器内时 SHALL 返回 `null`

#### Scenario: Confirm proxy click via intercepted response and DOM observation
- **WHEN** 适配器通过通用代理点击函数触发原生按钮，且站点接口返回确认成功的响应且按钮状态未回滚至操作前状态
- **THEN** 函数 SHALL 清理监听与定时器并返回站点回包校验函数提取的结果值

#### Scenario: Reject on error payload, rollback, timeout, or abort
- **WHEN** 代理点击后拦截到的响应包含错误或未确认、原生按钮未按预期响应或回滚至点击前状态、超过超时上限或 `AbortSignal` 被中止
- **THEN** 函数 SHALL 立即清理全部监听与定时器并以错误拒绝，不得将失败操作报告为成功
