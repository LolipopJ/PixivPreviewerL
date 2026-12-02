import { addShadowStyle } from "@previewer/core/infra/dom";

const hostStyle = `
  :host {
    all: initial !important;
    display: block !important;
    position: fixed !important;
    inset: 0 !important;
    z-index: 2147483647 !important;
    pointer-events: none !important;
    color-scheme: light dark !important;
    color: var(--ui-text) !important;
    font: 14px/1.4 system-ui, sans-serif !important;
    --ui-surface: #fff !important;
    --ui-text: #1b232c !important;
    --ui-muted: #4f5b69 !important;
    --ui-edge: #cbd5df !important;
    --ui-accent: #005e9b !important;
    --ui-danger: #b81436 !important;
    --ui-shadow: 0 12px 40px #0c182c30 !important;
  }
  @media (prefers-color-scheme: dark) {
    :host {
      --ui-surface: #19212b !important;
      --ui-text: #f0f4f9 !important;
      --ui-muted: #b8c4d0 !important;
      --ui-edge: #485666 !important;
      --ui-accent: #8aceff !important;
      --ui-danger: #ff7797 !important;
      --ui-shadow: 0 12px 40px #0008 !important;
    }
  }
  *, *::before, *::after { box-sizing: border-box; }
  [hidden] { display: none !important; }
  button, input, select { font: inherit; }
  button {
    color: inherit;
    background: var(--ui-surface);
    border: 1px solid var(--ui-edge);
    border-radius: 7px;
    padding: .35rem .65rem;
    cursor: pointer;
  }
  button:disabled { opacity: .55; cursor: default; }
  :focus-visible { outline: 2px solid var(--ui-accent); outline-offset: 2px; }
  .dock {
    position: absolute;
    right: 16px;
    bottom: 16px;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .dock-button {
    position: relative;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    box-shadow: var(--ui-shadow);
    pointer-events: auto;
    font-size: 20px;
  }
  .panel {
    position: absolute;
    right: 16px;
    bottom: 70px;
    width: min(380px, calc(100% - 32px));
    max-height: calc(100% - 86px);
    overflow: auto;
    padding: 16px;
    border: 1px solid var(--ui-edge);
    border-radius: 12px;
    background: var(--ui-surface);
    box-shadow: var(--ui-shadow);
    pointer-events: auto;
  }
  .panel h2 { font-size: 1.15rem; margin: 0; }
  .panel header, .panel footer { display: flex; justify-content: space-between; gap: 8px; align-items: center; flex-wrap: wrap; }
`;

export function labelButton(button: HTMLButtonElement, label: string) {
  button.title = label;
  button.setAttribute("aria-label", label);
}

export interface UiHost {
  root: ShadowRoot;
  addDockButton(label: string, glyph: string): HTMLButtonElement;
}

const hosts = new WeakMap<Document, UiHost>();

export function createUiHost(doc = document): UiHost {
  const existing = hosts.get(doc);
  if (existing?.root.host.isConnected) return existing;

  const element = doc.createElement("div");
  const root = element.attachShadow({ mode: "open" });
  const dock = doc.createElement("div");
  dock.className = "dock";
  addShadowStyle(root, hostStyle);
  root.append(dock);
  doc.body.append(element);

  const host = {
    root,
    addDockButton(label: string, glyph: string) {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "dock-button";
      button.textContent = glyph;
      labelButton(button, label);
      dock.append(button);
      return button;
    },
  };
  hosts.set(doc, host);
  return host;
}
