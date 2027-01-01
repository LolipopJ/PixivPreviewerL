import type { SensitivityLevel } from "@previewer/core/downloads";

import { extractStatusHref, resolveArticleTweetId } from "#likes";

const mediaLinkSelector =
  'a[href*="/status/"][href*="/photo/"], a[href*="/status/"][href*="/video/"]';
const photoPath = /^\/(?:\w+|i\/web)\/status\/(\d+)\/photo\/([1-9]\d*)\/?$/;
const videoPath = /^\/(?:\w+|i\/web)\/status\/(\d+)\/video\/([1-9]\d*)\/?$/;
const statusPagePath = /^\/(?:\w+|i\/web)\/status\/(\d+)(?:\/|$)/;
const mediaPrefix = "https://pbs.twimg.com/media/";
const mediaPath = /^\/media\/([\w-]+)(?:\.([a-z]+))?(?::[\w-]+)?$/i;
const gifThumbPrefix = "https://pbs.twimg.com/tweet_video_thumb/";
const gifThumbPath =
  /^\/tweet_video_thumb\/([\w-]+)(?:\.([a-z]+))?(?::[\w-]+)?$/i;
const gifVideoPrefix = "https://video.twimg.com/tweet_video/";
const gifVideoPath = /^\/tweet_video\/([\w-]+)\.mp4$/i;
const quotedFrameSelector = '[data-slot="embedded-tweet-frame"]';

export interface Original {
  url: string;
  filename: string;
}

export interface SensitiveMediaWarning {
  adultContent?: boolean;
  graphicViolence?: boolean;
  other?: boolean;
}

export interface Photo {
  asset: string;
  format: string | undefined;
  alt: string;
  width?: number;
  height?: number;
  animatedUrl?: string;
  posterUrl?: string;
  sensitiveWarning?: SensitiveMediaWarning;
}

function normalizeWarningToken(raw: string): string {
  return raw.toLowerCase().replace(/[\s_-]+/g, "");
}

function applyWarningToken(warning: SensitiveMediaWarning, raw: string) {
  const token = normalizeWarningToken(raw);
  if (token === "adultcontent" || token === "nudity") {
    warning.adultContent = true;
  } else if (token === "graphicviolence" || token === "violence") {
    warning.graphicViolence = true;
  } else if (token === "other" || token === "sensitive") {
    warning.other = true;
  }
}

export function parseSensitiveMediaWarning(
  raw: unknown
): SensitiveMediaWarning | undefined {
  if (!raw) return undefined;
  const warning: SensitiveMediaWarning = {};
  if (typeof raw === "string") {
    applyWarningToken(warning, raw);
  } else if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string") applyWarningToken(warning, item);
    }
  } else if (typeof raw === "object") {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (value === true || value === "true" || value === 1) {
        applyWarningToken(warning, key);
      }
    }
  }
  return warning.adultContent || warning.graphicViolence || warning.other
    ? warning
    : undefined;
}

function mergeWarnings(
  a?: SensitiveMediaWarning,
  b?: SensitiveMediaWarning
): SensitiveMediaWarning | undefined {
  if (!a) return b;
  if (!b) return a;
  return {
    ...(a.adultContent || b.adultContent ? { adultContent: true } : {}),
    ...(a.graphicViolence || b.graphicViolence
      ? { graphicViolence: true }
      : {}),
    ...(a.other || b.other ? { other: true } : {}),
  };
}

function asObject(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function extractSensitiveMediaWarning(
  entity: unknown
): SensitiveMediaWarning | undefined {
  const item = asObject(entity);
  if (!item) return undefined;
  const ext = asObject(item.ext);
  const extWarning = asObject(ext?.sensitive_media_warning);
  const extR = asObject(extWarning?.r);
  const mediaResults = asObject(item.media_results);
  const mediaResult = asObject(mediaResults?.result) ?? mediaResults;
  const candidates = [
    item.sensitive_media_warning,
    item.ext_sensitive_media_warning,
    extR?.ok,
    ext?.sensitive_media_warning,
    mediaResult?.sensitive_media_warning,
    mediaResult?.ext_sensitive_media_warning,
  ];
  let merged: SensitiveMediaWarning | undefined;
  for (const candidate of candidates) {
    merged = mergeWarnings(merged, parseSensitiveMediaWarning(candidate));
  }
  return merged;
}

export function mergePhotoWarnings(
  primary?: readonly Photo[],
  secondary?: readonly Photo[]
): Photo[] | undefined {
  if (!primary?.length) return secondary ? [...secondary] : undefined;
  if (!secondary?.length) return [...primary];
  const byAsset = new Map(secondary.map((photo) => [photo.asset, photo]));
  return primary.map((photo) => {
    const extra = byAsset.get(photo.asset);
    if (!extra) return photo;
    const warning = mergeWarnings(
      photo.sensitiveWarning,
      extra.sensitiveWarning
    );
    const animatedUrl = photo.animatedUrl ?? extra.animatedUrl;
    const posterUrl = photo.posterUrl ?? extra.posterUrl;
    const width = photo.width ?? extra.width;
    const height = photo.height ?? extra.height;
    return {
      ...photo,
      ...(width !== undefined ? { width } : {}),
      ...(height !== undefined ? { height } : {}),
      ...(animatedUrl ? { animatedUrl } : {}),
      ...(posterUrl ? { posterUrl } : {}),
      ...(warning ? { sensitiveWarning: warning } : {}),
    };
  });
}

interface Gallery {
  photos: Photo[];
  start: number;
  rendered: ReadonlySet<Photo>;
}

interface RelayRecord {
  __typename?: string;
  [key: string]: unknown;
}

interface RelayRecordSource {
  get(id: string): RelayRecord | null | undefined;
}

interface RelayEnvironment {
  getStore(): { getSource(): RelayRecordSource };
}

interface FiberContextDependency {
  memoizedValue?: unknown;
  context?: { _currentValue?: unknown };
  next?: FiberContextDependency;
}

const relayProvidedVariablePrefix = "__relay_internal__pv__";
const relayFragmentPropKeys = [
  "media",
  "tweet",
  "tweetResults",
  "timelineTweet",
] as const;

interface Fiber {
  memoizedProps?: Record<string, unknown> & {
    environment?: RelayEnvironment;
    value?: { environment?: RelayEnvironment };
  };
  dependencies?: { firstContext?: FiberContextDependency };
  return?: Fiber;
}

export interface PostTweet {
  favorited?: boolean;
  favorite_count?: number;
  possibly_sensitive?: boolean;
  media?: Record<string, unknown>[];
}

function derefRecord(
  source: RelayRecordSource,
  value: unknown
): Record<string, unknown> | undefined {
  const obj = asObject(value);
  if (!obj) return undefined;
  return typeof obj.__ref === "string"
    ? (asObject(source.get(obj.__ref)) ?? undefined)
    : obj;
}

function derefRecordList(
  source: RelayRecordSource,
  value: unknown
): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => {
      const record = derefRecord(source, entry);
      return record ? [record] : [];
    });
  }
  const refs = asObject(value)?.__refs;
  if (!Array.isArray(refs)) return [];
  return refs.flatMap((ref) => {
    if (typeof ref !== "string") return [];
    const record = asObject(source.get(ref));
    return record ? [record] : [];
  });
}

function asRelayEnvironment(value: unknown): RelayEnvironment | undefined {
  const candidate = asObject(value);
  if (!candidate) return undefined;
  const direct = candidate as unknown as Partial<RelayEnvironment>;
  if (typeof direct.getStore === "function") return direct as RelayEnvironment;
  const nested = asObject(candidate.environment) as
    Partial<RelayEnvironment> | undefined;
  if (typeof nested?.getStore === "function") return nested as RelayEnvironment;
  return undefined;
}

function findRelayEnvironment(target: Element): RelayEnvironment | undefined {
  const key = Object.keys(target).find((name) =>
    name.startsWith("__reactFiber$")
  );
  const fibers = target as unknown as Record<string, Fiber | undefined>;
  for (let fiber = key ? fibers[key] : undefined; fiber; fiber = fiber.return) {
    for (let dep = fiber.dependencies?.firstContext; dep; dep = dep.next) {
      const env =
        asRelayEnvironment(dep.memoizedValue) ??
        asRelayEnvironment(dep.context?._currentValue);
      if (env) return env;
    }
    const propEnv =
      asRelayEnvironment(fiber.memoizedProps?.value) ??
      asRelayEnvironment(fiber.memoizedProps);
    if (propEnv) return propEnv;
  }
  return undefined;
}

export function readRelayProvidedVariables(
  target: Element
): Record<string, unknown> | undefined {
  const key = Object.keys(target).find((name) =>
    name.startsWith("__reactFiber$")
  );
  const fibers = target as unknown as Record<string, Fiber | undefined>;
  for (let fiber = key ? fibers[key] : undefined; fiber; fiber = fiber.return) {
    const props = fiber.memoizedProps;
    if (!props) continue;
    for (const propKey of relayFragmentPropKeys) {
      const owner = asObject(asObject(props[propKey])?.__fragmentOwner);
      const variables = asObject(owner?.variables);
      if (!variables) continue;
      const provided: Record<string, unknown> = {};
      let found = false;
      for (const [varKey, varValue] of Object.entries(variables)) {
        if (varKey.startsWith(relayProvidedVariablePrefix)) {
          provided[varKey] = varValue;
          found = true;
        }
      }
      if (found) return provided;
    }
  }
  return undefined;
}

export function gifVideoUrl(asset: string) {
  return `${gifVideoPrefix}${asset}.mp4`;
}

export function videoAssetFromUrl(url: string | undefined): string | undefined {
  if (!url?.startsWith(gifVideoPrefix)) return undefined;
  try {
    const parsed = new URL(url);
    return gifVideoPath.exec(parsed.pathname)?.[1];
  } catch {
    return undefined;
  }
}

export function gifPosterUrl(
  asset: string,
  source?: string,
  name = "large"
): string {
  if (source) {
    const swapped = mediaImage(source, name);
    if (swapped) return swapped;
  }
  return `${gifThumbPrefix}${asset}.jpg?name=${name}`;
}

function readGifThumb(
  source: string | undefined
): { asset: string; url: string } | undefined {
  if (!source?.startsWith(gifThumbPrefix)) return undefined;
  try {
    const url = new URL(source);
    const match = gifThumbPath.exec(url.pathname);
    if (match) return { asset: match[1], url: url.href };
  } catch {
    return undefined;
  }
  return undefined;
}

function pickGifVariantUrl(videoInfo: Record<string, unknown> | undefined) {
  const variants = videoInfo?.variants;
  if (!Array.isArray(variants)) return undefined;
  for (const raw of variants) {
    const variant = asObject(raw);
    const url = typeof variant?.url === "string" ? variant.url : undefined;
    const contentType =
      typeof variant?.content_type === "string"
        ? variant.content_type
        : undefined;
    if (
      url &&
      (!contentType || contentType === "video/mp4") &&
      videoAssetFromUrl(url)
    ) {
      return url;
    }
  }
  return undefined;
}

export function hasSensitiveMediaFlag(media: readonly unknown[]): boolean {
  return media.some((entry) => asObject(entry)?.possibly_sensitive === true);
}

export function parseMediaPhotos(media: readonly unknown[]): Photo[] {
  return media.flatMap((entry) => {
    const item = asObject(entry);
    if (!item) return [];
    const mediaUrl =
      typeof item.media_url_https === "string"
        ? item.media_url_https
        : undefined;
    const alt = typeof item.ext_alt_text === "string" ? item.ext_alt_text : "";
    const originalInfo = asObject(item.original_info);
    const sensitiveWarning = extractSensitiveMediaWarning(item);
    const width =
      typeof originalInfo?.width === "number" ? originalInfo.width : undefined;
    const height =
      typeof originalInfo?.height === "number"
        ? originalInfo.height
        : undefined;

    if (item.type === "photo" && mediaUrl) {
      const photo = readPhoto(mediaUrl, alt);
      if (!photo) return [];
      const sized = withDimensions(photo, width, height);
      return [sensitiveWarning ? { ...sized, sensitiveWarning } : sized];
    }

    const isGif =
      item.type === "animated_gif" ||
      (mediaUrl !== undefined && mediaUrl.startsWith(gifThumbPrefix));
    if (isGif) {
      const variantUrl = pickGifVariantUrl(asObject(item.video_info));
      const thumb = readGifThumb(mediaUrl);
      const asset = thumb?.asset ?? videoAssetFromUrl(variantUrl);
      if (!asset) return [];
      const gif: Photo = {
        asset,
        format: "mp4",
        alt,
        animatedUrl: variantUrl ?? gifVideoUrl(asset),
        posterUrl: gifPosterUrl(asset, thumb?.url, "large"),
      };
      const sized = withDimensions(gif, width, height);
      return [sensitiveWarning ? { ...sized, sensitiveWarning } : sized];
    }

    return [];
  });
}

export function mediaLink(anchor: HTMLAnchorElement) {
  if (anchor.origin !== location.origin) return;
  const photo = photoPath.exec(anchor.pathname);
  if (photo) {
    return { status: photo[1], page: Number(photo[2]), kind: "photo" as const };
  }
  const video = videoPath.exec(anchor.pathname);
  if (video) {
    return { status: video[1], page: Number(video[2]), kind: "video" as const };
  }
}

export function readGifFromVideo(video: HTMLVideoElement): Photo | undefined {
  const src = video.currentSrc || video.src;
  const asset = videoAssetFromUrl(src);
  if (!asset) return undefined;
  const poster = readGifThumb(video.poster);
  return withDimensions(
    {
      asset,
      format: "mp4",
      alt: "",
      animatedUrl: src,
      posterUrl: gifPosterUrl(asset, poster?.url, "large"),
    },
    video.videoWidth || undefined,
    video.videoHeight || undefined
  );
}

export function readGifFromImage(image: HTMLImageElement): Photo | undefined {
  const thumb =
    readGifThumb(image.src) ?? readGifThumb(image.currentSrc || undefined);
  if (!thumb) return undefined;
  return withDimensions(
    {
      asset: thumb.asset,
      format: "mp4",
      alt: image.alt ?? "",
      animatedUrl: gifVideoUrl(thumb.asset),
      posterUrl: gifPosterUrl(thumb.asset, thumb.url, "large"),
    },
    readDimension(image, "width"),
    readDimension(image, "height")
  );
}

export function readGifFromContainer(container: Element): Photo | undefined {
  for (const video of container.querySelectorAll("video")) {
    const gif = readGifFromVideo(video);
    if (gif) return gif;
  }
  for (const image of container.querySelectorAll("img")) {
    const gif = readGifFromImage(image);
    if (gif) return gif;
  }
  return undefined;
}

function readStatusFromLocation(): string | undefined {
  if (typeof location === "undefined") return undefined;
  return statusPagePath.exec(location.pathname)?.[1];
}

export function resolveTargetStatus(target: Element): string | undefined {
  if (target instanceof HTMLAnchorElement) {
    return mediaLink(target)?.status;
  }
  const container = resolveTweetContainer(target);
  if (container) {
    if (container.matches?.(quotedFrameSelector)) {
      const fromHref = extractStatusHref(
        container.getAttribute("data-href")
      )?.id;
      if (fromHref) return fromHref;
    } else if (container.tagName === "ARTICLE") {
      const parentQuote =
        container.parentElement?.closest?.(quotedFrameSelector);
      if (parentQuote && !isInsideDeeperQuote(container, parentQuote)) {
        const fromQuoteHref = extractStatusHref(
          parentQuote.getAttribute("data-href")
        )?.id;
        if (fromQuoteHref) return fromQuoteHref;
      }
    }
    const fromContainer = resolveArticleTweetId(container);
    if (fromContainer) return fromContainer;
  }
  if (
    !target.closest?.(quotedFrameSelector) &&
    !target.closest?.('[role="article"][data-href]')
  ) {
    return readStatusFromLocation();
  }
  return undefined;
}

export function findMediaTarget(
  eventTarget: EventTarget | null,
  isGifTweet?: (status: string) => boolean
): Element | undefined {
  if (!(eventTarget instanceof Element)) return undefined;
  const anchor = eventTarget.closest<HTMLAnchorElement>("a[href]");
  if (anchor) {
    const link = mediaLink(anchor);
    if (link?.kind === "photo") return anchor;
    if (link?.kind === "video") {
      if (
        readThumbnail(anchor)?.animatedUrl ||
        isGifTweet?.(link.status) ||
        readPostPhotos(anchor, link.status).some((photo) => photo.animatedUrl)
      ) {
        return anchor;
      }
    }
    return undefined;
  }
  if (eventTarget instanceof HTMLVideoElement) {
    return readGifFromVideo(eventTarget)
      ? (eventTarget.parentElement ?? eventTarget)
      : undefined;
  }
  const press = eventTarget.closest("[data-press-control]");
  if (press) {
    const container = press.parentElement;
    return container && readGifFromContainer(container) ? container : undefined;
  }
  if (
    eventTarget instanceof HTMLImageElement &&
    readGifFromImage(eventTarget)
  ) {
    return eventTarget.parentElement ?? eventTarget;
  }
  return undefined;
}

export function getMediaTargetId(target: Element): string | null {
  if (target instanceof HTMLAnchorElement) return target.pathname;
  if (target instanceof HTMLImageElement)
    return target.currentSrc || target.src;
  const gif = readGifFromContainer(target);
  if (!gif) return null;
  return `gif:${resolveTargetStatus(target) ?? ""}:${gif.asset}`;
}

export function readPhoto(
  source: string | undefined,
  alt: string
): Photo | undefined {
  if (!source?.startsWith(mediaPrefix)) return;
  const url = new URL(source);
  const media = mediaPath.exec(url.pathname);
  if (media) {
    return {
      asset: media[1],
      format: url.searchParams.get("format") ?? media[2],
      alt,
    };
  }
}

export function withDimensions(
  photo: Photo,
  width: number | undefined,
  height: number | undefined
): Photo {
  return typeof width === "number" &&
    typeof height === "number" &&
    width > 0 &&
    height > 0 &&
    Number.isFinite(width) &&
    Number.isFinite(height)
    ? { ...photo, width, height }
    : photo;
}

function readDimension(image: HTMLImageElement, name: "width" | "height") {
  const natural = name === "width" ? image.naturalWidth : image.naturalHeight;
  if (natural) return natural;
  if (typeof image.getAttribute !== "function") return undefined;
  const raw = Number(image.getAttribute(name));
  return raw > 0 && Number.isFinite(raw) ? raw : undefined;
}

function readThumbnailFrom(root: ParentNode) {
  for (const image of root.querySelectorAll("img")) {
    const photo =
      readPhoto(image.src, image.alt) ?? readPhoto(image.currentSrc, image.alt);
    if (photo) {
      return withDimensions(
        photo,
        readDimension(image, "width"),
        readDimension(image, "height")
      );
    }
    const gif = readGifFromImage(image);
    if (gif) return gif;
  }
  if (root instanceof Element) {
    return readGifFromContainer(root);
  }
}

function readThumbnail(anchor: HTMLAnchorElement) {
  const direct = readThumbnailFrom(anchor);
  if (direct) return direct;
  // Logged-out x-web places the empty overlay <a> beside the image wrapper.
  const parent = anchor.parentElement;
  if (parent && parent.querySelectorAll(mediaLinkSelector).length === 1) {
    return readThumbnailFrom(parent);
  }
}

export function readPostTweet(
  target: Element,
  status: string
): PostTweet | undefined {
  // The media grid renders a cover, while X's Relay store holds the full post.
  const env = findRelayEnvironment(target);
  const source = env?.getStore()?.getSource?.();
  if (typeof source?.get !== "function") return undefined;
  const record = asObject(source.get(btoa("Tweet:" + status)));
  if (!record) return undefined;

  const counts = derefRecord(source, record.counts);
  const perspective = derefRecord(source, record.perspective);
  const legacy = derefRecord(source, record.legacy);
  const media = derefRecordList(source, record.media_entities2).map((item) => {
    const originalInfo = derefRecord(source, item.original_info);
    const rawVideoInfo = derefRecord(source, item.video_info);
    const variants = rawVideoInfo
      ? derefRecordList(source, rawVideoInfo.variants)
      : undefined;
    const videoInfo = rawVideoInfo
      ? {
          ...rawVideoInfo,
          ...(variants?.length ? { variants } : {}),
        }
      : undefined;
    const sensitiveWarning = derefRecord(source, item.sensitive_media_warning);
    const extSensitiveWarning = derefRecord(
      source,
      item.ext_sensitive_media_warning
    );
    return {
      ...item,
      ...(originalInfo ? { original_info: originalInfo } : {}),
      ...(videoInfo ? { video_info: videoInfo } : {}),
      ...(sensitiveWarning
        ? { sensitive_media_warning: sensitiveWarning }
        : {}),
      ...(extSensitiveWarning
        ? { ext_sensitive_media_warning: extSensitiveWarning }
        : {}),
    };
  });

  const favorited =
    typeof perspective?.favorited === "boolean"
      ? perspective.favorited
      : undefined;
  const favoriteCount =
    typeof counts?.favorite_count === "number"
      ? counts.favorite_count
      : undefined;
  const possiblySensitive =
    typeof legacy?.possibly_sensitive === "boolean"
      ? legacy.possibly_sensitive
      : hasSensitiveMediaFlag(media)
        ? true
        : undefined;

  return {
    ...(favorited !== undefined ? { favorited } : {}),
    ...(favoriteCount !== undefined ? { favorite_count: favoriteCount } : {}),
    ...(possiblySensitive !== undefined
      ? { possibly_sensitive: possiblySensitive }
      : {}),
    media,
  };
}

export function readPostPhotos(target: Element, status: string) {
  return parseMediaPhotos(readPostTweet(target, status)?.media ?? []);
}

function resolveTweetContainer(target: Element): Element | undefined {
  const container = target.closest?.(`${quotedFrameSelector}, article`);
  return container ?? undefined;
}

function isInsideDeeperQuote(node: Element, scope: Element) {
  for (
    let current = node.parentElement;
    current && current !== scope;
    current = current.parentElement
  ) {
    if (current.matches?.(quotedFrameSelector) || current.tagName === "ARTICLE")
      return true;
  }
  return false;
}

export function readGallery(
  target: Element,
  indexed?: readonly Photo[]
): Gallery | undefined {
  const isAnchor = target instanceof HTMLAnchorElement;
  const status = resolveTargetStatus(target);
  const first = isAnchor ? readThumbnail(target) : readGifFromContainer(target);
  if (!status || !first) return;

  const anchorLink = isAnchor ? mediaLink(target) : undefined;
  const scope = resolveTweetContainer(target);
  const renderedItems: Photo[] = [];
  const seenAssets = new Set<string>();
  const anchorPages = new Map<string, number>();
  let hasInlineMedia = false;

  if (scope) {
    const mediaNodes = scope.querySelectorAll(
      `a[href*="/status/${status}/photo/"], a[href*="/status/${status}/video/"], video, img`
    );
    for (const node of mediaNodes) {
      if (isInsideDeeperQuote(node, scope)) continue;
      if (node instanceof HTMLAnchorElement) {
        const candidate = mediaLink(node);
        if (candidate?.status !== status) continue;
        const photo = readThumbnail(node);
        if (!photo) continue;
        if (candidate.kind === "video" && !photo.animatedUrl) continue;
        if (!seenAssets.has(photo.asset)) {
          seenAssets.add(photo.asset);
          renderedItems.push(photo);
          anchorPages.set(photo.asset, candidate.page);
        }
      } else if (node instanceof HTMLVideoElement) {
        const gif = readGifFromVideo(node);
        if (gif && !seenAssets.has(gif.asset)) {
          seenAssets.add(gif.asset);
          renderedItems.push(gif);
          hasInlineMedia = true;
        }
      } else if (node instanceof HTMLImageElement) {
        const gif = readGifFromImage(node);
        if (gif && !seenAssets.has(gif.asset)) {
          seenAssets.add(gif.asset);
          renderedItems.push(gif);
          hasInlineMedia = true;
        }
      }
    }
    if (!seenAssets.has(first.asset)) {
      seenAssets.add(first.asset);
      renderedItems.push(first);
      if (anchorLink) anchorPages.set(first.asset, anchorLink.page);
    }
    if (
      !hasInlineMedia &&
      renderedItems.every((photo) => anchorPages.has(photo.asset))
    ) {
      renderedItems.sort(
        (a, b) => anchorPages.get(a.asset)! - anchorPages.get(b.asset)!
      );
    }
  } else {
    seenAssets.add(first.asset);
    renderedItems.push(first);
    if (anchorLink) anchorPages.set(first.asset, anchorLink.page);
    if (typeof document !== "undefined") {
      const links = document.querySelectorAll<HTMLAnchorElement>(
        `a[href*="/status/${status}/photo/"], a[href*="/status/${status}/video/"]`
      );
      for (const link of links) {
        const candidate = mediaLink(link);
        if (candidate?.status !== status) continue;
        const photo = readThumbnail(link);
        if (!photo) continue;
        if (candidate.kind === "video" && !photo.animatedUrl) continue;
        if (!seenAssets.has(photo.asset)) {
          seenAssets.add(photo.asset);
          renderedItems.push(photo);
          anchorPages.set(photo.asset, candidate.page);
        }
      }
    }
    if (renderedItems.every((photo) => anchorPages.has(photo.asset))) {
      renderedItems.sort(
        (a, b) => anchorPages.get(a.asset)! - anchorPages.get(b.asset)!
      );
    }
  }

  const rendered = new Set(renderedItems);
  const postPhotos =
    indexed &&
    indexed.length >= rendered.size &&
    indexed.some((photo) => photo.asset === first.asset)
      ? indexed
      : readPostPhotos(target, status);
  const start = postPhotos.findIndex((photo) => photo.asset === first.asset);
  if (start !== -1 && postPhotos.length >= rendered.size) {
    const byAsset = new Map(
      Array.from(rendered, (photo) => [photo.asset, photo])
    );
    const photos = postPhotos.map((photo) => {
      const renderedPhoto = byAsset.get(photo.asset);
      if (!renderedPhoto) return photo;
      const sized = withDimensions(
        renderedPhoto,
        photo.width ?? renderedPhoto.width,
        photo.height ?? renderedPhoto.height
      );
      const animatedUrl = photo.animatedUrl ?? renderedPhoto.animatedUrl;
      const posterUrl = photo.posterUrl ?? renderedPhoto.posterUrl;
      const merged: Photo = {
        ...sized,
        ...(animatedUrl ? { animatedUrl } : {}),
        ...(posterUrl ? { posterUrl } : {}),
        ...(photo.sensitiveWarning
          ? { sensitiveWarning: photo.sensitiveWarning }
          : {}),
      };
      return merged;
    });
    return { photos, start, rendered };
  }

  const fallbackStart = renderedItems.findIndex(
    (photo) => photo.asset === first.asset
  );
  return {
    photos: renderedItems,
    start: fallbackStart >= 0 ? fallbackStart : 0,
    rendered,
  };
}

export function mediaImage(url: string, name: string) {
  if (!url.startsWith(mediaPrefix) && !url.startsWith(gifThumbPrefix)) return;
  const parsed = new URL(url);
  if (!mediaPath.test(parsed.pathname) && !gifThumbPath.test(parsed.pathname))
    return;
  parsed.searchParams.set("name", name);
  return parsed.href;
}

export function originalSources(photo: Photo): Original[] {
  const hint = photo.format?.toLowerCase().replace(/^jpeg$/, "jpg") ?? "";
  // A thumbnail may use a different encoding from the one available at name=orig.
  const formats = [hint, "jpg", "png"].filter((format) =>
    /^(jpg|png|gif|webp)$/.test(format)
  );
  return Array.from(new Set(formats), (format) => {
    const filename = `${photo.asset}.${format}`;
    return { url: `${mediaPrefix}${filename}?name=orig`, filename };
  });
}

export async function loadOriginalPhoto(
  photo: Photo,
  signal: AbortSignal
): Promise<HTMLImageElement | undefined> {
  const image = new Image();
  image.alt = photo.alt;
  image.draggable = false;

  const abort = () => image.removeAttribute("src");
  signal.addEventListener("abort", abort, { once: true });
  try {
    for (const original of originalSources(photo)) {
      if (signal.aborted) return;
      image.src = original.url;
      try {
        await image.decode();
        return image;
      } catch {
        continue;
      }
    }
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

export function photoSensitivity(
  photo: Photo,
  options?: {
    possiblySensitive?: boolean;
    includePossiblySensitive?: boolean;
  }
): SensitivityLevel {
  if (photo.sensitiveWarning?.graphicViolence) return "extreme";
  if (photo.sensitiveWarning?.adultContent || photo.sensitiveWarning?.other) {
    return "sensitive";
  }
  if (options?.includePossiblySensitive && options?.possiblySensitive) {
    return "sensitive";
  }
  return "none";
}

export function buildSensitiveBadges(
  photos: readonly Photo[] | undefined,
  possiblySensitive?: boolean
) {
  let hasExtreme = false;
  let hasNsfw = false;
  let hasSensitive = false;
  for (const photo of photos ?? []) {
    if (photo.sensitiveWarning?.graphicViolence) hasExtreme = true;
    if (photo.sensitiveWarning?.adultContent) hasNsfw = true;
    if (photo.sensitiveWarning?.other) hasSensitive = true;
  }
  if (hasExtreme) {
    return [{ text: "badgeExtreme", background: "rgb(185, 28, 28)" }];
  }
  if (hasNsfw) {
    return [{ text: "badgeNsfw", background: "rgb(255, 64, 96)" }];
  }
  if (hasSensitive) {
    return [{ text: "badgeSensitive", background: "rgb(180, 83, 9)" }];
  }
  if (possiblySensitive) {
    return [{ text: "badgePotential", background: "rgb(161, 98, 7)" }];
  }
  return [];
}
