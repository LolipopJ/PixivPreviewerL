// ==UserScript==
// @name                Pixiv Previewer L
// @name:zh-CN          Pixiv Previewer L
// @name:zh-TW          Pixiv Previewer L
// @name:ja             Pixiv Previewer L
// @name:ko             Pixiv Previewer L
// @name:ru             Pixiv Previewer L
// @name:de             Pixiv Previewer L
// @name:fr             Pixiv Previewer L
// @namespace           https://github.com/LolipopJ/PixivPreviewer
// @version             1.10.2-20261202
// @description         Pixiv userscript to preview illustrations, manga, and Ugoira on hover. Supports sorting by bookmarks, original image downloads with progress tracking, hiding bookmarked artworks, and local tag management.
// @description:zh-CN   Pixiv 油猴脚本。鼠标悬停即可预览插画、漫画和动图。支持按收藏数排序、原图下载与进度追踪、隐藏已收藏作品和本地标签管理。
// @description:zh-TW   Pixiv 油猴腳本。滑鼠懸停即可預覽插畫、漫畫與動圖。支援依收藏數排序、原圖下載與進度追蹤、隱藏已收藏作品和本地標籤管理。
// @description:ja      pixiv ユーザースクリプト。ホバーでイラスト・マンガ・うごイラをプレビュー。ブックマーク数順の並べ替え、原寸画像のダウンロードと進捗管理、ブックマーク済み作品の非表示、ローカルタグ管理に対応。
// @description:ko      픽시브 유저스크립트. 마우스 오버로 일러스트·만화·우고이라를 미리보기. 북마크 수순 정렬, 원본 이미지 다운로드 및 진행률 추적, 북마크한 작품 숨기기, 로컬 태그 관리 지원.
// @description:ru      Пользовательский скрипт для Pixiv: предпросмотр иллюстраций, манги и угоира при наведении. Поддерживает сортировку по закладкам, скачивание оригиналов с отслеживанием прогресса, скрытие добавленных в закладки работ и локальное управление тегами.
// @description:de      Pixiv-Userscript für die Vorschau von Illustrationen, Manga und Ugoira beim Überfahren mit der Maus. Unterstützt Sortierung nach Lesezeichen, Original-Downloads mit Fortschrittsverfolgung, Ausblenden gespeicherter Werke und lokale Tag-Verwaltung.
// @description:fr      Script utilisateur Pixiv pour prévisualiser illustrations, mangas et ugoira au survol. Prend en charge le tri par favoris, le téléchargement d'images originales avec suivi de progression, le masquage des œuvres en favoris et la gestion locale des tags.
// @author              Ocrosoft, LolipopJ
// @license             GPL-3.0-only
// @homepageURL         https://github.com/LolipopJ/PixivPreviewer
// @supportURL          https://github.com/LolipopJ/PixivPreviewerL/issues
// @updateURL           https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/pixiv/dist/pixiv-previewer-l.user.js
// @downloadURL         https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/pixiv/dist/pixiv-previewer-l.user.js
// @compatible          chrome 107+
// @match               *://www.pixiv.net/*
// @grant               GM_getValue
// @grant               GM_setValue
// @grant               GM_addValueChangeListener
// @grant               window.onurlchange
// @grant               GM_registerMenuCommand
// @grant               GM.xmlHttpRequest
// @grant               GM_download
// @grant               unsafeWindow
// @icon                https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=32&url=https://www.pixiv.net
// @icon64              https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=64&url=https://www.pixiv.net
// @require             https://update.greasyfork.org/scripts/515994/1478507/gh_2215_make_GM_xhr_more_parallel_again.js
// @require             https://code.jquery.com/jquery-4.0.0.min.js
// @require             https://code.jquery.com/jquery-migrate-4.0.2.min.js
// @run-at              document-start
// ==/UserScript==
// src/enums/index.ts
/** 插画（漫画）作品排序类型 */
let IllustSortType = /* @__PURE__ */ function(IllustSortType) {
	/** @link https://www.pixiv.net/tags/%E5%A4%A9%E7%AB%A5%E3%82%A2%E3%83%AA%E3%82%B9/artworks */
	IllustSortType[IllustSortType["TAG_ARTWORK"] = 0] = "TAG_ARTWORK";
	/** @link https://www.pixiv.net/tags/%E5%A4%A9%E7%AB%A5%E3%82%A2%E3%83%AA%E3%82%B9/illustrations */
	IllustSortType[IllustSortType["TAG_ILLUST"] = 1] = "TAG_ILLUST";
	/** @link https://www.pixiv.net/tags/%E5%A4%A9%E7%AB%A5%E3%82%A2%E3%83%AA%E3%82%B9/manga */
	IllustSortType[IllustSortType["TAG_MANGA"] = 2] = "TAG_MANGA";
	/** @link https://www.pixiv.net/search?q=%E5%A4%A9%E7%AB%A5%E3%82%A2%E3%83%AA%E3%82%B9&s_mode=tag&type=illust_ugoira */
	IllustSortType[IllustSortType["SEARCH_ILLUST"] = 3] = "SEARCH_ILLUST";
	/** @link https://www.pixiv.net/search?q=%E5%A4%A9%E7%AB%A5%E3%82%A2%E3%83%AA%E3%82%B9&s_mode=tag&type=manga */
	IllustSortType[IllustSortType["SEARCH_MANGA"] = 4] = "SEARCH_MANGA";
	/** @link https://www.pixiv.net/bookmark_new_illust.php */
	IllustSortType[IllustSortType["BOOKMARK_NEW"] = 5] = "BOOKMARK_NEW";
	/** @link https://www.pixiv.net/bookmark_new_illust_r18.php */
	IllustSortType[IllustSortType["BOOKMARK_NEW_R18"] = 6] = "BOOKMARK_NEW_R18";
	/** @link https://www.pixiv.net/users/333556/artworks */
	IllustSortType[IllustSortType["USER_ARTWORK"] = 7] = "USER_ARTWORK";
	/** @link https://www.pixiv.net/users/333556/illustrations */
	IllustSortType[IllustSortType["USER_ILLUST"] = 8] = "USER_ILLUST";
	/** @link https://www.pixiv.net/users/49906039/manga */
	IllustSortType[IllustSortType["USER_MANGA"] = 9] = "USER_MANGA";
	/** @link https://www.pixiv.net/users/17435436/bookmarks/artworks */
	IllustSortType[IllustSortType["USER_BOOKMARK"] = 10] = "USER_BOOKMARK";
	return IllustSortType;
}({});

// src/constants/index.ts
/** 版本号，发生改变时将会弹窗 */
const g_version = "1.10.2";
/** 默认设置 */
const g_defaultSettings = {
	language: "auto",
	enablePreview: true,
	enableAnimePreview: true,
	previewDelay: 300,
	linkBlank: true,
	previewHoldMs: 300,
	previewLoadingOverlayDelayMs: 120,
	previewDownloadNoticeMs: 3e3,
	enableLocalTags: true,
	localTagPopoverShowDelayMs: 200,
	localTagPopoverHideDelayMs: 180,
	previewPreloadCount: 5,
	previewCacheMaxEntries: 100,
	previewDetailsMaxStaleMs: 864e5,
	illustrationMutableCacheTtlMs: 216e5,
	illustrationStaticCacheTtlMs: 2592e6,
	illustrationCacheMaxEntries: 5e3,
	newIllustrationNoCacheMs: 36e5,
	illustPagesCacheTtlMs: 6048e5,
	illustPagesCacheMaxEntries: 1500,
	userIllustrationsCacheTtlMs: 108e5,
	ugoiraCacheTtlMs: 6048e5,
	ugoiraCacheMaxEntries: 20,
	ugoiraCacheMaxBytes: 67108864,
	localTagMetadataCacheTtlMs: 2592e6,
	tagTranslationCacheTtlMs: 6048e5,
	tagTranslationCacheMaxEntries: 2e3,
	completedDownloadsMaxEntries: 200,
	retryableDownloadsMaxEntries: 200,
	downloadProgressPersistMs: 1e3,
	downloadHeartbeatMs: 15e3,
	downloadOwnerTimeoutMs: 18e4,
	requestRetryIntervalMs: 1e4,
	requestMaxAttempts: null,
	tagRequestTimeoutMs: 1e4,
	ugoiraChunkBytes: 3e5,
	ugoiraTrailerBytes: 3e4,
	databaseOpenTimeoutMs: 1e4,
	domProbeIntervalMs: 300,
	domProbeMaxAttempts: 10,
	toolbarProbeIntervalMs: 200,
	toolbarProbeMaxAttempts: 25,
	localTagRenderDebounceMs: 100,
	localTagPersistDelayMs: 500,
	cacheCleanupIdleTimeoutMs: 3e3,
	pageCount: 2,
	favFilter: 500,
	orderType: 0,
	aiFilter: false,
	aiAssistedFilter: false,
	hideFavorite: true,
	hideByTag: false,
	hideByTagList: "",
	version: g_version
};
/** 加载中占位图片 */
const g_loadingImage = "https://pp-1252089172.cos.ap-chengdu.myqcloud.com/loading.gif";
/** 工具栏 ID */
const TOOLBAR_ID = "pp-toolbar";
/** 排序按钮 ID */
const SORT_BUTTON_ID = "pp-sort";
/** 排序事件名称 */
const SORT_EVENT_NAME = "PIXIV_PREVIEWER_RUN_SORT";
/** 下一页按钮 ID */
const SORT_NEXT_PAGE_BUTTON_ID = "pp-sort-next-page";
/** 下一页事件名称 */
const SORT_NEXT_PAGE_EVENT_NAME = "PIXIV_PREVIEWER_JUMP_TO_NEXT_PAGE";
/** 隐藏已收藏作品按钮 */
const HIDE_FAVORITES_BUTTON_ID = "pp-hide-favorites";
/** 各模块注入的 `<style>` 节点 ID，用于避免重复注入 */
const PREVIEW_STYLE_ID = "pp-preview-styles";
const LOCAL_TAGS_STYLE_ID = "pp-local-tags-styles";
const DOWNLOADS_STYLE_ID = "pp-downloads-styles";
const SETTINGS_STYLE_ID = "pp-settings-styles";
const UPGRADE_STYLE_ID = "pp-upgrade-styles";
/** R18G 作品原图下载目录 */
const R18G_DOWNLOAD_DIRECTORY = "r18-g";
/** R18 标签列表，全小写 */
const R18_TAGS = ["r-18", "r18"];
/** R18G 标签列表，全小写 */
const R18G_TAGS = ["r-18g", "r18g"];
/** AI 辅助标签列表，全小写 */
const AI_ASSISTED_TAGS = [
	"aiイラスト",
	"ai-generated",
	"ai-assisted",
	"ai-shoujo",
	"ai生成",
	"ai輔助",
	"ai辅助",
	"ai加筆",
	"ai加笔",
	"ai绘图",
	"ai繪圖"
];
/** 动图标签列表，全小写 */
const UGOIRA_TAGS = [
	"うごイラ",
	"ugoira",
	"动图",
	"動圖"
];

// src/utils/logger.ts
var ILog = class {
	prefix = "%c Pixiv Preview";
	v(...values) {
		console.log(this.prefix + " [VERBOSE] ", "color:#333 ;background-color: #fff", ...values);
	}
	i(...infos) {
		console.info(this.prefix + " [INFO] ", "color:#333 ;background-color: #fff;", ...infos);
	}
	w(...warnings) {
		console.warn(this.prefix + " [WARNING] ", "color:#111 ;background-color:#ffa500;", ...warnings);
	}
	e(...errors) {
		console.error(this.prefix + " [ERROR] ", "color:#111 ;background-color:#ff0000;", ...errors);
	}
	d(...data) {
		console.log(this.prefix + " [DATA] ", "color:#333 ;background-color: #fff;", ...data);
	}
};
const iLog = new ILog();
function DoLog(level = 3, ...msgOrElement) {
	switch (level) {
		case 1:
			iLog.e(...msgOrElement);
			break;
		case 2:
			iLog.w(...msgOrElement);
			break;
		case 3:
			iLog.i(...msgOrElement);
			break;
		case 4:
		case 0:
		default: iLog.v(...msgOrElement);
	}
}

// src/i18n/de.ts
var de_default = {
	install_title: "Willkommen bei Pixiv Previewer L v%1",
	upgrade_body: "<p>Dieses Skript basiert auf %1 und wurde an die Bedürfnisse des Entwicklers angepasst. Vorschläge für das Originalskript können auf der %2 oder als %3 eingereicht werden.</p><p>Änderungen an diesem Skript finden Sie im %4.</p>",
	upgrade_feedback: "Greasy-Fork-Feedback-Seite",
	upgrade_issue: "GitHub-Issue",
	upgrade_versions: "Versionsverlauf",
	close: "Schließen",
	setting_clearFollowingCache: "Cache leeren",
	setting_clearFollowingCacheHelp: "Werkdetails, Bildseiten, Ugoira-Frames und Tag-Informationen sind lokal zwischengespeichert. Nach dem Leeren werden sie bei Bedarf erneut abgerufen.\n\nCache wirklich leeren?",
	setting_followingCacheCleared: "Cache geleert. Bitte laden Sie die Seite neu.",
	setting_clearCacheFailed: "Einige zwischengespeicherte Daten konnten nicht gelöscht werden. Bitte versuchen Sie es später erneut.",
	cache_usage: "Cache-Nutzung",
	cache_usageHelp: "Werkdetails: %1 · Bildseiten: %2 · Ugoira-Frames: %3 (%4) · Tag-Übersetzungen: %5",
	label_sort: "Werke sortieren",
	label_sorting: "Werke werden sortiert",
	label_nextPage: "Zur nächsten Seite",
	label_hideFav: "Gespeicherte Werke ausblenden",
	sort_failed: "Werke konnten nicht sortiert werden",
	sort_listMissing: "Die zu sortierende Werkliste wurde nicht gefunden.",
	sort_listAmbiguous: "Es wurden %1 Werklisten gefunden. Die zu sortierende Liste ist nicht eindeutig.",
	sort_nextPageNotReady: "Die Werkliste auf der nächsten Seite wurde nicht vollständig geladen.",
	sort_emptyWorksPage: "Pixiv hat für Seite %1 eine leere Werkliste zurückgegeben. Die Sortierung wurde abgebrochen.",
	sort_invalidWorksResponse: "Pixiv hat die Werkliste in einem unerwarteten Format zurückgegeben.",
	sort_reportIssue: "Problem auf GitHub melden",
	sort_rateLimited: "Anfragelimit bei Pixiv (HTTP 429)",
	sort_rateLimitHelp: "Pixiv hat einige Sortieranfragen begrenzt. Du kannst auf weitere Versuche warten oder die Sortierung abbrechen.",
	sort_rateLimitRetry: "Wiederholungsversuch %1 läuft.",
	sort_abort: "Sortierung abbrechen",
	sort_bookmark: "Werk als Lesezeichen speichern",
	sort_removeBookmark: "Lesezeichen entfernen",
	sort_bookmarkFailed: "Lesezeichen konnte nicht geändert werden",
	sort_bookmarkSignIn: "Melde dich bei Pixiv an, um Werke als Lesezeichen zu speichern.",
	sort_bookmarkUnconfirmed: "Pixiv hat keine Lesezeichen-ID zurückgegeben.",
	sort_getUserWorks: "Werke dieses Nutzers werden geladen…",
	sort_getWorks: "Werke auf Seite %1 werden geladen…",
	sort_retryWorks: "Seite %1 wird erneut geladen (Versuch %2)…",
	sort_getDetails: "Werkdetails werden geladen (%1/%2)…",
	sort_filtering: "Werke werden gefiltert…",
	sort_sorting: "Ergebnisse werden sortiert…",
	preview_original: "Original",
	preview_ugoira: "Ugoira",
	artwork_aiGenerated: "KI-generiert",
	artwork_aiAssisted: "KI-gestützt",
	download_title: "Download-Verlauf",
	download_close: "Download-Verlauf schließen",
	download_clearCompleted: "Abgeschlossene leeren",
	download_clearCompletedHelp: "Abgeschlossene Download-Einträge entfernen",
	download_retryFailed: "Fehlgeschlagene wiederholen",
	download_moreActions: "Weitere Aktionen",
	download_ignoreRetryable: "Ausstehende Wiederholungen verwerfen",
	download_ignoreRetryableHelp: "Alle fehlgeschlagenen und unterbrochenen Download-Einträge entfernen",
	download_list: "Bild-Downloads",
	download_empty: "Noch keine Downloads. Klicken Sie in der Vorschau auf „Original“, um einen Download zu starten.",
	download_summary: "%1 aktiv · %2 abgeschlossen · %3 ausstehend",
	download_progress: "Download-Fortschritt für %1",
	download_abort: "Download von %1 abbrechen",
	download_retry: "Download von %1 wiederholen",
	download_remove: "Eintrag für %1 entfernen",
	download_downloading: "Wird geladen",
	download_downloadingHere: "Wird geladen %1",
	download_downloadingElsewhere: "Lädt in anderem Tab %1",
	download_completed: "Heruntergeladen",
	download_interrupted: "Download unterbrochen. Auf Wiederholen klicken, um erneut zu laden.",
	download_failed: "Download fehlgeschlagen: %1",
	download_errorNetwork: "Netzwerkfehler",
	download_errorTimeout: "Zeitüberschreitung beim Download",
	download_errorCanceled: "Download abgebrochen",
	tag_details: "Tag-Details",
	tag_openPreview: "Vorgeschautes Werk in neuem Tab öffnen",
	tag_adding: "Wird hinzugefügt…",
	tag_addFailed: "Tag konnte nicht hinzugefügt werden. Zum Wiederholen klicken.",
	tag_add: "Zu lokalen Tags hinzufügen",
	tag_total: "Illustrationen und Manga gesamt: %1",
	tag_totalAdded: "Illustrationen und Manga gesamt: %1 (+%2)",
	tag_totalRemoved: "Illustrationen und Manga gesamt: %1 (-%2)",
	tag_loadingDetails: "Tag-Details werden geladen…",
	tag_noDescription: "Keine Tag-Beschreibung",
	tag_thumbnail: "Vorschaubild für %1",
	tag_loadFailed: "Tag-Details konnten nicht geladen werden. Zum Wiederholen erneut über den Tag fahren.",
	tag_manage: "Lokale Tags verwalten",
	tag_autoSort: "Automatisch sortieren (häufigste zuerst)",
	tag_empty: "Noch keine lokalen Tags. Fahren Sie über einen beliebigen Tag und wählen Sie „Zu lokalen Tags hinzufügen“.",
	tag_visits: "Aufrufe: %1",
	tag_dragSort: "Zum Sortieren ziehen",
	tag_reorder: "%1 neu anordnen",
	tag_labelPlaceholder: "Spitznamen eingeben",
	tag_label: "Anzeigename für %1",
	tag_saveLabel: "Spitznamen speichern",
	tag_moveUp: "Nach oben",
	tag_moveDown: "Nach unten",
	tag_moveUpNamed: "%1 nach oben",
	tag_moveDownNamed: "%1 nach unten",
	tag_remove: "%1 entfernen",
	settings_title: "Einstellungen",
	settings_save: "Speichern",
	settings_restoreDefault: "Standard",
	settings_revertToPrevious: "Änderung verwerfen",
	settings_restoreField: "Standard für %1 wiederherstellen",
	settings_revertField: "Änderungen an %1 verwerfen",
	settings_restoreAll: "Alle zurücksetzen",
	settings_confirmDiscard: "Es gibt ungespeicherte Änderungen. Schließen und Änderungen verwerfen?",
	settings_saveSuccess: "Einstellungen gespeichert und angewendet.",
	settings_saveFailed: "Einstellungen konnten nicht gespeichert werden (%1)",
	settings_saveStorageError: "Schreiben in den lokalen Speicher fehlgeschlagen. Einstellungen unverändert.",
	settings_validationFailed: "Ungültiger Wert für %1 (%2)",
	settings_group_general: "Allgemein",
	settings_group_preview: "Werkvorschau",
	settings_group_sort: "Werksortierung",
	settings_group_localTags: "Lokale Tags",
	settings_advancedToggle: "Erweiterte Einstellungen",
	settings_group_cache: "Cache",
	settings_group_download: "Downloads",
	settings_group_network: "Netzwerk",
	settings_group_scheduling: "Zeitplanung",
	settings_unit_ms: "ms",
	settings_unit_s: "s",
	settings_unit_hour: "Std.",
	settings_unit_day: "Tage",
	settings_unit_pages: "Seiten",
	settings_unit_bookmarks: "Lesezeichen",
	settings_unit_images: "Bilder",
	settings_unit_entries: "Einträge",
	settings_unit_works: "Werke",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "Bytes",
	settings_unit_times: "Versuche",
	settings_field_language_label: "Sprache",
	settings_field_language_desc: "Anzeigesprache der Skript-Oberfläche. Folgt standardmäßig der Seitensprache mit Fallback auf Englisch.",
	settings_option_languageAuto: "Seitensprache folgen",
	settings_field_enablePreview_label: "Werkvorschau aktivieren",
	settings_field_enablePreview_desc: "Wenn deaktiviert, werden keine Werk- und Ugoira-Vorschauen angezeigt.",
	settings_field_enableAnimePreview_label: "Ugoira-Vorschau",
	settings_field_enableAnimePreview_desc: "Erfordert, dass die Werkvorschau aktiviert ist.",
	settings_field_previewDelay_label: "Hover-Verzögerung",
	settings_field_previewDelay_desc: "Wartezeit nach dem Überfahren eines Bildes bis zur Anzeige der Vorschau.",
	settings_field_linkBlank_label: "Werke in neuem Tab öffnen",
	settings_field_linkBlank_desc: "Gilt für Werk-Links. Künstler- und Tag-Links bleiben unverändert.",
	settings_field_previewHoldMs_label: "Haltedauer für Einhand-Vorschau",
	settings_field_previewHoldMs_desc: "So lange die Maustaste gedrückt halten, um den Einhand-Vorschaumodus zu aktivieren.",
	settings_field_previewLoadingOverlayDelayMs_label: "Verzögerung des Lade-Overlays",
	settings_field_previewLoadingOverlayDelayMs_desc: "Wartezeit vor Anzeige eines unscharfen Overlays, falls das nächste Bild noch lädt.",
	settings_field_previewDownloadNoticeMs_label: "Anzeigedauer der Download-Bestätigung",
	settings_field_previewDownloadNoticeMs_desc: "Wie lange die Vorschau-Schaltfläche nach erfolgreichem Download den Status anzeigt.",
	settings_field_pageCount_label: "Seiten pro Sortierung",
	settings_field_pageCount_desc: "Weniger Seiten verringern das Risiko, Pixivs Anfragelimits auszulösen.",
	settings_field_favFilter_label: "Mindestanzahl Lesezeichen",
	settings_field_favFilter_desc: "Zeigt in sortierten Ergebnissen nur Werke mit mindestens so vielen Lesezeichen.",
	settings_field_orderType_label: "Sortieren nach",
	settings_field_orderType_desc: "Legt die Reihenfolge der Werke in den sortierten Ergebnissen fest.",
	settings_option_orderByBookmark: "Lesezeichenzahl",
	settings_option_orderByDate: "Veröffentlichungsdatum",
	settings_field_aiFilter_label: "KI-generierte Werke ausblenden",
	settings_field_aiFilter_desc: "Schließt KI-generierte Werke aus den sortierten Ergebnissen aus.",
	settings_field_aiAssistedFilter_label: "KI-gestützte Werke ausblenden",
	settings_field_aiAssistedFilter_desc: "Schließt KI-gestützte Werke aus den sortierten Ergebnissen aus.",
	settings_field_hideFavorite_label: "Gespeicherte Werke ausblenden",
	settings_field_hideFavorite_desc: "Schließt als Lesezeichen gespeicherte Werke aus den sortierten Ergebnissen aus.",
	settings_field_hideByTag_label: "Tag-Filterung aktivieren",
	settings_field_hideByTag_desc: "Schließt Werke mit den angegebenen Tags aus den sortierten Ergebnissen aus.",
	settings_field_hideByTagList_label: "Ausgeschlossene Tags",
	settings_field_hideByTagList_placeholder: "Tags durch Komma (,) getrennt eingeben",
	settings_field_hideByTagList_desc: "Gilt bei aktiver Tag-Filterung. Groß-/Kleinschreibung und Randleerzeichen werden ignoriert.",
	settings_field_enableLocalTags_label: "Lokale Tags aktivieren",
	settings_field_enableLocalTags_desc: "Deaktivieren blendet die Steuerelemente aus und pausiert die Zählung. Gespeicherte Tags bleiben erhalten.",
	settings_field_localTagPopoverShowDelayMs_label: "Öffnungsverzögerung für Tag-Details",
	settings_field_localTagPopoverShowDelayMs_desc: "Wartezeit nach Hover oder Fokus auf einem Tag vor dem Öffnen der Details.",
	settings_field_localTagPopoverHideDelayMs_label: "Schließverzögerung für Tag-Details",
	settings_field_localTagPopoverHideDelayMs_desc: "Wartezeit nach Verlassen des Tags oder Popups vor dem Schließen.",
	settings_field_previewPreloadCount_label: "Vorschau-Vorladefenster",
	settings_field_previewPreloadCount_desc: "Anzahl vorzuladender Bilder inklusive aktueller Seite. Der Cache für dekodierte Bilder fasst das Doppelte.",
	settings_field_previewCacheMaxEntries_label: "Vorschau-Cache-Kapazität im RAM",
	settings_field_previewCacheMaxEntries_desc: "Maximale Einträge im Arbeitsspeicher jeweils für Vorschau-Seiten-URLs und Ugoira-Metadaten.",
	settings_field_previewDetailsMaxStaleMs_label: "Zusätzliche Toleranz für Vorschau-Details",
	settings_field_previewDetailsMaxStaleMs_desc: "Zusätzliche Zeit über die Cache-Laufzeit veränderlicher Werkdetails hinaus.",
	settings_field_illustrationMutableCacheTtlMs_label: "Cache-Laufzeit veränderlicher Werkdetails",
	settings_field_illustrationMutableCacheTtlMs_desc: "Speicherdauer veränderlicher Daten wie Lesezeichenzahl und -status.",
	settings_field_illustrationStaticCacheTtlMs_label: "Cache-Laufzeit statischer Werkdetails",
	settings_field_illustrationStaticCacheTtlMs_desc: "Speicherdauer statischer Daten wie Titel, Tags und Seitenzahl.",
	settings_field_illustrationCacheMaxEntries_label: "Kapazität des Werkdetail-Caches",
	settings_field_illustrationCacheMaxEntries_desc: "Maximale Anzahl an Werkdetail-Einträgen in IndexedDB.",
	settings_field_newIllustrationNoCacheMs_label: "Cache-Sperrfrist für neue Werke",
	settings_field_newIllustrationNoCacheMs_desc: "Details von Werken, die innerhalb dieses Zeitfensters veröffentlicht wurden, nicht cachen.",
	settings_field_illustPagesCacheTtlMs_label: "Cache-Laufzeit für Bildseiten",
	settings_field_illustPagesCacheTtlMs_desc: "Speicherdauer von Bildseiten-URLs in IndexedDB.",
	settings_field_illustPagesCacheMaxEntries_label: "Kapazität des Bildseiten-Caches",
	settings_field_illustPagesCacheMaxEntries_desc: "Maximale Anzahl an Bildseiten-Einträgen in IndexedDB.",
	settings_field_userIllustrationsCacheTtlMs_label: "Cache-Laufzeit für Nutzer-Werklisten",
	settings_field_userIllustrationsCacheTtlMs_desc: "Speicherdauer der Werklisten von Nutzern im Session Storage.",
	settings_field_ugoiraCacheTtlMs_label: "Cache-Laufzeit für Ugoira-Frames",
	settings_field_ugoiraCacheTtlMs_desc: "Speicherdauer von Ugoira-Frames in IndexedDB.",
	settings_field_ugoiraCacheMaxEntries_label: "Werk-Limit im Ugoira-Frame-Cache",
	settings_field_ugoiraCacheMaxEntries_desc: "Maximale Anzahl an Werken, deren Frames in IndexedDB gespeichert werden.",
	settings_field_ugoiraCacheMaxBytes_label: "Größenlimit des Ugoira-Frame-Caches",
	settings_field_ugoiraCacheMaxBytes_desc: "Maximaler Speicherplatz für Ugoira-Frames in IndexedDB (in Bytes eine positive Ganzzahl).",
	settings_field_localTagMetadataCacheTtlMs_label: "Cache-Laufzeit für lokale Tag-Details",
	settings_field_localTagMetadataCacheTtlMs_desc: "Speicherdauer von Beschreibungen und Vorschaubildern lokaler Tags.",
	settings_field_tagTranslationCacheTtlMs_label: "Cache-Laufzeit für Tag-Übersetzungen",
	settings_field_tagTranslationCacheTtlMs_desc: "Speicherdauer chinesischer Tag-Übersetzungen.",
	settings_field_tagTranslationCacheMaxEntries_label: "Kapazität für Tag-Übersetzungen",
	settings_field_tagTranslationCacheMaxEntries_desc: "Mindestens 2 Einträge. Bei Überschreitung werden älteste Einträge auf die abgerundete Hälfte reduziert.",
	settings_field_completedDownloadsMaxEntries_label: "Limit abgeschlossener Downloads",
	settings_field_completedDownloadsMaxEntries_desc: "Entfernt ältere abgeschlossene Einträge über diesem Limit beim Schreiben oder Aktualisieren.",
	settings_field_retryableDownloadsMaxEntries_label: "Limit wiederholbarer Downloads",
	settings_field_retryableDownloadsMaxEntries_desc: "Entfernt ältere fehlgeschlagene oder unterbrochene Einträge über diesem Limit beim Schreiben oder Aktualisieren.",
	settings_field_downloadProgressPersistMs_label: "Speicherintervall für Download-Fortschritt",
	settings_field_downloadProgressPersistMs_desc: "Mindestintervall zwischen Fortschrittsspeicherungen (höchstens das Heartbeat-Intervall).",
	settings_field_downloadHeartbeatMs_label: "Download-Heartbeat-Intervall",
	settings_field_downloadHeartbeatMs_desc: "Intervall für Aktivitätssignale und Unterbrechungsprüfungen (kürzer als das Timeout).",
	settings_field_downloadOwnerTimeoutMs_label: "Timeout für unterbrochene Downloads",
	settings_field_downloadOwnerTimeoutMs_desc: "Markiert einen Download als unterbrochen, wenn er so lange nicht aktualisiert wurde (größer als Heartbeat).",
	settings_field_requestRetryIntervalMs_label: "Anfrage-Wiederholungsintervall",
	settings_field_requestRetryIntervalMs_desc: "Wartezeit zwischen Versuchen (mindestens 1 Sekunde).",
	settings_field_requestMaxAttempts_label: "Maximale Anfrageversuche",
	settings_field_requestMaxAttempts_desc: "Enthält den ersten Versuch. Leer lassen oder „Unbegrenzt“ eingeben, um weiter zu wiederholen.",
	settings_field_requestMaxAttempts_placeholder: "Leer lassen für unbegrenzt",
	settings_unlimited: "Unbegrenzt",
	settings_field_tagRequestTimeoutMs_label: "Timeout für Tag-Anfragen",
	settings_field_tagRequestTimeoutMs_desc: "Zeitlimit je Anfrage für Tag-Details oder Übersetzungen.",
	settings_field_ugoiraChunkBytes_label: "Ugoira-Download-Blockgröße",
	settings_field_ugoiraChunkBytes_desc: "Blockgröße beim stückweisen Laden nicht gecachter Ugoira-Archive (mindestens 65.536 Bytes).",
	settings_field_ugoiraTrailerBytes_label: "Ugoira-ZIP-End-Scan-Größe",
	settings_field_ugoiraTrailerBytes_desc: "Zu lesende Bytes vom Ende einer Ugoira-ZIP-Datei für das Central Directory (mindestens 22 Bytes).",
	settings_field_databaseOpenTimeoutMs_label: "Datenbank-Öffnungs-Timeout",
	settings_field_databaseOpenTimeoutMs_desc: "Maximale Wartezeit auf das Öffnen einer IndexedDB-Verbindung.",
	settings_field_domProbeIntervalMs_label: "DOM-Prüfintervall",
	settings_field_domProbeIntervalMs_desc: "Zeitabstand zwischen Prüfungen auf asynchron geladene Seitenelemente.",
	settings_field_domProbeMaxAttempts_label: "Maximale DOM-Prüfungen",
	settings_field_domProbeMaxAttempts_desc: "Maximale Anzahl an Prüfungen inklusive der ersten.",
	settings_field_toolbarProbeIntervalMs_label: "Toolbar-Prüfintervall",
	settings_field_toolbarProbeIntervalMs_desc: "Zeitabstand zwischen Prüfungen auf die Pixiv-Symbolleiste.",
	settings_field_toolbarProbeMaxAttempts_label: "Maximale Toolbar-Prüfungen",
	settings_field_toolbarProbeMaxAttempts_desc: "Maximale Anzahl an Prüfungen auf die Pixiv-Symbolleiste.",
	settings_field_localTagRenderDebounceMs_label: "Verzögerung der Tag-UI-Aktualisierung",
	settings_field_localTagRenderDebounceMs_desc: "Wartet auf das Abklingen von DOM-Änderungen vor dem Aktualisieren lokaler Tag-Elemente.",
	settings_field_localTagPersistDelayMs_label: "Speicherverzögerung für lokale Tags",
	settings_field_localTagPersistDelayMs_desc: "Wartezeit vor dem gemeinsamen Speichern von Tag-Änderungen; ausstehende Änderungen bleiben erhalten.",
	settings_field_cacheCleanupIdleTimeoutMs_label: "Max. Wartezeit für Leerlauf-Cache-Bereinigung",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "Maximale Wartezeit auf einen Leerlauf-Callback des Browsers zur Cache-Bereinigung.",
	settings_err_required: "Wert eingeben.",
	settings_err_number: "Gültige endliche Zahl eingeben.",
	settings_err_integer: "Ganze Zahl eingeben.",
	settings_err_positive: "Muss größer als 0 sein.",
	settings_err_nonNegative: "Muss mindestens 0 sein.",
	settings_err_min: "Muss mindestens %1 betragen.",
	settings_err_option: "Gültige Option wählen.",
	settings_err_progressExceedsHeartbeat: "Darf höchstens dem Download-Heartbeat-Intervall entsprechen.",
	settings_err_timeoutNotGreaterThanHeartbeat: "Muss länger als das Download-Heartbeat-Intervall sein."
};

// src/i18n/en.ts
var en_default = {
	install_title: "Welcome to Pixiv Previewer L v%1",
	upgrade_body: "<p>This script is based on %1 and adapted to the developer's needs. Share suggestions for the original script on its %2 or by opening a %3.</p><p>See what changed in this script's %4.</p>",
	upgrade_feedback: "Greasy Fork feedback page",
	upgrade_issue: "GitHub issue",
	upgrade_versions: "version history",
	close: "Close",
	setting_clearFollowingCache: "Clear cache",
	setting_clearFollowingCacheHelp: "Artwork details, image pages, Ugoira frames, and tag information are cached locally. Clearing the cache will fetch them again when needed.\n\nClear the cache?",
	setting_followingCacheCleared: "Cache cleared. Please reload the page.",
	setting_clearCacheFailed: "Some cached data could not be cleared. Try again later.",
	cache_usage: "Cache usage",
	cache_usageHelp: "Artwork details: %1 · Image page entries: %2 · Ugoira frame entries: %3 (%4) · Tag translations: %5",
	label_sort: "Sort artworks",
	label_sorting: "Sorting artworks",
	label_nextPage: "Go to the next page",
	label_hideFav: "Hide bookmarked artworks",
	sort_failed: "Could not sort artworks",
	sort_listMissing: "Could not find the artwork list to sort.",
	sort_listAmbiguous: "Found %1 artwork lists. The sort target is ambiguous.",
	sort_nextPageNotReady: "The artwork list on the next page did not finish loading.",
	sort_emptyWorksPage: "Pixiv returned an empty artwork list for page %1. Sorting stopped.",
	sort_invalidWorksResponse: "Pixiv returned artwork list data in an unexpected format.",
	sort_reportIssue: "Report this problem on GitHub",
	sort_rateLimited: "Pixiv rate limit (HTTP 429)",
	sort_rateLimitHelp: "Pixiv limited some sorting requests. You can wait for retries or stop sorting.",
	sort_rateLimitRetry: "Retry attempt %1 is in progress.",
	sort_abort: "Stop sorting",
	sort_bookmark: "Bookmark artwork",
	sort_removeBookmark: "Remove bookmark",
	sort_bookmarkFailed: "Could not update bookmark",
	sort_bookmarkSignIn: "Sign in to Pixiv to bookmark artworks.",
	sort_bookmarkUnconfirmed: "Pixiv did not return a bookmark ID.",
	sort_getUserWorks: "Loading this user's artworks…",
	sort_getWorks: "Loading artworks on page %1…",
	sort_retryWorks: "Retrying page %1 (retry %2)…",
	sort_getDetails: "Loading artwork details (%1/%2)…",
	sort_filtering: "Filtering artworks…",
	sort_sorting: "Sorting results…",
	preview_original: "Original",
	preview_ugoira: "Ugoira",
	artwork_aiGenerated: "AI-generated",
	artwork_aiAssisted: "AI-assisted",
	download_title: "Download history",
	download_close: "Close download history",
	download_clearCompleted: "Clear completed downloads",
	download_clearCompletedHelp: "Clear completed download records",
	download_retryFailed: "Retry all failed downloads",
	download_moreActions: "More actions",
	download_ignoreRetryable: "Dismiss all pending retries",
	download_ignoreRetryableHelp: "Remove all failed and interrupted download records",
	download_list: "Image downloads",
	download_empty: "No downloads yet. Select “Original” in the preview to start a download.",
	download_summary: "%1 downloading · %2 completed · %3 awaiting retry",
	download_progress: "Download progress for %1",
	download_abort: "Stop downloading %1",
	download_retry: "Retry downloading %1",
	download_remove: "Remove the record for %1",
	download_downloading: "Downloading",
	download_downloadingHere: "Downloading %1",
	download_downloadingElsewhere: "Downloading in another tab %1",
	download_completed: "Downloaded",
	download_interrupted: "Download interrupted. Select Retry to download again.",
	download_failed: "Download failed: %1",
	download_errorNetwork: "Network error",
	download_errorTimeout: "Download timed out",
	download_errorCanceled: "Download canceled",
	tag_details: "Tag details",
	tag_openPreview: "Open the previewed artwork in a new tab",
	tag_adding: "Adding…",
	tag_addFailed: "Could not add tag. Select to retry.",
	tag_add: "Add to local tags",
	tag_total: "Total illustrations and manga: %1",
	tag_totalAdded: "Total illustrations and manga: %1 (%2 added)",
	tag_totalRemoved: "Total illustrations and manga: %1 (%2 fewer)",
	tag_loadingDetails: "Loading tag details…",
	tag_noDescription: "No tag description",
	tag_thumbnail: "Thumbnail for %1",
	tag_loadFailed: "Could not load tag details. Hover over the tag again to retry.",
	tag_manage: "Manage local tags",
	tag_autoSort: "Sort automatically (most visited first)",
	tag_empty: "No local tags yet. Hover over any tag and select “Add to local tags”.",
	tag_visits: "Visits: %1",
	tag_dragSort: "Drag to reorder",
	tag_reorder: "Reorder %1",
	tag_labelPlaceholder: "Enter a nickname",
	tag_label: "Display name for %1",
	tag_saveLabel: "Save nickname",
	tag_moveUp: "Move up",
	tag_moveDown: "Move down",
	tag_moveUpNamed: "Move %1 up",
	tag_moveDownNamed: "Move %1 down",
	tag_remove: "Remove %1",
	settings_title: "Settings",
	settings_save: "Save",
	settings_restoreDefault: "Restore default",
	settings_revertToPrevious: "Revert change",
	settings_restoreField: "Restore the default for %1",
	settings_revertField: "Revert changes to %1",
	settings_restoreAll: "Restore all defaults",
	settings_confirmDiscard: "You have unsaved changes. Close and discard them?",
	settings_saveSuccess: "Settings saved and applied.",
	settings_saveFailed: "Could not save settings (%1)",
	settings_saveStorageError: "Could not write to local storage. Your settings are unchanged.",
	settings_validationFailed: "Check the value for %1 (%2)",
	settings_group_general: "General",
	settings_group_preview: "Artwork preview",
	settings_group_sort: "Artwork sorting",
	settings_group_localTags: "Local tags",
	settings_advancedToggle: "Advanced settings",
	settings_group_cache: "Cache",
	settings_group_download: "Downloads",
	settings_group_network: "Network",
	settings_group_scheduling: "Scheduling",
	settings_unit_ms: "ms",
	settings_unit_s: "s",
	settings_unit_hour: "h",
	settings_unit_day: "days",
	settings_unit_pages: "pages",
	settings_unit_bookmarks: "bookmarks",
	settings_unit_images: "images",
	settings_unit_entries: "entries",
	settings_unit_works: "artworks",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "bytes",
	settings_unit_times: "attempts",
	settings_field_language_label: "Language",
	settings_field_language_desc: "Display language for the script UI. Follows the page language by default and falls back to English.",
	settings_option_languageAuto: "Follow page language",
	settings_field_enablePreview_label: "Enable artwork previews",
	settings_field_enablePreview_desc: "When off, artwork and Ugoira previews stop appearing.",
	settings_field_enableAnimePreview_label: "Preview Ugoira",
	settings_field_enableAnimePreview_desc: "Requires artwork previews to be enabled.",
	settings_field_previewDelay_label: "Hover delay",
	settings_field_previewDelay_desc: "Wait this long after hovering over an image before showing the preview.",
	settings_field_linkBlank_label: "Open artworks in a new tab",
	settings_field_linkBlank_desc: "Applies to artwork links. Artist and tag links are unaffected.",
	settings_field_previewHoldMs_label: "Press duration for one-handed preview",
	settings_field_previewHoldMs_desc: "Hold the mouse button this long to enter one-handed preview mode.",
	settings_field_previewLoadingOverlayDelayMs_label: "Page loading overlay delay",
	settings_field_previewLoadingOverlayDelayMs_desc: "Wait this long before showing a blurred overlay if the next image is still loading.",
	settings_field_previewDownloadNoticeMs_label: "Download confirmation duration",
	settings_field_previewDownloadNoticeMs_desc: "How long the preview button shows the download confirmation before its label resets.",
	settings_field_pageCount_label: "Pages per sort",
	settings_field_pageCount_desc: "Use fewer pages to reduce the chance of hitting Pixiv's request limits.",
	settings_field_favFilter_label: "Minimum bookmarks",
	settings_field_favFilter_desc: "Only show artworks with at least this many bookmarks in sorted results.",
	settings_field_orderType_label: "Sort by",
	settings_field_orderType_desc: "Controls the order of artworks in the sorted results.",
	settings_option_orderByBookmark: "Bookmark count",
	settings_option_orderByDate: "Publication date",
	settings_field_aiFilter_label: "Hide AI-generated artworks",
	settings_field_aiFilter_desc: "Exclude AI-generated artworks from sorted results.",
	settings_field_aiAssistedFilter_label: "Hide AI-assisted artworks",
	settings_field_aiAssistedFilter_desc: "Exclude AI-assisted artworks from sorted results.",
	settings_field_hideFavorite_label: "Hide bookmarked artworks",
	settings_field_hideFavorite_desc: "Exclude bookmarked artworks from sorted results.",
	settings_field_hideByTag_label: "Enable tag filtering",
	settings_field_hideByTag_desc: "Exclude artworks with the specified tags from sorted results.",
	settings_field_hideByTagList_label: "Excluded tags",
	settings_field_hideByTagList_placeholder: "Enter tags separated by commas (,)",
	settings_field_hideByTagList_desc: "Applies when tag filtering is enabled. Capitalization and surrounding spaces are ignored.",
	settings_field_enableLocalTags_label: "Enable local tags",
	settings_field_enableLocalTags_desc: "Turning this off hides the local tag controls and pauses tracking. Your saved tags are kept.",
	settings_field_localTagPopoverShowDelayMs_label: "Tag details opening delay",
	settings_field_localTagPopoverShowDelayMs_desc: "Wait this long after hovering over or focusing a tag before showing its details.",
	settings_field_localTagPopoverHideDelayMs_label: "Tag details closing delay",
	settings_field_localTagPopoverHideDelayMs_desc: "Wait this long after leaving the tag or its details before closing the popup.",
	settings_field_previewPreloadCount_label: "Preview preload window",
	settings_field_previewPreloadCount_desc: "Number of images to preload, including the current page. The decoded image cache holds up to twice this count.",
	settings_field_previewCacheMaxEntries_label: "In-memory preview cache capacity",
	settings_field_previewCacheMaxEntries_desc: "Maximum entries each for cached preview page URLs and Ugoira metadata in memory.",
	settings_field_previewDetailsMaxStaleMs_label: "Extra time to reuse cached preview details",
	settings_field_previewDetailsMaxStaleMs_desc: "Additional time beyond the cache lifetime for changing artwork details.",
	settings_field_illustrationMutableCacheTtlMs_label: "Cache lifetime for changing artwork details",
	settings_field_illustrationMutableCacheTtlMs_desc: "How long to cache changing details such as bookmark count and status.",
	settings_field_illustrationStaticCacheTtlMs_label: "Cache lifetime for static artwork details",
	settings_field_illustrationStaticCacheTtlMs_desc: "How long to cache details such as titles, tags, and page counts.",
	settings_field_illustrationCacheMaxEntries_label: "Artwork details cache capacity",
	settings_field_illustrationCacheMaxEntries_desc: "Maximum artwork detail entries in IndexedDB.",
	settings_field_newIllustrationNoCacheMs_label: "Delay before caching new artworks",
	settings_field_newIllustrationNoCacheMs_desc: "Skip caching details for artworks published within this time window.",
	settings_field_illustPagesCacheTtlMs_label: "Image page cache lifetime",
	settings_field_illustPagesCacheTtlMs_desc: "How long to cache image page URLs in IndexedDB.",
	settings_field_illustPagesCacheMaxEntries_label: "Image page cache capacity",
	settings_field_illustPagesCacheMaxEntries_desc: "Maximum image page entries in IndexedDB.",
	settings_field_userIllustrationsCacheTtlMs_label: "User artwork list cache lifetime",
	settings_field_userIllustrationsCacheTtlMs_desc: "How long to cache users' artwork lists in session storage.",
	settings_field_ugoiraCacheTtlMs_label: "Ugoira frame cache lifetime",
	settings_field_ugoiraCacheTtlMs_desc: "How long to cache Ugoira frames in IndexedDB.",
	settings_field_ugoiraCacheMaxEntries_label: "Ugoira frame cache capacity",
	settings_field_ugoiraCacheMaxEntries_desc: "Maximum artworks whose frames are cached in IndexedDB.",
	settings_field_ugoiraCacheMaxBytes_label: "Ugoira frame cache size limit",
	settings_field_ugoiraCacheMaxBytes_desc: "Maximum space for Ugoira frames in IndexedDB. Must convert to a positive whole number of bytes.",
	settings_field_localTagMetadataCacheTtlMs_label: "Local tag details cache lifetime",
	settings_field_localTagMetadataCacheTtlMs_desc: "How long to cache local tag descriptions and thumbnails.",
	settings_field_tagTranslationCacheTtlMs_label: "Tag translation cache lifetime",
	settings_field_tagTranslationCacheTtlMs_desc: "How long to cache Chinese tag translations.",
	settings_field_tagTranslationCacheMaxEntries_label: "Tag translation cache capacity",
	settings_field_tagTranslationCacheMaxEntries_desc: "At least 2 entries. When full, evict the oldest entries up to half the capacity, rounded down.",
	settings_field_completedDownloadsMaxEntries_label: "Completed download record limit",
	settings_field_completedDownloadsMaxEntries_desc: "When records are written or updated, drop older completed records above this limit.",
	settings_field_retryableDownloadsMaxEntries_label: "Retryable download record limit",
	settings_field_retryableDownloadsMaxEntries_desc: "When records are written or updated, drop older failed or interrupted records above this limit.",
	settings_field_downloadProgressPersistMs_label: "Download progress save interval",
	settings_field_downloadProgressPersistMs_desc: "Minimum interval between progress saves to shared storage. It must be at most the heartbeat interval.",
	settings_field_downloadHeartbeatMs_label: "Download heartbeat interval",
	settings_field_downloadHeartbeatMs_desc: "How often to signal active downloads and check for interruptions. It must be shorter than the interruption timeout.",
	settings_field_downloadOwnerTimeoutMs_label: "Download interruption timeout",
	settings_field_downloadOwnerTimeoutMs_desc: "Mark a download as interrupted if it has not updated for this long. It must exceed the heartbeat interval.",
	settings_field_requestRetryIntervalMs_label: "Request retry interval",
	settings_field_requestRetryIntervalMs_desc: "Wait between attempts (at least 1 second).",
	settings_field_requestMaxAttempts_label: "Maximum request attempts",
	settings_field_requestMaxAttempts_desc: "Includes the first attempt. Leave blank or enter “Unlimited” to keep retrying.",
	settings_field_requestMaxAttempts_placeholder: "Leave blank for unlimited retries",
	settings_unlimited: "Unlimited",
	settings_field_tagRequestTimeoutMs_label: "Tag request timeout",
	settings_field_tagRequestTimeoutMs_desc: "Timeout for each tag details or translation request.",
	settings_field_ugoiraChunkBytes_label: "Ugoira download chunk size",
	settings_field_ugoiraChunkBytes_desc: "Chunk size when downloading an Ugoira archive whose frames are not cached (at least 65,536 bytes).",
	settings_field_ugoiraTrailerBytes_label: "Ugoira ZIP end scan size",
	settings_field_ugoiraTrailerBytes_desc: "Amount to read from the end of an Ugoira ZIP to find its central directory (at least 22 bytes).",
	settings_field_databaseOpenTimeoutMs_label: "Database open timeout",
	settings_field_databaseOpenTimeoutMs_desc: "Maximum wait for an IndexedDB connection to open.",
	settings_field_domProbeIntervalMs_label: "DOM check interval",
	settings_field_domProbeIntervalMs_desc: "Time between checks for page elements that load asynchronously.",
	settings_field_domProbeMaxAttempts_label: "Maximum DOM checks",
	settings_field_domProbeMaxAttempts_desc: "Maximum number of checks, including the first one.",
	settings_field_toolbarProbeIntervalMs_label: "Toolbar check interval",
	settings_field_toolbarProbeIntervalMs_desc: "Time between checks for Pixiv's toolbar to appear.",
	settings_field_toolbarProbeMaxAttempts_label: "Maximum toolbar checks",
	settings_field_toolbarProbeMaxAttempts_desc: "Maximum number of checks for Pixiv's toolbar.",
	settings_field_localTagRenderDebounceMs_label: "Local tag UI refresh delay",
	settings_field_localTagRenderDebounceMs_desc: "Wait for DOM changes to settle before refreshing local tag controls.",
	settings_field_localTagPersistDelayMs_label: "Local tag save delay",
	settings_field_localTagPersistDelayMs_desc: "Wait before saving tag edits together. Changing this setting keeps unsaved edits queued.",
	settings_field_cacheCleanupIdleTimeoutMs_label: "Maximum wait for idle cache cleanup",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "Maximum wait for an idle browser callback to clean up persistent caches.",
	settings_err_required: "Enter a value.",
	settings_err_number: "Enter a valid, finite number.",
	settings_err_integer: "Enter a whole number.",
	settings_err_positive: "Must be greater than 0.",
	settings_err_nonNegative: "Must be 0 or greater.",
	settings_err_min: "Must be at least %1.",
	settings_err_option: "Choose a valid option.",
	settings_err_progressExceedsHeartbeat: "Must be at most the download heartbeat interval.",
	settings_err_timeoutNotGreaterThanHeartbeat: "Must be longer than the download heartbeat interval."
};

// src/i18n/fr.ts
var fr_default = {
	install_title: "Bienvenue dans Pixiv Previewer L v%1",
	upgrade_body: "<p>Ce script est basé sur %1 et adapté aux besoins du développeur. Partagez vos suggestions pour le script original sur sa %2 ou en ouvrant une %3.</p><p>Consultez les nouveautés dans l'%4 de ce script.</p>",
	upgrade_feedback: "page de retours Greasy Fork",
	upgrade_issue: "issue GitHub",
	upgrade_versions: "historique des versions",
	close: "Fermer",
	setting_clearFollowingCache: "Vider le cache",
	setting_clearFollowingCacheHelp: "Les détails des œuvres, pages d'images, images ugoira et informations sur les tags sont mis en cache localement. Après suppression, ils seront rechargés si nécessaire.\n\nVider le cache ?",
	setting_followingCacheCleared: "Cache vidé. Veuillez recharger la page.",
	setting_clearCacheFailed: "Certaines données en cache n'ont pas pu être supprimées. Réessayez plus tard.",
	cache_usage: "Utilisation du cache",
	cache_usageHelp: "Détails d'œuvres : %1 · Pages d'images : %2 · Images ugoira : %3 (%4) · Traductions de tags : %5",
	label_sort: "Trier les œuvres",
	label_sorting: "Tri des œuvres en cours",
	label_nextPage: "Page suivante",
	label_hideFav: "Masquer les œuvres en favoris",
	sort_failed: "Impossible de trier les œuvres",
	sort_listMissing: "La liste d’œuvres à trier est introuvable.",
	sort_listAmbiguous: "%1 listes d’œuvres ont été trouvées. La liste à trier est ambiguë.",
	sort_nextPageNotReady: "La liste d’œuvres de la page suivante ne s’est pas chargée complètement.",
	sort_emptyWorksPage: "Pixiv a renvoyé une liste d’œuvres vide pour la page %1. Le tri a été arrêté.",
	sort_invalidWorksResponse: "Pixiv a renvoyé les données de la liste d’œuvres dans un format inattendu.",
	sort_reportIssue: "Signaler le problème sur GitHub",
	sort_rateLimited: "Limite de requêtes Pixiv (HTTP 429)",
	sort_rateLimitHelp: "Pixiv a limité certaines requêtes de tri. Vous pouvez attendre les nouvelles tentatives ou arrêter le tri.",
	sort_rateLimitRetry: "Nouvelle tentative n° %1 en cours.",
	sort_abort: "Arrêter le tri",
	sort_bookmark: "Ajouter l’œuvre aux favoris",
	sort_removeBookmark: "Retirer des favoris",
	sort_bookmarkFailed: "Impossible de modifier le favori",
	sort_bookmarkSignIn: "Connectez-vous à Pixiv pour ajouter des œuvres aux favoris.",
	sort_bookmarkUnconfirmed: "Pixiv n’a renvoyé aucun identifiant de favori.",
	sort_getUserWorks: "Chargement des œuvres de cet utilisateur…",
	sort_getWorks: "Chargement des œuvres de la page %1…",
	sort_retryWorks: "Nouvelle tentative pour la page %1 (essai %2)…",
	sort_getDetails: "Chargement des détails (%1/%2)…",
	sort_filtering: "Filtrage des œuvres…",
	sort_sorting: "Tri des résultats…",
	preview_original: "Original",
	preview_ugoira: "Ugoira",
	artwork_aiGenerated: "Généré par IA",
	artwork_aiAssisted: "Assisté par IA",
	download_title: "Historique des téléchargements",
	download_close: "Fermer l'historique des téléchargements",
	download_clearCompleted: "Effacer les terminés",
	download_clearCompletedHelp: "Effacer les enregistrements de téléchargements terminés",
	download_retryFailed: "Réessayer les échecs",
	download_moreActions: "Plus d'actions",
	download_ignoreRetryable: "Ignorer toutes les reprises",
	download_ignoreRetryableHelp: "Supprimer tous les téléchargements échoués ou interrompus",
	download_list: "Téléchargements d'images",
	download_empty: "Aucun téléchargement pour le moment. Sélectionnez « Original » dans l'aperçu pour démarrer.",
	download_summary: "%1 en cours · %2 terminé(s) · %3 en attente",
	download_progress: "Progression du téléchargement pour %1",
	download_abort: "Arrêter le téléchargement de %1",
	download_retry: "Réessayer le téléchargement de %1",
	download_remove: "Supprimer l'entrée pour %1",
	download_downloading: "Téléchargement",
	download_downloadingHere: "Téléchargement %1",
	download_downloadingElsewhere: "Téléchargement dans un autre onglet %1",
	download_completed: "Téléchargé",
	download_interrupted: "Téléchargement interrompu. Cliquez sur Réessayer pour relancer.",
	download_failed: "Échec du téléchargement : %1",
	download_errorNetwork: "Erreur réseau",
	download_errorTimeout: "Délai de téléchargement dépassé",
	download_errorCanceled: "Téléchargement annulé",
	tag_details: "Détails du tag",
	tag_openPreview: "Ouvrir l'œuvre prévisualisée dans un nouvel onglet",
	tag_adding: "Ajout en cours…",
	tag_addFailed: "Impossible d'ajouter le tag. Cliquez pour réessayer.",
	tag_add: "Ajouter aux tags locaux",
	tag_total: "Total illustrations et mangas : %1",
	tag_totalAdded: "Total illustrations et mangas : %1 (+%2)",
	tag_totalRemoved: "Total illustrations et mangas : %1 (-%2)",
	tag_loadingDetails: "Chargement des détails du tag…",
	tag_noDescription: "Aucune description pour ce tag",
	tag_thumbnail: "Miniature pour %1",
	tag_loadFailed: "Impossible de charger les détails du tag. Survolez à nouveau le tag pour réessayer.",
	tag_manage: "Gérer les tags locaux",
	tag_autoSort: "Tri automatique (les plus visités d'abord)",
	tag_empty: "Aucun tag local. Survolez un tag et cliquez sur « Ajouter aux tags locaux ».",
	tag_visits: "Visites : %1",
	tag_dragSort: "Glisser pour réorganiser",
	tag_reorder: "Réorganiser %1",
	tag_labelPlaceholder: "Saisir un surnom",
	tag_label: "Nom affiché pour %1",
	tag_saveLabel: "Enregistrer le surnom",
	tag_moveUp: "Monter",
	tag_moveDown: "Descendre",
	tag_moveUpNamed: "Monter %1",
	tag_moveDownNamed: "Descendre %1",
	tag_remove: "Supprimer %1",
	settings_title: "Paramètres",
	settings_save: "Enregistrer",
	settings_restoreDefault: "Par défaut",
	settings_revertToPrevious: "Annuler la modification",
	settings_restoreField: "Rétablir la valeur par défaut de %1",
	settings_revertField: "Annuler les modifications de %1",
	settings_restoreAll: "Tout réinitialiser",
	settings_confirmDiscard: "Vous avez des modifications non enregistrées. Fermer et les ignorer ?",
	settings_saveSuccess: "Paramètres enregistrés et appliqués.",
	settings_saveFailed: "Impossible d'enregistrer les paramètres (%1)",
	settings_saveStorageError: "Impossible d'écrire dans le stockage local. Vos paramètres sont inchangés.",
	settings_validationFailed: "Vérifiez la valeur de %1 (%2)",
	settings_group_general: "Général",
	settings_group_preview: "Aperçu des œuvres",
	settings_group_sort: "Tri des œuvres",
	settings_group_localTags: "Tags locaux",
	settings_advancedToggle: "Paramètres avancés",
	settings_group_cache: "Cache",
	settings_group_download: "Téléchargements",
	settings_group_network: "Réseau",
	settings_group_scheduling: "Planification",
	settings_unit_ms: "ms",
	settings_unit_s: "s",
	settings_unit_hour: "h",
	settings_unit_day: "jours",
	settings_unit_pages: "pages",
	settings_unit_bookmarks: "favoris",
	settings_unit_images: "images",
	settings_unit_entries: "entrées",
	settings_unit_works: "œuvres",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "octets",
	settings_unit_times: "essais",
	settings_field_language_label: "Langue",
	settings_field_language_desc: "Langue d'affichage de l'interface du script. Suit la langue de la page par défaut avec repli sur l'anglais.",
	settings_option_languageAuto: "Suivre la langue de la page",
	settings_field_enablePreview_label: "Activer l'aperçu des œuvres",
	settings_field_enablePreview_desc: "Une fois désactivé, les aperçus d'œuvres et d'ugoira n'apparaissent plus.",
	settings_field_enableAnimePreview_label: "Aperçu des ugoira",
	settings_field_enableAnimePreview_desc: "Nécessite que l'aperçu des œuvres soit activé.",
	settings_field_previewDelay_label: "Délai au survol",
	settings_field_previewDelay_desc: "Temps d'attente après le survol d'une image avant d'afficher l'aperçu.",
	settings_field_linkBlank_label: "Ouvrir les œuvres dans un nouvel onglet",
	settings_field_linkBlank_desc: "S'applique aux liens d'œuvres. Les liens d'artistes et de tags ne sont pas modifiés.",
	settings_field_previewHoldMs_label: "Durée d'appui pour l'aperçu à une main",
	settings_field_previewHoldMs_desc: "Maintenir le bouton de la souris aussi longtemps pour passer en mode aperçu à une main.",
	settings_field_previewLoadingOverlayDelayMs_label: "Délai de l'écran de chargement de page",
	settings_field_previewLoadingOverlayDelayMs_desc: "Attente avant d'afficher un voile flouté si l'image suivante charge encore.",
	settings_field_previewDownloadNoticeMs_label: "Durée de confirmation du téléchargement",
	settings_field_previewDownloadNoticeMs_desc: "Durée d'affichage de la confirmation sur le bouton d'aperçu avant sa réinitialisation.",
	settings_field_pageCount_label: "Pages par tri",
	settings_field_pageCount_desc: "Moins de pages réduit le risque d'atteindre les limites de requêtes de Pixiv.",
	settings_field_favFilter_label: "Minimum de favoris",
	settings_field_favFilter_desc: "N'afficher dans les résultats triés que les œuvres ayant au moins ce nombre de favoris.",
	settings_field_orderType_label: "Trier par",
	settings_field_orderType_desc: "Détermine l'ordre des œuvres dans les résultats triés.",
	settings_option_orderByBookmark: "Nombre de favoris",
	settings_option_orderByDate: "Date de publication",
	settings_field_aiFilter_label: "Masquer les œuvres générées par IA",
	settings_field_aiFilter_desc: "Exclure les œuvres générées par IA des résultats triés.",
	settings_field_aiAssistedFilter_label: "Masquer les œuvres assistées par IA",
	settings_field_aiAssistedFilter_desc: "Exclure les œuvres assistées par IA des résultats triés.",
	settings_field_hideFavorite_label: "Masquer les œuvres en favoris",
	settings_field_hideFavorite_desc: "Exclure des résultats triés les œuvres déjà ajoutées aux favoris.",
	settings_field_hideByTag_label: "Activer le filtrage par tag",
	settings_field_hideByTag_desc: "Exclure des résultats triés les œuvres portant les tags indiqués.",
	settings_field_hideByTagList_label: "Tags exclus",
	settings_field_hideByTagList_placeholder: "Entrez les tags séparés par des virgules (,)",
	settings_field_hideByTagList_desc: "S'applique lorsque le filtrage par tag est activé. La casse et les espaces autour sont ignorés.",
	settings_field_enableLocalTags_label: "Activer les tags locaux",
	settings_field_enableLocalTags_desc: "La désactivation masque les contrôles de tags locaux et suspend le suivi. Vos tags enregistrés sont conservés.",
	settings_field_localTagPopoverShowDelayMs_label: "Délai d'ouverture des détails de tag",
	settings_field_localTagPopoverShowDelayMs_desc: "Attente après le survol ou le focus d'un tag avant d'afficher ses détails.",
	settings_field_localTagPopoverHideDelayMs_label: "Délai de fermeture des détails de tag",
	settings_field_localTagPopoverHideDelayMs_desc: "Attente après avoir quitté le tag ou ses détails avant de fermer l'infobulle.",
	settings_field_previewPreloadCount_label: "Fenêtre de préchargement d'aperçu",
	settings_field_previewPreloadCount_desc: "Nombre d'images à précharger, page actuelle incluse. Le cache d'images décodées stocke jusqu'au double.",
	settings_field_previewCacheMaxEntries_label: "Capacité du cache d'aperçu en mémoire",
	settings_field_previewCacheMaxEntries_desc: "Nombre maximal d'entrées en mémoire chacun pour les URL de pages d'aperçu et les métadonnées ugoira.",
	settings_field_previewDetailsMaxStaleMs_label: "Délai supplémentaire de réutilisation des détails",
	settings_field_previewDetailsMaxStaleMs_desc: "Temps supplémentaire au-delà de la durée de cache des détails évolutifs d'une œuvre.",
	settings_field_illustrationMutableCacheTtlMs_label: "Durée du cache des détails évolutifs",
	settings_field_illustrationMutableCacheTtlMs_desc: "Durée de mise en cache des données évolutives comme le nombre et l'état de favoris.",
	settings_field_illustrationStaticCacheTtlMs_label: "Durée du cache des détails statiques",
	settings_field_illustrationStaticCacheTtlMs_desc: "Durée de mise en cache des informations comme le titre, les tags et le nombre de pages.",
	settings_field_illustrationCacheMaxEntries_label: "Capacité du cache des détails d'œuvres",
	settings_field_illustrationCacheMaxEntries_desc: "Nombre maximal d'entrées de détails d'œuvres dans IndexedDB.",
	settings_field_newIllustrationNoCacheMs_label: "Délai avant mise en cache des nouvelles œuvres",
	settings_field_newIllustrationNoCacheMs_desc: "Ne pas mettre en cache les détails des œuvres publiées dans cette fenêtre temporelle.",
	settings_field_illustPagesCacheTtlMs_label: "Durée du cache des pages d'images",
	settings_field_illustPagesCacheTtlMs_desc: "Durée de mise en cache des URL de pages d'images dans IndexedDB.",
	settings_field_illustPagesCacheMaxEntries_label: "Capacité du cache des pages d'images",
	settings_field_illustPagesCacheMaxEntries_desc: "Nombre maximal d'entrées de pages d'images dans IndexedDB.",
	settings_field_userIllustrationsCacheTtlMs_label: "Durée du cache des listes d'œuvres utilisateur",
	settings_field_userIllustrationsCacheTtlMs_desc: "Durée de mise en cache des listes d'œuvres des utilisateurs dans Session Storage.",
	settings_field_ugoiraCacheTtlMs_label: "Durée du cache des images ugoira",
	settings_field_ugoiraCacheTtlMs_desc: "Durée de mise en cache des images ugoira dans IndexedDB.",
	settings_field_ugoiraCacheMaxEntries_label: "Capacité du cache d'images ugoira",
	settings_field_ugoiraCacheMaxEntries_desc: "Nombre maximal d'œuvres dont les images sont en cache dans IndexedDB.",
	settings_field_ugoiraCacheMaxBytes_label: "Limite de taille du cache d'images ugoira",
	settings_field_ugoiraCacheMaxBytes_desc: "Espace maximal pour les images ugoira dans IndexedDB (doit correspondre à un entier positif en octets).",
	settings_field_localTagMetadataCacheTtlMs_label: "Durée du cache des détails de tags locaux",
	settings_field_localTagMetadataCacheTtlMs_desc: "Durée de mise en cache des descriptions et miniatures des tags locaux.",
	settings_field_tagTranslationCacheTtlMs_label: "Durée du cache des traductions de tags",
	settings_field_tagTranslationCacheTtlMs_desc: "Durée de mise en cache des traductions chinoises des tags.",
	settings_field_tagTranslationCacheMaxEntries_label: "Capacité du cache des traductions de tags",
	settings_field_tagTranslationCacheMaxEntries_desc: "Au moins 2 entrées. Une fois plein, supprime les plus anciennes jusqu'à la moitié de la capacité (arrondi en dessous).",
	settings_field_completedDownloadsMaxEntries_label: "Limite de téléchargements terminés",
	settings_field_completedDownloadsMaxEntries_desc: "Lors de l'écriture ou mise à jour, supprime les anciens téléchargements terminés dépassant cette limite.",
	settings_field_retryableDownloadsMaxEntries_label: "Limite de téléchargements réessayables",
	settings_field_retryableDownloadsMaxEntries_desc: "Lors de l'écriture ou mise à jour, supprime les anciens échecs ou interruptions dépassant cette limite.",
	settings_field_downloadProgressPersistMs_label: "Intervalle d'enregistrement de progression",
	settings_field_downloadProgressPersistMs_desc: "Intervalle minimal entre deux sauvegardes de progression dans le stockage partagé (au plus l'intervalle de signal).",
	settings_field_downloadHeartbeatMs_label: "Intervalle de signal de téléchargement",
	settings_field_downloadHeartbeatMs_desc: "Fréquence de signalement des téléchargements actifs et de détection des coupures (inférieur au délai d'expiration).",
	settings_field_downloadOwnerTimeoutMs_label: "Délai d'expiration d'interruption",
	settings_field_downloadOwnerTimeoutMs_desc: "Marquer un téléchargement comme interrompu s'il n'a pas été mis à jour depuis ce délai (supérieur au signal).",
	settings_field_requestRetryIntervalMs_label: "Intervalle entre tentatives de requête",
	settings_field_requestRetryIntervalMs_desc: "Attente entre les tentatives (au moins 1 seconde).",
	settings_field_requestMaxAttempts_label: "Nombre maximal de tentatives",
	settings_field_requestMaxAttempts_desc: "Inclut la première tentative. Laissez vide ou saisissez « Illimité » pour continuer à réessayer.",
	settings_field_requestMaxAttempts_placeholder: "Laisser vide si illimité",
	settings_unlimited: "Illimité",
	settings_field_tagRequestTimeoutMs_label: "Délai d'expiration des requêtes de tag",
	settings_field_tagRequestTimeoutMs_desc: "Délai maximal pour chaque requête de détails ou de traduction de tag.",
	settings_field_ugoiraChunkBytes_label: "Taille de bloc ugoira",
	settings_field_ugoiraChunkBytes_desc: "Taille des blocs lors du téléchargement d'une archive ugoira hors cache (au moins 65 536 octets).",
	settings_field_ugoiraTrailerBytes_label: "Taille de lecture fin ZIP ugoira",
	settings_field_ugoiraTrailerBytes_desc: "Volume lu depuis la fin d'un ZIP ugoira pour trouver le répertoire central (au moins 22 octets).",
	settings_field_databaseOpenTimeoutMs_label: "Délai d'ouverture de base de données",
	settings_field_databaseOpenTimeoutMs_desc: "Attente maximale pour l'ouverture d'une connexion IndexedDB.",
	settings_field_domProbeIntervalMs_label: "Intervalle de vérification DOM",
	settings_field_domProbeIntervalMs_desc: "Délai entre les vérifications d'éléments de page chargés de manière asynchrone.",
	settings_field_domProbeMaxAttempts_label: "Nombre maximal de vérifications DOM",
	settings_field_domProbeMaxAttempts_desc: "Nombre maximal de vérifications, première incluse.",
	settings_field_toolbarProbeIntervalMs_label: "Intervalle de vérification de barre d'outils",
	settings_field_toolbarProbeIntervalMs_desc: "Délai entre les vérifications d'apparition de la barre d'outils Pixiv.",
	settings_field_toolbarProbeMaxAttempts_label: "Vérifications maximales de barre d'outils",
	settings_field_toolbarProbeMaxAttempts_desc: "Nombre maximal de vérifications de la barre d'outils Pixiv.",
	settings_field_localTagRenderDebounceMs_label: "Délai de rafraîchissement UI des tags locaux",
	settings_field_localTagRenderDebounceMs_desc: "Attendre la stabilisation du DOM avant de rafraîchir les contrôles des tags locaux.",
	settings_field_localTagPersistDelayMs_label: "Délai d'enregistrement des tags locaux",
	settings_field_localTagPersistDelayMs_desc: "Attente avant d'enregistrer les modifications groupées ; changer ce délai conserve la file en attente.",
	settings_field_cacheCleanupIdleTimeoutMs_label: "Attente max pour le nettoyage en veille",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "Attente maximale d'un rappel d'inactivité du navigateur pour nettoyer les caches persistants.",
	settings_err_required: "Saisissez une valeur.",
	settings_err_number: "Saisissez un nombre fini valide.",
	settings_err_integer: "Saisissez un nombre entier.",
	settings_err_positive: "Doit être supérieur à 0.",
	settings_err_nonNegative: "Doit être supérieur ou égal à 0.",
	settings_err_min: "Doit être d'au moins %1.",
	settings_err_option: "Choisissez une option valide.",
	settings_err_progressExceedsHeartbeat: "Ne doit pas dépasser l'intervalle de signal de téléchargement.",
	settings_err_timeoutNotGreaterThanHeartbeat: "Doit être supérieur à l'intervalle de signal de téléchargement."
};

// src/i18n/ja.ts
var ja_default = {
	install_title: "Pixiv Previewer L v%1 へようこそ",
	upgrade_body: "<p>このスクリプトは、開発者自身の使い方に合わせて %1 を改変したものです。元のスクリプトへのご意見やご提案は %2 または %3 からお寄せください。</p><p>このスクリプトの更新内容は %4 をご覧ください。</p>",
	upgrade_feedback: "Greasy Fork のフィードバックページ",
	upgrade_issue: "GitHub の Issue",
	upgrade_versions: "バージョン履歴",
	close: "閉じる",
	setting_clearFollowingCache: "キャッシュを削除",
	setting_clearFollowingCacheHelp: "作品詳細、各ページの画像情報、うごイラのフレーム、タグ情報をキャッシュしています。削除すると、次回のアクセス時に再取得します。\n\nキャッシュを削除しますか？",
	setting_followingCacheCleared: "キャッシュを削除しました。ページを再読み込みしてください。",
	setting_clearCacheFailed: "一部のキャッシュを削除できませんでした。しばらくしてから再試行してください。",
	cache_usage: "キャッシュ使用状況",
	cache_usageHelp: "作品詳細 %1 件 · ページ画像情報 %2 件 · うごイラフレーム %3 件（%4）· タグ翻訳 %5 件",
	label_sort: "作品を並べ替え",
	label_sorting: "作品を並べ替え中",
	label_nextPage: "次のページへ",
	label_hideFav: "ブックマーク済みの作品を非表示",
	sort_failed: "作品を並べ替えられませんでした",
	sort_listMissing: "並べ替え対象の作品一覧が見つかりませんでした。",
	sort_listAmbiguous: "作品一覧が %1 件見つかったため、並べ替え対象を特定できません。",
	sort_nextPageNotReady: "次のページの作品一覧を読み込めませんでした。",
	sort_emptyWorksPage: "Pixiv から %1 ページ目の作品が返されなかったため、並べ替えを中止しました。",
	sort_invalidWorksResponse: "Pixiv が予期しない形式の作品一覧データを返しました。",
	sort_reportIssue: "GitHub の Issue ページで報告",
	sort_rateLimited: "Pixiv のアクセス制限（HTTP 429）",
	sort_rateLimitHelp: "並べ替え中のリクエストが一部制限されました。再試行を待つか、並べ替えを中止できます。",
	sort_rateLimitRetry: "%1 回目の再試行中です。",
	sort_abort: "並べ替えを中止",
	sort_bookmark: "作品をブックマーク",
	sort_removeBookmark: "ブックマークを解除",
	sort_bookmarkFailed: "ブックマークを変更できませんでした",
	sort_bookmarkSignIn: "作品をブックマークするには Pixiv にログインしてください。",
	sort_bookmarkUnconfirmed: "Pixiv からブックマーク ID が返されませんでした。",
	sort_getUserWorks: "このユーザーの作品を取得中…",
	sort_getWorks: "%1 ページ目の作品を取得中…",
	sort_retryWorks: "%1 ページ目の作品を再取得中（%2 回目）…",
	sort_getDetails: "作品詳細を取得中（%1/%2）…",
	sort_filtering: "作品を絞り込み中…",
	sort_sorting: "絞り込んだ作品を並べ替え中…",
	preview_original: "原寸画像",
	preview_ugoira: "うごイラ",
	artwork_aiGenerated: "AI生成",
	artwork_aiAssisted: "AI補助",
	download_title: "ダウンロード履歴",
	download_close: "ダウンロード履歴を閉じる",
	download_clearCompleted: "完了した履歴を消去",
	download_clearCompletedHelp: "完了したダウンロードの履歴を消去",
	download_retryFailed: "失敗したダウンロードをすべて再試行",
	download_moreActions: "その他の操作",
	download_ignoreRetryable: "再試行待ちの履歴をすべて消去",
	download_ignoreRetryableHelp: "失敗・中断したダウンロードの履歴をすべて消去",
	download_list: "画像ダウンロード一覧",
	download_empty: "ダウンロード履歴はありません。プレビューの「原寸画像」からダウンロードできます。",
	download_summary: "ダウンロード中 %1 件 · 完了 %2 件 · 再試行待ち %3 件",
	download_progress: "%1 のダウンロード進捗",
	download_abort: "%1 のダウンロードを中止",
	download_retry: "%1 のダウンロードを再試行",
	download_remove: "%1 の履歴を削除",
	download_downloading: "ダウンロード中",
	download_downloadingHere: "ダウンロード中 %1",
	download_downloadingElsewhere: "別のタブでダウンロード中 %1",
	download_completed: "ダウンロード済み",
	download_interrupted: "ダウンロードが中断されました。再試行ボタンでもう一度ダウンロードできます。",
	download_failed: "ダウンロードに失敗しました（%1）",
	download_errorNetwork: "ネットワークエラー",
	download_errorTimeout: "ダウンロードがタイムアウトしました",
	download_errorCanceled: "ダウンロードがキャンセルされました",
	tag_details: "タグ詳細",
	tag_openPreview: "プレビュー中の作品を新しいタブで開く",
	tag_adding: "追加中…",
	tag_addFailed: "タグを追加できませんでした。クリックして再試行してください。",
	tag_add: "ローカルタグに追加",
	tag_total: "イラスト・マンガの合計 %1 件",
	tag_totalAdded: "イラスト・マンガの合計 %1 件（%2 件増加）",
	tag_totalRemoved: "イラスト・マンガの合計 %1 件（%2 件減少）",
	tag_loadingDetails: "タグ詳細を読み込み中…",
	tag_noDescription: "タグの説明はありません",
	tag_thumbnail: "%1 のサムネイル",
	tag_loadFailed: "タグ詳細を読み込めませんでした。しばらくしてから、タグにもう一度カーソルを合わせてください。",
	tag_manage: "ローカルタグの管理",
	tag_autoSort: "自動で並べ替え（アクセス回数が多い順）",
	tag_empty: "ローカルタグはまだありません。タグにカーソルを合わせて「ローカルタグに追加」を選んでください。",
	tag_visits: "アクセス %1 回",
	tag_dragSort: "ドラッグして並べ替え",
	tag_reorder: "%1 の順序を変更",
	tag_labelPlaceholder: "覚えやすい名前を入力",
	tag_label: "%1 の表示名",
	tag_saveLabel: "表示名を保存",
	tag_moveUp: "上に移動",
	tag_moveDown: "下に移動",
	tag_moveUpNamed: "%1 を上に移動",
	tag_moveDownNamed: "%1 を下に移動",
	tag_remove: "%1 を削除",
	settings_title: "設定",
	settings_save: "保存",
	settings_restoreDefault: "初期値に戻す",
	settings_revertToPrevious: "変更前に戻す",
	settings_restoreField: "%1 を初期値に戻す",
	settings_revertField: "%1 を変更前に戻す",
	settings_restoreAll: "すべて初期値に戻す",
	settings_confirmDiscard: "未保存の変更があります。変更を破棄して閉じますか？",
	settings_saveSuccess: "設定を保存して反映しました。",
	settings_saveFailed: "設定を保存できませんでした（%1）",
	settings_saveStorageError: "ローカルストレージに書き込めなかったため、設定は変更されていません。",
	settings_validationFailed: "%1 の値を確認してください（%2）",
	settings_group_general: "一般設定",
	settings_group_preview: "作品プレビュー",
	settings_group_sort: "作品の並べ替え",
	settings_group_localTags: "ローカルタグ",
	settings_advancedToggle: "詳細設定",
	settings_group_cache: "キャッシュ",
	settings_group_download: "ダウンロード管理",
	settings_group_network: "ネットワーク",
	settings_group_scheduling: "内部処理のスケジュール",
	settings_unit_ms: "ミリ秒",
	settings_unit_s: "秒",
	settings_unit_hour: "時間",
	settings_unit_day: "日",
	settings_unit_pages: "ページ",
	settings_unit_bookmarks: "ブックマーク",
	settings_unit_images: "枚",
	settings_unit_entries: "件",
	settings_unit_works: "作品",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "バイト",
	settings_unit_times: "回",
	settings_field_language_label: "表示言語",
	settings_field_language_desc: "スクリプト UI の表示言語です。初期設定ではページの言語に従い、未対応の言語では英語を使用します。",
	settings_option_languageAuto: "ページの言語に従う",
	settings_field_enablePreview_label: "作品プレビューを有効にする",
	settings_field_enablePreview_desc: "オフにすると、作品とうごイラのプレビューが表示されなくなります。",
	settings_field_enableAnimePreview_label: "うごイラをプレビュー",
	settings_field_enableAnimePreview_desc: "作品プレビューが有効なときに使えます。",
	settings_field_previewDelay_label: "ホバー時の待ち時間",
	settings_field_previewDelay_desc: "画像にカーソルを合わせてからプレビューが表示されるまでの時間です。",
	settings_field_linkBlank_label: "作品を新しいタブで開く",
	settings_field_linkBlank_desc: "作品リンクだけに適用されます。作者とタグのリンクには影響しません。",
	settings_field_previewHoldMs_label: "片手プレビューの長押し時間",
	settings_field_previewHoldMs_desc: "マウスボタンを押し続けて片手プレビューモードに入るまでの時間です。",
	settings_field_previewLoadingOverlayDelayMs_label: "ページ読み込みオーバーレイの待ち時間",
	settings_field_previewLoadingOverlayDelayMs_desc: "ページを切り替えたとき、画像の読み込みが終わっていなければ、指定時間の後にぼかしを表示します。",
	settings_field_previewDownloadNoticeMs_label: "ダウンロード完了表示の時間",
	settings_field_previewDownloadNoticeMs_desc: "原寸画像をダウンロードした後、プレビューボタンに完了と表示する時間です。",
	settings_field_pageCount_label: "並べ替えの対象ページ数",
	settings_field_pageCount_desc: "ページ数を少なくすると、pixiv のアクセス制限にかかりにくくなります。",
	settings_field_favFilter_label: "ブックマーク数の下限",
	settings_field_favFilter_desc: "並べ替え後、このブックマーク数以上の作品を表示します。",
	settings_field_orderType_label: "並べ替え順",
	settings_field_orderType_desc: "並べ替え後に作品を表示する順序です。",
	settings_option_orderByBookmark: "ブックマーク数順",
	settings_option_orderByDate: "投稿日順",
	settings_field_aiFilter_label: "AI生成作品を除外",
	settings_field_aiFilter_desc: "並べ替えの結果から AI生成作品を除外します。",
	settings_field_aiAssistedFilter_label: "AI補助作品を除外",
	settings_field_aiAssistedFilter_desc: "並べ替えの結果から AI補助作品を除外します。",
	settings_field_hideFavorite_label: "ブックマーク済みの作品を除外",
	settings_field_hideFavorite_desc: "並べ替えの結果からブックマーク済みの作品を除外します。",
	settings_field_hideByTag_label: "タグでの絞り込みを有効にする",
	settings_field_hideByTag_desc: "並べ替えの結果から指定したタグの付いた作品を除外します。",
	settings_field_hideByTagList_label: "除外するタグ",
	settings_field_hideByTagList_placeholder: "タグを半角カンマ（,）で区切って入力",
	settings_field_hideByTagList_desc: "タグでの絞り込みを有効にすると適用されます。タグの前後の空白と大文字・小文字の違いは無視されます。",
	settings_field_enableLocalTags_label: "ローカルタグを有効にする",
	settings_field_enableLocalTags_desc: "オフにするとローカルタグの操作部分が非表示になり、集計を停止します。保存済みのタグは保持されます。",
	settings_field_localTagPopoverShowDelayMs_label: "タグ詳細を開くまでの時間",
	settings_field_localTagPopoverShowDelayMs_desc: "タグにカーソルを合わせるかフォーカスしてから詳細が表示されるまでの時間です。",
	settings_field_localTagPopoverHideDelayMs_label: "タグ詳細を閉じるまでの時間",
	settings_field_localTagPopoverHideDelayMs_desc: "タグまたは詳細のポップアップからカーソルを外してから、ポップアップが閉じるまでの時間です。",
	settings_field_previewPreloadCount_label: "プレビューの先読み枚数",
	settings_field_previewPreloadCount_desc: "現在のページを含む先読み枚数です。デコード済み画像のキャッシュ上限はこの枚数の 2 倍です。",
	settings_field_previewCacheMaxEntries_label: "プレビューのメモリキャッシュ容量",
	settings_field_previewCacheMaxEntries_desc: "プレビューのページ URL と、うごイラのメタデータをメモリにキャッシュする最大件数です。それぞれに適用されます。",
	settings_field_previewDetailsMaxStaleMs_label: "プレビュー詳細キャッシュの追加利用時間",
	settings_field_previewDetailsMaxStaleMs_desc: "「変化する作品詳細のキャッシュ有効期間」を超えて再利用できる時間です。",
	settings_field_illustrationMutableCacheTtlMs_label: "変化する作品詳細のキャッシュ有効期間",
	settings_field_illustrationMutableCacheTtlMs_desc: "ブックマーク数や登録状態など、変化する情報の有効期間です。",
	settings_field_illustrationStaticCacheTtlMs_label: "固定の作品詳細のキャッシュ有効期間",
	settings_field_illustrationStaticCacheTtlMs_desc: "タイトル、タグ、ページ数などの情報をキャッシュする期間です。",
	settings_field_illustrationCacheMaxEntries_label: "作品詳細のキャッシュ容量",
	settings_field_illustrationCacheMaxEntries_desc: "IndexedDB に保存する作品詳細の最大件数です。",
	settings_field_newIllustrationNoCacheMs_label: "新着作品をキャッシュするまでの時間",
	settings_field_newIllustrationNoCacheMs_desc: "投稿から指定時間が経過するまで、その作品の詳細をキャッシュしません。",
	settings_field_illustPagesCacheTtlMs_label: "ページ画像情報のキャッシュ有効期間",
	settings_field_illustPagesCacheTtlMs_desc: "各ページの画像 URL を IndexedDB にキャッシュする期間です。",
	settings_field_illustPagesCacheMaxEntries_label: "ページ画像情報のキャッシュ容量",
	settings_field_illustPagesCacheMaxEntries_desc: "IndexedDB に保存するページ画像情報の最大件数です。",
	settings_field_userIllustrationsCacheTtlMs_label: "ユーザーの作品一覧のキャッシュ有効期間",
	settings_field_userIllustrationsCacheTtlMs_desc: "ユーザーの作品一覧をセッションストレージにキャッシュする期間です。",
	settings_field_ugoiraCacheTtlMs_label: "うごイラフレームのキャッシュ有効期間",
	settings_field_ugoiraCacheTtlMs_desc: "うごイラのフレームを IndexedDB にキャッシュする期間です。",
	settings_field_ugoiraCacheMaxEntries_label: "うごイラフレームのキャッシュ作品数上限",
	settings_field_ugoiraCacheMaxEntries_desc: "フレームを IndexedDB に保存するうごイラの最大作品数です。",
	settings_field_ugoiraCacheMaxBytes_label: "うごイラフレームのキャッシュサイズ上限",
	settings_field_ugoiraCacheMaxBytes_desc: "IndexedDB に保存するうごイラフレームの合計容量です。バイト換算で正の整数になる値を指定してください。",
	settings_field_localTagMetadataCacheTtlMs_label: "ローカルタグ詳細のキャッシュ有効期間",
	settings_field_localTagMetadataCacheTtlMs_desc: "ローカルタグの説明とサムネイルをキャッシュする期間です。",
	settings_field_tagTranslationCacheTtlMs_label: "タグ翻訳のキャッシュ有効期間",
	settings_field_tagTranslationCacheTtlMs_desc: "タグの中国語訳をキャッシュする期間です。",
	settings_field_tagTranslationCacheMaxEntries_label: "タグ翻訳のキャッシュ容量",
	settings_field_tagTranslationCacheMaxEntries_desc: "最低 2 件です。上限を超えると、容量の半分（端数切り捨て）の件数を古い順に削除します。",
	settings_field_completedDownloadsMaxEntries_label: "完了したダウンロード履歴の上限",
	settings_field_completedDownloadsMaxEntries_desc: "履歴を保存または更新するとき、上限を超えた分の古い完了履歴を削除します。",
	settings_field_retryableDownloadsMaxEntries_label: "再試行できるダウンロード履歴の上限",
	settings_field_retryableDownloadsMaxEntries_desc: "履歴を保存または更新するとき、上限を超えた分の古い失敗・中断履歴を削除します。",
	settings_field_downloadProgressPersistMs_label: "ダウンロード進捗の保存間隔",
	settings_field_downloadProgressPersistMs_desc: "進捗を共有ストレージに保存する最短間隔です。ハートビート間隔以下にしてください。",
	settings_field_downloadHeartbeatMs_label: "ダウンロードのハートビート間隔",
	settings_field_downloadHeartbeatMs_desc: "実行中のダウンロードを確認し、中断を検知する間隔です。中断判定時間より短くしてください。",
	settings_field_downloadOwnerTimeoutMs_label: "ダウンロードの中断判定時間",
	settings_field_downloadOwnerTimeoutMs_desc: "この時間に更新がなければ、ダウンロードを中断とみなします。ハートビート間隔より長くしてください。",
	settings_field_requestRetryIntervalMs_label: "リクエストの再試行間隔",
	settings_field_requestRetryIntervalMs_desc: "再試行のたびに待機する時間です（最短 1 秒）。",
	settings_field_requestMaxAttempts_label: "リクエストの最大試行回数",
	settings_field_requestMaxAttempts_desc: "最初のリクエストを含みます。空欄または「無制限」で、回数を制限せずに再試行します。",
	settings_field_requestMaxAttempts_placeholder: "空欄で無制限",
	settings_unlimited: "無制限",
	settings_field_tagRequestTimeoutMs_label: "タグ情報リクエストのタイムアウト",
	settings_field_tagRequestTimeoutMs_desc: "タグ詳細や翻訳を取得する各リクエストのタイムアウトです。",
	settings_field_ugoiraChunkBytes_label: "うごイラのダウンロード分割サイズ",
	settings_field_ugoiraChunkBytes_desc: "フレームがキャッシュされていない場合に、うごイラの ZIP を分割ダウンロードするサイズです（最小 65,536 バイト）。",
	settings_field_ugoiraTrailerBytes_label: "うごイラ ZIP 末尾の読み取りサイズ",
	settings_field_ugoiraTrailerBytes_desc: "うごイラ ZIP の中央ディレクトリを探す際に末尾から読み取る長さです（最小 22 バイト）。",
	settings_field_databaseOpenTimeoutMs_label: "データベース接続のタイムアウト",
	settings_field_databaseOpenTimeoutMs_desc: "IndexedDB への接続が開くまで待つ最大時間です。",
	settings_field_domProbeIntervalMs_label: "DOM の確認間隔",
	settings_field_domProbeIntervalMs_desc: "非同期で表示されるページ要素を確認する間隔です。",
	settings_field_domProbeMaxAttempts_label: "DOM の最大確認回数",
	settings_field_domProbeMaxAttempts_desc: "最初の確認を含めた最大回数です。",
	settings_field_toolbarProbeIntervalMs_label: "ツールバーの確認間隔",
	settings_field_toolbarProbeIntervalMs_desc: "pixiv のツールバーが表示されたか確認する間隔です。",
	settings_field_toolbarProbeMaxAttempts_label: "ツールバーの最大確認回数",
	settings_field_toolbarProbeMaxAttempts_desc: "pixiv のツールバーを確認する最大回数です。",
	settings_field_localTagRenderDebounceMs_label: "ローカルタグ表示の更新待ち時間",
	settings_field_localTagRenderDebounceMs_desc: "DOM の変更が落ち着いてからローカルタグの操作部分を更新するまでの待ち時間です。",
	settings_field_localTagPersistDelayMs_label: "ローカルタグを保存するまでの時間",
	settings_field_localTagPersistDelayMs_desc: "タグの編集をまとめて保存するまでの待ち時間です。この値を変えても保存待ちの編集は保持されます。",
	settings_field_cacheCleanupIdleTimeoutMs_label: "アイドル時のキャッシュ整理までの最大待ち時間",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "永続キャッシュを整理するために、ブラウザーのアイドルコールバックを待つ最大時間です。",
	settings_err_required: "値を入力してください。",
	settings_err_number: "有限の数値を入力してください。",
	settings_err_integer: "整数を入力してください。",
	settings_err_positive: "0 より大きい値を入力してください。",
	settings_err_nonNegative: "0 以上の値を入力してください。",
	settings_err_min: "%1 以上にしてください。",
	settings_err_option: "有効な項目を選択してください。",
	settings_err_progressExceedsHeartbeat: "ダウンロードのハートビート間隔以下にしてください。",
	settings_err_timeoutNotGreaterThanHeartbeat: "ダウンロードのハートビート間隔より長くしてください。"
};

// src/i18n/ko.ts
var ko_default = {
	install_title: "Pixiv Previewer L v%1에 오신 것을 환영합니다",
	upgrade_body: "<p>이 스크립트는 개발자의 사용 방식에 맞춰 %1를 수정한 버전입니다. 원본 스크립트에 대한 의견이나 제안은 %2 또는 %3을 통해 보내 주세요.</p><p>이 스크립트의 변경 사항은 %4에서 확인할 수 있습니다.</p>",
	upgrade_feedback: "Greasy Fork 피드백 페이지",
	upgrade_issue: "GitHub 이슈",
	upgrade_versions: "버전 기록",
	close: "닫기",
	setting_clearFollowingCache: "캐시 지우기",
	setting_clearFollowingCacheHelp: "작품 상세 정보, 페이지별 이미지 정보, 우고이라 프레임, 태그 정보가 캐시되어 있습니다. 캐시를 지우면 다음에 필요할 때 다시 가져옵니다.\n\n캐시를 지울까요?",
	setting_followingCacheCleared: "캐시를 지웠습니다. 페이지를 새로고침해 주세요.",
	setting_clearCacheFailed: "일부 캐시를 지우지 못했습니다. 잠시 후 다시 시도해 주세요.",
	cache_usage: "캐시 사용량",
	cache_usageHelp: "작품 상세 정보 %1개 · 페이지별 이미지 정보 %2개 · 우고이라 프레임 %3개(%4) · 태그 번역 %5개",
	label_sort: "작품 정렬",
	label_sorting: "작품 정렬 중",
	label_nextPage: "다음 페이지로 이동",
	label_hideFav: "북마크한 작품 숨기기",
	sort_failed: "작품을 정렬하지 못했습니다",
	sort_listMissing: "정렬할 작품 목록을 찾을 수 없습니다.",
	sort_listAmbiguous: "작품 목록이 %1개 있어 정렬 대상을 확인할 수 없습니다.",
	sort_nextPageNotReady: "다음 페이지의 작품 목록을 불러오지 못했습니다.",
	sort_emptyWorksPage: "Pixiv가 %1페이지의 빈 작품 목록을 반환하여 정렬을 중단했습니다.",
	sort_invalidWorksResponse: "Pixiv의 작품 목록 데이터 형식이 올바르지 않습니다.",
	sort_reportIssue: "GitHub 이슈 페이지에서 문제 신고",
	sort_rateLimited: "Pixiv 요청 제한(HTTP 429)",
	sort_rateLimitHelp: "일부 정렬 요청이 제한되었습니다. 재시도를 기다리거나 정렬을 중단할 수 있습니다.",
	sort_rateLimitRetry: "%1번째 재시도 중입니다.",
	sort_abort: "정렬 중단",
	sort_bookmark: "작품 북마크",
	sort_removeBookmark: "북마크 해제",
	sort_bookmarkFailed: "북마크를 변경하지 못했습니다",
	sort_bookmarkSignIn: "작품을 북마크하려면 Pixiv에 로그인하세요.",
	sort_bookmarkUnconfirmed: "Pixiv가 북마크 ID를 반환하지 않았습니다.",
	sort_getUserWorks: "이 사용자의 작품을 불러오는 중…",
	sort_getWorks: "%1페이지의 작품을 불러오는 중…",
	sort_retryWorks: "%1페이지의 작품을 다시 불러오는 중(%2번째 재시도)…",
	sort_getDetails: "작품 상세 정보를 불러오는 중(%1/%2)…",
	sort_filtering: "작품 필터링 중…",
	sort_sorting: "필터링된 작품을 정렬 중…",
	preview_original: "원본",
	preview_ugoira: "우고이라",
	artwork_aiGenerated: "AI 생성",
	artwork_aiAssisted: "AI 보조",
	download_title: "다운로드 기록",
	download_close: "다운로드 기록 닫기",
	download_clearCompleted: "완료된 기록 지우기",
	download_clearCompletedHelp: "완료된 다운로드 기록 지우기",
	download_retryFailed: "실패한 다운로드 모두 다시 시도",
	download_moreActions: "추가 작업",
	download_ignoreRetryable: "재시도 대기 기록 모두 지우기",
	download_ignoreRetryableHelp: "실패하거나 중단된 다운로드 기록 모두 삭제",
	download_list: "이미지 다운로드 목록",
	download_empty: "다운로드 기록이 없습니다. 미리보기에서 ‘원본’을 눌러 다운로드하세요.",
	download_summary: "다운로드 중 %1개 · 완료 %2개 · 재시도 대기 %3개",
	download_progress: "%1 다운로드 진행률",
	download_abort: "%1 다운로드 중지",
	download_retry: "%1 다운로드 다시 시도",
	download_remove: "%1 기록 삭제",
	download_downloading: "다운로드 중",
	download_downloadingHere: "다운로드 중 %1",
	download_downloadingElsewhere: "다른 탭에서 다운로드 중 %1",
	download_completed: "다운로드 완료",
	download_interrupted: "다운로드가 중단되었습니다. 다시 시도 버튼을 눌러 다운로드하세요.",
	download_failed: "다운로드 실패: %1",
	download_errorNetwork: "네트워크 오류",
	download_errorTimeout: "다운로드 시간이 초과되었습니다",
	download_errorCanceled: "다운로드가 취소되었습니다",
	tag_details: "태그 상세 정보",
	tag_openPreview: "미리 본 작품을 새 탭에서 열기",
	tag_adding: "추가 중…",
	tag_addFailed: "태그를 추가하지 못했습니다. 눌러서 다시 시도하세요.",
	tag_add: "로컬 태그에 추가",
	tag_total: "일러스트·만화 작품 수 %1개",
	tag_totalAdded: "일러스트·만화 작품 수 %1개(%2개 증가)",
	tag_totalRemoved: "일러스트·만화 작품 수 %1개(%2개 감소)",
	tag_loadingDetails: "태그 상세 정보를 불러오는 중…",
	tag_noDescription: "태그 설명이 없습니다",
	tag_thumbnail: "%1 썸네일",
	tag_loadFailed: "태그 상세 정보를 불러오지 못했습니다. 잠시 후 태그에 마우스를 다시 올려 주세요.",
	tag_manage: "로컬 태그 관리",
	tag_autoSort: "자동 정렬(방문 횟수가 많은 순)",
	tag_empty: "로컬 태그가 없습니다. 태그에 마우스를 올리고 ‘로컬 태그에 추가’를 선택하세요.",
	tag_visits: "방문 %1회",
	tag_dragSort: "드래그하여 순서 변경",
	tag_reorder: "%1 순서 변경",
	tag_labelPlaceholder: "기억하기 쉬운 이름 입력",
	tag_label: "%1 표시 이름",
	tag_saveLabel: "표시 이름 저장",
	tag_moveUp: "위로 이동",
	tag_moveDown: "아래로 이동",
	tag_moveUpNamed: "%1 위로 이동",
	tag_moveDownNamed: "%1 아래로 이동",
	tag_remove: "%1 삭제",
	settings_title: "설정",
	settings_save: "저장",
	settings_restoreDefault: "기본값으로 되돌리기",
	settings_revertToPrevious: "변경 전으로 되돌리기",
	settings_restoreField: "%1 기본값으로 되돌리기",
	settings_revertField: "%1 변경 전으로 되돌리기",
	settings_restoreAll: "모든 설정을 기본값으로 되돌리기",
	settings_confirmDiscard: "저장하지 않은 변경 사항이 있습니다. 변경 사항을 버리고 닫을까요?",
	settings_saveSuccess: "설정을 저장하고 적용했습니다.",
	settings_saveFailed: "설정을 저장하지 못했습니다(%1)",
	settings_saveStorageError: "로컬 저장소에 쓰지 못해 설정이 변경되지 않았습니다.",
	settings_validationFailed: "%1 값을 확인해 주세요(%2)",
	settings_group_general: "일반 설정",
	settings_group_preview: "작품 미리보기",
	settings_group_sort: "작품 정렬",
	settings_group_localTags: "로컬 태그",
	settings_advancedToggle: "고급 설정",
	settings_group_cache: "캐시",
	settings_group_download: "다운로드 관리",
	settings_group_network: "네트워크",
	settings_group_scheduling: "내부 작업 스케줄링",
	settings_unit_ms: "밀리초",
	settings_unit_s: "초",
	settings_unit_hour: "시간",
	settings_unit_day: "일",
	settings_unit_pages: "페이지",
	settings_unit_bookmarks: "북마크",
	settings_unit_images: "장",
	settings_unit_entries: "항목",
	settings_unit_works: "작품",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "바이트",
	settings_unit_times: "회",
	settings_field_language_label: "표시 언어",
	settings_field_language_desc: "스크립트 인터페이스의 표시 언어입니다. 기본값은 페이지 언어를 따르며 지원하지 않는 언어는 영어로 표시됩니다.",
	settings_option_languageAuto: "페이지 언어 따르기",
	settings_field_enablePreview_label: "작품 미리보기 사용",
	settings_field_enablePreview_desc: "끄면 작품과 우고이라 미리보기가 표시되지 않습니다.",
	settings_field_enableAnimePreview_label: "우고이라 미리보기",
	settings_field_enableAnimePreview_desc: "작품 미리보기를 켠 경우에만 사용할 수 있습니다.",
	settings_field_previewDelay_label: "마우스 오버 대기 시간",
	settings_field_previewDelay_desc: "이미지에 마우스를 올린 후 미리보기가 표시되기까지 기다리는 시간입니다.",
	settings_field_linkBlank_label: "작품을 새 탭에서 열기",
	settings_field_linkBlank_desc: "작품 링크에만 적용되며 작가와 태그 링크에는 영향을 주지 않습니다.",
	settings_field_previewHoldMs_label: "한 손 미리보기 길게 누르기 시간",
	settings_field_previewHoldMs_desc: "마우스 버튼을 이 시간 동안 누르면 한 손 미리보기 모드가 켜집니다.",
	settings_field_previewLoadingOverlayDelayMs_label: "페이지 로딩 오버레이 대기 시간",
	settings_field_previewLoadingOverlayDelayMs_desc: "페이지를 바꿀 때 이미지 로딩이 끝나지 않았다면 이 시간 후에 흐림 효과를 표시합니다.",
	settings_field_previewDownloadNoticeMs_label: "다운로드 완료 알림 표시 시간",
	settings_field_previewDownloadNoticeMs_desc: "원본 다운로드 후 미리보기 버튼에 완료 상태를 표시하는 시간입니다.",
	settings_field_pageCount_label: "한 번에 정렬할 페이지 수",
	settings_field_pageCount_desc: "페이지 수를 줄이면 픽시브 요청 제한에 걸릴 가능성이 낮아집니다.",
	settings_field_favFilter_label: "최소 북마크 수",
	settings_field_favFilter_desc: "정렬 결과에서 북마크 수가 이 값 이상인 작품만 표시합니다.",
	settings_field_orderType_label: "정렬 기준",
	settings_field_orderType_desc: "정렬 결과에 작품을 표시할 순서입니다.",
	settings_option_orderByBookmark: "북마크 수순",
	settings_option_orderByDate: "게시일순",
	settings_field_aiFilter_label: "AI 생성 작품 숨기기",
	settings_field_aiFilter_desc: "정렬 결과에서 AI 생성 작품을 제외합니다.",
	settings_field_aiAssistedFilter_label: "AI 보조 작품 숨기기",
	settings_field_aiAssistedFilter_desc: "정렬 결과에서 AI 보조 작품을 제외합니다.",
	settings_field_hideFavorite_label: "북마크한 작품 숨기기",
	settings_field_hideFavorite_desc: "정렬 결과에서 북마크한 작품을 제외합니다.",
	settings_field_hideByTag_label: "태그 필터 사용",
	settings_field_hideByTag_desc: "정렬 결과에서 지정한 태그가 있는 작품을 제외합니다.",
	settings_field_hideByTagList_label: "제외할 태그",
	settings_field_hideByTagList_placeholder: "태그를 쉼표(,)로 구분해 입력",
	settings_field_hideByTagList_desc: "태그 필터를 켰을 때 적용됩니다. 대소문자와 태그 앞뒤의 공백은 무시합니다.",
	settings_field_enableLocalTags_label: "로컬 태그 사용",
	settings_field_enableLocalTags_desc: "끄면 로컬 태그 인터페이스가 숨겨지고 집계가 중지됩니다. 저장한 태그는 유지됩니다.",
	settings_field_localTagPopoverShowDelayMs_label: "태그 상세 창 열기 대기 시간",
	settings_field_localTagPopoverShowDelayMs_desc: "태그에 마우스를 올리거나 포커스를 둔 후 상세 창이 열리기까지 기다리는 시간입니다.",
	settings_field_localTagPopoverHideDelayMs_label: "태그 상세 창 닫기 대기 시간",
	settings_field_localTagPopoverHideDelayMs_desc: "태그나 상세 창에서 마우스를 벗긴 후 창이 닫히기까지 기다리는 시간입니다.",
	settings_field_previewPreloadCount_label: "미리보기 미리 로드 범위",
	settings_field_previewPreloadCount_desc: "현재 페이지를 포함해 미리 불러올 이미지 수입니다. 디코딩된 이미지 캐시 한도는 이 값의 두 배입니다.",
	settings_field_previewCacheMaxEntries_label: "미리보기 메모리 캐시 용량",
	settings_field_previewCacheMaxEntries_desc: "미리보기 페이지 URL과 우고이라 메타데이터를 메모리에 캐시할 때 각각 적용할 최대 항목 수입니다.",
	settings_field_previewDetailsMaxStaleMs_label: "미리보기 상세 정보 캐시 추가 사용 시간",
	settings_field_previewDetailsMaxStaleMs_desc: "‘변경 가능한 작품 정보의 캐시 유효 기간’이 지난 후에도 캐시를 사용할 수 있는 추가 시간입니다.",
	settings_field_illustrationMutableCacheTtlMs_label: "변경 가능한 작품 정보의 캐시 유효 기간",
	settings_field_illustrationMutableCacheTtlMs_desc: "북마크 수나 북마크 여부처럼 바뀔 수 있는 정보를 캐시에 보관하는 기간입니다.",
	settings_field_illustrationStaticCacheTtlMs_label: "고정 작품 정보의 캐시 유효 기간",
	settings_field_illustrationStaticCacheTtlMs_desc: "제목, 태그, 페이지 수 등의 정보를 캐시에 보관하는 기간입니다.",
	settings_field_illustrationCacheMaxEntries_label: "작품 상세 정보 캐시 용량",
	settings_field_illustrationCacheMaxEntries_desc: "IndexedDB에 보관할 작품 상세 정보의 최대 항목 수입니다.",
	settings_field_newIllustrationNoCacheMs_label: "새 작품 캐시 시작 대기 시간",
	settings_field_newIllustrationNoCacheMs_desc: "게시 후 이 시간이 지나지 않은 작품의 상세 정보는 캐시하지 않습니다.",
	settings_field_illustPagesCacheTtlMs_label: "페이지별 이미지 정보의 캐시 유효 기간",
	settings_field_illustPagesCacheTtlMs_desc: "페이지별 이미지 URL을 IndexedDB에 캐시하는 기간입니다.",
	settings_field_illustPagesCacheMaxEntries_label: "페이지별 이미지 정보 캐시 용량",
	settings_field_illustPagesCacheMaxEntries_desc: "IndexedDB에 보관할 페이지별 이미지 정보의 최대 항목 수입니다.",
	settings_field_userIllustrationsCacheTtlMs_label: "사용자 작품 목록의 캐시 유효 기간",
	settings_field_userIllustrationsCacheTtlMs_desc: "사용자의 작품 목록을 세션 저장소에 캐시하는 기간입니다.",
	settings_field_ugoiraCacheTtlMs_label: "우고이라 프레임 캐시 유효 기간",
	settings_field_ugoiraCacheTtlMs_desc: "우고이라 프레임을 IndexedDB에 캐시하는 기간입니다.",
	settings_field_ugoiraCacheMaxEntries_label: "우고이라 프레임 캐시 작품 수 한도",
	settings_field_ugoiraCacheMaxEntries_desc: "IndexedDB에 프레임을 캐시할 우고이라 작품의 최대 수입니다.",
	settings_field_ugoiraCacheMaxBytes_label: "우고이라 프레임 캐시 크기 한도",
	settings_field_ugoiraCacheMaxBytes_desc: "IndexedDB에 저장하는 우고이라 프레임의 최대 용량입니다. 바이트로 환산한 값은 양의 정수여야 합니다.",
	settings_field_localTagMetadataCacheTtlMs_label: "로컬 태그 상세 정보의 캐시 유효 기간",
	settings_field_localTagMetadataCacheTtlMs_desc: "로컬 태그 설명과 썸네일을 캐시하는 기간입니다.",
	settings_field_tagTranslationCacheTtlMs_label: "태그 번역 캐시 유효 기간",
	settings_field_tagTranslationCacheTtlMs_desc: "태그의 중국어 번역을 캐시하는 기간입니다.",
	settings_field_tagTranslationCacheMaxEntries_label: "태그 번역 캐시 용량",
	settings_field_tagTranslationCacheMaxEntries_desc: "최소 2개입니다. 용량을 초과하면 용량의 절반(소수점 이하 버림)만큼 오래된 항목부터 제거합니다.",
	settings_field_completedDownloadsMaxEntries_label: "완료된 다운로드 기록 한도",
	settings_field_completedDownloadsMaxEntries_desc: "기록을 저장하거나 갱신할 때 한도를 초과한 오래된 완료 기록을 제거합니다.",
	settings_field_retryableDownloadsMaxEntries_label: "재시도 가능한 다운로드 기록 한도",
	settings_field_retryableDownloadsMaxEntries_desc: "기록을 저장하거나 갱신할 때 한도를 초과한 오래된 실패·중단 기록을 제거합니다.",
	settings_field_downloadProgressPersistMs_label: "다운로드 진행률 저장 간격",
	settings_field_downloadProgressPersistMs_desc: "진행률을 공유 저장소에 저장하는 최소 간격입니다. 하트비트 간격 이하여야 합니다.",
	settings_field_downloadHeartbeatMs_label: "다운로드 하트비트 간격",
	settings_field_downloadHeartbeatMs_desc: "활성 다운로드 상태를 알리고 중단 여부를 확인하는 간격입니다. 중단 판정 시간보다 짧아야 합니다.",
	settings_field_downloadOwnerTimeoutMs_label: "다운로드 중단 판정 시간",
	settings_field_downloadOwnerTimeoutMs_desc: "이 시간 동안 상태가 갱신되지 않으면 다운로드를 중단된 것으로 처리합니다. 하트비트 간격보다 길어야 합니다.",
	settings_field_requestRetryIntervalMs_label: "요청 재시도 간격",
	settings_field_requestRetryIntervalMs_desc: "재시도 사이에 기다리는 시간입니다(최소 1초).",
	settings_field_requestMaxAttempts_label: "최대 요청 시도 횟수",
	settings_field_requestMaxAttempts_desc: "최초 요청을 포함합니다. 비워 두거나 ‘무제한’을 입력하면 계속 재시도합니다.",
	settings_field_requestMaxAttempts_placeholder: "비워 두면 무제한",
	settings_unlimited: "무제한",
	settings_field_tagRequestTimeoutMs_label: "태그 요청 제한 시간",
	settings_field_tagRequestTimeoutMs_desc: "태그 상세 정보나 번역을 가져오는 각 요청의 제한 시간입니다.",
	settings_field_ugoiraChunkBytes_label: "우고이라 다운로드 청크 크기",
	settings_field_ugoiraChunkBytes_desc: "프레임이 캐시에 없을 때 우고이라 압축 파일을 나누어 내려받는 단위입니다(최소 65,536바이트).",
	settings_field_ugoiraTrailerBytes_label: "우고이라 ZIP 끝부분 스캔 크기",
	settings_field_ugoiraTrailerBytes_desc: "우고이라 ZIP의 중앙 디렉터리를 찾기 위해 끝부분에서 읽는 길이입니다(최소 22바이트).",
	settings_field_databaseOpenTimeoutMs_label: "데이터베이스 열기 제한 시간",
	settings_field_databaseOpenTimeoutMs_desc: "IndexedDB 연결이 열리기까지 기다리는 최대 시간입니다.",
	settings_field_domProbeIntervalMs_label: "DOM 확인 간격",
	settings_field_domProbeIntervalMs_desc: "비동기로 로드되는 페이지 요소를 확인하는 간격입니다.",
	settings_field_domProbeMaxAttempts_label: "최대 DOM 확인 횟수",
	settings_field_domProbeMaxAttempts_desc: "첫 확인을 포함한 최대 확인 횟수입니다.",
	settings_field_toolbarProbeIntervalMs_label: "도구 모음 확인 간격",
	settings_field_toolbarProbeIntervalMs_desc: "픽시브 도구 모음이 표시되었는지 확인하는 간격입니다.",
	settings_field_toolbarProbeMaxAttempts_label: "최대 도구 모음 확인 횟수",
	settings_field_toolbarProbeMaxAttempts_desc: "픽시브 도구 모음을 확인하는 최대 횟수입니다.",
	settings_field_localTagRenderDebounceMs_label: "로컬 태그 인터페이스 새로고침 대기 시간",
	settings_field_localTagRenderDebounceMs_desc: "DOM 변경이 멈춘 후 로컬 태그 인터페이스를 새로고침하기까지 기다리는 시간입니다.",
	settings_field_localTagPersistDelayMs_label: "로컬 태그 저장 대기 시간",
	settings_field_localTagPersistDelayMs_desc: "태그 변경 사항을 모아서 저장하기 전까지 기다리는 시간입니다. 이 설정을 바꿔도 저장 대기 중인 변경 사항은 유지됩니다.",
	settings_field_cacheCleanupIdleTimeoutMs_label: "유휴 시 캐시 정리 최대 대기 시간",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "영구 캐시 정리를 위한 브라우저 유휴 콜백을 기다리는 최대 시간입니다.",
	settings_err_required: "값을 입력해 주세요.",
	settings_err_number: "유효한 유한수를 입력해 주세요.",
	settings_err_integer: "정수를 입력해 주세요.",
	settings_err_positive: "0보다 커야 합니다.",
	settings_err_nonNegative: "0 이상이어야 합니다.",
	settings_err_min: "%1 이상이어야 합니다.",
	settings_err_option: "올바른 옵션을 선택해 주세요.",
	settings_err_progressExceedsHeartbeat: "다운로드 하트비트 간격 이하여야 합니다.",
	settings_err_timeoutNotGreaterThanHeartbeat: "다운로드 하트비트 간격보다 길어야 합니다."
};

// src/i18n/ru.ts
var ru_default = {
	install_title: "Добро пожаловать в Pixiv Previewer L v%1",
	upgrade_body: "<p>Этот скрипт основан на %1 и доработан под нужды разработчика. Пожелания по оригинальному скрипту можно оставить на %2 или в %3.</p><p>Список изменений этого скрипта доступен в %4.</p>",
	upgrade_feedback: "странице отзывов Greasy Fork",
	upgrade_issue: "задачах GitHub",
	upgrade_versions: "истории версий",
	close: "Закрыть",
	setting_clearFollowingCache: "Очистить кэш",
	setting_clearFollowingCacheHelp: "Детали работ, страницы изображений, кадры угоира и данные тегов сохранены локально. После очистки они будут загружены заново при следующем обращении.\n\nОчистить кэш?",
	setting_followingCacheCleared: "Кэш очищен. Обновите страницу.",
	setting_clearCacheFailed: "Не удалось очистить часть кэша. Повторите попытку позже.",
	cache_usage: "Использование кэша",
	cache_usageHelp: "Детали работ: %1 · Страницы изображений: %2 · Кадры угоира: %3 (%4) · Переводы тегов: %5",
	label_sort: "Сортировать работы",
	label_sorting: "Сортировка работ",
	label_nextPage: "На следующую страницу",
	label_hideFav: "Скрыть работы в закладках",
	sort_failed: "Не удалось отсортировать работы",
	sort_listMissing: "Не найден список работ для сортировки.",
	sort_listAmbiguous: "Найдено несколько списков работ (%1). Не удалось определить, какой список сортировать.",
	sort_nextPageNotReady: "Список работ на следующей странице не загрузился.",
	sort_emptyWorksPage: "Pixiv вернул пустой список работ для страницы %1. Сортировка остановлена.",
	sort_invalidWorksResponse: "Pixiv вернул список работ в неожиданном формате.",
	sort_reportIssue: "Сообщить о проблеме на GitHub",
	sort_rateLimited: "Ограничение запросов Pixiv (HTTP 429)",
	sort_rateLimitHelp: "Pixiv ограничил часть запросов сортировки. Можно дождаться повторных попыток или остановить сортировку.",
	sort_rateLimitRetry: "Выполняется повторная попытка № %1.",
	sort_abort: "Остановить сортировку",
	sort_bookmark: "Добавить работу в закладки",
	sort_removeBookmark: "Убрать из закладок",
	sort_bookmarkFailed: "Не удалось изменить закладку",
	sort_bookmarkSignIn: "Войдите в Pixiv, чтобы добавлять работы в закладки.",
	sort_bookmarkUnconfirmed: "Pixiv не вернул идентификатор закладки.",
	sort_getUserWorks: "Загрузка работ автора…",
	sort_getWorks: "Загрузка работ на странице %1…",
	sort_retryWorks: "Повторная загрузка страницы %1 (попытка %2)…",
	sort_getDetails: "Загрузка сведений о работе (%1/%2)…",
	sort_filtering: "Фильтрация работ…",
	sort_sorting: "Сортировка результатов…",
	preview_original: "Оригинал",
	preview_ugoira: "Угоира",
	artwork_aiGenerated: "Создано ИИ",
	artwork_aiAssisted: "Помощь ИИ",
	download_title: "История загрузок",
	download_close: "Закрыть историю загрузок",
	download_clearCompleted: "Очистить завершённые",
	download_clearCompletedHelp: "Удалить записи о завершённых загрузках",
	download_retryFailed: "Повторить неудачные",
	download_moreActions: "Другие действия",
	download_ignoreRetryable: "Скрыть все ожидающие повтора",
	download_ignoreRetryableHelp: "Удалить все записи о неудачных и прерванных загрузках",
	download_list: "Список загрузок изображений",
	download_empty: "Загрузок пока нет. Нажмите «Оригинал» в предпросмотре, чтобы начать загрузку.",
	download_summary: "Загружается: %1 · Завершено: %2 · Ожидают повтора: %3",
	download_progress: "Прогресс загрузки %1",
	download_abort: "Остановить загрузку %1",
	download_retry: "Повторить загрузку %1",
	download_remove: "Удалить запись %1",
	download_downloading: "Загрузка",
	download_downloadingHere: "Загрузка %1",
	download_downloadingElsewhere: "Загрузка в другой вкладке %1",
	download_completed: "Скачано",
	download_interrupted: "Загрузка прервана. Нажмите «Повторить», чтобы скачать снова.",
	download_failed: "Ошибка загрузки: %1",
	download_errorNetwork: "Ошибка сети",
	download_errorTimeout: "Превышено время ожидания",
	download_errorCanceled: "Загрузка отменена",
	tag_details: "Сведения о теге",
	tag_openPreview: "Открыть работу из предпросмотра в новой вкладке",
	tag_adding: "Добавление…",
	tag_addFailed: "Не удалось добавить тег. Нажмите для повтора.",
	tag_add: "Добавить в локальные теги",
	tag_total: "Всего иллюстраций и манги: %1",
	tag_totalAdded: "Всего иллюстраций и манги: %1 (+%2)",
	tag_totalRemoved: "Всего иллюстраций и манги: %1 (-%2)",
	tag_loadingDetails: "Загрузка сведений о теге…",
	tag_noDescription: "Описание тега отсутствует",
	tag_thumbnail: "Миниатюра для %1",
	tag_loadFailed: "Не удалось загрузить сведения о теге. Наведите на тег снова для повтора.",
	tag_manage: "Локальные теги",
	tag_autoSort: "Автосортировка (сначала часто посещаемые)",
	tag_empty: "Локальных тегов пока нет. Наведите на любой тег и нажмите «Добавить в локальные теги».",
	tag_visits: "Посещений: %1",
	tag_dragSort: "Перетащите для изменения порядка",
	tag_reorder: "Изменить порядок: %1",
	tag_labelPlaceholder: "Введите понятную заметку",
	tag_label: "Отображаемое имя для %1",
	tag_saveLabel: "Сохранить",
	tag_moveUp: "Вверх",
	tag_moveDown: "Вниз",
	tag_moveUpNamed: "Переместить %1 вверх",
	tag_moveDownNamed: "Переместить %1 вниз",
	tag_remove: "Удалить %1",
	settings_title: "Настройки",
	settings_save: "Сохранить",
	settings_restoreDefault: "По умолчанию",
	settings_revertToPrevious: "Отменить изменение",
	settings_restoreField: "Сбросить «%1» по умолчанию",
	settings_revertField: "Отменить изменения для «%1»",
	settings_restoreAll: "Сбросить всё",
	settings_confirmDiscard: "Есть несохранённые изменения. Закрыть и отменить их?",
	settings_saveSuccess: "Настройки сохранены и применены.",
	settings_saveFailed: "Не удалось сохранить настройки (%1)",
	settings_saveStorageError: "Не удалось записать в локальное хранилище. Настройки не изменены.",
	settings_validationFailed: "Проверьте значение «%1» (%2)",
	settings_group_general: "Основные",
	settings_group_preview: "Предпросмотр работ",
	settings_group_sort: "Сортировка работ",
	settings_group_localTags: "Локальные теги",
	settings_advancedToggle: "Расширенные настройки",
	settings_group_cache: "Кэш",
	settings_group_download: "Загрузки",
	settings_group_network: "Сеть",
	settings_group_scheduling: "Планирование",
	settings_unit_ms: "мс",
	settings_unit_s: "с",
	settings_unit_hour: "ч",
	settings_unit_day: "дн.",
	settings_unit_pages: "стр.",
	settings_unit_bookmarks: "закл.",
	settings_unit_images: "изобр.",
	settings_unit_entries: "зап.",
	settings_unit_works: "работ",
	settings_unit_mib: "МиБ",
	settings_unit_bytes: "байт",
	settings_unit_times: "попыт.",
	settings_field_language_label: "Язык интерфейса",
	settings_field_language_desc: "Язык интерфейса скрипта. По умолчанию следует языку страницы с откатом на английский.",
	settings_option_languageAuto: "Как на странице",
	settings_field_enablePreview_label: "Включить предпросмотр работ",
	settings_field_enablePreview_desc: "Если выключено, предпросмотр иллюстраций и угоира не отображается.",
	settings_field_enableAnimePreview_label: "Предпросмотр угоира",
	settings_field_enableAnimePreview_desc: "Работает только при включённом предпросмотре работ.",
	settings_field_previewDelay_label: "Задержка при наведении",
	settings_field_previewDelay_desc: "Время ожидания после наведения на изображение до показа предпросмотра.",
	settings_field_linkBlank_label: "Открывать работы в новой вкладке",
	settings_field_linkBlank_desc: "Применяется только к ссылкам на работы; ссылки на авторов и теги не затрагиваются.",
	settings_field_previewHoldMs_label: "Удержание для режима одной рукой",
	settings_field_previewHoldMs_desc: "Длительность зажатия кнопки мыши для фиксации предпросмотра одной рукой.",
	settings_field_previewLoadingOverlayDelayMs_label: "Задержка индикатора загрузки страницы",
	settings_field_previewLoadingOverlayDelayMs_desc: "Ожидание перед показом размытого наложения, если следующее изображение ещё загружается.",
	settings_field_previewDownloadNoticeMs_label: "Длительность уведомления о загрузке",
	settings_field_previewDownloadNoticeMs_desc: "Как долго кнопка в предпросмотре показывает статус завершения перед сбросом.",
	settings_field_pageCount_label: "Страниц за сортировку",
	settings_field_pageCount_desc: "Меньшее число страниц снижает риск срабатывания ограничений запросов Pixiv.",
	settings_field_favFilter_label: "Минимум закладок",
	settings_field_favFilter_desc: "Показывать в отсортированных результатах работы с числом закладок не ниже указанного.",
	settings_field_orderType_label: "Порядок сортировки",
	settings_field_orderType_desc: "Определяет порядок отображения отсортированных работ.",
	settings_option_orderByBookmark: "По закладкам",
	settings_option_orderByDate: "По дате публикации",
	settings_field_aiFilter_label: "Скрывать работы ИИ",
	settings_field_aiFilter_desc: "Исключать работы, сгенерированные ИИ, из результатов сортировки.",
	settings_field_aiAssistedFilter_label: "Скрывать работы с помощью ИИ",
	settings_field_aiAssistedFilter_desc: "Исключать работы, созданные при участии ИИ, из результатов сортировки.",
	settings_field_hideFavorite_label: "Скрывать добавленные в закладки",
	settings_field_hideFavorite_desc: "Исключать работы из ваших закладок из результатов сортировки.",
	settings_field_hideByTag_label: "Фильтрация по тегам",
	settings_field_hideByTag_desc: "Исключать работы с указанными тегами из результатов сортировки.",
	settings_field_hideByTagList_label: "Исключённые теги",
	settings_field_hideByTagList_placeholder: "Введите теги через запятую (,)",
	settings_field_hideByTagList_desc: "Действует при включённой фильтрации по тегам. Регистр и пробелы по краям игнорируются.",
	settings_field_enableLocalTags_label: "Включить локальные теги",
	settings_field_enableLocalTags_desc: "Отключение скрывает элементы локальных тегов и приостанавливает учёт. Сохранённые теги сохраняются.",
	settings_field_localTagPopoverShowDelayMs_label: "Задержка показа сведений о теге",
	settings_field_localTagPopoverShowDelayMs_desc: "Ожидание после наведения или фокуса на теге перед открытием всплывающей карточки.",
	settings_field_localTagPopoverHideDelayMs_label: "Задержка скрытия сведений о теге",
	settings_field_localTagPopoverHideDelayMs_desc: "Ожидание после ухода курсора с тега или карточки перед её закрытием.",
	settings_field_previewPreloadCount_label: "Окно предзагрузки предпросмотра",
	settings_field_previewPreloadCount_desc: "Число предзагружаемых изображений, включая текущую страницу. Кэш декодированных изображений вмещает вдвое больше.",
	settings_field_previewCacheMaxEntries_label: "Ёмкость кэша предпросмотра в памяти",
	settings_field_previewCacheMaxEntries_desc: "Максимум записей в памяти отдельно для URL страниц предпросмотра и метаданных угоира.",
	settings_field_previewDetailsMaxStaleMs_label: "Доп. время использования кэша деталей",
	settings_field_previewDetailsMaxStaleMs_desc: "Дополнительное время сверх срока хранения изменяемых деталей работы.",
	settings_field_illustrationMutableCacheTtlMs_label: "Срок кэша изменяемых деталей работы",
	settings_field_illustrationMutableCacheTtlMs_desc: "Срок хранения изменяемых данных, таких как число закладок и статус.",
	settings_field_illustrationStaticCacheTtlMs_label: "Срок кэша статических деталей работы",
	settings_field_illustrationStaticCacheTtlMs_desc: "Срок хранения таких данных, как название, теги и число страниц.",
	settings_field_illustrationCacheMaxEntries_label: "Ёмкость кэша деталей работ",
	settings_field_illustrationCacheMaxEntries_desc: "Максимум записей деталей работ в IndexedDB.",
	settings_field_newIllustrationNoCacheMs_label: "Окно без кэша для новых работ",
	settings_field_newIllustrationNoCacheMs_desc: "Не кэшировать детали работ, опубликованных в пределах этого времени.",
	settings_field_illustPagesCacheTtlMs_label: "Срок кэша страниц изображений",
	settings_field_illustPagesCacheTtlMs_desc: "Срок хранения URL страниц изображений в IndexedDB.",
	settings_field_illustPagesCacheMaxEntries_label: "Ёмкость кэша страниц изображений",
	settings_field_illustPagesCacheMaxEntries_desc: "Максимум записей страниц изображений в IndexedDB.",
	settings_field_userIllustrationsCacheTtlMs_label: "Срок кэша списка работ автора",
	settings_field_userIllustrationsCacheTtlMs_desc: "Срок хранения списков работ пользователей в Session Storage.",
	settings_field_ugoiraCacheTtlMs_label: "Срок кэша кадров угоира",
	settings_field_ugoiraCacheTtlMs_desc: "Срок хранения кадров угоира в IndexedDB.",
	settings_field_ugoiraCacheMaxEntries_label: "Лимит работ в кэше кадров угоира",
	settings_field_ugoiraCacheMaxEntries_desc: "Максимум работ угоира, кадры которых хранятся в IndexedDB.",
	settings_field_ugoiraCacheMaxBytes_label: "Лимит объёма кэша кадров угоира",
	settings_field_ugoiraCacheMaxBytes_desc: "Максимальный объём кадров угоира в IndexedDB (в байтах должно быть целым положительным числом).",
	settings_field_localTagMetadataCacheTtlMs_label: "Срок кэша сведений о локальных тегах",
	settings_field_localTagMetadataCacheTtlMs_desc: "Срок хранения описаний и миниатюр локальных тегов.",
	settings_field_tagTranslationCacheTtlMs_label: "Срок кэша переводов тегов",
	settings_field_tagTranslationCacheTtlMs_desc: "Срок хранения китайских переводов тегов.",
	settings_field_tagTranslationCacheMaxEntries_label: "Ёмкость кэша переводов тегов",
	settings_field_tagTranslationCacheMaxEntries_desc: "Не менее 2 записей. При переполнении удаляются самые старые до половины ёмкости (с округлением вниз).",
	settings_field_completedDownloadsMaxEntries_label: "Лимит завершённых загрузок",
	settings_field_completedDownloadsMaxEntries_desc: "При записи или обновлении удаляет старые завершённые записи сверх лимита.",
	settings_field_retryableDownloadsMaxEntries_label: "Лимит загрузок для повтора",
	settings_field_retryableDownloadsMaxEntries_desc: "При записи или обновлении удаляет старые ошибочные и прерванные записи сверх лимита.",
	settings_field_downloadProgressPersistMs_label: "Интервал сохранения прогресса",
	settings_field_downloadProgressPersistMs_desc: "Минимальный интервал записи прогресса в общее хранилище (не больше интервала пульса).",
	settings_field_downloadHeartbeatMs_label: "Интервал пульса загрузки",
	settings_field_downloadHeartbeatMs_desc: "Частота подтверждения активности загрузок и проверки обрывов (меньше таймаута обрыва).",
	settings_field_downloadOwnerTimeoutMs_label: "Таймаут обрыва загрузки",
	settings_field_downloadOwnerTimeoutMs_desc: "Считать загрузку прерванной, если статус не обновлялся дольше этого времени (больше интервала пульса).",
	settings_field_requestRetryIntervalMs_label: "Интервал повтора запроса",
	settings_field_requestRetryIntervalMs_desc: "Ожидание между попытками (минимум 1 секунда).",
	settings_field_requestMaxAttempts_label: "Максимум попыток запроса",
	settings_field_requestMaxAttempts_desc: "Включая первую попытку. Оставьте пустым или введите «Без ограничений» для постоянных повторов.",
	settings_field_requestMaxAttempts_placeholder: "Пусто — без ограничений",
	settings_unlimited: "Без ограничений",
	settings_field_tagRequestTimeoutMs_label: "Таймаут запроса тега",
	settings_field_tagRequestTimeoutMs_desc: "Таймаут каждого запроса сведений о теге или его перевода.",
	settings_field_ugoiraChunkBytes_label: "Размер чанка загрузки угоира",
	settings_field_ugoiraChunkBytes_desc: "Размер фрагмента при загрузке архива угоира без кэша кадров (минимум 65 536 байт).",
	settings_field_ugoiraTrailerBytes_label: "Размер чтения конца ZIP угоира",
	settings_field_ugoiraTrailerBytes_desc: "Объём чтения с конца ZIP угоира для поиска центрального каталога (минимум 22 байта).",
	settings_field_databaseOpenTimeoutMs_label: "Таймаут открытия базы данных",
	settings_field_databaseOpenTimeoutMs_desc: "Максимальное время ожидания открытия соединения IndexedDB.",
	settings_field_domProbeIntervalMs_label: "Интервал проверки DOM",
	settings_field_domProbeIntervalMs_desc: "Пауза между проверками асинхронно загружаемых элементов страницы.",
	settings_field_domProbeMaxAttempts_label: "Максимум проверок DOM",
	settings_field_domProbeMaxAttempts_desc: "Максимальное число проверок, включая первую.",
	settings_field_toolbarProbeIntervalMs_label: "Интервал проверки панели инструментов",
	settings_field_toolbarProbeIntervalMs_desc: "Пауза между проверками появления встроенной панели Pixiv.",
	settings_field_toolbarProbeMaxAttempts_label: "Максимум проверок панели инструментов",
	settings_field_toolbarProbeMaxAttempts_desc: "Максимальное число проверок встроенной панели Pixiv.",
	settings_field_localTagRenderDebounceMs_label: "Задержка обновления UI локальных тегов",
	settings_field_localTagRenderDebounceMs_desc: "Ожидание стабилизации DOM перед обновлением элементов локальных тегов.",
	settings_field_localTagPersistDelayMs_label: "Задержка сохранения локальных тегов",
	settings_field_localTagPersistDelayMs_desc: "Задержка перед пакетным сохранением правок тегов; изменение не теряет ожидающие записи.",
	settings_field_cacheCleanupIdleTimeoutMs_label: "Макс. ожидание фоновой очистки кэша",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "Максимальное время ожидания простоя браузера для очистки постоянного кэша.",
	settings_err_required: "Введите значение.",
	settings_err_number: "Введите корректное конечное число.",
	settings_err_integer: "Введите целое число.",
	settings_err_positive: "Должно быть больше 0.",
	settings_err_nonNegative: "Не может быть меньше 0.",
	settings_err_min: "Не может быть меньше %1.",
	settings_err_option: "Выберите допустимый вариант.",
	settings_err_progressExceedsHeartbeat: "Не должно превышать интервал пульса загрузки.",
	settings_err_timeoutNotGreaterThanHeartbeat: "Должно быть больше интервала пульса загрузки."
};

// src/i18n/zh.ts
const zh = {
	install_title: "欢迎使用 Pixiv Previewer L v%1",
	upgrade_body: "<p>本脚本基于 %1 二次开发，旨在满足开发者自己的使用需求。如果您有想法或建议，欢迎前往原脚本的 %2 或在 %3 提出。</p><p>如需查看功能更新记录，请前往此脚本的 %4。</p>",
	upgrade_feedback: "Greasy Fork 反馈页面",
	upgrade_issue: "GitHub 议题",
	upgrade_versions: "版本历史页面",
	close: "关闭",
	setting_clearFollowingCache: "清除缓存",
	setting_clearFollowingCacheHelp: "本地缓存了作品详情、作品分页、动图帧与标签信息。清除后再次访问会重新请求接口。\n\n确定要清除吗？",
	setting_followingCacheCleared: "已清除缓存，请刷新页面。",
	setting_clearCacheFailed: "部分缓存清除失败，请稍后重试。",
	cache_usage: "缓存占用",
	cache_usageHelp: "作品详情 %1 个 · 作品分页 %2 个 · 动图帧 %3 个（%4）· 标签翻译 %5 个",
	label_sort: "排序作品",
	label_sorting: "正在排序作品",
	label_nextPage: "前往下一页",
	label_hideFav: "隐藏已收藏作品",
	sort_failed: "作品排序失败",
	sort_listMissing: "找不到可排序的作品列表。",
	sort_listAmbiguous: "找到 %1 个作品列表，无法确定要排序的列表。",
	sort_nextPageNotReady: "下一页的作品列表未能完成渲染。",
	sort_emptyWorksPage: "Pixiv 第 %1 页的作品接口返回了空列表，排序已中止。",
	sort_invalidWorksResponse: "作品接口返回的数据格式异常。",
	sort_reportIssue: "前往 GitHub Issue 页反馈",
	sort_rateLimited: "Pixiv 请求限流（HTTP 429）",
	sort_rateLimitHelp: "部分排序请求被限流。你可以等待重试，或中断本次排序。",
	sort_rateLimitRetry: "正在进行第 %1 次重试。",
	sort_abort: "中断排序",
	sort_bookmark: "收藏作品",
	sort_removeBookmark: "取消收藏",
	sort_bookmarkFailed: "修改收藏失败",
	sort_bookmarkSignIn: "请登录 Pixiv 后再收藏作品。",
	sort_bookmarkUnconfirmed: "Pixiv 未返回收藏编号。",
	sort_getUserWorks: "正在获取当前用户的作品…",
	sort_getWorks: "正在获取第 %1 页作品…",
	sort_retryWorks: "正在重新获取第 %1 页作品（第 %2 次重试）…",
	sort_getDetails: "正在获取作品详情（%1/%2）…",
	sort_filtering: "正在过滤作品…",
	sort_sorting: "正在对筛选结果排序…",
	preview_original: "原图",
	preview_ugoira: "动图",
	artwork_aiGenerated: "AI 生成",
	artwork_aiAssisted: "AI 辅助",
	download_title: "下载记录",
	download_close: "关闭下载记录",
	download_clearCompleted: "清空已完成记录",
	download_clearCompletedHelp: "清空已完成的下载记录",
	download_retryFailed: "重试所有失败记录",
	download_moreActions: "更多操作",
	download_ignoreRetryable: "忽略所有待重试记录",
	download_ignoreRetryableHelp: "移除所有失败和中断的下载记录",
	download_list: "图片下载列表",
	download_empty: "暂无下载记录，点击预览中的“原图”开始下载。",
	download_summary: "%1 项下载中 · %2 项已完成 · %3 项待重试",
	download_progress: "%1 的下载进度",
	download_abort: "中止下载 %1",
	download_retry: "重试下载 %1",
	download_remove: "删除记录 %1",
	download_downloading: "下载中",
	download_downloadingHere: "下载中 %1",
	download_downloadingElsewhere: "其他标签页下载中 %1",
	download_completed: "已下载",
	download_interrupted: "下载已中断，点击重试重新下载",
	download_failed: "下载失败：%1",
	download_errorNetwork: "网络错误",
	download_errorTimeout: "下载超时",
	download_errorCanceled: "下载已取消",
	tag_details: "标签详情",
	tag_openPreview: "在新标签页打开预览作品",
	tag_adding: "正在添加…",
	tag_addFailed: "添加失败，点击重试",
	tag_add: "添加到本地标签",
	tag_total: "插画漫画作品总数：%1 件",
	tag_totalAdded: "插画漫画作品总数：%1 件（新增 %2 件）",
	tag_totalRemoved: "插画漫画作品总数：%1 件（减少 %2 件）",
	tag_loadingDetails: "正在加载标签详情…",
	tag_noDescription: "暂无标签简介",
	tag_thumbnail: "%1 的缩略图",
	tag_loadFailed: "标签详情加载失败，请稍后重新悬浮重试。",
	tag_manage: "本地标签管理",
	tag_autoSort: "自动排序（访问次数越多越靠前）",
	tag_empty: "暂无本地标签。悬浮任意标签，点击“添加到本地标签”。",
	tag_visits: "访问 %1 次",
	tag_dragSort: "拖拽排序",
	tag_reorder: "调整 %1 的位置",
	tag_labelPlaceholder: "填写便于记忆的备注名",
	tag_label: "%1 的显示名称",
	tag_saveLabel: "保存备注名",
	tag_moveUp: "上移",
	tag_moveDown: "下移",
	tag_moveUpNamed: "上移 %1",
	tag_moveDownNamed: "下移 %1",
	tag_remove: "删除 %1",
	settings_title: "设置",
	settings_save: "保存",
	settings_restoreDefault: "恢复默认",
	settings_revertToPrevious: "恢复到修改前",
	settings_restoreField: "恢复 %1 的默认值",
	settings_revertField: "撤销对 %1 的修改",
	settings_restoreAll: "全部恢复默认",
	settings_confirmDiscard: "存在未保存的修改，关闭将放弃这些修改，确定要关闭吗？",
	settings_saveSuccess: "设置已保存并生效。",
	settings_saveFailed: "保存失败：%1",
	settings_saveStorageError: "写入本地存储失败，配置未更改。",
	settings_validationFailed: "存在无效配置，请修正 %1（%2）",
	settings_group_general: "通用配置",
	settings_group_preview: "作品预览",
	settings_group_sort: "作品排序",
	settings_group_localTags: "本地标签",
	settings_advancedToggle: "高级设置",
	settings_group_cache: "缓存",
	settings_group_download: "下载管理",
	settings_group_network: "网络",
	settings_group_scheduling: "内部调度",
	settings_unit_ms: "毫秒",
	settings_unit_s: "秒",
	settings_unit_hour: "小时",
	settings_unit_day: "天",
	settings_unit_pages: "页",
	settings_unit_bookmarks: "收藏",
	settings_unit_images: "张",
	settings_unit_entries: "条",
	settings_unit_works: "个作品",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "字节",
	settings_unit_times: "次",
	settings_field_language_label: "界面语言",
	settings_field_language_desc: "脚本界面的显示语言；默认跟随页面语言，不支持的语言回退为英文",
	settings_option_languageAuto: "跟随页面语言",
	settings_field_enablePreview_label: "启用作品预览",
	settings_field_enablePreview_desc: "关闭后停止弹出作品与动图预览",
	settings_field_enableAnimePreview_label: "预览动图",
	settings_field_enableAnimePreview_desc: "受“启用作品预览”总开关约束",
	settings_field_previewDelay_label: "悬停延迟",
	settings_field_previewDelay_desc: "鼠标悬停在图片上到显示预览窗口的等待时长",
	settings_field_linkBlank_label: "在新标签页打开作品",
	settings_field_linkBlank_desc: "仅作用于作品链接，不影响作者与标签链接",
	settings_field_previewHoldMs_label: "单手预览长按时间",
	settings_field_previewHoldMs_desc: "鼠标长按进入单手预览模式的时长",
	settings_field_previewLoadingOverlayDelayMs_label: "翻页加载遮罩延迟",
	settings_field_previewLoadingOverlayDelayMs_desc: "翻页而图片未就绪时，显示毛玻璃遮罩前的等待时长",
	settings_field_previewDownloadNoticeMs_label: "下载成功提示保留时间",
	settings_field_previewDownloadNoticeMs_desc: "下载原图成功后，恢复按钮文字的等待时长",
	settings_field_pageCount_label: "每次排序页数",
	settings_field_pageCount_desc: "建议设置较少的页码数，避免触发请求风控",
	settings_field_favFilter_label: "最低收藏数",
	settings_field_favFilter_desc: "排序后根据收藏数过滤展示的作品",
	settings_field_orderType_label: "排序依据",
	settings_field_orderType_desc: "排序后展示作品的顺序",
	settings_option_orderByBookmark: "按收藏数",
	settings_option_orderByDate: "按发布时间",
	settings_field_aiFilter_label: "排序过滤 AI 生成",
	settings_field_aiFilter_desc: "排序后是否过滤 AI 生成的作品",
	settings_field_aiAssistedFilter_label: "排序过滤 AI 辅助",
	settings_field_aiAssistedFilter_desc: "排序后是否过滤 AI 辅助的作品",
	settings_field_hideFavorite_label: "排序过滤已收藏",
	settings_field_hideFavorite_desc: "排序后是否过滤已收藏的作品",
	settings_field_hideByTag_label: "启用排序标签过滤",
	settings_field_hideByTag_desc: "排序后是否过滤指定标签的作品",
	settings_field_hideByTagList_label: "排序排除标签列表",
	settings_field_hideByTagList_placeholder: "排序后自定义过滤的作品标签，多个标签用英文逗号 , 分隔",
	settings_field_hideByTagList_desc: "仅在“启用排序标签过滤”时有效，忽略首尾空白且不区分大小写",
	settings_field_enableLocalTags_label: "启用本地标签管理",
	settings_field_enableLocalTags_desc: "停用会移除界面并停止统计，但保留已有本地标签数据",
	settings_field_localTagPopoverShowDelayMs_label: "浮层显示延迟",
	settings_field_localTagPopoverShowDelayMs_desc: "悬浮或聚焦标签后弹出详情浮层的延迟",
	settings_field_localTagPopoverHideDelayMs_label: "浮层关闭延迟",
	settings_field_localTagPopoverHideDelayMs_desc: "离开标签或浮层后延迟关闭的时间",
	settings_field_previewPreloadCount_label: "预览预加载窗口",
	settings_field_previewPreloadCount_desc: "包含当前页在内的预加载张数；解码缓存上限按其两倍自动计算",
	settings_field_previewCacheMaxEntries_label: "预览内部缓存容量",
	settings_field_previewCacheMaxEntries_desc: "预览分页地址与动图元数据内存 LRU 缓存各自的容量上限",
	settings_field_previewDetailsMaxStaleMs_label: "预览详情额外陈旧容忍",
	settings_field_previewDetailsMaxStaleMs_desc: "叠加在“作品详情可变信息有效期”之上使用",
	settings_field_illustrationMutableCacheTtlMs_label: "作品详情可变信息有效期",
	settings_field_illustrationMutableCacheTtlMs_desc: "控制收藏数、收藏状态等可变信息的新鲜度",
	settings_field_illustrationStaticCacheTtlMs_label: "作品详情静态信息有效期",
	settings_field_illustrationStaticCacheTtlMs_desc: "控制标题、标签、页数等静态信息的持久化有效期",
	settings_field_illustrationCacheMaxEntries_label: "作品详情缓存容量",
	settings_field_illustrationCacheMaxEntries_desc: "IndexedDB 作品详情表最大条数",
	settings_field_newIllustrationNoCacheMs_label: "新作品免缓存窗口",
	settings_field_newIllustrationNoCacheMs_desc: "发布未满该时长的作品不写入详情缓存",
	settings_field_illustPagesCacheTtlMs_label: "作品分页缓存有效期",
	settings_field_illustPagesCacheTtlMs_desc: "IndexedDB 作品分页链接缓存有效期",
	settings_field_illustPagesCacheMaxEntries_label: "作品分页缓存容量",
	settings_field_illustPagesCacheMaxEntries_desc: "IndexedDB 作品分页表最大条数",
	settings_field_userIllustrationsCacheTtlMs_label: "用户作品列表有效期",
	settings_field_userIllustrationsCacheTtlMs_desc: "Session Storage 用户作品列表缓存有效期",
	settings_field_ugoiraCacheTtlMs_label: "动图帧缓存有效期",
	settings_field_ugoiraCacheTtlMs_desc: "IndexedDB 动图帧缓存有效期",
	settings_field_ugoiraCacheMaxEntries_label: "动图帧缓存作品数上限",
	settings_field_ugoiraCacheMaxEntries_desc: "IndexedDB 动图帧表最多保留的作品数",
	settings_field_ugoiraCacheMaxBytes_label: "动图帧缓存空间上限",
	settings_field_ugoiraCacheMaxBytes_desc: "IndexedDB 动图帧总占用上限（换算为字节需为正整数）",
	settings_field_localTagMetadataCacheTtlMs_label: "本地标签详情有效期",
	settings_field_localTagMetadataCacheTtlMs_desc: "本地标签摘要与缩略图缓存有效期",
	settings_field_tagTranslationCacheTtlMs_label: "标签翻译缓存有效期",
	settings_field_tagTranslationCacheTtlMs_desc: "标签中文翻译缓存有效期",
	settings_field_tagTranslationCacheMaxEntries_label: "标签翻译缓存容量",
	settings_field_tagTranslationCacheMaxEntries_desc: "至少 2 条；超限时按容量一半向下取整淘汰最旧条目",
	settings_field_completedDownloadsMaxEntries_label: "已完成下载记录上限",
	settings_field_completedDownloadsMaxEntries_desc: "后续记录写入或更新时淘汰超出上限的旧已完成记录",
	settings_field_retryableDownloadsMaxEntries_label: "可重试下载记录上限",
	settings_field_retryableDownloadsMaxEntries_desc: "后续记录写入或更新时淘汰超出上限的旧失败/中断记录",
	settings_field_downloadProgressPersistMs_label: "进度持久化间隔",
	settings_field_downloadProgressPersistMs_desc: "下载进度写入共享存储的最小间隔（不能大于心跳间隔）",
	settings_field_downloadHeartbeatMs_label: "下载心跳间隔",
	settings_field_downloadHeartbeatMs_desc: "刷新活动下载存活时间与检查失联的间隔（必须小于失联判定时间）",
	settings_field_downloadOwnerTimeoutMs_label: "下载失联判定时间",
	settings_field_downloadOwnerTimeoutMs_desc: "超过该时长未更新状态的活动下载视为已中断（必须大于心跳间隔）",
	settings_field_requestRetryIntervalMs_label: "请求重试间隔",
	settings_field_requestRetryIntervalMs_desc: "每次重试等待时间（最短 1 秒）",
	settings_field_requestMaxAttempts_label: "最大尝试次数",
	settings_field_requestMaxAttempts_desc: "包含首次请求；留空或填“不限”表示持续重试",
	settings_field_requestMaxAttempts_placeholder: "留空表示不限",
	settings_unlimited: "不限",
	settings_field_tagRequestTimeoutMs_label: "标签请求超时",
	settings_field_tagRequestTimeoutMs_desc: "标签详情与翻译接口单次请求的超时时间",
	settings_field_ugoiraChunkBytes_label: "动图下载分块大小",
	settings_field_ugoiraChunkBytes_desc: "未命中帧缓存时分段下载动图压缩包的分块大小（至少 65536 字节）",
	settings_field_ugoiraTrailerBytes_label: "动图尾部探测大小",
	settings_field_ugoiraTrailerBytes_desc: "读取动图 ZIP 中央目录的尾部探测长度（至少 22 字节）",
	settings_field_databaseOpenTimeoutMs_label: "数据库打开超时",
	settings_field_databaseOpenTimeoutMs_desc: "等待 IndexedDB 连接打开的最大时长",
	settings_field_domProbeIntervalMs_label: "通用 DOM 探测间隔",
	settings_field_domProbeIntervalMs_desc: "等待页面异步节点渲染的探测间隔",
	settings_field_domProbeMaxAttempts_label: "通用 DOM 探测次数",
	settings_field_domProbeMaxAttempts_desc: "包含首次探测在内的最大尝试次数",
	settings_field_toolbarProbeIntervalMs_label: "工具栏探测间隔",
	settings_field_toolbarProbeIntervalMs_desc: "等待页面自带工具栏渲染的探测间隔",
	settings_field_toolbarProbeMaxAttempts_label: "工具栏探测次数",
	settings_field_toolbarProbeMaxAttempts_desc: "等待页面自带工具栏的最大尝试次数",
	settings_field_localTagRenderDebounceMs_label: "标签界面更新防抖",
	settings_field_localTagRenderDebounceMs_desc: "DOM 变动后刷新本地标签入口的防抖延迟",
	settings_field_localTagPersistDelayMs_label: "本地标签延迟保存",
	settings_field_localTagPersistDelayMs_desc: "合并标签编辑写入存储的延迟，调整时不丢失待保存数据",
	settings_field_cacheCleanupIdleTimeoutMs_label: "空闲缓存清理最长等待",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "浏览器空闲回调清理持久化缓存的最大等待时长",
	settings_err_required: "请输入数值，不能为空",
	settings_err_number: "请输入有效的有限数值",
	settings_err_integer: "必须为整数",
	settings_err_positive: "必须大于 0",
	settings_err_nonNegative: "不能小于 0",
	settings_err_min: "不能小于 %1",
	settings_err_option: "请选择有效的选项",
	settings_err_progressExceedsHeartbeat: "不能大于下载心跳间隔",
	settings_err_timeoutNotGreaterThanHeartbeat: "必须大于下载心跳间隔"
};

// src/i18n/zh-tw.ts
var zh_tw_default = {
	install_title: "歡迎使用 Pixiv Previewer L v%1",
	upgrade_body: "<p>本腳本基於 %1 二次開發，旨在滿足開發者自己的使用需求。如果您有想法或建議，歡迎前往原腳本的 %2 或在 %3 提出。</p><p>如需查看功能更新紀錄，請前往此腳本的 %4。</p>",
	upgrade_feedback: "Greasy Fork 意見回饋頁面",
	upgrade_issue: "GitHub 議題",
	upgrade_versions: "版本歷史頁面",
	close: "關閉",
	setting_clearFollowingCache: "清除快取",
	setting_clearFollowingCacheHelp: "本機快取了作品詳情、作品分頁、動圖影格與標籤資訊。清除後再次存取會重新請求介面。\n\n確定要清除嗎？",
	setting_followingCacheCleared: "已清除快取，請重新整理頁面。",
	setting_clearCacheFailed: "部分快取清除失敗，請稍後再試。",
	cache_usage: "快取佔用",
	cache_usageHelp: "作品詳情 %1 筆 · 作品分頁 %2 筆 · 動圖影格 %3 筆（%4）· 標籤翻譯 %5 筆",
	label_sort: "排序作品",
	label_sorting: "正在排序作品",
	label_nextPage: "前往下一頁",
	label_hideFav: "隱藏已收藏作品",
	sort_failed: "作品排序失敗",
	sort_listMissing: "找不到可排序的作品清單。",
	sort_listAmbiguous: "找到 %1 個作品清單，無法確定要排序的清單。",
	sort_nextPageNotReady: "下一頁的作品清單未能完成顯示。",
	sort_emptyWorksPage: "Pixiv 第 %1 頁的作品介面傳回空清單，排序已中止。",
	sort_invalidWorksResponse: "作品介面傳回的資料格式異常。",
	sort_reportIssue: "前往 GitHub Issue 頁回報問題",
	sort_rateLimited: "Pixiv 請求頻率受限（HTTP 429）",
	sort_rateLimitHelp: "部分排序請求受到頻率限制。你可以等待重試，或中斷這次排序。",
	sort_rateLimitRetry: "正在進行第 %1 次重試。",
	sort_abort: "中斷排序",
	sort_bookmark: "收藏作品",
	sort_removeBookmark: "取消收藏",
	sort_bookmarkFailed: "變更收藏失敗",
	sort_bookmarkSignIn: "請登入 Pixiv 後再收藏作品。",
	sort_bookmarkUnconfirmed: "Pixiv 未傳回收藏編號。",
	sort_getUserWorks: "正在取得目前使用者的作品…",
	sort_getWorks: "正在取得第 %1 頁作品…",
	sort_retryWorks: "正在重新取得第 %1 頁作品（第 %2 次重試）…",
	sort_getDetails: "正在取得作品詳情（%1/%2）…",
	sort_filtering: "正在過濾作品…",
	sort_sorting: "正在為篩選結果排序…",
	preview_original: "原圖",
	preview_ugoira: "動圖",
	artwork_aiGenerated: "AI 生成",
	artwork_aiAssisted: "AI 輔助",
	download_title: "下載紀錄",
	download_close: "關閉下載紀錄",
	download_clearCompleted: "清空已完成紀錄",
	download_clearCompletedHelp: "清空已完成的下載紀錄",
	download_retryFailed: "重試所有失敗紀錄",
	download_moreActions: "更多操作",
	download_ignoreRetryable: "忽略所有待重試紀錄",
	download_ignoreRetryableHelp: "移除所有失敗與中斷的下載紀錄",
	download_list: "圖片下載清單",
	download_empty: "尚無下載紀錄，點擊預覽中的「原圖」開始下載。",
	download_summary: "%1 項下載中 · %2 項已完成 · %3 項待重試",
	download_progress: "%1 的下載進度",
	download_abort: "中止下載 %1",
	download_retry: "重試下載 %1",
	download_remove: "刪除紀錄 %1",
	download_downloading: "下載中",
	download_downloadingHere: "下載中 %1",
	download_downloadingElsewhere: "其他分頁下載中 %1",
	download_completed: "已下載",
	download_interrupted: "下載已中斷，點擊重試重新下載",
	download_failed: "下載失敗：%1",
	download_errorNetwork: "網路錯誤",
	download_errorTimeout: "下載逾時",
	download_errorCanceled: "下載已取消",
	tag_details: "標籤詳情",
	tag_openPreview: "在新分頁開啟預覽作品",
	tag_adding: "正在新增…",
	tag_addFailed: "新增失敗，點擊重試",
	tag_add: "新增至本地標籤",
	tag_total: "插畫漫畫作品總數：%1 件",
	tag_totalAdded: "插畫漫畫作品總數：%1 件（新增 %2 件）",
	tag_totalRemoved: "插畫漫畫作品總數：%1 件（減少 %2 件）",
	tag_loadingDetails: "正在載入標籤詳情…",
	tag_noDescription: "尚無標籤簡介",
	tag_thumbnail: "%1 的縮圖",
	tag_loadFailed: "標籤詳情載入失敗，請稍後重新懸停重試。",
	tag_manage: "本地標籤管理",
	tag_autoSort: "自動排序（存取次數越多越靠前）",
	tag_empty: "尚無本地標籤。懸停任意標籤，點擊「新增至本地標籤」。",
	tag_visits: "存取 %1 次",
	tag_dragSort: "拖曳排序",
	tag_reorder: "調整 %1 的位置",
	tag_labelPlaceholder: "填寫便於記憶的備註名稱",
	tag_label: "%1 的顯示名稱",
	tag_saveLabel: "儲存備註名稱",
	tag_moveUp: "上移",
	tag_moveDown: "下移",
	tag_moveUpNamed: "上移 %1",
	tag_moveDownNamed: "下移 %1",
	tag_remove: "刪除 %1",
	settings_title: "設定",
	settings_save: "儲存",
	settings_restoreDefault: "還原預設值",
	settings_revertToPrevious: "還原至修改前",
	settings_restoreField: "還原 %1 的預設值",
	settings_revertField: "復原對 %1 的修改",
	settings_restoreAll: "全部還原預設值",
	settings_confirmDiscard: "存在未儲存的修改，關閉將放棄這些修改，確定要關閉嗎？",
	settings_saveSuccess: "設定已儲存並生效。",
	settings_saveFailed: "儲存失敗：%1",
	settings_saveStorageError: "寫入本機儲存空間失敗，設定未變更。",
	settings_validationFailed: "存在無效設定，請修正 %1（%2）",
	settings_group_general: "一般設定",
	settings_group_preview: "作品預覽",
	settings_group_sort: "作品排序",
	settings_group_localTags: "本地標籤",
	settings_advancedToggle: "進階設定",
	settings_group_cache: "快取",
	settings_group_download: "下載管理",
	settings_group_network: "網路",
	settings_group_scheduling: "內部排程",
	settings_unit_ms: "毫秒",
	settings_unit_s: "秒",
	settings_unit_hour: "小時",
	settings_unit_day: "天",
	settings_unit_pages: "頁",
	settings_unit_bookmarks: "收藏",
	settings_unit_images: "張",
	settings_unit_entries: "筆",
	settings_unit_works: "個作品",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "位元組",
	settings_unit_times: "次",
	settings_field_language_label: "介面語言",
	settings_field_language_desc: "腳本介面的顯示語言；預設跟隨頁面語言，不支援的語言將回退為英文",
	settings_option_languageAuto: "跟隨頁面語言",
	settings_field_enablePreview_label: "啟用作品預覽",
	settings_field_enablePreview_desc: "關閉後停止彈出作品與動圖預覽",
	settings_field_enableAnimePreview_label: "預覽動圖",
	settings_field_enableAnimePreview_desc: "受「啟用作品預覽」總開關約束",
	settings_field_previewDelay_label: "懸停延遲",
	settings_field_previewDelay_desc: "滑鼠懸停在圖片上到顯示預覽視窗的等待時長",
	settings_field_linkBlank_label: "在新分頁開啟作品",
	settings_field_linkBlank_desc: "僅作用於作品連結，不影響作者與標籤連結",
	settings_field_previewHoldMs_label: "單手預覽長按時間",
	settings_field_previewHoldMs_desc: "滑鼠長按進入單手預覽模式的時長",
	settings_field_previewLoadingOverlayDelayMs_label: "翻頁載入遮罩延遲",
	settings_field_previewLoadingOverlayDelayMs_desc: "翻頁而圖片尚未就緒時，顯示模糊遮罩前的等待時長",
	settings_field_previewDownloadNoticeMs_label: "下載成功提示保留時間",
	settings_field_previewDownloadNoticeMs_desc: "下載原圖成功後，恢復按鈕文字的等待時長",
	settings_field_pageCount_label: "每次排序頁數",
	settings_field_pageCount_desc: "建議設定較少的頁碼數，避免觸發請求風控",
	settings_field_favFilter_label: "最低收藏數",
	settings_field_favFilter_desc: "排序後依收藏數過濾顯示的作品",
	settings_field_orderType_label: "排序依據",
	settings_field_orderType_desc: "排序後顯示作品的順序",
	settings_option_orderByBookmark: "依收藏數",
	settings_option_orderByDate: "依發佈時間",
	settings_field_aiFilter_label: "排序過濾 AI 生成",
	settings_field_aiFilter_desc: "排序後是否過濾 AI 生成的作品",
	settings_field_aiAssistedFilter_label: "排序過濾 AI 輔助",
	settings_field_aiAssistedFilter_desc: "排序後是否過濾 AI 輔助的作品",
	settings_field_hideFavorite_label: "排序過濾已收藏",
	settings_field_hideFavorite_desc: "排序後是否過濾已收藏的作品",
	settings_field_hideByTag_label: "啟用排序標籤過濾",
	settings_field_hideByTag_desc: "排序後是否過濾指定標籤的作品",
	settings_field_hideByTagList_label: "排序排除標籤清單",
	settings_field_hideByTagList_placeholder: "排序後自訂過濾的作品標籤，多個標籤以半形逗號 , 分隔",
	settings_field_hideByTagList_desc: "僅在「啟用排序標籤過濾」時有效，忽略前後空白且不區分大小寫",
	settings_field_enableLocalTags_label: "啟用本地標籤管理",
	settings_field_enableLocalTags_desc: "停用會移除介面並停止統計，但保留已有本地標籤資料",
	settings_field_localTagPopoverShowDelayMs_label: "浮層顯示延遲",
	settings_field_localTagPopoverShowDelayMs_desc: "懸停或聚焦標籤後彈出詳情浮層的延遲",
	settings_field_localTagPopoverHideDelayMs_label: "浮層關閉延遲",
	settings_field_localTagPopoverHideDelayMs_desc: "離開標籤或浮層後延遲關閉的時間",
	settings_field_previewPreloadCount_label: "預覽預載視窗",
	settings_field_previewPreloadCount_desc: "包含目前頁面在內的預載張數；解碼快取上限依其兩倍自動計算",
	settings_field_previewCacheMaxEntries_label: "預覽內部快取容量",
	settings_field_previewCacheMaxEntries_desc: "預覽分頁網址與動圖中繼資料記憶體 LRU 快取各自的容量上限",
	settings_field_previewDetailsMaxStaleMs_label: "預覽詳情額外陳舊容忍",
	settings_field_previewDetailsMaxStaleMs_desc: "疊加在「作品詳情可變資訊有效期限」之上使用",
	settings_field_illustrationMutableCacheTtlMs_label: "作品詳情可變資訊有效期限",
	settings_field_illustrationMutableCacheTtlMs_desc: "控制收藏數、收藏狀態等可變資訊的新鮮度",
	settings_field_illustrationStaticCacheTtlMs_label: "作品詳情靜態資訊有效期限",
	settings_field_illustrationStaticCacheTtlMs_desc: "控制標題、標籤、頁數等靜態資訊的持久化有效期限",
	settings_field_illustrationCacheMaxEntries_label: "作品詳情快取容量",
	settings_field_illustrationCacheMaxEntries_desc: "IndexedDB 作品詳情表最大筆數",
	settings_field_newIllustrationNoCacheMs_label: "新作品免快取視窗",
	settings_field_newIllustrationNoCacheMs_desc: "發佈未滿該時長的作品不寫入詳情快取",
	settings_field_illustPagesCacheTtlMs_label: "作品分頁快取有效期限",
	settings_field_illustPagesCacheTtlMs_desc: "IndexedDB 作品分頁連結快取有效期限",
	settings_field_illustPagesCacheMaxEntries_label: "作品分頁快取容量",
	settings_field_illustPagesCacheMaxEntries_desc: "IndexedDB 作品分頁表最大筆數",
	settings_field_userIllustrationsCacheTtlMs_label: "使用者作品清單有效期限",
	settings_field_userIllustrationsCacheTtlMs_desc: "Session Storage 使用者作品清單快取有效期限",
	settings_field_ugoiraCacheTtlMs_label: "動圖影格快取有效期限",
	settings_field_ugoiraCacheTtlMs_desc: "IndexedDB 動圖影格快取有效期限",
	settings_field_ugoiraCacheMaxEntries_label: "動圖影格快取作品數上限",
	settings_field_ugoiraCacheMaxEntries_desc: "IndexedDB 動圖影格表最多保留的作品數",
	settings_field_ugoiraCacheMaxBytes_label: "動圖影格快取空間上限",
	settings_field_ugoiraCacheMaxBytes_desc: "IndexedDB 動圖影格總佔用上限（換算為位元組須為正整數）",
	settings_field_localTagMetadataCacheTtlMs_label: "本地標籤詳情有效期限",
	settings_field_localTagMetadataCacheTtlMs_desc: "本地標籤摘要與縮圖快取有效期限",
	settings_field_tagTranslationCacheTtlMs_label: "標籤翻譯快取有效期限",
	settings_field_tagTranslationCacheTtlMs_desc: "標籤中文翻譯快取有效期限",
	settings_field_tagTranslationCacheMaxEntries_label: "標籤翻譯快取容量",
	settings_field_tagTranslationCacheMaxEntries_desc: "至少 2 筆；超限時依容量一半無條件捨去淘汰最舊項目",
	settings_field_completedDownloadsMaxEntries_label: "已完成下載紀錄上限",
	settings_field_completedDownloadsMaxEntries_desc: "後續紀錄寫入或更新時淘汰超出上限的舊已完成紀錄",
	settings_field_retryableDownloadsMaxEntries_label: "可重試下載紀錄上限",
	settings_field_retryableDownloadsMaxEntries_desc: "後續紀錄寫入或更新時淘汰超出上限的舊失敗／中斷紀錄",
	settings_field_downloadProgressPersistMs_label: "進度持久化間隔",
	settings_field_downloadProgressPersistMs_desc: "下載進度寫入共享儲存空間的最小間隔（不能大於心跳間隔）",
	settings_field_downloadHeartbeatMs_label: "下載心跳間隔",
	settings_field_downloadHeartbeatMs_desc: "重新整理活動下載存活時間與檢查失聯的間隔（必須小於失聯判定時間）",
	settings_field_downloadOwnerTimeoutMs_label: "下載失聯判定時間",
	settings_field_downloadOwnerTimeoutMs_desc: "超過該時長未更新狀態的活動下載視為已中斷（必須大於心跳間隔）",
	settings_field_requestRetryIntervalMs_label: "請求重試間隔",
	settings_field_requestRetryIntervalMs_desc: "每次重試等待時間（最短 1 秒）",
	settings_field_requestMaxAttempts_label: "最大嘗試次數",
	settings_field_requestMaxAttempts_desc: "包含首次請求；留空或輸入「不限」表示持續重試",
	settings_field_requestMaxAttempts_placeholder: "留空表示不限",
	settings_unlimited: "不限",
	settings_field_tagRequestTimeoutMs_label: "標籤請求逾時",
	settings_field_tagRequestTimeoutMs_desc: "標籤詳情與翻譯介面單次請求的逾時時間",
	settings_field_ugoiraChunkBytes_label: "動圖下載分塊大小",
	settings_field_ugoiraChunkBytes_desc: "未命中影格快取時分段下載動圖壓縮檔的分塊大小（至少 65,536 位元組）",
	settings_field_ugoiraTrailerBytes_label: "動圖尾部探測大小",
	settings_field_ugoiraTrailerBytes_desc: "讀取動圖 ZIP 中央目錄的尾部探測長度（至少 22 位元組）",
	settings_field_databaseOpenTimeoutMs_label: "資料庫開啟逾時",
	settings_field_databaseOpenTimeoutMs_desc: "等待 IndexedDB 連線開啟的最大時長",
	settings_field_domProbeIntervalMs_label: "一般 DOM 探測間隔",
	settings_field_domProbeIntervalMs_desc: "等待頁面非同步節點渲染的探測間隔",
	settings_field_domProbeMaxAttempts_label: "一般 DOM 探測次數",
	settings_field_domProbeMaxAttempts_desc: "包含首次探測在內的最大嘗試次數",
	settings_field_toolbarProbeIntervalMs_label: "工具列探測間隔",
	settings_field_toolbarProbeIntervalMs_desc: "等待頁面內建工具列渲染的探測間隔",
	settings_field_toolbarProbeMaxAttempts_label: "工具列探測次數",
	settings_field_toolbarProbeMaxAttempts_desc: "等待頁面內建工具列的最大嘗試次數",
	settings_field_localTagRenderDebounceMs_label: "標籤介面更新防抖動",
	settings_field_localTagRenderDebounceMs_desc: "DOM 變動後重新整理本地標籤入口的防抖動延遲",
	settings_field_localTagPersistDelayMs_label: "本地標籤延遲儲存",
	settings_field_localTagPersistDelayMs_desc: "合併標籤編輯寫入儲存空間的延遲，調整時不遺失待儲存資料",
	settings_field_cacheCleanupIdleTimeoutMs_label: "閒置快取清理最長等待",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "瀏覽器閒置回呼清理持久化快取的最大等待時長",
	settings_err_required: "請輸入數值，不能為空",
	settings_err_number: "請輸入有效的有限數值",
	settings_err_integer: "必須為整數",
	settings_err_positive: "必須大於 0",
	settings_err_nonNegative: "不能小於 0",
	settings_err_min: "不能小於 %1",
	settings_err_option: "請選擇有效的選項",
	settings_err_progressExceedsHeartbeat: "不能大於下載心跳間隔",
	settings_err_timeoutNotGreaterThanHeartbeat: "必須大於下載心跳間隔"
};

// src/i18n/index.ts
const catalogs = /* @__PURE__ */ new Map([
	["de", de_default],
	["en", en_default],
	["fr", fr_default],
	["ja", ja_default],
	["ko", ko_default],
	["ru", ru_default]
]);
let locale = "en";
let texts = en_default;
let lastLang;
const resolveLocale = (rawLang) => {
	const normalized = rawLang.trim().toLowerCase().replace(/_/g, "-");
	if (!normalized) return ["en", en_default];
	const parts = normalized.split("-");
	const language = parts[0];
	if (language === "zh") return parts.includes("hant") || !parts.includes("hans") && parts.some((part) => part === "tw" || part === "hk" || part === "mo") ? ["zh-TW", zh_tw_default] : ["zh-CN", zh];
	const catalog = catalogs.get(language);
	return catalog ? [language, catalog] : ["en", en_default];
};
const setLocale = (preferredLang = "auto", pageLang = document.documentElement?.lang ?? "") => {
	const rawLang = preferredLang && preferredLang !== "auto" ? preferredLang : pageLang;
	if (rawLang === lastLang) return;
	lastLang = rawLang;
	[locale, texts] = resolveLocale(rawLang);
};
const formatText = (message, ...values) => message.replace(/%(\d+)/g, (placeholder, index) => String(values[Number(index) - 1] ?? placeholder));

// src/constants/settings.ts
const SETTING_GROUPS = [
	{
		id: "general",
		section: "common"
	},
	{
		id: "preview",
		section: "common"
	},
	{
		id: "sort",
		section: "common"
	},
	{
		id: "localTags",
		section: "common"
	},
	{
		id: "cache",
		section: "advanced"
	},
	{
		id: "download",
		section: "advanced"
	},
	{
		id: "network",
		section: "advanced"
	},
	{
		id: "scheduling",
		section: "advanced"
	}
];
/** 用户可见配置字段的唯一清单，由 `UserSettingKey` 约束并明确排除 `version` */
const SETTING_FIELD_MAP = {
	language: {
		key: "language",
		section: "common",
		group: "general",
		control: "select",
		options: [
			{
				value: "auto",
				labelKey: "settings_option_languageAuto"
			},
			{
				value: "zh-CN",
				label: "简体中文"
			},
			{
				value: "zh-TW",
				label: "繁體中文"
			},
			{
				value: "en",
				label: "English"
			},
			{
				value: "ja",
				label: "日本語"
			},
			{
				value: "ko",
				label: "한국어"
			},
			{
				value: "ru",
				label: "Русский"
			},
			{
				value: "de",
				label: "Deutsch"
			},
			{
				value: "fr",
				label: "Français"
			}
		]
	},
	enablePreview: {
		key: "enablePreview",
		section: "common",
		group: "preview",
		control: "boolean"
	},
	enableAnimePreview: {
		key: "enableAnimePreview",
		section: "common",
		group: "preview",
		control: "boolean"
	},
	previewDelay: {
		key: "previewDelay",
		section: "common",
		group: "preview",
		control: "number",
		unitKey: "settings_unit_ms",
		min: 0
	},
	linkBlank: {
		key: "linkBlank",
		section: "common",
		group: "preview",
		control: "boolean"
	},
	previewHoldMs: {
		key: "previewHoldMs",
		section: "common",
		group: "preview",
		control: "number",
		unitKey: "settings_unit_ms"
	},
	previewLoadingOverlayDelayMs: {
		key: "previewLoadingOverlayDelayMs",
		section: "common",
		group: "preview",
		control: "number",
		unitKey: "settings_unit_ms",
		min: 0
	},
	previewDownloadNoticeMs: {
		key: "previewDownloadNoticeMs",
		section: "common",
		group: "preview",
		control: "number",
		unitKey: "settings_unit_s",
		scale: 1e3,
		min: 0
	},
	pageCount: {
		key: "pageCount",
		section: "common",
		group: "sort",
		control: "number",
		unitKey: "settings_unit_pages",
		min: 1,
		integer: true
	},
	favFilter: {
		key: "favFilter",
		section: "common",
		group: "sort",
		control: "number",
		unitKey: "settings_unit_bookmarks",
		min: 0,
		integer: true
	},
	orderType: {
		key: "orderType",
		section: "common",
		group: "sort",
		control: "select",
		options: [{
			value: 0,
			labelKey: "settings_option_orderByBookmark"
		}, {
			value: 1,
			labelKey: "settings_option_orderByDate"
		}]
	},
	aiFilter: {
		key: "aiFilter",
		section: "common",
		group: "sort",
		control: "boolean"
	},
	aiAssistedFilter: {
		key: "aiAssistedFilter",
		section: "common",
		group: "sort",
		control: "boolean"
	},
	hideFavorite: {
		key: "hideFavorite",
		section: "common",
		group: "sort",
		control: "boolean"
	},
	hideByTag: {
		key: "hideByTag",
		section: "common",
		group: "sort",
		control: "boolean"
	},
	hideByTagList: {
		key: "hideByTagList",
		section: "common",
		group: "sort",
		control: "text",
		placeholderKey: "settings_field_hideByTagList_placeholder"
	},
	enableLocalTags: {
		key: "enableLocalTags",
		section: "common",
		group: "localTags",
		control: "boolean"
	},
	localTagPopoverShowDelayMs: {
		key: "localTagPopoverShowDelayMs",
		section: "common",
		group: "localTags",
		control: "number",
		unitKey: "settings_unit_ms",
		min: 0
	},
	localTagPopoverHideDelayMs: {
		key: "localTagPopoverHideDelayMs",
		section: "common",
		group: "localTags",
		control: "number",
		unitKey: "settings_unit_ms",
		min: 0
	},
	previewPreloadCount: {
		key: "previewPreloadCount",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_images",
		min: 1,
		integer: true
	},
	previewCacheMaxEntries: {
		key: "previewCacheMaxEntries",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_entries",
		min: 1,
		integer: true
	},
	previewDetailsMaxStaleMs: {
		key: "previewDetailsMaxStaleMs",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_hour",
		scale: 36e5
	},
	illustrationMutableCacheTtlMs: {
		key: "illustrationMutableCacheTtlMs",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_hour",
		scale: 36e5
	},
	illustrationStaticCacheTtlMs: {
		key: "illustrationStaticCacheTtlMs",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_day",
		scale: 864e5
	},
	illustrationCacheMaxEntries: {
		key: "illustrationCacheMaxEntries",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_entries",
		min: 1,
		integer: true
	},
	newIllustrationNoCacheMs: {
		key: "newIllustrationNoCacheMs",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_hour",
		scale: 36e5
	},
	illustPagesCacheTtlMs: {
		key: "illustPagesCacheTtlMs",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_day",
		scale: 864e5
	},
	illustPagesCacheMaxEntries: {
		key: "illustPagesCacheMaxEntries",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_entries",
		min: 1,
		integer: true
	},
	userIllustrationsCacheTtlMs: {
		key: "userIllustrationsCacheTtlMs",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_hour",
		scale: 36e5
	},
	ugoiraCacheTtlMs: {
		key: "ugoiraCacheTtlMs",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_day",
		scale: 864e5
	},
	ugoiraCacheMaxEntries: {
		key: "ugoiraCacheMaxEntries",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_works",
		min: 1,
		integer: true
	},
	ugoiraCacheMaxBytes: {
		key: "ugoiraCacheMaxBytes",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_mib",
		scale: 1048576,
		integer: true
	},
	localTagMetadataCacheTtlMs: {
		key: "localTagMetadataCacheTtlMs",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_day",
		scale: 864e5
	},
	tagTranslationCacheTtlMs: {
		key: "tagTranslationCacheTtlMs",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_day",
		scale: 864e5
	},
	tagTranslationCacheMaxEntries: {
		key: "tagTranslationCacheMaxEntries",
		section: "advanced",
		group: "cache",
		control: "number",
		unitKey: "settings_unit_entries",
		min: 2,
		integer: true
	},
	completedDownloadsMaxEntries: {
		key: "completedDownloadsMaxEntries",
		section: "advanced",
		group: "download",
		control: "number",
		unitKey: "settings_unit_entries",
		min: 1,
		integer: true
	},
	retryableDownloadsMaxEntries: {
		key: "retryableDownloadsMaxEntries",
		section: "advanced",
		group: "download",
		control: "number",
		unitKey: "settings_unit_entries",
		min: 1,
		integer: true
	},
	downloadProgressPersistMs: {
		key: "downloadProgressPersistMs",
		section: "advanced",
		group: "download",
		control: "number",
		unitKey: "settings_unit_s",
		scale: 1e3
	},
	downloadHeartbeatMs: {
		key: "downloadHeartbeatMs",
		section: "advanced",
		group: "download",
		control: "number",
		unitKey: "settings_unit_s",
		scale: 1e3
	},
	downloadOwnerTimeoutMs: {
		key: "downloadOwnerTimeoutMs",
		section: "advanced",
		group: "download",
		control: "number",
		unitKey: "settings_unit_s",
		scale: 1e3
	},
	requestRetryIntervalMs: {
		key: "requestRetryIntervalMs",
		section: "advanced",
		group: "network",
		control: "number",
		unitKey: "settings_unit_s",
		scale: 1e3,
		min: 1e3
	},
	requestMaxAttempts: {
		key: "requestMaxAttempts",
		section: "advanced",
		group: "network",
		control: "number",
		unitKey: "settings_unit_times",
		min: 1,
		integer: true,
		allowNullUnlimited: true,
		placeholderKey: "settings_field_requestMaxAttempts_placeholder"
	},
	tagRequestTimeoutMs: {
		key: "tagRequestTimeoutMs",
		section: "advanced",
		group: "network",
		control: "number",
		unitKey: "settings_unit_s",
		scale: 1e3
	},
	ugoiraChunkBytes: {
		key: "ugoiraChunkBytes",
		section: "advanced",
		group: "network",
		control: "number",
		unitKey: "settings_unit_bytes",
		min: 65536,
		integer: true
	},
	ugoiraTrailerBytes: {
		key: "ugoiraTrailerBytes",
		section: "advanced",
		group: "network",
		control: "number",
		unitKey: "settings_unit_bytes",
		min: 22,
		integer: true
	},
	databaseOpenTimeoutMs: {
		key: "databaseOpenTimeoutMs",
		section: "advanced",
		group: "scheduling",
		control: "number",
		unitKey: "settings_unit_s",
		scale: 1e3
	},
	domProbeIntervalMs: {
		key: "domProbeIntervalMs",
		section: "advanced",
		group: "scheduling",
		control: "number",
		unitKey: "settings_unit_ms"
	},
	domProbeMaxAttempts: {
		key: "domProbeMaxAttempts",
		section: "advanced",
		group: "scheduling",
		control: "number",
		unitKey: "settings_unit_times",
		min: 1,
		integer: true
	},
	toolbarProbeIntervalMs: {
		key: "toolbarProbeIntervalMs",
		section: "advanced",
		group: "scheduling",
		control: "number",
		unitKey: "settings_unit_ms"
	},
	toolbarProbeMaxAttempts: {
		key: "toolbarProbeMaxAttempts",
		section: "advanced",
		group: "scheduling",
		control: "number",
		unitKey: "settings_unit_times",
		min: 1,
		integer: true
	},
	localTagRenderDebounceMs: {
		key: "localTagRenderDebounceMs",
		section: "advanced",
		group: "scheduling",
		control: "number",
		unitKey: "settings_unit_ms",
		min: 0
	},
	localTagPersistDelayMs: {
		key: "localTagPersistDelayMs",
		section: "advanced",
		group: "scheduling",
		control: "number",
		unitKey: "settings_unit_ms",
		min: 0
	},
	cacheCleanupIdleTimeoutMs: {
		key: "cacheCleanupIdleTimeoutMs",
		section: "advanced",
		group: "scheduling",
		control: "number",
		unitKey: "settings_unit_s",
		scale: 1e3
	}
};
const SETTING_FIELDS = Object.values(SETTING_FIELD_MAP);
const USER_SETTING_KEYS = SETTING_FIELDS.map((field) => field.key);
/** 将内部存储值格式化为面板输入值 */
const formatSettingInputValue = (descriptor, value) => {
	if (descriptor.control === "boolean") return Boolean(value);
	if (descriptor.control === "number") {
		if (value === null) return "";
		const scale = descriptor.scale ?? 1;
		return String(Number((value / scale).toPrecision(12)));
	}
	return String(value ?? "");
};
/** 校验内部表示的单个字段值是否合法 */
const validateSettingValue = (descriptor, value) => {
	switch (descriptor.control) {
		case "boolean": return typeof value === "boolean" ? null : texts.settings_err_option;
		case "text": return typeof value === "string" ? null : texts.settings_err_required;
		case "select": return descriptor.options?.some((opt) => opt.value === value) ? null : texts.settings_err_option;
		case "number":
			if (value === null) return descriptor.allowNullUnlimited ? null : texts.settings_err_required;
			if (typeof value !== "number" || !Number.isFinite(value)) return texts.settings_err_number;
			if (descriptor.integer && !Number.isInteger(value)) return texts.settings_err_integer;
			if (descriptor.min !== void 0) {
				if (descriptor.min === 0 && value < 0) return texts.settings_err_nonNegative;
				if (value < descriptor.min) {
					const displayMin = descriptor.scale ? Number((descriptor.min / descriptor.scale).toPrecision(12)) : descriptor.min;
					const minText = descriptor.unitKey ? `${displayMin} ${texts[descriptor.unitKey]}` : displayMin;
					return formatText(texts.settings_err_min, minText);
				}
			} else if (value <= 0) return texts.settings_err_positive;
			return null;
	}
};
/** 解析并校验来自配置面板的单个用户输入 */
const parseSettingInput = (descriptor, rawValue) => {
	if (descriptor.control === "boolean") return {
		ok: true,
		value: Boolean(rawValue)
	};
	if (descriptor.control === "text") return {
		ok: true,
		value: String(rawValue)
	};
	if (descriptor.control === "select") {
		const option = descriptor.options?.find((opt) => String(opt.value) === String(rawValue));
		if (!option) return {
			ok: false,
			message: texts.settings_err_option
		};
		return {
			ok: true,
			value: option.value
		};
	}
	const trimmed = String(rawValue).trim();
	if (!trimmed || descriptor.allowNullUnlimited && trimmed.toLowerCase() === texts.settings_unlimited.toLowerCase()) {
		if (descriptor.allowNullUnlimited) return {
			ok: true,
			value: null
		};
		return {
			ok: false,
			message: texts.settings_err_required
		};
	}
	const rawNumber = Number(trimmed);
	if (!Number.isFinite(rawNumber)) return {
		ok: false,
		message: texts.settings_err_number
	};
	const scale = descriptor.scale ?? 1;
	const scaled = Number((rawNumber * scale).toPrecision(12));
	const error = validateSettingValue(descriptor, scaled);
	if (error) return {
		ok: false,
		message: error
	};
	return {
		ok: true,
		value: scaled
	};
};

// src/utils/setting.ts
const SETTINGS_KEY = "PIXIV_PREVIEWER_L_SETTINGS";
let activeSettings = null;
let syncListenerRegistered = false;
const listeners$1 = /* @__PURE__ */ new Set();
const normalizeStoredSettings = (raw) => {
	const normalized = { ...g_defaultSettings };
	if (!raw || typeof raw !== "object") return normalized;
	const record = raw;
	if (typeof record.version === "string") normalized.version = record.version;
	const target = normalized;
	for (const descriptor of SETTING_FIELDS) {
		if (!Object.hasOwn(record, descriptor.key)) continue;
		const value = record[descriptor.key];
		if (validateSettingValue(descriptor, value) === null) target[descriptor.key] = value;
	}
	return normalized;
};
const notifyListeners = (next, prev, source) => {
	for (const listener of listeners$1) try {
		listener({ ...next }, { ...prev }, source);
	} catch (error) {
		iLog.e("Failed to notify settings listener:", error);
	}
};
const ensureSyncListener = () => {
	if (syncListenerRegistered) return;
	syncListenerRegistered = true;
	GM_addValueChangeListener(SETTINGS_KEY, (_key, oldValue, newValue, remote) => {
		if (!remote) return;
		const prev = activeSettings ?? normalizeStoredSettings(oldValue);
		const next = normalizeStoredSettings(newValue);
		activeSettings = next;
		setLocale(next.language);
		notifyListeners(next, prev, "remote");
	});
};
const validateCandidateSettings = (candidate) => {
	const errors = [];
	const record = candidate;
	for (const descriptor of SETTING_FIELDS) {
		const error = validateSettingValue(descriptor, record[descriptor.key]);
		if (error) errors.push({
			key: descriptor.key,
			message: error
		});
	}
	if (candidate.downloadProgressPersistMs > candidate.downloadHeartbeatMs && !errors.some((e) => e.key === "downloadProgressPersistMs")) errors.push({
		key: "downloadProgressPersistMs",
		message: texts.settings_err_progressExceedsHeartbeat
	});
	if (candidate.downloadHeartbeatMs >= candidate.downloadOwnerTimeoutMs && !errors.some((e) => e.key === "downloadOwnerTimeoutMs")) errors.push({
		key: "downloadOwnerTimeoutMs",
		message: texts.settings_err_timeoutNotGreaterThanHeartbeat
	});
	return errors;
};
const getSettings = () => {
	ensureSyncListener();
	if (!activeSettings) {
		activeSettings = normalizeStoredSettings(GM_getValue(SETTINGS_KEY));
		setLocale(activeSettings.language);
	}
	return { ...activeSettings };
};
const subscribeSettings = (listener) => {
	ensureSyncListener();
	listeners$1.add(listener);
	return () => {
		listeners$1.delete(listener);
	};
};
/** 校验并完整保存用户配置（仅更新指定用户字段，保留最新远程未编辑字段及内部 `version`） */
const saveUserSettings = (edits) => {
	ensureSyncListener();
	let latest;
	try {
		latest = normalizeStoredSettings(GM_getValue(SETTINGS_KEY));
	} catch (error) {
		iLog.e("Failed to read latest settings before saving:", error);
		return {
			ok: false,
			errors: [{
				key: null,
				message: texts.settings_saveStorageError
			}]
		};
	}
	const candidate = { ...latest };
	const candidateRecord = candidate;
	const editsRecord = edits;
	for (const descriptor of SETTING_FIELDS) if (Object.hasOwn(editsRecord, descriptor.key)) candidateRecord[descriptor.key] = editsRecord[descriptor.key];
	candidate.version = latest.version;
	const errors = validateCandidateSettings(candidate);
	if (errors.length > 0) return {
		ok: false,
		errors
	};
	try {
		GM_setValue(SETTINGS_KEY, candidate);
	} catch (error) {
		iLog.e("Failed to save settings:", error);
		return {
			ok: false,
			errors: [{
				key: null,
				message: texts.settings_saveStorageError
			}]
		};
	}
	const prev = activeSettings ? { ...activeSettings } : latest;
	activeSettings = { ...candidate };
	setLocale(candidate.language);
	notifyListeners(candidate, prev, "local");
	return {
		ok: true,
		settings: { ...candidate }
	};
};
/** 仅更新内部版本元数据，不改变任何用户配置字段 */
const updateInternalVersion = (version) => {
	ensureSyncListener();
	try {
		const next = {
			...normalizeStoredSettings(GM_getValue(SETTINGS_KEY)),
			version
		};
		GM_setValue(SETTINGS_KEY, next);
		activeSettings = next;
		return true;
	} catch (error) {
		iLog.e("Failed to update internal script version:", error);
		return false;
	}
};

// src/databases/connection.ts
const INDEX_DB_NAME = "PIXIV_PREVIEWER_L";
/** 2：拆分静态/可变字段的缓存时间，并新增动图帧缓存表 */
const INDEX_DB_VERSION = 2;
const ILLUSTRATION_DETAILS_CACHE_TABLE_KEY = "illustrationDetailsCache";
const ILLUST_PAGES_CACHE_TABLE_KEY = "illustPagesCache";
const UGOIRA_FRAMES_CACHE_TABLE_KEY = "ugoiraFramesCache";
const STATIC_DATE_INDEX = "staticDate";
const CACHE_DATE_INDEX = "cacheDate";
const CACHE_TABLE_KEYS = [
	ILLUSTRATION_DETAILS_CACHE_TABLE_KEY,
	ILLUST_PAGES_CACHE_TABLE_KEY,
	UGOIRA_FRAMES_CACHE_TABLE_KEY
];
let dbPromise = null;
let hasLoggedOpenError = false;
const openDatabase = () => new Promise((resolve, reject) => {
	if (typeof indexedDB === "undefined") {
		reject(/* @__PURE__ */ new Error("IndexedDB is not available"));
		return;
	}
	let settled = false;
	const settle = (action) => {
		if (settled) return;
		settled = true;
		clearTimeout(timeout);
		action();
	};
	const timeout = setTimeout(() => {
		settle(() => reject(/* @__PURE__ */ new Error("Opening IndexedDB timed out")));
	}, getSettings().databaseOpenTimeoutMs);
	const request = indexedDB.open(INDEX_DB_NAME, INDEX_DB_VERSION);
	request.onupgradeneeded = () => {
		const db = request.result;
		CACHE_TABLE_KEYS.forEach((key) => {
			if (db.objectStoreNames.contains(key)) db.deleteObjectStore(key);
		});
		db.createObjectStore(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, { keyPath: "id" }).createIndex(STATIC_DATE_INDEX, "staticDate");
		db.createObjectStore(ILLUST_PAGES_CACHE_TABLE_KEY, { keyPath: "id" }).createIndex(CACHE_DATE_INDEX, "cacheDate");
		db.createObjectStore(UGOIRA_FRAMES_CACHE_TABLE_KEY, { keyPath: "id" }).createIndex(CACHE_DATE_INDEX, "cacheDate");
	};
	request.onsuccess = () => {
		const db = request.result;
		iLog.d("Open IndexedDB successfully:", db);
		db.onversionchange = () => {
			db.close();
			dbPromise = null;
		};
		settle(() => resolve(db));
	};
	request.onerror = () => {
		if (!hasLoggedOpenError) {
			hasLoggedOpenError = true;
			iLog.e("An error occurred while requesting IndexedDB", request.error);
		}
		settle(() => reject(request.error ?? /* @__PURE__ */ new Error("Failed to open IndexedDB")));
	};
	request.onblocked = () => {
		iLog.w("IndexedDB upgrade is blocked by another tab, cache disabled.");
		settle(() => reject(/* @__PURE__ */ new Error("IndexedDB upgrade is blocked")));
	};
});
/** 获取数据库连接；打开失败时返回 `null`，所有缓存操作降级为直接回源 */
const getDatabase = () => {
	if (!dbPromise) dbPromise = openDatabase().catch((error) => {
		dbPromise = null;
		throw error;
	});
	return dbPromise.catch((error) => {
		iLog.e("IndexedDB is unavailable, cache is disabled:", error);
		return null;
	});
};
/** 执行单次请求，任何失败都返回 `null` 而不是抛出 */
const runRequest = async (storeName, mode, createRequest) => {
	const db = await getDatabase();
	if (!db) return null;
	return new Promise((resolve) => {
		try {
			const transaction = db.transaction(storeName, mode);
			const request = createRequest(transaction.objectStore(storeName));
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => {
				iLog.e(`IndexedDB request on \`${storeName}\` failed`, request.error);
				resolve(null);
			};
			transaction.onabort = () => {
				iLog.e(`IndexedDB transaction on \`${storeName}\` aborted`, transaction.error);
				resolve(null);
			};
		} catch (error) {
			iLog.e(`IndexedDB transaction on \`${storeName}\` failed`, error);
			resolve(null);
		}
	});
};
/** 在一个事务中执行多次写入，以事务完成作为成功标志 */
const runTransaction = async (storeName, mutate) => {
	const db = await getDatabase();
	if (!db) return false;
	return new Promise((resolve) => {
		try {
			const transaction = db.transaction(storeName, "readwrite");
			transaction.oncomplete = () => resolve(true);
			transaction.onerror = () => {
				iLog.e(`IndexedDB transaction on \`${storeName}\` failed`, transaction.error);
				resolve(false);
			};
			transaction.onabort = () => {
				iLog.e(`IndexedDB transaction on \`${storeName}\` aborted`, transaction.error);
				resolve(false);
			};
			mutate(transaction.objectStore(storeName));
		} catch (error) {
			iLog.e(`IndexedDB transaction on \`${storeName}\` failed`, error);
			resolve(false);
		}
	});
};
/** 兼容旧版本以 `Date` 保存的时间字段 */
const toTimestamp = (value, fallback) => {
	if (value instanceof Date) return value.getTime();
	if (typeof value === "number" && Number.isFinite(value)) return value;
	return fallback;
};
/**
* 清理单个缓存表：在同一次游标遍历中删除过期与超出上限（按时间升序）的记录。
*/
const pruneCacheTable = async (storeName, indexName, maxAge, maxEntries) => {
	const db = await getDatabase();
	if (!db) return;
	const cutoff = Date.now() - maxAge;
	await new Promise((resolve) => {
		try {
			const transaction = db.transaction(storeName, "readwrite");
			const store = transaction.objectStore(storeName);
			const index = store.index(indexName);
			const countRequest = store.count();
			countRequest.onsuccess = () => {
				let overLimit = Math.max(0, countRequest.result - maxEntries);
				const cursorRequest = index.openKeyCursor();
				cursorRequest.onsuccess = () => {
					const cursor = cursorRequest.result;
					if (!cursor) return;
					const expired = Number(cursor.key) <= cutoff;
					if (!expired && overLimit <= 0) return;
					if (!expired) overLimit -= 1;
					store.delete(cursor.primaryKey);
					cursor.continue();
				};
			};
			transaction.oncomplete = () => resolve();
			transaction.onerror = () => {
				iLog.w(`Failed to prune \`${storeName}\`:`, transaction.error);
				resolve();
			};
			transaction.onabort = () => {
				iLog.w(`Pruning \`${storeName}\` was aborted:`, transaction.error);
				resolve();
			};
		} catch (error) {
			iLog.w(`Failed to prune \`${storeName}\`:`, error);
			resolve();
		}
	});
};
/** 清空指定缓存表 */
const clearCacheTables = async (storeNames) => {
	return (await Promise.all(storeNames.map((storeName) => runTransaction(storeName, (store) => {
		store.clear();
	})))).every(Boolean);
};
/** 统计指定缓存表的条目数 */
const countCacheTable = async (storeNames) => {
	const counts = await Promise.all(storeNames.map((storeName) => runRequest(storeName, "readonly", (store) => store.count())));
	return Object.fromEntries(storeNames.map((storeName, index) => [storeName, counts[index] ?? 0]));
};

// src/databases/illustration-cache.ts
/** 缓存作品详情；发布不足免缓存窗口的作品跳过缓存 */
const cacheIllustrationDetails = (illustrations, now = Date.now()) => {
	const { newIllustrationNoCacheMs } = getSettings();
	const cacheable = illustrations.filter((illustration) => now - illustration.uploadTimestamp * 1e3 > newIllustrationNoCacheMs);
	if (!cacheable.length) return Promise.resolve(true);
	return runTransaction(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, (store) => {
		cacheable.forEach((illustration) => {
			const request = store.get(illustration.id);
			request.onsuccess = () => {
				const existing = request.result;
				const entry = {
					...illustration,
					staticDate: toTimestamp(existing?.staticDate, now),
					cacheDate: now
				};
				const putRequest = store.put(entry);
				putRequest.onerror = () => {
					iLog.e(`An error occurred while caching illustration details of ${illustration.id}`, putRequest.error);
				};
			};
			request.onerror = () => {
				iLog.e(`An error occurred while reading cached details of illustration ${illustration.id}`, request.error);
			};
		});
	});
};
/** 读取作品详情缓存。静态字段超过有效期时删除缓存并返回 `null` */
const getCachedIllustrationDetails = async (id, now = Date.now(), mutableMaxAge = getSettings().illustrationMutableCacheTtlMs) => {
	const { illustrationStaticCacheTtlMs } = getSettings();
	const entry = await runRequest(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, "readonly", (store) => store.get(id));
	if (!entry) return null;
	const cacheDate = toTimestamp(entry.cacheDate, 0);
	if (now - toTimestamp(entry.staticDate, cacheDate) > illustrationStaticCacheTtlMs) {
		deleteCachedIllustrationDetails([id]);
		return null;
	}
	return {
		details: stripCacheMetadata(entry),
		mutableFresh: now - cacheDate <= mutableMaxAge
	};
};
/** 移除只用于缓存管理的时间字段，避免泄露到业务数据中 */
const stripCacheMetadata = (entry) => {
	const details = { ...entry };
	delete details.staticDate;
	delete details.cacheDate;
	return details;
};
const deleteCachedIllustrationDetails = (ids) => {
	if (!ids.length) return Promise.resolve(true);
	return runTransaction(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, (store) => {
		ids.forEach((id) => {
			const request = store.delete(id);
			request.onerror = () => {
				iLog.w(`An error occurred while deleting cached details of illustration ${id}`, request.error);
			};
		});
	});
};
/** 缓存作品分页信息（图片访问链接） */
const cacheIllustPages = (id, urls, now = Date.now()) => runTransaction(ILLUST_PAGES_CACHE_TABLE_KEY, (store) => {
	const entry = {
		id,
		regularUrls: urls.regularUrls,
		originalUrls: urls.originalUrls,
		cacheDate: now
	};
	const request = store.put(entry);
	request.onerror = () => {
		iLog.e(`An error occurred while caching pages of illust ${id}`, request.error);
	};
});
/** 读取作品分页信息缓存，过期时删除 */
const getCachedIllustPages = async (id, now = Date.now()) => {
	const { illustPagesCacheTtlMs } = getSettings();
	const entry = await runRequest(ILLUST_PAGES_CACHE_TABLE_KEY, "readonly", (store) => store.get(id));
	if (!entry) return null;
	if (now - toTimestamp(entry.cacheDate, 0) > illustPagesCacheTtlMs) {
		runTransaction(ILLUST_PAGES_CACHE_TABLE_KEY, (store) => {
			store.delete(id);
		});
		return null;
	}
	return {
		regularUrls: entry.regularUrls,
		originalUrls: entry.originalUrls
	};
};
/** 清理过期的作品详情与分页缓存 */
const pruneIllustrationCaches = async () => {
	const { illustrationStaticCacheTtlMs, illustrationCacheMaxEntries, illustPagesCacheTtlMs, illustPagesCacheMaxEntries } = getSettings();
	await pruneCacheTable(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, STATIC_DATE_INDEX, illustrationStaticCacheTtlMs, illustrationCacheMaxEntries);
	await pruneCacheTable(ILLUST_PAGES_CACHE_TABLE_KEY, CACHE_DATE_INDEX, illustPagesCacheTtlMs, illustPagesCacheMaxEntries);
};

// src/databases/ugoira-cache.ts
/** 剩余可用空间比例低于该值时不再写入缓存，避免挤占 Pixiv 自身的存储 */
const MIN_FREE_STORAGE_RATIO = .2;
const sumFrameSize = (frames) => frames.reduce((total, frame) => total + frame.blob.size, 0);
/** 存储空间是否足够写入新的动图帧缓存 */
const hasEnoughStorage = async (size) => {
	try {
		const estimate = await navigator.storage?.estimate?.();
		if (!estimate?.quota || estimate.usage === void 0) return true;
		return estimate.quota - estimate.usage - size > estimate.quota * MIN_FREE_STORAGE_RATIO;
	} catch {
		return true;
	}
};
/** 读取缓存的动图帧，过期或超出有效期时返回 `null` */
const getCachedUgoiraFrames = async (id, now = Date.now()) => {
	const { ugoiraCacheTtlMs } = getSettings();
	const entry = await runRequest(UGOIRA_FRAMES_CACHE_TABLE_KEY, "readonly", (store) => store.get(id));
	if (!entry?.frames?.length) return null;
	if (now - toTimestamp(entry.cacheDate, 0) > ugoiraCacheTtlMs) {
		runTransaction(UGOIRA_FRAMES_CACHE_TABLE_KEY, (store) => {
			store.delete(id);
		});
		return null;
	}
	if (!entry.frames.every((frame) => frame && typeof frame.file === "string" && frame.blob instanceof Blob)) {
		iLog.w(`Cached ugoira frames of ${id} are corrupted, dropping them.`);
		runTransaction(UGOIRA_FRAMES_CACHE_TABLE_KEY, (store) => {
			store.delete(id);
		});
		return null;
	}
	return { frames: entry.frames };
};
/** 缓存动图帧。空间不足或数据超出容量上限时跳过缓存 */
const cacheUgoiraFrames = async (id, data) => {
	const size = sumFrameSize(data);
	if (!data.length || size > getSettings().ugoiraCacheMaxBytes) return false;
	if (!await hasEnoughStorage(size)) return false;
	const cached = await runTransaction(UGOIRA_FRAMES_CACHE_TABLE_KEY, (store) => {
		const entry = {
			id,
			frames: data,
			size,
			cacheDate: Date.now()
		};
		const request = store.put(entry);
		request.onerror = () => {
			iLog.w(`Failed to cache ugoira frames of ${id}:`, request.error);
		};
	});
	if (cached) pruneUgoiraFrameCache();
	return cached;
};
/**
* 清理动图帧缓存：删除过期条目，并按“最旧优先”删除直到满足条目与字节上限。
* Blob 在 IndexedDB 中是惰性引用，读取时不会真正加载字节。
*/
const pruneUgoiraFrameCache = async () => {
	const db = await getDatabase();
	if (!db) return;
	const { ugoiraCacheTtlMs, ugoiraCacheMaxEntries, ugoiraCacheMaxBytes } = getSettings();
	const now = Date.now();
	await new Promise((resolve) => {
		try {
			const transaction = db.transaction(UGOIRA_FRAMES_CACHE_TABLE_KEY, "readwrite");
			const store = transaction.objectStore(UGOIRA_FRAMES_CACHE_TABLE_KEY);
			const request = store.index(CACHE_DATE_INDEX).openCursor();
			let totalSize = 0;
			let totalCount = 0;
			const entries = [];
			request.onsuccess = () => {
				const cursor = request.result;
				if (!cursor) {
					entries.sort((a, b) => a.cacheDate - b.cacheDate);
					for (const entry of entries) {
						if (!(now - entry.cacheDate > ugoiraCacheTtlMs) && totalCount <= ugoiraCacheMaxEntries && totalSize <= ugoiraCacheMaxBytes) break;
						store.delete(entry.id);
						totalCount -= 1;
						totalSize -= entry.size;
					}
					return;
				}
				const value = cursor.value;
				entries.push({
					id: value.id,
					size: value.size ?? 0,
					cacheDate: toTimestamp(value.cacheDate, 0)
				});
				totalCount += 1;
				totalSize += value.size ?? 0;
				cursor.continue();
			};
			request.onerror = () => {
				iLog.w("Failed to read ugoira frames cache:", request.error);
			};
			transaction.oncomplete = () => resolve();
			transaction.onerror = () => {
				iLog.w("Failed to prune ugoira frames cache:", transaction.error);
				resolve();
			};
			transaction.onabort = () => {
				iLog.w("Pruning ugoira frames cache was aborted:", transaction.error);
				resolve();
			};
		} catch (error) {
			iLog.w("Failed to prune ugoira frames cache:", error);
			resolve();
		}
	});
};
/** 统计动图帧缓存的条目数与占用字节数 */
const getUgoiraFrameCacheStats = async () => {
	const db = await getDatabase();
	if (!db) return {
		count: 0,
		bytes: 0
	};
	return new Promise((resolve) => {
		try {
			const request = db.transaction(UGOIRA_FRAMES_CACHE_TABLE_KEY, "readonly").objectStore(UGOIRA_FRAMES_CACHE_TABLE_KEY).getAll();
			request.onsuccess = () => {
				const entries = request.result;
				resolve({
					count: entries.length,
					bytes: entries.reduce((total, entry) => total + (entry.size ?? 0), 0)
				});
			};
			request.onerror = () => resolve({
				count: 0,
				bytes: 0
			});
		} catch {
			resolve({
				count: 0,
				bytes: 0
			});
		}
	});
};

// src/icons/download.svg
var download_default = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg t=\"1742281193586\"\n     class=\"icon\"\n     viewBox=\"0 0 1024 1024\"\n     version=\"1.1\"\n     xmlns=\"http://www.w3.org/2000/svg\"\n     p-id=\"24408\"\n     width=\"10\"\n     height=\"10\">\n    <path d=\"M1024 896v128H0v-320h128v192h768v-192h128v192zM576 554.688L810.688 320 896 405.312l-384 384-384-384L213.312 320 448 554.688V0h128v554.688z\"\n          fill=\"#ffffff\"\n          p-id=\"24409\" />\n</svg>";

// src/icons/retry.svg
var retry_default = "<svg\r\n  xmlns=\"http://www.w3.org/2000/svg\"\r\n  viewBox=\"0 0 24 24\"\r\n  fill=\"none\"\r\n  stroke=\"currentColor\"\r\n  stroke-width=\"2\"\r\n  stroke-linecap=\"round\"\r\n  stroke-linejoin=\"round\"\r\n  aria-hidden=\"true\"\r\n  focusable=\"false\"\r\n>\r\n  <path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\" />\r\n  <path d=\"M3 3v5h5\" />\r\n</svg>";

// src/icons/stop.svg
var stop_default = "<svg\r\n  xmlns=\"http://www.w3.org/2000/svg\"\r\n  viewBox=\"0 0 24 24\"\r\n  fill=\"none\"\r\n  stroke=\"currentColor\"\r\n  stroke-width=\"2\"\r\n  stroke-linecap=\"round\"\r\n  stroke-linejoin=\"round\"\r\n  aria-hidden=\"true\"\r\n  focusable=\"false\"\r\n>\r\n  <rect x=\"5\" y=\"5\" width=\"14\" height=\"14\" rx=\"2\" />\r\n</svg>";

// src/icons/trash.svg
var trash_default = "<svg\n  xmlns=\"http://www.w3.org/2000/svg\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  aria-hidden=\"true\"\n  focusable=\"false\"\n>\n  <path d=\"M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7\" />\n</svg>";

// src/utils/utils.ts
const pause = (ms, signal) => new Promise((resolve, reject) => {
	signal?.throwIfAborted();
	const abort = () => {
		clearTimeout(timer);
		reject(signal?.reason);
	};
	const timer = setTimeout(() => {
		signal?.removeEventListener("abort", abort);
		resolve();
	}, ms);
	signal?.addEventListener("abort", abort, { once: true });
});
const convertObjectKeysFromSnakeToCamel = (obj) => {
	function snakeToCamel(snake) {
		return snake.replace(/_([a-z])/g, (result) => result[1].toUpperCase());
	}
	const newResponse = {};
	for (const key in obj) newResponse[snakeToCamel(key)] = obj[key];
	return newResponse;
};
/**
* 将 Pixiv 原图链接中形如 `123456-abcdef_p0.png` 的文件名规范化为 `123456_p0.png`
* （部分作品原图链接文件名中会插入一段哈希值，与 Pixiv 网页端展示的文件名不一致）
*/
const sanitizeIllustFilename = (filename) => {
	return filename.replace(/^(\d+)-[0-9a-zA-Z]+(_.*)$/, "$1$2");
};
const createLRUCache = (maxSize) => {
	let limit = Math.max(0, Math.floor(maxSize));
	const map = /* @__PURE__ */ new Map();
	const evictOverflow = () => {
		while (map.size > limit) {
			const oldestKey = map.keys().next().value;
			if (oldestKey === void 0) break;
			map.delete(oldestKey);
		}
	};
	return {
		get(key) {
			if (!map.has(key)) return void 0;
			const val = map.get(key);
			map.delete(key);
			map.set(key, val);
			return val;
		},
		set(key, val) {
			if (limit <= 0) return;
			if (map.has(key)) map.delete(key);
			map.set(key, val);
			evictOverflow();
		},
		setMaxSize(nextMaxSize) {
			limit = Math.max(0, Math.floor(nextMaxSize));
			evictOverflow();
		},
		size() {
			return map.size;
		},
		maxSize() {
			return limit;
		}
	};
};
/**
* 为 `GM_getValue` 一类全量反序列化的读取提供内存缓存。
* 调用 `invalidate()` 后下次读取会重新从存储加载。
*/
const createReadThroughCache = (read) => {
	let cached;
	let valid = false;
	const load = () => {
		if (!valid) {
			cached = read();
			valid = true;
		}
		return cached;
	};
	return {
		get: load,
		/** 直接修改缓存值（调用方负责持久化） */
		peek: load,
		invalidate() {
			valid = false;
		}
	};
};

// src/services/request.ts
const request = (options) => {
	const { headers, ...restOptions } = options;
	return window.GM.xmlHttpRequest({
		responseType: "json",
		...restOptions,
		headers: {
			referer: "https://www.pixiv.net/",
			...headers
		}
	});
};
const requestAttempt = (options, signal) => {
	signal?.throwIfAborted();
	const pending = request(options);
	if (!signal) return pending;
	let abort;
	return new Promise((resolve, reject) => {
		abort = () => {
			reject(signal.reason);
			pending.abort();
		};
		signal.addEventListener("abort", abort, { once: true });
		pending.then(resolve, reject);
	}).finally(() => signal.removeEventListener("abort", abort));
};
const requestWithRetry = async (options) => {
	const { retryDelay, maxRetryTimes, onRetry, onRateLimit, signal, ...restOptions } = options;
	const maxAttempts = maxRetryTimes === void 0 ? getSettings().requestMaxAttempts ?? 1e400 : maxRetryTimes ?? 1e400;
	let response;
	let attempts = 0;
	while (attempts < maxAttempts) {
		response = await requestAttempt(restOptions, signal);
		signal?.throwIfAborted();
		if (response.status === 200) {
			if (!response.response.error) return response;
		}
		attempts += 1;
		const willRetry = attempts < maxAttempts;
		if (response.status === 429 && onRateLimit) onRateLimit(willRetry ? attempts : attempts - 1);
		else if (willRetry) onRetry?.(response, attempts);
		if (willRetry) await pause(retryDelay ?? getSettings().requestRetryIntervalMs, signal);
	}
	throw Object.assign(/* @__PURE__ */ new Error(`Request for ${restOptions.url} failed (HTTP ${response?.status}): ${response?.responseText}`), { status: response?.status });
};

// src/services/download.ts
const STORAGE_KEY = "pp-downloads";
/** 当前标签页的标识 */
const TAB_ID = crypto.randomUUID();
const listeners = /* @__PURE__ */ new Set();
const attempts = /* @__PURE__ */ new Map();
const requests = /* @__PURE__ */ new Map();
/** 被用户主动中止的尝试 */
const abortedAttempts = /* @__PURE__ */ new Set();
/** 配置收紧失联超时前已观察到的远端活动心跳，在新心跳到来前沿用原失联边界 */
const legacyTimeoutOverrides = /* @__PURE__ */ new Map();
let downloads;
let heartbeat;
const MAX_REMOVED_IDS = 1e3;
const getEffectiveOwnerTimeoutMs = (record, defaultTimeoutMs) => {
	if (record.status !== "downloading") {
		legacyTimeoutOverrides.delete(record.id);
		return defaultTimeoutMs;
	}
	const override = legacyTimeoutOverrides.get(record.id);
	if (!override) return defaultTimeoutMs;
	if (record.updatedAt === override.observedUpdatedAt) return override.timeoutMs;
	legacyTimeoutOverrides.delete(record.id);
	return defaultTimeoutMs;
};
/** 生成严格递增的时间戳，避免同毫秒状态变更在合并时被旧快照覆盖 */
const nextTimestamp = (prev) => Math.max(Date.now(), (prev ?? 0) + 1);
/** 清除记录上的下载归属信息 */
const releaseOwnership = (record) => {
	delete record.owner;
	record.updatedAt = nextTimestamp(record.updatedAt);
};
/** 校验并规范化存储中的下载记录 */
const parseStoredDownloads = (saved) => {
	if (!Array.isArray(saved)) return [];
	const now = Date.now();
	const defaultTimeoutMs = getSettings().downloadOwnerTimeoutMs;
	return saved.filter((item) => item && typeof item.id === "string" && typeof item.url === "string" && /^https?:\/\//.test(item.url) && typeof item.filename === "string" && [
		"downloading",
		"completed",
		"interrupted",
		"failed"
	].includes(item.status) && Number.isFinite(item.loaded) && Number.isFinite(item.total) && Number.isFinite(item.createdAt) && (item.completedAt === void 0 || Number.isFinite(item.completedAt))).map((item) => {
		const record = {
			id: item.id,
			url: item.url,
			filename: item.filename,
			status: item.status,
			loaded: item.loaded,
			total: item.total,
			createdAt: item.createdAt
		};
		if (typeof item.directory === "string" && item.directory) record.directory = item.directory;
		if (Number.isFinite(item.completedAt)) record.completedAt = item.completedAt;
		if (typeof item.error === "string") record.error = item.error;
		if (typeof item.owner === "string") record.owner = item.owner;
		if (Number.isFinite(item.updatedAt)) record.updatedAt = item.updatedAt;
		if (record.status === "downloading") {
			const effectiveTimeoutMs = getEffectiveOwnerTimeoutMs(record, defaultTimeoutMs);
			if (!record.owner || record.updatedAt === void 0 || now - record.updatedAt > effectiveTimeoutMs) {
				record.status = "interrupted";
				delete record.owner;
				record.updatedAt = record.updatedAt === void 0 ? 0 : Math.min(now - 1, record.updatedAt + effectiveTimeoutMs);
				legacyTimeoutOverrides.delete(record.id);
			}
		} else legacyTimeoutOverrides.delete(record.id);
		return record;
	});
};
/** 读取存储中由各标签页共享的下载记录 */
const readStoredDownloads = () => parseStoredDownloads(GM_getValue(STORAGE_KEY, []));
/** 本标签页已删除或淘汰的记录，避免合并存储快照时被其他标签页旧数据带回 */
const removedIds = /* @__PURE__ */ new Set();
const markRemoved = (id) => {
	removedIds.delete(id);
	removedIds.add(id);
	if (removedIds.size > MAX_REMOVED_IDS) {
		const oldest = removedIds.values().next().value;
		if (oldest !== void 0) removedIds.delete(oldest);
	}
};
/**
* 合并存储快照与本地记录：按更新时间取较新状态，本标签页进行中的下载始终以本地对象为准。
*/
const applyStored = (stored) => {
	const remote = stored.filter((record) => !removedIds.has(record.id));
	if (!downloads) {
		downloads = remote.sort((a, b) => b.createdAt - a.createdAt);
		return;
	}
	const remoteById = new Map(remote.map((record) => [record.id, record]));
	const result = [];
	for (const record of downloads) {
		if (attempts.has(record.id)) {
			result.push(record);
			continue;
		}
		const remoteRecord = remoteById.get(record.id);
		if (!remoteRecord) continue;
		result.push((remoteRecord.updatedAt ?? 0) > (record.updatedAt ?? 0) ? remoteRecord : record);
	}
	const known = new Set(result.map((record) => record.id));
	for (const record of remote) if (!known.has(record.id)) result.push(record);
	downloads = result.sort((a, b) => b.createdAt - a.createdAt);
};
const syncFromStorage = () => {
	applyStored(readStoredDownloads());
};
/** 记录数超出上限时，移除最早的已完成记录和最早的待重试记录 */
const trimDownloads = () => {
	if (!downloads) return;
	const { completedDownloadsMaxEntries, retryableDownloadsMaxEntries } = getSettings();
	downloads = [...downloads].sort((a, b) => b.createdAt - a.createdAt);
	const counts = {
		completed: 0,
		retryable: 0
	};
	const kept = downloads.filter((record) => {
		const type = record.status === "completed" ? "completed" : record.status === "failed" || record.status === "interrupted" ? "retryable" : void 0;
		if (!type) return true;
		const limit = type === "completed" ? completedDownloadsMaxEntries : retryableDownloadsMaxEntries;
		if (counts[type] < limit) {
			counts[type] += 1;
			return true;
		}
		markRemoved(record.id);
		return false;
	});
	if (kept.length === downloads.length) return;
	downloads = kept;
};
const notify = () => {
	listeners.forEach((listener) => {
		try {
			listener();
		} catch (error) {
			iLog.e("更新下载列表失败：", error);
		}
	});
};
const publish = (persist = true) => {
	if (persist) {
		const now = Date.now();
		for (const record of downloads ?? []) if (record.status === "downloading" && attempts.has(record.id)) {
			record.owner = TAB_ID;
			record.updatedAt = Math.max(now, record.updatedAt ?? 0);
		}
		if (downloads) applyStored(readStoredDownloads());
		trimDownloads();
		try {
			GM_setValue(STORAGE_KEY, structuredClone(downloads ?? []));
		} catch (error) {
			iLog.e("保存下载记录失败：", error);
		}
	}
	notify();
	ensureHeartbeat();
};
/** 刷新本标签页下载的存活时间，并将已关闭标签页遗留的下载标记为中断 */
const tick = () => {
	const now = Date.now();
	const defaultTimeoutMs = getSettings().downloadOwnerTimeoutMs;
	let changed = false;
	for (const record of downloads ?? []) {
		if (record.status !== "downloading") {
			legacyTimeoutOverrides.delete(record.id);
			continue;
		}
		if (attempts.has(record.id)) {
			record.updatedAt = now;
			legacyTimeoutOverrides.delete(record.id);
			changed = true;
			continue;
		}
		const effectiveTimeoutMs = getEffectiveOwnerTimeoutMs(record, defaultTimeoutMs);
		if (now - (record.updatedAt ?? 0) <= effectiveTimeoutMs) continue;
		iLog.w(`下载所在标签页已关闭，标记为中断：${record.filename}`);
		record.status = "interrupted";
		releaseOwnership(record);
		legacyTimeoutOverrides.delete(record.id);
		changed = true;
	}
	if (changed) publish();
	if (!downloads?.some((record) => record.status === "downloading")) {
		if (heartbeat !== void 0) clearInterval(heartbeat);
		heartbeat = void 0;
	}
};
const ensureHeartbeat = () => {
	if (heartbeat !== void 0) return;
	if (!downloads?.some((record) => record.status === "downloading")) return;
	heartbeat = setInterval(tick, getSettings().downloadHeartbeatMs);
};
subscribeSettings((next, prev) => {
	if (next.downloadOwnerTimeoutMs < prev.downloadOwnerTimeoutMs) {
		const knownRecords = downloads ?? (() => {
			const stored = GM_getValue(STORAGE_KEY, []);
			return Array.isArray(stored) ? stored : [];
		})();
		for (const record of knownRecords) {
			if (!record || record.status !== "downloading" || attempts.has(record.id) || typeof record.updatedAt !== "number") continue;
			const effectiveTimeout = getEffectiveOwnerTimeoutMs(record, prev.downloadOwnerTimeoutMs);
			if (next.downloadOwnerTimeoutMs < effectiveTimeout) legacyTimeoutOverrides.set(record.id, {
				observedUpdatedAt: record.updatedAt,
				timeoutMs: effectiveTimeout
			});
		}
	}
	if ((next.downloadHeartbeatMs !== prev.downloadHeartbeatMs || next.downloadOwnerTimeoutMs !== prev.downloadOwnerTimeoutMs) && attempts.size > 0 && downloads) publish(true);
	if (next.downloadHeartbeatMs !== prev.downloadHeartbeatMs) {
		if (heartbeat !== void 0) {
			clearInterval(heartbeat);
			heartbeat = void 0;
		}
		ensureHeartbeat();
	}
});
GM_addValueChangeListener(STORAGE_KEY, (_key, _oldValue, newValue, remote) => {
	if (!remote) return;
	const remoteRecords = parseStoredDownloads(newValue);
	const resurrected = remoteRecords.some((record) => removedIds.has(record.id));
	applyStored(remoteRecords);
	publish(resurrected);
});
const getDownloads = () => {
	if (!downloads) {
		downloads = readStoredDownloads();
		trimDownloads();
		ensureHeartbeat();
	}
	return downloads.map((item) => ({ ...item }));
};
const subscribeDownloads = (listener) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};
/** 下载是否正在当前标签页执行 */
const isDownloadingInThisTab = (id) => attempts.has(id);
let hasWarnedDirectoryFallback = false;
/** 使用 `<a download>` 保存文件，子目录会被浏览器替换为下划线，仅用于无目录场景 */
const saveWithAnchor = (blob, filename) => {
	const blobUrl = URL.createObjectURL(blob);
	const anchor = document.createElement("a");
	try {
		anchor.href = blobUrl;
		anchor.download = filename;
		document.body.appendChild(anchor);
		anchor.click();
	} finally {
		anchor.remove();
		URL.revokeObjectURL(blobUrl);
	}
};
/**
* 保存下载的文件。存在子目录时借助 `GM_download` 保存到子目录，
* 该能力依赖 Tampermonkey 的「浏览器 API」下载模式，不可用时回退到默认下载目录。
*/
const saveBlob = (blob, record) => {
	const { directory, filename } = record;
	const saveToDefaultDirectory = () => {
		if (directory && !hasWarnedDirectoryFallback) {
			hasWarnedDirectoryFallback = true;
			iLog.w(`无法保存到子目录 ${directory}，已改为默认下载目录。如需按子目录保存，请在 Tampermonkey 设置中将「下载模式」设为「浏览器 API」。`);
		}
		saveWithAnchor(blob, filename);
	};
	const canSaveToDirectory = globalThis.GM_info?.downloadMode !== "native" && globalThis.GM_info?.downloadMode !== "disabled" && typeof GM_download === "function";
	if (!directory || !canSaveToDirectory) {
		saveToDefaultDirectory();
		return;
	}
	try {
		GM_download({
			url: blob,
			name: `${directory}/${filename}`,
			onerror: saveToDefaultDirectory
		});
	} catch {
		saveToDefaultDirectory();
	}
};
const startDownload = (record, options = {}) => {
	const { onload, onerror, onprogress, ontimeout, onabort, ...restOptions } = options;
	record.status = "downloading";
	record.loaded = 0;
	record.total = 0;
	record.owner = TAB_ID;
	record.updatedAt = nextTimestamp(record.updatedAt);
	delete record.completedAt;
	delete record.error;
	const attempt = Symbol();
	attempts.set(record.id, attempt);
	const isActive = () => record.status === "downloading" && attempts.get(record.id) === attempt;
	publish();
	const fail = (message) => {
		if (!isActive()) return;
		record.status = "failed";
		attempts.delete(record.id);
		releaseOwnership(record);
		record.error = message;
		publish();
		iLog.e(`Download ${record.filename} from ${record.url} failed: ${message}`);
	};
	let lastProgressSave = 0;
	try {
		const pending = request({
			...restOptions,
			url: record.url,
			method: "GET",
			responseType: "blob",
			onprogress: function(response) {
				if (!isActive()) return;
				record.loaded = Math.max(0, response.loaded || 0);
				record.total = response.lengthComputable ? Math.max(0, response.total || 0) : 0;
				const now = Date.now();
				const persist = now - lastProgressSave >= getSettings().downloadProgressPersistMs;
				if (persist) lastProgressSave = now;
				publish(persist);
				onprogress?.call(this, response);
			},
			onload: function(response) {
				if (!isActive()) return;
				if (response.status < 200 || response.status >= 300) {
					const message = `HTTP ${response.status}`;
					fail(message);
					const errorResponse = {
						...response,
						error: message
					};
					onerror?.call(errorResponse, errorResponse);
					return;
				}
				try {
					const blob = response.response instanceof Blob ? response.response : new Blob([response.response]);
					saveBlob(blob, record);
					record.status = "completed";
					attempts.delete(record.id);
					releaseOwnership(record);
					record.loaded = blob.size;
					record.total = blob.size;
					record.completedAt = Date.now();
					publish();
				} catch (error) {
					const message = String(error);
					fail(message);
					const errorResponse = {
						...response,
						error: message
					};
					onerror?.call(errorResponse, errorResponse);
					return;
				}
				onload?.call(this, response);
			},
			onerror: function(response) {
				if (!isActive()) return;
				fail(response.error || "network-error");
				onerror?.call(this, response);
			},
			ontimeout: function() {
				if (!isActive()) return;
				fail("timeout");
				ontimeout?.call(this);
			},
			onabort: function() {
				if (abortedAttempts.delete(attempt)) {
					onabort?.call(this);
					return;
				}
				if (!isActive()) return;
				fail("canceled");
				onabort?.call(this);
			}
		});
		requests.set(record.id, pending);
		Promise.resolve(pending).catch((error) => fail(String(error))).finally(() => {
			abortedAttempts.delete(attempt);
			if (requests.get(record.id) === pending) requests.delete(record.id);
		});
	} catch (error) {
		fail(String(error));
	}
};
/** 中止下载中的作品，被中止的下载视为待重试 */
const abortDownload = (id) => {
	getDownloads();
	const record = downloads.find((item) => item.id === id);
	if (record?.status !== "downloading") return;
	if (!attempts.has(id)) return;
	const pending = requests.get(id);
	const attempt = attempts.get(id);
	requests.delete(id);
	attempts.delete(id);
	if (attempt) abortedAttempts.add(attempt);
	record.status = "interrupted";
	releaseOwnership(record);
	delete record.error;
	publish();
	try {
		pending?.abort();
	} catch (error) {
		if (attempt) abortedAttempts.delete(attempt);
		iLog.e(`中止下载 ${record.filename} 失败：`, error);
	}
};
const downloadFile = (url, filename, options = {}, directory) => {
	getDownloads();
	syncFromStorage();
	const record = {
		id: crypto.randomUUID(),
		url,
		filename,
		status: "downloading",
		loaded: 0,
		total: 0,
		createdAt: Date.now()
	};
	if (directory) record.directory = directory;
	downloads.unshift(record);
	startDownload(record, options);
};
const retryDownload = (id) => {
	getDownloads();
	syncFromStorage();
	const record = downloads.find((item) => item.id === id);
	if (record?.status === "failed" || record?.status === "interrupted") startDownload(record);
	else publish(false);
};
/** 移除指定的失败或中断下载记录 */
const removeDownload = (id) => {
	getDownloads();
	syncFromStorage();
	const record = downloads.find((item) => item.id === id);
	if (record?.status !== "failed" && record?.status !== "interrupted") {
		publish(false);
		return;
	}
	markRemoved(id);
	downloads = downloads.filter((item) => item.id !== id);
	publish();
};
const clearCompletedDownloads = () => {
	getDownloads();
	syncFromStorage();
	const removed = downloads.filter((record) => record.status === "completed");
	if (!removed.length) {
		publish(false);
		return;
	}
	for (const record of removed) markRemoved(record.id);
	downloads = downloads.filter((record) => record.status !== "completed");
	publish();
};
const ignoreRetryableDownloads = () => {
	getDownloads();
	syncFromStorage();
	const removed = downloads.filter((record) => record.status === "failed" || record.status === "interrupted");
	if (!removed.length) {
		publish(false);
		return;
	}
	for (const record of removed) markRemoved(record.id);
	downloads = downloads.filter((record) => record.status !== "failed" && record.status !== "interrupted");
	publish();
};
window.addEventListener("pagehide", (event) => {
	if (event.persisted) return;
	const local = downloads?.filter((record) => record.status === "downloading" && attempts.has(record.id));
	if (!local?.length) return;
	for (const record of local) {
		record.status = "interrupted";
		releaseOwnership(record);
	}
	attempts.clear();
	publish();
});
document.addEventListener("visibilitychange", () => {
	if (document.visibilityState !== "visible") return;
	syncFromStorage();
	publish(false);
});
window.addEventListener("pageshow", (event) => {
	if (!event.persisted) return;
	attempts.clear();
	requests.clear();
	syncFromStorage();
	let changed = false;
	for (const record of downloads ?? []) if (record.status === "downloading" && record.owner === TAB_ID) {
		record.status = "interrupted";
		releaseOwnership(record);
		changed = true;
	}
	publish(changed);
});

// src/utils/dom.ts
/** DOM 尚未就绪时排到 `DOMContentLoaded`，已就绪（脚本被延迟注入）则立即执行 */
const onDomReady = (callback) => {
	if (document.readyState !== "loading") {
		callback();
		return;
	}
	document.addEventListener("DOMContentLoaded", callback, { once: true });
};
/**
* 注入全局样式。
* `document-start` 阶段 `<head>` 可能尚未创建，此时推迟到 DOM 就绪再注入，
* 避免在 `<head>` 之前往 `<html>` 上插入节点影响页面解析。
* 传入 `id` 时重复调用只会注入一次。
*/
const injectStyle = (css, id) => {
	const insert = () => {
		const container = document.head;
		if (!container) return false;
		$("<style>").prop("type", "text/css").attr(id ? { id } : {}).text(css).appendTo(container);
		return true;
	};
	if (id && document.getElementById(id)) return;
	if (insert()) return;
	onDomReady(() => {
		if (id && document.getElementById(id)) return;
		insert();
	});
};
/**
* 等待条件成立后取一次值并执行操作。
* Pixiv 的部分节点由前端异步渲染，`DOMContentLoaded` 时未必存在，
* 因此需要有限次重试；用尽后通过 `onGiveUp` 告知调用方。
*/
const waitFor = (probe, action, { interval, maxAttempts, onGiveUp } = {}) => {
	const settings = getSettings();
	const probeInterval = interval ?? settings.domProbeIntervalMs;
	const probeMaxAttempts = maxAttempts ?? settings.domProbeMaxAttempts;
	let attempt = 1;
	let timer;
	const step = () => {
		const value = probe();
		if (value) {
			action(value);
			return;
		}
		if (attempt >= probeMaxAttempts) {
			onGiveUp?.();
			return;
		}
		attempt += 1;
		timer = setTimeout(deferredStep, probeInterval);
	};
	/**
	* 后续尝试在定时器中执行，异常无法传播回调用方，只能就地记录并停止。
	* 首次尝试不经过这里，其异常会照常抛给调用方的 `try/catch`。
	*/
	const deferredStep = () => {
		try {
			step();
		} catch (error) {
			iLog.e("Failed to wait for a condition:", error);
		}
	};
	step();
	return () => clearTimeout(timer);
};

// src/features/downloads.ts
const BUTTON_ID = "pp-downloads-button";
const PANEL_ID$1 = "pp-downloads-panel";
const formatBytes = (bytes) => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
const formatDownloadError = (error) => {
	switch (error) {
		case "network-error": return texts.download_errorNetwork;
		case "timeout": return texts.download_errorTimeout;
		case "canceled": return texts.download_errorCanceled;
		default: return error || texts.download_errorNetwork;
	}
};
const createIconButton$1 = (label, icon, className, onClick) => $("<button>").attr({
	type: "button",
	title: label,
	"aria-label": label
}).addClass(`pp-download-icon ${className}`).html(icon).on("click", onClick);
const injectDownloadPanelStyles = () => {
	injectStyle(`
      .pp-toolbar-button {
        position: relative; box-sizing: border-box; display: flex;
        align-items: center; justify-content: center; width: 48px; height: 48px;
        margin-top: 5px; padding: 0; border: 0; border-radius: 50%;
        background: rgba(0, 0, 0, .55); color: #fff; cursor: pointer;
      }
      .pp-toolbar-button:hover { background: rgba(0, 0, 0, .75); }
      .pp-toolbar-button:focus-visible { outline: 3px solid #0096fa; outline-offset: 3px; }
      .pp-toolbar-button svg { display: block; width: 24px; height: 24px; }
      #${BUTTON_ID} svg { width: 20px; height: 20px; }
      .pp-toolbar-button[aria-busy="true"] svg { animation: pp-toolbar-pulse 1s ease-in-out infinite; }
      #${BUTTON_ID}[data-active="true"] svg { animation: pp-download-bounce 1s ease-in-out infinite; }
      #${BUTTON_ID} .pp-download-count {
        position: absolute; top: 0; right: 0; box-sizing: border-box;
        display: flex; align-items: center; justify-content: center;
        min-width: 18px; height: 18px; padding: 0 4px;
        border: 2px solid #fff; border-radius: 9px;
        background: #0096fa; color: #fff; font: 700 11px/14px sans-serif;
      }
      #${BUTTON_ID} .pp-download-count[hidden] { display: none; }
      #${BUTTON_ID}[data-attention="true"]::after {
        content: ""; position: absolute; bottom: 3px; right: 3px;
        width: 10px; height: 10px; border-radius: 50%; background: #e53935;
        border: 2px solid #fff;
      }
      #${PANEL_ID$1} {
        --pp-download-bg: #fff; --pp-download-fg: #222; --pp-download-muted: #666;
        --pp-download-border: #ddd; --pp-download-action: #006eb8;
        --pp-download-danger: #d32f2f; --pp-download-danger-hover: rgba(211, 47, 47, .12);
        position: fixed; z-index: 100000; display: flex; flex-direction: column;
        width: min(380px, calc(100vw - 24px)); max-height: min(480px, calc(100vh - 24px));
        box-sizing: border-box; border: 1px solid var(--pp-download-border);
        border-radius: 12px; background: var(--pp-download-bg); color: var(--pp-download-fg);
        box-shadow: 0 8px 32px #0003; font: 14px/1.5 sans-serif;
      }
      #${PANEL_ID$1}[hidden], #${PANEL_ID$1} [hidden] { display: none; }
      #${PANEL_ID$1} header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; }
      #${PANEL_ID$1} h2 { margin: 0; font-size: 16px; color: inherit; }
      #${PANEL_ID$1} button { border: 0; background: transparent; color: var(--pp-download-action); cursor: pointer; padding: 8px; font: inherit; }
      #${PANEL_ID$1} button:disabled { color: var(--pp-download-muted); opacity: .6; cursor: default; }
      #${PANEL_ID$1} button:focus-visible, #${PANEL_ID$1} a:focus-visible, #${PANEL_ID$1} summary:focus-visible { outline: 2px solid var(--pp-download-action); outline-offset: 2px; }
      #${PANEL_ID$1} .pp-download-summary { margin: 0; padding: 0 16px 4px; color: var(--pp-download-muted); }
      #${PANEL_ID$1} .pp-download-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; padding: 0 8px 8px; }
      #${PANEL_ID$1} .pp-download-actions button { font-size: 12px; }
      #${PANEL_ID$1} .pp-download-menu { position: relative; margin-left: auto; }
      #${PANEL_ID$1} .pp-download-menu summary {
        display: flex; align-items: center; justify-content: center; list-style: none;
        width: 32px; height: 32px; border-radius: 50%; color: var(--pp-download-action);
        cursor: pointer; font-size: 24px; line-height: 1;
      }
      #${PANEL_ID$1} .pp-download-menu summary::-webkit-details-marker { display: none; }
      #${PANEL_ID$1} .pp-download-menu summary:hover,
      #${PANEL_ID$1} .pp-download-menu[open] summary,
      #${PANEL_ID$1} .pp-download-menu-content button:not(:disabled):hover { background: rgba(0, 150, 250, .12); }
      #${PANEL_ID$1} .pp-download-menu-content {
        position: absolute; z-index: 1; top: calc(100% + 4px); right: 0;
        min-width: max-content; padding: 4px; border: 1px solid var(--pp-download-border);
        border-radius: 8px; background: var(--pp-download-bg); box-shadow: 0 4px 16px #0003;
      }
      #${PANEL_ID$1} .pp-download-menu-content button { display: block; width: 100%; border-radius: 4px; text-align: left; }
      #${PANEL_ID$1} ul { list-style: none; margin: 0; padding: 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
      #${PANEL_ID$1} li { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-top: 1px solid var(--pp-download-border); }
      #${PANEL_ID$1} .pp-download-info { flex: 1; min-width: 0; }
      #${PANEL_ID$1} a { display: block; color: var(--pp-download-fg); overflow-wrap: anywhere; text-decoration: none; }
      #${PANEL_ID$1} a:hover { text-decoration: underline; }
      #${PANEL_ID$1} small { display: block; color: var(--pp-download-muted); overflow-wrap: anywhere; }
      #${PANEL_ID$1} progress { display: block; width: 100%; height: 6px; margin-top: 8px; accent-color: #0096fa; }
      #${PANEL_ID$1} .pp-download-icon {
        display: inline-flex; align-items: center; justify-content: center;
        flex-shrink: 0; width: 32px; height: 32px; padding: 6px; border-radius: 50%;
      }
      #${PANEL_ID$1} .pp-download-icon:not([hidden]) + .pp-download-icon:not([hidden]) { margin-left: -8px; }
      #${PANEL_ID$1} .pp-download-icon:hover { background: rgba(0, 150, 250, .12); }
      #${PANEL_ID$1} .pp-download-icon svg { display: block; width: 18px; height: 18px; }
      #${PANEL_ID$1} .pp-download-icon[hidden] { display: none; }
      #${PANEL_ID$1} .pp-download-abort, #${PANEL_ID$1} .pp-download-remove { color: var(--pp-download-danger); }
      #${PANEL_ID$1} .pp-download-abort:hover, #${PANEL_ID$1} .pp-download-remove:hover { background: var(--pp-download-danger-hover); }
      @keyframes pp-download-bounce { 0%, 100% { transform: translateY(-3px); } 50% { transform: translateY(3px); } }
      @keyframes pp-toolbar-pulse { 50% { opacity: .35; } }
      @media (prefers-reduced-motion: reduce) {
        #${BUTTON_ID}[data-active="true"] svg, .pp-toolbar-button[aria-busy="true"] svg { animation: none; }
      }
      @media (prefers-color-scheme: dark) {
        #${PANEL_ID$1} { --pp-download-bg: #222; --pp-download-fg: #eee;
          --pp-download-muted: #bbb; --pp-download-border: #444; --pp-download-action: #72c5ff;
          --pp-download-danger: #ff6b6b; --pp-download-danger-hover: rgba(255, 107, 107, .16); }
      }
      `, DOWNLOADS_STYLE_ID);
};
const loadDownloadPanel = (toolbar) => {
	if (document.getElementById(BUTTON_ID)) return;
	injectDownloadPanelStyles();
	const button = $("<button>").attr({
		id: BUTTON_ID,
		type: "button",
		title: texts.download_title,
		"aria-label": texts.download_title,
		"aria-expanded": "false",
		"aria-controls": PANEL_ID$1,
		"aria-haspopup": "dialog"
	}).addClass("pp-toolbar-button").html(download_default);
	button.find("svg").attr("aria-hidden", "true");
	const countBadge = $("<span>").addClass("pp-download-count").attr("aria-hidden", "true").prop("hidden", true).appendTo(button);
	$("<div>").append(button).appendTo(toolbar);
	toolbar.style.zIndex = "10000";
	const panel = $("<div>").attr({
		id: PANEL_ID$1,
		role: "dialog",
		"aria-labelledby": "pp-downloads-heading"
	}).prop("hidden", true).appendTo("body");
	const closeButton = $("<button>").attr({
		type: "button",
		title: texts.download_close,
		"aria-label": texts.download_close
	}).text(texts.close);
	const heading = $("<h2>").attr("id", "pp-downloads-heading").text(texts.download_title);
	$("<header>").append(heading, closeButton).appendTo(panel);
	const summary = $("<p>").addClass("pp-download-summary").appendTo(panel);
	const actions = $("<div>").addClass("pp-download-actions").appendTo(panel);
	const clearCompletedButton = $("<button>").attr({
		type: "button",
		title: texts.download_clearCompletedHelp
	}).text(texts.download_clearCompleted).on("click", clearCompletedDownloads).appendTo(actions);
	const retryFailedButton = $("<button>").attr({
		type: "button",
		title: texts.download_retryFailed
	}).text(texts.download_retryFailed).on("click", () => {
		for (const record of getDownloads()) if (record.status === "failed") retryDownload(record.id);
	}).appendTo(actions);
	const moreActions = $("<details>").addClass("pp-download-menu").appendTo(actions);
	const moreActionsSummary = $("<summary>").attr({
		title: texts.download_moreActions,
		"aria-label": texts.download_moreActions
	}).text("⋯").appendTo(moreActions);
	const moreActionsContent = $("<div>").addClass("pp-download-menu-content").appendTo(moreActions);
	const ignoreRetryableButton = $("<button>").attr({
		type: "button",
		title: texts.download_ignoreRetryableHelp
	}).text(texts.download_ignoreRetryable).on("click", () => {
		ignoreRetryableDownloads();
		moreActions.prop("open", false);
	}).appendTo(moreActionsContent);
	const list = $("<ul>").attr("aria-label", texts.download_list).appendTo(panel);
	const rows = /* @__PURE__ */ new Map();
	const positionPanel = () => {
		if (panel.prop("hidden")) return;
		const rect = button.get(0).getBoundingClientRect();
		const width = panel.outerWidth();
		const height = panel.outerHeight();
		panel.css({
			left: Math.max(12, Math.min(rect.left - width - 12, window.innerWidth - width - 12)),
			top: Math.max(12, Math.min(rect.bottom - height, window.innerHeight - height - 12))
		});
	};
	const update = () => {
		const records = getDownloads();
		const active = records.filter((record) => record.status === "downloading").length;
		const attention = records.filter((record) => ["failed", "interrupted"].includes(record.status)).length;
		countBadge.text(String(active)).prop("hidden", active === 0);
		button.attr({
			"data-active": String(active > 0),
			"data-attention": String(attention > 0),
			"aria-busy": String(active > 0)
		});
		if (panel.prop("hidden")) return;
		const completed = records.filter((record) => record.status === "completed").length;
		clearCompletedButton.prop("disabled", completed === 0);
		retryFailedButton.prop("disabled", !records.some((record) => record.status === "failed"));
		ignoreRetryableButton.prop("disabled", attention === 0);
		const recordIds = new Set(records.map((record) => record.id));
		let focusedRemovedIndex = -1;
		for (const [id, row] of rows) if (!recordIds.has(id)) {
			if (row.item.get(0).contains(document.activeElement)) focusedRemovedIndex = row.item.index();
			row.item.remove();
			rows.delete(id);
		}
		summary.text(records.length ? formatText(texts.download_summary, active, completed, attention) : texts.download_empty);
		let dateFormatter;
		const formatTime = (timestamp) => {
			const date = new Date(timestamp);
			if (Number.isNaN(date.getTime())) return date.toString();
			dateFormatter ??= new Intl.DateTimeFormat(locale, {
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
				hour: "2-digit",
				minute: "2-digit"
			});
			return dateFormatter.format(date);
		};
		for (const record of [...records].reverse()) {
			let row = rows.get(record.id);
			if (!row) {
				const item = $("<li>");
				const info = $("<div>").addClass("pp-download-info").appendTo(item);
				const filenameMatch = record.filename.match(/^(\d+)(?:-[0-9a-zA-Z]+)?_p(\d+)/);
				const artworkId = filenameMatch?.[1];
				const artworkPage = filenameMatch ? Number(filenameMatch[2]) + 1 : 0;
				$("<a>").attr({
					href: artworkId ? `https://www.pixiv.net/artworks/${artworkId}${artworkPage ? `#${artworkPage}` : ""}` : record.url,
					target: "_blank",
					rel: "noopener noreferrer"
				}).text(record.filename).appendTo(info);
				const status = $("<small>").appendTo(info);
				const progress = $("<progress>").attr({
					max: 100,
					"aria-label": formatText(texts.download_progress, record.filename)
				}).appendTo(info);
				const abort = createIconButton$1(formatText(texts.download_abort, record.filename), stop_default, "pp-download-abort", () => abortDownload(record.id)).appendTo(item);
				const retry = createIconButton$1(formatText(texts.download_retry, record.filename), retry_default, "pp-download-retry", () => retryDownload(record.id)).appendTo(item);
				const remove = createIconButton$1(formatText(texts.download_remove, record.filename), trash_default, "pp-download-remove", () => removeDownload(record.id)).appendTo(item);
				list.prepend(item);
				row = {
					item,
					status,
					progress,
					abort,
					retry,
					remove
				};
				rows.set(record.id, row);
			}
			const running = record.status === "downloading";
			const local = running && isDownloadingInThisTab(record.id);
			const previous = row.rendered;
			if (previous && previous.locale === locale && previous.local === local && previous.record.status === record.status && previous.record.loaded === record.loaded && previous.record.total === record.total && previous.record.completedAt === record.completedAt && previous.record.error === record.error) continue;
			const retryable = record.status === "failed" || record.status === "interrupted";
			const percent = record.total > 0 ? Math.min(100, Math.floor(record.loaded / record.total * 100)) : void 0;
			const progressText = percent === void 0 ? formatBytes(record.loaded) : `${percent}% · ${formatBytes(record.loaded)} / ${formatBytes(record.total)}`;
			const labels = {
				downloading: local ? formatText(texts.download_downloadingHere, progressText) : formatText(texts.download_downloadingElsewhere, progressText),
				completed: `${texts.download_completed} · ${formatBytes(record.loaded)}${record.completedAt === void 0 ? "" : ` · ${formatTime(record.completedAt)}`}`,
				interrupted: texts.download_interrupted,
				failed: formatText(texts.download_failed, formatDownloadError(record.error))
			};
			row.status.text(labels[record.status]);
			row.abort.prop("hidden", !local);
			row.retry.prop("hidden", !retryable);
			row.remove.prop("hidden", !retryable);
			row.progress.prop("hidden", !running);
			if (percent === void 0) row.progress.removeAttr("value");
			else row.progress.val(percent);
			row.rendered = {
				record,
				local,
				locale
			};
		}
		if (focusedRemovedIndex >= 0 && !panel.prop("hidden")) {
			const items = list.children("li");
			const targetItem = items.length ? items.eq(Math.min(focusedRemovedIndex, items.length - 1)) : void 0;
			(targetItem?.find(".pp-download-remove:not([hidden])").get(0) ?? targetItem?.find("a").get(0) ?? closeButton.get(0))?.focus({ preventScroll: true });
		}
	};
	const close = (restoreFocus = false) => {
		moreActions.prop("open", false);
		panel.prop("hidden", true);
		button.attr("aria-expanded", "false");
		if (restoreFocus) button.trigger("focus");
	};
	button.on("click", () => {
		if (!panel.prop("hidden")) return close();
		panel.prop("hidden", false);
		button.attr("aria-expanded", "true");
		update();
		positionPanel();
		closeButton.trigger("focus");
	});
	closeButton.on("click", () => close(true));
	document.addEventListener("click", (event) => {
		if (!event.isTrusted || panel.prop("hidden")) return;
		const path = event.composedPath();
		if (!path.includes(moreActions.get(0))) moreActions.prop("open", false);
		if (!path.includes(panel.get(0)) && !path.includes(button.get(0))) close();
	});
	document.addEventListener("keydown", (event) => {
		if (event.key === "Escape" && !panel.prop("hidden")) {
			event.preventDefault();
			if (moreActions.prop("open")) {
				moreActions.prop("open", false);
				moreActionsSummary.trigger("focus");
			} else close(true);
		}
	});
	new ResizeObserver(positionPanel).observe(panel.get(0), { box: "border-box" });
	window.addEventListener("resize", positionPanel);
	subscribeDownloads(update);
	subscribeSettings((next, prev) => {
		if (next.language === prev.language) return;
		button.attr({
			title: texts.download_title,
			"aria-label": texts.download_title
		});
		heading.text(texts.download_title);
		closeButton.attr({
			title: texts.download_close,
			"aria-label": texts.download_close
		}).text(texts.close);
		clearCompletedButton.attr("title", texts.download_clearCompletedHelp).text(texts.download_clearCompleted);
		retryFailedButton.attr("title", texts.download_retryFailed).text(texts.download_retryFailed);
		moreActionsSummary.attr({
			title: texts.download_moreActions,
			"aria-label": texts.download_moreActions
		});
		ignoreRetryableButton.attr("title", texts.download_ignoreRetryableHelp).text(texts.download_ignoreRetryable);
		list.attr("aria-label", texts.download_list).empty();
		rows.clear();
		update();
	});
	update();
};

// src/features/hide-favorites.ts
let isHidden = false;
const hideFavorites = () => {
	$("svg").filter(function() {
		return $(this).css("color") === "rgb(255, 64, 96)";
	}).each(function() {
		const listItem = $(this).closest("li, div.col-span-2");
		listItem.hide();
		listItem.attr("data-pp-fav-hidden", "true");
	});
	isHidden = true;
};

// src/icons/settings.svg
var settings_default = "<svg\n  xmlns=\"http://www.w3.org/2000/svg\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  aria-hidden=\"true\"\n  focusable=\"false\"\n>\n  <path\n    d=\"m9.2 4.6.8-2.6h4l.8 2.6 2.1 1.2 2.6-.6 2 3.5-1.8 2v2.5l1.8 2-2 3.5-2.6-.6-2.1 1.2L14 22h-4l-.8-2.6-2.1-1.2-2.6.6-2-3.5 1.8-2v-2.5l-1.8-2 2-3.5 2.6.6Z\"\n  />\n  <circle cx=\"12\" cy=\"12\" r=\"3\" />\n</svg>";

// src/utils/promise.ts
const execLimitConcurrentPromises = async (promises, limit = 48) => {
	const results = [];
	let index = 0;
	const executeNext = async () => {
		if (index >= promises.length) return Promise.resolve();
		const currentIndex = index++;
		const result = await promises[currentIndex]();
		results[currentIndex] = result;
		return await executeNext();
	};
	const initialPromises = Array.from({ length: Math.min(limit, promises.length) }, () => executeNext());
	await Promise.all(initialPromises);
	return results;
};
/**
* 合并同一 key 的并发请求：在 `task` 完成前重复调用会复用同一个 Promise。
* 用于避免同一作品的详情被同时请求多次。
*/
const createPendingPromiseCache = () => {
	const pending = /* @__PURE__ */ new Map();
	return { run(key, task) {
		const existing = pending.get(key);
		if (existing) return existing;
		const promise = task().finally(() => {
			if (pending.get(key) === promise) pending.delete(key);
		});
		pending.set(key, promise);
		return promise;
	} };
};

// src/utils/tags.ts
const LOCAL_TAGS_KEY = "PIXIV_PREVIEWER_L_LOCAL_TAGS";
const LOCAL_TAG_TRANSLATIONS_KEY = "PIXIV_PREVIEWER_L_TAG_TRANSLATIONS";
const emptyLocalTagState = () => ({
	tags: [],
	autoSort: false
});
/**
* 本地标签状态在内存中只保留一份，避免 `MutationObserver` 触发的
* 高频读取反复反序列化全部标签。
*/
const localTagState = createReadThroughCache(() => GM_getValue(LOCAL_TAGS_KEY, emptyLocalTagState()));
const tagTranslationState = createReadThroughCache(() => GM_getValue(LOCAL_TAG_TRANSLATIONS_KEY, { translations: {} }));
let persistTimer = null;
let persistSettingsSubscribed = false;
const ensurePersistSettingsListener = () => {
	if (persistSettingsSubscribed) return;
	persistSettingsSubscribed = true;
	subscribeSettings((next, prev) => {
		if (next.localTagPersistDelayMs !== prev.localTagPersistDelayMs && persistTimer !== null) {
			if (next.localTagPersistDelayMs === 0) flushLocalTagState();
			else {
				clearTimeout(persistTimer);
				persistTimer = null;
				schedulePersist();
			}
		}
	});
};
/** 延迟批量落盘，合并同一轮操作中的多次写入 */
const schedulePersist = () => {
	ensurePersistSettingsListener();
	if (persistTimer !== null) return;
	persistTimer = setTimeout(() => {
		persistTimer = null;
		GM_setValue(LOCAL_TAGS_KEY, structuredClone(localTagState.peek()));
	}, getSettings().localTagPersistDelayMs);
};
/** 立即落盘 pending 的修改，用于标签页隐藏等场景 */
const flushLocalTagState = () => {
	if (persistTimer === null) return;
	clearTimeout(persistTimer);
	persistTimer = null;
	GM_setValue(LOCAL_TAGS_KEY, structuredClone(localTagState.peek()));
};
/** 其他标签页修改了标签状态时，先落盘本地改动，再使内存缓存失效 */
const invalidateLocalTagState = () => {
	if (persistTimer !== null) {
		clearTimeout(persistTimer);
		persistTimer = null;
		GM_setValue(LOCAL_TAGS_KEY, structuredClone(localTagState.peek()));
	}
	localTagState.invalidate();
};
const getLocalTagState = () => localTagState.get();
const getLocalTag = (tag) => getLocalTagState().tags.find((item) => item.tag === tag);
const hasLocalTag = (tag) => getLocalTagState().tags.some((item) => item.tag === tag);
const recordLocalTagTotal = (tag, total) => {
	if (!Number.isFinite(total) || total < 0) return;
	const item = getLocalTag(tag);
	if (!item || item.lastTotal === total) return;
	item.lastTotal = total;
	schedulePersist();
};
const getCachedLocalTagDetails = (tag) => {
	const item = getLocalTag(tag);
	if (!item?.metadata) return;
	const age = Date.now() - item.metadata.cachedAt;
	if (age >= 0 && age < getSettings().localTagMetadataCacheTtlMs) return item.metadata.details;
	delete item.metadata;
	schedulePersist();
};
const cacheLocalTagDetails = (tag, details) => {
	const item = getLocalTag(tag);
	if (!item) return;
	item.metadata = {
		details,
		cachedAt: Date.now()
	};
	schedulePersist();
};
const getSortedLocalTags = () => {
	const { tags, autoSort } = getLocalTagState();
	return autoSort ? tags.slice().sort((a, b) => b.visits - a.visits) : tags;
};
const addLocalTag = (tag, label) => {
	const state = getLocalTagState();
	if (state.tags.some((item) => item.tag === tag)) return;
	state.tags.push({
		tag,
		label: label.trim(),
		visits: 0
	});
	schedulePersist();
};
const removeLocalTag = (tag) => {
	const state = getLocalTagState();
	state.tags = state.tags.filter((item) => item.tag !== tag);
	schedulePersist();
};
const renameLocalTag = (tag, label) => {
	const item = getLocalTag(tag);
	if (!item) return;
	item.label = label.trim();
	schedulePersist();
};
const moveLocalTag = (tag, target) => {
	const state = getLocalTagState();
	if (state.autoSort) return;
	const index = state.tags.findIndex((item) => item.tag === tag);
	if (index < 0 || !Number.isInteger(target) || target < 0 || target >= state.tags.length || index === target) return;
	const [item] = state.tags.splice(index, 1);
	state.tags.splice(target, 0, item);
	schedulePersist();
};
const setLocalTagAutoSort = (autoSort) => {
	getLocalTagState().autoSort = autoSort;
	schedulePersist();
};
const recordLocalTagVisit = (tag) => {
	const item = getLocalTag(tag);
	if (!item) return;
	item.visits++;
	schedulePersist();
};
/** 读取标签中文翻译缓存 */
const getCachedTagTranslation = (tag) => {
	const entry = tagTranslationState.get().translations[tag];
	if (!entry) return void 0;
	if (Date.now() - entry.cachedAt > getSettings().tagTranslationCacheTtlMs) {
		delete tagTranslationState.peek().translations[tag];
		return;
	}
	return entry.translation;
};
const evictOverflowTagTranslations = (state, maxEntries) => {
	const entries = Object.entries(state.translations);
	if (entries.length <= maxEntries) return false;
	const keepCount = Math.floor(maxEntries / 2);
	const kept = entries.sort((a, b) => b[1].cachedAt - a[1].cachedAt).slice(0, keepCount);
	state.translations = Object.fromEntries(kept);
	return true;
};
/** 缓存标签中文翻译；条目数超限时按容量一半向下取整淘汰最旧条目 */
const cacheTagTranslation = (tag, translation) => {
	const state = tagTranslationState.peek();
	state.translations[tag] = {
		translation,
		cachedAt: Date.now()
	};
	evictOverflowTagTranslations(state, getSettings().tagTranslationCacheMaxEntries);
	GM_setValue(LOCAL_TAG_TRANSLATIONS_KEY, state);
};
/** 按当前有效期与容量清理已保存的标签翻译缓存 */
const pruneTagTranslationCache = () => {
	const { tagTranslationCacheTtlMs, tagTranslationCacheMaxEntries } = getSettings();
	const state = tagTranslationState.get();
	const now = Date.now();
	let changed = false;
	for (const [tag, entry] of Object.entries(state.translations)) if (now - entry.cachedAt > tagTranslationCacheTtlMs) {
		delete state.translations[tag];
		changed = true;
	}
	if (evictOverflowTagTranslations(state, tagTranslationCacheMaxEntries)) changed = true;
	if (changed) GM_setValue(LOCAL_TAG_TRANSLATIONS_KEY, state);
};
const getTagFromPath = (pathname) => {
	const match = pathname.match(/^\/(?:en\/)?tags\/([^/]+)/);
	if (!match) return null;
	try {
		return decodeURIComponent(match[1]);
	} catch {
		return null;
	}
};
/** 供“清除缓存”使用：丢弃标签状态与翻译的内存缓存 */
const clearLocalTagCaches = () => {
	if (persistTimer !== null) {
		clearTimeout(persistTimer);
		persistTimer = null;
	}
	localTagState.invalidate();
	tagTranslationState.invalidate();
	GM_setValue(LOCAL_TAG_TRANSLATIONS_KEY, { translations: {} });
};

// src/services/tags.ts
const pendingDetails = createPendingPromiseCache();
const pendingTotals = createPendingPromiseCache();
const pendingTranslations = createPendingPromiseCache();
/** 从标签搜索响应中提取插画漫画作品总数 */
const getIllustMangaTotal = (body) => {
	const searchBody = body;
	const illustMangaTotal = searchBody?.illustManga?.total;
	if (typeof illustMangaTotal === "number") return illustMangaTotal;
	if (!searchBody?.illust && !searchBody?.manga) return void 0;
	const illustTotal = searchBody.illust?.total ?? 0;
	const mangaTotal = searchBody.manga?.total ?? 0;
	if (typeof illustTotal === "number" && typeof mangaTotal === "number") return illustTotal + mangaTotal;
};
/** 如果标签在本地列表中且功能已启用，记录其插画漫画作品总数 */
const recordTagTotal = (tag, body) => {
	if (!getSettings().enableLocalTags) return;
	if (!hasLocalTag(tag)) return;
	const total = getIllustMangaTotal(body);
	if (total !== void 0) recordLocalTagTotal(tag, total);
};
const requestTagTopBody = async (tag) => {
	const response = await request({
		method: "GET",
		url: `/ajax/search/top/${encodeURIComponent(tag)}?lang=zh`,
		timeout: getSettings().tagRequestTimeoutMs
	});
	const data = response.response;
	if (response.status !== 200 || data.error || !data.body) throw new Error(data.message || "标签信息加载失败");
	recordTagTotal(tag, data.body);
	return data.body;
};
/** 提取中文翻译，未找到翻译或翻译与标签相同时返回空字符串 */
const getBodyTranslation = (tag, body) => {
	const translation = body.tagTranslation?.[tag]?.zh?.trim() ?? "";
	return translation === tag ? "" : translation;
};
/** 获取标签的中文翻译，优先使用本地缓存 */
const getTagTranslation = (tag) => {
	const cached = getCachedTagTranslation(tag);
	if (cached !== void 0) return Promise.resolve(cached);
	return pendingTranslations.run(tag, async () => {
		const body = await requestTagTopBody(tag);
		const translation = getBodyTranslation(tag, body);
		cacheTagTranslation(tag, translation);
		return translation;
	});
};
/** 获取标签当前的插画漫画作品总数，同时记录为上次访问总数 */
const getTagCurrentTotal = (tag) => pendingTotals.run(tag, () => requestTagTopBody(tag).then((body) => getIllustMangaTotal(body)));
const getTagDetails = (tag) => {
	const cached = getCachedLocalTagDetails(tag);
	if (cached) return Promise.resolve(cached);
	return pendingDetails.run(tag, () => request({
		method: "GET",
		url: `/ajax/tag/info?tag=${encodeURIComponent(tag)}&lang=zh`,
		timeout: getSettings().tagRequestTimeoutMs
	}).then((response) => {
		const data = response.response;
		if (response.status !== 200 || data.error || !data.body) throw new Error(data.message || "标签详情加载失败");
		cacheLocalTagDetails(tag, data.body);
		return data.body;
	}));
};

// src/utils/debounce.ts
function debounce(func, delay = 100) {
	let timeout = null;
	const debounced = function(...args) {
		if (timeout !== null) clearTimeout(timeout);
		const wait = typeof delay === "function" ? delay() : delay;
		timeout = setTimeout(() => {
			timeout = null;
			func(...args);
		}, wait);
	};
	debounced.cancel = () => {
		if (timeout !== null) {
			clearTimeout(timeout);
			timeout = null;
		}
	};
	debounced.isPending = () => timeout !== null;
	return debounced;
}

// src/utils/tag-colors.ts
const backgrounds = Object.values({
	red: [
		"#e7000b",
		"#c10007",
		"#9f0712"
	],
	orange: [
		"#f54a00",
		"#ca3500",
		"#9f2d00"
	],
	amber: [
		"#e17100",
		"#bb4d00",
		"#973c00"
	],
	yellow: [
		"#d08700",
		"#a65f00",
		"#894b00"
	],
	lime: [
		"#5ea500",
		"#497d00",
		"#3c6300"
	],
	green: [
		"#00a63e",
		"#008236",
		"#016630"
	],
	emerald: [
		"#009966",
		"#007a55",
		"#006045"
	],
	teal: [
		"#009689",
		"#00786f",
		"#005f5a"
	],
	cyan: [
		"#0092b8",
		"#007595",
		"#005f78"
	],
	sky: [
		"#0084d1",
		"#0069a8",
		"#00598a"
	],
	blue: [
		"#155dfc",
		"#1447e6",
		"#193cb8"
	],
	indigo: [
		"#4f39f6",
		"#432dd7",
		"#372aac"
	],
	violet: [
		"#7f22fe",
		"#7008e7",
		"#5d0ec0"
	],
	purple: [
		"#9810fa",
		"#8200db",
		"#6e11b0"
	],
	fuchsia: [
		"#c800de",
		"#a800b7",
		"#8a0194"
	],
	pink: [
		"#e60076",
		"#c6005c",
		"#a3004c"
	],
	rose: [
		"#ec003f",
		"#c70036",
		"#a50036"
	],
	slate: [
		"#45556c",
		"#314158",
		"#1d293d"
	],
	gray: [
		"#4a5565",
		"#364153",
		"#1e2939"
	],
	zinc: [
		"#52525c",
		"#3f3f47",
		"#27272a"
	],
	neutral: [
		"#525252",
		"#404040",
		"#262626"
	],
	stone: [
		"#57534d",
		"#44403b",
		"#292524"
	],
	mauve: [
		"#594c5b",
		"#463947",
		"#2a212c"
	],
	olive: [
		"#5b5b4b",
		"#474739",
		"#2b2b22"
	],
	mist: [
		"#4b585b",
		"#394447",
		"#22292b"
	],
	taupe: [
		"#5b4f4b",
		"#473c39",
		"#2b2422"
	]
}).flat();
const getLocalTagColor = (tag) => {
	const characters = Array.from(tag);
	const first = characters[0]?.codePointAt(0) ?? 0;
	const last = characters.at(-1)?.codePointAt(0) ?? 0;
	return backgrounds[(first * 31 + last) % backgrounds.length];
};

// src/features/local-tags.ts
const TAG_LINK_SELECTOR = "a[href*=\"/tags/\"]:not(nav > a, .gtm-new-work-tag-event-click, .gtm-new-work-translate-tag-event-click, .gtm-new-work-tag-thumbnail-event-click, [data-ga4-label=\"tab_link\"], [data-ga4-label=\"suggest_chip\"], [data-ga4-label=\"delete_button\"], [data-ga4-label=\"submit_button\"])";
const PIXIV_FAVORITE_TAG_BUTTON_LABELS = [
	/^(?:编辑|編輯|(?:添加|新增)(?:进|到|至))(?:喜欢|喜爱|喜歡|喜愛)的(?:标签|標籤)$/,
	/^(?:Add to (?:your )?(?:favorites|favorite tags)|Edit (?:your )?favorite tags)$/i,
	/^お気に入り(?:に登録|タグを編集)$/,
	/^즐겨찾기(?:에 등록| 태그를 편집)$/
];
const POPOVER_ID = "pp-local-tag-popover";
const MANAGER_ID = "pp-local-tags-manager";
const STRIP_CLASS = "pp-local-tags";
const createButton = (label, onClick) => {
	return $("<button>").attr("type", "button").text(label).css("height", "100%").on("click", onClick);
};
const createIconButton = (label, icon, onClick) => createButton(label, onClick).addClass("pp-tag-icon").attr({
	title: label,
	"aria-label": label
}).html(icon).css("height", "32px");
const createTagLink = ({ tag, label }) => {
	const background = getLocalTagColor(tag);
	const link = $("<a>").attr({
		href: `/tags/${encodeURIComponent(tag)}`,
		title: tag
	}).css({
		backgroundColor: background,
		color: "#fff"
	}).append($("<span>").text(label || tag));
	if (label) link.append($("<small>").text(tag));
	return link;
};
const getTagFromSearchUrl = (url) => {
	try {
		const parsed = new URL(url, location.href);
		if (parsed.origin !== location.origin) return null;
		const match = parsed.pathname.match(/^\/ajax\/search\/top\/([^/]+)\/?$/);
		if (!match) return null;
		return decodeURIComponent(match[1]);
	} catch {
		return null;
	}
};
const recordTagSearchTotal = (tag, data) => {
	if (!getSettings().enableLocalTags) return;
	const response = data;
	if (!response || response.error) return;
	recordTagTotal(tag, response.body);
};
let isSearchIntercepted = false;
/** 拦截页面自身的标签 top 搜索请求，记录访问标签页时的作品总数（仅安装一次） */
const interceptTagSearchRequests = () => {
	if (isSearchIntercepted) return;
	isSearchIntercepted = true;
	try {
		const pageFetch = unsafeWindow.fetch.bind(unsafeWindow);
		unsafeWindow.fetch = function(input, init) {
			const url = typeof input === "string" ? input : "url" in input ? input.url : input.href;
			const response = pageFetch(input, init);
			const tag = getTagFromSearchUrl(url);
			if (tag && getSettings().enableLocalTags) response.then((result) => {
				if (!result.ok || !getSettings().enableLocalTags) return void 0;
				return result.clone().json();
			}).then((data) => {
				if (data) recordTagSearchTotal(tag, data);
			}).catch(() => {});
			return response;
		};
	} catch (error) {
		iLog.w("Failed to intercept fetch requests for local tags:", error);
	}
	try {
		const XHR = unsafeWindow.XMLHttpRequest;
		const requestUrls = /* @__PURE__ */ new WeakMap();
		const originalOpen = XHR.prototype.open;
		const originalSend = XHR.prototype.send;
		XHR.prototype.open = function(method, url, async, username, password) {
			requestUrls.set(this, String(url));
			if (async === void 0) return originalOpen.call(this, method, url);
			return originalOpen.call(this, method, url, async, username, password);
		};
		XHR.prototype.send = function(body) {
			const tag = getTagFromSearchUrl(requestUrls.get(this) ?? "");
			if (tag && getSettings().enableLocalTags) this.addEventListener("load", () => {
				if (!getSettings().enableLocalTags) return;
				if (this.status < 200 || this.status >= 300) return;
				try {
					recordTagSearchTotal(tag, this.responseType === "json" ? this.response : JSON.parse(this.responseText));
				} catch {}
			});
			return originalSend.call(this, body);
		};
	} catch (error) {
		iLog.w("Failed to intercept XHR requests for local tags:", error);
	}
};
const getTagLink = (target) => {
	if (!(target instanceof Element)) return null;
	const link = $(target).closest(TAG_LINK_SELECTOR).get(0);
	if (!link) return null;
	const url = new URL($(link).prop("href"));
	if (url.origin !== location.origin) return null;
	return getTagFromPath(url.pathname) ? link : null;
};
let activeLocalTagsTeardown = null;
let gmTagListenerRegistered = false;
let onRemoteLocalTagsUpdate = null;
let visitUrlWatcherRegistered = false;
let lastRecordedVisitTag = null;
/** 仅按路径变更重置已记录的访问标签，避免在同一标签页重复启停功能时重复计数 */
const resetLocalTagVisitTrackingOnPath = (pathname) => {
	if (getTagFromPath(pathname) !== lastRecordedVisitTag) lastRecordedVisitTag = null;
};
/** 同一路径下仅记录一次本地标签访问计数 */
const syncLocalTagVisitForPath = (pathname) => {
	const tag = getTagFromPath(pathname);
	if (tag && tag !== lastRecordedVisitTag) {
		lastRecordedVisitTag = tag;
		recordLocalTagVisit(tag);
		return true;
	}
	if (!tag) lastRecordedVisitTag = null;
	return false;
};
const ensureLocalTagGmListener = () => {
	if (gmTagListenerRegistered) return;
	gmTagListenerRegistered = true;
	GM_addValueChangeListener(LOCAL_TAGS_KEY, (_key, _oldValue, _newValue, remote) => {
		if (!remote) return;
		invalidateLocalTagState();
		onRemoteLocalTagsUpdate?.();
	});
};
const ensureLocalTagVisitUrlWatcher = () => {
	if (visitUrlWatcherRegistered) return;
	visitUrlWatcherRegistered = true;
	$(window).on("urlchange.ppLocalTagsVisit", () => {
		resetLocalTagVisitTrackingOnPath(location.pathname);
	});
};
const unloadLocalTags = () => {
	if (!activeLocalTagsTeardown) return;
	activeLocalTagsTeardown();
	activeLocalTagsTeardown = null;
};
const loadLocalTags = () => {
	if (activeLocalTagsTeardown || $(`#${POPOVER_ID}`).length) return;
	ensureLocalTagVisitUrlWatcher();
	ensureLocalTagGmListener();
	let disposed = false;
	injectStyle(`
    #${POPOVER_ID}, #${MANAGER_ID}, .${STRIP_CLASS} {
      --pp-tag-bg: #fff; --pp-tag-fg: #333; --pp-tag-muted: #666;
      --pp-tag-border: #ddd; --pp-tag-chip: #f0f6fa;
      --pp-tag-danger: #dc2626; --pp-tag-danger-hover: #b91c1c;
      color: var(--pp-tag-fg); font: 14px/1.5 sans-serif;
      box-sizing: border-box;
    }
    #${POPOVER_ID} *, #${MANAGER_ID} *, .${STRIP_CLASS} * { box-sizing: border-box; }
    #${POPOVER_ID} {
      position: fixed; z-index: 100000; width: min(340px, calc(100vw - 24px));
      max-height: calc(100vh - 24px); overflow: auto; padding: 0;
      background: var(--pp-tag-bg); border: 1px solid var(--pp-tag-border);
      border-radius: 12px; box-shadow: 0 8px 32px #0003;
    }
    #${POPOVER_ID}[hidden] { display: none; }
    #${POPOVER_ID} .pp-tag-preview {
      display: block; height: 200px; overflow: hidden;
      border-radius: 11px 11px 0 0; background: var(--pp-tag-chip);
    }
    #${POPOVER_ID} .pp-tag-preview:focus-visible { outline-offset: -2px; }
    #${POPOVER_ID} img { display: block; width: 100%; height: 100%; object-fit: cover; }
    #${POPOVER_ID} img[hidden] { display: none; }
    #${POPOVER_ID} .pp-tag-content { padding: 16px; }
    #${POPOVER_ID} h2, #${MANAGER_ID} h2 { font-size: 18px; margin: 0 0 12px; overflow-wrap: anywhere; }
    #${POPOVER_ID} p { margin: 12px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    #${POPOVER_ID} .pp-tag-stats { color: var(--pp-tag-muted); font-size: 13px; }
    #${POPOVER_ID} .pp-tag-stats[hidden] { display: none; }
    #${POPOVER_ID} button, #${MANAGER_ID} button, .${STRIP_CLASS} button,
    .${STRIP_CLASS} a {
      border: 1px solid var(--pp-tag-border); border-radius: 6px;
      padding: 6px 10px; color: var(--pp-tag-fg); background: var(--pp-tag-chip);
      cursor: pointer; font: inherit; text-decoration: none; white-space: nowrap;
    }
    #${POPOVER_ID} button:hover, #${MANAGER_ID} button:hover,
    .${STRIP_CLASS} button:hover, .${STRIP_CLASS} a:hover { border-color: #0096fa; }
    #${MANAGER_ID} button.pp-tag-danger {
      color: #fff; background: var(--pp-tag-danger); border-color: var(--pp-tag-danger);
    }
    #${MANAGER_ID} button.pp-tag-danger:hover {
      background: var(--pp-tag-danger-hover); border-color: var(--pp-tag-danger-hover);
    }
    #${MANAGER_ID} button.pp-tag-icon, .${STRIP_CLASS} button.pp-tag-icon {
      display: inline-flex; align-items: center; justify-content: center;
      width: 32px; flex-shrink: 0; padding: 6px;
    }
    #${MANAGER_ID} .pp-tag-icon svg, .${STRIP_CLASS} .pp-tag-icon svg {
      width: 18px; height: 18px;
    }
    #${POPOVER_ID} :focus-visible, #${MANAGER_ID} :focus-visible,
    .${STRIP_CLASS} :focus-visible { outline: 2px solid #0096fa; outline-offset: 2px; }
    #${MANAGER_ID} {
      width: min(720px, calc(100vw - 32px)); max-height: calc(100vh - 48px);
      padding: 24px; border: 1px solid var(--pp-tag-border); border-radius: 12px;
      background: var(--pp-tag-bg); overflow: auto;
    }
    #${MANAGER_ID}::backdrop { background: #0006; }
    #${MANAGER_ID} header { display: flex; align-items: start; justify-content: space-between; gap: 16px; }
    #${MANAGER_ID} label { display: flex; align-items: center; gap: 8px; }
    #${MANAGER_ID} ul { list-style: none; padding: 0; margin: 16px 0 0; }
    #${MANAGER_ID} li { padding: 12px 0; border-top: 1px solid var(--pp-tag-border); }
    #${MANAGER_ID} li.pp-tag-dragging { opacity: .4; }
    #${MANAGER_ID} .pp-tag-heading { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
    #${MANAGER_ID} .pp-tag-metadata { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    #${MANAGER_ID} a { color: inherit; text-decoration: none; }
    #${MANAGER_ID} a:hover { text-decoration: underline; }
    #${MANAGER_ID} .pp-tag-drag {
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      width: 28px; height: 28px; padding: 0; cursor: grab;
    }
    #${MANAGER_ID} .pp-tag-drag:active { cursor: grabbing; }
    #${MANAGER_ID} .pp-tag-drag::before {
      content: ""; width: 2px; height: 2px; margin: -10px 5px 0 0;
      background: currentColor; border-radius: 50%;
      box-shadow: 5px 0, 0 5px, 5px 5px, 0 10px, 5px 10px;
    }
    #${MANAGER_ID} form { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    #${MANAGER_ID} input[type=text] {
      flex: 1; min-width: 120px; padding: 7px 10px; border: 1px solid var(--pp-tag-border);
      border-radius: 6px; color: var(--pp-tag-fg); background: var(--pp-tag-bg); font: inherit;
    }
    #${MANAGER_ID} small { color: var(--pp-tag-muted); margin-bottom: 8px; overflow-wrap: anywhere; }
    #${MANAGER_ID} button:disabled { opacity: .4; cursor: default; }
    .${STRIP_CLASS} { display: inline-flex; align-items: center; gap: 8px; margin-right: 8px; flex-shrink: 0; }
    .${STRIP_CLASS} [data-tag-links] { display: inline-flex; gap: 8px; }
    .${STRIP_CLASS} a { display: inline-flex; flex-direction: column; justify-content: center; line-height: 1.35; }
    .${STRIP_CLASS} a span { font-size: 14px; font-weight: bold; }
    .${STRIP_CLASS} a small { font-size: 10px; color: inherit; }
    @media (prefers-color-scheme: dark) {
      #${POPOVER_ID}, #${MANAGER_ID}, .${STRIP_CLASS} {
        --pp-tag-bg: #222; --pp-tag-fg: #eee; --pp-tag-muted: #aaa;
        --pp-tag-border: #555; --pp-tag-chip: #303c45;
      }
    }
  `, LOCAL_TAGS_STYLE_ID);
	const popover = $("<div>").attr({
		id: POPOVER_ID,
		role: "dialog",
		"aria-label": texts.tag_details
	}).prop("hidden", true);
	const preview = $("<a>").attr({
		class: "pp-tag-preview",
		target: "_blank",
		rel: "noopener noreferrer",
		"aria-label": texts.tag_openPreview
	});
	const thumbnail = $("<img>").appendTo(preview);
	const content = $("<div>").addClass("pp-tag-content");
	const title = $("<h2>");
	const abstract = $("<p>").attr("aria-live", "polite");
	const stats = $("<p>").addClass("pp-tag-stats").attr("aria-live", "polite").prop("hidden", true);
	thumbnail.on("error", () => {
		thumbnail.prop("hidden", true);
		preview.removeAttr("href");
	});
	let activeLink = null;
	let activeTag = null;
	let addingTag = null;
	let showTimer;
	let hideTimer;
	let scrollParents = $();
	const addTagFromApi = (tag, button) => {
		if (addingTag) return;
		addingTag = tag;
		button?.prop("disabled", true);
		button?.text(texts.tag_adding);
		updateAction();
		getTagTranslation(tag).then((label) => {
			if (disposed || !getSettings().enableLocalTags) return;
			addLocalTag(tag, label);
			refresh();
		}).finally(() => {
			addingTag = null;
			if (disposed) return;
			button?.prop("disabled", false);
			updateAction();
		}).catch((error) => {
			if (disposed) return;
			if (button !== action || activeTag === tag) button?.text(texts.tag_addFailed);
			iLog.w("Failed to add local tag:", error);
		});
	};
	const action = createButton(texts.tag_add, () => {
		if (activeTag) addTagFromApi(activeTag, action);
	});
	content.append(title, abstract, stats, action);
	popover.append(preview, content);
	popover.appendTo("body");
	const manager = $("<dialog>").attr({
		id: MANAGER_ID,
		closedby: "any",
		"aria-labelledby": "pp-local-tags-heading"
	}).appendTo("body");
	const hidePopover = () => {
		clearTimeout(showTimer);
		clearTimeout(hideTimer);
		showTimer = void 0;
		hideTimer = void 0;
		popover.prop("hidden", true);
		scrollParents.off("scroll.ppLocalTags");
		scrollParents = $();
		activeLink = null;
		activeTag = null;
	};
	const updateAction = () => {
		const pending = !!activeTag && addingTag === activeTag;
		action.prop("hidden", !activeTag || hasLocalTag(activeTag)).prop("disabled", pending).text(pending ? texts.tag_adding : texts.tag_add);
	};
	const positionPopover = () => {
		if (!activeLink || popover.prop("hidden")) return;
		const link = $(activeLink);
		const offset = link.offset();
		const viewport = $(window);
		const linkTop = offset.top - viewport.scrollTop();
		const linkBottom = linkTop + link.outerHeight();
		const width = popover.outerWidth();
		const height = popover.outerHeight();
		const left = Math.max(12, Math.min(offset.left - viewport.scrollLeft(), viewport.width() - width - 12));
		const top = linkBottom + height + 8 <= viewport.height() - 12 ? linkBottom + 8 : Math.max(12, linkTop - height - 8);
		popover.css({
			left,
			top
		});
	};
	const updateStats = async (tag, link) => {
		if (!hasLocalTag(tag)) return;
		const lastTotal = getLocalTag(tag)?.lastTotal;
		stats.text(formatText(texts.tag_total, lastTotal ?? "-"));
		stats.prop("hidden", false);
		try {
			const total = await getTagCurrentTotal(tag);
			if (disposed || total === void 0 || activeLink !== link || activeTag !== tag) return;
			if (lastTotal === void 0) stats.text(formatText(texts.tag_total, total));
			else {
				const added = total - lastTotal;
				stats.text(added >= 0 ? formatText(texts.tag_totalAdded, total, added) : formatText(texts.tag_totalRemoved, total, -added));
			}
			positionPopover();
		} catch {}
	};
	const showPopover = async (link) => {
		if (disposed) return;
		const tag = getTagFromPath(new URL($(link).prop("href")).pathname);
		if (!tag || !$.contains($("html").get(0), link) || manager.prop("open")) return;
		activeLink = link;
		activeTag = tag;
		title.text(tag);
		abstract.text(texts.tag_loadingDetails);
		stats.prop("hidden", true).text("");
		thumbnail.prop("hidden", true).removeAttr("src");
		preview.removeAttr("href");
		popover.prop("hidden", false);
		scrollParents.off("scroll.ppLocalTags");
		scrollParents = $(link).parents();
		scrollParents.on("scroll.ppLocalTags", hidePopover);
		updateAction();
		positionPopover();
		updateStats(tag, link);
		try {
			const details = await getTagDetails(tag);
			if (disposed || activeLink !== link || activeTag !== tag) return;
			title.text(details.tag || tag);
			abstract.text(details.abstract || texts.tag_noDescription);
			if (details.thumbnail) {
				const artworkId = details.thumbnail.match(/\/(\d+)(?:-[\da-zA-Z]+)?_p\d+/)?.[1];
				if (artworkId) preview.attr("href", `https://www.pixiv.net/artworks/${artworkId}`);
				thumbnail.attr({
					alt: formatText(texts.tag_thumbnail, details.tag || tag),
					src: details.thumbnail
				}).prop("hidden", false);
			}
		} catch {
			if (disposed || activeLink !== link || activeTag !== tag) return;
			abstract.text(texts.tag_loadFailed);
		}
		if (!disposed) positionPopover();
	};
	const renderManager = () => {
		const focusKey = manager.find(":focus").attr("data-focus-key");
		const drafts = new Map(manager.find("input[type=\"text\"]").toArray().filter((input) => $(input).val() !== $(input).prop("defaultValue")).map((input) => [$(input).attr("data-focus-key"), $(input).val()]));
		manager.empty();
		const header = $("<header>");
		const heading = $("<h2>").attr("id", "pp-local-tags-heading").text(texts.tag_manage);
		header.append(heading, createButton(texts.close, () => manager.get(0).close()));
		const sortLabel = $("<label>");
		const autoSort = $("<input>").attr({
			type: "checkbox",
			"data-focus-key": "auto-sort"
		}).prop("checked", getLocalTagState().autoSort);
		autoSort.on("change", () => {
			setLocalTagAutoSort(autoSort.prop("checked"));
			refresh();
		});
		sortLabel.append(autoSort, texts.tag_autoSort);
		manager.append(header, sortLabel);
		const tags = getSortedLocalTags();
		if (!tags.length) manager.append($("<p>").text(texts.tag_empty));
		const list = $("<ul>");
		let draggedRow = null;
		list.on("drop", (event) => {
			if (!draggedRow) return;
			event.preventDefault();
			moveLocalTag(draggedRow.attr("data-tag"), list.children().index(draggedRow));
			draggedRow = null;
			refresh();
		});
		tags.forEach((item, index) => {
			const row = $("<li>").attr("data-tag", item.tag);
			const metadata = $("<div>").addClass("pp-tag-metadata").append($("<a>").attr({
				href: `/tags/${encodeURIComponent(item.tag)}`,
				target: "_blank",
				rel: "noopener noreferrer"
			}).text(item.tag), $("<small>").text(` · ${formatText(texts.tag_visits, item.visits)}`));
			const rowHeading = $("<div>").addClass("pp-tag-heading");
			if (!autoSort.prop("checked")) {
				const handle = $("<button>").attr({
					type: "button",
					draggable: "true",
					title: texts.tag_dragSort,
					"aria-label": formatText(texts.tag_reorder, item.label || item.tag),
					"data-focus-key": `sort:${item.tag}`
				}).addClass("pp-tag-drag").on("dragstart", (event) => {
					draggedRow = row;
					const transfer = event.originalEvent.dataTransfer;
					transfer.effectAllowed = "move";
					transfer.setData("text/plain", item.tag);
					transfer.setDragImage(row.get(0), 0, 0);
					row.addClass("pp-tag-dragging");
				}).on("dragend", () => {
					if (!draggedRow) return;
					draggedRow = null;
					refresh();
				}).on("keydown", (event) => {
					if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
					event.preventDefault();
					moveLocalTag(item.tag, index + (event.key === "ArrowUp" ? -1 : 1));
					refresh();
				});
				rowHeading.append(handle);
				row.on("dragover", (event) => {
					if (!draggedRow) return;
					event.preventDefault();
					event.originalEvent.dataTransfer.dropEffect = "move";
					if (draggedRow.is(row)) return;
					const { top, height } = row.get(0).getBoundingClientRect();
					if (event.originalEvent.clientY < top + height / 2) row.before(draggedRow);
					else row.after(draggedRow);
				});
			}
			rowHeading.append(metadata);
			const form = $("<form>");
			const input = $("<input>").attr({
				type: "text",
				placeholder: texts.tag_labelPlaceholder,
				"aria-label": formatText(texts.tag_label, item.tag),
				"data-focus-key": `label:${item.tag}`
			}).prop("defaultValue", item.label).val(drafts.get(`label:${item.tag}`) ?? item.label);
			const save = $("<button>").attr({
				type: "submit",
				"data-focus-key": `save:${item.tag}`
			}).text(texts.tag_saveLabel);
			form.on("submit", (event) => {
				event.preventDefault();
				const label = input.val().trim();
				renameLocalTag(item.tag, label);
				input.val(label).prop("defaultValue", label);
				refresh();
			});
			const up = createButton(texts.tag_moveUp, () => {
				moveLocalTag(item.tag, index - 1);
				refresh();
			});
			const down = createButton(texts.tag_moveDown, () => {
				moveLocalTag(item.tag, index + 1);
				refresh();
			});
			up.attr({
				"data-focus-key": `up:${item.tag}`,
				"aria-label": formatText(texts.tag_moveUpNamed, item.label || item.tag)
			}).prop({
				hidden: autoSort.prop("checked"),
				disabled: index === 0
			});
			down.attr({
				"data-focus-key": `down:${item.tag}`,
				"aria-label": formatText(texts.tag_moveDownNamed, item.label || item.tag)
			}).prop({
				hidden: autoSort.prop("checked"),
				disabled: index === tags.length - 1
			});
			const remove = createIconButton(formatText(texts.tag_remove, item.label || item.tag), trash_default, () => {
				removeLocalTag(item.tag);
				refresh();
			}).addClass("pp-tag-danger");
			form.append(input, save, up, down, remove);
			row.append(rowHeading, form);
			list.append(row);
		});
		manager.append(list);
		if (focusKey) manager.find("[data-focus-key]").filter((_, element) => $(element).attr("data-focus-key") === focusKey).trigger("focus");
	};
	const openManager = () => {
		hidePopover();
		if (!manager.prop("open")) manager.empty();
		renderManager();
		if (!manager.prop("open")) manager.get(0).showModal();
	};
	const renderStrip = (strip) => {
		strip.empty();
		const tag = getTagFromPath(location.pathname);
		if (tag) {
			if (hasLocalTag(tag)) strip.append(createButton(texts.tag_manage, openManager));
			else {
				const addButton = createButton(texts.tag_add, () => addTagFromApi(tag, addButton));
				strip.append(addButton);
			}
			return;
		}
		const tags = getSortedLocalTags();
		strip.append(tags.length >= 10 ? createIconButton(texts.tag_manage, settings_default, openManager) : createButton(texts.tag_manage, openManager));
		const links = $("<span>").attr("data-tag-links", "");
		links.append(...tags.map(createTagLink));
		strip.append(links);
	};
	function refresh() {
		if (disposed) return;
		$(`.${STRIP_CLASS}`).each((_, strip) => renderStrip($(strip)));
		updateAction();
		positionPopover();
		if (manager.prop("open")) renderManager();
	}
	const mountStrip = (parent, before) => {
		if (parent.children(`.${STRIP_CLASS}`).length) return;
		const strip = $(parent.is("ul") ? "<li>" : "<span>").addClass(STRIP_CLASS);
		renderStrip(strip);
		before.before(strip);
	};
	const mountEntries = () => {
		if ($(`.${STRIP_CLASS}`).length) return;
		const pathname = location.pathname.replace(/^\/en(?=\/|$)/, "") || "/";
		if (getTagFromPath(pathname)) {
			const edit = $("button").filter((_, button) => {
				const label = $(button).text().trim();
				return PIXIV_FAVORITE_TAG_BUTTON_LABELS.some((pattern) => pattern.test(label));
			}).first();
			if (edit.length) mountStrip(edit.parent(), edit);
		} else if (/^\/(?:illustration\/?|manga\/?|cate_r18\.php)?$/.test(pathname)) {
			const firstTag = $(TAG_LINK_SELECTOR).filter((_, link) => !$(link).closest(`.${STRIP_CLASS}, header`).length && !!getTagLink(link)).first();
			if (!firstTag.length) return;
			let first = firstTag;
			let parent = firstTag.parent();
			while (parent.length && !parent.is("body")) {
				if (parent.find("a[href*=\"/artworks/\"]").length) return;
				if (parent.find(TAG_LINK_SELECTOR).length > 1 || parent.is("nav, ul, [role=tablist]") || ["flex", "inline-flex"].includes(parent.css("display"))) {
					mountStrip(parent, first);
					return;
				}
				first = parent;
				parent = parent.parent();
			}
		}
	};
	const enter = (event) => {
		const target = event.target;
		if ($(target).closest(popover).length) {
			clearTimeout(hideTimer);
			hideTimer = void 0;
			return;
		}
		const link = getTagLink(target);
		if (!link || $(link).closest(manager).length) return;
		clearTimeout(hideTimer);
		hideTimer = void 0;
		if (link === activeLink) return;
		clearTimeout(showTimer);
		showTimer = setTimeout(() => void showPopover(link), getSettings().localTagPopoverShowDelayMs);
	};
	const leave = (event) => {
		const link = getTagLink(event.target);
		const target = event.target;
		if (!link && !$(target).closest(popover).length) return;
		const related = event.relatedTarget;
		if (related instanceof Node && ($(related).closest(popover).length || link && $(related).closest(link).length)) return;
		clearTimeout(showTimer);
		showTimer = void 0;
		clearTimeout(hideTimer);
		hideTimer = setTimeout(hidePopover, getSettings().localTagPopoverHideDelayMs);
	};
	$(document).on("mouseover.ppLocalTags", enter).on("focusin.ppLocalTags", enter).on("mouseout.ppLocalTags", leave).on("focusout.ppLocalTags", leave).on("keydown.ppLocalTags", (event) => {
		if (event.key === "Escape") hidePopover();
	}).on("scroll.ppLocalTags", hidePopover);
	$(window).on("resize.ppLocalTags", positionPopover);
	const visitPage = () => {
		if (disposed) return;
		if (syncLocalTagVisitForPath(location.pathname)) refresh();
	};
	$(window).on("urlchange.ppLocalTags", () => {
		if (disposed) return;
		hidePopover();
		if (manager.prop("open")) manager.get(0).close();
		$(`.${STRIP_CLASS}`).remove();
		visitPage();
		mountEntries();
	});
	onRemoteLocalTagsUpdate = refresh;
	const onPageHide = () => flushLocalTagState();
	window.addEventListener("pagehide", onPageHide);
	const debouncedObserver = debounce(() => {
		if (disposed) return;
		if (activeLink && !$.contains($("html").get(0), activeLink)) hidePopover();
		mountEntries();
	}, () => getSettings().localTagRenderDebounceMs);
	const observer = new MutationObserver(debouncedObserver);
	observer.observe($("body").get(0), {
		childList: true,
		subtree: true
	});
	const unsubscribeSettings = subscribeSettings((next, prev) => {
		if (next.localTagPopoverShowDelayMs !== prev.localTagPopoverShowDelayMs || next.localTagPopoverHideDelayMs !== prev.localTagPopoverHideDelayMs) {
			clearTimeout(showTimer);
			clearTimeout(hideTimer);
			showTimer = void 0;
			hideTimer = void 0;
		}
		if (next.localTagRenderDebounceMs !== prev.localTagRenderDebounceMs && debouncedObserver.isPending()) {
			debouncedObserver.cancel();
			debouncedObserver();
		}
	});
	activeLocalTagsTeardown = () => {
		disposed = true;
		unsubscribeSettings();
		flushLocalTagState();
		clearTimeout(showTimer);
		clearTimeout(hideTimer);
		showTimer = void 0;
		hideTimer = void 0;
		debouncedObserver.cancel();
		observer.disconnect();
		scrollParents.off("scroll.ppLocalTags");
		scrollParents = $();
		$(document).off(".ppLocalTags");
		$(window).off(".ppLocalTags");
		window.removeEventListener("pagehide", onPageHide);
		onRemoteLocalTagsUpdate = null;
		if (manager.prop("open")) manager.get(0).close();
		popover.remove();
		manager.remove();
		$(`.${STRIP_CLASS}`).remove();
	};
	visitPage();
	mountEntries();
};

// src/icons/loading.svg
var loading_default = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg t=\"1742282291278\"\n     class=\"icon\"\n     viewBox=\"0 0 1024 1024\"\n     version=\"1.1\"\n     xmlns=\"http://www.w3.org/2000/svg\"\n     p-id=\"38665\"\n     width=\"48\"\n     height=\"48\">\n    <path d=\"M988 548c-19.9 0-36-16.1-36-36 0-59.4-11.6-117-34.6-171.3a440.45 440.45 0 0 0-94.3-139.9 437.71 437.71 0 0 0-139.9-94.3C629 83.6 571.4 72 512 72c-19.9 0-36-16.1-36-36s16.1-36 36-36c69.1 0 136.2 13.5 199.3 40.3C772.3 66 827 103 874 150c47 47 83.9 101.8 109.7 162.7 26.7 63.1 40.2 130.2 40.2 199.3 0.1 19.9-16 36-35.9 36z\"\n          p-id=\"38666\"\n          fill=\"#1296db\" />\n</svg>";

// src/icons/page.svg
var page_default = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg viewBox=\"0 0 10 10\"\n     width=\"10\"\n     height=\"10\">\n    <path d=\"M 8 3 C 8.55228 3 9 3.44772 9 4 L 9 9 C 9 9.55228 8.55228 10 8 10 L 3 10 C 2.44772 10 2 9.55228 2 9 L 6 9 C 7.10457 9 8 8.10457 8 7 L 8 3 Z M 1 1 L 6 1 C 6.55228 1 7 1.44772 7 2 L 7 7 C 7 7.55228 6.55228 8 6 8 L 1 8 C 0.447715 8 0 7.55228 0 7 L 0 2 C 0 1.44772 0.447715 1 1 1 Z\"\n          fill=\"#ffffff\" />\n</svg>";

// src/services/illustration.ts
const USER_ILLUSTRATIONS_CACHE_PREFIX = "PIXIV_PREVIEWER_CACHED_ARTWORKS_OF_USER_";
const USER_ILLUSTRATIONS_CACHE_VERSION = 1;
const pendingIllustrationDetails = createPendingPromiseCache();
/** 请求指定作品的详细信息 */
const requestIllustrationDetails = async (id, retry) => {
	const requestUrl = `/touch/ajax/illust/details?illust_id=${id}`;
	const getIllustDetailsRes = retry ? await requestWithRetry({
		...retry,
		url: requestUrl,
		onRetry: (response, retryTimes) => {
			iLog.w(`Get illustration details via api \`${requestUrl}\` failed:`, response, `${retryTimes} times retrying...`);
		}
	}) : await request({ url: requestUrl });
	if (getIllustDetailsRes.status !== 200) return null;
	return convertObjectKeysFromSnakeToCamel(getIllustDetailsRes.response.body.illust_details);
};
/**
* 从 IndexedDB 或接口获取指定作品的详细信息。
* 静态字段与可变字段分别控制有效期：可变字段过期时会重新请求，
* 请求失败则退回缓存数据，避免排序因单个作品请求失败而中断。
*
* @param maxStale 可变字段的额外容忍时长（毫秒）。预览等不要求收藏数实时的场景
* 可以传入更大的值，减少重复请求。
*/
const getIllustrationDetailsWithCache = (id, { maxStale = 0, retry } = {}) => {
	const signal = retry?.signal;
	const getDetails = async () => {
		signal?.throwIfAborted();
		const { illustrationMutableCacheTtlMs } = getSettings();
		const cached = await getCachedIllustrationDetails(id, Date.now(), illustrationMutableCacheTtlMs + maxStale);
		signal?.throwIfAborted();
		if (cached?.mutableFresh) {
			iLog.d(`Use cached details of illustration ${id}`, cached.details);
			return cached.details;
		}
		try {
			const illustDetails = await requestIllustrationDetails(id, retry);
			signal?.throwIfAborted();
			if (illustDetails) {
				cacheIllustrationDetails([illustDetails]);
				return illustDetails;
			}
		} catch (error) {
			signal?.throwIfAborted();
			if (!(retry?.onRateLimit && error instanceof Error && "status" in error && error.status === 429)) iLog.w(`Failed to fetch details of illustration ${id}:`, error);
		}
		if (cached) {
			iLog.d(`Use stale cached details of illustration ${id}`, cached.details);
			return cached.details;
		}
		return null;
	};
	return retry ? getDetails() : pendingIllustrationDetails.run(`${id}|${maxStale}`, getDetails);
};
/** 获取用户发布的所有作品，按照发布时间倒叙 */
const getUserIllustrations = async (userId, controls) => {
	const responseData = (await requestWithRetry({
		...controls,
		maxRetryTimes: 1,
		url: `/ajax/user/${userId}/profile/all?sensitiveFilterMode=userSetting&lang=zh`
	})).response.body;
	const illusts = Object.keys(responseData.illusts).reverse();
	const manga = Object.keys(responseData.manga).reverse();
	return {
		illusts,
		manga,
		artworks: [...illusts, ...manga].sort((a, b) => Number(b) - Number(a))
	};
};
const getUserIllustrationsCacheKey = (userId) => `${USER_ILLUSTRATIONS_CACHE_PREFIX}${userId}`;
/** 读取未过期的用户作品列表缓存 */
const readUserIllustrationsCache = (userId) => {
	try {
		const cacheString = sessionStorage.getItem(getUserIllustrationsCacheKey(userId));
		if (!cacheString) return null;
		const entry = JSON.parse(cacheString);
		if (entry.version !== USER_ILLUSTRATIONS_CACHE_VERSION || typeof entry.cachedAt !== "number" || !Array.isArray(entry.artworks) || !Array.isArray(entry.illusts) || !Array.isArray(entry.manga)) return null;
		if (Date.now() - entry.cachedAt > getSettings().userIllustrationsCacheTtlMs) return null;
		return entry;
	} catch (error) {
		iLog.i("Failed to read user illustrations cache:", error);
		return null;
	}
};
/** 列出 Session Storage 中本功能写入的 key（先在遍历中收集，避免边删边遍历） */
const listUserIllustrationsCacheKeys = () => {
	const keys = [];
	for (let i = 0; i < sessionStorage.length; i += 1) {
		const key = sessionStorage.key(i);
		if (key?.startsWith(USER_ILLUSTRATIONS_CACHE_PREFIX)) keys.push(key);
	}
	return keys;
};
/** 写入用户作品列表缓存；超出配额时清理后重试一次 */
const writeUserIllustrationsCache = (userId, illustrations) => {
	const key = getUserIllustrationsCacheKey(userId);
	const entry = {
		...illustrations,
		version: USER_ILLUSTRATIONS_CACHE_VERSION,
		cachedAt: Date.now()
	};
	const value = JSON.stringify(entry);
	try {
		sessionStorage.setItem(key, value);
		return;
	} catch (error) {
		iLog.w("Failed to write user illustrations cache, retrying:", error);
	}
	try {
		listUserIllustrationsCacheKeys().forEach((item) => sessionStorage.removeItem(item));
		sessionStorage.setItem(key, value);
	} catch (error) {
		iLog.w("Failed to write user illustrations cache:", error);
	}
};
/** 从 Session Storage 或接口获取指定用户的作品列表 */
const getUserIllustrationsWithCache = async (userId, { onRequesting, ...controls }) => {
	controls.signal?.throwIfAborted();
	const cached = readUserIllustrationsCache(userId);
	if (cached) return {
		illusts: cached.illusts,
		manga: cached.manga,
		artworks: cached.artworks
	};
	onRequesting?.();
	const userIllustrations = await getUserIllustrations(userId, controls);
	writeUserIllustrationsCache(userId, userIllustrations);
	return userIllustrations;
};
/** 清理用户作品列表缓存，供“清除缓存”使用 */
const clearUserIllustrationsCache = () => {
	listUserIllustrationsCacheKeys().forEach((item) => sessionStorage.removeItem(item));
};

// src/services/cache.ts
let hasPruned = false;
let activePrunePromise = null;
let rerunPruneRequested = false;
/** 页面解析期间不抢占主线程，空闲时再执行重型清理 */
const whenIdle = (task) => {
	requestIdleCallback(task, { timeout: getSettings().cacheCleanupIdleTimeoutMs });
};
const runCachePrune = () => {
	if (activePrunePromise) {
		rerunPruneRequested = true;
		return activePrunePromise;
	}
	activePrunePromise = (async () => {
		try {
			do {
				rerunPruneRequested = false;
				await new Promise((resolve) => whenIdle(resolve));
				try {
					pruneTagTranslationCache();
					await Promise.all([pruneIllustrationCaches(), pruneUgoiraFrameCache()]);
				} catch (error) {
					iLog.w("Failed to prune caches:", error);
				}
			} while (rerunPruneRequested);
		} finally {
			activePrunePromise = null;
		}
	})();
	return activePrunePromise;
};
/**
* 提前建立 IndexedDB 连接。
* 连接需在首次读写缓存时才建立，提前打开可让悬浮预览直接命中缓存，
* 不必等页面渲染完成后才开始握手。
*/
const warmUpCacheDatabase = () => {
	getDatabase();
};
/**
* 启动后清理一次过期缓存。
* 清理过程中的失败都在数据库层降级为日志，不会抛出；
* 本流程在页面生命周期内只执行一次。
*/
const pruneCachesOnStartup = async () => {
	if (hasPruned) return;
	hasPruned = true;
	await runCachePrune();
};
/**
* 在配置缩小缓存上限或有效期后安排一次持久化缓存清理，不受启动单次标记阻止。
*/
const scheduleCachePrune = () => runCachePrune();
const countTagTranslations = () => {
	const state = GM_getValue(LOCAL_TAG_TRANSLATIONS_KEY, { translations: {} });
	return Object.keys(state?.translations ?? {}).length;
};
const getCacheUsage = async () => {
	const [counts, ugoira] = await Promise.all([countCacheTable(CACHE_TABLE_KEYS), getUgoiraFrameCacheStats()]);
	return {
		illustrationDetails: counts["illustrationDetailsCache"] ?? 0,
		illustPages: counts["illustPagesCache"] ?? 0,
		ugoiraFrames: counts["ugoiraFramesCache"] ?? 0,
		ugoiraBytes: ugoira.bytes,
		tagTranslations: countTagTranslations()
	};
};
/** 清空全部本地缓存（IndexedDB、会话存储、标签翻译） */
const clearAllLocalCaches = async () => {
	clearUserIllustrationsCache();
	clearLocalTagCaches();
	const cleared = await clearCacheTables(CACHE_TABLE_KEYS);
	if (!cleared) iLog.w("Failed to clear some IndexedDB caches.");
	return cleared;
};
const formatCacheBytes = (bytes) => {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / 1048576).toFixed(1)} MB`;
};

// src/services/preview.ts
/** 下载作品 */
const downloadIllust = ({ url, filename, directory, options = {} }) => {
	downloadFile(url, filename, {
		...options,
		onerror: function(resp) {
			options.onerror?.call(this, resp);
		}
	}, directory);
};
/** 获取图片分页信息和访问链接 */
const getIllustPagesRequestUrl = (id) => {
	return `/ajax/illust/${id}/pages`;
};
/** 获取动图下载链接的链接 */
const getUgoiraMetadataRequestUrl = (id) => {
	return `/ajax/illust/${id}/ugoira_meta`;
};

// src/utils/event.ts
const stopEventPropagation = (event) => {
	event.stopPropagation();
};

// src/utils/artwork-link.ts
const LINK_BLANK_ATTR = "data-pp-link-blank";
const SORT_ARTWORK_ATTR = "data-pp-sort-artwork";
const originalAttrsMap = /* @__PURE__ */ new WeakMap();
/** 判断元素是否为作品详情链接，仅处理 `/artworks/<id>` 链接，不影响作者与标签链接 */
const getArtworkAnchor = (target) => {
	const link = target.closest("a").get(0);
	if (!(link instanceof HTMLAnchorElement)) return null;
	const href = link.getAttribute("href");
	if (!href || !/\/artworks\/(\d+)(#(\d+))?/.test(href)) return null;
	return link;
};
/** 为作品链接应用新标签页打开属性，首次修改前记录原属性以便关闭时还原 */
const applyArtworkLinkBlank = (anchor) => {
	if (!anchor.hasAttribute(LINK_BLANK_ATTR)) {
		originalAttrsMap.set(anchor, {
			target: anchor.getAttribute("target"),
			rel: anchor.getAttribute("rel")
		});
		anchor.setAttribute(LINK_BLANK_ATTR, "1");
	}
	anchor.setAttribute("target", "_blank");
	anchor.setAttribute("rel", "external");
	const $anchor = $(anchor);
	$anchor.off("click", stopEventPropagation);
	$anchor.on("click", stopEventPropagation);
};
/** 仅撤销脚本对作品链接改写的属性和事件，恢复页面原本行为 */
const revertArtworkLinkBlank = (anchor) => {
	if (!anchor.hasAttribute(LINK_BLANK_ATTR)) return;
	const original = originalAttrsMap.get(anchor);
	if (original?.target !== null && original?.target !== void 0) anchor.setAttribute("target", original.target);
	else anchor.removeAttribute("target");
	if (original?.rel !== null && original?.rel !== void 0) anchor.setAttribute("rel", original.rel);
	else anchor.removeAttribute("rel");
	anchor.removeAttribute(LINK_BLANK_ATTR);
	$(anchor).off("click", stopEventPropagation);
	originalAttrsMap.delete(anchor);
};
/** 标记由脚本排序生成的作品链接，并根据当前设置决定是否强制新标签页打开 */
const markSortedArtworkLink = (anchor, linkBlankEnabled) => {
	anchor.setAttribute(SORT_ARTWORK_ATTR, "1");
	if (linkBlankEnabled) applyArtworkLinkBlank(anchor);
};
/** 在“在新标签页打开作品”配置变更后同步页面中由脚本处理过的作品链接 */
const syncArtworkLinksBlank = (enabled) => {
	if (!enabled) {
		document.querySelectorAll(`a[${LINK_BLANK_ATTR}="1"]`).forEach(revertArtworkLinkBlank);
		return;
	}
	document.querySelectorAll(`a[${SORT_ARTWORK_ATTR}="1"]`).forEach(applyArtworkLinkBlank);
};

// src/utils/illustration.ts
const checkUsingTags = (tags, targetTags) => {
	for (const tag of tags) if (targetTags.includes(tag.toLowerCase())) return true;
	return false;
};
const checkIsR18 = (tags) => {
	return checkUsingTags(tags, R18_TAGS);
};
const checkIsR18G = (tags) => {
	return checkUsingTags(tags, R18G_TAGS);
};
/**
* 获取作品原图下载时使用的子目录。
* R18G 作品优先归入 r18-g 目录，R18 作品归入 r18 目录，其他作品返回 `undefined`。
*/
const getDownloadDirectory = (tags) => {
	if (checkIsR18G(tags)) return R18G_DOWNLOAD_DIRECTORY;
	if (checkIsR18(tags)) return "r18";
};
const checkIsUgoira = (illustType) => {
	return illustType === 2;
};
const checkIsUgoiraUsingTags = (tags) => {
	return checkUsingTags(tags, UGOIRA_TAGS);
};
const checkIsAiGenerated = (aiType) => {
	return aiType === 2;
};
const checkIsAiAssisted = (tags) => {
	return checkUsingTags(tags, AI_ASSISTED_TAGS);
};

// src/utils/mouse-monitor.ts
var MouseMonitor = class {
	/** 鼠标相对网页的位置 */
	mousePos = [0, 0];
	/** 鼠标相对视窗的绝对位置 */
	mouseAbsPos = [0, 0];
	constructor() {
		document.addEventListener("mousemove", (mouseMoveEvent) => {
			this.mousePos = [mouseMoveEvent.pageX, mouseMoveEvent.pageY];
			this.mouseAbsPos = [mouseMoveEvent.clientX, mouseMoveEvent.clientY];
		});
	}
};
const mouseMonitor = new MouseMonitor();

// src/utils/ugoira-player.ts
var ZipImagePlayer = class {
	canvas;
	op;
	_loadingState;
	_dead;
	_context;
	_files;
	_frameCount;
	_frame;
	_loadFrame;
	_frameImages;
	_paused;
	_timer;
	_failed;
	_len;
	_buf;
	_pHead;
	_pNextHead;
	_pFetch;
	_pTail;
	_trailerBytes;
	_listeners = {};
	on(event, handler) {
		this._listeners[event] = handler;
	}
	off(event) {
		delete this._listeners[event];
	}
	_emit(event, ...args) {
		const handler = this._listeners[event];
		if (handler) handler(...args);
	}
	constructor(options) {
		this.canvas = options.canvas;
		this.op = options;
		this._trailerBytes = Math.max(22, Math.floor(options.trailerBytes ?? 3e4));
		this._loadingState = 0;
		this._dead = false;
		const context = options.canvas.getContext("2d");
		if (!context) this._error("Failed to get 2D context");
		this._context = context;
		this._files = {};
		this._frameCount = this.op.metadata.frames.length;
		this._debugLog("Frame count: " + this._frameCount);
		this._frame = 0;
		this._loadFrame = 0;
		this._frameImages = [];
		this._paused = false;
		this._timer = null;
		this._failed = false;
		this._len = 0;
		this._buf = null;
		this._pHead = 0;
		this._pNextHead = 0;
		this._pFetch = 0;
		this._pTail = 0;
		this._startLoad();
		if (this.op.autoStart) this.play();
		else this._paused = true;
	}
	_mkerr(msg) {
		return () => {
			this._error(msg);
		};
	}
	_error(msg) {
		this._failed = true;
		throw Error("ZipImagePlayer error: " + msg);
	}
	_debugLog(msg) {
		if (this.op.debug) console.log(msg);
	}
	_load(offset, length, callback) {
		const xhr = new XMLHttpRequest();
		xhr.addEventListener("load", () => {
			if (this._dead) return;
			this._debugLog("Load: " + offset + " " + length + " status=" + xhr.status);
			if (xhr.status == 200) {
				this._debugLog("Range disabled or unsupported, complete load");
				offset = 0;
				length = xhr.response.byteLength;
				this._len = length;
				this._buf = xhr.response;
			} else {
				if (xhr.status != 206) this._error("Unexpected HTTP status " + xhr.status);
				if (xhr.response.byteLength != length) this._error("Unexpected length " + xhr.response.byteLength + " (expected " + length + ")");
				new Uint8Array(this._buf).set(new Uint8Array(xhr.response), offset);
			}
			if (callback) callback(offset, length);
		}, false);
		xhr.addEventListener("error", this._mkerr("Fetch failed"), false);
		xhr.open("GET", this.op.source);
		xhr.responseType = "arraybuffer";
		if (offset != null && length != null) {
			const end = offset + length;
			xhr.setRequestHeader("Range", "bytes=" + offset + "-" + (end - 1));
		}
		xhr.send();
	}
	_startLoad() {
		if (this.op.cachedFrames?.length === this._frameCount) {
			this._debugLog("Use cached frames.");
			this._loadCachedFrame();
			return;
		}
		if (!this.op.source) {
			this._loadNextFrame();
			return;
		}
		$.ajax({
			url: this.op.source,
			type: "HEAD"
		}).done((_data, _status, xhr) => {
			if (this._dead) return;
			this._pHead = 0;
			this._pNextHead = 0;
			this._pFetch = 0;
			const len = parseInt(String(xhr.getResponseHeader("Content-Length")));
			if (!len) {
				this._debugLog("HEAD request failed: invalid file length.");
				this._debugLog("Falling back to full file mode.");
				this._load(null, null, (_off, fullLen) => {
					this._pTail = 0;
					this._pHead = fullLen;
					this._findCentralDirectory();
				});
				return;
			}
			this._debugLog("Len: " + len);
			this._len = len;
			this._buf = new ArrayBuffer(len);
			let off = len - this._trailerBytes;
			if (off < 0) off = 0;
			this._pTail = len;
			this._load(off, len - off, (loadedOff) => {
				this._pTail = loadedOff;
				this._findCentralDirectory();
			});
		}).fail(this._mkerr("Length fetch failed"));
	}
	_findCentralDirectory() {
		const dv = new DataView(this._buf, this._len - 22, 22);
		if (dv.getUint32(0, true) != 101010256) this._error("End of Central Directory signature not found");
		const cd_count = dv.getUint16(10, true);
		const cd_size = dv.getUint32(12, true);
		const cd_off = dv.getUint32(16, true);
		if (cd_off < this._pTail) this._load(cd_off, this._pTail - cd_off, () => {
			this._pTail = cd_off;
			this._readCentralDirectory(cd_off, cd_size, cd_count);
		});
		else this._readCentralDirectory(cd_off, cd_size, cd_count);
	}
	_readCentralDirectory(offset, size, count) {
		const dv = new DataView(this._buf, offset, size);
		let p = 0;
		for (let i = 0; i < count; i++) {
			if (dv.getUint32(p, true) != 33639248) this._error("Invalid Central Directory signature");
			const compMethod = dv.getUint16(p + 10, true);
			const uncompSize = dv.getUint32(p + 24, true);
			const nameLen = dv.getUint16(p + 28, true);
			const extraLen = dv.getUint16(p + 30, true);
			const cmtLen = dv.getUint16(p + 32, true);
			const off = dv.getUint32(p + 42, true);
			if (compMethod != 0) this._error("Unsupported compression method");
			p += 46;
			const nameView = new Uint8Array(this._buf, offset + p, nameLen);
			let name = "";
			for (let j = 0; j < nameLen; j++) name += String.fromCharCode(nameView[j]);
			p += nameLen + extraLen + cmtLen;
			this._files[name] = {
				off,
				len: uncompSize
			};
		}
		if (this._pHead >= this._pTail) {
			this._pHead = this._len;
			$(this).triggerHandler("loadProgress", [this._pHead / this._len]);
			this._loadNextFrame();
		} else {
			this._loadNextChunk();
			this._loadNextChunk();
		}
	}
	_loadNextChunk() {
		if (this._pFetch >= this._pTail) return;
		const off = this._pFetch;
		let len = this.op.chunkSize ?? 3e5;
		if (this._pFetch + len > this._pTail) len = this._pTail - this._pFetch;
		this._pFetch += len;
		this._load(off, len, (loadedOff, loadedLen) => {
			if (loadedOff == this._pHead) {
				if (this._pNextHead) {
					this._pHead = this._pNextHead;
					this._pNextHead = 0;
				} else this._pHead = loadedOff + loadedLen;
				if (this._pHead >= this._pTail) this._pHead = this._len;
				$(this).triggerHandler("loadProgress", [this._pHead / this._len]);
				this._loadNextFrame();
			} else this._pNextHead = loadedOff + loadedLen;
			this._loadNextChunk();
		});
	}
	_fileDataStart(offset) {
		const dv = new DataView(this._buf, offset, 30);
		const nameLen = dv.getUint16(26, true);
		const extraLen = dv.getUint16(28, true);
		return offset + 30 + nameLen + extraLen;
	}
	_isFileAvailable(name) {
		const info = this._files[name];
		if (!info) this._error("File " + name + " not found in ZIP");
		if (this._pHead < info.off + 30) return false;
		return this._pHead >= this._fileDataStart(info.off) + info.len;
	}
	_loadNextFrame() {
		if (this.op.cachedFrames?.length === this._frameCount) {
			this._loadCachedFrame();
			return;
		}
		if (this._dead) return;
		const frame = this._loadFrame;
		if (frame >= this._frameCount) return;
		const meta = this.op.metadata.frames[frame];
		if (!this.op.source) {
			this._loadFrame += 1;
			this._loadImage(frame, meta.file, false);
			return;
		}
		if (!this._isFileAvailable(meta.file)) return;
		this._loadFrame += 1;
		const off = this._fileDataStart(this._files[meta.file].off);
		const end = off + this._files[meta.file].len;
		const mime_type = this.op.metadata.mime_type ?? "image/png";
		const slice = this._buf.slice(off, end);
		const blob = new Blob([slice], { type: mime_type });
		this.op.onFrameDecoded?.({
			index: frame,
			file: meta.file,
			delay: meta.delay,
			blob
		});
		const url = URL.createObjectURL(blob);
		this._loadImage(frame, url, true);
	}
	/** 从帧缓存中加载下一帧 */
	_loadCachedFrame() {
		if (this._dead) return;
		const frame = this._loadFrame;
		if (frame >= this._frameCount) return;
		this._loadFrame += 1;
		const blob = this.op.cachedFrames[frame];
		this._loadImage(frame, URL.createObjectURL(blob), true);
	}
	_loadImage(frame, url, isBlob) {
		const image = new Image();
		const meta = this.op.metadata.frames[frame];
		image.addEventListener("load", () => {
			this._debugLog("Loaded " + meta.file + " to frame " + frame);
			if (isBlob) URL.revokeObjectURL(url);
			if (this._dead) return;
			this._frameImages[frame] = image;
			this._emit("frameLoaded", frame);
			if (this._loadingState == 0) this._displayFrame();
			if (frame >= this._frameCount - 1) {
				this._setLoadingState(2);
				this._buf = null;
			} else this._loadNextFrame();
		});
		image.src = url;
	}
	_setLoadingState(state) {
		if (this._loadingState != state) {
			this._loadingState = state;
			$(this).triggerHandler("loadingStateChanged", [state]);
		}
	}
	_displayFrame() {
		if (this._dead) return;
		const meta = this.op.metadata.frames[this._frame];
		this._debugLog("Displaying frame: " + this._frame + " " + meta.file);
		const image = this._frameImages[this._frame];
		if (!image) {
			this._debugLog("Image not available!");
			this._setLoadingState(0);
			return;
		}
		if (this._loadingState != 2) this._setLoadingState(1);
		if (this.op.autosize) {
			if (this._context.canvas.width != image.width || this._context.canvas.height != image.height) {
				this._context.canvas.width = image.width;
				this._context.canvas.height = image.height;
			}
		}
		this._context.clearRect(0, 0, this.op.canvas.width, this.op.canvas.height);
		this._context.drawImage(image, 0, 0);
		$(this).triggerHandler("frame", this._frame);
		if (!this._paused) this._timer = setTimeout(() => {
			this._timer = null;
			this._nextFrame();
		}, meta.delay);
	}
	_nextFrame() {
		if (this._frame >= this._frameCount - 1) {
			if (this.op.loop) this._frame = 0;
			else {
				this.pause();
				return;
			}
		} else this._frame += 1;
		this._displayFrame();
	}
	play() {
		if (this._dead) return;
		if (this._paused) {
			$(this).triggerHandler("play", [this._frame]);
			this._paused = false;
			this._displayFrame();
		}
	}
	pause() {
		if (this._dead) return;
		if (!this._paused) {
			if (this._timer) clearTimeout(this._timer);
			this._paused = true;
			$(this).triggerHandler("pause", [this._frame]);
		}
	}
	rewind() {
		if (this._dead) return;
		this._frame = 0;
		if (this._timer) clearTimeout(this._timer);
		this._displayFrame();
	}
	stop() {
		this._debugLog("Stopped!");
		this._dead = true;
		if (this._timer) clearTimeout(this._timer);
		this._frameImages = [];
		this._buf = null;
		$(this).triggerHandler("stop");
	}
	getCurrentFrame() {
		return this._frame;
	}
	getLoadedFrameImages() {
		return this._frameImages;
	}
	getLoadedFrames() {
		return this._frameImages.length;
	}
	getFrameCount() {
		return this._frameCount;
	}
	hasError() {
		return this._failed;
	}
};

// src/features/preview.ts
/**
* 已解码预览图片的 LRU 缓存。同一个作品反复悬停时复用最近解码的位图，
* 无需等待浏览器重新解码。容量按 `previewPreloadCount * 2` 自动派生。
*/
const decodedPreviewImages = createLRUCache(g_defaultSettings.previewPreloadCount * 2);
const getDecodedImageCacheKey = (illustId, page) => `${illustId}_p${page}`;
/** 创建带旋转动画的 loading 图标，预览窗口的加载状态共用 */
const createLoadingSpinner = () => $(loading_default).css({
	padding: "12px",
	animation: "pp-spin 1s linear infinite"
});
let isInitialized$1 = false;
const loadIllustPreview = () => {
	if (isInitialized$1) return;
	decodedPreviewImages.setMaxSize(getSettings().previewPreloadCount * 2);
	/**
	* 获取作品的元数据信息
	* @param target 查找的 JQuery 对象
	* @returns 作品的元数据
	*/
	const getIllustMetadata = (target) => {
		const imgLink = getArtworkAnchor(target);
		if (!imgLink) return null;
		const $imgLink = $(imgLink);
		const illustHrefMatch = $imgLink.attr("href")?.match(/\/artworks\/(\d+)(#(\d+))?/);
		if (!illustHrefMatch) return null;
		const illustId = illustHrefMatch[1];
		const previewPage = illustHrefMatch[3] ? Math.max(1, Number(illustHrefMatch[3])) : void 0;
		const ugoiraSvg = $imgLink.children("div:first").find("svg:first");
		const playIcon = $imgLink.children("div:first").find("pixiv-icon[name=\"24/Play\"]");
		return {
			/** 作品 ID */
			illustId,
			/** 作品页码 */
			previewPage,
			/** 作品类型 */
			illustType: ugoiraSvg.length || playIcon.length || $imgLink.hasClass("ugoku-illust") ? 2 : 0,
			/** 作品链接 DOM */
			illustLinkDom: $imgLink
		};
	};
	/**
	* 获取作品访问链接并在前端显示预览
	* @param target 作品的元数据
	*/
	const previewedIllust = new PreviewedIllust();
	const previewIllust = (() => {
		let currentHoveredIllustId = "";
		let getIllustPagesRequest = null;
		let getUgoiraMetaRequest = null;
		const initialCacheMax = getSettings().previewCacheMaxEntries;
		const getIllustPagesCache = createLRUCache(initialCacheMax);
		const getUgoiraMetadataCache = createLRUCache(initialCacheMax);
		/** 获取动图元数据并展示动图预览（命中缓存时直接展示） */
		const previewAsUgoira = ({ target, illustId, illustDetailsPromise }) => {
			const showUgoira = (metadata) => {
				if (!getSettings().enableAnimePreview) {
					previewedIllust.dismissLoading(illustId);
					return;
				}
				if (!previewedIllust.isActiveIllust(illustId)) return;
				previewedIllust.setUgoira({
					illustId,
					illustElement: target,
					illustrationDetails: previewedIllust.illustDetails,
					...metadata
				});
				illustDetailsPromise.then((illustrationDetails) => {
					if (currentHoveredIllustId !== illustId) return;
					previewedIllust.updateIllustrationDetails(illustrationDetails);
				});
			};
			const ugoiraMetadataCached = getUgoiraMetadataCache.get(illustId);
			if (ugoiraMetadataCached) {
				showUgoira(ugoiraMetadataCached);
				return;
			}
			if (!previewedIllust.isActiveIllust(illustId)) previewedIllust.showLoading({
				illustId,
				illustElement: target,
				isUgoira: true
			});
			getUgoiraMetaRequest = $.ajax(getUgoiraMetadataRequestUrl(illustId), {
				method: "GET",
				success: (data) => {
					if (data.error) {
						iLog.e(`An error occurred while requesting metadata of ugoira ${illustId}: ${data.message}`);
						if (!previewedIllust.illustLoaded) previewedIllust.dismissLoading(illustId);
						return;
					}
					getUgoiraMetadataCache.set(illustId, data.body);
					if (currentHoveredIllustId !== illustId) return;
					showUgoira(data.body);
				},
				error: (jqXHR, textStatus) => {
					if (textStatus === "abort") return;
					if (!previewedIllust.illustLoaded) previewedIllust.dismissLoading(illustId);
					iLog.e(`An error occurred while requesting metadata of ugoira ${illustId}: ${jqXHR.responseText}`);
				}
			});
		};
		/** 获取图片分页信息并展示插画预览；若作品详情标签显示实际为动图，则切换为动图预览 */
		const previewAsIllust = ({ target, illustId, previewPage, regularUrls, originalUrls, illustDetailsPromise, placeholderShown = false }) => {
			if (placeholderShown && !previewedIllust.isActiveIllust(illustId)) return;
			previewedIllust.setImage({
				illustId,
				illustElement: target,
				previewPage,
				regularUrls,
				originalUrls,
				illustrationDetails: null
			});
			illustDetailsPromise.then((illustrationDetails) => {
				if (currentHoveredIllustId !== illustId) return;
				if (!previewedIllust.isActiveIllust(illustId)) return;
				const isUgoira = illustrationDetails && (checkIsUgoira(illustrationDetails.type) || checkIsUgoiraUsingTags(illustrationDetails.tags));
				if (getSettings().enableAnimePreview && isUgoira) {
					previewedIllust.updateIllustrationDetails(illustrationDetails);
					previewAsUgoira({
						target,
						illustId,
						illustDetailsPromise: Promise.resolve(illustrationDetails)
					});
					return;
				}
				previewedIllust.updateIllustrationDetails(illustrationDetails);
			});
		};
		const trigger = ({ target, illustId, previewPage, illustType }) => {
			const settings = getSettings();
			if (!settings.enablePreview) return;
			if (currentHoveredIllustId === illustId && previewedIllust.isActiveIllust(illustId)) return;
			getIllustPagesRequest?.abort();
			getUgoiraMetaRequest?.abort();
			currentHoveredIllustId = illustId;
			if (illustType === 2 && !settings.enableAnimePreview) {
				iLog.i("动图预览已禁用，跳过");
				return;
			}
			const illustDetailsPromise = getIllustrationDetailsWithCache(illustId, { maxStale: settings.previewDetailsMaxStaleMs }).catch((error) => {
				iLog.e(`An error occurred while fetching illustration details of ${illustId}: ${error}`);
				return null;
			});
			if ([0, 1].includes(illustType)) {
				const illustPagesCached = getIllustPagesCache.get(illustId);
				if (illustPagesCached) {
					previewAsIllust({
						target,
						illustId,
						previewPage,
						illustDetailsPromise,
						...illustPagesCached
					});
					return;
				}
				previewedIllust.showLoading({
					illustId,
					illustElement: target
				});
				getCachedIllustPages(illustId).then((persistedPages) => {
					if (currentHoveredIllustId !== illustId) return;
					if (persistedPages) {
						getIllustPagesCache.set(illustId, persistedPages);
						previewAsIllust({
							target,
							illustId,
							previewPage,
							illustDetailsPromise,
							placeholderShown: true,
							...persistedPages
						});
						return;
					}
					getIllustPagesRequest = $.ajax(getIllustPagesRequestUrl(illustId), {
						method: "GET",
						success: (data) => {
							if (data.error) {
								iLog.e(`An error occurred while requesting preview urls of illust ${illustId}: ${data.message}`);
								previewedIllust.dismissLoading(illustId);
								return;
							}
							const urls = data.body.map((item) => item.urls);
							const regularUrls = urls.map((url) => url.regular);
							const originalUrls = urls.map((url) => url.original);
							getIllustPagesCache.set(illustId, {
								regularUrls,
								originalUrls
							});
							cacheIllustPages(illustId, {
								regularUrls,
								originalUrls
							});
							if (currentHoveredIllustId !== illustId) return;
							previewAsIllust({
								target,
								illustId,
								previewPage,
								regularUrls,
								originalUrls,
								illustDetailsPromise,
								placeholderShown: true
							});
						},
						error: (jqXHR, textStatus) => {
							if (textStatus === "abort") return;
							previewedIllust.dismissLoading(illustId);
							iLog.e(`An error occurred while requesting preview urls of illust ${illustId}: ${jqXHR.responseText || textStatus}`);
						}
					});
				});
			} else if (illustType === 2) previewAsUgoira({
				target,
				illustId,
				illustDetailsPromise
			});
			else {
				iLog.e("Unknown illust type.");
				return;
			}
		};
		const cancel = () => {
			currentHoveredIllustId = "";
			getIllustPagesRequest?.abort();
			getIllustPagesRequest = null;
			getUgoiraMetaRequest?.abort();
			getUgoiraMetaRequest = null;
		};
		const setCacheMaxEntries = (maxEntries) => {
			getIllustPagesCache.setMaxSize(maxEntries);
			getUgoiraMetadataCache.setMaxSize(maxEntries);
		};
		return {
			trigger,
			cancel,
			setCacheMaxEntries
		};
	})();
	let pendingHoverTimeout = null;
	let pendingHoverCleanup = null;
	const cancelPendingTrigger = () => {
		if (pendingHoverTimeout !== null) {
			clearTimeout(pendingHoverTimeout);
			pendingHoverTimeout = null;
		}
		pendingHoverCleanup?.();
		pendingHoverCleanup = null;
	};
	const onMouseOverIllust = (target) => {
		const settings = getSettings();
		if (!settings.enablePreview || previewedIllust.oneHandedMode) return;
		const { illustId, previewPage, illustType, illustLinkDom } = getIllustMetadata(target) || {};
		if (illustId === void 0 || illustType === void 0) return;
		if (settings.linkBlank && illustLinkDom) applyArtworkLinkBlank(illustLinkDom.get(0));
		cancelPendingTrigger();
		const hoverDelay = settings.previewDelay;
		const mouseHoverPreviewWait = hoverDelay - hoverDelay / 5;
		const onMouseMove = (mouseMoveEvent) => {
			if (mouseMoveEvent.ctrlKey || mouseMoveEvent.metaKey) cancelPendingTrigger();
		};
		const onMouseOut = () => {
			cancelPendingTrigger();
		};
		target.on("mousemove", onMouseMove);
		target.on("mouseout", onMouseOut);
		pendingHoverCleanup = () => {
			target.off("mousemove", onMouseMove);
			target.off("mouseout", onMouseOut);
		};
		pendingHoverTimeout = setTimeout(() => {
			cancelPendingTrigger();
			if (!getSettings().enablePreview || previewedIllust.oneHandedMode) return;
			previewIllust.trigger({
				target,
				illustId,
				previewPage,
				illustType
			});
		}, mouseHoverPreviewWait);
	};
	const debouncedOnMouseOverIllust = debounce(onMouseOverIllust, () => getSettings().previewDelay / 5);
	let prevTarget = null;
	const cancelAllHoverTimers = () => {
		debouncedOnMouseOverIllust.cancel();
		cancelPendingTrigger();
	};
	const onMouseMoveDocument = (mouseMoveEvent) => {
		const settings = getSettings();
		if (!settings.enablePreview && !settings.linkBlank) {
			prevTarget = null;
			return;
		}
		if (previewedIllust.oneHandedMode || mouseMoveEvent.ctrlKey || mouseMoveEvent.metaKey) return;
		if (mouseMoveEvent.target === prevTarget) return;
		prevTarget = mouseMoveEvent.target;
		const currentTarget = $(mouseMoveEvent.target);
		if (settings.linkBlank) {
			const link = getArtworkAnchor(currentTarget);
			if (link) applyArtworkLinkBlank(link);
		}
		if (!settings.enablePreview) return;
		debouncedOnMouseOverIllust(currentTarget);
	};
	$(document).on("mousemove", onMouseMoveDocument);
	subscribeSettings((next, prev) => {
		if (next.previewPreloadCount !== prev.previewPreloadCount) decodedPreviewImages.setMaxSize(next.previewPreloadCount * 2);
		if (next.previewCacheMaxEntries !== prev.previewCacheMaxEntries) previewIllust.setCacheMaxEntries(next.previewCacheMaxEntries);
		if (next.linkBlank !== prev.linkBlank) syncArtworkLinksBlank(next.linkBlank);
		if (!next.enablePreview && prev.enablePreview) {
			cancelAllHoverTimers();
			previewIllust.cancel();
			previewedIllust.reset();
			prevTarget = null;
			return;
		}
		if (next.enablePreview && !prev.enablePreview) prevTarget = null;
		if (next.previewDelay !== prev.previewDelay) {
			cancelAllHoverTimers();
			prevTarget = null;
		}
		if (!next.enableAnimePreview && prev.enableAnimePreview && previewedIllust.isUgoiraActive()) {
			previewIllust.cancel();
			previewedIllust.reset();
		}
		if (next.language !== prev.language) {
			previewedIllust.resetDownloadButton();
			previewedIllust.renderIllustrationDetails(previewedIllust.illustDetails);
		}
	});
	(function inactiveUnexpectedDoms() {
		injectStyle(`
@keyframes pp-spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
@keyframes pp-one-handed-progress {
  to { stroke-dashoffset: 0; }
}
._layout-thumbnail img + div {
  pointer-events: none;
}
pixiv-icon[name="24/Play"] {
  pointer-events: none;
}`, PREVIEW_STYLE_ID);
	})();
	isInitialized$1 = true;
};
const DETAIL_BADGE_CSS = {
	height: "20px",
	"border-radius": "12px",
	color: "rgb(245, 245, 245)",
	background: "rgba(0, 0, 0, 0.32)",
	"font-size": "12px",
	"line-height": "1",
	"font-weight": "bold",
	padding: "3px 6px",
	display: "flex",
	"align-items": "center",
	gap: "4px"
};
/** 预览容器顶部工具栏中可交互徽章（页码 / 下载按钮）的通用样式 */
const INTERACTIVE_BADGE_CSS = {
	...DETAIL_BADGE_CSS,
	cursor: "pointer"
};
var PreviewedIllust = class {
	oneHandedMode = false;
	#longPressTimeout = null;
	#longPressProgress = $();
	#suppressLongPressClick = false;
	/** 当前正在预览的作品的 ID */
	illustId = "";
	/** 当前正在预览的作品的详细信息 */
	illustDetails = null;
	/** 当前正在预览的作品 DOM 元素 */
	illustElement = $();
	/** 当前预览的作品是否加载完毕 */
	illustLoaded = false;
	/** 图片的链接 */
	regularUrls = [];
	/** 图片的原图链接 */
	originalUrls = [];
	/** 当前预览图片的页数 */
	currentPage = 1;
	/** 当前预览图片的总页数 */
	pageCount = 1;
	/** 预览图片或动图容器 DOM */
	previewWrapperElement = $();
	/** 预览容器顶部栏 DOM */
	previewWrapperHeader = $();
	/** 当前预览作品的元数据 */
	illustMeta = $();
	/** 当前预览的是第几张图片标记 DOM */
	pageCountElement = $();
	pageCountText = $();
	/** 下载原图按钮 DOM */
	downloadOriginalElement = $();
	/** 预览图片或动图加载状态 DOM */
	previewLoadingElement = $();
	/** 翻页加载新图片时覆盖在图片上方的毛玻璃遮罩 DOM */
	pageLoadingOverlayElement = $();
	/** 当前预览的图片或动图 DOM */
	previewImageElement = $();
	/** 当前页面中各多图作品上次预览的页码，重置预览组件时保留 */
	#previewPages = /* @__PURE__ */ new Map();
	/** 下载按钮重置定时器 */
	#downloadResetTimeout = null;
	/** 翻页加载遮罩的延迟显示定时器 */
	#pageLoadingOverlayTimeout = null;
	/** 当前页图片是否仍在加载（用于判断遮罩是否需要常驻） */
	#isPageImageLoading = false;
	/** 保存的鼠标位置 */
	#prevMousePos = [0, 0];
	/** 当前预览图片的实际尺寸 */
	#currentIllustSize = [0, 0];
	/** 当前预览的动图播放器 */
	#currentUgoiraPlayer = null;
	/** 当前预览是否属于动图（含等待元数据与帧缓存期间） */
	#isUgoira = false;
	/** 预览窗口是否已由 `showLoading` 提前展示、尚未填入内容 */
	#isPlaceholder = false;
	/** 预览窗口的鼠标事件是否已绑定，避免重复绑定 */
	#mouseEventsBound = false;
	constructor() {
		this.reset();
	}
	/** 初始化预览组件 */
	reset() {
		this.oneHandedMode = false;
		this.#suppressLongPressClick = false;
		this.cancelLongPress();
		this.illustId = "";
		this.illustDetails = null;
		this.illustElement = $();
		this.illustLoaded = false;
		this.#isUgoira = false;
		this.#isPlaceholder = false;
		this.regularUrls = [];
		this.originalUrls = [];
		this.currentPage = 1;
		this.pageCount = 1;
		this.#destroyWrapperDom();
		this.#prevMousePos = [0, 0];
		this.#currentIllustSize = [0, 0];
		this.#currentUgoiraPlayer?.stop();
		this.#currentUgoiraPlayer = null;
		if (this.#downloadResetTimeout !== null) {
			clearTimeout(this.#downloadResetTimeout);
			this.#downloadResetTimeout = null;
		}
		this.#clearPageLoadingOverlayTimeout();
		this.#isPageImageLoading = false;
		this.unbindPreviewImageEvents();
		this.unbindUgoiraPreviewEvents();
		this.unbindPreviewMouseEvents();
	}
	/** 移除预览容器节点，重置时不立即重建 */
	#destroyWrapperDom() {
		this.previewWrapperElement?.remove();
		this.previewWrapperElement = $();
		this.previewWrapperHeader = $();
		this.illustMeta = $();
		this.pageCountElement = $();
		this.pageCountText = $();
		this.downloadOriginalElement = $();
		this.previewLoadingElement = $();
		this.pageLoadingOverlayElement = $();
		this.previewImageElement = $();
	}
	/**
	* 创建预览容器节点。
	* 延迟到真正需要显示预览时才创建，使初始化不再依赖 `body` 是否已存在。
	*/
	#ensureWrapperDom() {
		if (this.previewWrapperElement.length) return;
		setLocale(getSettings().language);
		this.previewWrapperElement = $(document.createElement("div")).attr({ id: "pp-wrapper" }).css({
			position: "fixed",
			"z-index": "999999",
			border: `${2}px solid rgb(0, 150, 250)`,
			"border-radius": `${8}px`,
			background: "rgba(31, 31, 31, 0.8)",
			"backdrop-filter": "blur(4px)",
			"text-align": "center",
			"pointer-events": "none"
		}).hide().appendTo($("body"));
		this.previewWrapperHeader = $(document.createElement("div")).css({
			position: "absolute",
			top: "0px",
			left: "0px",
			right: "0px",
			padding: "5px",
			display: "flex",
			gap: "5px",
			"align-items": "center",
			"z-index": "2"
		}).hide().appendTo(this.previewWrapperElement);
		this.illustMeta = $(document.createElement("div")).css({
			display: "flex",
			gap: "5px",
			"align-items": "center",
			"margin-right": "auto"
		}).appendTo(this.previewWrapperHeader);
		this.pageCountText = $(document.createElement("span")).text("1/1");
		this.pageCountElement = $(document.createElement("div")).css(INTERACTIVE_BADGE_CSS).append(page_default).append(this.pageCountText).hide().appendTo(this.previewWrapperHeader);
		this.downloadOriginalElement = $(document.createElement("a")).css(INTERACTIVE_BADGE_CSS).append(download_default, $("<span>").text(texts.preview_original)).appendTo(this.previewWrapperHeader);
		this.previewLoadingElement = createLoadingSpinner().appendTo(this.previewWrapperElement);
		this.previewImageElement = $(new Image()).css({ "border-radius": `${8}px` }).hide().appendTo(this.previewWrapperElement);
		this.pageLoadingOverlayElement = $(document.createElement("div")).css({
			position: "absolute",
			top: "0px",
			left: "0px",
			right: "0px",
			bottom: "0px",
			"z-index": "1",
			display: "flex",
			"align-items": "center",
			"justify-content": "center",
			"border-radius": `${8}px`,
			background: "rgba(31, 31, 31, 0.32)",
			"backdrop-filter": "blur(4px)",
			"pointer-events": "none"
		}).hide().append(createLoadingSpinner()).appendTo(this.previewWrapperElement);
	}
	/**
	* 立即显示预览窗口并停留在加载状态。
	* 缓存未命中时先开窗再发请求，避免窗口要等到数据全部就绪才出现。
	* 若当前窗口已在展示同一个作品，则不做任何处理，避免反复重置打断已显示的内容。
	*/
	showLoading({ illustId, illustElement, isUgoira = false }) {
		if (this.isActiveIllust(illustId)) return;
		this.reset();
		this.initPreviewWrapper();
		this.illustId = illustId;
		this.illustElement = illustElement;
		this.#isUgoira = isUgoira;
		this.#isPlaceholder = true;
		this.bindPreviewMouseEvents();
	}
	/**
	* 指定作品的内容仍停留在加载状态时关闭窗口，避免请求或初始化失败后一直转圈。
	* 已经显示出内容（或已有静态插画在预览）时不做处理，避免把正常显示中的预览关掉。
	*/
	dismissLoading(illustId) {
		if (this.illustId === illustId && !this.illustLoaded && this.regularUrls.length === 0) this.reset();
	}
	/**
	* 预览窗口当前是否仍在展示（或正在加载）指定作品。
	* 异步回调返回时用它校验，避免鼠标已移开、窗口已关闭后又把窗口重新打开。
	* 以 `illustId` 作为唯一事实：`reset()` 会把它清空。
	*/
	isActiveIllust(illustId) {
		return this.illustId === illustId;
	}
	/** 当前是否正在加载或展示动图预览 */
	isUgoiraActive() {
		if (!this.illustId) return false;
		if (this.#isUgoira || this.#currentUgoiraPlayer || this.previewImageElement.is("canvas")) return true;
		return Boolean(this.illustDetails && (checkIsUgoira(this.illustDetails.type) || checkIsUgoiraUsingTags(this.illustDetails.tags)));
	}
	/**
	* 准备预览窗口并接管占位或静态预览状态。
	* 同一个作品仍在展示时直接复用其 DOM 节点，避免关闭窗口造成闪烁或打断展示。
	*/
	#prepareWrapper(illustId) {
		if (this.isActiveIllust(illustId)) {
			this.#isPlaceholder = false;
			return;
		}
		this.reset();
		this.initPreviewWrapper();
	}
	/** 初始化预览容器，优先显示指定页码，其次恢复当前页面中记忆的预览页码 */
	setImage({ illustId, illustElement, previewPage, regularUrls, originalUrls, illustrationDetails }) {
		if (this.isActiveIllust(illustId) && !this.#isPlaceholder) {
			if (illustrationDetails && !this.illustDetails) this.updateIllustrationDetails(illustrationDetails);
			return;
		}
		this.#prepareWrapper(illustId);
		this.illustId = illustId;
		this.illustDetails = illustrationDetails;
		this.illustElement = illustElement;
		this.regularUrls = regularUrls;
		this.originalUrls = originalUrls;
		this.pageCount = regularUrls.length;
		const initialPage = previewPage ?? this.#previewPages.get(illustId) ?? 1;
		this.currentPage = initialPage >= 1 && initialPage <= this.pageCount ? initialPage : 1;
		this.preloadImages();
		this.bindPreviewImageEvents();
		this.updatePreviewImage();
		this.renderIllustrationDetails(illustrationDetails);
	}
	bindPreviewImageEvents() {
		this.unbindPreviewImageEvents();
		this.previewImageElement.on("load", this.onImageLoad);
		this.previewImageElement.on("error", this.onImageError);
		this.previewImageElement.on("click", this.onPreviewImageMouseClick);
		this.downloadOriginalElement.on("click", this.onDownloadImage);
		$(document).on("wheel", this.onPreviewImageMouseWheel);
		$(document).on("keydown", this.onPreviewImageKeyDown);
		this.bindPreviewMouseEvents();
	}
	unbindPreviewImageEvents() {
		this.previewImageElement.off();
		this.downloadOriginalElement.off();
		$(document).off("wheel", this.onPreviewImageMouseWheel);
		$(document).off("keydown", this.onPreviewImageKeyDown);
	}
	/** 显示 pageIndex 指向的图片 */
	updatePreviewImage(page = this.currentPage) {
		const currentImageUrl = this.regularUrls[page - 1];
		const isSameImage = this.previewImageElement.attr("src") === currentImageUrl;
		if (this.illustLoaded && !isSameImage && !this.#isPageImageDecoded(page)) {
			this.#isPageImageLoading = true;
			this.#schedulePageLoadingOverlay();
		} else this.#finishPageLoading();
		this.previewImageElement.attr("src", currentImageUrl);
		this.pageCountText.text(`${page}/${this.pageCount}`);
		if (this.pageCount > 1) this.#previewPages.set(this.illustId, page);
	}
	/** 延迟显示翻页加载遮罩，图片在延迟内就绪时不显示，避免闪烁 */
	#schedulePageLoadingOverlay() {
		this.#clearPageLoadingOverlayTimeout();
		this.#pageLoadingOverlayTimeout = setTimeout(() => {
			this.#pageLoadingOverlayTimeout = null;
			if (!this.#isPageImageLoading) return;
			this.pageLoadingOverlayElement.show();
		}, getSettings().previewLoadingOverlayDelayMs);
	}
	#clearPageLoadingOverlayTimeout() {
		if (this.#pageLoadingOverlayTimeout !== null) {
			clearTimeout(this.#pageLoadingOverlayTimeout);
			this.#pageLoadingOverlayTimeout = null;
		}
	}
	/** 当前页图片已就绪（或加载失败）时收起翻页加载遮罩 */
	#finishPageLoading() {
		this.#isPageImageLoading = false;
		this.#clearPageLoadingOverlayTimeout();
		this.pageLoadingOverlayElement.hide();
	}
	onImageLoad = () => {
		this.#finishPageLoading();
		if (this.#currentUgoiraPlayer && this.previewImageElement.is("canvas")) return;
		this.illustLoaded = true;
		this.previewLoadingElement.hide();
		this.previewImageElement.show();
		this.previewWrapperHeader.show();
		const isUgoira = this.illustDetails && (checkIsUgoira(this.illustDetails.type) || checkIsUgoiraUsingTags(this.illustDetails.tags));
		if (this.pageCount > 1 && !isUgoira) this.pageCountElement.show();
		this.previewImageElement.css({
			width: "",
			height: ""
		});
		this.#currentIllustSize = [this.previewImageElement.width() ?? 0, this.previewImageElement.height() ?? 0];
		this.adjustPreviewWrapper({ baseOnMousePos: false });
	};
	onImageError = () => {
		this.#finishPageLoading();
	};
	nextPage() {
		if (this.currentPage < this.pageCount) this.currentPage += 1;
		else this.currentPage = 1;
		this.resetDownloadButton();
		this.updatePreviewImage();
		this.preloadImages();
	}
	prevPage() {
		if (this.currentPage > 1) this.currentPage -= 1;
		else this.currentPage = this.pageCount;
		this.resetDownloadButton();
		this.updatePreviewImage();
	}
	resetDownloadButton() {
		if (this.#downloadResetTimeout !== null) {
			clearTimeout(this.#downloadResetTimeout);
			this.#downloadResetTimeout = null;
		}
		this.downloadOriginalElement.find("span").text(texts.preview_original);
		this.downloadOriginalElement.css({
			pointerEvents: "",
			backgroundImage: "",
			backgroundSize: "",
			backgroundRepeat: ""
		});
	}
	/** 指定页的图片是否已经预加载解码完成，可直接显示而无需等待 */
	#isPageImageDecoded(page) {
		const cachedImage = decodedPreviewImages.get(getDecodedImageCacheKey(this.illustId, page));
		return !!cachedImage?.complete && cachedImage.naturalWidth > 0;
	}
	preloadImages(from = this.currentPage - 1, to = this.currentPage - 1 + getSettings().previewPreloadCount) {
		for (let i = from; i < to && i < this.regularUrls.length; i += 1) {
			const cacheKey = getDecodedImageCacheKey(this.illustId, i + 1);
			if (decodedPreviewImages.get(cacheKey)) continue;
			const preloadImage = new Image();
			preloadImage.src = this.regularUrls[i];
			decodedPreviewImages.set(cacheKey, preloadImage);
		}
	}
	onPreviewImageMouseClick = () => {
		this.nextPage();
	};
	onPreviewImageMouseWheel = (mouseWheelEvent) => {
		if (this.oneHandedMode || mouseWheelEvent.ctrlKey || mouseWheelEvent.metaKey) {
			mouseWheelEvent.preventDefault();
			if (mouseWheelEvent.originalEvent.deltaY > 0) this.nextPage();
			else this.prevPage();
		}
	};
	onPreviewImageKeyDown = (keyDownEvent) => {
		if (this.oneHandedMode || keyDownEvent.ctrlKey || keyDownEvent.metaKey) {
			keyDownEvent.preventDefault();
			switch (keyDownEvent.key) {
				case "ArrowUp":
				case "ArrowRight":
					this.nextPage();
					break;
				case "ArrowDown":
				case "ArrowLeft": this.prevPage();
			}
		}
	};
	onDownloadImage = (onClickEvent) => {
		onClickEvent.preventDefault();
		const downloadPage = this.currentPage;
		const currentImageOriginalUrl = this.originalUrls[downloadPage - 1];
		const currentImageFilename = sanitizeIllustFilename(currentImageOriginalUrl.split("/").pop() || "illust.jpg");
		const textSpan = this.downloadOriginalElement.find("span");
		const originalText = textSpan.text();
		const downloadElement = this.downloadOriginalElement;
		const onDownloadFailed = () => {
			if (this.downloadOriginalElement !== downloadElement) return;
			textSpan.text(originalText);
			downloadElement.css({
				backgroundImage: "",
				backgroundSize: "",
				pointerEvents: ""
			});
		};
		this.downloadOriginalElement.css({
			pointerEvents: "none",
			backgroundImage: "linear-gradient(to right, rgba(0,150,250,0.28), rgba(0,150,250,0.28))",
			backgroundSize: "0% 100%",
			backgroundRepeat: "no-repeat"
		});
		textSpan.text(texts.download_downloading);
		downloadIllust({
			url: currentImageOriginalUrl,
			filename: currentImageFilename,
			directory: getDownloadDirectory(this.illustDetails?.tags ?? []),
			options: {
				onerror: onDownloadFailed,
				ontimeout: onDownloadFailed,
				onabort: onDownloadFailed,
				onprogress: (ev) => {
					if (this.downloadOriginalElement !== downloadElement || this.currentPage !== downloadPage) return;
					try {
						const loaded = ev.loaded ?? 0;
						const total = ev.total ?? 0;
						let percent = 0;
						if (total && total > 0) percent = Math.min(100, Math.round(loaded / total * 100));
						this.downloadOriginalElement.css({ backgroundSize: `${percent}% 100%` });
					} catch (e) {
						console.error(`An error occurred in download progress callback: ${e}`);
					}
				},
				onload: () => {
					if (this.downloadOriginalElement !== downloadElement || this.currentPage !== downloadPage) return;
					textSpan.text(texts.download_completed);
					this.downloadOriginalElement.css({
						backgroundImage: "",
						backgroundSize: "",
						pointerEvents: ""
					});
					this.#downloadResetTimeout = setTimeout(() => {
						textSpan.text(originalText);
						this.#downloadResetTimeout = null;
					}, getSettings().previewDownloadNoticeMs);
				}
			}
		});
	};
	setUgoira({ illustId, illustElement, src, mime_type, frames, illustrationDetails }) {
		if (this.isActiveIllust(illustId) && this.#currentUgoiraPlayer) {
			if (illustrationDetails && !this.illustDetails) this.updateIllustrationDetails(illustrationDetails);
			return;
		}
		const isSwitchingFromImage = this.illustId === illustId && !this.#isPlaceholder && this.previewImageElement.length > 0;
		this.#prepareWrapper(illustId);
		this.illustId = illustId;
		this.#isUgoira = true;
		if (illustrationDetails) this.illustDetails = illustrationDetails;
		this.illustElement = illustElement;
		illustElement.siblings("svg").css({ "pointer-events": "none" });
		if (isSwitchingFromImage) {
			this.#clearPageLoadingOverlayTimeout();
			this.#finishPageLoading();
			this.pageCountElement.hide();
			this.downloadOriginalElement.hide();
			$(document).off("wheel", this.onPreviewImageMouseWheel);
			$(document).off("keydown", this.onPreviewImageKeyDown);
			this.previewImageElement.off("click", this.onPreviewImageMouseClick);
			this.downloadOriginalElement.off("click", this.onDownloadImage);
		}
		this.bindPreviewMouseEvents();
		this.loadUgoiraPlayer({
			illustId,
			src,
			mime_type,
			frames
		});
		this.renderIllustrationDetails(this.illustDetails);
	}
	/**
	* 先查询帧缓存，再决定使用缓存帧还是解包 zip。
	* 解包到全部帧时把帧写入缓存，供下次悬停时直接播放。
	*/
	async loadUgoiraPlayer({ illustId, src, mime_type, frames }) {
		const cached = await getCachedUgoiraFrames(illustId).catch(() => null);
		if (!getSettings().enableAnimePreview) {
			this.dismissLoading(illustId);
			return;
		}
		if (this.illustId !== illustId || this.#currentUgoiraPlayer) return;
		const decodedFrames = [];
		let decodedFrameCount = 0;
		const hasCachedFrames = cached?.frames.length === frames.length;
		try {
			this.#currentUgoiraPlayer = this.createUgoiraPlayer({
				source: src,
				metadata: {
					mime_type,
					frames
				},
				cachedFrames: hasCachedFrames ? cached.frames.map((frame) => frame.blob) : null,
				onFrameDecoded: ({ index, file, delay, blob }) => {
					decodedFrames[index] = {
						file,
						delay,
						blob
					};
					decodedFrameCount += 1;
					if (decodedFrameCount < frames.length) return;
					cacheUgoiraFrames(illustId, decodedFrames);
				}
			});
		} catch (error) {
			iLog.e(`Failed to create ugoira player of illust ${illustId}:`, error);
			if (this.#isPlaceholder || !this.illustLoaded) this.dismissLoading(illustId);
			return;
		}
		this.bindUgoiraPreviewEvents();
	}
	createUgoiraPlayer(options) {
		const { ugoiraChunkBytes, ugoiraTrailerBytes } = getSettings();
		const canvas = document.createElement("canvas");
		return new ZipImagePlayer({
			canvas,
			chunkSize: ugoiraChunkBytes,
			trailerBytes: ugoiraTrailerBytes,
			loop: true,
			autoStart: true,
			debug: false,
			...options
		});
	}
	bindUgoiraPreviewEvents() {
		this.unbindUgoiraPreviewEvents();
		this.#currentUgoiraPlayer?.on("frameLoaded", this.onUgoiraFrameLoaded);
		this.bindPreviewMouseEvents();
	}
	unbindUgoiraPreviewEvents() {
		this.#currentUgoiraPlayer?.off("frameLoaded");
	}
	onUgoiraFrameLoaded = (frame) => {
		if (frame !== 0 || !this.#currentUgoiraPlayer || !this.illustId) return;
		this.illustLoaded = true;
		this.previewLoadingElement.hide();
		this.previewWrapperHeader.show();
		const canvas = $(this.#currentUgoiraPlayer.canvas);
		canvas.css({ "border-radius": `${8}px` });
		this.previewImageElement.off("load error click");
		this.previewImageElement.after(canvas);
		this.previewImageElement.remove();
		this.previewImageElement = canvas;
		const frameImages = this.#currentUgoiraPlayer.getLoadedFrameImages();
		const ugoiraOriginWidth = frameImages[0]?.width ?? 0;
		const ugoiraOriginHeight = frameImages[0]?.height ?? 0;
		this.#currentIllustSize = [ugoiraOriginWidth, ugoiraOriginHeight];
		this.previewImageElement.attr({
			width: ugoiraOriginWidth,
			height: ugoiraOriginHeight
		});
		this.adjustPreviewWrapper({ baseOnMousePos: false });
	};
	/**
	* 补渲染作品详情。
	* 预览窗口会在作品详情返回前就打开，因此详情是异步补上的；
	* 期间用户可能已切换到其他作品，需要校验 ID 避免渲染到错误的窗口。
	*/
	updateIllustrationDetails(illustrationDetails) {
		if (!illustrationDetails || illustrationDetails.id !== this.illustId) return;
		this.illustDetails = illustrationDetails;
		this.renderIllustrationDetails(illustrationDetails);
	}
	/** 展示作品详情信息（标签、收藏数等） */
	renderIllustrationDetails(illustrationDetails) {
		if (illustrationDetails && illustrationDetails.id === this.illustId) {
			this.illustMeta.empty();
			const { aiType, bookmarkId, bookmarkUserTotal, tags, type } = illustrationDetails;
			const isR18 = checkIsR18(tags);
			const isR18G = checkIsR18G(tags);
			const isUgoira = checkIsUgoira(type) || checkIsUgoiraUsingTags(tags);
			const isAi = checkIsAiGenerated(aiType);
			const isAiAssisted = checkIsAiAssisted(tags);
			const illustrationDetailsElements = [];
			if (isR18 || isR18G) illustrationDetailsElements.push($(document.createElement("div")).css({
				...DETAIL_BADGE_CSS,
				background: "rgb(255, 64, 96)"
			}).text(isR18G ? "R-18G" : "R-18"));
			if (isUgoira) {
				this.downloadOriginalElement.hide();
				this.pageCountElement.hide();
				illustrationDetailsElements.push($(document.createElement("div")).css({
					...DETAIL_BADGE_CSS,
					background: "rgb(14, 116, 144)"
				}).text(texts.preview_ugoira));
			}
			if (isAi) illustrationDetailsElements.push($(document.createElement("div")).css({
				...DETAIL_BADGE_CSS,
				background: "rgb(162, 28, 175)"
			}).text(texts.artwork_aiGenerated));
			else if (isAiAssisted) illustrationDetailsElements.push($(document.createElement("div")).css({
				...DETAIL_BADGE_CSS,
				background: "rgb(109, 40, 217)"
			}).text(texts.artwork_aiAssisted));
			illustrationDetailsElements.push($(document.createElement("div")).css({
				...DETAIL_BADGE_CSS,
				background: bookmarkUserTotal > 5e4 ? "rgb(159, 18, 57)" : bookmarkUserTotal > 1e4 ? "rgb(220, 38, 38)" : bookmarkUserTotal > 5e3 ? "rgb(29, 78, 216)" : bookmarkUserTotal > 1e3 ? "rgb(21, 128, 61)" : "rgb(71, 85, 105)"
			}).text(`${bookmarkId ? "❤️" : "❤"} ${bookmarkUserTotal}`));
			this.illustMeta.append(illustrationDetailsElements);
		}
	}
	/** 初始化显示预览容器 */
	initPreviewWrapper() {
		this.#ensureWrapperDom();
		this.previewWrapperElement.show();
		this.previewLoadingElement.show();
		this.adjustPreviewWrapper({ baseOnMousePos: true });
	}
	bindPreviewMouseEvents() {
		if (this.#mouseEventsBound) return;
		this.#mouseEventsBound = true;
		$(document).on("mousemove", this.onMouseMove);
		document.addEventListener("keydown", this.onPreviewKeyDown);
		document.addEventListener("mousedown", this.onMouseDown, true);
		document.addEventListener("mouseup", this.cancelLongPress, true);
		document.addEventListener("click", this.onDocumentClick, true);
		document.addEventListener("dragstart", this.cancelLongPress, true);
		document.addEventListener("mouseleave", this.cancelLongPress);
		window.addEventListener("blur", this.cancelLongPress);
		window.addEventListener("wheel", this.preventPageZoom, { passive: false });
	}
	unbindPreviewMouseEvents() {
		this.#mouseEventsBound = false;
		this.cancelLongPress();
		$(document).off("mousemove", this.onMouseMove);
		document.removeEventListener("keydown", this.onPreviewKeyDown);
		document.removeEventListener("mousedown", this.onMouseDown, true);
		document.removeEventListener("mouseup", this.cancelLongPress, true);
		document.removeEventListener("click", this.onDocumentClick, true);
		document.removeEventListener("dragstart", this.cancelLongPress, true);
		document.removeEventListener("mouseleave", this.cancelLongPress);
		window.removeEventListener("blur", this.cancelLongPress);
		window.removeEventListener("wheel", this.preventPageZoom);
	}
	onPreviewKeyDown = (event) => {
		if (event.key === "Escape" && this.oneHandedMode) this.reset();
	};
	onMouseDown = (event) => {
		if (event.button !== 0) return;
		this.#suppressLongPressClick = false;
		const targetLink = this.illustElement.closest("a");
		const isTargetIllust = this.illustElement.is(event.target) || targetLink.length > 0 && (targetLink.is(event.target) || targetLink.has(event.target).length > 0);
		if (this.oneHandedMode || !isTargetIllust) return;
		this.cancelLongPress();
		const holdMs = getSettings().previewHoldMs;
		this.#longPressProgress = $(`<svg viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="12" fill="none"
          stroke="rgba(0, 0, 0, 0.35)" stroke-width="4" />
        <circle cx="16" cy="16" r="12" fill="none"
          stroke="rgb(0, 150, 250)" stroke-width="4" stroke-linecap="round"
          pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"
          transform="rotate(-90 16 16)"
          style="animation: pp-one-handed-progress ${holdMs}ms linear forwards" />
      </svg>`).css({
			position: "fixed",
			left: `${event.clientX - 16}px`,
			top: `${event.clientY - 16}px`,
			width: "32px",
			height: "32px",
			"z-index": "1000000",
			"pointer-events": "none"
		}).appendTo(document.body);
		this.#longPressTimeout = setTimeout(() => {
			this.oneHandedMode = true;
			this.#suppressLongPressClick = true;
			this.previewWrapperElement.css({ "pointer-events": "auto" });
			this.cancelLongPress();
		}, holdMs);
	};
	cancelLongPress = () => {
		if (this.#longPressTimeout !== null) {
			clearTimeout(this.#longPressTimeout);
			this.#longPressTimeout = null;
		}
		this.#longPressProgress.remove();
		this.#longPressProgress = $();
	};
	onDocumentClick = (event) => {
		if (!event.isTrusted) return;
		if (this.#suppressLongPressClick) {
			this.#suppressLongPressClick = false;
			event.preventDefault();
			event.stopImmediatePropagation();
			return;
		}
		if (this.oneHandedMode && !this.previewWrapperElement[0]?.contains(event.target)) this.reset();
	};
	/** 阻止页面缩放事件 */
	preventPageZoom = (mouseWheelEvent) => {
		if (this.oneHandedMode || mouseWheelEvent.ctrlKey || mouseWheelEvent.metaKey) mouseWheelEvent.preventDefault();
	};
	/**
	* 根据鼠标移动调整预览容器位置与显隐
	* @param mouseMoveEvent
	*/
	onMouseMove = (mouseMoveEvent) => {
		if (this.#longPressTimeout !== null) this.#longPressProgress.css({
			left: `${mouseMoveEvent.clientX - 16}px`,
			top: `${mouseMoveEvent.clientY - 16}px`
		});
		if (this.oneHandedMode || mouseMoveEvent.ctrlKey || mouseMoveEvent.metaKey) {
			this.previewWrapperElement.css({ "pointer-events": "auto" });
			return;
		}
		this.previewWrapperElement.css({ "pointer-events": "none" });
		const currentElement = $(mouseMoveEvent.target);
		const targetLink = this.illustElement.closest("a");
		if (currentElement.is(this.illustElement) || targetLink.length > 0 && (currentElement.is(targetLink) || targetLink.has(currentElement[0]).length > 0)) this.adjustPreviewWrapper({ baseOnMousePos: true });
		else this.reset();
	};
	/**
	* 调整预览容器的位置与大小
	* @param `baseOnMousePos` 是否根据当前鼠标所在位置调整
	* @param `illustSize` 作品的实际大小
	*/
	adjustPreviewWrapper({ baseOnMousePos = true } = {}) {
		const [mousePosX, mousePosY] = baseOnMousePos ? mouseMonitor.mouseAbsPos : this.#prevMousePos;
		this.#prevMousePos = [mousePosX, mousePosY];
		const [illustWidth, illustHeight] = this.#currentIllustSize;
		const screenWidth = document.documentElement.clientWidth;
		const screenHeight = document.documentElement.clientHeight;
		const DIST = 20;
		if (!illustWidth || !illustHeight) {
			const defaultPos = {
				left: `${mousePosX + DIST}px`,
				top: `${mousePosY}px`
			};
			this.previewWrapperElement.css(defaultPos);
			this.previewImageElement.css({
				width: "",
				height: ""
			});
			return;
		}
		const candidates = [
			{
				side: "left",
				availW: Math.max(0, mousePosX - DIST),
				availH: screenHeight
			},
			{
				side: "right",
				availW: Math.max(0, screenWidth - mousePosX - DIST),
				availH: screenHeight
			},
			{
				side: "top",
				availW: screenWidth,
				availH: Math.max(0, mousePosY - DIST)
			},
			{
				side: "bottom",
				availW: screenWidth,
				availH: Math.max(0, screenHeight - mousePosY - DIST)
			}
		];
		let best = null;
		for (const c of candidates) {
			let scale = 1;
			if (this.illustLoaded) {
				const sx = c.availW / illustWidth;
				const sy = c.availH / illustHeight;
				scale = Number(Math.min(sx, sy).toFixed(3));
			}
			const fitW = Math.max(0, Math.floor(illustWidth * scale));
			const fitH = Math.max(0, Math.floor(illustHeight * scale));
			const area = fitW * fitH;
			if (!best || area > best.area) best = {
				side: c.side,
				fitW,
				fitH,
				area
			};
		}
		const previewImageFitWidth = best?.fitW ?? 0;
		const previewImageFitHeight = best?.fitH ?? 0;
		const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
		const side = best?.side ?? "bottom";
		const isHorizontal = side === "left" || side === "right";
		const anchorX = isHorizontal ? side === "right" ? mousePosX + DIST : mousePosX - DIST - previewImageFitWidth : Math.floor(mousePosX - previewImageFitWidth / 2);
		const anchorY = isHorizontal ? Math.floor(mousePosY - previewImageFitHeight / 2) : side === "bottom" ? mousePosY + DIST : mousePosY - DIST - previewImageFitHeight;
		const left = clamp(anchorX, 0, Math.max(0, screenWidth - previewImageFitWidth));
		const top = clamp(anchorY, 0, Math.max(0, screenHeight - previewImageFitHeight));
		this.previewWrapperElement.css({
			left: `${left}px`,
			top: `${top}px`,
			right: "",
			bottom: ""
		});
		this.previewImageElement.css({
			width: `${previewImageFitWidth}px`,
			height: `${previewImageFitHeight}px`
		});
	}
};

// src/icons/restore-default.svg
var restore_default_default = "<svg\n  xmlns=\"http://www.w3.org/2000/svg\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  aria-hidden=\"true\"\n  focusable=\"false\"\n>\n  <path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\" />\n  <path d=\"M3 3v5h5\" />\n  <circle cx=\"12\" cy=\"12\" r=\"1.5\" fill=\"currentColor\" stroke=\"none\" />\n</svg>";

// src/icons/undo.svg
var undo_default = "<svg\n  xmlns=\"http://www.w3.org/2000/svg\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  aria-hidden=\"true\"\n  focusable=\"false\"\n>\n  <path d=\"M9 14 4 9l5-5\" />\n  <path d=\"M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11\" />\n</svg>";

// src/features/settings-panel.ts
const PANEL_ID = "pp-settings-panel";
const HEADING_ID = "pp-settings-heading";
const createInitialDraft = (baseline) => {
	const draft = {};
	for (const descriptor of SETTING_FIELDS) draft[descriptor.key] = formatSettingInputValue(descriptor, baseline[descriptor.key]);
	return draft;
};
/**
* 隔离面板草稿与运行中配置的状态会话。
* 保留明确编辑过的字段，使其在远程同步时不被覆盖，并在保存时与最新持久化配置合并。
*/
const createSettingsDraftSession = (initialBaseline = getSettings(), persist = saveUserSettings) => {
	let baseline = { ...initialBaseline };
	let draftRaw = createInitialDraft(baseline);
	const editedKeys = /* @__PURE__ */ new Set();
	const getBaselineFormatted = (key) => formatSettingInputValue(SETTING_FIELD_MAP[key], baseline[key]);
	const getDefaultFormatted = (key) => formatSettingInputValue(SETTING_FIELD_MAP[key], g_defaultSettings[key]);
	const isFieldModified = (key) => draftRaw[key] !== getBaselineFormatted(key);
	const isFieldDefault = (key) => draftRaw[key] === getDefaultFormatted(key);
	return {
		getBaseline: () => ({ ...baseline }),
		getDraftValue: (key) => draftRaw[key],
		getEditedKeys: () => editedKeys,
		isFieldModified,
		isFieldDefault,
		hasModifiedFields: () => SETTING_FIELDS.some((field) => isFieldModified(field.key)),
		setInput: (key, value) => {
			draftRaw[key] = value;
			if (value === getBaselineFormatted(key)) editedKeys.delete(key);
			else editedKeys.add(key);
		},
		revertField: (key) => {
			const previousValue = getBaselineFormatted(key);
			draftRaw[key] = previousValue;
			editedKeys.delete(key);
			return previousValue;
		},
		restoreField: (key) => {
			const descriptor = SETTING_FIELD_MAP[key];
			const defaultFormatted = formatSettingInputValue(descriptor, g_defaultSettings[key]);
			draftRaw[key] = defaultFormatted;
			editedKeys.add(key);
			return draftRaw[key];
		},
		restoreAll: () => {
			for (const descriptor of SETTING_FIELDS) {
				draftRaw[descriptor.key] = formatSettingInputValue(descriptor, g_defaultSettings[descriptor.key]);
				editedKeys.add(descriptor.key);
			}
			return { ...draftRaw };
		},
		applyRemoteUpdate: (remoteSettings) => {
			baseline = { ...remoteSettings };
			const updatedKeys = [];
			for (const descriptor of SETTING_FIELDS) {
				if (editedKeys.has(descriptor.key)) continue;
				draftRaw[descriptor.key] = formatSettingInputValue(descriptor, remoteSettings[descriptor.key]);
				updatedKeys.push(descriptor.key);
			}
			return updatedKeys;
		},
		save: () => {
			const parseErrors = [];
			const parsedAll = {};
			for (const descriptor of SETTING_FIELDS) {
				const parsed = parseSettingInput(descriptor, draftRaw[descriptor.key]);
				if (!parsed.ok) parseErrors.push({
					key: descriptor.key,
					message: parsed.message
				});
				else parsedAll[descriptor.key] = parsed.value;
			}
			if (parseErrors.length > 0) return {
				ok: false,
				errors: parseErrors
			};
			const edits = {};
			for (const key of editedKeys) edits[key] = parsedAll[key];
			const result = persist(edits);
			if (result.ok) {
				baseline = { ...result.settings };
				draftRaw = createInitialDraft(baseline);
				editedKeys.clear();
			}
			return result;
		}
	};
};
const injectSettingsPanelStyles = () => {
	injectStyle(`
      #${PANEL_ID} {
        --pp-settings-bg: #fff;
        --pp-settings-fg: #222;
        --pp-settings-muted: #666;
        --pp-settings-border: #ddd;
        --pp-settings-surface: #f7f9fb;
        --pp-settings-action: #006eb8;
        --pp-settings-action-fg: #fff;
        --pp-settings-accent-bg: rgba(0, 110, 184, .08);
        --pp-settings-accent-border: rgba(0, 110, 184, .38);
        --pp-settings-danger: #c62828;
        --pp-settings-danger-bg: rgba(198, 40, 40, .08);
        --pp-settings-success: #1b5e20;
        --pp-settings-success-bg: rgba(27, 94, 32, .08);
        position: fixed;
        right: 20px;
        bottom: 20px;
        z-index: 100001;
        display: flex;
        flex-direction: column;
        width: min(460px, calc(100vw - 24px));
        max-height: min(680px, calc(100vh - 24px));
        box-sizing: border-box;
        border: 1px solid var(--pp-settings-border);
        border-radius: 12px;
        background: var(--pp-settings-bg);
        color: var(--pp-settings-fg);
        box-shadow: 0 12px 36px rgba(0, 0, 0, .24);
        font: 13px/1.45 sans-serif;
      }
      #${PANEL_ID} *, #${PANEL_ID} *::before, #${PANEL_ID} *::after {
        box-sizing: border-box;
      }
      #${PANEL_ID} [hidden] {
        display: none;
      }
      #${PANEL_ID} header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 16px;
        border-bottom: 1px solid var(--pp-settings-border);
        flex-shrink: 0;
      }
      #${PANEL_ID} h2 {
        margin: 0;
        font-size: 16px;
        color: inherit;
      }
      #${PANEL_ID} .pp-settings-body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 12px 16px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      #${PANEL_ID} .pp-settings-group {
        border: 1px solid var(--pp-settings-border);
        border-radius: 8px;
        padding: 10px 12px;
        background: var(--pp-settings-surface);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      #${PANEL_ID} .pp-settings-group h3 {
        margin: 0;
        font-size: 14px;
        color: inherit;
      }
      #${PANEL_ID} .pp-settings-advanced-toggle {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        font-weight: 600;
        background: var(--pp-settings-surface);
      }
      #${PANEL_ID} .pp-settings-advanced-toggle[data-modified="true"] {
        color: var(--pp-settings-action);
        border-color: var(--pp-settings-accent-border);
        background: var(--pp-settings-accent-bg);
      }
      #${PANEL_ID} .pp-settings-advanced-body {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      #${PANEL_ID} .pp-settings-advanced-body[hidden] {
        display: none;
      }
      #${PANEL_ID} .pp-settings-field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 8px;
        border-radius: 6px;
        border-top: 1px solid var(--pp-settings-border);
      }
      #${PANEL_ID} .pp-settings-field:first-of-type {
        border-top: 0;
      }
      #${PANEL_ID} .pp-settings-field[data-modified="true"] {
        background: var(--pp-settings-accent-bg);
        box-shadow: inset 3px 0 0 var(--pp-settings-action);
      }
      #${PANEL_ID} .pp-settings-field[data-modified="true"] .pp-settings-label {
        color: var(--pp-settings-action);
      }
      #${PANEL_ID} .pp-settings-field[data-modified="true"] input[type="text"]:not([aria-invalid="true"]),
      #${PANEL_ID} .pp-settings-field[data-modified="true"] select:not([aria-invalid="true"]) {
        border-color: var(--pp-settings-action);
      }
      #${PANEL_ID} .pp-settings-field[data-modified="true"] input[type="checkbox"] {
        accent-color: var(--pp-settings-action);
      }
      #${PANEL_ID} .pp-settings-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      #${PANEL_ID} .pp-settings-label {
        font-weight: 600;
        flex: 1;
        min-width: 0;
        cursor: pointer;
      }
      #${PANEL_ID} .pp-settings-control {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      #${PANEL_ID} .pp-settings-field[data-control="text"] .pp-settings-row {
        flex-wrap: wrap;
      }
      #${PANEL_ID} .pp-settings-field[data-control="text"] .pp-settings-control {
        width: 100%;
      }
      #${PANEL_ID} input[type="text"],
      #${PANEL_ID} select {
        padding: 4px 8px;
        border: 1px solid var(--pp-settings-border);
        border-radius: 6px;
        background: var(--pp-settings-bg);
        color: var(--pp-settings-fg);
        font: inherit;
      }
      #${PANEL_ID} .pp-settings-field[data-control="number"] input[type="text"] {
        width: 96px;
        text-align: right;
      }
      #${PANEL_ID} .pp-settings-field[data-control="text"] input[type="text"] {
        flex: 1;
        min-width: 0;
      }
      #${PANEL_ID} input[aria-invalid="true"],
      #${PANEL_ID} select[aria-invalid="true"] {
        border-color: var(--pp-settings-danger);
      }
      #${PANEL_ID} .pp-settings-unit {
        color: var(--pp-settings-muted);
        font-size: 12px;
        white-space: nowrap;
      }
      #${PANEL_ID} .pp-settings-desc {
        color: var(--pp-settings-muted);
        font-size: 12px;
      }
      #${PANEL_ID} .pp-settings-error {
        color: var(--pp-settings-danger);
        font-size: 12px;
      }
      #${PANEL_ID} button {
        border: 1px solid var(--pp-settings-border);
        border-radius: 6px;
        padding: 4px 8px;
        background: var(--pp-settings-bg);
        color: var(--pp-settings-fg);
        cursor: pointer;
        font: inherit;
        white-space: nowrap;
      }
      #${PANEL_ID} button:hover {
        border-color: var(--pp-settings-action);
      }
      #${PANEL_ID} button.pp-settings-icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 24px;
        height: 24px;
        padding: 4px;
        color: var(--pp-settings-muted);
      }
      #${PANEL_ID} button.pp-settings-icon-btn[hidden] {
        display: none;
      }
      #${PANEL_ID} button.pp-settings-icon-btn svg {
        display: block;
        width: 14px;
        height: 14px;
      }
      #${PANEL_ID} button.pp-settings-revert-one {
        color: var(--pp-settings-action);
        border-color: var(--pp-settings-accent-border);
      }
      #${PANEL_ID} button.pp-settings-primary {
        border-color: var(--pp-settings-action);
        background: var(--pp-settings-action);
        color: var(--pp-settings-action-fg);
        font-weight: 600;
        padding: 6px 14px;
      }
      #${PANEL_ID} button:focus-visible,
      #${PANEL_ID} input:focus-visible,
      #${PANEL_ID} select:focus-visible {
        outline: 2px solid var(--pp-settings-action);
        outline-offset: 2px;
      }
      #${PANEL_ID} footer {
        border-top: 1px solid var(--pp-settings-border);
        padding: 10px 16px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        flex-shrink: 0;
      }
      #${PANEL_ID} .pp-settings-status {
        padding: 6px 8px;
        border-radius: 6px;
        font-size: 12px;
      }
      #${PANEL_ID} .pp-settings-status[data-state="success"] {
        color: var(--pp-settings-success);
        background: var(--pp-settings-success-bg);
      }
      #${PANEL_ID} .pp-settings-status[data-state="error"] {
        color: var(--pp-settings-danger);
        background: var(--pp-settings-danger-bg);
      }
      #${PANEL_ID} .pp-settings-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
      }
      #${PANEL_ID} .pp-settings-actions .pp-settings-restore-all {
        margin-right: auto;
      }
      @media (prefers-color-scheme: dark) {
        #${PANEL_ID} {
          --pp-settings-bg: #222;
          --pp-settings-fg: #eee;
          --pp-settings-muted: #bbb;
          --pp-settings-border: #444;
          --pp-settings-surface: #2a2a2a;
          --pp-settings-action: #4ea8de;
          --pp-settings-action-fg: #111;
          --pp-settings-accent-bg: rgba(78, 168, 222, .14);
          --pp-settings-accent-border: rgba(78, 168, 222, .5);
          --pp-settings-danger: #ff7b7b;
          --pp-settings-danger-bg: rgba(255, 123, 123, .14);
          --pp-settings-success: #7ee787;
          --pp-settings-success-bg: rgba(126, 231, 135, .14);
        }
      }
    `, SETTINGS_STYLE_ID);
};
let activePanel = null;
let openScheduled = false;
const getFieldDomId = (key) => `pp-setting-${key}`;
const createFieldRow = (descriptor, session, onFieldChange) => {
	const inputId = getFieldDomId(descriptor.key);
	const descId = `${inputId}-desc`;
	const errorId = `${inputId}-err`;
	const row = $("<div>").addClass("pp-settings-field").attr({
		"data-setting-key": descriptor.key,
		"data-control": descriptor.control
	});
	const mainRow = $("<div>").addClass("pp-settings-row");
	const fieldLabel = texts[`settings_field_${descriptor.key}_label`];
	const label = $("<label>").addClass("pp-settings-label").attr("for", inputId).text(fieldLabel);
	const controlWrap = $("<div>").addClass("pp-settings-control");
	let input;
	const initialValue = session.getDraftValue(descriptor.key);
	if (descriptor.control === "boolean") input = $("<input>").attr({
		id: inputId,
		type: "checkbox",
		"aria-describedby": descId
	}).prop("checked", Boolean(initialValue)).on("change", () => {
		session.setInput(descriptor.key, Boolean(input.prop("checked")));
		onFieldChange(descriptor.key);
	});
	else if (descriptor.control === "select") {
		const select = $("<select>").attr({
			id: inputId,
			"aria-describedby": descId
		});
		for (const option of descriptor.options ?? []) $("<option>").val(String(option.value)).text("label" in option ? option.label : texts[option.labelKey]).appendTo(select);
		select.val(String(initialValue)).on("change", () => {
			session.setInput(descriptor.key, String(select.val() ?? ""));
			onFieldChange(descriptor.key);
		});
		input = select;
	} else {
		const isNumber = descriptor.control === "number";
		input = $("<input>").attr({
			id: inputId,
			type: "text",
			inputmode: isNumber ? descriptor.integer ? "numeric" : "decimal" : "text",
			placeholder: descriptor.placeholderKey ? texts[descriptor.placeholderKey] : "",
			"aria-describedby": descId
		}).val(String(initialValue)).on("input", () => {
			session.setInput(descriptor.key, String(input.val() ?? ""));
			onFieldChange(descriptor.key);
		});
	}
	const restoreOneButton = $("<button>").attr({
		type: "button",
		title: texts.settings_restoreDefault,
		"aria-label": formatText(texts.settings_restoreField, fieldLabel)
	}).addClass("pp-settings-icon-btn pp-settings-reset-one").html(restore_default_default).prop("hidden", session.isFieldDefault(descriptor.key)).on("click", () => {
		const wasFocused = document.activeElement === restoreOneButton.get(0);
		const restored = session.restoreField(descriptor.key);
		syncControlValue(descriptor, input, restored);
		onFieldChange(descriptor.key);
		if (wasFocused) input.trigger("focus");
	});
	const revertOneButton = $("<button>").attr({
		type: "button",
		title: texts.settings_revertToPrevious,
		"aria-label": formatText(texts.settings_revertField, fieldLabel)
	}).addClass("pp-settings-icon-btn pp-settings-revert-one").html(undo_default).prop("hidden", !session.isFieldModified(descriptor.key)).on("click", () => {
		const wasFocused = document.activeElement === revertOneButton.get(0);
		const reverted = session.revertField(descriptor.key);
		syncControlValue(descriptor, input, reverted);
		onFieldChange(descriptor.key);
		if (wasFocused) input.trigger("focus");
	});
	controlWrap.append(restoreOneButton, revertOneButton, input);
	const unitEl = descriptor.unitKey ? $("<span>").addClass("pp-settings-unit").text(texts[descriptor.unitKey]).appendTo(controlWrap) : null;
	mainRow.append(label, controlWrap);
	const desc = $("<div>").addClass("pp-settings-desc").attr("id", descId).text(texts[`settings_field_${descriptor.key}_desc`]);
	const errorEl = $("<div>").addClass("pp-settings-error").attr("id", errorId).prop("hidden", true);
	row.append(mainRow, desc, errorEl);
	const refreshText = () => {
		const nextLabel = texts[`settings_field_${descriptor.key}_label`];
		label.text(nextLabel);
		desc.text(texts[`settings_field_${descriptor.key}_desc`]);
		if (unitEl && descriptor.unitKey) unitEl.text(texts[descriptor.unitKey]);
		if (descriptor.placeholderKey) input.attr("placeholder", texts[descriptor.placeholderKey]);
		if (descriptor.control === "select") {
			const options = descriptor.options ?? [];
			input.children("option").each((index, el) => {
				const option = options[index];
				if (option) $(el).text("label" in option ? option.label : texts[option.labelKey]);
			});
		}
		restoreOneButton.attr({
			title: texts.settings_restoreDefault,
			"aria-label": formatText(texts.settings_restoreField, nextLabel)
		});
		revertOneButton.attr({
			title: texts.settings_revertToPrevious,
			"aria-label": formatText(texts.settings_revertField, nextLabel)
		});
	};
	return {
		row,
		input,
		restoreButton: restoreOneButton,
		revertButton: revertOneButton,
		errorEl,
		descId,
		errorId,
		refreshText
	};
};
const syncControlValue = (descriptor, input, value) => {
	if (descriptor.control === "boolean") input.prop("checked", Boolean(value));
	else input.val(String(value));
};
let fieldControls = /* @__PURE__ */ new Map();
const DOWNLOAD_TIMING_KEYS = [
	"downloadProgressPersistMs",
	"downloadHeartbeatMs",
	"downloadOwnerTimeoutMs"
];
const clearFieldError = (key) => {
	const control = fieldControls.get(key);
	if (!control) return;
	control.input.removeAttr("aria-invalid").attr("aria-describedby", control.descId);
	control.errorEl.prop("hidden", true).text("");
};
const showFieldError = (key, message) => {
	const control = fieldControls.get(key);
	if (!control) return;
	control.input.attr("aria-invalid", "true").attr("aria-describedby", `${control.descId} ${control.errorId}`);
	control.errorEl.text(message).prop("hidden", false);
};
/** 打开右下角单实例配置面板；若已打开则聚焦并保留当前草稿 */
const openSettingsPanel = () => {
	if (activePanel) {
		activePanel.focus();
		return;
	}
	if (!document.body) {
		if (!openScheduled) {
			openScheduled = true;
			onDomReady(() => {
				openScheduled = false;
				openSettingsPanel();
			});
		}
		return;
	}
	injectSettingsPanelStyles();
	const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	const session = createSettingsDraftSession();
	fieldControls = /* @__PURE__ */ new Map();
	const panel = $("<div>").attr({
		id: PANEL_ID,
		role: "dialog",
		"aria-modal": "false",
		"aria-labelledby": HEADING_ID
	});
	const closeButton = $("<button>").attr({
		type: "button",
		"aria-label": texts.close
	}).text(texts.close);
	const heading = $("<h2>").attr("id", HEADING_ID).text(texts.settings_title);
	$("<header>").append(heading, closeButton).appendTo(panel);
	const body = $("<div>").addClass("pp-settings-body").appendTo(panel);
	const statusBanner = $("<div>").addClass("pp-settings-status").attr({
		role: "status",
		"aria-live": "polite"
	}).prop("hidden", true);
	const clearStatus = () => {
		statusBanner.prop("hidden", true).removeAttr("data-state").text("");
	};
	const clearAllErrors = () => {
		for (const key of fieldControls.keys()) clearFieldError(key);
		clearStatus();
	};
	const syncFieldVisualState = (key) => {
		const control = fieldControls.get(key);
		if (!control) return;
		const modified = session.isFieldModified(key);
		if (modified) control.row.attr("data-modified", "true");
		else control.row.removeAttr("data-modified");
		control.restoreButton.prop("hidden", session.isFieldDefault(key));
		control.revertButton.prop("hidden", !modified);
	};
	let advancedToggle = null;
	const syncAdvancedModifiedState = () => {
		if (!advancedToggle) return;
		if (SETTING_FIELDS.some((field) => field.section === "advanced" && session.isFieldModified(field.key))) advancedToggle.attr("data-modified", "true");
		else advancedToggle.removeAttr("data-modified");
	};
	const syncAllVisualStates = () => {
		for (const key of fieldControls.keys()) syncFieldVisualState(key);
		syncAdvancedModifiedState();
	};
	const groupHeadings = /* @__PURE__ */ new Map();
	const renderGroupSection = (group) => {
		const fields = SETTING_FIELDS.filter((field) => field.group === group.id);
		if (fields.length === 0) return null;
		const section = $("<section>").addClass("pp-settings-group").attr("data-setting-group", group.id);
		const groupHeading = $("<h3>").text(texts[`settings_group_${group.id}`]).appendTo(section);
		groupHeadings.set(group.id, groupHeading);
		for (const descriptor of fields) {
			const created = createFieldRow(descriptor, session, (key) => {
				clearFieldError(key);
				if (DOWNLOAD_TIMING_KEYS.includes(key)) for (const siblingKey of DOWNLOAD_TIMING_KEYS) clearFieldError(siblingKey);
				clearStatus();
				syncFieldVisualState(key);
				syncAdvancedModifiedState();
			});
			fieldControls.set(descriptor.key, {
				descriptor,
				row: created.row,
				input: created.input,
				restoreButton: created.restoreButton,
				revertButton: created.revertButton,
				errorEl: created.errorEl,
				descId: created.descId,
				errorId: created.errorId,
				refreshText: created.refreshText
			});
			section.append(created.row);
		}
		return section;
	};
	for (const group of SETTING_GROUPS) {
		if (group.section !== "common") continue;
		const section = renderGroupSection(group);
		if (section) body.append(section);
	}
	const advancedGroups = SETTING_GROUPS.filter((group) => group.section === "advanced");
	const advancedBodyId = "pp-settings-advanced-body";
	const advancedBody = $("<div>").attr({ id: advancedBodyId }).addClass("pp-settings-advanced-body").prop("hidden", true);
	for (const group of advancedGroups) {
		const section = renderGroupSection(group);
		if (section) advancedBody.append(section);
	}
	let advancedExpanded = false;
	const advancedLabel = $("<span>").text(texts.settings_advancedToggle);
	const advancedArrow = $("<span>").attr("aria-hidden", "true").text("▸");
	advancedToggle = $("<button>").attr({
		type: "button",
		"aria-expanded": "false",
		"aria-controls": advancedBodyId
	}).addClass("pp-settings-advanced-toggle").append(advancedLabel, advancedArrow);
	const setAdvancedExpanded = (expanded) => {
		advancedExpanded = expanded;
		advancedToggle.attr("aria-expanded", String(expanded));
		advancedArrow.text(expanded ? "▾" : "▸");
		advancedBody.prop("hidden", !expanded);
	};
	advancedToggle.on("click", () => setAdvancedExpanded(!advancedExpanded));
	body.append(advancedToggle, advancedBody);
	const restoreAllButton = $("<button>").attr("type", "button").addClass("pp-settings-restore-all").text(texts.settings_restoreAll).on("click", () => {
		const nextDraft = session.restoreAll();
		for (const [key, control] of fieldControls) syncControlValue(control.descriptor, control.input, nextDraft[key]);
		syncAllVisualStates();
		clearAllErrors();
	});
	const refreshPanelTexts = () => {
		heading.text(texts.settings_title);
		closeButton.attr("aria-label", texts.close).text(texts.close);
		for (const [groupId, groupHeading] of groupHeadings) groupHeading.text(texts[`settings_group_${groupId}`]);
		for (const control of fieldControls.values()) control.refreshText();
		advancedLabel.text(texts.settings_advancedToggle);
		restoreAllButton.text(texts.settings_restoreAll);
		saveButton.text(texts.settings_save);
	};
	const saveButton = $("<button>").attr("type", "button").addClass("pp-settings-primary").text(texts.settings_save).on("click", () => {
		clearAllErrors();
		const result = session.save();
		if (result.ok) {
			refreshPanelTexts();
			for (const [key, control] of fieldControls) syncControlValue(control.descriptor, control.input, session.getDraftValue(key));
			syncAllVisualStates();
			statusBanner.attr("data-state", "success").text(texts.settings_saveSuccess).prop("hidden", false);
			return;
		}
		const firstError = result.errors[0];
		for (const error of result.errors) if (error.key) showFieldError(error.key, error.message);
		if (!advancedExpanded && result.errors.some((err) => err.key && fieldControls.get(err.key)?.descriptor.section === "advanced")) setAdvancedExpanded(true);
		if (firstError?.key) {
			const control = fieldControls.get(firstError.key);
			const label = texts[`settings_field_${firstError.key}_label`];
			statusBanner.attr("data-state", "error").text(formatText(texts.settings_validationFailed, label, firstError.message)).prop("hidden", false);
			const inputEl = control?.input.get(0);
			inputEl?.scrollIntoView({ block: "nearest" });
			inputEl?.focus();
		} else statusBanner.attr("data-state", "error").text(formatText(texts.settings_saveFailed, firstError?.message ?? texts.settings_saveStorageError)).prop("hidden", false);
	});
	$("<footer>").append(statusBanner, $("<div>").addClass("pp-settings-actions").append(restoreAllButton, saveButton)).appendTo(panel);
	const unsubscribe = subscribeSettings((nextSettings, prevSettings, source) => {
		if (source !== "remote") return;
		if (nextSettings.language !== prevSettings.language) refreshPanelTexts();
		const updatedKeys = session.applyRemoteUpdate(nextSettings);
		for (const key of updatedKeys) {
			const control = fieldControls.get(key);
			if (control) {
				clearFieldError(key);
				syncControlValue(control.descriptor, control.input, session.getDraftValue(key));
			}
		}
		syncAllVisualStates();
	});
	const closePanel = (restoreFocus = false) => {
		unsubscribe();
		panel.remove();
		fieldControls = /* @__PURE__ */ new Map();
		activePanel = null;
		if (restoreFocus && previousFocus && previousFocus !== document.body && document.contains(previousFocus)) previousFocus.focus({ preventScroll: true });
		else if (restoreFocus && document.activeElement instanceof HTMLElement) document.activeElement.blur();
	};
	const requestClose = (restoreFocus = false) => {
		if (session.hasModifiedFields() && !confirm(texts.settings_confirmDiscard)) return;
		closePanel(restoreFocus);
	};
	closeButton.on("click", () => requestClose(true));
	panel.on("keydown", (event) => {
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			requestClose(true);
		}
	});
	panel.appendTo("body");
	activePanel = {
		focus: () => {
			closeButton.trigger("focus");
		},
		close: closePanel
	};
	activePanel.focus();
};

// src/icons/play.svg
var play_default = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg viewBox=\"0 0 24 24\"\n     style=\"width: 48px; height: 48px; stroke: none; line-height: 0; font-size: 0px; vertical-align: middle;\">\n    <circle cx=\"12\"\n            cy=\"12\"\n            r=\"10\"\n            style=\"fill: rgba(0, 0, 0, 0.32);\" />\n    <path d=\"M9,8.74841664 L9,15.2515834 C9,15.8038681 9.44771525,16.2515834 10,16.2515834&#xA;C10.1782928,16.2515834 10.3533435,16.2039156 10.5070201,16.1135176 L16.0347118,12.8619342&#xA;C16.510745,12.5819147 16.6696454,11.969013 16.3896259,11.4929799&#xA;C16.3034179,11.3464262 16.1812655,11.2242738 16.0347118,11.1380658 L10.5070201,7.88648243&#xA;C10.030987,7.60646294 9.41808527,7.76536339 9.13806578,8.24139652&#xA;C9.04766776,8.39507316 9,8.57012386 9,8.74841664 Z\"\n          style=\"fill: rgb(245, 245, 245);\" />\n</svg>";

// src/icons/heart.svg
var heart_default = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg viewBox=\"0 0 32 32\"\n     width=\"32\"\n     height=\"32\">\n    <path d=\"&#xA;M21,5.5 C24.8659932,5.5 28,8.63400675 28,12.5 C28,18.2694439 24.2975093,23.1517313 17.2206059,27.1100183&#xA;C16.4622493,27.5342993 15.5379984,27.5343235 14.779626,27.110148 C7.70250208,23.1517462 4,18.2694529 4,12.5&#xA;C4,8.63400691 7.13400681,5.5 11,5.5 C12.829814,5.5 14.6210123,6.4144028 16,7.8282366&#xA;C17.3789877,6.4144028 19.170186,5.5 21,5.5 Z\" />\n    <path d=\"M16,11.3317089 C15.0857201,9.28334665 13.0491506,7.5 11,7.5&#xA;C8.23857625,7.5 6,9.73857647 6,12.5 C6,17.4386065 9.2519779,21.7268174 15.7559337,25.3646328&#xA;C15.9076021,25.4494645 16.092439,25.4494644 16.2441073,25.3646326 C22.7480325,21.7268037 26,17.4385986 26,12.5&#xA;C26,9.73857625 23.7614237,7.5 21,7.5 C18.9508494,7.5 16.9142799,9.28334665 16,11.3317089 Z\"\n          style=\"fill: #fafafa;\" />\n</svg>";

// src/icons/heart-filled.svg
var heart_filled_default = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg viewBox=\"0 0 32 32\"\n     width=\"32\"\n     height=\"32\">\n    <path d=\"&#xA;M21,5.5 C24.8659932,5.5 28,8.63400675 28,12.5 C28,18.2694439 24.2975093,23.1517313 17.2206059,27.1100183&#xA;C16.4622493,27.5342993 15.5379984,27.5343235 14.779626,27.110148 C7.70250208,23.1517462 4,18.2694529 4,12.5&#xA;C4,8.63400691 7.13400681,5.5 11,5.5 C12.829814,5.5 14.6210123,6.4144028 16,7.8282366&#xA;C17.3789877,6.4144028 19.170186,5.5 21,5.5 Z\" />\n    <path d=\"M16,11.3317089 C15.0857201,9.28334665 13.0491506,7.5 11,7.5&#xA;C8.23857625,7.5 6,9.73857647 6,12.5 C6,17.4386065 9.2519779,21.7268174 15.7559337,25.3646328&#xA;C15.9076021,25.4494645 16.092439,25.4494644 16.2441073,25.3646326 C22.7480325,21.7268037 26,17.4385986 26,12.5&#xA;C26,9.73857625 23.7614237,7.5 21,7.5 C18.9508494,7.5 16.9142799,9.28334665 16,11.3317089 Z\"\n          style=\"fill: #dc2626;\" />\n</svg>";

// src/services/bookmark.ts
const postBookmark = async (action, data) => {
	const rawPageData = document.getElementById("__NEXT_DATA__")?.textContent;
	const props = (rawPageData ? JSON.parse(rawPageData) : void 0)?.props?.pageProps;
	if (!props?.isLoggedIn || !props.serverSerializedPreloadedState) throw new Error(texts.sort_bookmarkSignIn);
	const token = JSON.parse(props.serverSerializedPreloadedState).api?.token;
	if (!token) throw new Error(texts.sort_bookmarkSignIn);
	const response = await request({
		url: `/ajax/illusts/bookmarks/${action}`,
		method: "POST",
		headers: {
			"Content-Type": typeof data === "string" ? "application/json" : "application/x-www-form-urlencoded;charset=UTF-8",
			"x-csrf-token": token,
			...props.gaUserData?.userId ? { "x-user-id": String(props.gaUserData.userId) } : {}
		},
		data: data.toString()
	});
	const result = response.response;
	if (response.status !== 200 || !result || result.error) throw new Error(result?.message || `HTTP ${response.status}`);
	return result.body;
};
const addBookmark = async (illustId) => {
	const result = await postBookmark("add", JSON.stringify({
		illust_id: illustId,
		restrict: 0,
		comment: "",
		tags: []
	}));
	if (!result?.last_bookmark_id) throw new Error(texts.sort_bookmarkUnconfirmed);
	return String(result.last_bookmark_id);
};
const deleteBookmark = async (bookmarkId) => {
	await postBookmark("delete", new URLSearchParams({ bookmark_id: bookmarkId }));
};

// src/features/sort-notice.ts
const SORT_ERROR_PANEL_ID = "pp-sort-error";
const SORT_RATE_LIMIT_PANEL_ID = "pp-sort-rate-limit";
const showSortNotice = (id, title, message, actions) => {
	injectStyle(`
      .pp-sort-notice {
        position: fixed; right: 20px; bottom: 20px; z-index: 100002;
        width: min(400px, calc(100vw - 40px)); max-height: calc(100vh - 40px);
        box-sizing: border-box; padding: 14px 16px; overflow: auto;
        overflow-wrap: anywhere; font: 14px/1.5 sans-serif;
        color-scheme: light dark; background: Canvas; color: CanvasText;
        border: 1px solid GrayText; border-radius: 12px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, .24);
      }
      #${SORT_RATE_LIMIT_PANEL_ID} { z-index: 100003; }
      .pp-sort-notice p { margin: 6px 0 12px; }
      .pp-sort-notice footer {
        display: flex; align-items: center; flex-wrap: wrap;
        justify-content: space-between; gap: 8px;
      }
      .pp-sort-notice a { color: LinkText; text-decoration: underline; }
      .pp-sort-notice button {
        padding: 4px 8px; border: 1px solid GrayText; border-radius: 6px;
        background: Canvas; color: inherit; font: inherit; cursor: pointer;
      }
      .pp-sort-notice :is(a, button):focus-visible {
        outline: 2px solid Highlight; outline-offset: 2px;
      }
    `, "pp-sort-notice-style");
	$(`#${id}`).remove();
	const alert = $("<div>").attr("role", "alert");
	const panel = $("<aside>").attr("id", id).addClass("pp-sort-notice").append(alert, $("<footer>").append(actions)).appendTo("body");
	alert.append($("<strong>").text(title), $("<p>").text(message));
	return panel;
};
const showSortError = (error, title = texts.sort_failed, returnFocus = document.getElementById(SORT_BUTTON_ID)) => {
	const message = error instanceof Error ? error.message : String(error);
	const close = () => {
		const hadFocus = panel.get(0)?.contains(document.activeElement);
		panel.remove();
		if (hadFocus) returnFocus?.focus();
	};
	const issueLink = $("<a>").attr({
		href: "https://github.com/LolipopJ/PixivPreviewerL/issues",
		target: "_blank",
		rel: "noopener noreferrer"
	}).text(texts.sort_reportIssue);
	const closeButton = $("<button>").attr("type", "button").text(texts.close).on("click", close);
	const panel = showSortNotice(SORT_ERROR_PANEL_ID, title, message, issueLink.add(closeButton));
	panel.on("keydown", (event) => {
		if (event.key !== "Escape") return;
		event.preventDefault();
		event.stopPropagation();
		close();
	});
};
const showSortRateLimit = (abort) => {
	const button = $("<button>").attr("type", "button").text(texts.sort_abort).on("click", () => {
		const hadFocus = button.is(":focus");
		abort();
		panel.remove();
		if (hadFocus) document.getElementById(SORT_BUTTON_ID)?.focus();
	});
	const panel = showSortNotice(SORT_RATE_LIMIT_PANEL_ID, texts.sort_rateLimited, texts.sort_rateLimitHelp, button);
	return {
		setRetryTimes: (retryTimes) => panel.find("p").text(`${texts.sort_rateLimitHelp} ${formatText(texts.sort_rateLimitRetry, retryTimes)}`),
		remove: () => panel.remove()
	};
};

// src/features/sort-bookmark.ts
const createSortBookmarkButton = (illustId, initialBookmarkId, onToggle) => {
	injectStyle(`
      .pp-sort-bookmark {
        position: absolute; right: 4px; bottom: 4px;
        display: grid; place-items: end center; width: 36px; height: 36px;
        padding: 0; border: 0; border-radius: 50%;
        background: transparent; cursor: pointer;
      }
      .pp-sort-bookmark:disabled { cursor: wait; opacity: .65; }
      .pp-sort-bookmark:focus-visible { outline: 2px solid #0096fa; }
      .pp-sort-bookmark svg {
        display: block; width: 32px; height: 32px;
        /* 补偿 SVG 底部留白，使爱心图案的底边与收藏数对齐。 */
        transform: translateY(4.6px);
      }
    `, "pp-sort-bookmark-style");
	let bookmarkId = initialBookmarkId;
	const button = $("<button>").attr({
		type: "button",
		"aria-label": texts.sort_bookmark
	}).addClass("pp-sort-bookmark");
	const render = () => {
		button.attr({
			"aria-pressed": String(Boolean(bookmarkId)),
			title: bookmarkId ? texts.sort_removeBookmark : texts.sort_bookmark
		}).html(bookmarkId ? heart_filled_default : heart_default).find("svg").attr("aria-hidden", "true");
	};
	render();
	button.on("click", async (event) => {
		event.stopPropagation();
		if (button.prop("disabled")) return;
		button.prop("disabled", true).attr("aria-busy", "true");
		try {
			if (bookmarkId) {
				await deleteBookmark(bookmarkId);
				bookmarkId = void 0;
			} else bookmarkId = await addBookmark(illustId);
			render();
			onToggle(Boolean(bookmarkId));
			deleteCachedIllustrationDetails([illustId]);
		} catch (error) {
			iLog.e("Failed to change bookmark for illustration:", illustId, error);
			const element = button.get(0);
			if (element?.isConnected) showSortError(error, texts.sort_bookmarkFailed, element);
		} finally {
			button.prop("disabled", false).removeAttr("aria-busy");
		}
	});
	return button;
};

// src/features/sort.ts
const BOOKMARK_USER_PAGE_ILLUSTRATION_LIST_SELECTOR = "ul.sc-e967f3f1-1.cEOodl";
const USER_TYPE_ARTWORKS_PER_PAGE = 48;
const ARTWORK_LINK_SELECTOR = "a[href*=\"/artworks/\"]";
const NEXT_SORT_PAGE_STORAGE_KEY = "PIXIV_PREVIEWER_L_NEXT_SORT_PAGE";
const getSortPathname = (url) => url.pathname.replace(/^\/en(?=\/)/, "");
const getSortPageKey = (url) => {
	const params = new URLSearchParams(url.search);
	params.sort();
	return `${getSortPathname(url)}?${params}`;
};
const takeNextSortPage = () => {
	try {
		const pageKey = sessionStorage.getItem(NEXT_SORT_PAGE_STORAGE_KEY);
		if (pageKey !== null) sessionStorage.removeItem(NEXT_SORT_PAGE_STORAGE_KEY);
		return pageKey;
	} catch (error) {
		iLog.w("Failed to read pending artwork sort page:", error);
		return null;
	}
};
const parseExcludedTags = (raw) => raw.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean);
let isInitialized = false;
const loadIllustSort = (setButtonsVisible) => {
	if (isInitialized) return;
	class IllustSorter {
		type;
		illustrations = [];
		nextSortPage;
		listElement = $();
		progressElement = $();
		progressText = $();
		/** 按钮由本脚本创建，构造时可能尚未挂载，因此每次使用前再查询 */
		get sortButtonElement() {
			return $(`#${SORT_BUTTON_ID}`);
		}
		reset(type) {
			this.type = type;
			this.illustrations = [];
			this.nextSortPage = void 0;
			this.listElement = getIllustrationsListDom(type);
			this.progressElement.remove();
			this.progressElement = $(document.createElement("div")).attr({ id: "pp-sort-progress" }).css({
				width: "100%",
				display: "flex",
				"flex-direction": "column",
				"align-items": "center",
				"justify-content": "center",
				gap: "6px"
			}).append($(new Image(96, 96)).attr({
				id: "sort-progress__loading",
				src: g_loadingImage
			}).css({ "border-radius": "50%" })).prependTo(this.listElement).hide();
			this.progressText = $(document.createElement("div")).attr({ id: "pp-sort-progress__text" }).css({
				"text-align": "center",
				"font-size": "16px",
				"font-weight": "bold",
				color: "initial"
			}).appendTo(this.progressElement);
		}
		async sort({ type, api, searchParams, settings, isCurrentPage, retryControls }) {
			iLog.i("Start to sort illustrations.");
			const { pageCount, favFilter, orderType, hideFavorite, hideByTag, hideByTagList, aiFilter, aiAssistedFilter } = settings;
			const excludedTags = hideByTag ? parseExcludedTags(hideByTagList) : [];
			try {
				this.sortButtonElement.attr({
					title: texts.label_sorting,
					"aria-label": texts.label_sorting,
					"aria-busy": "true"
				});
				const illustrationsById = /* @__PURE__ */ new Map();
				const startPage = Number(searchParams.get("p") ?? 1);
				let nextPage = startPage;
				let lastPage;
				for (let page = startPage; page < startPage + pageCount && page <= (lastPage ?? 1e400); page += 1) {
					searchParams.set("p", String(page));
					if ([
						7,
						8,
						9
					].includes(type)) {
						searchParams.set("is_first_page", page > 1 ? "0" : "1");
						searchParams.delete("ids[]");
						const userId = searchParams.get("user_id") || "";
						const userIllustrations = await getUserIllustrationsWithCache(userId, {
							...retryControls,
							onRequesting: () => this.setProgress(texts.sort_getUserWorks)
						});
						if (!isCurrentPage()) return;
						const ids = type === 7 ? userIllustrations.artworks : type === 8 ? userIllustrations.illusts : userIllustrations.manga;
						lastPage = Math.ceil(ids.length / USER_TYPE_ARTWORKS_PER_PAGE);
						if (page > lastPage) throw new Error(formatText(texts.sort_emptyWorksPage, page));
						const fromIndex = (page - 1) * USER_TYPE_ARTWORKS_PER_PAGE;
						ids.slice(fromIndex, page * USER_TYPE_ARTWORKS_PER_PAGE).forEach((id) => searchParams.append("ids[]", id));
					} else if ([10].includes(type)) searchParams.set("offset", String((page - 1) * USER_TYPE_ARTWORKS_PER_PAGE));
					this.setProgress(formatText(texts.sort_getWorks, page));
					const requestUrl = `${api}?${searchParams}`;
					const getIllustRes = await requestWithRetry({
						...retryControls,
						url: requestUrl,
						onRetry: (response, retryTimes) => {
							iLog.w(`Get illustration list through \`${requestUrl}\` failed:`, response, `${retryTimes} times retrying...`);
							this.setProgress(formatText(texts.sort_retryWorks, page, retryTimes));
						}
					});
					if (!isCurrentPage()) return;
					const artworkPage = getArtworkPageFromResponse(type, getIllustRes.response);
					if (artworkPage.illustrations.length === 0) {
						const expectedLastPage = lastPage ?? artworkPage.lastPage;
						if (page === startPage || expectedLastPage !== void 0 && page <= expectedLastPage) throw new Error(formatText(texts.sort_emptyWorksPage, page));
						break;
					}
					lastPage = artworkPage.lastPage ?? lastPage;
					for (const illustration of artworkPage.illustrations) illustrationsById.set(illustration.id, illustration);
					nextPage = page + 1;
				}
				const illustrations = Array.from(illustrationsById.values());
				const getDetailedIllustrationPromises = [];
				for (let i = 0; i < illustrations.length; i += 1) {
					const illustration = illustrations[i];
					const illustrationId = illustration.id;
					const illustrationAuthorId = illustration.userId;
					if (String(illustrationAuthorId) === "0") continue;
					getDetailedIllustrationPromises.push(async () => {
						retryControls.signal.throwIfAborted();
						this.setProgress(formatText(texts.sort_getDetails, i + 1, illustrations.length));
						const illustrationDetails = await getIllustrationDetailsWithCache(illustrationId, { retry: retryControls });
						return {
							...illustration,
							bookmarkUserTotal: illustrationDetails?.bookmarkUserTotal ?? -1
						};
					});
				}
				const detailedIllustrations = await execLimitConcurrentPromises(getDetailedIllustrationPromises);
				if (!isCurrentPage()) return;
				iLog.d("Queried detailed illustrations:", detailedIllustrations);
				this.setProgress(texts.sort_filtering);
				const filteredIllustrations = detailedIllustrations.filter((illustration) => {
					if (hideFavorite && illustration.bookmarkData) return false;
					if (aiFilter && checkIsAiGenerated(illustration.aiType)) return false;
					if (aiAssistedFilter && checkIsAiAssisted(illustration.tags)) return false;
					if (excludedTags.length > 0 && illustration.tags.some((tag) => excludedTags.includes(tag.toLowerCase()))) return false;
					return illustration.bookmarkUserTotal >= favFilter;
				});
				this.setProgress(texts.sort_sorting);
				const sortedIllustrations = orderType === 0 ? filteredIllustrations.sort((a, b) => b.bookmarkUserTotal - a.bookmarkUserTotal) : filteredIllustrations;
				iLog.d("Filtered and sorted illustrations:", sortedIllustrations);
				if (!this.listElement.get(0)?.isConnected) throw new Error(texts.sort_listMissing);
				this.illustrations = sortedIllustrations;
				this.showIllustrations();
				this.nextSortPage = nextPage;
				iLog.i("Sort illustrations successfully.");
			} finally {
				this.hideProgress();
				this.sortButtonElement.attr({
					title: texts.label_sort,
					"aria-label": texts.label_sort,
					"aria-busy": "false"
				});
			}
		}
		setProgress(text) {
			this.progressText.text(text);
			this.progressElement.show();
		}
		hideProgress() {
			this.progressText.text("");
			this.progressElement.hide();
		}
		showIllustrations() {
			const fragment = document.createDocumentFragment();
			for (const { aiType, alt, bookmarkData, bookmarkUserTotal, id, illustType, pageCount, profileImageUrl, tags, title, url, userId, userName } of this.illustrations) {
				const isR18 = checkIsR18(tags);
				const isR18G = checkIsR18G(tags);
				const isUgoira = checkIsUgoira(illustType);
				const isAi = checkIsAiGenerated(aiType);
				const isAiAssisted = checkIsAiAssisted(tags);
				const listItem = document.createElement("li");
				listItem.className = "col-span-2";
				const container = document.createElement("div");
				container.style = "width: 184px;";
				const illustrationAnchor = document.createElement("a");
				illustrationAnchor.setAttribute("data-gtm-value", id);
				illustrationAnchor.setAttribute("data-gtm-user-id", userId);
				illustrationAnchor.href = `/artworks/${id}`;
				const illustrationTitle = illustrationAnchor.cloneNode();
				const linkBlank = getSettings().linkBlank;
				markSortedArtworkLink(illustrationAnchor, linkBlank);
				markSortedArtworkLink(illustrationTitle, linkBlank);
				illustrationAnchor.style = "display: block; position: relative; width: 184px;";
				const illustrationImageWrapper = document.createElement("div");
				illustrationImageWrapper.style = "position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;";
				const illustrationImage = document.createElement("img");
				illustrationImage.src = url;
				illustrationImage.alt = alt;
				illustrationImage.style = "object-fit: cover; object-position: center center; width: 100%; height: 100%; border-radius: 4px; background-color: rgb(31, 31, 31);";
				const ugoriaSvg = document.createElement("div");
				ugoriaSvg.style = "position: absolute;";
				ugoriaSvg.innerHTML = play_default;
				const illustrationMeta = document.createElement("div");
				illustrationMeta.style = "position: absolute; top: 0px; left: 0px; right: 0px; display: flex; align-items: flex-start; padding: 4px 4px 0; pointer-events: none; font-size: 10px;";
				illustrationMeta.innerHTML = `
          ${isR18G ? "<div style=\"padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(255, 64, 96); font-weight: bold; line-height: 16px; user-select: none;\">R-18G</div>" : isR18 ? "<div style=\"padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(255, 64, 96); font-weight: bold; line-height: 16px; user-select: none;\">R-18</div>" : ""}
          ${isAi ? `<div style="padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(162, 28, 175); font-weight: bold; line-height: 16px; user-select: none;">${texts.artwork_aiGenerated}</div>` : isAiAssisted ? `<div style="padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(109, 40, 217); font-weight: bold; line-height: 16px; user-select: none;">${texts.artwork_aiAssisted}</div>` : ""}
          ${pageCount > 1 ? `
                <div style="margin-left: auto;">
                  <div style="display: flex; justify-content: center; align-items: center; height: 20px; min-width: 20px; color: rgb(245, 245, 245); font-weight: bold; padding: 0px 6px; background: rgba(0, 0, 0, 0.32); border-radius: 10px; line-height: 10px;">
                    ${page_default}
                    <span>${pageCount}</span>
                  </div>
                </div>` : ""}
        `;
				const bookmarkCount = document.createElement("span");
				bookmarkCount.style = `position: absolute; bottom: 4px; left: 4px; padding: 0 4px; border-radius: 4px; color: rgb(245, 245, 245); background: ${bookmarkUserTotal > 5e4 ? "rgb(159, 18, 57)" : bookmarkUserTotal > 1e4 ? "rgb(220, 38, 38)" : bookmarkUserTotal > 5e3 ? "rgb(29, 78, 216)" : bookmarkUserTotal > 1e3 ? "rgb(21, 128, 61)" : "rgb(71, 85, 105)"}; font-size: 12px; font-weight: bold; line-height: 16px; pointer-events: none; user-select: none;`;
				let visibleBookmarkCount = bookmarkUserTotal;
				bookmarkCount.textContent = `❤ ${visibleBookmarkCount}`;
				const bookmarkButton = createSortBookmarkButton(id, bookmarkData?.id, (bookmarked) => {
					visibleBookmarkCount = Math.max(0, visibleBookmarkCount + (bookmarked ? 1 : -1));
					bookmarkCount.textContent = `❤ ${visibleBookmarkCount}`;
				});
				illustrationTitle.textContent = title;
				illustrationTitle.style = "display: block; margin-top: 4px; max-width: 100%; overflow: hidden; text-decoration: none; text-overflow: ellipsis; white-space: nowrap; line-height: 22px; font-size: 14px; font-weight: bold; color: rgb(245, 245, 245); transition: color 0.2s;";
				const illustrationAuthor = document.createElement("a");
				illustrationAuthor.setAttribute("data-gtm-value", userId);
				illustrationAuthor.href = `/users/${userId}`;
				illustrationAuthor.target = "_blank";
				illustrationAuthor.rel = "external";
				illustrationAuthor.style = "display: flex; align-items: center; margin-top: 4px;";
				illustrationAuthor.innerHTML = `
          <img src="${profileImageUrl}" alt="${userName}" style="object-fit: cover; object-position: center top; width: 24px; height: 24px; border-radius: 50%; margin-right: 4px;">
          <span style="min-width: 0px; line-height: 22px; font-size: 14px; color: rgb(214, 214, 214); text-decoration: none; text-overflow: ellipsis; white-space: nowrap; overflow: hidden;">${userName}</span>
        `;
				illustrationImageWrapper.appendChild(illustrationImage);
				if (isUgoira) illustrationImageWrapper.appendChild(ugoriaSvg);
				illustrationAnchor.appendChild(illustrationImageWrapper);
				illustrationAnchor.appendChild(illustrationMeta);
				illustrationAnchor.appendChild(bookmarkCount);
				const thumbnail = document.createElement("div");
				thumbnail.style.position = "relative";
				thumbnail.append(illustrationAnchor, bookmarkButton[0]);
				container.append(thumbnail, illustrationTitle, illustrationAuthor);
				listItem.appendChild(container);
				fragment.appendChild(listItem);
			}
			if ([
				5,
				6,
				7,
				8,
				9,
				10
			].includes(this.type)) this.listElement.css({ gap: "24px" });
			this.listElement.children().remove();
			this.listElement.append(fragment);
		}
	}
	const illustSorter = new IllustSorter();
	let currentPage;
	let activeSort;
	let cancelAutoSort;
	const diagnoseSortPage = debounce((url, type) => {
		if (url.href !== location.href) return;
		try {
			getIllustrationsListDom(type);
		} catch (error) {
			iLog.w("Artwork sorting page check failed:", url.href, IllustSortType[type], error);
		}
	}, () => {
		const { domProbeIntervalMs, domProbeMaxAttempts } = getSettings();
		return domProbeIntervalMs * (domProbeMaxAttempts - 1);
	});
	const refreshSortPage = () => {
		const url = new URL(location.href);
		if (url.href === currentPage?.href) return;
		currentPage = url;
		cancelAutoSort?.();
		cancelAutoSort = void 0;
		activeSort?.abort();
		illustSorter.nextSortPage = void 0;
		illustSorter.progressElement.remove();
		$(`#${SORT_ERROR_PANEL_ID}, #${SORT_RATE_LIMIT_PANEL_ID}`).remove();
		const options = getSortOptionsFromUrl(url);
		setButtonsVisible(Boolean(options));
		diagnoseSortPage.cancel();
		const pendingNextPage = takeNextSortPage();
		if (!options) return;
		if (pendingNextPage !== getSortPageKey(url)) {
			diagnoseSortPage(url, options.type);
			return;
		}
		const isDestination = () => currentPage === url && location.href === url.href;
		cancelAutoSort = waitFor(() => {
			if (activeSort) return false;
			const list = findIllustrationsListDom(options.type);
			return list.length === 1 && list.find(ARTWORK_LINK_SELECTOR).length > 0;
		}, () => {
			if (isDestination()) sortCurrentPage();
		}, { onGiveUp: () => {
			cancelAutoSort = void 0;
			if (!isDestination()) return;
			const error = new Error(texts.sort_nextPageNotReady);
			iLog.e("Next artwork page did not render:", url.href, error);
			showSortError(error);
		} });
	};
	const sortCurrentPage = async () => {
		cancelAutoSort?.();
		cancelAutoSort = void 0;
		if (activeSort) {
			iLog.w("Current is in sorting progress.");
			return;
		}
		const url = new URL(location.href);
		const page = currentPage;
		const isCurrentPage = () => page === currentPage && url.href === location.href;
		const controller = new AbortController();
		let rateLimitPanel;
		let highestRetry = 0;
		const logRateLimit = debounce(() => {
			iLog.w("Pixiv rate-limited artwork sorting (HTTP 429):", url.href);
		}, 250);
		const onRateLimit = (retryTimes) => {
			logRateLimit();
			rateLimitPanel ??= showSortRateLimit(() => controller.abort());
			if (retryTimes <= highestRetry) return;
			highestRetry = retryTimes;
			rateLimitPanel.setRetryTimes(highestRetry);
		};
		activeSort = controller;
		try {
			const options = getSortOptionsFromUrl(url);
			if (!options) return;
			const { type, api, searchParams } = options;
			url.searchParams.forEach((value, key) => {
				searchParams.set(key, value);
			});
			$(`#${SORT_ERROR_PANEL_ID}`).remove();
			illustSorter.reset(type);
			await illustSorter.sort({
				type,
				api,
				searchParams,
				settings: getSettings(),
				isCurrentPage,
				retryControls: {
					signal: controller.signal,
					onRateLimit
				}
			});
		} catch (error) {
			if (controller.signal.aborted || !isCurrentPage()) return;
			iLog.e("Sort illustrations failed:", url.href, error);
			showSortError(error);
		} finally {
			controller.abort();
			rateLimitPanel?.remove();
			activeSort = void 0;
		}
	};
	window.addEventListener(SORT_EVENT_NAME, sortCurrentPage);
	window.addEventListener(SORT_NEXT_PAGE_EVENT_NAME, () => {
		const url = new URL(location.href);
		if (!getSortOptionsFromUrl(url)) return;
		const { searchParams } = url;
		let nextPage = Number(searchParams.get("p") ?? 1) + 1;
		if (url.href === currentPage?.href && illustSorter.nextSortPage && illustSorter.listElement.get(0)?.isConnected) {
			iLog.i("Illustrations in current page are sorted, jump to next available page...");
			nextPage = illustSorter.nextSortPage;
		}
		searchParams.set("p", String(nextPage));
		url.hash = "";
		try {
			sessionStorage.setItem(NEXT_SORT_PAGE_STORAGE_KEY, getSortPageKey(url));
			location.href = url.href;
		} catch (error) {
			iLog.e("Failed to open the next artwork sort page:", url.href, error);
			showSortError(error);
		}
	});
	window.addEventListener("urlchange", refreshSortPage);
	refreshSortPage();
	isInitialized = true;
};
/** 获取作品列表候选节点 */
function findIllustrationsListDom(type) {
	let dom = [
		0,
		1,
		2,
		3,
		4
	].includes(type) ? $("div[data-ga4-label=\"works_content\"]").children("div").last() : $(BOOKMARK_USER_PAGE_ILLUSTRATION_LIST_SELECTOR);
	if (!dom.length) {
		const selector = [
			7,
			8,
			9
		].includes(type) ? ".__top_side_menu_body ul" : "section ul";
		dom = $(selector).has(ARTWORK_LINK_SELECTOR);
	}
	return dom;
}
function getIllustrationsListDom(type) {
	const dom = findIllustrationsListDom(type);
	if (!dom.length) throw new Error(texts.sort_listMissing);
	if (dom.length > 1) throw new Error(formatText(texts.sort_listAmbiguous, dom.length));
	return dom;
}
/** 根据当前路由获取接口参数 */
function getSortOptionsFromUrl(url) {
	const { searchParams } = url;
	const pathname = getSortPathname(url);
	let type;
	let api;
	let defaultSearchParams;
	let match;
	if (match = pathname.match(/^\/tags\/([^/]+)\/(artworks|illustrations|manga)$/)) {
		const tagName = match[1];
		switch (match[2]) {
			case "artworks":
				type = 0;
				api = `/ajax/search/artworks/${tagName}`;
				defaultSearchParams = `word=${tagName}&order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=all&lang=zh`;
				break;
			case "illustrations":
				type = 1;
				api = `/ajax/search/illustrations/${tagName}`;
				defaultSearchParams = `word=${tagName}&order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=illust_and_ugoira&lang=zh`;
				break;
			case "manga":
				type = 2;
				api = `/ajax/search/manga/${tagName}`;
				defaultSearchParams = `word=${tagName}&order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=manga&lang=zh`;
		}
	} else if (pathname === "/search") {
		const tagName = searchParams.get("q")?.trim();
		if (!tagName) return;
		switch (searchParams.get("type")) {
			case "illust_ugoira":
				type = 3;
				api = `/ajax/search/illustrations/${tagName}`;
				defaultSearchParams = `word=${tagName}&order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=illust_and_ugoira&lang=zh`;
				break;
			case "manga":
				type = 4;
				api = `/ajax/search/manga/${tagName}`;
				defaultSearchParams = `word=${tagName}&order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=manga&lang=zh`;
		}
	} else if (match = pathname.match(/^\/bookmark_new_illust(_r18)?\.php$/)) {
		const isR18 = !!match[1];
		api = "/ajax/follow_latest/illust";
		type = isR18 ? 6 : 5;
		defaultSearchParams = `mode=${isR18 ? "r18" : "all"}&lang=zh`;
	} else if (match = pathname.match(/^\/users\/(\d+)\/bookmarks\/artworks$/)) {
		const userId = match[1];
		type = 10;
		api = `/ajax/user/${userId}/illusts/bookmarks`;
		defaultSearchParams = `tag=&offset=0&limit=${USER_TYPE_ARTWORKS_PER_PAGE}&rest=show&lang=zh`;
	} else if (match = pathname.match(/^\/users\/(\d+)\/(artworks|illustrations|manga)$/)) {
		const userId = match[1];
		const filterType = match[2];
		api = `/ajax/user/${userId}/profile/illusts`;
		switch (filterType) {
			case "artworks":
				type = 7;
				defaultSearchParams = `work_category=illustManga&is_first_page=1&sensitiveFilterMode=userSetting&user_id=${userId}&lang=zh`;
				break;
			case "illustrations":
				type = 8;
				defaultSearchParams = `work_category=illust&is_first_page=1&sensitiveFilterMode=userSetting&user_id=${userId}&lang=zh`;
				break;
			case "manga":
				type = 9;
				defaultSearchParams = `work_category=manga&is_first_page=1&sensitiveFilterMode=userSetting&user_id=${userId}&lang=zh`;
		}
	}
	if (type === void 0 || api === void 0 || defaultSearchParams === void 0) return;
	return {
		type,
		api,
		searchParams: new URLSearchParams(defaultSearchParams)
	};
}
function getArtworkPageFromResponse(type, response) {
	const body = response?.body;
	if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error(texts.sort_invalidWorksResponse);
	let page;
	switch (type) {
		case 0:
			page = body.illustManga;
			break;
		case 1:
		case 3:
			page = body.illust;
			break;
		case 2:
		case 4:
			page = body.manga;
			break;
		case 5:
		case 6:
			page = { data: body.thumbnails?.illust };
			break;
		case 7:
		case 8:
		case 9:
		case 10: if (body.works && typeof body.works === "object") {
			page = { data: Object.values(body.works) };
			if (type === 10 && typeof body.total === "number") page.lastPage = Math.ceil(body.total / USER_TYPE_ARTWORKS_PER_PAGE);
		}
	}
	const { data, lastPage } = page ?? {};
	if (!Array.isArray(data) || data.some((work) => !work || typeof work.id !== "string" && typeof work.id !== "number")) throw new Error(texts.sort_invalidWorksResponse);
	return {
		illustrations: data,
		lastPage: lastPage !== void 0 && Number.isSafeInteger(lastPage) && lastPage >= 0 ? lastPage : void 0
	};
}

// src/icons/hide-favorites.svg
var hide_favorites_default = "<svg\n  xmlns=\"http://www.w3.org/2000/svg\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path\n    d=\"M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z\"\n  />\n  <path d=\"M3 3 21 21\" />\n</svg>";

// src/icons/next-page.svg
var next_page_default = "<svg\n  xmlns=\"http://www.w3.org/2000/svg\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"m6.5 5 7 7-7 7M17.5 5v14\" />\n</svg>";

// src/icons/sort.svg
var sort_default = "<svg\n  xmlns=\"http://www.w3.org/2000/svg\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M4 6h16M4 12h10M4 18h4m9-4 3 3 3-3m-3-5v8\" />\n</svg>";

// src/index.ts
let g_pageType;
let g_settings;
const Pages = {
	[0]: {
		PageTypeString: "SearchPage",
		CheckUrl: function(url) {
			return /^https?:\/\/www.pixiv.net(\/en)?\/tags\/.+\/(artworks|illustrations|manga)/.test(url) || /^https?:\/\/www.pixiv.net(\/en)?\/search/.test(url);
		},
		CreateToolBar: createToolbar
	},
	[1]: {
		PageTypeString: "BookMarkNewPage",
		CheckUrl: function(url) {
			return /^https:\/\/www.pixiv.net(\/en)?\/bookmark_new_illust(_r18)?.php.*/.test(url);
		},
		CreateToolBar: createToolbar
	},
	[2]: {
		PageTypeString: "DiscoveryPage",
		CheckUrl: function(url) {
			return /^https?:\/\/www.pixiv.net(\/en)?\/discovery.*/.test(url);
		},
		CreateToolBar: createToolbar
	},
	[3]: {
		PageTypeString: "MemberPage/MemberIllustPage/MemberBookMark",
		CheckUrl: function(url) {
			return /^https?:\/\/www.pixiv.net(\/en)?\/users\/\d+/.test(url);
		},
		CreateToolBar: createToolbar
	},
	[4]: {
		PageTypeString: "HomePage",
		CheckUrl: function(url) {
			return /https?:\/\/www.pixiv.net(\/en)?\/?$/.test(url) || /https?:\/\/www.pixiv.net(\/en)?\/illustration\/?$/.test(url) || /https?:\/\/www.pixiv.net(\/en)?\/manga\/?$/.test(url) || /https?:\/\/www.pixiv.net(\/en)?\/cate_r18\.php$/.test(url);
		},
		CreateToolBar: createToolbar
	},
	[5]: {
		PageTypeString: "RankingPage",
		CheckUrl: function(url) {
			return /^https?:\/\/www.pixiv.net(\/en)?\/ranking.php.*/.test(url);
		},
		CreateToolBar: createToolbar
	},
	[6]: {
		PageTypeString: "NewIllustPage",
		CheckUrl: function(url) {
			return /^https?:\/\/www.pixiv.net(\/en)?\/new_illust.php.*/.test(url);
		},
		CreateToolBar: createToolbar
	},
	[7]: {
		PageTypeString: "R18Page",
		CheckUrl: function(url) {
			return /^https?:\/\/www.pixiv.net(\/en)?\/cate_r18.php.*/.test(url);
		},
		CreateToolBar: createToolbar
	},
	[8]: {
		PageTypeString: "StaccPage",
		CheckUrl: function(url) {
			return /^https:\/\/www.pixiv.net(\/en)?\/stacc.*/.test(url);
		},
		FindToolBar: findToolbarOld
	},
	[9]: {
		PageTypeString: "ArtworkPage",
		CheckUrl: function(url) {
			return /^https:\/\/www.pixiv.net(\/en)?\/artworks\/.*/.test(url);
		},
		CreateToolBar: createToolbar
	},
	[10]: {
		PageTypeString: "NovelSearchPage",
		CheckUrl: function(url) {
			return /^https:\/\/www.pixiv.net(\/en)?\/tags\/.*\/novels/.test(url);
		},
		CreateToolBar: createToolbar
	},
	[11]: {
		PageTypeString: "SearchTopPage",
		CheckUrl: function(url) {
			return /^https?:\/\/www.pixiv.net(\/en)?\/tags\/[^/*]/.test(url);
		},
		CreateToolBar: createToolbar
	}
};
function findToolbar() {
	return $(`#${"pp-toolbar"}`).get(0) ?? null;
}
function createToolbar() {
	const toolbar = findToolbar();
	if (toolbar) return toolbar;
	$("body").append(`<div id="${TOOLBAR_ID}" style="position: fixed; right: 28px; bottom: 96px;"></div>`);
	return findToolbar();
}
function findToolbarOld() {
	return $("._toolmenu").get(0) ?? null;
}
function showSearchLinksForDeletedArtworks() {
	const searchEngines = [
		{
			name: "Google",
			url: "https://www.google.com/search?q="
		},
		{
			name: "Bing",
			url: "https://www.bing.com/search?q="
		},
		{
			name: "Baidu",
			url: "https://www.baidu.com/s?wd="
		}
	];
	document.querySelectorAll("span[to]").forEach((span) => {
		const artworkPath = span.getAttribute("to");
		if (span.textContent.trim() === "-----" && artworkPath !== null && artworkPath.startsWith("/artworks/")) {
			const keyword = `pixiv "${artworkPath.slice(10)}"`;
			const container = document.createElement("span");
			container.className = span.className;
			searchEngines.forEach((engine, i) => {
				const link = document.createElement("a");
				link.href = engine.url + encodeURIComponent(keyword);
				link.textContent = engine.name;
				link.target = "_blank";
				container.appendChild(link);
				if (i < searchEngines.length - 1) container.appendChild(document.createTextNode(" | "));
			});
			if (span.parentNode) span.parentNode.replaceChild(container, span);
		}
	});
}
const registerSettingsMenu = () => {
	GM_registerMenuCommand(`⚙️ ${texts.settings_title}`, () => {
		openSettingsPanel();
	});
	GM_registerMenuCommand(`🧹 ${texts.setting_clearFollowingCache}`, () => {
		if (!confirm(texts.setting_clearFollowingCacheHelp)) return;
		clearAllLocalCaches().then((cleared) => {
			if (!cleared) {
				alert(texts.setting_clearCacheFailed);
				return;
			}
			alert(texts.setting_followingCacheCleared);
			location.reload();
		});
	});
	GM_registerMenuCommand(`📊 ${texts.cache_usage}`, () => {
		getCacheUsage().then((usage) => {
			alert(formatText(texts.cache_usageHelp, usage.illustrationDetails, usage.illustPages, usage.ugoiraFrames, formatCacheBytes(usage.ugoiraBytes), usage.tagTranslations));
		});
	});
};
const ShowUpgradeMessage = () => {
	const panelId = "pp-upgrade-panel";
	const headingId = "pp-upgrade-heading";
	$(`#${panelId}`).remove();
	injectStyle(`
      #${panelId} {
        --pp-upgrade-bg: #fff;
        --pp-upgrade-fg: #222;
        --pp-upgrade-border: #ddd;
        --pp-upgrade-action: #006eb8;
        position: fixed;
        right: 20px;
        bottom: 20px;
        z-index: 100001;
        display: flex;
        flex-direction: column;
        width: min(420px, calc(100vw - 24px));
        max-height: min(480px, calc(100vh - 24px));
        box-sizing: border-box;
        border: 1px solid var(--pp-upgrade-border);
        border-radius: 12px;
        background: var(--pp-upgrade-bg);
        color: var(--pp-upgrade-fg);
        box-shadow: 0 12px 36px rgba(0, 0, 0, .24);
        font: 14px/1.6 sans-serif;
      }
      #${panelId} *, #${panelId} *::before, #${panelId} *::after {
        box-sizing: border-box;
      }
      #${panelId} header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 16px;
        border-bottom: 1px solid var(--pp-upgrade-border);
        flex-shrink: 0;
      }
      #${panelId} h2 {
        margin: 0;
        font-size: 16px;
        line-height: 1.4;
        color: inherit;
      }
      #${panelId} .pp-upgrade-body {
        padding: 12px 16px;
        overflow-y: auto;
        overscroll-behavior: contain;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      #${panelId} p {
        margin: 0;
      }
      #${panelId} a {
        color: var(--pp-upgrade-action);
        text-decoration: none;
      }
      #${panelId} a:hover {
        text-decoration: underline;
      }
      #${panelId} button {
        border: 1px solid var(--pp-upgrade-border);
        border-radius: 6px;
        padding: 4px 8px;
        background: var(--pp-upgrade-bg);
        color: var(--pp-upgrade-fg);
        cursor: pointer;
        font: 13px/1.45 sans-serif;
        white-space: nowrap;
        flex-shrink: 0;
      }
      #${panelId} button:hover {
        border-color: var(--pp-upgrade-action);
      }
      #${panelId} button:focus-visible,
      #${panelId} a:focus-visible {
        outline: 2px solid var(--pp-upgrade-action);
        outline-offset: 2px;
      }
      @media (prefers-color-scheme: dark) {
        #${panelId} {
          --pp-upgrade-bg: #222;
          --pp-upgrade-fg: #eee;
          --pp-upgrade-border: #444;
          --pp-upgrade-action: #4ea8de;
        }
      }
    `, UPGRADE_STYLE_ID);
	const close = () => {
		updateInternalVersion(g_version);
		panel.remove();
	};
	const closeButton = $("<button>").attr({
		type: "button",
		"aria-label": texts.close
	}).text(texts.close).on("click", close);
	const link = (url, label) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
	const body = formatText(texts.upgrade_body, link("https://greasyfork.org/scripts/30766-pixiv-previewer", "Pixiv Previewer"), link("https://greasyfork.org/scripts/30766-pixiv-previewer/feedback", texts.upgrade_feedback), link("https://github.com/Ocrosoft/PixivPreviewer/issues", texts.upgrade_issue), link("https://github.com/LolipopJ/PixivPreviewerL/blob/master/CHANGELOG.md", texts.upgrade_versions));
	const panel = $("<div>").attr({
		id: panelId,
		role: "dialog",
		"aria-modal": "false",
		"aria-labelledby": headingId
	}).append($("<header>").append($("<h2>").attr("id", headingId).text(formatText(texts.install_title, g_version)), closeButton), $("<div>").addClass("pp-upgrade-body").html(body)).on("keydown", (event) => {
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			close();
		}
	}).appendTo("body");
};
/** 向工具栏追加按钮。按钮可能已由上一次初始化创建，因此先确认其不存在 */
const appendToolbarButton = (toolBar, { id, title, icon, onClick, hidden = false }) => {
	if ($(`#${id}`).length) return;
	const newListItem = document.createElement("div");
	newListItem.title = title;
	newListItem.hidden = hidden;
	const newButton = document.createElement("button");
	newButton.id = id;
	newButton.className = "pp-toolbar-button";
	newButton.type = "button";
	newButton.title = title;
	newButton.setAttribute("aria-label", title);
	newButton.innerHTML = icon;
	newButton.querySelector("svg")?.setAttribute("aria-hidden", "true");
	newListItem.appendChild(newButton);
	$(newButton).on("click", onClick);
	toolBar.appendChild(newListItem);
};
const setToolbarButtonTitle = (id, title) => {
	const button = $(`#${id}`);
	if (!button.length) return;
	button.attr({
		title,
		"aria-label": title
	});
	button.parent().attr("title", title);
};
const mountToolbar = (toolBar) => {
	DoLog(4, toolBar);
	if (toolBar.id === "pp-toolbar") {
		appendToolbarButton(toolBar, {
			id: SORT_BUTTON_ID,
			title: texts.label_sort,
			icon: sort_default,
			hidden: true,
			onClick: () => window.dispatchEvent(new Event(SORT_EVENT_NAME))
		});
		appendToolbarButton(toolBar, {
			id: SORT_NEXT_PAGE_BUTTON_ID,
			title: texts.label_nextPage,
			icon: next_page_default,
			hidden: true,
			onClick: () => window.dispatchEvent(new Event(SORT_NEXT_PAGE_EVENT_NAME))
		});
	}
	appendToolbarButton(toolBar, {
		id: HIDE_FAVORITES_BUTTON_ID,
		title: texts.label_hideFav,
		icon: hide_favorites_default,
		onClick: hideFavorites
	});
	loadDownloadPanel(toolBar);
};
const updateSortButtons = (visible) => {
	if (visible && !findToolbar()) mountToolbar(createToolbar());
	$(`#${SORT_BUTTON_ID}, #${SORT_NEXT_PAGE_BUTTON_ID}`).parent().prop("hidden", !visible);
};
/** 匹配当前页面类型。仅依赖 URL，可在 `document-start` 执行 */
const matchPageType = () => {
	for (const key of Object.keys(Pages)) {
		const pageType = Number(key);
		if (Pages[pageType].CheckUrl(location.href)) return pageType;
	}
};
/**
* 初始化不依赖 DOM 的功能。
* 在 `document-start` 执行，避免页面渲染期间功能尚不可用。
*/
const initializeEarly = () => {
	try {
		g_settings = getSettings();
		iLog.i("Start to initialize Pixiv Previewer with global settings:", g_settings);
		warmUpCacheDatabase();
		pruneCachesOnStartup();
		subscribeSettings((next, prev, source) => {
			if (source !== "local") return;
			if (next.illustrationCacheMaxEntries < prev.illustrationCacheMaxEntries || next.illustPagesCacheMaxEntries < prev.illustPagesCacheMaxEntries || next.ugoiraCacheMaxEntries < prev.ugoiraCacheMaxEntries || next.ugoiraCacheMaxBytes < prev.ugoiraCacheMaxBytes || next.tagTranslationCacheMaxEntries < prev.tagTranslationCacheMaxEntries || next.illustrationStaticCacheTtlMs < prev.illustrationStaticCacheTtlMs || next.illustPagesCacheTtlMs < prev.illustPagesCacheTtlMs || next.ugoiraCacheTtlMs < prev.ugoiraCacheTtlMs || next.tagTranslationCacheTtlMs < prev.tagTranslationCacheTtlMs) scheduleCachePrune();
		});
		g_pageType = matchPageType();
		if (g_pageType === void 0) DoLog(3, "Unsupported page.");
		else {
			DoLog(3, "Current page is " + Pages[g_pageType].PageTypeString);
			if (g_pageType === 9) {
				const artworkId = location.pathname.match(/\/artworks\/(\d+)/)?.[1];
				if (artworkId) deleteCachedIllustrationDetails([artworkId]);
			}
		}
		loadIllustPreview();
	} catch (e) {
		DoLog(1, "An error occurred while initializing:", e);
	}
};
/**
* 初始化需要 DOM 的功能。
* `body` 就绪后即可执行，无需等待页面内容渲染完成。
*/
const initializeDom = () => {
	try {
		if (!g_settings) return;
		setLocale(getSettings().language);
		registerSettingsMenu();
		if (getSettings().enableLocalTags) loadLocalTags();
		subscribeSettings((next, prev) => {
			if (next.language !== prev.language) {
				if ($(`#${"pp-sort"}`).attr("aria-busy") === "true") setToolbarButtonTitle(SORT_BUTTON_ID, texts.label_sorting);
				else setToolbarButtonTitle(SORT_BUTTON_ID, texts.label_sort);
				setToolbarButtonTitle(SORT_NEXT_PAGE_BUTTON_ID, texts.label_nextPage);
				setToolbarButtonTitle(HIDE_FAVORITES_BUTTON_ID, texts.label_hideFav);
				if (next.enableLocalTags) {
					unloadLocalTags();
					loadLocalTags();
				}
			}
			if (next.enableLocalTags === prev.enableLocalTags) return;
			if (next.enableLocalTags) loadLocalTags();
			else unloadLocalTags();
		});
		if (g_settings.version !== "1.10.2") ShowUpgradeMessage();
		const pageType = matchPageType();
		if (pageType === 3) waitFor(() => matchPageType() === 3 && document.querySelector("span[to]"), () => showSearchLinksForDeletedArtworks());
		if (pageType !== void 0) {
			const page = Pages[pageType];
			if ("CreateToolBar" in page) mountToolbar(page.CreateToolBar());
			else {
				const { toolbarProbeIntervalMs, toolbarProbeMaxAttempts } = getSettings();
				waitFor(page.FindToolBar, mountToolbar, {
					interval: toolbarProbeIntervalMs,
					maxAttempts: toolbarProbeMaxAttempts,
					onGiveUp: () => DoLog(2, "Get toolbar failed.")
				});
			}
		}
		loadIllustSort(updateSortButtons);
	} catch (e) {
		DoLog(1, "An error occurred while initializing:", e);
	}
};
interceptTagSearchRequests();
initializeEarly();
onDomReady(initializeDom);
