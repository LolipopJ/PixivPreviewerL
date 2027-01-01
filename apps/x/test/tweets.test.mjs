import assert from "node:assert/strict";
import test from "node:test";

import {
  captureTweets,
  createTweetIndex,
  isGraphqlTimeline,
} from "../src/tweets.ts";

test("index unwraps visible timeline tweets, retains partial data and limits capacity", () => {
  const index = createTweetIndex(2);
  index.add({
    data: {
      instructions: [
        {
          tweet_results: {
            result: {
              __typename: "TweetWithVisibilityResults",
              tweet: {
                rest_id: "101",
                counts: { favorite_count: 8 },
                perspective: { favorited: true },
                media_entities2: [
                  {
                    type: "photo",
                    media_url_https: "https://pbs.twimg.com/media/cover.png",
                    ext_alt_text: "Alt",
                    original_info: { width: 1200, height: 800 },
                  },
                  {
                    type: "animated_gif",
                    media_url_https:
                      "https://pbs.twimg.com/tweet_video_thumb/gif1.jpg",
                    original_info: { width: 480, height: 640 },
                    video_info: {
                      variants: [
                        {
                          content_type: "video/mp4",
                          url: "https://video.twimg.com/tweet_video/gif1.mp4",
                        },
                      ],
                    },
                  },
                  {
                    type: "video",
                    media_url_https: "https://pbs.twimg.com/media/video.jpg",
                  },
                ],
              },
            },
          },
        },
        {
          result: {
            __typename: "Tweet",
            rest_id: "102",
            counts: { favorite_count: 0 },
            perspective: { favorited: false },
          },
        },
      ],
    },
  });
  assert.deepEqual(index.get("101"), {
    id: "101",
    favoriteCount: 8,
    favorited: true,
    photos: [
      { asset: "cover", format: "png", alt: "Alt", width: 1200, height: 800 },
      {
        asset: "gif1",
        format: "mp4",
        alt: "",
        width: 480,
        height: 640,
        animatedUrl: "https://video.twimg.com/tweet_video/gif1.mp4",
        posterUrl:
          "https://pbs.twimg.com/tweet_video_thumb/gif1.jpg?name=large",
      },
    ],
  });
  index.add({ result: { rest_id: "101", counts: { favorite_count: 9 } } });
  assert.equal(index.get("101").favoriteCount, 9);
  assert.equal(index.get("101").favorited, true);
  assert.equal(index.get("102").favoriteCount, 0);
  index.get("101");
  index.add({ tweet: { rest_id: "103", counts: { favorite_count: 3 } } });
  assert.equal(index.get("102"), undefined);
  assert.equal(index.get("103").favoriteCount, 3);
});

test("a userscript like override yields once X's native state changes", () => {
  const index = createTweetIndex();
  index.add({
    result: {
      rest_id: "200",
      counts: { favorite_count: 3 },
      perspective: { favorited: false },
    },
  });
  index.setLike("200", true, 4, false);
  index.setLike("200", false, 3, true);
  // Stale responses matching the pre-action state keep the override.
  index.add({
    result: {
      rest_id: "200",
      counts: { favorite_count: 3 },
      perspective: { favorited: false },
    },
  });
  assert.equal(index.get("200").favorited, false);
  assert.equal(index.get("200").favoriteCount, 3);
  assert.equal(index.get("200").likeOverride, true);

  // X's native state left the baseline, so the override yields.
  index.add({
    result: {
      rest_id: "200",
      counts: { favorite_count: 5 },
      perspective: { favorited: true },
    },
  });
  assert.equal(index.get("200").favorited, true);
  assert.equal(index.get("200").favoriteCount, 5);
  assert.equal(index.get("200").likeOverride, undefined);
  assert.equal(index.get("200").likeBase, undefined);
});

test("native like changes seen after a userscript action retire the override", () => {
  const index = createTweetIndex();
  index.add({
    result: {
      rest_id: "300",
      counts: { favorite_count: 5 },
      perspective: { favorited: true },
    },
  });
  index.setLike("300", false, 4, true);
  // Still equal to the state observed before the action, so the override stays.
  index.syncNative("300", true);
  assert.equal(index.get("300").likeOverride, true);
  assert.equal(index.get("300").favorited, false);

  // X's native state unlikes while no timeline response arrives.
  index.syncNative("300", false);
  assert.equal(index.get("300").likeOverride, undefined);
  assert.equal(index.get("300").favorited, false);

  // X's native state re-likes; the preview must follow it.
  index.syncNative("300", true);
  assert.equal(index.get("300").favorited, true);
});

test("only the relevant X GraphQL operations are observed", () => {
  assert.equal(
    isGraphqlTimeline(
      "https://api.x.com/graphql/hash/UserPhotoTimeline?variables=x"
    ),
    true
  );
  assert.equal(
    isGraphqlTimeline("https://api.x.com/graphql/hash/HomeTimeline"),
    true
  );
  assert.equal(
    isGraphqlTimeline("https://api.x.com/graphql/hash/TweetDetail"),
    true
  );
  assert.equal(
    isGraphqlTimeline("https://api.x.com/graphql/hash/Viewer"),
    false
  );
  assert.equal(
    isGraphqlTimeline("https://api.x.com/graphql/hash/FavoriteTweet"),
    false
  );
  assert.equal(
    isGraphqlTimeline(
      "https://api.x.com/graphql/hash/likeButtonControlUnfavoriteMutation"
    ),
    false
  );
  assert.equal(
    isGraphqlTimeline("https://x.com/i/api/graphql/hash/UserMedia"),
    false
  );
  assert.equal(
    isGraphqlTimeline("https://other.example/graphql/hash/UserPhotoTimeline"),
    false
  );
});

test("index captures possibly_sensitive and per-media sensitive warnings", () => {
  const index = createTweetIndex();
  index.add({
    rest_id: "500",
    __typename: "Tweet",
    legacy: { possibly_sensitive: true },
    media_entities2: [
      {
        type: "photo",
        media_url_https: "https://pbs.twimg.com/media/sens1.jpg",
        sensitive_media_warning: { adult_content: true },
      },
      {
        type: "photo",
        media_url_https: "https://pbs.twimg.com/media/sens2.jpg",
        sensitive_media_warning: ["graphic_violence"],
      },
    ],
  });
  const tweet = index.get("500");
  assert.equal(tweet?.possiblySensitive, true);
  assert.deepEqual(tweet?.photos?.[0]?.sensitiveWarning, {
    adultContent: true,
  });
  assert.deepEqual(tweet?.photos?.[1]?.sensitiveWarning, {
    graphicViolence: true,
  });
});

test("captureTweets observes TweetResultByRestId queryId and enriches missing like state via fetchTweet", async () => {
  const previousFetch = globalThis.fetch;
  const previousDocument = Object.getOwnPropertyDescriptor(
    globalThis,
    "document"
  );
  const fetchCalls = [];
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { cookie: "ct0=csrf-token" },
  });
  globalThis.fetch = async (url, options) => {
    fetchCalls.push({ url, options });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          tweet_result_by_rest_id: {
            result: {
              __typename: "Tweet",
              rest_id: "700",
              counts: { favorite_count: 1477 },
              perspective: { favorited: true },
              legacy: { possibly_sensitive: true },
              media_entities2: [
                {
                  type: "photo",
                  media_url_https: "https://pbs.twimg.com/media/pic700.jpg",
                  original_info: { width: 1000, height: 1500 },
                },
              ],
            },
          },
        },
      }),
    };
  };

  const page = {
    fetch: async (url) => ({
      url,
      headers: { get: () => "application/json" },
      clone: () => ({ json: async () => ({}) }),
    }),
    XMLHttpRequest: class {
      addEventListener() {}
      send() {}
    },
  };

  try {
    const tweets = captureTweets(page);
    await page.fetch(
      "https://api.x.com/graphql/NewQueryId123/TweetResultByRestId?variables=" +
        encodeURIComponent(
          JSON.stringify({
            restId: "999",
            __relay_internal__pv__timelineuserbioautotranslationrelayprovider: true,
          })
        )
    );
    await new Promise((resolve) => setTimeout(resolve, 0));

    const record = await tweets.fetchTweet(
      "700",
      new AbortController().signal,
      {
        screenName: "ignored",
        __relay_internal__pv__composerv2enabledrelayprovider: true,
      }
    );
    assert.equal(fetchCalls.length, 1);
    const requestUrl = new URL(fetchCalls[0].url);
    assert.equal(
      requestUrl.origin + requestUrl.pathname,
      "https://api.x.com/graphql/NewQueryId123/TweetResultByRestId"
    );
    const sentVars = JSON.parse(requestUrl.searchParams.get("variables"));
    assert.equal(sentVars.restId, "700");
    assert.equal(sentVars.withFocalTweet, false);
    assert.equal(sentVars.screenName, undefined);
    assert.equal(
      sentVars.__relay_internal__pv__timelineuserbioautotranslationrelayprovider,
      true
    );
    assert.equal(
      sentVars.__relay_internal__pv__composerv2enabledrelayprovider,
      true
    );
    assert.equal(fetchCalls[0].options.credentials, "include");
    assert.equal(record?.favoriteCount, 1477);
    assert.equal(record?.favorited, true);
    assert.equal(record?.possiblySensitive, true);
    assert.equal(tweets.get("700")?.favorited, true);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDocument) {
      Object.defineProperty(globalThis, "document", previousDocument);
    } else {
      delete globalThis.document;
    }
  }
});
