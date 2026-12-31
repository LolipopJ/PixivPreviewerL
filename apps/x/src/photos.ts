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

function findRelayEnvironment(
  anchor: HTMLAnchorElement
): RelayEnvironment | undefined {
  const key = Object.keys(anchor).find((name) =>
    name.startsWith("__reactFiber$")
  );
  const fibers = anchor as unknown as Record<string, Fiber | undefined>;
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
  anchor: HTMLAnchorElement
): Record<string, unknown> | undefined {
  const key = Object.keys(anchor).find((name) =>
    name.startsWith("__reactFiber$")
  );
  const fibers = anchor as unknown as Record<string, Fiber | undefined>;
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

export function hasSensitiveMediaFlag(media: readonly unknown[]): boolean {
  return media.some((entry) => asObject(entry)?.possibly_sensitive === true);
}

export function parseMediaPhotos(media: readonly unknown[]): Photo[] {
  return media.flatMap((entry) => {
    const item = asObject(entry);
    if (item?.type !== "photo" || typeof item.media_url_https !== "string") {
      return [];
    }
    const photo = readPhoto(
      item.media_url_https,
      typeof item.ext_alt_text === "string" ? item.ext_alt_text : ""
    );
    if (!photo) return [];
    const originalInfo = asObject(item.original_info);
    const sensitiveWarning = extractSensitiveMediaWarning(item);
    const sized = withDimensions(
      photo,
      typeof originalInfo?.width === "number" ? originalInfo.width : undefined,
      typeof originalInfo?.height === "number" ? originalInfo.height : undefined
    );
    return [sensitiveWarning ? { ...sized, sensitiveWarning } : sized];
  });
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
  }
}

function readThumbnail(anchor: HTMLAnchorElement) {
  const direct = readThumbnailFrom(anchor);
  if (direct) return direct;
  // Logged-out x-web places the empty overlay <a> beside the image wrapper.
  const parent = anchor.parentElement;
  if (parent && parent.querySelectorAll(photoLinkSelector).length === 1) {
    return readThumbnailFrom(parent);
  }
}

export function readPostTweet(
  anchor: HTMLAnchorElement,
  status: string
): PostTweet | undefined {
  // The media grid renders a cover, while X's Relay store holds the full post.
  const env = findRelayEnvironment(anchor);
  const source = env?.getStore()?.getSource?.();
  if (typeof source?.get !== "function") return undefined;
  const record = asObject(source.get(btoa("Tweet:" + status)));
  if (!record) return undefined;

  const counts = derefRecord(source, record.counts);
  const perspective = derefRecord(source, record.perspective);
  const legacy = derefRecord(source, record.legacy);
  const media = derefRecordList(source, record.media_entities2).map((item) => {
    const originalInfo = derefRecord(source, item.original_info);
    const sensitiveWarning = derefRecord(source, item.sensitive_media_warning);
    const extSensitiveWarning = derefRecord(
      source,
      item.ext_sensitive_media_warning
    );
    return {
      ...item,
      ...(originalInfo ? { original_info: originalInfo } : {}),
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

export function readPostPhotos(anchor: HTMLAnchorElement, status: string) {
  return parseMediaPhotos(readPostTweet(anchor, status)?.media ?? []);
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
