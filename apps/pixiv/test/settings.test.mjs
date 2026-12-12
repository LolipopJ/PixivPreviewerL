import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";

import svg from "rollup-plugin-svg";
import { build } from "tsdown";

let outDir;
let schemaMod;
let enumsMod;

before(async () => {
  outDir = await mkdtemp(join(tmpdir(), "pixiv-settings-test-"));
  await build({
    config: false,
    entry: {
      schema: "src/adapters/settings-schema.ts",
      enums: "src/enums/index.ts",
    },
    outDir,
    format: "esm",
    target: "node20",
    platform: "node",
    minify: false,
    dts: false,
    logLevel: "warn",
    plugins: [svg()],
    deps: {
      alwaysBundle: [/^@previewer\/core/],
    },
  });
  schemaMod = await import(pathToFileURL(join(outDir, "schema.mjs")).href);
  enumsMod = await import(pathToFileURL(join(outDir, "enums.mjs")).href);
});

after(async () => {
  if (outDir) await rm(outDir, { recursive: true, force: true });
});

describe("pixiv settings schema", () => {
  test("exposes unique field keys and expected default values", () => {
    const schema = schemaMod.createPixivSettingsSchema(
      (raw) => raw.trim().toLowerCase() === "unlimited"
    );
    const keys = schemaMod.pixivSettingsFields.map((field) => field.key);
    assert.equal(new Set(keys).size, keys.length);
    assert.equal(schema.defaults.language, "auto");
    assert.equal(schema.defaults.enablePreview, true);
    assert.equal(
      schema.defaults.orderType,
      enumsMod.IllustSortOrder.BY_BOOKMARK_COUNT
    );
    assert.equal(schema.defaults.longImageAspectRatio, 4);
    assert.equal(schema.defaults.newIllustrationNoCacheMs, 1000 * 60 * 60 * 12);
    assert.equal(schema.defaults.requestMaxAttempts, null);
  });

  test("validates downloadProgressPersistMs against downloadStallTimeoutMs", () => {
    assert.deepEqual(
      schemaMod.validatePixivSettings({
        downloadProgressPersistMs: 1000,
        downloadStallTimeoutMs: 30_000,
      }),
      {}
    );
    assert.deepEqual(
      schemaMod.validatePixivSettings({
        downloadProgressPersistMs: 31_000,
        downloadStallTimeoutMs: 30_000,
      }),
      {
        downloadProgressPersistMs: "settings_err_progressExceedsStallTimeout",
      }
    );
  });

  test("parses scaled fields and unlimited requestMaxAttempts", () => {
    const schema = schemaMod.createPixivSettingsSchema(
      (raw) => raw.trim().toLowerCase() === "unlimited"
    );
    const validResult = schema.validate({
      ...schema.defaults,
      downloadProgressPersistMs: "2",
      downloadStallTimeoutMs: "15",
      requestMaxAttempts: "Unlimited",
    });
    assert.equal(validResult.ok, true);
    if (validResult.ok) {
      assert.equal(validResult.values.downloadProgressPersistMs, 2000);
      assert.equal(validResult.values.downloadStallTimeoutMs, 15_000);
      assert.equal(validResult.values.requestMaxAttempts, null);
    }

    const invalidCrossResult = schema.validate({
      ...schema.defaults,
      downloadProgressPersistMs: "40",
      downloadStallTimeoutMs: "30",
    });
    assert.deepEqual(invalidCrossResult, {
      ok: false,
      errors: {
        downloadProgressPersistMs: "settings_err_progressExceedsStallTimeout",
      },
    });
  });
});
