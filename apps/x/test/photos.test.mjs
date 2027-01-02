import assert from "node:assert/strict";
import test from "node:test";

import {
  buildSensitiveBadges,
  extractSensitiveMediaWarning,
  findMediaTarget,
  getMediaTargetId,
  mediaImage,
  mergePhotoWarnings,
  parseMediaPhotos,
  parseSensitiveMediaWarning,
  photoSensitivity,
  readGallery,
  readPostTweet,
  readRelayProvidedVariables,
  resolveTargetStatus,
  videoAssetFromUrl,
} from "../src/photos.ts";

class FakeElement {
  constructor(tagName = "div", attrs = {}, children = []) {
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.children = [];
    this.parentElement = null;
    for (const child of children) this.append(child);
  }
  append(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }
  matches(selector) {
    return selector.split(",").some((raw) => {
      const part = raw.trim();
      if (part === "article") return this.tagName === "ARTICLE";
      if (part === "video") return this.tagName === "VIDEO";
      if (part === "img") return this.tagName === "IMG";
      if (part === "a[href]") {
        return this.tagName === "A" && this.attrs.has("href");
      }
      if (part === "[data-press-control]") {
        return this.attrs.has("data-press-control");
      }
      if (part === '[data-slot="embedded-tweet-frame"]') {
        return this.getAttribute("data-slot") === "embedded-tweet-frame";
      }
      if (part === '[role="article"][data-href]') {
        return (
          this.getAttribute("role") === "article" && this.attrs.has("data-href")
        );
      }
      if (part === 'a[href*="/status/"]') {
        return (
          this.tagName === "A" &&
          (this.getAttribute("href") ?? "").includes("/status/")
        );
      }
      const statusMediaMatch = /^a\[href\*="([^"]+)"\]$/.exec(part);
      if (statusMediaMatch) {
        return (
          this.tagName === "A" &&
          (this.getAttribute("href") ?? "").includes(statusMediaMatch[1])
        );
      }
      return false;
    });
  }
  closest(selector) {
    for (let node = this; node; node = node.parentElement) {
      if (node.matches(selector)) return node;
    }
    return null;
  }
  contains(target) {
    for (let node = target; node; node = node.parentElement) {
      if (node === this) return true;
    }
    return false;
  }
  querySelectorAll(selector) {
    const out = [];
    const visit = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        visit(child);
      }
    };
    visit(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

class FakeAnchor extends FakeElement {
  constructor(href, attrs = {}, children = []) {
    super("a", { href, ...attrs }, children);
    const parsed = new URL(href, "https://x.com");
    this.origin = parsed.origin;
    this.pathname = parsed.pathname;
  }
}

class FakeImage extends FakeElement {
  constructor(src, attrs = {}) {
    super("img", attrs);
    this.src = src;
    this.currentSrc = src;
    this.alt = attrs.alt ?? "";
    this.naturalWidth = attrs.naturalWidth ?? 0;
    this.naturalHeight = attrs.naturalHeight ?? 0;
  }
}

class FakeVideo extends FakeElement {
  constructor(src, attrs = {}) {
    super("video", attrs);
    this.src = src;
    this.currentSrc = src;
    this.poster = attrs.poster ?? "";
    this.videoWidth = attrs.videoWidth ?? 0;
    this.videoHeight = attrs.videoHeight ?? 0;
  }
}

globalThis.Element = FakeElement;
globalThis.HTMLAnchorElement = FakeAnchor;
globalThis.HTMLImageElement = FakeImage;
globalThis.HTMLVideoElement = FakeVideo;

const origin = "https://x.com";
const status = "123";
const media = "https://pbs.twimg.com/media/";
Object.defineProperty(globalThis, "location", {
  configurable: true,
  value: { origin },
});

function thumbnail(page, asset) {
  const img = new FakeImage(`${media}${asset}?format=jpg`, { alt: asset });
  return new FakeAnchor(`${origin}/author/status/${status}/photo/${page}`, {}, [
    img,
  ]);
}

test("a profile media tile includes photos and metadata from the Relay store", () => {
  const tile = thumbnail(1, "cover");
  tile.closest = () => ({ querySelectorAll: () => [tile] });
  const records = new Map([
    [
      btoa("Tweet:" + status),
      {
        __typename: "Tweet",
        rest_id: status,
        counts: { __ref: "counts:1" },
        perspective: { __ref: "perspective:1" },
        legacy: { __ref: "legacy:1" },
        media_entities2: { __refs: ["m:0", "m:1", "m:2", "m:3"] },
      },
    ],
    ["counts:1", { favorite_count: 42 }],
    ["perspective:1", { favorited: true }],
    ["legacy:1", { possibly_sensitive: false }],
    ["m:0", { type: "photo", media_url_https: media + "first.jpg" }],
    ["m:1", { type: "video", media_url_https: media + "video.jpg" }],
    [
      "m:2",
      {
        type: "photo",
        media_url_https: media + "cover.jpg",
        original_info: { __ref: "orig:2" },
        sensitive_media_warning: { __ref: "warn:2" },
      },
    ],
    ["orig:2", { width: 1600, height: 900 }],
    ["warn:2", { other: true }],
    [
      "m:3",
      {
        type: "photo",
        media_url_https: media + "last.png",
        ext_alt_text: "Last photo",
        original_info: { __ref: "orig:3" },
      },
    ],
    ["orig:3", { width: 800, height: 600 }],
  ]);
  tile.__reactFiber$test = {
    return: {
      dependencies: {
        firstContext: {
          memoizedValue: {
            environment: {
              getStore: () => ({
                getSource: () => ({ get: (id) => records.get(id) }),
              }),
            },
          },
        },
      },
    },
  };

  assert.deepEqual(readPostTweet(tile, status)?.favorited, true);
  assert.equal(readPostTweet(tile, status)?.favorite_count, 42);
  assert.equal(readPostTweet(tile, status)?.possibly_sensitive, false);

  const gallery = readGallery(tile);
  assert.deepEqual(
    gallery.photos.map((photo) => photo.asset),
    ["first", "cover", "last"]
  );
  assert.equal(gallery.start, 1);
  assert.equal(gallery.photos[1].alt, "cover");
  assert.equal(gallery.photos[1].width, 1600);
  assert.equal(gallery.photos[1].height, 900);
  assert.deepEqual(gallery.photos[1].sensitiveWarning, { other: true });
  assert.equal(gallery.photos[2].alt, "Last photo");
  assert.equal(gallery.photos[2].width, 800);
  assert.equal(gallery.photos[2].height, 600);
});

test("an empty overlay photo anchor reads the sibling image wrapper", () => {
  const overlayAnchor = new FakeAnchor(
    `${origin}/author/status/${status}/photo/1`
  );
  overlayAnchor.parentElement = {
    querySelectorAll(selector) {
      if (
        selector === 'a[href*="/status/"][href*="/photo/"]' ||
        selector ===
          'a[href*="/status/"][href*="/photo/"], a[href*="/status/"][href*="/video/"]'
      ) {
        return [overlayAnchor];
      }
      if (selector === "img") {
        return [
          {
            src: `${media}sibling?format=jpg`,
            alt: "Sibling photo",
            naturalWidth: 0,
            naturalHeight: 0,
            getAttribute: (name) =>
              name === "width" ? "1200" : name === "height" ? "900" : null,
          },
        ];
      }
      return [];
    },
  };
  overlayAnchor.closest = () => ({ querySelectorAll: () => [overlayAnchor] });
  const gallery = readGallery(overlayAnchor);
  assert.equal(gallery.photos.length, 1);
  assert.equal(gallery.photos[0].asset, "sibling");
  assert.equal(gallery.photos[0].width, 1200);
  assert.equal(gallery.photos[0].height, 900);
});

test("readRelayProvidedVariables extracts only __relay_internal__pv__ keys", () => {
  const anchor = {
    __reactFiber$test: {
      return: {
        memoizedProps: {
          media: {
            __fragmentOwner: {
              variables: {
                screenName: "alice",
                count: 20,
                cursor: "abc",
                __relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider: true,
                __relay_internal__pv__brandpartnerlabelenabledrelayprovider: false,
              },
            },
          },
        },
      },
    },
  };
  assert.deepEqual(readRelayProvidedVariables(anchor), {
    __relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider: true,
    __relay_internal__pv__brandpartnerlabelenabledrelayprovider: false,
  });
});

test("a regular post still uses its ordered photo links", () => {
  const first = thumbnail(1, "one");
  const second = thumbnail(2, "two");
  second.closest = () => ({ querySelectorAll: () => [second, first] });
  const gallery = readGallery(second);
  assert.deepEqual(
    gallery.photos.map((photo) => photo.asset),
    ["one", "two"]
  );
  assert.equal(gallery.start, 1);
});

test("media image variants swap the size hint and reject other hosts", () => {
  assert.equal(
    mediaImage("https://pbs.twimg.com/media/abc.jpg?name=orig", "360x360"),
    "https://pbs.twimg.com/media/abc.jpg?name=360x360"
  );
  assert.equal(
    mediaImage("https://example.com/media/abc.jpg?name=orig", "large"),
    undefined
  );
  assert.equal(mediaImage("", "large"), undefined);
});

test("sensitive warning parsing, sensitivity routing, and badge priority", () => {
  assert.deepEqual(parseSensitiveMediaWarning("sensitive"), { other: true });
  assert.deepEqual(parseSensitiveMediaWarning("adult content"), {
    adultContent: true,
  });
  assert.deepEqual(parseSensitiveMediaWarning("graphic violence"), {
    graphicViolence: true,
  });
  assert.deepEqual(
    parseSensitiveMediaWarning({ adult_content: true, other: false }),
    { adultContent: true }
  );
  assert.deepEqual(parseSensitiveMediaWarning(["graphic_violence", "other"]), {
    graphicViolence: true,
    other: true,
  });
  assert.equal(parseSensitiveMediaWarning({}), undefined);

  const extremePhoto = {
    asset: "a",
    format: "jpg",
    alt: "",
    sensitiveWarning: { adultContent: true, graphicViolence: true },
  };
  const nsfwPhoto = {
    asset: "b",
    format: "jpg",
    alt: "",
    sensitiveWarning: { adultContent: true },
  };
  const otherPhoto = {
    asset: "c",
    format: "jpg",
    alt: "",
    sensitiveWarning: { other: true },
  };
  const plainPhoto = { asset: "d", format: "jpg", alt: "" };

  assert.equal(photoSensitivity(extremePhoto), "extreme");
  assert.equal(photoSensitivity(nsfwPhoto), "sensitive");
  assert.equal(photoSensitivity(otherPhoto), "sensitive");
  assert.equal(photoSensitivity(plainPhoto), "none");
  assert.equal(
    photoSensitivity(plainPhoto, {
      possiblySensitive: true,
      includePossiblySensitive: false,
    }),
    "none"
  );
  assert.equal(
    photoSensitivity(plainPhoto, {
      possiblySensitive: true,
      includePossiblySensitive: true,
    }),
    "sensitive"
  );
  assert.equal(
    photoSensitivity(extremePhoto, {
      possiblySensitive: true,
      includePossiblySensitive: true,
    }),
    "extreme"
  );

  assert.deepEqual(buildSensitiveBadges([extremePhoto, otherPhoto]), [
    { text: "badgeExtreme", background: "rgb(185, 28, 28)" },
  ]);
  assert.deepEqual(buildSensitiveBadges([nsfwPhoto, otherPhoto]), [
    { text: "badgeNsfw", background: "rgb(255, 64, 96)" },
  ]);
  assert.deepEqual(buildSensitiveBadges([otherPhoto]), [
    { text: "badgeSensitive", background: "rgb(180, 83, 9)" },
  ]);
  assert.deepEqual(buildSensitiveBadges([otherPhoto], true), [
    { text: "badgeSensitive", background: "rgb(180, 83, 9)" },
  ]);
  assert.deepEqual(buildSensitiveBadges([plainPhoto], true), [
    { text: "badgePotential", background: "rgb(161, 98, 7)" },
  ]);
  assert.deepEqual(buildSensitiveBadges([plainPhoto]), []);

  // Empty sensitive_media_warning should not shadow ext_sensitive_media_warning or nested ext/media_results
  assert.deepEqual(
    extractSensitiveMediaWarning({
      sensitive_media_warning: {},
      ext_sensitive_media_warning: { AdultContent: true },
    }),
    { adultContent: true }
  );
  assert.deepEqual(
    extractSensitiveMediaWarning({
      ext: { sensitive_media_warning: { r: { ok: ["GraphicViolence"] } } },
    }),
    { graphicViolence: true }
  );
  assert.deepEqual(
    extractSensitiveMediaWarning({
      media_results: { result: { sensitive_media_warning: { other: true } } },
    }),
    { other: true }
  );
  assert.deepEqual(
    mergePhotoWarnings(
      [plainPhoto],
      [{ ...plainPhoto, sensitiveWarning: { other: true } }]
    ),
    [{ ...plainPhoto, sensitiveWarning: { other: true } }]
  );
  assert.deepEqual(buildSensitiveBadges([plainPhoto], false), []);
});

test("parseMediaPhotos parses animated_gif (never aspect_ratio) and skips regular video", () => {
  const photos = parseMediaPhotos([
    {
      type: "animated_gif",
      media_url_https:
        "https://pbs.twimg.com/tweet_video_thumb/Hap14KKbwAAqwo_.jpg",
      ext_alt_text: "New Year GIF",
      original_info: { width: 480, height: 640 },
      video_info: {
        aspect_ratio: [3, 4],
        variants: [
          {
            bitrate: 0,
            content_type: "video/mp4",
            url: "https://video.twimg.com/tweet_video/Hap14KKbwAAqwo_.mp4",
          },
        ],
      },
      sensitive_media_warning: { other: true },
    },
    {
      type: "video",
      media_url_https: "https://pbs.twimg.com/ext_tw_video_thumb/123.jpg",
      video_info: {
        variants: [
          {
            content_type: "video/mp4",
            url: "https://video.twimg.com/ext_tw_video/123.mp4",
          },
        ],
      },
    },
    {
      // tweet_video_thumb fallback even without explicit type
      media_url_https:
        "https://pbs.twimg.com/tweet_video_thumb/Ha1oO9RbgAAukgd?format=webp&name=large",
    },
  ]);

  assert.equal(photos.length, 2);
  assert.deepEqual(photos[0], {
    asset: "Hap14KKbwAAqwo_",
    format: "mp4",
    alt: "New Year GIF",
    width: 480,
    height: 640,
    animatedUrl: "https://video.twimg.com/tweet_video/Hap14KKbwAAqwo_.mp4",
    posterUrl:
      "https://pbs.twimg.com/tweet_video_thumb/Hap14KKbwAAqwo_.jpg?name=large",
    sensitiveWarning: { other: true },
  });
  assert.equal(photos[1].asset, "Ha1oO9RbgAAukgd");
  assert.equal(photos[1].width, undefined);
  assert.equal(
    photos[1].animatedUrl,
    "https://video.twimg.com/tweet_video/Ha1oO9RbgAAukgd.mp4"
  );
  assert.equal(
    videoAssetFromUrl(
      "https://video.twimg.com/tweet_video/Hap14KKbwAAqwo_.mp4"
    ),
    "Hap14KKbwAAqwo_"
  );
  assert.equal(
    videoAssetFromUrl("https://video.twimg.com/ext_tw_video/123.mp4"),
    undefined
  );
  assert.equal(
    mediaImage(
      "https://pbs.twimg.com/tweet_video_thumb/Hap14KKbwAAqwo_?format=webp&name=large",
      "360x360"
    ),
    "https://pbs.twimg.com/tweet_video_thumb/Hap14KKbwAAqwo_?format=webp&name=360x360"
  );
});

test("findMediaTarget and resolveTargetStatus support embedded GIF 2138142867533201474 and ignore attribution links", () => {
  const article = new FakeElement("article");
  article.append(
    new FakeAnchor("/ZhangXiaof97556/status/2138142867533201474", {
      "aria-current": "page",
    })
  );
  const player = article.append(new FakeElement("div"));
  const video = player.append(
    new FakeVideo("https://video.twimg.com/tweet_video/Hap14KKbwAAqwo_.mp4", {
      poster:
        "https://pbs.twimg.com/tweet_video_thumb/Hap14KKbwAAqwo_?format=webp&name=large",
      videoWidth: 480,
      videoHeight: 640,
    })
  );
  const press = player.append(
    new FakeElement("div", { "data-press-control": "" })
  );
  const posterImg = press.append(
    new FakeImage(
      "https://pbs.twimg.com/tweet_video_thumb/Hap14KKbwAAqwo_?format=webp&name=large",
      { alt: "视频缩略图" }
    )
  );
  const attribution = press.append(
    new FakeAnchor("/nanajiang8888/status/2137784678798995625")
  );

  // Hovering video or paused overlay returns the stable player container
  assert.equal(findMediaTarget(video), player);
  assert.equal(findMediaTarget(press), player);
  assert.equal(findMediaTarget(posterImg), player);
  // Attribution link inside player must not be hijacked as a media target
  assert.equal(findMediaTarget(attribution), undefined);

  assert.equal(resolveTargetStatus(player), "2138142867533201474");
  assert.equal(
    getMediaTargetId(player),
    "gif:2138142867533201474:Hap14KKbwAAqwo_"
  );

  const gallery = readGallery(player);
  assert.equal(gallery?.photos.length, 1);
  assert.equal(gallery?.photos[0].asset, "Hap14KKbwAAqwo_");
  assert.equal(gallery?.photos[0].width, 480);
  assert.equal(gallery?.photos[0].height, 640);

  // Regular video outside tweet_video must never match
  const regularVideo = new FakeVideo(
    "https://video.twimg.com/ext_tw_video/999/pu/vid/1280x720/a.mp4"
  );
  const regularWrap = new FakeElement("div", {}, [regularVideo]);
  assert.equal(findMediaTarget(regularVideo), undefined);
  assert.equal(findMediaTarget(regularWrap), undefined);
});

test("readGallery builds mixed photo and GIF gallery in tweet order", () => {
  const article = new FakeElement("article");
  article.append(new FakeAnchor("/alice/status/555", { id: "_r_1_-time" }));
  const photoAnchor = article.append(
    new FakeAnchor("/alice/status/555/photo/1", {}, [
      new FakeImage(`${media}still1?format=jpg`, {
        naturalWidth: 800,
        naturalHeight: 600,
      }),
    ])
  );
  const gifWrap = article.append(new FakeElement("div"));
  gifWrap.append(
    new FakeVideo("https://video.twimg.com/tweet_video/GifAsset.mp4", {
      poster: "https://pbs.twimg.com/tweet_video_thumb/GifAsset.jpg",
      videoWidth: 480,
      videoHeight: 480,
    })
  );

  const gallery = readGallery(photoAnchor);
  assert.deepEqual(
    gallery?.photos.map((p) => p.asset),
    ["still1", "GifAsset"]
  );
  assert.equal(gallery?.start, 0);
  assert.equal(
    gallery?.photos[1].animatedUrl,
    "https://video.twimg.com/tweet_video/GifAsset.mp4"
  );
});

test("readGallery isolates /media grid tiles and quoted GIFs from unrelated GIFs", () => {
  const previousDocument = globalThis.document;
  try {
    const gridTile = new FakeAnchor("/alice/status/100/video/1", {}, [
      new FakeImage("https://pbs.twimg.com/tweet_video_thumb/TileA.jpg", {
        naturalWidth: 400,
        naturalHeight: 400,
      }),
    ]);
    const otherGif = new FakeVideo(
      "https://video.twimg.com/tweet_video/OtherB.mp4",
      {
        poster: "https://pbs.twimg.com/tweet_video_thumb/OtherB.jpg",
        videoWidth: 400,
        videoHeight: 400,
      }
    );
    const root = new FakeElement("div", {}, [gridTile, otherGif]);
    globalThis.document = {
      querySelectorAll: (selector) => root.querySelectorAll(selector),
    };

    const indexed = [
      {
        asset: "TileA",
        format: "mp4",
        alt: "",
        width: 400,
        height: 400,
        animatedUrl: "https://video.twimg.com/tweet_video/TileA.mp4",
        posterUrl:
          "https://pbs.twimg.com/tweet_video_thumb/TileA.jpg?name=large",
        sensitiveWarning: { adultContent: true },
      },
    ];
    const gridGallery = readGallery(gridTile, indexed);
    assert.deepEqual(
      gridGallery?.photos.map((p) => p.asset),
      ["TileA"]
    );
    assert.deepEqual(gridGallery?.photos[0].sensitiveWarning, {
      adultContent: true,
    });

    // Outer GIF tweet quoting an inner GIF tweet (without data-href or nested article)
    const outerArticle = new FakeElement("article");
    outerArticle.append(
      new FakeAnchor("/outer/status/900", { id: "_r_outer_-time" })
    );
    const outerGifWrap = outerArticle.append(new FakeElement("div"));
    outerGifWrap.append(
      new FakeVideo("https://video.twimg.com/tweet_video/OuterGif.mp4", {
        poster: "https://pbs.twimg.com/tweet_video_thumb/OuterGif.jpg",
        videoWidth: 480,
        videoHeight: 480,
      })
    );
    const quoteFrame = outerArticle.append(
      new FakeElement("div", { "data-slot": "embedded-tweet-frame" })
    );
    quoteFrame.append(
      new FakeAnchor("/inner/status/901", { id: "_r_inner_-time" })
    );
    const innerGifWrap = quoteFrame.append(new FakeElement("div"));
    innerGifWrap.append(
      new FakeVideo("https://video.twimg.com/tweet_video/InnerGif.mp4", {
        poster: "https://pbs.twimg.com/tweet_video_thumb/InnerGif.jpg",
        videoWidth: 320,
        videoHeight: 320,
      })
    );

    assert.equal(resolveTargetStatus(innerGifWrap), "901");
    assert.deepEqual(
      readGallery(innerGifWrap)?.photos.map((p) => p.asset),
      ["InnerGif"]
    );
    assert.deepEqual(
      readGallery(outerGifWrap)?.photos.map((p) => p.asset),
      ["OuterGif"]
    );
  } finally {
    globalThis.document = previousDocument;
  }
});

test("readGallery keeps consistent DOM order for mixed GIF 1 -> Photo 2 -> GIF 3 regardless of hovered item", () => {
  const article = new FakeElement("article");
  article.append(new FakeAnchor("/alice/status/777", { id: "_r_777_-time" }));
  const gif1Wrap = article.append(new FakeElement("div"));
  gif1Wrap.append(
    new FakeVideo("https://video.twimg.com/tweet_video/Gif1.mp4", {
      poster: "https://pbs.twimg.com/tweet_video_thumb/Gif1.jpg",
      videoWidth: 300,
      videoHeight: 300,
    })
  );
  const photo2 = article.append(
    new FakeAnchor("/alice/status/777/photo/2", {}, [
      new FakeImage(`${media}Photo2?format=jpg`, {
        naturalWidth: 800,
        naturalHeight: 600,
      }),
    ])
  );
  const gif3Wrap = article.append(new FakeElement("div"));
  gif3Wrap.append(
    new FakeVideo("https://video.twimg.com/tweet_video/Gif3.mp4", {
      poster: "https://pbs.twimg.com/tweet_video_thumb/Gif3.jpg",
      videoWidth: 300,
      videoHeight: 300,
    })
  );

  for (const [target, expectedStart] of [
    [gif1Wrap, 0],
    [photo2, 1],
    [gif3Wrap, 2],
  ]) {
    const gallery = readGallery(target);
    assert.deepEqual(
      gallery?.photos.map((p) => p.asset),
      ["Gif1", "Photo2", "Gif3"]
    );
    assert.equal(gallery?.start, expectedStart);
  }
});

test("readGallery and resolveTargetStatus handle quoted tweets with nested article and deeper nested quotes", () => {
  // Quoted tweet WITH its own nested <article> and two GIFs (no indexed data)
  const outer = new FakeElement("article");
  outer.append(new FakeAnchor("/outer/status/101", { id: "_r_101_-time" }));
  const quoteWithArticle = outer.append(
    new FakeElement("div", {
      "data-slot": "embedded-tweet-frame",
      "data-href": "/quoted/status/202",
    })
  );
  const quotedArticle = quoteWithArticle.append(new FakeElement("article"));
  const qGif1 = quotedArticle.append(new FakeElement("div"));
  qGif1.append(
    new FakeVideo("https://video.twimg.com/tweet_video/one.mp4", {
      poster: "https://pbs.twimg.com/tweet_video_thumb/one.jpg",
      videoWidth: 320,
      videoHeight: 320,
    })
  );
  const qGif2 = quotedArticle.append(new FakeElement("div"));
  qGif2.append(
    new FakeVideo("https://video.twimg.com/tweet_video/two.mp4", {
      poster: "https://pbs.twimg.com/tweet_video_thumb/two.jpg",
      videoWidth: 320,
      videoHeight: 320,
    })
  );

  for (const [target, expectedStart] of [
    [qGif1, 0],
    [qGif2, 1],
  ]) {
    assert.equal(resolveTargetStatus(target), "202");
    const gallery = readGallery(target);
    assert.deepEqual(
      gallery?.photos.map((p) => p.asset),
      ["one", "two"]
    );
    assert.equal(gallery?.start, expectedStart);
  }

  // Quoted tweet (201, no data-href, no own article) containing a deeper quote (301, WITH article)
  const midQuote = outer.append(
    new FakeElement("div", { "data-slot": "embedded-tweet-frame" })
  );
  midQuote.append(new FakeAnchor("/mid/status/201", { id: "_r_201_-time" }));
  const midGif = midQuote.append(new FakeElement("div"));
  midGif.append(
    new FakeVideo("https://video.twimg.com/tweet_video/MidGif.mp4", {
      poster: "https://pbs.twimg.com/tweet_video_thumb/MidGif.jpg",
      videoWidth: 300,
      videoHeight: 300,
    })
  );
  const deepQuote = midQuote.append(
    new FakeElement("div", { "data-slot": "embedded-tweet-frame" })
  );
  const deepArticle = deepQuote.append(new FakeElement("article"));
  deepArticle.append(
    new FakeAnchor("/deep/status/301", { id: "_r_301_-time" })
  );
  const deepGif = deepArticle.append(new FakeElement("div"));
  deepGif.append(
    new FakeVideo("https://video.twimg.com/tweet_video/DeepGif.mp4", {
      poster: "https://pbs.twimg.com/tweet_video_thumb/DeepGif.jpg",
      videoWidth: 300,
      videoHeight: 300,
    })
  );

  assert.equal(resolveTargetStatus(midGif), "201");
  assert.deepEqual(
    readGallery(midGif)?.photos.map((p) => p.asset),
    ["MidGif"]
  );
  assert.equal(resolveTargetStatus(deepGif), "301");
  assert.deepEqual(
    readGallery(deepGif)?.photos.map((p) => p.asset),
    ["DeepGif"]
  );

  // Unresolvable quoted tweet on a focal tweet page must never fall back to location.pathname
  const previousLocation = Object.getOwnPropertyDescriptor(
    globalThis,
    "location"
  );
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin, pathname: "/owner/status/999" },
  });
  try {
    const reply = new FakeElement("article");
    const player = reply.append(new FakeElement("div"));
    player.append(
      new FakeVideo("https://video.twimg.com/tweet_video/Reply.mp4")
    );
    assert.equal(resolveTargetStatus(player), undefined);
    assert.equal(readGallery(player), undefined);

    const bareQuote = new FakeElement("div", {
      "data-slot": "embedded-tweet-frame",
    });
    const bareGif = bareQuote.append(new FakeElement("div"));
    bareGif.append(
      new FakeVideo("https://video.twimg.com/tweet_video/BareGif.mp4")
    );
    assert.equal(resolveTargetStatus(bareGif), undefined);
  } finally {
    if (previousLocation) {
      Object.defineProperty(globalThis, "location", previousLocation);
    }
  }
});
