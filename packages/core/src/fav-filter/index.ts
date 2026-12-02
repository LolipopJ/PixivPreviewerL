import type { UiHost } from "@previewer/core/host";
import { labelButton } from "@previewer/core/host";
import { hideFavoritesIcon } from "@previewer/core/host/icons";
import type { I18n } from "@previewer/core/i18n";

interface FavoriteFilterAdapter {
  isSupportedPage(url: URL): boolean;
  hideFavoritedItems(): void;
}

export function createFavoriteFilter(
  host: UiHost,
  i18n: I18n,
  adapter: FavoriteFilterAdapter,
  page: Window = window
) {
  const button = host.addDockButton(i18n.t("hideFavorited"), hideFavoritesIcon);
  let previous: string | undefined;
  const refresh = () => {
    const url = page.location.href;
    if (url === previous) return;
    previous = url;
    button.hidden = !adapter.isSupportedPage(new URL(url));
  };

  for (const method of ["pushState", "replaceState"] as const) {
    const original = page.history[method];
    page.history[method] = function (
      ...args: Parameters<History[typeof method]>
    ) {
      original.apply(this, args);
      refresh();
    };
  }
  page.addEventListener("popstate", refresh);
  page.addEventListener("urlchange", refresh);
  button.addEventListener("click", () => {
    refresh();
    if (!button.hidden) adapter.hideFavoritedItems();
  });
  i18n.subscribe(() => labelButton(button, i18n.t("hideFavorited")));
  refresh();
}
