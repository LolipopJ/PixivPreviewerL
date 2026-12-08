import { getSettings } from "../adapters/settings";
import { iLog } from "../utils/logger";
import {
  createIdleCoalescer,
  hasEnoughStorageQuota,
  isCacheExpired,
  isValidUgoiraFrame,
  selectUgoiraEvictionIds,
  type UgoiraEvictionCandidate,
} from "./cache-policy";
import {
  CACHE_DATE_INDEX,
  deleteCacheKeys,
  flushPendingAccessUpdates,
  runReadOnlyQuery,
  runRequest,
  runTransaction,
  touchCacheAccess,
  UGOIRA_FRAMES_CACHE_TABLE_KEY,
} from "./connection";

export interface UgoiraCachedFrame {
  /** 帧在 zip 内的文件名 */
  file: string;
  /** 帧的播放时长（毫秒） */
  delay: number;
  blob: Blob;
}

export interface UgoiraFramesCache {
  id: string;
  frames: UgoiraCachedFrame[];
  /** 所有帧的字节数之和 */
  size: number;
  cacheDate: number;
  lastAccessedAt: number;
}

const ugoiraPruneCoalescer = createIdleCoalescer<string>(
  () => getSettings().cacheCleanupIdleTimeoutMs
);

const scheduleUgoiraPrune = () => {
  ugoiraPruneCoalescer.schedule(UGOIRA_FRAMES_CACHE_TABLE_KEY, () => {
    void pruneUgoiraFrameCache();
  });
};

const sumFrameSize = (frames: UgoiraCachedFrame[]) =>
  frames.reduce((total, frame) => total + frame.blob.size, 0);

/** 存储空间是否足够写入新的动图帧缓存 */
const hasEnoughStorage = async (size: number) => {
  try {
    const estimate = await navigator.storage?.estimate?.();
    return hasEnoughStorageQuota(estimate?.quota, estimate?.usage, size);
  } catch {
    return true;
  }
};

/** 读取缓存的动图帧，过期或损坏时返回 `null` */
export const getCachedUgoiraFrames = async (
  id: string,
  now: number = Date.now()
): Promise<Omit<
  UgoiraFramesCache,
  "id" | "size" | "cacheDate" | "lastAccessedAt"
> | null> => {
  const { ugoiraCacheTtlMs } = getSettings();
  const entry = await runRequest<UgoiraFramesCache | undefined>(
    UGOIRA_FRAMES_CACHE_TABLE_KEY,
    "readonly",
    (store) => store.get(id)
  );
  if (!entry?.frames?.length) return null;

  if (isCacheExpired(entry.cacheDate, ugoiraCacheTtlMs, now)) {
    void deleteCacheKeys(UGOIRA_FRAMES_CACHE_TABLE_KEY, [id]);
    return null;
  }

  // 损坏的条目会让 `URL.createObjectURL` 抛错并使预览永远停在加载状态，
  // 这里校验后返回 `null`，让调用方回退到正常的 zip 解包路径
  if (!entry.frames.every(isValidUgoiraFrame)) {
    iLog.w(`Cached ugoira frames of ${id} are corrupted, dropping them.`);
    void deleteCacheKeys(UGOIRA_FRAMES_CACHE_TABLE_KEY, [id]);
    return null;
  }

  touchCacheAccess(UGOIRA_FRAMES_CACHE_TABLE_KEY, id, now);
  return { frames: entry.frames };
};

/** 缓存动图帧。空间不足或数据超出容量上限时跳过缓存 */
export const cacheUgoiraFrames = async (
  id: string,
  data: UgoiraCachedFrame[]
): Promise<boolean> => {
  const size = sumFrameSize(data);
  if (!data.length || size > getSettings().ugoiraCacheMaxBytes) return false;
  if (!(await hasEnoughStorage(size))) return false;

  const now = Date.now();
  const cached = await runTransaction(
    UGOIRA_FRAMES_CACHE_TABLE_KEY,
    (store) => {
      const entry: UgoiraFramesCache = {
        id,
        frames: data,
        size,
        cacheDate: now,
        lastAccessedAt: now,
      };
      const request = store.put(entry);
      request.onerror = () => {
        iLog.w(`Failed to cache ugoira frames of ${id}:`, request.error);
      };
    }
  );

  if (cached) scheduleUgoiraPrune();
  return cached;
};

/**
 * 清理动图帧缓存：先删除过期条目，再按 `lastAccessedAt` 升序（近似 LRU）删除直到满足条目与字节上限。
 * Blob 在 IndexedDB 中是惰性引用，读取时不会真正加载字节。
 */
export const pruneUgoiraFrameCache = async (): Promise<void> => {
  await flushPendingAccessUpdates(UGOIRA_FRAMES_CACHE_TABLE_KEY);
  const { ugoiraCacheTtlMs, ugoiraCacheMaxEntries, ugoiraCacheMaxBytes } =
    getSettings();
  const now = Date.now();

  await runTransaction(
    UGOIRA_FRAMES_CACHE_TABLE_KEY,
    (store) => {
      const request = store.index(CACHE_DATE_INDEX).openCursor();
      const entries: UgoiraEvictionCandidate[] = [];

      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          const evictionIds = selectUgoiraEvictionIds(entries, {
            maxAgeMs: ugoiraCacheTtlMs,
            maxEntries: ugoiraCacheMaxEntries,
            maxBytes: ugoiraCacheMaxBytes,
            now,
          });
          for (const id of evictionIds) store.delete(id);
          return;
        }
        const value = cursor.value as UgoiraFramesCache;
        entries.push({
          id: value.id,
          size: value.size ?? 0,
          cacheDate: value.cacheDate,
          lastAccessedAt: value.lastAccessedAt,
        });
        cursor.continue();
      };
      request.onerror = () => {
        iLog.w("Failed to read ugoira frames cache:", request.error);
      };
    },
    { logLevel: "warn", actionLabel: "Pruning ugoira frames cache" }
  );
};

/** 统计动图帧缓存的条目数与占用字节数 */
export const getUgoiraFrameCacheStats = async (): Promise<{
  count: number;
  bytes: number;
}> =>
  runReadOnlyQuery(
    UGOIRA_FRAMES_CACHE_TABLE_KEY,
    { count: 0, bytes: 0 },
    (store, finish) => {
      const request = store.openCursor();
      let count = 0;
      let bytes = 0;
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          finish({ count, bytes });
          return;
        }
        const entry = cursor.value as UgoiraFramesCache;
        count += 1;
        bytes += entry.size ?? 0;
        cursor.continue();
      };
      request.onerror = () => finish({ count: 0, bytes: 0 });
    }
  );
