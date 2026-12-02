import type { DownloadManager } from "@previewer/core/downloads";
import type { UiHost } from "@previewer/core/host";
import { createLru } from "@previewer/core/infra/lru";
import {
  createPreviewEngine,
  type PreviewAdapter,
  type PreviewGalleryItem,
  type PreviewMeta,
} from "@previewer/core/preview";

import { PREVIEW_STYLE_ID } from "../constants";
import { cacheIllustPages, getCachedIllustPages } from "../databases";
import {
  renderPixivUgoira,
  setUgoiraMetaCacheMaxEntries,
} from "../features/ugoira-renderer";
import {
  getIllustPagesRequestUrl,
  type GetIllustPagesResponse,
  getIllustrationDetailsWithCache,
} from "../services";
import type { IllustrationDetails } from "../types";
import {
  applyArtworkLinkBlank,
  getArtworkAnchor,
  syncArtworkLinksBlank,
} from "../utils/artwork-link";
import { injectStyle } from "../utils/dom";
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

function buildItems(
  illustId: string,
  pages: { regularUrls: string[]; originalUrls: string[] },
  directory?: string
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
      directory,
      recordLink: `https://www.pixiv.net/artworks/${illustId}#${index + 1}`,
    };
  });
}

function isUgoiraArtwork({ type, tags }: IllustrationDetails) {
  return checkIsUgoira(type) || checkIsUgoiraUsingTags(tags);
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
  const pagesCache = createLru<{
    regularUrls: string[];
    originalUrls: string[];
  }>(initialCacheMax);
  const detailsCache = createLru<IllustrationDetails>(initialCacheMax);
  setUgoiraMetaCacheMaxEntries(initialCacheMax);

  const detailRequests = new WeakMap<
    AbortSignal,
    Promise<IllustrationDetails | null>
  >();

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

  const adapter: PreviewAdapter<HTMLAnchorElement> = {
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

      detailRequests.set(
        signal,
        getIllustrationDetailsWithCache(illustId, {
          maxStale: getSettings().previewDetailsMaxStaleMs,
        }).catch((error) => {
          iLog.e(
            `An error occurred while fetching illustration details of ${illustId}:`,
            error
          );
          return null;
        })
      );

      if (directUgoira) {
        disableUgoiraPlayOverlay(target);
        return { id: illustId, items: [] };
      }

      const directory = getDownloadDirectory(
        detailsCache.get(illustId)?.tags ?? []
      );
      const memoryCached = pagesCache.get(illustId);
      if (memoryCached) {
        return {
          id: illustId,
          items: buildItems(illustId, memoryCached, directory),
          explicitIndex,
        };
      }

      return (async () => {
        const persisted = await getCachedIllustPages(illustId).catch(
          () => null
        );
        if (signal.aborted) return null;
        if (persisted) {
          pagesCache.set(illustId, persisted);
          return {
            id: illustId,
            items: buildItems(illustId, persisted, directory),
            explicitIndex,
          };
        }

        const response = await fetch(getIllustPagesRequestUrl(illustId), {
          signal,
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
        };
        pagesCache.set(illustId, pages);
        void cacheIllustPages(illustId, pages);
        if (signal.aborted) return null;
        return {
          id: illustId,
          items: buildItems(illustId, pages, directory),
          explicitIndex,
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
    async loadMeta(target, galleryId, signal) {
      const details = await detailRequests.get(signal);
      if (signal.aborted || !details) return null;
      detailsCache.set(galleryId, details);
      if (isUgoiraArtwork(details) && getSettings().enableAnimePreview) {
        disableUgoiraPlayOverlay(target);
      }
      return buildMeta(details);
    },
    renderCustomMedia({ gallery, container, meta, signal, onReady, onError }) {
      if (!getSettings().enableAnimePreview) return false;
      const details = meta && detailsCache.get(gallery.id);
      if (gallery.items.length && (!details || !isUgoiraArtwork(details)))
        return false;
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
    download(input, onProgress) {
      const id =
        input.recordLink?.match(/\/artworks\/(\d+)/)?.[1] ??
        input.filename.match(/^(\d+)/)?.[1];
      const directory =
        input.directory ??
        (id
          ? getDownloadDirectory(detailsCache.get(id)?.tags ?? [])
          : undefined);
      return downloadManager.start({ ...input, directory }, onProgress);
    },
  });

  subscribeSettings((next, prev) => {
    if (next.previewCacheMaxEntries !== prev.previewCacheMaxEntries) {
      pagesCache.setMaxSize(next.previewCacheMaxEntries);
      detailsCache.setMaxSize(next.previewCacheMaxEntries);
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
