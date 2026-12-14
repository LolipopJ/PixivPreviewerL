import {
  clickNativeFavoriteButton,
  type NativeFavoriteButtonMatch,
  type NativeFavoritePage,
  resolveNativeFavoriteButton,
} from "@previewer/core/infra/native-favorite";

import {
  ensureWeiboCsrfToken,
  isMainWeiboHost,
  isMainWeiboOrigin,
  isWeiboSearchHost,
  readCookieCsrfToken,
  requestWeiboAjaxJson,
} from "#ajax";
import {
  findAlbumScope,
  findCommentScope,
  findPostScope,
  findRetweetScope,
  findStatusKey,
} from "#dom";

const defaultLikeTimeoutMs = 8_000;

export type NativeLikeButtonMatch = NativeFavoriteButtonMatch;

export interface NativeLikeClickOptions {
  statusId: string;
  page?: NativeFavoritePage;
  timeoutMs?: number;
  settleDelayMs?: number;
}

function requireCsrfToken() {
  const token = readCookieCsrfToken();
  if (!token) throw new Error("Weibo likes require a signed-in session.");
  return token;
}

function assertLikePayload(
  payload: unknown,
  operation: "setLike" | "cancelLike"
) {
  const body =
    typeof payload === "object" && payload !== null && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : undefined;
  if (body?.ok !== 1 && String(body?.code ?? "") !== "100000") {
    const detail =
      typeof body?.msg === "string" && body.msg.trim()
        ? body.msg.trim()
        : typeof body?.message === "string" && body.message.trim()
          ? body.message.trim()
          : undefined;
    throw new Error(
      detail
        ? `${operation} failed: ${detail}`
        : `${operation} did not confirm the update.`
    );
  }
}

export function isWeiboLikeMutationUrl(
  input: string,
  operation: "setLike" | "cancelLike"
) {
  try {
    const url = new URL(input, location.origin);
    if (isMainWeiboHost(url.hostname)) {
      return url.pathname === `/ajax/statuses/${operation}`;
    }
    if (isWeiboSearchHost(url.hostname)) {
      if (url.pathname === "/ajax/statuses/" + operation) return true;
      // s.weibo.com 点赞与取消点赞均走 /ajax_Mblog/likeAdd 切换接口（取消时返回 data.is_del: 1）。
      if (/\/ajax_Mblog\/likeAdd(?:\/|$)/i.test(url.pathname)) return true;
      return operation === "setLike"
        ? /\/(?:ajax_Mblog\/(?:like|addLike|setLike|attitude(?:Add)?|praise(?:Add)?)|aj\/v6\/like\/(?:add|objectlike)|ajax\/like\/(?:add|setLike|like))(?:\/|$)/i.test(
            url.pathname
          )
        : /\/(?:ajax_Mblog\/(?:like(?:Del|Cancel)?|delLike|cancelLike|unlike|attitude(?:Del|Cancel)?|praise(?:Del|Cancel)?)|aj\/v6\/like\/(?:del|cancel|objectlike)|ajax\/like\/(?:del|cancel|cancelLike|unlike))(?:\/|$)/i.test(
            url.pathname
          );
    }
    return false;
  } catch {
    return false;
  }
}

function isInsideRetweet(node: Element, scope: Element) {
  const retweet = findRetweetScope(node);
  return Boolean(retweet && retweet !== scope && scope.contains(retweet));
}

function isInsideComment(node: Element, scope: Element) {
  const comment = findCommentScope(node);
  return Boolean(comment && comment !== scope && scope.contains(comment));
}

function extractWeiboStatusKeyFromHref(rawHref: string | null) {
  if (!rawHref) return undefined;
  const match =
    /weibo\.com\/(?:u\/)?\d+\/([A-Za-z0-9]+)/.exec(rawHref) ??
    /weibo\.com\/(?:detail|status)\/([A-Za-z0-9]+)/.exec(rawHref) ??
    /^\/(?:u\/)?\d+\/([A-Za-z0-9]+)(?:[/?#]|$)/.exec(rawHref) ??
    /^\/(?:detail|status)\/([A-Za-z0-9]+)(?:[/?#]|$)/.exec(rawHref);
  return match?.[1];
}

function readStatusAttribute(holder: Element | null) {
  const attribute =
    holder?.getAttribute("mid") ?? holder?.getAttribute("data-mid");
  return attribute && /^[A-Za-z0-9]+$/.test(attribute) ? attribute : undefined;
}

function collectScopeStatusKeys(scope: Element, excludeRetweet: boolean) {
  const keys = new Set<string>();
  const selfAttr = readStatusAttribute(scope);
  if (selfAttr) keys.add(selfAttr);

  for (const holder of scope.querySelectorAll("[mid], [data-mid]")) {
    if (isInsideComment(holder, scope)) continue;
    if (excludeRetweet && isInsideRetweet(holder, scope)) continue;
    const attr = readStatusAttribute(holder);
    if (attr) keys.add(attr);
  }

  for (const node of scope.querySelectorAll("[action-data]")) {
    if (isInsideComment(node, scope)) continue;
    if (excludeRetweet && isInsideRetweet(node, scope)) continue;
    const data = node.getAttribute("action-data") ?? "";
    const match = /(?:^|&)mid=([A-Za-z0-9]+)(?:&|$)/.exec(data);
    if (match?.[1]) keys.add(match[1]);
  }

  for (const link of scope.querySelectorAll("a[href]")) {
    if (isInsideComment(link, scope)) continue;
    if (excludeRetweet && isInsideRetweet(link, scope)) continue;
    const key = extractWeiboStatusKeyFromHref(
      (link as HTMLAnchorElement).href || link.getAttribute("href")
    );
    if (key) keys.add(key);
  }

  return keys;
}

function normalizeExpectedKeys(
  statusKeys: string | Iterable<string | undefined>
): Set<string> {
  const set = new Set<string>();
  if (typeof statusKeys === "string") {
    if (statusKeys) set.add(statusKeys);
    return set;
  }
  for (const key of statusKeys) {
    if (key) set.add(key);
  }
  return set;
}

function isNativeLikeButtonElement(button: Element): boolean {
  if (button.tagName !== "BUTTON") return false;
  return (
    button.matches('.woo-like-main, a[action-type="feed_list_like"]') ||
    Boolean(button.querySelector(".woo-like-iconWrap"))
  );
}

function findWeiboLikeButtons(scope: Element, excludeRetweet: boolean) {
  const candidates: HTMLElement[] = [];
  for (const button of scope.querySelectorAll("button")) {
    if (!isNativeLikeButtonElement(button)) continue;
    if (isInsideComment(button, scope)) continue;
    if (excludeRetweet && isInsideRetweet(button, scope)) continue;
    candidates.push(button as HTMLElement);
  }
  if (candidates.length) return candidates;
  for (const anchor of scope.querySelectorAll(
    'a[action-type="feed_list_like"]'
  )) {
    if (isInsideComment(anchor, scope)) continue;
    if (excludeRetweet && isInsideRetweet(anchor, scope)) continue;
    candidates.push(anchor as HTMLElement);
  }
  return candidates;
}

const likedTokenRe = /(?:^|[_-])liked(?:$|[_-])/i;
const likedSvgHrefRe = /#?[^#]*liked\b/i;
const unlikedTokenRe = /unliked/i;

function hasLikedClassName(element: Element | null | undefined): boolean {
  if (!element) return false;
  if (
    element.matches(
      '.woo-like-liked, .woo-like-an, .woo-font--liked, a[action-type="feed_list_like"].cur'
    )
  ) {
    return true;
  }
  const raw = element.getAttribute("class") ?? "";
  for (const token of raw.split(/\s+/)) {
    if (!token || unlikedTokenRe.test(token)) continue;
    if (likedTokenRe.test(token)) return true;
  }
  return false;
}

function hasLikedSvgUse(button: Element): boolean {
  for (const use of button.querySelectorAll("use")) {
    const href =
      use.getAttribute("xlink:href") ?? use.getAttribute("href") ?? "";
    if (href && !unlikedTokenRe.test(href) && likedSvgHrefRe.test(href)) {
      return true;
    }
  }
  return false;
}

function isWeiboLikedColor(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(raw.trim());
  if (rgb) {
    const r = Number(rgb[1]);
    const g = Number(rgb[2]);
    const b = Number(rgb[3]);
    return r >= 200 && g <= 160 && b <= 120 && r - b >= 100;
  }
  const hex = /^#([0-9a-f]{6})$/i.exec(raw.trim());
  if (hex) {
    const r = parseInt(hex[1].slice(0, 2), 16);
    const g = parseInt(hex[1].slice(2, 4), 16);
    const b = parseInt(hex[1].slice(4, 6), 16);
    return r >= 200 && g <= 160 && b <= 120 && r - b >= 100;
  }
  return false;
}

function hasLikedColor(button: Element): boolean {
  const targets = [
    button,
    button.querySelector(".woo-like-iconWrap"),
    button.querySelector("svg"),
    ...Array.from(button.querySelectorAll("svg path")),
  ];
  for (const node of targets) {
    if (!node) continue;
    if (typeof getComputedStyle === "function") {
      try {
        const computed = getComputedStyle(node);
        if (
          isWeiboLikedColor(computed?.color) ||
          isWeiboLikedColor(computed?.fill)
        ) {
          return true;
        }
      } catch {
        // 忽略非浏览器 DOM 桩对象。
      }
    }
    const style = (node as Partial<HTMLElement>).style;
    if (
      isWeiboLikedColor(style?.color) ||
      isWeiboLikedColor(style?.fill) ||
      isWeiboLikedColor(node.getAttribute("color")) ||
      isWeiboLikedColor(node.getAttribute("fill"))
    ) {
      return true;
    }
  }
  return false;
}

function hasLikedIndicator(button: Element): boolean {
  if (hasLikedClassName(button) || hasLikedClassName(button.parentElement)) {
    return true;
  }
  if (button.querySelector(".woo-like-liked, .woo-like-an, .woo-font--liked")) {
    return true;
  }
  for (const child of button.querySelectorAll("[class]")) {
    if (hasLikedClassName(child)) return true;
  }
  if (hasLikedSvgUse(button)) return true;
  if (hasLikedColor(button)) return true;
  return false;
}

export function readWeiboLikeButtonState(button: Element): boolean | undefined {
  const pressed = button.getAttribute("aria-pressed");
  const pressedState =
    pressed === "true" ? true : pressed === "false" ? false : undefined;

  const parentTitle = (
    button.parentElement?.getAttribute("title") ?? ""
  ).trim();
  const title = (button.getAttribute("title") ?? "").trim() || parentTitle;
  const titleLiked =
    title === "取消赞" ||
    title.toLowerCase() === "unlike" ||
    parentTitle === "取消赞" ||
    parentTitle.toLowerCase() === "unlike";
  const titleUnliked = title === "赞" || title.toLowerCase() === "like";

  // 桌面版微博已赞按钮的 title 往往仍为 "赞"，因此仅将显式 "取消赞" 视为已赞信号，
  // 不把静态 title="赞" 视为与已赞类名/图标/配色冲突。
  const likedByDom = titleLiked || hasLikedIndicator(button);

  if (likedByDom) {
    if (pressedState === false) return undefined;
    return true;
  }
  if (pressedState !== undefined) return pressedState;
  if (
    titleUnliked ||
    button.matches(".woo-like-main") ||
    Boolean(button.querySelector(".woo-like-iconWrap"))
  ) {
    return false;
  }
  return undefined;
}

export function resolveNativeLikeButton(
  target: Element | null | undefined,
  statusKeys: string | Iterable<string | undefined>,
  expectedFavorited: boolean
): NativeLikeButtonMatch | null {
  const expected = normalizeExpectedKeys(statusKeys);
  if (!expected.size) return null;

  let isRetweet = false;
  return resolveNativeFavoriteButton({
    target,
    expectedFavorited,
    findScope: (node) => {
      if (findCommentScope(node) || findAlbumScope(node)) return null;
      const retweet = findRetweetScope(node);
      if (retweet) {
        isRetweet = true;
        return retweet;
      }
      isRetweet = false;
      return findPostScope(node);
    },
    verifyScope: (scope, node) => {
      const scopeKeys = collectScopeStatusKeys(scope, !isRetweet);
      const targetKey = findStatusKey(node);
      if (targetKey) scopeKeys.add(targetKey);
      if (!scopeKeys.size) return false;
      for (const key of scopeKeys) {
        if (expected.has(key)) return true;
      }
      return false;
    },
    findButtons: (scope) => findWeiboLikeButtons(scope, !isRetweet),
    readState: readWeiboLikeButtonState,
  });
}

export async function clickNativeLikeButton(
  button: HTMLElement,
  liked: boolean,
  signal: AbortSignal,
  options: NativeLikeClickOptions
): Promise<void> {
  const operation = liked ? "setLike" : "cancelLike";
  const page =
    options.page ??
    ((typeof unsafeWindow === "undefined"
      ? globalThis
      : unsafeWindow) as unknown as NativeFavoritePage);
  const retweetScope = findRetweetScope(button);
  const postScope = retweetScope ? null : findPostScope(button);
  const scope = retweetScope ?? postScope;
  return clickNativeFavoriteButton({
    button,
    favorited: liked,
    signal,
    page,
    label: operation,
    ensureSession: () => {
      if (
        isMainWeiboOrigin(
          typeof location === "undefined" ? undefined : location
        )
      ) {
        requireCsrfToken();
      }
    },
    matchesUrl: (url) => isWeiboLikeMutationUrl(url, operation),
    matchesBody: ({ id, mid }) => String(mid ?? id) === options.statusId,
    confirmPayload: (payload) => {
      assertLikePayload(payload, operation);
    },
    readState: readWeiboLikeButtonState,
    resolveCurrentButton: () => {
      if (!scope?.isConnected) return undefined;
      const buttons = findWeiboLikeButtons(scope, !retweetScope);
      return buttons.length === 1 ? buttons[0] : undefined;
    },
    observeTarget: button.parentElement ?? button,
    observeOptions: {
      attributes: true,
      subtree: true,
      childList: true,
    },
    timeoutMs: options.timeoutMs ?? defaultLikeTimeoutMs,
    settleDelayMs: options.settleDelayMs,
  });
}

export async function setStatusLike(
  statusId: string,
  liked: boolean,
  signal: AbortSignal
): Promise<void> {
  if (!/^\d+$/.test(statusId)) {
    throw new Error("Weibo likes require a numeric status id.");
  }
  const token = await ensureWeiboCsrfToken(signal, statusId);

  const operation = liked ? "setLike" : "cancelLike";
  const payload = await requestWeiboAjaxJson({
    method: "POST",
    path: `/ajax/statuses/${operation}`,
    signal,
    errorPrefix: operation,
    headers: {
      Accept: "application/json, text/plain, */*",
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Requested-With": "XMLHttpRequest",
      "X-XSRF-TOKEN": token,
    },
    body: new URLSearchParams({ id: statusId }).toString(),
  });
  assertLikePayload(payload, operation);
}
