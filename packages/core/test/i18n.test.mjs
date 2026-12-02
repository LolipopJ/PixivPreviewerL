import assert from "node:assert/strict";
import test from "node:test";

import { createI18n, resolveLanguage } from "../src/i18n/index.ts";

test("resolves the page locale and honors an explicit language", () => {
  assert.equal(resolveLanguage("auto", "zh-TW"), "zh-CN");
  assert.equal(resolveLanguage("auto", "es"), "en");
  assert.equal(resolveLanguage("en", "zh-CN"), "en");
  const withTraditional = ["en", "zh-CN", "zh-TW"];
  assert.equal(resolveLanguage("auto", "zh-TW", withTraditional), "zh-TW");
  assert.equal(resolveLanguage("auto", "zh-Hant", withTraditional), "zh-TW");
  assert.equal(resolveLanguage("auto", "zh-HK", withTraditional), "zh-TW");
  assert.equal(resolveLanguage("auto", "zh-MO", withTraditional), "zh-TW");
  assert.equal(resolveLanguage("auto", "zh_TW", withTraditional), "zh-TW");
  assert.equal(resolveLanguage("auto", "zh-Hans-TW", withTraditional), "zh-CN");
});

test("updates subscribers, formats placeholders, and uses each platform's wording", () => {
  const x = createI18n("en", { "zh-CN": { favorite: "喜欢" } }, () => "zh-CN");
  const weibo = createI18n(
    "auto",
    {
      en: { greeting: "Hello %1 (%2)" },
      "zh-CN": { favorite: "点赞", greeting: "你好 %1（%2）" },
    },
    () => "zh-CN"
  );
  const changes = [];
  x.subscribe(() => changes.push(x.t("favorite")));
  assert.equal(x.t("favorite"), "Favorite");
  x.setLanguage("auto");
  assert.deepEqual(changes, ["喜欢"]);
  assert.equal(weibo.t("favorite"), "点赞");
  assert.equal(weibo.format("greeting", "Pixiv", 42), "你好 Pixiv（42）");
});
