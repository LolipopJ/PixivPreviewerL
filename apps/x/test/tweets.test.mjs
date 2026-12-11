import assert from "node:assert/strict";
import test from "node:test";

import { createTweetIndex, isGraphqlTimeline } from "../src/tweets.ts";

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
                legacy: {
                  favorited: true,
                  favorite_count: 8,
                  entities: { hashtags: [{ text: "art" }] },
                  extended_entities: {
                    media: [
                      {
                        type: "photo",
                        media_url_https:
                          "https://pbs.twimg.com/media/cover.png",
                        ext_alt_text: "Alt",
                        original_info: { width: 1200, height: 800 },
                      },
                      {
                        type: "video",
                        media_url_https:
                          "https://pbs.twimg.com/media/video.jpg",
                      },
                    ],
                  },
                },
              },
            },
          },
        },
        {
          result: {
            __typename: "Tweet",
            rest_id: "102",
            legacy: { favorite_count: 0, favorited: false },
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
    ],
  });
  index.add({ result: { rest_id: "101", legacy: { favorite_count: 9 } } });
  assert.equal(index.get("101").favoriteCount, 9);
  assert.equal(index.get("101").favorited, true);
  assert.equal(index.get("102").favoriteCount, 0);
  index.get("101");
  index.add({ tweet: { rest_id: "103", legacy: { favorite_count: 3 } } });
  assert.equal(index.get("102"), undefined);
  assert.equal(index.get("103").favoriteCount, 3);
});

test("a userscript like override yields once X's native state changes", () => {
  const index = createTweetIndex();
  index.add({
    result: { rest_id: "200", legacy: { favorited: false, favorite_count: 3 } },
  });
  index.setLike("200", true, 4, false);
  index.setLike("200", false, 3, true);
  // Stale responses matching the pre-action state keep the override.
  index.add({
    result: { rest_id: "200", legacy: { favorited: false, favorite_count: 3 } },
  });
  assert.equal(index.get("200").favorited, false);
  assert.equal(index.get("200").favoriteCount, 3);
  assert.equal(index.get("200").likeOverride, true);

  // X's native state left the baseline, so the override yields.
  index.add({
    result: { rest_id: "200", legacy: { favorited: true, favorite_count: 5 } },
  });
  assert.equal(index.get("200").favorited, true);
  assert.equal(index.get("200").favoriteCount, 5);
  assert.equal(index.get("200").likeOverride, undefined);
  assert.equal(index.get("200").likeBase, undefined);
});

test("native like changes seen after a userscript action retire the override", () => {
  const index = createTweetIndex();
  index.add({
    result: { rest_id: "300", legacy: { favorited: true, favorite_count: 5 } },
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
    isGraphqlTimeline("https://x.com/i/api/graphql/hash/UserMedia?variables=x"),
    true
  );
  assert.equal(
    isGraphqlTimeline("https://twitter.com/i/api/graphql/hash/TweetDetail"),
    true
  );
  assert.equal(
    isGraphqlTimeline("https://x.com/i/api/graphql/hash/Viewer"),
    false
  );
  assert.equal(
    isGraphqlTimeline("https://other.example/i/api/graphql/hash/UserMedia"),
    false
  );
});

test("index captures possibly_sensitive and per-media sensitive warnings", () => {
  const index = createTweetIndex();
  index.add({
    rest_id: "500",
    __typename: "Tweet",
    legacy: {
      possibly_sensitive: true,
      extended_entities: {
        media: [
          {
            type: "photo",
            media_url_https: "https://pbs.twimg.com/media/sens1.jpg",
            ext_sensitive_media_warning: { adult_content: true },
          },
          {
            type: "photo",
            media_url_https: "https://pbs.twimg.com/media/sens2.jpg",
            sensitive_media_warning: ["graphic_violence"],
          },
        ],
      },
    },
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
