import type { UiHost } from "@previewer/core/host";
import { labelButton } from "@previewer/core/host";
import { backToTopIcon } from "@previewer/core/host/icons";
import type { I18n } from "@previewer/core/i18n";
import { rafThrottle } from "@previewer/core/infra/debounce";

const enableAfter = 400;

export function createBackToTop(
  host: UiHost,
  i18n: I18n,
  page: Window = window
) {
  const button = host.addDockButton(i18n.t("backToTop"), backToTopIcon);
  const reduceMotion = page.matchMedia("(prefers-reduced-motion: reduce)");
  button.disabled = true;

  const refresh = () => {
    const disabled = page.scrollY < enableAfter;
    if (button.disabled !== disabled) button.disabled = disabled;
  };
  const scheduleRefresh = rafThrottle(refresh, page);

  button.addEventListener("click", () => {
    page.scrollTo({
      top: 0,
      behavior: reduceMotion.matches ? "auto" : "smooth",
    });
  });
  i18n.subscribe(() => labelButton(button, i18n.t("backToTop")));
  page.addEventListener("scroll", scheduleRefresh, { passive: true });
  refresh();
}
