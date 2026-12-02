import type { PixivSettings } from "../adapters/settings";
import { AiType, IllustType } from "../enums";

export type LanguageOption =
  "auto" | "zh-CN" | "zh-TW" | "en" | "ja" | "ko" | "ru" | "de" | "fr";

export type GlobalSettings = PixivSettings;
export type UserSettings = PixivSettings;
export type UserSettingKey = keyof PixivSettings;

export type RequestResponse<T> = {
  body: T;
  error: boolean;
  message: string;
};

export interface IllustrationListItem {
  /** AI 生成类型 */
  aiType: AiType;
  alt: string;
  /** 收藏作品日期 */
  bookmarkData: { id: string; private: boolean } | null;
  /** 作品发布时间 */
  createDate: string;
  description: string;
  height: number;
  /** 作品 ID */
  id: string;
  /** 作品类型 */
  illustType: IllustType;
  isBookmarkable: boolean;
  isMasked: boolean;
  isUnlisted: boolean;
  /** 作品页数 */
  pageCount: number;
  /** 作者头像链接 */
  profileImageUrl: string;
  restrict: number;
  sl: number;
  /** 标签列表。包含 `R-18` 时为 r18 作品 */
  tags: string[];
  /** 作品标题 */
  title: string;
  /** 作品更新时间 */
  updateDate: string;
  /** 缩略图链接 */
  url: string;
  /** 作者 ID */
  userId: string;
  /** 作者用户名 */
  userName: string;
  visibilityScope: number;
  width: number;
  xRestrict: number;
}

export interface IllustrationDetails {
  aiType: AiType;
  alt: string;
  /** 当前用户的收藏作品 ID，不为空时表示已收藏作品 */
  bookmarkId?: string;
  /** 作品收藏数 */
  bookmarkUserTotal: number;
  comment: string;
  commentHtml: string;
  height: string;
  id: string;
  pageCount: string;
  restrict: string;
  /** 作品重上传时间戳（秒） */
  reuploadTimestamp?: number;
  shareText: string;
  sl: number;
  tags: string[];
  title: string;
  type: IllustType;
  ugoiraMeta?: {
    frames: { delay: number; file: string }[];
    mime_type: string;
    src: string;
  };
  /** 作品上传时间戳（秒） */
  uploadTimestamp: number;
  url: string;
  userId: string;
  width: string;
  xRestrict: string;
}
