import { defineConfig } from "tsdown";

import pkg from "./package.json" with { type: "json" };

const filename = "x-previewer.user.js";
const updateUrl =
  "https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/x/dist/" +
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
// @name         XPreviewer
// @namespace    https://github.com/LolipopJ/XPreviewer
// @version      ${pkg.version}
// @description  ${pkg.description}
// @description:zh-CN  悬浮预览并下载 X 推文原图。
// @author       ${pkg.author}
// @license      ${pkg.license}
// @homepageURL  https://github.com/LolipopJ/PixivPreviewerL/tree/master/apps/x
// @supportURL   ${pkg.bugs.url}
// @icon         https://abs.twimg.com/favicons/twitter.3.ico
// @compatible   chrome 107+
// @updateURL    ${updateUrl}
// @downloadURL  ${updateUrl}
// @match        https://x.com/*
// @match        https://twitter.com/*
// @match        https://mobile.twitter.com/*
// @match        https://pbs.twimg.com/media/*
// @run-at       document-start
// @noframes
// @grant        unsafeWindow
// @grant        window.onurlchange
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_getValues
// @grant        GM_setValues
// @grant        GM_addValueChangeListener
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_xmlhttpRequest
// @grant        GM_download
// @connect      pbs.twimg.com
// ==/UserScript==
`,
  },
});
