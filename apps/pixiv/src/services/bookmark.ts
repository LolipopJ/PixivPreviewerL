import Texts from "../i18n";
import type { RequestResponse } from "../types";
import { patchIllustrationBookmarkCache } from "./illustration";
import {
  clickNativeBookmarkButton as clickNativeBookmark,
  type NativeBookmarkClickOptions,
  readPixivSession,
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

export const clickNativeBookmarkButton = (
  button: HTMLElement,
  favorited: boolean,
  signal: AbortSignal,
  options: NativeBookmarkClickOptions = {}
) =>
  clickNativeBookmark(button, favorited, signal, {
    signInMessage: Texts.sort_bookmarkSignIn,
    unconfirmedMessage: Texts.sort_bookmarkUnconfirmed,
    ...options,
  });

type BookmarkListener = (bookmarkId: string | undefined) => void;

const listeners = new Map<string, Set<BookmarkListener>>();
/** 本页最近一次成功的收藏状态及其递增版本号，供之后打开或重建的控件复用。 */
const knownBookmarks = new Map<
  string,
  { bookmarkId: string | undefined; version: number }
>();
let bookmarkVersion = 0;

export const getBookmarkVersion = () => bookmarkVersion;

/** 订阅作品收藏状态；`signal` 中止时自动取消订阅。 */
export const subscribeBookmark = (
  illustId: string,
  listener: BookmarkListener,
  signal: AbortSignal
) => {
  const set = listeners.get(illustId) ?? new Set<BookmarkListener>();
  set.add(listener);
  listeners.set(illustId, set);
  if (knownBookmarks.has(illustId)) {
    listener(knownBookmarks.get(illustId)?.bookmarkId);
  }
  signal.addEventListener(
    "abort",
    () => {
      set.delete(listener);
      if (!set.size) listeners.delete(illustId);
    },
    { once: true }
  );
};

/** 收到新鲜的 Pixiv 详情数据时，校正本页缓存的收藏状态并清理过期记录。 */
export const reconcileBookmark = (
  illustId: string,
  bookmarkId: string | undefined,
  sinceVersion: number
) => {
  const fresh = bookmarkId || undefined;
  const known = knownBookmarks.get(illustId);
  if (known) {
    if (known.version > sinceVersion) return;
    knownBookmarks.delete(illustId);
    if (known.bookmarkId === fresh) return;
  }
  for (const listener of listeners.get(illustId) ?? []) listener(fresh);
};

export const clearKnownBookmark = (illustId: string) => {
  knownBookmarks.delete(illustId);
};

/** 同步原生按钮代理点击或直调接口后的收藏状态，失效详情缓存并通知订阅者。 */
export const syncNativeBookmark = (
  illustId: string,
  nextBookmarkId: string | undefined
) => {
  const next = nextBookmarkId || undefined;
  bookmarkVersion += 1;
  knownBookmarks.set(illustId, { bookmarkId: next, version: bookmarkVersion });
  void patchIllustrationBookmarkCache(illustId, next);
  for (const listener of listeners.get(illustId) ?? []) listener(next);
  return next;
};

/** 切换作品收藏，成功后让缓存的详情失效并通知所有订阅者。 */
export const toggleBookmark = async (
  illustId: string,
  bookmarkId: string | undefined
) => {
  let next: string | undefined;
  if (bookmarkId) {
    await deleteBookmark(bookmarkId);
  } else {
    next = await addBookmark(illustId);
  }
  return syncNativeBookmark(illustId, next);
};
