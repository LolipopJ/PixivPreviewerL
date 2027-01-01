import type { Messages } from "@previewer/core/i18n";

export default {
  favorite: "J'aime",
  hideFavorited: "Masquer les posts aimés",
  showFavoriteCount: "Afficher le nombre de J'aime",
  tags: "Hashtags",
  autoFavoriteOnDownload:
    "Aimer automatiquement lors du téléchargement de l'original",
  includePossiblySensitiveDownloads:
    "Inclure les posts possibly_sensitive dans le dossier sensible",
  includePossiblySensitiveDownloadsDesc:
    "Enregistre également les images des posts marqués uniquement par possibly_sensitive (sans avertissement par média) dans le dossier des médias sensibles.",
  badgeExtreme: "EXTRÊME",
  badgeNsfw: "NSFW",
  badgeSensitive: "SENSIBLE",
  badgePotential: "POTENTIEL",
  badgeGif: "GIF",
  gifDownloadFormat: "Format de téléchargement GIF",
  gifDownloadFormatDesc:
    "Choisissez de convertir les GIF X en fichiers .gif animés ou d'enregistrer le fichier .mp4 original.",
  gifDownloadFormatGif: "GIF (animé)",
  gifDownloadFormatMp4: "MP4 (original)",
} satisfies Messages;
