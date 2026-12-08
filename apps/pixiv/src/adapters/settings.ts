import {
  createSettingsStore,
  type SettingsChangeSource,
} from "@previewer/core/settings";

import { pixivI18n } from "./i18n";
import {
  createPixivSettingsSchema,
  type PixivSettings,
  type PixivSettingsStore,
  validatePixivSettings,
} from "./settings-schema";

export const PIXIV_SETTINGS_NAMESPACE = "pixiv-previewer-l";
const VERSION_STORAGE_KEY = "pixiv-previewer-l.internal.version";

export const pixivSettingsSchema = createPixivSettingsSchema(
  (raw) => raw.trim().toLowerCase() === pixivI18n.t("unlimited").toLowerCase()
);

export type { PixivSettings, PixivSettingsStore };
export { validatePixivSettings };
export type SettingsListener = (
  next: PixivSettings,
  prev: PixivSettings,
  source: SettingsChangeSource
) => void;

export function createPixivSettingsStore(): PixivSettingsStore {
  return createSettingsStore(PIXIV_SETTINGS_NAMESPACE, pixivSettingsSchema);
}

let activeStore: PixivSettingsStore | undefined;

export function getSettingsStore(): PixivSettingsStore {
  if (!activeStore) {
    activeStore = createPixivSettingsStore();
    pixivI18n.setLanguage(activeStore.value.language);
    activeStore.subscribe((next, prev) => {
      if (next.language !== prev.language) {
        pixivI18n.setLanguage(next.language);
      }
    });
  }
  return activeStore;
}

export function getSettings(): PixivSettings {
  return getSettingsStore().value;
}

export function subscribeSettings(listener: SettingsListener) {
  return getSettingsStore().subscribe(listener);
}

export function getStoredVersion(): string | undefined {
  const version = GM_getValues<Record<string, unknown>>([VERSION_STORAGE_KEY])[
    VERSION_STORAGE_KEY
  ];
  return typeof version === "string" ? version : undefined;
}

export function setStoredVersion(version: string) {
  GM_setValues({ [VERSION_STORAGE_KEY]: version });
}
