export function isImageBlob(blob: Blob) {
  return (
    blob instanceof Blob &&
    blob.size > 0 &&
    (!blob.type ||
      blob.type.startsWith("image/") ||
      blob.type === "application/octet-stream")
  );
}

export function isMediaBlob(blob: Blob) {
  return (
    isImageBlob(blob) ||
    (blob instanceof Blob && blob.size > 0 && blob.type.startsWith("video/"))
  );
}

const fallbackSaveErrors = new Set([
  "not_enabled",
  "not_whitelisted",
  "not_permitted",
  "not_supported",
]);

export class TampermonkeyDownloadError extends Error {
  reason?: string;
  details?: string;

  constructor(reason?: string, details?: string) {
    super(details || reason || "Unable to save");
    this.reason = reason;
    this.details = details;
  }
}

export function saveWithTampermonkey(
  blob: Blob,
  name: string,
  signal?: AbortSignal
) {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let request: Tampermonkey.AbortHandle<boolean> | undefined;
    function settle(callback: () => void) {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", abort);
      callback();
    }
    function abort() {
      try {
        request?.abort();
      } finally {
        settle(() => reject(new TampermonkeyDownloadError("aborted")));
      }
    }
    if (signal?.aborted) {
      abort();
      return;
    }
    signal?.addEventListener("abort", abort, { once: true });
    try {
      request = GM_download({
        url: blob,
        name,
        onload: () => settle(resolve),
        onerror: (res) =>
          settle(() =>
            reject(new TampermonkeyDownloadError(res?.error, res?.details))
          ),
        ontimeout: () =>
          settle(() => reject(new TampermonkeyDownloadError("timeout"))),
      });
    } catch (error) {
      settle(() => reject(error));
      return;
    }
    if (signal?.aborted) abort();
  });
}

interface BlobDownloadInput {
  blob: Blob;
  filename: string;
  directory?: string;
  signal?: AbortSignal;
  onDirectoryFallback?: (directory: string) => void;
}

export function isUserCancelledSave(error: unknown) {
  return (
    error instanceof TampermonkeyDownloadError &&
    typeof error.details === "string" &&
    /cancel/i.test(error.details)
  );
}

export function isUnavailableTampermonkeySave(error: unknown) {
  return (
    !(error instanceof TampermonkeyDownloadError) ||
    (error.reason !== undefined && fallbackSaveErrors.has(error.reason))
  );
}

export async function saveDownloadBlob({
  blob,
  filename,
  directory,
  signal,
  onDirectoryFallback,
}: BlobDownloadInput): Promise<"completed" | "sent"> {
  const canUseTampermonkey =
    typeof GM_download === "function" &&
    globalThis.GM_info?.downloadMode !== "native" &&
    globalThis.GM_info?.downloadMode !== "disabled";
  if (canUseTampermonkey) {
    if (directory) {
      try {
        await saveWithTampermonkey(blob, directory + "/" + filename, signal);
        return "completed";
      } catch (error) {
        if (signal?.aborted || isUserCancelledSave(error)) throw error;
        onDirectoryFallback?.(directory);
        if (!isUnavailableTampermonkeySave(error)) {
          try {
            await saveWithTampermonkey(blob, filename, signal);
            return "completed";
          } catch (innerError) {
            if (signal?.aborted || !isUnavailableTampermonkeySave(innerError))
              throw innerError;
          }
        }
      }
    } else {
      try {
        await saveWithTampermonkey(blob, filename, signal);
        return "completed";
      } catch (error) {
        if (signal?.aborted || !isUnavailableTampermonkeySave(error))
          throw error;
      }
    }
  } else if (directory) {
    onDirectoryFallback?.(directory);
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
  return "sent";
}
