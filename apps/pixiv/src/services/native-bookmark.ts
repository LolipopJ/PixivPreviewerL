import {
  clickNativeFavoriteButton,
  type NativeFavoriteButtonMatch,
  type NativeFavoritePage,
  resolveNativeFavoriteButton,
} from "@previewer/core/infra/native-favorite";

const pixivHosts = new Set(["www.pixiv.net", "pixiv.net"]);
const artworkPathRe = /^\/(?:[a-z]{2}\/)?artworks\/(\d+)(?:\/|$)/;
const defaultBookmarkTimeoutMs = 8_000;

export type NativeBookmarkButtonMatch = NativeFavoriteButtonMatch;

export interface PixivSession {
  token: string;
  userId?: string;
}

export interface NativeBookmarkClickOptions {
  targetId: string;
  page?: NativeFavoritePage;
  timeoutMs?: number;
  settleDelayMs?: number;
  signInMessage?: string;
  unconfirmedMessage?: string;
}

interface PixivBookmarkPayload {
  error?: boolean;
  message?: string;
  body?: {
    last_bookmark_id?: string | number;
  };
}

function readPageProps(element: HTMLElement | null) {
  const rawPageData = element?.textContent;
  if (!rawPageData) return;
  let pageData: {
    props?: {
      pageProps?: {
        isLoggedIn?: boolean;
        serverSerializedPreloadedState?: string;
        gaUserData?: { userId?: string | number };
      };
    };
  };
  try {
    pageData = JSON.parse(rawPageData);
  } catch {
    return;
  }
  return pageData?.props?.pageProps;
}

// 排序时反复读取账号，仅按页面数据节点记住账号 ID，不缓存令牌。
const viewers = new WeakMap<Node, string>();

export function readPixivViewerId() {
  const element = document.getElementById("__NEXT_DATA__");
  const node = element?.firstChild;
  if (node && viewers.has(node)) return viewers.get(node);
  const props = readPageProps(element);
  const viewer =
    props?.isLoggedIn === false
      ? "guest"
      : props?.isLoggedIn && props.gaUserData?.userId;
  if (!viewer) return;
  if (node) viewers.set(node, String(viewer));
  return String(viewer);
}

export function readPixivSession(
  signInMessage = "Pixiv bookmarks require a signed-in session."
): PixivSession {
  const props = readPageProps(document.getElementById("__NEXT_DATA__"));
  if (!props?.isLoggedIn || !props.serverSerializedPreloadedState) {
    throw new Error(signInMessage);
  }

  // 仅对 Pixiv 原生收藏请求使用页面已有的防跨站请求伪造令牌。
  let state: { api?: { token?: string } };
  try {
    state = JSON.parse(props.serverSerializedPreloadedState);
  } catch {
    throw new Error(signInMessage);
  }
  const token = state.api?.token;
  if (!token) throw new Error(signInMessage);

  return {
    token,
    userId: props.gaUserData?.userId
      ? String(props.gaUserData.userId)
      : undefined,
  };
}

function extractArtworkId(anchor: Element): string | undefined {
  const rawHref = anchor.getAttribute("href");
  if (!rawHref) return undefined;
  try {
    const url = new URL(rawHref, location.origin);
    if (url.origin !== location.origin) return undefined;
    return artworkPathRe.exec(url.pathname)?.[1];
  } catch {
    return undefined;
  }
}

function currentArtworkPageId(): string | undefined {
  try {
    return artworkPathRe.exec(location.pathname)?.[1];
  } catch {
    return undefined;
  }
}

function collectArtworkIds(container: Element): Set<string> {
  const ids = new Set<string>();
  for (const anchor of container.querySelectorAll('a[href*="/artworks/"]')) {
    const id = extractArtworkId(anchor);
    if (id) ids.add(id);
  }
  return ids;
}

function isSortBookmarkButton(button: Element) {
  return button.matches(".pp-sort-bookmark");
}

function isPixivRedColor(raw: string | null | undefined) {
  if (!raw) return false;
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, "");
  return normalized === "rgb(255,64,96)" || normalized === "#ff4060";
}

export function readPixivBookmarkButtonState(
  button: Element
): boolean | undefined {
  const pressed = button.getAttribute("aria-pressed");
  if (pressed === "true") return true;
  if (pressed === "false") return false;

  const svg = button.querySelector("svg");
  if (!svg) return undefined;

  if (typeof getComputedStyle === "function") {
    try {
      const computed = getComputedStyle(svg);
      if (isPixivRedColor(computed?.color) || isPixivRedColor(computed?.fill)) {
        return true;
      }
    } catch {
      // 忽略非浏览器 DOM 桩对象。
    }
  }

  const svgStyle = (svg as Partial<HTMLElement>).style;
  if (
    isPixivRedColor(svgStyle?.color) ||
    isPixivRedColor(svgStyle?.fill) ||
    isPixivRedColor(svg.getAttribute("color")) ||
    isPixivRedColor(svg.getAttribute("fill"))
  ) {
    return true;
  }

  for (const path of svg.querySelectorAll("path")) {
    const pathStyle = (path as Partial<HTMLElement>).style;
    if (
      isPixivRedColor(pathStyle?.fill) ||
      isPixivRedColor(path.getAttribute("fill"))
    ) {
      return true;
    }
  }

  return false;
}

function findCardBookmarkButtons(container: Element): HTMLElement[] {
  const candidates: HTMLElement[] = [];
  for (const button of container.querySelectorAll("button")) {
    if (isSortBookmarkButton(button)) continue;
    if (readPixivBookmarkButtonState(button) === undefined) continue;
    candidates.push(button as HTMLElement);
  }
  return candidates;
}

function findMainBookmarkButtons(container: Element): HTMLElement[] {
  const candidates: HTMLElement[] = [];
  for (const button of container.querySelectorAll("button.gtm-main-bookmark")) {
    if (isSortBookmarkButton(button)) continue;
    if (readPixivBookmarkButtonState(button) === undefined) continue;
    candidates.push(button as HTMLElement);
  }
  return candidates;
}

function findPixivBookmarkScope(
  target: Element,
  illustId: string
): { scope: Element; mode: "card" | "detail" } | null {
  for (
    let current = target.parentElement;
    current && current.tagName !== "BODY" && current.tagName !== "HTML";
    current = current.parentElement
  ) {
    const ids = collectArtworkIds(current);
    if (ids.size > 1) break;
    if (ids.size === 1 && !ids.has(illustId)) break;
    if (current.querySelector(".pp-sort-bookmark")) {
      return { scope: current, mode: "card" };
    }
    if (ids.size === 1 && ids.has(illustId)) {
      if (findCardBookmarkButtons(current).length > 0) {
        return { scope: current, mode: "card" };
      }
    }
  }

  if (currentArtworkPageId() === illustId && !target.closest("aside, nav")) {
    const main = target.closest("main");
    if (main && findMainBookmarkButtons(main).length === 1) {
      return { scope: main, mode: "detail" };
    }
  }

  return null;
}

export function isBookmarkMutationUrl(input: string, action: "add" | "delete") {
  try {
    const url = new URL(input, location.origin);
    return (
      pixivHosts.has(url.hostname) &&
      url.pathname === `/ajax/illusts/bookmarks/${action}`
    );
  } catch {
    return false;
  }
}

export function confirmPixivBookmarkPayload(
  payload: unknown,
  favorited: boolean,
  unconfirmedMessage = "Pixiv bookmark update was not confirmed."
): string | undefined {
  const body =
    typeof payload === "object" && payload !== null && !Array.isArray(payload)
      ? (payload as PixivBookmarkPayload)
      : undefined;
  if (!body || body.error) {
    throw new Error(body?.message || "Pixiv bookmark request failed.");
  }
  if (favorited) {
    const bookmarkId = body.body?.last_bookmark_id;
    if (!bookmarkId) throw new Error(unconfirmedMessage);
    return String(bookmarkId);
  }
  return undefined;
}

export function resolveNativeBookmarkButton(
  target: Element | null | undefined,
  illustId: string,
  expectedFavorited: boolean
): NativeBookmarkButtonMatch | null {
  let scopeMode: "card" | "detail" = "card";
  return resolveNativeFavoriteButton({
    target,
    expectedFavorited,
    findScope: (node) => {
      const matched = findPixivBookmarkScope(node, illustId);
      if (!matched) return null;
      scopeMode = matched.mode;
      return matched.scope;
    },
    isExcludedTarget: (_node, scope) =>
      Boolean(scope.querySelector(".pp-sort-bookmark")),
    verifyScope: (scope) => {
      if (scopeMode === "detail") {
        return currentArtworkPageId() === illustId;
      }
      const ids = collectArtworkIds(scope);
      return ids.size === 1 && ids.has(illustId);
    },
    findButtons: (scope) =>
      scopeMode === "detail"
        ? findMainBookmarkButtons(scope)
        : findCardBookmarkButtons(scope),
    readState: readPixivBookmarkButtonState,
  });
}

export async function clickNativeBookmarkButton(
  button: HTMLElement,
  favorited: boolean,
  signal: AbortSignal,
  options: NativeBookmarkClickOptions
): Promise<string | undefined> {
  const action = favorited ? "add" : "delete";
  return clickNativeFavoriteButton({
    button,
    favorited,
    signal,
    page: options.page,
    label: `Pixiv bookmark ${action}`,
    ensureSession: () => {
      readPixivSession(options.signInMessage);
    },
    matchesUrl: (url) => isBookmarkMutationUrl(url, action),
    matchesBody: (fields) =>
      String(fields[favorited ? "illust_id" : "bookmark_id"]) ===
      options.targetId,
    confirmPayload: (payload) =>
      confirmPixivBookmarkPayload(
        payload,
        favorited,
        options.unconfirmedMessage
      ),
    readState: readPixivBookmarkButtonState,
    observeTarget: button,
    observeOptions: {
      attributes: true,
      subtree: true,
      childList: true,
    },
    timeoutMs: options.timeoutMs ?? defaultBookmarkTimeoutMs,
    settleDelayMs: options.settleDelayMs,
  });
}
