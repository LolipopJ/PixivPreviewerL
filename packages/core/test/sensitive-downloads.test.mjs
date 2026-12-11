import assert from "node:assert/strict";
import test from "node:test";

import {
  createSensitiveDownloadSettings,
  isBrowserApiDownloadMode,
  normalizeDownloadDirectory,
  resolveSensitiveDownloadDirectory,
} from "../src/downloads/sensitive.ts";
import { composeSettingsSchema } from "../src/settings/store.ts";

test("normalizeDownloadDirectory accepts relative paths and rejects unsafe inputs", () => {
  assert.deepEqual(normalizeDownloadDirectory(""), { ok: true, value: "" });
  assert.deepEqual(normalizeDownloadDirectory("  sensitive  "), {
    ok: true,
    value: "sensitive",
  });
  assert.deepEqual(normalizeDownloadDirectory("nsfw\\r18/"), {
    ok: true,
    value: "nsfw/r18",
  });
  for (const invalid of [
    "/abs",
    "\\abs",
    "C:/r18",
    "../escape",
    "a/../b",
    "./dot",
    "bad:name",
    "bad*name",
    "trailing.",
    "a//b",
  ]) {
    assert.deepEqual(normalizeDownloadDirectory(invalid), {
      ok: false,
      error: "errDownloadDirectory",
    });
  }
});

test("resolveSensitiveDownloadDirectory respects toggle, level, and defaults", () => {
  const disabled = {
    separateSensitiveDownloads: false,
    sensitiveDownloadDirectory: "custom-s",
    extremeDownloadDirectory: "custom-e",
  };
  assert.equal(
    resolveSensitiveDownloadDirectory(disabled, "sensitive"),
    undefined
  );
  assert.equal(
    resolveSensitiveDownloadDirectory(disabled, "extreme"),
    undefined
  );

  const enabledDefaults = {
    separateSensitiveDownloads: true,
    sensitiveDownloadDirectory: "",
    extremeDownloadDirectory: "",
  };
  assert.equal(
    resolveSensitiveDownloadDirectory(enabledDefaults, "none"),
    undefined
  );
  assert.equal(
    resolveSensitiveDownloadDirectory(enabledDefaults, "sensitive"),
    "sensitive"
  );
  assert.equal(
    resolveSensitiveDownloadDirectory(enabledDefaults, "extreme"),
    "extreme"
  );

  const enabledCustom = {
    separateSensitiveDownloads: true,
    sensitiveDownloadDirectory: "pixiv\\r18/",
    extremeDownloadDirectory: "pixiv/r18-g",
  };
  assert.equal(
    resolveSensitiveDownloadDirectory(enabledCustom, "sensitive"),
    "pixiv/r18"
  );
  assert.equal(
    resolveSensitiveDownloadDirectory(enabledCustom, "extreme"),
    "pixiv/r18-g"
  );
});

test("sensitive download settings block enabling outside Browser API mode", () => {
  const prevDownload = globalThis.GM_download;
  const prevInfo = globalThis.GM_info;
  try {
    const schema = composeSettingsSchema(createSensitiveDownloadSettings());
    assert.equal(schema.defaults.separateSensitiveDownloads, false);
    assert.equal(schema.defaults.sensitiveDownloadDirectory, "");
    assert.equal(schema.defaults.extremeDownloadDirectory, "");

    globalThis.GM_download = () => ({ abort() {} });
    globalThis.GM_info = { downloadMode: "native" };
    assert.equal(isBrowserApiDownloadMode(), false);

    const blocked = schema.validate({
      ...schema.defaults,
      separateSensitiveDownloads: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(
        blocked.errors.separateSensitiveDownloads,
        "errBrowserApiDownloadModeRequired"
      );
    }

    // Already enabled in storage should not lock out editing other fields or disabling.
    const alreadyEnabled = {
      ...schema.defaults,
      separateSensitiveDownloads: true,
    };
    const editOther = schema.validate(
      { ...alreadyEnabled, sensitiveDownloadDirectory: "custom" },
      alreadyEnabled
    );
    assert.equal(editOther.ok, true);
    const disable = schema.validate(
      { ...alreadyEnabled, separateSensitiveDownloads: false },
      alreadyEnabled
    );
    assert.equal(disable.ok, true);

    // Browser API mode allows enabling.
    globalThis.GM_info = { downloadMode: "browser" };
    assert.equal(isBrowserApiDownloadMode(), true);
    const allowed = schema.validate({
      ...schema.defaults,
      separateSensitiveDownloads: true,
      sensitiveDownloadDirectory: "nsfw\\s/",
    });
    assert.equal(allowed.ok, true);
    if (allowed.ok) {
      assert.equal(allowed.values.separateSensitiveDownloads, true);
      assert.equal(allowed.values.sensitiveDownloadDirectory, "nsfw/s");
    }
  } finally {
    globalThis.GM_download = prevDownload;
    globalThis.GM_info = prevInfo;
  }
});
