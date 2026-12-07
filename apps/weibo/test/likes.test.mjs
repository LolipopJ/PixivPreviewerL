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

const { setStatusLike } = await import("../src/likes.ts");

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
