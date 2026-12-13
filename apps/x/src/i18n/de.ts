import type { Messages } from "@previewer/core/i18n";

export default {
  favorite: "Gefällt mir",
  hideFavorited: "Gefällt-mir-Beiträge ausblenden",
  showFavoriteCount: "Anzahl der Gefällt-mir-Angaben anzeigen",
  tags: "Hashtags",
  autoFavoriteOnDownload:
    "Beim Original-Download automatisch mit „Gefällt mir“ markieren",
  includePossiblySensitiveDownloads:
    "possibly_sensitive-Beiträge ebenfalls im sensiblen Ordner speichern",
  includePossiblySensitiveDownloadsDesc:
    "Speichert auch Beiträge, die nur auf Beitragsebene als possibly_sensitive markiert sind (ohne medienbezogene Warnung), im Ordner für sensible Medien.",
  badgeExtreme: "EXTREM",
  badgeNsfw: "NSFW",
  badgeSensitive: "SENSIBEL",
  badgePotential: "POTENZIELL",
} satisfies Messages;
