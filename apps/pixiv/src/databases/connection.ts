import { getSettings } from "../adapters/settings";
import { iLog } from "../utils/logger";
import { createIdleCoalescer } from "./cache-policy";

const INDEX_DB_NAME = "PIXIV_PREVIEWER_L";
/** 4：为 IndexedDB 缓存表增加 lastAccessedAt 索引以支持近似 LRU 淘汰 */
const INDEX_DB_VERSION = 4;

export const ILLUSTRATION_DETAILS_CACHE_TABLE_KEY = "illustrationDetailsCache";
export const ILLUST_PAGES_CACHE_TABLE_KEY = "illustPagesCache";
export const UGOIRA_FRAMES_CACHE_TABLE_KEY = "ugoiraFramesCache";

export const STATIC_DATE_INDEX = "staticDate";
export const CACHE_DATE_INDEX = "cacheDate";
export const LAST_ACCESSED_AT_INDEX = "lastAccessedAt";

export const CACHE_TABLE_KEYS = [
  ILLUSTRATION_DETAILS_CACHE_TABLE_KEY,
  ILLUST_PAGES_CACHE_TABLE_KEY,
  UGOIRA_FRAMES_CACHE_TABLE_KEY,
] as const;

export type CacheTableKey = (typeof CACHE_TABLE_KEYS)[number];

export interface TransactionLogOptions {
  logLevel?: "error" | "warn";
  actionLabel?: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let hasLoggedOpenError = false;

const pendingAccessUpdates = new Map<CacheTableKey, Map<string, number>>();
const accessFlushCoalescer = createIdleCoalescer<CacheTableKey>(
  () => getSettings().cacheCleanupIdleTimeoutMs
);

const logTransactionFailure = (
  message: string,
  error: unknown,
  logLevel: "error" | "warn" = "error"
) => {
  if (logLevel === "warn") iLog.w(message, error);
  else iLog.e(message, error);
};

const openDatabase = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }

    let settled = false;
    const settle = (action: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      action();
    };

    // 兜底：`onblocked` 之后浏览器可能永远不再回调，不能让调用方一直等待
    const timeout = setTimeout(() => {
      settle(() => reject(new Error("Opening IndexedDB timed out")));
    }, getSettings().databaseOpenTimeoutMs);

    const request = indexedDB.open(INDEX_DB_NAME, INDEX_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      // 旧版本的缓存结构不兼容，直接重建以免读到脏数据
      CACHE_TABLE_KEYS.forEach((key) => {
        if (db.objectStoreNames.contains(key)) db.deleteObjectStore(key);
      });

      const detailsStore = db.createObjectStore(
        ILLUSTRATION_DETAILS_CACHE_TABLE_KEY,
        { keyPath: "id" }
      );
      detailsStore.createIndex(STATIC_DATE_INDEX, "staticDate");
      detailsStore.createIndex(LAST_ACCESSED_AT_INDEX, "lastAccessedAt");

      const pagesStore = db.createObjectStore(ILLUST_PAGES_CACHE_TABLE_KEY, {
        keyPath: "id",
      });
      pagesStore.createIndex(CACHE_DATE_INDEX, "cacheDate");
      pagesStore.createIndex(LAST_ACCESSED_AT_INDEX, "lastAccessedAt");

      const framesStore = db.createObjectStore(UGOIRA_FRAMES_CACHE_TABLE_KEY, {
        keyPath: "id",
      });
      framesStore.createIndex(CACHE_DATE_INDEX, "cacheDate");
      framesStore.createIndex(LAST_ACCESSED_AT_INDEX, "lastAccessedAt");
    };

    request.onsuccess = () => {
      const db = request.result;
      iLog.d("Open IndexedDB successfully:", db);
      // 其他标签页升级数据库时主动关闭连接，下次访问会重新打开
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      settle(() => resolve(db));
    };

    request.onerror = () => {
      if (!hasLoggedOpenError) {
        hasLoggedOpenError = true;
        iLog.e("An error occurred while requesting IndexedDB", request.error);
      }
      settle(() =>
        reject(request.error ?? new Error("Failed to open IndexedDB"))
      );
    };

    request.onblocked = () => {
      // 旧标签页仍持有低版本连接时升级会被阻塞，且此后可能不再有任何回调。
      // 立即失败以让缓存降级为直接回源，而不是让预览一直停在加载状态。
      iLog.w("IndexedDB upgrade is blocked by another tab, cache disabled.");
      settle(() => reject(new Error("IndexedDB upgrade is blocked")));
    };
  });

/** 获取数据库连接；打开失败时返回 `null`，所有缓存操作降级为直接回源 */
export const getDatabase = (): Promise<IDBDatabase | null> => {
  if (!dbPromise) {
    // 失败后清空缓存，使下一次调用可以重试，避免一次临时故障永久关闭缓存
    dbPromise = openDatabase().catch((error: unknown) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise.catch((error: unknown) => {
    iLog.e("IndexedDB is unavailable, cache is disabled:", error);
    return null;
  });
};

/** 执行单次请求，任何失败都返回 `null` 而不是抛出 */
export const runRequest = async <T>(
  storeName: string,
  mode: IDBTransactionMode,
  createRequest: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T | null> => {
  const db = await getDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(storeName, mode);
      const request = createRequest(transaction.objectStore(storeName));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        iLog.e(`IndexedDB request on \`${storeName}\` failed`, request.error);
        resolve(null);
      };
      transaction.onabort = () => {
        iLog.e(
          `IndexedDB transaction on \`${storeName}\` aborted`,
          transaction.error
        );
        resolve(null);
      };
    } catch (error) {
      iLog.e(`IndexedDB transaction on \`${storeName}\` failed`, error);
      resolve(null);
    }
  });
};

/** 执行只读事务查询（如游标聚合），失败时返回 `fallback` */
export const runReadOnlyQuery = async <T>(
  storeName: CacheTableKey,
  fallback: T,
  query: (store: IDBObjectStore, finish: (value: T) => void) => void
): Promise<T> => {
  const db = await getDatabase();
  if (!db) return fallback;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: T) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    try {
      const transaction = db.transaction(storeName, "readonly");
      transaction.onerror = () => finish(fallback);
      transaction.onabort = () => finish(fallback);
      query(transaction.objectStore(storeName), finish);
    } catch {
      finish(fallback);
    }
  });
};

/** 在一个事务中执行多次写入，以事务完成作为成功标志 */
export const runTransaction = async (
  storeName: string,
  mutate: (store: IDBObjectStore) => void,
  options?: TransactionLogOptions
): Promise<boolean> => {
  const db = await getDatabase();
  if (!db) return false;

  const logLevel = options?.logLevel ?? "error";
  const actionLabel =
    options?.actionLabel ?? `IndexedDB transaction on \`${storeName}\``;

  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(storeName, "readwrite");
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => {
        logTransactionFailure(
          `${actionLabel} failed`,
          transaction.error,
          logLevel
        );
        resolve(false);
      };
      transaction.onabort = () => {
        logTransactionFailure(
          `${actionLabel} aborted`,
          transaction.error,
          logLevel
        );
        resolve(false);
      };
      mutate(transaction.objectStore(storeName));
    } catch (error) {
      logTransactionFailure(`${actionLabel} failed`, error, logLevel);
      resolve(false);
    }
  });
};

const flushAccessUpdatesForStore = async (storeName: CacheTableKey) => {
  const updates = pendingAccessUpdates.get(storeName);
  if (!updates?.size) return;
  pendingAccessUpdates.delete(storeName);

  await runTransaction(storeName, (store) => {
    updates.forEach((accessedAt, id) => {
      const request = store.get(id);
      request.onsuccess = () => {
        const record = request.result as
          ({ lastAccessedAt?: number } & Record<string, unknown>) | undefined;
        if (!record) return;
        if (
          typeof record.lastAccessedAt === "number" &&
          record.lastAccessedAt >= accessedAt
        ) {
          return;
        }
        store.put({ ...record, lastAccessedAt: accessedAt });
      };
    });
  });
};

/** 记录缓存命中时间并在空闲期批量回写，避免每次读取都触发写事务 */
export const touchCacheAccess = (
  storeName: CacheTableKey,
  id: string,
  now: number = Date.now()
) => {
  let updates = pendingAccessUpdates.get(storeName);
  if (!updates) {
    updates = new Map();
    pendingAccessUpdates.set(storeName, updates);
  }
  const prev = updates.get(id);
  if (prev === undefined || prev < now) updates.set(id, now);

  accessFlushCoalescer.schedule(storeName, () => {
    void flushAccessUpdatesForStore(storeName);
  });
};

/** 清理尚未落盘的访问时间记录，供删除或清空缓存时调用 */
export const clearPendingAccessUpdates = (
  storeName?: CacheTableKey,
  ids?: readonly string[]
) => {
  if (!storeName) {
    pendingAccessUpdates.clear();
    return;
  }
  const updates = pendingAccessUpdates.get(storeName);
  if (!updates) return;
  if (!ids) {
    pendingAccessUpdates.delete(storeName);
    return;
  }
  for (const id of ids) updates.delete(id);
  if (!updates.size) pendingAccessUpdates.delete(storeName);
};

/** 立即刷盘指定表的待回写访问时间 */
export const flushPendingAccessUpdates = async (
  storeName?: CacheTableKey
): Promise<void> => {
  if (storeName) {
    await flushAccessUpdatesForStore(storeName);
    return;
  }
  await Promise.all(
    Array.from(pendingAccessUpdates.keys()).map((key) =>
      flushAccessUpdatesForStore(key)
    )
  );
};

/** 删除指定缓存表中的若干主键，并同步清理待回写访问记录 */
export const deleteCacheKeys = (
  storeName: CacheTableKey,
  ids: readonly string[],
  onDeleteError?: (id: string, error: DOMException | null) => void
): Promise<boolean> => {
  if (!ids.length) return Promise.resolve(true);
  clearPendingAccessUpdates(storeName, ids);
  return runTransaction(storeName, (store) => {
    ids.forEach((id) => {
      const request = store.delete(id);
      if (onDeleteError) {
        request.onerror = () => onDeleteError(id, request.error);
      }
    });
  });
};

/**
 * 清理单个缓存表：先按 TTL 索引删除过期记录，再按 `lastAccessedAt` 升序（近似 LRU）淘汰超限记录。
 */
export const pruneCacheTable = async (
  storeName: CacheTableKey,
  ttlIndexName: string,
  maxAge: number,
  maxEntries: number,
  onlyOverflow = false
): Promise<void> => {
  await flushPendingAccessUpdates(storeName);
  const cutoff = Date.now() - maxAge;

  await runTransaction(
    storeName,
    (store) => {
      const pruneOverflow = () => {
        const countRequest = store.count();
        countRequest.onsuccess = () => {
          let overLimit = Math.max(0, countRequest.result - maxEntries);
          if (overLimit <= 0) return;
          const lruCursorRequest = store
            .index(LAST_ACCESSED_AT_INDEX)
            .openKeyCursor();
          lruCursorRequest.onsuccess = () => {
            const cursor = lruCursorRequest.result;
            if (!cursor || overLimit <= 0) return;
            overLimit -= 1;
            store.delete(cursor.primaryKey);
            cursor.continue();
          };
        };
      };

      if (onlyOverflow) {
        pruneOverflow();
      } else {
        const ttlCursorRequest = store
          .index(ttlIndexName)
          .openKeyCursor(IDBKeyRange.upperBound(cutoff));
        ttlCursorRequest.onsuccess = () => {
          const cursor = ttlCursorRequest.result;
          if (!cursor) {
            pruneOverflow();
            return;
          }
          store.delete(cursor.primaryKey);
          cursor.continue();
        };
      }
    },
    { logLevel: "warn", actionLabel: `Pruning \`${storeName}\`` }
  );
};

/** 清空指定缓存表 */
export const clearCacheTables = async (
  storeNames: readonly CacheTableKey[]
): Promise<boolean> => {
  storeNames.forEach((storeName) => clearPendingAccessUpdates(storeName));
  const results = await Promise.all(
    storeNames.map((storeName) =>
      runTransaction(storeName, (store) => {
        store.clear();
      })
    )
  );
  return results.every(Boolean);
};

/** 统计指定缓存表的条目数 */
export const countCacheTable = async (
  storeNames: readonly CacheTableKey[]
): Promise<Record<string, number>> => {
  const counts = await Promise.all(
    storeNames.map((storeName) =>
      runRequest<number>(storeName, "readonly", (store) => store.count())
    )
  );
  return Object.fromEntries(
    storeNames.map((storeName, index) => [storeName, counts[index] ?? 0])
  );
};
