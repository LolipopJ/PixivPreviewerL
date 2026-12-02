import type { RequestPolicy } from "@previewer/core/infra/request";
import { requestBlob } from "@previewer/core/infra/request";

export interface DownloadInput {
  url: string;
  filename: string;
  directory?: string;
  recordLink?: string;
}

export type DownloadStatus =
  "downloading" | "completed" | "failed" | "interrupted" | "cancelled";
type TerminalStatus = Exclude<DownloadStatus, "downloading">;

export interface DownloadRecord extends DownloadInput {
  id: string;
  attempt: string;
  status: DownloadStatus;
  createdAt: number;
  expiresAt: number;
  loaded: number;
  total: number | null;
  error?: "timeout" | "request";
}

interface Options {
  namespace: string;
  buildRequestOptions?: (record: DownloadRecord) => RequestPolicy;
  resolveRecordLink?: (record: DownloadRecord) => string | undefined;
  stallTimeoutMs?: number;
  historyLimit?: number;
}

export function isRetryable(record: DownloadRecord) {
  return record.status !== "downloading" && record.status !== "completed";
}

function saveWithTampermonkey(blob: Blob, name: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const fail = () =>
      reject(new Error("Unable to save to the requested directory"));
    function settle(callback: () => void) {
      signal.removeEventListener("abort", abort);
      callback();
    }
    function abort() {
      request?.abort();
      settle(fail);
    }
    const request = GM_download({
      url: blob,
      name,
      onload: () => settle(resolve),
      onerror: () => settle(fail),
      ontimeout: () => settle(fail),
    });
    signal.addEventListener("abort", abort, { once: true });
  });
}

async function saveOriginal(
  blob: Blob,
  record: DownloadRecord,
  signal: AbortSignal
) {
  if (record.directory && typeof GM_download === "function") {
    try {
      await saveWithTampermonkey(
        blob,
        record.directory + "/" + record.filename,
        signal
      );
      return;
    } catch {
      if (signal.aborted) return;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = record.filename;
  link.hidden = true;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
}

export function createDownloadManager(options: Options) {
  const prefix = options.namespace + ".download.";
  const changed = options.namespace + ".downloads.changed";
  const timeout = options.stallTimeoutMs ?? 30_000;
  const historyLimit = options.historyLimit ?? 200;
  const active = new Map<
    string,
    (status: TerminalStatus, error?: DownloadRecord["error"]) => void
  >();
  const listeners = new Set<(records: DownloadRecord[]) => void>();
  let expiry: ReturnType<typeof setTimeout> | undefined;

  const recordKey = (id: string) => prefix + id;
  const read = (id: string) =>
    GM_getValue<DownloadRecord | undefined>(recordKey(id));
  const withStatus = (record: DownloadRecord): DownloadRecord =>
    record.status === "downloading" && Date.now() >= record.expiresAt
      ? { ...record, status: "interrupted" }
      : record;

  function records() {
    const keys = GM_listValues().filter((key) => key.startsWith(prefix));
    if (!keys.length) return [];
    return Object.values(
      GM_getValues<Record<string, DownloadRecord | undefined>>(keys)
    )
      .filter((record) => record !== undefined)
      .map(withStatus)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  function update() {
    clearTimeout(expiry);
    if (!listeners.size) return;
    const snapshot = records();
    const next = snapshot.reduce(
      (min, record) =>
        record.status === "downloading" ? Math.min(min, record.expiresAt) : min,
      Infinity
    );
    if (Number.isFinite(next))
      expiry = setTimeout(update, Math.max(1, next - Date.now()));
    for (const listener of listeners) listener(snapshot);
  }

  function write(record: DownloadRecord) {
    GM_setValues({
      [recordKey(record.id)]: { ...record },
      [changed]: crypto.randomUUID(),
    });
    update();
  }

  GM_addValueChangeListener(changed, (_key, _old, _new, remote) => {
    if (remote) update();
  });

  function transfer(
    record: DownloadRecord,
    progress?: (record: DownloadRecord) => void
  ) {
    return new Promise<TerminalStatus>((resolve) => {
      let timer: ReturnType<typeof setTimeout>;
      let request: ReturnType<typeof requestBlob> | undefined;
      let persisted = Date.now();
      const saveSignal = new AbortController();

      const owns = () =>
        active.get(record.id) === stop &&
        read(record.id)?.attempt === record.attempt;

      function finish(status: TerminalStatus, error?: DownloadRecord["error"]) {
        if (active.get(record.id) !== stop) return;
        clearTimeout(timer);
        const owned = owns();
        active.delete(record.id);
        try {
          if (owned) {
            const result = { ...record, status, error };
            write(result);
            progress?.(result);
          }
        } finally {
          resolve(owned ? status : "interrupted");
        }
      }

      function stop(status: TerminalStatus, error?: DownloadRecord["error"]) {
        try {
          finish(status, error);
        } finally {
          request?.abort();
          saveSignal.abort();
        }
      }

      function resetTimer() {
        clearTimeout(timer);
        timer = setTimeout(() => stop("failed", "timeout"), timeout);
      }

      active.set(record.id, stop);
      try {
        write(record);
        progress?.({ ...record });
        resetTimer();
        request = requestBlob(
          record.url,
          options.buildRequestOptions?.(record) ?? {},
          (loaded, total) => {
            if (loaded <= record.loaded || !owns()) return;
            const now = Date.now();
            record.loaded = loaded;
            record.total = total;
            record.expiresAt = now + timeout + 5_000;
            resetTimer();
            if (now - persisted >= 250) {
              persisted = now;
              write(record);
            }
            progress?.({ ...record });
          }
        );

        void request.promise
          .then(async (blob) => {
            if (!owns()) return;
            if (!(blob instanceof Blob) || !blob.type.startsWith("image/")) {
              finish("failed", "request");
              return;
            }
            clearTimeout(timer);
            await saveOriginal(blob, record, saveSignal.signal);
            record.loaded = record.total = blob.size;
            finish("completed");
          })
          .catch(() => finish("failed", "request"));
      } catch {
        finish("failed", "request");
      }
    });
  }

  async function forget(snapshot: DownloadRecord[]) {
    const removed = await Promise.all(
      snapshot.map((record) =>
        navigator.locks.request(
          recordKey(record.id),
          { ifAvailable: true },
          (lock) => {
            if (!lock) return false;
            const stored = read(record.id);
            if (
              !stored ||
              stored.attempt !== record.attempt ||
              withStatus(stored).status !== record.status
            )
              return false;
            GM_deleteValue(recordKey(record.id));
            return true;
          }
        )
      )
    );
    if (removed.includes(true)) {
      GM_setValue(changed, crypto.randomUUID());
      update();
    }
  }

  async function start(
    id: string,
    input?: DownloadInput,
    progress?: (record: DownloadRecord) => void
  ) {
    const result = await navigator.locks.request(
      recordKey(id),
      { ifAvailable: true },
      (lock) => {
        if (!lock) return;
        const stored = read(id);
        const previous = stored && withStatus(stored);
        if (
          previous?.status === "downloading" ||
          (!input && (!previous || !isRetryable(previous)))
        )
          return;
        const photo = input ?? previous!;
        const now = Date.now();
        return transfer(
          {
            ...photo,
            id,
            status: "downloading",
            attempt: crypto.randomUUID(),
            createdAt: now,
            expiresAt: now + timeout + 5_000,
            loaded: 0,
            total: null,
            error: undefined,
          },
          progress
        );
      }
    );
    if (result) {
      const matches =
        result === "completed"
          ? (record: DownloadRecord) => record.status === "completed"
          : isRetryable;
      await forget(records().filter(matches).slice(historyLimit));
    }
    return result;
  }

  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) {
      for (const stop of active.values()) stop("interrupted");
    }
  });
  window.addEventListener("pageshow", update);

  return {
    records,
    start(input: DownloadInput, progress?: (record: DownloadRecord) => void) {
      const id = JSON.stringify([
        input.url,
        input.filename,
        input.directory ?? "",
      ]);
      return start(id, input, progress);
    },
    retry: (id: string) => start(id),
    isLocal: (id: string) => active.has(id),
    cancel: (id: string) => active.get(id)?.("cancelled"),
    remove(group: "completed" | "retryable", id?: string) {
      return forget(
        records().filter(
          (record) =>
            (!id || record.id === id) &&
            (group === "completed"
              ? record.status === "completed"
              : isRetryable(record))
        )
      );
    },
    resolveRecordLink: options.resolveRecordLink,
    subscribe(listener: (records: DownloadRecord[]) => void) {
      listeners.add(listener);
      update();
      return () => {
        listeners.delete(listener);
        if (!listeners.size) clearTimeout(expiry);
      };
    },
  };
}

export type DownloadManager = ReturnType<typeof createDownloadManager>;
