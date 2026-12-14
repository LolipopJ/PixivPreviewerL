import assert from "node:assert/strict";

import * as gifenc from "@bbrc-studios/gifenc";
import * as fflate from "fflate";

type GmChangeListener = (
  key: string,
  oldValue: unknown,
  newValue: unknown,
  remote: boolean
) => void;

const gmStore = new Map<string, unknown>();
const gmListeners = new Map<string, GmChangeListener[]>();
let throwOnSettingsWrite = false;

function notifyGm(
  key: string,
  oldValue: unknown,
  newValue: unknown,
  remote: boolean
) {
  for (const cb of gmListeners.get(key) ?? []) {
    cb(key, structuredClone(oldValue), structuredClone(newValue), remote);
  }
}

const g = globalThis as Record<string, unknown>;
g.GM_info = { downloadMode: "browser" };
g.GM_getValues = (keysOrDefaults: string[] | Record<string, unknown>) => {
  const result: Record<string, unknown> = {};
  if (Array.isArray(keysOrDefaults)) {
    for (const key of keysOrDefaults) {
      if (gmStore.has(key)) result[key] = structuredClone(gmStore.get(key));
    }
    return result;
  }
  for (const [key, fallback] of Object.entries(keysOrDefaults)) {
    result[key] = gmStore.has(key)
      ? structuredClone(gmStore.get(key))
      : fallback;
  }
  return result;
};
g.GM_setValues = (values: Record<string, unknown>) => {
  if (throwOnSettingsWrite) {
    throw new Error("Simulated GM_setValues failure");
  }
  const entries = Object.entries(values);
  const previous = entries.map(([key]) => gmStore.get(key));
  for (const [key, value] of entries) gmStore.set(key, structuredClone(value));
  entries.forEach(([key, value], index) => {
    notifyGm(key, previous[index], value, false);
  });
};
g.GM_listValues = () => Array.from(gmStore.keys());
g.GM_deleteValues = (keys: string[]) => {
  for (const key of keys) gmStore.delete(key);
};
g.GM_addValueChangeListener = (key: string, cb: GmChangeListener) => {
  const list = gmListeners.get(key) ?? [];
  list.push(cb);
  gmListeners.set(key, list);
  return list.length;
};

let lockChain = Promise.resolve();
const heldLocks = new Set<string>();
Object.defineProperty(globalThis, "navigator", {
  value: {
    locks: {
      async query() {
        return { held: [...heldLocks].map((name) => ({ name })) };
      },
      request(
        name: string,
        optionsOrCallback: unknown,
        maybeCallback?: unknown
      ) {
        const callback = (
          typeof optionsOrCallback === "function"
            ? optionsOrCallback
            : maybeCallback
        ) as (lock: object) => unknown;
        const next = lockChain.then(async () => {
          heldLocks.add(name);
          try {
            return await callback({});
          } finally {
            heldLocks.delete(name);
          }
        });
        lockChain = next.then(
          () => undefined,
          () => undefined
        );
        return next;
      },
    },
  },
  configurable: true,
});

g.window = {
  GM: {
    xmlHttpRequest: async () => ({
      status: 200,
      response: { error: false, body: {} },
    }),
  },
  addEventListener: () => {},
};
const fallbackDownloads: string[] = [];
g.document = {
  documentElement: { lang: "zh-CN" },
  addEventListener: () => {},
  visibilityState: "visible",
  createElement: () => {
    const el = {
      href: "",
      download: "",
      hidden: false,
      click() {
        fallbackDownloads.push(el.download);
      },
      remove() {},
    };
    return el;
  },
  body: { append: () => {} },
};
g.requestIdleCallback = (cb: () => void) => setTimeout(cb, 0);
const sessionMap = new Map<string, string>();
g.sessionStorage = {
  get length() {
    return sessionMap.size;
  },
  key(index: number) {
    return Array.from(sessionMap.keys())[index] ?? null;
  },
  getItem(key: string) {
    return sessionMap.get(key) ?? null;
  },
  setItem(key: string, value: string) {
    sessionMap.set(key, String(value));
  },
  removeItem(key: string) {
    sessionMap.delete(key);
  },
  clear() {
    sessionMap.clear();
  },
};

let fetchCallCount = 0;
let resolvePendingFetch: ((value: unknown) => void) | null = null;
class FakeXMLHttpRequest {
  status = 200;
  responseType = "json";
  responseURL = "https://www.pixiv.net/ajax/search/top/xhr-tag";
  response: unknown = null;
  responseText = "";
  private listeners = new Map<string, (() => void)[]>();
  getResponseHeader(name: string) {
    return name.toLowerCase() === "content-type" ? "application/json" : null;
  }
  open() {}
  send() {}
  addEventListener(type: string, cb: () => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(cb);
    this.listeners.set(type, list);
  }
  emitLoad() {
    for (const cb of this.listeners.get("load") ?? []) cb();
  }
}

g.unsafeWindow = {
  fetch: (url: string) => {
    fetchCallCount += 1;
    if (String(url).includes("pending-tag")) {
      return new Promise((resolve) => {
        resolvePendingFetch = resolve;
      });
    }
    return Promise.resolve({
      ok: true,
      url,
      headers: new Headers({ "content-type": "application/json" }),
      clone() {
        return {
          json: async () => ({
            error: false,
            body: { illustManga: { total: 777 } },
          }),
        };
      },
    });
  },
  XMLHttpRequest: FakeXMLHttpRequest,
};
g.location = {
  origin: "https://www.pixiv.net",
  href: "https://www.pixiv.net/tags/miku/artworks",
  pathname: "/tags/miku/artworks",
};

const { getDecodedCacheCapacity } = await import("@previewer/core/preview");
const { default: debounce } = await import("@previewer/core/infra/debounce");
const {
  createPixivDownloadManager,
  pixivRecordImages,
  resolvePixivRecordLink,
} = await import("../src/adapters/downloads");
const { pixivI18n } = await import("../src/adapters/i18n");
const {
  createPixivSettingsStore,
  getSettings,
  getSettingsStore,
  getStoredVersion,
  pixivSettingsSchema,
  setStoredVersion,
  subscribeSettings,
} = await import("../src/adapters/settings");
const { g_defaultSettings } = await import("../src/constants");
const { AiType, IllustSortOrder, IllustType } = await import("../src/enums");
const {
  interceptTagSearchRequests,
  resetLocalTagVisitTrackingOnPath,
  syncLocalTagVisitForPath,
} = await import("../src/features/local-tags");
const { filterListIllustrations } = await import("../src/features/sort");
const { buildApng } = await import("../src/features/apng");
const { default: Texts, setLocale } = await import("../src/i18n");
const {
  clearKnownBookmark,
  getBookmarkVersion,
  getIllustrationCacheKey,
  reconcileBookmark,
  subscribeBookmark,
  syncNativeBookmark,
  toggleBookmark,
} = await import("../src/services/bookmark");
const { requestWithRetry } = await import("../src/services/request");
const {
  clearNewIllustrationsCache,
  getIllustrationDetailsWithCache,
  invalidateIllustrationDetailsCache,
} = await import("../src/services/illustration");
const {
  addLocalTag,
  cacheLocalTagDetails,
  cacheTagTranslation,
  clearLocalTagCaches,
  flushLocalTagState,
  flushTagTranslationState,
  getCachedLocalTagDetails,
  getCachedTagTranslation,
  getLocalTag,
  invalidateLocalTagState,
  LOCAL_TAG_TRANSLATIONS_KEY,
  LOCAL_TAGS_KEY,
  pruneLocalTagMetadataCache,
} = await import("../src/utils/tags");

const saveSettings = async (edits: Record<string, unknown>) => {
  const draft = getSettingsStore().draft();
  for (const [key, value] of Object.entries(edits)) {
    draft.set(key, value);
  }
  return draft.save();
};

// --- 1. 52-field Pixiv schema & independent internal version ---
assert.equal(pixivSettingsSchema.fields.length, 58);
assert.equal(Object.hasOwn(pixivSettingsSchema.defaults, "version"), false);
assert.equal(
  Object.hasOwn(pixivSettingsSchema.defaults, "downloadHeartbeatMs"),
  false
);
assert.equal(
  Object.hasOwn(pixivSettingsSchema.defaults, "downloadOwnerTimeoutMs"),
  false
);
assert.equal(
  Object.hasOwn(pixivSettingsSchema.defaults, "toolbarProbeIntervalMs"),
  false
);
assert.equal(
  Object.hasOwn(pixivSettingsSchema.defaults, "toolbarProbeMaxAttempts"),
  false
);
assert.equal(pixivSettingsSchema.defaults.showFavoriteCount, true);
assert.equal(pixivSettingsSchema.defaults.autoFavoriteOnDownload, false);
assert.equal(pixivSettingsSchema.defaults.longImageAspectRatio, 4);
assert.equal(pixivSettingsSchema.defaults.separateSensitiveDownloads, false);
assert.equal(pixivSettingsSchema.defaults.sensitiveDownloadDirectory, "");
assert.equal(pixivSettingsSchema.defaults.extremeDownloadDirectory, "");
assert.deepEqual(pixivSettingsSchema.defaults.favoriteColorTiers, {
  tiers: [
    { max: 1000, color: "#475569" },
    { max: 5000, color: "#15803d" },
    { max: 10000, color: "#1d4ed8" },
    { max: 50000, color: "#dc2626" },
  ],
  overflowColor: "#9f1239",
});
assert.equal(pixivSettingsSchema.defaults.ugoiraDownloadFormat, "gif");
const formatField = pixivSettingsSchema.fields.find(
  (field) => field.key === "ugoiraDownloadFormat"
);
assert.equal(formatField?.kind, "select");
assert.deepEqual(
  formatField?.kind === "select"
    ? formatField.options.map((option) => option.value)
    : [],
  ["gif", "apng"]
);
assert.equal(pixivSettingsSchema.defaults.downloadStallTimeoutMs, 30_000);
assert.equal(
  pixivSettingsSchema.defaults.newIllustrationNoCacheMs,
  12 * 60 * 60 * 1000
);
assert.equal(IllustSortOrder.BY_BOOKMARK_COUNT, "bookmark");
assert.equal(IllustSortOrder.BY_DATE, "date");
assert.deepEqual(
  Object.keys(g_defaultSettings),
  pixivSettingsSchema.fields.map((f) => f.key)
);

assert.equal(getStoredVersion(), undefined);
setStoredVersion("1.10.2");
assert.equal(getStoredVersion(), "1.10.2");
const versionDraft = getSettingsStore().draft();
versionDraft.restoreAll();
assert.equal((await versionDraft.save()).ok, true);
assert.equal(getStoredVersion(), "1.10.2");
assert.equal(
  Object.hasOwn(
    gmStore.get("pixiv-previewer-l.setting.version") ?? {},
    "value"
  ),
  false
);

// --- 2. Validation boundaries, unlimited parsing, cross-validation & draft merge ---
const zeroDraft = getSettingsStore().draft();
zeroDraft.set("hoverDelay", "0");
zeroDraft.set("overlayDelay", "0");
zeroDraft.set("downloadNoticeMs", "0");
zeroDraft.set("favFilter", "0");
assert.equal((await zeroDraft.save()).ok, true);
assert.equal(getSettings().hoverDelay, 0);
assert.equal(getSettings().overlayDelay, 0);
assert.equal(getSettings().downloadNoticeMs, 0);
assert.equal(getSettings().favFilter, 0);

const holdZeroDraft = getSettingsStore().draft();
holdZeroDraft.set("holdDelay", "0");
const holdZeroRes = await holdZeroDraft.save();
assert.equal(holdZeroRes.ok, false);
if (!holdZeroRes.ok) assert.equal(holdZeroRes.errors.holdDelay, "errPositive");
assert.equal(getSettings().holdDelay, 300);

const stallDraft = getSettingsStore().draft();
stallDraft.set("downloadProgressPersistMs", "31");
stallDraft.set("downloadStallTimeoutMs", "30");
const stallRes = await stallDraft.save();
assert.equal(stallRes.ok, false);
if (!stallRes.ok) {
  assert.equal(
    stallRes.errors.downloadProgressPersistMs,
    "settings_err_progressExceedsStallTimeout"
  );
}

const tierOrderDraft = getSettingsStore().draft();
tierOrderDraft.set("favoriteColorTiers", {
  tiers: [
    { max: "500", color: "#475569" },
    { max: "500", color: "#15803d" },
  ],
  overflowColor: "#9f1239",
});
const tierOrderRes = await tierOrderDraft.save();
assert.equal(tierOrderRes.ok, false);
if (!tierOrderRes.ok) {
  assert.equal(tierOrderRes.errors.favoriteColorTiers, "errThresholdOrder");
}

const customTierDraft = getSettingsStore().draft();
customTierDraft.set("favoriteColorTiers", {
  tiers: [
    { max: "100", color: "#112233" },
    { max: "500", color: "#445566" },
  ],
  overflowColor: "#778899",
});
assert.equal((await customTierDraft.save()).ok, true);
assert.deepEqual(getSettings().favoriteColorTiers, {
  tiers: [
    { max: 100, color: "#112233" },
    { max: 500, color: "#445566" },
  ],
  overflowColor: "#778899",
});

const unlimitedDraft = getSettingsStore().draft();
unlimitedDraft.set("requestRetryIntervalMs", "0.5");
assert.equal((await unlimitedDraft.save()).ok, false);
unlimitedDraft.set("requestRetryIntervalMs", "1");
unlimitedDraft.set("requestMaxAttempts", "0");
assert.equal((await unlimitedDraft.save()).ok, false);
unlimitedDraft.set("requestMaxAttempts", "不限");
unlimitedDraft.set("ugoiraChunkBytes", "65536");
unlimitedDraft.set("ugoiraTrailerBytes", "22");
assert.equal((await unlimitedDraft.save()).ok, true);
assert.equal(getSettings().requestMaxAttempts, null);
assert.equal(getSettings().ugoiraChunkBytes, 65536);
assert.equal(getSettings().ugoiraTrailerBytes, 22);

// Storage write error leaves active settings and draft intact
const errorDraft = getSettingsStore().draft();
errorDraft.set("favFilter", "123");
throwOnSettingsWrite = true;
await assert.rejects(() => errorDraft.save());
throwOnSettingsWrite = false;
assert.equal(errorDraft.get("favFilter"), "123");
assert.equal(getSettings().favFilter, 0);

// Cross-tab draft merge & source tracking ("local" vs "remote")
const sources: string[] = [];
const unsubSource = subscribeSettings((_next, _prev, source) => {
  sources.push(source);
});
const tabA = createPixivSettingsStore();
const tabB = createPixivSettingsStore();
const draftA = tabA.draft();
const draftB = tabB.draft();
draftA.set("hoverDelay", "150");
draftB.set("favFilter", "888");
assert.equal((await draftB.save()).ok, true);
const changedKey = "pixiv-previewer-l.settings.changed";
notifyGm(changedKey, undefined, gmStore.get(changedKey), true);
assert.equal(tabA.value.favFilter, 888);
assert.equal(draftA.get("hoverDelay"), "150");
assert.equal(draftA.dirty("hoverDelay"), true);
assert.equal(draftA.dirty("favFilter"), false);
assert.equal((await draftA.save()).ok, true);
notifyGm(changedKey, undefined, gmStore.get(changedKey), true);
assert.equal(tabB.value.hoverDelay, 150);
assert.equal(tabB.value.favFilter, 888);
assert.equal((await saveSettings({ favFilter: 777 })).ok, true);
assert.deepEqual(sources, ["remote", "remote", "local"]);
unsubSource();

// --- 3. Multi-locale switching (8 locales & Traditional Chinese tags) ---
setLocale("en");
assert.equal(pixivI18n.locale, "en");
assert.equal(Texts.settings_title, "Settings");
assert.equal(pixivI18n.t("download"), "Original");
assert.equal(pixivI18n.t("hideFavorited"), "Hide bookmarked artworks");

setLocale("auto", "zh-Hant-HK");
assert.equal(pixivI18n.locale, "zh-TW");
assert.equal(Texts.settings_save, "儲存");

setLocale("ja");
assert.equal(pixivI18n.locale, "ja");
assert.equal(Texts.download_title, "ダウンロード履歴");

for (const lang of ["ko", "ru", "de", "fr", "zh-CN"] as const) {
  setLocale(lang);
  assert.equal(pixivI18n.locale, lang);
  assert.ok(Texts.settings_title.length > 0);
}
setLocale("zh-CN");

// --- 4. interceptTagSearchRequests via @previewer/core/infra/network-interceptor ---
interceptTagSearchRequests();
interceptTagSearchRequests();

assert.equal((await saveSettings({ enableLocalTags: true })).ok, true);
addLocalTag("miku", "初音");
addLocalTag("pending-tag", "Pending");
addLocalTag("xhr-tag", "XHR");
await flushLocalTagState();

await (g.unsafeWindow as { fetch: (u: string) => Promise<unknown> }).fetch(
  "https://www.pixiv.net/ajax/search/top/miku"
);
await new Promise((r) => setTimeout(r, 15));
assert.equal(getLocalTag("miku")?.lastTotal, 777);

g.location = new URL("https://www.pixiv.net/tags/pending-tag/artworks");
void (g.unsafeWindow as { fetch: (u: string) => Promise<unknown> }).fetch(
  "https://www.pixiv.net/ajax/search/top/pending-tag"
);
assert.equal((await saveSettings({ enableLocalTags: false })).ok, true);
resolvePendingFetch?.({
  ok: true,
  url: "https://www.pixiv.net/ajax/search/top/pending-tag",
  headers: new Headers({ "content-type": "application/json" }),
  clone() {
    return {
      json: async () => ({
        error: false,
        body: { illustManga: { total: 999 } },
      }),
    };
  },
});
await new Promise((r) => setTimeout(r, 15));
assert.equal(getLocalTag("pending-tag")?.lastTotal, undefined);
assert.equal(fetchCallCount, 2);

g.location = new URL("https://www.pixiv.net/tags/xhr-tag/artworks");
const xhr = new FakeXMLHttpRequest();
xhr.response = { error: false, body: { illustManga: { total: 456 } } };
xhr.open();
xhr.send();
assert.equal((await saveSettings({ enableLocalTags: true })).ok, true);
xhr.emitLoad();
await new Promise((r) => setTimeout(r, 15));
assert.equal(getLocalTag("xhr-tag")?.lastTotal, 456);

resetLocalTagVisitTrackingOnPath("/discovery");
assert.equal(syncLocalTagVisitForPath("/tags/miku/artworks"), true);
assert.equal(getLocalTag("miku")?.visits, 1);

// Remote updates refresh the cache while local edits are waiting to be saved
assert.equal((await saveSettings({ localTagPersistDelayMs: 5000 })).ok, true);
addLocalTag("delayed-save-tag", "延迟保存测试");
const previousTags = gmStore.get(LOCAL_TAGS_KEY) as {
  tags: { tag: string }[];
  autoSort: boolean;
};
const remoteTags = {
  ...previousTags,
  tags: [
    ...previousTags.tags,
    { tag: "remote-tag", label: "Remote", visits: 0 },
  ],
};
gmStore.set(LOCAL_TAGS_KEY, remoteTags);
invalidateLocalTagState();
assert.deepEqual(gmStore.get(LOCAL_TAGS_KEY), remoteTags);
assert.equal(getLocalTag("remote-tag")?.label, "Remote");
assert.equal(getLocalTag("delayed-save-tag")?.label, "延迟保存测试");

assert.equal((await saveSettings({ localTagPersistDelayMs: 0 })).ok, true);
await flushLocalTagState();
const persistedTags = gmStore.get(LOCAL_TAGS_KEY) as typeof previousTags;
assert.equal(
  persistedTags.tags.some((t) => t.tag === "remote-tag"),
  true
);
assert.equal(
  persistedTags.tags.some((t) => t.tag === "delayed-save-tag"),
  true
);

// --- 5. Pixiv Downloads Manager (Referer, #page links, R-18 directory fallback, dynamic limits) ---
const requestCalls: { url: string; headers?: Record<string, string> }[] = [];
const downloadCalls: { name: string }[] = [];
g.GM_xmlhttpRequest = (details: {
  url: string;
  headers?: Record<string, string>;
  onprogress?: (e: { loaded: number; total: number }) => void;
  onload?: (e: {
    status: number;
    response: Blob;
    responseHeaders: string;
  }) => void;
}) => {
  requestCalls.push({ url: details.url, headers: details.headers });
  queueMicrotask(() => {
    details.onprogress?.({ loaded: 500, total: 500 });
    details.onload?.({
      status: 200,
      response: new Blob([new Uint8Array(500)], { type: "image/png" }),
      responseHeaders: "",
    });
  });
  return { abort() {} };
};
g.GM_download = (details: {
  name: string;
  onload?: () => void;
  onerror?: () => void;
}) => {
  downloadCalls.push({ name: details.name });
  if (details.name.startsWith("r18-g/")) {
    details.onerror?.();
  } else {
    details.onload?.();
  }
  return { abort() {} };
};

assert.equal(
  resolvePixivRecordLink({
    filename: "12345-hash_p4.png",
    url: "https://i.pximg.net/img-original/12345-hash_p4.png",
  }),
  "https://www.pixiv.net/artworks/12345#5"
);

assert.deepEqual(
  pixivRecordImages({
    url: "https://i.pximg.net/img-original/img/2026/01/02/03/04/05/12345_p2.png",
  }),
  {
    thumbnail:
      "https://i.pximg.net/c/360x360_70/img-master/img/2026/01/02/03/04/05/12345_p2_square1200.jpg",
    preview:
      "https://i.pximg.net/c/540x540_70/img-master/img/2026/01/02/03/04/05/12345_p2_master1200.jpg",
  }
);
assert.deepEqual(
  pixivRecordImages({
    url: "https://www.pixiv.net/artworks/12345",
    thumbnail: "https://i.pximg.net/c/360x360_70/img-master/cover.jpg",
  }),
  {
    thumbnail: "https://i.pximg.net/c/360x360_70/img-master/cover.jpg",
    preview: "https://i.pximg.net/c/360x360_70/img-master/cover.jpg",
  }
);
assert.equal(
  pixivRecordImages({ url: "https://example.com/image.png" }),
  undefined
);

assert.equal(
  (await saveSettings({ completedDownloadsMaxEntries: 1 })).ok,
  true
);
const downloads = createPixivDownloadManager();
const status1 = await downloads.start({
  url: "https://i.pximg.net/img-original/111_p0.png",
  filename: "111_p0.png",
  directory: "r18",
});
const status2 = await downloads.start({
  url: "https://i.pximg.net/img-original/222_p1.png",
  filename: "222_p1.png",
  directory: "r18-g",
});
assert.equal(status1, "completed");
assert.equal(status2, "completed");
assert.equal(requestCalls[0].headers?.Referer, "https://www.pixiv.net/");
assert.deepEqual(
  downloadCalls.map((d) => d.name),
  ["r18/111_p0.png", "r18-g/222_p1.png", "222_p1.png"]
);
assert.deepEqual(fallbackDownloads, []);
assert.equal(
  (await downloads.records()).filter((r) => r.status === "completed").length,
  1
);

g.GM_info = { downloadMode: "native" };
try {
  const nativeStatus = await downloads.start({
    url: "https://i.pximg.net/img-original/333_p0.png",
    filename: "333_p0.png",
    directory: "r18",
  });
  assert.equal(nativeStatus, "sent");
  assert.deepEqual(fallbackDownloads, ["333_p0.png"]);
} finally {
  g.GM_info = { downloadMode: "browser" };
}

// --- 6. Derived preview LRU capacity, tag translation eviction, request retries & debounce ---
assert.equal(getDecodedCacheCapacity(5), 10);
assert.equal(getDecodedCacheCapacity(12), 24);
assert.equal(getDecodedCacheCapacity(0), 2);

assert.equal(
  (await saveSettings({ tagTranslationCacheMaxEntries: 4 })).ok,
  true
);
for (const tag of ["a", "b", "c", "d", "e"]) {
  cacheTagTranslation(tag, `tr-${tag}`);
}
await flushTagTranslationState();
const tagTranslations = gmStore.get(LOCAL_TAG_TRANSLATIONS_KEY) as {
  translations: Record<string, { translation: string; cachedAt: number }>;
};
assert.ok(Object.keys(tagTranslations.translations).length <= 4);

assert.equal(
  (await saveSettings({ tagTranslationCacheMaxEntries: 10 })).ok,
  true
);
cacheTagTranslation("localTag", "本地标签");
assert.equal(getCachedTagTranslation("localTag"), "本地标签");
await flushTagTranslationState();
const currentTr = gmStore.get(
  LOCAL_TAG_TRANSLATIONS_KEY
) as typeof tagTranslations;
const remoteTr = {
  translations: {
    ...currentTr.translations,
    remoteTag: { translation: "远程标签", cachedAt: Date.now() },
  },
};
gmStore.set(LOCAL_TAG_TRANSLATIONS_KEY, remoteTr);
notifyGm(LOCAL_TAG_TRANSLATIONS_KEY, currentTr, remoteTr, true);
assert.equal(getCachedTagTranslation("remoteTag"), "远程标签");

cacheTagTranslation("merge1", "合并一");
cacheTagTranslation("merge2", "合并二");
await flushTagTranslationState();
const mergedTr = gmStore.get(
  LOCAL_TAG_TRANSLATIONS_KEY
) as typeof tagTranslations;
assert.equal(mergedTr.translations.remoteTag?.translation, "远程标签");
assert.equal(mergedTr.translations.merge1?.translation, "合并一");
assert.equal(mergedTr.translations.merge2?.translation, "合并二");

// Local tag metadata is preserved until cleared/pruned, while clearLocalTagCaches keeps saved tags
addLocalTag("metaTag", "元标签");
cacheLocalTagDetails("metaTag", {
  tag: "metaTag",
  abstract: "desc",
  thumbnail: null,
});
await flushLocalTagState();
assert.equal(getCachedLocalTagDetails("metaTag")?.abstract, "desc");
await pruneLocalTagMetadataCache();
assert.equal(getCachedLocalTagDetails("metaTag")?.abstract, "desc");

assert.equal(await clearLocalTagCaches(), true);
assert.equal(getCachedTagTranslation("remoteTag"), undefined);
assert.equal(getLocalTag("metaTag")?.label, "元标签");
assert.equal(getLocalTag("metaTag")?.metadata, undefined);
cacheTagTranslation("afterClear", "清理后");
await flushTagTranslationState();
const afterClearTr = gmStore.get(
  LOCAL_TAG_TRANSLATIONS_KEY
) as typeof tagTranslations;
assert.equal(afterClearTr.translations.remoteTag, undefined);
assert.equal(afterClearTr.translations.afterClear?.translation, "清理后");

const docObj = g.document as { getElementById?: (id: string) => unknown };
const prevGetElementById = docObj.getElementById;
let viewerId = "1001";
docObj.getElementById = (id: string) =>
  id === "__NEXT_DATA__"
    ? {
        textContent: JSON.stringify({
          props: {
            pageProps: {
              isLoggedIn: true,
              gaUserData: { userId: viewerId },
              serverSerializedPreloadedState: JSON.stringify({
                api: { token: "csrf-token" },
              }),
            },
          },
        }),
      }
    : null;

// New artwork (< 12h) is cached in sessionStorage and reused within the same session
let newArtworkFetchCount = 0;
const prevGmXhr = (g.window as { GM: { xmlHttpRequest: unknown } }).GM
  .xmlHttpRequest;
(g.window as { GM: { xmlHttpRequest: unknown } }).GM.xmlHttpRequest =
  async () => {
    newArtworkFetchCount += 1;
    // The mutation completes after the detail request starts but before it returns.
    if (viewerId === "1001") syncNativeBookmark("999001", "bk-new");
    return {
      status: 200,
      response: {
        error: false,
        body: {
          illust_details: {
            id: "999001",
            title: "Fresh Artwork",
            tags: ["original"],
            upload_timestamp: Math.floor(Date.now() / 1000) - 3600,
            bookmark_user_total: 42,
            page_count: "1",
            ai_type: 1,
            type: "0",
          },
        },
      },
    };
  };
try {
  clearNewIllustrationsCache();
  const first = await getIllustrationDetailsWithCache("999001");
  assert.equal(first?.title, "Fresh Artwork");
  assert.equal(first.bookmarkId, "bk-new");
  assert.equal(first.bookmarkUserTotal, 43);
  assert.equal(newArtworkFetchCount, 1);
  // Second call hits sessionStorage without another network request
  const second = await getIllustrationDetailsWithCache("999001");
  assert.equal(second?.title, "Fresh Artwork");
  assert.equal(second.bookmarkId, "bk-new");
  assert.equal(newArtworkFetchCount, 1);
  viewerId = "1002";
  const other = await getIllustrationDetailsWithCache("999001");
  assert.equal(other?.bookmarkId, undefined);
  assert.equal(other?.bookmarkUserTotal, 42);
  assert.equal(newArtworkFetchCount, 2);
  viewerId = "1001";
  assert.equal(
    (await getIllustrationDetailsWithCache("999001"))?.bookmarkId,
    "bk-new"
  );
  // Patching bookmark updates sessionStorage bookmarkId and marks mutable stale
  syncNativeBookmark("999001", "bm-123");
  // Simulate network failure: stale sessionStorage entry still returns patched bookmarkId
  (g.window as { GM: { xmlHttpRequest: unknown } }).GM.xmlHttpRequest =
    async () => ({ status: 500, response: { error: true } });
  const staleFallback = await getIllustrationDetailsWithCache("999001");
  assert.equal(staleFallback?.bookmarkId, "bm-123");
  assert.equal(staleFallback?.title, "Fresh Artwork");
  // Invalidation clears sessionStorage entry
  await invalidateIllustrationDetailsCache("999001");
  const afterInvalidate = await getIllustrationDetailsWithCache("999001");
  assert.equal(afterInvalidate, null);

  // A late response must not restore a removed bookmark in the IndexedDB queue.
  let queuedRequests = 0;
  (g.window as { GM: { xmlHttpRequest: unknown } }).GM.xmlHttpRequest =
    async () => {
      queuedRequests += 1;
      if (viewerId === "1001") syncNativeBookmark("999002", undefined);
      return {
        status: 200,
        response: {
          body: {
            illust_details: {
              id: "999002",
              upload_timestamp: 1,
              bookmark_id: "bk-old",
              bookmark_user_total: 42,
            },
          },
        },
      };
    };
  const removed = await getIllustrationDetailsWithCache("999002");
  assert.equal(removed?.bookmarkUserTotal, 41);
  assert.equal(removed?.bookmarkId, undefined);
  assert.equal(
    (await getIllustrationDetailsWithCache("999002"))?.bookmarkId,
    undefined
  );
  assert.equal(queuedRequests, 1);
  viewerId = "1002";
  assert.equal(
    (await getIllustrationDetailsWithCache("999002"))?.bookmarkId,
    "bk-old"
  );
  assert.equal(queuedRequests, 2);
  const { discardPendingIllustrationDetailsCache } =
    await import("../src/databases");
  discardPendingIllustrationDetailsCache();
  viewerId = "1001";
} finally {
  clearNewIllustrationsCache();
  (g.window as { GM: { xmlHttpRequest: unknown } }).GM.xmlHttpRequest =
    prevGmXhr;
}

assert.equal((await saveSettings({ requestMaxAttempts: 1 })).ok, true);
let xhrAttemptCount = 0;
let onRetryCalled = 0;
const origGmXhr = (g.window as { GM: { xmlHttpRequest: unknown } }).GM
  .xmlHttpRequest;
(g.window as { GM: { xmlHttpRequest: unknown } }).GM.xmlHttpRequest =
  async () => {
    xhrAttemptCount += 1;
    return { status: 500, responseText: "boom", response: { error: true } };
  };
try {
  await assert.rejects(
    requestWithRetry({
      url: "/ajax/test",
      onRetry: () => {
        onRetryCalled += 1;
      },
    })
  );
  assert.equal(xhrAttemptCount, 1);
  assert.equal(onRetryCalled, 0);

  assert.equal((await saveSettings({ requestMaxAttempts: 3 })).ok, true);
  for (const status of [403, 404, 200]) {
    let attempts = 0;
    (g.window as { GM: { xmlHttpRequest: unknown } }).GM.xmlHttpRequest =
      async () => {
        attempts++;
        return { status, response: { error: true } };
      };
    await assert.rejects(
      requestWithRetry({ url: "/ajax/permanent", retryDelay: 1 }),
      { status }
    );
    assert.equal(attempts, 1);
  }
  let transientAttempts = 0;
  let transientRetries = 0;
  const rateLimits: number[] = [];
  (g.window as { GM: { xmlHttpRequest: unknown } }).GM.xmlHttpRequest =
    async () => {
      transientAttempts += 1;
      if (transientAttempts === 1) {
        throw new Error("net::ERR_CONNECTION_RESET");
      }
      if (transientAttempts === 2) return { status: 503 };
      if (transientAttempts === 3) return { status: 429 };
      return { status: 200, responseText: "ok", response: { error: false } };
    };
  const transientRes = await requestWithRetry({
    url: "/ajax/transient",
    maxRetryTimes: 4,
    onRateLimit: (count) => rateLimits.push(count),
    retryDelay: 1,
    onRetry: () => {
      transientRetries += 1;
    },
  });
  assert.equal(transientRes.status, 200);
  assert.equal(transientAttempts, 4);
  assert.equal(transientRetries, 2);
  assert.deepEqual(rateLimits, [3]);

  const abortController = new AbortController();
  let abortedAttempts = 0;
  let abortedCleanup = 0;
  (g.window as { GM: { xmlHttpRequest: unknown } }).GM.xmlHttpRequest = () => {
    abortedAttempts += 1;
    queueMicrotask(() => abortController.abort(new Error("aborted")));
    return Object.assign(new Promise(() => {}), {
      abort() {
        abortedCleanup += 1;
      },
    });
  };
  await assert.rejects(
    requestWithRetry({
      url: "/ajax/abort",
      signal: abortController.signal,
    })
  );
  assert.equal(abortedAttempts, 1);
  assert.equal(abortedCleanup, 1);
} finally {
  (g.window as { GM: { xmlHttpRequest: unknown } }).GM.xmlHttpRequest =
    origGmXhr;
}

// Bookmark reconciliation and list pre-filtering
(g.window as { GM: { xmlHttpRequest: unknown } }).GM.xmlHttpRequest =
  async () => ({
    status: 200,
    response: { error: false, body: { last_bookmark_id: "bm-1" } },
  });
try {
  const versionBeforeToggle = getBookmarkVersion();
  const nextBm = await toggleBookmark("9001", undefined);
  assert.equal(nextBm, "bm-1");

  // Stale fetch started before toggle must not overwrite newer toggle
  const key = getIllustrationCacheKey("9001");
  assert.ok(key);
  assert.equal(reconcileBookmark(key, undefined, versionBeforeToggle), "bm-1");
  const sub1 = new AbortController();
  const seen1: (string | undefined)[] = [];
  subscribeBookmark("9001", (id) => seen1.push(id), sub1.signal);
  assert.deepEqual(seen1, ["bm-1"]);

  // Fresh fetch started after toggle reconciles and clears remembered entry
  reconcileBookmark(key, undefined, getBookmarkVersion());
  assert.deepEqual(seen1, ["bm-1", undefined]);
  sub1.abort();

  const sub2 = new AbortController();
  const seen2: (string | undefined)[] = [];
  subscribeBookmark("9001", (id) => seen2.push(id), sub2.signal);
  assert.deepEqual(seen2, []);
  sub2.abort();

  await toggleBookmark("9002", undefined);
  clearKnownBookmark("9002");
  const sub3 = new AbortController();
  const seen3: (string | undefined)[] = [];
  subscribeBookmark("9002", (id) => seen3.push(id), sub3.signal);
  assert.deepEqual(seen3, []);
  sub3.abort();
} finally {
  (g.window as { GM: { xmlHttpRequest: unknown } }).GM.xmlHttpRequest =
    origGmXhr;
  if (prevGetElementById) {
    docObj.getElementById = prevGetElementById;
  } else {
    delete docObj.getElementById;
  }
}

const makeListItem = (overrides: Record<string, unknown>) =>
  ({
    aiType: AiType.NONE_AI,
    alt: "",
    bookmarkData: null,
    createDate: "",
    description: "",
    height: 100,
    id: "1",
    illustType: IllustType.ILLUST,
    isBookmarkable: true,
    isMasked: false,
    isUnlisted: false,
    pageCount: 1,
    profileImageUrl: "",
    restrict: 0,
    sl: 0,
    tags: [],
    title: "",
    updateDate: "",
    url: "",
    userId: "100",
    userName: "author",
    visibilityScope: 0,
    width: 100,
    xRestrict: 0,
    ...overrides,
  }) as Parameters<typeof filterListIllustrations>[0][number];

const filteredList = filterListIllustrations(
  [
    makeListItem({ id: "deleted", userId: "0" }),
    makeListItem({
      id: "bookmarked",
      bookmarkData: { id: "bm", private: false },
    }),
    makeListItem({ id: "ai", aiType: AiType.AI }),
    makeListItem({ id: "ai-assisted", tags: ["AI-assisted"] }),
    makeListItem({ id: "excluded-tag", tags: ["R-18G"] }),
    makeListItem({ id: "keep", tags: ["miku"] }),
  ],
  {
    hideFavorite: true,
    hideByTag: true,
    hideByTagList: "r-18g, gore",
    aiFilter: true,
    aiAssistedFilter: true,
  }
);
assert.deepEqual(
  filteredList.map((item) => item.id),
  ["keep"]
);

const realSetTimeout = globalThis.setTimeout;
const debounceDelays: number[] = [];
(g as { setTimeout: unknown }).setTimeout = (fn: () => void, ms?: number) => {
  if (ms === 42) debounceDelays.push(ms);
  return realSetTimeout(fn, ms === 42 ? 0 : ms);
};
try {
  let hits = 0;
  const fn = debounce(
    () => {
      hits += 1;
    },
    () => 42
  );
  fn();
  assert.equal(fn.isPending(), true);
  await new Promise((r) => realSetTimeout(r, 10));
  assert.equal(hits, 1);
  assert.deepEqual(debounceDelays, [42]);
} finally {
  (g as { setTimeout: unknown }).setTimeout = realSetTimeout;
}

// --- APNG muxer ---
const pngSignature = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const pngChunk = (type: string, data: Uint8Array) => {
  const chunk = new Uint8Array(12 + data.length);
  chunk[0] = (data.length >>> 24) & 0xff;
  chunk[1] = (data.length >>> 16) & 0xff;
  chunk[2] = (data.length >>> 8) & 0xff;
  chunk[3] = data.length & 0xff;
  chunk.set(new TextEncoder().encode(type), 4);
  chunk.set(data, 8);
  return chunk;
};
const testPng = (
  idat: number[],
  colorType = 6,
  ...extraChunks: Uint8Array[]
) => {
  const ihdr = new Uint8Array(13);
  ihdr[3] = 2;
  ihdr[7] = 2;
  ihdr[8] = 8;
  ihdr[9] = colorType;
  const parts = [
    pngSignature,
    pngChunk("IHDR", ihdr),
    ...extraChunks,
    pngChunk("IDAT", new Uint8Array(idat)),
    pngChunk("IEND", new Uint8Array()),
  ];
  const result = new Uint8Array(
    parts.reduce((total, part) => total + part.length, 0)
  );
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
};
const apngBytes = buildApng([
  { data: testPng([1, 2, 3]), delay: 100 },
  { data: testPng([4, 5]), delay: 40 },
]);
const chunkTypes: string[] = [];
const sequenceNumbers: number[] = [];
let apngOffset = 8;
while (apngOffset + 12 <= apngBytes.length) {
  const length =
    ((apngBytes[apngOffset] << 24) |
      (apngBytes[apngOffset + 1] << 16) |
      (apngBytes[apngOffset + 2] << 8) |
      apngBytes[apngOffset + 3]) >>>
    0;
  const type = String.fromCharCode(
    apngBytes[apngOffset + 4],
    apngBytes[apngOffset + 5],
    apngBytes[apngOffset + 6],
    apngBytes[apngOffset + 7]
  );
  chunkTypes.push(type);
  if (type === "fcTL" || type === "fdAT") {
    const sequenceOffset = apngOffset + 8;
    sequenceNumbers.push(
      ((apngBytes[sequenceOffset] << 24) |
        (apngBytes[sequenceOffset + 1] << 16) |
        (apngBytes[sequenceOffset + 2] << 8) |
        apngBytes[sequenceOffset + 3]) >>>
        0
    );
  }
  apngOffset += 12 + length;
}
assert.deepEqual(chunkTypes, [
  "IHDR",
  "acTL",
  "fcTL",
  "IDAT",
  "fcTL",
  "fdAT",
  "IEND",
]);
assert.deepEqual(sequenceNumbers, [0, 1, 2]);
// Indexed color and transparent RGB need the Canvas re-encoding path.
const indexed = testPng([1], 3, pngChunk("PLTE", new Uint8Array([1, 2, 3])));
const transparent = testPng([1], 2, pngChunk("tRNS", new Uint8Array(6)));
for (const data of [indexed, transparent]) {
  assert.throws(() => buildApng([{ data, delay: 10 }]), /re-encoding/);
}
assert.throws(() =>
  buildApng([
    { data: testPng([1]), delay: 10 },
    { data: new Uint8Array([1, 2, 3]), delay: 10 },
  ])
);

// --- GIF encoder: every frame carries its own palette ---
const gifWindow = g.window as {
  fflate?: unknown;
  __pixivPreviewerGifenc?: unknown;
};
gifWindow.fflate = fflate;
gifWindow.__pixivPreviewerGifenc = gifenc;

const frameColors = new Map<number, number[]>([
  [1, [255, 0, 0, 255]],
  [2, [0, 0, 255, 255]],
]);

class FakeImageDecoder {
  private data: Uint8Array;
  constructor({ data }: { data: Uint8Array }) {
    this.data = data;
  }
  async decode() {
    const color = frameColors.get(this.data[0]) ?? [0, 0, 0, 255];
    return {
      image: { displayWidth: 2, displayHeight: 1, color, close() {} },
    };
  }
  close() {}
}

class FakeOffscreenCanvas {
  constructor(
    public width: number,
    public height: number
  ) {}
  getContext() {
    let color: number[] = [0, 0, 0, 255];
    return {
      clearRect() {},
      drawImage(image: { color: number[] }) {
        color = image.color;
      },
      getImageData(_x: number, _y: number, width: number, height: number) {
        const data = new Uint8ClampedArray(width * height * 4);
        for (let offset = 0; offset < data.length; offset += 4)
          data.set(color, offset);
        return { data };
      },
    };
  }
}

const originalFetch = globalThis.fetch;
g.ImageDecoder = FakeImageDecoder;
g.OffscreenCanvas = FakeOffscreenCanvas;
globalThis.fetch = (async () => ({
  ok: true,
  json: async () => ({
    error: false,
    body: {
      src: "https://i.pximg.net/ugoira/42.zip",
      mime_type: "image/jpeg",
      frames: [
        { file: "000.jpg", delay: 100 },
        { file: "001.jpg", delay: 100 },
      ],
    },
  }),
})) as unknown as typeof fetch;
const ugoiraZip = fflate.zipSync({
  "000.jpg": new Uint8Array([1]),
  "001.jpg": new Uint8Array([2]),
});
g.GM_xmlhttpRequest = (details: {
  onprogress: (event: {
    loaded: number;
    total: number;
    lengthComputable: boolean;
  }) => void;
  onload?: (event: { status: number; response: Blob }) => void;
}) => {
  details.onprogress({ loaded: 1, total: -1, lengthComputable: false });
  details.onprogress({ loaded: 2, total: 1000, lengthComputable: true });
  details.onprogress({ loaded: 3, total: 1000, lengthComputable: true });
  queueMicrotask(() =>
    details.onload?.({
      status: 200,
      response: new Blob([ugoiraZip], { type: "application/zip" }),
    })
  );
  return { abort() {} };
};

const { createUgoiraAnimation, getUgoiraDownloadTools } =
  await import("../src/features/ugoira-download");
const gifTools = getUgoiraDownloadTools();
assert.ok(gifTools);
const zipBytes: number[] = [];
const gifBlob = await createUgoiraAnimation({
  tools: gifTools,
  galleryId: "42",
  format: "gif",
  onBytes: (loaded) => zipBytes.push(loaded),
  onProgress: () => {},
  signal: new AbortController().signal,
});
assert.deepEqual(zipBytes, [1, 2, 3]);

const readGifPalettes = (bytes: Uint8Array) => {
  assert.equal(String.fromCharCode(...bytes.subarray(0, 6)), "GIF89a");
  const readTable = (offset: number, size: number) => {
    const palette: number[][] = [];
    for (let position = 0; position < size; position += 3) {
      palette.push([
        bytes[offset + position],
        bytes[offset + position + 1],
        bytes[offset + position + 2],
      ]);
    }
    return palette;
  };
  const globalSize = 3 * (1 << ((bytes[10] & 7) + 1));
  const palettes = [readTable(13, globalSize)];
  let offset = 13 + globalSize;
  const skipSubBlocks = () => {
    while (offset < bytes.length) {
      const size = bytes[offset++];
      if (!size) break;
      offset += size;
    }
  };
  while (offset < bytes.length) {
    const marker = bytes[offset++];
    if (marker === 0x3b) break;
    if (marker === 0x21) {
      offset += 1;
      skipSubBlocks();
    } else if (marker === 0x2c) {
      const packed = bytes[offset + 8];
      offset += 9;
      if (packed & 0x80) {
        const size = 3 * (1 << ((packed & 7) + 1));
        palettes.push(readTable(offset, size));
        offset += size;
      }
      offset += 1;
      skipSubBlocks();
    } else {
      throw new Error(`Unexpected GIF block 0x${marker.toString(16)}`);
    }
  }
  return palettes;
};
const gifPalettes = readGifPalettes(
  new Uint8Array(await gifBlob.arrayBuffer())
);
assert.equal(gifPalettes.length, 2);
assert.ok(gifPalettes[0].some(([r, gg, b]) => r > 200 && gg < 60 && b < 60));
assert.ok(gifPalettes[1].some(([r, gg, b]) => b > 200 && r < 60 && gg < 60));

delete g.ImageDecoder;
delete g.OffscreenCanvas;
globalThis.fetch = originalFetch;

console.log(
  "Pixiv regression verification passed (schema, version isolation, sync, i18n, interceptor, downloads, derived caches, APNG, GIF palettes)."
);
