# core-fav-filter Specification

## Purpose

提供基于 `document-start` 时机的通用网络响应旁路拦截能力，以及挂接在页面右下角浮动按钮栏、随路由按需显示的「过滤已收藏」单向过滤控制器。

## Requirements

### Requirement: Document-start passive network response interceptor
底座 SHALL 在 `document-start` 阶段提供轻量网络拦截器，对页面全局 `fetch` 与 `XMLHttpRequest` 仅进行单次旁路包装，将命中匹配规则的 JSON 响应异步克隆并分发给平台订阅者；拦截与解析过程中的任何异常 SHALL 被完全隔离，绝对不得阻塞、篡改或破坏宿主页面的正常请求与响应。

#### Scenario: Intercept matching JSON response passively
- **WHEN** 宿主页面通过 `fetch` 或 `XMLHttpRequest` 请求命中注册规则的接口并成功返回 JSON
- **THEN** 平台订阅者 SHALL 收到解析后的响应副本以更新内存索引，同时宿主页面收到完全未受影响的原始响应

#### Scenario: Isolate consumer errors from page traffic
- **WHEN** 订阅者在解析拦截响应时抛出异常或返回非 JSON 响应
- **THEN** 拦截器 SHALL 吞吐隔离错误，宿主页面请求照常成功完成

### Requirement: Route-aware bottom-right filter button
底座 SHALL 在右下角浮动按钮栏提供「过滤已收藏」操作按钮，并根据平台提供的路由匹配器在初始加载及 SPA 历史导航（`popstate`、`pushState`、`replaceState` 或 `onurlchange`）时实时更新按钮可见性，仅在当前路由受支持时显示按钮。

#### Scenario: Show and hide button across SPA navigation
- **WHEN** 用户在 SPA 站点从非相片列表页导航到支持过滤的页面（如 X 的 `/<handle>/media`），随后再导航离开
- **THEN** 按钮 SHALL 在进入支持页时出现，在离开支持页时自动隐藏

#### Scenario: Always show on Pixiv matched pages
- **WHEN** 平台适配器声明所有已匹配页面均支持过滤
- **THEN** 只要脚本工具栏已挂载，过滤按钮 SHALL 保持可见

### Requirement: One-way on-demand filtering on click
「过滤已收藏」按钮 SHALL 采用单向按需触发模式，不维护常驻开启/关闭监听状态，也不在页面滚动加载新内容时自动隐藏；每次用户点击按钮时 SHALL 调用平台适配器的过滤回调一次，立即隐藏当前页面中已收藏或已点赞的作品 DOM 节点。

#### Scenario: Hide favorited items loaded after scrolling
- **WHEN** 用户首次点击按钮隐藏首屏已收藏作品后，继续向下滚动加载出更多已收藏作品，再次点击该按钮
- **THEN** 新加载出的已收藏作品 SHALL 被隐藏，之前已隐藏的作品保持隐藏，且不会因为再次点击而被取消隐藏
