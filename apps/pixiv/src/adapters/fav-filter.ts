import { createFavoriteFilter } from "@previewer/core/fav-filter";
import type { UiHost } from "@previewer/core/host";

import { pixivI18n } from "./i18n";

export function hideFavoritedArtworks(doc: Document = document) {
  const view = doc.defaultView ?? window;
  const itemsToHide = new Set<HTMLElement>();
  for (const svg of doc.querySelectorAll("li svg, div.col-span-2 svg")) {
    const item = svg.closest<HTMLElement>("li, div.col-span-2");
    if (!item || item.dataset.ppFavHidden === "true" || itemsToHide.has(item))
      continue;
    if (view.getComputedStyle(svg).color !== "rgb(255, 64, 96)") continue;
    itemsToHide.add(item);
  }
  for (const item of itemsToHide) {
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
