import { createUiHost, labelButton } from "@previewer/core/host";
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
import { deleteCachedIllustrationDetails } from "./databases";
import { LogLevel, PageType } from "./enums";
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
import {
  clearAllLocalCaches,
  formatCacheBytes,
  getCacheUsage,
  pruneCachesOnStartup,
  scheduleCachePrune,
  warmUpCacheDatabase,
} from "./services/cache";
import type { GlobalSettings } from "./types";
import { onDomReady, waitFor } from "./utils/dom";
import { DoLog, iLog } from "./utils/logger";

// 当前页面类型
let g_pageType: PageType | undefined;
// 设置
let g_settings: GlobalSettings;

//#region 页面
const Pages: Record<
  PageType,
  {
    PageTypeString: string;
    CheckUrl: (url: string) => boolean;
  }
> = {
  [PageType.Search]: {
    PageTypeString: "SearchPage",
    CheckUrl: function (url) {
      // 没有 /artworks 的页面不支持
      return (
        /^https?:\/\/www.pixiv.net(\/en)?\/tags\/.+\/(artworks|illustrations|manga)/.test(
          url
        ) || /^https?:\/\/www.pixiv.net(\/en)?\/search/.test(url)
      );
    },
  },
  [PageType.BookMarkNew]: {
    PageTypeString: "BookMarkNewPage",
    CheckUrl: function (url) {
      return /^https:\/\/www.pixiv.net(\/en)?\/bookmark_new_illust(_r18)?.php.*/.test(
        url
      );
    },
  },
  [PageType.Discovery]: {
    PageTypeString: "DiscoveryPage",
    CheckUrl: function (url) {
      return /^https?:\/\/www.pixiv.net(\/en)?\/discovery.*/.test(url);
    },
  },
  [PageType.Member]: {
    PageTypeString: "MemberPage/MemberIllustPage/MemberBookMark",
    CheckUrl: function (url) {
      return /^https?:\/\/www.pixiv.net(\/en)?\/users\/\d+/.test(url);
    },
  },
  [PageType.Home]: {
    PageTypeString: "HomePage",
    CheckUrl: function (url) {
      return (
        /https?:\/\/www.pixiv.net(\/en)?\/?$/.test(url) ||
        /https?:\/\/www.pixiv.net(\/en)?\/illustration\/?$/.test(url) ||
        /https?:\/\/www.pixiv.net(\/en)?\/manga\/?$/.test(url) ||
        /https?:\/\/www.pixiv.net(\/en)?\/cate_r18\.php$/.test(url)
      );
    },
  },
  [PageType.Ranking]: {
    PageTypeString: "RankingPage",
    CheckUrl: function (url) {
      return /^https?:\/\/www.pixiv.net(\/en)?\/ranking.php.*/.test(url);
    },
  },
  [PageType.NewIllust]: {
    PageTypeString: "NewIllustPage",
    CheckUrl: function (url) {
      return /^https?:\/\/www.pixiv.net(\/en)?\/new_illust.php.*/.test(url);
    },
  },
  [PageType.R18]: {
    PageTypeString: "R18Page",
    CheckUrl: function (url) {
      return /^https?:\/\/www.pixiv.net(\/en)?\/cate_r18.php.*/.test(url);
    },
  },
  [PageType.Stacc]: {
    PageTypeString: "StaccPage",
    CheckUrl: function (url) {
      return /^https:\/\/www.pixiv.net(\/en)?\/stacc.*/.test(url);
    },
  },
  [PageType.Artwork]: {
    PageTypeString: "ArtworkPage",
    CheckUrl: function (url) {
      return /^https:\/\/www.pixiv.net(\/en)?\/artworks\/.*/.test(url);
    },
  },
  [PageType.NovelSearch]: {
    PageTypeString: "NovelSearchPage",
    CheckUrl: function (url) {
      return /^https:\/\/www.pixiv.net(\/en)?\/tags\/.*\/novels/.test(url);
    },
  },
  [PageType.SearchTop]: {
    PageTypeString: "SearchTopPage",
    CheckUrl: function (url) {
      return /^https?:\/\/www.pixiv.net(\/en)?\/tags\/[^/*]/.test(url);
    },
  },
};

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
          formatCacheBytes(usage.ugoiraBytes),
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

/** 匹配当前页面类型。仅依赖 URL，可在 `document-start` 执行 */
const matchPageType = () => {
  for (const key of Object.keys(Pages)) {
    const pageType = Number(key) as PageType;
    if (Pages[pageType].CheckUrl(location.href)) return pageType;
  }
  return undefined;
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
        next.tagTranslationCacheTtlMs < prev.tagTranslationCacheTtlMs
      ) {
        void scheduleCachePrune();
      }
    });

    g_pageType = matchPageType();
    if (g_pageType === undefined) {
      DoLog(LogLevel.Info, "Unsupported page.");
    } else {
      DoLog(
        LogLevel.Info,
        "Current page is " + Pages[g_pageType].PageTypeString
      );

      if (g_pageType === PageType.Artwork) {
        // 用户来到作品详情页时，可能会对当前作品进行收藏等操作，因此主动使当前作品的缓存失效
        const artworkId = location.pathname.match(/\/artworks\/(\d+)/)?.[1];
        if (artworkId) {
          void deleteCachedIllustrationDetails([artworkId]);
        }
      }
    }
  } catch (e) {
    DoLog(LogLevel.Error, "An error occurred while initializing:", e);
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

    const pageType = matchPageType();
    if (pageType === PageType.Member) {
      // Pixiv 是 SPA，探测窗口内可能已跳转到其它页面；
      // 复核页面类型，避免把搜索结果链接处理逻辑套用到新页面
      waitFor(
        () =>
          matchPageType() === PageType.Member &&
          document.querySelector("span[to]"),
        () => showSearchLinksForDeletedArtworks()
      );
    }

    loadIllustSort((visible) => {
      sortButton.hidden = !visible;
      nextPageButton.hidden = !visible;
    }, sortButton);
  } catch (e) {
    DoLog(LogLevel.Error, "An error occurred while initializing:", e);
  }
};

// 必须在 `document-start` 劫持页面自身的标签搜索请求（仅安装一次，按当前开关决定是否统计）
interceptTagSearchRequests();

// 预览、缓存清理与页面识别不依赖 DOM，尽早启动
initializeEarly();

onDomReady(initializeDom);
//#endregion
