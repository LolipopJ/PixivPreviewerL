import assert from "node:assert/strict";
import test from "node:test";

import { createWeiboPreviewAdapter } from "../src/preview.ts";
import { createStatusIndex } from "../src/status-index.ts";

function installDomEnv(pathname = "/u/2") {
  const originals = {
    Element: globalThis.Element,
    HTMLImageElement: globalThis.HTMLImageElement,
    HTMLVideoElement: globalThis.HTMLVideoElement,
    document: globalThis.document,
    location: globalThis.location,
  };

  class FakeElement {
    constructor(options = {}) {
      this.className = options.className ?? "";
      this.attrs = new Map(Object.entries(options.attrs ?? {}));
      this.parentElement = null;
      this.matchesSelector = options.matches ?? (() => false);
      this.queryResults = options.queryResults ?? {};
      this.onQueryAll = options.onQueryAll;
    }

    matches(selector) {
      if (selector === '[class*="_album_"]') {
        return this.className.includes("_album_");
      }
      if (selector.includes("woo-picture-img")) {
        return this instanceof FakeHTMLImageElement;
      }
      return this.matchesSelector(selector);
    }

    closest(selector) {
      let current = this;
      while (current) {
        if (
          selector === ".woo-picture-main" &&
          current.className.includes("woo-picture-main")
        ) {
          return current;
        }
        if (
          selector === '[class*="_album_"]' &&
          current.className.includes("_album_")
        ) {
          return current;
        }
        if (
          selector === "[mid], [data-mid]" &&
          (current.attrs.has("mid") || current.attrs.has("data-mid"))
        ) {
          return current;
        }
        if (current.matches(selector)) {
          return current;
        }
        current = current.parentElement;
      }
      return null;
    }

    getAttribute(name) {
      return this.attrs.get(name) ?? null;
    }

    querySelector(selector) {
      return this.queryResults[selector] ?? null;
    }

    querySelectorAll(selector) {
      this.onQueryAll?.(selector);
      return this.queryResults[selector] ?? [];
    }
  }

  class FakeHTMLImageElement extends FakeElement {
    constructor(src, options = {}) {
      super(options);
      this.src = src;
      this.currentSrc = src;
      this.naturalWidth = options.naturalWidth ?? 0;
      this.naturalHeight = options.naturalHeight ?? 0;
    }
  }

  class FakeHTMLVideoElement extends FakeElement {}

  globalThis.Element = FakeElement;
  globalThis.HTMLImageElement = FakeHTMLImageElement;
  globalThis.HTMLVideoElement = FakeHTMLVideoElement;
  globalThis.document = {
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { pathname },
  });

  return {
    FakeElement,
    FakeHTMLImageElement,
    restore() {
      globalThis.Element = originals.Element;
      globalThis.HTMLImageElement = originals.HTMLImageElement;
      globalThis.HTMLVideoElement = originals.HTMLVideoElement;
      globalThis.document = originals.document;
      if (originals.location === undefined) {
        delete globalThis.location;
      } else {
        Object.defineProperty(globalThis, "location", {
          configurable: true,
          value: originals.location,
        });
      }
    },
  };
}

test("findTarget over an album tile skips scanning all album thumbnails", (t) => {
  const env = installDomEnv("/u/2");
  t.after(() => env.restore());

  let albumQueries = 0;
  const img = new env.FakeHTMLImageElement(
    "https://wx1.sinaimg.cn/orj360/pic1.jpg"
  );
  const container = new env.FakeElement({ className: "woo-picture-main" });
  const album = new env.FakeElement({
    className: "_album_abc",
    onQueryAll: () => {
      albumQueries += 1;
    },
  });
  img.parentElement = container;
  container.parentElement = album;

  const adapter = createWeiboPreviewAdapter(createStatusIndex());
  assert.equal(adapter.findTarget(img), img);
  assert.equal(albumQueries, 0);
});

test("resolveGallery prefers verified ids over positional index and discards mismatched positional statuses", async (t) => {
  const env = installDomEnv("/u/2");
  t.after(() => env.restore());

  const img = new env.FakeHTMLImageElement(
    "https://wx1.sinaimg.cn/orj360/targetPic.jpg",
    { naturalWidth: 640, naturalHeight: 480 }
  );
  const container = new env.FakeElement({ className: "woo-picture-main" });
  let albumQueries = 0;
  const album = new env.FakeElement({
    className: "_album_abc",
    onQueryAll: () => {
      albumQueries += 1;
    },
    queryResults: {
      "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_']":
        [img],
    },
  });
  img.parentElement = container;
  container.parentElement = album;

  // Case 1: known pid from getImageWall beats positional index at slot 0.
  const indexWithPid = createStatusIndex({
    requestDetail: async (id) => ({
      ok: 1,
      mid: id,
      pic_ids: ["targetPic"],
      pic_infos: {
        targetPic: {
          type: "pic",
          largest: {
            url: "https://wx1.sinaimg.cn/large/targetPic.jpg",
            width: 1200,
            height: 900,
          },
        },
      },
    }),
  });
  indexWithPid.add(
    {
      ok: 1,
      data: {
        list: [
          { mid: "wrong-pos", pid: "otherPic" },
          { mid: "verified-mid", pid: "targetPic" },
        ],
      },
    },
    "https://weibo.com/ajax/profile/getImageWall?uid=2&sinceid=0&has_album=true"
  );

  const gallery = await createWeiboPreviewAdapter(indexWithPid).resolveGallery(
    img,
    new AbortController().signal
  );
  assert.equal(gallery?.id, "verified-mid");
  assert.equal(albumQueries, 0);

  // Case 2: positional fallback that resolves to another picture is discarded.
  const indexWithMismatch = createStatusIndex({
    requestDetail: async (id) => ({
      ok: 1,
      mid: id,
      pic_ids: ["unrelatedPic"],
      pic_infos: {
        unrelatedPic: {
          type: "pic",
          largest: {
            url: "https://wx1.sinaimg.cn/large/unrelatedPic.jpg",
            width: 800,
            height: 800,
          },
        },
      },
    }),
  });
  indexWithMismatch.add(
    { ok: 1, data: { list: [{ mid: "mismatched-mid" }] } },
    "https://weibo.com/ajax/profile/getImageWall?uid=2&sinceid=0&has_album=true"
  );

  const fallbackGallery = await createWeiboPreviewAdapter(
    indexWithMismatch
  ).resolveGallery(img, new AbortController().signal);
  assert.equal(fallbackGallery?.id, "targetPic");
  assert.equal(fallbackGallery?.context?.statusId, undefined);
  assert.equal(fallbackGallery?.context?.record, undefined);
  assert.deepEqual(
    fallbackGallery?.items.map((item) => item.originalUrl),
    ["https://wx1.sinaimg.cn/large/targetPic.jpg"]
  );
});
