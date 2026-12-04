import { addShadowStyle } from "@previewer/core/infra/dom";

const dockButtonStyle = `
  [hidden] { display: none !important; }
  .dock { display: flex; flex-direction: var(--dock-direction, column); }
  .dock-button {
    position: relative; box-sizing: border-box; display: flex;
    align-items: center; justify-content: center; width: 48px; height: 48px;
    margin-top: 5px; padding: 0; border: 0; border-radius: 50%;
    background: rgba(0, 0, 0, .55); color: #fff; cursor: pointer;
    pointer-events: auto;
  }
  .dock-button:hover { background: rgba(0, 0, 0, .75); }
  .dock-button:disabled { opacity: .45; cursor: default; }
  .dock-button:disabled:hover { background: rgba(0, 0, 0, .55); }
  .dock-button:focus-visible { outline: 3px solid #0096fa; outline-offset: 3px; }
  .dock-button svg { display: block; width: 24px; height: 24px; }
  .dock-button[aria-busy="true"] svg { animation: pp-toolbar-pulse 1s ease-in-out infinite; }
  @keyframes pp-toolbar-pulse { 50% { opacity: .35; } }
  @media (prefers-reduced-motion: reduce) {
    .dock-button[aria-busy="true"] svg { animation: none; }
  }
`;

const pageHostStyle = `
  :host {
    all: initial !important;
    display: block !important;
    position: fixed !important;
    inset: 0 !important;
    z-index: 2147483647 !important;
    pointer-events: none !important;
    color-scheme: inherit !important;
    font: inherit !important;
  }
  ${dockButtonStyle}
  .dock {
    position: fixed;
    right: var(--dock-right, 28px);
    bottom: var(--dock-bottom, 96px);
    z-index: 10000;
  }
`;

const inlineDockStyle = `
  :host {
    all: initial;
    display: block;
    color-scheme: inherit;
    font: inherit;
  }
  ${dockButtonStyle}
  .dock { position: relative; }
`;

export interface UiHostOptions {
  dockDirection?: "horizontal" | "vertical";
  dockOffset?: { right?: number; bottom?: number };
  /** 把共用按钮挂到站点原生栏中的元素自己的 Shadow DOM，而不是固定右下角。 */
  dockMount?: HTMLElement;
}

export type DockButtonIcon = string | { html: string };

export function labelButton(button: HTMLButtonElement, label: string) {
  button.title = label;
  button.setAttribute("aria-label", label);
}

export interface UiHost {
  root: ShadowRoot;
  /** 实际按钮所在的 Shadow DOM；内联挂载时与 `root` 不同。 */
  dockRoot: ShadowRoot;
  addDockButton(label: string, icon: DockButtonIcon): HTMLButtonElement;
}

const hosts = new WeakMap<Document, UiHost>();
const svgIconPattern = /^\s*(?:<\?xml[\s\S]*?\?>\s*)?<svg[\s>]/i;

export function createUiHost(
  doc = document,
  options: UiHostOptions = {}
): UiHost {
  const existing = hosts.get(doc);
  if (existing?.root.host.isConnected) return existing;

  const element = doc.createElement("div");
  const root = element.attachShadow({ mode: "open" });
  const dock = doc.createElement("div");
  dock.className = "dock";
  if (options.dockDirection) {
    element.dataset.dockDirection = options.dockDirection;
    dock.style.setProperty(
      "--dock-direction",
      options.dockDirection === "vertical" ? "column" : "row"
    );
  }
  if (options.dockOffset?.right !== undefined) {
    element.style.setProperty("--dock-right", options.dockOffset.right + "px");
  }
  if (options.dockOffset?.bottom !== undefined) {
    element.style.setProperty(
      "--dock-bottom",
      options.dockOffset.bottom + "px"
    );
  }
  addShadowStyle(root, pageHostStyle);
  let dockRoot = root;
  if (options.dockMount) {
    dockRoot =
      options.dockMount.shadowRoot ??
      options.dockMount.attachShadow({ mode: "open" });
    addShadowStyle(dockRoot, inlineDockStyle);
    dockRoot.append(dock);
  } else {
    root.append(dock);
  }
  doc.body.append(element);

  const host = {
    root,
    dockRoot,
    addDockButton(label: string, icon: DockButtonIcon) {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "dock-button";
      if (
        typeof icon === "object" ||
        (typeof icon === "string" && svgIconPattern.test(icon))
      ) {
        button.innerHTML = typeof icon === "string" ? icon : icon.html;
        button.querySelector("svg")?.setAttribute("aria-hidden", "true");
      } else {
        button.textContent = icon;
      }
      labelButton(button, label);
      dock.append(button);
      return button;
    },
  };
  hosts.set(doc, host);
  return host;
}
