export interface RequestPolicy {
  headers?: Record<string, string>;
  anonymous?: boolean;
}

export function requestBlob(
  url: string,
  policy: RequestPolicy,
  onProgress: (loaded: number, total: number | null) => void
) {
  let abort: (() => void) | undefined;
  const promise = new Promise<Blob>((resolve, reject) => {
    const request = GM_xmlhttpRequest({
      ...policy,
      method: "GET",
      url,
      responseType: "blob",
      onprogress: (event) => {
        const loaded =
          Number.isFinite(event.loaded) && event.loaded >= 0 ? event.loaded : 0;
        // Tampermonkey 可能在响应未提供 Content-Length 时仍返回 lengthComputable: true 且 total 为 -1。
        const total =
          event.lengthComputable &&
          Number.isFinite(event.total) &&
          event.total > 0
            ? event.total
            : null;
        onProgress(loaded, total);
      },
      onload: (event) => {
        if (event.status >= 200 && event.status < 300) {
          resolve(event.response);
        } else {
          reject(new Error("HTTP " + event.status));
        }
      },
      onerror: () => reject(new Error("Network error")),
      onabort: () => reject(new DOMException("Aborted", "AbortError")),
      ontimeout: () => reject(new Error("Request timed out")),
    });
    abort = () => request.abort();
  });
  return { promise, abort: () => abort?.() };
}
