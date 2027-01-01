import type { Messages } from "@previewer/core/i18n";

export default {
  favorite: "Like",
  hideFavorited: "Hide liked posts",
  showFavoriteCount: "Show like count",
  tags: "Hashtags",
  autoFavoriteOnDownload: "Auto-like on original download",
  includePossiblySensitiveDownloads:
    "Include possibly_sensitive posts in sensitive folder",
  includePossiblySensitiveDownloadsDesc:
    "Also save posts flagged only with tweet-level possibly_sensitive (without per-media warnings) into the sensitive media folder.",
  badgeExtreme: "EXTREME",
  badgeNsfw: "NSFW",
  badgeSensitive: "SENSITIVE",
  badgePotential: "POTENTIAL",
  badgeGif: "GIF",
  gifDownloadFormat: "GIF download format",
  gifDownloadFormatDesc:
    "Choose whether to convert X GIFs to animated .gif files or save the original .mp4 file.",
  gifDownloadFormatGif: "GIF (animated)",
  gifDownloadFormatMp4: "MP4 (original)",
} satisfies Messages;
