import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";

import svg from "rollup-plugin-svg";
import { build } from "tsdown";

const gmStore = new Map();
const gmListeners = new Map();
const windowListeners = new Map();
const documentListeners = new Map();

const addListener = (map, type, fn) => {
  const list = map.get(type) ?? [];
  list.push(fn);
  map.set(type, list);
};

const removeListener = (map, type, fn) => {
  const list = map.get(type) ?? [];
  map.set(
    type,
    list.filter((item) => item !== fn)
  );
};

const dispatchListener = (map, type) => {
  for (const fn of [...(map.get(type) ?? [])]) fn();
};

globalThis.GM_getValue = (key, fallback) =>
  gmStore.has(key) ? structuredClone(gmStore.get(key)) : fallback;
globalThis.GM_setValue = (key, value) => {
  gmStore.set(key, structuredClone(value));
};
globalThis.GM_deleteValue = (key) => {
  gmStore.delete(key);
};
globalThis.GM_getValues = (keys) => {
  const out = {};
  for (const key of Array.isArray(keys) ? keys : Object.keys(keys)) {
    if (gmStore.has(key)) out[key] = structuredClone(gmStore.get(key));
    else if (!Array.isArray(keys)) out[key] = structuredClone(keys[key]);
  }
  return out;
};
globalThis.GM_setValues = (values) => {
  for (const [key, value] of Object.entries(values)) {
    gmStore.set(key, structuredClone(value));
  }
};
globalThis.GM_deleteValues = (keys) => {
  for (const key of keys) gmStore.delete(key);
};
globalThis.GM_addValueChangeListener = (key, callback) => {
  const list = gmListeners.get(key) ?? [];
  list.push(callback);
  gmListeners.set(key, list);
  return list.length;
};
globalThis.GM_removeValueChangeListener = () => {};
globalThis.location = {
  origin: "https://www.pixiv.net",
  href: "https://www.pixiv.net/tags/miku/artworks",
  pathname: "/tags/miku/artworks",
};
globalThis.window = {
  addEventListener: (type, fn) => addListener(windowListeners, type, fn),
  removeEventListener: (type, fn) => removeListener(windowListeners, type, fn),
  location: globalThis.location,
};
globalThis.document = {
  visibilityState: "visible",
  addEventListener: (type, fn) => addListener(documentListeners, type, fn),
  removeEventListener: (type, fn) =>
    removeListener(documentListeners, type, fn),
};
globalThis.unsafeWindow = globalThis.window;

let outDir;
let interceptor;
let store;
let ui;
let tagsUtil;
let settings;

const saveSettings = async (edits) => {
  const draft = settings.getSettingsStore().draft();
  for (const [key, value] of Object.entries(edits)) {
    draft.set(key, value);
  }
  return draft.save();
};

before(async () => {
  outDir = await mkdtemp(join(tmpdir(), "pixiv-local-tags-test-"));
  await build({
    config: false,
    entry: {
      interceptor: "src/features/local-tags-interceptor.ts",
      store: "src/features/local-tags-store.ts",
      ui: "src/features/local-tags-ui.ts",
      tags: "src/utils/tags.ts",
      service: "src/services/tags.ts",
      settings: "src/adapters/settings.ts",
    },
    outDir,
    format: "esm",
    platform: "node",
    target: "node24",
    deps: {
      alwaysBundle: [/^@previewer\/core/],
    },
    dts: false,
    logLevel: "warn",
    plugins: [svg()],
  });
  interceptor = await import(
    pathToFileURL(join(outDir, "interceptor.mjs")).href
  );
  store = await import(pathToFileURL(join(outDir, "store.mjs")).href);
  ui = await import(pathToFileURL(join(outDir, "ui.mjs")).href);
  tagsUtil = await import(pathToFileURL(join(outDir, "tags.mjs")).href);
  settings = await import(pathToFileURL(join(outDir, "settings.mjs")).href);
});

after(async () => {
  if (outDir) await rm(outDir, { recursive: true, force: true });
});

describe("Pixiv local-tags interceptor", () => {
  test("parses same-origin top search URLs and rejects invalid ones", () => {
    assert.equal(
      interceptor.getTagFromSearchUrl(
        "https://www.pixiv.net/ajax/search/top/miku",
        "https://www.pixiv.net/",
        "https://www.pixiv.net"
      ),
      "miku"
    );
    assert.equal(
      interceptor.getTagFromSearchUrl(
        "/ajax/search/top/%E5%88%9D%E9%9F%B3%E3%83%9F%E3%82%AF/",
        "https://www.pixiv.net/tags/miku",
        "https://www.pixiv.net"
      ),
      "初音ミク"
    );
    assert.equal(
      interceptor.getTagFromSearchUrl(
        "https://evil.example/ajax/search/top/miku",
        "https://www.pixiv.net/",
        "https://www.pixiv.net"
      ),
      null
    );
    assert.equal(
      interceptor.getTagFromSearchUrl(
        "/ajax/search/artworks/miku",
        "https://www.pixiv.net/",
        "https://www.pixiv.net"
      ),
      null
    );
    assert.equal(
      interceptor.getTagFromSearchUrl(
        "/ajax/search/top/%E0%A4%A",
        "https://www.pixiv.net/",
        "https://www.pixiv.net"
      ),
      null
    );
  });

  test("only visits to the matching tag page update the saved total", async (t) => {
    assert.equal(interceptor.extractTagSearchBody(null), undefined);
    assert.equal(
      interceptor.extractTagSearchBody({
        error: true,
        body: { illustManga: { total: 10 } },
      }),
      undefined
    );
    assert.deepEqual(
      interceptor.extractTagSearchBody({
        error: false,
        body: { illustManga: { total: 42 } },
      }),
      { illustManga: { total: 42 } }
    );

    await saveSettings({ enableLocalTags: true, localTagPersistDelayMs: 0 });
    tagsUtil.addLocalTag("miku", "初音");
    await tagsUtil.flushLocalTagState();

    assert.equal(
      interceptor.recordTagSearchTotal("miku", {
        error: false,
        body: { illustManga: { total: 123 } },
      }),
      true
    );
    assert.equal(tagsUtil.getLocalTag("miku")?.lastTotal, 123);

    const service = await import(
      pathToFileURL(join(outDir, "service.mjs")).href
    );
    globalThis.window.GM = {
      xmlHttpRequest: async () => ({
        status: 200,
        response: { body: { illustManga: { total: 138 } } },
      }),
    };
    t.after(() => delete globalThis.window.GM);
    assert.equal(await service.getTagCurrentTotal("miku"), 138);
    assert.equal(tagsUtil.getLocalTag("miku").lastTotal, 123);
    assert.equal(interceptor.recordTagSearchTotal("rin", { body: {} }), false);

    await saveSettings({ enableLocalTags: false });
    assert.equal(
      interceptor.recordTagSearchTotal("miku", {
        error: false,
        body: { illustManga: { total: 999 } },
      }),
      false
    );
    assert.equal(tagsUtil.getLocalTag("miku")?.lastTotal, 123);
  });
});

test("tag cache clearing reports failed translation deletion and permits retry", async (t) => {
  tagsUtil.cacheTagTranslation("miku", "初音");
  await tagsUtil.flushTagTranslationState();
  const remove = t.mock.method(globalThis, "GM_deleteValues", () => {
    throw new Error("delete failed");
  });
  assert.equal(await tagsUtil.clearLocalTagCaches(), false);
  assert.equal(tagsUtil.getCachedTagTranslation("miku"), "初音");
  remove.mock.restore();
  assert.equal(await tagsUtil.clearLocalTagCaches(), true);
  assert.equal(tagsUtil.getCachedTagTranslation("miku"), undefined);
});

describe("Pixiv local-tags store", () => {
  test("deduplicates visits per tag path and resets on path changes", async () => {
    await saveSettings({ enableLocalTags: true, localTagPersistDelayMs: 0 });
    tagsUtil.addLocalTag("rin", "Rin");
    await tagsUtil.flushLocalTagState();

    store.resetLocalTagVisitTrackingOnPath("/discovery");
    assert.equal(store.syncLocalTagVisitForPath("/tags/rin/artworks"), true);
    assert.equal(tagsUtil.getLocalTag("rin")?.visits, 1);

    // Same tag on a sub-route does not double count
    assert.equal(
      store.syncLocalTagVisitForPath("/en/tags/rin/illustrations"),
      false
    );
    assert.equal(tagsUtil.getLocalTag("rin")?.visits, 1);

    // Leaving to non-tag path resets tracking so returning counts again
    assert.equal(store.syncLocalTagVisitForPath("/discovery"), false);
    assert.equal(store.syncLocalTagVisitForPath("/tags/rin/artworks"), true);
    assert.equal(tagsUtil.getLocalTag("rin")?.visits, 2);
  });

  test("registers GM listener once and reacts only to remote updates", () => {
    store.ensureLocalTagGmListener();
    store.ensureLocalTagGmListener();
    const listeners = gmListeners.get(tagsUtil.LOCAL_TAGS_KEY) ?? [];
    assert.equal(listeners.length, 1);

    let remoteCalls = 0;
    store.setRemoteLocalTagsUpdateHandler(() => {
      remoteCalls += 1;
    });

    listeners[0](tagsUtil.LOCAL_TAGS_KEY, null, null, false);
    assert.equal(remoteCalls, 0);

    listeners[0](tagsUtil.LOCAL_TAGS_KEY, null, null, true);
    assert.equal(remoteCalls, 1);

    store.setRemoteLocalTagsUpdateHandler(null);
  });

  test("flushes local tag state on pagehide and hidden visibilitychange", async () => {
    await saveSettings({ localTagPersistDelayMs: 5000 });
    const pagehideBefore = (windowListeners.get("pagehide") ?? []).length;
    const visibilityBefore = (documentListeners.get("visibilitychange") ?? [])
      .length;
    const unbind = store.bindLocalTagFlushOnPageHide();

    tagsUtil.addLocalTag("flush-tag", "Flush");
    assert.equal(
      gmStore
        .get(tagsUtil.LOCAL_TAGS_KEY)
        ?.tags?.some((item) => item.tag === "flush-tag"),
      false
    );

    globalThis.document.visibilityState = "visible";
    dispatchListener(documentListeners, "visibilitychange");
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(
      gmStore
        .get(tagsUtil.LOCAL_TAGS_KEY)
        ?.tags?.some((item) => item.tag === "flush-tag"),
      false
    );

    globalThis.document.visibilityState = "hidden";
    dispatchListener(documentListeners, "visibilitychange");
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(
      gmStore
        .get(tagsUtil.LOCAL_TAGS_KEY)
        ?.tags?.some((item) => item.tag === "flush-tag"),
      true
    );

    tagsUtil.addLocalTag("pagehide-tag", "PageHide");
    assert.equal(
      gmStore
        .get(tagsUtil.LOCAL_TAGS_KEY)
        ?.tags?.some((item) => item.tag === "pagehide-tag"),
      false
    );
    dispatchListener(windowListeners, "pagehide");
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(
      gmStore
        .get(tagsUtil.LOCAL_TAGS_KEY)
        ?.tags?.some((item) => item.tag === "pagehide-tag"),
      true
    );

    unbind();
    assert.equal(
      (windowListeners.get("pagehide") ?? []).length,
      pagehideBefore
    );
    assert.equal(
      (documentListeners.get("visibilitychange") ?? []).length,
      visibilityBefore
    );
  });
});

describe("Pixiv local-tags UI helpers", () => {
  test("matches Pixiv favorite tag button labels across locales", () => {
    assert.equal(ui.isFavoriteTagButtonLabel("编辑喜欢的标签"), true);
    assert.equal(ui.isFavoriteTagButtonLabel("  添加到喜爱的标签 "), true);
    assert.equal(
      ui.isFavoriteTagButtonLabel("Add to your favorite tags"),
      true
    );
    assert.equal(ui.isFavoriteTagButtonLabel("Edit favorite tags"), true);
    assert.equal(ui.isFavoriteTagButtonLabel("お気に入りに登録"), true);
    assert.equal(ui.isFavoriteTagButtonLabel("즐겨찾기 태그를 편집"), true);
    assert.equal(ui.isFavoriteTagButtonLabel("关注"), false);
  });

  test("detects supported local tag strip host paths", () => {
    assert.equal(ui.isLocalTagStripHostPath("/"), true);
    assert.equal(ui.isLocalTagStripHostPath("/en"), true);
    assert.equal(ui.isLocalTagStripHostPath("/en/"), true);
    assert.equal(ui.isLocalTagStripHostPath("/illustration"), true);
    assert.equal(ui.isLocalTagStripHostPath("/en/manga/"), true);
    assert.equal(ui.isLocalTagStripHostPath("/cate_r18.php"), true);
    assert.equal(ui.isLocalTagStripHostPath("/artworks/123456"), false);
    assert.equal(ui.isLocalTagStripHostPath("/tags/miku"), false);
  });

  test("extracts artwork IDs from Pixiv thumbnail URLs", () => {
    assert.equal(
      ui.extractArtworkIdFromThumbnail(
        "https://i.pximg.net/c/250x250_80_a2/img-master/img/2026/01/01/00/00/00/12345678_p0_square1200.jpg"
      ),
      "12345678"
    );
    assert.equal(
      ui.extractArtworkIdFromThumbnail(
        "https://i.pximg.net/img-master/img/987654-a1B2c3_p1_master1200.jpg"
      ),
      "987654"
    );
    assert.equal(
      ui.extractArtworkIdFromThumbnail("https://i.pximg.net/custom/avatar.png"),
      null
    );
  });

  test("calculates popover coordinates below or above with viewport clamping", () => {
    assert.deepEqual(
      ui.calculatePopoverPosition({
        linkOffsetLeft: 100,
        linkOffsetTop: 150,
        linkHeight: 30,
        scrollLeft: 0,
        scrollTop: 50,
        viewportWidth: 1200,
        viewportHeight: 800,
        popoverWidth: 340,
        popoverHeight: 260,
      }),
      { left: 100, top: 138 }
    );

    // Overflows bottom and right edge -> flips above and clamps left
    assert.deepEqual(
      ui.calculatePopoverPosition({
        linkOffsetLeft: 1050,
        linkOffsetTop: 700,
        linkHeight: 30,
        scrollLeft: 0,
        scrollTop: 0,
        viewportWidth: 1200,
        viewportHeight: 800,
        popoverWidth: 340,
        popoverHeight: 260,
      }),
      { left: 848, top: 432 }
    );
  });
});
