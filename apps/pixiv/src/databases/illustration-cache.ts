import { getSettings } from "../adapters/settings";
import type { IllustrationDetails } from "../types";
import { iLog } from "../utils/logger";
import {
  createIdleCoalescer,
  isCacheExpired,
  isWithinNoCacheWindow,
} from "./cache-policy";
import {
  CACHE_DATE_INDEX,
  deleteCacheKeys,
  ILLUST_PAGES_CACHE_TABLE_KEY,
  ILLUSTRATION_DETAILS_CACHE_TABLE_KEY,
  pruneCacheTable,
  runRequest,
  runTransaction,
  STATIC_DATE_INDEX,
  touchCacheAccess,
} from "./connection";

export interface IllustrationDetailsCache extends IllustrationDetails {
  /** 静态字段（标题、标签、页数等）首次写入缓存的时间 */
  staticDate: number;
  /** 可变字段（收藏数、收藏状态等）最后一次成功更新的时间 */
  cacheDate: number;
  /** 最近一次命中或写入缓存的时间，用于近似 LRU 淘汰 */
  lastAccessedAt: number;
}

export interface CachedIllustrationDetails {
  details: IllustrationDetails;
  /** 可变字段是否仍在有效期内；为 `false` 时应尝试重新获取 */
  mutableFresh: boolean;
}

export interface IllustPagesCache {
  id: string;
  regularUrls: string[];
  originalUrls: string[];
  widths: number[];
  heights: number[];
  cacheDate: number;
  lastAccessedAt: number;
}

export type IllustPages = Omit<
  IllustPagesCache,
  "id" | "cacheDate" | "lastAccessedAt"
>;

type IllustrationCacheTable =
  | typeof ILLUSTRATION_DETAILS_CACHE_TABLE_KEY
  | typeof ILLUST_PAGES_CACHE_TABLE_KEY;

const DETAIL_WRITE_BATCH_DELAY_MS = 200;
const DETAIL_WRITE_BATCH_MAX_SIZE = 30;

interface PendingIllustrationDetail {
  details: IllustrationDetails;
  dirty?: boolean;
}

const pendingDetailsBatch = new Map<string, PendingIllustrationDetail>();
let detailsBatchTimer: ReturnType<typeof setTimeout> | null = null;
let detailsCacheGeneration = 0;
let pagehideFlushRegistered = false;

const pruneIllustrationCache = (
  store: IllustrationCacheTable,
  onlyOverflow = false
) => {
  const settings = getSettings();
  if (store === ILLUSTRATION_DETAILS_CACHE_TABLE_KEY) {
    return pruneCacheTable(
      store,
      STATIC_DATE_INDEX,
      settings.illustrationStaticCacheTtlMs,
      settings.illustrationCacheMaxEntries,
      onlyOverflow
    );
  }
  return pruneCacheTable(
    store,
    CACHE_DATE_INDEX,
    settings.illustPagesCacheTtlMs,
    settings.illustPagesCacheMaxEntries,
    onlyOverflow
  );
};

const overflowCheckCoalescer = createIdleCoalescer<IllustrationCacheTable>(
  () => getSettings().cacheCleanupIdleTimeoutMs
);

const scheduleOverflowCheck = (store: IllustrationCacheTable) => {
  overflowCheckCoalescer.schedule(store, () => {
    void pruneIllustrationCache(store, true);
  });
};

const ensurePagehideFlushListener = () => {
  if (pagehideFlushRegistered || typeof window === "undefined") return;
  pagehideFlushRegistered = true;
  window.addEventListener("pagehide", () => {
    void flushIllustrationDetailsCache();
  });
};

/** 立即把微批队列中的作品详情写入 IndexedDB */
export const flushIllustrationDetailsCache = async (): Promise<boolean> => {
  if (detailsBatchTimer !== null) {
    clearTimeout(detailsBatchTimer);
    detailsBatchTimer = null;
  }
  if (!pendingDetailsBatch.size) return true;
  const batch = Array.from(pendingDetailsBatch.values());
  pendingDetailsBatch.clear();
  return writeIllustrationDetailsBatch(batch);
};

/** 丢弃尚未落盘的作品详情微批队列，供“清除缓存”使用 */
export const discardPendingIllustrationDetailsCache = () => {
  detailsCacheGeneration += 1;
  if (detailsBatchTimer !== null) {
    clearTimeout(detailsBatchTimer);
    detailsBatchTimer = null;
  }
  pendingDetailsBatch.clear();
};

/** 将作品详情加入微批队列，合并排序或连续预览时的多次单条写入 */
export const enqueueIllustrationDetailsCache = (
  illustration: IllustrationDetails
) => {
  pendingDetailsBatch.set(illustration.id, { details: illustration });
  if (pendingDetailsBatch.size >= DETAIL_WRITE_BATCH_MAX_SIZE) {
    void flushIllustrationDetailsCache();
    return;
  }
  if (detailsBatchTimer !== null) return;
  ensurePagehideFlushListener();
  detailsBatchTimer = setTimeout(() => {
    void flushIllustrationDetailsCache();
  }, DETAIL_WRITE_BATCH_DELAY_MS);
};

const writeIllustrationDetailsBatch = async (
  items: PendingIllustrationDetail[],
  now: number = Date.now()
): Promise<boolean> => {
  const { newIllustrationNoCacheMs } = getSettings();
  const cacheable = items.filter(
    ({ details }) =>
      !isWithinNoCacheWindow(
        details.uploadTimestamp,
        newIllustrationNoCacheMs,
        now
      )
  );
  if (!cacheable.length) return true;

  const generation = detailsCacheGeneration;
  const saved = await runTransaction(
    ILLUSTRATION_DETAILS_CACHE_TABLE_KEY,
    (store) => {
      if (generation !== detailsCacheGeneration) return;
      cacheable.forEach(({ details: illustration, dirty }) => {
        const request = store.get(illustration.id);
        request.onsuccess = () => {
          const existing = request.result as
            IllustrationDetailsCache | undefined;
          const entry: IllustrationDetailsCache = {
            ...illustration,
            // 保留静态字段的首次缓存时间，只刷新可变字段与访问时间
            staticDate: existing?.staticDate ?? now,
            cacheDate: dirty ? 0 : now,
            lastAccessedAt: now,
          };
          const putRequest = store.put(entry);
          putRequest.onerror = () => {
            iLog.e(
              `An error occurred while caching illustration details of ${illustration.id}`,
              putRequest.error
            );
          };
        };
        request.onerror = () => {
          iLog.e(
            `An error occurred while reading cached details of illustration ${illustration.id}`,
            request.error
          );
        };
      });
    }
  );
  if (saved && generation === detailsCacheGeneration) {
    scheduleOverflowCheck(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY);
  }
  return saved;
};

/** 缓存作品详情；发布不足免缓存窗口的作品跳过 IndexedDB 缓存 */
export const cacheIllustrationDetails = (
  illustrations: IllustrationDetails[],
  now: number = Date.now()
): Promise<boolean> =>
  writeIllustrationDetailsBatch(
    illustrations.map((details) => ({ details })),
    now
  );

/** 读取作品详情缓存。静态字段超过有效期时删除缓存并返回 `null` */
export const getCachedIllustrationDetails = async (
  id: string,
  now: number = Date.now(),
  /** 可变字段的有效期，默认读取当前配置 */
  mutableMaxAge: number = getSettings().illustrationMutableCacheTtlMs
): Promise<CachedIllustrationDetails | null> => {
  const queued = pendingDetailsBatch.get(id);
  if (queued) {
    return {
      details: { ...queued.details },
      mutableFresh: !queued.dirty,
    };
  }

  const { illustrationStaticCacheTtlMs } = getSettings();
  const entry = await runRequest<IllustrationDetailsCache | undefined>(
    ILLUSTRATION_DETAILS_CACHE_TABLE_KEY,
    "readonly",
    (store) => store.get(id)
  );
  if (!entry) return null;

  if (isCacheExpired(entry.staticDate, illustrationStaticCacheTtlMs, now)) {
    void deleteCachedIllustrationDetails([id]);
    return null;
  }

  touchCacheAccess(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, id, now);
  return {
    details: stripCacheMetadata(entry),
    mutableFresh: !isCacheExpired(entry.cacheDate, mutableMaxAge, now),
  };
};

/** 移除只用于缓存管理的时间字段，避免泄露到业务数据中 */
const stripCacheMetadata = (
  entry: IllustrationDetailsCache
): IllustrationDetails => {
  const details: Partial<IllustrationDetailsCache> = { ...entry };
  delete details.staticDate;
  delete details.cacheDate;
  delete details.lastAccessedAt;
  return details as IllustrationDetails;
};

/**
 * 收藏状态变更后原地更新缓存中的 `bookmarkId` 并将 `cacheDate` 标脏，
 * 保留静态字段与 stale-if-error 兜底能力。
 */
export const patchCachedIllustrationBookmark = async (
  id: string,
  bookmarkId: string | undefined
): Promise<boolean> => {
  const queued = pendingDetailsBatch.get(id);
  if (queued) {
    const next: IllustrationDetails = { ...queued.details };
    if (bookmarkId) next.bookmarkId = bookmarkId;
    else delete next.bookmarkId;
    pendingDetailsBatch.set(id, { details: next, dirty: true });
  }

  return runTransaction(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, (store) => {
    const request = store.get(id);
    request.onsuccess = () => {
      const existing = request.result as IllustrationDetailsCache | undefined;
      if (!existing) return;
      const next: IllustrationDetailsCache = {
        ...existing,
        cacheDate: 0,
      };
      if (bookmarkId) next.bookmarkId = bookmarkId;
      else delete next.bookmarkId;
      const putRequest = store.put(next);
      putRequest.onerror = () => {
        iLog.w(
          `An error occurred while patching cached bookmark of illustration ${id}`,
          putRequest.error
        );
      };
    };
  });
};

export const deleteCachedIllustrationDetails = (
  ids: string[]
): Promise<boolean> => {
  if (!ids.length) return Promise.resolve(true);
  for (const id of ids) pendingDetailsBatch.delete(id);
  return deleteCacheKeys(
    ILLUSTRATION_DETAILS_CACHE_TABLE_KEY,
    ids,
    (id, error) => {
      iLog.w(
        `An error occurred while deleting cached details of illustration ${id}`,
        error
      );
    }
  );
};

/** 缓存作品分页信息（图片访问链接与原始尺寸） */
export const cacheIllustPages = async (
  id: string,
  pages: IllustPages,
  now: number = Date.now()
): Promise<boolean> => {
  const saved = await runTransaction(ILLUST_PAGES_CACHE_TABLE_KEY, (store) => {
    const entry: IllustPagesCache = {
      id,
      ...pages,
      cacheDate: now,
      lastAccessedAt: now,
    };
    const request = store.put(entry);
    request.onerror = () => {
      iLog.e(
        `An error occurred while caching pages of illust ${id}`,
        request.error
      );
    };
  });
  if (saved) scheduleOverflowCheck(ILLUST_PAGES_CACHE_TABLE_KEY);
  return saved;
};

/** 读取作品分页信息缓存，过期时删除 */
export const getCachedIllustPages = async (
  id: string,
  now: number = Date.now()
): Promise<IllustPages | null> => {
  const { illustPagesCacheTtlMs } = getSettings();
  const entry = await runRequest<IllustPagesCache | undefined>(
    ILLUST_PAGES_CACHE_TABLE_KEY,
    "readonly",
    (store) => store.get(id)
  );
  if (!entry) return null;

  if (isCacheExpired(entry.cacheDate, illustPagesCacheTtlMs, now)) {
    void deleteCacheKeys(ILLUST_PAGES_CACHE_TABLE_KEY, [id]);
    return null;
  }

  touchCacheAccess(ILLUST_PAGES_CACHE_TABLE_KEY, id, now);
  return {
    regularUrls: entry.regularUrls,
    originalUrls: entry.originalUrls,
    widths: entry.widths,
    heights: entry.heights,
  };
};

/** 清理过期的作品详情与分页缓存 */
export const pruneIllustrationCaches = async (): Promise<void> => {
  await flushIllustrationDetailsCache();
  await Promise.all([
    pruneIllustrationCache(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY),
    pruneIllustrationCache(ILLUST_PAGES_CACHE_TABLE_KEY),
  ]);
};
