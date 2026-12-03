const listenersByPage = new WeakMap<Window, Set<() => void>>();
const installedPages = new WeakSet<Window>();

function install(page: Window, listeners: Set<() => void>) {
  if (installedPages.has(page)) return;
  installedPages.add(page);

  let previous = page.location.href;
  const notify = () => {
    const current = page.location.href;
    if (current === previous) return;
    previous = current;
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch (error) {
        console.error("[Previewer] URL change listener failed:", error);
      }
    }
  };

  for (const method of ["pushState", "replaceState"] as const) {
    const original = page.history[method];
    page.history[method] = function (
      ...args: Parameters<History[typeof method]>
    ) {
      original.apply(this, args);
      notify();
    };
  }
  page.addEventListener("popstate", notify);
  page.addEventListener("urlchange", notify);
}

/** 监听 SPA 路由变化：History API、popstate 与 Tampermonkey 的 urlchange。 */
export function onUrlChange(callback: () => void, page: Window = window) {
  let listeners = listenersByPage.get(page);
  if (!listeners) {
    listeners = new Set();
    listenersByPage.set(page, listeners);
  }
  install(page, listeners);
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}
