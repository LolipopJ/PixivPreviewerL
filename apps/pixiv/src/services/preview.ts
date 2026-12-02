import type { PixivStandardResponse } from "./request";

export type GetIllustPagesResponseData = {
  urls: {
    thumb_mini: string;
    small: string;
    regular: string;
    original: string;
  };
  width: number;
  height: number;
}[];

export type GetIllustPagesResponse =
  PixivStandardResponse<GetIllustPagesResponseData>;

/** 获取图片分页信息和访问链接 */
export const getIllustPagesRequestUrl = (id: string) => {
  return `/ajax/illust/${id}/pages`;
};

export type GetUgoiraMetaResponseData = {
  src: string;
  originalSrc: string;
  mime_type: string;
  frames: { file: string; delay: number }[];
};

export type GetUgoiraMetaResponse =
  PixivStandardResponse<GetUgoiraMetaResponseData>;

/** 获取动图下载链接的链接 */
export const getUgoiraMetadataRequestUrl = (id: string) => {
  return `/ajax/illust/${id}/ugoira_meta`;
};

/** 获取小说列表的链接 */
export const getSearchNovelRequestUrl = (key: string, page: number) => {
  return `/ajax/search/novels/${key}?word=${key}&p=${page}`;
};
