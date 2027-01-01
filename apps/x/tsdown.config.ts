import { defineConfig } from "tsdown";

import workspace from "../../package.json" with { type: "json" };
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
// @name                X Previewer
// @name:zh-CN          X 图片预览器
// @name:zh-TW          X 圖片預覽器
// @name:ja             X Previewer
// @name:ko             X Previewer
// @name:ru             X Previewer
// @name:de             X Previewer
// @name:fr             X Previewer
// @namespace           ${pkg.homepage}
// @version             ${workspace.version}
// @description         ${pkg.description}
// @description:zh-CN   悬浮预览并下载 X 推文原图。
// @description:zh-TW   懸浮預覽並下載 X 推文原圖。
// @description:ja      X の投稿写真をホバーでプレビューし、原寸画像をダウンロード。
// @description:ko      X 게시물 사진을 마우스 오버로 미리보고 원본 이미지를 다운로드합니다.
// @description:ru      Предпросмотр и скачивание оригинальных фото из постов X при наведении.
// @description:de      Fotos aus X-Beiträgen per Hover ansehen und im Original herunterladen.
// @description:fr      Aperçu et téléchargement des photos originales des posts X au survol.
// @author              ${pkg.author}
// @license             ${pkg.license}
// @namespace           ${pkg.homepage}
// @supportURL          ${pkg.bugs.url}
// @icon                https://abs.twimg.com/favicons/twitter.3.ico
// @compatible          chrome 107+
// @updateURL           ${updateUrl}
// @downloadURL         ${updateUrl}
// @match               https://x.com/*
// @match               https://twitter.com/*
// @match               https://mobile.twitter.com/*
// @match               https://pbs.twimg.com/media/*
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
// @grant               GM_getResourceText
// @grant               GM_xmlhttpRequest
// @grant               GM_download
// @connect             pbs.twimg.com
// @connect             video.twimg.com
// @resource            gifenc https://cdn.jsdelivr.net/npm/gifenc@${pkg.devDependencies["@bbrc-studios/gifenc"]}/dist/gifenc.min.js
// @require             data:text/javascript,exports%3Dwindow.__xPreviewerGifenc%3D%7B%7D
// @require             https://cdn.jsdelivr.net/npm/gifenc@${pkg.devDependencies["@bbrc-studios/gifenc"]}/dist/gifenc.min.js
// ==/UserScript==
`,
  },
});
