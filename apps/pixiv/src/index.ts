import { createUiHost, labelButton } from "@previewer/core/host";
import { onDomReady } from "@previewer/core/infra/dom";
import { formatBytes } from "@previewer/core/infra/format";
import { onUrlChange } from "@previewer/core/infra/navigation";
import { mountSettingsPanel } from "@previewer/core/settings";

import { createPixivDownloads } from "./adapters/downloads";
import { mountPixivFavoriteFilter } from "./adapters/fav-filter";
import { createPixivPreview } from "./adapters/preview";
import {
  getSettings,
  getSettingsStore,
  getStoredVersion,
  setStoredVersion,
  subscribeSettings,
} from "./adapters/settings";
import {
  g_version,
  SORT_EVENT_NAME,
  SORT_NEXT_PAGE_EVENT_NAME,
} from "./constants";
import {
  interceptTagSearchRequests,
  loadLocalTags,
  unloadLocalTags,
} from "./features/local-tags";
import { loadIllustSort } from "./features/sort";
import { showUpgradeNotice } from "./features/upgrade-notice";
import Texts, { formatText, pixivI18n } from "./i18n";
import nextPageIcon from "./icons/next-page.svg";
import sortIcon from "./icons/sort.svg";
import { clearKnownBookmark } from "./services/bookmark";
import {
  clearAllLocalCaches,
  getCacheUsage,
  pruneCachesOnStartup,
  scheduleCachePrune,
  warmUpCacheDatabase,
} from "./services/cache";
import { invalidateIllustrationDetailsCache } from "./services/illustration";
import type { GlobalSettings } from "./types";
import { waitFor } from "./utils/dom";
import { iLog } from "./utils/logger";

// 设置
let g_settings: GlobalSettings;

//#region 页面
// Replaces deleted artwork indicators with search engine links.
function showSearchLinksForDeletedArtworks() {
  // Array of search engines.
  const searchEngines = [
    { name: "Google", url: "https://www.google.com/search?q=" },
    { name: "Bing", url: "https://www.bing.com/search?q=" },
    { name: "Baidu", url: "https://www.baidu.com/s?wd=" },
  ];
  // Find all <span> elements with a "to" attribute.
  const spans = document.querySelectorAll("span[to]");
  spans.forEach((span) => {
    const artworkPath = span.getAttribute("to");
    // Check if the span indicates that it is a deleted artwork
    if (
      span.textContent.trim() === "-----" &&
      artworkPath !== null &&
      artworkPath.startsWith("/artworks/")
    ) {
      // Extract ID from artworkPath by slicing off "/artworks/".
      const keyword = `pixiv "${artworkPath.slice(10)}"`;
      // Create a container element to hold the links.
      const container = document.createElement("span");
      container.className = span.className;
      // For each search engine, create an <a> element and append it to the container.
      searchEngines.forEach((engine, i) => {
        const link = document.createElement("a");
        link.href = engine.url + encodeURIComponent(keyword);
        link.textContent = engine.name; // Display the search engine's name.
        link.target = "_blank"; // Open in a new tab.
        container.appendChild(link);
        // Append a separator between links, except after the last one.
        if (i < searchEngines.length - 1) {
          container.appendChild(document.createTextNode(" | "));
        }
      });
      // Replace the original <span> with the container holding the links.
      if (span.parentNode) {
        span.parentNode.replaceChild(container, span);
      }
    }
  });
}
//#endregion

//#region 设置
const registerSettingsMenu = (openSettings: () => void) => {
  const openClearCache = () => {
    if (!confirm(Texts.setting_clearFollowingCacheHelp)) return;
    void clearAllLocalCaches().then((cleared) => {
      if (!cleared) {
        // 清空失败时不能提示成功并刷新，否则用户会以为缓存已被清除
        alert(Texts.setting_clearCacheFailed);
        return;
      }
      alert(Texts.setting_followingCacheCleared);
      location.reload();
    });
  };
  const openCacheUsage = () => {
    void getCacheUsage().then((usage) => {
      alert(
        formatText(
          Texts.cache_usageHelp,
          usage.illustrationDetails,
          usage.illustPages,
          usage.ugoiraFrames,
          formatBytes(usage.ugoiraBytes),
          usage.tagTranslations
        )
      );
    });
  };

  const settingsMenuId = GM_registerMenuCommand(
    `⚙️ ${Texts.settings_title}`,
    openSettings
  );
  const clearCacheMenuId = GM_registerMenuCommand(
    `🧹 ${Texts.setting_clearFollowingCache}`,
    openClearCache
  );
  const cacheUsageMenuId = GM_registerMenuCommand(
    `📊 ${Texts.cache_usage}`,
    openCacheUsage
  );

  pixivI18n.subscribe(() => {
    GM_registerMenuCommand(`⚙️ ${Texts.settings_title}`, openSettings, {
      id: settingsMenuId,
    });
    GM_registerMenuCommand(
      `🧹 ${Texts.setting_clearFollowingCache}`,
      openClearCache,
      { id: clearCacheMenuId }
    );
    GM_registerMenuCommand(`📊 ${Texts.cache_usage}`, openCacheUsage, {
      id: cacheUsageMenuId,
    });
  });
};
//#endregion

//#region 主函数

const invalidateArtworkDetails = () => {
  // 进入作品详情页后可能发生收藏等操作。
  const artworkId = location.pathname.match(
    /^\/(?:en\/)?artworks\/(\d+)\/?$/
  )?.[1];
  if (artworkId) {
    clearKnownBookmark(artworkId);
    void invalidateIllustrationDetailsCache(artworkId);
  }
};

/**
 * 初始化不依赖 DOM 的功能。
 * 在 `document-start` 执行，避免页面渲染期间功能尚不可用。
 */
const initializeEarly = () => {
  try {
    g_settings = getSettings();
    iLog.i(
      "Start to initialize Pixiv Previewer with global settings:",
      g_settings
    );

    // 清理过期的持久化缓存。提前打开数据库，后续读取缓存时无需再等待连接
    warmUpCacheDatabase();
    void pruneCachesOnStartup();
    subscribeSettings((next, prev, source) => {
      if (source !== "local") return;
      if (
        next.illustrationCacheMaxEntries < prev.illustrationCacheMaxEntries ||
        next.illustPagesCacheMaxEntries < prev.illustPagesCacheMaxEntries ||
        next.ugoiraCacheMaxEntries < prev.ugoiraCacheMaxEntries ||
        next.ugoiraCacheMaxBytes < prev.ugoiraCacheMaxBytes ||
        next.tagTranslationCacheMaxEntries <
          prev.tagTranslationCacheMaxEntries ||
        next.illustrationStaticCacheTtlMs < prev.illustrationStaticCacheTtlMs ||
        next.illustPagesCacheTtlMs < prev.illustPagesCacheTtlMs ||
        next.ugoiraCacheTtlMs < prev.ugoiraCacheTtlMs ||
        next.tagTranslationCacheTtlMs < prev.tagTranslationCacheTtlMs ||
        next.localTagMetadataCacheTtlMs < prev.localTagMetadataCacheTtlMs
      ) {
        void scheduleCachePrune();
      }
    });

    invalidateArtworkDetails();
    onUrlChange(invalidateArtworkDetails);
  } catch (e) {
    iLog.e("An error occurred while initializing:", e);
  }
};

/**
 * 初始化需要 DOM 的功能。
 * `body` 就绪后即可执行，无需等待页面内容渲染完成。
 */
const initializeDom = () => {
  try {
    // 设置读取失败时 `initializeEarly` 已记录错误，此处不再重复执行
    if (!g_settings) return;

    // document-start 执行时 <html lang> 可能还未就绪。
    pixivI18n.setLanguage(getSettings().language);
    new MutationObserver(pixivI18n.refresh).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
    });

    const host = createUiHost();
    const openSettings = mountSettingsPanel(
      host,
      getSettingsStore(),
      pixivI18n
    );
    registerSettingsMenu(() => {
      preview.dismiss();
      openSettings();
    });

    const sortButton = host.addDockButton(Texts.label_sort, sortIcon);
    sortButton.hidden = true;
    sortButton.addEventListener("click", () =>
      window.dispatchEvent(new Event(SORT_EVENT_NAME))
    );

    const nextPageButton = host.addDockButton(
      Texts.label_nextPage,
      nextPageIcon
    );
    nextPageButton.hidden = true;
    nextPageButton.addEventListener("click", () =>
      window.dispatchEvent(new Event(SORT_NEXT_PAGE_EVENT_NAME))
    );

    mountPixivFavoriteFilter(host);
    const downloadManager = createPixivDownloads(host, {
      onOpen: () => preview.dismiss(),
    });
    const preview = createPixivPreview(host, downloadManager);

    pixivI18n.subscribe(() => {
      labelButton(
        sortButton,
        sortButton.getAttribute("aria-busy") === "true"
          ? Texts.label_sorting
          : Texts.label_sort
      );
      labelButton(nextPageButton, Texts.label_nextPage);
    });

    if (getSettings().enableLocalTags) {
      loadLocalTags();
    }
    subscribeSettings((next, prev) => {
      if (next.language !== prev.language && next.enableLocalTags) {
        unloadLocalTags();
        loadLocalTags();
      }
      if (next.enableLocalTags === prev.enableLocalTags) return;
      if (next.enableLocalTags) {
        loadLocalTags();
      } else {
        unloadLocalTags();
      }
    });

    // 显示更新信息窗口
    if (getStoredVersion() !== g_version) {
      showUpgradeNotice(host, pixivI18n, g_version, () =>
        setStoredVersion(g_version)
      );
    }

    let cancelDeletedArtworkProbe: (() => void) | undefined;
    const refreshDeletedArtworkLinks = () => {
      cancelDeletedArtworkProbe?.();
      const { pathname } = location;
      cancelDeletedArtworkProbe = /^\/(?:en\/)?users\/\d+(?:\/|$)/.test(
        pathname
      )
        ? waitFor(
            () =>
              location.pathname === pathname &&
              document.querySelector('span[to^="/artworks/"]'),
            showSearchLinksForDeletedArtworks
          )
        : undefined;
    };
    refreshDeletedArtworkLinks();
    onUrlChange(refreshDeletedArtworkLinks);

    loadIllustSort((visible) => {
      sortButton.hidden = !visible;
      nextPageButton.hidden = !visible;
    }, sortButton);
  } catch (e) {
    iLog.e("An error occurred while initializing:", e);
  }
};

// 必须在 `document-start` 劫持页面自身的标签搜索请求（仅安装一次，按当前开关决定是否统计）
interceptTagSearchRequests();

// 缓存清理与作品详情缓存失效不依赖 DOM，尽早启动
initializeEarly();

onDomReady(initializeDom);
//#endregion
