import assert from "node:assert/strict";
import test from "node:test";

import { createI18n, resolveLanguage } from "../src/i18n/index.ts";

test("resolves the page locale and honors an explicit language", () => {
  assert.equal(resolveLanguage("auto", "zh-TW"), "zh-CN");
  assert.equal(resolveLanguage("auto", "es"), "en");
  assert.equal(resolveLanguage("en", "zh-CN"), "en");
});

test("updates subscribers and uses each platform's wording", () => {
  const x = createI18n("en", { "zh-CN": { favorite: "喜欢" } }, () => "zh-CN");
  const weibo = createI18n(
    "auto",
    { "zh-CN": { favorite: "点赞" } },
    () => "zh-CN"
  );
  const changes = [];
  x.subscribe(() => changes.push(x.t("favorite")));
  assert.equal(x.t("favorite"), "Favorite");
  x.setLanguage("auto");
  assert.deepEqual(changes, ["喜欢"]);
  assert.equal(weibo.t("favorite"), "点赞");
});
