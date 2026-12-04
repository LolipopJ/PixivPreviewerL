import { defineConfig } from "tsdown";

import pkg from "./package.json" with { type: "json" };

const filename = "weibo-previewer.user.js";
const updateUrl =
  "https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/weibo/dist/" +
  filename;

export default defineConfig({
  entry: ["src/index.ts"],
  inputOptions: { platform: "browser" },
  target: "chrome107",
  format: "cjs",
  dts: false,
  minify: false,
  deps: { alwaysBundle: [/^@previewer\/core(?:\/|$)/] },
  outputOptions: { entryFileNames: filename, codeSplitting: false },
  banner: {
    js: `// ==UserScript==
// @name         WeiboPreviewer
// @namespace    https://github.com/LolipopJ/PixivPreviewerL
// @version      ${pkg.version}
// @description  ${pkg.description}
// @description:zh-CN  悬浮预览并下载微博原图。
// @author       ${pkg.author}
// @license      ${pkg.license}
// @homepageURL  https://github.com/LolipopJ/PixivPreviewerL/tree/master/apps/weibo
// @supportURL   ${pkg.bugs.url}
// @icon         https://weibo.com/favicon.ico
// @compatible   chrome 107+
// @updateURL    ${updateUrl}
// @downloadURL  ${updateUrl}
// @match        https://weibo.com/*
// @match        https://www.weibo.com/*
// @run-at       document-start
// @noframes
// @grant        unsafeWindow
// @grant        window.onurlchange
// @grant        GM_registerMenuCommand
// @grant        GM_getValues
// @grant        GM_setValues
// @grant        GM_addValueChangeListener
// @grant        GM_listValues
// @grant        GM_deleteValues
// @grant        GM_xmlhttpRequest
// @grant        GM_download
// @connect      sinaimg.cn
// @connect      sina.cn
// @connect      weibo.com
// @connect      weibo.cn
// @connect      weibocdn.com
// ==/UserScript==
`,
  },
});
