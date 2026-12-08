import { IllustSortType } from "../enums";
import Texts from "../i18n";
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

export const USER_TYPE_ARTWORKS_PER_PAGE = 48;

export const getSortPathname = (url: URL) =>
  url.pathname.replace(/^\/en(?=\/)/, "");

export const getSortPageKey = (url: URL) => {
  const params = new URLSearchParams(url.search);
  params.sort();
  return `${getSortPathname(url)}?${params}`;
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
