import type { UiHost } from "@previewer/core/host";
import { addShadowStyle } from "@previewer/core/infra/dom";
import { onUrlChange } from "@previewer/core/infra/navigation";

const floatingDockSelector = '[data-slot="xds-dock"]';
const floatingWindowSelector =
  '[data-slot="xds-dock"] [data-slot="xds-dock-window"]';
const floatingNodeSelector = `${floatingDockSelector}, [data-slot="xds-dock-window"]`;

const dockRight = 28;
const dockBottom = 48;
const dockGap = 12;
const fallbackBackground = "rgba(0, 0, 0, .55)";
const transparentBackground =
  /^(?:transparent|rgba\(\s*0,\s*0,\s*0,\s*0\s*\))$/;

/** 宽屏沿用 X 右下角浮动按钮的尺寸、圆角与配色。 */
const nativeDockStyle = `
  :host([data-dock-placement="native"]) .dock { gap: 12px; }
  :host([data-dock-placement="native"]) .dock-button {
    width: var(--dock-size, 48px); height: var(--dock-size, 48px);
    margin-top: 0;
    border-radius: var(--dock-radius, 50%);
    background: var(--dock-bg, ${fallbackBackground});
    color: var(--dock-color, #fff);
    box-shadow: var(--dock-shadow, none);
  }
  :host([data-dock-placement="native"]) .dock-button:hover {
    background: var(--dock-hover-bg, rgba(0, 0, 0, .75));
  }
  :host([data-dock-placement="native"]) .dock-button:disabled,
  :host([data-dock-placement="native"]) .dock-button:disabled:hover {
    background: var(--dock-bg, ${fallbackBackground});
  }
`;

function hoverBackground(background: string) {
  const match = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(background);
  if (!match) return undefined;
  const channels = [Number(match[1]), Number(match[2]), Number(match[3])];
  const light =
    (channels[0] * 299 + channels[1] * 587 + channels[2] * 114) / 1000 > 140;
  const mix = (value: number) =>
    Math.round(light ? value * 0.94 : value + (255 - value) * 0.1);
  return `rgb(${channels.map(mix).join(", ")})`;
}

function isCompactWindow(windowEl: HTMLElement, rect: DOMRect) {
  return (
    windowEl.hasAttribute("data-closed") ||
    (rect.width <= 80 && Math.abs(rect.width - rect.height) <= 4)
  );
}

function findFloatingDock(
  windows: Iterable<HTMLElement>,
  doc: Document,
  page: Window
) {
  const viewportHeight = doc.documentElement.clientHeight;
  let position:
    | { element: HTMLElement; rect: DOMRect; style: CSSStyleDeclaration }
    | undefined;
  let launcher:
    | { element: HTMLElement; rect: DOMRect; style: CSSStyleDeclaration }
    | undefined;
  for (const windowEl of windows) {
    const rect = windowEl.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (rect.bottom <= 0 || rect.top >= viewportHeight) continue;
    const style = page.getComputedStyle(windowEl);
    if (style.visibility === "hidden") continue;
    if (!position || rect.top < position.rect.top) {
      position = { element: windowEl, rect, style };
    }
    if (
      isCompactWindow(windowEl, rect) &&
      (!launcher || rect.top < launcher.rect.top)
    ) {
      launcher = { element: windowEl, rect, style };
    }
  }
  return position ? { position, launcher } : undefined;
}

function containsFloatingDock(nodes: Iterable<Node>) {
  for (const node of nodes) {
    if (node.nodeType !== 1) continue;
    const element = node as Element;
    if (
      element.matches(floatingNodeSelector) ||
      element.querySelector(floatingNodeSelector) !== null
    ) {
      return true;
    }
  }
  return false;
}

function setVar(element: HTMLElement, name: string, value: string | undefined) {
  if (value === undefined) {
    if (element.style.getPropertyValue(name) !== "") {
      element.style.removeProperty(name);
    }
  } else if (element.style.getPropertyValue(name) !== value) {
    element.style.setProperty(name, value);
  }
}

/**
 * 宽屏把 Dock 放到 X 右下角 `xds-dock` 浮动窗口（Grok、聊天）上方并沿用其样式；
 * 找不到这些窗口时退回右下角的固定位置。
 */
export function mountNativeDock(host: UiHost, page: Window = window) {
  const doc = host.root.ownerDocument;
  const root = host.root.host as HTMLElement;
  addShadowStyle(host.dockRoot, nativeDockStyle);
  let timer: number | undefined;
  let observedAnchor: HTMLElement | null = null;
  let watchedDocks = new Set<Element>();
  let dockObserver: MutationObserver | undefined;
  let watchedWindows = new Set<HTMLElement>();
  let windowResizeObserver: ResizeObserver | undefined;

  const sameElements = <T extends Element>(a: Set<T>, b: Set<T>) =>
    a.size === b.size && Array.from(a).every((element) => b.has(element));

  const watchFloatingNodes = (windows: readonly HTMLElement[]) => {
    const nextDocks = new Set<Element>(
      doc.querySelectorAll(floatingDockSelector)
    );
    if (!sameElements(watchedDocks, nextDocks)) {
      dockObserver?.disconnect();
      dockObserver = undefined;
      watchedDocks = nextDocks;
      if (nextDocks.size > 0) {
        dockObserver = new MutationObserver(schedule);
        for (const dock of nextDocks) {
          dockObserver.observe(dock, {
            attributes: true,
            subtree: true,
            attributeFilter: [
              "class",
              "style",
              "hidden",
              "data-closed",
              "aria-expanded",
            ],
          });
        }
      }
    }

    const ResizeObserverCtor =
      (page as Window & { ResizeObserver?: typeof ResizeObserver })
        .ResizeObserver ?? globalThis.ResizeObserver;
    if (typeof ResizeObserverCtor !== "function") return;
    const nextWindows = new Set<HTMLElement>(windows);
    if (!sameElements(watchedWindows, nextWindows)) {
      windowResizeObserver?.disconnect();
      windowResizeObserver = undefined;
      watchedWindows = nextWindows;
      if (nextWindows.size > 0) {
        windowResizeObserver = new ResizeObserverCtor(schedule);
        for (const windowEl of nextWindows) {
          windowResizeObserver.observe(windowEl);
        }
      }
    }
  };

  const sync = () => {
    const windows = Array.from(
      doc.querySelectorAll<HTMLElement>(floatingWindowSelector)
    );
    const match = findFloatingDock(windows, doc, page);
    observedAnchor = match?.position.element ?? null;
    watchFloatingNodes(windows);
    if (!match) {
      if (root.dataset.dockPlacement !== "default") {
        root.dataset.dockPlacement = "default";
      }
      for (const name of [
        "--dock-size",
        "--dock-radius",
        "--dock-bg",
        "--dock-hover-bg",
        "--dock-color",
        "--dock-shadow",
      ])
        setVar(root, name, undefined);
      setVar(root, "--dock-right", dockRight + "px");
      setVar(root, "--dock-bottom", dockBottom + "px");
      return;
    }

    const { position, launcher } = match;
    const appearance = launcher ?? position;
    const background = transparentBackground.test(
      appearance.style.backgroundColor
    )
      ? fallbackBackground
      : appearance.style.backgroundColor;
    const viewportWidth = doc.documentElement.clientWidth;
    const viewportHeight = doc.documentElement.clientHeight;
    if (root.dataset.dockPlacement !== "native") {
      root.dataset.dockPlacement = "native";
    }
    setVar(
      root,
      "--dock-right",
      Math.max(0, viewportWidth - position.rect.right) + "px"
    );
    setVar(
      root,
      "--dock-bottom",
      Math.max(0, viewportHeight - position.rect.top + dockGap) + "px"
    );
    // Avoid stretching dock buttons when all xds-dock windows are expanded.
    setVar(
      root,
      "--dock-size",
      launcher ? Math.round(launcher.rect.width) + "px" : undefined
    );
    setVar(
      root,
      "--dock-radius",
      launcher ? launcher.style.borderRadius : undefined
    );
    setVar(root, "--dock-bg", background);
    setVar(root, "--dock-hover-bg", hoverBackground(background));
    setVar(root, "--dock-color", appearance.style.color);
    setVar(
      root,
      "--dock-shadow",
      appearance.style.boxShadow === "none"
        ? undefined
        : appearance.style.boxShadow
    );
  };

  const schedule = () => {
    if (timer !== undefined) return;
    timer = page.setTimeout(() => {
      timer = undefined;
      sync();
    }, 200);
  };

  const isOurs = (target: Node) => target === root || root.contains(target);
  const affectsFloatingDock = (records: MutationRecord[]) =>
    records.some(
      (record) =>
        (record.target.nodeType === 1 &&
          Boolean((record.target as Element).closest(floatingNodeSelector))) ||
        containsFloatingDock(record.addedNodes) ||
        containsFloatingDock(record.removedNodes)
    );
  const observer = new MutationObserver((records) => {
    if (records.every(({ target }) => isOurs(target))) return;
    const anchorDetached =
      observedAnchor !== null && !observedAnchor.isConnected;
    if (!anchorDetached && !affectsFloatingDock(records)) return;
    schedule();
  });
  observer.observe(doc.body, {
    childList: true,
    subtree: true,
  });
  const stopUrlChange = onUrlChange(sync, page);
  page.addEventListener("resize", schedule);
  sync();

  return {
    sync,
    disconnect() {
      observer.disconnect();
      dockObserver?.disconnect();
      windowResizeObserver?.disconnect();
      stopUrlChange();
      page.removeEventListener("resize", schedule);
      page.clearTimeout(timer);
    },
  };
}
