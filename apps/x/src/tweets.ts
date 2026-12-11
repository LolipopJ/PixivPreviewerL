import { createLru } from "@previewer/core/infra/lru";
import { interceptNetwork } from "@previewer/core/infra/network-interceptor";

import type { Photo } from "#photos";
import {
  extractSensitiveMediaWarning,
  mergePhotoWarnings,
  readPhoto,
  withDimensions,
} from "#photos";

interface TweetRecord {
  id: string;
  favoriteCount?: number;
  favorited?: boolean;
  possiblySensitive?: boolean;
  likeOverride?: boolean;
  /** 本站操作前观察到的 X 原生收藏状态。 */
  likeBase?: boolean;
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
  if (typeof legacy.possibly_sensitive === "boolean") {
    tweet.possiblySensitive = legacy.possibly_sensitive;
  }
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
      const sensitiveWarning = extractSensitiveMediaWarning(item);
      const sized = withDimensions(
        photo,
        typeof originalInfo?.width === "number"
          ? originalInfo.width
          : undefined,
        typeof originalInfo?.height === "number"
          ? originalInfo.height
          : undefined
      );
      return [sensitiveWarning ? { ...sized, sensitiveWarning } : sized];
    });
  }
  return tweet;
}

export function createTweetIndex(capacity = 1_000) {
  const index = createLru<TweetRecord>(capacity);
  return {
    get: index.get,
    setLike(
      id: string,
      favorited: boolean,
      favoriteCount: number,
      previous: boolean
    ) {
      const existing = index.get(id);
      index.set(id, {
        ...(existing ?? { id }),
        id,
        favorited,
        favoriteCount,
        likeOverride: true,
        likeBase: existing?.likeOverride ? existing.likeBase : previous,
      });
    },
    /** 记录 X 原生状态；一旦偏离操作前的基线，覆盖状态即解除。 */
    syncNative(
      id: string,
      favorited: boolean | undefined,
      favoriteCount?: number
    ) {
      const existing = index.get(id);
      if (!existing || favorited === undefined) return;
      if (existing.likeOverride) {
        if (favorited === existing.likeBase) return;
        const next = {
          ...existing,
          favorited,
          ...(favoriteCount !== undefined ? { favoriteCount } : {}),
        };
        delete next.likeOverride;
        delete next.likeBase;
        index.set(id, next);
        return;
      }
      if (
        favorited !== existing.favorited ||
        (favoriteCount !== undefined &&
          favoriteCount !== existing.favoriteCount)
      ) {
        index.set(id, {
          ...existing,
          favorited,
          ...(favoriteCount !== undefined ? { favoriteCount } : {}),
        });
      }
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
        if (tweet) {
          const existing = index.get(tweet.id);
          const record = {
            ...existing,
            ...tweet,
            ...(tweet.photos || existing?.photos
              ? { photos: mergePhotoWarnings(tweet.photos, existing?.photos) }
              : {}),
          };
          if (existing?.likeOverride) {
            if (
              tweet.favorited !== undefined &&
              tweet.favorited !== existing.likeBase
            ) {
              // X 的原生状态已偏离操作前观察到的状态，重新以原生状态为准。
              delete record.likeOverride;
              delete record.likeBase;
            } else {
              record.favorited = existing.favorited;
              record.favoriteCount = existing.favoriteCount;
            }
          }
          index.set(tweet.id, record);
        }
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
