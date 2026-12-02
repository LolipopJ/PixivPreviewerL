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
  });
  return manager;
}
