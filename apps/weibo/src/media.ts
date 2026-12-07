export interface WeiboPicture {
  id: string;
  url: string;
  /** 动图静态封面；用于下载列表缩略图，加载动图时不显示动画。 */
  thumbnailUrl?: string;
  animatedUrl?: string;
  width?: number;
  height?: number;
}

export interface WeiboStatusRecord {
  id: string;
  mid?: string;
  mblogid?: string;
  uid?: string;
  link?: string;
  liked?: boolean;
  likeCount?: number;
  pictures: WeiboPicture[];
  /** 转发微博的外层键，用于从转发记录索引到被转发的原微博。 */
  aliases?: string[];
  /** 列表只展示封面且没有可预览的静态图片，例如独立视频。 */
  video?: boolean;
  /** 详情或时间线提供了完整档位信息；仅含 pid 的相册列表为 false。 */
  complete?: boolean;
}

const imageHostPattern = /(?:^|\.)(?:sinaimg\.cn|sina\.cn)$/i;
const videoHostPattern =
  /(?:^|\.)(?:weibocdn\.com|weibo\.com|weibo\.cn|sinaimg\.cn|sina\.cn)$/i;
const imageSizePattern =
  /\/(?:thumb180|thumb300|thumbnail|square|bmiddle|mw690|mw1024|mw2000|orj360|orj480|orj1080|webp720|small|wap\d+|large)\//;
const gifPattern = /\.gif(?:[?#]|$)/i;
const avatarPattern = /\/crop\.|\/avatar|default_avatar|_cute|_online/i;

function object(value: unknown) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function number(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function variantUrl(value: unknown) {
  return typeof value === "string" ? value : text(object(value)?.url);
}

export function isAvatarImage(url: string) {
  return avatarPattern.test(url);
}

export function normalizeImageUrl(value: unknown) {
  const raw = text(value);
  if (!raw) return;
  const normalized = raw.startsWith("//")
    ? "https:" + raw
    : raw.replace(/^http:\/\//i, "https://");
  try {
    const url = new URL(normalized);
    if (url.protocol !== "https:" || !imageHostPattern.test(url.hostname))
      return;
    return isAvatarImage(url.href) ? undefined : url.href;
  } catch {
    return;
  }
}

export function normalizeVideoUrl(value: unknown) {
  const raw = text(value);
  if (!raw || /^(?:javascript|data|blob):/i.test(raw)) return;
  const normalized = raw.startsWith("//")
    ? "https:" + raw
    : raw.replace(/^http:\/\//i, "https://");
  try {
    const url = new URL(normalized);
    return url.protocol === "https:" && videoHostPattern.test(url.hostname)
      ? url.href
      : undefined;
  } catch {
    return;
  }
}

export function toLargeImageUrl(url: string) {
  if (!imageSizePattern.test(url)) return url;
  return url.replace(imageSizePattern, "/large/");
}

export function toThumbnailUrl(url: string) {
  if (!imageSizePattern.test(url)) return url;
  return url.replace(imageSizePattern, "/orj360/");
}

export function pictureId(url: string) {
  try {
    const name = new URL(url).pathname.split("/").pop() ?? "";
    return name.replace(/\.[a-z0-9]+$/i, "") || undefined;
  } catch {
    return;
  }
}

export function pictureFilename(picture: WeiboPicture) {
  try {
    const name = new URL(picture.url).pathname.split("/").pop() ?? "";
    if (/\.[a-z0-9]+$/i.test(name)) return name;
  } catch {
    // Fall back to the pid below.
  }
  return picture.id + ".jpg";
}

function readLiked(node: Record<string, unknown>) {
  const status = node.attitudes_status;
  if (status === 1 || status === true) return true;
  if (status === 0 || status === false) return false;
  const liked = node.liked;
  if (liked === 1 || liked === true) return true;
  if (liked === 0 || liked === false) return false;
}

function readPicture(
  id: string,
  info: Record<string, unknown> | undefined
): WeiboPicture | undefined {
  const type = text(info?.type)?.toLowerCase();
  if (type === "video") return;
  const variants = info
    ? [
        info.largest,
        info.original,
        info.large,
        info.bmiddle,
        info.thumbnail,
        info.pic_big,
        info.pic_middle,
        info.pic_small,
        info.url,
      ]
        .map(variantUrl)
        .map(normalizeImageUrl)
        .filter((candidate): candidate is string => candidate !== undefined)
    : [];
  const url =
    type === "gif" || type === "dynamic"
      ? (variants.find((candidate) => gifPattern.test(candidate)) ??
        variants[0])
      : variants[0];
  const cover = toLargeImageUrl(
    url ?? `https://wx1.sinaimg.cn/large/${id}.jpg`
  );
  // 动图只拿其静态封面作为列表缩略图，避免缩略图播放动画。
  const stillCover = gifPattern.test(cover)
    ? variants.find((candidate) => !gifPattern.test(candidate))
    : undefined;
  const media = info ? object(info.media_info) : undefined;
  const animated = [
    variantUrl(info?.video),
    variantUrl(info?.videoSrc),
    media?.video_url,
    media?.stream_url_hd,
    media?.stream_url,
  ]
    .map(normalizeVideoUrl)
    .find((candidate) => candidate !== undefined);
  const isLive =
    type === "livephoto" ||
    (!type &&
      animated !== undefined &&
      (/livephoto/i.test(animated) || /\.mov(?:[?#]|$)/i.test(animated)));
  const largest = info ? object(info.largest) : undefined;
  const width = number(info?.width) ?? number(largest?.width);
  const height = number(info?.height) ?? number(largest?.height);
  return {
    id,
    url: cover,
    ...(stillCover ? { thumbnailUrl: toThumbnailUrl(stillCover) } : {}),
    ...(isLive && animated ? { animatedUrl: animated } : {}),
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
  };
}

function parsePictures(node: Record<string, unknown>) {
  const pictures: WeiboPicture[] = [];
  const infos = object(node.pic_infos) ?? {};
  const ids = Array.isArray(node.pic_ids)
    ? node.pic_ids.filter((value): value is string => typeof value === "string")
    : Object.keys(infos);
  for (const id of ids) {
    const picture = readPicture(id, object(infos[id]));
    if (picture) pictures.push(picture);
  }

  if (!pictures.length && Array.isArray(node.pics)) {
    node.pics.forEach((value, index) => {
      const info = object(value);
      if (!info) return;
      const id = text(info.pid) ?? `pic-${index + 1}`;
      const picture = readPicture(id, info);
      if (picture) pictures.push(picture);
    });
  }

  if (!pictures.length) {
    const items = object(node.mix_media_info)?.items;
    if (Array.isArray(items)) {
      items.forEach((value, index) => {
        const item = object(value);
        const data = object(item?.data);
        if (!item || !data) return;
        const type = (text(item.type) ?? text(data.object_type))?.toLowerCase();
        if (type === "video") return;
        const info = object(data.pic_info) ?? data;
        const id =
          text(info.pid) ??
          text(data.id) ??
          text(data.media_id) ??
          `mix-${index + 1}`;
        const picture = readPicture(id, info);
        if (picture) pictures.push(picture);
      });
    }
  }

  const seen = new Set<string>();
  return pictures.filter((picture) => {
    if (seen.has(picture.id)) return false;
    seen.add(picture.id);
    return true;
  });
}

function hasMedia(node: Record<string, unknown>) {
  const items = object(node.mix_media_info)?.items;
  return (
    (Array.isArray(node.pic_ids) && node.pic_ids.length > 0) ||
    (Array.isArray(node.pics) && node.pics.length > 0) ||
    (Array.isArray(items) && items.length > 0)
  );
}

function statusIds(node: Record<string, unknown>) {
  return {
    mid: text(node.mid) ?? text(node.idstr),
    mblogid: text(node.mblogid),
  };
}

function resolveMediaSource(node: Record<string, unknown>) {
  const outerAliases: string[] = [];
  let current = node;
  for (let depth = 0; depth <= 2; depth += 1) {
    if (hasMedia(current)) break;
    const retweeted = object(current.retweeted_status);
    if (!retweeted) break;
    const nextIds = statusIds(retweeted);
    if (!nextIds.mid && !nextIds.mblogid && !hasMedia(retweeted)) break;
    const currentIds = statusIds(current);
    if (currentIds.mid) outerAliases.push(currentIds.mid);
    if (currentIds.mblogid) outerAliases.push(currentIds.mblogid);
    current = retweeted;
  }
  return { source: current, outerAliases };
}

function looksLikeStatus(node: Record<string, unknown>) {
  return (
    hasMedia(node) ||
    object(node.pic_infos) !== undefined ||
    object(node.page_info) !== undefined ||
    object(node.retweeted_status) !== undefined ||
    typeof node.text === "string" ||
    typeof node.text_raw === "string" ||
    typeof node.attitudes_count === "number" ||
    typeof node.attitudes_status === "number"
  );
}

function hasVideoContent(node: Record<string, unknown>) {
  const pageInfo = object(node.page_info);
  const pageType = pageInfo?.type;
  const pageObjectType = text(pageInfo?.object_type)?.toLowerCase();
  if (
    pageType === 11 ||
    pageType === "11" ||
    text(pageType)?.toLowerCase() === "video" ||
    pageObjectType === "video"
  )
    return true;
  const items = object(node.mix_media_info)?.items;
  return (
    Array.isArray(items) &&
    items.some((value) => {
      const item = object(value);
      const data = object(item?.data);
      return (
        (text(item?.type) ?? text(data?.object_type))?.toLowerCase() === "video"
      );
    })
  );
}

export function parseStatus(
  node: Record<string, unknown>
): WeiboStatusRecord | undefined {
  const outerIds = statusIds(node);
  if ((!outerIds.mid && !outerIds.mblogid) || !looksLikeStatus(node)) return;

  const { source, outerAliases } = resolveMediaSource(node);
  const sourceIds = statusIds(source);
  const mid = sourceIds.mid ?? (source === node ? outerIds.mid : undefined);
  const mblogid =
    sourceIds.mblogid ?? (source === node ? outerIds.mblogid : undefined);
  const id = mid ?? mblogid ?? outerIds.mid ?? outerIds.mblogid!;
  const user = object(source.user);
  const uid = text(user?.idstr) ?? text(user?.id);
  const pictures = parsePictures(source);
  const liking = readLiked(source);
  const likeCount = number(source.attitudes_count);
  const link =
    uid && mblogid
      ? `https://weibo.com/${uid}/${mblogid}`
      : `https://weibo.com/detail/${id}`;
  const ownKeys = new Set([id, mid, mblogid]);
  const aliases = Array.from(new Set(outerAliases)).filter(
    (alias) => !ownKeys.has(alias)
  );
  return {
    id,
    ...(mid ? { mid } : {}),
    ...(mblogid ? { mblogid } : {}),
    ...(uid ? { uid } : {}),
    link,
    ...(liking === undefined ? {} : { liked: liking }),
    ...(likeCount === undefined ? {} : { likeCount }),
    pictures,
    ...(aliases.length ? { aliases } : {}),
    ...(pictures.length === 0 && hasVideoContent(source)
      ? { video: true }
      : {}),
    complete:
      source !== node ||
      object(source.pic_infos) !== undefined ||
      object(source.page_info) !== undefined ||
      Array.isArray(source.pics) ||
      object(source.mix_media_info) !== undefined,
  };
}

export function collectStatuses(payload: unknown) {
  const records: WeiboStatusRecord[] = [];
  const seen = new WeakSet<object>();
  const pending: unknown[] = [payload];
  let visits = 0;
  while (pending.length && visits < 50_000) {
    const value = pending.pop();
    visits += 1;
    if (Array.isArray(value)) {
      for (const item of value) pending.push(item);
      continue;
    }
    const node = object(value);
    if (!node || seen.has(node)) continue;
    seen.add(node);
    const record = parseStatus(node);
    if (record) {
      records.push(record);
      // A status contains its retweeted media; nested retweet records would
      // otherwise remap the same picture IDs to the inner status.
      continue;
    }
    for (const child of Object.values(node)) {
      if (typeof child === "object" && child !== null) pending.push(child);
    }
  }
  return records;
}
