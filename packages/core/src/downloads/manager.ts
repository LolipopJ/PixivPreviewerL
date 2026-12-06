import type { RequestPolicy } from "@previewer/core/infra/request";
import { requestBlob } from "@previewer/core/infra/request";

export interface DownloadSource {
  url: string;
  filename: string;
}

export interface DownloadInput {
  url: string;
  filename: string;
  /** 主地址失败时依次尝试的备用地址；成功后记录实际使用的地址与文件名。 */
  alternates?: DownloadSource[];
  /** 下载列表缩略图；无法从下载地址推导静态封面时由平台提供。 */
  thumbnail?: string;
  directory?: string;
  recordLink?: string;
  /**
   * 在下载开始和保存前调用，用于补上实现方当时还无法确定的目录。
   * 返回 `undefined` 时沿用 `directory` 或默认下载目录。
   */
  resolveDirectory?: () => string | undefined;
}

export type DownloadStatus =
  "downloading" | "completed" | "sent" | "failed" | "interrupted" | "cancelled";
type TerminalStatus = Exclude<DownloadStatus, "downloading">;

export interface GeneratedDownloadInput {
  filename: string;
  /** 生成文件无法从下载地址推导缩略图时为列表提供的封面帧地址。 */
  thumbnail?: string;
  directory?: string;
  recordLink?: string;
  resolveDirectory?: () => string | undefined;
  /** 生成待保存的文件，`onProgress` 接收 0-100 的进度。 */
  createBlob: (
    onProgress: (percent: number) => void,
    signal: AbortSignal
  ) => Promise<Blob>;
}

export interface DownloadRecord extends Omit<
  DownloadInput,
  "resolveDirectory"
> {
  id: string;
  attempt: string;
  status: DownloadStatus;
  createdAt: number;
  completedAt?: number;
  loaded: number;
  total: number | null;
  /** 生成下载的 0-100 进度；普通下载使用 `loaded` / `total`。 */
  progress?: number;
  /** 生成下载无法从历史记录重试。 */
  generated?: boolean;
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
const lockPollMs = 1_000;

interface TransferUpdate {
  reset?: boolean;
  loaded?: number;
  total?: number | null;
  progress?: number;
}

type TransferLoader = (
  report: (update: TransferUpdate) => void,
  signal: AbortSignal
) => Promise<Blob>;

function isFinished(status: DownloadStatus) {
  return status === "completed" || status === "sent";
}

export function isRetryable(record: DownloadRecord) {
  return (
    !record.generated &&
    record.status !== "downloading" &&
    !isFinished(record.status)
  );
}

export function canRetry(record: DownloadRecord) {
  return !record.generated && (isRetryable(record) || record.status === "sent");
}

function isImageBlob(blob: Blob) {
  return (
    blob instanceof Blob &&
    (!blob.type ||
      blob.type.startsWith("image/") ||
      blob.type === "application/octet-stream")
  );
}

const fallbackSaveErrors = new Set([
  "not_enabled",
  "not_whitelisted",
  "not_permitted",
  "not_supported",
]);

class TampermonkeyDownloadError extends Error {
  reason?: string;
  details?: string;

  constructor(reason?: string, details?: string) {
    super(details || reason || "Unable to save");
    this.reason = reason;
    this.details = details;
  }
}

function saveWithTampermonkey(blob: Blob, name: string, signal?: AbortSignal) {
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

function isUserCancelledSave(error: unknown) {
  return (
    error instanceof TampermonkeyDownloadError &&
    typeof error.details === "string" &&
    /cancel/i.test(error.details)
  );
}

function isUnavailableTampermonkeySave(error: unknown) {
  return (
    !(error instanceof TampermonkeyDownloadError) ||
    (error.reason !== undefined && fallbackSaveErrors.has(error.reason))
  );
}

async function saveDownloadBlob({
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

async function saveOriginal(
  blob: Blob,
  record: DownloadRecord,
  signal: AbortSignal,
  onDirectoryFallback?: (directory: string) => void
) {
  return saveDownloadBlob({
    blob,
    filename: record.filename,
    directory: record.directory,
    signal,
    onDirectoryFallback,
  });
}

export function createDownloadManager(options: Options) {
  // Web Locks 按来源隔离，记录与变更通知必须跟着来源分键；否则另一来源的页面
  // 看不到这把锁，会把仍在进行的下载判为中断并再发一次请求覆盖原记录。
  const scope = options.namespace + "." + location.origin;
  const prefix = scope + ".download.";
  const changed = scope + ".downloads.changed";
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
  const waiting: { grant: (release: () => void) => void }[] = [];
  const pending = new Set<string>();

  function releaseSlot() {
    const next = waiting.shift();
    if (next) next.grant(releaseSlot);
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
    record.status === "downloading" && !locked
      ? { ...record, status: "interrupted" }
      : record;

  async function records() {
    const keys = GM_listValues().filter((key) => key.startsWith(prefix));
    if (!keys.length) return [];
    const snapshot = Object.values(
      GM_getValues<Record<string, DownloadRecord | undefined>>(keys)
    ).filter((record) => record !== undefined);
    const held = snapshot.some((record) => record.status === "downloading")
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
    // 其他标签页的传输只能通过它的锁判断存活，因此正在下载的记录要定期复查。
    if (
      snapshot.some(
        (record) => record.status === "downloading" && !pending.has(record.id)
      )
    )
      expiry = setTimeout(update, lockPollMs);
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
    progress: ((record: DownloadRecord) => void) | undefined,
    load: TransferLoader
  ) {
    let release: (() => void) | undefined;
    try {
      if (running < downloadConcurrency) {
        running += 1;
        release = releaseSlot;
      } else {
        let queuedResult: TerminalStatus | undefined;
        let resolveWait!: () => void;
        const wait = new Promise<void>((resolve) => {
          resolveWait = resolve;
        });
        const waiter = {
          grant(nextRelease: () => void) {
            release = nextRelease;
            resolveWait();
          },
        };
        waiting.push(waiter);

        const stopQueued = (
          status: TerminalStatus,
          error?: DownloadRecord["error"]
        ) => {
          if (active.get(record.id) !== stopQueued) return;
          active.delete(record.id);
          const index = waiting.indexOf(waiter);
          if (index >= 0) waiting.splice(index, 1);
          const owned = read(record.id)?.attempt === record.attempt;
          if (owned) {
            const result: DownloadRecord = { ...record, status, error };
            write(result);
            progress?.(result);
          }
          queuedResult = owned ? status : "interrupted";
          resolveWait();
        };

        active.set(record.id, stopQueued);
        // 排队中的任务也先登记，此时仍持有该任务的锁，其他标签页不会接管。
        write(record);
        progress?.({ ...record });
        void trimHistory();
        await wait;
        if (queuedResult !== undefined) return queuedResult;
        if (active.get(record.id) === stopQueued) active.delete(record.id);
      }
      return await runTransfer(record, resolveDirectory, progress, load);
    } finally {
      pending.delete(record.id);
      release?.();
    }
  }

  function runTransfer(
    record: DownloadRecord,
    resolveDirectory: DownloadInput["resolveDirectory"],
    progress: ((record: DownloadRecord) => void) | undefined,
    load: TransferLoader
  ) {
    return new Promise<TerminalStatus>((resolve) => {
      let timer: ReturnType<typeof setTimeout>;
      let persisted = Date.now();
      const loadSignal = new AbortController();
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
              completedAt: isFinished(status) ? Date.now() : record.completedAt,
            };
            if (isFinished(status)) delete result.progress;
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
          loadSignal.abort();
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

      function report(update: TransferUpdate) {
        if (!owns()) return;
        if (update.reset) {
          record.loaded = 0;
          record.total = null;
          resetTimer();
          persisted = Date.now();
          write(record);
          progress?.({ ...record });
          return;
        }
        if (update.loaded !== undefined) {
          if (update.loaded <= record.loaded) return;
          record.loaded = update.loaded;
          record.total = update.total ?? null;
        }
        if (update.progress !== undefined) {
          record.progress = Math.min(
            100,
            Math.max(0, Math.round(update.progress))
          );
        }
        const now = Date.now();
        resetTimer();
        if (now - persisted >= getProgressPersistMs()) {
          persisted = now;
          write(record);
        }
        progress?.({ ...record });
      }

      active.set(record.id, stop);
      try {
        write(record);
        progress?.({ ...record });
        void trimHistory();
        resetTimer();
        void load(report, loadSignal.signal)
          .then(async (blob) => {
            if (!owns()) return;
            if (!isImageBlob(blob)) {
              finish("failed", "request");
              return;
            }
            clearTimeout(timer);
            record.loaded = record.total = blob.size;
            record.progress = 100;
            const directory = record.directory ?? resolveDirectory?.();
            if (directory) {
              record.directory = directory;
              write(record);
            }
            const outcome = await saveOriginal(
              blob,
              record,
              saveSignal.signal,
              options.onDirectoryFallback
            );
            finish(outcome);
          })
          .catch((error) =>
            finish(
              "failed",
              error instanceof TampermonkeyDownloadError &&
                error.reason === "timeout"
                ? "timeout"
                : "request"
            )
          );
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
        .filter((record) => isFinished(record.status))
        .slice(getCompletedLimit()),
      ...snapshot
        .filter((record) => !pending.has(record.id))
        .filter(
          (record) =>
            record.status !== "downloading" && !isFinished(record.status)
        )
        .slice(getRetryableLimit()),
    ];
    if (excess.length) await forget(excess);
  }

  /** 依次尝试原始地址，成功后改用实际成功的地址与文件名。 */
  async function loadOriginal(
    record: DownloadRecord,
    report: (update: TransferUpdate) => void,
    signal: AbortSignal
  ) {
    const sources = [
      { url: record.url, filename: record.filename },
      ...(record.alternates ?? []),
    ];
    for (const [index, source] of sources.entries()) {
      signal.throwIfAborted();
      if (index > 0) report({ reset: true });
      const request = requestBlob(
        source.url,
        options.buildRequestOptions?.(record) ?? {},
        (loaded, total) => report({ loaded, total })
      );
      const abort = () => request.abort();
      signal.addEventListener("abort", abort, { once: true });
      try {
        const blob = await request.promise;
        // 200 也可能返回 HTML 错误页，此时继续尝试下一个候选地址。
        if (!isImageBlob(blob)) {
          if (index === sources.length - 1)
            throw new Error("Download source did not return an image");
          continue;
        }
        record.url = source.url;
        record.filename = source.filename;
        return blob;
      } catch (error) {
        if (index === sources.length - 1) throw error;
      } finally {
        signal.removeEventListener("abort", abort);
      }
    }
    throw new Error("No download sources available");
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
          (!input && (!previous || !canRetry(previous)))
        )
          return;
        const photo = input ?? previous!;
        const resolveDirectory = input?.resolveDirectory;
        const now = Date.now();
        pending.add(id);
        const record: DownloadRecord = {
          url: photo.url,
          filename: photo.filename,
          alternates: photo.alternates,
          thumbnail: photo.thumbnail,
          recordLink: photo.recordLink,
          directory: photo.directory ?? resolveDirectory?.(),
          id,
          status: "downloading",
          attempt: crypto.randomUUID(),
          createdAt: now,
          completedAt: undefined,
          loaded: 0,
          total: null,
          error: undefined,
        };
        return transfer(record, resolveDirectory, progress, (report, signal) =>
          loadOriginal(record, report, signal)
        );
      }
    );
    if (result) {
      await trimHistory();
    }
    return result;
  }

  async function startGenerated(
    input: GeneratedDownloadInput,
    onProgress?: (percent: number) => void
  ) {
    const id = JSON.stringify(["generated", input.filename]);
    const result = await navigator.locks.request(
      recordKey(id),
      { ifAvailable: true },
      (lock) => {
        if (!lock) return;
        const stored = read(id);
        if (stored && withStatus(stored).status === "downloading") return;
        const now = Date.now();
        pending.add(id);
        const record: DownloadRecord = {
          url: input.recordLink ?? "",
          filename: input.filename,
          thumbnail: input.thumbnail,
          recordLink: input.recordLink,
          directory: input.directory ?? input.resolveDirectory?.(),
          id,
          status: "downloading",
          attempt: crypto.randomUUID(),
          createdAt: now,
          completedAt: undefined,
          loaded: 0,
          total: null,
          progress: 0,
          generated: true,
          error: undefined,
        };
        return transfer(
          record,
          input.resolveDirectory,
          undefined,
          (report, signal) =>
            input.createBlob((percent) => {
              report({ progress: percent });
              onProgress?.(percent);
            }, signal)
        );
      }
    );
    if (result) {
      await trimHistory();
    }
    return result;
  }

  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) {
      for (const stop of [...active.values()]) stop("interrupted");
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
    startGenerated(
      input: GeneratedDownloadInput,
      onProgress?: (percent: number) => void
    ) {
      return startGenerated(input, onProgress);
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
              ? isFinished(record.status)
              : isRetryable(record))
        )
      );
    },
    async removeRecord(id: string) {
      return forget((await records()).filter((record) => record.id === id));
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
