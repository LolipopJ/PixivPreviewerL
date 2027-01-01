import type { Messages } from "@previewer/core/i18n";

export default {
  favorite: "いいね",
  hideFavorited: "いいね済みを非表示",
  showFavoriteCount: "いいね数を表示",
  tags: "ハッシュタグ",
  autoFavoriteOnDownload: "オリジナル保存時に自動でいいね",
  includePossiblySensitiveDownloads:
    "possibly_sensitive ポストもセンシティブフォルダに保存",
  includePossiblySensitiveDownloadsDesc:
    "メディア単位の警告がなくポスト単位の possibly_sensitive のみが付いた画像も、センシティブ保存先フォルダに振り分けます。",
  badgeExtreme: "過激",
  badgeNsfw: "成人向け",
  badgeSensitive: "センシティブ",
  badgePotential: "要注意",
  badgeGif: "GIF",
  gifDownloadFormat: "GIF の保存形式",
  gifDownloadFormatDesc:
    "X の GIF をアニメーション .gif に変換して保存するか、元の .mp4 ファイルのまま保存するかを選びます。",
  gifDownloadFormatGif: "GIF（アニメーション）",
  gifDownloadFormatMp4: "MP4（オリジナル）",
} satisfies Messages;
