import { pixivSettingsSchema } from "../adapters/settings";
import type { GlobalSettings } from "../types";

/** 版本号，发生改变时将会弹窗 */
export const g_version = process.env.VERSION ?? "0.0.0";

/** 默认设置 */
export const g_defaultSettings: GlobalSettings = pixivSettingsSchema.defaults;

/** 加载中占位图片 */
export const g_loadingImage =
  "https://pp-1252089172.cos.ap-chengdu.myqcloud.com/loading.gif";

/** 排序事件名称 */
export const SORT_EVENT_NAME = "PIXIV_PREVIEWER_RUN_SORT";
/** 下一页事件名称 */
export const SORT_NEXT_PAGE_EVENT_NAME = "PIXIV_PREVIEWER_JUMP_TO_NEXT_PAGE";

/** 各模块注入的 `<style>` 节点 ID，用于避免重复注入 */
export const PREVIEW_STYLE_ID = "pp-preview-styles";
export const LOCAL_TAGS_STYLE_ID = "pp-local-tags-styles";

/** R18 作品原图下载目录 */
export const R18_DOWNLOAD_DIRECTORY = "r18";
/** R18G 作品原图下载目录 */
export const R18G_DOWNLOAD_DIRECTORY = "r18-g";

/** R18 标签列表，全小写 */
export const R18_TAGS = ["r-18", "r18"];
/** R18G 标签列表，全小写 */
export const R18G_TAGS = ["r-18g", "r18g"];
/** AI 辅助标签列表，全小写 */
export const AI_ASSISTED_TAGS = [
  "aiイラスト",
  "ai-generated",
  "ai-assisted",
  "ai-shoujo",
  "ai生成",
  "ai輔助",
  "ai辅助",
  "ai加筆",
  "ai加笔",
  "ai绘图",
  "ai繪圖",
];
/** 动图标签列表，全小写 */
export const UGOIRA_TAGS = ["うごイラ", "ugoira", "动图", "動圖"];
