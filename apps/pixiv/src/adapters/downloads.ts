import {
  createDownloadManager,
  type DownloadRecord,
  mountDownloadPanel,
} from "@previewer/core/downloads";
import type { UiHost } from "@previewer/core/host";

import { iLog } from "../utils/logger";
import { pixivI18n } from "./i18n";
import { getSettings } from "./settings";

export const PIXIV_DOWNLOADS_NAMESPACE = "pixiv-previewer-l";

export function resolvePixivRecordLink(
  record: Pick<DownloadRecord, "filename" | "recordLink" | "url">
) {
  if (record.recordLink) return record.recordLink;
  const match = record.filename.match(/^(\d+)(?:-[0-9a-zA-Z]+)?_p(\d+)/);
  if (match) {
    const page = Number(match[2]) + 1;
    return `https://www.pixiv.net/artworks/${match[1]}#${page}`;
  }
  return record.url;
}

const pixivOriginalPath = /^\/img-original\/(.+)\/(\d+_p\d+)\.[a-z0-9]+$/i;

/** 由原图地址推导列表缩略图与悬浮预览地址。 */
export function pixivRecordImages(
  record: Pick<DownloadRecord, "thumbnail" | "url">
) {
  if (record.thumbnail)
    return { thumbnail: record.thumbnail, preview: record.thumbnail };

  let parsed: URL;
  try {
    parsed = new URL(record.url);
  } catch {
    return;
  }
  if (parsed.hostname !== "i.pximg.net") return;
  const match = pixivOriginalPath.exec(parsed.pathname);
  if (!match) return;
  const base = `${match[1]}/${match[2]}`;
  return {
    thumbnail: `https://i.pximg.net/c/360x360_70/img-master/${base}_square1200.jpg`,
    preview: `https://i.pximg.net/c/540x540_70/img-master/${base}_master1200.jpg`,
  };
}

export function createPixivDownloadManager() {
  return createDownloadManager({
    namespace: PIXIV_DOWNLOADS_NAMESPACE,
    buildRequestOptions: () => ({
      headers: { Referer: "https://www.pixiv.net/" },
    }),
    resolveRecordLink: resolvePixivRecordLink,
    stallTimeoutMs: () => getSettings().downloadStallTimeoutMs,
    progressPersistMs: () => getSettings().downloadProgressPersistMs,
    completedLimit: () => getSettings().completedDownloadsMaxEntries,
    retryableLimit: () => getSettings().retryableDownloadsMaxEntries,
    onDirectoryFallback: (directory) => {
      iLog.w(
        `Unable to save download to directory "${directory}", falling back to default download directory.`
      );
    },
  });
}

let activeManager: ReturnType<typeof createPixivDownloadManager> | undefined;

export function getPixivDownloadManager() {
  activeManager ??= createPixivDownloadManager();
  return activeManager;
}

export function createPixivDownloads(
  host: UiHost,
  options?: { onOpen?: () => void }
) {
  const manager = getPixivDownloadManager();
  mountDownloadPanel(host, manager, pixivI18n, {
    onOpen: options?.onOpen,
    recordImages: pixivRecordImages,
  });
  return manager;
}
