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
