import type { Messages } from "@previewer/core/i18n";

export default {
  favorite: "좋아요",
  hideFavorited: "좋아요한 게시물 숨기기",
  showFavoriteCount: "좋아요 수 표시",
  tags: "해시태그",
  autoFavoriteOnDownload: "원본 다운로드 시 자동 좋아요",
  includePossiblySensitiveDownloads:
    "possibly_sensitive 게시물도 민감한 미디어 폴더에 저장",
  includePossiblySensitiveDownloadsDesc:
    "미디어별 경고 없이 게시물 수준의 possibly_sensitive만 표시된 이미지도 민감한 미디어 폴더에 저장합니다.",
  badgeExtreme: "과격",
  badgeNsfw: "성인",
  badgeSensitive: "민감",
  badgePotential: "민감 추정",
  badgeGif: "GIF",
  gifDownloadFormat: "GIF 다운로드 형식",
  gifDownloadFormatDesc:
    "X GIF를 애니메이션 .gif 파일로 변환하여 저장할지, 원본 .mp4 파일로 저장할지 선택합니다.",
  gifDownloadFormatGif: "GIF (애니메이션)",
  gifDownloadFormatMp4: "MP4 (원본)",
} satisfies Messages;
