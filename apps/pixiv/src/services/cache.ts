import { getSettings } from "../adapters/settings";
import {
  CACHE_TABLE_KEYS,
  clearCacheTables,
  clearPendingAccessUpdates,
  countCacheTable,
  discardPendingIllustrationDetailsCache,
  getDatabase,
  getUgoiraFrameCacheStats,
  ILLUST_PAGES_CACHE_TABLE_KEY,
  ILLUSTRATION_DETAILS_CACHE_TABLE_KEY,
  pruneIllustrationCaches,
  pruneUgoiraFrameCache,
  UGOIRA_FRAMES_CACHE_TABLE_KEY,
} from "../databases";
import { iLog } from "../utils/logger";
import {
  clearLocalTagCaches,
  getTagTranslationCount,
  pruneLocalTagMetadataCache,
  pruneTagTranslationCache,
} from "../utils/tags";
import {
  clearNewIllustrationsCache,
  clearUserIllustrationsCache,
} from "./illustration";

export interface CacheUsage {
  /** 作品详情缓存条目数 */
  illustrationDetails: number;
  /** 作品分页缓存条目数 */
  illustPages: number;
  /** 动图帧缓存条目数 */
  ugoiraFrames: number;
  /** 动图帧缓存占用的字节数 */
  ugoiraBytes: number;
  /** 标签翻译缓存条目数 */
  tagTranslations: number;
}

let hasPruned = false;
let activePrunePromise: Promise<void> | null = null;
let rerunPruneRequested = false;

/** 页面解析期间不抢占主线程，空闲时再执行重型清理 */
const whenIdle = (task: () => void) => {
  requestIdleCallback(task, {
    timeout: getSettings().cacheCleanupIdleTimeoutMs,
  });
};

const runCachePrune = (): Promise<void> => {
  if (activePrunePromise) {
    rerunPruneRequested = true;
    return activePrunePromise;
  }

  activePrunePromise = (async () => {
    try {
      do {
        rerunPruneRequested = false;
        await new Promise<void>((resolve) => whenIdle(resolve));
        try {
          await Promise.all([
            pruneLocalTagMetadataCache(),
            pruneTagTranslationCache(),
            pruneIllustrationCaches(),
            pruneUgoiraFrameCache(),
          ]);
        } catch (error) {
          // 各清理函数内部已把失败降级为日志，此处仅防御未来改动抛出的异常
          iLog.w("Failed to prune caches:", error);
        }
      } while (rerunPruneRequested);
    } finally {
      activePrunePromise = null;
    }
  })();

  return activePrunePromise;
};

/**
 * 提前建立 IndexedDB 连接。
 * 连接需在首次读写缓存时才建立，提前打开可让悬浮预览直接命中缓存，
 * 不必等页面渲染完成后才开始握手。
 */
export const warmUpCacheDatabase = () => {
  void getDatabase();
};

/**
 * 启动后清理一次过期缓存。
 * 清理过程中的失败都在数据库层降级为日志，不会抛出；
 * 本流程在页面生命周期内只执行一次。
 */
export const pruneCachesOnStartup = async () => {
  if (hasPruned) return;
  hasPruned = true;
  await runCachePrune();
};

/**
 * 在配置缩小缓存上限或有效期后安排一次持久化缓存清理，不受启动单次标记阻止。
 */
export const scheduleCachePrune = () => runCachePrune();

export const getCacheUsage = async (): Promise<CacheUsage> => {
  const [counts, ugoira] = await Promise.all([
    countCacheTable(CACHE_TABLE_KEYS),
    getUgoiraFrameCacheStats(),
  ]);

  return {
    illustrationDetails: counts[ILLUSTRATION_DETAILS_CACHE_TABLE_KEY] ?? 0,
    illustPages: counts[ILLUST_PAGES_CACHE_TABLE_KEY] ?? 0,
    ugoiraFrames: counts[UGOIRA_FRAMES_CACHE_TABLE_KEY] ?? 0,
    ugoiraBytes: ugoira.bytes,
    tagTranslations: getTagTranslationCount(),
  };
};

/** 清空全部本地缓存（IndexedDB、会话存储、标签元数据与翻译） */
export const clearAllLocalCaches = async (): Promise<boolean> => {
  discardPendingIllustrationDetailsCache();
  clearPendingAccessUpdates();
  let sessionCleared = true;
  try {
    clearUserIllustrationsCache();
    clearNewIllustrationsCache();
  } catch (error) {
    sessionCleared = false;
    iLog.e("Failed to clear session storage:", error);
  }
  const [tagsCleared, tablesCleared] = await Promise.all([
    clearLocalTagCaches(),
    clearCacheTables(CACHE_TABLE_KEYS),
  ]);
  if (!tablesCleared) iLog.w("Failed to clear some IndexedDB caches.");
  return sessionCleared && tagsCleared && tablesCleared;
};
