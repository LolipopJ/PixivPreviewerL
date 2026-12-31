import { createLru } from "@previewer/core/infra/lru";
import { interceptNetwork } from "@previewer/core/infra/network-interceptor";

import { apiOrigin, csrfToken, parseGraphqlOperation, xApiHeaders } from "#api";
import type { Photo } from "#photos";
import {
  hasSensitiveMediaFlag,
  mergePhotoWarnings,
  parseMediaPhotos,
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

const watchedOperation =
  /(?:Timeline|TweetDetail|TweetResult|UserTweets|UserMedia|UserLikes|Bookmarks|^Likes$)/;
const defaultTweetResultQueryId = "Dcsg8fPogoUo2LCJjSOr7g";
const relayProvidedVariablePrefix = "__relay_internal__pv__";
const defaultProvidedVariables: Record<string, boolean> = {
  __relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider: true,
  __relay_internal__pv__xclientsfeaturestweetcomponentssupplementaryframeenabledrelayprovider: false,
  __relay_internal__pv__xclientsfeaturestranslationgroktranslatedpostenabledrelayprovider: true,
  __relay_internal__pv__replydownvoteenabledrelayprovider: false,
  __relay_internal__pv__xclientsfeaturestweetcomponentspostctapostctafetchenabledrelayprovider: false,
  __relay_internal__pv__xclientsfeaturestweetcomponentsgrokanalyzepostrelayprovider: false,
  __relay_internal__pv__xclientsfeaturestranslationnoteautotranslationenabledrelayprovider: false,
  __relay_internal__pv__brandpartnerlabelenabledrelayprovider: false,
  __relay_internal__pv__brandpartnerreviewenabledrelayprovider: false,
  __relay_internal__pv__xclientsfeaturestweetcomponentsmediavideochaptersfetchenabledrelayprovider: false,
  __relay_internal__pv__brandpartnertaggingenabledrelayprovider: false,
  __relay_internal__pv__composerv2enabledrelayprovider: false,
  __relay_internal__pv__xclientsfeaturestweetliveeventpostcontextliveeventpostcontextenabledrelayprovider: false,
  __relay_internal__pv__xclientsfeaturestweetsportspostcontextenabledrelayprovider: false,
  __relay_internal__pv__timelineuserbioautotranslationrelayprovider: false,
};

export function isGraphqlTimeline(input: string) {
  const parsed = parseGraphqlOperation(input);
  return Boolean(parsed && watchedOperation.test(parsed.operation));
}

function object(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

function extractProvidedVariables(raw: unknown): Record<string, unknown> {
  const obj = object(raw);
  if (!obj) return {};
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (key.startsWith(relayProvidedVariablePrefix)) {
      result[key] = value;
    }
  }
  return result;
}

export async function fetchTweetResult(
  tweetId: string,
  signal: AbortSignal,
  options?: {
    queryId?: string;
    providedVariables?: Record<string, unknown>;
  }
): Promise<unknown> {
  const token = csrfToken();
  if (!token) return undefined;
  const queryId = options?.queryId ?? defaultTweetResultQueryId;
  const variables = {
    ...defaultProvidedVariables,
    ...extractProvidedVariables(options?.providedVariables),
    restId: tweetId,
    withFocalTweet: false,
  };
  const response = await fetch(
    `${apiOrigin}/graphql/${queryId}/TweetResultByRestId?variables=${encodeURIComponent(
      JSON.stringify(variables)
    )}`,
    {
      credentials: "include",
      signal,
      headers: xApiHeaders(token),
    }
  );
  if (!response.ok) return undefined;
  return response.json();
}

function parse(node: Record<string, unknown>): TweetRecord | undefined {
  const id = node.rest_id;
  if (typeof id !== "string" || !/^\d+$/.test(id)) return;
  const counts = object(node.counts);
  const perspective = object(node.perspective);
  const legacy = object(node.legacy);
  const details = object(node.details);
  const media = Array.isArray(node.media_entities2)
    ? node.media_entities2
    : undefined;
  const favoriteCount = counts?.favorite_count;
  const favorited = perspective?.favorited;
  if (
    node.__typename !== "Tweet" &&
    typeof favoriteCount !== "number" &&
    typeof favorited !== "boolean" &&
    !media &&
    typeof details?.full_text !== "string"
  )
    return;

  const tweet: TweetRecord = { id };
  if (typeof favoriteCount === "number") tweet.favoriteCount = favoriteCount;
  if (typeof favorited === "boolean") tweet.favorited = favorited;
  if (typeof legacy?.possibly_sensitive === "boolean") {
    tweet.possiblySensitive = legacy.possibly_sensitive;
  } else if (media && hasSensitiveMediaFlag(media)) {
    tweet.possiblySensitive = true;
  }
  if (media) tweet.photos = parseMediaPhotos(media);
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
  let tweetResultQueryId = defaultTweetResultQueryId;
  const observedProvidedVariables: Record<string, unknown> = {};

  const observeRequestUrl = (input: string) => {
    const parsed = parseGraphqlOperation(input);
    if (!parsed) return;
    if (parsed.operation === "TweetResultByRestId") {
      tweetResultQueryId = parsed.queryId;
    }
    const rawVariables = parsed.url.searchParams.get("variables");
    if (!rawVariables) return;
    try {
      Object.assign(
        observedProvidedVariables,
        extractProvidedVariables(JSON.parse(rawVariables))
      );
    } catch {
      // Ignore malformed or non-JSON variables.
    }
  };

  interceptNetwork(page, isGraphqlTimeline, (payload, url) => {
    observeRequestUrl(url);
    index.add(payload);
  });

  return {
    ...index,
    async fetchTweet(
      id: string,
      signal: AbortSignal,
      providedVariables?: Record<string, unknown>
    ) {
      const payload = await fetchTweetResult(id, signal, {
        queryId: tweetResultQueryId,
        providedVariables: {
          ...observedProvidedVariables,
          ...providedVariables,
        },
      });
      if (payload !== undefined) index.add(payload);
      return index.get(id);
    },
  };
}
