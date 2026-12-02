# Design

## Context

动机与阶段划分见 [proposal.md](proposal.md)。基于阶段 1 已落地的实现，当前基线状态如下：

- **`packages/core`**：已具备零依赖 Shadow DOM 宿主与横向 Dock（`host`）、基础多语种解析（`i18n`）、Schema 组合配置与面板（`settings`）、单记录独立 GM 键 + `navigator.locks` + 30 秒进度停滞超时下载引擎与面板（`downloads`）、四象限悬浮预览引擎（`preview`）、单向按需过滤器（`fav-filter`）及 `fetch`/`XHR` 旁路拦截器（`infra/network-interceptor`）。但目前存在以下面向 Pixiv 的能力缺口：
  - `preview` 仅取指针所在象限的矩形区域（`vw - x` 与 `vh - y` 同时截断），缺少全跨度四方向（左/右全高、上/下全宽）与立即异步占位窗，且 `renderCustomMedia` 无法在 `loadMeta` 返回后触发静图向动图的延迟切换；
  - `settings` 缺少 `text`、`integer`、`scale`、`exclusiveMin`、`allowNullUnlimited`、`description` 及本地/远端变更来源区分，且面板保存后自动关闭而非保持打开提示成功；
  - `downloads` 停滞超时/持久化间隔/保留上限为构建期固定参数，尚未支持保存设置后按最新配置运行，也缺少完成时间、单条字节大小、本页/他页区分文案及目录回退告警；
  - `host` 仅支持水平底部 Dock（偏移固定 `16px`），会遮挡 Pixiv 右下角自带的返回顶部按钮。
- **`apps/pixiv`**：源码已迁入 `apps/pixiv/src/`，全包内尚有约 265 处 jQuery 引用，其中超过 160 处集中在预览（74 处）、配置面板（39 处）、下载面板（29 处）、入口工具栏（14 处）和隐藏已收藏（6 处）；包含 52 个用户配置字段（外加本次新增的 `showFavoriteCount`，同时淘汰 `downloadHeartbeatMs` / `downloadOwnerTimeoutMs` / `toolbarProbe*`）、8 种语言文案、延迟识别动图切换、R-18 子目录下载及 `apps/pixiv/scripts/verify-regression.ts` 回归套件。

## Goals / Non-Goals

**Goals:**

- 在不破坏 `apps/x` 行为与测试的前提下，以最小、通用的增量补齐 `@previewer/core` 缺口。
- 将 `apps/pixiv` 的宿主/Dock、预览、下载、隐藏已收藏、配置系统、多语言与网络拦截全面迁至 `@previewer/core`，彻底删除被替换的 Pixiv 重复实现模块。
- 更新 `runtime-settings` / `settings-panel` 规范与 `apps/pixiv/scripts/verify-regression.ts`，验证无行为回退。

**Non-Goals:**

- 不在本阶段移除 Pixiv 独有模块（`sort*.ts`、`local-tags.ts`、`ugoira-player.ts`）内部的 jQuery 用法（留待后续独立清理）。
- 不在本阶段实现 `apps/weibo`（阶段 3）或预览左上角正文 `#标签` 渲染（阶段 4）。
- 不保留旧单键配置 `PIXIV_PREVIEWER_L_SETTINGS`、旧下载记录 `pp-downloads` 或旧工具栏 `#pp-toolbar` / `._toolmenu` 兼容迁移层。

## Decisions

### 1. `@previewer/core/settings` 字段描述与面板交互增强

在 `SettingField`（`packages/core/src/settings/store.ts`）中向后兼容地扩展可选属性与 `"text"` 控件类型：

```ts
export type SettingField = FieldInfo &
  (
    | {
        kind: "number";
        defaultValue: number | null;
        min?: number;
        exclusiveMin?: number;
        max?: number;
        integer?: boolean;
        scale?: number; // 例如 1000 (秒 <-> 毫秒)、1024 * 1024 (MiB <-> 字节)
        allowNullUnlimited?: boolean;
        unit?: string; // 传入 i18n key 或字面单位
        placeholder?: string;
      }
    | { kind: "boolean"; defaultValue: boolean }
    | { kind: "text"; defaultValue: string; placeholder?: string }
    | {
        kind: "select";
        defaultValue: string;
        options: readonly { value: string; label: string }[];
      }
  );
```

- **单位转换与校验**：输入层按 `scale` 将面板值（如 `30` 秒）缩放为内部持久化毫秒值（`30_000`），并统一执行 `integer`、`min`、`exclusiveMin` 与 `allowNullUnlimited`（空字符串或当前语言的“不限”词条映射为 `null`）校验；`unit` 与 `description` 通过 `i18n.t()` 优先按键查词条，未命中时回退字面文本，保证 `apps/x` 现有 `"ms"` 写法零改动兼容。
- **订阅签名与内部版本隔离**：`store.subscribe(listener)` 回调签名扩展为 `(next, prev, source: "local" | "remote") => void`（零参调用者无侵入兼容），供 Pixiv 判断本地修改缩小缓存上限后触发 `scheduleCachePrune()`；内部 `version` 移至独立存储键 `pixiv-previewer-l.internal.version`，严格排除在 `settings` Schema 之外。
- **面板保存保持打开**：调整 `mountSettingsPanel` 保存成功后的行为——不关闭弹窗，清理脏标记并重对齐草稿，显示成功状态提示（`status` 区域）并保持滚动与页面位置；字段与默认值相等时隐藏单字段恢复按钮，字段有草稿改动时打上 `data-modified="true"` 与对应边框/高亮提示（与 `settings-panel` 规范保持一致）。

### 2. `@previewer/core/preview` 布局升级、占位窗与双阶段自定义媒体

- **四方向全跨度定位**：将 `calculatePosition` 从“指针象限局部矩形”升级为“左/右全屏高、上/下全屏宽”四方向候选区域，按比例选择面积（或缩放比例）最大的方向，主轴与指针保持 `gap` 间距、次轴以指针居中并裁剪在视口边距内。`apps/x` 与 `apps/pixiv` 共用该布局算法，大幅提升近边角悬停时的可用预览面积。
- **异步加载占位与动态容量**：
  - `open()` 在调用异步 `resolveGallery` 前若识别到目标即显示加载面板，避免慢接口悬停无反馈；
  - `PreviewGallery` 新增 `explicitIndex?: number`（有值时优先于 `visitedPages` 记忆，供 Pixiv `/artworks/<id>#5` 锚点定位）；
  - `Options` 新增可选 `preloadCount?: () => number`（默认 `2`，Pixiv 传入 `settings.previewPreloadCount`），每次变更同步调用 `decoded.setMaxSize(count * 2)`；
  - `PreviewMeta.badges` 项新增可选 `background?: string`，完整保留 Pixiv 收藏数五档色阶与 R-18/动图/AI 徽章色彩；
  - `createPreviewEngine` 返回 `{ dismiss(): void }` 句柄，供 Pixiv 在关闭动图预览或开启下载/设置面板时主动收起预览。
- **支持延迟切换的 `renderCustomMedia`**：

```text
  hover target ─┬─► (1) 直接判为动图: renderCustomMedia() 挂载 Canvas，隐藏分页/原图按钮
                │
                └─► (2) 封面无播放标记: 先展示静态 <img>
                          │
                          ▼ loadMeta() 返回 tags/type 判为动图且启用动图预览
                    保持旧静图显示，后台触发 renderCustomMedia()
                          │
                          ▼ onReady(w, h)
                    替换 stage 为 custom Canvas，隐藏分页与原图按钮
```

为 `renderCustomMedia` 传入当前 `meta` 参数，允许在 `loadMeta` 完成后若发现属于自定义媒体则补调一次 `renderCustomMedia`；仅当自定义媒体 `onReady` 回调触发时才隐藏 `stage`、分页及下载按钮，避免等待首帧解码期间窗口空白。

### 3. `@previewer/core/downloads` 动态策略、完成元信息与目录告警

- 将 `Options` 中的 `stallTimeoutMs`、`progressPersistMs`（默认 `250`，Pixiv 传 `1000`）、`completedLimit`、`retryableLimit` 支持函数式读取 `number | (() => number)`，保证设置面板保存后下一次写入、定时检查及淘汰即时生效而不重启活动任务。
- `DownloadRecord` 增加 `completedAt?: number`，下载面板按当前语言格式化字节大小（KB/MB）与完成时间，并区分本标签页下载中与他页下载中提示；`saveOriginal` 增加 `onDirectoryFallback?: (directory: string) => void` 回调并允许空 `blob.type` 通过校验（部分图源返回 `application/octet-stream` 或空 MIME 时仍按图片保存）。
- Pixiv 以 `downloadStallTimeoutMs`（默认 `30_000` ms）统一替代原有 `downloadHeartbeatMs` + `downloadOwnerTimeoutMs`，Cross-validator 调整为校验 `downloadProgressPersistMs <= downloadStallTimeoutMs`。

### 4. `@previewer/core/host`、`i18n` 与网络拦截集成

- `createUiHost(doc, { dockDirection?: "horizontal" | "vertical", dockOffset?: { right?: number; bottom?: number } })`：Pixiv 传入 `{ dockDirection: "vertical", dockOffset: { right: 28, bottom: 96 } }` 以贴合原有悬浮位置并避开页面返回顶部按钮；`addDockButton` 支持传入 SVG 字符串（或自定义 `html`）及 `aria-busy` 状态脉冲样式，彻底消除 `._toolmenu` 与 `toolbarProbe*` 探测。
- `core/i18n` 补充 `format(key, ...args)`（复用 `%1` 占位替换）与完整繁体中文标签匹配（`zh-TW`/`zh-HK`/`zh-MO`/`zh-Hant`）。
- `apps/pixiv/src/features/local-tags.ts` 通过 `@previewer/core/infra/network-interceptor` 的 `interceptNetwork(unsafeWindow, matches, consume)` 统计 `/ajax/search/top/<tag>` 作品总数，删除手写 `unsafeWindow.fetch` 覆写代码。

### 5. `apps/pixiv` 装配架构与文件删改清单

```text
apps/pixiv/src/index.ts
  |-- [document-start] interceptTagSearchRequests()   (core/infra/network-interceptor)
  |-- [document-start] initializeEarly()              (settings + IDB warmup/prune)
  +-- onDomReady()
        |-- createUiHost(..., vertical dock 28x96)
        |-- createI18n(...)                           (8 种语言适配)
        |-- mountSettingsPanel(...)                   (Pixiv 52-1+1 字段 Schema)
        |-- createDownloadManager + mountDownloadPanel (Referer + R18 dir + 30s stall)
        |-- createFavoriteFilter(..., isSupportedPage: () => true)
        |-- createPreviewEngine(..., adapters/preview + features/ugoira-renderer)
        |-- sort / nextPage buttons -> host.addDockButton
        +-- local-tags / deleted-artwork search links / Shadow DOM upgrade notice
```

**新增适配器文件**：`apps/pixiv/src/adapters/{i18n,settings,downloads,fav-filter,preview}.ts`、`apps/pixiv/src/features/ugoira-renderer.ts`、`apps/pixiv/src/features/upgrade-notice.ts`。  
**删除的冗余旧模块**：`apps/pixiv/src/features/{preview,downloads,settings-panel,hide-favorites}.ts`、`apps/pixiv/src/services/download.ts`、`apps/pixiv/src/utils/{setting,mouse-monitor,debounce}.ts`。  
**权限补齐**：`apps/pixiv/tsdown.config.ts` 新增 `@grant GM_getValues`、`@grant GM_setValues`、`@grant GM_listValues`、`@grant GM_deleteValue`、`@grant GM_xmlhttpRequest`（与既有 `@grant GM.xmlHttpRequest` 并存）。

## Risks / Trade-offs

- **[既有 Pixiv 用户本地配置与下载历史重置]** → 新存储按键与单记录独立键模型不再兼容旧 `PIXIV_PREVIEWER_L_SETTINGS` 与 `pp-downloads` 数组；按仓库不保留向后兼容原则，新默认值沿用原有效策略并在 `apps/pixiv/CHANGELOG.md` 明确标注破坏性变更。
- **[`GM_xmlhttpRequest` 与 `@require` 并行 XHR 补丁共存]** → Pixiv API 请求继续使用 `services/request.ts` 中的 `GM.xmlHttpRequest`（受 `@require` 并行补丁增强），原图下载走 `core/downloads` 的 `GM_xmlhttpRequest`；需在 `tsdown.config.ts` 同时声明两项 `@grant` 并在浏览器 Tampermonkey 中实机验证并发与下载互不冲突。
- **[`packages/core` 扩展影响 `apps/x`]** → 所有新增选项均为可选或行为严格增强（四方向全跨度定位、保存后面板保持打开提示成功、下载大小与完成时间显示），每步改动均跑通 `packages/core` 与 `apps/x` 单测确保零回归。
- **[Pixiv 特定页面 DOM 遮挡]** → 排行榜/动图封面上的透明遮挡节点与 `pixiv-icon[name="24/Play"]` 仍需在文档中注入 `pointer-events: none` 规则，保留在 Pixiv 入口样式注入中，避免将站点特定选择器写进 `packages/core`。

## Migration Plan

1. 先按组扩展 `packages/core`（`infra/lru`、`i18n`、`host` → `settings` → `downloads` → `preview`）并同步补全 `packages/core/test/` 单元测试与校验 `apps/x` 全绿。
2. 在 `apps/pixiv` 逐模块建立接入适配器（先配置与多语言、Dock 与网络拦截，再下载与隐藏已收藏，最后悬浮预览与动图渲染），每替换一个子系统即删除对应的旧 Pixiv 模块并验证构建与类型检查。
3. 改写 `apps/pixiv/scripts/verify-regression.ts` 覆盖新配置/同步/下载/拦截与动态容量回归证明，执行全仓静态检查、测试、临时目录双应用构建校验，更新中英文 README 与 CHANGELOG，最终由用户/验收环境完成 Tampermonkey 实机核验。
