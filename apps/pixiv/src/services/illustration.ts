import { createPendingPromiseCache } from "@previewer/core/infra/async";
import { convertObjectKeysFromSnakeToCamel } from "@previewer/core/infra/object";

import { getSettings } from "../adapters/settings";
import {
  type CachedIllustrationDetails,
  deleteCachedIllustrationDetails,
  enqueueIllustrationDetailsCache,
  getCachedIllustrationDetails,
  patchCachedIllustrationBookmark,
} from "../databases";
import type { IllustrationDetails } from "../types";
import { iLog } from "../utils/logger";
import {
  applyBookmarkState,
  getBookmarkVersion,
  getIllustrationCacheKey,
  newerBookmark,
  reconcileBookmark,
} from "./bookmark";
import request, {
  type PixivStandardResponse,
  type RequestControls,
  requestWithRetry,
} from "./request";

const USER_ILLUSTRATIONS_CACHE_PREFIX =
  "PIXIV_PREVIEWER_CACHED_ARTWORKS_OF_USER_";
const USER_ILLUSTRATIONS_CACHE_VERSION = 1;

const NEW_ILLUSTRATION_CACHE_PREFIX = "PIXIV_PREVIEWER_CACHED_NEW_ILLUST_";
const NEW_ILLUSTRATION_CACHE_VERSION = 1;

interface NewIllustrationCacheEntry {
  version: number;
  cachedAt: number;
  details: IllustrationDetails;
}

const pendingIllustrationDetails =
  createPendingPromiseCache<IllustrationDetails | null>();

const getNewIllustrationCacheKey = (id: string) =>
  `${NEW_ILLUSTRATION_CACHE_PREFIX}${id}`;

const listNewIllustrationCacheKeys = () => {
  if (typeof sessionStorage === "undefined") return [];
  const keys: string[] = [];
  for (let i = 0; i < sessionStorage.length; i += 1) {
    const key = sessionStorage.key(i);
    if (key?.startsWith(NEW_ILLUSTRATION_CACHE_PREFIX)) keys.push(key);
  }
  return keys;
};

const readNewIllustrationCache = (
  id: string
): NewIllustrationCacheEntry | null => {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(getNewIllustrationCacheKey(id));
    if (!raw) return null;
    const entry = JSON.parse(raw) as Partial<NewIllustrationCacheEntry>;
    if (
      entry.version !== NEW_ILLUSTRATION_CACHE_VERSION ||
      typeof entry.cachedAt !== "number" ||
      !entry.details ||
      typeof entry.details !== "object"
    ) {
      return null;
    }
    return entry as NewIllustrationCacheEntry;
  } catch (error) {
    iLog.i("Failed to read new illustration session cache:", error);
    return null;
  }
};

const writeNewIllustrationCache = (
  cacheKey: string,
  details: IllustrationDetails,
  now: number = Date.now()
) => {
  if (typeof sessionStorage === "undefined") return;
  const key = getNewIllustrationCacheKey(cacheKey);
  const entry: NewIllustrationCacheEntry = {
    version: NEW_ILLUSTRATION_CACHE_VERSION,
    cachedAt: now,
    details,
  };
  const value = JSON.stringify(entry);
  try {
    sessionStorage.setItem(key, value);
    return;
  } catch (error) {
    iLog.w("Failed to write new illustration session cache, retrying:", error);
  }

  try {
    listNewIllustrationCacheKeys().forEach((item) =>
      sessionStorage.removeItem(item)
    );
    sessionStorage.setItem(key, value);
  } catch (error) {
    iLog.w("Failed to write new illustration session cache:", error);
  }
};

const deleteNewIllustrationCache = (id: string) => {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(getNewIllustrationCacheKey(id));
  } catch {
    // 忽略存储不可用错误
  }
};

const patchNewIllustrationBookmark = (
  id: string,
  bookmarkId: string | undefined
) => {
  const existing = readNewIllustrationCache(id);
  if (!existing) return;
  const nextDetails: IllustrationDetails = { ...existing.details };
  if (bookmarkId) nextDetails.bookmarkId = bookmarkId;
  else delete nextDetails.bookmarkId;
  // 标脏时间戳以便下次按需刷新收藏数，同时保留静态字段与 stale 兜底
  writeNewIllustrationCache(id, nextDetails, 0);
};

/** 清理 Session Storage 中缓存的新作品详情，供“清除缓存”使用 */
export const clearNewIllustrationsCache = () => {
  if (typeof sessionStorage === "undefined") return;
  listNewIllustrationCacheKeys().forEach((item) =>
    sessionStorage.removeItem(item)
  );
};

/** 使指定作品在 IndexedDB 与 Session Storage 中的详情缓存同时失效 */
export const invalidateIllustrationDetailsCache = (
  id: string
): Promise<boolean> => {
  const cacheKey = getIllustrationCacheKey(id);
  if (!cacheKey) return Promise.resolve(false);
  deleteNewIllustrationCache(cacheKey);
  return deleteCachedIllustrationDetails([cacheKey]);
};

/** 收藏状态变更后原地更新 IndexedDB 与 Session Storage 中的缓存记录 */
export const patchIllustrationBookmarkCache = (
  cacheKey: string,
  bookmarkId: string | undefined
): Promise<boolean> => {
  patchNewIllustrationBookmark(cacheKey, bookmarkId);
  return patchCachedIllustrationBookmark(cacheKey, bookmarkId);
};

/** 请求指定作品的详细信息 */
const requestIllustrationDetails = async (
  id: string,
  retry?: RequestControls
) => {
  const requestUrl = `/touch/ajax/illust/details?illust_id=${id}`;
  const getIllustDetailsRes = retry
    ? await requestWithRetry({
        ...retry,
        url: requestUrl,
        onRetry: (response, retryTimes) => {
          iLog.w(
            `Get illustration details via api \`${requestUrl}\` failed:`,
            response,
            `${retryTimes} times retrying...`
          );
        },
      })
    : await request({ url: requestUrl });

  if (getIllustDetailsRes.status !== 200) return null;
  // 解析作品详细信息，统一最外层键命名为小驼峰（例如 bookmark_user_total -> bookmarkUserTotal）
  return convertObjectKeysFromSnakeToCamel(
    (
      getIllustDetailsRes.response as PixivStandardResponse<{
        illust_details: IllustrationDetails;
      }>
    ).body.illust_details
  );
};

/**
 * 从 IndexedDB / Session Storage 或接口获取指定作品的详细信息。
 * 静态字段与可变字段分别控制有效期：可变字段过期时会重新请求，
 * 请求失败则退回缓存数据，避免排序因单个作品请求失败而中断。
 * 发布未满 `newIllustrationNoCacheMs` 的新作品不写入 IndexedDB，而是缓存于 Session Storage 在同一会话内复用。
 *
 * @param maxStale 可变字段的额外容忍时长（毫秒）。预览等不要求收藏数实时的场景
 * 可以传入更大的值，减少重复请求。
 */
export const getIllustrationDetailsWithCache = (
  id: string,
  { maxStale = 0, retry }: { maxStale?: number; retry?: RequestControls } = {}
): Promise<IllustrationDetails | null> => {
  const signal = retry?.signal;
  const cacheKey = getIllustrationCacheKey(id);
  const key = cacheKey ?? id;
  const startVersion = getBookmarkVersion();
  const getDetails = async () => {
    signal?.throwIfAborted();
    const { illustrationMutableCacheTtlMs, newIllustrationNoCacheMs } =
      getSettings();
    const now = Date.now();
    const mutableMaxAge = illustrationMutableCacheTtlMs + maxStale;
    let cached: CachedIllustrationDetails | null = cacheKey
      ? await getCachedIllustrationDetails(cacheKey, now, mutableMaxAge)
      : null;
    signal?.throwIfAborted();
    if (getIllustrationCacheKey(id) !== cacheKey) return null;

    if (!cached && cacheKey) {
      const sessionEntry = readNewIllustrationCache(cacheKey);
      if (sessionEntry) {
        cached = {
          details: sessionEntry.details,
          mutableFresh: now - sessionEntry.cachedAt <= mutableMaxAge,
        };
      }
    }

    const cachedDetails = () => {
      if (!cached) return null;
      const newer = newerBookmark(key, startVersion);
      if (newer) applyBookmarkState(cached.details, newer.bookmarkId);
      return cached.details;
    };

    if (cached?.mutableFresh) {
      iLog.d(`Use cached details of illustration ${id}`, cached.details);
      return cachedDetails();
    }

    try {
      const illustDetails = await requestIllustrationDetails(id, retry);
      signal?.throwIfAborted();
      if (getIllustrationCacheKey(id) !== cacheKey) return null;
      if (illustDetails) {
        const bookmarkId = reconcileBookmark(
          key,
          illustDetails.bookmarkId,
          startVersion
        );
        applyBookmarkState(illustDetails, bookmarkId);
        if (!cacheKey) return illustDetails;
        const fetchedAt = Date.now();
        if (
          fetchedAt - illustDetails.uploadTimestamp * 1000 <=
          newIllustrationNoCacheMs
        ) {
          writeNewIllustrationCache(cacheKey, illustDetails, fetchedAt);
        } else {
          deleteNewIllustrationCache(cacheKey);
          enqueueIllustrationDetailsCache(cacheKey, illustDetails);
        }
        return illustDetails;
      }
    } catch (error) {
      signal?.throwIfAborted();
      const reportedRateLimit =
        retry?.onRateLimit &&
        error instanceof Error &&
        "status" in error &&
        error.status === 429;
      if (!reportedRateLimit) {
        iLog.w(`Failed to fetch details of illustration ${id}:`, error);
      }
    }

    return getIllustrationCacheKey(id) === cacheKey ? cachedDetails() : null;
  };

  // 可中断的请求由当前排序独占，避免中断其它调用方共享的详情请求。
  // 不同的 maxStale 对缓存新鲜度要求不同，因此分别去重。
  return retry || !cacheKey
    ? getDetails()
    : pendingIllustrationDetails.run(`${cacheKey}|${maxStale}`, getDetails);
};

/** 获取用户发布的所有作品，按照发布时间倒叙 */
const getUserIllustrations = async (
  userId: string,
  controls: RequestControls
) => {
  const response = await requestWithRetry({
    ...controls,
    maxRetryTimes: 1,
    url: `/ajax/user/${userId}/profile/all?sensitiveFilterMode=userSetting&lang=zh`,
  });
  const responseData = (
    response.response as PixivStandardResponse<{
      illusts: Record<number, null>;
      manga: Record<number, null>;
    }>
  ).body;
  const illusts = Object.keys(responseData.illusts).reverse();
  const manga = Object.keys(responseData.manga).reverse();
  const artworks = [...illusts, ...manga].sort((a, b) => Number(b) - Number(a));
  return {
    illusts,
    manga,
    artworks,
  };
};

type UserIllustrations = Awaited<ReturnType<typeof getUserIllustrations>>;

interface UserIllustrationsCacheEntry extends UserIllustrations {
  version: number;
  /** 缓存写入时间（毫秒时间戳） */
  cachedAt: number;
}

const getUserIllustrationsCacheKey = (userId: string) =>
  `${USER_ILLUSTRATIONS_CACHE_PREFIX}${userId}`;

/** 读取未过期的用户作品列表缓存 */
const readUserIllustrationsCache = (userId: string) => {
  try {
    const cacheString = sessionStorage.getItem(
      getUserIllustrationsCacheKey(userId)
    );
    if (!cacheString) return null;

    const entry = JSON.parse(
      cacheString
    ) as Partial<UserIllustrationsCacheEntry>;
    if (
      entry.version !== USER_ILLUSTRATIONS_CACHE_VERSION ||
      typeof entry.cachedAt !== "number" ||
      !Array.isArray(entry.artworks) ||
      !Array.isArray(entry.illusts) ||
      !Array.isArray(entry.manga)
    ) {
      return null;
    }
    if (Date.now() - entry.cachedAt > getSettings().userIllustrationsCacheTtlMs)
      return null;

    return entry as UserIllustrationsCacheEntry;
  } catch (error) {
    iLog.i("Failed to read user illustrations cache:", error);
    return null;
  }
};

/** 列出 Session Storage 中本功能写入的 key（先在遍历中收集，避免边删边遍历） */
const listUserIllustrationsCacheKeys = () => {
  if (typeof sessionStorage === "undefined") return [];
  const keys: string[] = [];
  for (let i = 0; i < sessionStorage.length; i += 1) {
    const key = sessionStorage.key(i);
    if (key?.startsWith(USER_ILLUSTRATIONS_CACHE_PREFIX)) keys.push(key);
  }
  return keys;
};

/** 写入用户作品列表缓存；超出配额时清理后重试一次 */
const writeUserIllustrationsCache = (
  userId: string,
  illustrations: UserIllustrations
) => {
  const key = getUserIllustrationsCacheKey(userId);
  const entry: UserIllustrationsCacheEntry = {
    ...illustrations,
    version: USER_ILLUSTRATIONS_CACHE_VERSION,
    cachedAt: Date.now(),
  };
  const value = JSON.stringify(entry);
  try {
    sessionStorage.setItem(key, value);
    return;
  } catch (error) {
    iLog.w("Failed to write user illustrations cache, retrying:", error);
  }

  try {
    // 清空本功能写入的其他用户缓存后重试，避免占用 Pixiv 自身的存储配额
    listUserIllustrationsCacheKeys().forEach((item) =>
      sessionStorage.removeItem(item)
    );
    sessionStorage.setItem(key, value);
  } catch (error) {
    iLog.w("Failed to write user illustrations cache:", error);
  }
};

/** 从 Session Storage 或接口获取指定用户的作品列表 */
export const getUserIllustrationsWithCache = async (
  userId: string,
  { onRequesting, ...controls }: RequestControls & { onRequesting?: () => void }
) => {
  controls.signal?.throwIfAborted();
  const cached = readUserIllustrationsCache(userId);
  if (cached) {
    return {
      illusts: cached.illusts,
      manga: cached.manga,
      artworks: cached.artworks,
    };
  }

  onRequesting?.();
  const userIllustrations = await getUserIllustrations(userId, controls);
  writeUserIllustrationsCache(userId, userIllustrations);
  return userIllustrations;
};

/** 清理用户作品列表缓存，供“清除缓存”使用 */
export const clearUserIllustrationsCache = () => {
  listUserIllustrationsCacheKeys().forEach((item) =>
    sessionStorage.removeItem(item)
  );
};
