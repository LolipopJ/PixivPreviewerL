import assert from "node:assert/strict";
import test from "node:test";

import {
  createI18n,
  languageOptions,
  messages,
  resolveLanguage,
} from "../src/i18n/index.ts";

test("resolves the page locale and honors an explicit language", () => {
  assert.equal(resolveLanguage("auto", "zh-TW"), "zh-TW");
  assert.equal(resolveLanguage("auto", "ja"), "ja");
  assert.equal(resolveLanguage("auto", "es"), "en");
  assert.equal(resolveLanguage("en", "zh-CN"), "en");
  assert.equal(resolveLanguage("auto", "zh-Hant"), "zh-TW");
  assert.equal(resolveLanguage("auto", "zh-HK"), "zh-TW");
  assert.equal(resolveLanguage("auto", "zh-MO"), "zh-TW");
  assert.equal(resolveLanguage("auto", "zh_TW"), "zh-TW");
  assert.equal(resolveLanguage("auto", "zh-Hans-TW"), "zh-CN");
  assert.equal(resolveLanguage("auto", "fr-CA"), "fr");
});

test("every advertised language has a complete catalog", () => {
  const keys = Object.keys(messages.en).sort();
  for (const [locale, catalog] of Object.entries(messages)) {
    assert.deepEqual(Object.keys(catalog).sort(), keys, locale);
    for (const [key, value] of Object.entries(catalog)) {
      assert.ok(value.trim(), `${locale}.${key} is empty`);
    }
  }
  const advertised = languageOptions
    .map((option) => option.value)
    .filter((value) => value !== "auto")
    .sort();
  assert.deepEqual(advertised, Object.keys(messages).sort());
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
