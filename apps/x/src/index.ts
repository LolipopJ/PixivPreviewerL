import type { DownloadRecord } from "@previewer/core/downloads";
import {
  createDownloadManager,
  mountDownloadPanel,
  resolveSensitiveDownloadDirectory,
} from "@previewer/core/downloads";
import { createFavoriteFilter } from "@previewer/core/fav-filter";
import { createUiHost } from "@previewer/core/host";
import { createI18n } from "@previewer/core/i18n";
import { addShadowStyle, onDomReady } from "@previewer/core/infra/dom";
import type {
  PreviewAdapter,
  PreviewGalleryItem,
} from "@previewer/core/preview";
import {
  createPreviewEngine,
  renderLoopingVideo,
} from "@previewer/core/preview";
import {
  createSettingsStore,
  mountSettingsPanel,
} from "@previewer/core/settings";

import { csrfToken } from "./api";
import { createTwitterGif } from "./gif-download";
import { messages } from "./i18n";
import {
  clickNativeLikeButton,
  resolveNativeLikeButton,
  setTweetLike,
} from "./likes";
import { mountNativeDock } from "./native-dock";
import type { Photo } from "./photos";
import {
  buildSensitiveBadges,
  findMediaTarget,
  getMediaTargetId,
  gifPosterUrl,
  loadOriginalPhoto,
  mediaImage,
  mediaLink,
  mergePhotoWarnings,
  originalSources,
  photoSensitivity,
  readGallery,
  readPhoto,
  readPostPhotos,
  readPostTweet,
  readRelayProvidedVariables,
  resolveTargetStatus,
  videoAssetFromUrl,
  withDimensions,
} from "./photos";
import { createBackToTop } from "./scroll-top";
import { xSettingsSchema } from "./settings";
import { captureTweets } from "./tweets";

const isDirectMedia = location.hostname === "pbs.twimg.com";
const tweets = isDirectMedia ? undefined : captureTweets(unsafeWindow);
const isMediaPage = (url: URL) => /^\/[a-z\d_]+\/media\/?$/i.test(url.pathname);

// X 的西文字体栈让行框基线偏高，给徽章顶部补 2px 让文字下移 1px，图标同步上移抵消。
const badgeBaselineStyle = `
  .preview-header .preview-badge { padding: 2px 8px 0; }
  .preview-header .preview-badge > svg { transform: translateY(-1px); }
`;

let getActiveSettings: () => typeof xSettingsSchema.defaults = () =>
  xSettingsSchema.defaults;

function item(
  photo: Photo,
  status?: string,
  possiblySensitive?: boolean
): PreviewGalleryItem {
  const recordLink = status
    ? location.origin + "/i/web/status/" + status
    : undefined;
  const resolveDirectory = status
    ? () => {
        const active = getActiveSettings();
        const level = photoSensitivity(photo, {
          possiblySensitive:
            possiblySensitive ?? tweets?.get(status)?.possiblySensitive,
          includePossiblySensitive: active.includePossiblySensitiveDownloads,
        });
        return resolveSensitiveDownloadDirectory(active, level);
      }
    : undefined;

  if (photo.animatedUrl) {
    return {
      originalUrl: photo.animatedUrl,
      previewUrl: photo.posterUrl,
      filename: `${photo.asset}.${getActiveSettings().gifDownloadFormat}`,
      badges: [{ text: "badgeGif", background: "rgb(14, 116, 144)" }],
      width: photo.width,
      height: photo.height,
      recordLink,
      resolveDirectory,
    };
  }

  const sources = originalSources(photo);
  return {
    originalUrl: sources[0].url,
    downloadSources: sources,
    width: photo.width,
    height: photo.height,
    recordLink,
    resolveDirectory,
    loadImage: (signal) => loadOriginalPhoto(photo, signal),
  };
}

function readLikeState(target: Element, id: string) {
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

interface XPreviewContext {
  target: Element;
  photos: Photo[];
}

const preview: PreviewAdapter<Element, XPreviewContext> = {
  findTarget(eventTarget) {
    if (isDirectMedia)
      return eventTarget instanceof HTMLImageElement ? eventTarget : null;
    return (
      findMediaTarget(eventTarget, (status) =>
        Boolean(tweets?.get(status)?.photos?.some((photo) => photo.animatedUrl))
      ) ?? null
    );
  },
  getTargetId: getMediaTargetId,
  resolveGallery(target) {
    if (isDirectMedia && target instanceof HTMLImageElement) {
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
    const status = resolveTargetStatus(target);
    if (!status) return null;
    const captured = tweets?.get(status);
    const mergedPhotos = mergePhotoWarnings(
      captured?.photos,
      readPostPhotos(target, status)
    );
    const possiblySensitive =
      readPostTweet(target, status)?.possibly_sensitive ??
      captured?.possiblySensitive;
    const gallery = readGallery(target, mergedPhotos);
    return gallery
      ? {
          id: status,
          items: gallery.photos.map((photo) =>
            item(photo, status, possiblySensitive)
          ),
          initialIndex: gallery.start,
          customMediaPaging: true,
          context: { target, photos: gallery.photos },
        }
      : null;
  },
  async loadMeta(target, id, signal) {
    if (isDirectMedia) return null;
    let { count, favorited } = readLikeState(target, id);
    if (tweets && (count === undefined || favorited === undefined)) {
      if (csrfToken()) {
        try {
          await tweets.fetchTweet(
            id,
            signal,
            readRelayProvidedVariables(target)
          );
        } catch {
          // Keep any partial metadata already available from Relay/DOM.
        }
        if (signal.aborted) return null;
        ({ count, favorited } = readLikeState(target, id));
      } else if (count !== undefined && favorited === undefined) {
        favorited = false;
      }
    }
    const captured = tweets?.get(id);
    const photos = mergePhotoWarnings(
      captured?.photos,
      readPostPhotos(target, id)
    );
    const possiblySensitive =
      readPostTweet(target, id)?.possibly_sensitive ??
      captured?.possiblySensitive;
    const badges = buildSensitiveBadges(photos, possiblySensitive);
    const favorite =
      count !== undefined && favorited !== undefined
        ? { count, favorited }
        : undefined;
    return favorite || badges.length
      ? {
          ...(favorite ? { favorite } : {}),
          ...(badges.length ? { badges } : {}),
        }
      : null;
  },
  async toggleFavorite({ gallery, context, favorite, signal }) {
    if (!tweets) return null;
    const favorited = !favorite.favorited;
    const nativeMatch = resolveNativeLikeButton(
      context?.target,
      gallery.id,
      favorite.favorited
    );
    if (nativeMatch?.status === "ready") {
      await clickNativeLikeButton(nativeMatch.button, favorited, signal, {
        tweetId: gallery.id,
        page: unsafeWindow,
      });
      const current = context?.target
        ? readPostTweet(context.target, gallery.id)
        : undefined;
      const count =
        current?.favorited === favorited &&
        typeof current.favorite_count === "number"
          ? current.favorite_count
          : Math.max(0, favorite.count + (favorited ? 1 : -1));
      tweets.syncNative(gallery.id, favorited, count);
      return { ...favorite, count, favorited };
    }
    await setTweetLike(gallery.id, favorited, signal);
    const count = Math.max(0, favorite.count + (favorited ? 1 : -1));
    tweets.setLike(gallery.id, favorited, count, favorite.favorited);
    return { ...favorite, count, favorited };
  },
  renderCustomMedia({
    gallery,
    container,
    pageIndex,
    signal,
    onReady,
    onError,
  }) {
    const media = gallery.context?.photos[pageIndex];
    if (!media?.animatedUrl) return false;
    return renderLoopingVideo(
      container,
      media.animatedUrl,
      signal,
      onReady,
      onError
    );
  },
};

function hideLikedTiles() {
  for (const anchor of document.querySelectorAll<HTMLAnchorElement>(
    'a[href*="/status/"][href*="/photo/"], a[href*="/status/"][href*="/video/"]'
  )) {
    const post = mediaLink(anchor);
    if (!post) continue;
    const { favorited } = readLikeState(anchor, post.status);
    if (favorited !== true) continue;
    const tile = anchor.closest<HTMLElement>('[role="listitem"]') ?? anchor;
    tile.hidden = true;
    tile.style.setProperty("display", "none", "important");
    tile.dataset.previewerHidden = post.status;
  }
}

function downloadImages(record: DownloadRecord) {
  if (record.thumbnail) {
    const thumbnail = mediaImage(record.thumbnail, "360x360");
    const preview = mediaImage(record.thumbnail, "large");
    if (thumbnail && preview) return { thumbnail, preview };
  }
  const asset = videoAssetFromUrl(record.url);
  if (asset) {
    return {
      thumbnail: gifPosterUrl(asset, undefined, "360x360"),
      preview: gifPosterUrl(asset, undefined, "large"),
    };
  }
  const thumbnail = mediaImage(record.url, "360x360");
  const preview = mediaImage(record.url, "large");
  return thumbnail && preview ? { thumbnail, preview } : undefined;
}

onDomReady(() => {
  const settings = createSettingsStore("xpreviewer", xSettingsSchema);
  getActiveSettings = () => settings.value;
  const i18n = createI18n(settings.value.language, messages);
  settings.subscribe(() => i18n.setLanguage(settings.value.language));
  new MutationObserver(i18n.refresh).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang"],
  });

  const host = createUiHost(document);
  addShadowStyle(host.root, badgeBaselineStyle);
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
    mountNativeDock(host, unsafeWindow);
  }

  createPreviewEngine(host, preview, i18n, {
    settings: () => settings.value,
    subscribeSettings: settings.subscribe,
    rememberLastPage: () => isMediaPage(new URL(location.href)),
    download: downloads
      ? (input, onProgress, _gallerySignal, context) => {
          const media = context?.photos.find(
            (photo) => photo.animatedUrl === input.url
          );
          if (!media?.animatedUrl) return downloads.start(input, onProgress);
          const thumbnail = gifPosterUrl(
            media.asset,
            media.posterUrl,
            "360x360"
          );
          if (getActiveSettings().gifDownloadFormat === "mp4") {
            return downloads.start(
              { ...input, filename: `${media.asset}.mp4`, thumbnail },
              onProgress
            );
          }
          return downloads.startGenerated(
            {
              filename: `${media.asset}.gif`,
              recordLink: input.recordLink,
              thumbnail,
              resolveDirectory: input.resolveDirectory,
              createBlob: (report, signal, onBytes) =>
                createTwitterGif({
                  url: media.animatedUrl!,
                  onProgress: report,
                  onBytes,
                  signal,
                }),
            },
            undefined,
            onProgress
          );
        }
      : undefined,
  });
});
