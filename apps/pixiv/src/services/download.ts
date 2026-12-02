import { iLog } from "../utils/logger";
import { getSettings, subscribeSettings } from "../utils/setting";
import request from "./request";

export type DownloadRecord = {
  id: string;
  url: string;
  filename: string;
  /** 下载保存的子目录（相对于浏览器默认下载目录） */
  directory?: string;
  status: "downloading" | "completed" | "interrupted" | "failed";
  loaded: number;
  total: number;
  createdAt: number;
  /** 下载完成时间 */
  completedAt?: number;
  error?: string;
  /** 执行下载的标签页标识，仅下载中有效 */
  owner?: string;
  /** 下载状态的最后更新时间，用于判断执行下载的标签页是否仍存活 */
  updatedAt?: number;
};

const STORAGE_KEY = "pp-downloads";
/** 当前标签页的标识 */
const TAB_ID = crypto.randomUUID();

const listeners = new Set<() => void>();
const attempts = new Map<string, symbol>();
const requests = new Map<string, { abort: () => void }>();
/** 被用户主动中止的尝试 */
const abortedAttempts = new Set<symbol>();
/** 配置收紧失联超时前已观察到的远端活动心跳，在新心跳到来前沿用原失联边界 */
const legacyTimeoutOverrides = new Map<
  string,
  { observedUpdatedAt: number; timeoutMs: number }
>();
let downloads: DownloadRecord[] | undefined;
let heartbeat: ReturnType<typeof setInterval> | undefined;

const MAX_REMOVED_IDS = 1000;

const getEffectiveOwnerTimeoutMs = (
  record: Pick<DownloadRecord, "id" | "status" | "updatedAt">,
  defaultTimeoutMs: number
) => {
  if (record.status !== "downloading") {
    legacyTimeoutOverrides.delete(record.id);
    return defaultTimeoutMs;
  }
  const override = legacyTimeoutOverrides.get(record.id);
  if (!override) return defaultTimeoutMs;
  if (record.updatedAt === override.observedUpdatedAt) {
    return override.timeoutMs;
  }
  legacyTimeoutOverrides.delete(record.id);
  return defaultTimeoutMs;
};

/** 生成严格递增的时间戳，避免同毫秒状态变更在合并时被旧快照覆盖 */
const nextTimestamp = (prev?: number) => Math.max(Date.now(), (prev ?? 0) + 1);

/** 清除记录上的下载归属信息 */
const releaseOwnership = (record: DownloadRecord) => {
  delete record.owner;
  record.updatedAt = nextTimestamp(record.updatedAt);
};

/** 校验并规范化存储中的下载记录 */
const parseStoredDownloads = (saved: unknown): DownloadRecord[] => {
  if (!Array.isArray(saved)) return [];
  const now = Date.now();
  const defaultTimeoutMs = getSettings().downloadOwnerTimeoutMs;
  return saved
    .filter(
      (item): item is DownloadRecord =>
        item &&
        typeof item.id === "string" &&
        typeof item.url === "string" &&
        /^https?:\/\//.test(item.url) &&
        typeof item.filename === "string" &&
        ["downloading", "completed", "interrupted", "failed"].includes(
          item.status
        ) &&
        Number.isFinite(item.loaded) &&
        Number.isFinite(item.total) &&
        Number.isFinite(item.createdAt) &&
        (item.completedAt === undefined || Number.isFinite(item.completedAt))
    )
    .map((item) => {
      const record: DownloadRecord = {
        id: item.id,
        url: item.url,
        filename: item.filename,
        status: item.status,
        loaded: item.loaded,
        total: item.total,
        createdAt: item.createdAt,
      };
      if (typeof item.directory === "string" && item.directory) {
        record.directory = item.directory;
      }
      if (Number.isFinite(item.completedAt)) {
        record.completedAt = item.completedAt;
      }
      if (typeof item.error === "string") record.error = item.error;
      if (typeof item.owner === "string") record.owner = item.owner;
      if (Number.isFinite(item.updatedAt)) record.updatedAt = item.updatedAt;
      if (record.status === "downloading") {
        const effectiveTimeoutMs = getEffectiveOwnerTimeoutMs(
          record,
          defaultTimeoutMs
        );
        if (
          !record.owner ||
          record.updatedAt === undefined ||
          now - record.updatedAt > effectiveTimeoutMs
        ) {
          // 执行下载的标签页已关闭，保留记录以便重试；时间戳保持早于当前时刻，避免覆盖刚完成的本地状态
          record.status = "interrupted";
          delete record.owner;
          record.updatedAt =
            record.updatedAt === undefined
              ? 0
              : Math.min(now - 1, record.updatedAt + effectiveTimeoutMs);
          legacyTimeoutOverrides.delete(record.id);
        }
      } else {
        legacyTimeoutOverrides.delete(record.id);
      }
      return record;
    });
};

/** 读取存储中由各标签页共享的下载记录 */
const readStoredDownloads = (): DownloadRecord[] =>
  parseStoredDownloads(GM_getValue(STORAGE_KEY, []));

/** 本标签页已删除或淘汰的记录，避免合并存储快照时被其他标签页旧数据带回 */
const removedIds = new Set<string>();

const markRemoved = (id: string) => {
  removedIds.delete(id);
  removedIds.add(id);
  if (removedIds.size > MAX_REMOVED_IDS) {
    const oldest = removedIds.values().next().value;
    if (oldest !== undefined) removedIds.delete(oldest);
  }
};

/**
 * 合并存储快照与本地记录：按更新时间取较新状态，本标签页进行中的下载始终以本地对象为准。
 */
const applyStored = (stored: DownloadRecord[]) => {
  const remote = stored.filter((record) => !removedIds.has(record.id));
  if (!downloads) {
    downloads = remote.sort((a, b) => b.createdAt - a.createdAt);
    return;
  }
  const remoteById = new Map(remote.map((record) => [record.id, record]));
  const result: DownloadRecord[] = [];
  for (const record of downloads) {
    if (attempts.has(record.id)) {
      result.push(record);
      continue;
    }
    const remoteRecord = remoteById.get(record.id);
    if (!remoteRecord) continue;
    result.push(
      (remoteRecord.updatedAt ?? 0) > (record.updatedAt ?? 0)
        ? remoteRecord
        : record
    );
  }
  const known = new Set(result.map((record) => record.id));
  for (const record of remote) {
    if (!known.has(record.id)) result.push(record);
  }
  downloads = result.sort((a, b) => b.createdAt - a.createdAt);
};

const syncFromStorage = () => {
  applyStored(readStoredDownloads());
};

/** 记录数超出上限时，移除最早的已完成记录和最早的待重试记录 */
const trimDownloads = () => {
  if (!downloads) return;
  const { completedDownloadsMaxEntries, retryableDownloadsMaxEntries } =
    getSettings();
  // 按创建时间倒序排列，保证被移除的是最早的记录
  downloads = [...downloads].sort((a, b) => b.createdAt - a.createdAt);
  const counts = { completed: 0, retryable: 0 };
  const kept = downloads.filter((record) => {
    const type =
      record.status === "completed"
        ? "completed"
        : record.status === "failed" || record.status === "interrupted"
          ? "retryable"
          : undefined;
    if (!type) return true;
    const limit =
      type === "completed"
        ? completedDownloadsMaxEntries
        : retryableDownloadsMaxEntries;
    if (counts[type] < limit) {
      counts[type] += 1;
      return true;
    }
    markRemoved(record.id);
    return false;
  });
  if (kept.length === downloads.length) return;
  downloads = kept;
};

const notify = () => {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      iLog.e("更新下载列表失败：", error);
    }
  });
};

const publish = (persist = true) => {
  if (persist) {
    // 刷新本标签页负责的下载的存活时间，作为心跳之外的保底刷新
    const now = Date.now();
    for (const record of downloads ?? []) {
      if (record.status === "downloading" && attempts.has(record.id)) {
        record.owner = TAB_ID;
        record.updatedAt = Math.max(now, record.updatedAt ?? 0);
      }
    }
    // 写入前始终合并存储中的最新状态，避免并发或唤醒的标签页用旧快照覆盖其他标签页的改动
    if (downloads) applyStored(readStoredDownloads());
    trimDownloads();
    try {
      // 写入深拷贝，避免后续原地修改对象影响存储缓存与变更检测
      GM_setValue(STORAGE_KEY, structuredClone(downloads ?? []));
    } catch (error) {
      iLog.e("保存下载记录失败：", error);
    }
  }
  notify();
  ensureHeartbeat();
};

/** 刷新本标签页下载的存活时间，并将已关闭标签页遗留的下载标记为中断 */
const tick = () => {
  const now = Date.now();
  const defaultTimeoutMs = getSettings().downloadOwnerTimeoutMs;
  let changed = false;
  for (const record of downloads ?? []) {
    if (record.status !== "downloading") {
      legacyTimeoutOverrides.delete(record.id);
      continue;
    }
    if (attempts.has(record.id)) {
      record.updatedAt = now;
      legacyTimeoutOverrides.delete(record.id);
      changed = true;
      continue;
    }
    const effectiveTimeoutMs = getEffectiveOwnerTimeoutMs(
      record,
      defaultTimeoutMs
    );
    if (now - (record.updatedAt ?? 0) <= effectiveTimeoutMs) continue;
    iLog.w(`下载所在标签页已关闭，标记为中断：${record.filename}`);
    record.status = "interrupted";
    releaseOwnership(record);
    legacyTimeoutOverrides.delete(record.id);
    changed = true;
  }
  if (changed) publish();
  if (!downloads?.some((record) => record.status === "downloading")) {
    if (heartbeat !== undefined) clearInterval(heartbeat);
    heartbeat = undefined;
  }
};

const ensureHeartbeat = () => {
  if (heartbeat !== undefined) return;
  if (!downloads?.some((record) => record.status === "downloading")) return;
  heartbeat = setInterval(tick, getSettings().downloadHeartbeatMs);
};

subscribeSettings((next, prev) => {
  if (next.downloadOwnerTimeoutMs < prev.downloadOwnerTimeoutMs) {
    const knownRecords =
      downloads ??
      ((): DownloadRecord[] => {
        const stored: unknown = GM_getValue(STORAGE_KEY, []);
        return Array.isArray(stored) ? (stored as DownloadRecord[]) : [];
      })();
    for (const record of knownRecords) {
      if (
        !record ||
        record.status !== "downloading" ||
        attempts.has(record.id) ||
        typeof record.updatedAt !== "number"
      ) {
        continue;
      }
      const effectiveTimeout = getEffectiveOwnerTimeoutMs(
        record,
        prev.downloadOwnerTimeoutMs
      );
      if (next.downloadOwnerTimeoutMs < effectiveTimeout) {
        legacyTimeoutOverrides.set(record.id, {
          observedUpdatedAt: record.updatedAt,
          timeoutMs: effectiveTimeout,
        });
      }
    }
  }

  if (
    (next.downloadHeartbeatMs !== prev.downloadHeartbeatMs ||
      next.downloadOwnerTimeoutMs !== prev.downloadOwnerTimeoutMs) &&
    attempts.size > 0 &&
    downloads
  ) {
    publish(true);
  }

  if (next.downloadHeartbeatMs !== prev.downloadHeartbeatMs) {
    if (heartbeat !== undefined) {
      clearInterval(heartbeat);
      heartbeat = undefined;
    }
    ensureHeartbeat();
  }
});

GM_addValueChangeListener(STORAGE_KEY, (_key, _oldValue, newValue, remote) => {
  if (!remote) return;
  const remoteRecords = parseStoredDownloads(newValue);
  const resurrected = remoteRecords.some((record) => removedIds.has(record.id));
  applyStored(remoteRecords);
  // 若其他标签页的并发写入带回了本标签页已删除的记录，重新落盘以清理存储中的残留
  publish(resurrected);
});

export const getDownloads = (): readonly DownloadRecord[] => {
  if (!downloads) {
    downloads = readStoredDownloads();
    trimDownloads();
    ensureHeartbeat();
  }
  return downloads.map((item) => ({ ...item }));
};

export const subscribeDownloads = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** 下载是否正在当前标签页执行 */
export const isDownloadingInThisTab = (id: string) => attempts.has(id);

type DownloadOptions = Omit<
  Tampermonkey.Request,
  "url" | "method" | "responseType"
>;

let hasWarnedDirectoryFallback = false;

/** 使用 `<a download>` 保存文件，子目录会被浏览器替换为下划线，仅用于无目录场景 */
const saveWithAnchor = (blob: Blob, filename: string) => {
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  try {
    anchor.href = blobUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(blobUrl);
  }
};

/**
 * 保存下载的文件。存在子目录时借助 `GM_download` 保存到子目录，
 * 该能力依赖 Tampermonkey 的「浏览器 API」下载模式，不可用时回退到默认下载目录。
 */
const saveBlob = (blob: Blob, record: DownloadRecord) => {
  const { directory, filename } = record;
  const saveToDefaultDirectory = () => {
    if (directory && !hasWarnedDirectoryFallback) {
      hasWarnedDirectoryFallback = true;
      iLog.w(
        `无法保存到子目录 ${directory}，已改为默认下载目录。如需按子目录保存，请在 Tampermonkey 设置中将「下载模式」设为「浏览器 API」。`
      );
    }
    saveWithAnchor(blob, filename);
  };
  // 仅 Tampermonkey 的「浏览器 API」下载模式支持子目录，其他模式直接回退
  const canSaveToDirectory =
    globalThis.GM_info?.downloadMode !== "native" &&
    globalThis.GM_info?.downloadMode !== "disabled" &&
    typeof GM_download === "function";

  if (!directory || !canSaveToDirectory) {
    saveToDefaultDirectory();
    return;
  }

  try {
    GM_download({
      url: blob,
      name: `${directory}/${filename}`,
      onerror: saveToDefaultDirectory,
    });
  } catch {
    saveToDefaultDirectory();
  }
};

const startDownload = (
  record: DownloadRecord,
  options: DownloadOptions = {}
) => {
  const { onload, onerror, onprogress, ontimeout, onabort, ...restOptions } =
    options;
  record.status = "downloading";
  record.loaded = 0;
  record.total = 0;
  record.owner = TAB_ID;
  record.updatedAt = nextTimestamp(record.updatedAt);
  delete record.completedAt;
  delete record.error;
  const attempt = Symbol();
  attempts.set(record.id, attempt);
  const isActive = () =>
    record.status === "downloading" && attempts.get(record.id) === attempt;
  publish();

  const fail = (message: string) => {
    if (!isActive()) return;
    record.status = "failed";
    attempts.delete(record.id);
    releaseOwnership(record);
    record.error = message;
    publish();
    iLog.e(`Download ${record.filename} from ${record.url} failed: ${message}`);
  };
  let lastProgressSave = 0;
  try {
    const pending = request({
      ...restOptions,
      url: record.url,
      method: "GET",
      responseType: "blob",
      onprogress: function (this, response) {
        if (!isActive()) return;
        record.loaded = Math.max(0, response.loaded || 0);
        record.total = response.lengthComputable
          ? Math.max(0, response.total || 0)
          : 0;
        const now = Date.now();
        const persist =
          now - lastProgressSave >= getSettings().downloadProgressPersistMs;
        if (persist) lastProgressSave = now;
        publish(persist);
        onprogress?.call(this, response);
      },
      onload: function (this, response) {
        if (!isActive()) return;
        if (response.status < 200 || response.status >= 300) {
          const message = `HTTP ${response.status}`;
          fail(message);
          const errorResponse = { ...response, error: message };
          onerror?.call(errorResponse, errorResponse);
          return;
        }

        try {
          const blob =
            response.response instanceof Blob
              ? response.response
              : new Blob([response.response]);
          saveBlob(blob, record);
          record.status = "completed";
          attempts.delete(record.id);
          releaseOwnership(record);
          record.loaded = blob.size;
          record.total = blob.size;
          record.completedAt = Date.now();
          publish();
        } catch (error) {
          const message = String(error);
          fail(message);
          const errorResponse = { ...response, error: message };
          onerror?.call(errorResponse, errorResponse);
          return;
        }
        onload?.call(this, response);
      },
      onerror: function (this, response) {
        if (!isActive()) return;
        fail(response.error || "network-error");
        onerror?.call(this, response);
      },
      ontimeout: function (this) {
        if (!isActive()) return;
        fail("timeout");
        ontimeout?.call(this);
      },
      onabort: function (this) {
        if (abortedAttempts.delete(attempt)) {
          // 用户主动中止：记录已标记为中断，仍需通知调用方重置界面
          onabort?.call(this);
          return;
        }
        if (!isActive()) return;
        fail("canceled");
        onabort?.call(this);
      },
    });
    requests.set(record.id, pending);
    // GM.xmlHttpRequest 在触发错误回调后也可能拒绝 Promise。
    void Promise.resolve(pending)
      .catch((error: unknown) => fail(String(error)))
      .finally(() => {
        abortedAttempts.delete(attempt);
        if (requests.get(record.id) === pending) requests.delete(record.id);
      });
  } catch (error) {
    fail(String(error));
  }
};

/** 中止下载中的作品，被中止的下载视为待重试 */
export const abortDownload = (id: string) => {
  getDownloads();
  const record = downloads!.find((item) => item.id === id);
  if (record?.status !== "downloading") return;
  // 其他标签页执行的下载无法在此中止，只能等待其完成或所在标签页关闭
  if (!attempts.has(id)) return;
  const pending = requests.get(id);
  const attempt = attempts.get(id);
  // 先使当前尝试失效，避免中止产生的回调改写记录状态
  requests.delete(id);
  attempts.delete(id);
  if (attempt) abortedAttempts.add(attempt);
  record.status = "interrupted";
  releaseOwnership(record);
  delete record.error;
  publish();
  try {
    pending?.abort();
  } catch (error) {
    if (attempt) abortedAttempts.delete(attempt);
    iLog.e(`中止下载 ${record.filename} 失败：`, error);
  }
};

export const downloadFile = (
  url: string,
  filename: string,
  options: DownloadOptions = {},
  directory?: string
) => {
  getDownloads();
  syncFromStorage();
  const record: DownloadRecord = {
    id: crypto.randomUUID(),
    url,
    filename,
    status: "downloading",
    loaded: 0,
    total: 0,
    createdAt: Date.now(),
  };
  if (directory) record.directory = directory;
  downloads!.unshift(record);
  startDownload(record, options);
};

export const retryDownload = (id: string) => {
  getDownloads();
  syncFromStorage();
  const record = downloads!.find((item) => item.id === id);
  if (record?.status === "failed" || record?.status === "interrupted") {
    startDownload(record);
  } else {
    publish(false);
  }
};

/** 移除指定的失败或中断下载记录 */
export const removeDownload = (id: string) => {
  getDownloads();
  syncFromStorage();
  const record = downloads!.find((item) => item.id === id);
  if (record?.status !== "failed" && record?.status !== "interrupted") {
    publish(false);
    return;
  }
  markRemoved(id);
  downloads = downloads!.filter((item) => item.id !== id);
  publish();
};

export const clearCompletedDownloads = () => {
  getDownloads();
  syncFromStorage();
  const removed = downloads!.filter((record) => record.status === "completed");
  if (!removed.length) {
    publish(false);
    return;
  }
  for (const record of removed) markRemoved(record.id);
  downloads = downloads!.filter((record) => record.status !== "completed");
  publish();
};

export const ignoreRetryableDownloads = () => {
  getDownloads();
  syncFromStorage();
  const removed = downloads!.filter(
    (record) => record.status === "failed" || record.status === "interrupted"
  );
  if (!removed.length) {
    publish(false);
    return;
  }
  for (const record of removed) markRemoved(record.id);
  downloads = downloads!.filter(
    (record) => record.status !== "failed" && record.status !== "interrupted"
  );
  publish();
};

// 标签页关闭时立即把本页负责的下载标记为中断，其他标签页可据此重试
window.addEventListener("pagehide", (event) => {
  // 进入往返缓存时页面可能恢复，且下载请求仍在进行，不做中断处理
  if (event.persisted) return;
  const local = downloads?.filter(
    (record) => record.status === "downloading" && attempts.has(record.id)
  );
  if (!local?.length) return;
  for (const record of local) {
    record.status = "interrupted";
    releaseOwnership(record);
  }
  attempts.clear();
  publish();
});

// 切回标签页时重新读取共享状态，避免后台节流导致的状态滞后
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  syncFromStorage();
  publish(false);
});

// 从往返缓存恢复的页面中，下载请求已随页面冻结失效，需按中断处理
window.addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  attempts.clear();
  requests.clear();
  syncFromStorage();
  let changed = false;
  for (const record of downloads ?? []) {
    if (record.status === "downloading" && record.owner === TAB_ID) {
      record.status = "interrupted";
      releaseOwnership(record);
      changed = true;
    }
  }
  publish(changed);
});
