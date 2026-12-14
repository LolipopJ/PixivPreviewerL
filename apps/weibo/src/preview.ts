import type {
  PreviewAdapter,
  PreviewGallery,
  PreviewMeta,
} from "@previewer/core/preview";

import type { WeiboPictureTarget } from "#dom";
import {
  collectPostImages,
  findAlbumImages,
  findAlbumScope,
  findAlbumUid,
  findCommentScope,
  findGalleryScope,
  findPictureTarget,
  findPostScope,
  findStatusKey,
  pictureImageSelector,
  readTargetUrl,
} from "#dom";
import {
  clickNativeLikeButton,
  resolveNativeLikeButton,
  setStatusLike,
} from "#likes";
import { renderLivePhoto } from "#live-photo";
import type { WeiboPicture, WeiboStatusRecord } from "#media";
import { pictureFilename, pictureId } from "#media";
import type { StatusIndex } from "#status-index";

export interface WeiboPreviewContext {
  target?: WeiboPictureTarget;
  statusId?: string;
  record?: WeiboStatusRecord;
  pictures: WeiboPicture[];
  /** 评论区画廊只包含本条评论的图片，且不读取微博主体的点赞信息。 */
  comment?: boolean;
}

interface AdapterOptions {
  showFavoriteCount?: () => boolean;
  autoFavoriteOnDownload?: () => boolean;
  setLike?: typeof setStatusLike;
}

function matchesPicture(picture: WeiboPicture, id: string | undefined) {
  return Boolean(id && (picture.id === id || pictureId(picture.url) === id));
}

function readDomPicture(target: WeiboPictureTarget): WeiboPicture | undefined {
  const url = readTargetUrl(target);
  const id = url ? pictureId(url) : undefined;
  return url && id ? { id, url } : undefined;
}

function buildGallery(
  record: WeiboStatusRecord | undefined,
  statusId: string | undefined,
  target: WeiboPictureTarget,
  albumScope: HTMLElement | null
): PreviewGallery<WeiboPreviewContext> | null {
  const hovered = readTargetUrl(target);
  const hoveredId = hovered ? pictureId(hovered) : undefined;
  if (!hovered || !hoveredId) return null;

  const album = Boolean(albumScope);
  const comment = album ? undefined : findCommentScope(target);
  const indexed = comment ? [] : (record?.pictures ?? []);
  let pictures = indexed.length
    ? indexed
    : collectPostImages(target, album)
        .map(readDomPicture)
        .filter((picture): picture is WeiboPicture => Boolean(picture));

  if (!pictures.some((picture) => matchesPicture(picture, hoveredId))) {
    pictures = [{ id: hoveredId, url: hovered }, ...pictures];
  }

  if (
    pictures.some(
      (picture) => picture.width === undefined || picture.height === undefined
    )
  ) {
    const scope = findGalleryScope(target, album);
    const sizes = new Map<string, { width: number; height: number }>();
    const candidates = album
      ? findAlbumImages(albumScope ?? document)
      : scope.querySelectorAll<HTMLImageElement>(pictureImageSelector);
    for (const candidate of candidates) {
      if (!(candidate instanceof HTMLImageElement)) continue;
      const url = readTargetUrl(candidate);
      const id = url ? pictureId(url) : undefined;
      if (
        id &&
        candidate.naturalWidth > 0 &&
        candidate.naturalHeight > 0 &&
        !sizes.has(id)
      ) {
        sizes.set(id, {
          width: candidate.naturalWidth,
          height: candidate.naturalHeight,
        });
      }
    }

    pictures = pictures.map((picture) => {
      const size = sizes.get(picture.id);
      return {
        ...picture,
        width: picture.width ?? size?.width,
        height: picture.height ?? size?.height,
      };
    });
  }

  const initialIndex = Math.max(
    0,
    pictures.findIndex((picture) => matchesPicture(picture, hoveredId))
  );
  const id = statusId ?? record?.id ?? hoveredId;
  return {
    id,
    items: pictures.map((picture) => ({
      originalUrl: picture.url,
      previewUrl: picture.url,
      filename: pictureFilename(picture),
      recordLink: record?.link,
      width: picture.width,
      height: picture.height,
    })),
    initialIndex,
    context: {
      target,
      statusId: statusId ?? record?.id,
      record,
      pictures,
      ...(comment ? { comment: true } : {}),
    },
    customMediaPaging: true,
  };
}

export function createWeiboPreviewAdapter(
  index: StatusIndex,
  options: AdapterOptions = {}
): PreviewAdapter<WeiboPictureTarget, WeiboPreviewContext> {
  return {
    findTarget(eventTarget) {
      const target = findPictureTarget(eventTarget);
      if (!target) return null;
      const id = pictureId(readTargetUrl(target) ?? "");
      if (index.byPicture(id)?.video) return null;
      const album = findAlbumScope(target);
      if (album) {
        const key = findStatusKey(target);
        return key && index.get(key)?.video ? null : target;
      }
      if (findCommentScope(target)) return target;
      const key = findStatusKey(target);
      if (key && index.get(key)?.video) return null;
      return findPostScope(target) ? target : null;
    },
    getTargetId(target) {
      const url = readTargetUrl(target);
      const fallback =
        target instanceof HTMLVideoElement
          ? target.poster || target.src
          : target.src;
      return (url ? pictureId(url) : undefined) ?? (fallback || null);
    },
    async resolveGallery(target, signal) {
      const url = readTargetUrl(target);
      const id = url ? pictureId(url) : undefined;
      if (!id) return null;

      if (findCommentScope(target))
        return buildGallery(undefined, undefined, target, null);

      const key = findStatusKey(target);
      const albumScope = findAlbumScope(target);
      const albumUid = albumScope ? findAlbumUid() : undefined;
      const byPictureRecord = index.byPicture(id);
      const albumPidKey = albumScope
        ? index.albumStatusByPicture(id, albumUid)
        : undefined;
      let statusKey = key ?? albumPidKey ?? byPictureRecord?.id;
      let usedPositional = false;
      if (!statusKey && albumScope) {
        const position = findAlbumImages(albumScope).findIndex(
          (candidate) => candidate === target
        );
        statusKey =
          position >= 0
            ? index.albumStatusAt(position, albumUid, id)
            : undefined;
        usedPositional = Boolean(statusKey);
      }
      let record = statusKey ? index.get(statusKey) : byPictureRecord;
      if (statusKey && (!record || !record.complete)) {
        record = (await index.resolve(statusKey, signal, true)) ?? record;
      }
      if (signal.aborted) return null;
      if (record?.video) return null;
      if (
        usedPositional &&
        record &&
        !record.pictures.some((picture) => matchesPicture(picture, id))
      ) {
        record = undefined;
        statusKey = undefined;
      }

      return buildGallery(record, record?.id ?? statusKey, target, albumScope);
    },
    async loadMeta(_image, galleryId, signal, context) {
      if (context?.comment) return null;
      if (
        options.showFavoriteCount &&
        !options.showFavoriteCount() &&
        !options.autoFavoriteOnDownload?.()
      )
        return null;
      const statusId = context?.record?.id ?? context?.statusId ?? galleryId;
      const record = index.get(statusId) ?? context?.record;
      if (
        signal.aborted ||
        !record ||
        record.likeCount === undefined ||
        record.liked === undefined
      )
        return null;
      const meta: PreviewMeta = {
        favorite: {
          count: record.likeCount,
          favorited: record.liked,
        },
      };
      return meta;
    },
    async toggleFavorite({ gallery, context, favorite, signal }) {
      if (context?.comment) return null;
      const statusKey = context?.record?.id ?? context?.statusId ?? gallery.id;
      let record =
        (statusKey ? index.get(statusKey) : undefined) ?? context?.record;
      let mid =
        record?.mid ??
        (record?.id && /^\d+$/.test(record.id) ? record.id : undefined) ??
        (statusKey && /^\d+$/.test(statusKey) ? statusKey : undefined);
      if (!mid && statusKey) {
        record = (await index.resolve(statusKey, signal, true)) ?? record;
        mid =
          record?.mid ??
          (record?.id && /^\d+$/.test(record.id) ? record.id : undefined);
      }
      if (!mid || signal.aborted) return null;

      const liked = !favorite.favorited;
      const nativeMatch = resolveNativeLikeButton(
        context?.target,
        [mid, record?.id, record?.mblogid, context?.statusId],
        favorite.favorited
      );
      if (nativeMatch?.status === "ready") {
        await clickNativeLikeButton(nativeMatch.button, liked, signal, {
          statusId: mid,
        });
      } else {
        const setLike = options.setLike ?? setStatusLike;
        await setLike(mid, liked, signal);
      }
      const count = Math.max(0, favorite.count + (liked ? 1 : -1));
      index.setLike(record?.id ?? mid, liked, count);
      return { ...favorite, count, favorited: liked };
    },
    subscribeFavorite(context, signal, onChange) {
      if (context?.comment) return;
      if (
        options.showFavoriteCount &&
        !options.showFavoriteCount() &&
        !options.autoFavoriteOnDownload?.()
      )
        return;
      const statusId = context?.statusId ?? context?.record?.id;
      if (!statusId) return;
      const unsubscribe = index.subscribe((record) => {
        if (
          record.id !== statusId &&
          record.mid !== statusId &&
          record.mblogid !== statusId
        )
          return;
        if (record.likeCount === undefined || record.liked === undefined)
          return;
        onChange({ count: record.likeCount, favorited: record.liked });
      });
      signal.addEventListener("abort", unsubscribe, { once: true });
      if (signal.aborted) unsubscribe();
    },
    renderCustomMedia({
      gallery,
      container,
      pageIndex,
      signal,
      onReady,
      onError,
    }) {
      const picture = gallery.context?.pictures[pageIndex];
      if (!picture?.animatedUrl) return false;
      return renderLivePhoto(container, picture, signal, onReady, onError);
    },
  };
}
