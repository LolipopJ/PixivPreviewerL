import type {
  DownloadInput,
  DownloadManager,
  DownloadRecord,
  DownloadSource,
} from "@previewer/core/downloads";
import type { UiHost } from "@previewer/core/host";
import { labelButton } from "@previewer/core/host";
import {
  downloadIcon,
  exitFullscreenIcon,
  favoriteActiveIcon,
  favoriteInactiveIcon,
  fullscreenIcon,
  loadingIcon,
  pageIcon,
  retryIcon,
} from "@previewer/core/host/icons";
import type { I18n } from "@previewer/core/i18n";
import { addShadowStyle } from "@previewer/core/infra/dom";
import { createLru } from "@previewer/core/infra/lru";
import type { SettingField } from "@previewer/core/settings";

import {
  DEFAULT_FAVORITE_COLOR_CONFIG,
  type FavoriteColorConfig,
  type FavoriteColorTier,
  getFavoriteBadgeColor,
} from "#preview-favorite-color";
import {
  calculateFullscreenSize,
  calculateLoadingPosition,
  calculatePosition,
  calculatePreviewLayout,
  DEFAULT_LONG_IMAGE_ASPECT_RATIO,
  isLongImage,
  MIN_LONG_IMAGE_ASPECT_RATIO,
  readTargetImageSize,
} from "#preview-layout";
import {
  createLongImageEdgeTurn,
  LONG_IMAGE_DECAY_MAX_DELTA,
  LONG_IMAGE_EDGE_EPSILON,
  LONG_IMAGE_GESTURE_GAP_MS,
  LONG_IMAGE_REACCEL_MIN_DELTA,
  LONG_IMAGE_REACCEL_RATIO,
} from "#preview-long-image-scroll";
import { renderLoopingVideo } from "#preview-loop-video";
import { previewStyle } from "#preview-styles";

export {
  calculateFullscreenSize,
  calculateLoadingPosition,
  calculatePosition,
  calculatePreviewLayout,
  createLongImageEdgeTurn,
  DEFAULT_FAVORITE_COLOR_CONFIG,
  DEFAULT_LONG_IMAGE_ASPECT_RATIO,
  type FavoriteColorConfig,
  type FavoriteColorTier,
  getFavoriteBadgeColor,
  isLongImage,
  LONG_IMAGE_DECAY_MAX_DELTA,
  LONG_IMAGE_EDGE_EPSILON,
  LONG_IMAGE_GESTURE_GAP_MS,
  LONG_IMAGE_REACCEL_MIN_DELTA,
  LONG_IMAGE_REACCEL_RATIO,
  MIN_LONG_IMAGE_ASPECT_RATIO,
  renderLoopingVideo,
};

type NumericOverride = {
  label?: string;
  description?: string;
  defaultValue?: number;
  min?: number;
  exclusiveMin?: number;
  max?: number;
  integer?: boolean;
  scale?: number;
  unit?: string;
};

type BooleanOverride = {
  label?: string;
  description?: string;
  defaultValue?: boolean;
};

type ColorTiersOverride = {
  label?: string;
  description?: string;
  defaultValue?: FavoriteColorConfig;
  unit?: string;
};

export interface PreviewSettingsOverrides {
  enablePreview?: BooleanOverride;
  hoverDelay?: NumericOverride;
  holdDelay?: NumericOverride;
  overlayDelay?: NumericOverride;
  downloadNoticeMs?: NumericOverride;
  showFavoriteCount?: BooleanOverride;
  favoriteColorTiers?: ColorTiersOverride;
  autoFavoriteOnDownload?: BooleanOverride;
  longImageAspectRatio?: NumericOverride;
}

export function createPreviewSettings(
  overrides: PreviewSettingsOverrides = {}
) {
  return [
    {
      key: "enablePreview",
      kind: "boolean",
      defaultValue: true,
      group: "preview",
      ...overrides.enablePreview,
    },
    {
      key: "hoverDelay",
      kind: "number",
      defaultValue: 250,
      min: 0,
      max: 5_000,
      unit: "ms",
      group: "preview",
      ...overrides.hoverDelay,
    },
    {
      key: "holdDelay",
      kind: "number",
      defaultValue: 450,
      min: 100,
      max: 5_000,
      unit: "ms",
      group: "preview",
      ...overrides.holdDelay,
    },
    {
      key: "overlayDelay",
      kind: "number",
      defaultValue: 150,
      min: 0,
      max: 5_000,
      unit: "ms",
      group: "preview",
      ...overrides.overlayDelay,
    },
    {
      key: "downloadNoticeMs",
      kind: "number",
      defaultValue: 1_500,
      min: 0,
      max: 10_000,
      unit: "ms",
      group: "preview",
      ...overrides.downloadNoticeMs,
    },
    {
      key: "showFavoriteCount",
      kind: "boolean",
      defaultValue: true,
      group: "preview",
      ...overrides.showFavoriteCount,
    },
    {
      key: "favoriteColorTiers",
      kind: "color-tiers",
      labelArgs: ["favorite"],
      description: "favoriteColorTiersDesc",
      defaultValue: DEFAULT_FAVORITE_COLOR_CONFIG,
      group: "preview",
      ...overrides.favoriteColorTiers,
    },
    {
      key: "autoFavoriteOnDownload",
      kind: "boolean",
      defaultValue: false,
      group: "preview",
      ...overrides.autoFavoriteOnDownload,
    },
    {
      key: "longImageAspectRatio",
      kind: "number",
      defaultValue: DEFAULT_LONG_IMAGE_ASPECT_RATIO,
      min: MIN_LONG_IMAGE_ASPECT_RATIO,
      max: 10,
      section: "advanced",
      group: "preview",
      description: "longImageAspectRatioDesc",
      ...overrides.longImageAspectRatio,
    },
  ] as const satisfies readonly SettingField[];
}

export const previewSettings = createPreviewSettings();

export function getDecodedCacheCapacity(preloadCount: number) {
  return Math.max(1, Math.floor(preloadCount)) * 2;
}

interface PreviewSettings {
  enablePreview: boolean;
  hoverDelay: number;
  holdDelay: number;
  overlayDelay: number;
  downloadNoticeMs: number;
  showFavoriteCount: boolean;
  favoriteColorTiers?: FavoriteColorConfig;
  autoFavoriteOnDownload?: boolean;
  longImageAspectRatio?: number;
}

export interface PreviewGalleryItem {
  originalUrl: string;
  previewUrl?: string;
  filename?: string;
  recordLink?: string;
  /** 延迟解析下载子目录；返回 undefined 时保存到默认下载目录。 */
  resolveDirectory?: () => string | undefined;
  /** 下载与重试时依次尝试的原始地址；`filename` 与地址一一对应。 */
  downloadSources?: DownloadSource[];
  /** Known source dimensions, used to size the window before the first image loads. */
  width?: number;
  height?: number;
  /** Per-page header badges shown alongside gallery-level metadata badges. */
  badges?: PreviewMeta["badges"];
  loadImage?: (signal: AbortSignal) => Promise<HTMLImageElement | undefined>;
}

export interface PreviewGallery<Context = unknown> {
  id: string;
  items: PreviewGalleryItem[];
  initialIndex?: number;
  explicitIndex?: number;
  /** 平台上下文，会传给 loadMeta、renderCustomMedia 与下载回调。 */
  context?: Context;
  /** 自定义媒体没有分页图片时，为下载按钮提供当前下载项。 */
  resolveDownloadItem?: () => Promise<PreviewGalleryItem | null>;
  /** 自定义媒体显示时保留页码与翻页，适用于页内播放的多图画廊。 */
  customMediaPaging?: boolean;
}

export interface PreviewMediaAction {
  /** i18n 词条 key，用于按钮文案。 */
  label: string;
  /** 执行额外下载；`onProgress` 接收 0–100 的百分比，返回保存结果或 `false`。 */
  run(
    onProgress: (percent: number) => void
  ): Promise<"completed" | "sent" | false>;
}

export interface PreviewFavorite {
  count: number;
  favorited: boolean;
  background?: string;
}

export interface PreviewMeta {
  favorite?: PreviewFavorite;
  badges?: {
    text: string;
    background?: string;
    position?: "before" | "after";
  }[];
}

export interface PreviewFavoriteToggle<Context = unknown> {
  gallery: PreviewGallery<Context>;
  context: Context | undefined;
  favorite: PreviewFavorite;
  signal: AbortSignal;
}

export interface PreviewAdapter<
  Target extends Element = Element,
  Context = unknown,
> {
  findTarget(eventTarget: EventTarget | null): Target | null;
  getTargetId(target: Target): string | null;
  resolveGallery(
    target: Target,
    signal: AbortSignal
  ): PreviewGallery<Context> | null | Promise<PreviewGallery<Context> | null>;
  loadMeta?(
    target: Target,
    galleryId: string,
    signal: AbortSignal,
    context: Context | undefined
  ): Promise<PreviewMeta | null>;
  toggleFavorite?(
    input: PreviewFavoriteToggle<Context>
  ): Promise<PreviewFavorite | null | undefined>;
  /** 收藏可能在预览外变化；订阅后引擎会同步徽章。 */
  subscribeFavorite?(
    context: Context | undefined,
    signal: AbortSignal,
    onChange: (favorite: PreviewFavorite) => void
  ): void;
  renderCustomMedia?(context: {
    gallery: PreviewGallery<Context>;
    container: HTMLElement;
    meta?: PreviewMeta | null;
    /** 当前画廊页的从 0 开始的索引。 */
    pageIndex: number;
    signal: AbortSignal;
    onReady: (width: number, height: number) => void;
    onError: () => void;
    /** 注册显示在原图下载按钮左侧的额外下载操作。 */
    setActions?: (actions: PreviewMediaAction[]) => void;
  }): (() => void) | false;
  onHoverTarget?(target: Target): void;
}

export interface PreviewFavoriteIcon {
  /** 已收藏/已点赞状态下显示的图标 SVG HTML。 */
  active: string;
  /** 未收藏/未点赞状态下显示的图标 SVG HTML。 */
  inactive: string;
}

interface Options<Context = unknown> {
  settings(): Readonly<PreviewSettings>;
  subscribeSettings(listener: () => void): void;
  /** 覆盖收藏/点赞徽章默认的爱心文字图标。 */
  favoriteIcon?: PreviewFavoriteIcon;
  download?(
    input: DownloadInput,
    onProgress: (record: DownloadRecord) => void,
    gallerySignal: AbortSignal,
    context: Context | undefined
  ): ReturnType<DownloadManager["start"]>;
  preloadCount?: () => number;
  /** Enable remembering the last viewed page per gallery. */
  rememberLastPage?: () => boolean;
}

interface GallerySession<Context> {
  gallery: PreviewGallery<Context>;
  signal: AbortSignal;
  metaController: AbortController;
  pending: Map<string, Promise<HTMLImageElement | undefined>>;
  requestedIndex: number;
  favoritePending: boolean;
  favoriteAnim?: "like" | "unlike";
  meta?: PreviewMeta | null;
  metaPromise?: Promise<void>;
}

interface MediaActionState {
  action: PreviewMediaAction;
  button: HTMLButtonElement;
  text: HTMLSpanElement;
  phase: "idle" | "running" | "done" | "sent";
  resetTimer?: number;
}

/** 进度环最晚在按住这么久后出现，较长按时间时按一半时长提前显示。 */
const pressRevealLimit = 200;
const defaultFavoriteIcon: PreviewFavoriteIcon = {
  active: favoriteActiveIcon,
  inactive: favoriteInactiveIcon,
};

export function createPreviewEngine<Target extends Element, Context = unknown>(
  host: UiHost,
  adapter: PreviewAdapter<Target, Context>,
  i18n: I18n,
  options: Options<Context>
) {
  addShadowStyle(host.root, previewStyle);
  const doc = host.root.ownerDocument;
  const win = doc.defaultView!;
  const getPreloadCount = () =>
    Math.max(1, Math.floor(options.preloadCount?.() ?? 2));
  const decoded = createLru<HTMLImageElement>(
    getDecodedCacheCapacity(getPreloadCount())
  );
  const visitedPages = createLru<number>(300);
  const longImageScrollPositions = createLru<number>(300);
  const edgeTurn = createLongImageEdgeTurn();
  const autoFavoriteInFlight = new Map<string, AbortController>();
  const panel = doc.createElement("section");
  panel.className = "hover-preview";
  panel.hidden = true;

  function layer(className: string) {
    const div = doc.createElement("div");
    div.className = className;
    return div;
  }
  function button(icon: string, text: HTMLElement) {
    const control = doc.createElement("button");
    control.type = "button";
    control.className = "preview-badge";
    control.innerHTML = icon;
    control.append(text);
    return control;
  }

  const stage = layer("preview-stage");
  const custom = layer("preview-custom");
  custom.hidden = true;
  const loading = layer("preview-loading");
  const spinner = layer("preview-spinner");
  spinner.setAttribute("role", "status");
  spinner.innerHTML = loadingIcon;
  const retry = doc.createElement("button");
  retry.type = "button";
  retry.className = "preview-retry";
  retry.innerHTML = retryIcon;
  retry.hidden = true;
  loading.append(spinner, retry);
  loading.hidden = true;
  const progress = layer("preview-progress");
  progress.setAttribute("role", "progressbar");
  progress.hidden = true;
  const header = layer("preview-header");
  const meta = layer("preview-meta");
  const fullscreenToggle = doc.createElement("button");
  fullscreenToggle.type = "button";
  fullscreenToggle.className = "preview-badge";
  fullscreenToggle.innerHTML = fullscreenIcon;
  const pageNumber = doc.createElement("span");
  const counter = button(pageIcon, pageNumber);
  const downloadText = doc.createElement("span");
  const download = button(downloadIcon, downloadText);
  header.append(meta, fullscreenToggle, counter, download);
  panel.append(stage, custom, loading, header, progress);
  const press = layer("preview-press-ring");
  press.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="12" fill="none"
      stroke="rgba(0, 0, 0, 0.35)" stroke-width="4" />
    <circle cx="16" cy="16" r="12" fill="none"
      stroke="rgb(0, 150, 250)" stroke-width="4" stroke-linecap="round"
      pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"
      transform="rotate(-90 16 16)" />
  </svg>`;
  press.hidden = true;
  host.root.append(panel, press);

  let target: Target | null = null;
  let targetId: string | null = null;
  let lastEventTarget: EventTarget | null = null;
  let hover: AbortController | undefined;
  let page: AbortController | undefined;
  let disposeMedia: (() => void) | undefined;
  let session: GallerySession<Context> | undefined;
  let hoverTimer: number | undefined;
  let overlayTimer: number | undefined;
  let holdTimer: number | undefined;
  let pressTimer: number | undefined;
  let noticeTimer: number | undefined;
  let pointerX = 0;
  let pointerY = 0;
  let originX = 0;
  let originY = 0;
  let width = 0;
  let height = 0;
  let hintWidth = 1;
  let hintHeight = 1;
  let modifier = false;
  let altHeld = false;
  let pinned = false;
  let fullscreen = false;
  let longImage = false;
  let suppressClick = false;
  let displayed: HTMLImageElement | undefined;
  let displayedScrollKey: string | null = null;
  let imageLoading = false;
  let downloadState = "download";
  let mediaActions: MediaActionState[] = [];
  let viewportWidth = doc.documentElement.clientWidth;
  let viewportHeight = doc.documentElement.clientHeight;
  let positionFrame: number | undefined;
  const applied = { left: "", top: "", width: "", height: "" };

  function applyLayout(name: keyof typeof applied, value: string) {
    if (applied[name] === value) return;
    applied[name] = value;
    panel.style.setProperty(name, value);
  }

  function getLongImageAspectRatio() {
    const raw = options.settings().longImageAspectRatio;
    return typeof raw === "number" && Number.isFinite(raw)
      ? Math.max(MIN_LONG_IMAGE_ASPECT_RATIO, raw)
      : DEFAULT_LONG_IMAGE_ASPECT_RATIO;
  }

  function canTurnPage() {
    return Boolean(
      session &&
      session.gallery.items.length >= 2 &&
      (custom.hidden || session.gallery.customMediaPaging === true)
    );
  }

  function getLongImageScrollKey(galleryId: string, item: PreviewGalleryItem) {
    return galleryId + "\0" + (item.previewUrl ?? item.originalUrl);
  }

  function saveLongImageScroll() {
    if (!longImage || !displayedScrollKey) return;
    const maxScroll = Math.max(0, stage.scrollHeight - stage.clientHeight);
    if (maxScroll <= 0) return;
    const ratio = Math.max(0, Math.min(1, stage.scrollTop / maxScroll));
    longImageScrollPositions.set(displayedScrollKey, ratio);
  }

  function restoreLongImageScroll(key: string | null) {
    if (!longImage || !key) return;
    const ratio = longImageScrollPositions.get(key);
    if (ratio === undefined) return;
    const maxScroll = Math.max(0, stage.scrollHeight - stage.clientHeight);
    if (maxScroll <= 0) return;
    stage.scrollTop = Math.round(ratio * maxScroll);
  }

  function setLongImage(next: boolean) {
    if (longImage === next) return;
    longImage = next;
    panel.dataset.longImage = String(next);
    if (!next) {
      edgeTurn.reset(true);
      stage.scrollTop = 0;
    }
    updateMeta();
  }

  function scrollLongImage(deltaY: number) {
    if (!deltaY) return;
    const maxScroll = Math.max(0, stage.scrollHeight - stage.clientHeight);
    stage.scrollTop = Math.max(
      0,
      Math.min(maxScroll, stage.scrollTop + deltaY)
    );
    saveLongImageScroll();
  }

  function position() {
    const allowLongImage = !disposeMedia && custom.hidden;
    const minAspectRatio = allowLongImage
      ? getLongImageAspectRatio()
      : Number.POSITIVE_INFINITY;
    if (fullscreen) {
      applyLayout("left", "");
      applyLayout("top", "");
      applyLayout("width", "");
      applyLayout("height", "");
      const size = calculateFullscreenSize(
        width,
        height,
        viewportWidth,
        viewportHeight,
        minAspectRatio
      );
      setLongImage(Boolean(size?.longImage));
      if (size) {
        panel.style.setProperty("--fullscreen-w", size.width + "px");
        panel.style.setProperty("--fullscreen-h", size.height + "px");
      } else {
        panel.style.setProperty("--fullscreen-w", "");
        panel.style.setProperty("--fullscreen-h", "");
      }
      return;
    }
    panel.style.setProperty("--fullscreen-w", "");
    panel.style.setProperty("--fullscreen-h", "");
    if (!width || !height) {
      setLongImage(false);
      const bounds = calculateLoadingPosition(
        originX,
        originY,
        viewportWidth,
        viewportHeight,
        hintWidth,
        hintHeight
      );
      applyLayout("left", bounds.left + "px");
      applyLayout("top", bounds.top + "px");
      applyLayout("width", "");
      applyLayout("height", "");
      return;
    }
    const bounds = calculatePreviewLayout(
      originX,
      originY,
      width,
      height,
      viewportWidth,
      viewportHeight,
      minAspectRatio
    );
    setLongImage(bounds.longImage);
    applyLayout("left", bounds.left + "px");
    applyLayout("top", bounds.top + "px");
    applyLayout("width", bounds.width + "px");
    applyLayout("height", bounds.height + "px");
  }

  function schedulePosition() {
    if (positionFrame !== undefined) return;
    positionFrame = win.requestAnimationFrame(() => {
      positionFrame = undefined;
      if (!panel.hidden) position();
    });
  }

  function fit(w: number, h: number) {
    width = Math.max(1, w);
    height = Math.max(1, h);
    position();
  }

  function movePress() {
    press.style.left = pointerX - 16 + "px";
    press.style.top = pointerY - 16 + "px";
  }

  function showPress(remaining: number) {
    // 进度环延迟出现，动画只覆盖剩余的按住时长。
    press.style.setProperty("--hold-duration", remaining + "ms");
    movePress();
    press.hidden = false;
  }

  function resetHold() {
    win.clearTimeout(holdTimer);
    win.clearTimeout(pressTimer);
    holdTimer = pressTimer = undefined;
    press.hidden = true;
  }

  function hasDownloadTarget(current = session) {
    if (!current || !options.download) return false;
    return Boolean(
      current.gallery.items[current.requestedIndex] ||
      current.gallery.resolveDownloadItem
    );
  }

  function resetNotice() {
    win.clearTimeout(noticeTimer);
    downloadState = "download";
    downloadText.textContent = i18n.t(downloadState);
    download.dataset.downloading = "false";
    download.disabled = !hasDownloadTarget();
  }

  function setMediaActionText(item: MediaActionState) {
    const key =
      item.phase === "running"
        ? "downloading"
        : item.phase === "done"
          ? "downloaded"
          : item.phase === "sent"
            ? "sentToBrowser"
            : item.action.label;
    item.text.textContent = i18n.t(key);
    labelButton(item.button, i18n.t(item.action.label));
  }

  function clearMediaActions() {
    for (const item of mediaActions) {
      item.phase = "idle";
      win.clearTimeout(item.resetTimer);
      item.button.remove();
    }
    mediaActions = [];
  }

  function addMediaAction(action: PreviewMediaAction) {
    const text = doc.createElement("span");
    const control = button(downloadIcon, text);
    const item: MediaActionState = {
      action,
      button: control,
      text,
      phase: "idle",
    };
    setMediaActionText(item);
    control.addEventListener("click", async () => {
      if (item.phase === "running") return;
      const current = session;
      win.clearTimeout(item.resetTimer);
      item.phase = "running";
      control.disabled = true;
      control.dataset.downloading = "true";
      control.style.setProperty("background-size", "0% 100%");
      setMediaActionText(item);
      if (current) void triggerAutoFavorite(current);
      let outcome: "completed" | "sent" | false = false;
      try {
        outcome = await action.run((percent) => {
          control.style.setProperty(
            "background-size",
            Math.min(100, Math.max(0, percent)) + "% 100%"
          );
        });
      } catch {
        // The action reports its own request errors.
      }
      if (item.phase !== "running") return;
      control.disabled = false;
      control.dataset.downloading = "false";
      if (outcome === "completed" || outcome === "sent") {
        item.phase = outcome === "completed" ? "done" : "sent";
        setMediaActionText(item);
        item.resetTimer = win.setTimeout(() => {
          item.phase = "idle";
          control.style.setProperty("background-size", "");
          setMediaActionText(item);
        }, options.settings().downloadNoticeMs);
      } else {
        item.phase = "idle";
        control.style.setProperty("background-size", "");
        setMediaActionText(item);
      }
    });
    mediaActions.push(item);
    header.insertBefore(control, download);
  }

  function setMediaActions(actions: PreviewMediaAction[]) {
    clearMediaActions();
    for (const action of actions) addMediaAction(action);
  }

  function showLoading(
    overlay: boolean,
    state: "loading" | "retry" = "loading"
  ) {
    loading.dataset.overlay = String(overlay);
    spinner.hidden = state === "retry";
    retry.hidden = state === "loading";
    loading.hidden = false;
    progress.hidden = true;
  }

  // Pre-sized windows show the top bar alone; page turns keep the dim overlay
  // so the previous image reads as stale without a center spinner.
  function showProgress() {
    loading.hidden = true;
    progress.hidden = false;
  }

  function showTurnLoading() {
    loading.dataset.overlay = "true";
    spinner.hidden = true;
    retry.hidden = true;
    loading.hidden = false;
    progress.hidden = false;
  }

  function clearCustomMedia() {
    disposeMedia?.();
    disposeMedia = undefined;
    clearMediaActions();
    custom.replaceChildren();
    custom.hidden = true;
    stage.hidden = false;
  }

  function clearPage() {
    page?.abort();
    clearCustomMedia();
    win.clearTimeout(overlayTimer);
    loading.hidden = true;
    progress.hidden = true;
    imageLoading = false;
    resetNotice();
  }

  function dismiss() {
    win.clearTimeout(hoverTimer);
    if (positionFrame !== undefined) {
      win.cancelAnimationFrame(positionFrame);
      positionFrame = undefined;
    }
    resetHold();
    saveLongImageScroll();
    displayed = undefined;
    displayedScrollKey = null;
    edgeTurn.reset(false);
    // 下载已开始时，保留该次自动收藏所需的详情请求。
    if (
      session &&
      autoFavoriteInFlight.get(session.gallery.id) !== session.metaController
    ) {
      session.metaController.abort();
    }
    session = undefined;
    clearPage();
    hover?.abort();
    target = targetId = null;
    lastEventTarget = null;
    stage.replaceChildren();
    meta.replaceChildren();
    pinned = false;
    fullscreen = false;
    setLongImage(false);
    stage.scrollTop = 0;
    panel.classList.toggle("fullscreen", false);
    panel.style.setProperty("--fullscreen-w", "");
    panel.style.setProperty("--fullscreen-h", "");
    updateFullscreenButton();
    width = height = 0;
    hintWidth = hintHeight = 1;
    header.hidden = true;
    panel.hidden = true;
    updateInteractive();
  }

  function updateFullscreenButton() {
    const icon = fullscreen ? exitFullscreenIcon : fullscreenIcon;
    if (fullscreenToggle.innerHTML !== icon) fullscreenToggle.innerHTML = icon;
    labelButton(
      fullscreenToggle,
      i18n.t(fullscreen ? "exitFullscreen" : "fullscreen")
    );
  }

  function updateInteractive() {
    panel.classList.toggle("interactive", modifier || pinned || fullscreen);
  }

  function setFullscreen(next: boolean) {
    if (fullscreen === next) return;
    saveLongImageScroll();
    edgeTurn.reset(false);
    fullscreen = next;
    if (fullscreen) {
      resetHold();
      pinned = true;
    }
    panel.classList.toggle("fullscreen", fullscreen);
    updateFullscreenButton();
    updateInteractive();
    position();
    if (longImage && displayedScrollKey) {
      restoreLongImageScroll(displayedScrollKey);
    } else {
      stage.scrollTop = 0;
    }
  }

  function updateMediaControls() {
    const customVisible = !custom.hidden;
    const keepPaging =
      customVisible && session?.gallery.customMediaPaging === true;
    const items = session?.gallery.items.length ?? 0;
    counter.hidden = (customVisible && !keepPaging) || items < 2;
    download.hidden = !hasDownloadTarget();
  }

  function updateMeta() {
    updateMediaControls();
    const data = session?.meta;
    meta.replaceChildren();
    function add(text: string, background?: string, label?: string) {
      const badge = doc.createElement("span");
      badge.className = "preview-badge";
      badge.textContent = text;
      if (background) badge.style.background = background;
      if (label) badge.setAttribute("aria-label", label);
      meta.append(badge);
      return badge;
    }
    const itemBadges =
      session?.gallery.items[session.requestedIndex]?.badges ?? [];
    const combinedBadges = [...(data?.badges ?? []), ...itemBadges];
    const beforeBadges = combinedBadges.filter(
      (badge) => badge.position !== "after"
    );
    const afterBadges = combinedBadges.filter(
      (badge) => badge.position === "after"
    );
    for (const badge of beforeBadges) add(i18n.t(badge.text), badge.background);
    if (longImage) {
      const badge = add(i18n.t("longImage"), "rgb(14, 116, 144)");
      badge.dataset.longImageBadge = "true";
    }
    const currentSettings = options.settings();
    if (data?.favorite && currentSettings.showFavoriteCount) {
      const favorite = data.favorite;
      const favoriteIcon = options.favoriteIcon ?? defaultFavoriteIcon;
      const icon = favorite.favorited
        ? favoriteIcon.active
        : favoriteIcon.inactive;
      const text = String(favorite.count);
      const label = i18n.t("favorite") + " " + favorite.count;
      const anim = session?.favoriteAnim;
      if (session) session.favoriteAnim = undefined;
      const background =
        favorite.background ??
        getFavoriteBadgeColor(
          favorite.count,
          currentSettings.favoriteColorTiers
        );
      if (adapter.toggleFavorite && session) {
        const current = session;
        const pending =
          current.favoritePending ||
          autoFavoriteInFlight.has(current.gallery.id);
        const control = doc.createElement("button");
        control.type = "button";
        control.className = "preview-badge preview-favorite";
        control.innerHTML = icon;
        const countEl = doc.createElement("span");
        countEl.textContent = text;
        control.append(countEl);
        control.style.background = background;
        control.dataset.favorited = String(favorite.favorited);
        if (anim) control.dataset.favoriteAnim = anim;
        control.title = label;
        control.setAttribute("aria-label", label);
        control.setAttribute("aria-pressed", String(favorite.favorited));
        control.disabled = pending;
        if (pending) control.setAttribute("aria-busy", "true");
        control.addEventListener("click", () => {
          void toggleFavorite(current, favorite);
        });
        meta.append(control);
      } else {
        const badge = doc.createElement("span");
        badge.className = "preview-badge";
        badge.innerHTML = icon;
        const countEl = doc.createElement("span");
        countEl.textContent = text;
        badge.append(countEl);
        badge.style.background = background;
        badge.dataset.favorited = String(favorite.favorited);
        if (anim) badge.dataset.favoriteAnim = anim;
        badge.setAttribute("aria-label", label);
        meta.append(badge);
      }
    }
    for (const badge of afterBadges) add(i18n.t(badge.text), badge.background);
  }

  function setFavorite(
    current: GallerySession<Context>,
    favorite: PreviewFavorite
  ) {
    const previous = current.meta?.favorite?.favorited;
    if (previous !== undefined && previous !== favorite.favorited) {
      current.favoriteAnim = favorite.favorited ? "like" : "unlike";
    }
    current.meta = { ...current.meta, favorite };
  }

  async function toggleFavorite(
    current: GallerySession<Context>,
    favorite: PreviewFavorite
  ) {
    if (
      current.favoritePending ||
      autoFavoriteInFlight.has(current.gallery.id) ||
      !adapter.toggleFavorite ||
      session !== current ||
      current.signal.aborted
    )
      return;
    current.favoritePending = true;
    updateMeta();
    try {
      const next = await adapter.toggleFavorite({
        gallery: current.gallery,
        context: current.gallery.context,
        favorite,
        signal: current.signal,
      });
      if (next && session === current) setFavorite(current, next);
    } catch {
      // Keep the previous state; adapters report their own request errors.
    } finally {
      current.favoritePending = false;
      if (session === current) updateMeta();
    }
  }

  async function triggerAutoFavorite(current: GallerySession<Context>) {
    const { gallery, metaController } = current;
    if (
      !options.settings().autoFavoriteOnDownload ||
      !adapter.toggleFavorite ||
      current.favoritePending ||
      current.meta?.favorite?.favorited ||
      autoFavoriteInFlight.has(gallery.id)
    )
      return;
    autoFavoriteInFlight.set(gallery.id, metaController);
    updateMeta();
    try {
      if (!current.meta?.favorite) await current.metaPromise;
      const favorite = current.meta?.favorite;
      if (!favorite || favorite.favorited) return;
      const next = await adapter.toggleFavorite({
        gallery,
        context: gallery.context,
        favorite,
        signal: metaController.signal,
      });
      if (next && session?.gallery.id === gallery.id)
        setFavorite(session, next);
    } catch {
      // Keep the previous state; adapters report their own request errors.
    } finally {
      autoFavoriteInFlight.delete(gallery.id);
      if (session?.gallery.id === gallery.id) updateMeta();
    }
  }

  function load(item: PreviewGalleryItem, current: GallerySession<Context>) {
    const key = item.previewUrl ?? item.originalUrl;
    const cached = decoded.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = current.pending.get(key);
    if (pending) return pending;

    const fetchImage = async () => {
      if (item.loadImage) return item.loadImage(current.signal);
      const element = doc.createElement("img");
      element.draggable = false;
      const abort = () => element.removeAttribute("src");
      current.signal.addEventListener("abort", abort, { once: true });
      try {
        element.src = key;
        await element.decode();
        return element;
      } finally {
        current.signal.removeEventListener("abort", abort);
      }
    };

    const request = fetchImage()
      .then((loaded) => {
        if (!loaded?.naturalWidth || !loaded.naturalHeight) return;
        if (!current.signal.aborted) decoded.set(key, loaded);
        return loaded;
      })
      .catch(() => undefined)
      .finally(() => current.pending.delete(key));
    current.pending.set(key, request);
    return request;
  }

  function fallbackToStatic() {
    clearCustomMedia();
    const item = session?.gallery.items[session.requestedIndex];
    if (
      displayed &&
      session &&
      item &&
      displayedScrollKey === getLongImageScrollKey(session.gallery.id, item)
    ) {
      fit(displayed.naturalWidth, displayed.naturalHeight);
    } else if (imageLoading || displayed) {
      showLoading(Boolean(displayed), imageLoading ? "loading" : "retry");
    } else {
      dismiss();
      return;
    }
    updateMediaControls();
  }

  function tryCustomMedia(
    current: GallerySession<Context>,
    signal: AbortSignal
  ) {
    if (disposeMedia || !adapter.renderCustomMedia) return;
    let stopped = false;
    const cleanup = adapter.renderCustomMedia({
      gallery: current.gallery,
      container: custom,
      meta: current.meta,
      pageIndex: current.requestedIndex,
      signal,
      setActions(actions) {
        if (signal.aborted || stopped) return;
        setMediaActions(actions);
      },
      onReady(w, h) {
        if (signal.aborted || stopped) return;
        stage.hidden = true;
        custom.hidden = false;
        updateMediaControls();
        header.hidden = false;
        win.clearTimeout(overlayTimer);
        loading.hidden = true;
        progress.hidden = true;
        fit(w, h);
      },
      onError() {
        if (signal.aborted || stopped) return;
        stopped = true;
        fallbackToStatic();
      },
    });
    if (!cleanup) return;
    if (stopped) {
      cleanup();
      return;
    }
    disposeMedia = () => {
      stopped = true;
      cleanup();
    };
  }

  function showPage() {
    if (!session) return;
    saveLongImageScroll();
    const loadingVisible = !loading.hidden || !progress.hidden;
    clearPage();
    const current = session;
    const { gallery, requestedIndex } = current;
    const item = gallery.items[requestedIndex];
    const signal = (page = new AbortController()).signal;
    const hasImage = Boolean(displayed);
    updateMeta();

    if (!hasImage) showLoading(false);
    if (!item) {
      tryCustomMedia(current, signal);
      if (!disposeMedia) dismiss();
      return;
    }

    imageLoading = true;
    // The previous image stays on stage until the next one decodes, so resizing
    // to known dimensions here would stretch it; size on load instead.
    if (
      !hasImage &&
      item.width !== undefined &&
      item.height !== undefined &&
      item.width > 0 &&
      item.height > 0 &&
      Number.isFinite(item.width) &&
      Number.isFinite(item.height)
    ) {
      fit(item.width, item.height);
      // The final ratio is settled, so show the page controls without
      // waiting for the image to decode.
      header.hidden = false;
      showProgress();
    }
    pageNumber.textContent = requestedIndex + 1 + "/" + gallery.items.length;
    if (gallery.items.length > 1 && options.rememberLastPage?.())
      visitedPages.set(gallery.id, requestedIndex);
    if (hasImage && !decoded.get(item.previewUrl ?? item.originalUrl)) {
      if (loadingVisible) showTurnLoading();
      else {
        overlayTimer = win.setTimeout(
          showTurnLoading,
          options.settings().overlayDelay
        );
      }
    }
    void load(item, current).then((loaded) => {
      if (signal.aborted) return;
      imageLoading = false;
      win.clearTimeout(overlayTimer);
      if (!loaded) {
        if (custom.hidden && hasImage) showLoading(true, "retry");
        else if (!hasImage && !disposeMedia) dismiss();
        return;
      }
      saveLongImageScroll();
      displayed = loaded;
      displayedScrollKey = getLongImageScrollKey(current.gallery.id, item);
      stage.replaceChildren(loaded);
      stage.scrollTop = 0;
      header.hidden = false;
      loading.hidden = true;
      progress.hidden = true;
      if (custom.hidden) {
        fit(loaded.naturalWidth, loaded.naturalHeight);
        restoreLongImageScroll(displayedScrollKey);
      }
      const end = Math.min(
        requestedIndex + getPreloadCount(),
        gallery.items.length
      );
      for (let adjacent = requestedIndex + 1; adjacent < end; adjacent++) {
        void load(gallery.items[adjacent], current);
      }
    });

    tryCustomMedia(current, signal);
  }

  function turn(direction: number) {
    if (!session || session.gallery.items.length < 2) return;
    if (!custom.hidden && !session.gallery.customMediaPaging) return;
    saveLongImageScroll();
    edgeTurn.reset(true);
    const length = session.gallery.items.length;
    session.requestedIndex =
      (session.requestedIndex + direction + length) % length;
    showPage();
  }

  function isPromiseLike<T>(
    value: T | PromiseLike<T>
  ): value is PromiseLike<T> {
    return (
      typeof value === "object" &&
      value !== null &&
      "then" in value &&
      typeof value.then === "function"
    );
  }

  async function open(candidate: Target, current: AbortController) {
    try {
      if (current.signal.aborted) return;
      if (!candidate.isConnected) {
        dismiss();
        return;
      }
      viewportWidth = doc.documentElement.clientWidth;
      viewportHeight = doc.documentElement.clientHeight;
      const imageSize = readTargetImageSize(candidate);
      hintWidth = imageSize?.width ?? 1;
      hintHeight = imageSize?.height ?? 1;
      const maybeGallery = adapter.resolveGallery(candidate, current.signal);
      let gallery: PreviewGallery<Context> | null;
      if (isPromiseLike(maybeGallery)) {
        header.hidden = true;
        showLoading(false);
        panel.hidden = false;
        position();
        gallery = await maybeGallery;
        if (target !== candidate || session) return;
      } else {
        gallery = maybeGallery;
      }
      if (current.signal.aborted) return;
      if (!candidate.isConnected) {
        dismiss();
        return;
      }
      if (!gallery || (!gallery.items.length && !adapter.renderCustomMedia)) {
        dismiss();
        return;
      }
      const preferred =
        gallery.explicitIndex ??
        (options.rememberLastPage?.()
          ? visitedPages.get(gallery.id)
          : undefined) ??
        gallery.initialIndex ??
        0;
      const index =
        preferred >= 0 && preferred < gallery.items.length ? preferred : 0;
      const opened: GallerySession<Context> = {
        gallery,
        requestedIndex: index,
        signal: current.signal,
        metaController: new AbortController(),
        pending: new Map(),
        favoritePending: false,
      };
      session = opened;
      adapter.subscribeFavorite?.(
        gallery.context,
        current.signal,
        (favorite) => {
          if (current.signal.aborted || session !== opened) return;
          setFavorite(opened, favorite);
          updateMeta();
        }
      );
      panel.hidden = false;
      position();
      showPage();
      opened.metaPromise = Promise.resolve()
        .then(() =>
          adapter.loadMeta?.(
            candidate,
            gallery.id,
            opened.metaController.signal,
            gallery.context
          )
        )
        .then((data) => {
          // 订阅或收藏操作可能早于详情返回。
          opened.meta = opened.meta?.favorite
            ? { ...data, favorite: opened.meta.favorite }
            : data;
          if (!current.signal.aborted && session === opened) {
            updateMeta();
            if (page && !page.signal.aborted) {
              tryCustomMedia(opened, page.signal);
            }
          }
        })
        .catch(() => undefined);
    } catch {
      if (!current.signal.aborted && target === candidate) dismiss();
    }
  }

  function changeTarget(candidate: Target | null) {
    const id = candidate ? adapter.getTargetId(candidate) : null;
    if (candidate === target && id === targetId) return;
    if (
      candidate &&
      id !== null &&
      id === targetId &&
      target &&
      (!target.isConnected ||
        (candidate.parentElement !== null &&
          candidate.parentElement === target.parentElement))
    ) {
      target = candidate;
      if (!session && !panel.hidden && hover) void open(candidate, hover);
      return;
    }
    dismiss();
    if (!candidate || id === null) return;
    target = candidate;
    targetId = id;
    const current = (hover = new AbortController());
    adapter.onHoverTarget?.(candidate);
    hoverTimer = win.setTimeout(() => {
      if (target) void open(target, current);
    }, options.settings().hoverDelay);
  }

  function setModifier(held: boolean) {
    if (held === modifier) return;
    modifier = held;
    updateInteractive();
    if (held && panel.hidden && target) dismiss();
    if (!modifier && !pinned && target) {
      const top = doc.elementFromPoint(pointerX, pointerY);
      const pointed =
        top === host.root.host
          ? (host.root.elementFromPoint?.(pointerX, pointerY) ?? top)
          : top;
      if (adapter.findTarget(pointed) !== target) dismiss();
    }
  }

  function setAltHeld(held: boolean) {
    if (held === altHeld) return;
    altHeld = held;
    panel.classList.toggle("chrome-hidden", altHeld);
    if (altHeld) {
      const active = host.root.activeElement;
      if (
        active &&
        typeof header.contains === "function" &&
        header.contains(active)
      ) {
        (active as Partial<HTMLElement>).blur?.();
      }
    }
  }

  async function startDownload() {
    const current = session;
    if (
      !page ||
      !current ||
      !options.download ||
      download.hidden ||
      download.disabled
    )
      return;
    const signal = page.signal;
    let item: PreviewGalleryItem | undefined =
      current.gallery.items[current.requestedIndex];
    if (!item) {
      if (!current.gallery.resolveDownloadItem) return;
      download.disabled = true;
      try {
        item = (await current.gallery.resolveDownloadItem()) ?? undefined;
      } catch {
        // The download stays unavailable until the item can be resolved.
      }
      if (!item) {
        if (!signal.aborted && session === current) resetNotice();
        return;
      }
      if (signal.aborted || session !== current) return;
    }
    const loadedUrl = item.loadImage
      ? decoded.get(item.previewUrl ?? item.originalUrl)?.src
      : undefined;
    const sources = item.downloadSources ?? [];
    const url = loadedUrl || sources[0]?.url || item.originalUrl;
    const alternates = sources.filter((source) => source.url !== url);
    const file: DownloadInput = {
      url,
      filename:
        item.filename ??
        sources.find((source) => source.url === url)?.filename ??
        new URL(url).pathname.split("/").pop()!,
      recordLink: item.recordLink,
      ...(item.resolveDirectory
        ? { resolveDirectory: item.resolveDirectory }
        : {}),
      ...(alternates.length ? { alternates } : {}),
    };
    win.clearTimeout(noticeTimer);
    download.disabled = true;
    download.dataset.downloading = "true";
    download.style.setProperty("background-size", "0% 100%");
    downloadState = "downloading";
    downloadText.textContent = i18n.t(downloadState);
    void triggerAutoFavorite(current);

    try {
      const status = await options.download(
        file,
        (record) => {
          if (signal.aborted || record.status !== "downloading") return;
          const percent =
            typeof record.progress === "number" &&
            Number.isFinite(record.progress)
              ? Math.min(100, Math.max(0, Math.round(record.progress)))
              : typeof record.total === "number" &&
                  Number.isFinite(record.total) &&
                  record.total > 0
                ? Math.min(
                    100,
                    Math.max(
                      0,
                      Math.round((record.loaded / record.total) * 100)
                    )
                  )
                : 0;
          download.style.setProperty("background-size", percent + "% 100%");
        },
        current.signal,
        current.gallery.context
      );
      if (signal.aborted) return;
      if (status === "completed" || status === "sent") {
        downloadState = status === "completed" ? "downloaded" : "sentToBrowser";
        downloadText.textContent = i18n.t(downloadState);
        download.dataset.downloading = "false";
        download.disabled = false;
        noticeTimer = win.setTimeout(
          resetNotice,
          options.settings().downloadNoticeMs
        );
        return;
      }
    } catch {
      // The download history shows the error.
    }
    if (!signal.aborted) resetNotice();
  }

  download.addEventListener("click", () => {
    void startDownload();
  });

  retry.addEventListener("click", showPage);
  fullscreenToggle.addEventListener("click", () => setFullscreen(!fullscreen));
  counter.addEventListener("click", () => turn(1));
  stage.addEventListener("click", (event) => {
    if (event.target === stage.firstElementChild) turn(1);
    else if (fullscreen && event.target === stage) dismiss();
  });
  stage.addEventListener(
    "scroll",
    () => {
      saveLongImageScroll();
    },
    { passive: true }
  );
  custom.addEventListener("click", (event) => {
    if (
      event.target === custom.firstElementChild &&
      session?.gallery.customMediaPaging
    ) {
      turn(1);
    } else if (fullscreen && event.target === custom) {
      dismiss();
    }
  });
  panel.addEventListener("click", (event) => {
    if (fullscreen && event.target === panel) dismiss();
  });

  function resolveEventTarget(event: Event): EventTarget | null {
    if (event.target === host.root.host) {
      return (
        (event.composedPath()[0] as EventTarget | undefined) ?? event.target
      );
    }
    return event.target;
  }

  doc.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse" || !options.settings().enablePreview)
        return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (holdTimer !== undefined) movePress();
      setModifier(Boolean(event.ctrlKey || event.metaKey));
      setAltHeld(Boolean(event.altKey));
      if (pinned || modifier) return;
      originX = pointerX;
      originY = pointerY;
      if (!event.composedPath().includes(panel)) {
        const resolved = resolveEventTarget(event);
        if (
          resolved !== lastEventTarget ||
          (target !== null &&
            (!target.isConnected || adapter.getTargetId(target) !== targetId))
        ) {
          changeTarget(adapter.findTarget(resolved));
          lastEventTarget = resolved;
        }
      }
      if (!panel.hidden) schedulePosition();
    },
    true
  );

  doc.addEventListener(
    "pointerout",
    (event) => {
      if (
        event.pointerType === "mouse" &&
        !event.relatedTarget &&
        !modifier &&
        !pinned
      )
        dismiss();
    },
    true
  );

  doc.addEventListener(
    "pointerdown",
    (event) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      suppressClick = false;
      if (
        pinned ||
        modifier ||
        panel.hidden ||
        !target ||
        adapter.findTarget(resolveEventTarget(event)) !== target
      )
        return;

      const duration = options.settings().holdDelay;
      holdTimer = win.setTimeout(() => {
        resetHold();
        pinned = suppressClick = true;
        updateInteractive();
      }, duration);
      const revealDelay = Math.min(duration / 2, pressRevealLimit);
      pressTimer = win.setTimeout(
        () => showPress(duration - revealDelay),
        revealDelay
      );
    },
    true
  );

  doc.addEventListener("pointerup", resetHold, true);
  doc.addEventListener("pointercancel", resetHold, true);
  doc.addEventListener("dragstart", resetHold, true);
  doc.addEventListener(
    "click",
    (event) => {
      if (!event.isTrusted) return;
      if (suppressClick) {
        suppressClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const insidePanel = event.composedPath().includes(panel);
      if (!panel.hidden && (event.altKey || altHeld)) {
        event.preventDefault();
        if (!insidePanel) {
          event.stopImmediatePropagation();
          if (pinned) dismiss();
          return;
        }
      }
      if (pinned && !insidePanel) {
        dismiss();
      }
    },
    true
  );

  doc.addEventListener(
    "keydown",
    (event) => {
      const wasPrevented = event.defaultPrevented;
      if (event.key === "Control" || event.key === "Meta") setModifier(true);
      if (event.key === "Alt" || event.altKey) setAltHeld(true);
      const altActive =
        !panel.hidden && (event.key === "Alt" || event.altKey || altHeld);
      if (altActive) {
        event.preventDefault();
        event.stopPropagation();
      }
      if (wasPrevented || panel.hidden || event.key === "Alt") return;
      if (event.key === "Escape" && (pinned || fullscreen)) {
        event.preventDefault();
        dismiss();
        return;
      }
      const focused = event.composedPath()[0];
      if (
        focused instanceof Element &&
        focused.closest(
          '[role="dialog"], input, textarea, select, [contenteditable]'
        )
      )
        return;
      if (event.key === "Shift" && !event.repeat) {
        if (fullscreen) {
          event.preventDefault();
          setFullscreen(false);
        } else if (pinned || event.ctrlKey || event.metaKey || modifier) {
          event.preventDefault();
          setFullscreen(true);
        }
        return;
      }
      if (
        (event.key === "d" ||
          event.key === "D" ||
          (event.altKey && event.code === "KeyD")) &&
        !event.repeat &&
        (pinned || event.ctrlKey || event.metaKey || modifier)
      ) {
        event.preventDefault();
        void startDownload();
        return;
      }
      if (!pinned && !event.ctrlKey && !event.metaKey) return;
      if (longImage) {
        const step = Math.max(
          80,
          Math.round((stage.clientHeight || 400) * 0.2)
        );
        const maxScroll = Math.max(0, stage.scrollHeight - stage.clientHeight);
        if (
          event.key === "ArrowUp" ||
          event.key === "ArrowDown" ||
          event.key === "PageUp" ||
          event.key === "PageDown"
        ) {
          const prev = stage.scrollTop;
          const delta =
            event.key === "ArrowUp"
              ? -step
              : event.key === "ArrowDown"
                ? step
                : event.key === "PageUp"
                  ? -Math.round((stage.clientHeight || 400) * 0.85)
                  : Math.round((stage.clientHeight || 400) * 0.85);
          scrollLongImage(delta);
          if (stage.scrollTop !== prev) {
            if (delta < 0 && stage.scrollTop <= LONG_IMAGE_EDGE_EPSILON) {
              edgeTurn.notifyEdgeReached(-1, Date.now());
            } else if (
              delta > 0 &&
              stage.scrollTop >= maxScroll - LONG_IMAGE_EDGE_EPSILON
            ) {
              edgeTurn.notifyEdgeReached(1, Date.now());
            }
          }
        } else if (event.key === "Home") {
          const prev = stage.scrollTop;
          stage.scrollTop = 0;
          saveLongImageScroll();
          if (stage.scrollTop !== prev) {
            edgeTurn.notifyEdgeReached(-1, Date.now());
          }
        } else if (event.key === "End") {
          const prev = stage.scrollTop;
          stage.scrollTop = maxScroll;
          saveLongImageScroll();
          if (stage.scrollTop !== prev) {
            edgeTurn.notifyEdgeReached(1, Date.now());
          }
        } else if (event.key === "ArrowRight") turn(1);
        else if (event.key === "ArrowLeft") turn(-1);
        else return;
        event.preventDefault();
        return;
      }
      if (event.key === "ArrowUp" || event.key === "ArrowRight") turn(1);
      else if (event.key === "ArrowDown" || event.key === "ArrowLeft") turn(-1);
      else return;
      event.preventDefault();
    },
    true
  );
  doc.addEventListener(
    "keyup",
    (event) => {
      if (event.key === "Control" || event.key === "Meta")
        setModifier(Boolean(event.ctrlKey || event.metaKey));
      const altKeyUp = event.key === "Alt";
      if (!panel.hidden && (altKeyUp || event.altKey || altHeld)) {
        event.preventDefault();
        event.stopPropagation();
      }
      if (altKeyUp) setAltHeld(Boolean(event.altKey));
    },
    true
  );
  doc.addEventListener(
    "wheel",
    (event) => {
      if (panel.hidden || (!pinned && !event.ctrlKey && !event.metaKey)) return;
      event.preventDefault();
      const delta =
        event.deltaMode === 1
          ? event.deltaY * 40
          : event.deltaMode === 2
            ? event.deltaY * (stage.clientHeight || 400)
            : event.deltaY;
      const now = Date.now();
      if (edgeTurn.consumeTurnInertia(delta, now)) return;
      if (longImage) {
        const result = edgeTurn.stepWheel({
          deltaY: delta,
          scrollTop: stage.scrollTop,
          maxScroll: Math.max(0, stage.scrollHeight - stage.clientHeight),
          canTurn: canTurnPage(),
          now,
        });
        if (result.scrollDelta) scrollLongImage(result.scrollDelta);
        if (result.turn !== 0) turn(result.turn);
        return;
      }
      if (event.deltaY) turn(Math.sign(event.deltaY));
    },
    { capture: true, passive: false }
  );
  win.addEventListener("resize", () => {
    viewportWidth = doc.documentElement.clientWidth;
    viewportHeight = doc.documentElement.clientHeight;
    if (!panel.hidden) schedulePosition();
  });
  win.addEventListener("blur", () => {
    resetHold();
    setModifier(false);
    setAltHeld(false);
  });
  doc.addEventListener("visibilitychange", () => {
    if (doc.hidden) {
      resetHold();
      setModifier(false);
      setAltHeld(false);
    }
  });

  function translate() {
    labelButton(counter, i18n.t("next"));
    updateFullscreenButton();
    labelButton(download, i18n.t("downloadTooltip"));
    spinner.setAttribute("aria-label", i18n.t("loading"));
    progress.setAttribute("aria-label", i18n.t("loading"));
    labelButton(retry, i18n.t("retry"));
    downloadText.textContent = i18n.t(downloadState);
    for (const item of mediaActions) setMediaActionText(item);
    updateMeta();
  }
  i18n.subscribe(translate);
  let lastHoverDelay = options.settings().hoverDelay;
  options.subscribeSettings(() => {
    const currentSettings = options.settings();
    decoded.setMaxSize(getDecodedCacheCapacity(getPreloadCount()));
    if (!currentSettings.enablePreview) {
      dismiss();
    } else if (currentSettings.hoverDelay !== lastHoverDelay && !session) {
      win.clearTimeout(hoverTimer);
      hover?.abort();
      target = targetId = null;
    }
    lastHoverDelay = currentSettings.hoverDelay;
    updateMeta();
    if (!panel.hidden) position();
  });
  translate();

  return {
    dismiss,
    stopCustomMedia() {
      if (disposeMedia) fallbackToStatic();
    },
  };
}
