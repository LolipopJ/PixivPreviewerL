import assert from "node:assert/strict";
import test from "node:test";

Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: { cookie: "SINAGLOBAL=1; XSRF-TOKEN=xsrf-token%3D1; SUB=secret" },
});
Object.defineProperty(globalThis, "location", {
  configurable: true,
  value: { origin: "https://weibo.com" },
});

const calls = [];
let nextResponse = () => ({
  ok: true,
  status: 200,
  json: async () => ({ ok: 1 }),
});

globalThis.fetch = async (url, options) => {
  calls.push({ url, options });
  return nextResponse(url, options);
};

const { resetCachedWeiboCsrfToken } = await import("../src/ajax.ts");
const {
  clickNativeLikeButton,
  isWeiboLikeMutationUrl,
  readWeiboLikeButtonState,
  resolveNativeLikeButton,
  setStatusLike,
} = await import("../src/likes.ts");

class FakeElement {
  constructor(tagName, attrs = {}, children = []) {
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.children = [];
    this.parentElement = null;
    this.isConnected = true;
    this.disabled = false;
    this.onClick = null;
    this.observers = new Set();
    for (const child of children) this.append(child);
  }

  get className() {
    return this.getAttribute("class") ?? "";
  }

  get href() {
    const raw = this.getAttribute("href");
    if (!raw) return "";
    try {
      return new URL(raw, "https://weibo.com").href;
    } catch {
      return raw;
    }
  }

  append(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }

  setAttribute(name, value) {
    this.attrs.set(name, String(value));
    for (let node = this; node; node = node.parentElement) {
      for (const callback of node.observers) callback();
    }
  }

  click() {
    this.onClick?.();
  }

  hasClass(name) {
    return this.className.split(/\s+/).includes(name);
  }

  contains(other) {
    for (let node = other; node; node = node.parentElement) {
      if (node === this) return true;
    }
    return false;
  }

  matches(selector) {
    return selector.split(",").some((raw) => {
      const part = raw.trim();
      if (part === "article") return this.tagName === "ARTICLE";
      if (part === "[action-type='feed_list_item']") {
        return this.getAttribute("action-type") === "feed_list_item";
      }
      if (part === ".vue-feed-item") return this.hasClass("vue-feed-item");
      if (part === ".retweet") return this.hasClass("retweet");
      if (part === "[class*='_retweet_']") {
        return this.className.includes("_retweet_");
      }
      if (part === ".item1 .con1") {
        return (
          this.hasClass("con1") &&
          Boolean(this.parentElement?.closest(".item1"))
        );
      }
      if (part === ".item1") return this.hasClass("item1");
      if (part === '[class*="_album_"]') {
        return this.className.includes("_album_");
      }
      if (part === ".woo-picture-main")
        return this.hasClass("woo-picture-main");
      if (part === "[mid]") return this.attrs.has("mid");
      if (part === "[data-mid]") return this.attrs.has("data-mid");
      if (part === "a[href]") {
        return this.tagName === "A" && this.attrs.has("href");
      }
      if (part === "button") return this.tagName === "BUTTON";
      if (part === ".woo-like-main") return this.hasClass("woo-like-main");
      if (part === ".woo-like-liked") return this.hasClass("woo-like-liked");
      if (part === ".woo-like-an") return this.hasClass("woo-like-an");
      if (part === ".woo-font--liked") return this.hasClass("woo-font--liked");
      if (part === ".woo-like-iconWrap") {
        return this.hasClass("woo-like-iconWrap");
      }
      if (part === "[class]") return this.attrs.has("class");
      if (part === "use") return this.tagName === "USE";
      if (part === "svg") return this.tagName === "SVG";
      if (part === "svg path") {
        return (
          this.tagName === "PATH" && Boolean(this.parentElement?.closest("svg"))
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

  querySelectorAll(selector) {
    const results = [];
    const visit = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) results.push(child);
        visit(child);
      }
    };
    visit(this);
    return results;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

function setSubtreeConnected(node, connected) {
  node.isConnected = connected;
  for (const child of node.children) setSubtreeConnected(child, connected);
}

function createLikeButton({ liked = false } = {}) {
  return new FakeElement(
    "button",
    {
      class: liked ? "woo-like-main woo-like-liked" : "woo-like-main",
      title: liked ? "取消赞" : "赞",
    },
    [new FakeElement("span", { class: "woo-like-iconWrap" })]
  );
}

function createFeedPost({
  mid = "5373191310282100",
  liked = false,
  includeButton = true,
  retweetMid,
  retweetButtonKind = "none",
} = {}) {
  const article = new FakeElement("article", { mid });
  const img = article.append(
    new FakeElement("img", { class: "woo-picture-img" })
  );

  let retweetImg = null;
  let retweetButton = null;
  if (retweetMid) {
    const retweet = article.append(
      new FakeElement("div", { class: "retweet", mid: retweetMid })
    );
    retweetImg = retweet.append(
      new FakeElement("img", { class: "woo-picture-img" })
    );
    if (retweetButtonKind === "link") {
      retweet.append(
        new FakeElement("a", {
          href: `/123/${retweetMid}`,
          class: "woo-like-main",
        })
      );
    } else if (retweetButtonKind === "button") {
      retweetButton = retweet.append(createLikeButton({ liked: false }));
    }
  }

  let button = null;
  if (includeButton) {
    button = article.append(createLikeButton({ liked }));
  }
  return { article, img, button, retweetImg, retweetButton };
}

function createFakePage(fetchImpl) {
  return {
    fetch: fetchImpl,
    XMLHttpRequest: class {
      addEventListener() {}
      send() {}
    },
  };
}

function createJsonResponse(payload, url) {
  return {
    url,
    headers: {
      get(name) {
        return name.toLowerCase() === "content-type"
          ? "application/json; charset=utf-8"
          : null;
      },
    },
    clone() {
      return {
        json: async () => payload,
      };
    },
  };
}

test("likes and unlikes post form data to the matching Weibo AJAX endpoint", async () => {
  calls.length = 0;
  const signal = new AbortController().signal;
  await setStatusLike("5373191310282100", true, signal);
  await setStatusLike("5373191310282100", false, signal);
  assert.equal(calls[0].url, "https://weibo.com/ajax/statuses/setLike");
  assert.equal(calls[1].url, "https://weibo.com/ajax/statuses/cancelLike");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.credentials, "same-origin");
  assert.equal(calls[0].options.body, "id=5373191310282100");
  assert.equal(calls[1].options.body, "id=5373191310282100");
  assert.equal(
    calls[0].options.headers["Content-Type"],
    "application/x-www-form-urlencoded"
  );
  assert.equal(calls[0].options.headers["X-Requested-With"], "XMLHttpRequest");
  assert.equal(calls[0].options.headers["X-XSRF-TOKEN"], "xsrf-token=1");
  assert.equal(calls[0].options.signal, signal);
});

test("rejects non-numeric ids, missing XSRF token, HTTP failures, and unconfirmed responses", async () => {
  const signal = new AbortController().signal;
  await assert.rejects(
    () => setStatusLike("Rusn6A4li", true, signal),
    /numeric status id/
  );

  const defaultResponse = nextResponse;
  try {
    nextResponse = () => ({
      ok: false,
      status: 403,
      json: async () => ({ ok: 0 }),
    });
    await assert.rejects(
      () => setStatusLike("5373191310282100", true, signal),
      /setLike failed with HTTP 403/
    );

    nextResponse = () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError("Unexpected token '<'");
      },
    });
    await assert.rejects(
      () => setStatusLike("5373191310282100", false, signal),
      /cancelLike returned an unreadable response\./
    );

    nextResponse = () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: 0, msg: "login required" }),
    });
    await assert.rejects(
      () => setStatusLike("5373191310282100", true, signal),
      /setLike failed: login required/
    );
  } finally {
    nextResponse = defaultResponse;
  }

  const originalCookie = globalThis.document.cookie;
  try {
    globalThis.document.cookie = "SINAGLOBAL=1";
    await assert.rejects(
      () => setStatusLike("5373191310282100", true, signal),
      /signed-in session/
    );
  } finally {
    globalThis.document.cookie = originalCookie;
  }
});

test("isWeiboLikeMutationUrl matches setLike and cancelLike on weibo.com", () => {
  assert.equal(
    isWeiboLikeMutationUrl(
      "https://weibo.com/ajax/statuses/setLike",
      "setLike"
    ),
    true
  );
  assert.equal(
    isWeiboLikeMutationUrl("/ajax/statuses/cancelLike", "cancelLike"),
    true
  );
  assert.equal(
    isWeiboLikeMutationUrl(
      "https://evil.example/ajax/statuses/setLike",
      "setLike"
    ),
    false
  );
});

test("resolveNativeLikeButton matches regular posts, isolates retweets, excludes album/comment/missing/disconnected/disabled, and detects conflicts", () => {
  const regular = createFeedPost({ mid: "5373191310282100", liked: false });
  assert.deepEqual(
    resolveNativeLikeButton(regular.img, "5373191310282100", false),
    { status: "ready", button: regular.button, favorited: false }
  );
  assert.deepEqual(
    resolveNativeLikeButton(regular.img, "5373191310282100", true),
    { status: "conflict", button: regular.button, favorited: false }
  );

  // Retweet without own button or with only <a> link must NEVER resolve to outer post button
  const retweetLinkOnly = createFeedPost({
    mid: "1000001",
    retweetMid: "2000002",
    retweetButtonKind: "link",
  });
  assert.equal(
    resolveNativeLikeButton(retweetLinkOnly.retweetImg, "2000002", false),
    null
  );
  assert.equal(
    resolveNativeLikeButton(retweetLinkOnly.retweetImg, "1000001", false),
    null
  );

  // Retweet with its own explicit <button> resolves only inside retweet scope
  const retweetWithBtn = createFeedPost({
    mid: "1000001",
    retweetMid: "2000002",
    retweetButtonKind: "button",
  });
  assert.deepEqual(
    resolveNativeLikeButton(retweetWithBtn.retweetImg, "2000002", false),
    { status: "ready", button: retweetWithBtn.retweetButton, favorited: false }
  );

  // Album grid & comment area must return null
  const album = new FakeElement("div", { class: "_album_123" });
  const albumPost = album.append(createFeedPost({ mid: "3000003" }).article);
  const albumImg = albumPost.querySelector("img") ?? albumPost.children[0];
  assert.equal(resolveNativeLikeButton(albumImg, "3000003", false), null);

  const commentPost = new FakeElement("article", { mid: "4000004" });
  const item1 = commentPost.append(new FakeElement("div", { class: "item1" }));
  const con1 = item1.append(new FakeElement("div", { class: "con1" }));
  const commentImg = con1.append(new FakeElement("img"));
  commentPost.append(createLikeButton());
  assert.equal(resolveNativeLikeButton(commentImg, "4000004", false), null);

  // Missing button / disconnected / disabled
  const noBtn = createFeedPost({ mid: "5000005", includeButton: false });
  assert.equal(resolveNativeLikeButton(noBtn.img, "5000005", false), null);

  const disconnected = createFeedPost({ mid: "6000006" });
  setSubtreeConnected(disconnected.article, false);
  assert.equal(
    resolveNativeLikeButton(disconnected.img, "6000006", false),
    null
  );

  const disabled = createFeedPost({ mid: "7000007" });
  disabled.button.disabled = true;
  assert.equal(resolveNativeLikeButton(disabled.img, "7000007", false), null);
});

test("clickNativeLikeButton resolves on ok === 1 and rejects on error, rollback, timeout, and abort", async () => {
  const previousObserver = globalThis.MutationObserver;
  globalThis.MutationObserver = class {
    constructor(callback) {
      this.callback = callback;
      this.target = null;
    }
    observe(target) {
      this.target = target;
      target.observers.add(this.callback);
    }
    disconnect() {
      this.target?.observers.delete(this.callback);
    }
  };

  try {
    // Success like & cancelLike
    const { button } = createFeedPost({ mid: "8000001", liked: false });
    const okPage = createFakePage(async (url) =>
      createJsonResponse({ ok: 1 }, url)
    );
    button.onClick = () => {
      button.setAttribute("class", "woo-like-main woo-like-liked");
      button.setAttribute("title", "取消赞");
      void okPage.fetch("https://weibo.com/ajax/statuses/setLike", {
        method: "POST",
        body: "id=8000001",
      });
    };
    await clickNativeLikeButton(button, true, new AbortController().signal, {
      statusId: "8000001",
      page: okPage,
      timeoutMs: 300,
    });

    button.onClick = () => {
      button.setAttribute("class", "woo-like-main");
      button.setAttribute("title", "赞");
      void okPage.fetch("https://weibo.com/ajax/statuses/cancelLike", {
        method: "POST",
        body: "id=8000001",
      });
    };
    await clickNativeLikeButton(button, false, new AbortController().signal, {
      statusId: "8000001",
      page: okPage,
      timeoutMs: 300,
    });

    // Error response (ok !== 1)
    const errPost = createFeedPost({ mid: "8000002", liked: false });
    const errPage = createFakePage(async (url) =>
      createJsonResponse({ ok: 0, msg: "too fast" }, url)
    );
    errPost.button.onClick = () => {
      void errPage.fetch("https://weibo.com/ajax/statuses/setLike", {
        body: "id=8000002",
      });
    };
    await assert.rejects(
      () =>
        clickNativeLikeButton(
          errPost.button,
          true,
          new AbortController().signal,
          { statusId: "8000002", page: errPage, timeoutMs: 300 }
        ),
      /setLike failed: too fast/
    );

    // Rollback
    const rollbackPost = createFeedPost({ mid: "8000003", liked: false });
    const idlePage = createFakePage(async (url) =>
      createJsonResponse({ ok: 1 }, url)
    );
    rollbackPost.button.onClick = () => {
      rollbackPost.button.setAttribute("class", "woo-like-main woo-like-liked");
      rollbackPost.button.setAttribute("title", "取消赞");
      setTimeout(() => {
        rollbackPost.button.setAttribute("class", "woo-like-main");
        rollbackPost.button.setAttribute("title", "赞");
      }, 10);
    };
    await assert.rejects(
      () =>
        clickNativeLikeButton(
          rollbackPost.button,
          true,
          new AbortController().signal,
          { statusId: "8000003", page: idlePage, timeoutMs: 300 }
        ),
      /setLike rolled back on the page\./
    );

    // Timeout
    const timeoutPost = createFeedPost({ mid: "8000004", liked: false });
    timeoutPost.button.onClick = () => {
      timeoutPost.button.setAttribute("class", "woo-like-main woo-like-liked");
      timeoutPost.button.setAttribute("title", "取消赞");
      void idlePage.fetch("https://weibo.com/ajax/statuses/setLike", {
        method: "POST",
        body: "id=8000003",
      });
    };
    await assert.rejects(
      () =>
        clickNativeLikeButton(
          timeoutPost.button,
          true,
          new AbortController().signal,
          { statusId: "8000004", page: idlePage, timeoutMs: 35 }
        ),
      /setLike timed out\./
    );

    // Abort
    const abortPost = createFeedPost({ mid: "8000005", liked: false });
    const controller = new AbortController();
    abortPost.button.onClick = () => {
      setTimeout(() => controller.abort(new Error("preview dismissed")), 10);
    };
    await assert.rejects(
      () =>
        clickNativeLikeButton(abortPost.button, true, controller.signal, {
          statusId: "8000005",
          page: idlePage,
          timeoutMs: 300,
        }),
      /preview dismissed/
    );
  } finally {
    globalThis.MutationObserver = previousObserver;
  }
});

test("readWeiboLikeButtonState recognizes liked buttons even when title stays 赞", () => {
  // 1. Static title="赞" with .woo-like-liked class
  const withClass = new FakeElement(
    "button",
    { class: "woo-like-main woo-like-liked", title: "赞" },
    [new FakeElement("span", { class: "woo-like-iconWrap" })]
  );
  assert.equal(readWeiboLikeButtonState(withClass), true);

  // 2. Static title="赞" with SVG <use xlink:href="#woo_svg_liked">
  const withSvgUse = new FakeElement(
    "button",
    { class: "woo-like-main", title: "赞" },
    [
      new FakeElement("span", { class: "woo-like-iconWrap" }, [
        new FakeElement("svg", {}, [
          new FakeElement("use", { "xlink:href": "#woo_svg_liked" }),
        ]),
      ]),
    ]
  );
  assert.equal(readWeiboLikeButtonState(withSvgUse), true);

  // 3. Static title="赞" with .woo-like-an on iconWrap
  const withAnimClass = new FakeElement(
    "button",
    { class: "woo-like-main", title: "赞" },
    [new FakeElement("span", { class: "woo-like-iconWrap woo-like-an" })]
  );
  assert.equal(readWeiboLikeButtonState(withAnimClass), true);

  // 4. Static title="赞" with liked class on parent wrapper
  const wrapper = new FakeElement("div", {
    class: "toolbar_likebox_abc _liked_xyz",
  });
  const childBtn = wrapper.append(
    new FakeElement("button", { class: "woo-like-main", title: "赞" })
  );
  assert.equal(readWeiboLikeButtonState(childBtn), true);

  // 5. Static title="赞" with Weibo brand orange/red color on icon
  const withColor = new FakeElement(
    "button",
    { class: "woo-like-main", title: "赞" },
    [
      new FakeElement("span", { class: "woo-like-iconWrap" }, [
        new FakeElement("svg", { color: "rgb(255, 130, 0)" }),
      ]),
    ]
  );
  assert.equal(readWeiboLikeButtonState(withColor), true);

  // 6. Unliked button with #woo_svg_like stays false
  const unlikedSvg = new FakeElement(
    "button",
    { class: "woo-like-main", title: "赞" },
    [
      new FakeElement("span", { class: "woo-like-iconWrap" }, [
        new FakeElement("svg", {}, [
          new FakeElement("use", { "xlink:href": "#woo_svg_like" }),
        ]),
      ]),
    ]
  );
  assert.equal(readWeiboLikeButtonState(unlikedSvg), false);
});

test("s.weibo.com supports native like proxy-click, legacy endpoints, and Set-Cookie XSRF-TOKEN fallback", async () => {
  const originalLocation = globalThis.location;
  const originalCookie = globalThis.document.cookie;
  const originalGm = globalThis.GM_xmlhttpRequest;
  const gmCalls = [];
  resetCachedWeiboCsrfToken();
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "https://s.weibo.com", hostname: "s.weibo.com" },
  });
  globalThis.document.cookie = "SUB=secret";

  try {
    assert.equal(
      isWeiboLikeMutationUrl(
        "https://s.weibo.com/ajax_Mblog/likeAdd",
        "setLike"
      ),
      true
    );
    assert.equal(
      isWeiboLikeMutationUrl(
        "https://s.weibo.com/ajax_Mblog/likeDel",
        "cancelLike"
      ),
      true
    );
    assert.equal(
      isWeiboLikeMutationUrl("https://s.weibo.com/aj/v6/like/add", "setLike"),
      true
    );

    // Native button inside search card resolves and confirms code 100000 without s.weibo.com XSRF cookie
    const card = new FakeElement("div", {
      class: "card-wrap",
      "action-type": "feed_list_item",
      mid: "555666",
    });
    const target = card.append(new FakeElement("img"));
    const likeBtn = card.append(
      new FakeElement("button", { class: "woo-like-main", title: "赞" })
    );
    const matched = resolveNativeLikeButton(target, "555666", false);
    assert.equal(matched?.status, "ready");
    assert.equal(matched?.button, likeBtn);

    const page = createFakePage(async (url) =>
      createJsonResponse({ code: "100000" }, url)
    );
    likeBtn.onClick = () => {
      likeBtn.setAttribute("class", "woo-like-main woo-like-liked");
      void page.fetch("https://s.weibo.com/ajax_Mblog/likeAdd", {
        body: "mid=555666",
      });
    };
    await clickNativeLikeButton(likeBtn, true, new AbortController().signal, {
      statusId: "555666",
      page,
      settleDelayMs: 10,
    });

    // Direct fallback on s.weibo.com captures XSRF-TOKEN from weibo.com Set-Cookie response header
    globalThis.GM_xmlhttpRequest = (details) => {
      gmCalls.push(details);
      if (details.method === "GET") {
        details.onload?.({
          status: 200,
          responseText: JSON.stringify({ ok: 1 }),
          responseHeaders: "set-cookie: XSRF-TOKEN=from-header%3D9; Path=/\r\n",
        });
      } else {
        details.onload?.({
          status: 200,
          responseText: JSON.stringify({ ok: 1 }),
          responseHeaders: "",
        });
      }
      return { abort() {} };
    };
    await setStatusLike("123456", true, new AbortController().signal);
    assert.equal(gmCalls.length, 2);
    assert.equal(gmCalls[0].method, "GET");
    assert.equal(gmCalls[1].method, "POST");
    assert.equal(gmCalls[1].url, "https://weibo.com/ajax/statuses/setLike");
    assert.equal(gmCalls[1].anonymous, false);
    assert.equal(gmCalls[1].data, "id=123456");
    assert.equal(gmCalls[1].headers["X-XSRF-TOKEN"], "from-header=9");
    assert.equal(gmCalls[1].headers.Referer, "https://weibo.com/");
  } finally {
    resetCachedWeiboCsrfToken();
    globalThis.document.cookie = originalCookie;
    Object.defineProperty(globalThis, "location", {
      configurable: true,
      value: originalLocation,
    });
    if (originalGm === undefined) {
      delete globalThis.GM_xmlhttpRequest;
    } else {
      globalThis.GM_xmlhttpRequest = originalGm;
    }
  }
});

test("s.weibo.com records like state from text/html XHR responses and parent anchor title/class updates", async () => {
  const originalLocation = globalThis.location;
  const originalCookie = globalThis.document.cookie;
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "https://s.weibo.com", hostname: "s.weibo.com" },
  });
  globalThis.document.cookie = "SUB=secret";

  try {
    assert.equal(
      isWeiboLikeMutationUrl("https://s.weibo.com/ajax_Mblog/like", "setLike"),
      true
    );
    assert.equal(
      isWeiboLikeMutationUrl(
        "https://s.weibo.com/ajax_Mblog/like",
        "cancelLike"
      ),
      true
    );

    const card = new FakeElement("div", {
      class: "card-wrap",
      "action-type": "feed_list_item",
      mid: "777888",
    });
    const target = card.append(new FakeElement("img"));
    const anchor = card.append(
      new FakeElement("a", {
        "action-type": "feed_list_like",
        "action-data": "mid=777888",
        title: "赞",
      })
    );
    const likeBtn = anchor.append(
      new FakeElement("button", { class: "woo-like-main" })
    );

    assert.equal(readWeiboLikeButtonState(likeBtn), false);
    const matched = resolveNativeLikeButton(target, "777888", false);
    assert.equal(matched?.status, "ready");
    assert.equal(matched?.button, likeBtn);

    class FakeXhr extends EventTarget {
      responseURL = "https://s.weibo.com/ajax_Mblog/likeAdd";
      responseType = "";
      responseText = JSON.stringify({ code: "100000", msg: "" });
      getResponseHeader(name) {
        return name.toLowerCase() === "content-type"
          ? "text/html; charset=utf-8"
          : null;
      }
      send() {
        this.dispatchEvent(new Event("load"));
      }
    }
    const page = {
      fetch: async () => createJsonResponse({}, "https://s.weibo.com/"),
      XMLHttpRequest: FakeXhr,
    };
    likeBtn.onClick = () => {
      anchor.setAttribute("title", "取消赞");
      const xhr = new page.XMLHttpRequest();
      xhr.send("mid=777888");
    };

    await clickNativeLikeButton(likeBtn, true, new AbortController().signal, {
      statusId: "777888",
      page,
      settleDelayMs: 10,
    });
    assert.equal(readWeiboLikeButtonState(likeBtn), true);

    // s.weibo.com 取消点赞同样请求 /ajax_Mblog/likeAdd 并返回 data.is_del: 1
    assert.equal(
      isWeiboLikeMutationUrl(
        "https://s.weibo.com/ajax_Mblog/likeAdd?__rnd=1797161624182",
        "cancelLike"
      ),
      true
    );
    class FakeUnlikeXhr extends EventTarget {
      responseURL =
        "https://s.weibo.com/ajax_Mblog/likeAdd?__rnd=1797161624182";
      responseType = "";
      responseText = JSON.stringify({
        code: "100000",
        data: { is_del: 1 },
        msg: "",
      });
      getResponseHeader(name) {
        return name.toLowerCase() === "content-type"
          ? "text/html; charset=utf-8"
          : null;
      }
      send() {
        this.dispatchEvent(new Event("load"));
      }
    }
    const unlikePage = {
      fetch: async () => createJsonResponse({}, "https://s.weibo.com/"),
      XMLHttpRequest: FakeUnlikeXhr,
    };
    likeBtn.onClick = () => {
      anchor.setAttribute("title", "赞");
      const xhr = new unlikePage.XMLHttpRequest();
      xhr.send("mid=777888");
    };
    await clickNativeLikeButton(likeBtn, false, new AbortController().signal, {
      statusId: "777888",
      page: unlikePage,
      settleDelayMs: 10,
    });
    assert.equal(readWeiboLikeButtonState(likeBtn), false);
  } finally {
    globalThis.document.cookie = originalCookie;
    Object.defineProperty(globalThis, "location", {
      configurable: true,
      value: originalLocation,
    });
  }
});
