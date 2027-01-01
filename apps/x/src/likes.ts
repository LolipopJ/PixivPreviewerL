import {
  clickNativeFavoriteButton,
  type NativeFavoriteButtonMatch,
  type NativeFavoritePage,
  resolveNativeFavoriteButton,
} from "@previewer/core/infra/native-favorite";

import {
  apiOrigin,
  parseGraphqlOperation,
  requireCsrfToken,
  xApiHeaders,
} from "#api";

const operations = {
  favorite: {
    name: "FavoriteTweet",
    queryId: "gWHQmsY1Atd_XuOoMR2v5A",
    resultKey: "favorite_tweet",
  },
  unfavorite: {
    name: "likeButtonControlUnfavoriteMutation",
    queryId: "jd_5MSDRzKH4MJ3c4BmrqQ",
    resultKey: "unfavorite_tweet",
  },
} as const;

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

function isQuotedElement(element: Element) {
  return (
    element.tagName === "ARTICLE" ||
    element.getAttribute("role") === "link" ||
    element.getAttribute("data-slot") === "embedded-tweet-frame"
  );
}

function isInsideQuotedContainer(node: Element, article: Element) {
  for (
    let current = node.parentElement;
    current && current !== article;
    current = current.parentElement
  ) {
    if (isQuotedElement(current)) return true;
  }
  return false;
}

function isQuotedArticle(article: Element) {
  for (
    let current = article.parentElement;
    current;
    current = current.parentElement
  ) {
    if (isQuotedElement(current)) return true;
  }
  return false;
}

export function extractStatusHref(rawHref: string | null) {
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

export function resolveArticleTweetId(article: Element) {
  if (article.tagName === "ARTICLE") {
    const wrapper = article.parentElement;
    if (wrapper?.getAttribute("role") === "article") {
      const parsed = extractStatusHref(wrapper.getAttribute("data-href"));
      if (parsed && !parsed.isMedia) return parsed.id;
    }
  }
  const permalinkIds = new Set<string>();
  const nonMediaIds = new Set<string>();
  for (const anchor of article.querySelectorAll('a[href*="/status/"]')) {
    if (isInsideQuotedContainer(anchor, article)) continue;
    if (anchor.closest("[data-press-control]")) continue;
    const parsed = extractStatusHref(anchor.getAttribute("href"));
    if (!parsed) continue;
    const idAttr = anchor.getAttribute("id") ?? "";
    if (
      idAttr.endsWith("-time") ||
      anchor.getAttribute("aria-current") === "page"
    ) {
      permalinkIds.add(parsed.id);
    } else if (!parsed.isMedia) {
      nonMediaIds.add(parsed.id);
    }
  }
  if (permalinkIds.size === 1) return Array.from(permalinkIds)[0];
  if (permalinkIds.size > 1) return undefined;
  if (nonMediaIds.size === 1) return Array.from(nonMediaIds)[0];
  return undefined;
}

function readButtonFavorited(button: Element): boolean | undefined {
  const pressed = button.getAttribute("aria-pressed");
  if (pressed === "false") return false;
  if (pressed === "true") return true;
  return undefined;
}

function findArticleLikeButtons(article: Element) {
  const candidates: HTMLElement[] = [];
  for (const button of article.querySelectorAll(
    '[data-engagement-action="like"] button'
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
  return (
    parseGraphqlOperation(input, location.origin)?.operation === operationName
  );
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
    isExcludedTarget: (node, article) =>
      isQuotedArticle(article) || isInsideQuotedContainer(node, article),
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
      (variables as { tweetId?: string } | undefined)?.tweetId ===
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
      attributeFilter: ["aria-pressed"],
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
    `${apiOrigin}/graphql/${operation.queryId}/${operation.name}`,
    {
      method: "POST",
      credentials: "include",
      signal,
      headers: xApiHeaders(token, "application/json"),
      body: JSON.stringify({
        variables: { tweetId },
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
