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
} satisfies Messages;
