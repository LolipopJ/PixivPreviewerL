import type { RequestPolicy } from "@previewer/core/infra/request";
import { requestBlob } from "@previewer/core/infra/request";

export interface DownloadInput {
  url: string;
  filename: string;
  directory?: string;
  recordLink?: string;
  /**
   * 在下载开始和保存前调用，用于补上实现方当时还无法确定的目录。
   * 返回 `undefined` 时沿用 `directory` 或默认下载目录。
   */
  resolveDirectory?: () => string | undefined;
}

export type DownloadStatus =
  "downloading" | "completed" | "failed" | "interrupted" | "cancelled";
type TerminalStatus = Exclude<DownloadStatus, "downloading">;

export interface DownloadRecord extends Omit<
  DownloadInput,
  "resolveDirectory"
> {
  id: string;
  attempt: string;
  status: DownloadStatus;
  createdAt: number;
  completedAt?: number;
  expiresAt: number | null;
  loaded: number;
  total: number | null;
  error?: "timeout" | "request";
}

type DynamicNumber = number | (() => number);

interface Options {
  namespace: string;
  buildRequestOptions?: (record: DownloadRecord) => RequestPolicy;
  resolveRecordLink?: (record: DownloadRecord) => string | undefined;
  stallTimeoutMs?: DynamicNumber;
  progressPersistMs?: DynamicNumber;
  completedLimit?: DynamicNumber;
  retryableLimit?: DynamicNumber;
  onDirectoryFallback?: (directory: string) => void;
}

function readNumber(value: DynamicNumber | undefined, fallback: number) {
  const resolved = typeof value === "function" ? value() : value;
  return typeof resolved === "number" && Number.isFinite(resolved)
    ? resolved
    : fallback;
}

const downloadConcurrency = 5;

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
  signal: AbortSignal,
  onDirectoryFallback?: (directory: string) => void
) {
  if (record.directory) {
    const canSaveToDirectory =
      typeof GM_download === "function" &&
      globalThis.GM_info?.downloadMode !== "native" &&
      globalThis.GM_info?.downloadMode !== "disabled";
    if (canSaveToDirectory) {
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
    onDirectoryFallback?.(record.directory);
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
  const getStallTimeoutMs = () =>
    Math.max(1, readNumber(options.stallTimeoutMs, 30_000));
  const getProgressPersistMs = () =>
    Math.max(0, readNumber(options.progressPersistMs, 250));
  const getCompletedLimit = () =>
    Math.max(0, Math.floor(readNumber(options.completedLimit, 200)));
  const getRetryableLimit = () =>
    Math.max(0, Math.floor(readNumber(options.retryableLimit, 200)));
  const active = new Map<
    string,
    (status: TerminalStatus, error?: DownloadRecord["error"]) => void
  >();
  const listeners = new Set<(records: DownloadRecord[]) => void>();
  let expiry: ReturnType<typeof setTimeout> | undefined;
  let updateId = 0;
  let running = 0;
  const waiting: ((release: () => void) => void)[] = [];
  const pending = new Set<string>();

  function acquireSlot() {
    if (running < downloadConcurrency) {
      running += 1;
      return releaseSlot;
    }
    return new Promise<() => void>((resolve) => waiting.push(resolve));
  }

  function releaseSlot() {
    const next = waiting.shift();
    if (next) next(releaseSlot);
    else running -= 1;
  }

  const recordKey = (id: string) => prefix + id;
  const read = (id: string) => {
    const key = recordKey(id);
    return GM_getValues<Record<string, DownloadRecord | undefined>>([key])[key];
  };
  const withStatus = (
    record: DownloadRecord,
    locked = false
  ): DownloadRecord =>
    record.status === "downloading" &&
    (record.expiresAt === null ? !locked : Date.now() >= record.expiresAt)
      ? { ...record, status: "interrupted" }
      : record;

  async function records() {
    const keys = GM_listValues().filter((key) => key.startsWith(prefix));
    if (!keys.length) return [];
    const snapshot = Object.values(
      GM_getValues<Record<string, DownloadRecord | undefined>>(keys)
    ).filter((record) => record !== undefined);
    const hasWrites = snapshot.some(
      (record) => record.status === "downloading" && record.expiresAt === null
    );
    const held = hasWrites
      ? new Set((await navigator.locks.query()).held?.map(({ name }) => name))
      : undefined;
    return snapshot
      .map((record) => withStatus(record, held?.has(recordKey(record.id))))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  async function update() {
    const id = ++updateId;
    clearTimeout(expiry);
    if (!listeners.size) return;
    const snapshot = await records();
    if (id !== updateId || !listeners.size) return;
    const nextLockCheck = Date.now() + 1_000;
    const next = snapshot.reduce(
      (min, record) =>
        record.status === "downloading"
          ? Math.min(min, record.expiresAt ?? nextLockCheck)
          : min,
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
    void update();
  }

  GM_addValueChangeListener(changed, (_key, _old, _new, remote) => {
    if (remote) void update();
  });

  async function transfer(
    record: DownloadRecord,
    resolveDirectory: DownloadInput["resolveDirectory"],
    progress?: (record: DownloadRecord) => void
  ) {
    const slot = acquireSlot();
    const release = typeof slot === "function" ? slot : await slot;
    try {
      return await runTransfer(record, resolveDirectory, progress);
    } finally {
      pending.delete(record.id);
      release();
    }
  }

  function runTransfer(
    record: DownloadRecord,
    resolveDirectory: DownloadInput["resolveDirectory"],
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
            const result: DownloadRecord = {
              ...record,
              status,
              error,
              completedAt:
                status === "completed" ? Date.now() : record.completedAt,
            };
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
        timer = setTimeout(
          () => stop("failed", "timeout"),
          getStallTimeoutMs()
        );
      }

      active.set(record.id, stop);
      try {
        write(record);
        progress?.({ ...record });
        void trimHistory();
        resetTimer();
        request = requestBlob(
          record.url,
          options.buildRequestOptions?.(record) ?? {},
          (loaded, total) => {
            if (loaded <= record.loaded || !owns()) return;
            const now = Date.now();
            record.loaded = loaded;
            record.total = total;
            record.expiresAt = now + getStallTimeoutMs() + 5_000;
            resetTimer();
            if (now - persisted >= getProgressPersistMs()) {
              persisted = now;
              write(record);
            }
            progress?.({ ...record });
          }
        );

        void request.promise
          .then(async (blob) => {
            if (!owns()) return;
            if (
              !(blob instanceof Blob) ||
              (blob.type &&
                !blob.type.startsWith("image/") &&
                blob.type !== "application/octet-stream")
            ) {
              finish("failed", "request");
              return;
            }
            clearTimeout(timer);
            record.loaded = record.total = blob.size;
            const directory = record.directory ?? resolveDirectory?.();
            if (directory) {
              record.directory = directory;
              // The record's lock stays held while Tampermonkey writes to disk.
              record.expiresAt = null;
              write(record);
            }
            await saveOriginal(
              blob,
              record,
              saveSignal.signal,
              options.onDirectoryFallback
            );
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
            GM_deleteValues([recordKey(record.id)]);
            return true;
          }
        )
      )
    );
    if (removed.includes(true)) {
      GM_setValues({ [changed]: crypto.randomUUID() });
      void update();
    }
  }

  async function trimHistory() {
    const snapshot = await records();
    const excess = [
      ...snapshot
        .filter((record) => !pending.has(record.id))
        .filter((record) => record.status === "completed")
        .slice(getCompletedLimit()),
      ...snapshot
        .filter((record) => !pending.has(record.id))
        .filter(isRetryable)
        .slice(getRetryableLimit()),
    ];
    if (excess.length) await forget(excess);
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
        const resolveDirectory = input?.resolveDirectory;
        const now = Date.now();
        pending.add(id);
        const pendingTransfer = transfer(
          {
            url: photo.url,
            filename: photo.filename,
            recordLink: photo.recordLink,
            directory: photo.directory ?? resolveDirectory?.(),
            id,
            status: "downloading",
            attempt: crypto.randomUUID(),
            createdAt: now,
            completedAt: undefined,
            expiresAt: now + getStallTimeoutMs() + 5_000,
            loaded: 0,
            total: null,
            error: undefined,
          },
          resolveDirectory,
          progress
        );
        return pendingTransfer;
      }
    );
    if (result) {
      await trimHistory();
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
    async remove(group: "completed" | "retryable", id?: string) {
      return forget(
        (await records()).filter(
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
      void update();
      return () => {
        listeners.delete(listener);
        if (!listeners.size) clearTimeout(expiry);
      };
    },
  };
}

export type DownloadManager = ReturnType<typeof createDownloadManager>;
