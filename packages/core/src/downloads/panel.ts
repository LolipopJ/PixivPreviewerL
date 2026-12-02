import type { UiHost } from "@previewer/core/host";
import { labelButton } from "@previewer/core/host";
import type { I18n } from "@previewer/core/i18n";
import { addShadowStyle } from "@previewer/core/infra/dom";

import type { DownloadManager, DownloadRecord } from "./manager";
import { isRetryable } from "./manager";

const css = `
  .download-badge {
    min-width: 16px;
    padding: 0 3px;
    position: absolute;
    top: -4px;
    right: -5px;
    border-radius: 10px;
    background: var(--ui-accent);
    color: var(--ui-surface);
    font-size: 11px;
  }
  .download-error-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    position: absolute;
    top: 1px;
    left: 1px;
    background: var(--ui-danger);
  }
  .download-summary { color: var(--ui-muted); }
  .download-records { list-style: none; padding: 0; margin: 12px 0; }
  .download-records li { padding: 8px 0; border-block-start: 1px solid var(--ui-edge); display: grid; gap: 4px; overflow-wrap: anywhere; }
  .download-records a { color: var(--ui-accent); }
  .download-records progress { width: 100%; accent-color: var(--ui-accent); }
  .download-actions { display: flex; gap: 4px; }
`;

export function mountDownloadPanel(
  host: UiHost,
  manager: DownloadManager,
  i18n: I18n
) {
  addShadowStyle(host.root, css);
  const doc = host.root.ownerDocument;
  const toggle = host.addDockButton(i18n.t("downloads"), "↓");
  const count = doc.createElement("span");
  count.className = "download-badge";
  count.setAttribute("aria-hidden", "true");
  const dot = doc.createElement("span");
  dot.className = "download-error-dot";
  dot.setAttribute("aria-hidden", "true");
  toggle.append(count, dot);

  const panel = doc.createElement("section");
  panel.className = "panel download-panel";
  panel.id = "previewer-downloads";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "previewer-downloads-title");
  toggle.setAttribute("aria-controls", panel.id);
  panel.hidden = true;
  panel.tabIndex = -1;
  const title = doc.createElement("h2");
  title.id = "previewer-downloads-title";
  const header = doc.createElement("header");
  const summary = doc.createElement("p");
  summary.className = "download-summary";
  const list = doc.createElement("ul");
  list.className = "download-records";
  const footer = doc.createElement("footer");
  let records: DownloadRecord[] = [];

  function button(label: string, run: () => void, actionId = label) {
    const action = doc.createElement("button");
    action.type = "button";
    action.textContent = i18n.t(label);
    action.dataset.action = actionId;
    action.addEventListener("click", run);
    return action;
  }

  function draw() {
    const running = records.filter((record) => record.status === "downloading");
    const retryable = records.filter(isRetryable);
    const completed = records.length - running.length - retryable.length;
    count.textContent = String(running.length);
    count.hidden = running.length === 0;
    dot.hidden = retryable.length === 0;
    labelButton(
      toggle,
      i18n.t("downloads") + (running.length ? " (" + running.length + ")" : "")
    );
    if (panel.hidden) return;
    const focused = (host.root.activeElement as HTMLElement | null)?.dataset
      .action;
    title.textContent = i18n.t("downloads");
    summary.textContent = records.length
      ? [
          running.length + " " + i18n.t("downloading"),
          completed + " " + i18n.t("completed"),
          retryable.length + " " + i18n.t("retryable"),
        ].join(" · ")
      : i18n.t("noDownloads");
    header.replaceChildren(
      title,
      button("close", () => show(false))
    );

    list.replaceChildren(
      ...records.map((record) => {
        const row = doc.createElement("li");
        const href = manager.resolveRecordLink?.(record);
        if (href) {
          const link = doc.createElement("a");
          link.href = href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = record.filename;
          row.append(link);
        } else {
          row.append(record.filename);
        }
        const status = doc.createElement("span");
        status.textContent = i18n.t(
          record.error === "timeout" ? "timeout" : record.status
        );
        row.append(status);
        const actions = doc.createElement("div");
        actions.className = "download-actions";
        if (record.status === "downloading") {
          const bar = doc.createElement("progress");
          bar.setAttribute("aria-label", i18n.t("downloading"));
          if (record.total) {
            bar.max = record.total;
            bar.value = record.loaded;
            status.textContent +=
              " " +
              Math.min(100, Math.floor((record.loaded / record.total) * 100)) +
              "%";
          }
          row.append(bar);
          if (manager.isLocal(record.id)) {
            actions.append(
              button(
                "cancel",
                () => manager.cancel(record.id),
                "cancel" + record.id
              )
            );
          }
        } else {
          if (isRetryable(record))
            actions.append(
              button(
                "retry",
                () => {
                  void manager.retry(record.id);
                },
                "retry" + record.id
              )
            );
          actions.append(
            button(
              "remove",
              () => {
                void manager.remove(
                  record.status === "completed" ? "completed" : "retryable",
                  record.id
                );
              },
              "remove" + record.id
            )
          );
        }
        if (actions.childElementCount) row.append(actions);
        return row;
      })
    );

    const clear = button("clearCompleted", () => {
      void manager.remove("completed");
    });
    clear.disabled = completed === 0;
    const retryAll = button("retryAll", () => {
      void (async () => {
        for (const record of retryable) await manager.retry(record.id);
      })();
    });
    const dismiss = button("clearRetryable", () => {
      void manager.remove("retryable");
    });
    retryAll.disabled = dismiss.disabled = retryable.length === 0;
    footer.replaceChildren(clear, retryAll, dismiss);
    if (focused)
      Array.from(panel.querySelectorAll("button"))
        .find((action) => action.dataset.action === focused)
        ?.focus();
  }

  function show(open: boolean, restore = true) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      draw();
      panel.focus();
    } else if (restore) {
      toggle.focus();
    }
  }

  panel.append(header, summary, list, footer);
  host.root.append(panel);
  toggle.setAttribute("aria-expanded", "false");
  toggle.addEventListener("click", () => show(panel.hidden === true));
  doc.addEventListener("pointerdown", (event) => {
    if (
      !panel.hidden &&
      !event.composedPath().includes(panel) &&
      !event.composedPath().includes(toggle)
    ) {
      show(false, false);
    }
  });
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      show(false);
    }
  });
  manager.subscribe((snapshot) => {
    records = snapshot;
    draw();
  });
  i18n.subscribe(draw);
}
