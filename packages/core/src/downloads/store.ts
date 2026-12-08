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

export function isFinished(status: DownloadStatus) {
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

export function resolveRecordStatus(
  record: DownloadRecord,
  locked = false
): DownloadRecord {
  return record.status === "downloading" && !locked
    ? { ...record, status: "interrupted" }
    : record;
}

export interface DownloadStoreOptions {
  namespace: string;
  origin?: string;
  lockPollMs?: number;
  isLocalPending?: (id: string) => boolean;
}

const defaultLockPollMs = 1_000;

export function createDownloadStore(options: DownloadStoreOptions) {
  // Web Locks 按来源隔离，记录与变更通知必须跟着来源分键；否则另一来源的页面
  // 看不到这把锁，会把仍在进行的下载判为中断并再发一次请求覆盖原记录。
  const scope = options.namespace + "." + (options.origin ?? location.origin);
  const prefix = scope + ".download.";
  const changed = scope + ".downloads.changed";
  const lockPollMs = options.lockPollMs ?? defaultLockPollMs;
  const isLocalPending = options.isLocalPending ?? (() => false);

  const listeners = new Set<(records: DownloadRecord[]) => void>();
  let expiry: ReturnType<typeof setTimeout> | undefined;
  let updateId = 0;

  const recordKey = (id: string) => prefix + id;

  const read = (id: string) => {
    const key = recordKey(id);
    return GM_getValues<Record<string, DownloadRecord | undefined>>([key])[key];
  };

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
      .map((record) =>
        resolveRecordStatus(record, held?.has(recordKey(record.id)))
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  async function refresh() {
    const id = ++updateId;
    clearTimeout(expiry);
    if (!listeners.size) return;
    const snapshot = await records();
    if (id !== updateId || !listeners.size) return;
    // 其他标签页的传输只能通过它的锁判断存活，因此正在下载的记录要定期复查。
    if (
      snapshot.some(
        (record) =>
          record.status === "downloading" && !isLocalPending(record.id)
      )
    )
      expiry = setTimeout(refresh, lockPollMs);
    for (const listener of listeners) listener(snapshot);
  }

  function write(record: DownloadRecord) {
    GM_setValues({
      [recordKey(record.id)]: { ...record },
      [changed]: crypto.randomUUID(),
    });
    void refresh();
  }

  function withRecordLock<T>(
    id: string,
    run: (stored: DownloadRecord | undefined) => T | Promise<T>
  ) {
    return navigator.locks.request(
      recordKey(id),
      { ifAvailable: true },
      (lock) => {
        if (!lock) return undefined;
        return run(read(id));
      }
    );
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
              resolveRecordStatus(stored).status !== record.status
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
      void refresh();
    }
  }

  async function trimHistory(completedLimit: number, retryableLimit: number) {
    const snapshot = await records();
    const excess = [
      ...snapshot
        .filter((record) => !isLocalPending(record.id))
        .filter((record) => isFinished(record.status))
        .slice(completedLimit),
      ...snapshot
        .filter((record) => !isLocalPending(record.id))
        .filter(
          (record) =>
            record.status !== "downloading" && !isFinished(record.status)
        )
        .slice(retryableLimit),
    ];
    if (excess.length) await forget(excess);
  }

  GM_addValueChangeListener(changed, (_key, _old, _new, remote) => {
    if (remote) void refresh();
  });

  return {
    recordKey,
    read,
    records,
    refresh,
    write,
    withRecordLock,
    forget,
    trimHistory,
    subscribe(listener: (records: DownloadRecord[]) => void) {
      listeners.add(listener);
      void refresh();
      return () => {
        listeners.delete(listener);
        if (!listeners.size) clearTimeout(expiry);
      };
    },
  };
}
