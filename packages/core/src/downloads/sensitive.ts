import type { SettingField } from "@previewer/core/settings";

export type SensitivityLevel = "none" | "sensitive" | "extreme";

export const DEFAULT_SENSITIVE_DOWNLOAD_DIRECTORY = "sensitive";
export const DEFAULT_EXTREME_DOWNLOAD_DIRECTORY = "extreme";

export interface SensitiveDownloadSettings {
  separateSensitiveDownloads: boolean;
  sensitiveDownloadDirectory: string;
  extremeDownloadDirectory: string;
}

export interface SensitiveDownloadSettingsOverrides {
  group?: string;
  section?: "common" | "advanced";
}

// eslint-disable-next-line no-control-regex
const INVALID_DIRECTORY_CHAR_RE = /[<>:"|?*\x00-\x1f\x7f]/;
const ABSOLUTE_PATH_RE = /^(?:[/\\]|[a-zA-Z]:)/;

export function isBrowserApiDownloadMode(): boolean {
  return (
    typeof GM_download === "function" &&
    globalThis.GM_info?.downloadMode === "browser"
  );
}

export function normalizeDownloadDirectory(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: "" };
  if (ABSOLUTE_PATH_RE.test(trimmed)) {
    return { ok: false, error: "errDownloadDirectory" };
  }
  const normalized = trimmed.replace(/\\/g, "/").replace(/\/+$/g, "");
  if (!normalized) return { ok: false, error: "errDownloadDirectory" };
  const segments = normalized.split("/");
  for (const segment of segments) {
    if (
      !segment ||
      segment === "." ||
      segment === ".." ||
      INVALID_DIRECTORY_CHAR_RE.test(segment) ||
      /[. ]$/.test(segment)
    ) {
      return { ok: false, error: "errDownloadDirectory" };
    }
  }
  return { ok: true, value: segments.join("/") };
}

export function createSensitiveDownloadSettings(
  overrides?: SensitiveDownloadSettingsOverrides
) {
  const group = overrides?.group ?? "downloads";
  const section = overrides?.section ?? "common";
  return [
    {
      key: "separateSensitiveDownloads",
      kind: "boolean",
      group,
      section,
      label: "separateSensitiveDownloads",
      description: "separateSensitiveDownloadsDesc",
      defaultValue: false,
      beforeEnable: () =>
        isBrowserApiDownloadMode()
          ? undefined
          : "errBrowserApiDownloadModeRequired",
    },
    {
      key: "sensitiveDownloadDirectory",
      kind: "text",
      group,
      section,
      label: "sensitiveDownloadDirectory",
      description: "sensitiveDownloadDirectoryDesc",
      defaultValue: "",
      placeholder: DEFAULT_SENSITIVE_DOWNLOAD_DIRECTORY,
      parse: normalizeDownloadDirectory,
    },
    {
      key: "extremeDownloadDirectory",
      kind: "text",
      group,
      section,
      label: "extremeDownloadDirectory",
      description: "extremeDownloadDirectoryDesc",
      defaultValue: "",
      placeholder: DEFAULT_EXTREME_DOWNLOAD_DIRECTORY,
      parse: normalizeDownloadDirectory,
    },
  ] as const satisfies readonly SettingField[];
}

export const sensitiveDownloadSettings = createSensitiveDownloadSettings();

export function resolveSensitiveDownloadDirectory(
  settings: SensitiveDownloadSettings,
  level: SensitivityLevel
): string | undefined {
  if (!settings.separateSensitiveDownloads || level === "none") {
    return undefined;
  }
  if (level === "extreme") {
    const parsed = normalizeDownloadDirectory(
      settings.extremeDownloadDirectory
    );
    return (parsed.ok && parsed.value) || DEFAULT_EXTREME_DOWNLOAD_DIRECTORY;
  }
  const parsed = normalizeDownloadDirectory(
    settings.sensitiveDownloadDirectory
  );
  return (parsed.ok && parsed.value) || DEFAULT_SENSITIVE_DOWNLOAD_DIRECTORY;
}
