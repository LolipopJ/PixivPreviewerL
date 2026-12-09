import { createI18n } from "@previewer/core/i18n";

import de from "../i18n/de";
import en from "../i18n/en";
import fr from "../i18n/fr";
import ja from "../i18n/ja";
import ko from "../i18n/ko";
import ru from "../i18n/ru";
import zh, { type Messages } from "../i18n/zh";
import zhTw from "../i18n/zh-tw";

function buildCatalog(m: Messages): Record<string, string> {
  return {
    ...m,
    settings: m.settings_title,
    general: m.settings_group_general,
    preview: m.settings_group_preview,
    advanced: m.settings_advancedToggle,
    language: m.settings_field_language_label,
    auto: m.settings_option_languageAuto,
    enablePreview: m.settings_field_enablePreview_label,
    hoverDelay: m.settings_field_previewDelay_label,
    holdDelay: m.settings_field_previewHoldMs_label,
    overlayDelay: m.settings_field_previewLoadingOverlayDelayMs_label,
    downloadNoticeMs: m.settings_field_previewDownloadNoticeMs_label,
    favorite: m.preview_favorite,
    tags: m.preview_tags,
    showFavoriteCount: m.settings_field_showFavoriteCount_label,
    autoFavoriteOnDownload: m.settings_field_autoFavoriteOnDownload_label,
    hideFavorited: m.label_hideFav,
    downloads: m.download_title,
    download: m.preview_original,
    downloaded: m.download_completed,
    previous: m.preview_previous,
    next: m.preview_next,
    close: m.close,
    save: m.settings_save,
    saved: m.settings_saveSuccess,
    restore: m.settings_restoreDefault,
    restoreAll: m.settings_restoreAll,
    undo: m.settings_revertToPrevious,
    unlimited: m.settings_unlimited,
    invalid: m.settings_err_option,
    errRequired: m.settings_err_required,
    errNumber: m.settings_err_number,
    errInteger: m.settings_err_integer,
    errPositive: m.settings_err_positive,
    errNonNegative: m.settings_err_nonNegative,
    errMin: m.settings_err_min,
    errMax: m.settings_err_max,
    errOption: m.settings_err_option,
    saveFailed: m.settings_saveStorageError,
    loading: m.preview_loading,
    downloading: m.download_downloading,
    downloadingHere: m.download_downloadingHere,
    downloadingElsewhere: m.download_downloadingElsewhere,
    failed: m.preview_failed,
    interrupted: m.download_interrupted,
    cancelled: m.download_errorCanceled,
    timeout: m.download_errorTimeout,
    completed: m.download_completed,
    retryable: m.download_retryable,
    cancel: m.download_cancel,
    retry: m.download_retryBtn,
    remove: m.download_removeBtn,
    clearCompleted: m.download_clearCompleted,
    retryAll: m.download_retryAll,
    clearRetryable: m.download_ignoreRetryable,
    noDownloads: m.download_empty,
    restoreField: m.settings_restoreField,
    undoField: m.settings_revertField,
    confirmDiscard: m.settings_confirmDiscard,
    validationFailed: m.settings_validationFailed,
    closeDownloads: m.download_close,
    clearCompletedHelp: m.download_clearCompletedHelp,
    retryFailed: m.download_retryFailed,
    moreActions: m.download_moreActions,
    clearRetryableHelp: m.download_ignoreRetryableHelp,
    downloadList: m.download_list,
    downloadSummary: m.download_summary,
    downloadProgress: m.download_progress,
    abortDownload: m.download_abort,
    retryDownload: m.download_retry,
    removeDownload: m.download_remove,
    downloadFailed: m.download_failed,
    downloadNetworkError: m.download_errorNetwork,
  };
}

const overrides: Record<string, Record<string, string>> = {
  de: buildCatalog(de),
  en: buildCatalog(en),
  fr: buildCatalog(fr),
  ja: buildCatalog(ja),
  ko: buildCatalog(ko),
  ru: buildCatalog(ru),
  "zh-CN": buildCatalog(zh),
  "zh-TW": buildCatalog(zhTw),
};

let overriddenPageLang: string | undefined;

export const pixivI18n = createI18n(
  "auto",
  overrides,
  () =>
    overriddenPageLang ??
    (typeof document !== "undefined"
      ? (document.documentElement?.lang ?? "")
      : "")
);

export function setLocale(preferredLang = "auto", pageLang?: string) {
  overriddenPageLang = pageLang;
  pixivI18n.setLanguage(preferredLang || "auto");
}
