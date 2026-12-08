/** 剩余可用空间比例低于该值时不再写入缓存，避免挤占 Pixiv 自身的存储 */
export const MIN_FREE_STORAGE_RATIO = 0.2;

export interface UgoiraEvictionCandidate {
  id: string;
  size: number;
  cacheDate: number;
  lastAccessedAt?: number;
}

export interface UgoiraEvictionLimits {
  maxAgeMs: number;
  maxEntries: number;
  maxBytes: number;
  now: number;
}

export const isCacheExpired = (
  cachedAt: number,
  maxAgeMs: number,
  now: number
): boolean => now - cachedAt > maxAgeMs;

export const isWithinNoCacheWindow = (
  uploadTimestampSec: number,
  noCacheWindowMs: number,
  now: number
): boolean => now - uploadTimestampSec * 1000 <= noCacheWindowMs;

export const hasEnoughStorageQuota = (
  quota: number | undefined,
  usage: number | undefined,
  requiredBytes: number,
  minFreeRatio: number = MIN_FREE_STORAGE_RATIO
): boolean => {
  if (!quota || usage === undefined) return true;
  const free = quota - usage;
  return free - requiredBytes > quota * minFreeRatio;
};

/**
 * 计算需要淘汰的动图缓存条目 ID：
 * 先淘汰过期条目，再按 `lastAccessedAt` 升序（近似 LRU）淘汰直到满足条目与字节上限。
 */
export const selectUgoiraEvictionIds = (
  entries: readonly UgoiraEvictionCandidate[],
  limits: UgoiraEvictionLimits
): string[] => {
  const toDelete: string[] = [];
  const liveEntries: { id: string; size: number; lastAccessedAt: number }[] =
    [];
  let totalCount = 0;
  let totalSize = 0;

  for (const entry of entries) {
    if (isCacheExpired(entry.cacheDate, limits.maxAgeMs, limits.now)) {
      toDelete.push(entry.id);
      continue;
    }
    const size = entry.size ?? 0;
    liveEntries.push({
      id: entry.id,
      size,
      lastAccessedAt: entry.lastAccessedAt ?? entry.cacheDate,
    });
    totalCount += 1;
    totalSize += size;
  }

  liveEntries.sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
  for (const entry of liveEntries) {
    if (totalCount <= limits.maxEntries && totalSize <= limits.maxBytes) {
      break;
    }
    toDelete.push(entry.id);
    totalCount -= 1;
    totalSize -= entry.size;
  }

  return toDelete;
};

export const isValidUgoiraFrame = (frame: unknown): boolean => {
  if (!frame || typeof frame !== "object") return false;
  const candidate = frame as {
    file?: unknown;
    delay?: unknown;
    blob?: unknown;
  };
  return (
    typeof candidate.file === "string" &&
    typeof candidate.delay === "number" &&
    Number.isFinite(candidate.delay) &&
    candidate.delay >= 0 &&
    candidate.blob instanceof Blob
  );
};

export interface IdleCoalescer<K> {
  schedule: (key: K, task: () => void) => void;
  clear: (key?: K) => void;
}

export const createIdleCoalescer = <K>(
  getTimeoutMs: () => number,
  scheduleIdle: (
    callback: IdleRequestCallback,
    options?: IdleRequestOptions
  ) => number = (callback, options) => requestIdleCallback(callback, options)
): IdleCoalescer<K> => {
  const scheduled = new Set<K>();
  return {
    schedule(key, task) {
      if (scheduled.has(key)) return;
      scheduled.add(key);
      scheduleIdle(
        () => {
          scheduled.delete(key);
          task();
        },
        { timeout: getTimeoutMs() }
      );
    },
    clear(key) {
      if (key === undefined) scheduled.clear();
      else scheduled.delete(key);
    },
  };
};
