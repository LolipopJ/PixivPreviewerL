import type { DownloadManager } from "@previewer/core/downloads";
import type { UiHost } from "@previewer/core/host";
import { createPendingPromiseCache } from "@previewer/core/infra/async";
import { injectStyle } from "@previewer/core/infra/dom";
import { createLru } from "@previewer/core/infra/lru";
import {
  createPreviewEngine,
  type PreviewAdapter,
  type PreviewFavorite,
  type PreviewGalleryItem,
  type PreviewMeta,
} from "@previewer/core/preview";

import { PREVIEW_STYLE_ID } from "../constants";
import {
  cacheIllustPages,
  getCachedIllustPages,
  type IllustPages,
} from "../databases";
import {
  createUgoiraAnimation,
  getUgoiraDownloadTools,
} from "../features/ugoira-download";
import {
  renderPixivUgoira,
  setUgoiraMetaCacheMaxEntries,
} from "../features/ugoira-renderer";
import {
  getIllustPagesRequestUrl,
  type GetIllustPagesResponse,
  getIllustrationDetailsWithCache,
} from "../services";
import {
  clickNativeBookmarkButton,
  resolveNativeBookmarkButton,
  subscribeBookmark,
  syncNativeBookmark,
  toggleBookmark,
} from "../services/bookmark";
import type { IllustrationDetails } from "../types";
import {
  applyArtworkLinkBlank,
  getArtworkAnchor,
  syncArtworkLinksBlank,
} from "../utils/artwork-link";
import {
  checkIsAiAssisted,
  checkIsAiGenerated,
  checkIsR18,
  checkIsR18G,
  checkIsUgoira,
  checkIsUgoiraUsingTags,
  getDownloadDirectory,
} from "../utils/illustration";
import { iLog } from "../utils/logger";
import { sanitizeIllustFilename } from "../utils/utils";
import { pixivI18n } from "./i18n";
import { getSettings, subscribeSettings } from "./settings";

const ARTWORK_HREF_RE = /\/artworks\/(\d+)(#(\d+))?/;

function parseArtworkHref(href: string | null) {
  const match = href?.match(ARTWORK_HREF_RE);
  if (!match) return null;
  const illustId = match[1];
  const explicitIndex = match[3]
    ? Math.max(0, Number(match[3]) - 1)
    : undefined;
  return { illustId, explicitIndex };
}

function isDirectUgoiraAnchor(anchor: HTMLAnchorElement) {
  if (anchor.classList.contains("ugoku-illust")) return true;
  return Boolean(
    anchor.querySelector(
      ':scope > div:first-of-type svg, :scope > div:first-of-type pixiv-icon[name="24/Play"]'
    )
  );
}

function disableUgoiraPlayOverlay(target: HTMLAnchorElement) {
  target.parentElement
    ?.querySelectorAll<SVGSVGElement>(":scope > svg")
    .forEach((icon) => {
      icon.style.pointerEvents = "none";
    });
}

function getBookmarkColor(count: number) {
  if (count > 50000) return "rgb(159, 18, 57)";
  if (count > 10000) return "rgb(220, 38, 38)";
  if (count > 5000) return "rgb(29, 78, 216)";
  if (count > 1000) return "rgb(21, 128, 61)";
  return "rgb(71, 85, 105)";
}

/** 把收藏状态写回详情；重复应用同一状态不会再次改变收藏数。 */
function applyBookmark(
  details: IllustrationDetails,
  bookmarkId: string | undefined
): PreviewFavorite {
  const wasBookmarked = Boolean(details.bookmarkId);
  const bookmarked = Boolean(bookmarkId);
  details.bookmarkId = bookmarkId;
  if (bookmarked !== wasBookmarked) {
    details.bookmarkUserTotal = Math.max(
      0,
      details.bookmarkUserTotal + (bookmarked ? 1 : -1)
    );
  }
  return {
    count: details.bookmarkUserTotal,
    favorited: bookmarked,
    background: getBookmarkColor(details.bookmarkUserTotal),
  };
}

function buildItems(
  illustId: string,
  pages: IllustPages
): PreviewGalleryItem[] {
  return pages.regularUrls.map((previewUrl, index) => {
    const originalUrl = pages.originalUrls[index] ?? previewUrl;
    const rawName = new URL(originalUrl).pathname.split("/").pop() || "";
    const filename = sanitizeIllustFilename(
      rawName || `${illustId}_p${index}.jpg`
    );
    return {
      previewUrl,
      originalUrl,
      filename,
      width: pages.widths[index],
      height: pages.heights[index],
      recordLink: `https://www.pixiv.net/artworks/${illustId}#${index + 1}`,
    };
  });
}

function isUgoiraArtwork({ type, tags }: IllustrationDetails) {
  return checkIsUgoira(type) || checkIsUgoiraUsingTags(tags);
}

interface PixivGalleryContext {
  target: HTMLAnchorElement;
  details: Promise<IllustrationDetails | null>;
  resolved?: IllustrationDetails;
}

function buildMeta(details: IllustrationDetails): PreviewMeta {
  const { aiType, bookmarkId, bookmarkUserTotal, tags } = details;
  const badges: NonNullable<PreviewMeta["badges"]> = [];
  const isR18 = checkIsR18(tags);
  const isR18G = checkIsR18G(tags);
  const isAi = checkIsAiGenerated(aiType);
  const isAiAssisted = checkIsAiAssisted(tags);

  if (isR18 || isR18G) {
    badges.push({
      text: isR18G ? "R-18G" : "R-18",
      background: "rgb(255, 64, 96)",
    });
  }
  if (isUgoiraArtwork(details)) {
    badges.push({
      text: "preview_ugoira",
      background: "rgb(14, 116, 144)",
    });
  }
  if (isAi) {
    badges.push({
      text: "artwork_aiGenerated",
      background: "rgb(162, 28, 175)",
    });
  } else if (isAiAssisted) {
    badges.push({
      text: "artwork_aiAssisted",
      background: "rgb(109, 40, 217)",
    });
  }

  return {
    favorite: {
      count: bookmarkUserTotal,
      favorited: Boolean(bookmarkId),
      background: getBookmarkColor(bookmarkUserTotal),
    },
    badges,
  };
}

export function createPixivPreview(
  host: UiHost,
  downloadManager: DownloadManager
) {
  injectStyle(
    `
._layout-thumbnail img + div {
  pointer-events: none;
}
pixiv-icon[name="24/Play"] {
  pointer-events: none;
}`,
    PREVIEW_STYLE_ID
  );

  const initialCacheMax = getSettings().previewCacheMaxEntries;
  const pagesCache = createLru<IllustPages>(initialCacheMax);
  const pendingIllustPages = createPendingPromiseCache<IllustPages | null>();
  setUgoiraMetaCacheMaxEntries(initialCacheMax);

  function raceWithSignal<T>(promise: Promise<T>, signal?: AbortSignal) {
    if (!signal) return promise;
    if (signal.aborted) return Promise.reject(signal.reason);
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => reject(signal.reason);
      signal.addEventListener("abort", onAbort, { once: true });
      promise.then(
        (value) => {
          signal.removeEventListener("abort", onAbort);
          resolve(value);
        },
        (error) => {
          signal.removeEventListener("abort", onAbort);
          reject(error);
        }
      );
    });
  }

  async function loadIllustPages(illustId: string, signal?: AbortSignal) {
    const memoryCached = pagesCache.get(illustId);
    if (memoryCached) return memoryCached;
    if (signal?.aborted) return Promise.reject(signal.reason);

    return raceWithSignal(
      pendingIllustPages.run(illustId, async () => {
        const persisted = await getCachedIllustPages(illustId).catch(
          () => null
        );
        if (persisted) {
          pagesCache.set(illustId, persisted);
          return persisted;
        }

        const response = await fetch(getIllustPagesRequestUrl(illustId), {
          credentials: "same-origin",
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const data = (await response.json()) as GetIllustPagesResponse;
        if (data.error) {
          iLog.e(
            `An error occurred while requesting preview urls of illust ${illustId}: ${data.message}`
          );
          return null;
        }

        const pages = {
          regularUrls: data.body.map((item) => item.urls.regular),
          originalUrls: data.body.map((item) => item.urls.original),
          widths: data.body.map((item) => item.width),
          heights: data.body.map((item) => item.height),
        };
        pagesCache.set(illustId, pages);
        void cacheIllustPages(illustId, pages);
        return pages;
      }),
      signal
    );
  }

  document.addEventListener(
    "pointermove",
    (event) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.target === host.root.host ||
        !getSettings().linkBlank
      ) {
        return;
      }
      const anchor = getArtworkAnchor(event.target);
      if (anchor) {
        applyArtworkLinkBlank(anchor);
      }
    },
    { capture: true, passive: true }
  );

  const adapter: PreviewAdapter<HTMLAnchorElement, PixivGalleryContext> = {
    findTarget(eventTarget) {
      return getArtworkAnchor(eventTarget);
    },
    getTargetId(target) {
      return target.getAttribute("href");
    },
    resolveGallery(target, signal) {
      const parsed = parseArtworkHref(target.getAttribute("href"));
      if (!parsed) return null;
      const { illustId, explicitIndex } = parsed;

      const directUgoira = isDirectUgoiraAnchor(target);
      if (directUgoira && !getSettings().enableAnimePreview) return null;

      const context: PixivGalleryContext = {
        target,
        details: getIllustrationDetailsWithCache(illustId, {
          maxStale: getSettings().previewDetailsMaxStaleMs,
        }).catch((error) => {
          iLog.e(
            `An error occurred while fetching illustration details of ${illustId}:`,
            error
          );
          return null;
        }),
      };

      if (directUgoira) {
        disableUgoiraPlayOverlay(target);
        return {
          id: illustId,
          items: [],
          context,
          async resolveDownloadItem() {
            try {
              const pages = await loadIllustPages(illustId);
              const [item] = pages ? buildItems(illustId, pages) : [];
              return item ?? null;
            } catch (error) {
              iLog.e(
                `Failed to request the Ugoira cover of illust ${illustId}:`,
                error
              );
              return null;
            }
          },
        };
      }

      const memoryCached = pagesCache.get(illustId);
      if (memoryCached) {
        return {
          id: illustId,
          items: buildItems(illustId, memoryCached),
          explicitIndex,
          context,
        };
      }

      return (async () => {
        const pages = await loadIllustPages(illustId, signal);
        if (signal.aborted || !pages) return null;
        return {
          id: illustId,
          items: buildItems(illustId, pages),
          explicitIndex,
          context,
        };
      })().catch((error) => {
        if (!signal.aborted) {
          iLog.e(
            `An error occurred while requesting preview urls of illust ${illustId}:`,
            error
          );
        }
        return null;
      });
    },
    async loadMeta(target, _galleryId, signal, context) {
      if (!context) return null;
      const details = await context.details;
      if (signal.aborted || !details) return null;
      context.resolved = details;
      if (isUgoiraArtwork(details) && getSettings().enableAnimePreview) {
        disableUgoiraPlayOverlay(target);
      }
      return buildMeta(details);
    },
    async toggleFavorite({ context, signal }) {
      const details = context?.resolved ?? (await context?.details);
      if (!details) return null;
      signal.throwIfAborted();
      const currentlyBookmarked = Boolean(details.bookmarkId);
      const nextBookmarked = !currentlyBookmarked;
      try {
        const nativeMatch = resolveNativeBookmarkButton(
          context?.target,
          details.id,
          currentlyBookmarked
        );
        if (nativeMatch?.status === "ready") {
          const nextBookmarkId = await clickNativeBookmarkButton(
            nativeMatch.button,
            nextBookmarked,
            signal,
            { page: unsafeWindow }
          );
          return applyBookmark(
            details,
            syncNativeBookmark(details.id, nextBookmarkId)
          );
        }
        return applyBookmark(
          details,
          await toggleBookmark(details.id, details.bookmarkId)
        );
      } catch (error) {
        iLog.e(
          `Failed to change bookmark for illustration ${details.id}:`,
          error
        );
        throw error;
      }
    },
    subscribeFavorite(context, signal, onChange) {
      void context?.details.then((details) => {
        if (!details || signal.aborted) return;
        subscribeBookmark(
          details.id,
          (bookmarkId) => {
            if (!signal.aborted) onChange(applyBookmark(details, bookmarkId));
          },
          signal
        );
      });
    },
    renderCustomMedia({
      gallery,
      container,
      signal,
      onReady,
      onError,
      setActions,
    }) {
      if (!getSettings().enableAnimePreview) return false;
      const details = gallery.context?.resolved;
      if (gallery.items.length && (!details || !isUgoiraArtwork(details)))
        return false;

      const tools = getUgoiraDownloadTools();
      if (tools) {
        setActions?.([
          {
            label: "preview_downloadUgoira",
            async run(onProgress) {
              const format = getSettings().ugoiraDownloadFormat;
              let tags = gallery.context?.resolved?.tags;
              if (!tags) {
                void gallery.context?.details.then((details) => {
                  tags = details?.tags ?? [];
                });
              }
              let cover = gallery.items[0]?.previewUrl;
              if (!cover) {
                try {
                  cover = (await gallery.resolveDownloadItem?.())?.previewUrl;
                } catch {
                  // 缺少封面时仍继续下载，列表将不显示缩略图。
                }
              }
              try {
                const status = await downloadManager.startGenerated(
                  {
                    filename: `${gallery.id}_ugoira.${format}`,
                    recordLink: `https://www.pixiv.net/artworks/${gallery.id}`,
                    thumbnail: cover,
                    resolveDirectory: () => getDownloadDirectory(tags ?? []),
                    createBlob: (report, signal) =>
                      createUgoiraAnimation({
                        tools,
                        galleryId: gallery.id,
                        format,
                        onProgress: report,
                        signal,
                      }),
                  },
                  onProgress
                );
                return status === "completed" || status === "sent"
                  ? status
                  : false;
              } catch (error) {
                iLog.e(
                  `Failed to download Ugoira ${gallery.id} as ${format.toUpperCase()}:`,
                  error
                );
                return false;
              }
            },
          },
        ]);
      }

      return renderPixivUgoira({
        galleryId: gallery.id,
        container,
        signal,
        onReady,
        onError,
      });
    },
  };

  const engine = createPreviewEngine(host, adapter, pixivI18n, {
    settings: getSettings,
    subscribeSettings: (listener) => subscribeSettings(() => listener()),
    preloadCount: () => getSettings().previewPreloadCount,
    rememberLastPage: () => true,
    download(input, onProgress, _gallerySignal, context) {
      let tags: string[] | undefined;
      void context?.details.then((details) => {
        tags = details?.tags ?? [];
      });
      return downloadManager.start(
        {
          ...input,
          resolveDirectory: () => getDownloadDirectory(tags ?? []),
        },
        onProgress
      );
    },
  });

  subscribeSettings((next, prev) => {
    if (next.previewCacheMaxEntries !== prev.previewCacheMaxEntries) {
      pagesCache.setMaxSize(next.previewCacheMaxEntries);
      setUgoiraMetaCacheMaxEntries(next.previewCacheMaxEntries);
    }
    if (next.linkBlank !== prev.linkBlank) {
      syncArtworkLinksBlank(next.linkBlank);
    }
    if (!next.enableAnimePreview && prev.enableAnimePreview) {
      engine.stopCustomMedia();
    }
  });

  return engine;
}
