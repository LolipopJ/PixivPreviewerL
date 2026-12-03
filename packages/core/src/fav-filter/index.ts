import type { UiHost } from "@previewer/core/host";
import { labelButton } from "@previewer/core/host";
import { hideFavoritesIcon } from "@previewer/core/host/icons";
import type { I18n } from "@previewer/core/i18n";
import { onUrlChange } from "@previewer/core/infra/navigation";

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

  const stopUrlChange = onUrlChange(refresh, page);
  button.addEventListener("click", () => {
    refresh();
    if (!button.hidden) adapter.hideFavoritedItems();
  });
  i18n.subscribe(() => labelButton(button, i18n.t("hideFavorited")));
  refresh();
  return stopUrlChange;
}
