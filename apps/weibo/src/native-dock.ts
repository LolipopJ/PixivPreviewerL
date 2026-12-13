import type { DockButtonIcon } from "@previewer/core/host";
import { throttle } from "@previewer/core/infra/debounce";
import { onUrlChange } from "@previewer/core/infra/navigation";

const legacyPanelSelector =
  '.woo-panel-main[node-type="scrollToTop"], #pl_common_scrollToTop .woo-panel-main, .m-gotop.woo-panel-main';
const backTopSelector =
  '.woo-panel-main[class*="_backTop_"], .woo-panel-main[class*="_backtop_"], .woo-panel-main[class*="_backTop"], #pl_common_scrollToTop .m-gotop, .m-gotop';

/** 复用微博原生浮动项的尺寸、配色和 woo-font 图标。 */
export const nativeDockStyle = `
  .dock { gap: 6px; }
  .dock-button {
    width: 40px; height: 40px; margin-top: 0;
    border: 1px solid var(--w-dividing-line, #f2f2f2);
    border-radius: var(--w-border-radius, 8px);
    background: var(--w-card-background, #fff); color: var(--w-sub, #666);
    transition: opacity .1s ease;
  }
  .dock-button:hover { background: var(--w-hover, #f7f7f7); color: var(--w-brand, #eb7350); }
  .dock-button:disabled { opacity: .45; }
  .dock-button:disabled:hover { background: var(--w-card-background, #fff); color: var(--w-sub, #666); }
  .dock-button:focus-visible { outline: 2px solid var(--w-brand, #eb7350); outline-offset: -2px; }
  .dock-button .woo-box-flex { display: flex; }
  .dock-button .woo-box-alignCenter { align-items: center; }
  .dock-button .woo-box-justifyCenter { justify-content: center; }
  .dock-button .woo-font {
    display: inline-block; font-family: woo; font-size: 16px; font-style: normal;
    font-weight: 400; line-height: 1; -webkit-font-smoothing: antialiased;
  }
  /* woo-font--download 的字形码位来自微博自带的图标字体。 */
  .dock-button .woo-font--download::before { content: "\\e04d"; }
  .dock-button[aria-busy="true"] .woo-font { animation: pp-toolbar-pulse 1s ease-in-out infinite; }
  @media (prefers-reduced-motion: reduce) {
    .dock-button[aria-busy="true"] .woo-font { animation: none; }
  }
`;

/** 与微博原生浮动项相同的外壳结构；图标字体由站点加载。 */
export const downloadDockIcon: DockButtonIcon = {
  html: '<div class="woo-box-flex woo-box-alignCenter woo-box-justifyCenter _mainin_1q064_17"><i class="woo-font woo-font--download"></i></div>',
};

function findLegacyAnchor(panel: HTMLElement) {
  return (
    panel.querySelector<HTMLElement>("a.backtop, .backtop") ??
    panel.lastElementChild
  );
}

export function mountNativeDock(dock: HTMLElement, doc = document) {
  const view = doc.defaultView ?? window;
  let frame: number | undefined;
  let cachedLegacyPanel: HTMLElement | null = null;
  let cachedBackTop: HTMLElement | null = null;
  let observedBackTop: HTMLElement | null = null;
  let backTopObserver: MutationObserver | undefined;
  const applied = {
    position: "",
    left: "",
    right: "",
    bottom: "",
    zIndex: "",
    visibility: "",
  };

  const setStyle = (key: keyof typeof applied, value: string) => {
    if (applied[key] === value) return;
    applied[key] = value;
    dock.style[key] = value;
  };

  const watchBackTop = (element: HTMLElement | null) => {
    if (element === observedBackTop) return;
    backTopObserver?.disconnect();
    backTopObserver = undefined;
    observedBackTop = element;
    if (!element) return;
    backTopObserver = new MutationObserver(schedule);
    backTopObserver.observe(element, {
      attributes: true,
      attributeFilter: ["class", "style", "hidden"],
    });
  };

  const sync = () => {
    const legacyPanel = cachedLegacyPanel?.isConnected
      ? cachedLegacyPanel
      : doc.querySelector<HTMLElement>(legacyPanelSelector);
    cachedLegacyPanel = legacyPanel;
    const legacyAnchor = legacyPanel ? findLegacyAnchor(legacyPanel) : null;
    if (legacyPanel && legacyAnchor) {
      watchBackTop(null);
      cachedBackTop = null;
      setStyle("position", "relative");
      setStyle("left", "");
      setStyle("right", "");
      setStyle("bottom", "");
      setStyle("zIndex", "");
      setStyle("visibility", "visible");
      if (
        dock.parentElement !== legacyPanel ||
        dock.nextElementSibling !== legacyAnchor
      ) {
        legacyPanel.insertBefore(dock, legacyAnchor);
      }
      return;
    }

    const backTop = cachedBackTop?.isConnected
      ? cachedBackTop
      : doc.querySelector<HTMLElement>(backTopSelector);
    cachedBackTop = backTop;
    watchBackTop(backTop);
    if (!backTop) {
      setStyle("visibility", "hidden");
      return;
    }
    if (dock.parentElement !== doc.body) doc.body.append(dock);
    const rect = backTop.getBoundingClientRect();
    const style = view.getComputedStyle(backTop);
    const dockWidth = dock.offsetWidth || 40;
    const backTopVisible =
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== "none" &&
      style.visibility !== "hidden";
    setStyle("position", "fixed");
    setStyle("zIndex", "99");
    if (backTopVisible) {
      setStyle("right", "");
      setStyle("left", `${rect.left + rect.width / 2 - dockWidth / 2}px`);
      setStyle("bottom", `${Math.max(0, view.innerHeight - rect.top + 6)}px`);
      setStyle("visibility", "visible");
    } else if (backTop.matches(".m-gotop")) {
      // s.weibo.com 在页面顶部会隐藏 .m-gotop，仍保留右下角下载入口。
      setStyle("left", "");
      setStyle("right", "20px");
      setStyle("bottom", "72px");
      setStyle("visibility", "visible");
    } else {
      setStyle("visibility", "hidden");
    }
  };

  const schedule = () => {
    if (frame !== undefined) return;
    frame = view.requestAnimationFrame(() => {
      frame = undefined;
      sync();
    });
  };

  const observer = new MutationObserver((records) => {
    if (
      records.every(
        (record) => record.target === dock || dock.contains(record.target)
      )
    )
      return;
    if (
      (cachedLegacyPanel?.isConnected &&
        dock.parentElement === cachedLegacyPanel) ||
      observedBackTop?.isConnected
    ) {
      return;
    }
    schedule();
  });
  observer.observe(doc.body, {
    childList: true,
    subtree: true,
  });
  const scheduleScroll = throttle(schedule, 180, view);
  const stopUrlChange = onUrlChange(schedule, view);
  view.addEventListener("scroll", scheduleScroll, { passive: true });
  view.addEventListener("resize", schedule);
  sync();
  return {
    sync,
    disconnect() {
      observer.disconnect();
      backTopObserver?.disconnect();
      stopUrlChange();
      view.removeEventListener("scroll", scheduleScroll);
      view.removeEventListener("resize", schedule);
      scheduleScroll.cancel();
      if (frame !== undefined) view.cancelAnimationFrame(frame);
    },
  };
}
