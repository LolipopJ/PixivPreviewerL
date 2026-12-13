import type { DockButtonIcon, UiHost } from "@previewer/core/host";
import { labelButton } from "@previewer/core/host";
import {
  downloadIcon,
  retryIcon,
  stopIcon,
  trashIcon,
} from "@previewer/core/host/icons";
import type { I18n } from "@previewer/core/i18n";
import { rafThrottle } from "@previewer/core/infra/debounce";
import { addShadowStyle } from "@previewer/core/infra/dom";
import { formatBytes } from "@previewer/core/infra/format";

import type { DownloadManager, DownloadRecord } from "#downloads-manager";
import { canRetry, isRetryable } from "#downloads-manager";

const buttonCss = `
  #pp-downloads-button svg { width: 20px; height: 20px; }
  #pp-downloads-button[data-active="true"] svg { animation: pp-download-bounce 1s ease-in-out infinite; }
  #pp-downloads-button .pp-download-count {
    position: absolute; top: 0; right: 0; box-sizing: border-box;
    display: flex; align-items: center; justify-content: center;
    min-width: 18px; height: 18px; padding: 0 4px;
    border: 2px solid #fff; border-radius: 9px;
    background: #0096fa; color: #fff; font: 700 11px/14px sans-serif;
  }
  #pp-downloads-button .pp-download-count[hidden] { display: none; }
  #pp-downloads-button[data-attention="true"]::after {
    content: ""; position: absolute; bottom: 3px; right: 3px;
    width: 10px; height: 10px; border-radius: 50%; background: #e53935;
    border: 2px solid #fff;
  }
  @keyframes pp-download-bounce { 0%, 100% { transform: translateY(-3px); } 50% { transform: translateY(3px); } }
  @media (prefers-reduced-motion: reduce) {
    #pp-downloads-button[data-active="true"] svg { animation: none; }
  }
`;

const panelCss = `
  #pp-downloads-panel {
    --pp-download-bg: #fff; --pp-download-fg: #222; --pp-download-muted: #666;
    --pp-download-border: #ddd; --pp-download-action: #006eb8;
    --pp-download-danger: #d32f2f; --pp-download-danger-hover: rgba(211, 47, 47, .12);
    position: fixed; z-index: 100000; display: flex; flex-direction: column;
    pointer-events: auto;
    width: min(380px, calc(100vw - 24px)); max-height: min(480px, calc(100vh - 24px));
    box-sizing: border-box; border: 1px solid var(--pp-download-border);
    border-radius: 12px; background: var(--pp-download-bg); color: var(--pp-download-fg);
    box-shadow: 0 8px 32px #0003; font: 14px/1.5 sans-serif;
  }
  #pp-downloads-panel[hidden], #pp-downloads-panel [hidden] { display: none; }
  #pp-downloads-panel header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; }
  #pp-downloads-panel h2 { margin: 0; font-size: 16px; color: inherit; }
  #pp-downloads-panel button { border: 0; background: transparent; color: var(--pp-download-action); cursor: pointer; padding: 8px; font: inherit; }
  #pp-downloads-panel button:disabled { color: var(--pp-download-muted); opacity: .6; cursor: default; }
  #pp-downloads-panel button:focus-visible, #pp-downloads-panel a:focus-visible, #pp-downloads-panel summary:focus-visible { outline: 2px solid var(--pp-download-action); outline-offset: 2px; }
  #pp-downloads-panel .pp-download-summary { margin: 0; padding: 0 16px 4px; color: var(--pp-download-muted); }
  #pp-downloads-panel .pp-download-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; padding: 0 8px 8px; }
  #pp-downloads-panel .pp-download-actions button { font-size: 12px; }
  #pp-downloads-panel .pp-download-menu { position: relative; margin-left: auto; }
  #pp-downloads-panel .pp-download-menu summary {
    display: flex; align-items: center; justify-content: center; list-style: none;
    width: 32px; height: 32px; border-radius: 50%; color: var(--pp-download-action);
    cursor: pointer; font-size: 24px; line-height: 1;
  }
  #pp-downloads-panel .pp-download-menu summary::-webkit-details-marker { display: none; }
  #pp-downloads-panel .pp-download-menu summary:hover,
  #pp-downloads-panel .pp-download-menu[open] summary,
  #pp-downloads-panel .pp-download-menu-content button:not(:disabled):hover { background: rgba(0, 150, 250, .12); }
  #pp-downloads-panel .pp-download-menu-content {
    position: absolute; z-index: 1; top: calc(100% + 4px); right: 0;
    min-width: max-content; padding: 4px; border: 1px solid var(--pp-download-border);
    border-radius: 8px; background: var(--pp-download-bg); box-shadow: 0 4px 16px #0003;
  }
  #pp-downloads-panel .pp-download-menu-content button { display: block; width: 100%; border-radius: 4px; text-align: left; }
  #pp-downloads-panel ul { list-style: none; margin: 0; padding: 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  #pp-downloads-panel li { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-top: 1px solid var(--pp-download-border); }
  #pp-downloads-panel .pp-download-info { flex: 1; min-width: 0; }
  #pp-downloads-panel a { display: block; color: var(--pp-download-fg); overflow-wrap: anywhere; text-decoration: none; }
  #pp-downloads-panel a:hover { text-decoration: underline; }
  #pp-downloads-panel small { display: block; color: var(--pp-download-muted); overflow-wrap: anywhere; }
  #pp-downloads-panel .pp-download-thumb {
    flex-shrink: 0; width: 48px; height: 48px; border-radius: 8px;
    background: var(--pp-download-border); object-fit: cover;
  }
  #pp-downloads-panel .pp-download-thumb[hidden] { display: none; }
  .pp-download-preview {
    position: fixed; z-index: 100001; max-width: min(360px, 45vw);
    max-height: 60vh; border-radius: 8px; background: #fff;
    box-shadow: 0 8px 32px #0005; pointer-events: none;
  }
  #pp-downloads-panel progress {
    display: block; width: 100%; height: 6px; margin-top: 8px;
    appearance: none; -webkit-appearance: none;
    border: 0; border-radius: 3px; overflow: hidden;
    background: var(--pp-download-border); accent-color: #0096fa;
  }
  #pp-downloads-panel progress::-webkit-progress-bar {
    background: transparent; border-radius: 3px;
  }
  #pp-downloads-panel progress::-webkit-progress-value {
    background: #0096fa; border-radius: 3px;
  }
  #pp-downloads-panel progress:indeterminate {
    background-image: linear-gradient(90deg, #0096fa, #0096fa);
    background-size: 35% 100%;
    background-repeat: no-repeat;
    background-position: 0% 0;
    animation: pp-download-indeterminate 1.2s ease-in-out infinite alternate;
  }
  #pp-downloads-panel progress:indeterminate::-webkit-progress-value {
    background: transparent;
  }
  @keyframes pp-download-indeterminate {
    0% { background-position: 0% 0; }
    100% { background-position: 100% 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    #pp-downloads-panel progress:indeterminate {
      animation: none;
      background-position: 50% 0;
    }
  }
  #pp-downloads-panel .pp-download-icon {
    display: inline-flex; align-items: center; justify-content: center;
    flex-shrink: 0; width: 32px; height: 32px; padding: 6px; border-radius: 50%;
  }
  #pp-downloads-panel .pp-download-icon:not([hidden]) + .pp-download-icon:not([hidden]) { margin-left: -8px; }
  #pp-downloads-panel .pp-download-icon:hover { background: rgba(0, 150, 250, .12); }
  #pp-downloads-panel .pp-download-icon svg { display: block; width: 18px; height: 18px; }
  #pp-downloads-panel .pp-download-icon[hidden] { display: none; }
  #pp-downloads-panel .pp-download-abort, #pp-downloads-panel .pp-download-remove { color: var(--pp-download-danger); }
  #pp-downloads-panel .pp-download-abort:hover, #pp-downloads-panel .pp-download-remove:hover { background: var(--pp-download-danger-hover); }
  @media (prefers-color-scheme: dark) {
    #pp-downloads-panel { --pp-download-bg: #222; --pp-download-fg: #eee;
      --pp-download-muted: #bbb; --pp-download-border: #444; --pp-download-action: #72c5ff;
      --pp-download-danger: #ff6b6b; --pp-download-danger-hover: rgba(255, 107, 107, .16); }
    .pp-download-preview { background: #222; }
  }
`;

function failedDownload(record: DownloadRecord) {
  return (
    !record.generated &&
    (record.status === "failed" || record.status === "cancelled")
  );
}

export interface DownloadPanelOptions {
  onOpen?: () => void;
  /** 自定义浮动栏按钮的内容；不传时使用内置下载图标。 */
  icon?: DockButtonIcon;
  /** 提供记录对应的缩略图与预览大图地址；提供后列表显示缩略图，悬浮时预览大图。 */
  recordImages?: (
    record: DownloadRecord
  ) => { thumbnail: string; preview: string } | undefined;
}

export function mountDownloadPanel(
  host: UiHost,
  manager: DownloadManager,
  i18n: I18n,
  options: DownloadPanelOptions = {}
) {
  addShadowStyle(host.dockRoot, buttonCss);
  addShadowStyle(host.root, panelCss);
  const doc = host.root.ownerDocument;
  const win = doc.defaultView!;
  const toggle = host.addDockButton(
    i18n.t("downloads"),
    options.icon ?? downloadIcon
  );
  toggle.id = "pp-downloads-button";
  toggle.setAttribute("aria-haspopup", "dialog");
  toggle.setAttribute("aria-expanded", "false");
  const count = doc.createElement("span");
  count.className = "pp-download-count";
  count.setAttribute("aria-hidden", "true");
  toggle.append(count);

  const panel = doc.createElement("div");
  panel.id = "pp-downloads-panel";
  panel.setAttribute("role", "dialog");
  panel.hidden = true;
  const title = doc.createElement("h2");
  title.id = "pp-downloads-heading";
  panel.setAttribute("aria-labelledby", title.id);
  toggle.setAttribute("aria-controls", panel.id);
  const header = doc.createElement("header");
  const summary = doc.createElement("p");
  summary.className = "pp-download-summary";
  const actions = doc.createElement("div");
  actions.className = "pp-download-actions";
  const menu = doc.createElement("details");
  menu.className = "pp-download-menu";
  const more = doc.createElement("summary");
  more.textContent = "⋯";
  const menuContents = doc.createElement("div");
  menuContents.className = "pp-download-menu-content";
  const list = doc.createElement("ul");

  const preview = options.recordImages ? doc.createElement("img") : undefined;
  let previewAnchor: HTMLElement | undefined;
  if (preview) {
    preview.className = "pp-download-preview";
    preview.alt = "";
    preview.decoding = "async";
    preview.hidden = true;
    preview.addEventListener("load", () => {
      if (!previewAnchor) return;
      preview.hidden = false;
      positionPreview();
    });
    host.root.append(preview);
  }

  let records: DownloadRecord[] = [];
  let retryingFailed = false;
  let formatterLocale: string | undefined;
  let dateFormatter: Intl.DateTimeFormat | undefined;
  const rows = new Map<string, ReturnType<typeof createRow>>();

  function formatTime(timestamp: number) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return date.toString();
    if (formatterLocale !== i18n.locale || !dateFormatter) {
      formatterLocale = i18n.locale;
      dateFormatter = new Intl.DateTimeFormat(formatterLocale, {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    }
    return dateFormatter.format(date);
  }

  function button(run: () => void) {
    const action = doc.createElement("button");
    action.type = "button";
    action.addEventListener("click", run);
    return action;
  }

  function iconButton(icon: string, className: string, run: () => void) {
    const action = button(run);
    action.className = "pp-download-icon " + className;
    action.innerHTML = icon;
    return action;
  }

  function hidePreview() {
    previewAnchor = undefined;
    if (preview) preview.hidden = true;
  }

  function positionPreview() {
    if (!preview || !previewAnchor) return;
    const anchor = previewAnchor.getBoundingClientRect();
    const { width, height } = preview.getBoundingClientRect();
    let left = anchor.left - width - 12;
    if (left < 12) left = anchor.right + 12;
    preview.style.left =
      Math.max(12, Math.min(left, win.innerWidth - width - 12)) + "px";
    preview.style.top =
      Math.max(
        12,
        Math.min(
          anchor.top + anchor.height / 2 - height / 2,
          win.innerHeight - height - 12
        )
      ) + "px";
  }

  function showPreview(url: string, anchor: HTMLElement) {
    if (!preview) return;
    previewAnchor = anchor;
    if (preview.getAttribute("src") !== url) {
      preview.hidden = true;
      preview.src = url;
      return;
    }
    if (preview.complete && preview.naturalWidth > 0) {
      preview.hidden = false;
      positionPreview();
    }
  }

  function createRow(id: string) {
    const item = doc.createElement("li");
    const info = doc.createElement("div");
    info.className = "pp-download-info";
    const link = doc.createElement("a");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const status = doc.createElement("small");
    const progress = doc.createElement("progress");
    progress.max = 100;
    info.append(link, status, progress);
    const thumb = options.recordImages ? doc.createElement("img") : undefined;
    if (thumb) {
      thumb.className = "pp-download-thumb";
      thumb.alt = "";
      thumb.loading = "lazy";
      thumb.decoding = "async";
      thumb.hidden = true;
      item.append(thumb);
    }
    const abort = iconButton(stopIcon, "pp-download-abort", () =>
      manager.cancel(id)
    );
    const retry = iconButton(retryIcon, "pp-download-retry", () => {
      void manager.retry(id);
    });
    const remove = iconButton(trashIcon, "pp-download-remove", () => {
      void manager.removeRecord(id);
    });
    item.append(info, abort, retry, remove);
    const row = {
      item,
      link,
      status,
      progress,
      abort,
      retry,
      remove,
      thumb,
      record: undefined as DownloadRecord | undefined,
    };
    thumb?.addEventListener("pointerenter", (event) => {
      const images = row.record && options.recordImages?.(row.record);
      if (event.pointerType === "mouse" && images)
        showPreview(images.preview, thumb);
    });
    thumb?.addEventListener("pointerleave", hidePreview);
    return row;
  }

  function drawRow(row: ReturnType<typeof createRow>, record: DownloadRecord) {
    row.record = record;
    const running = record.status === "downloading";
    const local = running && manager.isLocal(record.id);
    const retryable = isRetryable(record);
    const removable =
      retryable ||
      (record.generated === true &&
        !running &&
        record.status !== "completed" &&
        record.status !== "sent");
    const images = options.recordImages?.(record);
    if (row.thumb) {
      row.thumb.hidden = !images;
      if (images && row.thumb.getAttribute("src") !== images.thumbnail) {
        hidePreview();
        row.thumb.src = images.thumbnail;
      }
    }
    row.link.href = manager.resolveRecordLink?.(record) ?? record.url;
    row.link.textContent = record.filename;
    row.abort.hidden = !local;
    row.retry.hidden = !canRetry(record);
    row.remove.hidden = !removable;
    labelButton(row.abort, i18n.format("abortDownload", record.filename));
    labelButton(row.retry, i18n.format("retryDownload", record.filename));
    labelButton(row.remove, i18n.format("removeDownload", record.filename));
    row.progress.hidden = !running;

    switch (record.status) {
      case "downloading": {
        row.progress.setAttribute(
          "aria-label",
          i18n.format("downloadProgress", record.filename)
        );
        let progressText = formatBytes(record.loaded);
        if (record.progress !== undefined) {
          const percent = Math.min(
            100,
            Math.max(0, Math.round(record.progress))
          );
          row.progress.value = percent;
          progressText = `${percent}%`;
        } else if (
          typeof record.total === "number" &&
          Number.isFinite(record.total) &&
          record.total > 0
        ) {
          const percent = Math.min(
            100,
            Math.max(0, Math.floor((record.loaded / record.total) * 100))
          );
          row.progress.value = percent;
          progressText = `${percent}% · ${progressText} / ${formatBytes(record.total)}`;
        } else {
          row.progress.removeAttribute("value");
        }
        row.status.textContent = i18n.format(
          local ? "downloadingHere" : "downloadingElsewhere",
          progressText
        );
        break;
      }
      case "completed":
      case "sent": {
        const parts = [
          i18n.t(record.status === "sent" ? "sentToBrowser" : "completed"),
          formatBytes(record.loaded),
        ];
        if (record.completedAt !== undefined)
          parts.push(formatTime(record.completedAt));
        row.status.textContent = parts.join(" · ");
        break;
      }
      case "interrupted":
        row.status.textContent = i18n.t("interrupted");
        break;
      case "failed":
      case "cancelled":
        row.status.textContent = i18n.format(
          "downloadFailed",
          i18n.t(
            record.status === "cancelled"
              ? "cancelled"
              : record.error === "timeout"
                ? "timeout"
                : "downloadNetworkError"
          )
        );
        break;
    }
  }

  const closeButton = button(() => close(true));
  const clear = button(() => {
    void manager.remove("completed");
  });
  const retry = button(async () => {
    if (retryingFailed) return;
    const failed = records.filter(failedDownload);
    retryingFailed = true;
    retry.disabled = true;
    try {
      await Promise.allSettled(failed.map(({ id }) => manager.retry(id)));
    } finally {
      retryingFailed = false;
      retry.disabled = !records.some(failedDownload);
    }
  });
  const dismiss = button(() => {
    void manager.remove("retryable");
    menu.open = false;
  });

  function positionPanel() {
    if (panel.hidden) return;
    const anchor = toggle.getBoundingClientRect();
    const { width, height } = panel.getBoundingClientRect();
    const left = Math.max(
      12,
      Math.min(anchor.left - width - 12, win.innerWidth - width - 12)
    );
    const top = Math.max(
      12,
      Math.min(anchor.bottom - height, win.innerHeight - height - 12)
    );
    panel.style.left = left + "px";
    panel.style.top = top + "px";
  }

  function draw() {
    const active = records.filter(
      ({ status }) => status === "downloading"
    ).length;
    const attention = records.filter(isRetryable).length;
    const completed = records.filter(
      ({ status }) => status === "completed" || status === "sent"
    ).length;
    count.textContent = String(active);
    count.hidden = active === 0;
    toggle.dataset.active = String(active > 0);
    toggle.dataset.attention = String(attention > 0);
    toggle.setAttribute("aria-busy", String(active > 0));
    if (panel.hidden) return;

    clear.disabled = completed === 0;
    retry.disabled = retryingFailed || !records.some(failedDownload);
    dismiss.disabled = attention === 0;
    summary.textContent = records.length
      ? i18n.format("downloadSummary", active, completed, attention)
      : i18n.t("noDownloads");

    const focused = host.root.activeElement;
    const focusedRow = focused?.closest("li");
    const focusedIndex = focusedRow
      ? Array.from(list.children).indexOf(focusedRow)
      : -1;
    const ids = new Set(records.map(({ id }) => id));
    for (const [id, row] of rows) {
      if (ids.has(id)) continue;
      row.item.remove();
      rows.delete(id);
      if (row.thumb === previewAnchor) hidePreview();
    }
    let existing = list.firstElementChild;
    for (const record of records) {
      let row = rows.get(record.id);
      if (!row) {
        row = createRow(record.id);
        rows.set(record.id, row);
      }
      drawRow(row, record);
      if (existing === row.item) existing = existing.nextElementSibling;
      else list.insertBefore(row.item, existing);
    }
    if (focusedIndex >= 0 && focused && !focusedRow?.isConnected) {
      const next =
        list.children[Math.min(focusedIndex, list.children.length - 1)];
      const control =
        next?.querySelector<HTMLElement>(".pp-download-remove:not([hidden])") ??
        next?.querySelector("a") ??
        closeButton;
      control.focus({ preventScroll: true });
    }
  }

  const scheduleDraw = rafThrottle(draw, win, { leading: true });

  function translate() {
    labelButton(toggle, i18n.t("downloads"));
    title.textContent = i18n.t("downloads");
    closeButton.textContent = i18n.t("close");
    labelButton(closeButton, i18n.t("closeDownloads"));
    clear.textContent = i18n.t("clearCompleted");
    clear.title = i18n.t("clearCompletedHelp");
    retry.textContent = retry.title = i18n.t("retryFailed");
    more.title = i18n.t("moreActions");
    more.setAttribute("aria-label", more.title);
    dismiss.textContent = i18n.t("clearRetryable");
    dismiss.title = i18n.t("clearRetryableHelp");
    list.setAttribute("aria-label", i18n.t("downloadList"));
    scheduleDraw.cancel();
    draw();
  }

  function close(restoreFocus = false) {
    menu.open = false;
    hidePreview();
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (restoreFocus) toggle.focus();
  }

  header.append(title, closeButton);
  menuContents.append(dismiss);
  menu.append(more, menuContents);
  actions.append(clear, retry, menu);
  panel.append(header, summary, actions, list);
  host.root.append(panel);

  toggle.addEventListener("click", () => {
    if (!panel.hidden) {
      close();
      return;
    }
    options.onOpen?.();
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    scheduleDraw.cancel();
    draw();
    positionPanel();
    closeButton.focus();
  });
  doc.addEventListener("click", (event) => {
    if (!event.isTrusted || panel.hidden) return;
    const path = event.composedPath();
    if (!path.includes(menu)) menu.open = false;
    if (!path.includes(panel) && !path.includes(toggle)) close();
  });
  doc.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || panel.hidden) return;
    event.preventDefault();
    if (menu.open) {
      menu.open = false;
      more.focus();
    } else {
      close(true);
    }
  });
  const schedulePositionPanel = rafThrottle(() => {
    positionPanel();
    if (preview && previewAnchor && !preview.hidden) positionPreview();
  }, win);
  new ResizeObserver(schedulePositionPanel).observe(panel, {
    box: "border-box",
  });
  list.addEventListener("scroll", hidePreview, { passive: true });
  win.addEventListener("resize", hidePreview);
  win.addEventListener("resize", schedulePositionPanel);
  manager.subscribe((snapshot) => {
    records = snapshot;
    scheduleDraw();
  });
  i18n.subscribe(translate);
  translate();
}
