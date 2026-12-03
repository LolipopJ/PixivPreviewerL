export function onDomReady(callback: () => void, doc = document) {
  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", callback, { once: true });
  } else {
    callback();
  }
}

/**
 * 注入页面级样式。
 * `document-start` 阶段 `<head>` 可能尚未创建，此时推迟到 DOM 就绪再注入。
 * 传入 `id` 时重复调用只会注入一次。
 */
export function injectStyle(css: string, id?: string, doc = document) {
  const insert = () => {
    const container = doc.head;
    if (!container) return false;
    const style = doc.createElement("style");
    style.type = "text/css";
    if (id) style.id = id;
    style.textContent = css;
    container.appendChild(style);
    return true;
  };

  if (id && doc.getElementById(id)) return;
  if (insert()) return;

  onDomReady(() => {
    if (id && doc.getElementById(id)) return;
    insert();
  }, doc);
}

export function addShadowStyle(root: ShadowRoot, css: string) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
}
