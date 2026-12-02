import type {
  DownloadInput,
  DownloadManager,
  DownloadRecord,
} from "@previewer/core/downloads";
import type { UiHost } from "@previewer/core/host";
import { labelButton } from "@previewer/core/host";
import type { I18n } from "@previewer/core/i18n";
import { addShadowStyle } from "@previewer/core/infra/dom";
import { createLru } from "@previewer/core/infra/lru";
import type { SettingField } from "@previewer/core/settings";

import { previewStyle } from "./styles";

export const previewSettings = [
  {
    key: "enablePreview",
    kind: "boolean",
    defaultValue: true,
    group: "preview",
  },
  {
    key: "hoverDelay",
    kind: "number",
    defaultValue: 250,
    min: 0,
    max: 5_000,
    unit: "ms",
    group: "preview",
  },
  {
    key: "holdDelay",
    kind: "number",
    defaultValue: 450,
    min: 100,
    max: 5_000,
    unit: "ms",
    group: "preview",
  },
  {
    key: "overlayDelay",
    kind: "number",
    defaultValue: 150,
    min: 0,
    max: 5_000,
    unit: "ms",
    group: "preview",
  },
  {
    key: "downloadNoticeMs",
    kind: "number",
    defaultValue: 1_500,
    min: 0,
    max: 10_000,
    unit: "ms",
    group: "preview",
  },
  {
    key: "showFavoriteCount",
    kind: "boolean",
    defaultValue: true,
    group: "preview",
  },
] as const satisfies readonly SettingField[];

interface PreviewSettings {
  enablePreview: boolean;
  hoverDelay: number;
  holdDelay: number;
  overlayDelay: number;
  downloadNoticeMs: number;
  showFavoriteCount: boolean;
}

export interface PreviewGalleryItem {
  originalUrl: string;
  previewUrl?: string;
  filename?: string;
  directory?: string;
  recordLink?: string;
  loadImage?: (signal: AbortSignal) => Promise<HTMLImageElement | undefined>;
}

export interface PreviewGallery {
  id: string;
  items: PreviewGalleryItem[];
  initialIndex?: number;
}

export interface PreviewMeta {
  favorite?: { count: number; favorited: boolean };
  badges?: { text: string; tone?: "neutral" | "accent" | "danger" | "info" }[];
  tags?: { name: string; label?: string }[];
}

export interface PreviewAdapter<Target extends Element = Element> {
  findTarget(eventTarget: EventTarget | null): Target | null;
  getTargetId(target: Target): string | null;
  resolveGallery(
    target: Target,
    signal: AbortSignal
  ): PreviewGallery | null | Promise<PreviewGallery | null>;
  loadMeta?(
    target: Target,
    galleryId: string,
    signal: AbortSignal
  ): Promise<PreviewMeta | null>;
  renderCustomMedia?(context: {
    galleryId: string;
    container: HTMLElement;
    signal: AbortSignal;
    onReady: (width: number, height: number) => void;
    onError: () => void;
  }): (() => void) | false;
  onHoverTarget?(target: Target): void;
}

interface Options {
  settings(): Readonly<PreviewSettings>;
  subscribeSettings(listener: () => void): void;
  download?: DownloadManager["start"];
}

interface GallerySession {
  gallery: PreviewGallery;
  signal: AbortSignal;
  pending: Map<string, Promise<HTMLImageElement | undefined>>;
  index: number;
  meta?: PreviewMeta | null;
}

function calculatePosition(
  x: number,
  y: number,
  width: number,
  height: number,
  vw: number,
  vh: number
) {
  const margin = 8;
  const gap = 16;
  const directions = [
    [vw - x - gap - margin, vh - y - gap - margin, 1, 1],
    [x - gap - margin, vh - y - gap - margin, -1, 1],
    [vw - x - gap - margin, y - gap - margin, 1, -1],
    [x - gap - margin, y - gap - margin, -1, -1],
  ];
  let bestScale = 0;
  let result = { left: margin, top: margin, width: 1, height: 1 };
  for (const [availableW, availableH, directionX, directionY] of directions) {
    const scale = Math.min(1, availableW / width, availableH / height);
    if (scale <= bestScale) continue;
    bestScale = scale;
    const renderedW = Math.max(1, width * scale);
    const renderedH = Math.max(1, height * scale);
    result = {
      left: directionX > 0 ? x + gap : x - gap - renderedW,
      top: directionY > 0 ? y + gap : y - gap - renderedH,
      width: renderedW,
      height: renderedH,
    };
  }
  return result;
}

export function createPreviewEngine<Target extends Element>(
  host: UiHost,
  adapter: PreviewAdapter<Target>,
  i18n: I18n,
  options: Options
) {
  addShadowStyle(host.root, previewStyle);
  const doc = host.root.ownerDocument;
  const win = doc.defaultView!;
  const decoded = createLru<HTMLImageElement>(12);
  const visitedPages = createLru<number>(300);
  const panel = doc.createElement("section");
  panel.className = "hover-preview";
  panel.hidden = true;

  function layer(className: string) {
    const div = doc.createElement("div");
    div.className = className;
    return div;
  }
  function button(text: string) {
    const control = doc.createElement("button");
    control.type = "button";
    control.textContent = text;
    return control;
  }

  const stage = layer("preview-stage");
  const custom = layer("preview-custom");
  const loading = layer("preview-loading");
  loading.setAttribute("role", "status");
  loading.hidden = true;
  const left = layer("preview-top-left");
  const meta = layer("preview-meta");
  const tags = layer("preview-tags");
  tags.hidden = true;
  left.append(meta, tags);
  const right = layer("preview-top-right");
  const previous = button("‹");
  const counter = button("");
  const next = button("›");
  const download = button("↓");
  right.append(previous, counter, next, download);
  panel.append(stage, custom, loading, left, right);
  const press = layer("preview-press-ring");
  press.hidden = true;
  host.root.append(panel, press);

  let target: Target | null = null;
  let targetId: string | null = null;
  let hover: AbortController | undefined;
  let page: AbortController | undefined;
  let disposeMedia: (() => void) | undefined;
  let session: GallerySession | undefined;
  let hoverTimer: number | undefined;
  let overlayTimer: number | undefined;
  let holdTimer: number | undefined;
  let holdAnimation: number | undefined;
  let noticeTimer: number | undefined;
  let pointerX = 0;
  let pointerY = 0;
  let originX = 0;
  let originY = 0;
  let width = 360;
  let height = 240;
  let modifier = false;
  let pinned = false;
  let suppressClick = false;
  let wheelAt = -Infinity;
  let image: HTMLImageElement | undefined;
  let downloadState: string | undefined;

  function position() {
    const bounds = calculatePosition(
      originX,
      originY,
      width,
      height,
      win.innerWidth,
      win.innerHeight
    );
    for (const [key, value] of Object.entries(bounds))
      panel.style.setProperty(key, value + "px");
  }

  function resetHold() {
    win.clearTimeout(holdTimer);
    if (holdAnimation !== undefined) win.cancelAnimationFrame(holdAnimation);
    holdTimer = holdAnimation = undefined;
    press.hidden = true;
  }

  function resetNotice() {
    win.clearTimeout(noticeTimer);
    downloadState = undefined;
    download.textContent = "↓";
    download.disabled = !image;
  }

  function clearPage() {
    page?.abort();
    disposeMedia?.();
    disposeMedia = undefined;
    custom.replaceChildren();
    custom.hidden = true;
    stage.hidden = false;
    win.clearTimeout(overlayTimer);
    loading.hidden = true;
    image = undefined;
    resetNotice();
  }

  function dismiss() {
    win.clearTimeout(hoverTimer);
    resetHold();
    clearPage();
    hover?.abort();
    target = targetId = null;
    session = undefined;
    stage.replaceChildren();
    meta.replaceChildren();
    pinned = false;
    panel.hidden = true;
    updateInteractive();
  }

  function updateInteractive() {
    panel.classList.toggle("interactive", modifier || pinned);
  }

  function updateMeta() {
    const data = session?.meta;
    meta.replaceChildren();
    function add(text: string, tone?: string, label?: string) {
      const badge = doc.createElement("span");
      badge.className = "preview-badge";
      badge.textContent = text;
      if (tone) badge.dataset.tone = tone;
      if (label) badge.setAttribute("aria-label", label);
      meta.append(badge);
    }
    if (data?.favorite && options.settings().showFavoriteCount) {
      const { count, favorited } = data.favorite;
      add(
        (favorited ? "♥ " : "♡ ") + count.toLocaleString(i18n.locale),
        favorited ? "danger" : undefined,
        i18n.t("favorite") + " " + count
      );
    }
    for (const badge of data?.badges ?? []) add(badge.text, badge.tone);
  }

  function load(item: PreviewGalleryItem, current: GallerySession) {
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
        if (loaded && !current.signal.aborted) decoded.set(key, loaded);
        return loaded;
      })
      .catch(() => undefined)
      .finally(() => current.pending.delete(key));
    current.pending.set(key, request);
    return request;
  }

  function showPage() {
    if (!session) return;
    clearPage();
    const current = session;
    const { gallery, index } = current;
    const item = gallery.items[index];
    const signal = (page = new AbortController()).signal;
    const multiple = gallery.items.length > 1;
    previous.hidden = next.hidden = counter.hidden = !multiple;
    counter.textContent = index + 1 + "/" + gallery.items.length;
    download.hidden = !options.download;
    download.disabled = true;

    function ready(w: number, h: number) {
      if (signal.aborted) return;
      win.clearTimeout(overlayTimer);
      loading.hidden = true;
      width = Math.max(1, w);
      height = Math.max(1, h);
      position();
      download.disabled = false;
    }

    function failed() {
      if (signal.aborted) return;
      win.clearTimeout(overlayTimer);
      loading.textContent = i18n.t("failed");
      loading.hidden = false;
    }

    loading.textContent = i18n.t("loading");
    overlayTimer = win.setTimeout(() => {
      loading.hidden = false;
    }, options.settings().overlayDelay);
    const cleanup = adapter.renderCustomMedia?.({
      galleryId: gallery.id,
      container: custom,
      signal,
      onReady: ready,
      onError: failed,
    });
    if (cleanup) {
      disposeMedia = cleanup;
      custom.hidden = false;
      stage.hidden = true;
      return;
    }

    void load(item, current).then((loaded) => {
      if (signal.aborted) return;
      if (!loaded) {
        failed();
        return;
      }
      image = loaded;
      stage.replaceChildren(loaded);
      ready(loaded.naturalWidth, loaded.naturalHeight);
      if (multiple) {
        const before =
          (index + gallery.items.length - 1) % gallery.items.length;
        const after = (index + 1) % gallery.items.length;
        for (const adjacent of new Set([before, after]))
          void load(gallery.items[adjacent], current);
      }
    });
  }

  function turn(direction: number) {
    if (!session || session.gallery.items.length < 2) return;
    const length = session.gallery.items.length;
    session.index = (session.index + direction + length) % length;
    visitedPages.set(session.gallery.id, session.index);
    showPage();
  }

  async function open(candidate: Target, current: AbortController) {
    try {
      const gallery = await adapter.resolveGallery(candidate, current.signal);
      if (
        current.signal.aborted ||
        !candidate.isConnected ||
        !gallery?.items.length
      )
        return;
      const preferred =
        visitedPages.get(gallery.id) ?? gallery.initialIndex ?? 0;
      const index = Math.min(gallery.items.length - 1, Math.max(0, preferred));
      session = { gallery, index, signal: current.signal, pending: new Map() };
      panel.hidden = false;
      width = 360;
      height = 240;
      position();
      showPage();
      void Promise.resolve()
        .then(() => adapter.loadMeta?.(candidate, gallery.id, current.signal))
        .then((data) => {
          if (!current.signal.aborted && session?.gallery === gallery) {
            session.meta = data;
            updateMeta();
          }
        })
        .catch(() => {});
    } catch {
      if (!current.signal.aborted) dismiss();
    }
  }

  function changeTarget(candidate: Target | null) {
    const id = candidate ? adapter.getTargetId(candidate) : null;
    if (candidate === target && id === targetId) return;
    dismiss();
    if (!candidate || id === null) return;
    target = candidate;
    targetId = id;
    const current = (hover = new AbortController());
    adapter.onHoverTarget?.(candidate);
    hoverTimer = win.setTimeout(() => {
      void open(candidate, current);
    }, options.settings().hoverDelay);
  }

  function setModifier(held: boolean) {
    if (held === modifier) return;
    modifier = held;
    updateInteractive();
    if (
      !modifier &&
      !pinned &&
      target &&
      adapter.findTarget(doc.elementFromPoint(pointerX, pointerY)) !== target
    )
      dismiss();
  }

  function updateButton(record: DownloadRecord) {
    if (record.status !== "downloading") return;
    const total = record.total;
    downloadState = total
      ? Math.min(100, Math.floor((record.loaded / total) * 100)) + "%"
      : "…";
    download.textContent = downloadState;
  }

  download.addEventListener("click", async () => {
    if (!page || !session || !options.download || download.disabled) return;
    const signal = page.signal;
    const item = session.gallery.items[session.index];
    const url = (item.loadImage && image?.src) || item.originalUrl;
    const file: DownloadInput = {
      url,
      filename: item.filename ?? new URL(url).pathname.split("/").pop()!,
      directory: item.directory,
      recordLink: item.recordLink,
    };
    download.disabled = true;
    download.textContent = "…";
    let status: string | undefined;
    try {
      status = await options.download(file, (record) => {
        if (!signal.aborted) updateButton(record);
      });
    } catch {
      status = "failed";
    }
    if (signal.aborted) return;
    downloadState =
      status === "completed" ? "downloaded" : (status ?? "downloading");
    download.textContent = i18n.t(downloadState);
    noticeTimer = win.setTimeout(() => {
      resetNotice();
      download.disabled = false;
    }, options.settings().downloadNoticeMs);
  });

  previous.addEventListener("click", () => turn(-1));
  next.addEventListener("click", () => turn(1));
  counter.addEventListener("click", () => turn(1));
  stage.addEventListener("click", (event) => {
    if (event.target === image) turn(1);
  });

  doc.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse" || !options.settings().enablePreview)
        return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      setModifier(event.ctrlKey || event.metaKey);
      if (pinned || (modifier && session)) return;
      originX = pointerX;
      originY = pointerY;
      changeTarget(adapter.findTarget(event.target));
      if (session) position();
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
      if (pinned && !event.composedPath().includes(panel)) {
        dismiss();
        return;
      }
      if (
        pinned ||
        modifier ||
        !session ||
        !target ||
        adapter.findTarget(event.target) !== target
      )
        return;

      const duration = options.settings().holdDelay;
      const started = win.performance.now();
      press.hidden = false;
      function draw(now: number) {
        const angle = Math.min(360, ((now - started) / duration) * 360);
        press.style.left = pointerX + "px";
        press.style.top = pointerY + "px";
        press.style.background =
          "conic-gradient(var(--ui-accent) " + angle + "deg, var(--ui-edge) 0)";
        holdAnimation = win.requestAnimationFrame(draw);
      }
      holdAnimation = win.requestAnimationFrame(draw);
      holdTimer = win.setTimeout(() => {
        resetHold();
        pinned = suppressClick = true;
        updateInteractive();
      }, duration);
    },
    true
  );

  doc.addEventListener("pointerup", resetHold, true);
  doc.addEventListener("pointercancel", resetHold, true);
  doc.addEventListener(
    "dragstart",
    (event) => {
      if (holdTimer !== undefined) event.preventDefault();
    },
    true
  );
  doc.addEventListener(
    "click",
    (event) => {
      if (!suppressClick || event.detail === 0) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true
  );

  doc.addEventListener("keydown", (event) => {
    if (event.key === "Control" || event.key === "Meta") setModifier(true);
    if (event.key === "Escape") {
      dismiss();
      return;
    }
    if (
      !session ||
      event.altKey ||
      event.defaultPrevented ||
      session.gallery.items.length < 2
    )
      return;
    if (
      event.composedPath()[0] instanceof Element &&
      (event.composedPath()[0] as Element).closest(
        ".panel, input, textarea, select, [contenteditable]"
      )
    )
      return;
    if (
      ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"].includes(event.key)
    ) {
      event.preventDefault();
      turn(event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1);
    }
  });
  doc.addEventListener("keyup", (event) => {
    if (event.key === "Control" || event.key === "Meta")
      setModifier(event.ctrlKey || event.metaKey);
  });
  doc.addEventListener(
    "wheel",
    (event) => {
      if (!session || session.gallery.items.length < 2 || !event.deltaY) return;
      if (
        !event.composedPath().includes(panel) &&
        adapter.findTarget(event.target) !== target
      )
        return;
      event.preventDefault();
      if (event.timeStamp - wheelAt < 120) return;
      wheelAt = event.timeStamp;
      turn(Math.sign(event.deltaY));
    },
    { capture: true, passive: false }
  );
  win.addEventListener("resize", () => {
    if (session) position();
  });
  win.addEventListener("blur", () => setModifier(false));

  function translate() {
    labelButton(previous, i18n.t("previous"));
    labelButton(next, i18n.t("next"));
    labelButton(counter, i18n.t("next"));
    labelButton(download, i18n.t("download"));
    if (downloadState && !downloadState.endsWith("%") && downloadState !== "…")
      download.textContent = i18n.t(downloadState);
    updateMeta();
  }
  i18n.subscribe(translate);
  options.subscribeSettings(() => {
    if (!options.settings().enablePreview) dismiss();
    updateMeta();
  });
  translate();
}
