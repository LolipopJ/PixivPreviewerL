import {
  createDownloadManager,
  type DownloadRecord,
  mountDownloadPanel,
} from "@previewer/core/downloads";
import { createUiHost } from "@previewer/core/host";
import { createI18n } from "@previewer/core/i18n";
import { addShadowStyle, onDomReady } from "@previewer/core/infra/dom";
import { onUrlChange } from "@previewer/core/infra/navigation";
import { createPreviewEngine, previewSettings } from "@previewer/core/preview";
import {
  composeSettingsSchema,
  createSettingsStore,
  mountSettingsPanel,
} from "@previewer/core/settings";

import { hasFeedSurface } from "#dom";
import { normalizeImageUrl, toThumbnailUrl } from "#media";
import {
  downloadDockIcon,
  mountNativeDock,
  nativeDockStyle,
} from "#native-dock";
import { createWeiboPreviewAdapter } from "#preview";
import { captureStatuses } from "#status-index";

const statuses = captureStatuses(unsafeWindow);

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
      options: [
        { value: "auto", label: "auto" },
        { value: "en", label: "English" },
        { value: "zh-CN", label: "简体中文" },
      ],
    },
    ...previewSettings,
  ]);
  const settings = createSettingsStore("weibopreviewer", schema);
  const i18n = createI18n(settings.value.language, {
    en: {
      favorite: "Like",
      showFavoriteCount: "Show like count",
    },
    "zh-CN": {
      favorite: "点赞",
      showFavoriteCount: "显示点赞数",
    },
  });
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
    }),
    i18n,
    {
      settings: () => settings.value,
      subscribeSettings: settings.subscribe,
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
  const syncDock = () => {
    const supported = hasFeedSurface();
    dockHost.hidden = !supported;
    dockHost.style.display = supported ? "flex" : "none";
    if (!supported) preview.dismiss();
    dock.sync();
  };
  onUrlChange(syncDock, unsafeWindow);
  let dockTimer: number | undefined;
  new MutationObserver(() => {
    window.clearTimeout(dockTimer);
    dockTimer = window.setTimeout(syncDock, 250);
  }).observe(document.body, { childList: true, subtree: true });
  syncDock();
});
