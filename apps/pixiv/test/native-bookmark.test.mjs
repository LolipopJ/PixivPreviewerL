import assert from "node:assert/strict";
import test from "node:test";

let nextDataText = JSON.stringify({
  props: {
    pageProps: {
      isLoggedIn: true,
      serverSerializedPreloadedState: JSON.stringify({
        api: { token: "pixiv-csrf-token" },
      }),
      gaUserData: { userId: "12345" },
    },
  },
});

Object.defineProperty(globalThis, "document", {
  configurable: true,
  value: {
    getElementById(id) {
      if (id === "__NEXT_DATA__") return { textContent: nextDataText };
      return null;
    },
  },
});

Object.defineProperty(globalThis, "location", {
  configurable: true,
  value: { origin: "https://www.pixiv.net", pathname: "/discovery" },
});

const {
  clickNativeBookmarkButton,
  isBookmarkMutationUrl,
  readPixivSession,
  resolveNativeBookmarkButton,
} = await import("../src/services/native-bookmark.ts");

class FakeElement {
  constructor(tagName, attrs = {}, children = []) {
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.style = {};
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

  hasClass(name) {
    return (this.getAttribute("class") ?? "").split(/\s+/).includes(name);
  }

  matches(selector) {
    return selector.split(",").some((raw) => {
      const part = raw.trim();
      if (part === ".pp-sort-bookmark")
        return this.hasClass("pp-sort-bookmark");
      if (part === "button") return this.tagName === "BUTTON";
      if (part === "button.gtm-main-bookmark") {
        return this.tagName === "BUTTON" && this.hasClass("gtm-main-bookmark");
      }
      if (part === "svg") return this.tagName === "SVG";
      if (part === "path") return this.tagName === "PATH";
      if (part === "main") return this.tagName === "MAIN";
      if (part === "aside") return this.tagName === "ASIDE";
      if (part === "nav") return this.tagName === "NAV";
      if (part === 'a[href*="/artworks/"]') {
        return (
          this.tagName === "A" &&
          (this.getAttribute("href") ?? "").includes("/artworks/")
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

function createHeartButton({ bookmarked = false, className = "" } = {}) {
  const svg = new FakeElement("svg", {
    fill: bookmarked ? "rgb(255, 64, 96)" : "currentColor",
  });
  return new FakeElement("button", className ? { class: className } : {}, [
    svg,
  ]);
}

function createArtworkCard({
  illustId = "123456",
  bookmarked = false,
  includeButton = true,
  sortCard = false,
  extraIllustId,
} = {}) {
  const card = new FakeElement("li");
  const anchor = card.append(
    new FakeElement("a", { href: `/artworks/${illustId}` })
  );
  if (extraIllustId) {
    card.append(new FakeElement("a", { href: `/artworks/${extraIllustId}` }));
  }
  let button = null;
  if (sortCard) {
    button = card.append(
      createHeartButton({ bookmarked, className: "pp-sort-bookmark" })
    );
  } else if (includeButton) {
    button = card.append(createHeartButton({ bookmarked }));
  }
  return { card, anchor, button };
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

test("readPixivSession extracts token and userId and rejects logged-out pages", () => {
  assert.deepEqual(readPixivSession(), {
    token: "pixiv-csrf-token",
    userId: "12345",
  });

  const prev = nextDataText;
  try {
    nextDataText = JSON.stringify({
      props: { pageProps: { isLoggedIn: false } },
    });
    assert.throws(() => readPixivSession("sign in first"), /sign in first/);
  } finally {
    nextDataText = prev;
  }
});

test("isBookmarkMutationUrl matches Pixiv bookmark add and delete endpoints", () => {
  assert.equal(
    isBookmarkMutationUrl(
      "https://www.pixiv.net/ajax/illusts/bookmarks/add",
      "add"
    ),
    true
  );
  assert.equal(
    isBookmarkMutationUrl("/ajax/illusts/bookmarks/delete", "delete"),
    true
  );
  assert.equal(
    isBookmarkMutationUrl(
      "https://evil.example/ajax/illusts/bookmarks/add",
      "add"
    ),
    false
  );
});

test("resolveNativeBookmarkButton matches regular card, excludes sort cards, multi-artwork containers, missing/disabled/disconnected nodes, and detects conflicts", () => {
  const regular = createArtworkCard({ illustId: "1001", bookmarked: false });
  assert.deepEqual(resolveNativeBookmarkButton(regular.anchor, "1001", false), {
    status: "ready",
    button: regular.button,
    favorited: false,
  });
  assert.deepEqual(resolveNativeBookmarkButton(regular.anchor, "1001", true), {
    status: "conflict",
    button: regular.button,
    favorited: false,
  });

  const sortCard = createArtworkCard({ illustId: "1002", sortCard: true });
  assert.equal(
    resolveNativeBookmarkButton(sortCard.anchor, "1002", false),
    null
  );

  const multi = createArtworkCard({
    illustId: "1003",
    extraIllustId: "9999",
  });
  assert.equal(resolveNativeBookmarkButton(multi.anchor, "1003", false), null);

  const noBtn = createArtworkCard({ illustId: "1004", includeButton: false });
  assert.equal(resolveNativeBookmarkButton(noBtn.anchor, "1004", false), null);

  const disconnected = createArtworkCard({ illustId: "1005" });
  setSubtreeConnected(disconnected.card, false);
  assert.equal(
    resolveNativeBookmarkButton(disconnected.anchor, "1005", false),
    null
  );

  const disabled = createArtworkCard({ illustId: "1006" });
  disabled.button.disabled = true;
  assert.equal(
    resolveNativeBookmarkButton(disabled.anchor, "1006", false),
    null
  );
});

test("concurrent bookmarks use their own responses in reverse order", async () => {
  const url = "https://www.pixiv.net/ajax/illusts/bookmarks/add";
  const pending = new Map();
  const page = createFakePage(
    (_, { body }) =>
      new Promise((resolve) => pending.set(JSON.parse(body).illust_id, resolve))
  );
  const add = (targetId) => {
    const { button } = createArtworkCard({
      illustId: targetId,
      bookmarked: false,
    });
    button.onClick = () => {
      button.querySelector("svg").setAttribute("fill", "rgb(255, 64, 96)");
      void page.fetch(url, {
        method: "POST",
        body: JSON.stringify({ illust_id: targetId }),
      });
    };
    return clickNativeBookmarkButton(
      button,
      true,
      new AbortController().signal,
      {
        page,
        targetId,
        timeoutMs: 500,
      }
    );
  };
  const first = add("2001");
  const second = add("2002");
  const confirm = (id) =>
    pending.get(id)(
      createJsonResponse(
        { error: false, body: { last_bookmark_id: `bk-${id}` } },
        url
      )
    );
  confirm("2002");
  assert.equal(await second, "bk-2002");
  confirm("2001");
  assert.equal(await first, "bk-2001");
});

test("clickNativeBookmarkButton confirms add with last_bookmark_id and delete without error", async () => {
  const { button } = createArtworkCard({ illustId: "2001", bookmarked: false });
  const svg = button.querySelector("svg");
  const page = createFakePage(async (url) =>
    createJsonResponse(
      { error: false, body: { last_bookmark_id: "987654321" } },
      url
    )
  );
  button.onClick = () => {
    void page
      .fetch("https://www.pixiv.net/ajax/illusts/bookmarks/add", {
        method: "POST",
        body: JSON.stringify({ illust_id: "2001" }),
      })
      .then(() => {
        svg.setAttribute("fill", "rgb(255, 64, 96)");
      });
  };

  const bookmarkId = await clickNativeBookmarkButton(
    button,
    true,
    new AbortController().signal,
    { targetId: "2001", page, timeoutMs: 300, settleDelayMs: 30 }
  );
  assert.equal(bookmarkId, "987654321");

  // Delete flow
  const deletePage = createFakePage(async (url) =>
    createJsonResponse({ error: false, body: {} }, url)
  );
  button.onClick = () => {
    svg.setAttribute("fill", "currentColor");
    void deletePage.fetch(
      "https://www.pixiv.net/ajax/illusts/bookmarks/delete",
      { method: "POST", body: new URLSearchParams({ bookmark_id: bookmarkId }) }
    );
  };
  const deleted = await clickNativeBookmarkButton(
    button,
    false,
    new AbortController().signal,
    {
      targetId: "987654321",
      page: deletePage,
      timeoutMs: 300,
      settleDelayMs: 30,
    }
  );
  assert.equal(deleted, undefined);
});

test("clickNativeBookmarkButton rejects on API error, missing last_bookmark_id, rollback, timeout, and abort", async () => {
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
    // Error response
    const errCard = createArtworkCard({ illustId: "3001", bookmarked: false });
    const errPage = createFakePage(async (url) =>
      createJsonResponse({ error: true, message: "rate limited" }, url)
    );
    errCard.button.onClick = () => {
      void errPage.fetch("https://www.pixiv.net/ajax/illusts/bookmarks/add", {
        body: JSON.stringify({ illust_id: "3001" }),
      });
    };
    await assert.rejects(
      () =>
        clickNativeBookmarkButton(
          errCard.button,
          true,
          new AbortController().signal,
          { targetId: "3001", page: errPage, timeoutMs: 300 }
        ),
      /rate limited/
    );

    // Missing last_bookmark_id
    const unconfirmedCard = createArtworkCard({
      illustId: "3002",
      bookmarked: false,
    });
    const unconfirmedPage = createFakePage(async (url) =>
      createJsonResponse({ error: false, body: {} }, url)
    );
    unconfirmedCard.button.onClick = () => {
      void unconfirmedPage.fetch(
        "https://www.pixiv.net/ajax/illusts/bookmarks/add",
        { body: JSON.stringify({ illust_id: "3002" }) }
      );
    };
    await assert.rejects(
      () =>
        clickNativeBookmarkButton(
          unconfirmedCard.button,
          true,
          new AbortController().signal,
          {
            targetId: "3002",
            page: unconfirmedPage,
            timeoutMs: 300,
            unconfirmedMessage: "missing id",
          }
        ),
      /missing id/
    );

    // Rollback
    const rollbackCard = createArtworkCard({
      illustId: "3003",
      bookmarked: false,
    });
    const rollbackSvg = rollbackCard.button.querySelector("svg");
    const idlePage = createFakePage(async (url) =>
      createJsonResponse({ error: false, body: {} }, url)
    );
    rollbackCard.button.onClick = () => {
      rollbackSvg.setAttribute("fill", "rgb(255, 64, 96)");
      setTimeout(() => rollbackSvg.setAttribute("fill", "currentColor"), 10);
    };
    await assert.rejects(
      () =>
        clickNativeBookmarkButton(
          rollbackCard.button,
          true,
          new AbortController().signal,
          { targetId: "3003", page: idlePage, timeoutMs: 300 }
        ),
      /rolled back/
    );

    // Timeout
    const timeoutCard = createArtworkCard({
      illustId: "3004",
      bookmarked: false,
    });
    timeoutCard.button.onClick = () => {
      void idlePage.fetch("https://www.pixiv.net/ajax/illusts/bookmarks/add", {
        method: "POST",
        body: "{}",
      });
    };
    await assert.rejects(
      () =>
        clickNativeBookmarkButton(
          timeoutCard.button,
          true,
          new AbortController().signal,
          { targetId: "3004", page: idlePage, timeoutMs: 35 }
        ),
      /timed out/
    );

    // Abort
    const abortCard = createArtworkCard({
      illustId: "3005",
      bookmarked: false,
    });
    const controller = new AbortController();
    abortCard.button.onClick = () => {
      setTimeout(() => controller.abort(new Error("preview closed")), 10);
    };
    await assert.rejects(
      () =>
        clickNativeBookmarkButton(abortCard.button, true, controller.signal, {
          targetId: "3005",
          page: idlePage,
          timeoutMs: 300,
        }),
      /preview closed/
    );
  } finally {
    globalThis.MutationObserver = previousObserver;
  }
});
