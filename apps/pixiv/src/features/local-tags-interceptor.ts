import { interceptNetwork } from "@previewer/core/infra/network-interceptor";

import { getSettings } from "../adapters/settings";
import { recordTagTotal } from "../services/tags";
import { iLog } from "../utils/logger";
import { getTagFromPath } from "../utils/tags";

export const getTagFromSearchUrl = (
  url: string,
  baseHref: string = location.href,
  expectedOrigin: string = location.origin
): string | null => {
  try {
    const parsed = new URL(url, baseHref);
    if (parsed.origin !== expectedOrigin) return null;
    const match = parsed.pathname.match(/^\/ajax\/search\/top\/([^/]+)\/?$/);
    if (!match) return null;
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
};

export const extractTagSearchBody = (data: unknown): unknown => {
  const response = data as { error?: boolean; body?: unknown } | null;
  if (!response || response.error) return undefined;
  return response.body;
};

export const recordTagSearchTotal = (tag: string, data: unknown): boolean => {
  if (
    !getSettings().enableLocalTags ||
    getTagFromPath(location.pathname) !== tag
  )
    return false;
  const body = extractTagSearchBody(data);
  if (body === undefined) return false;
  recordTagTotal(tag, body);
  return true;
};

let isSearchIntercepted = false;

/** 拦截页面自身的标签 top 搜索请求，记录访问标签页时的作品总数（仅安装一次） */
export const interceptTagSearchRequests = () => {
  if (isSearchIntercepted) return;
  isSearchIntercepted = true;

  try {
    interceptNetwork(
      unsafeWindow,
      (url) =>
        getSettings().enableLocalTags && getTagFromSearchUrl(url) !== null,
      (data, url) => {
        const tag = getTagFromSearchUrl(url);
        if (tag) recordTagSearchTotal(tag, data);
      }
    );
  } catch (error) {
    iLog.w("Failed to intercept requests for local tags:", error);
  }
};
