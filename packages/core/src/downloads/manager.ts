import type { RequestPolicy } from "@previewer/core/infra/request";
import { requestBlob } from "@previewer/core/infra/request";

import type {
  DownloadInput,
  DownloadRecord,
  DownloadSource,
  DownloadStatus,
} from "#downloads-store";
import {
  canRetry,
  createDownloadStore,
  isFinished,
  isRetryable,
  resolveRecordStatus,
} from "#downloads-store";
import {
  isMediaBlob,
  saveDownloadBlob,
  TampermonkeyDownloadError,
} from "#downloads-transport";

export type { DownloadInput, DownloadRecord, DownloadSource, DownloadStatus };
export { canRetry, isRetryable };

type TerminalStatus = Exclude<DownloadStatus, "downloading">;

export interface GeneratedDownloadInput {
  filename: string;
  /** 生成文件无法从下载地址推导缩略图时为列表提供的封面帧地址。 */
  thumbnail?: string;
  directory?: string;
  recordLink?: string;
  resolveDirectory?: () => string | undefined;
  /** 生成待保存的文件。界面百分比与用于判断传输停滞的累计字节数分别上报。 */
  createBlob: (
    onProgress: (percent: number) => void,
    signal: AbortSignal,
    onBytes: (loaded: number) => void
  ) => Promise<Blob>;
}

type DynamicNumber = number | (() => number);

interface Options {
  namespace: string;
  generators?: Record<
    string,
    (input: {
      url: string;
      onProgress: (percent: number) => void;
      onBytes: (loaded: number) => void;
      signal: AbortSignal;
    }) => Promise<Blob>
  >;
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
  let running = 0;
  const waiting: { grant: (release: () => void) => void }[] = [];
  const pending = new Set<string>();

  const store = createDownloadStore({
    namespace: options.namespace,
    isLocalPending: (id) => pending.has(id),
  });

  const trimHistory = () =>
    store.trimHistory(getCompletedLimit(), getRetryableLimit());

  function releaseSlot() {
    const next = waiting.shift();
    if (next) next.grant(releaseSlot);
    else running -= 1;
  }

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
          const owned = store.read(record.id)?.attempt === record.attempt;
          if (owned) {
            const result: DownloadRecord = { ...record, status, error };
            store.write(result);
            progress?.(result);
          }
          queuedResult = owned ? status : "interrupted";
          resolveWait();
        };

        active.set(record.id, stopQueued);
        // 排队中的任务也先登记，此时仍持有该任务的锁，其他标签页不会接管。
        store.write(record);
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
        store.read(record.id)?.attempt === record.attempt;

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
            store.write(result);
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
          store.write(record);
          progress?.({ ...record });
          return;
        }
        if (update.loaded !== undefined) {
          if (update.loaded <= record.loaded) return;
          record.loaded = update.loaded;
          // 生成任务按百分比刷新界面，源文件字节变化只用于判断传输是否停滞。
          if (record.generated) {
            resetTimer();
            return;
          }
          record.total =
            typeof update.total === "number" &&
            Number.isFinite(update.total) &&
            update.total > 0
              ? update.total
              : null;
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
          store.write(record);
        }
        progress?.({ ...record });
      }

      active.set(record.id, stop);
      try {
        store.write(record);
        progress?.({ ...record });
        void trimHistory();
        resetTimer();
        void load(report, loadSignal.signal)
          .then(async (blob) => {
            if (!owns()) return;
            if (!isMediaBlob(blob)) {
              finish("failed", "request");
              return;
            }
            clearTimeout(timer);
            record.loaded = record.total = blob.size;
            record.progress = 100;
            const directory = record.directory ?? resolveDirectory?.();
            if (directory) {
              record.directory = directory;
              store.write(record);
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

  /** 依次尝试原始地址，成功后改用实际成功的地址与文件名。 */
  async function loadOriginal(
    record: DownloadRecord,
    report: (update: TransferUpdate) => void,
    signal: AbortSignal
  ) {
    const sources = [{ url: record.url, filename: record.filename }];
    for (const alternate of record.alternates ?? []) {
      if (!sources.some(({ url }) => url === alternate.url))
        sources.push(alternate);
    }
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
        if (!isMediaBlob(blob)) {
          if (index === sources.length - 1)
            throw new Error("Download source did not return an image");
          continue;
        }
        record.url = source.url;
        record.filename = source.filename;
        if (record.alternates) {
          record.alternates = sources.filter(({ url }) => url !== source.url);
        }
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
    const result = await store.withRecordLock(id, (stored) => {
      const previous = stored && resolveRecordStatus(stored);
      if (
        previous?.status === "downloading" ||
        (!input && (!previous || !canRetry(previous)))
      )
        return;
      const photo = input ?? previous!;
      const generate = photo.generator
        ? options.generators?.[photo.generator]
        : undefined;
      if (photo.generator && !generate) return;
      const resolveDirectory = input?.resolveDirectory;
      const now = Date.now();
      pending.add(id);
      const record: DownloadRecord = {
        url: photo.url,
        ...(generate && {
          generator: photo.generator,
          generated: true,
          progress: 0,
        }),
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
        generate
          ? generate({
              url: record.url,
              signal,
              onProgress: (progress) => report({ progress }),
              onBytes: (loaded) => report({ loaded }),
            })
          : loadOriginal(record, report, signal)
      );
    });
    if (result) {
      await trimHistory();
    }
    return result;
  }

  async function startGenerated(
    input: GeneratedDownloadInput,
    onProgress?: (percent: number) => void,
    onRecord?: (record: DownloadRecord) => void
  ) {
    const id = JSON.stringify(["generated", input.filename]);
    const result = await store.withRecordLock(id, (stored) => {
      if (stored && resolveRecordStatus(stored).status === "downloading")
        return;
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
        onRecord,
        (report, signal) =>
          input.createBlob(
            (percent) => {
              report({ progress: percent });
              onProgress?.(percent);
            },
            signal,
            (loaded) => report({ loaded })
          )
      );
    });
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
  window.addEventListener("pageshow", store.refresh);

  return {
    records: store.records,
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
      onProgress?: (percent: number) => void,
      onRecord?: (record: DownloadRecord) => void
    ) {
      return startGenerated(input, onProgress, onRecord);
    },
    retry: (id: string) => start(id),
    isLocal: (id: string) => active.has(id),
    cancel: (id: string) => active.get(id)?.("cancelled"),
    async remove(group: "completed" | "retryable", id?: string) {
      return store.forget(
        (await store.records()).filter(
          (record) =>
            (!id || record.id === id) &&
            (group === "completed"
              ? isFinished(record.status)
              : isRetryable(record))
        )
      );
    },
    async removeRecord(id: string) {
      return store.forget(
        (await store.records()).filter((record) => record.id === id)
      );
    },
    resolveRecordLink: options.resolveRecordLink,
    subscribe: store.subscribe,
  };
}

export type DownloadManager = ReturnType<typeof createDownloadManager>;
