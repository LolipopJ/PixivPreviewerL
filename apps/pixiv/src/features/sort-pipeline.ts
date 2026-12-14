import { IllustSortOrder, IllustSortType } from "../enums";
import Texts, { formatText } from "../i18n";
import type { PixivStandardResponse } from "../services";
import type { GlobalSettings, IllustrationListItem } from "../types";
import { checkIsAiAssisted, checkIsAiGenerated } from "../utils/illustration";

export type SortRuntimeSettings = Pick<
  GlobalSettings,
  | "pageCount"
  | "favFilter"
  | "orderType"
  | "hideFavorite"
  | "hideByTag"
  | "hideByTagList"
  | "aiFilter"
  | "aiAssistedFilter"
>;

export type DetailedIllustration = IllustrationListItem & {
  bookmarkUserTotal: number;
  bookmarkCountUnknown: boolean;
};

export interface UserIllustrationCollection {
  artworks: readonly string[];
  illusts: readonly string[];
  manga: readonly string[];
}

export const USER_TYPE_ARTWORKS_PER_PAGE = 48;

const SEARCH_RESULT_SORT_TYPES = new Set<IllustSortType>([
  IllustSortType.TAG_ARTWORK,
  IllustSortType.TAG_ILLUST,
  IllustSortType.TAG_MANGA,
  IllustSortType.SEARCH_ILLUST,
  IllustSortType.SEARCH_MANGA,
]);

const USER_PROFILE_SORT_TYPES = new Set<IllustSortType>([
  IllustSortType.USER_ARTWORK,
  IllustSortType.USER_ILLUST,
  IllustSortType.USER_MANGA,
]);

const GAP_LIST_SORT_TYPES = new Set<IllustSortType>([
  IllustSortType.BOOKMARK_NEW,
  IllustSortType.BOOKMARK_NEW_R18,
  IllustSortType.USER_ARTWORK,
  IllustSortType.USER_ILLUST,
  IllustSortType.USER_MANGA,
  IllustSortType.USER_BOOKMARK,
]);

export const isSearchResultSortType = (type: IllustSortType) =>
  SEARCH_RESULT_SORT_TYPES.has(type);

export const isUserProfileSortType = (type: IllustSortType) =>
  USER_PROFILE_SORT_TYPES.has(type);

export const isGapListSortType = (type: IllustSortType) =>
  GAP_LIST_SORT_TYPES.has(type);

export const getSortPathname = (url: URL) =>
  url.pathname.replace(/^\/en(?=\/)/, "");

export const getSortPageKey = (url: URL) => {
  const params = new URLSearchParams(url.search);
  params.sort();
  return `${getSortPathname(url)}?${params}`;
};

export const mergeSortUrlSearchParams = (
  baseSearchParams: URLSearchParams,
  pageSearchParams: URLSearchParams
) => {
  const merged = new URLSearchParams(baseSearchParams);
  pageSearchParams.forEach((value, key) => {
    merged.set(key, value);
  });
  return merged;
};

export const selectUserIllustrationIds = (
  type: IllustSortType,
  collection: UserIllustrationCollection
): readonly string[] => {
  if (type === IllustSortType.USER_ARTWORK) return collection.artworks;
  if (type === IllustSortType.USER_ILLUST) return collection.illusts;
  return collection.manga;
};

export const buildSortPageSearchParams = (
  type: IllustSortType,
  baseSearchParams: URLSearchParams,
  page: number,
  userWorkIds?: readonly string[]
): { searchParams: URLSearchParams; lastPage?: number } => {
  const searchParams = new URLSearchParams(baseSearchParams);
  searchParams.set("p", String(page));

  if (isUserProfileSortType(type)) {
    searchParams.set("is_first_page", page > 1 ? "0" : "1");
    searchParams.delete("ids[]");
    const ids = userWorkIds ?? [];
    const lastPage = Math.ceil(ids.length / USER_TYPE_ARTWORKS_PER_PAGE);
    if (page > lastPage) {
      throw new Error(formatText(Texts.sort_emptyWorksPage, page));
    }
    const fromIndex = (page - 1) * USER_TYPE_ARTWORKS_PER_PAGE;
    ids
      .slice(fromIndex, page * USER_TYPE_ARTWORKS_PER_PAGE)
      .forEach((id) => searchParams.append("ids[]", id));
    return { searchParams, lastPage };
  }

  if (type === IllustSortType.USER_BOOKMARK) {
    searchParams.set(
      "offset",
      String((page - 1) * USER_TYPE_ARTWORKS_PER_PAGE)
    );
  }

  return { searchParams };
};

export const shouldStopOnEmptyArtworkPage = ({
  page,
  startPage,
  lastPage,
  responseLastPage,
}: {
  page: number;
  startPage: number;
  lastPage?: number;
  responseLastPage?: number;
}) => {
  // 末页未知时，已取到作品后的空页可作为列表末尾。
  const expectedLastPage = lastPage ?? responseLastPage;
  if (
    page === startPage ||
    (expectedLastPage !== undefined && page <= expectedLastPage)
  ) {
    return false;
  }
  return true;
};

export const filterAndSortDetailedIllustrations = (
  detailedIllustrations: readonly DetailedIllustration[],
  { favFilter, orderType }: Pick<SortRuntimeSettings, "favFilter" | "orderType">
) => {
  let missingBookmarkCounts = 0;
  const filtered: DetailedIllustration[] = [];

  for (const illustration of detailedIllustrations) {
    if (illustration.bookmarkCountUnknown) {
      missingBookmarkCounts += 1;
      if (favFilter <= 0) filtered.push(illustration);
    } else if (illustration.bookmarkUserTotal >= favFilter) {
      filtered.push(illustration);
    }
  }

  filtered.sort(
    orderType === IllustSortOrder.BY_BOOKMARK_COUNT
      ? (a, b) => b.bookmarkUserTotal - a.bookmarkUserTotal
      : (a, b) => Date.parse(b.createDate) - Date.parse(a.createDate)
  );

  return { illustrations: filtered, missingBookmarkCounts };
};

export const resolveNextSortPageNumber = ({
  currentUrlHref,
  trackedPageHref,
  currentPageNumber,
  nextSortPage,
  isListConnected,
}: {
  currentUrlHref: string;
  trackedPageHref?: string;
  currentPageNumber: number;
  nextSortPage?: number;
  isListConnected: boolean;
}) => {
  if (currentUrlHref === trackedPageHref && nextSortPage && isListConnected) {
    return nextSortPage;
  }
  return currentPageNumber + 1;
};

const parseExcludedTags = (raw: string) =>
  raw
    .split(",")
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);

/** 仅依据列表字段即可判定的过滤条件，在请求作品详情前先剔除。 */
export const filterListIllustrations = (
  illustrations: IllustrationListItem[],
  {
    hideFavorite,
    hideByTag,
    hideByTagList,
    aiFilter,
    aiAssistedFilter,
  }: Pick<
    SortRuntimeSettings,
    | "hideFavorite"
    | "hideByTag"
    | "hideByTagList"
    | "aiFilter"
    | "aiAssistedFilter"
  >
) => {
  const excludedTags = hideByTag ? parseExcludedTags(hideByTagList) : [];
  return illustrations.filter((illustration) => {
    if (String(illustration.userId) === "0") {
      // 跳过已删除或不可查看的作品
      return false;
    }

    if (hideFavorite && illustration.bookmarkData) {
      return false;
    }

    if (aiFilter && checkIsAiGenerated(illustration.aiType)) {
      return false;
    }

    if (aiAssistedFilter && checkIsAiAssisted(illustration.tags)) {
      return false;
    }

    if (
      excludedTags.length > 0 &&
      illustration.tags.some((tag) => excludedTags.includes(tag.toLowerCase()))
    ) {
      return false;
    }

    return true;
  });
};

/** 根据当前路由获取接口参数 */
export function getSortOptionsFromUrl(url: URL) {
  const { searchParams } = url;
  const pathname = getSortPathname(url);

  let type: IllustSortType | undefined;
  let api: string | undefined;
  let defaultSearchParams: string | undefined;
  let searchWord: string | undefined;

  let match: RegExpMatchArray | null;
  if (
    (match = pathname.match(
      /^\/tags\/([^/]+)\/(artworks|illustrations|manga)$/
    ))
  ) {
    const tagName = match[1];
    const filterType = match[2];

    switch (filterType) {
      case "artworks":
        type = IllustSortType.TAG_ARTWORK;
        api = `/ajax/search/artworks/${tagName}`;
        defaultSearchParams = `word=${tagName}&order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=all&lang=zh`;
        break;
      case "illustrations":
        type = IllustSortType.TAG_ILLUST;
        api = `/ajax/search/illustrations/${tagName}`;
        defaultSearchParams = `word=${tagName}&order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=illust_and_ugoira&lang=zh`;
        break;
      case "manga":
        type = IllustSortType.TAG_MANGA;
        api = `/ajax/search/manga/${tagName}`;
        defaultSearchParams = `word=${tagName}&order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=manga&lang=zh`;
        break;
    }
  } else if (pathname === "/search") {
    searchWord = searchParams.get("q")?.trim();
    if (!searchWord) return;
    const tagName = encodeURIComponent(searchWord);
    const filterType = searchParams.get("type");

    switch (filterType) {
      case "illust_ugoira":
        type = IllustSortType.SEARCH_ILLUST;
        api = `/ajax/search/illustrations/${tagName}`;
        defaultSearchParams =
          "order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=illust_and_ugoira&lang=zh";
        break;
      case "manga":
        type = IllustSortType.SEARCH_MANGA;
        api = `/ajax/search/manga/${tagName}`;
        defaultSearchParams =
          "order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=manga&lang=zh";
        break;
    }
  } else if ((match = pathname.match(/^\/bookmark_new_illust(_r18)?\.php$/))) {
    const isR18 = !!match[1];

    api = "/ajax/follow_latest/illust";
    type = isR18
      ? IllustSortType.BOOKMARK_NEW_R18
      : IllustSortType.BOOKMARK_NEW;
    defaultSearchParams = `mode=${isR18 ? "r18" : "all"}&lang=zh`;
  } else if (
    (match = pathname.match(/^\/users\/(\d+)\/bookmarks\/artworks$/))
  ) {
    const userId = match[1];

    type = IllustSortType.USER_BOOKMARK;
    api = `/ajax/user/${userId}/illusts/bookmarks`;
    defaultSearchParams = `tag=&offset=0&limit=${USER_TYPE_ARTWORKS_PER_PAGE}&rest=show&lang=zh`;
  } else if (
    (match = pathname.match(/^\/users\/(\d+)\/(artworks|illustrations|manga)$/))
  ) {
    const userId = match[1];
    const filterType = match[2];

    api = `/ajax/user/${userId}/profile/illusts`;
    switch (filterType) {
      case "artworks":
        type = IllustSortType.USER_ARTWORK;
        // 特别的，为默认的查询参数添加 `user_id=${userId}`，供后续处理使用
        defaultSearchParams = `work_category=illustManga&is_first_page=1&sensitiveFilterMode=userSetting&user_id=${userId}&lang=zh`;
        break;
      case "illustrations":
        type = IllustSortType.USER_ILLUST;
        defaultSearchParams = `work_category=illust&is_first_page=1&sensitiveFilterMode=userSetting&user_id=${userId}&lang=zh`;
        break;
      case "manga":
        type = IllustSortType.USER_MANGA;
        defaultSearchParams = `work_category=manga&is_first_page=1&sensitiveFilterMode=userSetting&user_id=${userId}&lang=zh`;
        break;
    }
  }

  if (
    type === undefined ||
    api === undefined ||
    defaultSearchParams === undefined
  ) {
    return;
  }

  const params = new URLSearchParams(defaultSearchParams);
  if (searchWord !== undefined) params.set("word", searchWord);
  return { type, api, searchParams: params };
}

/** 从响应值里提取作品数据列表 */
type RawArtworkPage = { data?: unknown; lastPage?: number };

export function getArtworkPageFromResponse(
  type: IllustSortType,
  response: PixivStandardResponse<unknown>
) {
  const body = response?.body as
    | {
        illustManga?: RawArtworkPage;
        illust?: RawArtworkPage;
        manga?: RawArtworkPage;
        thumbnails?: { illust?: unknown };
        works?: unknown;
        total?: number;
      }
    | null
    | undefined;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new Error(Texts.sort_invalidWorksResponse);
  }

  let page: RawArtworkPage | undefined;
  switch (type) {
    case IllustSortType.TAG_ARTWORK:
      page = body.illustManga;
      break;
    case IllustSortType.TAG_ILLUST:
    case IllustSortType.SEARCH_ILLUST:
      page = body.illust;
      break;
    case IllustSortType.TAG_MANGA:
    case IllustSortType.SEARCH_MANGA:
      page = body.manga;
      break;
    case IllustSortType.BOOKMARK_NEW:
    case IllustSortType.BOOKMARK_NEW_R18:
      page = { data: body.thumbnails?.illust };
      break;
    case IllustSortType.USER_ARTWORK:
    case IllustSortType.USER_ILLUST:
    case IllustSortType.USER_MANGA:
    case IllustSortType.USER_BOOKMARK:
      if (body.works && typeof body.works === "object") {
        page = { data: Object.values(body.works) };
        if (
          type === IllustSortType.USER_BOOKMARK &&
          typeof body.total === "number"
        ) {
          page.lastPage = Math.ceil(body.total / USER_TYPE_ARTWORKS_PER_PAGE);
        }
      }
      break;
  }

  const { data, lastPage } = page ?? {};
  if (
    !Array.isArray(data) ||
    data.some(
      (work) =>
        !work || (typeof work.id !== "string" && typeof work.id !== "number")
    )
  ) {
    throw new Error(Texts.sort_invalidWorksResponse);
  }
  return {
    illustrations: data as IllustrationListItem[],
    lastPage:
      lastPage !== undefined && Number.isSafeInteger(lastPage) && lastPage >= 0
        ? lastPage
        : undefined,
  };
}
