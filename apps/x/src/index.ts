import type { DownloadRecord } from "@previewer/core/downloads";
import {
  createDownloadManager,
  mountDownloadPanel,
} from "@previewer/core/downloads";
import { createFavoriteFilter } from "@previewer/core/fav-filter";
import { createUiHost } from "@previewer/core/host";
import { createI18n } from "@previewer/core/i18n";
import { onDomReady } from "@previewer/core/infra/dom";
import type {
  PreviewAdapter,
  PreviewGalleryItem,
} from "@previewer/core/preview";
import { createPreviewEngine, previewSettings } from "@previewer/core/preview";
import {
  composeSettingsSchema,
  createSettingsStore,
  mountSettingsPanel,
} from "@previewer/core/settings";

import { setTweetLike } from "./likes";
import type { Photo } from "./photos";
import {
  findPhotoAnchor,
  loadOriginalPhoto,
  mediaImage,
  originalSources,
  photoLink,
  readGallery,
  readPhoto,
  readPostTweet,
  withDimensions,
} from "./photos";
import { createBackToTop } from "./scroll-top";
import { captureTweets } from "./tweets";

const isDirectMedia = location.hostname === "pbs.twimg.com";
const tweets = isDirectMedia ? undefined : captureTweets(unsafeWindow);
const isMediaPage = (url: URL) => /^\/[a-z\d_]+\/media\/?$/i.test(url.pathname);

const schema = composeSettingsSchema([
  {
    key: "language",
    kind: "select",
    defaultValue: "auto",
    options: [
      { value: "auto", label: "auto" },
      { value: "en", label: "English" },
      { value: "zh-CN", label: "简体中文" },
    ],
  },
  ...previewSettings,
]);

function item(photo: Photo, status?: string): PreviewGalleryItem {
  const sources = originalSources(photo);
  return {
    originalUrl: sources[0].url,
    downloadSources: sources,
    width: photo.width,
    height: photo.height,
    recordLink: status
      ? location.origin + "/i/web/status/" + status
      : undefined,
    loadImage: (signal) => loadOriginalPhoto(photo, signal),
  };
}

function readLikeState(target: HTMLAnchorElement, id: string) {
  const current = readPostTweet(target, id);
  // 原生状态偏离操作前的基线后重新生效，即使随后又变回原样。
  tweets?.syncNative(id, current?.favorited);
  const captured = tweets?.get(id);
  if (captured?.likeOverride) {
    return { count: captured.favoriteCount, favorited: captured.favorited };
  }
  return {
    count: current?.favorite_count ?? captured?.favoriteCount,
    favorited: current?.favorited ?? captured?.favorited,
  };
}

const preview: PreviewAdapter<HTMLAnchorElement | HTMLImageElement> = {
  findTarget(eventTarget) {
    if (isDirectMedia)
      return eventTarget instanceof HTMLImageElement ? eventTarget : null;
    return findPhotoAnchor(eventTarget) ?? null;
  },
  getTargetId(target) {
    return target instanceof HTMLAnchorElement
      ? target.pathname
      : target.currentSrc || target.src;
  },
  resolveGallery(target) {
    if (target instanceof HTMLImageElement) {
      const photo = readPhoto(target.currentSrc || target.src, target.alt);
      return photo
        ? {
            id: photo.asset,
            items: [
              item(
                withDimensions(
                  photo,
                  target.naturalWidth || undefined,
                  target.naturalHeight || undefined
                )
              ),
            ],
          }
        : null;
    }
    const link = photoLink(target);
    if (!link) return null;
    const gallery = readGallery(target, tweets?.get(link.status)?.photos);
    return gallery
      ? {
          id: link.status,
          items: gallery.photos.map((photo) => item(photo, link.status)),
          initialIndex: gallery.start,
        }
      : null;
  },
  async loadMeta(target, id) {
    if (!(target instanceof HTMLAnchorElement)) return null;
    const { count, favorited } = readLikeState(target, id);
    return count !== undefined && favorited !== undefined
      ? { favorite: { count, favorited } }
      : null;
  },
  async toggleFavorite({ gallery, favorite, signal }) {
    if (!tweets) return null;
    const favorited = !favorite.favorited;
    await setTweetLike(gallery.id, favorited, signal);
    const count = Math.max(0, favorite.count + (favorited ? 1 : -1));
    tweets.setLike(gallery.id, favorited, count, favorite.favorited);
    return { ...favorite, count, favorited };
  },
};

function hideLikedTiles() {
  for (const anchor of document.querySelectorAll<HTMLAnchorElement>(
    'a[href*="/status/"][href*="/photo/"]'
  )) {
    const post = photoLink(anchor);
    if (!post) continue;
    const { favorited } = readLikeState(anchor, post.status);
    if (favorited !== true) continue;
    const tile = anchor.closest<HTMLElement>("article") ?? anchor;
    tile.hidden = true;
    tile.style.setProperty("display", "none", "important");
    tile.dataset.previewerHidden = post.status;
  }
}

function downloadImages(record: DownloadRecord) {
  const thumbnail = mediaImage(record.url, "360x360");
  const preview = mediaImage(record.url, "large");
  return thumbnail && preview ? { thumbnail, preview } : undefined;
}

onDomReady(() => {
  const settings = createSettingsStore("xpreviewer", schema);
  const i18n = createI18n(settings.value.language, {
    en: {
      favorite: "Like",
      hideFavorited: "Hide liked posts",
      showFavoriteCount: "Show like count",
      tags: "Hashtags",
    },
    "zh-CN": {
      favorite: "爱心",
      hideFavorited: "过滤已爱心",
      showFavoriteCount: "显示爱心数",
      tags: "话题",
    },
  });
  settings.subscribe(() => i18n.setLanguage(settings.value.language));
  new MutationObserver(i18n.refresh).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang"],
  });

  const host = createUiHost(document, {
    dockOffset: { bottom: 48 },
  });
  const openSettings = mountSettingsPanel(host, settings, i18n);
  const menu = GM_registerMenuCommand(i18n.t("settings"), openSettings);
  i18n.subscribe(() => {
    GM_registerMenuCommand(i18n.t("settings"), openSettings, { id: menu });
  });

  const downloads = isDirectMedia
    ? undefined
    : createDownloadManager({
        namespace: "xpreviewer",
        buildRequestOptions: () => ({ anonymous: true }),
        resolveRecordLink: (record) => record.recordLink,
      });
  if (downloads) {
    createFavoriteFilter(
      host,
      i18n,
      {
        isSupportedPage: isMediaPage,
        hideFavoritedItems: hideLikedTiles,
      },
      unsafeWindow
    );
    mountDownloadPanel(host, downloads, i18n, {
      recordImages: downloadImages,
    });
    createBackToTop(host, i18n, unsafeWindow);
  }

  createPreviewEngine(host, preview, i18n, {
    settings: () => settings.value,
    subscribeSettings: settings.subscribe,
    rememberLastPage: () => isMediaPage(new URL(location.href)),
    download: downloads?.start,
  });
});
