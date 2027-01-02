import assert from "node:assert/strict";
import test from "node:test";

import {
  exitFullscreenIcon,
  favoriteActiveIcon,
  favoriteInactiveIcon,
  fullscreenIcon,
} from "../src/host/icons.ts";
import {
  calculateFullscreenSize,
  calculateLoadingPosition,
  calculatePosition,
  calculatePreviewLayout,
  createLongImageEdgeTurn,
  createPreviewEngine,
  createPreviewSettings,
  DEFAULT_FAVORITE_COLOR_CONFIG,
  getDecodedCacheCapacity,
  getFavoriteBadgeColor,
  isLongImage,
  LONG_IMAGE_GESTURE_GAP_MS,
  renderLoopingVideo,
} from "../src/preview/index.ts";
import { previewStyle } from "../src/preview/styles.ts";

function createPreviewEnv() {
  const OriginalCSSStyleSheet = globalThis.CSSStyleSheet;
  const OriginalElement = globalThis.Element;
  globalThis.CSSStyleSheet = class {
    replaceSync() {}
  };

  class FakeElement extends EventTarget {
    constructor(tag) {
      super();
      this.tagName = tag.toUpperCase();
      this.children = [];
      const styleMap = new Map();
      this.styleMap = styleMap;
      this.dataset = {};
      this.attrs = new Map();
      this.hidden = false;
      this.isConnected = true;
      this.textContent = "";
      this.classList = {
        classes: new Set(),
        toggle: (name, force) => {
          if (force) this.classList.classes.add(name);
          else this.classList.classes.delete(name);
        },
      };
      this.style = {
        setProperty: (k, v) => styleMap.set(k, String(v)),
        getPropertyValue: (k) => styleMap.get(k) ?? "",
        set background(v) {
          styleMap.set("background", v);
        },
        get background() {
          return styleMap.get("background") ?? "";
        },
        set left(v) {
          styleMap.set("left", v);
        },
        set top(v) {
          styleMap.set("top", v);
        },
      };
    }
    get firstElementChild() {
      return this.children[0] ?? null;
    }
    set className(val) {
      this._className = val;
    }
    get className() {
      return this._className ?? "";
    }
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
    }
    getAttribute(k) {
      return this.attrs.get(k) ?? null;
    }
    append(...nodes) {
      for (const node of nodes) {
        if (node instanceof FakeElement) node.parent = this;
      }
      this.children.push(...nodes);
    }
    insertBefore(node, reference) {
      const index = this.children.indexOf(reference);
      node.parent = this;
      if (index < 0) this.children.push(node);
      else this.children.splice(index, 0, node);
    }
    remove() {
      const index = this.parent?.children.indexOf(this) ?? -1;
      if (index >= 0) this.parent.children.splice(index, 1);
      this.parent = undefined;
    }
    replaceChildren(...nodes) {
      for (const node of nodes) {
        if (node instanceof FakeElement) node.parent = this;
      }
      this.children = [...nodes];
    }
    closest() {
      return null;
    }
  }
  globalThis.Element = FakeElement;

  const doc = Object.assign(new EventTarget(), {
    elementFromPoint: () => null,
    documentElement: { clientWidth: 1280, clientHeight: 800 },
    createElement: (tag) => new FakeElement(tag),
  });
  const win = Object.assign(new EventTarget(), {
    innerWidth: 1280,
    innerHeight: 800,
    performance: { now: () => Date.now() },
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  });
  doc.defaultView = win;

  const root = {
    ownerDocument: doc,
    adoptedStyleSheets: [],
    children: [],
    append(...nodes) {
      this.children.push(...nodes);
    },
  };
  const host = {
    root,
    addDockButton: () => new FakeElement("button"),
  };
  const i18n = {
    locale: "en",
    t: (key) => key,
    format: (key, ...args) => `${key}:${args.join(",")}`,
    subscribe: () => () => {},
  };

  const restore = () => {
    globalThis.CSSStyleSheet = OriginalCSSStyleSheet;
    globalThis.Element = OriginalElement;
  };
  return { FakeElement, doc, host, i18n, restore };
}

test("calculatePosition uses the original four-direction fit and cursor gap", () => {
  assert.deepEqual(calculatePosition(200, 700, 800, 1200, 1280, 800), {
    left: 220,
    top: 0,
    width: 533,
    height: 800,
  });
  assert.deepEqual(calculatePosition(1200, 400, 1600, 900, 1280, 800), {
    left: 0,
    top: 68,
    width: 1180,
    height: 664,
  });
  assert.deepEqual(calculatePosition(640, 100, 1200, 600, 1280, 800), {
    left: 0,
    top: 120,
    width: 1280,
    height: 640,
  });
  // High-resolution dimensions must still fill the viewport height without rounding gaps.
  assert.deepEqual(calculatePosition(200, 700, 4000, 8000, 1280, 915), {
    left: 220,
    top: 0,
    width: 458,
    height: 915,
  });
});

test("calculateLoadingPosition places the loading window on the best side", () => {
  assert.deepEqual(calculateLoadingPosition(100, 100, 1280, 800), {
    left: 120,
    top: 74,
  });
  assert.deepEqual(calculateLoadingPosition(1200, 400, 1280, 800), {
    left: 1128,
    top: 374,
  });
  assert.deepEqual(calculateLoadingPosition(640, 760, 1280, 800), {
    left: 614,
    top: 688,
  });
  assert.deepEqual(calculateLoadingPosition(10, 10, 1280, 800), {
    left: 30,
    top: 0,
  });
  assert.deepEqual(calculateLoadingPosition(100, 100, 1280, 800, 2000, 500), {
    left: 74,
    top: 120,
  });
  assert.deepEqual(calculateLoadingPosition(100, 100, 1280, 800, 500, 2000), {
    left: 120,
    top: 74,
  });
});

test("getDecodedCacheCapacity and createPreviewSettings apply overrides", () => {
  assert.equal(getDecodedCacheCapacity(5), 10);
  assert.equal(getDecodedCacheCapacity(0), 2);
  const custom = createPreviewSettings({
    hoverDelay: { defaultValue: 300, label: "pixivHover" },
    holdDelay: { exclusiveMin: 0 },
  });
  assert.equal(custom[1].defaultValue, 300);
  assert.equal(custom[1].label, "pixivHover");
  assert.equal(custom[2].exclusiveMin, 0);
});

test("async resolveGallery shows loading placeholder immediately, explicitIndex overrides memory, and dismiss resets", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    let settings = {
      enablePreview: true,
      hoverDelay: 0,
      holdDelay: 300,
      overlayDelay: 0,
      downloadNoticeMs: 1000,
      showFavoriteCount: true,
    };
    let preloadCount = 2;
    let settingsListener;
    let resolvePending;
    const loadedKeys = [];

    const target1 = new FakeElement("a");
    target1.dataset.id = "100";
    const target2 = new FakeElement("a");
    target2.dataset.id = "100#2";

    const engine = createPreviewEngine(
      host,
      {
        findTarget: (t) => (t instanceof FakeElement ? t : null),
        getTargetId: (t) => t.dataset.id ?? null,
        resolveGallery: (t) => {
          if (t === target1) {
            return new Promise((resolve) => {
              resolvePending = resolve;
            });
          }
          return {
            id: "100",
            explicitIndex: 1,
            items: [
              {
                originalUrl: "https://example.com/1b.png",
                loadImage: async () => {
                  loadedKeys.push("p0");
                  return Object.assign(new FakeElement("img"), {
                    naturalWidth: 400,
                    naturalHeight: 400,
                  });
                },
              },
              {
                originalUrl: "https://example.com/2b.png",
                loadImage: async () => {
                  loadedKeys.push("p1");
                  return Object.assign(new FakeElement("img"), {
                    naturalWidth: 400,
                    naturalHeight: 400,
                  });
                },
              },
            ],
          };
        },
        loadMeta: async () => ({
          favorite: {
            count: 99,
            favorited: false,
            background: "rgb(21, 128, 61)",
          },
          badges: [{ text: "R-18", background: "rgb(255, 64, 96)" }],
        }),
      },
      i18n,
      {
        settings: () => settings,
        subscribeSettings: (fn) => {
          settingsListener = fn;
        },
        preloadCount: () => preloadCount,
        rememberLastPage: () => true,
      }
    );

    const panel = host.root.children[0];
    const loading = panel.children[2];
    const meta = panel.children[3].children[0];
    const counter = panel.children[3].children[2];
    const pageNumber = counter.children[0];

    const dispatchPointerMove = (target, clientX, clientY) => {
      const event = new Event("pointermove");
      Object.assign(event, {
        pointerType: "mouse",
        clientX,
        clientY,
        ctrlKey: false,
        metaKey: false,
      });
      Object.defineProperty(event, "target", { value: target });
      doc.dispatchEvent(event);
    };

    dispatchPointerMove(target1, 100, 100);
    await new Promise((r) => setTimeout(r, 10));
    // Placeholder visible immediately while resolveGallery promise is pending
    assert.equal(panel.hidden, false);
    assert.equal(loading.hidden, false);
    assert.equal(
      loading.firstElementChild.getAttribute("aria-label"),
      "loading"
    );
    assert.equal(panel.style.getPropertyValue("left"), "120px");
    assert.equal(panel.style.getPropertyValue("width"), "");

    resolvePending({
      id: "100",
      items: [
        {
          originalUrl: "https://example.com/1.png",
          loadImage: async () =>
            Object.assign(new FakeElement("img"), {
              naturalWidth: 400,
              naturalHeight: 400,
            }),
        },
        {
          originalUrl: "https://example.com/2.png",
          loadImage: async () =>
            Object.assign(new FakeElement("img"), {
              naturalWidth: 400,
              naturalHeight: 400,
            }),
        },
      ],
    });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(pageNumber.textContent, "1/2");
    assert.equal(meta.children[0].style.background, "rgb(255, 64, 96)");
    assert.equal(meta.children[1].style.background, "rgb(21, 128, 61)");
    assert.equal(meta.children[1].innerHTML, favoriteInactiveIcon);
    assert.equal(meta.children[1].children[0].textContent, "99");

    // Flip to page 2 (index 1) -> visitedPages stores 1, then flip back to 0 -> visitedPages stores 0
    counter.dispatchEvent(new Event("click"));
    counter.dispatchEvent(new Event("click"));
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(pageNumber.textContent, "1/2");

    // Hover target2 with explicitIndex: 1 -> overrides visitedPages(0)
    dispatchPointerMove(target2, 120, 120);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(pageNumber.textContent, "2/2");
    assert.ok(loadedKeys.includes("p1"));

    preloadCount = 4;
    settings = { ...settings, showFavoriteCount: false };
    settingsListener();
    assert.equal(meta.children.length, 1);

    engine.dismiss();
    assert.equal(panel.hidden, true);
  } finally {
    restore();
  }
});

test("a page turn downloads the selected image while keeping the previous image visible", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    const first = Object.assign(new FakeElement("img"), {
      naturalWidth: 360,
      naturalHeight: 480,
    });
    const second = Object.assign(new FakeElement("img"), {
      naturalWidth: 550,
      naturalHeight: 300,
    });
    let attempts = 0;
    let failLoad;
    let finishRetry;
    const downloads = [];
    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "gallery",
        resolveGallery: () => ({
          id: "gallery",
          items: [
            {
              originalUrl: "https://example.com/first.png",
              loadImage: async () => first,
            },
            {
              originalUrl: "https://example.com/second.png",
              loadImage: async () => {
                if (++attempts === 1) {
                  return new Promise((_, reject) => (failLoad = reject));
                }
                return new Promise((resolve) => (finishRetry = resolve));
              },
            },
          ],
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          overlayDelay: 0,
        }),
        subscribeSettings() {},
        preloadCount: () => 1,
        download: async ({ url }) => {
          downloads.push(url);
        },
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, { pointerType: "mouse", clientX: 100, clientY: 100 });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 0));

    const panel = host.root.children[0];
    const [stage, , loading, header] = panel.children;
    const [, , counter, download] = header.children;
    const width = panel.style.getPropertyValue("width");
    const height = panel.style.getPropertyValue("height");
    counter.dispatchEvent(new Event("click"));
    // The page number updates on turn without waiting for the new image to load
    assert.equal(counter.firstElementChild.textContent, "2/2");
    download.dispatchEvent(new Event("click"));
    assert.deepEqual(downloads, ["https://example.com/second.png"]);
    failLoad(new Error("Decode failed"));
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(stage.firstElementChild, first);
    assert.equal(panel.style.getPropertyValue("width"), width);
    assert.equal(panel.style.getPropertyValue("height"), height);
    assert.equal(loading.hidden, false);
    const retry = loading.children[1];
    assert.equal(retry.getAttribute("aria-label"), "retry");
    assert.equal(retry.hidden, false);
    download.dispatchEvent(new Event("click"));
    assert.deepEqual(downloads, [
      "https://example.com/second.png",
      "https://example.com/second.png",
    ]);

    retry.dispatchEvent(new Event("click"));
    assert.equal(attempts, 2);
    // Retry restores the dim overlay and leaves the indicator to the top bar.
    assert.equal(loading.hidden, false);
    assert.equal(loading.dataset.overlay, "true");
    assert.equal(retry.hidden, true);
    finishRetry(second);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(loading.hidden, true);
    assert.equal(stage.firstElementChild, second);
    assert.equal(counter.firstElementChild.textContent, "2/2");
    assert.notEqual(panel.style.getPropertyValue("width"), width);
  } finally {
    restore();
  }
});

test("turning to an undecoded page keeps the semi-transparent overlay and shows the top progress bar", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    const first = Object.assign(new FakeElement("img"), {
      naturalWidth: 360,
      naturalHeight: 480,
    });
    let finishSecond;
    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "progress",
        resolveGallery: () => ({
          id: "progress",
          items: [
            { originalUrl: "first.png", loadImage: async () => first },
            {
              originalUrl: "second.png",
              loadImage: () =>
                new Promise((resolve) => (finishSecond = resolve)),
            },
          ],
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          overlayDelay: 0,
        }),
        subscribeSettings() {},
        preloadCount: () => 1,
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, { pointerType: "mouse", clientX: 100, clientY: 100 });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 0));

    const panel = host.root.children[0];
    const [stage, , loading, header] = panel.children;
    const progress = panel.children[4];
    const counter = header.children[2];
    counter.dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(stage.firstElementChild, first);
    assert.equal(loading.hidden, false);
    assert.equal(loading.dataset.overlay, "true");
    const [spinner, retry] = loading.children;
    assert.equal(spinner.hidden, true);
    assert.equal(retry.hidden, true);
    assert.equal(progress.hidden, false);
    assert.equal(progress.getAttribute("role"), "progressbar");
    assert.equal(progress.getAttribute("aria-label"), "loading");

    finishSecond(
      Object.assign(new FakeElement("img"), {
        naturalWidth: 550,
        naturalHeight: 300,
      })
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(loading.hidden, true);
    assert.equal(progress.hidden, true);
    assert.equal(stage.firstElementChild.naturalWidth, 550);
  } finally {
    restore();
  }
});

test("renderCustomMedia supports direct and delayed transitions with cleanup and button hiding", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const settings = {
      enablePreview: true,
      hoverDelay: 0,
      holdDelay: 300,
      overlayDelay: 0,
      downloadNoticeMs: 1000,
      showFavoriteCount: true,
    };

    const targetDirect = new FakeElement("a");
    targetDirect.dataset.id = "direct";
    const targetLate = new FakeElement("a");
    targetLate.dataset.id = "late";
    let cleanedDirect = 0;
    let cleanedLate = 0;
    let lateOnReady;
    let lateOnError;
    let lateMetaSeen;
    let resolveMeta;
    let actionRuns = 0;
    const downloads = [];

    const engine = createPreviewEngine(
      host,
      {
        findTarget: (t) => (t instanceof FakeElement ? t : null),
        getTargetId: (t) => t.dataset.id ?? null,
        resolveGallery: (t) => {
          if (t === targetDirect)
            return {
              id: "direct",
              items: [],
              resolveDownloadItem: async () => ({
                originalUrl: "https://example.com/direct.png",
                filename: "direct.png",
              }),
            };
          return {
            id: "late",
            items: [
              {
                originalUrl: "https://example.com/late.png",
                loadImage: async () =>
                  Object.assign(new FakeElement("img"), {
                    naturalWidth: 300,
                    naturalHeight: 300,
                  }),
              },
            ],
          };
        },
        loadMeta: (t) => {
          if (t === targetDirect) return Promise.resolve(null);
          return new Promise((resolve) => {
            resolveMeta = resolve;
          });
        },
        renderCustomMedia: ({
          gallery,
          container,
          meta,
          signal,
          onReady,
          onError,
          setActions,
        }) => {
          if (gallery.id === "direct") {
            container.append(new FakeElement("canvas"));
            onReady(640, 480);
            setActions?.([
              {
                label: "downloadAnimated",
                async run(onProgress) {
                  actionRuns++;
                  onProgress(50);
                  return "completed";
                },
              },
            ]);
            return () => {
              if (signal.aborted) cleanedDirect++;
            };
          }
          if (meta?.badges?.some((b) => b.text === "Ugoira")) {
            lateMetaSeen = meta;
            container.append(new FakeElement("canvas"));
            lateOnReady = () => onReady(500, 350);
            lateOnError = onError;
            return () => {
              cleanedLate++;
            };
          }
          return false;
        },
      },
      i18n,
      {
        settings: () => settings,
        subscribeSettings: () => {},
        download: async (input) => {
          downloads.push(input.url);
          return "completed";
        },
      }
    );

    const panel = host.root.children[0];
    const stage = panel.children[0];
    const custom = panel.children[1];
    const header = panel.children[3];
    const [, , counter] = header.children;
    let actionBtn;
    let downloadBtn;

    const dispatchPointerMove = (target) => {
      const event = new Event("pointermove");
      Object.assign(event, {
        pointerType: "mouse",
        clientX: 100,
        clientY: 100,
        ctrlKey: false,
        metaKey: false,
      });
      Object.defineProperty(event, "target", { value: target });
      doc.dispatchEvent(event);
    };

    // 1) Direct custom media keeps the original download available
    dispatchPointerMove(targetDirect);
    await new Promise((r) => setTimeout(r, 20));
    actionBtn = header.children[3];
    downloadBtn = header.children[4];
    assert.equal(panel.hidden, false);
    assert.equal(stage.hidden, true);
    assert.equal(custom.hidden, false);
    assert.equal(counter.hidden, true);
    assert.equal(downloadBtn.hidden, false);
    assert.equal(actionBtn.children[0].textContent, "downloadAnimated");
    actionBtn.dispatchEvent(new Event("click"));
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(actionRuns, 1);
    assert.equal(actionBtn.children[0].textContent, "downloaded");
    downloadBtn.dispatchEvent(new Event("click"));
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(downloads, ["https://example.com/direct.png"]);

    // 2) Switch to late-detected custom media: direct is cleaned up, late initially shows static stage
    dispatchPointerMove(targetLate);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(cleanedDirect, 1);
    assert.equal(stage.hidden, false);
    assert.equal(custom.hidden, true);
    assert.equal(downloadBtn.hidden, false);

    const staticWidth = panel.style.getPropertyValue("width");
    const staticHeight = panel.style.getPropertyValue("height");

    // Resolve meta -> triggers renderCustomMedia, STILL keeping static stage visible until onReady
    resolveMeta({ badges: [{ text: "Ugoira" }] });
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(lateMetaSeen);
    assert.equal(stage.hidden, false);
    assert.equal(custom.hidden, true);
    assert.equal(downloadBtn.hidden, false);

    // Fire onReady -> swaps to custom canvas and hides pagination, keeping download
    lateOnReady();
    assert.equal(stage.hidden, true);
    assert.equal(custom.hidden, false);
    assert.equal(counter.hidden, true);
    assert.equal(downloadBtn.hidden, false);

    lateOnError();
    assert.equal(stage.hidden, false);
    assert.equal(custom.hidden, true);
    assert.equal(downloadBtn.hidden, false);
    assert.equal(downloadBtn.disabled, false);
    assert.equal(panel.style.getPropertyValue("width"), staticWidth);
    assert.equal(panel.style.getPropertyValue("height"), staticHeight);
    engine.dismiss();
    assert.equal(cleanedLate, 1);
  } finally {
    restore();
  }
});

test("customMediaPaging keeps the counter and paging while playing page media", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const settings = {
      enablePreview: true,
      hoverDelay: 0,
      holdDelay: 300,
      overlayDelay: 0,
      downloadNoticeMs: 1000,
      showFavoriteCount: true,
    };
    const target = new FakeElement("a");
    target.dataset.id = "weibo";
    const seenPages = [];
    const cleaned = [];

    const engine = createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: (element) => element.dataset.id ?? null,
        resolveGallery: () => ({
          id: "weibo",
          customMediaPaging: true,
          items: [1, 2].map((page) => ({
            originalUrl: `https://example.com/${page}.jpg`,
            loadImage: async () =>
              Object.assign(new FakeElement("img"), {
                naturalWidth: 400,
                naturalHeight: 300,
              }),
          })),
        }),
        renderCustomMedia: ({ container, pageIndex, signal, onReady }) => {
          seenPages.push(pageIndex);
          container.append(new FakeElement("video"));
          onReady(400, 300);
          return () => {
            cleaned.push(pageIndex);
            assert.equal(signal.aborted, true);
          };
        },
      },
      i18n,
      {
        settings: () => settings,
        subscribeSettings: () => {},
        download: async () => "completed",
      }
    );

    const panel = host.root.children[0];
    const custom = panel.children[1];
    const header = panel.children[3];
    const [, , counter, download] = header.children;
    const pageNumber = counter.children[0];

    const event = new Event("pointermove");
    Object.assign(event, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(event, "target", { value: target });
    doc.dispatchEvent(event);
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.deepEqual(seenPages, [0]);
    assert.equal(custom.hidden, false);
    assert.equal(counter.hidden, false);
    assert.equal(download.hidden, false);
    assert.equal(pageNumber.textContent, "1/2");

    counter.dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.deepEqual(cleaned, [0]);
    assert.deepEqual(seenPages, [0, 1]);
    assert.equal(custom.hidden, false);
    assert.equal(counter.hidden, false);
    assert.equal(pageNumber.textContent, "2/2");

    engine.dismiss();
    assert.deepEqual(cleaned, [0, 1]);
  } finally {
    restore();
  }
});

test("visible previews capture Ctrl/Meta wheel events away from the artwork", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    const outside = new FakeElement("div");
    let resolveGallery;
    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "artwork",
        resolveGallery: () =>
          new Promise((resolve) => (resolveGallery = resolve)),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 300,
          overlayDelay: 120,
          downloadNoticeMs: 1000,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
      }
    );

    function dispatch(type, target, properties) {
      const event = new Event(type, { cancelable: true });
      Object.assign(event, properties);
      Object.defineProperty(event, "target", { value: target });
      doc.dispatchEvent(event);
      return event.defaultPrevented;
    }

    const panel = host.root.children[0];
    assert.equal(
      dispatch("wheel", outside, { deltaY: 1, ctrlKey: true }),
      false
    );
    dispatch("pointermove", target, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
    });
    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(panel.hidden, false);
    assert.equal(
      dispatch("wheel", outside, { deltaY: 1, metaKey: true }),
      true
    );

    resolveGallery({
      id: "artwork",
      items: [1, 2, 3].map((page) => ({
        originalUrl: "https://example.com/wheel-" + page + ".png",
        loadImage: async () =>
          Object.assign(new FakeElement("img"), {
            naturalWidth: 400,
            naturalHeight: 300,
          }),
      })),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    function wheel(deltaY, target, modifier = {}) {
      return dispatch("wheel", target, { deltaY, ...modifier });
    }

    assert.equal(wheel(1, target), false);
    assert.equal(wheel(1, outside, { ctrlKey: true }), true);
    assert.equal(wheel(1, outside, { ctrlKey: true }), true);
    assert.equal(wheel(-1, outside, { metaKey: true }), true);
    const pageNumber = panel.children[3].children[2].children[0];
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(pageNumber.textContent, "2/3");
    assert.equal(
      dispatch("keydown", outside, { key: "ArrowUp", ctrlKey: true }),
      true
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(pageNumber.textContent, "3/3");
  } finally {
    restore();
  }
});

test("gallery context reaches loadMeta and download while tags stay hidden", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    const context = { details: "resolved" };
    let metaContext;
    let downloadContext;
    let downloadInput;

    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "tags",
        resolveGallery: () => ({
          id: "tags",
          context,
          items: [
            {
              originalUrl: "https://example.com/tag.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 320,
                  naturalHeight: 240,
                }),
            },
          ],
        }),
        loadMeta: (_target, _id, _signal, received) => {
          metaContext = received;
          return Promise.resolve({
            badges: [{ text: "R-18" }],
            tags: [{ name: "art", href: "/tags/art" }, { name: "solo" }],
          });
        },
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          overlayDelay: 0,
          downloadNoticeMs: 0,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
        download: async (input, _onProgress, _signal, received) => {
          downloadInput = input;
          downloadContext = received;
          return "completed";
        },
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, { pointerType: "mouse", clientX: 100, clientY: 100 });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const panel = host.root.children[0];
    const header = panel.children[3];
    const meta = header.children[0];
    assert.equal(header.children.length, 4);
    assert.equal(meta.children.length, 1);
    assert.equal(meta.children[0].textContent, "R-18");
    assert.equal(metaContext, context);

    header.children[3].dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(downloadContext, context);
    assert.equal(downloadInput.url, "https://example.com/tag.png");
  } finally {
    restore();
  }
});

test("download sources become fallbacks and supply the successful filename", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    let downloadInput;

    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "sources",
        resolveGallery: () => ({
          id: "sources",
          items: [
            {
              originalUrl: "https://example.com/photo.jpg?name=orig",
              downloadSources: [
                {
                  url: "https://example.com/photo.jpg?name=orig",
                  filename: "photo.jpg",
                },
                {
                  url: "https://example.com/photo.png?name=orig",
                  filename: "photo.png",
                },
              ],
              loadImage: () => new Promise(() => {}),
            },
          ],
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          overlayDelay: 0,
          downloadNoticeMs: 0,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
        download: async (input) => {
          downloadInput = input;
          return "completed";
        },
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, { pointerType: "mouse", clientX: 100, clientY: 100 });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const panel = host.root.children[0];
    panel.children[3].children[3].dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(downloadInput.url, "https://example.com/photo.jpg?name=orig");
    assert.equal(downloadInput.filename, "photo.jpg");
    assert.deepEqual(downloadInput.alternates, [
      {
        url: "https://example.com/photo.png?name=orig",
        filename: "photo.png",
      },
    ]);
  } finally {
    restore();
  }
});

test("rememberLastPage gates gallery page memory", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    let remember = true;
    const target1 = new FakeElement("a");
    target1.dataset.id = "first-target";
    const target2 = new FakeElement("a");
    target2.dataset.id = "second-target";
    const engine = createPreviewEngine(
      host,
      {
        findTarget: (element) =>
          element === target1 || element === target2 ? element : null,
        getTargetId: (element) => element.dataset.id ?? null,
        resolveGallery: () => ({
          id: "remembered",
          items: [1, 2].map((page) => ({
            originalUrl: "https://example.com/remember-" + page + ".png",
            loadImage: async () =>
              Object.assign(new FakeElement("img"), {
                naturalWidth: 400,
                naturalHeight: 300,
              }),
          })),
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          overlayDelay: 0,
          downloadNoticeMs: 1000,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
        rememberLastPage: () => remember,
      }
    );

    function hover(target) {
      const event = new Event("pointermove");
      Object.assign(event, {
        pointerType: "mouse",
        clientX: 100,
        clientY: 100,
        ctrlKey: false,
        metaKey: false,
      });
      Object.defineProperty(event, "target", { value: target });
      doc.dispatchEvent(event);
    }

    const panel = host.root.children[0];
    const counter = panel.children[3].children[2];

    hover(target1);
    await new Promise((resolve) => setTimeout(resolve, 10));
    counter.dispatchEvent(new Event("click"));
    assert.equal(counter.firstElementChild.textContent, "2/2");

    engine.dismiss();
    hover(target2);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(counter.firstElementChild.textContent, "2/2");

    engine.dismiss();
    remember = false;
    hover(target2);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(counter.firstElementChild.textContent, "1/2");
  } finally {
    restore();
  }
});

test("clicking the favorite badge delegates the toggle and updates its state", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    const context = { id: "context" };
    let finishToggle;
    let toggleInput;
    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "favorite",
        resolveGallery: () => ({
          id: "favorite",
          context,
          items: [
            {
              originalUrl: "https://example.com/favorite.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 300,
                }),
            },
          ],
        }),
        loadMeta: () =>
          Promise.resolve({
            favorite: {
              count: 5,
              favorited: false,
              background: "rgb(1, 2, 3)",
            },
          }),
        toggleFavorite: (input) => {
          toggleInput = input;
          return new Promise((resolve) => (finishToggle = resolve));
        },
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          overlayDelay: 0,
          downloadNoticeMs: 1000,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const panel = host.root.children[0];
    const meta = panel.children[3].children[0];
    const badge = meta.children[0];
    assert.equal(badge.innerHTML, favoriteInactiveIcon);
    assert.equal(badge.children[0].textContent, "5");
    assert.equal(badge.getAttribute("aria-pressed"), "false");
    assert.equal(badge.dataset.favorited, "false");
    assert.equal(badge.dataset.favoriteAnim, undefined);

    badge.dispatchEvent(new Event("click"));
    const pendingBadge = meta.children[0];
    assert.equal(pendingBadge.disabled, true);
    assert.equal(pendingBadge.getAttribute("aria-busy"), "true");
    assert.equal(toggleInput.context, context);
    assert.equal(toggleInput.favorite.count, 5);

    finishToggle({ count: 6, favorited: true, background: "rgb(4, 5, 6)" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const updated = meta.children[0];
    assert.equal(updated.innerHTML, favoriteActiveIcon);
    assert.equal(updated.children[0].textContent, "6");
    assert.equal(updated.getAttribute("aria-pressed"), "true");
    assert.equal(updated.dataset.favorited, "true");
    assert.equal(updated.dataset.favoriteAnim, "like");
    assert.equal(updated.style.background, "rgb(4, 5, 6)");
    assert.equal(updated.disabled, false);
  } finally {
    restore();
  }
});

test("favorite changes from outside the preview reach the badge before loadMeta", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    let finishMeta;
    let notifyFavorite;
    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "external",
        resolveGallery: () => ({
          id: "external",
          items: [
            {
              originalUrl: "https://example.com/external.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 300,
                }),
            },
          ],
        }),
        loadMeta: () => new Promise((resolve) => (finishMeta = resolve)),
        subscribeFavorite(_context, _signal, onChange) {
          notifyFavorite = onChange;
          // The card's bookmark request can finish before details resolve.
          onChange({ count: 7, favorited: true });
        },
        toggleFavorite: async ({ favorite }) => favorite,
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          overlayDelay: 0,
          downloadNoticeMs: 1000,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, { pointerType: "mouse", clientX: 100, clientY: 100 });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 10));
    finishMeta({
      favorite: { count: 6, favorited: false, background: "rgb(1, 2, 3)" },
    });
    await new Promise((resolve) => setTimeout(resolve, 10));

    const panel = host.root.children[0];
    const meta = panel.children[3].children[0];
    assert.equal(meta.children[0].innerHTML, favoriteActiveIcon);
    assert.equal(meta.children[0].children[0].textContent, "7");
    assert.equal(meta.children[0].getAttribute("aria-pressed"), "true");

    notifyFavorite({ count: 6, favorited: false, background: "rgb(9, 9, 9)" });
    assert.equal(meta.children[0].innerHTML, favoriteInactiveIcon);
    assert.equal(meta.children[0].children[0].textContent, "6");
    assert.equal(meta.children[0].getAttribute("aria-pressed"), "false");
    assert.equal(meta.children[0].dataset.favorited, "false");
    assert.equal(meta.children[0].dataset.favoriteAnim, "unlike");
    assert.equal(meta.children[0].style.background, "rgb(9, 9, 9)");
  } finally {
    restore();
  }
});

test("known image dimensions size the preview before the image resolves", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    let finishImage;
    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "sized",
        resolveGallery: () => ({
          id: "sized",
          items: [
            {
              originalUrl: "https://example.com/sized.png",
              width: 640,
              height: 360,
              loadImage: () =>
                new Promise((resolve) => {
                  finishImage = resolve;
                }),
            },
          ],
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          overlayDelay: 0,
          downloadNoticeMs: 1000,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 10));

    const panel = host.root.children[0];
    const expected = calculatePosition(100, 100, 640, 360, 1280, 800);
    assert.equal(panel.style.getPropertyValue("width"), expected.width + "px");
    assert.equal(
      panel.style.getPropertyValue("height"),
      expected.height + "px"
    );
    assert.equal(panel.children[0].firstElementChild, null);
    // Known dimensions expand the window, so the center spinner is skipped and
    // only the top progress bar shows until the image decodes.
    assert.equal(panel.children[2].hidden, true);
    assert.equal(panel.children[4].hidden, false);

    finishImage(
      Object.assign(new FakeElement("img"), {
        naturalWidth: 640,
        naturalHeight: 360,
      })
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(panel.children[4].hidden, true);
    assert.equal(panel.style.getPropertyValue("width"), expected.width + "px");
    assert.equal(
      panel.style.getPropertyValue("height"),
      expected.height + "px"
    );
  } finally {
    restore();
  }
});

test("known dimensions reveal the page controls before the image resolves", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "sized",
        resolveGallery: () => ({
          id: "sized",
          items: [
            {
              originalUrl: "https://example.com/one.png",
              width: 640,
              height: 360,
              loadImage: () => new Promise(() => {}),
            },
            {
              originalUrl: "https://example.com/two.png",
              width: 640,
              height: 360,
              loadImage: () => new Promise(() => {}),
            },
          ],
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          overlayDelay: 0,
        }),
        subscribeSettings() {},
        download: async () => {},
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, { pointerType: "mouse", clientX: 100, clientY: 100 });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 10));

    const panel = host.root.children[0];
    const header = panel.children[3];
    const [, , counter, download] = header.children;
    assert.equal(header.hidden, false);
    assert.equal(counter.hidden, false);
    assert.equal(counter.firstElementChild.textContent, "1/2");
    assert.equal(download.hidden, false);
  } finally {
    restore();
  }
});

test("a page turn keeps the displayed image's ratio until the next image loads", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    const first = Object.assign(new FakeElement("img"), {
      naturalWidth: 360,
      naturalHeight: 480,
    });
    const second = Object.assign(new FakeElement("img"), {
      naturalWidth: 550,
      naturalHeight: 300,
    });
    let finishSecond;
    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "sized",
        resolveGallery: () => ({
          id: "sized",
          items: [
            {
              originalUrl: "https://example.com/first.png",
              width: 360,
              height: 480,
              loadImage: async () => first,
            },
            {
              originalUrl: "https://example.com/second.png",
              width: 550,
              height: 300,
              loadImage: () =>
                new Promise((resolve) => {
                  finishSecond = resolve;
                }),
            },
          ],
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          overlayDelay: 0,
        }),
        subscribeSettings() {},
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, { pointerType: "mouse", clientX: 100, clientY: 100 });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 0));

    const panel = host.root.children[0];
    const [stage, , , header] = panel.children;
    const [, , counter] = header.children;
    const firstBounds = calculatePosition(100, 100, 360, 480, 1280, 800);
    assert.equal(
      panel.style.getPropertyValue("width"),
      firstBounds.width + "px"
    );
    assert.equal(
      panel.style.getPropertyValue("height"),
      firstBounds.height + "px"
    );

    counter.dispatchEvent(new Event("click"));
    assert.equal(stage.firstElementChild, first);
    assert.equal(
      panel.style.getPropertyValue("width"),
      firstBounds.width + "px"
    );
    assert.equal(
      panel.style.getPropertyValue("height"),
      firstBounds.height + "px"
    );

    finishSecond(second);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const secondBounds = calculatePosition(100, 100, 550, 300, 1280, 800);
    assert.equal(stage.firstElementChild, second);
    assert.equal(
      panel.style.getPropertyValue("width"),
      secondBounds.width + "px"
    );
    assert.equal(
      panel.style.getPropertyValue("height"),
      secondBounds.height + "px"
    );
  } finally {
    restore();
  }
});

test("the long-press ring appears after half the hold delay, capped at 200 ms", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("img");
    target.dataset.id = "ring";
    createPreviewEngine(
      host,
      {
        findTarget: (t) => (t instanceof FakeElement ? t : null),
        getTargetId: (t) => t.dataset.id ?? null,
        resolveGallery: () => ({
          id: "ring",
          items: [
            {
              originalUrl: "https://example.com/a.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 400,
                }),
            },
          ],
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 400,
          overlayDelay: 0,
          downloadNoticeMs: 1000,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
      }
    );

    const panel = host.root.children[0];
    const press = host.root.children[1];
    const dispatch = (type, extra = {}) => {
      const event = new Event(type);
      Object.assign(event, {
        pointerType: "mouse",
        clientX: 100,
        clientY: 100,
        ctrlKey: false,
        metaKey: false,
        ...extra,
      });
      Object.defineProperty(event, "target", { value: target });
      doc.dispatchEvent(event);
    };

    dispatch("pointermove");
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(panel.hidden, false);

    dispatch("pointerdown", { button: 0 });
    assert.equal(press.hidden, true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(press.hidden, true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(press.hidden, true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(press.hidden, false);
    assert.equal(press.style.getPropertyValue("--hold-duration"), "200ms");

    doc.dispatchEvent(new Event("pointerup"));
    assert.equal(press.hidden, true);
  } finally {
    restore();
  }
});

test("download and custom media actions render sentToBrowser when handed off to the browser", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    target.dataset.id = "sent";
    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "sent",
        resolveGallery: () => ({
          id: "sent",
          items: [],
          resolveDownloadItem: async () => ({
            originalUrl: "https://example.com/sent.png",
            filename: "sent.png",
          }),
        }),
        renderCustomMedia: ({ container, onReady, setActions }) => {
          container.append(new FakeElement("canvas"));
          onReady(400, 300);
          setActions?.([
            {
              label: "downloadAnimated",
              async run() {
                return "sent";
              },
            },
          ]);
          return () => {};
        },
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 300,
          overlayDelay: 0,
          downloadNoticeMs: 20,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
        download: async () => "sent",
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const header = host.root.children[0].children[3];
    const actionBtn = header.children[3];
    const downloadBtn = header.children[4];

    actionBtn.dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(actionBtn.children[0].textContent, "sentToBrowser");

    downloadBtn.dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(downloadBtn.children[0].textContent, "sentToBrowser");

    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(actionBtn.children[0].textContent, "downloadAnimated");
    assert.equal(downloadBtn.children[0].textContent, "download");
  } finally {
    restore();
  }
});

test("disconnecting the hovered target during async resolveGallery dismisses the loading panel", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    let resolveGallery;
    createPreviewEngine(
      host,
      {
        findTarget: (element) => (element === target ? target : null),
        getTargetId: () => "disconnected",
        resolveGallery: () =>
          new Promise((resolve) => {
            resolveGallery = resolve;
          }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 300,
          overlayDelay: 0,
          downloadNoticeMs: 1000,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
      }
    );

    const panel = host.root.children[0];
    const loading = panel.children[2];
    const move = new Event("pointermove");
    Object.assign(move, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(panel.hidden, false);
    assert.equal(loading.hidden, false);

    target.isConnected = false;
    resolveGallery({
      id: "disconnected",
      items: [{ originalUrl: "https://example.com/gone.png" }],
    });
    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(panel.hidden, true);
    assert.equal(loading.hidden, true);
  } finally {
    restore();
  }
});

test("getFavoriteBadgeColor maps counts across default, custom, and empty tier configs", () => {
  assert.deepEqual(DEFAULT_FAVORITE_COLOR_CONFIG, {
    tiers: [
      { max: 1000, color: "#475569" },
      { max: 5000, color: "#15803d" },
      { max: 10000, color: "#1d4ed8" },
      { max: 50000, color: "#dc2626" },
    ],
    overflowColor: "#9f1239",
  });
  assert.equal(getFavoriteBadgeColor(0), "#475569");
  assert.equal(getFavoriteBadgeColor(1000), "#475569");
  assert.equal(getFavoriteBadgeColor(1001), "#15803d");
  assert.equal(getFavoriteBadgeColor(5000), "#15803d");
  assert.equal(getFavoriteBadgeColor(5001), "#1d4ed8");
  assert.equal(getFavoriteBadgeColor(10000), "#1d4ed8");
  assert.equal(getFavoriteBadgeColor(10001), "#dc2626");
  assert.equal(getFavoriteBadgeColor(50000), "#dc2626");
  assert.equal(getFavoriteBadgeColor(50001), "#9f1239");

  const custom = {
    tiers: [
      { max: 100, color: "#112233" },
      { max: 500, color: "#445566" },
    ],
    overflowColor: "#778899",
  };
  assert.equal(getFavoriteBadgeColor(0, custom), "#112233");
  assert.equal(getFavoriteBadgeColor(100, custom), "#112233");
  assert.equal(getFavoriteBadgeColor(101, custom), "#445566");
  assert.equal(getFavoriteBadgeColor(500, custom), "#445566");
  assert.equal(getFavoriteBadgeColor(501, custom), "#778899");

  // Empty tiers always use the custom overflowColor
  assert.equal(
    getFavoriteBadgeColor(0, { tiers: [], overflowColor: "#abcdef" }),
    "#abcdef"
  );
});

test("favorite badge computes background from favoriteColorTiers and updates live", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  let settings = {
    enablePreview: true,
    hoverDelay: 0,
    holdDelay: 100,
    overlayDelay: 0,
    downloadNoticeMs: 100,
    showFavoriteCount: true,
    favoriteColorTiers: {
      tiers: [
        { max: 100, color: "#112233" },
        { max: 500, color: "#445566" },
      ],
      overflowColor: "#aa00bb",
    },
  };
  let notifySettings;
  try {
    const target = new FakeElement("a");
    createPreviewEngine(
      host,
      {
        findTarget: (node) => (node === target ? target : null),
        getTargetId: () => "fav-color",
        resolveGallery: () => ({
          id: "fav-color",
          items: [
            {
              originalUrl: "https://example.com/fav-color.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 300,
                }),
            },
          ],
        }),
        loadMeta: async () => ({
          favorite: { count: 100, favorited: false },
        }),
        toggleFavorite: async ({ favorite }) => ({
          ...favorite,
          count: favorite.count + 1,
          favorited: !favorite.favorited,
        }),
      },
      i18n,
      {
        settings: () => settings,
        subscribeSettings: (listener) => {
          notifySettings = listener;
        },
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const panel = host.root.children[0];
    const meta = panel.children[3].children[0];
    assert.equal(meta.children[0].style.background, "#112233");

    // Crossing 100 -> 101 switches to tier 2 color
    meta.children[0].dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(meta.children[0].style.background, "#445566");

    // Deleting tiers or lowering max below 101 switches live to custom overflowColor
    settings = {
      ...settings,
      favoriteColorTiers: {
        tiers: [{ max: 50, color: "#112233" }],
        overflowColor: "#00cc88",
      },
    };
    notifySettings();
    assert.equal(meta.children[0].style.background, "#00cc88");
  } finally {
    restore();
  }
});

test("favorite badge renders custom favoriteIcon for inactive and active states", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    createPreviewEngine(
      host,
      {
        findTarget: (node) => (node === target ? target : null),
        getTargetId: () => "fav-icon",
        resolveGallery: () => ({
          id: "fav-icon",
          items: [
            {
              originalUrl: "https://example.com/fav-icon.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 300,
                }),
            },
          ],
        }),
        loadMeta: async () => ({
          favorite: { count: 42, favorited: false },
        }),
        toggleFavorite: async ({ favorite }) => ({
          ...favorite,
          count: favorite.count + 1,
          favorited: !favorite.favorited,
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 100,
          overlayDelay: 0,
          downloadNoticeMs: 100,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
        favoriteIcon: {
          inactive: `<svg data-state="inactive"></svg>`,
          active: `<svg data-state="active"></svg>`,
        },
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const panel = host.root.children[0];
    const meta = panel.children[3].children[0];
    assert.equal(
      meta.children[0].innerHTML,
      `<svg data-state="inactive"></svg>`
    );
    assert.equal(meta.children[0].children[0].textContent, "42");

    meta.children[0].dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(meta.children[0].innerHTML, `<svg data-state="active"></svg>`);
    assert.equal(meta.children[0].children[0].textContent, "43");
  } finally {
    restore();
  }
});

test("createPreviewSettings includes autoFavoriteOnDownload defaulting to false", () => {
  const fields = createPreviewSettings();
  const field = fields.find((f) => f.key === "autoFavoriteOnDownload");
  assert.ok(field);
  assert.equal(field.kind, "boolean");
  assert.equal(field.defaultValue, false);
  assert.equal(field.group, "preview");
});

test("autoFavoriteOnDownload triggers favorite once on download when enabled and not yet favorited", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    let favoriteState = { count: 10, favorited: false };
    let toggleCalls = 0;
    let settings = {
      enablePreview: true,
      hoverDelay: 0,
      holdDelay: 100,
      overlayDelay: 0,
      downloadNoticeMs: 100,
      showFavoriteCount: true,
      autoFavoriteOnDownload: false,
    };
    createPreviewEngine(
      host,
      {
        findTarget: (node) => (node === target ? target : null),
        getTargetId: () => "auto-fav",
        resolveGallery: () => ({
          id: "auto-fav",
          items: [
            {
              originalUrl: "https://example.com/auto-fav.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 300,
                }),
            },
          ],
        }),
        loadMeta: async () => ({ favorite: { ...favoriteState } }),
        toggleFavorite: async ({ favorite }) => {
          toggleCalls += 1;
          favoriteState = {
            ...favorite,
            count: favorite.count + (favorite.favorited ? -1 : 1),
            favorited: !favorite.favorited,
          };
          return favoriteState;
        },
      },
      i18n,
      {
        settings: () => settings,
        subscribeSettings() {},
        download: async () => "completed",
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const panel = host.root.children[0];
    const header = panel.children[3];
    const downloadBtn = header.children[3];

    // Disabled by default: downloading does not toggle favorite.
    downloadBtn.dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(toggleCalls, 0);
    assert.equal(favoriteState.favorited, false);

    // Enabled: downloading auto-favorites an unfavorited item.
    settings = { ...settings, autoFavoriteOnDownload: true };
    downloadBtn.dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(toggleCalls, 1);
    assert.equal(panel.hidden, false, "after ctrlD");
    assert.equal(favoriteState.favorited, true);
    assert.equal(favoriteState.count, 11);

    // Downloading again when already favorited does NOT unfavorite.
    downloadBtn.dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(toggleCalls, 1);
    assert.equal(favoriteState.favorited, true);
  } finally {
    restore();
  }
});

test("autoFavoriteOnDownload waits for pending loadMeta and works when showFavoriteCount is false", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    let resolveMeta;
    let toggleCalls = 0;
    const engine = createPreviewEngine(
      host,
      {
        findTarget: (node) => (node === target ? target : null),
        getTargetId: () => "auto-fav-delayed",
        resolveGallery: () => ({
          id: "auto-fav-delayed",
          items: [
            {
              originalUrl: "https://example.com/auto-fav-delayed.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 300,
                }),
            },
          ],
        }),
        loadMeta: (_target, _id, signal) =>
          new Promise((resolve) => {
            resolveMeta = (data) => resolve(signal.aborted ? null : data);
          }),
        toggleFavorite: async ({ favorite }) => {
          toggleCalls += 1;
          return { ...favorite, count: favorite.count + 1, favorited: true };
        },
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 100,
          overlayDelay: 0,
          downloadNoticeMs: 100,
          showFavoriteCount: false,
          autoFavoriteOnDownload: true,
        }),
        subscribeSettings() {},
        download: async () => "completed",
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const panel = host.root.children[0];
    const header = panel.children[3];
    const meta = header.children[0];
    const downloadBtn = header.children[3];

    downloadBtn.dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(toggleCalls, 0);
    engine.dismiss();

    resolveMeta({ favorite: { count: 5, favorited: false } });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(toggleCalls, 1);
    // Badge stays hidden because showFavoriteCount is false.
    assert.equal(meta.children.length, 0);
  } finally {
    restore();
  }
});

test("autoFavoriteOnDownload triggers on custom media action downloads", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    let toggleCalls = 0;
    createPreviewEngine(
      host,
      {
        findTarget: (node) => (node === target ? target : null),
        getTargetId: () => "auto-fav-media-action",
        resolveGallery: () => ({
          id: "auto-fav-media-action",
          items: [],
        }),
        loadMeta: async () => ({
          favorite: { count: 3, favorited: false },
        }),
        toggleFavorite: async ({ favorite }) => {
          toggleCalls += 1;
          return { ...favorite, count: favorite.count + 1, favorited: true };
        },
        renderCustomMedia: ({ onReady, setActions }) => {
          setActions?.([
            {
              label: "download",
              run: async () => "completed",
            },
          ]);
          onReady(300, 300);
          return () => {};
        },
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 100,
          overlayDelay: 0,
          downloadNoticeMs: 100,
          showFavoriteCount: true,
          autoFavoriteOnDownload: true,
        }),
        subscribeSettings() {},
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const panel = host.root.children[0];
    const header = panel.children[3];
    // Media action button is inserted before download button (index 3).
    const actionBtn = header.children[3];
    actionBtn.dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(toggleCalls, 1);
  } finally {
    restore();
  }
});

test("fullscreen preview toggles via Shift while Ctrl held or pinned, locks on entry, and closes on Esc or backdrop click", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    let pageCalls = 0;
    createPreviewEngine(
      host,
      {
        findTarget: (node) => (node === target ? target : null),
        getTargetId: () => "fs-1",
        resolveGallery: () => ({
          id: "fs-1",
          items: [
            {
              originalUrl: "https://example.com/fs-1.png",
              loadImage: async () => {
                pageCalls += 1;
                return Object.assign(new FakeElement("img"), {
                  naturalWidth: 800,
                  naturalHeight: 400,
                });
              },
            },
            {
              originalUrl: "https://example.com/fs-2.png",
              loadImage: async () => {
                pageCalls += 1;
                return Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 800,
                });
              },
            },
          ],
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 100,
          overlayDelay: 0,
          downloadNoticeMs: 100,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const panel = host.root.children[0];
    const stage = panel.children[0];
    const header = panel.children[3];
    const fullscreenToggle = header.children[1];
    const counter = header.children[2];
    assert.equal(panel.hidden, false);
    assert.equal(panel.classList.classes.has("fullscreen"), false);
    assert.equal(header.children.length, 4);
    assert.equal(fullscreenToggle.hidden, false);
    assert.equal(fullscreenToggle.innerHTML, fullscreenIcon);
    assert.equal(header.children.indexOf(fullscreenToggle), 1);
    assert.equal(header.children.indexOf(counter), 2);

    doc.dispatchEvent(
      Object.assign(new Event("keydown"), { key: "Shift", repeat: false })
    );
    assert.equal(panel.classList.classes.has("fullscreen"), false);

    doc.dispatchEvent(
      Object.assign(new Event("keydown"), { key: "Control", ctrlKey: true })
    );
    doc.dispatchEvent(
      Object.assign(new Event("keydown"), {
        key: "Shift",
        ctrlKey: true,
        repeat: false,
      })
    );
    assert.equal(panel.classList.classes.has("fullscreen"), true);
    assert.equal(header.children.length, 4);
    assert.equal(header.children[1], fullscreenToggle);
    assert.equal(fullscreenToggle.hidden, false);
    assert.equal(fullscreenToggle.innerHTML, exitFullscreenIcon);
    assert.equal(fullscreenToggle.title, "exitFullscreen");
    assert.equal(fullscreenToggle.getAttribute("aria-label"), "exitFullscreen");
    assert.equal(panel.style.getPropertyValue("--fullscreen-w"), "1280px");
    assert.equal(panel.style.getPropertyValue("--fullscreen-h"), "640px");

    doc.dispatchEvent(
      Object.assign(new Event("keyup"), { key: "Control", ctrlKey: false })
    );
    assert.equal(panel.hidden, false);
    assert.equal(panel.classList.classes.has("fullscreen"), true);

    const img = stage.firstElementChild;
    const imgClick = new Event("click", { bubbles: true });
    Object.defineProperty(imgClick, "target", { value: img });
    stage.dispatchEvent(imgClick);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(pageCalls, 2);
    assert.equal(panel.hidden, false);
    assert.equal(panel.classList.classes.has("fullscreen"), true);
    assert.equal(panel.style.getPropertyValue("--fullscreen-w"), "400px");
    assert.equal(panel.style.getPropertyValue("--fullscreen-h"), "800px");

    doc.dispatchEvent(
      Object.assign(new Event("keydown"), { key: "Shift", repeat: false })
    );
    assert.equal(panel.hidden, false);
    assert.equal(panel.classList.classes.has("fullscreen"), false);
    assert.equal(header.children.length, 4);
    assert.equal(header.children[1], fullscreenToggle);
    assert.equal(fullscreenToggle.hidden, false);
    assert.equal(fullscreenToggle.innerHTML, fullscreenIcon);
    assert.equal(fullscreenToggle.title, "fullscreen");
    assert.equal(fullscreenToggle.getAttribute("aria-label"), "fullscreen");
    assert.equal(panel.style.getPropertyValue("--fullscreen-w"), "");

    doc.dispatchEvent(
      Object.assign(new Event("keydown"), { key: "Shift", repeat: false })
    );
    assert.equal(panel.classList.classes.has("fullscreen"), true);
    const backdropClick = new Event("click", { bubbles: true });
    Object.defineProperty(backdropClick, "target", { value: stage });
    stage.dispatchEvent(backdropClick);
    assert.equal(panel.hidden, true);
    assert.equal(panel.classList.classes.has("fullscreen"), false);

    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));
    doc.dispatchEvent(
      Object.assign(new Event("keydown"), {
        key: "Shift",
        ctrlKey: true,
        repeat: false,
      })
    );
    assert.equal(panel.hidden, false);
    assert.equal(panel.classList.classes.has("fullscreen"), true);
    doc.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" }));
    assert.equal(panel.hidden, true);
    assert.equal(panel.classList.classes.has("fullscreen"), false);
    assert.equal(fullscreenToggle.hidden, false);
    assert.equal(fullscreenToggle.innerHTML, fullscreenIcon);
    assert.equal(fullscreenToggle.title, "fullscreen");
    assert.equal(fullscreenToggle.getAttribute("aria-label"), "fullscreen");

    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(fullscreenToggle.hidden, false);
    assert.equal(fullscreenToggle.title, "fullscreen");
    assert.equal(fullscreenToggle.getAttribute("aria-label"), "fullscreen");
    fullscreenToggle.dispatchEvent(new Event("click"));
    assert.equal(panel.classList.classes.has("fullscreen"), true);
    assert.equal(header.children.length, 4);
    assert.equal(header.children[1], fullscreenToggle);
    assert.equal(fullscreenToggle.hidden, false);
    assert.equal(fullscreenToggle.isConnected, true);
    assert.equal(fullscreenToggle.innerHTML, exitFullscreenIcon);
    assert.equal(fullscreenToggle.title, "exitFullscreen");
    assert.equal(fullscreenToggle.getAttribute("aria-label"), "exitFullscreen");
    fullscreenToggle.dispatchEvent(new Event("click"));
    assert.equal(panel.hidden, false);
    assert.equal(panel.classList.classes.has("fullscreen"), false);
    assert.equal(fullscreenToggle.hidden, false);
    assert.equal(fullscreenToggle.isConnected, true);
    assert.equal(fullscreenToggle.innerHTML, fullscreenIcon);
    assert.equal(fullscreenToggle.title, "fullscreen");
    assert.equal(fullscreenToggle.getAttribute("aria-label"), "fullscreen");
    assert.equal(header.children.length, 4);
    assert.equal(header.children.indexOf(fullscreenToggle), 1);
    assert.equal(header.children.indexOf(counter), 2);
  } finally {
    restore();
  }
});

test("autoFavoriteOnDownload deduplicates in-flight requests across reopened sessions for the same gallery", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    let favoriteState = { count: 10, favorited: false };
    let toggleCalls = 0;
    let resolveToggle;
    const engine = createPreviewEngine(
      host,
      {
        findTarget: (node) => (node === target ? target : null),
        getTargetId: () => "auto-fav-reopen",
        resolveGallery: () => ({
          id: "auto-fav-reopen",
          items: [
            {
              originalUrl: "https://example.com/auto-fav-reopen.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 300,
                }),
            },
          ],
        }),
        loadMeta: async () => ({ favorite: { ...favoriteState } }),
        toggleFavorite: ({ favorite }) => {
          toggleCalls += 1;
          return new Promise((resolve) => {
            resolveToggle = () => {
              favoriteState = {
                ...favorite,
                count: favorite.count + 1,
                favorited: true,
              };
              resolve(favoriteState);
            };
          });
        },
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 100,
          overlayDelay: 0,
          downloadNoticeMs: 100,
          showFavoriteCount: true,
          autoFavoriteOnDownload: true,
        }),
        subscribeSettings() {},
        download: async () => "completed",
      }
    );

    const hover = () => {
      const move = new Event("pointermove");
      Object.assign(move, {
        pointerType: "mouse",
        clientX: 100,
        clientY: 100,
        ctrlKey: false,
        metaKey: false,
      });
      Object.defineProperty(move, "target", { value: target });
      doc.dispatchEvent(move);
    };

    const panel = host.root.children[0];
    const header = panel.children[3];
    const meta = header.children[0];
    const downloadBtn = header.children[3];

    // Open session 1 and start download -> triggers 1 in-flight toggleFavorite.
    hover();
    await new Promise((resolve) => setTimeout(resolve, 20));
    downloadBtn.dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(toggleCalls, 1);

    // Dismiss and immediately re-open session 2 for the same gallery while request is still in-flight.
    engine.dismiss();
    hover();
    await new Promise((resolve) => setTimeout(resolve, 20));
    downloadBtn.dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(toggleCalls, 1);

    // Once the first request resolves, session 2's badge syncs to favorited.
    resolveToggle();
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(meta.children[0].getAttribute("aria-pressed"), "true");
  } finally {
    restore();
  }
});

test("download shortcut triggers on Ctrl+D and on D in pinned mode, blocks browser bookmark, and triggers autoFavoriteOnDownload", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    const downloads = [];
    let favoriteState = { count: 10, favorited: false };
    let toggleCalls = 0;
    createPreviewEngine(
      host,
      {
        findTarget: (node) => (node === target ? target : null),
        getTargetId: () => "dl-shortcut",
        resolveGallery: () => ({
          id: "dl-shortcut",
          items: [
            {
              originalUrl: "https://example.com/dl-shortcut.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 300,
                }),
            },
          ],
        }),
        loadMeta: async () => ({ favorite: { ...favoriteState } }),
        toggleFavorite: async ({ favorite }) => {
          toggleCalls += 1;
          favoriteState = { count: favorite.count + 1, favorited: true };
          return favoriteState;
        },
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 20,
          overlayDelay: 0,
          downloadNoticeMs: 10,
          showFavoriteCount: true,
          autoFavoriteOnDownload: true,
        }),
        subscribeSettings() {},
        download: async (file) => {
          downloads.push(file.url);
          return "completed";
        },
      }
    );

    const move = new Event("pointermove");
    Object.assign(move, {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 20));

    const panel = host.root.children[0];
    const header = panel.children[3];
    const downloadBtn = header.children[3];
    assert.equal(downloadBtn.title, "downloadTooltip");
    assert.equal(downloadBtn.getAttribute("aria-label"), "downloadTooltip");

    // Plain D without Ctrl or pinned mode does nothing and does not preventDefault.
    const plainD = Object.assign(new Event("keydown", { cancelable: true }), {
      key: "d",
      repeat: false,
    });
    doc.dispatchEvent(plainD);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(plainD.defaultPrevented, false);
    assert.deepEqual(downloads, []);
    assert.equal(toggleCalls, 0);

    // Ctrl+D triggers download, auto-favorite, and prevents browser bookmark shortcut.
    const ctrlD = Object.assign(new Event("keydown", { cancelable: true }), {
      key: "d",
      ctrlKey: true,
      repeat: false,
    });
    doc.dispatchEvent(ctrlD);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(ctrlD.defaultPrevented, true);
    assert.deepEqual(downloads, ["https://example.com/dl-shortcut.png"]);
    assert.equal(toggleCalls, 1);

    // Release Ctrl and enter one-handed pinned mode, then press D.
    doc.dispatchEvent(
      Object.assign(new Event("keyup"), { key: "Control", ctrlKey: false })
    );
    const down = new Event("pointerdown");
    Object.assign(down, { pointerType: "mouse", button: 0 });
    Object.defineProperty(down, "target", { value: target });
    doc.dispatchEvent(down);
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(panel.hidden, false);
    assert.equal(panel.classList.classes.has("interactive"), true);

    const pinnedD = Object.assign(new Event("keydown", { cancelable: true }), {
      key: "D",
      repeat: false,
    });
    doc.dispatchEvent(pinnedD);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(pinnedD.defaultPrevented, true);
    assert.deepEqual(downloads, [
      "https://example.com/dl-shortcut.png",
      "https://example.com/dl-shortcut.png",
    ]);
    // Already favorited after first download, so toggleFavorite is not called again.
    assert.equal(toggleCalls, 1);
  } finally {
    restore();
  }
});

test("isLongImage, calculatePreviewLayout, and calculateFullscreenSize handle vertical long images cleanly", () => {
  // Normal portraits (9:16, 9:21) and short narrow images do not trigger long-image mode
  assert.equal(isLongImage(1080, 1920, 800, 3), false);
  assert.equal(isLongImage(1080, 2400, 800, 3), false);
  assert.equal(isLongImage(100, 400, 800, 3), false);
  assert.equal(isLongImage(800, 2400, 800, 3), true);
  assert.equal(isLongImage(800, 2100, 800, 3), false);
  assert.equal(isLongImage(800, 2100, 800, 2.5), true);

  // Hover preview opens a readable top-aligned viewport without upscaling past naturalWidth
  const hoverBounds = calculatePreviewLayout(200, 700, 800, 4000, 1280, 800, 3);
  assert.deepEqual(hoverBounds, {
    left: 220,
    top: 0,
    width: 800,
    height: 800,
    longImage: true,
  });

  // >= 1024px: min(naturalWidth, 0.4 * vw)
  assert.deepEqual(calculateFullscreenSize(800, 4000, 1280, 800, 3), {
    width: 512,
    height: 2560,
    longImage: true,
  });
  assert.deepEqual(calculateFullscreenSize(600, 3000, 1920, 1080, 3), {
    width: 600,
    height: 3000,
    longImage: true,
  });

  // >= 768px: min(naturalWidth, 0.6 * vw)
  assert.deepEqual(calculateFullscreenSize(1000, 4000, 800, 1200, 3), {
    width: 480,
    height: 1920,
    longImage: true,
  });

  // >= 640px: min(naturalWidth, 0.8 * vw)
  assert.deepEqual(calculateFullscreenSize(1000, 4000, 700, 900, 3), {
    width: 560,
    height: 2240,
    longImage: true,
  });

  // < 640px: min(naturalWidth, vw)
  assert.deepEqual(calculateFullscreenSize(1000, 4000, 500, 900, 3), {
    width: 500,
    height: 2000,
    longImage: true,
  });
});

test("createPreviewSettings exposes longImageAspectRatio in advanced settings", () => {
  const fields = createPreviewSettings();
  const field = fields.find((f) => f.key === "longImageAspectRatio");
  assert.ok(field);
  assert.equal(field.kind, "number");
  assert.equal(field.defaultValue, 3);
  assert.equal(field.min, 2.5);
  assert.equal(field.section, "advanced");
  assert.equal(field.group, "preview");
});

test("long image preview scrolls vertically on wheel and Up/Down while Left/Right turns pages", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    createPreviewEngine(
      host,
      {
        findTarget: (node) => (node === target ? target : null),
        getTargetId: () => "long-1",
        resolveGallery: async () => ({
          id: "long-1",
          items: [
            {
              originalUrl: "https://example.com/p0.jpg",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 800,
                  naturalHeight: 4000,
                }),
            },
            {
              originalUrl: "https://example.com/p1.jpg",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 800,
                  naturalHeight: 600,
                }),
            },
          ],
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 300,
          overlayDelay: 150,
          downloadNoticeMs: 1000,
          showFavoriteCount: false,
          longImageAspectRatio: 3,
        }),
        subscribeSettings: () => () => {},
      }
    );

    const panel = host.root.children[0];
    const stage = panel.children[0];
    stage.scrollTop = 0;
    stage.scrollHeight = 4000;
    stage.clientHeight = 800;
    const header = panel.children[3];
    const meta = header.children[0];
    const counter = header.children[2];
    const pageNumber = counter.children[0];

    const move = Object.assign(new Event("pointermove"), {
      pointerType: "mouse",
      clientX: 200,
      clientY: 700,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: target });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 25));

    assert.equal(panel.hidden, false);
    assert.equal(panel.dataset.longImage, "true");
    assert.equal(meta.children.length, 1);
    assert.equal(meta.children[0].dataset.longImageBadge, "true");
    assert.equal(meta.children[0].textContent, "longImage");
    assert.equal(meta.children[0].style.background, "rgb(14, 116, 144)");
    assert.equal(panel.style.getPropertyValue("width"), "800px");
    assert.equal(panel.style.getPropertyValue("height"), "800px");
    assert.equal(pageNumber.textContent, "1/2");

    // Pin via Shift fullscreen (1280x800 >= 1024 -> 0.4 * 1280 = 512px)
    doc.dispatchEvent(
      Object.assign(new Event("keydown"), {
        key: "Shift",
        ctrlKey: true,
        repeat: false,
      })
    );
    assert.equal(panel.classList.classes.has("fullscreen"), true);
    assert.equal(panel.dataset.longImage, "true");
    assert.equal(panel.style.getPropertyValue("--fullscreen-w"), "512px");
    assert.equal(stage.scrollTop, 0);

    // Wheel scrolls vertically without turning pages, clamping at bounds
    const wheelDown = Object.assign(new Event("wheel", { cancelable: true }), {
      deltaY: 500,
      deltaMode: 0,
    });
    doc.dispatchEvent(wheelDown);
    assert.equal(wheelDown.defaultPrevented, true);
    assert.equal(stage.scrollTop, 500);
    assert.equal(pageNumber.textContent, "1/2");

    // ArrowDown / ArrowUp / End scroll without turning pages
    doc.dispatchEvent(
      Object.assign(new Event("keydown", { cancelable: true }), {
        key: "ArrowDown",
      })
    );
    assert.equal(stage.scrollTop, 660);
    doc.dispatchEvent(
      Object.assign(new Event("keydown", { cancelable: true }), {
        key: "ArrowUp",
      })
    );
    assert.equal(stage.scrollTop, 500);
    doc.dispatchEvent(
      Object.assign(new Event("keydown", { cancelable: true }), {
        key: "End",
      })
    );
    assert.equal(stage.scrollTop, 3200);
    assert.equal(pageNumber.textContent, "1/2");

    // Scrolling further past bottom stops at bottom without turning page
    doc.dispatchEvent(
      Object.assign(new Event("wheel", { cancelable: true }), {
        deltaY: 300,
        deltaMode: 0,
      })
    );
    assert.equal(stage.scrollTop, 3200);
    assert.equal(pageNumber.textContent, "1/2");

    // ArrowRight turns to page 2 (non-long image) and resets scrollTop
    doc.dispatchEvent(
      Object.assign(new Event("keydown", { cancelable: true }), {
        key: "ArrowRight",
      })
    );
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(pageNumber.textContent, "2/2");
    assert.equal(panel.dataset.longImage, "false");
    assert.equal(meta.children.length, 0);
    assert.equal(stage.scrollTop, 0);

    // On non-long page, wheel turns back to page 1 normally
    doc.dispatchEvent(
      Object.assign(new Event("wheel", { cancelable: true }), {
        deltaY: -100,
        deltaMode: 0,
      })
    );
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(pageNumber.textContent, "1/2");
    assert.equal(panel.dataset.longImage, "true");
    assert.equal(meta.children.length, 1);
    assert.equal(meta.children[0].dataset.longImageBadge, "true");
  } finally {
    restore();
  }
});

test("pending previews follow same-id swaps and show late favorites after null metadata", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const first = new FakeElement("img");
    const second = new FakeElement("video");
    const third = new FakeElement("img");
    const pending = Promise.withResolvers();
    const resolved = [];
    let notify;
    createPreviewEngine(
      host,
      {
        findTarget: (el) => el,
        getTargetId: () => "live",
        async resolveGallery(el) {
          resolved.push(el);
          if (el === second) await pending.promise;
          return {
            id: "live",
            items: [
              {
                originalUrl: "https://example.com/live.jpg",
                loadImage: async () =>
                  Object.assign(new FakeElement("img"), {
                    naturalWidth: 200,
                    naturalHeight: 200,
                  }),
              },
            ],
          };
        },
        loadMeta: async () => null,
        subscribeFavorite(_context, _signal, onChange) {
          notify = onChange;
        },
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          showFavoriteCount: true,
        }),
        subscribeSettings() {},
      }
    );
    const move = (target) => {
      const event = Object.assign(new Event("pointermove"), {
        pointerType: "mouse",
        clientX: 100,
        clientY: 100,
      });
      Object.defineProperty(event, "target", { value: target });
      doc.dispatchEvent(event);
    };
    move(first);
    first.isConnected = false;
    move(second);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.deepEqual(resolved, [second]);
    second.isConnected = false;
    move(third);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.deepEqual(resolved, [second, third]);
    pending.resolve();
    await new Promise((resolve) => setTimeout(resolve, 10));
    notify({ count: 42, favorited: false });
    const panel = host.root.children[0];
    assert.equal(panel.hidden, false);
    const meta = panel.children[3].children[0];
    assert.equal(meta.children[0].children[0].textContent, "42");
  } finally {
    restore();
  }
});

test("pointermove caches repeated target hits and keeps session across same-id node swap", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const container = new FakeElement("div");
    const imgTarget = new FakeElement("img");
    const videoTarget = new FakeElement("video");
    container.append(imgTarget);
    let activeTarget = imgTarget;
    let findTargetCalls = 0;
    let resolveGalleryCalls = 0;

    createPreviewEngine(
      host,
      {
        findTarget(el) {
          findTargetCalls += 1;
          return el === imgTarget || el === videoTarget ? el : null;
        },
        getTargetId(el) {
          return el === imgTarget || el === videoTarget ? "same-id" : null;
        },
        resolveGallery() {
          resolveGalleryCalls += 1;
          return {
            id: "g-swap",
            items: [
              {
                originalUrl: "https://example.com/live.jpg",
                loadImage: async () =>
                  Object.assign(new FakeElement("img"), {
                    naturalWidth: 200,
                    naturalHeight: 200,
                  }),
              },
            ],
          };
        },
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 450,
          overlayDelay: 150,
          downloadNoticeMs: 1500,
          showFavoriteCount: false,
        }),
        subscribeSettings: () => () => {},
      }
    );

    const move = (el, x, y) => {
      const event = Object.assign(new Event("pointermove"), {
        pointerType: "mouse",
        clientX: x,
        clientY: y,
        ctrlKey: false,
        metaKey: false,
      });
      Object.defineProperty(event, "target", { value: el });
      doc.dispatchEvent(event);
    };

    move(activeTarget, 100, 100);
    move(activeTarget, 102, 102);
    move(activeTarget, 105, 105);
    assert.equal(findTargetCalls, 1);

    await new Promise((r) => setTimeout(r, 15));
    assert.equal(resolveGalleryCalls, 1);

    // Replace img with video inside the same container keeping the same targetId
    imgTarget.remove();
    imgTarget.isConnected = false;
    container.append(videoTarget);
    activeTarget = videoTarget;
    move(activeTarget, 106, 106);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(resolveGalleryCalls, 1);
  } finally {
    restore();
  }
});

test("createLongImageEdgeTurn strips edge/turn inertia and turns on next gesture", () => {
  const controller = createLongImageEdgeTurn();
  let now = 1_000;

  // Scrolling onto bottom edge starts edge inertia blocking without turning
  let res = controller.stepWheel({
    deltaY: 400,
    scrollTop: 2_900,
    maxScroll: 3_200,
    canTurn: true,
    now,
  });
  assert.deepEqual(res, { scrollDelta: 400, turn: 0 });

  // Long decaying trackpad inertia tail (< 150ms apart) is absorbed without turning
  for (const dy of [120, 90, 60, 40, 25, 15, 8, 4]) {
    now += 40;
    res = controller.stepWheel({
      deltaY: dy,
      scrollTop: 3_200,
      maxScroll: 3_200,
      canTurn: true,
      now,
    });
    assert.deepEqual(res, { scrollDelta: 0, turn: 0 });
  }

  // Next scroll after gesture gap immediately turns and starts turn inertia filter
  now += LONG_IMAGE_GESTURE_GAP_MS;
  res = controller.stepWheel({
    deltaY: 30,
    scrollTop: 3_200,
    maxScroll: 3_200,
    canTurn: true,
    now,
  });
  assert.deepEqual(res, { scrollDelta: 0, turn: 1 });

  // Trailing events in same direction are consumed
  now += 30;
  assert.equal(controller.consumeTurnInertia(20, now), true);
  now += 30;
  assert.equal(controller.consumeTurnInertia(8, now), true);

  // Opposite direction immediately releases turn inertia filter
  now += 20;
  assert.equal(controller.consumeTurnInertia(-10, now), false);

  // After turn inertia gap, new same-direction scroll is also released
  res = controller.stepWheel({
    deltaY: 50,
    scrollTop: 3_200,
    maxScroll: 3_200,
    canTurn: true,
    now,
  });
  assert.deepEqual(res, { scrollDelta: 0, turn: 1 });
  now += LONG_IMAGE_GESTURE_GAP_MS;
  assert.equal(controller.consumeTurnInertia(50, now), false);

  // Re-acceleration after inertia decay triggers turn immediately without waiting for gap
  res = controller.stepWheel({
    deltaY: 40,
    scrollTop: 3_000,
    maxScroll: 3_200,
    canTurn: true,
    now,
  });
  assert.deepEqual(res, { scrollDelta: 40, turn: 0 });
  // Reach bottom edge
  now += 20;
  res = controller.stepWheel({
    deltaY: 200,
    scrollTop: 3_040,
    maxScroll: 3_200,
    canTurn: true,
    now,
  });
  assert.deepEqual(res, { scrollDelta: 200, turn: 0 });
  // Decay tail down to 2
  for (const dy of [80, 30, 8, 2]) {
    now += 20;
    res = controller.stepWheel({
      deltaY: dy,
      scrollTop: 3_200,
      maxScroll: 3_200,
      canTurn: true,
      now,
    });
    assert.deepEqual(res, { scrollDelta: 0, turn: 0 });
  }
  // Sharp jump back up to 25 triggers immediate turn
  now += 20;
  res = controller.stepWheel({
    deltaY: 25,
    scrollTop: 3_200,
    maxScroll: 3_200,
    canTurn: true,
    now,
  });
  assert.deepEqual(res, { scrollDelta: 0, turn: 1 });

  // Opposite scroll at edge cancels block and scrolls back immediately
  now += LONG_IMAGE_GESTURE_GAP_MS;
  res = controller.stepWheel({
    deltaY: -100,
    scrollTop: 3_200,
    maxScroll: 3_200,
    canTurn: true,
    now,
  });
  assert.deepEqual(res, { scrollDelta: -100, turn: 0 });

  // canTurn: false never turns at edge
  res = controller.stepWheel({
    deltaY: 100,
    scrollTop: 3_200,
    maxScroll: 3_200,
    canTurn: false,
    now,
  });
  assert.deepEqual(res, { scrollDelta: 0, turn: 0 });
});

test("long image preview turns on next gesture after edge inertia and remembers scroll position", async () => {
  const originalNow = Date.now;
  let now = 10_000;
  Date.now = () => now;
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    createPreviewEngine(
      host,
      {
        findTarget: (node) => (node === target ? target : null),
        getTargetId: () => "long-mem",
        resolveGallery: async () => ({
          id: "long-mem",
          items: [
            {
              originalUrl: "https://example.com/long-0.jpg",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 800,
                  naturalHeight: 4000,
                }),
            },
            {
              originalUrl: "https://example.com/normal-1.jpg",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 800,
                  naturalHeight: 600,
                }),
            },
          ],
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 300,
          overlayDelay: 150,
          downloadNoticeMs: 1000,
          showFavoriteCount: false,
          longImageAspectRatio: 3,
        }),
        subscribeSettings: () => () => {},
      }
    );

    const panel = host.root.children[0];
    const stage = panel.children[0];
    const header = panel.children[3];
    const counter = header.children[2];
    const pageNumber = counter.children[0];
    assert.equal(panel.children.length, 5);
    stage.scrollTop = 0;
    stage.scrollHeight = 4000;
    stage.clientHeight = 800;

    const hoverOpen = async () => {
      const move = Object.assign(new Event("pointermove"), {
        pointerType: "mouse",
        clientX: 200,
        clientY: 700,
        ctrlKey: false,
        metaKey: false,
      });
      Object.defineProperty(move, "target", { value: target });
      doc.dispatchEvent(move);
      await new Promise((resolve) => setTimeout(resolve, 25));
    };

    const wheel = (deltaY) => {
      doc.dispatchEvent(
        Object.assign(new Event("wheel", { cancelable: true }), {
          deltaY,
          deltaMode: 0,
          ctrlKey: true,
        })
      );
    };

    await hoverOpen();
    assert.equal(pageNumber.textContent, "1/2");

    // Scroll to mid-position, turn to page 2 and back -> restores scrollTop
    wheel(1200);
    assert.equal(stage.scrollTop, 1200);

    doc.dispatchEvent(
      Object.assign(new Event("keydown", { cancelable: true }), {
        key: "ArrowRight",
        ctrlKey: true,
      })
    );
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(pageNumber.textContent, "2/2");
    assert.equal(stage.scrollTop, 0);

    doc.dispatchEvent(
      Object.assign(new Event("keydown", { cancelable: true }), {
        key: "ArrowLeft",
        ctrlKey: true,
      })
    );
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(pageNumber.textContent, "1/2");
    assert.equal(stage.scrollTop, 1200);

    // Fullscreen toggle preserves scrollTop
    doc.dispatchEvent(
      Object.assign(new Event("keydown", { cancelable: true }), {
        key: "Shift",
        ctrlKey: true,
        repeat: false,
      })
    );
    assert.equal(panel.classList.classes.has("fullscreen"), true);
    assert.equal(stage.scrollTop, 1200);

    // Dismiss and reopen restores last viewed scrollTop
    doc.dispatchEvent(
      Object.assign(new Event("keydown", { cancelable: true }), {
        key: "Escape",
      })
    );
    assert.equal(panel.hidden, true);
    await hoverOpen();
    assert.equal(pageNumber.textContent, "1/2");
    assert.equal(stage.scrollTop, 1200);

    // Scroll to bottom -> immediate inertia events are absorbed without turning
    wheel(2000);
    assert.equal(stage.scrollTop, 3200);
    assert.equal(pageNumber.textContent, "1/2");
    for (const dy of [150, 80, 30, 10]) {
      now += 40;
      wheel(dy);
      assert.equal(pageNumber.textContent, "1/2");
    }

    // Single scroll after gesture gap immediately switches to page 2
    now += LONG_IMAGE_GESTURE_GAP_MS;
    wheel(40);
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(pageNumber.textContent, "2/2");

    // Post-turn inertia absorbs trailing events even on normal page 2
    now += 40;
    wheel(30);
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(pageNumber.textContent, "2/2");

    // Return to page 1 (restores bottom 3200), jump to top, wait gap, turn back on single scroll
    now += LONG_IMAGE_GESTURE_GAP_MS;
    wheel(-100);
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(pageNumber.textContent, "1/2");
    assert.equal(stage.scrollTop, 3200);

    doc.dispatchEvent(
      Object.assign(new Event("keydown", { cancelable: true }), {
        key: "Home",
        ctrlKey: true,
      })
    );
    assert.equal(stage.scrollTop, 0);
    now += 40;
    wheel(-80);
    assert.equal(pageNumber.textContent, "1/2");

    now += LONG_IMAGE_GESTURE_GAP_MS;
    wheel(-40);
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(pageNumber.textContent, "2/2");
  } finally {
    Date.now = originalNow;
    restore();
  }
});

test("per-page badges, generated download progress, and custom media click-to-turn work together", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const thumb = new FakeElement("img");
    thumb.naturalWidth = 400;
    thumb.naturalHeight = 300;
    let progressCallback;
    let failVideo;
    let renderedPage;
    let disposeCount = 0;

    createPreviewEngine(
      host,
      {
        findTarget: (el) => (el === thumb ? thumb : null),
        getTargetId: () => "mixed-1",
        resolveGallery: () => ({
          id: "mixed-1",
          customMediaPaging: true,
          items: [
            {
              originalUrl: "https://video.twimg.com/tweet_video/clip.mp4",
              previewUrl: "https://pbs.twimg.com/tweet_video_thumb/clip.jpg",
              loadImage: async () => undefined,
              badges: [{ text: "GIF", background: "rgb(14, 116, 144)" }],
              width: 400,
              height: 300,
            },
            {
              originalUrl: "https://pbs.twimg.com/media/still.jpg?name=orig",
              width: 500,
              height: 400,
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 500,
                  naturalHeight: 400,
                }),
            },
          ],
        }),
        renderCustomMedia({ pageIndex, container, onReady, onError }) {
          failVideo = onError;
          renderedPage = pageIndex;
          if (pageIndex !== 0) return false;
          const video = new FakeElement("video");
          container.replaceChildren(video);
          onReady(400, 300);
          return () => {
            disposeCount += 1;
          };
        },
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 450,
          overlayDelay: 150,
          downloadNoticeMs: 1500,
          showFavoriteCount: false,
        }),
        subscribeSettings: () => () => {},
        download(_input, onProgress) {
          progressCallback = onProgress;
          return new Promise(() => {});
        },
      }
    );

    const move = Object.assign(new Event("pointermove"), {
      pointerType: "mouse",
      clientX: 100,
      clientY: 100,
      ctrlKey: false,
      metaKey: false,
    });
    Object.defineProperty(move, "target", { value: thumb });
    doc.dispatchEvent(move);
    await new Promise((resolve) => setTimeout(resolve, 25));

    const panel = host.root.children[0];
    const custom = panel.children[1];
    const header = panel.children[3];
    const meta = header.children[0];
    const downloadButton = header.children[3];

    assert.equal(renderedPage, 0);
    assert.deepEqual(
      meta.children.map((badge) => badge.textContent),
      ["GIF"]
    );

    // Generated download progress drives main button background-size
    downloadButton.dispatchEvent(new Event("click"));
    assert.equal(typeof progressCallback, "function");
    progressCallback({
      status: "downloading",
      progress: 63,
      loaded: 0,
      total: null,
    });
    assert.equal(
      downloadButton.style.getPropertyValue("background-size"),
      "63% 100%"
    );

    // Clicking the custom media element turns to page 2 and clears GIF badge
    const click = new Event("click");
    Object.defineProperty(click, "target", { value: custom.firstElementChild });
    custom.dispatchEvent(click);
    await new Promise((resolve) => setTimeout(resolve, 25));

    assert.equal(renderedPage, 1);
    assert.equal(disposeCount, 1);
    assert.equal(meta.children.length, 0);

    // Return to the GIF, whose poster failed while the video was playing.
    header.children[2].dispatchEvent(new Event("click"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(custom.hidden, false);
    failVideo();
    const loading = panel.children[2];
    assert.equal(loading.hidden, false);
    assert.equal(loading.children[1].hidden, false);
  } finally {
    restore();
  }
});

test("renderLoopingVideo fires onError once for post-playback errors and ignores errors after dispose", async () => {
  const listeners = new Map();
  let errorCount = 0;
  let readyCount = 0;
  const video = {
    muted: false,
    loop: false,
    playsInline: false,
    preload: "",
    draggable: true,
    disablePictureInPicture: false,
    src: "",
    videoWidth: 320,
    videoHeight: 240,
    readyState: 4,
    parentElement: null,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    load() {},
    play() {
      return Promise.resolve();
    },
    pause() {},
    removeAttribute(name) {
      if (name === "src") this.src = "";
    },
    remove() {
      this.parentElement = null;
    },
  };
  const container = {
    ownerDocument: {
      createElement: () => video,
      defaultView: {
        setTimeout: globalThis.setTimeout.bind(globalThis),
        clearTimeout: globalThis.clearTimeout.bind(globalThis),
      },
    },
    append(node) {
      node.parentElement = this;
    },
  };

  const controller = new AbortController();
  const dispose = renderLoopingVideo(
    container,
    "https://video.twimg.com/tweet_video/test.mp4",
    controller.signal,
    () => {
      readyCount += 1;
    },
    () => {
      errorCount += 1;
    }
  );
  for (const fn of listeners.get("canplaythrough") ?? []) fn();
  await Promise.resolve();
  assert.equal(readyCount, 1);
  assert.equal(errorCount, 0);

  for (const fn of listeners.get("error") ?? []) fn();
  for (const fn of listeners.get("error") ?? []) fn();
  assert.equal(errorCount, 1);

  assert.equal(typeof dispose, "function");
  dispose();
  for (const fn of listeners.get("error") ?? []) fn();
  assert.equal(errorCount, 1);
});

test("holding Alt hides preview chrome, suppresses browser/page Alt defaults while open, keeps shortcuts, and resets cleanly", async () => {
  const { FakeElement, doc, host, i18n, restore } = createPreviewEnv();
  try {
    const target = new FakeElement("a");
    const downloads = [];
    const blurred = [];
    const dispatchKey = (type, props) => {
      let stopped = false;
      const event = Object.assign(new Event(type, { cancelable: true }), props);
      event.stopPropagation = () => {
        stopped = true;
      };
      doc.dispatchEvent(event);
      return { prevented: event.defaultPrevented, stopped };
    };

    createPreviewEngine(
      host,
      {
        findTarget: (node) => (node === target ? target : null),
        getTargetId: () => "alt-clean-view",
        resolveGallery: () => ({
          id: "alt-clean-view",
          items: [
            {
              originalUrl: "https://example.com/alt-1.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 300,
                }),
            },
            {
              originalUrl: "https://example.com/alt-2.png",
              loadImage: async () =>
                Object.assign(new FakeElement("img"), {
                  naturalWidth: 400,
                  naturalHeight: 300,
                }),
            },
          ],
        }),
      },
      i18n,
      {
        settings: () => ({
          enablePreview: true,
          hoverDelay: 0,
          holdDelay: 20,
          overlayDelay: 0,
          downloadNoticeMs: 10,
          showFavoriteCount: false,
        }),
        subscribeSettings() {},
        download: async (file) => {
          downloads.push(file.url);
          return "completed";
        },
      }
    );

    const panel = host.root.children[0];
    const header = panel.children[3];
    const counter = header.children[2];
    const pageNumber = counter.children[0];
    const focusedBtn = header.children[1];
    header.contains = (el) => el === focusedBtn;
    focusedBtn.blur = () => blurred.push("header-btn");
    host.root.activeElement = focusedBtn;

    // 1. Holding Alt while preview is hidden does not prevent browser defaults,
    //    but marks chrome-hidden so opening enters clean view immediately.
    const preAltDown = dispatchKey("keydown", { key: "Alt", altKey: true });
    assert.equal(preAltDown.prevented, false);
    assert.equal(preAltDown.stopped, false);
    assert.equal(panel.classList.classes.has("chrome-hidden"), true);
    assert.deepEqual(blurred, ["header-btn"]);

    const move = (altKey) => {
      const event = Object.assign(new Event("pointermove"), {
        pointerType: "mouse",
        clientX: 100,
        clientY: 100,
        ctrlKey: false,
        metaKey: false,
        altKey,
      });
      Object.defineProperty(event, "target", { value: target });
      doc.dispatchEvent(event);
    };
    move(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(panel.hidden, false);
    assert.equal(panel.classList.classes.has("chrome-hidden"), true);
    assert.equal(panel.classList.classes.has("interactive"), false);

    // Releasing Alt while preview is visible suppresses menu focus and restores chrome.
    const altUp = dispatchKey("keyup", { key: "Alt", altKey: false });
    assert.equal(altUp.prevented, true);
    assert.equal(altUp.stopped, true);
    assert.equal(panel.classList.classes.has("chrome-hidden"), false);

    // 2. Pressing Alt while open suppresses defaults without making preview interactive.
    const openAltDown = dispatchKey("keydown", { key: "Alt", altKey: true });
    assert.equal(openAltDown.prevented, true);
    assert.equal(openAltDown.stopped, true);
    assert.equal(panel.classList.classes.has("chrome-hidden"), true);
    assert.equal(panel.classList.classes.has("interactive"), false);

    // Non-script Alt+* keys are blocked while preview is open.
    const altLeftHover = dispatchKey("keydown", {
      key: "ArrowLeft",
      altKey: true,
    });
    assert.equal(altLeftHover.prevented, true);
    assert.equal(altLeftHover.stopped, true);
    assert.equal(pageNumber.textContent, "1/2");

    // 3. Script shortcuts stay active while Alt is held.
    // Alt+Ctrl+Shift enters fullscreen.
    const altShift = dispatchKey("keydown", {
      key: "Shift",
      altKey: true,
      ctrlKey: true,
      repeat: false,
    });
    assert.equal(altShift.prevented, true);
    assert.equal(altShift.stopped, true);
    assert.equal(panel.classList.classes.has("fullscreen"), true);

    // Non-script Alt+f in pinned/fullscreen mode is blocked.
    const altF = dispatchKey("keydown", { key: "f", altKey: true });
    assert.equal(altF.prevented, true);
    assert.equal(altF.stopped, true);

    // Alt+D and macOS Option+D (key "∂", code "KeyD") trigger download.
    const altD = dispatchKey("keydown", {
      key: "d",
      altKey: true,
      repeat: false,
    });
    assert.equal(altD.prevented, true);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const optD = dispatchKey("keydown", {
      key: "∂",
      code: "KeyD",
      altKey: true,
      repeat: false,
    });
    assert.equal(optD.prevented, true);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.deepEqual(downloads, [
      "https://example.com/alt-1.png",
      "https://example.com/alt-1.png",
    ]);

    // Alt+ArrowRight turns page while Alt is held.
    const altRight = dispatchKey("keydown", {
      key: "ArrowRight",
      altKey: true,
    });
    assert.equal(altRight.prevented, true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(pageNumber.textContent, "2/2");

    // Alt+Escape dismisses preview while preserving chrome-hidden until released.
    const altEsc = dispatchKey("keydown", { key: "Escape", altKey: true });
    assert.equal(altEsc.prevented, true);
    assert.equal(panel.hidden, true);
    assert.equal(panel.classList.classes.has("chrome-hidden"), true);

    // 4. pointermove(altKey: false), window blur, and visibilitychange reset chrome-hidden.
    move(false);
    assert.equal(panel.classList.classes.has("chrome-hidden"), false);

    dispatchKey("keydown", { key: "Alt", altKey: true });
    assert.equal(panel.classList.classes.has("chrome-hidden"), true);
    doc.defaultView.dispatchEvent(new Event("blur"));
    assert.equal(panel.classList.classes.has("chrome-hidden"), false);

    dispatchKey("keydown", { key: "Alt", altKey: true });
    assert.equal(panel.classList.classes.has("chrome-hidden"), true);
    doc.hidden = true;
    doc.dispatchEvent(new Event("visibilitychange"));
    assert.equal(panel.classList.classes.has("chrome-hidden"), false);
  } finally {
    restore();
  }
});

test("previewStyle defines chrome-hidden fade rules and reduced-motion override", () => {
  assert.match(previewStyle, /\.hover-preview\.chrome-hidden \.preview-header/);
  assert.match(previewStyle, /visibility:\s*hidden;/);
  assert.match(previewStyle, /pointer-events:\s*none;/);
  assert.match(
    previewStyle,
    /\.hover-preview\.chrome-hidden \.preview-progress/
  );
  assert.match(
    previewStyle,
    /\.hover-preview\.chrome-hidden\[data-long-image="true"\]:not\(\.interactive\):not\(\.fullscreen\)::after/
  );
  assert.match(previewStyle, /transition:\s*none;/);
});
