import {
  createDownloadManager,
  type DownloadRecord,
  mountDownloadPanel,
} from "@previewer/core/downloads";
import { createUiHost } from "@previewer/core/host";
import { createI18n, languageOptions } from "@previewer/core/i18n";
import { addShadowStyle, onDomReady } from "@previewer/core/infra/dom";
import { onUrlChange } from "@previewer/core/infra/navigation";
import {
  createPreviewEngine,
  type PreviewFavoriteIcon,
  previewSettings,
} from "@previewer/core/preview";
import {
  composeSettingsSchema,
  createSettingsStore,
  mountSettingsPanel,
} from "@previewer/core/settings";

import { findFeedSurface } from "#dom";
import { messages } from "#i18n";
import { normalizeImageUrl, toThumbnailUrl } from "#media";
import {
  downloadDockIcon,
  mountNativeDock,
  nativeDockStyle,
} from "#native-dock";
import { createWeiboPreviewAdapter } from "#preview";
import { captureStatuses } from "#status-index";

const statuses = captureStatuses(unsafeWindow);

const weiboLikeIcon: PreviewFavoriteIcon = {
  inactive: `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10v11"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>`,
  active: `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M2 12a2 2 0 0 1 2-2h2v12H4a2 2 0 0 1-2-2v-8Zm6-2.45a2 2 0 0 0 .55-.9L12 2a3.13 3.13 0 0 1 3 3.88L14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H8V9.55Z"/></svg>`,
};

function downloadImages(record: DownloadRecord) {
  const url = normalizeImageUrl(record.url);
  if (!url) return;
  if (record.thumbnail) return { thumbnail: record.thumbnail, preview: url };
  // 无法取得静态封面的 GIF 不显示缩略图，避免列表里播放动画。
  if (/\.gif(?:[?#]|$)/i.test(url)) return;
  return { thumbnail: toThumbnailUrl(url), preview: url };
}

onDomReady(() => {
  const schema = composeSettingsSchema([
    {
      key: "language",
      kind: "select",
      defaultValue: "auto",
      options: languageOptions,
    },
    ...previewSettings,
  ]);
  const settings = createSettingsStore("weibopreviewer", schema);
  const i18n = createI18n(settings.value.language, messages);
  settings.subscribe(() => i18n.setLanguage(settings.value.language));
  new MutationObserver(i18n.refresh).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang"],
  });

  const dockHost = document.createElement("div");
  dockHost.id = "weibo-previewer-dock";
  dockHost.style.cssText =
    "all:initial;display:flex;width:40px;flex-direction:column;align-items:center;pointer-events:auto;";
  const host = createUiHost(document, { dockMount: dockHost });
  addShadowStyle(host.dockRoot, nativeDockStyle);
  const openSettings = mountSettingsPanel(host, settings, i18n);
  const menu = GM_registerMenuCommand(i18n.t("settings"), openSettings);
  i18n.subscribe(() => {
    GM_registerMenuCommand(i18n.t("settings"), openSettings, { id: menu });
  });

  const downloads = createDownloadManager({
    namespace: "weibopreviewer",
    buildRequestOptions: (record) => ({
      headers: { Referer: record.recordLink ?? "https://weibo.com/" },
    }),
    resolveRecordLink: (record) => record.recordLink,
  });
  mountDownloadPanel(host, downloads, i18n, {
    icon: downloadDockIcon,
    recordImages: downloadImages,
  });

  const preview = createPreviewEngine(
    host,
    createWeiboPreviewAdapter(statuses, {
      showFavoriteCount: () => settings.value.showFavoriteCount,
      autoFavoriteOnDownload: () => settings.value.autoFavoriteOnDownload,
    }),
    i18n,
    {
      settings: () => settings.value,
      subscribeSettings: settings.subscribe,
      favoriteIcon: weiboLikeIcon,
      download(input, onProgress, _signal, context) {
        const picture = context?.pictures.find(
          (candidate) => candidate.url === input.url
        );
        return downloads.start(
          picture?.thumbnailUrl
            ? { ...input, thumbnail: picture.thumbnailUrl }
            : input,
          onProgress
        );
      },
    }
  );

  const dock = mountNativeDock(dockHost);
  let feedSurface: Element | null = null;
  const syncDock = () => {
    feedSurface = findFeedSurface();
    const supported = Boolean(feedSurface);
    dockHost.hidden = !supported;
    dockHost.style.display = supported ? "flex" : "none";
    if (!supported) preview.dismiss();
    dock.sync();
  };
  onUrlChange(() => {
    feedSurface = null;
    syncDock();
  }, unsafeWindow);
  let dockTimer: number | undefined;
  new MutationObserver(() => {
    if (feedSurface?.isConnected) return;
    window.clearTimeout(dockTimer);
    dockTimer = window.setTimeout(syncDock, 250);
  }).observe(document.body, { childList: true, subtree: true });
  syncDock();
});
