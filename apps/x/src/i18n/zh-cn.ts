import type { Messages } from "@previewer/core/i18n";

export default {
  favorite: "爱心",
  hideFavorited: "过滤已爱心",
  showFavoriteCount: "显示爱心数",
  tags: "话题",
  autoFavoriteOnDownload: "下载原图时自动喜欢",
  includePossiblySensitiveDownloads: "将 possibly_sensitive 推文归入敏感目录",
  includePossiblySensitiveDownloadsDesc:
    "开启敏感内容分目录后，将仅带推文级 possibly_sensitive 标记（无媒体级分类警告）的推文图片也保存到敏感内容目录。",
  badgeExtreme: "暴力血腥",
  badgeNsfw: "成人",
  badgeSensitive: "敏感",
  badgePotential: "疑似敏感",
  badgeGif: "GIF",
  gifDownloadFormat: "GIF 下载格式",
  gifDownloadFormatDesc:
    "选择将 X GIF 转换为动态 .gif 文件，或直接保存原始 .mp4 文件。",
  gifDownloadFormatGif: "GIF（动图）",
  gifDownloadFormatMp4: "MP4（原始文件）",
} satisfies Messages;
