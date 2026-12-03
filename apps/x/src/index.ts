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

import type { Photo } from "./photos";
import {
  findPhotoAnchor,
  loadOriginalPhoto,
  originalSources,
  photoLink,
  readGallery,
  readPhoto,
  readPostTweet,
} from "./photos";
import { captureTweets } from "./tweets";

const isDirectMedia = location.hostname === "pbs.twimg.com";
const tweets = isDirectMedia ? undefined : captureTweets(unsafeWindow);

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
  return {
    originalUrl: originalSources(photo)[0].url,
    recordLink: status
      ? location.origin + "/i/web/status/" + status
      : undefined,
    loadImage: (signal) => loadOriginalPhoto(photo, signal),
  };
}

function readLikeState(target: HTMLAnchorElement, id: string) {
  const current = readPostTweet(target, id);
  const captured = tweets?.get(id);
  const currentHashtags = current?.entities?.hashtags?.flatMap((entry) =>
    typeof entry.text === "string" ? [entry.text] : []
  );
  return {
    count: current?.favorite_count ?? captured?.favoriteCount,
    favorited: current?.favorited ?? captured?.favorited,
    hashtags: currentHashtags?.length ? currentHashtags : captured?.hashtags,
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
      return photo ? { id: photo.asset, items: [item(photo)] } : null;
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
    const { count, favorited, hashtags } = readLikeState(target, id);
    const tags = hashtags?.map((name) => ({
      name,
      href: location.origin + "/hashtag/" + encodeURIComponent(name),
    }));
    if (count !== undefined && favorited !== undefined) {
      return { favorite: { count, favorited }, tags };
    }
    return tags?.length ? { tags } : null;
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

  const host = createUiHost();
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
    mountDownloadPanel(host, downloads, i18n);
    createFavoriteFilter(
      host,
      i18n,
      {
        isSupportedPage: (url) => /^\/[a-z\d_]+\/media\/?$/i.test(url.pathname),
        hideFavoritedItems: hideLikedTiles,
      },
      unsafeWindow
    );
  }

  createPreviewEngine(host, preview, i18n, {
    settings: () => settings.value,
    subscribeSettings: settings.subscribe,
    download: downloads?.start,
  });
});
