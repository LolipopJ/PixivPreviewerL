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
globalThis.fetch = async (url, options) => {
  calls.push({ url, options });
  return { ok: true, status: 200, json: async () => ({}) };
};

const { setTweetLike } = await import("../src/likes.ts");

test("likes and unlikes use the matching GraphQL operation", async () => {
  const signal = new AbortController().signal;
  await setTweetLike("123", true, signal);
  await setTweetLike("123", false, signal);

  assert.equal(
    calls[0].url,
    "https://x.com/i/api/graphql/lI07N6Otwv1PhnEgXILM7A/FavoriteTweet"
  );
  assert.equal(
    calls[1].url,
    "https://x.com/i/api/graphql/ZYKSe-w7KEslx3JhSIk5LA/UnfavoriteTweet"
  );
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    variables: { tweet_id: "123" },
    queryId: "lI07N6Otwv1PhnEgXILM7A",
  });
  assert.equal(calls[0].options.headers["x-csrf-token"], "csrf-token");
  assert.equal(calls[0].options.signal, signal);
});
