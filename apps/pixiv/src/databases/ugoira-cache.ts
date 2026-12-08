import { getSettings } from "../adapters/settings";
import { iLog } from "../utils/logger";
import {
  CACHE_DATE_INDEX,
  clearPendingAccessUpdates,
  flushPendingAccessUpdates,
  getDatabase,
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

/** 剩余可用空间比例低于该值时不再写入缓存，避免挤占 Pixiv 自身的存储 */
const MIN_FREE_STORAGE_RATIO = 0.2;

let pendingUgoiraPrune = false;

const scheduleUgoiraPrune = () => {
  if (pendingUgoiraPrune) return;
  pendingUgoiraPrune = true;
  requestIdleCallback(
    () => {
      pendingUgoiraPrune = false;
      void pruneUgoiraFrameCache();
    },
    { timeout: getSettings().cacheCleanupIdleTimeoutMs }
  );
};

const sumFrameSize = (frames: UgoiraCachedFrame[]) =>
  frames.reduce((total, frame) => total + frame.blob.size, 0);

/** 存储空间是否足够写入新的动图帧缓存 */
const hasEnoughStorage = async (size: number) => {
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (!estimate?.quota || estimate.usage === undefined) return true;
    const free = estimate.quota - estimate.usage;
    return free - size > estimate.quota * MIN_FREE_STORAGE_RATIO;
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

  if (now - entry.cacheDate > ugoiraCacheTtlMs) {
    clearPendingAccessUpdates(UGOIRA_FRAMES_CACHE_TABLE_KEY, [id]);
    void runTransaction(UGOIRA_FRAMES_CACHE_TABLE_KEY, (store) => {
      store.delete(id);
    });
    return null;
  }

  // 损坏的条目会让 `URL.createObjectURL` 抛错并使预览永远停在加载状态，
  // 这里校验后返回 `null`，让调用方回退到正常的 zip 解包路径
  const valid = entry.frames.every(
    (frame) =>
      frame &&
      typeof frame.file === "string" &&
      typeof frame.delay === "number" &&
      Number.isFinite(frame.delay) &&
      frame.delay >= 0 &&
      frame.blob instanceof Blob
  );
  if (!valid) {
    iLog.w(`Cached ugoira frames of ${id} are corrupted, dropping them.`);
    clearPendingAccessUpdates(UGOIRA_FRAMES_CACHE_TABLE_KEY, [id]);
    void runTransaction(UGOIRA_FRAMES_CACHE_TABLE_KEY, (store) => {
      store.delete(id);
    });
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
  const db = await getDatabase();
  if (!db) return;

  const { ugoiraCacheTtlMs, ugoiraCacheMaxEntries, ugoiraCacheMaxBytes } =
    getSettings();
  const now = Date.now();
  await new Promise<void>((resolve) => {
    try {
      const transaction = db.transaction(
        UGOIRA_FRAMES_CACHE_TABLE_KEY,
        "readwrite"
      );
      const store = transaction.objectStore(UGOIRA_FRAMES_CACHE_TABLE_KEY);
      const request = store.index(CACHE_DATE_INDEX).openCursor();
      let totalSize = 0;
      let totalCount = 0;
      const liveEntries: {
        id: string;
        size: number;
        lastAccessedAt: number;
      }[] = [];

      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          liveEntries.sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
          for (const entry of liveEntries) {
            if (
              totalCount <= ugoiraCacheMaxEntries &&
              totalSize <= ugoiraCacheMaxBytes
            ) {
              break;
            }
            store.delete(entry.id);
            totalCount -= 1;
            totalSize -= entry.size;
          }
          return;
        }
        const value = cursor.value as UgoiraFramesCache;
        if (now - value.cacheDate > ugoiraCacheTtlMs) {
          store.delete(value.id);
        } else {
          const size = value.size ?? 0;
          liveEntries.push({
            id: value.id,
            size,
            lastAccessedAt: value.lastAccessedAt ?? value.cacheDate,
          });
          totalCount += 1;
          totalSize += size;
        }
        cursor.continue();
      };
      request.onerror = () => {
        iLog.w("Failed to read ugoira frames cache:", request.error);
      };

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => {
        iLog.w("Failed to prune ugoira frames cache:", transaction.error);
        resolve();
      };
      transaction.onabort = () => {
        iLog.w("Pruning ugoira frames cache was aborted:", transaction.error);
        resolve();
      };
    } catch (error) {
      iLog.w("Failed to prune ugoira frames cache:", error);
      resolve();
    }
  });
};

/** 统计动图帧缓存的条目数与占用字节数 */
export const getUgoiraFrameCacheStats = async (): Promise<{
  count: number;
  bytes: number;
}> => {
  const db = await getDatabase();
  if (!db) return { count: 0, bytes: 0 };

  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(
        UGOIRA_FRAMES_CACHE_TABLE_KEY,
        "readonly"
      );
      const request = transaction
        .objectStore(UGOIRA_FRAMES_CACHE_TABLE_KEY)
        .openCursor();
      let count = 0;
      let bytes = 0;
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve({ count, bytes });
          return;
        }
        const entry = cursor.value as UgoiraFramesCache;
        count += 1;
        bytes += entry.size ?? 0;
        cursor.continue();
      };
      request.onerror = () => resolve({ count: 0, bytes: 0 });
      transaction.onabort = () => resolve({ count: 0, bytes: 0 });
    } catch {
      resolve({ count: 0, bytes: 0 });
    }
  });
};
