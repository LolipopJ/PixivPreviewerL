import debounce from "@previewer/core/infra/debounce";
import { onUrlChange } from "@previewer/core/infra/navigation";

import { getSettings, subscribeSettings } from "../adapters/settings";
import Texts from "../i18n";
import { getTagTranslation } from "../services/tags";
import { iLog } from "../utils/logger";
import { addLocalTag, flushLocalTagState } from "../utils/tags";
import {
  bindLocalTagFlushOnPageHide,
  ensureLocalTagGmListener,
  ensureLocalTagVisitUrlWatcher,
  setRemoteLocalTagsUpdateHandler,
  syncLocalTagVisitForPath,
} from "./local-tags-store";
import {
  createLocalTagPopover,
  createLocalTagsManager,
  createLocalTagStripController,
  getTagLink,
  injectLocalTagsStyles,
  POPOVER_ID,
} from "./local-tags-ui";

export { interceptTagSearchRequests } from "./local-tags-interceptor";
export {
  resetLocalTagVisitTrackingOnPath,
  syncLocalTagVisitForPath,
} from "./local-tags-store";

let activeLocalTagsTeardown: (() => void) | null = null;

export const unloadLocalTags = () => {
  if (!activeLocalTagsTeardown) return;
  activeLocalTagsTeardown();
  activeLocalTagsTeardown = null;
};

export const loadLocalTags = () => {
  if (activeLocalTagsTeardown || $(`#${POPOVER_ID}`).length) return;

  ensureLocalTagVisitUrlWatcher();
  ensureLocalTagGmListener();
  injectLocalTagsStyles();

  let disposed = false;
  let addingTag: string | null = null;
  let showTimer: ReturnType<typeof setTimeout> | undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  const clearTimers = () => {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    showTimer = undefined;
    hideTimer = undefined;
  };

  const manager = createLocalTagsManager({
    onRefresh: () => refresh(),
  });

  const hidePopover = () => {
    clearTimers();
    popover.hide();
  };

  const addTagFromApi = (tag: string, button?: JQuery<HTMLElement>) => {
    if (addingTag) return;
    addingTag = tag;
    button?.prop("disabled", true);
    button?.text(Texts.tag_adding);
    popover.updateAction();
    void getTagTranslation(tag)
      .then((label) => {
        if (disposed || !getSettings().enableLocalTags) return;
        addLocalTag(tag, label);
        refresh();
      })
      .finally(() => {
        addingTag = null;
        if (disposed) return;
        button?.prop("disabled", false);
        popover.updateAction();
      })
      .catch((error) => {
        if (disposed) return;
        if (!popover.isActionButton(button) || popover.getActiveTag() === tag)
          button?.text(Texts.tag_addFailed);
        iLog.w("Failed to add local tag:", error);
      });
  };

  const popover = createLocalTagPopover({
    isDisposed: () => disposed,
    isManagerOpen: () => manager.isOpen(),
    getAddingTag: () => addingTag,
    onAddTag: addTagFromApi,
    onScrollHide: hidePopover,
  });

  const openManager = () => {
    hidePopover();
    manager.open();
  };

  const strips = createLocalTagStripController({
    onOpenManager: openManager,
    onAddTag: addTagFromApi,
  });

  function refresh() {
    if (disposed) return;
    strips.refreshAll();
    popover.updateAction();
    popover.position();
    if (manager.isOpen()) manager.render();
  }

  const enter = (event: JQuery.MouseOverEvent | JQuery.FocusInEvent) => {
    const target = event.target;
    if ($(target).closest(popover.element).length) {
      clearTimeout(hideTimer);
      hideTimer = undefined;
      return;
    }
    const link = getTagLink(target);
    if (!link || $(link).closest(manager.element).length) return;
    clearTimeout(hideTimer);
    hideTimer = undefined;
    if (link === popover.getActiveLink()) return;
    clearTimeout(showTimer);
    showTimer = setTimeout(
      () => void popover.show(link),
      getSettings().localTagPopoverShowDelayMs
    );
  };

  const leave = (event: JQuery.MouseOutEvent | JQuery.FocusOutEvent) => {
    const link = getTagLink(event.target);
    const target = event.target;
    if (!link && !$(target).closest(popover.element).length) return;
    const related = event.relatedTarget;
    if (
      related instanceof Node &&
      ($(related).closest(popover.element).length ||
        (link && $(related).closest(link).length))
    )
      return;
    clearTimeout(showTimer);
    showTimer = undefined;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(
      hidePopover,
      getSettings().localTagPopoverHideDelayMs
    );
  };

  $(document)
    .on("mouseover.ppLocalTags", enter)
    .on("focusin.ppLocalTags", enter)
    .on("mouseout.ppLocalTags", leave)
    .on("focusout.ppLocalTags", leave)
    .on("keydown.ppLocalTags", (event) => {
      if (event.key === "Escape") hidePopover();
    })
    .on("scroll.ppLocalTags", hidePopover);
  $(window).on("resize.ppLocalTags", popover.position);

  const visitPage = () => {
    if (disposed) return;
    if (syncLocalTagVisitForPath(location.pathname)) {
      refresh();
    }
  };

  const stopUrlChange = onUrlChange(() => {
    if (disposed) return;
    hidePopover();
    manager.close();
    strips.removeAll();
    visitPage();
    strips.mountEntries();
  });

  setRemoteLocalTagsUpdateHandler(refresh);
  const unbindPageHide = bindLocalTagFlushOnPageHide();

  const debouncedObserver = debounce(
    () => {
      if (disposed) return;
      const activeLink = popover.getActiveLink();
      if (activeLink && !$.contains($("html").get(0)!, activeLink))
        hidePopover();
      strips.mountEntries();
    },
    () => getSettings().localTagRenderDebounceMs,
    {
      maxWait: () => Math.max(500, getSettings().localTagRenderDebounceMs * 3),
    }
  );
  const observer = new MutationObserver(debouncedObserver);
  observer.observe($("body").get(0)!, { childList: true, subtree: true });

  const unsubscribeSettings = subscribeSettings((next, prev) => {
    if (
      next.localTagPopoverShowDelayMs !== prev.localTagPopoverShowDelayMs ||
      next.localTagPopoverHideDelayMs !== prev.localTagPopoverHideDelayMs
    ) {
      clearTimers();
    }
    if (
      next.localTagRenderDebounceMs !== prev.localTagRenderDebounceMs &&
      debouncedObserver.isPending()
    ) {
      debouncedObserver.cancel();
      debouncedObserver();
    }
  });

  activeLocalTagsTeardown = () => {
    disposed = true;
    unsubscribeSettings();
    void flushLocalTagState();
    clearTimers();
    debouncedObserver.cancel();
    observer.disconnect();
    popover.destroy();
    $(document).off(".ppLocalTags");
    $(window).off(".ppLocalTags");
    stopUrlChange();
    unbindPageHide();
    setRemoteLocalTagsUpdateHandler(null);
    manager.destroy();
    strips.removeAll();
  };

  visitPage();
  strips.mountEntries();
};
