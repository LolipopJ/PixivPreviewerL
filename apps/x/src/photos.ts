const photoLinkSelector = 'a[href*="/status/"][href*="/photo/"]';
const photoPath = /^\/(?:\w+|i\/web)\/status\/(\d+)\/photo\/([1-9]\d*)\/?$/;
const mediaPrefix = "https://pbs.twimg.com/media/";
const mediaPath = /^\/media\/([\w-]+)(?:\.([a-z]+))?(?::[\w-]+)?$/i;

export interface Original {
  url: string;
  filename: string;
}

export interface Photo {
  asset: string;
  format: string | undefined;
  alt: string;
  width?: number;
  height?: number;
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
}

interface Tweet {
  favorited?: boolean;
  favorite_count?: number;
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

function readPostPhotos(anchor: HTMLAnchorElement, status: string) {
  const media = readPostTweet(anchor, status)?.extended_entities?.media ?? [];
  return media.flatMap((item) => {
    const photo =
      item.type === "photo" &&
      readPhoto(item.media_url_https, item.ext_alt_text ?? "");
    return photo
      ? [
          withDimensions(
            photo,
            item.original_info?.width,
            item.original_info?.height
          ),
        ]
      : [];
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
      return renderedPhoto
        ? withDimensions(
            renderedPhoto,
            photo.width ?? renderedPhoto.width,
            photo.height ?? renderedPhoto.height
          )
        : photo;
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
