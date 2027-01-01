import type { Messages } from "@previewer/core/i18n";

export default {
  favorite: "愛心",
  hideFavorited: "過濾已愛心",
  showFavoriteCount: "顯示愛心數",
  tags: "話題",
  autoFavoriteOnDownload: "下載原圖時自動喜歡",
  includePossiblySensitiveDownloads: "將 possibly_sensitive 貼文歸入敏感資料夾",
  includePossiblySensitiveDownloadsDesc:
    "開啟敏感內容分資料夾後，將僅帶貼文層級 possibly_sensitive 標記（無媒體分類警告）的圖片也儲存至敏感內容資料夾。",
  badgeExtreme: "暴力血腥",
  badgeNsfw: "成人",
  badgeSensitive: "敏感",
  badgePotential: "疑似敏感",
  badgeGif: "GIF",
  gifDownloadFormat: "GIF 下載格式",
  gifDownloadFormatDesc:
    "選擇將 X GIF 轉換為動態 .gif 檔案，或直接儲存原始 .mp4 檔案。",
  gifDownloadFormatGif: "GIF（動圖）",
  gifDownloadFormatMp4: "MP4（原始檔案）",
} satisfies Messages;
