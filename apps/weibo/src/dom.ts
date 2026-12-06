import { normalizeImageUrl, toLargeImageUrl } from "#media";

export const pictureImageSelector =
  "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_']";
const pictureTargetSelector = `${pictureImageSelector}, video[poster]`;
const pictureContainerSelector = ".woo-picture-main";
const postSelector = "article, [action-type='feed_list_item'], .vue-feed-item";
const commentSelector = ".item1 .con1";

export type WeiboPictureTarget = HTMLImageElement | HTMLVideoElement;

export function readImageUrl(image: HTMLImageElement) {
  const url = normalizeImageUrl(image.currentSrc || image.src);
  return url ? toLargeImageUrl(url) : undefined;
}

function isAnimatedVideo(video: HTMLVideoElement) {
  return (
    /(?:^|[?&])label=(?:gif|dynamic)_mp4(?:&|$)/i.test(
      video.currentSrc || video.src
    ) || /\.gif(?:[?#]|$)/i.test(video.poster)
  );
}

export function readTargetUrl(target: WeiboPictureTarget) {
  if (target instanceof HTMLVideoElement) {
    const url = normalizeImageUrl(target.poster);
    return url ? toLargeImageUrl(url) : undefined;
  }
  return readImageUrl(target);
}

function isPictureTarget(element: Element): element is WeiboPictureTarget {
  if (element instanceof HTMLImageElement) {
    return readImageUrl(element) !== undefined;
  }
  return element instanceof HTMLVideoElement && isAnimatedVideo(element);
}

export function isVideoCover(container: Element) {
  return Boolean(
    container.querySelector(
      '[class*="_videotime_"], [class*="_videobox_"], [class*="woo-picture-video"], .woo-font--play'
    )
  );
}

export function findPictureTarget(eventTarget: EventTarget | null) {
  if (!(eventTarget instanceof Element)) return;
  const direct = eventTarget.closest(pictureTargetSelector);
  const container = (direct ?? eventTarget).closest(pictureContainerSelector);
  if (!container || isVideoCover(container)) return;
  if (direct && isPictureTarget(direct)) return direct;
  return Array.from(container.querySelectorAll(pictureTargetSelector)).find(
    isPictureTarget
  );
}

export function findStatusKey(element: Element) {
  const holder = element.closest("[mid], [data-mid]");
  const attribute =
    holder?.getAttribute("mid") ?? holder?.getAttribute("data-mid");
  if (attribute && /^[A-Za-z0-9]+$/.test(attribute)) return attribute;

  const scope =
    element.closest("article") ??
    element.closest(pictureContainerSelector) ??
    element;
  const candidates = [
    element.closest<HTMLAnchorElement>("a[href]"),
    ...scope.querySelectorAll<HTMLAnchorElement>("a[href]"),
  ];
  for (const link of candidates) {
    if (!link) continue;
    const match =
      /weibo\.com\/(?:u\/)?\d+\/([A-Za-z0-9]+)/.exec(link.href) ??
      /weibo\.com\/(?:detail|status)\/([A-Za-z0-9]+)/.exec(link.href);
    if (match) return match[1];
  }
}

export function findPostScope(element: Element) {
  return element.closest<HTMLElement>(postSelector);
}

/** 评论正文容器；嵌套回复各自位于自己的 `.item1` 内。 */
export function findCommentScope(element: Element) {
  return element.closest<HTMLElement>(commentSelector);
}

export function findAlbumScope(element: Element) {
  return element.closest<HTMLElement>('[class*="_album_"]');
}

export function findAlbumUid(
  pathname = typeof location === "undefined" ? "" : location.pathname
) {
  return /^\/(?:u\/)?(\d+)(?:\/|$)/.exec(pathname)?.[1];
}

export function hasFeedSurface(scope: ParentNode = document) {
  return Boolean(
    scope.querySelector('[class*="_album_"]') ??
    scope.querySelector(postSelector)
  );
}

export function findGalleryScope(
  image: WeiboPictureTarget,
  album: boolean
): ParentNode {
  if (album) return document;
  return (
    findCommentScope(image) ??
    findPostScope(image) ??
    image.closest(pictureContainerSelector)?.parentElement ??
    document
  );
}

export function collectPostImages(image: WeiboPictureTarget, album: boolean) {
  if (album) return [image];
  const scope = findGalleryScope(image, album);
  return Array.from(scope.querySelectorAll(pictureTargetSelector))
    .filter((candidate) => {
      const container = candidate.closest(pictureContainerSelector);
      return (
        !container || (!isVideoCover(container) && isPictureTarget(candidate))
      );
    })
    .filter((candidate): candidate is WeiboPictureTarget =>
      isPictureTarget(candidate)
    );
}

export function findAlbumImages(scope: ParentNode = document) {
  const album =
    scope instanceof Element && scope.matches('[class*="_album_"]')
      ? scope
      : scope.querySelector<HTMLElement>('[class*="_album_"]');
  return Array.from(
    (album ?? scope).querySelectorAll<HTMLImageElement>(pictureImageSelector)
  );
}
