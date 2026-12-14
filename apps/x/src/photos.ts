import type { SensitivityLevel } from "@previewer/core/downloads";

const photoLinkSelector = 'a[href*="/status/"][href*="/photo/"]';
const photoPath = /^\/(?:\w+|i\/web)\/status\/(\d+)\/photo\/([1-9]\d*)\/?$/;
const mediaPrefix = "https://pbs.twimg.com/media/";
const mediaPath = /^\/media\/([\w-]+)(?:\.([a-z]+))?(?::[\w-]+)?$/i;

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
    const warning = mergeWarnings(
      photo.sensitiveWarning,
      extra?.sensitiveWarning
    );
    return warning ? { ...photo, sensitiveWarning: warning } : photo;
  });
}

interface Gallery {
  photos: Photo[];
  start: number;
  rendered: ReadonlySet<Photo>;
}

interface MediaEntity {
  type: string;
  media_url_https?: string;
  ext_alt_text?: string;
  original_info?: { width?: number; height?: number };
  sensitive_media_warning?: unknown;
  ext_sensitive_media_warning?: unknown;
}

interface Tweet {
  favorited?: boolean;
  favorite_count?: number;
  possibly_sensitive?: boolean;
  extended_entities?: { media?: MediaEntity[] };
}

interface Store {
  getState(): { entities?: { tweets?: { entities?: Record<string, Tweet> } } };
}

interface Fiber {
  memoizedProps?: { store?: Store; value?: { store?: Store } };
  return?: Fiber;
}

export function photoLink(anchor: HTMLAnchorElement) {
  if (anchor.origin !== location.origin) return;
  const match = photoPath.exec(anchor.pathname);
  if (match) return { status: match[1], page: Number(match[2]) };
}

export function findPhotoAnchor(target: EventTarget | null) {
  if (!(target instanceof Element)) return;
  const anchor = target.closest<HTMLAnchorElement>(photoLinkSelector);
  if (anchor && photoLink(anchor)) return anchor;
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

function readThumbnail(anchor: HTMLAnchorElement) {
  for (const image of anchor.querySelectorAll("img")) {
    const photo =
      readPhoto(image.src, image.alt) ?? readPhoto(image.currentSrc, image.alt);
    if (photo)
      return withDimensions(
        photo,
        image.naturalWidth || undefined,
        image.naturalHeight || undefined
      );
  }
}

export function readPostTweet(anchor: HTMLAnchorElement, status: string) {
  // The media grid renders a cover, while X's Redux state holds the full post.
  const key = Object.keys(anchor).find((name) =>
    name.startsWith("__reactFiber$")
  );
  const fibers = anchor as unknown as Record<string, Fiber | undefined>;
  for (let fiber = key ? fibers[key] : undefined; fiber; fiber = fiber.return) {
    const props = fiber.memoizedProps;
    const store = props?.store ?? props?.value?.store;
    if (typeof store?.getState !== "function") continue;
    const tweet = store.getState().entities?.tweets?.entities?.[status];
    if (tweet) return tweet;
  }
}

export function readPostPhotos(anchor: HTMLAnchorElement, status: string) {
  const media = readPostTweet(anchor, status)?.extended_entities?.media ?? [];
  return media.flatMap((item) => {
    const photo =
      item.type === "photo" &&
      readPhoto(item.media_url_https, item.ext_alt_text ?? "");
    if (!photo) return [];
    const sensitiveWarning = extractSensitiveMediaWarning(item);
    const sized = withDimensions(
      photo,
      item.original_info?.width,
      item.original_info?.height
    );
    return [sensitiveWarning ? { ...sized, sensitiveWarning } : sized];
  });
}
export function readGallery(
  anchor: HTMLAnchorElement,
  indexed?: readonly Photo[]
): Gallery | undefined {
  const target = photoLink(anchor);
  const first = readThumbnail(anchor);
  if (!target || !first) return;

  const scope = anchor.closest("article") ?? document;
  const links = scope.querySelectorAll<HTMLAnchorElement>(
    `a[href*="/status/${target.status}/photo/"]`
  );
  const byPage = new Map([[target.page, first]]);
  for (const link of links) {
    const candidate = photoLink(link);
    if (candidate?.status !== target.status || byPage.has(candidate.page))
      continue;
    const photo = readThumbnail(link);
    if (photo) byPage.set(candidate.page, photo);
  }

  const rendered = new Set(byPage.values());
  const postPhotos =
    indexed &&
    indexed.length >= rendered.size &&
    indexed.some((photo) => photo.asset === first.asset)
      ? indexed
      : readPostPhotos(anchor, target.status);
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
      return photo.sensitiveWarning
        ? { ...sized, sensitiveWarning: photo.sensitiveWarning }
        : sized;
    });
    return { photos, start, rendered };
  }

  const photos = Array.from(byPage)
    .sort(([a], [b]) => a - b)
    .map(([, photo]) => photo);
  return { photos, start: photos.indexOf(first), rendered };
}

export function mediaImage(url: string, name: string) {
  if (!url.startsWith(mediaPrefix)) return;
  const parsed = new URL(url);
  if (!mediaPath.test(parsed.pathname)) return;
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
