import type { UiHost } from "@previewer/core/host";
import { addShadowStyle } from "@previewer/core/infra/dom";
import { onUrlChange } from "@previewer/core/infra/navigation";

const floatingDrawerSelector = [
  '[data-testid="GrokDrawer"]',
  '[data-testid="GrokDrawerHeader"]',
  '[data-testid="chat-drawer-root"]',
  '[data-testid="chat-drawer-main"]',
  '[data-testid="DMDrawer"]',
].join(", ");

const floatingButtonSelector = [
  '[data-testid="GrokDrawer"] button',
  '[data-testid="GrokDrawerHeader"]',
  '[data-testid="chat-drawer-root"] button',
  '[data-testid="chat-drawer-main"]',
  '[data-testid="DMDrawer"] button',
].join(", ");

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

function findFloatingButton(
  buttons: Iterable<HTMLElement>,
  doc: Document,
  page: Window
) {
  const viewportHeight = doc.documentElement.clientHeight;
  let anchor:
    | { button: HTMLElement; rect: DOMRect; style: CSSStyleDeclaration }
    | undefined;
  for (const button of buttons) {
    const rect = button.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (rect.bottom <= 0 || rect.top >= viewportHeight) continue;
    const style = page.getComputedStyle(button);
    if (style.visibility === "hidden") continue;
    if (!anchor || rect.top < anchor.rect.top) anchor = { button, rect, style };
  }
  return anchor;
}

function containsFloatingDrawer(nodes: Iterable<Node>) {
  for (const node of nodes) {
    if (node.nodeType !== 1) continue;
    const element = node as Element;
    if (
      element.matches(floatingDrawerSelector) ||
      element.querySelector(floatingDrawerSelector) !== null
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
 * 宽屏把 Dock 放到 X 右下角浮动按钮（Grok、聊天、私信）上方并沿用其样式；
 * 找不到这些按钮时退回右下角的固定位置。
 */
export function mountNativeDock(host: UiHost, page: Window = window) {
  const doc = host.root.ownerDocument;
  const root = host.root.host as HTMLElement;
  addShadowStyle(host.dockRoot, nativeDockStyle);
  let timer: number | undefined;
  let observedAnchor: HTMLElement | null = null;
  let watchedDrawers = new Set<Element>();
  let drawerObserver: MutationObserver | undefined;
  let watchedButtons = new Set<HTMLElement>();
  let buttonResizeObserver: ResizeObserver | undefined;

  const sameElements = <T extends Element>(a: Set<T>, b: Set<T>) =>
    a.size === b.size && Array.from(a).every((element) => b.has(element));

  const watchFloatingNodes = (buttons: readonly HTMLElement[]) => {
    const nextDrawers = new Set<Element>(
      doc.querySelectorAll(floatingDrawerSelector)
    );
    if (!sameElements(watchedDrawers, nextDrawers)) {
      drawerObserver?.disconnect();
      drawerObserver = undefined;
      watchedDrawers = nextDrawers;
      if (nextDrawers.size > 0) {
        drawerObserver = new MutationObserver(schedule);
        for (const drawer of nextDrawers) {
          drawerObserver.observe(drawer, {
            attributes: true,
            subtree: true,
            attributeFilter: ["class", "style", "hidden"],
          });
        }
      }
    }

    const ResizeObserverCtor =
      (page as Window & { ResizeObserver?: typeof ResizeObserver })
        .ResizeObserver ?? globalThis.ResizeObserver;
    if (typeof ResizeObserverCtor !== "function") return;
    const nextButtons = new Set<HTMLElement>(buttons);
    if (!sameElements(watchedButtons, nextButtons)) {
      buttonResizeObserver?.disconnect();
      buttonResizeObserver = undefined;
      watchedButtons = nextButtons;
      if (nextButtons.size > 0) {
        buttonResizeObserver = new ResizeObserverCtor(schedule);
        for (const button of nextButtons) {
          buttonResizeObserver.observe(button);
        }
      }
    }
  };

  const sync = () => {
    const buttons = Array.from(
      doc.querySelectorAll<HTMLElement>(floatingButtonSelector)
    );
    const anchor = findFloatingButton(buttons, doc, page);
    observedAnchor = anchor?.button ?? null;
    watchFloatingNodes(buttons);
    if (!anchor) {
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

    const { rect, style } = anchor;
    const background = transparentBackground.test(style.backgroundColor)
      ? fallbackBackground
      : style.backgroundColor;
    const viewportWidth = doc.documentElement.clientWidth;
    const viewportHeight = doc.documentElement.clientHeight;
    if (root.dataset.dockPlacement !== "native") {
      root.dataset.dockPlacement = "native";
    }
    setVar(
      root,
      "--dock-right",
      Math.max(0, viewportWidth - rect.right) + "px"
    );
    setVar(
      root,
      "--dock-bottom",
      Math.max(0, viewportHeight - rect.top + dockGap) + "px"
    );
    setVar(root, "--dock-size", Math.round(rect.width) + "px");
    setVar(root, "--dock-radius", style.borderRadius);
    setVar(root, "--dock-bg", background);
    setVar(root, "--dock-hover-bg", hoverBackground(background));
    setVar(root, "--dock-color", style.color);
    setVar(
      root,
      "--dock-shadow",
      style.boxShadow === "none" ? undefined : style.boxShadow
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
  const affectsFloatingDrawer = (records: MutationRecord[]) =>
    records.some(
      (record) =>
        (record.target.nodeType === 1 &&
          Boolean(
            (record.target as Element).closest(floatingDrawerSelector)
          )) ||
        containsFloatingDrawer(record.addedNodes) ||
        containsFloatingDrawer(record.removedNodes)
    );
  const observer = new MutationObserver((records) => {
    if (records.every(({ target }) => isOurs(target))) return;
    const anchorDetached =
      observedAnchor !== null && !observedAnchor.isConnected;
    if (!anchorDetached && !affectsFloatingDrawer(records)) return;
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
      drawerObserver?.disconnect();
      buttonResizeObserver?.disconnect();
      stopUrlChange();
      page.removeEventListener("resize", schedule);
      page.clearTimeout(timer);
    },
  };
}
