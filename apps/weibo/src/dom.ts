import { normalizeImageUrl, toLargeImageUrl } from "#media";

export const pictureImageSelector =
  "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_'], .media-piclist img, .media-pic img";
const pictureTargetSelector = `${pictureImageSelector}, video[poster]`;
const pictureContainerSelector =
  ".woo-picture-main, .media-piclist li, .media-pic";
const postSelector = "article, [action-type='feed_list_item'], .vue-feed-item";
const retweetSelector = ".retweet, [class*='_retweet_'], .card-comment";
const commentSelector = ".item1 .con1, .card-review";

export type WeiboPictureTarget = HTMLImageElement | HTMLVideoElement;

export function readImageUrl(image: HTMLImageElement) {
  const url = normalizeImageUrl(image.currentSrc || image.src);
  return url ? toLargeImageUrl(url) : undefined;
}

function isAnimatedVideo(video: HTMLVideoElement) {
  return (
    /(?:^|[?&])(?:label=(?:gif|dynamic)_mp4(?:&|$)|livephoto=)/i.test(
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
  return (
    element instanceof HTMLVideoElement &&
    isAnimatedVideo(element) &&
    readTargetUrl(element) !== undefined
  );
}

export function isVideoCover(container: Element) {
  return Boolean(
    container.querySelector(
      '[class*="_videotime_"], [class*="_videobox_"], [class*="woo-picture-video"], .woo-font--play, .media-video, .wbpv-poster, .icon-play'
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

function readStatusAttribute(holder: Element | null) {
  const attribute =
    holder?.getAttribute("mid") ?? holder?.getAttribute("data-mid");
  return attribute && /^[A-Za-z0-9]+$/.test(attribute) ? attribute : undefined;
}

function readActionDataMid(scope: ParentNode) {
  for (const node of scope.querySelectorAll("[action-data]")) {
    const data = node.getAttribute("action-data") ?? "";
    const match = /(?:^|&)mid=([A-Za-z0-9]+)(?:&|$)/.exec(data);
    if (match?.[1]) return match[1];
  }
}

function readStatusLink(scope: ParentNode, direct?: HTMLAnchorElement | null) {
  const candidates = [
    direct ?? null,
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

export function findRetweetScope(element: Element) {
  return element.closest<HTMLElement>(retweetSelector);
}

export function findStatusKey(element: Element) {
  const retweet = findRetweetScope(element);
  const holder = element.closest("[mid], [data-mid]");
  if (holder && (!retweet || retweet.contains(holder))) {
    const attribute = readStatusAttribute(holder);
    if (attribute) return attribute;
  }

  const directLink = element.closest<HTMLAnchorElement>("a[href]");
  if (retweet) {
    const retweetKey =
      readStatusLink(retweet, directLink) ?? readActionDataMid(retweet);
    if (retweetKey) return retweetKey;
  }

  const fallbackAttribute = readStatusAttribute(holder);
  if (fallbackAttribute) return fallbackAttribute;

  const scope =
    findPostScope(element) ??
    element.closest(pictureContainerSelector) ??
    element;
  return readStatusLink(scope, directLink);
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

export function findFeedSurface(scope: ParentNode = document) {
  return (
    scope.querySelector('[class*="_album_"]') ??
    scope.querySelector(postSelector) ??
    scope.querySelector(".media-piclist")
  );
}

export function hasFeedSurface(scope: ParentNode = document) {
  return Boolean(findFeedSurface(scope));
}

export function findGalleryScope(
  image: WeiboPictureTarget,
  album: boolean
): ParentNode {
  if (album) return document;
  return (
    findCommentScope(image) ??
    findRetweetScope(image) ??
    findPostScope(image) ??
    image.closest(pictureContainerSelector)?.parentElement ??
    document
  );
}

export function collectPostImages(image: WeiboPictureTarget, album: boolean) {
  if (album) return [image];
  const scope = findGalleryScope(image, album);
  const comment = findCommentScope(image);
  const inRetweet = Boolean(findRetweetScope(image));
  return Array.from(scope.querySelectorAll(pictureTargetSelector))
    .filter((candidate) => {
      if (findCommentScope(candidate) !== comment) return false;
      if (!inRetweet) {
        const nestedRetweet = findRetweetScope(candidate);
        if (
          nestedRetweet &&
          nestedRetweet !== scope &&
          scope.contains(nestedRetweet)
        ) {
          return false;
        }
      }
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
