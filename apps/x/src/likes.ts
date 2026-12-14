import {
  clickNativeFavoriteButton,
  type NativeFavoriteButtonMatch,
  type NativeFavoritePage,
  resolveNativeFavoriteButton,
} from "@previewer/core/infra/native-favorite";

// X's public web-client bearer is embedded in every x.com page, not a user credential.
const bearer =
  "AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA";

const operations = {
  favorite: {
    name: "FavoriteTweet",
    queryId: "lI07N6Otwv1PhnEgXILM7A",
    resultKey: "favorite_tweet",
  },
  unfavorite: {
    name: "UnfavoriteTweet",
    queryId: "ZYKSe-w7KEslx3JhSIk5LA",
    resultKey: "unfavorite_tweet",
  },
} as const;

const xHosts = new Set(["x.com", "twitter.com", "mobile.twitter.com"]);
const statusPath = /^\/(?:\w+|i\/web)\/status\/(\d+)(?:\/|$)/;
const mediaStatusPath =
  /^\/(?:\w+|i\/web)\/status\/\d+\/(?:photo|video)(?:\/|$)/;
const defaultLikeTimeoutMs = 8_000;
const defaultFlipTimeoutMs = 500;

export type NativeLikeButtonMatch = NativeFavoriteButtonMatch;

export interface NativeLikeClickOptions {
  tweetId: string;
  page?: NativeFavoritePage;
  timeoutMs?: number;
  flipTimeoutMs?: number;
}

function csrfToken() {
  return document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("ct0="))
    ?.slice(4);
}

function requireCsrfToken() {
  const token = csrfToken();
  if (!token) throw new Error("X likes require a signed-in session.");
  return token;
}

function assertLikePayload(
  payload: unknown,
  operation: { name: string; resultKey: string }
) {
  const body =
    typeof payload === "object" && payload !== null && !Array.isArray(payload)
      ? (payload as {
          errors?: unknown[];
          data?: Record<string, unknown>;
        })
      : undefined;
  if (Array.isArray(body?.errors) && body.errors.length) {
    throw new Error(`${operation.name} returned an error.`);
  }
  if (body?.data?.[operation.resultKey] !== "Done") {
    throw new Error(`${operation.name} did not confirm the update.`);
  }
}

function isInsideQuotedContainer(node: Element, article: Element) {
  for (
    let current = node.parentElement;
    current && current !== article;
    current = current.parentElement
  ) {
    if (
      current.tagName === "ARTICLE" ||
      current.getAttribute("role") === "link"
    ) {
      return true;
    }
  }
  return false;
}

function extractStatusLink(anchor: Element) {
  const rawHref = anchor.getAttribute("href");
  if (!rawHref) return;
  let url: URL;
  try {
    url = new URL(rawHref, location.origin);
  } catch {
    return;
  }
  if (url.origin !== location.origin) return;
  const match = statusPath.exec(url.pathname);
  if (!match) return;
  return { id: match[1], isMedia: mediaStatusPath.test(url.pathname) };
}

function resolveArticleTweetId(article: Element) {
  const timeIds = new Set<string>();
  const nonMediaIds = new Set<string>();
  for (const anchor of article.querySelectorAll('a[href*="/status/"]')) {
    if (anchor.closest("article") !== article) continue;
    if (isInsideQuotedContainer(anchor, article)) continue;
    const parsed = extractStatusLink(anchor);
    if (!parsed) continue;
    if (anchor.querySelector("time")) {
      timeIds.add(parsed.id);
    } else if (!parsed.isMedia) {
      nonMediaIds.add(parsed.id);
    }
  }
  if (timeIds.size === 1) return Array.from(timeIds)[0];
  if (timeIds.size > 1) return undefined;
  if (nonMediaIds.size === 1) return Array.from(nonMediaIds)[0];
  return undefined;
}

function readButtonFavorited(button: Element): boolean | undefined {
  const testId = button.getAttribute("data-testid");
  if (testId === "like") return false;
  if (testId === "unlike") return true;
  return undefined;
}

function findArticleLikeButtons(article: Element) {
  const candidates: HTMLElement[] = [];
  for (const button of article.querySelectorAll(
    '[data-testid="like"], [data-testid="unlike"]'
  )) {
    if (button.closest("article") !== article) continue;
    if (isInsideQuotedContainer(button, article)) continue;
    candidates.push(button as HTMLElement);
  }
  return candidates;
}

function findUniqueArticleLikeButton(article: Element) {
  const candidates = findArticleLikeButtons(article);
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function isLikeMutationUrl(input: string, operationName: string) {
  try {
    const url = new URL(input, location.origin);
    const operation = /^\/i\/api\/graphql\/[^/]+\/([\w]+)\/?$/.exec(
      url.pathname
    )?.[1];
    return xHosts.has(url.hostname) && operation === operationName;
  } catch {
    return false;
  }
}

export function resolveNativeLikeButton(
  target: Element | null | undefined,
  tweetId: string,
  expectedFavorited: boolean
): NativeLikeButtonMatch | null {
  return resolveNativeFavoriteButton({
    target,
    expectedFavorited,
    findScope: (node) => node.closest("article"),
    isExcludedTarget: (node, article) => isInsideQuotedContainer(node, article),
    verifyScope: (article) => resolveArticleTweetId(article) === tweetId,
    findButtons: findArticleLikeButtons,
    readState: readButtonFavorited,
  });
}

export async function clickNativeLikeButton(
  button: HTMLElement,
  favorited: boolean,
  signal: AbortSignal,
  options: NativeLikeClickOptions
): Promise<void> {
  const operation = favorited ? operations.favorite : operations.unfavorite;
  const article = button.closest("article");
  return clickNativeFavoriteButton({
    button,
    favorited,
    signal,
    page: options.page,
    label: operation.name,
    ensureSession: () => {
      requireCsrfToken();
    },
    matchesUrl: (url) => isLikeMutationUrl(url, operation.name),
    matchesBody: ({ variables }) =>
      (variables as { tweet_id?: string } | undefined)?.tweet_id ===
      options.tweetId,
    confirmPayload: (payload) => {
      assertLikePayload(payload, operation);
    },
    readState: readButtonFavorited,
    resolveCurrentButton: () =>
      article?.isConnected ? findUniqueArticleLikeButton(article) : undefined,
    observeTarget: article ?? button,
    observeOptions: {
      attributes: true,
      attributeFilter: ["data-testid"],
      subtree: Boolean(article),
      childList: Boolean(article),
    },
    timeoutMs: options.timeoutMs ?? defaultLikeTimeoutMs,
    flipTimeoutMs: options.flipTimeoutMs ?? defaultFlipTimeoutMs,
  });
}

export async function setTweetLike(
  tweetId: string,
  favorited: boolean,
  signal: AbortSignal
) {
  const token = requireCsrfToken();
  const operation = favorited ? operations.favorite : operations.unfavorite;
  const response = await fetch(
    `${location.origin}/i/api/graphql/${operation.queryId}/${operation.name}`,
    {
      method: "POST",
      credentials: "same-origin",
      signal,
      headers: {
        authorization: "Bearer " + bearer,
        "content-type": "application/json",
        "x-csrf-token": token,
        "x-twitter-active-user": "yes",
        "x-twitter-auth-type": "OAuth2Session",
      },
      body: JSON.stringify({
        variables: { tweet_id: tweetId },
        queryId: operation.queryId,
      }),
    }
  );
  if (!response.ok) {
    throw new Error(`${operation.name} failed with HTTP ${response.status}`);
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`${operation.name} returned an unreadable response.`);
  }
  assertLikePayload(payload, operation);
}
