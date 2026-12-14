import assert from "node:assert/strict";
import test from "node:test";

import {
  clickNativeFavoriteButton,
  resolveNativeFavoriteButton,
} from "../src/infra/native-favorite.ts";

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

function createJsonResponse(payload, url = "https://example.test/api/fav") {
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

function readPressed(button) {
  const value = button.getAttribute("aria-pressed");
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

test("resolveNativeFavoriteButton checks connectivity, exclusions, uniqueness, enabled state, and conflicts", () => {
  const scope = new FakeElement("div");
  const target = scope.append(new FakeElement("img"));
  const button = scope.append(
    new FakeElement("button", { "aria-pressed": "false" })
  );

  assert.deepEqual(
    resolveNativeFavoriteButton({
      target,
      expectedFavorited: false,
      findScope: () => scope,
      findButtons: () => [button],
      readState: readPressed,
    }),
    { status: "ready", button, favorited: false }
  );

  assert.deepEqual(
    resolveNativeFavoriteButton({
      target,
      expectedFavorited: true,
      findScope: () => scope,
      findButtons: () => [button],
      readState: readPressed,
    }),
    { status: "conflict", button, favorited: false }
  );

  // Excluded target or failed scope verification
  assert.equal(
    resolveNativeFavoriteButton({
      target,
      expectedFavorited: false,
      findScope: () => scope,
      isExcludedTarget: () => true,
      findButtons: () => [button],
      readState: readPressed,
    }),
    null
  );
  assert.equal(
    resolveNativeFavoriteButton({
      target,
      expectedFavorited: false,
      findScope: () => scope,
      verifyScope: () => false,
      findButtons: () => [button],
      readState: readPressed,
    }),
    null
  );

  // Duplicate or missing button
  assert.equal(
    resolveNativeFavoriteButton({
      target,
      expectedFavorited: false,
      findScope: () => scope,
      findButtons: () => [button, new FakeElement("button")],
      readState: readPressed,
    }),
    null
  );
  assert.equal(
    resolveNativeFavoriteButton({
      target,
      expectedFavorited: false,
      findScope: () => scope,
      findButtons: () => [],
      readState: readPressed,
    }),
    null
  );

  // Disabled / aria-disabled / disconnected
  button.disabled = true;
  assert.equal(
    resolveNativeFavoriteButton({
      target,
      expectedFavorited: false,
      findScope: () => scope,
      findButtons: () => [button],
      readState: readPressed,
    }),
    null
  );
  button.disabled = false;
  button.setAttribute("aria-disabled", "true");
  assert.equal(
    resolveNativeFavoriteButton({
      target,
      expectedFavorited: false,
      findScope: () => scope,
      findButtons: () => [button],
      readState: readPressed,
    }),
    null
  );
  button.setAttribute("aria-disabled", "false");
  target.isConnected = false;
  assert.equal(
    resolveNativeFavoriteButton({
      target,
      expectedFavorited: false,
      findScope: () => scope,
      findButtons: () => [button],
      readState: readPressed,
    }),
    null
  );
});

test("clickNativeFavoriteButton confirms optimistic and response-driven flows and returns payload result", async () => {
  const button = new FakeElement("button", { "aria-pressed": "false" });
  const page = createFakePage(async (url) =>
    createJsonResponse({ ok: true, id: "bm-42" }, url)
  );
  button.onClick = () => {
    button.setAttribute("aria-pressed", "true");
    void page.fetch("https://example.test/api/fav");
  };

  const optimisticResult = await clickNativeFavoriteButton({
    button,
    favorited: true,
    signal: new AbortController().signal,
    page,
    matchesUrl: (url) => url.endsWith("/api/fav"),
    matchesBody: () => true,
    confirmPayload: (payload) => {
      if (!payload?.ok) throw new Error("not ok");
      return payload.id;
    },
    readState: readPressed,
    flipTimeoutMs: 100,
    timeoutMs: 300,
  });
  assert.equal(optimisticResult, "bm-42");

  // Non-optimistic (response-driven): flips after response resolves
  const delayedButton = new FakeElement("button", { "aria-pressed": "false" });
  const delayedPage = createFakePage(async (url) =>
    createJsonResponse({ ok: true, id: "bm-99" }, url)
  );
  delayedButton.onClick = () => {
    void delayedPage.fetch("https://example.test/api/fav").then(() => {
      setTimeout(() => delayedButton.setAttribute("aria-pressed", "true"), 10);
    });
  };
  const delayedResult = await clickNativeFavoriteButton({
    button: delayedButton,
    favorited: true,
    signal: new AbortController().signal,
    page: delayedPage,
    matchesUrl: (url) => url.endsWith("/api/fav"),
    matchesBody: () => true,
    confirmPayload: (payload) => payload.id,
    readState: readPressed,
    timeoutMs: 300,
    settleDelayMs: 30,
  });
  assert.equal(delayedResult, "bm-99");
});

test("clickNativeFavoriteButton rejects on ensureSession failure, pre-click mismatch, error payload, rollback, no-flip, timeout, and abort", async () => {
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
    const page = createFakePage(async (url) =>
      createJsonResponse({ ok: false }, url)
    );

    // ensureSession failure
    const sessionBtn = new FakeElement("button", { "aria-pressed": "false" });
    await assert.rejects(
      () =>
        clickNativeFavoriteButton({
          button: sessionBtn,
          favorited: true,
          signal: new AbortController().signal,
          page,
          ensureSession: () => {
            throw new Error("login required");
          },
          matchesUrl: () => true,
          matchesBody: () => true,
          confirmPayload: () => undefined,
          readState: readPressed,
        }),
      /login required/
    );

    // pre-click mismatch
    const mismatchBtn = new FakeElement("button", { "aria-pressed": "true" });
    await assert.rejects(
      () =>
        clickNativeFavoriteButton({
          button: mismatchBtn,
          favorited: true,
          signal: new AbortController().signal,
          page,
          label: "TestOp",
          matchesUrl: () => true,
          matchesBody: () => true,
          confirmPayload: () => undefined,
          readState: readPressed,
        }),
      /TestOp native button state no longer matches expected pre-click state\./
    );

    // error payload
    const errBtn = new FakeElement("button", { "aria-pressed": "false" });
    errBtn.onClick = () => {
      errBtn.setAttribute("aria-pressed", "true");
      void page.fetch("https://example.test/api/fav");
    };
    await assert.rejects(
      () =>
        clickNativeFavoriteButton({
          button: errBtn,
          favorited: true,
          signal: new AbortController().signal,
          page,
          matchesUrl: () => true,
          matchesBody: () => true,
          confirmPayload: (payload) => {
            if (!payload?.ok) throw new Error("server rejected");
          },
          readState: readPressed,
          flipTimeoutMs: 100,
          timeoutMs: 300,
        }),
      /server rejected/
    );

    // rollback
    const rollbackBtn = new FakeElement("button", { "aria-pressed": "false" });
    rollbackBtn.onClick = () => {
      rollbackBtn.setAttribute("aria-pressed", "true");
      setTimeout(() => rollbackBtn.setAttribute("aria-pressed", "false"), 10);
    };
    await assert.rejects(
      () =>
        clickNativeFavoriteButton({
          button: rollbackBtn,
          favorited: true,
          signal: new AbortController().signal,
          page,
          label: "TestOp",
          matchesUrl: () => true,
          matchesBody: () => true,
          confirmPayload: () => undefined,
          readState: readPressed,
          timeoutMs: 300,
        }),
      /TestOp rolled back on the page\./
    );

    // optimistic no-flip
    const noFlipBtn = new FakeElement("button", { "aria-pressed": "false" });
    await assert.rejects(
      () =>
        clickNativeFavoriteButton({
          button: noFlipBtn,
          favorited: true,
          signal: new AbortController().signal,
          page,
          label: "TestOp",
          matchesUrl: () => true,
          matchesBody: () => true,
          confirmPayload: () => undefined,
          readState: readPressed,
          flipTimeoutMs: 25,
          timeoutMs: 300,
        }),
      /TestOp native button did not respond\./
    );

    // abort
    const abortBtn = new FakeElement("button", { "aria-pressed": "false" });
    const controller = new AbortController();
    abortBtn.onClick = () => {
      setTimeout(() => controller.abort(new Error("aborted by user")), 10);
    };
    await assert.rejects(
      () =>
        clickNativeFavoriteButton({
          button: abortBtn,
          favorited: true,
          signal: controller.signal,
          page,
          matchesUrl: () => true,
          matchesBody: () => true,
          confirmPayload: () => undefined,
          readState: readPressed,
          timeoutMs: 300,
        }),
      /aborted by user/
    );

    // timeout
    const timeoutBtn = new FakeElement("button", { "aria-pressed": "false" });
    await assert.rejects(
      () =>
        clickNativeFavoriteButton({
          button: timeoutBtn,
          favorited: true,
          signal: new AbortController().signal,
          page,
          label: "TestOp",
          matchesUrl: () => true,
          matchesBody: () => true,
          confirmPayload: () => undefined,
          readState: readPressed,
          timeoutMs: 35,
        }),
      /TestOp timed out\./
    );
  } finally {
    globalThis.MutationObserver = previousObserver;
  }
});
