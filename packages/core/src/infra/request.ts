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
      onprogress: (event) =>
        onProgress(event.loaded, event.lengthComputable ? event.total : null),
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
