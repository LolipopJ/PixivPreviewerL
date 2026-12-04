import { defineConfig } from "tsdown";

import workspace from "../../package.json" with { type: "json" };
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
// @name                Weibo Previewer
// @name:zh-CN          微博图片预览器
// @name:zh-TW          微博圖片預覽器
// @name:ja             Weibo Previewer
// @name:ko             Weibo Previewer
// @name:ru             Weibo Previewer
// @name:de             Weibo Previewer
// @name:fr             Weibo Previewer
// @namespace           ${pkg.homepage}
// @version             ${workspace.version}
// @description         ${pkg.description}
// @description:zh-CN   悬浮预览并下载微博原图。
// @description:zh-TW   懸浮預覽並下載微博原圖。
// @description:ja      Weibo の投稿写真をホバーでプレビューし、原寸画像をダウンロード。
// @description:ko      Weibo 게시물 사진을 마우스 오버로 미리보고 원본 이미지를 다운로드합니다.
// @description:ru      Предпросмотр и скачивание оригинальных фото из постов Weibo при наведении.
// @description:de      Fotos aus Weibo-Beiträgen per Hover ansehen und im Original herunterladen.
// @description:fr      Aperçu et téléchargement des photos originales des posts Weibo au survol.
// @author              ${pkg.author}
// @license             ${pkg.license}
// @homepageURL         ${pkg.homepage}
// @supportURL          ${pkg.bugs.url}
// @icon                https://weibo.com/favicon.ico
// @compatible          chrome 107+
// @updateURL           ${updateUrl}
// @downloadURL         ${updateUrl}
// @match               https://weibo.com/*
// @match               https://www.weibo.com/*
// @run-at              document-start
// @noframes
// @grant               unsafeWindow
// @grant               window.onurlchange
// @grant               GM_registerMenuCommand
// @grant               GM_getValues
// @grant               GM_setValues
// @grant               GM_addValueChangeListener
// @grant               GM_listValues
// @grant               GM_deleteValues
// @grant               GM_xmlhttpRequest
// @grant               GM_download
// @connect             sinaimg.cn
// @connect             sina.cn
// @connect             weibo.com
// @connect             weibo.cn
// @connect             weibocdn.com
// ==/UserScript==
`,
  },
});
