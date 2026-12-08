import { onUrlChange } from "@previewer/core/infra/navigation";

import {
  flushLocalTagState,
  getTagFromPath,
  invalidateLocalTagState,
  LOCAL_TAGS_KEY,
  recordLocalTagVisit,
} from "../utils/tags";

let gmTagListenerRegistered = false;
let onRemoteLocalTagsUpdate: (() => void) | null = null;
let visitUrlWatcherRegistered = false;
let lastRecordedVisitTag: string | null = null;

/** 仅按路径变更重置已记录的访问标签，避免在同一标签页重复启停功能时重复计数 */
export const resetLocalTagVisitTrackingOnPath = (pathname: string) => {
  if (getTagFromPath(pathname) !== lastRecordedVisitTag) {
    lastRecordedVisitTag = null;
  }
};

/** 同一路径下仅记录一次本地标签访问计数 */
export const syncLocalTagVisitForPath = (pathname: string): boolean => {
  const tag = getTagFromPath(pathname);
  if (tag && tag !== lastRecordedVisitTag) {
    lastRecordedVisitTag = tag;
    recordLocalTagVisit(tag);
    return true;
  }
  if (!tag) {
    lastRecordedVisitTag = null;
  }
  return false;
};

export const setRemoteLocalTagsUpdateHandler = (
  handler: (() => void) | null
) => {
  onRemoteLocalTagsUpdate = handler;
};

export const ensureLocalTagGmListener = () => {
  if (gmTagListenerRegistered) return;
  gmTagListenerRegistered = true;
  GM_addValueChangeListener(
    LOCAL_TAGS_KEY,
    (_key, _oldValue, _newValue, remote) => {
      if (!remote) return;
      invalidateLocalTagState();
      onRemoteLocalTagsUpdate?.();
    }
  );
};

export const ensureLocalTagVisitUrlWatcher = () => {
  if (visitUrlWatcherRegistered) return;
  visitUrlWatcherRegistered = true;
  onUrlChange(() => resetLocalTagVisitTrackingOnPath(location.pathname));
};

export const bindLocalTagFlushOnPageHide = (): (() => void) => {
  const onPageHide = () => void flushLocalTagState();
  const onVisibilityChange = () => {
    if (document.visibilityState === "hidden") onPageHide();
  };
  window.addEventListener("pagehide", onPageHide);
  document.addEventListener("visibilitychange", onVisibilityChange);
  return () => {
    window.removeEventListener("pagehide", onPageHide);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
};
