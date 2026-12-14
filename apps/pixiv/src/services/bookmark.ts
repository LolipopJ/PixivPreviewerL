import Texts from "../i18n";
import type { IllustrationDetails, RequestResponse } from "../types";
import { patchIllustrationBookmarkCache } from "./illustration";
import {
  clickNativeBookmarkButton as clickNativeBookmark,
  type NativeBookmarkClickOptions,
  readPixivSession,
  readPixivViewerId,
} from "./native-bookmark";
import request from "./request";

export {
  confirmPixivBookmarkPayload,
  isBookmarkMutationUrl,
  type NativeBookmarkButtonMatch,
  type NativeBookmarkClickOptions,
  type PixivSession,
  readPixivBookmarkButtonState,
  readPixivSession,
  resolveNativeBookmarkButton,
} from "./native-bookmark";

const postBookmark = async <T>(
  action: "add" | "delete",
  data: string | URLSearchParams
) => {
  const session = readPixivSession(Texts.sort_bookmarkSignIn);

  const response = await request({
    url: `/ajax/illusts/bookmarks/${action}`,
    method: "POST",
    headers: {
      "Content-Type":
        typeof data === "string"
          ? "application/json"
          : "application/x-www-form-urlencoded;charset=UTF-8",
      "x-csrf-token": session.token,
      ...(session.userId ? { "x-user-id": session.userId } : {}),
    },
    data: data.toString(),
  });
  const result = response.response as RequestResponse<T> | null;
  if (response.status !== 200 || !result || result.error) {
    throw new Error(result?.message || `HTTP ${response.status}`);
  }
  return result.body;
};

export const addBookmark = async (illustId: string) => {
  const result = await postBookmark<{ last_bookmark_id?: string | number }>(
    "add",
    JSON.stringify({ illust_id: illustId, restrict: 0, comment: "", tags: [] })
  );
  if (!result?.last_bookmark_id)
    throw new Error(Texts.sort_bookmarkUnconfirmed);
  return String(result.last_bookmark_id);
};

export const deleteBookmark = async (bookmarkId: string) => {
  await postBookmark(
    "delete",
    new URLSearchParams({ bookmark_id: bookmarkId })
  );
};

export const clickNativeBookmarkButton = async (
  button: HTMLElement,
  favorited: boolean,
  signal: AbortSignal,
  options: NativeBookmarkClickOptions
) => {
  const viewer = readPixivViewerId();
  const result = await clickNativeBookmark(button, favorited, signal, {
    signInMessage: Texts.sort_bookmarkSignIn,
    unconfirmedMessage: Texts.sort_bookmarkUnconfirmed,
    ...options,
  });
  if (viewer !== readPixivViewerId())
    throw new Error(Texts.sort_bookmarkUnconfirmed);
  return result;
};

export const getIllustrationCacheKey = (illustId: string) => {
  const viewer = readPixivViewerId();
  return viewer ? `${viewer}:${illustId}` : undefined;
};

export function applyBookmarkState(
  details: IllustrationDetails,
  bookmarkId: string | undefined
) {
  const delta =
    Number(Boolean(bookmarkId)) - Number(Boolean(details.bookmarkId));
  details.bookmarkId = bookmarkId;
  if (delta)
    details.bookmarkUserTotal = Math.max(0, details.bookmarkUserTotal + delta);
}

type BookmarkListener = (bookmarkId: string | undefined) => void;

const listeners = new Map<string, Set<BookmarkListener>>();
/** 本页最近一次成功的收藏状态及其递增版本号，供之后打开或重建的控件复用。 */
const knownBookmarks = new Map<
  string,
  { bookmarkId: string | undefined; version: number; reconciled: boolean }
>();
let bookmarkVersion = 0;

export const getBookmarkVersion = () => bookmarkVersion;

/** 订阅作品收藏状态；`signal` 中止时自动取消订阅。 */
export const subscribeBookmark = (
  illustId: string,
  listener: BookmarkListener,
  signal: AbortSignal
) => {
  const key = getIllustrationCacheKey(illustId) ?? illustId;
  const set = listeners.get(key) ?? new Set<BookmarkListener>();
  set.add(listener);
  listeners.set(key, set);
  const known = knownBookmarks.get(key);
  if (known && !known.reconciled) listener(known.bookmarkId);
  signal.addEventListener(
    "abort",
    () => {
      set.delete(listener);
      if (!set.size) listeners.delete(key);
    },
    { once: true }
  );
};

/** 缓存读取和网络请求都可能晚于收藏操作完成。 */
export const newerBookmark = (key: string, sinceVersion: number) => {
  const known = knownBookmarks.get(key);
  return known && known.version > sinceVersion ? known : undefined;
};

/** 保留版本号，防止更早发出的详情请求在校正后才返回。 */
export const reconcileBookmark = (
  key: string,
  bookmarkId: string | undefined,
  sinceVersion: number
) => {
  const fresh = bookmarkId || undefined;
  const known = knownBookmarks.get(key);
  if (known) {
    if (known.version > sinceVersion) return known.bookmarkId;
    known.reconciled = true;
    if (known.bookmarkId === fresh) return fresh;
    known.bookmarkId = fresh;
  }
  for (const listener of listeners.get(key) ?? []) listener(fresh);
  return fresh;
};

export const clearKnownBookmark = (illustId: string) => {
  knownBookmarks.delete(getIllustrationCacheKey(illustId) ?? illustId);
};

/** 同步原生按钮代理点击或直调接口后的收藏状态，失效详情缓存并通知订阅者。 */
export const syncNativeBookmark = (
  illustId: string,
  nextBookmarkId: string | undefined
) => {
  const next = nextBookmarkId || undefined;
  bookmarkVersion += 1;
  const cacheKey = getIllustrationCacheKey(illustId);
  const key = cacheKey ?? illustId;
  knownBookmarks.set(key, {
    bookmarkId: next,
    version: bookmarkVersion,
    reconciled: false,
  });
  if (cacheKey) void patchIllustrationBookmarkCache(cacheKey, next);
  for (const listener of listeners.get(key) ?? []) listener(next);
  return next;
};

/** 切换作品收藏，成功后让缓存的详情失效并通知所有订阅者。 */
export const toggleBookmark = async (
  illustId: string,
  bookmarkId: string | undefined
) => {
  const viewer = readPixivViewerId();
  let next: string | undefined;
  if (bookmarkId) {
    await deleteBookmark(bookmarkId);
  } else {
    next = await addBookmark(illustId);
  }
  if (viewer !== readPixivViewerId())
    throw new Error(Texts.sort_bookmarkUnconfirmed);
  return syncNativeBookmark(illustId, next);
};
