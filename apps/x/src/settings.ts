import { sensitiveDownloadSettings } from "@previewer/core/downloads";
import { languageOptions } from "@previewer/core/i18n";
import { previewSettings } from "@previewer/core/preview";
import { composeSettingsSchema } from "@previewer/core/settings";

export const xSettingsSchema = composeSettingsSchema([
  {
    key: "language",
    kind: "select",
    defaultValue: "auto",
    options: languageOptions,
  },
  ...previewSettings,
  {
    key: "gifDownloadFormat",
    kind: "select",
    group: "downloads",
    section: "common",
    label: "gifDownloadFormat",
    description: "gifDownloadFormatDesc",
    defaultValue: "gif",
    options: [
      { value: "gif", label: "gifDownloadFormatGif" },
      { value: "mp4", label: "gifDownloadFormatMp4" },
    ],
  },
  ...sensitiveDownloadSettings,
  {
    key: "includePossiblySensitiveDownloads",
    kind: "boolean",
    group: "downloads",
    section: "common",
    label: "includePossiblySensitiveDownloads",
    description: "includePossiblySensitiveDownloadsDesc",
    defaultValue: true,
  },
]);
