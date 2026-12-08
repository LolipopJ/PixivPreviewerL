import { labelButton } from "@previewer/core/host";
import { execLimitConcurrentPromises } from "@previewer/core/infra/async";
import debounce from "@previewer/core/infra/debounce";
import { onUrlChange } from "@previewer/core/infra/navigation";

import { getSettings } from "../adapters/settings";
import { SORT_EVENT_NAME, SORT_NEXT_PAGE_EVENT_NAME } from "../constants";
import { IllustSortType } from "../enums";
import Texts, { formatText } from "../i18n";
import {
  getIllustrationDetailsWithCache,
  getUserIllustrationsWithCache,
  requestWithRetry,
} from "../services";
import type { IllustrationListItem } from "../types";
import { waitFor } from "../utils/dom";
import { iLog } from "../utils/logger";
import {
  ARTWORK_LINK_SELECTOR,
  createSortProgressController,
  findIllustrationsListDom,
  getIllustrationsListDom,
  renderSortedIllustrations,
  type SortProgressController,
} from "./sort-dom";
import {
  showSortError,
  showSortPartial,
  showSortRateLimit,
  SORT_ERROR_PANEL_ID,
  SORT_PARTIAL_PANEL_ID,
  SORT_RATE_LIMIT_PANEL_ID,
} from "./sort-notice";
import {
  buildSortPageSearchParams,
  type DetailedIllustration,
  filterAndSortDetailedIllustrations,
  filterListIllustrations,
  getArtworkPageFromResponse,
  getSortOptionsFromUrl,
  getSortPageKey,
  isUserProfileSortType,
  mergeSortUrlSearchParams,
  resolveNextSortPageNumber,
  selectUserIllustrationIds,
  shouldStopOnEmptyArtworkPage,
  type SortRuntimeSettings,
} from "./sort-pipeline";

const NEXT_SORT_PAGE_STORAGE_KEY = "PIXIV_PREVIEWER_L_NEXT_SORT_PAGE";

const takeNextSortPage = () => {
  try {
    const pageKey = sessionStorage.getItem(NEXT_SORT_PAGE_STORAGE_KEY);
    if (pageKey !== null) sessionStorage.removeItem(NEXT_SORT_PAGE_STORAGE_KEY);
    return pageKey;
  } catch (error) {
    iLog.w("Failed to read pending artwork sort page:", error);
    return null;
  }
};

let isInitialized = false;
export const loadIllustSort = (
  setButtonsVisible: (visible: boolean) => void,
  sortButton?: HTMLButtonElement
) => {
  if (isInitialized) return;

  const setSortBusy = (busy: boolean) => {
    if (!sortButton) return;
    labelButton(sortButton, busy ? Texts.label_sorting : Texts.label_sort);
    sortButton.setAttribute("aria-busy", String(busy));
  };

  class IllustSorter {
    type: IllustSortType | undefined;
    illustrations: DetailedIllustration[] = [];
    nextSortPage: number | undefined;
    listElement: JQuery<HTMLElement> = $();
    bookmarkChanges?: AbortController;
    progress?: SortProgressController;

    reset(type: IllustSortType) {
      this.type = type;
      this.illustrations = [];
      this.nextSortPage = undefined;
      this.listElement = getIllustrationsListDom(type);
      this.progress?.remove();
      this.progress = createSortProgressController(this.listElement);
    }

    async sort({
      type,
      api,
      searchParams,
      settings,
      isCurrentPage,
      retryControls,
    }: {
      type: IllustSortType;
      api: string;
      searchParams: URLSearchParams;
      settings: SortRuntimeSettings;
      isCurrentPage: () => boolean;
      retryControls: {
        signal: AbortSignal;
        onRateLimit: (retryTimes: number) => void;
      };
    }) {
      iLog.i("Start to sort illustrations.");

      const { pageCount, favFilter, orderType } = settings;

      try {
        setSortBusy(true);

        //#region 获取作品分页列表
        const illustrationsById = new Map<string, IllustrationListItem>();
        const startPage = Number(searchParams.get("p") ?? 1);
        let nextPage = startPage;
        let lastPage: number | undefined;

        for (
          let page = startPage;
          page < startPage + pageCount && page <= (lastPage ?? Infinity);
          page += 1
        ) {
          let userWorkIds: readonly string[] | undefined;
          if (isUserProfileSortType(type)) {
            const userId = searchParams.get("user_id") || "";
            const userIllustrations = await getUserIllustrationsWithCache(
              userId,
              {
                ...retryControls,
                onRequesting: () =>
                  this.progress?.setProgress(Texts.sort_getUserWorks),
              }
            );
            if (!isCurrentPage()) return;
            userWorkIds = selectUserIllustrationIds(type, userIllustrations);
          }

          const pageRequest = buildSortPageSearchParams(
            type,
            searchParams,
            page,
            userWorkIds
          );
          lastPage = pageRequest.lastPage ?? lastPage;

          this.progress?.setProgress(formatText(Texts.sort_getWorks, page));
          const requestUrl = `${api}?${pageRequest.searchParams}`;
          const getIllustRes = await requestWithRetry({
            ...retryControls,
            url: requestUrl,
            onRetry: (response, retryTimes) => {
              iLog.w(
                `Get illustration list through \`${requestUrl}\` failed:`,
                response,
                `${retryTimes} times retrying...`
              );
              this.progress?.setProgress(
                formatText(Texts.sort_retryWorks, page, retryTimes)
              );
            },
          });
          if (!isCurrentPage()) return;
          const artworkPage = getArtworkPageFromResponse(
            type,
            getIllustRes.response
          );
          if (artworkPage.illustrations.length === 0) {
            if (
              !shouldStopOnEmptyArtworkPage({
                page,
                startPage,
                lastPage,
                responseLastPage: artworkPage.lastPage,
              })
            ) {
              throw new Error(formatText(Texts.sort_emptyWorksPage, page));
            }
            break;
          }
          lastPage = artworkPage.lastPage ?? lastPage;
          for (const illustration of artworkPage.illustrations) {
            illustrationsById.set(illustration.id, illustration);
          }
          nextPage = page + 1;
        }
        //#endregion

        //#region 获取作品详情信息，合并到列表中
        const candidates = filterListIllustrations(
          Array.from(illustrationsById.values()),
          settings
        );
        const getDetailedIllustrationPromises = candidates.map(
          (illustration, index) => async () => {
            retryControls.signal.throwIfAborted();
            this.progress?.setProgress(
              formatText(Texts.sort_getDetails, index + 1, candidates.length)
            );
            const illustrationDetails = await getIllustrationDetailsWithCache(
              illustration.id,
              { retry: retryControls }
            );
            const bookmarkUserTotal = illustrationDetails?.bookmarkUserTotal;
            return {
              ...illustration,
              bookmarkUserTotal: bookmarkUserTotal ?? 0,
              bookmarkCountUnknown: bookmarkUserTotal === undefined,
            };
          }
        );
        const detailedIllustrations = await execLimitConcurrentPromises(
          getDetailedIllustrationPromises
        );
        if (!isCurrentPage()) return;
        iLog.d("Queried detailed illustrations:", detailedIllustrations);
        //#endregion

        //#region 过滤并排序作品
        this.progress?.setProgress(Texts.sort_sorting);
        const { illustrations: sortedIllustrations, missingBookmarkCounts } =
          filterAndSortDetailedIllustrations(detailedIllustrations, {
            favFilter,
            orderType,
          });
        iLog.d("Filtered and sorted illustrations:", sortedIllustrations);
        //#endregion

        if (!this.listElement.get(0)?.isConnected) {
          throw new Error(Texts.sort_listMissing);
        }
        this.illustrations = sortedIllustrations;
        this.showIllustrations();
        this.nextSortPage = nextPage;
        if (favFilter > 0 && missingBookmarkCounts) {
          showSortPartial(missingBookmarkCounts);
        }
        iLog.i("Sort illustrations successfully.");
      } finally {
        this.progress?.hide();
        setSortBusy(false);
      }
    }

    showIllustrations() {
      this.bookmarkChanges?.abort();
      const bookmarkChanges = (this.bookmarkChanges = new AbortController());
      renderSortedIllustrations({
        listElement: this.listElement,
        type: this.type,
        illustrations: this.illustrations,
        linkBlank: getSettings().linkBlank,
        signal: bookmarkChanges.signal,
      });
    }
  }

  const illustSorter = new IllustSorter();
  let currentPage: URL | undefined;
  let activeSort: AbortController | undefined;
  let cancelAutoSort: (() => void) | undefined;

  const diagnoseSortPage = debounce(
    (url: URL, type: IllustSortType) => {
      if (url.href !== location.href) return;
      try {
        getIllustrationsListDom(type);
      } catch (error) {
        iLog.w(
          "Artwork sorting page check failed:",
          url.href,
          IllustSortType[type],
          error
        );
      }
    },
    () => {
      const { domProbeIntervalMs, domProbeMaxAttempts } = getSettings();
      return domProbeIntervalMs * (domProbeMaxAttempts - 1);
    }
  );

  const refreshSortPage = () => {
    const url = new URL(location.href);
    if (url.href === currentPage?.href) return;

    currentPage = url;
    cancelAutoSort?.();
    cancelAutoSort = undefined;
    activeSort?.abort();
    illustSorter.nextSortPage = undefined;
    illustSorter.progress?.remove();
    $(
      `#${SORT_ERROR_PANEL_ID}, #${SORT_PARTIAL_PANEL_ID}, #${SORT_RATE_LIMIT_PANEL_ID}`
    ).remove();

    const options = getSortOptionsFromUrl(url);
    setButtonsVisible(Boolean(options));

    // 路由变化时页面可能仍保留上一个列表，等异步渲染完成后再检查。
    diagnoseSortPage.cancel();
    const pendingNextPage = takeNextSortPage();
    if (!options) return;

    if (pendingNextPage !== getSortPageKey(url)) {
      diagnoseSortPage(url, options.type);
      return;
    }

    const isDestination = () =>
      currentPage === url && location.href === url.href;
    cancelAutoSort = waitFor(
      () => {
        if (activeSort) return false;
        const list = findIllustrationsListDom(options.type);
        return list.length === 1 && list.find(ARTWORK_LINK_SELECTOR).length > 0;
      },
      () => {
        if (isDestination()) void sortCurrentPage();
      },
      {
        onGiveUp: () => {
          cancelAutoSort = undefined;
          if (!isDestination()) return;
          const error = new Error(Texts.sort_nextPageNotReady);
          iLog.e("Next artwork page did not render:", url.href, error);
          showSortError(error, Texts.sort_failed, sortButton ?? null);
        },
      }
    );
  };

  const sortCurrentPage = async () => {
    cancelAutoSort?.();
    cancelAutoSort = undefined;
    if (activeSort) {
      iLog.w("Current is in sorting progress.");
      return;
    }

    const url = new URL(location.href);
    const page = currentPage;
    const isCurrentPage = () =>
      page === currentPage && url.href === location.href;

    const controller = new AbortController();
    let rateLimitPanel: ReturnType<typeof showSortRateLimit> | undefined;
    let highestRetry = 0;
    const logRateLimit = debounce(() => {
      iLog.w("Pixiv rate-limited artwork sorting (HTTP 429):", url.href);
    }, 250);
    const onRateLimit = (retryTimes: number) => {
      logRateLimit();
      rateLimitPanel ??= showSortRateLimit(
        () => controller.abort(),
        sortButton ?? null
      );
      if (retryTimes <= highestRetry) return;
      highestRetry = retryTimes;
      rateLimitPanel.setRetryTimes(highestRetry);
    };

    activeSort = controller;
    try {
      const options = getSortOptionsFromUrl(url);
      if (!options) return;
      const { type, api, searchParams } = options;
      const mergedSearchParams = mergeSortUrlSearchParams(
        searchParams,
        url.searchParams
      );

      $(`#${SORT_ERROR_PANEL_ID}, #${SORT_PARTIAL_PANEL_ID}`).remove();
      illustSorter.reset(type);
      await illustSorter.sort({
        type,
        api,
        searchParams: mergedSearchParams,
        settings: getSettings(),
        isCurrentPage,
        retryControls: { signal: controller.signal, onRateLimit },
      });
    } catch (error) {
      if (controller.signal.aborted || !isCurrentPage()) return;
      iLog.e("Sort illustrations failed:", url.href, error);
      showSortError(error, Texts.sort_failed, sortButton ?? null);
    } finally {
      controller.abort();
      rateLimitPanel?.remove();
      activeSort = undefined;
    }
  };

  window.addEventListener(SORT_EVENT_NAME, sortCurrentPage);
  window.addEventListener(SORT_NEXT_PAGE_EVENT_NAME, () => {
    const url = new URL(location.href);
    if (!getSortOptionsFromUrl(url)) return;
    const { searchParams } = url;

    const currentPageNumber = Number(searchParams.get("p") ?? 1);
    const nextPage = resolveNextSortPageNumber({
      currentUrlHref: url.href,
      trackedPageHref: currentPage?.href,
      currentPageNumber,
      nextSortPage: illustSorter.nextSortPage,
      isListConnected: Boolean(illustSorter.listElement.get(0)?.isConnected),
    });
    if (nextPage !== currentPageNumber + 1) {
      iLog.i(
        "Illustrations in current page are sorted, jump to next available page..."
      );
    }

    searchParams.set("p", String(nextPage));
    url.hash = "";
    try {
      sessionStorage.setItem(NEXT_SORT_PAGE_STORAGE_KEY, getSortPageKey(url));
      location.href = url.href;
    } catch (error) {
      iLog.e("Failed to open the next artwork sort page:", url.href, error);
      showSortError(error);
    }
  });

  onUrlChange(refreshSortPage);
  refreshSortPage();

  isInitialized = true;
};

export { filterListIllustrations };
