const weiboMainHosts = new Set(["weibo.com", "www.weibo.com"]);
const weiboMainOrigin = "https://weibo.com";
let cachedWeiboCsrfToken: string | undefined;

export function isMainWeiboHost(hostname: string | undefined) {
  return Boolean(hostname && weiboMainHosts.has(hostname.toLowerCase()));
}

export function isWeiboSearchHost(hostname: string | undefined) {
  return Boolean(hostname && hostname.toLowerCase() === "s.weibo.com");
}

export function isMainWeiboOrigin(
  loc?:
    | Pick<Location, "origin" | "hostname">
    | { origin?: string; hostname?: string }
) {
  if (!loc) return true;
  let hostname = loc.hostname;
  if (!hostname && loc.origin) {
    try {
      hostname = new URL(loc.origin).hostname;
    } catch {
      hostname = "";
    }
  }
  return !hostname || isMainWeiboHost(hostname);
}

function extractCsrfFromHeaders(headers: string | undefined) {
  if (!headers) return;
  const match =
    /(?:^|\r?\n)set-cookie:\s*[^;\r\n]*\bXSRF-TOKEN=([^;\r\n]+)/i.exec(headers);
  if (!match?.[1]) return;
  try {
    return decodeURIComponent(match[1].trim());
  } catch {
    return match[1].trim();
  }
}

export function readCookieCsrfToken() {
  if (typeof document === "undefined") return;
  const raw = document.cookie
    .split(";")
    .map((entry) => entry.trim())
    .find((entry) => entry.startsWith("XSRF-TOKEN="))
    ?.slice("XSRF-TOKEN=".length);
  if (!raw) return;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function resetCachedWeiboCsrfToken() {
  cachedWeiboCsrfToken = undefined;
}

export interface WeiboAjaxOptions {
  method?: "GET" | "POST";
  path: string;
  headers?: Record<string, string>;
  body?: string;
  errorPrefix?: string;
  signal?: AbortSignal;
}

function requestViaGm(
  url: string,
  options: WeiboAjaxOptions
): Promise<unknown> {
  const { method = "GET", headers, body, errorPrefix, signal } = options;
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  if (typeof GM_xmlhttpRequest !== "function") {
    return Promise.reject(new Error("GM_xmlhttpRequest is unavailable."));
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      fn();
    };
    const onAbort = () => {
      handle.abort();
      finish(() => reject(new DOMException("Aborted", "AbortError")));
    };
    const handle = GM_xmlhttpRequest({
      method,
      url,
      anonymous: false,
      headers: {
        Referer: `${weiboMainOrigin}/`,
        ...(method === "POST" ? { Origin: weiboMainOrigin } : {}),
        ...headers,
      },
      ...(body !== undefined ? { data: body } : {}),
      onload: (event) => {
        const headerToken = extractCsrfFromHeaders(event.responseHeaders);
        if (headerToken) cachedWeiboCsrfToken = headerToken;
        finish(() => {
          if (event.status < 200 || event.status >= 300) {
            reject(
              new Error(
                errorPrefix
                  ? `${errorPrefix} failed with HTTP ${event.status}`
                  : `HTTP ${event.status}`
              )
            );
            return;
          }
          try {
            resolve(JSON.parse(event.responseText));
          } catch {
            reject(
              new Error(
                errorPrefix
                  ? `${errorPrefix} returned an unreadable response.`
                  : "Unreadable JSON response"
              )
            );
          }
        });
      },
      onerror: () => finish(() => reject(new Error("Network error"))),
      onabort: () =>
        finish(() => reject(new DOMException("Aborted", "AbortError"))),
      ontimeout: () => finish(() => reject(new Error("Request timed out"))),
    });
    if (!settled) signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function ensureWeiboCsrfToken(
  signal?: AbortSignal,
  statusId?: string
): Promise<string> {
  const cookieToken = readCookieCsrfToken();
  if (cookieToken) return cookieToken;
  const page = typeof unsafeWindow === "undefined" ? globalThis : unsafeWindow;
  const loc =
    page.location ?? (typeof location === "undefined" ? undefined : location);
  if (isMainWeiboOrigin(loc)) {
    throw new Error("Weibo likes require a signed-in session.");
  }
  if (cachedWeiboCsrfToken) return cachedWeiboCsrfToken;
  // s.weibo.com 页面无法直接读取 weibo.com 的 host-only XSRF-TOKEN，按需向主站拉取响应头获取。
  if (statusId && typeof GM_xmlhttpRequest === "function") {
    try {
      await requestViaGm(
        `${weiboMainOrigin}/ajax/statuses/show?id=${encodeURIComponent(statusId)}&locale=zh-CN`,
        {
          path: "",
          signal,
          headers: {
            Accept: "application/json, text/plain, */*",
            "X-Requested-With": "XMLHttpRequest",
          },
        }
      );
    } catch {
      // 即使详情失败，只要响应头返回了 Set-Cookie 仍可提取令牌。
    }
  }
  if (cachedWeiboCsrfToken) return cachedWeiboCsrfToken;
  throw new Error("Weibo likes require a signed-in session.");
}

export async function requestWeiboAjaxJson(
  options: WeiboAjaxOptions
): Promise<unknown> {
  const page = typeof unsafeWindow === "undefined" ? globalThis : unsafeWindow;
  const loc =
    page.location ?? (typeof location === "undefined" ? undefined : location);
  const { method = "GET", path, headers, body, errorPrefix, signal } = options;
  // s.weibo.com 等子域无法同源调用 weibo.com/ajax/*，通过 GM_xmlhttpRequest 携带主域登录态访问。
  if (!isMainWeiboOrigin(loc)) {
    return requestViaGm(`${weiboMainOrigin}${path}`, options);
  }
  const origin = loc?.origin ?? weiboMainOrigin;
  const request = page.fetch.bind(page);
  const response = await request(`${origin}${path}`, {
    method,
    credentials: "same-origin",
    signal,
    headers,
    ...(body !== undefined ? { body } : {}),
  });
  if (!response.ok) {
    throw new Error(
      errorPrefix
        ? `${errorPrefix} failed with HTTP ${response.status}`
        : `HTTP ${response.status}`
    );
  }
  try {
    return await response.json();
  } catch {
    throw new Error(
      errorPrefix
        ? `${errorPrefix} returned an unreadable response.`
        : "Unreadable JSON response"
    );
  }
}
