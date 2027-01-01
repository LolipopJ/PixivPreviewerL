import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";

import { build } from "tsdown";

import { photoSensitivity } from "../src/photos.ts";

let outDir;
let settingsMod;
let downloadsMod;

before(async () => {
  outDir = await mkdtemp(join(tmpdir(), "x-settings-test-"));
  await build({
    config: false,
    entry: {
      settings: "src/settings.ts",
      downloads: "../../packages/core/src/downloads/sensitive.ts",
    },
    outDir,
    format: "esm",
    target: "node20",
    platform: "node",
    minify: false,
    dts: false,
    logLevel: "warn",
    deps: {
      alwaysBundle: [/^@previewer\/core/],
    },
  });
  settingsMod = await import(pathToFileURL(join(outDir, "settings.mjs")).href);
  downloadsMod = await import(
    pathToFileURL(join(outDir, "downloads.mjs")).href
  );
});

after(async () => {
  if (outDir) await rm(outDir, { recursive: true, force: true });
});

describe("x settings schema", () => {
  test("defaults possibly_sensitive posts to the sensitive folder", () => {
    const { xSettingsSchema } = settingsMod;
    assert.equal(xSettingsSchema.defaults.separateSensitiveDownloads, false);
    assert.equal(xSettingsSchema.defaults.gifDownloadFormat, "gif");
    assert.equal(
      xSettingsSchema.defaults.includePossiblySensitiveDownloads,
      true
    );

    const plainPhoto = { asset: "a", format: "jpg", alt: "" };
    const level = photoSensitivity(plainPhoto, {
      possiblySensitive: true,
      includePossiblySensitive:
        xSettingsSchema.defaults.includePossiblySensitiveDownloads,
    });
    assert.equal(level, "sensitive");
    assert.equal(
      downloadsMod.resolveSensitiveDownloadDirectory(
        { ...xSettingsSchema.defaults, separateSensitiveDownloads: true },
        level
      ),
      "sensitive"
    );
  });
});
