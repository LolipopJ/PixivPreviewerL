import type { Messages } from "@previewer/core/i18n";

export default {
  favorite: "Нравится",
  hideFavorited: "Скрыть понравившиеся записи",
  showFavoriteCount: "Показывать число отметок «Нравится»",
  tags: "Хэштеги",
  autoFavoriteOnDownload:
    "Автоматически ставить «Нравится» при скачивании оригинала",
  includePossiblySensitiveDownloads:
    "Включать посты possibly_sensitive в папку чувствительного контента",
  includePossiblySensitiveDownloadsDesc:
    "Также сохранять в папку чувствительного контента изображения из постов, отмеченных только флагом possibly_sensitive (без предупреждений у отдельных медиа).",
  badgeExtreme: "НАСИЛИЕ",
  badgeNsfw: "NSFW",
  badgeSensitive: "ДЕЛИКАТНО",
  badgePotential: "ВОЗМОЖНО",
  badgeGif: "GIF",
  gifDownloadFormat: "Формат скачивания GIF",
  gifDownloadFormatDesc:
    "Выберите: конвертировать GIF из X в анимированный .gif или сохранять исходный .mp4.",
  gifDownloadFormatGif: "GIF (анимация)",
  gifDownloadFormatMp4: "MP4 (оригинал)",
} satisfies Messages;
