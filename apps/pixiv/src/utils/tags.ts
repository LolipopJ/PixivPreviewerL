import { createReadThroughCache } from "@previewer/core/infra/cache";

import { getSettings, subscribeSettings } from "../adapters/settings";
import type { TagDetails } from "../services/tags";
import { iLog } from "./logger";

export const LOCAL_TAGS_KEY = "PIXIV_PREVIEWER_L_LOCAL_TAGS";
export const LOCAL_TAG_TRANSLATIONS_KEY = "PIXIV_PREVIEWER_L_TAG_TRANSLATIONS";

export interface LocalTag {
  /** 搜索关键字 TAG */
  tag: string;
  /** 显示标签 TAG_LABEL，留空使用原始标签 */
  label: string;
  visits: number;
  /** 上次访问标签页时的插画漫画作品总数 */
  lastTotal?: number;
  metadata?: {
    details: TagDetails;
    cachedAt: number;
  };
}

interface LocalTagState {
  tags: LocalTag[];
  autoSort: boolean;
}

interface TagTranslationEntry {
  /** 空字符串表示该标签没有中文翻译 */
  translation: string;
  cachedAt: number;
}

interface TagTranslationState {
  translations: Record<string, TagTranslationEntry>;
}

const emptyLocalTagState = (): LocalTagState => ({ tags: [], autoSort: false });
const emptyTagTranslationState = (): TagTranslationState => ({
  translations: {},
});

type LocalTagEdit = (state: LocalTagState) => boolean;
type TagTranslationEdit = (state: TagTranslationState) => boolean;
const pendingEdits: LocalTagEdit[] = [];
const pendingTranslationEdits: TagTranslationEdit[] = [];

const readLocalTagState = (): LocalTagState =>
  GM_getValues({ [LOCAL_TAGS_KEY]: emptyLocalTagState() })[LOCAL_TAGS_KEY];

const readTagTranslationState = (): TagTranslationState => {
  const raw = GM_getValues({
    [LOCAL_TAG_TRANSLATIONS_KEY]: emptyTagTranslationState(),
  })[LOCAL_TAG_TRANSLATIONS_KEY] as Partial<TagTranslationState> | undefined;
  return {
    translations:
      raw?.translations && typeof raw.translations === "object"
        ? { ...raw.translations }
        : {},
  };
};

// 缓存供界面即时读取的状态，远端更新后重新应用尚未提交的本地操作。
const localTagState = createReadThroughCache(() => {
  const state = readLocalTagState();
  for (const edit of pendingEdits) edit(state);
  return state;
});

let tagTranslationGmSubscribed = false;
const ensureTagTranslationGmListener = () => {
  if (tagTranslationGmSubscribed) return;
  tagTranslationGmSubscribed = true;
  if (typeof GM_addValueChangeListener === "function") {
    GM_addValueChangeListener(
      LOCAL_TAG_TRANSLATIONS_KEY,
      (_key, _oldValue, _newValue, remote) => {
        if (remote) tagTranslationState.invalidate();
      }
    );
  }
};

const tagTranslationState = createReadThroughCache<TagTranslationState>(() => {
  ensureTagTranslationGmListener();
  const state = readTagTranslationState();
  for (const edit of pendingTranslationEdits) edit(state);
  return state;
});

let persistTimer: ReturnType<typeof setTimeout> | null = null;
let translationPersistTimer: ReturnType<typeof setTimeout> | null = null;
let persistSettingsSubscribed = false;
let pagehideFlushRegistered = false;

const ensurePagehideFlushListener = () => {
  if (pagehideFlushRegistered || typeof window === "undefined") return;
  pagehideFlushRegistered = true;
  window.addEventListener("pagehide", () => {
    void flushLocalTagState();
    void flushTagTranslationState();
  });
};

const ensurePersistSettingsListener = () => {
  if (persistSettingsSubscribed) return;
  persistSettingsSubscribed = true;
  subscribeSettings((next, prev) => {
    if (next.localTagPersistDelayMs === prev.localTagPersistDelayMs) return;
    if (persistTimer !== null) {
      if (next.localTagPersistDelayMs === 0) {
        void flushLocalTagState();
      } else {
        clearTimeout(persistTimer);
        persistTimer = null;
        schedulePersist();
      }
    }
    if (translationPersistTimer !== null) {
      if (next.localTagPersistDelayMs === 0) {
        void flushTagTranslationState();
      } else {
        clearTimeout(translationPersistTimer);
        translationPersistTimer = null;
        scheduleTranslationPersist();
      }
    }
  });
};

/** 延迟批量落盘，合并同一轮操作中的多次写入 */
const schedulePersist = () => {
  ensurePersistSettingsListener();
  ensurePagehideFlushListener();
  if (persistTimer !== null) return;
  persistTimer = setTimeout(
    flushLocalTagState,
    getSettings().localTagPersistDelayMs
  );
};

/** 延迟批量落盘标签翻译，避免批量翻译时反复全量序列化写回 GM 存储 */
const scheduleTranslationPersist = () => {
  ensurePersistSettingsListener();
  ensurePagehideFlushListener();
  if (translationPersistTimer !== null) return;
  translationPersistTimer = setTimeout(
    flushTagTranslationState,
    getSettings().localTagPersistDelayMs
  );
};

/** 在浏览器锁内把待提交操作应用到最新的存储状态。 */
export const flushLocalTagState = async () => {
  if (persistTimer !== null) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (!pendingEdits.length) return true;
  try {
    await navigator.locks.request(LOCAL_TAGS_KEY, async () => {
      if (!pendingEdits.length) return;
      const state = readLocalTagState();
      let changed = false;
      for (const edit of pendingEdits) {
        if (edit(state)) changed = true;
      }
      if (changed) GM_setValues({ [LOCAL_TAGS_KEY]: state });
      pendingEdits.length = 0;
      localTagState.invalidate();
    });
    return true;
  } catch (error) {
    iLog.e("Failed to save local tags:", error);
    return false;
  }
};

/** 在浏览器锁内把待提交的标签翻译写入应用到最新的存储状态。 */
export const flushTagTranslationState = async () => {
  ensureTagTranslationGmListener();
  if (translationPersistTimer !== null) {
    clearTimeout(translationPersistTimer);
    translationPersistTimer = null;
  }
  if (!pendingTranslationEdits.length) return;
  try {
    await navigator.locks.request(LOCAL_TAG_TRANSLATIONS_KEY, () => {
      if (!pendingTranslationEdits.length) return;
      const state = readTagTranslationState();
      let changed = false;
      for (const edit of pendingTranslationEdits) {
        if (edit(state)) changed = true;
      }
      if (changed) GM_setValues({ [LOCAL_TAG_TRANSLATIONS_KEY]: state });
      pendingTranslationEdits.length = 0;
      tagTranslationState.invalidate();
    });
  } catch (error) {
    iLog.e("Failed to update tag translation cache:", error);
  }
};

export const invalidateLocalTagState = () => localTagState.invalidate();

const editLocalTags = (edit: LocalTagEdit) => {
  if (!edit(getLocalTagState())) return;
  pendingEdits.push(edit);
  schedulePersist();
};

const editLocalTag = (tag: string, edit: (item: LocalTag) => boolean) => {
  editLocalTags(({ tags }) => {
    const item = tags.find((entry) => entry.tag === tag);
    return item ? edit(item) : false;
  });
};

export const getLocalTagState = (): LocalTagState => localTagState.get();

export const getLocalTag = (tag: string) =>
  getLocalTagState().tags.find((item) => item.tag === tag);

export const hasLocalTag = (tag: string) =>
  getLocalTagState().tags.some((item) => item.tag === tag);

export const recordLocalTagTotal = (tag: string, total: number) => {
  if (!Number.isFinite(total) || total < 0) return;
  editLocalTag(tag, (item) => {
    if (item.lastTotal === total) return false;
    item.lastTotal = total;
    return true;
  });
};

export const getCachedLocalTagDetails = (tag: string) => {
  const metadata = getLocalTag(tag)?.metadata;
  if (!metadata) return;
  const age = Date.now() - metadata.cachedAt;
  if (age >= 0 && age < getSettings().localTagMetadataCacheTtlMs)
    return metadata.details;
  editLocalTag(tag, (item) => {
    if (item.metadata?.cachedAt !== metadata.cachedAt) return false;
    delete item.metadata;
    return true;
  });
};

export const cacheLocalTagDetails = (tag: string, details: TagDetails) => {
  const metadata = { details, cachedAt: Date.now() };
  editLocalTag(tag, (item) => {
    if (item.metadata && item.metadata.cachedAt > metadata.cachedAt)
      return false;
    item.metadata = metadata;
    return true;
  });
};

/** 清理所有本地标签中已过期的详情缓存 */
export const pruneLocalTagMetadataCache = async () => {
  const ttl = getSettings().localTagMetadataCacheTtlMs;
  const now = Date.now();
  editLocalTags(({ tags }) => {
    let changed = false;
    for (const item of tags) {
      if (!item.metadata) continue;
      const age = now - item.metadata.cachedAt;
      if (age < 0 || age >= ttl) {
        delete item.metadata;
        changed = true;
      }
    }
    return changed;
  });
  await flushLocalTagState();
};

export const getSortedLocalTags = () => {
  const { tags, autoSort } = getLocalTagState();
  return autoSort ? tags.slice().sort((a, b) => b.visits - a.visits) : tags;
};

export const addLocalTag = (tag: string, label: string) => {
  editLocalTags(({ tags }) => {
    if (tags.some((item) => item.tag === tag)) return false;
    tags.push({ tag, label: label.trim(), visits: 0 });
    return true;
  });
};

export const removeLocalTag = (tag: string) => {
  editLocalTags(({ tags }) => {
    const index = tags.findIndex((item) => item.tag === tag);
    if (index < 0) return false;
    tags.splice(index, 1);
    return true;
  });
};

export const renameLocalTag = (tag: string, label: string) => {
  const trimmed = label.trim();
  editLocalTag(tag, (item) => {
    if (item.label === trimmed) return false;
    item.label = trimmed;
    return true;
  });
};

export const moveLocalTag = (tag: string, target: number) => {
  const targetTag = getLocalTagState().tags[target]?.tag;
  if (targetTag === undefined || targetTag === tag) return;
  editLocalTags(({ tags, autoSort }) => {
    if (autoSort) return false;
    const from = tags.findIndex((item) => item.tag === tag);
    const to = tags.findIndex((item) => item.tag === targetTag);
    if (from < 0 || to < 0) return false;
    const [item] = tags.splice(from, 1);
    tags.splice(to, 0, item);
    return true;
  });
};

export const setLocalTagAutoSort = (autoSort: boolean) => {
  editLocalTags((state) => {
    if (state.autoSort === autoSort) return false;
    state.autoSort = autoSort;
    return true;
  });
};

export const recordLocalTagVisit = (tag: string) => {
  editLocalTag(tag, (item) => {
    item.visits++;
    return true;
  });
};

/** 读取标签中文翻译缓存 */
export const getCachedTagTranslation = (tag: string): string | undefined => {
  ensureTagTranslationGmListener();
  const entry = tagTranslationState.get().translations[tag];
  if (!entry) return undefined;
  if (Date.now() - entry.cachedAt > getSettings().tagTranslationCacheTtlMs) {
    delete tagTranslationState.peek().translations[tag];
    return undefined;
  }
  return entry.translation;
};

/** 统计当前标签翻译缓存条目数（含尚未落盘的内存写入） */
export const getTagTranslationCount = () => {
  ensureTagTranslationGmListener();
  return Object.keys(tagTranslationState.get().translations).length;
};

const evictOverflowTagTranslations = (
  state: TagTranslationState,
  maxEntries: number
): boolean => {
  const entries = Object.entries(state.translations);
  if (entries.length <= maxEntries) return false;
  const keepCount = Math.floor(maxEntries / 2);
  const kept = entries
    .sort((a, b) => b[1].cachedAt - a[1].cachedAt)
    .slice(0, keepCount);
  state.translations = Object.fromEntries(kept);
  return true;
};

/** 缓存标签中文翻译；先更新内存态并防抖批量落盘，条目数超限时按容量一半向下取整淘汰最旧条目 */
export const cacheTagTranslation = (tag: string, translation: string) => {
  ensureTagTranslationGmListener();
  const cachedAt = Date.now();
  const maxEntries = getSettings().tagTranslationCacheMaxEntries;
  const edit: TagTranslationEdit = (state) => {
    state.translations[tag] = { translation, cachedAt };
    evictOverflowTagTranslations(state, maxEntries);
    return true;
  };
  edit(tagTranslationState.get());
  pendingTranslationEdits.push(edit);
  scheduleTranslationPersist();
};

/** 按当前有效期与容量清理已保存的标签翻译缓存 */
export const pruneTagTranslationCache = async () => {
  await flushTagTranslationState();
  const { tagTranslationCacheTtlMs, tagTranslationCacheMaxEntries } =
    getSettings();
  const now = Date.now();
  try {
    await navigator.locks.request(LOCAL_TAG_TRANSLATIONS_KEY, () => {
      const state = readTagTranslationState();
      let changed = false;

      for (const [tag, entry] of Object.entries(state.translations)) {
        if (now - entry.cachedAt > tagTranslationCacheTtlMs) {
          delete state.translations[tag];
          changed = true;
        }
      }

      if (evictOverflowTagTranslations(state, tagTranslationCacheMaxEntries)) {
        changed = true;
      }

      if (changed) GM_setValues({ [LOCAL_TAG_TRANSLATIONS_KEY]: state });
      tagTranslationState.invalidate();
    });
  } catch (error) {
    iLog.e("Failed to prune tag translation cache:", error);
  }
};

export const getTagFromPath = (pathname: string): string | null => {
  const match = pathname.match(/^\/(?:en\/)?tags\/([^/]+)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
};

/** 供“清除缓存”使用：清除本地标签附带的详情缓存与全部标签翻译缓存（保留用户保存的本地标签列表） */
export const clearLocalTagCaches = async () => {
  ensureTagTranslationGmListener();
  if (translationPersistTimer !== null) {
    clearTimeout(translationPersistTimer);
    translationPersistTimer = null;
  }
  pendingTranslationEdits.length = 0;
  editLocalTags(({ tags }) => {
    let changed = false;
    for (const item of tags) {
      if (item.metadata) {
        delete item.metadata;
        changed = true;
      }
    }
    return changed;
  });
  const [metadataCleared, translationsCleared] = await Promise.all([
    flushLocalTagState(),
    navigator.locks
      .request(LOCAL_TAG_TRANSLATIONS_KEY, async () => {
        GM_deleteValues([LOCAL_TAG_TRANSLATIONS_KEY]);
        return true;
      })
      .catch((error) => {
        iLog.e("Failed to clear tag translation cache:", error);
        return false;
      }),
  ]);
  localTagState.invalidate();
  tagTranslationState.invalidate();
  return metadataCleared && translationsCleared;
};
