import { createLru } from "@previewer/core/infra/lru";
import { interceptNetwork } from "@previewer/core/infra/network-interceptor";

import type { Photo } from "#photos";
import { readPhoto, withDimensions } from "#photos";

interface TweetRecord {
  id: string;
  favoriteCount?: number;
  favorited?: boolean;
  likeOverride?: boolean;
  photos?: Photo[];
}

const watchedOperations = new Set([
  "Bookmarks",
  "HomeLatestTimeline",
  "HomeTimeline",
  "Likes",
  "SearchTimeline",
  "TweetDetail",
  "TweetResultByRestId",
  "TweetResultsByRestIds",
  "UserLikes",
  "UserMedia",
  "UserTweets",
  "UserTweetsAndReplies",
]);
const xHosts = new Set(["x.com", "twitter.com", "mobile.twitter.com"]);

export function isGraphqlTimeline(input: string) {
  const url = new URL(input);
  const operation = /^\/i\/api\/graphql\/[^/]+\/([\w]+)\/?$/.exec(
    url.pathname
  )?.[1];
  return (
    xHosts.has(url.hostname) && !!operation && watchedOperations.has(operation)
  );
}

function object(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

function parse(node: Record<string, unknown>): TweetRecord | undefined {
  const legacy = object(node.legacy);
  const id = node.rest_id;
  if (typeof id !== "string" || !/^\d+$/.test(id) || !legacy) return;
  const favoriteCount = legacy.favorite_count;
  const favorited = legacy.favorited;
  const media = object(legacy.extended_entities)?.media;
  if (
    node.__typename !== "Tweet" &&
    typeof favoriteCount !== "number" &&
    typeof favorited !== "boolean" &&
    !Array.isArray(media) &&
    typeof legacy.full_text !== "string"
  )
    return;

  const tweet: TweetRecord = { id };
  if (typeof favoriteCount === "number") tweet.favoriteCount = favoriteCount;
  if (typeof favorited === "boolean") tweet.favorited = favorited;
  if (Array.isArray(media)) {
    tweet.photos = media.flatMap((entity) => {
      const item = object(entity);
      if (item?.type !== "photo" || typeof item.media_url_https !== "string")
        return [];
      const photo = readPhoto(
        item.media_url_https,
        typeof item.ext_alt_text === "string" ? item.ext_alt_text : ""
      );
      if (!photo) return [];
      const originalInfo = object(item.original_info);
      return [
        withDimensions(
          photo,
          typeof originalInfo?.width === "number"
            ? originalInfo.width
            : undefined,
          typeof originalInfo?.height === "number"
            ? originalInfo.height
            : undefined
        ),
      ];
    });
  }
  return tweet;
}

export function createTweetIndex(capacity = 1_000) {
  const index = createLru<TweetRecord>(capacity);
  return {
    get: index.get,
    setLike(id: string, favorited: boolean, favoriteCount: number) {
      index.set(id, {
        ...(index.get(id) ?? { id }),
        id,
        favorited,
        favoriteCount,
        likeOverride: true,
      });
    },
    add(payload: unknown) {
      const pending = [payload];
      while (pending.length) {
        const value = pending.pop();
        if (Array.isArray(value)) {
          for (const child of value) pending.push(child);
          continue;
        }
        const node = object(value);
        if (!node) continue;
        const tweet = parse(node);
        if (tweet) index.set(tweet.id, { ...index.get(tweet.id), ...tweet });
        // Timeline entries, quotes and visibility wrappers all contain nested results.
        for (const child of Object.values(node)) {
          if (child && typeof child === "object") pending.push(child);
        }
      }
    },
  };
}

export function captureTweets(page: Parameters<typeof interceptNetwork>[0]) {
  const index = createTweetIndex();
  interceptNetwork(page, isGraphqlTimeline, index.add);
  return index;
}
