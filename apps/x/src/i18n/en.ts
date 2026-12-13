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
} satisfies Messages;
