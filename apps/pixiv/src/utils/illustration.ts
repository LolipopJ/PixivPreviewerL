import {
  resolveSensitiveDownloadDirectory,
  type SensitiveDownloadSettings,
  type SensitivityLevel,
} from "@previewer/core/downloads";

import {
  AI_ASSISTED_TAGS,
  R18_TAGS,
  R18G_TAGS,
  UGOIRA_TAGS,
} from "../constants";
import { AiType, IllustType } from "../enums";

const checkUsingTags = (tags: string[], targetTags: string[]) => {
  for (const tag of tags) {
    if (targetTags.includes(tag.toLowerCase())) {
      return true;
    }
  }
  return false;
};

export const checkIsR18 = (tags: string[]) => {
  return checkUsingTags(tags, R18_TAGS);
};

export const checkIsR18G = (tags: string[]) => {
  return checkUsingTags(tags, R18G_TAGS);
};

export const getIllustrationSensitivity = (
  tags: string[]
): SensitivityLevel => {
  if (checkIsR18G(tags)) return "extreme";
  if (checkIsR18(tags)) return "sensitive";
  return "none";
};

/**
 * 获取作品原图或动图下载时使用的子目录。
 * 开启敏感内容分目录后，R18G 优先归入 extreme 目录，R18 归入 sensitive 目录，其余返回 `undefined`。
 */
export const getDownloadDirectory = (
  tags: string[],
  settings: SensitiveDownloadSettings
) => {
  return resolveSensitiveDownloadDirectory(
    settings,
    getIllustrationSensitivity(tags)
  );
};

export const checkIsUgoira = (illustType: IllustType) => {
  return illustType === IllustType.UGOIRA;
};

export const checkIsUgoiraUsingTags = (tags: string[]) => {
  return checkUsingTags(tags, UGOIRA_TAGS);
};

export const checkIsAiGenerated = (aiType: AiType) => {
  return aiType === AiType.AI;
};

export const checkIsAiAssisted = (tags: string[]) => {
  return checkUsingTags(tags, AI_ASSISTED_TAGS);
};
