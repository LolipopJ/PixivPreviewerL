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

const { setTweetLike } = await import("../src/likes.ts");

test("likes and unlikes use the matching GraphQL operation", async () => {
  calls.length = 0;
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
