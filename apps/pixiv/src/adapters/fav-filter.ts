import { createFavoriteFilter } from "@previewer/core/fav-filter";
import type { UiHost } from "@previewer/core/host";

import { pixivI18n } from "./i18n";

export function hideFavoritedArtworks(doc: Document = document) {
  const view = doc.defaultView ?? window;
  for (const svg of doc.querySelectorAll("svg")) {
    if (view.getComputedStyle(svg).color !== "rgb(255, 64, 96)") continue;
    const item = svg.closest<HTMLElement>("li, div.col-span-2");
    if (!item) continue;
    item.hidden = true;
    item.style.setProperty("display", "none", "important");
    item.dataset.ppFavHidden = "true";
  }
}

export function mountPixivFavoriteFilter(host: UiHost) {
  createFavoriteFilter(
    host,
    pixivI18n,
    {
      isSupportedPage: () => true,
      hideFavoritedItems: () => hideFavoritedArtworks(),
    },
    unsafeWindow
  );
}
