import assert from "node:assert/strict";
import test from "node:test";

import {
  collectPostImages,
  findFeedSurface,
  hasFeedSurface,
} from "../src/dom.ts";
import { renderLivePhoto } from "../src/live-photo.ts";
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
      if (
        selector.includes("video[poster]") &&
        this instanceof FakeHTMLVideoElement
      ) {
        return Boolean(this.poster);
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
          selector.includes(".woo-picture-main") &&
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
        if (
          selector.includes(".retweet") &&
          (current.className.split(/\s+/).includes("retweet") ||
            current.className.includes("_retweet_") ||
            current.className.split(/s+/).includes("card-comment"))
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

    contains(other) {
      let current = other;
      while (current) {
        if (current === this) return true;
        current = current.parentElement;
      }
      return false;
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

  class FakeHTMLVideoElement extends FakeElement {
    constructor(src, poster, options = {}) {
      super(options);
      this.src = src;
      this.currentSrc = src;
      this.poster = poster;
    }
  }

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
    FakeHTMLVideoElement,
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

test("retweeted post preview reads the original status metadata and link", async (t) => {
  const env = installDomEnv("/");
  t.after(() => env.restore());

  const img = new env.FakeHTMLImageElement(
    "https://wx4.sinaimg.cn/orj360/005JaqOjgy1ijpefx5v17j335p28eu0x.jpg",
    { naturalWidth: 168, naturalHeight: 126 }
  );
  const pictureMain = new env.FakeElement({ className: "woo-picture-main" });
  const retweet = new env.FakeElement({
    className: "retweet _retweet_ecgcn_86",
    queryResults: {
      "a[href]": [
        { href: "https://weibo.com/u/5248085623" },
        { href: "https://weibo.com/5248085623/Rusn6A4li" },
      ],
    },
  });
  const article = new env.FakeElement({
    matches: (selector) => selector.includes("article"),
    queryResults: {
      "a[href]": [
        { href: "https://weibo.com/1750916184/RuyryjbzQ" },
        { href: "https://weibo.com/5248085623/Rusn6A4li" },
      ],
    },
  });
  img.parentElement = pictureMain;
  pictureMain.parentElement = retweet;
  retweet.parentElement = article;

  const index = createStatusIndex();
  index.add({
    mid: "500",
    mblogid: "RuyryjbzQ",
    attitudes_status: 0,
    attitudes_count: 3,
    user: { idstr: "1750916184" },
    retweeted_status: {
      mid: "400",
      mblogid: "Rusn6A4li",
      attitudes_status: 0,
      attitudes_count: 561,
      user: { idstr: "5248085623" },
      pic_ids: ["005JaqOjgy1ijpefx5v17j335p28eu0x"],
      pic_infos: {
        "005JaqOjgy1ijpefx5v17j335p28eu0x": {
          type: "pic",
          largest: {
            url: "https://wx4.sinaimg.cn/large/005JaqOjgy1ijpefx5v17j335p28eu0x.jpg",
            width: 4093,
            height: 2894,
          },
        },
      },
    },
  });

  const adapter = createWeiboPreviewAdapter(index);
  assert.equal(adapter.findTarget(img), img);

  const signal = new AbortController().signal;
  const gallery = await adapter.resolveGallery(img, signal);
  assert.ok(gallery);
  assert.equal(gallery.id, "400");
  assert.equal(gallery.context?.statusId, "400");
  assert.equal(
    gallery.items[0]?.recordLink,
    "https://weibo.com/5248085623/Rusn6A4li"
  );

  const meta = await adapter.loadMeta(img, gallery.id, signal, gallery.context);
  assert.deepEqual(meta, {
    favorite: { count: 561, favorited: false },
  });

  const updates = [];
  const controller = new AbortController();
  adapter.subscribeFavorite(gallery.context, controller.signal, (fav) => {
    updates.push(fav);
  });
  index.add({ mid: "500", attitudes_status: 1, attitudes_count: 4 });
  index.add({ mid: "400", attitudes_status: 1, attitudes_count: 562 });
  controller.abort();
  assert.deepEqual(updates, [{ count: 562, favorited: true }]);
});

test("toggleFavorite likes and unlikes the original status on retweeted posts and skips comments", async (t) => {
  const env = installDomEnv("/");
  t.after(() => env.restore());

  const img = new env.FakeHTMLImageElement(
    "https://wx4.sinaimg.cn/orj360/005JaqOjgy1ijpefx5v17j335p28eu0x.jpg",
    { naturalWidth: 168, naturalHeight: 126 }
  );
  const pictureMain = new env.FakeElement({ className: "woo-picture-main" });
  const retweet = new env.FakeElement({
    className: "retweet _retweet_ecgcn_86",
    queryResults: {
      "a[href]": [{ href: "https://weibo.com/5248085623/Rusn6A4li" }],
    },
  });
  const article = new env.FakeElement({
    matches: (selector) => selector.includes("article"),
    queryResults: {
      "a[href]": [
        { href: "https://weibo.com/1750916184/RuyryjbzQ" },
        { href: "https://weibo.com/5248085623/Rusn6A4li" },
      ],
    },
  });
  img.parentElement = pictureMain;
  pictureMain.parentElement = retweet;
  retweet.parentElement = article;

  const index = createStatusIndex();
  index.add({
    mid: "500",
    mblogid: "RuyryjbzQ",
    attitudes_status: 0,
    attitudes_count: 3,
    user: { idstr: "1750916184" },
    retweeted_status: {
      mid: "400",
      mblogid: "Rusn6A4li",
      attitudes_status: 0,
      attitudes_count: 561,
      user: { idstr: "5248085623" },
      pic_ids: ["005JaqOjgy1ijpefx5v17j335p28eu0x"],
      pic_infos: {
        "005JaqOjgy1ijpefx5v17j335p28eu0x": {
          type: "pic",
          largest: {
            url: "https://wx4.sinaimg.cn/large/005JaqOjgy1ijpefx5v17j335p28eu0x.jpg",
            width: 4093,
            height: 2894,
          },
        },
      },
    },
  });

  const calls = [];
  const adapter = createWeiboPreviewAdapter(index, {
    setLike: async (id, liked, signal) => {
      calls.push({ id, liked, aborted: signal.aborted });
      return {};
    },
  });

  const signal = new AbortController().signal;
  const gallery = await adapter.resolveGallery(img, signal);
  assert.ok(gallery);

  const liked = await adapter.toggleFavorite({
    gallery,
    context: gallery.context,
    favorite: { count: 561, favorited: false },
    signal,
  });
  assert.deepEqual(liked, { count: 562, favorited: true });
  assert.equal(index.get("400")?.liked, true);
  assert.equal(index.get("400")?.likeCount, 562);

  const unliked = await adapter.toggleFavorite({
    gallery,
    context: gallery.context,
    favorite: { count: 562, favorited: true },
    signal,
  });
  assert.deepEqual(unliked, { count: 561, favorited: false });
  assert.equal(index.get("400")?.liked, false);
  assert.equal(index.get("400")?.likeCount, 561);
  assert.deepEqual(calls, [
    { id: "400", liked: true, aborted: false },
    { id: "400", liked: false, aborted: false },
  ]);

  const commentResult = await adapter.toggleFavorite({
    gallery,
    context: { ...gallery.context, comment: true },
    favorite: { count: 561, favorited: false },
    signal,
  });
  assert.equal(commentResult, null);
  assert.equal(calls.length, 2);
});

test("toggleFavorite resolves numeric mid when only mblogid is known", async () => {
  const index = createStatusIndex({
    requestDetail: async (id) => ({
      ok: 1,
      mid: "777",
      mblogid: id,
      attitudes_status: 0,
      attitudes_count: 10,
      pic_ids: ["p1"],
    }),
  });
  const calls = [];
  const adapter = createWeiboPreviewAdapter(index, {
    setLike: async (id, liked) => {
      calls.push({ id, liked });
      return {};
    },
  });
  const signal = new AbortController().signal;
  index.add({
    mblogid: "Rusn6A4li",
    pic_infos: { p1: { pid: "p1" } },
    attitudes_status: 0,
    attitudes_count: 10,
  });
  assert.equal(index.get("Rusn6A4li").complete, true);
  const gallery = {
    id: "Rusn6A4li",
    items: [],
    context: { statusId: "Rusn6A4li", pictures: [] },
  };
  const next = await adapter.toggleFavorite({
    gallery,
    context: gallery.context,
    favorite: { count: 10, favorited: false },
    signal,
  });
  assert.deepEqual(next, { count: 11, favorited: true });
  assert.deepEqual(calls, [{ id: "777", liked: true }]);
  assert.equal(index.get("777")?.liked, true);
  assert.equal(index.get("777")?.likeCount, 11);
});

test("findTarget and resolveGallery preview playing Live photo video elements", async () => {
  const env = installDomEnv("/");
  try {
    const index = createStatusIndex();
    const adapter = createWeiboPreviewAdapter(index);
    const posterUrl =
      "https://wx2.sinaimg.cn/orj360/ad691b0dgy1ijq925ps97j21401hcarl.jpg";
    const videoUrl =
      "https://video.weibo.com/media/play?livephoto=https%3A%2F%2Fus.sinaimg.cn%2F0016uw8Tgx08CUfOtYdx0f0f0100fmzX0k01.mov&Expires=1796650160&ssig=jAaHjObeOv&KID=unistore,video";
    const liveVideo = new env.FakeHTMLVideoElement(videoUrl, posterUrl);
    const placeholderImg = new env.FakeHTMLImageElement(
      "data:image/svg+xml;utf-8,%3Csvg/%3E"
    );
    const picMain = new env.FakeElement({
      className: "woo-picture-main",
      queryResults: {
        "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_'], .media-piclist img, .media-pic img, video[poster]":
          [placeholderImg, liveVideo],
      },
    });
    const hoverMask = new env.FakeElement({
      className: "woo-picture-hoverMask",
    });
    const post = new env.FakeElement({
      attrs: { mid: "5373191310282199" },
      matches: (selector) => selector.includes("article"),
      queryResults: {
        "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_'], .media-piclist img, .media-pic img, video[poster]":
          [placeholderImg, liveVideo],
      },
    });
    picMain.parentElement = post;
    liveVideo.parentElement = picMain;
    placeholderImg.parentElement = picMain;
    hoverMask.parentElement = picMain;

    assert.equal(adapter.findTarget(liveVideo), liveVideo);
    assert.equal(adapter.findTarget(hoverMask), liveVideo);
    assert.equal(
      adapter.getTargetId(liveVideo),
      "ad691b0dgy1ijq925ps97j21401hcarl"
    );

    const gallery = await adapter.resolveGallery(
      liveVideo,
      new AbortController().signal
    );
    assert.ok(gallery);
    assert.equal(gallery.items.length, 1);
    assert.equal(
      gallery.items[0].originalUrl,
      "https://wx2.sinaimg.cn/large/ad691b0dgy1ijq925ps97j21401hcarl.jpg"
    );
  } finally {
    env.restore();
  }
});

test("loadMeta still returns like state when showFavoriteCount is off but autoFavoriteOnDownload is on", async () => {
  const index = createStatusIndex();
  index.add({
    mid: "888",
    mblogid: "Abc888",
    attitudes_status: 0,
    attitudes_count: 12,
    pic_ids: ["p1"],
  });
  const adapter = createWeiboPreviewAdapter(index, {
    showFavoriteCount: () => false,
    autoFavoriteOnDownload: () => true,
  });
  const meta = await adapter.loadMeta({}, "888", new AbortController().signal, {
    statusId: "888",
    pictures: [],
  });
  assert.deepEqual(meta, {
    favorite: { count: 12, favorited: false },
  });
});

test("search page cards (.media-piclist li) preview photos, overlays, and retweets (.card-comment)", async () => {
  const env = installDomEnv("/weibo");
  try {
    const resolvedIds = [];
    const index = createStatusIndex({
      requestDetail: async (id) => {
        resolvedIds.push(id);
        if (id === "501") {
          return {
            ok: 1,
            mid: "501",
            mblogid: "Search501",
            attitudes_status: 0,
            attitudes_count: 18,
            pic_ids: ["s1", "s2"],
            pic_infos: {
              s1: { largest: { url: "https://wx1.sinaimg.cn/large/s1.jpg" } },
              s2: { largest: { url: "https://wx1.sinaimg.cn/large/s2.jpg" } },
            },
          };
        }
        return {
          ok: 1,
          mid: "602",
          mblogid: "Orig602",
          attitudes_status: 1,
          attitudes_count: 42,
          pic_ids: ["r1"],
          pic_infos: {
            r1: { largest: { url: "https://wx2.sinaimg.cn/large/r1.jpg" } },
          },
        };
      },
    });
    const adapter = createWeiboPreviewAdapter(index);

    const img1 = new env.FakeHTMLImageElement(
      "https://wx1.sinaimg.cn/orj360/s1.jpg",
      { matches: (selector) => selector.includes(".media-piclist img") }
    );
    const img2 = new env.FakeHTMLImageElement(
      "https://wx1.sinaimg.cn/orj360/s2.jpg",
      { matches: (selector) => selector.includes(".media-piclist img") }
    );
    const overlay = new env.FakeElement({ className: "icon-live" });
    const li1 = new env.FakeElement({
      matches: (selector) => selector.includes(".media-piclist li"),
      queryResults: {
        "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_'], .media-piclist img, .media-pic img, video[poster]":
          [img1],
      },
    });
    const li2 = new env.FakeElement({
      matches: (selector) => selector.includes(".media-piclist li"),
      queryResults: {
        "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_'], .media-piclist img, .media-pic img, video[poster]":
          [img2],
      },
    });
    const card = new env.FakeElement({
      className: "card-wrap",
      attrs: { "action-type": "feed_list_item", mid: "501" },
      matches: (selector) => selector.includes("feed_list_item"),
      queryResults: {
        "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_'], .media-piclist img, .media-pic img, video[poster]":
          [img1, img2],
      },
    });
    li1.parentElement = card;
    li2.parentElement = card;
    img1.parentElement = li1;
    img2.parentElement = li2;
    overlay.parentElement = li2;

    assert.equal(adapter.findTarget(img1), img1);
    assert.equal(adapter.findTarget(overlay), img2);

    const gallery = await adapter.resolveGallery(
      img2,
      new AbortController().signal
    );
    assert.ok(gallery);
    assert.deepEqual(resolvedIds, ["501"]);
    assert.equal(gallery.id, "501");
    assert.equal(gallery.initialIndex, 1);
    assert.deepEqual(
      gallery.items.map((item) => item.originalUrl),
      [
        "https://wx1.sinaimg.cn/large/s1.jpg",
        "https://wx1.sinaimg.cn/large/s2.jpg",
      ]
    );

    // Retweet inside .card-comment resolves original status via its link instead of outer mid
    const retweetImg = new env.FakeHTMLImageElement(
      "https://wx2.sinaimg.cn/orj360/r1.jpg",
      { matches: (selector) => selector.includes(".media-piclist img") }
    );
    const retweetLi = new env.FakeElement({
      matches: (selector) => selector.includes(".media-piclist li"),
      queryResults: {
        "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_'], .media-piclist img, .media-pic img, video[poster]":
          [retweetImg],
      },
    });
    const retweetLink = { href: "https://weibo.com/999/Orig602?refer_flag=1" };
    const cardComment = new env.FakeElement({
      className: "card-comment",
      queryResults: {
        "a[href]": [retweetLink],
        "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_'], .media-piclist img, .media-pic img, video[poster]":
          [retweetImg],
      },
    });
    const outerRepost = new env.FakeElement({
      className: "card-wrap",
      attrs: { "action-type": "feed_list_item", mid: "9999" },
      matches: (selector) => selector.includes("feed_list_item"),
    });
    cardComment.parentElement = outerRepost;
    retweetLi.parentElement = cardComment;
    retweetImg.parentElement = retweetLi;

    assert.equal(adapter.findTarget(retweetImg), retweetImg);
    const retweetGallery = await adapter.resolveGallery(
      retweetImg,
      new AbortController().signal
    );
    assert.ok(retweetGallery);
    assert.deepEqual(resolvedIds, ["501", "Orig602"]);
    assert.equal(retweetGallery.id, "602");
    assert.equal(
      retweetGallery.items[0].originalUrl,
      "https://wx2.sinaimg.cn/large/r1.jpg"
    );
  } finally {
    env.restore();
  }
});

test("search page comment photos (.card-review) preview within the comment without post likes", async () => {
  const env = installDomEnv("/weibo");
  try {
    const index = createStatusIndex();
    index.add({ mid: "501", attitudes_status: 1, attitudes_count: 99 });
    const adapter = createWeiboPreviewAdapter(index);
    const commentImg = new env.FakeHTMLImageElement(
      "https://wx3.sinaimg.cn/orj360/c1.jpg",
      { matches: (selector) => selector.includes(".media-piclist img") }
    );
    const li = new env.FakeElement({
      matches: (selector) => selector.includes(".media-piclist li"),
      queryResults: {
        "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_'], .media-piclist img, .media-pic img, video[poster]":
          [commentImg],
      },
    });
    const review = new env.FakeElement({
      className: "card-review",
      matches: (selector) => selector.includes(".card-review"),
      queryResults: {
        "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_'], .media-piclist img, .media-pic img, video[poster]":
          [commentImg],
      },
    });
    const card = new env.FakeElement({
      className: "card-wrap",
      attrs: { "action-type": "feed_list_item", mid: "501" },
      matches: (selector) => selector.includes("feed_list_item"),
    });
    const replyImg = new env.FakeHTMLImageElement(
      "https://wx3.sinaimg.cn/orj360/reply.jpg"
    );
    const reply = new env.FakeElement({
      matches: (selector) => selector.includes(".card-review"),
    });
    replyImg.parentElement = reply;
    reply.parentElement = review;
    const postImg = new env.FakeHTMLImageElement(
      "https://wx3.sinaimg.cn/orj360/post.jpg"
    );
    postImg.parentElement = card;
    const [selector] = Object.keys(review.queryResults);
    review.queryResults[selector].push(replyImg);
    card.queryResults[selector] = [postImg, commentImg, replyImg];
    review.parentElement = card;
    li.parentElement = review;
    commentImg.parentElement = li;

    assert.deepEqual(collectPostImages(postImg, false), [postImg]);
    assert.deepEqual(collectPostImages(commentImg, false), [commentImg]);
    assert.equal(adapter.findTarget(commentImg), commentImg);
    const gallery = await adapter.resolveGallery(
      commentImg,
      new AbortController().signal
    );
    assert.ok(gallery);
    assert.equal(gallery.context?.comment, true);
    assert.equal(gallery.items.length, 1);
    assert.equal(
      await adapter.loadMeta(
        commentImg,
        gallery.id,
        new AbortController().signal,
        gallery.context
      ),
      null
    );
  } finally {
    env.restore();
  }
});

test("renderLivePhoto buffers off-DOM until ready and starts playback once", async () => {
  const origDocument = globalThis.document;
  const origWindow = globalThis.window;
  const listeners = new Map();
  const appended = [];
  let playCalls = 0;
  let loadCalls = 0;
  const video = {
    muted: false,
    loop: false,
    playsInline: false,
    preload: "",
    draggable: true,
    src: "",
    videoWidth: 720,
    videoHeight: 960,
    readyState: 2,
    parentElement: null,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    load() {
      loadCalls += 1;
    },
    play() {
      playCalls += 1;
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
    append(node) {
      node.parentElement = this;
      appended.push(node);
    },
  };
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, "video");
      return video;
    },
  };
  globalThis.window = {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
  try {
    const controller = new AbortController();
    const ready = [];
    const dispose = renderLivePhoto(
      container,
      {
        id: "live1",
        url: "https://wx1.sinaimg.cn/large/live1.jpg",
        animatedUrl: "https://f.video.weibocdn.com/live1.mov",
      },
      controller.signal,
      (w, h) => ready.push([w, h]),
      () => assert.fail("unexpected error")
    );
    assert.equal(typeof dispose, "function");
    assert.equal(loadCalls, 1);
    assert.equal(appended.length, 0);
    assert.equal(playCalls, 0);

    video.readyState = 4;
    for (const fn of listeners.get("canplaythrough") ?? []) fn();
    for (const fn of listeners.get("canplay") ?? []) fn();
    await Promise.resolve();
    assert.equal(appended.length, 1);
    assert.equal(playCalls, 1);
    assert.deepEqual(ready, [[720, 960]]);
    controller.abort();
  } finally {
    globalThis.document = origDocument;
    globalThis.window = origWindow;
  }
});

test("findFeedSurface returns the matched element so SPA unmounts invalidate cached support", () => {
  const feedNode = { isConnected: true };
  const scope = {
    querySelector(selector) {
      if (selector === ".media-piclist")
        return feedNode.isConnected ? feedNode : null;
      return null;
    },
  };
  const matched = findFeedSurface(scope);
  assert.equal(matched, feedNode);
  assert.equal(hasFeedSurface(scope), true);

  feedNode.isConnected = false;
  assert.equal(matched.isConnected, false);
  assert.equal(findFeedSurface(scope), null);
  assert.equal(hasFeedSurface(scope), false);
});
