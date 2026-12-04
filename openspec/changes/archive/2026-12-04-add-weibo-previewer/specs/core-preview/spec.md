# Spec Delta

## MODIFIED Requirements

### Requirement: Shadow DOM UI host and bottom-right floating dock

底座 SHALL 在页面挂载单个以 `all: initial` 隔离的预览和管理面板 Shadow DOM 宿主，并通过 `adoptedStyleSheets` 注入支持浅色与深色配色的样式。底座 SHALL 提供固定于右下角的浮动圆形按钮栏供平台按需注册操作按钮，并允许平台在站点原生浮动栏中内联挂载这些按钮。两种挂载方式 SHALL 保持按钮样式隔离、注册顺序与原生页面交互。

#### Scenario: Isolate styles from host page

- **WHEN** 宿主页面包含激进的全局 CSS 规则或切换浅色/深色主题
- **THEN** 预览窗口、右下角按钮栏及管理面板 SHALL 保持一致的视觉样式，且不得污染宿主页面布局。

#### Scenario: Mount only opted-in dock buttons

- **WHEN** 某平台在当前页面仅启用下载按钮或部分页面按钮
- **THEN** 右下角浮动栏 SHALL 仅渲染已注册且当前允许显示的按钮，并保持统一间距与可达性。

#### Scenario: Embed dock buttons in a site-provided floating panel

- **WHEN** 平台选择把按钮内联挂载到站点浮动栏中的指定位置
- **THEN** 共用按钮 SHALL 在该位置按注册顺序出现并持续反映可见性与忙碌状态，预览和管理面板 SHALL 继续由页面的隔离宿主承载。

## ADDED Requirements

### Requirement: Custom media can play within a pageable gallery

预览引擎 SHALL 向自定义媒体渲染器提供当前画廊页。平台为多图画廊启用自定义媒体翻页时，媒体就绪后的当前页 SHALL 继续提供页码显示、翻页和当前页原图下载。切换页或结束预览时，引擎 SHALL 清理离开的媒体并忽略其迟到的状态更新。

#### Scenario: Keep gallery navigation while custom media plays

- **WHEN** 启用了自定义媒体翻页的画廊进入一张需要自定义解码或播放的图片，用户随即翻到相邻页
- **THEN** 引擎 SHALL 在播放期间显示正确的页码并接受翻页操作。切页后，上一页的媒体 SHALL 停止，下载目标 SHALL 与新页对应。

#### Scenario: Preserve standalone custom media controls

- **WHEN** 平台用自定义渲染器展示独立动图，例如 Pixiv Ugoira
- **THEN** 预览 SHALL 隐藏页码，并在平台提供原图时显示原图下载按钮。
