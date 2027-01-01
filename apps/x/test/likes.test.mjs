import assert from "node:assert/strict";
import test from "node:test";

Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: { cookie: "auth_token=secret; ct0=csrf-token" },
});
Object.defineProperty(globalThis, "location", {
  configurable: true,
  value: { origin: "https://x.com" },
});

const calls = [];
let nextResponse = (url) => ({
  ok: true,
  status: 200,
  json: async () => ({
    data: {
      [url.endsWith("/FavoriteTweet") ? "favorite_tweet" : "unfavorite_tweet"]:
        "Done",
    },
  }),
});

globalThis.fetch = async (url, options) => {
  calls.push({ url, options });
  return nextResponse(url, options);
};

const { clickNativeLikeButton, resolveNativeLikeButton, setTweetLike } =
  await import("../src/likes.ts");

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

  matches(selector) {
    return selector.split(",").some((raw) => {
      const part = raw.trim();
      if (part === "article") return this.tagName === "ARTICLE";
      if (part === "[data-press-control]") {
        return this.attrs.has("data-press-control");
      }
      if (part === 'a[href*="/status/"]') {
        return (
          this.tagName === "A" &&
          (this.getAttribute("href") ?? "").includes("/status/")
        );
      }
      if (part === '[data-engagement-action="like"] button') {
        return (
          this.tagName === "BUTTON" &&
          this.parentElement?.getAttribute("data-engagement-action") === "like"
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

function createTweetArticle({
  tweetId = "100",
  pressed = "false",
  includeButton = true,
  extraButtons = 0,
  quotedTweetId,
  focal = false,
} = {}) {
  const article = new FakeElement("article", focal ? {} : { role: "none" });
  const root = focal
    ? article
    : new FakeElement("div", {
        role: "article",
        "data-href": `/alice/status/${tweetId}`,
      });
  if (!focal) {
    root.append(article);
    article.append(
      new FakeElement("a", {
        href: `/alice/status/${tweetId}`,
        id: "_r_1_-time",
      })
    );
  } else {
    article.append(
      new FakeElement("a", {
        href: `/alice/status/${tweetId}`,
        "aria-current": "page",
      })
    );
  }
  const photoAnchor = article.append(
    new FakeElement("a", { href: `/alice/status/${tweetId}/photo/1` })
  );

  let quotedPhotoAnchor = null;
  if (quotedTweetId) {
    const quoteCard = article.append(
      new FakeElement("div", {
        role: "link",
        "data-slot": "embedded-tweet-frame",
        "data-href": `/bob/status/${quotedTweetId}`,
      })
    );
    const quoteArticle = quoteCard.append(new FakeElement("article"));
    quoteArticle.append(
      new FakeElement("a", {
        href: `/bob/status/${quotedTweetId}`,
      })
    );
    quotedPhotoAnchor = quoteArticle.append(
      new FakeElement("a", { href: `/bob/status/${quotedTweetId}/photo/1` })
    );
    quoteArticle.append(
      new FakeElement("div", { "data-engagement-action": "like" }, [
        new FakeElement("button", { "aria-pressed": "false" }),
      ])
    );
  }

  let button = null;
  if (includeButton) {
    const actionWrap = article.append(
      new FakeElement("div", { "data-engagement-action": "like" })
    );
    button = actionWrap.append(
      new FakeElement("button", { "aria-pressed": pressed })
    );
  }
  for (let i = 0; i < extraButtons; i += 1) {
    article.append(
      new FakeElement("div", { "data-engagement-action": "like" }, [
        new FakeElement("button", { "aria-pressed": pressed }),
      ])
    );
  }
  return { root, article, photoAnchor, quotedPhotoAnchor, button };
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

function createJsonResponse(payload) {
  return {
    url: "",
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

test("likes and unlikes use the matching GraphQL operation", async () => {
  calls.length = 0;
  const signal = new AbortController().signal;
  await setTweetLike("123", true, signal);
  await setTweetLike("123", false, signal);

  assert.equal(
    calls[0].url,
    "https://api.x.com/graphql/gWHQmsY1Atd_XuOoMR2v5A/FavoriteTweet"
  );
  assert.equal(
    calls[1].url,
    "https://api.x.com/graphql/jd_5MSDRzKH4MJ3c4BmrqQ/likeButtonControlUnfavoriteMutation"
  );
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    variables: { tweetId: "123" },
    queryId: "gWHQmsY1Atd_XuOoMR2v5A",
  });
  assert.equal(calls[0].options.credentials, "include");
  assert.equal(calls[0].options.headers["x-csrf-token"], "csrf-token");
  assert.equal(calls[0].options.signal, signal);
});

test("rejects unreadable, unconfirmed, or error GraphQL responses", async () => {
  const signal = new AbortController().signal;
  const cases = [
    {
      name: "unreadable HTML response",
      json: async () => {
        throw new SyntaxError("Unexpected token '<'");
      },
      expected: /FavoriteTweet returned an unreadable response\./,
    },
    {
      name: "empty object response",
      json: async () => ({}),
      expected: /FavoriteTweet did not confirm the update\./,
    },
    {
      name: "empty data object response",
      json: async () => ({ data: {} }),
      expected: /FavoriteTweet did not confirm the update\./,
    },
    {
      name: "unexpected result value",
      json: async () => ({ data: { favorite_tweet: "Pending" } }),
      expected: /FavoriteTweet did not confirm the update\./,
    },
    {
      name: "GraphQL errors array",
      json: async () => ({ errors: [{ message: "denied" }] }),
      expected: /FavoriteTweet returned an error\./,
    },
  ];

  const defaultResponse = nextResponse;
  try {
    for (const testCase of cases) {
      nextResponse = () => ({
        ok: true,
        status: 200,
        json: testCase.json,
      });
      await assert.rejects(
        () => setTweetLike("123", true, signal),
        testCase.expected,
        testCase.name
      );
    }
  } finally {
    nextResponse = defaultResponse;
  }
});

test("resolveNativeLikeButton matches regular and focal tweets and excludes quoted tweets", () => {
  const { photoAnchor, quotedPhotoAnchor, button } = createTweetArticle({
    tweetId: "100",
    pressed: "false",
    quotedTweetId: "200",
  });

  assert.deepEqual(resolveNativeLikeButton(photoAnchor, "100", false), {
    status: "ready",
    button,
    favorited: false,
  });
  // Quoted tweet photo must never resolve to the quoted or outer tweet's like button.
  assert.equal(resolveNativeLikeButton(quotedPhotoAnchor, "200", false), null);
  // Mismatched tweet ID must also be rejected.
  assert.equal(resolveNativeLikeButton(photoAnchor, "999", false), null);

  const focal = createTweetArticle({
    tweetId: "110",
    pressed: "false",
    focal: true,
  });
  assert.deepEqual(resolveNativeLikeButton(focal.photoAnchor, "110", false), {
    status: "ready",
    button: focal.button,
    favorited: false,
  });
});

test("resolveNativeLikeButton returns null when unavailable, disconnected, ambiguous, or disabled", () => {
  const noButton = createTweetArticle({ tweetId: "101", includeButton: false });
  assert.equal(
    resolveNativeLikeButton(noButton.photoAnchor, "101", false),
    null
  );

  const duplicate = createTweetArticle({ tweetId: "102", extraButtons: 1 });
  assert.equal(
    resolveNativeLikeButton(duplicate.photoAnchor, "102", false),
    null
  );

  const disconnected = createTweetArticle({ tweetId: "103" });
  setSubtreeConnected(disconnected.article, false);
  assert.equal(
    resolveNativeLikeButton(disconnected.photoAnchor, "103", false),
    null
  );

  const disabled = createTweetArticle({ tweetId: "104" });
  disabled.button.disabled = true;
  assert.equal(
    resolveNativeLikeButton(disabled.photoAnchor, "104", false),
    null
  );

  const ariaDisabled = createTweetArticle({ tweetId: "105" });
  ariaDisabled.button.setAttribute("aria-disabled", "true");
  assert.equal(
    resolveNativeLikeButton(ariaDisabled.photoAnchor, "105", false),
    null
  );

  const standaloneAnchor = new FakeElement("a", {
    href: "/alice/status/106/photo/1",
  });
  assert.equal(resolveNativeLikeButton(standaloneAnchor, "106", false), null);
});

test("resolveNativeLikeButton detects state conflict without hiding the mismatch", () => {
  const { photoAnchor, button } = createTweetArticle({
    tweetId: "107",
    pressed: "true",
  });

  assert.deepEqual(resolveNativeLikeButton(photoAnchor, "107", false), {
    status: "conflict",
    button,
    favorited: true,
  });
  assert.deepEqual(resolveNativeLikeButton(photoAnchor, "107", true), {
    status: "ready",
    button,
    favorited: true,
  });
});

test("resolveNativeLikeButton ignores attribution links inside [data-press-control]", () => {
  const { article, photoAnchor, button } = createTweetArticle({
    tweetId: "300",
    pressed: "false",
    focal: true,
  });
  const press = article.append(
    new FakeElement("div", { "data-press-control": "" })
  );
  press.append(
    new FakeElement("a", { href: "/nanajiang8888/status/2137784678798995625" })
  );
  assert.deepEqual(resolveNativeLikeButton(photoAnchor, "300", false), {
    status: "ready",
    button,
    favorited: false,
  });
});

test("clickNativeLikeButton resolves when button flips and GraphQL confirms Done", async () => {
  const { button } = createTweetArticle({ tweetId: "201", pressed: "false" });
  const page = createFakePage(async (url) => ({
    ...createJsonResponse({ data: { favorite_tweet: "Done" } }),
    url,
  }));

  let clicked = 0;
  button.onClick = () => {
    clicked += 1;
    button.setAttribute("aria-pressed", "true");
    void page.fetch("https://api.x.com/graphql/hash/FavoriteTweet", {
      method: "POST",
      body: JSON.stringify({ variables: { tweetId: "201" } }),
    });
  };

  await clickNativeLikeButton(button, true, new AbortController().signal, {
    tweetId: "201",
    page,
    timeoutMs: 300,
    flipTimeoutMs: 100,
  });
  assert.equal(clicked, 1);
  assert.equal(button.getAttribute("aria-pressed"), "true");
});

test("clickNativeLikeButton rejects on GraphQL error or non-Done confirmation", async () => {
  for (const [payload, pattern] of [
    [
      { errors: [{ message: "rate limited" }] },
      /likeButtonControlUnfavoriteMutation returned an error\./,
    ],
    [
      { data: { unfavorite_tweet: "Pending" } },
      /likeButtonControlUnfavoriteMutation did not confirm the update\./,
    ],
  ]) {
    const { button } = createTweetArticle({
      tweetId: "202",
      pressed: "true",
    });
    const page = createFakePage(async (url) => ({
      ...createJsonResponse(payload),
      url,
    }));
    button.onClick = () => {
      button.setAttribute("aria-pressed", "false");
      void page.fetch(
        "https://api.x.com/graphql/hash/likeButtonControlUnfavoriteMutation",
        {
          method: "POST",
          body: JSON.stringify({ variables: { tweetId: "202" } }),
        }
      );
    };

    await assert.rejects(
      () =>
        clickNativeLikeButton(button, false, new AbortController().signal, {
          tweetId: "202",
          page,
          timeoutMs: 300,
          flipTimeoutMs: 100,
        }),
      pattern
    );
  }
});

test("clickNativeLikeButton rejects when button does not flip or rolls back", async () => {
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
    const noFlip = createTweetArticle({ tweetId: "203", pressed: "false" });
    const pageNoFlip = createFakePage(async () => createJsonResponse({}));
    noFlip.button.onClick = () => {};
    await assert.rejects(
      () =>
        clickNativeLikeButton(
          noFlip.button,
          true,
          new AbortController().signal,
          {
            tweetId: "203",
            page: pageNoFlip,
            timeoutMs: 300,
            flipTimeoutMs: 25,
          }
        ),
      /FavoriteTweet native button did not respond\./
    );

    const rollback = createTweetArticle({ tweetId: "204", pressed: "false" });
    const pageRollback = createFakePage(async () => createJsonResponse({}));
    rollback.button.onClick = () => {
      rollback.button.setAttribute("aria-pressed", "true");
      setTimeout(() => {
        rollback.button.setAttribute("aria-pressed", "false");
      }, 15);
    };
    await assert.rejects(
      () =>
        clickNativeLikeButton(
          rollback.button,
          true,
          new AbortController().signal,
          {
            tweetId: "204",
            page: pageRollback,
            timeoutMs: 300,
            flipTimeoutMs: 100,
          }
        ),
      /FavoriteTweet rolled back on the page\./
    );
  } finally {
    globalThis.MutationObserver = previousObserver;
  }
});

test("clickNativeLikeButton rejects on abort or timeout", async () => {
  const aborted = createTweetArticle({ tweetId: "205", pressed: "false" });
  const page = createFakePage(async () => createJsonResponse({}));
  const controller = new AbortController();
  aborted.button.onClick = () => {
    aborted.button.setAttribute("aria-pressed", "true");
    setTimeout(() => controller.abort(new Error("cancelled by preview")), 15);
  };
  await assert.rejects(
    () =>
      clickNativeLikeButton(aborted.button, true, controller.signal, {
        tweetId: "205",
        page,
        timeoutMs: 300,
        flipTimeoutMs: 100,
      }),
    /cancelled by preview/
  );

  const timedOut = createTweetArticle({ tweetId: "206", pressed: "false" });
  timedOut.button.onClick = () => {
    timedOut.button.setAttribute("aria-pressed", "true");
    void page.fetch("https://api.x.com/graphql/hash/FavoriteTweet", {
      method: "POST",
      body: JSON.stringify({ variables: { tweetId: "205" } }),
    });
  };
  await assert.rejects(
    () =>
      clickNativeLikeButton(
        timedOut.button,
        true,
        new AbortController().signal,
        { tweetId: "206", page, timeoutMs: 40, flipTimeoutMs: 20 }
      ),
    /FavoriteTweet timed out\./
  );
});
