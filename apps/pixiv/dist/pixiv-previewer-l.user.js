// ==UserScript==
// @name                Pixiv Previewer L
// @name:zh-CN          Pixiv Previewer L
// @name:zh-TW          Pixiv Previewer L
// @name:ja             Pixiv Previewer L
// @name:ko             Pixiv Previewer L
// @name:ru             Pixiv Previewer L
// @name:de             Pixiv Previewer L
// @name:fr             Pixiv Previewer L
// @namespace           https://github.com/LolipopJ/PixivPreviewerL/tree/master/apps/pixiv
// @version             2026.1231.0
// @description         Pixiv userscript to preview illustrations, manga, and Ugoira on hover. Supports sorting by bookmarks, original image downloads with progress tracking, hiding bookmarked artworks, and local tag management.
// @description:zh-CN   Pixiv 油猴脚本。鼠标悬停即可预览插画、漫画和动图。支持按收藏数排序、原图下载与进度追踪、隐藏已收藏作品和本地标签管理。
// @description:zh-TW   Pixiv 油猴腳本。滑鼠懸停即可預覽插畫、漫畫與動圖。支援依收藏數排序、原圖下載與進度追蹤、隱藏已收藏作品和本地標籤管理。
// @description:ja      pixiv ユーザースクリプト。ホバーでイラスト・マンガ・うごイラをプレビュー。ブックマーク数順の並べ替え、原寸画像のダウンロードと進捗管理、ブックマーク済み作品の非表示、ローカルタグ管理に対応。
// @description:ko      픽시브 유저스크립트. 마우스 오버로 일러스트·만화·우고이라를 미리보기. 북마크 수순 정렬, 원본 이미지 다운로드 및 진행률 추적, 북마크한 작품 숨기기, 로컬 태그 관리 지원.
// @description:ru      Пользовательский скрипт для Pixiv: предпросмотр иллюстраций, манги и угоира при наведении. Поддерживает сортировку по закладкам, скачивание оригиналов с отслеживанием прогресса, скрытие добавленных в закладки работ и локальное управление тегами.
// @description:de      Pixiv-Userscript für die Vorschau von Illustrationen, Manga und Ugoira beim Überfahren mit der Maus. Unterstützt Sortierung nach Lesezeichen, Original-Downloads mit Fortschrittsverfolgung, Ausblenden gespeicherter Werke und lokale Tag-Verwaltung.
// @description:fr      Script utilisateur Pixiv pour prévisualiser illustrations, mangas et ugoira au survol. Prend en charge le tri par favoris, le téléchargement d'images originales avec suivi de progression, le masquage des œuvres en favoris et la gestion locale des tags.
// @author              Ocrosoft, LolipopJ
// @license             GPL-3.0-only
// @homepageURL         https://github.com/LolipopJ/PixivPreviewerL/tree/master/apps/pixiv
// @supportURL          https://github.com/LolipopJ/PixivPreviewerL/issues
// @updateURL           https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/pixiv/dist/pixiv-previewer-l.user.js
// @downloadURL         https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/pixiv/dist/pixiv-previewer-l.user.js
// @compatible          chrome 107+
// @match               *://www.pixiv.net/*
// @grant               GM_getValues
// @grant               GM_setValues
// @grant               GM_listValues
// @grant               GM_deleteValues
// @grant               GM_addValueChangeListener
// @grant               window.onurlchange
// @grant               GM_registerMenuCommand
// @grant               GM.xmlHttpRequest
// @grant               GM_xmlhttpRequest
// @grant               GM_download
// @connect             i.pximg.net
// @grant               unsafeWindow
// @icon                https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=32&url=https://www.pixiv.net
// @icon64              https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=64&url=https://www.pixiv.net
// @require             https://update.greasyfork.org/scripts/515994/1478507/gh_2215_make_GM_xhr_more_parallel_again.js
// @require             https://code.jquery.com/jquery-4.0.0.min.js
// @require             https://code.jquery.com/jquery-migrate-4.0.2.min.js
// @require             data:text/javascript,exports%3Dwindow.__pixivPreviewerGifenc%3D%7B%7D
// @require             https://cdn.jsdelivr.net/npm/fflate@0.8.3/umd/index.min.js
// @require             https://cdn.jsdelivr.net/npm/gifenc@1.0.3/dist/gifenc.min.js
// @run-at              document-start
// ==/UserScript==
// ../../packages/core/src/infra/dom.ts
function onDomReady(callback, doc = document) {
	if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", callback, { once: true });
	else callback();
}
/**
* 注入页面级样式。
* `document-start` 阶段 `<head>` 可能尚未创建，此时推迟到 DOM 就绪再注入。
* 传入 `id` 时重复调用只会注入一次。
*/
function injectStyle(css, id, doc = document) {
	const insert = () => {
		const container = doc.head;
		if (!container) return false;
		const style = doc.createElement("style");
		style.type = "text/css";
		if (id) style.id = id;
		style.textContent = css;
		container.appendChild(style);
		return true;
	};
	if (id && doc.getElementById(id)) return;
	if (insert()) return;
	onDomReady(() => {
		if (id && doc.getElementById(id)) return;
		insert();
	}, doc);
}
function addShadowStyle(root, css) {
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(css);
	root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
}

// ../../packages/core/src/host/index.ts
const dockButtonStyle = `
  [hidden] { display: none !important; }
  .dock { display: flex; flex-direction: var(--dock-direction, column); }
  .dock-button {
    position: relative; box-sizing: border-box; display: flex;
    align-items: center; justify-content: center; width: 48px; height: 48px;
    margin-top: 5px; padding: 0; border: 0; border-radius: 50%;
    background: rgba(0, 0, 0, .55); color: #fff; cursor: pointer;
    pointer-events: auto;
  }
  .dock-button:hover { background: rgba(0, 0, 0, .75); }
  .dock-button:disabled { opacity: .45; cursor: default; }
  .dock-button:disabled:hover { background: rgba(0, 0, 0, .55); }
  .dock-button:focus-visible { outline: 3px solid #0096fa; outline-offset: 3px; }
  .dock-button svg { display: block; width: 24px; height: 24px; }
  .dock-button[aria-busy="true"] svg { animation: pp-toolbar-pulse 1s ease-in-out infinite; }
  @keyframes pp-toolbar-pulse { 50% { opacity: .35; } }
  @media (prefers-reduced-motion: reduce) {
    .dock-button[aria-busy="true"] svg { animation: none; }
  }
`;
const pageHostStyle = `
  :host {
    all: initial !important;
    display: block !important;
    position: fixed !important;
    inset: 0 !important;
    z-index: 2147483647 !important;
    pointer-events: none !important;
    color-scheme: inherit !important;
    font: inherit !important;
  }
  ${dockButtonStyle}
  .dock {
    position: fixed;
    right: var(--dock-right, 28px);
    bottom: var(--dock-bottom, 96px);
    z-index: 10000;
  }
`;
const inlineDockStyle = `
  :host {
    all: initial;
    display: block;
    color-scheme: inherit;
    font: inherit;
  }
  ${dockButtonStyle}
  .dock { position: relative; }
`;
function labelButton(button, label) {
	button.title = label;
	button.setAttribute("aria-label", label);
}
const hosts = /* @__PURE__ */ new WeakMap();
const svgIconPattern = /^\s*(?:<\?xml[\s\S]*?\?>\s*)?<svg[\s>]/i;
function createUiHost(doc = document, options = {}) {
	const existing = hosts.get(doc);
	if (existing?.root.host.isConnected) return existing;
	const element = doc.createElement("div");
	const root = element.attachShadow({ mode: "open" });
	const dock = doc.createElement("div");
	dock.className = "dock";
	if (options.dockDirection) {
		element.dataset.dockDirection = options.dockDirection;
		dock.style.setProperty("--dock-direction", options.dockDirection === "vertical" ? "column" : "row");
	}
	if (options.dockOffset?.right !== void 0) element.style.setProperty("--dock-right", options.dockOffset.right + "px");
	if (options.dockOffset?.bottom !== void 0) element.style.setProperty("--dock-bottom", options.dockOffset.bottom + "px");
	addShadowStyle(root, pageHostStyle);
	let dockRoot = root;
	if (options.dockMount) {
		dockRoot = options.dockMount.shadowRoot ?? options.dockMount.attachShadow({ mode: "open" });
		addShadowStyle(dockRoot, inlineDockStyle);
		dockRoot.append(dock);
	} else root.append(dock);
	doc.body.append(element);
	const host = {
		root,
		dockRoot,
		addDockButton(label, icon) {
			const button = doc.createElement("button");
			button.type = "button";
			button.className = "dock-button";
			if (typeof icon === "object" || typeof icon === "string" && svgIconPattern.test(icon)) {
				button.innerHTML = typeof icon === "string" ? icon : icon.html;
				button.querySelector("svg")?.setAttribute("aria-hidden", "true");
			} else button.textContent = icon;
			labelButton(button, label);
			dock.append(button);
			return button;
		}
	};
	hosts.set(doc, host);
	return host;
}

// ../../packages/core/src/infra/format.ts
function formatBytes(bytes) {
	const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
	if (safe < 1024) return `${safe} B`;
	if (safe < 1048576) return `${(safe / 1024).toFixed(1)} KB`;
	return `${(safe / 1048576).toFixed(1)} MB`;
}

// ../../packages/core/src/infra/navigation.ts
const listenersByPage = /* @__PURE__ */ new WeakMap();
const installedPages = /* @__PURE__ */ new WeakSet();
function install$1(page, listeners) {
	if (installedPages.has(page)) return;
	installedPages.add(page);
	let previous = page.location.href;
	const notify = () => {
		const current = page.location.href;
		if (current === previous) return;
		previous = current;
		for (const listener of [...listeners]) try {
			listener();
		} catch (error) {
			console.error("[Previewer] URL change listener failed:", error);
		}
	};
	for (const method of ["pushState", "replaceState"]) {
		const original = page.history[method];
		page.history[method] = function(...args) {
			original.apply(this, args);
			notify();
		};
	}
	page.addEventListener("popstate", notify);
	page.addEventListener("urlchange", notify);
}
/** 监听 SPA 路由变化：History API、popstate 与 Tampermonkey 的 urlchange。 */
function onUrlChange(callback, page = window) {
	let listeners = listenersByPage.get(page);
	if (!listeners) {
		listeners = /* @__PURE__ */ new Set();
		listenersByPage.set(page, listeners);
	}
	install$1(page, listeners);
	listeners.add(callback);
	return () => {
		listeners.delete(callback);
	};
}

// ../../packages/core/src/infra/logger.ts
function createLogger(name) {
	const prefix = "%c " + name;
	const base = "color:#333 ;background-color: #fff";
	return {
		v(...values) {
			console.log(prefix + " [VERBOSE] ", base, ...values);
		},
		i(...values) {
			console.info(prefix + " [INFO] ", base + ";", ...values);
		},
		w(...values) {
			console.warn(prefix + " [WARNING] ", "color:#111 ;background-color:#ffa500;", ...values);
		},
		e(...values) {
			console.error(prefix + " [ERROR] ", "color:#111 ;background-color:#ff0000;", ...values);
		},
		d(...values) {
			console.log(prefix + " [DATA] ", base, ...values);
		}
	};
}

// ../../packages/core/src/host/icons.ts
const downloadIcon = `<svg aria-hidden="true" focusable="false" t="1742281193586"
     class="icon"
     viewBox="0 0 1024 1024"
     version="1.1"
     xmlns="http://www.w3.org/2000/svg"
     p-id="24408"
     width="10"
     height="10">
    <path d="M1024 896v128H0v-320h128v192h768v-192h128v192zM576 554.688L810.688 320 896 405.312l-384 384-384-384L213.312 320 448 554.688V0h128v554.688z"
          fill="currentColor"
          p-id="24409" />
</svg>`;
const hideFavoritesIcon = `<svg aria-hidden="true" focusable="false"
  xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <path
    d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"
  />
  <path d="M3 3 21 21" />
</svg>`;
const loadingIcon = `<svg aria-hidden="true" focusable="false" t="1742282291278"
     class="icon"
     viewBox="0 0 1024 1024"
     version="1.1"
     xmlns="http://www.w3.org/2000/svg"
     p-id="38665"
     width="48"
     height="48">
    <path d="M988 548c-19.9 0-36-16.1-36-36 0-59.4-11.6-117-34.6-171.3a440.45 440.45 0 0 0-94.3-139.9 437.71 437.71 0 0 0-139.9-94.3C629 83.6 571.4 72 512 72c-19.9 0-36-16.1-36-36s16.1-36 36-36c69.1 0 136.2 13.5 199.3 40.3C772.3 66 827 103 874 150c47 47 83.9 101.8 109.7 162.7 26.7 63.1 40.2 130.2 40.2 199.3 0.1 19.9-16 36-35.9 36z"
          p-id="38666"
          fill="#1296db" />
</svg>`;
const pageIcon = `<svg aria-hidden="true" focusable="false" viewBox="0 0 10 10"
     width="10"
     height="10">
    <path d="M 8 3 C 8.55228 3 9 3.44772 9 4 L 9 9 C 9 9.55228 8.55228 10 8 10 L 3 10 C 2.44772 10 2 9.55228 2 9 L 6 9 C 7.10457 9 8 8.10457 8 7 L 8 3 Z M 1 1 L 6 1 C 6.55228 1 7 1.44772 7 2 L 7 7 C 7 7.55228 6.55228 8 6 8 L 1 8 C 0.447715 8 0 7.55228 0 7 L 0 2 C 0 1.44772 0.447715 1 1 1 Z"
          fill="currentColor" />
</svg>`;
const restoreDefaultIcon = `<svg
  xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
  <path d="M3 3v5h5" />
  <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
</svg>`;
const retryIcon = `<svg
  xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
  <path d="M3 3v5h5" />
</svg>`;
const stopIcon = `<svg
  xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  <rect x="5" y="5" width="14" height="14" rx="2" />
</svg>`;
const trashIcon = `<svg
  xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
</svg>`;
const fullscreenIcon = `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"
     width="12"
     height="12"
     fill="none"
     stroke="currentColor"
     stroke-width="2"
     stroke-linecap="round"
     stroke-linejoin="round">
    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
</svg>`;
const exitFullscreenIcon = `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"
     width="12"
     height="12"
     fill="none"
     stroke="currentColor"
     stroke-width="2"
     stroke-linecap="round"
     stroke-linejoin="round">
    <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
</svg>`;
const undoIcon = `<svg
  xmlns="http://www.w3.org/2000/svg"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  <path d="M9 14 4 9l5-5" />
  <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
</svg>`;
const favoriteInactiveIcon = `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"
     width="13"
     height="13"
     fill="currentColor">
    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
</svg>`;
const favoriteActiveIcon = `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"
     width="13"
     height="13"
     fill="none">
    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"
          fill="#ff3b5c"
          stroke="#ffffff"
          stroke-width="1.6"
          stroke-linejoin="round" />
    <path d="M8.6 7.2a2.5 2.5 0 0 0-2.6 2"
          stroke="rgba(255, 255, 255, 0.72)"
          stroke-width="1.5"
          stroke-linecap="round" />
    <circle cx="17.4" cy="7.8" r="0.85" fill="rgba(255, 255, 255, 0.35)" />
</svg>`;

// ../../packages/core/src/infra/debounce.ts
function debounce(func, delay = 100, options = {}) {
	let timeout = null;
	let maxTimeout = null;
	let latestArgs;
	const clearTimers = () => {
		if (timeout !== null) {
			clearTimeout(timeout);
			timeout = null;
		}
		if (maxTimeout !== null) {
			clearTimeout(maxTimeout);
			maxTimeout = null;
		}
	};
	const invoke = () => {
		const args = latestArgs;
		latestArgs = void 0;
		clearTimers();
		if (args) func(...args);
	};
	const debounced = function(...args) {
		latestArgs = args;
		if (timeout !== null) clearTimeout(timeout);
		const wait = typeof delay === "function" ? delay() : delay;
		timeout = setTimeout(invoke, wait);
		if (options.maxWait !== void 0 && maxTimeout === null) {
			const maxWait = typeof options.maxWait === "function" ? options.maxWait() : options.maxWait;
			if (Number.isFinite(maxWait) && maxWait >= 0) maxTimeout = setTimeout(invoke, maxWait);
		}
	};
	debounced.cancel = () => {
		latestArgs = void 0;
		clearTimers();
	};
	debounced.isPending = () => timeout !== null || maxTimeout !== null;
	return debounced;
}
function rafThrottle(func, host = globalThis, options = {}) {
	let frame = null;
	let pendingTrailing = false;
	let latestArgs;
	const run = () => {
		frame = null;
		if (!pendingTrailing) return;
		const args = latestArgs;
		latestArgs = void 0;
		pendingTrailing = false;
		if (args) func(...args);
	};
	const throttled = function(...args) {
		const raf = host?.requestAnimationFrame;
		if (typeof raf !== "function") {
			func(...args);
			return;
		}
		if (options.leading && frame === null) {
			frame = raf.call(host, run);
			try {
				func(...args);
			} catch (error) {
				throttled.cancel();
				throw error;
			}
			return;
		}
		latestArgs = args;
		pendingTrailing = true;
		if (frame === null) frame = raf.call(host, run);
	};
	throttled.cancel = () => {
		if (frame !== null && typeof host?.cancelAnimationFrame === "function") host.cancelAnimationFrame(frame);
		frame = null;
		pendingTrailing = false;
		latestArgs = void 0;
	};
	throttled.isPending = () => frame !== null;
	return throttled;
}

// ../../packages/core/src/settings/store.ts
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
function isColorTiersValue(value) {
	return typeof value === "object" && value !== null && "tiers" in value && "overflowColor" in value && Array.isArray(value.tiers) && typeof value.overflowColor === "string";
}
function valuesEqual(a, b) {
	if (Object.is(a, b)) return true;
	if (!isColorTiersValue(a) || !isColorTiersValue(b)) return false;
	if (a.overflowColor !== b.overflowColor) return false;
	if (a.tiers.length !== b.tiers.length) return false;
	return a.tiers.every((tier, index) => tier.max === b.tiers[index].max && tier.color === b.tiers[index].color);
}
function parseHexColor(value) {
	if (typeof value !== "string") return null;
	const trimmed = value.trim();
	return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}
function parseTierMax(value) {
	let numberValue;
	if (typeof value === "string") {
		const trimmed = value.trim();
		if (!trimmed) return {
			ok: false,
			error: "errRequired"
		};
		numberValue = Number(trimmed);
		if (!Number.isFinite(numberValue)) return {
			ok: false,
			error: "errNumber"
		};
	} else if (typeof value === "number") {
		if (!Number.isFinite(value)) return {
			ok: false,
			error: "errNumber"
		};
		numberValue = value;
	} else return {
		ok: false,
		error: "errNumber"
	};
	if (!Number.isInteger(numberValue)) return {
		ok: false,
		error: "errInteger"
	};
	if (numberValue < 0) return {
		ok: false,
		error: "errNonNegative"
	};
	return {
		ok: true,
		value: numberValue
	};
}
function parseColorTiers(value) {
	if (typeof value !== "object" || value === null) return {
		ok: false,
		error: "errRequired"
	};
	const candidate = value;
	const overflowColor = parseHexColor(candidate.overflowColor);
	if (!overflowColor) return {
		ok: false,
		error: "errColor"
	};
	if (!Array.isArray(candidate.tiers)) return {
		ok: false,
		error: "errRequired"
	};
	const tiers = [];
	let prevMax;
	for (const item of candidate.tiers) {
		if (typeof item !== "object" || item === null) return {
			ok: false,
			error: "errRequired"
		};
		const raw = item;
		const color = parseHexColor(raw.color);
		if (!color) return {
			ok: false,
			error: "errColor"
		};
		const parsedMax = parseTierMax(raw.max);
		if (!parsedMax.ok) return parsedMax;
		if (prevMax !== void 0 && parsedMax.value <= prevMax) return {
			ok: false,
			error: "errThresholdOrder"
		};
		prevMax = parsedMax.value;
		tiers.push(Object.freeze({
			max: parsedMax.value,
			color
		}));
	}
	return {
		ok: true,
		value: Object.freeze({
			tiers: Object.freeze(tiers),
			overflowColor
		})
	};
}
function parseField(field, value, isUnlimited) {
	if (field.kind === "color-tiers") return parseColorTiers(value);
	if (field.kind === "boolean") return typeof value === "boolean" ? {
		ok: true,
		value
	} : {
		ok: false,
		error: "errOption"
	};
	if (field.kind === "text") {
		if (typeof value !== "string") return {
			ok: false,
			error: "errRequired"
		};
		return field.parse ? field.parse(value) : {
			ok: true,
			value
		};
	}
	if (field.kind === "select") {
		const match = field.options.find((option) => option.value === value);
		return match ? {
			ok: true,
			value: match.value
		} : {
			ok: false,
			error: "errOption"
		};
	}
	if (value === null) return field.allowNullUnlimited ? {
		ok: true,
		value: null
	} : {
		ok: false,
		error: "errRequired"
	};
	let numberValue;
	if (typeof value === "string") {
		const trimmed = value.trim();
		if (!trimmed || field.allowNullUnlimited && isUnlimited?.(trimmed)) return field.allowNullUnlimited ? {
			ok: true,
			value: null
		} : {
			ok: false,
			error: "errRequired"
		};
		const raw = Number(trimmed);
		if (!Number.isFinite(raw)) return {
			ok: false,
			error: "errNumber"
		};
		const scale = field.scale ?? 1;
		numberValue = Number((raw * scale).toPrecision(12));
	} else if (typeof value === "number") {
		if (!Number.isFinite(value)) return {
			ok: false,
			error: "errNumber"
		};
		numberValue = value;
	} else return {
		ok: false,
		error: "errNumber"
	};
	if (field.integer && !Number.isInteger(numberValue)) return {
		ok: false,
		error: "errInteger"
	};
	if (field.exclusiveMin !== void 0 && numberValue <= field.exclusiveMin) return {
		ok: false,
		error: field.exclusiveMin === 0 ? "errPositive" : "errMin"
	};
	if (field.min !== void 0 && numberValue < field.min) return {
		ok: false,
		error: field.min === 0 ? "errNonNegative" : "errMin"
	};
	if (field.max !== void 0 && numberValue > field.max) return {
		ok: false,
		error: "errMax"
	};
	return {
		ok: true,
		value: numberValue
	};
}
function formatSettingInput(field, value) {
	if (field.kind === "boolean") return Boolean(value);
	if (field.kind === "number") {
		if (value === null) return "";
		if (typeof value === "number") {
			const scale = field.scale ?? 1;
			return String(Number((value / scale).toPrecision(12)));
		}
		return String(value ?? "");
	}
	return String(value ?? "");
}
function composeSettingsSchema(fields, crossValidate, isUnlimited) {
	const entries = fields.map((field) => [field.key, field.defaultValue]);
	const keys = new Set(entries.map(([key]) => key));
	if (keys.size !== fields.length || keys.has("version")) throw new Error("Settings require unique field keys separate from version metadata.");
	return {
		fields,
		defaults: Object.freeze(Object.fromEntries(entries)),
		isUnlimited,
		read(values) {
			return Object.freeze(Object.fromEntries(fields.map((field) => {
				const parsedValue = parseField(field, values[field.key], isUnlimited);
				return [field.key, parsedValue.ok ? parsedValue.value : field.defaultValue];
			})));
		},
		validate(input, previous) {
			const parsedValues = {};
			let errors = {};
			for (const field of fields) {
				const parsedValue = parseField(field, input[field.key], isUnlimited);
				if (!parsedValue.ok) {
					errors[field.key] = parsedValue.error;
					continue;
				}
				if (field.kind === "boolean" && field.beforeEnable && parsedValue.value === true && previous?.[field.key] !== true) {
					const guardError = field.beforeEnable();
					if (guardError) {
						errors[field.key] = guardError;
						continue;
					}
				}
				parsedValues[field.key] = parsedValue.value;
			}
			const values = parsedValues;
			if (!Object.keys(errors).length && crossValidate) errors = crossValidate(values);
			return Object.keys(errors).length ? {
				ok: false,
				errors
			} : {
				ok: true,
				values
			};
		}
	};
}
function createSettingsStore(namespace, schema) {
	const prefix = namespace + ".setting.";
	const changed = namespace + ".settings.changed";
	const paths = schema.fields.map(({ key }) => prefix + key);
	const listeners = /* @__PURE__ */ new Set();
	function read() {
		const stored = GM_getValues(paths);
		return schema.read(Object.fromEntries(schema.fields.map(({ key }) => [key, stored[prefix + key]])));
	}
	const fieldsByKey = new Map(schema.fields.map((field) => [field.key, field]));
	const at = (values, key) => values[key];
	let current = read();
	let lastChangeId;
	function refresh(source) {
		const next = read();
		if (schema.fields.every(({ key }) => valuesEqual(at(current, key), at(next, key)))) return;
		const prev = current;
		current = next;
		for (const listener of listeners) listener(next, prev, source);
	}
	GM_addValueChangeListener(changed, (_key, _old, newValue, remote) => {
		if (remote && newValue !== lastChangeId) refresh("remote");
	});
	function draft() {
		const edits = /* @__PURE__ */ new Map();
		return {
			get(key) {
				return edits.has(key) ? edits.get(key) : at(current, key);
			},
			set(key, value) {
				const field = fieldsByKey.get(key);
				if (!field) return;
				const parsedValue = parseField(field, value, schema.isUnlimited);
				if (parsedValue.ok && valuesEqual(parsedValue.value, at(current, key))) edits.delete(key);
				else edits.set(key, value);
			},
			dirty(key) {
				if (!edits.has(key)) return false;
				const field = fieldsByKey.get(key);
				if (!field) return false;
				const parsedValue = parseField(field, edits.get(key), schema.isUnlimited);
				return !parsedValue.ok || !valuesEqual(parsedValue.value, at(current, key));
			},
			isDefault(key) {
				const field = fieldsByKey.get(key);
				if (!field) return false;
				const parsedValue = parseField(field, edits.has(key) ? edits.get(key) : at(current, key), schema.isUnlimited);
				return parsedValue.ok && valuesEqual(parsedValue.value, at(schema.defaults, key));
			},
			restore(key) {
				if (Object.hasOwn(schema.defaults, key)) edits.set(key, at(schema.defaults, key));
			},
			undo: (key) => edits.delete(key),
			restoreAll() {
				for (const { key } of schema.fields) edits.set(key, at(schema.defaults, key));
			},
			save() {
				const patch = new Map(edits);
				return navigator.locks.request(changed, () => {
					const storedSnapshot = read();
					const result = schema.validate({
						...storedSnapshot,
						...Object.fromEntries(patch)
					}, storedSnapshot);
					if (!result.ok) return result;
					if (patch.size) {
						const stored = Object.fromEntries(Array.from(patch.keys(), (key) => [prefix + key, at(result.values, key)]));
						lastChangeId = crypto.randomUUID();
						GM_setValues({
							...stored,
							[changed]: lastChangeId
						});
					}
					for (const [key, value] of patch) if (valuesEqual(edits.get(key), value)) edits.delete(key);
					refresh("local");
					return { ok: true };
				});
			}
		};
	}
	return {
		get value() {
			return current;
		},
		fields: schema.fields,
		draft,
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		}
	};
}

// ../../packages/core/src/settings/controls.ts
function formatFieldLabel(field, i18n) {
	const key = field.label ?? field.key;
	if (!field.labelArgs?.length) return i18n.t(key);
	return i18n.format(key, ...field.labelArgs.map((arg) => i18n.t(arg)));
}
function formatFieldError(field, code, i18n) {
	if (field.kind === "number" && (code === "errMin" || code === "errMax")) {
		const bound = code === "errMin" ? field.min ?? field.exclusiveMin : field.max;
		if (bound !== void 0) {
			const displayBound = field.scale ? Number((bound / field.scale).toPrecision(12)) : bound;
			const formatted = field.unit ? `${displayBound} ${i18n.t(field.unit)}` : displayBound;
			return i18n.format(code, formatted);
		}
	}
	return i18n.t(code);
}
function readControlValue(field, input, i18n) {
	if (field.kind === "boolean") return "checked" in input ? input.checked : Boolean(input.value);
	if (field.kind === "number" && field.allowNullUnlimited) return input.value.trim().toLowerCase() === i18n.t("unlimited").toLowerCase() ? null : input.value;
	return input.value;
}
function writeControlValue(field, input, value) {
	if (field.kind === "boolean" && "checked" in input) {
		input.checked = value === true;
		return;
	}
	input.value = String(formatSettingInput(field, value));
}
function createSelectControl(doc, field, translate) {
	const select = doc.createElement("select");
	for (const choice of field.options) {
		const option = doc.createElement("option");
		option.value = choice.value;
		translate(option, choice.label);
		select.append(option);
	}
	return select;
}
function createBooleanControl(doc) {
	const input = doc.createElement("input");
	input.type = "checkbox";
	return input;
}
function createTextControl(doc, field, registerTranslation, i18n) {
	const input = doc.createElement("input");
	input.type = "text";
	if (field.placeholder) {
		const placeholderKey = field.placeholder;
		registerTranslation(() => {
			input.placeholder = i18n.t(placeholderKey);
		});
	}
	return input;
}
function createNumberControl(doc, field, registerTranslation, i18n) {
	const input = doc.createElement("input");
	input.type = "text";
	input.inputMode = field.integer ? "numeric" : "decimal";
	if (field.placeholder) {
		const placeholderKey = field.placeholder;
		registerTranslation(() => {
			input.placeholder = i18n.t(placeholderKey);
		});
	}
	return input;
}
const NEW_TIER_COLORS = [
	"#475569",
	"#15803d",
	"#1d4ed8",
	"#dc2626",
	"#9333ea",
	"#0284c7",
	"#d97706"
];
function normalizeDraftColorTiers(value, fallback) {
	if (typeof value === "object" && value !== null) {
		const candidate = value;
		if (Array.isArray(candidate.tiers)) return {
			tiers: candidate.tiers.map((item) => {
				const raw = item ?? {};
				return {
					max: typeof raw.max === "number" || typeof raw.max === "string" ? raw.max : "",
					color: typeof raw.color === "string" && /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color.toLowerCase() : NEW_TIER_COLORS[0]
				};
			}),
			overflowColor: typeof candidate.overflowColor === "string" && /^#[0-9a-f]{6}$/i.test(candidate.overflowColor) ? candidate.overflowColor.toLowerCase() : fallback.overflowColor
		};
	}
	return {
		tiers: fallback.tiers.map((tier) => ({ ...tier })),
		overflowColor: fallback.overflowColor
	};
}
function createColorTiersEditor(doc, field, registerTranslation, i18n, onCommit) {
	const container = doc.createElement("div");
	container.className = "pp-color-tiers";
	container.tabIndex = -1;
	const list = doc.createElement("div");
	list.className = "pp-color-tiers-list";
	const overflowRow = doc.createElement("div");
	overflowRow.className = "pp-color-tier-row pp-color-tier-overflow";
	const overflowColorInput = doc.createElement("input");
	overflowColorInput.type = "color";
	overflowColorInput.className = "pp-color-input";
	const overflowLabel = doc.createElement("span");
	overflowLabel.className = "pp-color-tier-overflow-label";
	overflowRow.append(overflowColorInput, overflowLabel);
	const addButton = doc.createElement("button");
	addButton.type = "button";
	addButton.className = "pp-color-tier-add";
	container.append(list, overflowRow, addButton);
	let state = {
		tiers: field.defaultValue.tiers.map((tier) => ({ ...tier })),
		overflowColor: field.defaultValue.overflowColor
	};
	function emit() {
		onCommit({
			tiers: state.tiers.map((tier) => ({ ...tier })),
			overflowColor: state.overflowColor
		});
	}
	const emitColor = rafThrottle(emit, doc.defaultView, { leading: true });
	function emitImmediate() {
		emitColor.cancel();
		emit();
	}
	function updateRowTranslations() {
		const pickerLabel = i18n.t("favoriteColorPicker");
		const thresholdLabel = i18n.t("favoriteColorThreshold");
		const removeLabel = i18n.t("favoriteColorRemoveTier");
		const unitText = field.unit ? i18n.t(field.unit) : void 0;
		for (const row of list.children) {
			const colorEl = row.querySelector(".pp-color-input");
			if (colorEl) colorEl.setAttribute("aria-label", pickerLabel);
			const maxEl = row.querySelector(".pp-color-tier-max");
			if (maxEl) maxEl.setAttribute("aria-label", thresholdLabel);
			const unitEl = row.querySelector(".pp-settings-unit");
			if (unitEl && unitText !== void 0) unitEl.textContent = unitText;
			const removeEl = row.querySelector(".pp-color-tier-remove");
			if (removeEl) {
				removeEl.title = removeLabel;
				removeEl.setAttribute("aria-label", removeLabel);
			}
		}
		const overflowText = i18n.t("favoriteColorOverflow");
		overflowColorInput.setAttribute("aria-label", overflowText);
		overflowLabel.textContent = overflowText;
		addButton.textContent = "+ " + i18n.t("favoriteColorAddTier");
	}
	function appendTierRow(tier, focusMax = false) {
		const tierRow = doc.createElement("div");
		tierRow.className = "pp-color-tier-row";
		const colorInput = doc.createElement("input");
		colorInput.type = "color";
		colorInput.className = "pp-color-input";
		colorInput.value = tier.color;
		colorInput.setAttribute("aria-label", i18n.t("favoriteColorPicker"));
		colorInput.addEventListener("input", () => {
			tier.color = colorInput.value.toLowerCase();
			emitColor();
		});
		const op = doc.createElement("span");
		op.className = "pp-color-tier-op";
		op.textContent = "≤";
		op.setAttribute("aria-hidden", "true");
		const maxInput = doc.createElement("input");
		maxInput.type = "text";
		maxInput.inputMode = "numeric";
		maxInput.className = "pp-color-tier-max";
		maxInput.value = String(tier.max);
		maxInput.setAttribute("aria-label", i18n.t("favoriteColorThreshold"));
		maxInput.addEventListener("input", () => {
			tier.max = maxInput.value;
			emitImmediate();
		});
		const removeButton = doc.createElement("button");
		removeButton.type = "button";
		removeButton.className = "pp-color-tier-remove";
		removeButton.textContent = "×";
		const removeLabel = i18n.t("favoriteColorRemoveTier");
		removeButton.title = removeLabel;
		removeButton.setAttribute("aria-label", removeLabel);
		removeButton.addEventListener("click", () => {
			const index = state.tiers.indexOf(tier);
			if (index !== -1) state.tiers.splice(index, 1);
			tierRow.remove();
			emitImmediate();
		});
		tierRow.append(colorInput, op, maxInput);
		if (field.unit) {
			const unitEl = doc.createElement("span");
			unitEl.className = "pp-settings-unit";
			unitEl.textContent = i18n.t(field.unit);
			tierRow.append(unitEl);
		}
		tierRow.append(removeButton);
		list.append(tierRow);
		if (focusMax) maxInput.focus();
	}
	overflowColorInput.addEventListener("input", () => {
		state.overflowColor = overflowColorInput.value.toLowerCase();
		emitColor();
	});
	addButton.addEventListener("click", () => {
		const last = state.tiers[state.tiers.length - 1];
		const lastNum = last !== void 0 ? Number(String(last.max).trim()) : NaN;
		const tier = {
			max: Number.isInteger(lastNum) && lastNum >= 0 ? lastNum > 0 ? lastNum * 2 : 100 : 1e3,
			color: NEW_TIER_COLORS[state.tiers.length % NEW_TIER_COLORS.length]
		};
		state.tiers.push(tier);
		appendTierRow(tier, true);
		emitImmediate();
	});
	registerTranslation(updateRowTranslations);
	return {
		element: container,
		write(value) {
			emitColor.cancel();
			state = normalizeDraftColorTiers(value, field.defaultValue);
			list.replaceChildren();
			for (const tier of state.tiers) appendTierRow(tier);
			overflowColorInput.value = state.overflowColor;
		}
	};
}
function createScalarFieldInput(doc, field, translate, registerTranslation, i18n) {
	switch (field.kind) {
		case "select": return createSelectControl(doc, field, translate);
		case "boolean": return createBooleanControl(doc);
		case "text": return createTextControl(doc, field, registerTranslation, i18n);
		case "number": return createNumberControl(doc, field, registerTranslation, i18n);
	}
}
function renderSettingFieldRow({ doc, root, field, i18n, translate, registerTranslation, getSession, onClearStatus, onSyncAdvancedState }) {
	const row = doc.createElement("div");
	row.className = "pp-settings-field";
	row.dataset.control = field.kind;
	row.dataset.settingKey = field.key;
	const mainRow = doc.createElement("div");
	mainRow.className = "pp-settings-row";
	const label = doc.createElement("label");
	label.className = "pp-settings-label";
	registerTranslation(() => {
		label.textContent = formatFieldLabel(field, i18n);
	});
	let colorTiersEditor;
	let input;
	if (field.kind === "color-tiers") {
		colorTiersEditor = createColorTiersEditor(doc, field, registerTranslation, i18n, (next) => {
			getSession()?.set(field.key, next);
			clearError();
			onClearStatus();
			syncRowState();
		});
		input = colorTiersEditor.element;
	} else input = createScalarFieldInput(doc, field, translate, registerTranslation, i18n);
	input.id = "pp-setting-" + field.key;
	if (field.kind !== "color-tiers") label.htmlFor = input.id;
	const control = doc.createElement("div");
	control.className = "pp-settings-control";
	if (field.kind !== "color-tiers") {
		control.append(input);
		if (field.kind === "number" && field.unit) {
			const unitEl = doc.createElement("span");
			unitEl.className = "pp-settings-unit";
			translate(unitEl, field.unit);
			control.append(unitEl);
		}
	}
	let descEl;
	if (field.description) {
		descEl = doc.createElement("div");
		descEl.id = input.id + "-desc";
		descEl.className = "pp-settings-desc";
		translate(descEl, field.description);
	}
	const error = doc.createElement("div");
	error.id = input.id + "-error";
	error.className = "pp-settings-error";
	error.hidden = true;
	const baseDescribedBy = descEl?.id;
	if (baseDescribedBy) input.setAttribute("aria-describedby", baseDescribedBy);
	const entry = {
		field,
		input,
		error,
		errorCode: void 0,
		syncInput,
		refreshError() {
			if (!entry.errorCode) return;
			error.textContent = formatFieldError(field, entry.errorCode, i18n);
		}
	};
	function clearError() {
		entry.errorCode = void 0;
		error.hidden = true;
		error.textContent = "";
		input.removeAttribute("aria-invalid");
		if (baseDescribedBy) input.setAttribute("aria-describedby", baseDescribedBy);
		else input.removeAttribute("aria-describedby");
	}
	function syncRowState() {
		const session = getSession();
		if (!session) return;
		const dirty = session.dirty(field.key);
		const isDefault = session.isDefault(field.key);
		if (dirty) row.dataset.modified = "true";
		else row.removeAttribute("data-modified");
		restore.hidden = isDefault;
		undo.hidden = !dirty;
		undo.disabled = !dirty;
		onSyncAdvancedState();
	}
	function syncInput() {
		const session = getSession();
		if (!session) return;
		if (colorTiersEditor) colorTiersEditor.write(session.get(field.key));
		else writeControlValue(field, input, session.get(field.key));
		syncRowState();
	}
	function iconButton(key, ariaLabelKey, icon, action) {
		const node = doc.createElement("button");
		node.type = "button";
		node.className = "pp-settings-icon-btn";
		node.innerHTML = icon;
		registerTranslation(() => {
			node.title = i18n.t(key);
			node.setAttribute("aria-label", i18n.format(ariaLabelKey, formatFieldLabel(field, i18n)));
		});
		node.addEventListener("click", action);
		return node;
	}
	const restore = iconButton("restore", "restoreField", restoreDefaultIcon, () => {
		const wasFocused = root.activeElement === restore;
		getSession()?.restore(field.key);
		clearError();
		onClearStatus();
		syncInput();
		if (wasFocused && restore.hidden) input.focus();
	});
	const undo = iconButton("undo", "undoField", undoIcon, () => {
		const wasFocused = root.activeElement === undo;
		getSession()?.undo(field.key);
		clearError();
		onClearStatus();
		syncInput();
		if (wasFocused && undo.hidden) input.focus();
	});
	undo.classList.add("pp-settings-revert-one");
	control.prepend(restore, undo);
	if (field.kind !== "color-tiers") {
		const scalarInput = input;
		const onChange = () => {
			const nextValue = readControlValue(field, scalarInput, i18n);
			if (field.kind === "boolean" && nextValue === true && field.beforeEnable) {
				const guardError = field.beforeEnable();
				if (guardError) {
					writeControlValue(field, scalarInput, false);
					getSession()?.set(field.key, false);
					entry.errorCode = guardError;
					error.textContent = formatFieldError(field, guardError, i18n);
					error.hidden = false;
					input.setAttribute("aria-invalid", "true");
					input.setAttribute("aria-describedby", baseDescribedBy ? baseDescribedBy + " " + error.id : error.id);
					onClearStatus();
					syncRowState();
					return;
				}
			}
			getSession()?.set(field.key, nextValue);
			clearError();
			onClearStatus();
			syncRowState();
		};
		scalarInput.addEventListener("input", onChange);
		if (field.kind === "select" || field.kind === "boolean") scalarInput.addEventListener("change", onChange);
	}
	mainRow.append(label, control);
	row.append(mainRow);
	if (descEl) row.append(descEl);
	if (colorTiersEditor) row.append(colorTiersEditor.element);
	row.append(error);
	return {
		row,
		entry,
		syncInput,
		syncFromRemote() {
			if (!(root.activeElement === input || root.activeElement !== null && input.contains(root.activeElement)) || !getSession()?.dirty(field.key)) syncInput();
			else syncRowState();
		}
	};
}

// ../../packages/core/src/settings/styles.ts
const settingsPanelCss = `
  #pp-settings-panel {
    --pp-settings-bg: #fff;
    --pp-settings-fg: #222;
    --pp-settings-muted: #666;
    --pp-settings-border: #ddd;
    --pp-settings-surface: #f7f9fb;
    --pp-settings-action: #006eb8;
    --pp-settings-action-fg: #fff;
    --pp-settings-accent-bg: rgba(0, 110, 184, .08);
    --pp-settings-accent-border: rgba(0, 110, 184, .38);
    --pp-settings-danger: #c62828;
    --pp-settings-danger-bg: rgba(198, 40, 40, .08);
    --pp-settings-success: #1b5e20;
    --pp-settings-success-bg: rgba(27, 94, 32, .08);
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 100001;
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    width: min(460px, calc(100vw - 24px));
    max-height: min(680px, calc(100vh - 24px));
    box-sizing: border-box;
    border: 1px solid var(--pp-settings-border);
    border-radius: 12px;
    background: var(--pp-settings-bg);
    color: var(--pp-settings-fg);
    box-shadow: 0 12px 36px rgba(0, 0, 0, .24);
    font: 13px/1.45 sans-serif;
  }
  #pp-settings-panel *, #pp-settings-panel *::before, #pp-settings-panel *::after {
    box-sizing: border-box;
  }
  #pp-settings-panel [hidden] {
    display: none;
  }
  #pp-settings-panel header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--pp-settings-border);
    flex-shrink: 0;
  }
  #pp-settings-panel h2 {
    margin: 0;
    font-size: 16px;
    color: inherit;
  }
  #pp-settings-panel .pp-settings-body {
    flex: 1;
    min-height: 0;
    min-width: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  #pp-settings-panel .pp-settings-group {
    border: 1px solid var(--pp-settings-border);
    border-radius: 8px;
    padding: 10px 12px;
    background: var(--pp-settings-surface);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  #pp-settings-panel .pp-settings-group h3 {
    margin: 0;
    font-size: 14px;
    color: inherit;
  }
  #pp-settings-panel .pp-settings-advanced-toggle {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    font-weight: 600;
    background: var(--pp-settings-surface);
  }
  #pp-settings-panel .pp-settings-advanced-toggle[data-modified="true"] {
    color: var(--pp-settings-action);
    border-color: var(--pp-settings-accent-border);
    background: var(--pp-settings-accent-bg);
  }
  #pp-settings-panel .pp-settings-advanced-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  #pp-settings-panel .pp-settings-advanced-body[hidden] {
    display: none;
  }
  #pp-settings-panel .pp-settings-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px;
    border-radius: 6px;
    border-top: 1px solid var(--pp-settings-border);
  }
  #pp-settings-panel .pp-settings-field:first-of-type {
    border-top: 0;
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] {
    background: var(--pp-settings-accent-bg);
    box-shadow: inset 3px 0 0 var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] .pp-settings-label {
    color: var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] input[type="text"]:not([aria-invalid="true"]),
  #pp-settings-panel .pp-settings-field[data-modified="true"] select:not([aria-invalid="true"]) {
    border-color: var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-field[data-modified="true"] input[type="checkbox"] {
    accent-color: var(--pp-settings-action);
  }
  #pp-settings-panel .pp-settings-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  #pp-settings-panel .pp-settings-label {
    font-weight: 600;
    flex: 1;
    min-width: 0;
    cursor: pointer;
  }
  #pp-settings-panel .pp-color-tiers {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 4px;
    outline: none;
  }
  #pp-settings-panel .pp-color-tiers-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  #pp-settings-panel .pp-color-tier-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  #pp-settings-panel .pp-color-input {
    width: 28px;
    height: 24px;
    padding: 0;
    border: 1px solid var(--pp-settings-border);
    border-radius: 6px;
    background: transparent;
    cursor: pointer;
    flex-shrink: 0;
  }
  #pp-settings-panel .pp-color-tier-op {
    color: var(--pp-settings-muted);
    font-weight: 600;
    width: 14px;
    text-align: center;
    flex-shrink: 0;
  }
  #pp-settings-panel .pp-color-tier-max {
    width: 96px;
    text-align: right;
  }
  #pp-settings-panel .pp-color-tier-remove {
    width: 24px;
    height: 24px;
    padding: 0;
    margin-left: auto;
    color: var(--pp-settings-muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 15px;
    line-height: 1;
  }
  #pp-settings-panel .pp-color-tier-remove:hover {
    color: var(--pp-settings-danger);
    border-color: var(--pp-settings-danger);
  }
  #pp-settings-panel .pp-color-tier-overflow {
    padding-top: 4px;
    border-top: 1px dashed var(--pp-settings-border);
  }
  #pp-settings-panel .pp-color-tier-overflow-label {
    color: var(--pp-settings-muted);
    font-size: 12px;
  }
  #pp-settings-panel .pp-color-tier-add {
    align-self: flex-start;
    font-size: 12px;
    padding: 3px 10px;
    color: var(--pp-settings-action);
    border-color: var(--pp-settings-accent-border);
  }
  #pp-settings-panel .pp-settings-control {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  #pp-settings-panel .pp-settings-field[data-control="text"] .pp-settings-row {
    flex-wrap: wrap;
  }
  #pp-settings-panel .pp-settings-field[data-control="text"] .pp-settings-control {
    width: 100%;
  }
  #pp-settings-panel input[type="text"],
  #pp-settings-panel select {
    padding: 4px 8px;
    border: 1px solid var(--pp-settings-border);
    border-radius: 6px;
    background: var(--pp-settings-bg);
    color: var(--pp-settings-fg);
    font: inherit;
  }
  #pp-settings-panel .pp-settings-field[data-control="number"] input[type="text"] {
    width: 96px;
    text-align: right;
  }
  #pp-settings-panel .pp-settings-field[data-control="text"] input[type="text"] {
    flex: 1;
    min-width: 0;
  }
  #pp-settings-panel input[aria-invalid="true"],
  #pp-settings-panel select[aria-invalid="true"] {
    border-color: var(--pp-settings-danger);
  }
  #pp-settings-panel .pp-settings-unit {
    color: var(--pp-settings-muted);
    font-size: 12px;
    white-space: nowrap;
  }
  #pp-settings-panel .pp-settings-desc {
    color: var(--pp-settings-muted);
    font-size: 12px;
  }
  #pp-settings-panel .pp-settings-error {
    color: var(--pp-settings-danger);
    font-size: 12px;
  }
  #pp-settings-panel button {
    border: 1px solid var(--pp-settings-border);
    border-radius: 6px;
    padding: 4px 8px;
    background: var(--pp-settings-bg);
    color: var(--pp-settings-fg);
    cursor: pointer;
    font: inherit;
    white-space: nowrap;
  }
  #pp-settings-panel button:hover {
    border-color: var(--pp-settings-action);
  }
  #pp-settings-panel button.pp-settings-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    padding: 4px;
    color: var(--pp-settings-muted);
  }
  #pp-settings-panel button.pp-settings-icon-btn[hidden] {
    display: none;
  }
  #pp-settings-panel button.pp-settings-icon-btn svg {
    display: block;
    width: 14px;
    height: 14px;
  }
  #pp-settings-panel button.pp-settings-revert-one {
    color: var(--pp-settings-action);
    border-color: var(--pp-settings-accent-border);
  }
  #pp-settings-panel button.pp-settings-primary {
    border-color: var(--pp-settings-action);
    background: var(--pp-settings-action);
    color: var(--pp-settings-action-fg);
    font-weight: 600;
    padding: 6px 14px;
  }
  #pp-settings-panel button:focus-visible,
  #pp-settings-panel input:focus-visible,
  #pp-settings-panel select:focus-visible {
    outline: 2px solid var(--pp-settings-action);
    outline-offset: 2px;
  }
  #pp-settings-panel footer {
    border-top: 1px solid var(--pp-settings-border);
    padding: 10px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    flex-shrink: 0;
  }
  #pp-settings-panel .pp-settings-status {
    padding: 6px 8px;
    border-radius: 6px;
    font-size: 12px;
  }
  #pp-settings-panel .pp-settings-status[data-state="success"] {
    color: var(--pp-settings-success);
    background: var(--pp-settings-success-bg);
  }
  #pp-settings-panel .pp-settings-status[data-state="error"] {
    color: var(--pp-settings-danger);
    background: var(--pp-settings-danger-bg);
  }
  #pp-settings-panel .pp-settings-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }
  #pp-settings-panel .pp-settings-actions .pp-settings-restore-all {
    margin-right: auto;
  }
  @media (prefers-color-scheme: dark) {
    #pp-settings-panel {
      --pp-settings-bg: #222;
      --pp-settings-fg: #eee;
      --pp-settings-muted: #bbb;
      --pp-settings-border: #444;
      --pp-settings-surface: #2a2a2a;
      --pp-settings-action: #4ea8de;
      --pp-settings-action-fg: #111;
      --pp-settings-accent-bg: rgba(78, 168, 222, .14);
      --pp-settings-accent-border: rgba(78, 168, 222, .5);
      --pp-settings-danger: #ff7b7b;
      --pp-settings-danger-bg: rgba(255, 123, 123, .14);
      --pp-settings-success: #7ee787;
      --pp-settings-success-bg: rgba(126, 231, 135, .14);
    }
  }
`;

// ../../packages/core/src/settings/panel.ts
function mountSettingsPanel(host, store, i18n) {
	addShadowStyle(host.root, settingsPanelCss);
	const doc = host.root.ownerDocument;
	const form = doc.createElement("form");
	form.id = "pp-settings-panel";
	form.hidden = true;
	form.noValidate = true;
	form.tabIndex = -1;
	form.setAttribute("role", "dialog");
	form.setAttribute("aria-modal", "false");
	const title = doc.createElement("h2");
	title.id = "pp-settings-heading";
	form.setAttribute("aria-labelledby", title.id);
	const header = doc.createElement("header");
	const fields = doc.createElement("div");
	fields.className = "pp-settings-body";
	fields.setAttribute("role", "group");
	const footer = doc.createElement("footer");
	const footerActions = doc.createElement("div");
	footerActions.className = "pp-settings-actions";
	const message = doc.createElement("div");
	message.className = "pp-settings-status";
	message.setAttribute("role", "status");
	message.setAttribute("aria-live", "polite");
	message.hidden = true;
	const translations = [];
	const controls = /* @__PURE__ */ new Map();
	const rowUpdaters = [];
	let session;
	let opener = null;
	let statusText;
	function registerTranslation(updater) {
		translations.push(updater);
	}
	function translate(node, key) {
		registerTranslation(() => {
			node.textContent = i18n.t(key);
		});
	}
	function button(key, action) {
		const node = doc.createElement("button");
		node.type = action ? "button" : "submit";
		translate(node, key);
		if (action) node.addEventListener("click", action);
		return node;
	}
	function clearStatus() {
		statusText = void 0;
		message.hidden = true;
		message.removeAttribute("data-state");
		message.textContent = "";
	}
	function showStatus(state, text) {
		statusText = text;
		message.dataset.state = state;
		message.textContent = text();
		message.hidden = false;
	}
	function close() {
		if (session && store.fields.some(({ key }) => session.dirty(key)) && !doc.defaultView.confirm(i18n.t("confirmDiscard"))) return;
		form.hidden = true;
		session = void 0;
		clearStatus();
		if (opener?.isConnected && opener !== doc.body) opener.focus({ preventScroll: true });
		opener = null;
	}
	translate(title, "settings");
	const closeButton = button("close", close);
	header.append(title, closeButton);
	const advancedBody = doc.createElement("div");
	advancedBody.id = "pp-settings-advanced-body";
	advancedBody.className = "pp-settings-advanced-body";
	const advancedToggle = doc.createElement("button");
	advancedToggle.type = "button";
	advancedToggle.addEventListener("click", () => expandAdvanced(advancedBody.hidden === true));
	advancedToggle.className = "pp-settings-advanced-toggle";
	advancedToggle.setAttribute("aria-controls", advancedBody.id);
	const advancedLabel = doc.createElement("span");
	translate(advancedLabel, "advanced");
	const advancedArrow = doc.createElement("span");
	advancedArrow.setAttribute("aria-hidden", "true");
	advancedToggle.replaceChildren(advancedLabel, advancedArrow);
	function expandAdvanced(expanded) {
		advancedBody.hidden = !expanded;
		advancedToggle.setAttribute("aria-expanded", String(expanded));
		advancedArrow.textContent = expanded ? "▾" : "▸";
	}
	function syncAdvancedState() {
		if (!session) return;
		if (store.fields.some((field) => field.section === "advanced" && session.dirty(field.key))) advancedToggle.dataset.modified = "true";
		else advancedToggle.removeAttribute("data-modified");
	}
	const sections = /* @__PURE__ */ new Map();
	const updateFields = [];
	for (const field of store.fields) {
		const parent = field.section === "advanced" ? advancedBody : fields;
		const group = field.group ?? "general";
		const sectionKey = (field.section ?? "common") + ":" + group;
		let section = sections.get(sectionKey);
		if (!section) {
			section = doc.createElement("section");
			section.className = "pp-settings-group";
			section.dataset.settingGroup = group;
			const heading = doc.createElement("h3");
			translate(heading, group);
			section.append(heading);
			parent.append(section);
			sections.set(sectionKey, section);
		}
		const rendered = renderSettingFieldRow({
			doc,
			root: host.root,
			field,
			i18n,
			translate,
			registerTranslation,
			getSession: () => session,
			onClearStatus: clearStatus,
			onSyncAdvancedState: syncAdvancedState
		});
		section.append(rendered.row);
		controls.set(field.key, rendered.entry);
		updateFields.push(rendered.syncInput);
		rowUpdaters.push(rendered.syncFromRemote);
	}
	if (advancedBody.childElementCount) fields.append(advancedToggle, advancedBody);
	const clearErrors = () => {
		clearStatus();
		for (const entry of controls.values()) {
			entry.errorCode = void 0;
			entry.input.removeAttribute("aria-invalid");
			entry.error.hidden = true;
			entry.error.textContent = "";
			if (entry.field.description) entry.input.setAttribute("aria-describedby", entry.input.id + "-desc");
			else entry.input.removeAttribute("aria-describedby");
		}
	};
	const reset = button("restoreAll", () => {
		session?.restoreAll();
		clearErrors();
		updateFields.forEach((update) => update());
	});
	reset.className = "pp-settings-restore-all";
	const save = button("save");
	save.className = "pp-settings-primary";
	footerActions.append(reset, save);
	footer.append(message, footerActions);
	form.append(header, fields, footer);
	host.root.append(form);
	form.addEventListener("keydown", (event) => {
		if (event.key !== "Escape") return;
		event.preventDefault();
		event.stopPropagation();
		close();
	});
	const log = createLogger("Previewer settings");
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const draft = session;
		if (!draft || save.disabled) return;
		clearErrors();
		fields.inert = true;
		reset.disabled = save.disabled = true;
		try {
			const result = await draft.save();
			if (session !== draft) return;
			if (result.ok) {
				updateFields.forEach((update) => update());
				showStatus("success", () => i18n.t("saved"));
				return;
			}
			let firstError;
			for (const [key, code] of Object.entries(result.errors)) {
				const entry = controls.get(key);
				if (!entry) continue;
				entry.errorCode = code;
				entry.error.textContent = formatFieldError(entry.field, code, i18n);
				entry.error.hidden = false;
				entry.input.setAttribute("aria-invalid", "true");
				const ids = entry.field.description ? `${entry.input.id}-desc ${entry.error.id}` : entry.error.id;
				entry.input.setAttribute("aria-describedby", ids);
				if (entry.field.section === "advanced") expandAdvanced(true);
				if (!firstError) {
					firstError = entry.input;
					showStatus("error", () => i18n.format("validationFailed", formatFieldLabel(entry.field, i18n), formatFieldError(entry.field, code, i18n)));
				}
			}
			fields.inert = false;
			firstError?.scrollIntoView({ block: "nearest" });
			firstError?.focus();
		} catch (error) {
			if (session === draft) showStatus("error", () => i18n.t("saveFailed"));
			log.w(i18n.t("saveFailed"), error);
		} finally {
			fields.inert = false;
			reset.disabled = save.disabled = false;
		}
	});
	function translateAll() {
		translations.forEach((update) => update());
		for (const entry of controls.values()) entry.refreshError();
		if (statusText) message.textContent = statusText();
	}
	translateAll();
	i18n.subscribe(translateAll);
	store.subscribe((_next, _prev, source) => {
		if (source === "remote") rowUpdaters.forEach((update) => update());
	});
	return () => {
		if (!session) {
			const focused = host.root.activeElement ?? doc.activeElement;
			opener = focused instanceof HTMLElement && focused !== host.root.host ? focused : null;
			session = store.draft();
			expandAdvanced(false);
			clearErrors();
			updateFields.forEach((update) => update());
			form.hidden = false;
		}
		closeButton.focus();
	};
}

// ../../packages/core/src/infra/request.ts
function requestBlob(url, policy, onProgress) {
	let abort;
	return {
		promise: new Promise((resolve, reject) => {
			const request = GM_xmlhttpRequest({
				...policy,
				method: "GET",
				url,
				responseType: "blob",
				onprogress: (event) => {
					onProgress(Number.isFinite(event.loaded) && event.loaded >= 0 ? event.loaded : 0, event.lengthComputable && Number.isFinite(event.total) && event.total > 0 ? event.total : null);
				},
				onload: (event) => {
					if (event.status >= 200 && event.status < 300) resolve(event.response);
					else reject(/* @__PURE__ */ new Error("HTTP " + event.status));
				},
				onerror: () => reject(/* @__PURE__ */ new Error("Network error")),
				onabort: () => reject(new DOMException("Aborted", "AbortError")),
				ontimeout: () => reject(/* @__PURE__ */ new Error("Request timed out"))
			});
			abort = () => request.abort();
		}),
		abort: () => abort?.()
	};
}

// ../../packages/core/src/downloads/store.ts
function isFinished(status) {
	return status === "completed" || status === "sent";
}
function isRetryable(record) {
	return !record.generated && record.status !== "downloading" && !isFinished(record.status);
}
function canRetry(record) {
	return !record.generated && (isRetryable(record) || record.status === "sent");
}
function resolveRecordStatus(record, locked = false) {
	return record.status === "downloading" && !locked ? {
		...record,
		status: "interrupted"
	} : record;
}
const defaultLockPollMs = 1e3;
function createDownloadStore(options) {
	const scope = options.namespace + "." + (options.origin ?? location.origin);
	const prefix = scope + ".download.";
	const changed = scope + ".downloads.changed";
	const lockPollMs = options.lockPollMs ?? defaultLockPollMs;
	const isLocalPending = options.isLocalPending ?? (() => false);
	const listeners = /* @__PURE__ */ new Set();
	let expiry;
	let refreshPromise;
	let refreshScheduled = false;
	let refreshDirty = false;
	let trimPromise;
	let trimScheduled = false;
	let trimDirty = false;
	let pendingTrimLimits;
	const recordKey = (id) => prefix + id;
	const read = (id) => {
		const key = recordKey(id);
		return GM_getValues([key])[key];
	};
	async function records() {
		const keys = GM_listValues().filter((key) => key.startsWith(prefix));
		if (!keys.length) return [];
		const snapshot = Object.values(GM_getValues(keys)).filter((record) => record !== void 0);
		const held = snapshot.some((record) => record.status === "downloading") ? new Set((await navigator.locks.query()).held?.map(({ name }) => name)) : void 0;
		return snapshot.map((record) => resolveRecordStatus(record, held?.has(recordKey(record.id)))).sort((a, b) => b.createdAt - a.createdAt);
	}
	function refresh() {
		if (!listeners.size) {
			clearTimeout(expiry);
			return Promise.resolve();
		}
		if (refreshScheduled) return refreshPromise;
		if (refreshPromise) {
			refreshDirty = true;
			return refreshPromise;
		}
		refreshScheduled = true;
		refreshPromise = Promise.resolve().then(async () => {
			try {
				do {
					refreshScheduled = false;
					refreshDirty = false;
					clearTimeout(expiry);
					if (!listeners.size) return;
					const snapshot = await records();
					if (!listeners.size) return;
					if (refreshDirty) continue;
					if (snapshot.some((record) => record.status === "downloading" && !isLocalPending(record.id))) expiry = setTimeout(() => void refresh(), lockPollMs);
					for (const listener of listeners) listener(snapshot);
				} while (refreshDirty);
			} finally {
				refreshScheduled = false;
				refreshDirty = false;
				refreshPromise = void 0;
			}
		});
		return refreshPromise;
	}
	function write(record) {
		GM_setValues({
			[recordKey(record.id)]: { ...record },
			[changed]: crypto.randomUUID()
		});
		refresh();
	}
	function withRecordLock(id, run) {
		return navigator.locks.request(recordKey(id), { ifAvailable: true }, (lock) => {
			if (!lock) return void 0;
			return run(read(id));
		});
	}
	async function forget(snapshot) {
		if ((await Promise.all(snapshot.map((record) => navigator.locks.request(recordKey(record.id), { ifAvailable: true }, (lock) => {
			if (!lock) return false;
			const stored = read(record.id);
			if (!stored || stored.attempt !== record.attempt || resolveRecordStatus(stored).status !== record.status) return false;
			GM_deleteValues([recordKey(record.id)]);
			return true;
		})))).includes(true)) {
			GM_setValues({ [changed]: crypto.randomUUID() });
			refresh();
		}
	}
	function trimHistory(completedLimit, retryableLimit) {
		pendingTrimLimits = {
			completedLimit,
			retryableLimit
		};
		if (trimScheduled) return trimPromise;
		if (trimPromise) {
			trimDirty = true;
			return trimPromise;
		}
		trimScheduled = true;
		trimPromise = Promise.resolve().then(async () => {
			try {
				do {
					trimScheduled = false;
					trimDirty = false;
					const limits = pendingTrimLimits;
					const snapshot = await records();
					const excess = [...snapshot.filter((record) => !isLocalPending(record.id)).filter((record) => isFinished(record.status)).slice(limits.completedLimit), ...snapshot.filter((record) => !isLocalPending(record.id)).filter((record) => record.status !== "downloading" && !isFinished(record.status)).slice(limits.retryableLimit)];
					if (excess.length) await forget(excess);
				} while (trimDirty);
			} finally {
				trimScheduled = false;
				trimDirty = false;
				trimPromise = void 0;
			}
		});
		return trimPromise;
	}
	GM_addValueChangeListener(changed, (_key, _old, _new, remote) => {
		if (remote) refresh();
	});
	return {
		recordKey,
		read,
		records,
		refresh,
		write,
		withRecordLock,
		forget,
		trimHistory,
		subscribe(listener) {
			listeners.add(listener);
			refresh();
			return () => {
				listeners.delete(listener);
				if (!listeners.size) clearTimeout(expiry);
			};
		}
	};
}

// ../../packages/core/src/downloads/transport.ts
function isImageBlob(blob) {
	return blob instanceof Blob && blob.size > 0 && (!blob.type || blob.type.startsWith("image/") || blob.type === "application/octet-stream");
}
const fallbackSaveErrors = /* @__PURE__ */ new Set([
	"not_enabled",
	"not_whitelisted",
	"not_permitted",
	"not_supported"
]);
var TampermonkeyDownloadError = class extends Error {
	reason;
	details;
	constructor(reason, details) {
		super(details || reason || "Unable to save");
		this.reason = reason;
		this.details = details;
	}
};
function saveWithTampermonkey(blob, name, signal) {
	return new Promise((resolve, reject) => {
		let settled = false;
		let request;
		function settle(callback) {
			if (settled) return;
			settled = true;
			signal?.removeEventListener("abort", abort);
			callback();
		}
		function abort() {
			try {
				request?.abort();
			} finally {
				settle(() => reject(new TampermonkeyDownloadError("aborted")));
			}
		}
		if (signal?.aborted) {
			abort();
			return;
		}
		signal?.addEventListener("abort", abort, { once: true });
		try {
			request = GM_download({
				url: blob,
				name,
				onload: () => settle(resolve),
				onerror: (res) => settle(() => reject(new TampermonkeyDownloadError(res?.error, res?.details))),
				ontimeout: () => settle(() => reject(new TampermonkeyDownloadError("timeout")))
			});
		} catch (error) {
			settle(() => reject(error));
			return;
		}
		if (signal?.aborted) abort();
	});
}
function isUserCancelledSave(error) {
	return error instanceof TampermonkeyDownloadError && typeof error.details === "string" && /cancel/i.test(error.details);
}
function isUnavailableTampermonkeySave(error) {
	return !(error instanceof TampermonkeyDownloadError) || error.reason !== void 0 && fallbackSaveErrors.has(error.reason);
}
async function saveDownloadBlob({ blob, filename, directory, signal, onDirectoryFallback }) {
	if (typeof GM_download === "function" && globalThis.GM_info?.downloadMode !== "native" && globalThis.GM_info?.downloadMode !== "disabled") {
		if (directory) try {
			await saveWithTampermonkey(blob, directory + "/" + filename, signal);
			return "completed";
		} catch (error) {
			if (signal?.aborted || isUserCancelledSave(error)) throw error;
			onDirectoryFallback?.(directory);
			if (!isUnavailableTampermonkeySave(error)) try {
				await saveWithTampermonkey(blob, filename, signal);
				return "completed";
			} catch (innerError) {
				if (signal?.aborted || !isUnavailableTampermonkeySave(innerError)) throw innerError;
			}
		}
		else try {
			await saveWithTampermonkey(blob, filename, signal);
			return "completed";
		} catch (error) {
			if (signal?.aborted || !isUnavailableTampermonkeySave(error)) throw error;
		}
	} else if (directory) onDirectoryFallback?.(directory);
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	link.hidden = true;
	document.body.append(link);
	try {
		link.click();
	} finally {
		link.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1e3);
	}
	return "sent";
}

// ../../packages/core/src/downloads/manager.ts
function readNumber(value, fallback) {
	const resolved = typeof value === "function" ? value() : value;
	return typeof resolved === "number" && Number.isFinite(resolved) ? resolved : fallback;
}
const downloadConcurrency = 5;
async function saveOriginal(blob, record, signal, onDirectoryFallback) {
	return saveDownloadBlob({
		blob,
		filename: record.filename,
		directory: record.directory,
		signal,
		onDirectoryFallback
	});
}
function createDownloadManager(options) {
	const getStallTimeoutMs = () => Math.max(1, readNumber(options.stallTimeoutMs, 3e4));
	const getProgressPersistMs = () => Math.max(0, readNumber(options.progressPersistMs, 250));
	const getCompletedLimit = () => Math.max(0, Math.floor(readNumber(options.completedLimit, 200)));
	const getRetryableLimit = () => Math.max(0, Math.floor(readNumber(options.retryableLimit, 200)));
	const active = /* @__PURE__ */ new Map();
	let running = 0;
	const waiting = [];
	const pending = /* @__PURE__ */ new Set();
	const store = createDownloadStore({
		namespace: options.namespace,
		isLocalPending: (id) => pending.has(id)
	});
	const trimHistory = () => store.trimHistory(getCompletedLimit(), getRetryableLimit());
	function releaseSlot() {
		const next = waiting.shift();
		if (next) next.grant(releaseSlot);
		else running -= 1;
	}
	async function transfer(record, resolveDirectory, progress, load) {
		let release;
		try {
			if (running < downloadConcurrency) {
				running += 1;
				release = releaseSlot;
			} else {
				let queuedResult;
				let resolveWait;
				const wait = new Promise((resolve) => {
					resolveWait = resolve;
				});
				const waiter = { grant(nextRelease) {
					release = nextRelease;
					resolveWait();
				} };
				waiting.push(waiter);
				const stopQueued = (status, error) => {
					if (active.get(record.id) !== stopQueued) return;
					active.delete(record.id);
					const index = waiting.indexOf(waiter);
					if (index >= 0) waiting.splice(index, 1);
					const owned = store.read(record.id)?.attempt === record.attempt;
					if (owned) {
						const result = {
							...record,
							status,
							error
						};
						store.write(result);
						progress?.(result);
					}
					queuedResult = owned ? status : "interrupted";
					resolveWait();
				};
				active.set(record.id, stopQueued);
				store.write(record);
				progress?.({ ...record });
				trimHistory();
				await wait;
				if (queuedResult !== void 0) return queuedResult;
				if (active.get(record.id) === stopQueued) active.delete(record.id);
			}
			return await runTransfer(record, resolveDirectory, progress, load);
		} finally {
			pending.delete(record.id);
			release?.();
		}
	}
	function runTransfer(record, resolveDirectory, progress, load) {
		return new Promise((resolve) => {
			let timer;
			let persisted = Date.now();
			const loadSignal = new AbortController();
			const saveSignal = new AbortController();
			const owns = () => active.get(record.id) === stop && store.read(record.id)?.attempt === record.attempt;
			function finish(status, error) {
				if (active.get(record.id) !== stop) return;
				clearTimeout(timer);
				const owned = owns();
				active.delete(record.id);
				try {
					if (owned) {
						const result = {
							...record,
							status,
							error,
							completedAt: isFinished(status) ? Date.now() : record.completedAt
						};
						if (isFinished(status)) delete result.progress;
						store.write(result);
						progress?.(result);
					}
				} finally {
					resolve(owned ? status : "interrupted");
				}
			}
			function stop(status, error) {
				try {
					finish(status, error);
				} finally {
					loadSignal.abort();
					saveSignal.abort();
				}
			}
			function resetTimer() {
				clearTimeout(timer);
				timer = setTimeout(() => stop("failed", "timeout"), getStallTimeoutMs());
			}
			function report(update) {
				if (!owns()) return;
				if (update.reset) {
					record.loaded = 0;
					record.total = null;
					resetTimer();
					persisted = Date.now();
					store.write(record);
					progress?.({ ...record });
					return;
				}
				if (update.loaded !== void 0) {
					if (update.loaded <= record.loaded) return;
					record.loaded = update.loaded;
					if (record.generated) {
						resetTimer();
						return;
					}
					record.total = typeof update.total === "number" && Number.isFinite(update.total) && update.total > 0 ? update.total : null;
				}
				if (update.progress !== void 0) record.progress = Math.min(100, Math.max(0, Math.round(update.progress)));
				const now = Date.now();
				resetTimer();
				if (now - persisted >= getProgressPersistMs()) {
					persisted = now;
					store.write(record);
				}
				progress?.({ ...record });
			}
			active.set(record.id, stop);
			try {
				store.write(record);
				progress?.({ ...record });
				trimHistory();
				resetTimer();
				load(report, loadSignal.signal).then(async (blob) => {
					if (!owns()) return;
					if (!isImageBlob(blob)) {
						finish("failed", "request");
						return;
					}
					clearTimeout(timer);
					record.loaded = record.total = blob.size;
					record.progress = 100;
					const directory = record.directory ?? resolveDirectory?.();
					if (directory) {
						record.directory = directory;
						store.write(record);
					}
					finish(await saveOriginal(blob, record, saveSignal.signal, options.onDirectoryFallback));
				}).catch((error) => finish("failed", error instanceof TampermonkeyDownloadError && error.reason === "timeout" ? "timeout" : "request"));
			} catch {
				finish("failed", "request");
			}
		});
	}
	/** 依次尝试原始地址，成功后改用实际成功的地址与文件名。 */
	async function loadOriginal(record, report, signal) {
		const sources = [{
			url: record.url,
			filename: record.filename
		}];
		for (const alternate of record.alternates ?? []) if (!sources.some(({ url }) => url === alternate.url)) sources.push(alternate);
		for (const [index, source] of sources.entries()) {
			signal.throwIfAborted();
			if (index > 0) report({ reset: true });
			const request = requestBlob(source.url, options.buildRequestOptions?.(record) ?? {}, (loaded, total) => report({
				loaded,
				total
			}));
			const abort = () => request.abort();
			signal.addEventListener("abort", abort, { once: true });
			try {
				const blob = await request.promise;
				if (!isImageBlob(blob)) {
					if (index === sources.length - 1) throw new Error("Download source did not return an image");
					continue;
				}
				record.url = source.url;
				record.filename = source.filename;
				if (record.alternates) record.alternates = sources.filter(({ url }) => url !== source.url);
				return blob;
			} catch (error) {
				if (index === sources.length - 1) throw error;
			} finally {
				signal.removeEventListener("abort", abort);
			}
		}
		throw new Error("No download sources available");
	}
	async function start(id, input, progress) {
		const result = await store.withRecordLock(id, (stored) => {
			const previous = stored && resolveRecordStatus(stored);
			if (previous?.status === "downloading" || !input && (!previous || !canRetry(previous))) return;
			const photo = input ?? previous;
			const resolveDirectory = input?.resolveDirectory;
			const now = Date.now();
			pending.add(id);
			const record = {
				url: photo.url,
				filename: photo.filename,
				alternates: photo.alternates,
				thumbnail: photo.thumbnail,
				recordLink: photo.recordLink,
				directory: photo.directory ?? resolveDirectory?.(),
				id,
				status: "downloading",
				attempt: crypto.randomUUID(),
				createdAt: now,
				completedAt: void 0,
				loaded: 0,
				total: null,
				error: void 0
			};
			return transfer(record, resolveDirectory, progress, (report, signal) => loadOriginal(record, report, signal));
		});
		if (result) await trimHistory();
		return result;
	}
	async function startGenerated(input, onProgress) {
		const id = JSON.stringify(["generated", input.filename]);
		const result = await store.withRecordLock(id, (stored) => {
			if (stored && resolveRecordStatus(stored).status === "downloading") return;
			const now = Date.now();
			pending.add(id);
			return transfer({
				url: input.recordLink ?? "",
				filename: input.filename,
				thumbnail: input.thumbnail,
				recordLink: input.recordLink,
				directory: input.directory ?? input.resolveDirectory?.(),
				id,
				status: "downloading",
				attempt: crypto.randomUUID(),
				createdAt: now,
				completedAt: void 0,
				loaded: 0,
				total: null,
				progress: 0,
				generated: true,
				error: void 0
			}, input.resolveDirectory, void 0, (report, signal) => input.createBlob((percent) => {
				report({ progress: percent });
				onProgress?.(percent);
			}, signal, (loaded) => report({ loaded })));
		});
		if (result) await trimHistory();
		return result;
	}
	window.addEventListener("pagehide", (event) => {
		if (!event.persisted) for (const stop of [...active.values()]) stop("interrupted");
	});
	window.addEventListener("pageshow", store.refresh);
	return {
		records: store.records,
		start(input, progress) {
			return start(JSON.stringify([
				input.url,
				input.filename,
				input.directory ?? ""
			]), input, progress);
		},
		startGenerated(input, onProgress) {
			return startGenerated(input, onProgress);
		},
		retry: (id) => start(id),
		isLocal: (id) => active.has(id),
		cancel: (id) => active.get(id)?.("cancelled"),
		async remove(group, id) {
			return store.forget((await store.records()).filter((record) => (!id || record.id === id) && (group === "completed" ? isFinished(record.status) : isRetryable(record))));
		},
		async removeRecord(id) {
			return store.forget((await store.records()).filter((record) => record.id === id));
		},
		resolveRecordLink: options.resolveRecordLink,
		subscribe: store.subscribe
	};
}

// ../../packages/core/src/downloads/panel.ts
const buttonCss = `
  #pp-downloads-button svg { width: 20px; height: 20px; }
  #pp-downloads-button[data-active="true"] svg { animation: pp-download-bounce 1s ease-in-out infinite; }
  #pp-downloads-button .pp-download-count {
    position: absolute; top: 0; right: 0; box-sizing: border-box;
    display: flex; align-items: center; justify-content: center;
    min-width: 18px; height: 18px; padding: 0 4px;
    border: 2px solid #fff; border-radius: 9px;
    background: #0096fa; color: #fff; font: 700 11px/14px sans-serif;
  }
  #pp-downloads-button .pp-download-count[hidden] { display: none; }
  #pp-downloads-button[data-attention="true"]::after {
    content: ""; position: absolute; bottom: 3px; right: 3px;
    width: 10px; height: 10px; border-radius: 50%; background: #e53935;
    border: 2px solid #fff;
  }
  @keyframes pp-download-bounce { 0%, 100% { transform: translateY(-3px); } 50% { transform: translateY(3px); } }
  @media (prefers-reduced-motion: reduce) {
    #pp-downloads-button[data-active="true"] svg { animation: none; }
  }
`;
const panelCss = `
  #pp-downloads-panel {
    --pp-download-bg: #fff; --pp-download-fg: #222; --pp-download-muted: #666;
    --pp-download-border: #ddd; --pp-download-action: #006eb8;
    --pp-download-danger: #d32f2f; --pp-download-danger-hover: rgba(211, 47, 47, .12);
    position: fixed; z-index: 100000; display: flex; flex-direction: column;
    pointer-events: auto;
    width: min(380px, calc(100vw - 24px)); max-height: min(480px, calc(100vh - 24px));
    box-sizing: border-box; border: 1px solid var(--pp-download-border);
    border-radius: 12px; background: var(--pp-download-bg); color: var(--pp-download-fg);
    box-shadow: 0 8px 32px #0003; font: 14px/1.5 sans-serif;
  }
  #pp-downloads-panel[hidden], #pp-downloads-panel [hidden] { display: none; }
  #pp-downloads-panel header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; }
  #pp-downloads-panel h2 { margin: 0; font-size: 16px; color: inherit; }
  #pp-downloads-panel button { border: 0; background: transparent; color: var(--pp-download-action); cursor: pointer; padding: 8px; font: inherit; }
  #pp-downloads-panel button:disabled { color: var(--pp-download-muted); opacity: .6; cursor: default; }
  #pp-downloads-panel button:focus-visible, #pp-downloads-panel a:focus-visible, #pp-downloads-panel summary:focus-visible { outline: 2px solid var(--pp-download-action); outline-offset: 2px; }
  #pp-downloads-panel .pp-download-summary { margin: 0; padding: 0 16px 4px; color: var(--pp-download-muted); }
  #pp-downloads-panel .pp-download-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; padding: 0 8px 8px; }
  #pp-downloads-panel .pp-download-actions button { font-size: 12px; }
  #pp-downloads-panel .pp-download-menu { position: relative; margin-left: auto; }
  #pp-downloads-panel .pp-download-menu summary {
    display: flex; align-items: center; justify-content: center; list-style: none;
    width: 32px; height: 32px; border-radius: 50%; color: var(--pp-download-action);
    cursor: pointer; font-size: 24px; line-height: 1;
  }
  #pp-downloads-panel .pp-download-menu summary::-webkit-details-marker { display: none; }
  #pp-downloads-panel .pp-download-menu summary:hover,
  #pp-downloads-panel .pp-download-menu[open] summary,
  #pp-downloads-panel .pp-download-menu-content button:not(:disabled):hover { background: rgba(0, 150, 250, .12); }
  #pp-downloads-panel .pp-download-menu-content {
    position: absolute; z-index: 1; top: calc(100% + 4px); right: 0;
    min-width: max-content; padding: 4px; border: 1px solid var(--pp-download-border);
    border-radius: 8px; background: var(--pp-download-bg); box-shadow: 0 4px 16px #0003;
  }
  #pp-downloads-panel .pp-download-menu-content button { display: block; width: 100%; border-radius: 4px; text-align: left; }
  #pp-downloads-panel ul { list-style: none; margin: 0; padding: 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  #pp-downloads-panel li { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-top: 1px solid var(--pp-download-border); }
  #pp-downloads-panel .pp-download-info { flex: 1; min-width: 0; }
  #pp-downloads-panel a { display: block; color: var(--pp-download-fg); overflow-wrap: anywhere; text-decoration: none; }
  #pp-downloads-panel a:hover { text-decoration: underline; }
  #pp-downloads-panel small { display: block; color: var(--pp-download-muted); overflow-wrap: anywhere; }
  #pp-downloads-panel .pp-download-thumb {
    flex-shrink: 0; width: 48px; height: 48px; border-radius: 8px;
    background: var(--pp-download-border); object-fit: cover;
  }
  #pp-downloads-panel .pp-download-thumb[hidden] { display: none; }
  .pp-download-preview {
    position: fixed; z-index: 100001; max-width: min(360px, 45vw);
    max-height: 60vh; border-radius: 8px; background: #fff;
    box-shadow: 0 8px 32px #0005; pointer-events: none;
  }
  #pp-downloads-panel progress {
    display: block; width: 100%; height: 6px; margin-top: 8px;
    appearance: none; -webkit-appearance: none;
    border: 0; border-radius: 3px; overflow: hidden;
    background: var(--pp-download-border); accent-color: #0096fa;
  }
  #pp-downloads-panel progress::-webkit-progress-bar {
    background: transparent; border-radius: 3px;
  }
  #pp-downloads-panel progress::-webkit-progress-value {
    background: #0096fa; border-radius: 3px;
  }
  #pp-downloads-panel progress:indeterminate {
    background-image: linear-gradient(90deg, #0096fa, #0096fa);
    background-size: 35% 100%;
    background-repeat: no-repeat;
    background-position: 0% 0;
    animation: pp-download-indeterminate 1.2s ease-in-out infinite alternate;
  }
  #pp-downloads-panel progress:indeterminate::-webkit-progress-value {
    background: transparent;
  }
  @keyframes pp-download-indeterminate {
    0% { background-position: 0% 0; }
    100% { background-position: 100% 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    #pp-downloads-panel progress:indeterminate {
      animation: none;
      background-position: 50% 0;
    }
  }
  #pp-downloads-panel .pp-download-icon {
    display: inline-flex; align-items: center; justify-content: center;
    flex-shrink: 0; width: 32px; height: 32px; padding: 6px; border-radius: 50%;
  }
  #pp-downloads-panel .pp-download-icon:not([hidden]) + .pp-download-icon:not([hidden]) { margin-left: -8px; }
  #pp-downloads-panel .pp-download-icon:hover { background: rgba(0, 150, 250, .12); }
  #pp-downloads-panel .pp-download-icon svg { display: block; width: 18px; height: 18px; }
  #pp-downloads-panel .pp-download-icon[hidden] { display: none; }
  #pp-downloads-panel .pp-download-abort, #pp-downloads-panel .pp-download-remove { color: var(--pp-download-danger); }
  #pp-downloads-panel .pp-download-abort:hover, #pp-downloads-panel .pp-download-remove:hover { background: var(--pp-download-danger-hover); }
  @media (prefers-color-scheme: dark) {
    #pp-downloads-panel { --pp-download-bg: #222; --pp-download-fg: #eee;
      --pp-download-muted: #bbb; --pp-download-border: #444; --pp-download-action: #72c5ff;
      --pp-download-danger: #ff6b6b; --pp-download-danger-hover: rgba(255, 107, 107, .16); }
    .pp-download-preview { background: #222; }
  }
`;
function failedDownload(record) {
	return !record.generated && (record.status === "failed" || record.status === "cancelled");
}
function mountDownloadPanel(host, manager, i18n, options = {}) {
	addShadowStyle(host.dockRoot, buttonCss);
	addShadowStyle(host.root, panelCss);
	const doc = host.root.ownerDocument;
	const win = doc.defaultView;
	const toggle = host.addDockButton(i18n.t("downloads"), options.icon ?? "<svg aria-hidden=\"true\" focusable=\"false\" t=\"1742281193586\"\n     class=\"icon\"\n     viewBox=\"0 0 1024 1024\"\n     version=\"1.1\"\n     xmlns=\"http://www.w3.org/2000/svg\"\n     p-id=\"24408\"\n     width=\"10\"\n     height=\"10\">\n    <path d=\"M1024 896v128H0v-320h128v192h768v-192h128v192zM576 554.688L810.688 320 896 405.312l-384 384-384-384L213.312 320 448 554.688V0h128v554.688z\"\n          fill=\"currentColor\"\n          p-id=\"24409\" />\n</svg>");
	toggle.id = "pp-downloads-button";
	toggle.setAttribute("aria-haspopup", "dialog");
	toggle.setAttribute("aria-expanded", "false");
	const count = doc.createElement("span");
	count.className = "pp-download-count";
	count.setAttribute("aria-hidden", "true");
	toggle.append(count);
	const panel = doc.createElement("div");
	panel.id = "pp-downloads-panel";
	panel.setAttribute("role", "dialog");
	panel.hidden = true;
	const title = doc.createElement("h2");
	title.id = "pp-downloads-heading";
	panel.setAttribute("aria-labelledby", title.id);
	toggle.setAttribute("aria-controls", panel.id);
	const header = doc.createElement("header");
	const summary = doc.createElement("p");
	summary.className = "pp-download-summary";
	const actions = doc.createElement("div");
	actions.className = "pp-download-actions";
	const menu = doc.createElement("details");
	menu.className = "pp-download-menu";
	const more = doc.createElement("summary");
	more.textContent = "⋯";
	const menuContents = doc.createElement("div");
	menuContents.className = "pp-download-menu-content";
	const list = doc.createElement("ul");
	const preview = options.recordImages ? doc.createElement("img") : void 0;
	let previewAnchor;
	if (preview) {
		preview.className = "pp-download-preview";
		preview.alt = "";
		preview.decoding = "async";
		preview.hidden = true;
		preview.addEventListener("load", () => {
			if (!previewAnchor) return;
			preview.hidden = false;
			positionPreview();
		});
		host.root.append(preview);
	}
	let records = [];
	let retryingFailed = false;
	let formatterLocale;
	let dateFormatter;
	const rows = /* @__PURE__ */ new Map();
	function formatTime(timestamp) {
		const date = new Date(timestamp);
		if (Number.isNaN(date.getTime())) return date.toString();
		if (formatterLocale !== i18n.locale || !dateFormatter) {
			formatterLocale = i18n.locale;
			dateFormatter = new Intl.DateTimeFormat(formatterLocale, {
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
				hour: "2-digit",
				minute: "2-digit"
			});
		}
		return dateFormatter.format(date);
	}
	function button(run) {
		const action = doc.createElement("button");
		action.type = "button";
		action.addEventListener("click", run);
		return action;
	}
	function iconButton(icon, className, run) {
		const action = button(run);
		action.className = "pp-download-icon " + className;
		action.innerHTML = icon;
		return action;
	}
	function hidePreview() {
		previewAnchor = void 0;
		if (preview) preview.hidden = true;
	}
	function positionPreview() {
		if (!preview || !previewAnchor) return;
		const anchor = previewAnchor.getBoundingClientRect();
		const { width, height } = preview.getBoundingClientRect();
		let left = anchor.left - width - 12;
		if (left < 12) left = anchor.right + 12;
		preview.style.left = Math.max(12, Math.min(left, win.innerWidth - width - 12)) + "px";
		preview.style.top = Math.max(12, Math.min(anchor.top + anchor.height / 2 - height / 2, win.innerHeight - height - 12)) + "px";
	}
	function showPreview(url, anchor) {
		if (!preview) return;
		previewAnchor = anchor;
		if (preview.getAttribute("src") !== url) {
			preview.hidden = true;
			preview.src = url;
			return;
		}
		if (preview.complete && preview.naturalWidth > 0) {
			preview.hidden = false;
			positionPreview();
		}
	}
	function createRow(id) {
		const item = doc.createElement("li");
		const info = doc.createElement("div");
		info.className = "pp-download-info";
		const link = doc.createElement("a");
		link.target = "_blank";
		link.rel = "noopener noreferrer";
		const status = doc.createElement("small");
		const progress = doc.createElement("progress");
		progress.max = 100;
		info.append(link, status, progress);
		const thumb = options.recordImages ? doc.createElement("img") : void 0;
		if (thumb) {
			thumb.className = "pp-download-thumb";
			thumb.alt = "";
			thumb.loading = "lazy";
			thumb.decoding = "async";
			thumb.hidden = true;
			item.append(thumb);
		}
		const abort = iconButton(stopIcon, "pp-download-abort", () => manager.cancel(id));
		const retry = iconButton(retryIcon, "pp-download-retry", () => {
			manager.retry(id);
		});
		const remove = iconButton(trashIcon, "pp-download-remove", () => {
			manager.removeRecord(id);
		});
		item.append(info, abort, retry, remove);
		const row = {
			item,
			link,
			status,
			progress,
			abort,
			retry,
			remove,
			thumb,
			record: void 0
		};
		thumb?.addEventListener("pointerenter", (event) => {
			const images = row.record && options.recordImages?.(row.record);
			if (event.pointerType === "mouse" && images) showPreview(images.preview, thumb);
		});
		thumb?.addEventListener("pointerleave", hidePreview);
		return row;
	}
	function drawRow(row, record) {
		row.record = record;
		const running = record.status === "downloading";
		const local = running && manager.isLocal(record.id);
		const removable = isRetryable(record) || record.generated === true && !running && record.status !== "completed" && record.status !== "sent";
		const images = options.recordImages?.(record);
		if (row.thumb) {
			row.thumb.hidden = !images;
			if (images && row.thumb.getAttribute("src") !== images.thumbnail) {
				hidePreview();
				row.thumb.src = images.thumbnail;
			}
		}
		row.link.href = manager.resolveRecordLink?.(record) ?? record.url;
		row.link.textContent = record.filename;
		row.abort.hidden = !local;
		row.retry.hidden = !canRetry(record);
		row.remove.hidden = !removable;
		labelButton(row.abort, i18n.format("abortDownload", record.filename));
		labelButton(row.retry, i18n.format("retryDownload", record.filename));
		labelButton(row.remove, i18n.format("removeDownload", record.filename));
		row.progress.hidden = !running;
		switch (record.status) {
			case "downloading": {
				row.progress.setAttribute("aria-label", i18n.format("downloadProgress", record.filename));
				let progressText = formatBytes(record.loaded);
				if (record.progress !== void 0) {
					const percent = Math.min(100, Math.max(0, Math.round(record.progress)));
					row.progress.value = percent;
					progressText = `${percent}%`;
				} else if (typeof record.total === "number" && Number.isFinite(record.total) && record.total > 0) {
					const percent = Math.min(100, Math.max(0, Math.floor(record.loaded / record.total * 100)));
					row.progress.value = percent;
					progressText = `${percent}% · ${progressText} / ${formatBytes(record.total)}`;
				} else row.progress.removeAttribute("value");
				row.status.textContent = i18n.format(local ? "downloadingHere" : "downloadingElsewhere", progressText);
				break;
			}
			case "completed":
			case "sent": {
				const parts = [i18n.t(record.status === "sent" ? "sentToBrowser" : "completed"), formatBytes(record.loaded)];
				if (record.completedAt !== void 0) parts.push(formatTime(record.completedAt));
				row.status.textContent = parts.join(" · ");
				break;
			}
			case "interrupted":
				row.status.textContent = i18n.t("interrupted");
				break;
			case "failed":
			case "cancelled": row.status.textContent = i18n.format("downloadFailed", i18n.t(record.status === "cancelled" ? "cancelled" : record.error === "timeout" ? "timeout" : "downloadNetworkError"));
		}
	}
	const closeButton = button(() => close(true));
	const clear = button(() => {
		manager.remove("completed");
	});
	const retry = button(async () => {
		if (retryingFailed) return;
		const failed = records.filter(failedDownload);
		retryingFailed = true;
		retry.disabled = true;
		try {
			await Promise.allSettled(failed.map(({ id }) => manager.retry(id)));
		} finally {
			retryingFailed = false;
			retry.disabled = !records.some(failedDownload);
		}
	});
	const dismiss = button(() => {
		manager.remove("retryable");
		menu.open = false;
	});
	function positionPanel() {
		if (panel.hidden) return;
		const anchor = toggle.getBoundingClientRect();
		const { width, height } = panel.getBoundingClientRect();
		const left = Math.max(12, Math.min(anchor.left - width - 12, win.innerWidth - width - 12));
		const top = Math.max(12, Math.min(anchor.bottom - height, win.innerHeight - height - 12));
		panel.style.left = left + "px";
		panel.style.top = top + "px";
	}
	function draw() {
		const active = records.filter(({ status }) => status === "downloading").length;
		const attention = records.filter(isRetryable).length;
		const completed = records.filter(({ status }) => status === "completed" || status === "sent").length;
		count.textContent = String(active);
		count.hidden = active === 0;
		toggle.dataset.active = String(active > 0);
		toggle.dataset.attention = String(attention > 0);
		toggle.setAttribute("aria-busy", String(active > 0));
		if (panel.hidden) return;
		clear.disabled = completed === 0;
		retry.disabled = retryingFailed || !records.some(failedDownload);
		dismiss.disabled = attention === 0;
		summary.textContent = records.length ? i18n.format("downloadSummary", active, completed, attention) : i18n.t("noDownloads");
		const focused = host.root.activeElement;
		const focusedRow = focused?.closest("li");
		const focusedIndex = focusedRow ? Array.from(list.children).indexOf(focusedRow) : -1;
		const ids = new Set(records.map(({ id }) => id));
		for (const [id, row] of rows) {
			if (ids.has(id)) continue;
			row.item.remove();
			rows.delete(id);
			if (row.thumb === previewAnchor) hidePreview();
		}
		let existing = list.firstElementChild;
		for (const record of records) {
			let row = rows.get(record.id);
			if (!row) {
				row = createRow(record.id);
				rows.set(record.id, row);
			}
			drawRow(row, record);
			if (existing === row.item) existing = existing.nextElementSibling;
			else list.insertBefore(row.item, existing);
		}
		if (focusedIndex >= 0 && focused && !focusedRow?.isConnected) {
			const next = list.children[Math.min(focusedIndex, list.children.length - 1)];
			(next?.querySelector(".pp-download-remove:not([hidden])") ?? next?.querySelector("a") ?? closeButton).focus({ preventScroll: true });
		}
	}
	const scheduleDraw = rafThrottle(draw, win, { leading: true });
	function translate() {
		labelButton(toggle, i18n.t("downloads"));
		title.textContent = i18n.t("downloads");
		closeButton.textContent = i18n.t("close");
		labelButton(closeButton, i18n.t("closeDownloads"));
		clear.textContent = i18n.t("clearCompleted");
		clear.title = i18n.t("clearCompletedHelp");
		retry.textContent = retry.title = i18n.t("retryFailed");
		more.title = i18n.t("moreActions");
		more.setAttribute("aria-label", more.title);
		dismiss.textContent = i18n.t("clearRetryable");
		dismiss.title = i18n.t("clearRetryableHelp");
		list.setAttribute("aria-label", i18n.t("downloadList"));
		scheduleDraw.cancel();
		draw();
	}
	function close(restoreFocus = false) {
		menu.open = false;
		hidePreview();
		panel.hidden = true;
		toggle.setAttribute("aria-expanded", "false");
		if (restoreFocus) toggle.focus();
	}
	header.append(title, closeButton);
	menuContents.append(dismiss);
	menu.append(more, menuContents);
	actions.append(clear, retry, menu);
	panel.append(header, summary, actions, list);
	host.root.append(panel);
	toggle.addEventListener("click", () => {
		if (!panel.hidden) {
			close();
			return;
		}
		options.onOpen?.();
		panel.hidden = false;
		toggle.setAttribute("aria-expanded", "true");
		scheduleDraw.cancel();
		draw();
		positionPanel();
		closeButton.focus();
	});
	doc.addEventListener("click", (event) => {
		if (!event.isTrusted || panel.hidden) return;
		const path = event.composedPath();
		if (!path.includes(menu)) menu.open = false;
		if (!path.includes(panel) && !path.includes(toggle)) close();
	});
	doc.addEventListener("keydown", (event) => {
		if (event.key !== "Escape" || panel.hidden) return;
		event.preventDefault();
		if (menu.open) {
			menu.open = false;
			more.focus();
		} else close(true);
	});
	const schedulePositionPanel = rafThrottle(() => {
		positionPanel();
		if (preview && previewAnchor && !preview.hidden) positionPreview();
	}, win);
	new ResizeObserver(schedulePositionPanel).observe(panel, { box: "border-box" });
	list.addEventListener("scroll", hidePreview, { passive: true });
	win.addEventListener("resize", hidePreview);
	win.addEventListener("resize", schedulePositionPanel);
	manager.subscribe((snapshot) => {
		records = snapshot;
		scheduleDraw();
	});
	i18n.subscribe(translate);
	translate();
}

// ../../packages/core/src/downloads/sensitive.ts
const DEFAULT_SENSITIVE_DOWNLOAD_DIRECTORY = "sensitive";
const DEFAULT_EXTREME_DOWNLOAD_DIRECTORY = "extreme";
const INVALID_DIRECTORY_CHAR_RE = /[<>:"|?*\x00-\x1f\x7f]/;
const ABSOLUTE_PATH_RE = /^(?:[/\\]|[a-zA-Z]:)/;
function isBrowserApiDownloadMode() {
	return typeof GM_download === "function" && globalThis.GM_info?.downloadMode === "browser";
}
function normalizeDownloadDirectory(raw) {
	const trimmed = raw.trim();
	if (!trimmed) return {
		ok: true,
		value: ""
	};
	if (ABSOLUTE_PATH_RE.test(trimmed)) return {
		ok: false,
		error: "errDownloadDirectory"
	};
	const normalized = trimmed.replace(/\\/g, "/").replace(/\/+$/g, "");
	if (!normalized) return {
		ok: false,
		error: "errDownloadDirectory"
	};
	const segments = normalized.split("/");
	for (const segment of segments) if (!segment || segment === "." || segment === ".." || INVALID_DIRECTORY_CHAR_RE.test(segment) || /[. ]$/.test(segment)) return {
		ok: false,
		error: "errDownloadDirectory"
	};
	return {
		ok: true,
		value: segments.join("/")
	};
}
function createSensitiveDownloadSettings(overrides) {
	const group = overrides?.group ?? "downloads";
	const section = overrides?.section ?? "common";
	return [
		{
			key: "separateSensitiveDownloads",
			kind: "boolean",
			group,
			section,
			label: "separateSensitiveDownloads",
			description: "separateSensitiveDownloadsDesc",
			defaultValue: false,
			beforeEnable: () => isBrowserApiDownloadMode() ? void 0 : "errBrowserApiDownloadModeRequired"
		},
		{
			key: "sensitiveDownloadDirectory",
			kind: "text",
			group,
			section,
			label: "sensitiveDownloadDirectory",
			description: "sensitiveDownloadDirectoryDesc",
			defaultValue: "",
			placeholder: DEFAULT_SENSITIVE_DOWNLOAD_DIRECTORY,
			parse: normalizeDownloadDirectory
		},
		{
			key: "extremeDownloadDirectory",
			kind: "text",
			group,
			section,
			label: "extremeDownloadDirectory",
			description: "extremeDownloadDirectoryDesc",
			defaultValue: "",
			placeholder: DEFAULT_EXTREME_DOWNLOAD_DIRECTORY,
			parse: normalizeDownloadDirectory
		}
	];
}
const sensitiveDownloadSettings = createSensitiveDownloadSettings();
function resolveSensitiveDownloadDirectory(settings, level) {
	if (!settings.separateSensitiveDownloads || level === "none") return;
	if (level === "extreme") {
		const parsed = normalizeDownloadDirectory(settings.extremeDownloadDirectory);
		return parsed.ok && parsed.value || "extreme";
	}
	const parsed = normalizeDownloadDirectory(settings.sensitiveDownloadDirectory);
	return parsed.ok && parsed.value || "sensitive";
}

// src/utils/logger.ts
const iLog = createLogger("Pixiv Preview");

// ../../packages/core/src/i18n/messages/de.ts
var de_default$1 = {
	settings: "Einstellungen",
	general: "Allgemein",
	preview: "Vorschau",
	advanced: "Erweiterte Einstellungen",
	language: "Sprache",
	auto: "Seitensprache folgen",
	enablePreview: "Vorschau aktivieren",
	hoverDelay: "Hover-Verzögerung",
	holdDelay: "Dauer des Langdrucks",
	overlayDelay: "Verzögerung der Ladeanzeige",
	downloadNoticeMs: "Anzeigedauer der Download-Meldung",
	favorite: "Favorit",
	showFavoriteCount: "Favoritenzahl anzeigen",
	favoriteColorTiers: "Badge-Farbstufen (%1)",
	favoriteColorTiersDesc: "Abgleich vom kleinsten zum größten Schwellenwert (≤); darüber gilt die Farbe für höhere Werte.",
	favoriteColorAddTier: "Stufe hinzufügen",
	favoriteColorRemoveTier: "Stufe entfernen",
	favoriteColorOverflow: "Über allen Schwellenwerten",
	favoriteColorThreshold: "Schwellenwert (≤)",
	favoriteColorPicker: "Badge-Farbe",
	autoFavoriteOnDownload: "Beim Original-Download automatisch favorisieren",
	longImage: "Langes Bild",
	longImageAspectRatio: "Seitenverhältnis für lange Bilder",
	longImageAspectRatioDesc: "Bilder mit Höhe/Breite ab diesem Wert (und höher als der Ansichtsbereich) nutzen eine oben ausgerichtete, scrollbare Vorschau.",
	tags: "Tags",
	hideFavorited: "Favoriten ausblenden",
	downloads: "Downloads",
	download: "Original herunterladen",
	downloadTooltip: "Original herunterladen (Strg+D, angeheftet D)",
	backToTop: "Nach oben",
	previous: "Vorheriges Bild",
	next: "Nächstes Bild",
	close: "Schließen",
	fullscreen: "Vollbild (Umschalten mit Shift)",
	exitFullscreen: "Vollbild beenden (Umschalten mit Shift)",
	save: "Speichern",
	saved: "Einstellungen gespeichert.",
	restore: "Standard",
	restoreAll: "Alle zurücksetzen",
	undo: "Änderung verwerfen",
	unlimited: "Unbegrenzt",
	invalid: "Gültige Option wählen.",
	errRequired: "Wert eingeben.",
	errNumber: "Gültige endliche Zahl eingeben.",
	errInteger: "Ganze Zahl eingeben.",
	errPositive: "Muss größer als 0 sein.",
	errNonNegative: "Muss mindestens 0 sein.",
	errMin: "Muss mindestens %1 betragen.",
	errMax: "Darf höchstens %1 betragen.",
	errColor: "Bitte eine gültige Farbe wählen.",
	errThresholdOrder: "Muss größer als der vorherige Schwellenwert sein.",
	errOption: "Gültige Option wählen.",
	saveFailed: "Einstellungen konnten nicht gespeichert werden.",
	loading: "Wird geladen…",
	downloaded: "Gespeichert",
	sentToBrowser: "An Browser gesendet",
	downloading: "Wird geladen",
	downloadingHere: "Wird geladen %1",
	downloadingElsewhere: "Lädt in anderem Tab %1",
	failed: "Fehlgeschlagen",
	interrupted: "Unterbrochen",
	cancelled: "Abgebrochen",
	timeout: "Zeitüberschreitung beim Download",
	completed: "Abgeschlossen",
	retryable: "Ausstehend",
	cancel: "Abbrechen",
	retry: "Wiederholen",
	remove: "Entfernen",
	clearCompleted: "Abgeschlossene leeren",
	retryAll: "Alle wiederholen",
	clearRetryable: "Ausstehende verwerfen",
	noDownloads: "Noch keine Downloads.",
	restoreField: "Standard für %1 wiederherstellen",
	undoField: "Änderungen an %1 verwerfen",
	confirmDiscard: "Es gibt ungespeicherte Änderungen. Schließen und Änderungen verwerfen?",
	validationFailed: "Ungültiger Wert für %1 (%2)",
	closeDownloads: "Download-Verlauf schließen",
	clearCompletedHelp: "Abgeschlossene Download-Einträge entfernen",
	retryFailed: "Fehlgeschlagene Downloads wiederholen",
	moreActions: "Weitere Aktionen",
	clearRetryableHelp: "Alle ausstehenden Download-Einträge entfernen",
	downloadList: "Bild-Downloads",
	downloadSummary: "%1 aktiv · %2 abgeschlossen · %3 ausstehend",
	downloadProgress: "Download-Fortschritt für %1",
	abortDownload: "Download von %1 abbrechen",
	retryDownload: "Download von %1 wiederholen",
	removeDownload: "Eintrag für %1 entfernen",
	downloadFailed: "Download fehlgeschlagen: %1",
	downloadNetworkError: "Netzwerkfehler",
	separateSensitiveDownloads: "Sensible Medien in separaten Ordnern speichern",
	separateSensitiveDownloadsDesc: "Speichert sensible und extreme Medien in Unterordnern des Browser-Downloadordners. Erfordert den Tampermonkey-Downloadmodus „Browser-API“.",
	sensitiveDownloadDirectory: "Ordner für sensible Medien",
	sensitiveDownloadDirectoryDesc: "Relativer Pfad im Browser-Downloadordner (z. B. sensitive oder nsfw). Leer lassen für „sensitive“.",
	extremeDownloadDirectory: "Ordner für extreme Medien",
	extremeDownloadDirectoryDesc: "Relativer Pfad für R-18G- oder Gewaltmedien. Leer lassen für „extreme“.",
	errBrowserApiDownloadModeRequired: "Erfordert den Tampermonkey-Downloadmodus „Browser-API“. Öffne Tampermonkey-Übersicht → Einstellungen → Konfigurationsmodus: Erweitert → Downloads BETA → Downloadmodus: Browser-API und lade die Seite neu.",
	errDownloadDirectory: "Gib einen gültigen relativen Ordnerpfad ein (kein führender Schrägstrich, Laufwerksbuchstabe, „..“ oder Sonderzeichen)."
};

// ../../packages/core/src/i18n/messages/en.ts
var en_default$1 = {
	settings: "Settings",
	general: "General",
	preview: "Preview",
	advanced: "Advanced settings",
	language: "Language",
	auto: "Use page language",
	enablePreview: "Enable previews",
	hoverDelay: "Hover delay",
	holdDelay: "Long-press duration",
	overlayDelay: "Page loading bar delay",
	downloadNoticeMs: "Download message duration",
	favorite: "Favorite",
	showFavoriteCount: "Show favorite count",
	favoriteColorTiers: "%1 badge colors",
	favoriteColorTiersDesc: "Match counts from lowest to highest threshold (≤); higher counts use the overflow color.",
	favoriteColorAddTier: "Add tier",
	favoriteColorRemoveTier: "Remove tier",
	favoriteColorOverflow: "Above all thresholds",
	favoriteColorThreshold: "Threshold (≤)",
	favoriteColorPicker: "Badge color",
	autoFavoriteOnDownload: "Auto-favorite on original download",
	longImage: "Long image",
	longImageAspectRatio: "Long image aspect ratio",
	longImageAspectRatioDesc: "Images with height/width at or above this ratio (and taller than the viewport) use top-aligned scrollable preview.",
	tags: "Tags",
	hideFavorited: "Hide favorites",
	downloads: "Downloads",
	download: "Download original",
	downloadTooltip: "Download original (Ctrl+D, or D when pinned)",
	backToTop: "Back to top",
	previous: "Previous image",
	next: "Next image",
	close: "Close",
	fullscreen: "Fullscreen (Shift to toggle)",
	exitFullscreen: "Exit fullscreen (Shift to toggle)",
	save: "Save",
	saved: "Settings saved.",
	restore: "Restore default",
	restoreAll: "Restore all defaults",
	undo: "Undo edit",
	unlimited: "Unlimited",
	invalid: "Enter a value within the permitted range.",
	errRequired: "Enter a value.",
	errNumber: "Enter a valid, finite number.",
	errInteger: "Enter a whole number.",
	errPositive: "Must be greater than 0.",
	errNonNegative: "Must be 0 or greater.",
	errMin: "Must be at least %1.",
	errMax: "Must be at most %1.",
	errColor: "Choose a valid hex color.",
	errThresholdOrder: "Must be greater than the previous threshold.",
	errOption: "Choose a valid option.",
	saveFailed: "Settings could not be saved.",
	loading: "Loading…",
	downloaded: "Saved",
	sentToBrowser: "Sent to browser",
	downloading: "Downloading",
	downloadingHere: "Downloading %1",
	downloadingElsewhere: "Downloading in another tab %1",
	failed: "Failed",
	interrupted: "Interrupted",
	cancelled: "Cancelled",
	timeout: "Timed out",
	completed: "Completed",
	retryable: "Needs attention",
	cancel: "Cancel",
	retry: "Retry",
	remove: "Remove",
	clearCompleted: "Clear completed",
	retryAll: "Retry all",
	clearRetryable: "Dismiss all",
	noDownloads: "No downloads yet",
	restoreField: "Restore default for %1",
	undoField: "Undo changes to %1",
	confirmDiscard: "You have unsaved changes. Close and discard them?",
	validationFailed: "Check the value for %1 (%2)",
	closeDownloads: "Close download history",
	clearCompletedHelp: "Clear completed download records",
	retryFailed: "Retry all failed downloads",
	moreActions: "More actions",
	clearRetryableHelp: "Dismiss all pending retry records",
	downloadList: "Image downloads",
	downloadSummary: "%1 downloading · %2 completed · %3 awaiting retry",
	downloadProgress: "Download progress for %1",
	abortDownload: "Stop downloading %1",
	retryDownload: "Retry downloading %1",
	removeDownload: "Remove the record for %1",
	downloadFailed: "Download failed: %1",
	downloadNetworkError: "Network error",
	separateSensitiveDownloads: "Save sensitive media in separate folders",
	separateSensitiveDownloadsDesc: "Save sensitive and extreme media into subdirectories under your browser download folder. Requires Tampermonkey Browser API download mode.",
	sensitiveDownloadDirectory: "Sensitive media folder",
	sensitiveDownloadDirectoryDesc: "Relative path under your browser download folder (e.g. sensitive or nsfw). Leave blank for \"sensitive\".",
	extremeDownloadDirectory: "Extreme media folder",
	extremeDownloadDirectoryDesc: "Relative path for R-18G or graphic violence media. Leave blank for \"extreme\".",
	errBrowserApiDownloadModeRequired: "Requires Tampermonkey Browser API download mode. Open Tampermonkey Dashboard -> Settings -> Config mode: Advanced -> Downloads BETA -> Download Mode: Browser API, then reload.",
	errDownloadDirectory: "Enter a valid relative folder path (no leading slash, drive letter, \"..\", or special characters)."
};

// ../../packages/core/src/i18n/messages/fr.ts
var fr_default$1 = {
	settings: "Paramètres",
	general: "Général",
	preview: "Aperçu",
	advanced: "Paramètres avancés",
	language: "Langue",
	auto: "Suivre la langue de la page",
	enablePreview: "Activer les aperçus",
	hoverDelay: "Délai au survol",
	holdDelay: "Durée de l'appui long",
	overlayDelay: "Délai de l'indicateur de chargement de page",
	downloadNoticeMs: "Durée du message de téléchargement",
	favorite: "Favori",
	showFavoriteCount: "Afficher le nombre de favoris",
	favoriteColorTiers: "Couleurs du badge (%1)",
	favoriteColorTiersDesc: "Applique la couleur du plus petit au plus grand seuil (≤) ; au-delà, utilise la couleur supérieure.",
	favoriteColorAddTier: "Ajouter un niveau",
	favoriteColorRemoveTier: "Supprimer le niveau",
	favoriteColorOverflow: "Au-dessus de tous les seuils",
	favoriteColorThreshold: "Seuil (≤)",
	favoriteColorPicker: "Couleur du badge",
	autoFavoriteOnDownload: "Ajouter aux favoris lors du téléchargement de l'original",
	longImage: "Image longue",
	longImageAspectRatio: "Ratio des images longues",
	longImageAspectRatioDesc: "Les images dont le ratio hauteur/largeur atteint ce seuil (et dépassent la fenêtre) utilisent un aperçu aligné en haut et défilable.",
	tags: "Tags",
	hideFavorited: "Masquer les favoris",
	downloads: "Téléchargements",
	download: "Télécharger l'original",
	downloadTooltip: "Télécharger l'original (Ctrl+D, ou D si épinglé)",
	backToTop: "Haut de page",
	previous: "Image précédente",
	next: "Image suivante",
	close: "Fermer",
	fullscreen: "Plein écran (Shift pour basculer)",
	exitFullscreen: "Quitter le plein écran (Shift pour basculer)",
	save: "Enregistrer",
	saved: "Paramètres enregistrés.",
	restore: "Par défaut",
	restoreAll: "Tout réinitialiser",
	undo: "Annuler la modification",
	unlimited: "Illimité",
	invalid: "Choisissez une option valide.",
	errRequired: "Saisissez une valeur.",
	errNumber: "Saisissez un nombre fini valide.",
	errInteger: "Saisissez un nombre entier.",
	errPositive: "Doit être supérieur à 0.",
	errNonNegative: "Doit être supérieur ou égal à 0.",
	errMin: "Doit être d'au moins %1.",
	errMax: "Doit être d'au plus %1.",
	errColor: "Choisissez une couleur valide.",
	errThresholdOrder: "Doit être supérieur au seuil précédent.",
	errOption: "Choisissez une option valide.",
	saveFailed: "Impossible d'enregistrer les paramètres.",
	loading: "Chargement…",
	downloaded: "Enregistré",
	sentToBrowser: "Envoyé au navigateur",
	downloading: "Téléchargement",
	downloadingHere: "Téléchargement %1",
	downloadingElsewhere: "Téléchargement dans un autre onglet %1",
	failed: "Échec",
	interrupted: "Interrompu",
	cancelled: "Annulé",
	timeout: "Délai de téléchargement dépassé",
	completed: "Terminé",
	retryable: "À vérifier",
	cancel: "Annuler",
	retry: "Réessayer",
	remove: "Supprimer",
	clearCompleted: "Effacer les terminés",
	retryAll: "Tout réessayer",
	clearRetryable: "Ignorer les reprises",
	noDownloads: "Aucun téléchargement pour le moment.",
	restoreField: "Rétablir la valeur par défaut de %1",
	undoField: "Annuler les modifications de %1",
	confirmDiscard: "Vous avez des modifications non enregistrées. Fermer et les ignorer ?",
	validationFailed: "Vérifiez la valeur de %1 (%2)",
	closeDownloads: "Fermer l'historique des téléchargements",
	clearCompletedHelp: "Effacer les téléchargements terminés",
	retryFailed: "Réessayer les téléchargements échoués",
	moreActions: "Plus d'actions",
	clearRetryableHelp: "Supprimer toutes les reprises en attente",
	downloadList: "Téléchargements d'images",
	downloadSummary: "%1 en cours · %2 terminé(s) · %3 en attente",
	downloadProgress: "Progression du téléchargement pour %1",
	abortDownload: "Arrêter le téléchargement de %1",
	retryDownload: "Réessayer le téléchargement de %1",
	removeDownload: "Supprimer l'entrée pour %1",
	downloadFailed: "Échec du téléchargement : %1",
	downloadNetworkError: "Erreur réseau",
	separateSensitiveDownloads: "Enregistrer les médias sensibles dans des dossiers séparés",
	separateSensitiveDownloadsDesc: "Enregistre les médias sensibles et extrêmes dans des sous-dossiers du dossier de téléchargement. Nécessite le mode de téléchargement « API du navigateur » de Tampermonkey.",
	sensitiveDownloadDirectory: "Dossier des médias sensibles",
	sensitiveDownloadDirectoryDesc: "Chemin relatif dans le dossier de téléchargement (ex. sensitive ou nsfw). Laissez vide pour « sensitive ».",
	extremeDownloadDirectory: "Dossier des médias extrêmes",
	extremeDownloadDirectoryDesc: "Chemin relatif pour les médias R-18G ou violents. Laissez vide pour « extreme ».",
	errBrowserApiDownloadModeRequired: "Nécessite le mode de téléchargement « API du navigateur » de Tampermonkey. Ouvrez le tableau de bord Tampermonkey → Paramètres → Mode de configuration : Avancé → Téléchargements BETA → Mode de téléchargement : API du navigateur, puis rechargez la page.",
	errDownloadDirectory: "Saisissez un chemin de dossier relatif valide (sans barre initiale, lettre de lecteur, « .. » ni caractères interdits)."
};

// ../../packages/core/src/i18n/messages/ja.ts
var ja_default$1 = {
	settings: "設定",
	general: "一般",
	preview: "プレビュー",
	advanced: "詳細設定",
	language: "表示言語",
	auto: "ページの言語に従う",
	enablePreview: "プレビューを有効にする",
	hoverDelay: "ホバー時の待ち時間",
	holdDelay: "長押し時間",
	overlayDelay: "ページ読み込みインジケーターの待ち時間",
	downloadNoticeMs: "ダウンロード通知の表示時間",
	favorite: "お気に入り",
	showFavoriteCount: "お気に入り数を表示",
	favoriteColorTiers: "%1バッジの色設定",
	favoriteColorTiersDesc: "しきい値が低い順に一致（≤）し、すべての上限を超えると超過時の色を使います。",
	favoriteColorAddTier: "段階を追加",
	favoriteColorRemoveTier: "段階を削除",
	favoriteColorOverflow: "すべてのしきい値超",
	favoriteColorThreshold: "しきい値（≤）",
	favoriteColorPicker: "バッジの色",
	autoFavoriteOnDownload: "オリジナル保存時に自動でお気に入り",
	longImage: "縦長",
	longImageAspectRatio: "縦長画像の縦横比しきい値",
	longImageAspectRatioDesc: "高さ/幅がこの値以上で画面より縦に長い画像は、上部から見やすく表示し縦スクロールで閲覧します。",
	tags: "タグ",
	hideFavorited: "お気に入りを非表示",
	downloads: "ダウンロード",
	download: "オリジナルをダウンロード",
	downloadTooltip: "オリジナルをダウンロード（Ctrl+D、ピン留め時は D）",
	backToTop: "トップへ戻る",
	previous: "前の画像",
	next: "次の画像",
	close: "閉じる",
	fullscreen: "全画面表示（Shift で切替）",
	exitFullscreen: "全画面表示を終了（Shift で切替）",
	save: "保存",
	saved: "設定を保存しました。",
	restore: "初期値に戻す",
	restoreAll: "すべて初期値に戻す",
	undo: "変更前に戻す",
	unlimited: "無制限",
	invalid: "有効な項目を選択してください。",
	errRequired: "値を入力してください。",
	errNumber: "有限の数値を入力してください。",
	errInteger: "整数を入力してください。",
	errPositive: "0 より大きい値を入力してください。",
	errNonNegative: "0 以上の値を入力してください。",
	errMin: "%1 以上にしてください。",
	errMax: "%1 以下にしてください。",
	errColor: "有効な色を選択してください。",
	errThresholdOrder: "前の段階のしきい値より大きくしてください。",
	errOption: "有効な項目を選択してください。",
	saveFailed: "設定を保存できませんでした。",
	loading: "読み込み中…",
	downloaded: "保存済み",
	sentToBrowser: "ブラウザに送信済み",
	downloading: "ダウンロード中",
	downloadingHere: "ダウンロード中 %1",
	downloadingElsewhere: "別のタブでダウンロード中 %1",
	failed: "失敗しました",
	interrupted: "中断",
	cancelled: "キャンセル済み",
	timeout: "ダウンロードがタイムアウトしました",
	completed: "完了",
	retryable: "要確認",
	cancel: "キャンセル",
	retry: "再試行",
	remove: "削除",
	clearCompleted: "完了した履歴を消去",
	retryAll: "すべて再試行",
	clearRetryable: "再試行待ちをすべて消去",
	noDownloads: "ダウンロード履歴はありません。",
	restoreField: "%1 を初期値に戻す",
	undoField: "%1 を変更前に戻す",
	confirmDiscard: "未保存の変更があります。変更を破棄して閉じますか？",
	validationFailed: "%1 の値を確認してください（%2）",
	closeDownloads: "ダウンロード履歴を閉じる",
	clearCompletedHelp: "完了したダウンロードの履歴を消去",
	retryFailed: "失敗したダウンロードをすべて再試行",
	moreActions: "その他の操作",
	clearRetryableHelp: "再試行待ちの履歴をすべて消去",
	downloadList: "画像ダウンロード一覧",
	downloadSummary: "ダウンロード中 %1 件 · 完了 %2 件 · 再試行待ち %3 件",
	downloadProgress: "%1 のダウンロード進捗",
	abortDownload: "%1 のダウンロードを中止",
	retryDownload: "%1 のダウンロードを再試行",
	removeDownload: "%1 の履歴を削除",
	downloadFailed: "ダウンロードに失敗しました（%1）",
	downloadNetworkError: "ネットワークエラー",
	separateSensitiveDownloads: "センシティブなメディアを別フォルダに保存",
	separateSensitiveDownloadsDesc: "センシティブ・過激なメディアをブラウザのデフォルトダウンロード先配下のサブフォルダに保存します。Tampermonkey の「ブラウザ API」ダウンロードモードが必要です。",
	sensitiveDownloadDirectory: "センシティブ保存先フォルダ",
	sensitiveDownloadDirectoryDesc: "デフォルトダウンロード先からの相対パス（例: sensitive、nsfw）。空欄時は sensitive を使用します。",
	extremeDownloadDirectory: "過激コンテンツ保存先フォルダ",
	extremeDownloadDirectoryDesc: "R-18G や暴力描写メディア用の相対パス。空欄時は extreme を使用します。",
	errBrowserApiDownloadModeRequired: "Tampermonkey の「ブラウザ API」ダウンロードモードが必要です。管理画面 → 設定 → 設定モードを「高度」→ ダウンロード BETA → ダウンロードモードを「ブラウザ API」に変更し、ページを再読み込みしてください。",
	errDownloadDirectory: "有効な相対フォルダパスを入力してください（先頭スラッシュ、ドライブ文字、「..」、使用不可文字は不可）。"
};

// ../../packages/core/src/i18n/messages/ko.ts
var ko_default$1 = {
	settings: "설정",
	general: "일반",
	preview: "미리보기",
	advanced: "고급 설정",
	language: "표시 언어",
	auto: "페이지 언어 따르기",
	enablePreview: "미리보기 사용",
	hoverDelay: "마우스 오버 대기 시간",
	holdDelay: "길게 누르기 시간",
	overlayDelay: "페이지 로딩 표시 대기 시간",
	downloadNoticeMs: "다운로드 알림 표시 시간",
	favorite: "즐겨찾기",
	showFavoriteCount: "즐겨찾기 수 표시",
	favoriteColorTiers: "%1 배지 색상 단계",
	favoriteColorTiersDesc: "낮은 기준값부터 차례로 일치(≤)하며 모든 기준을 초과하면 초과 색상을 사용합니다.",
	favoriteColorAddTier: "단계 추가",
	favoriteColorRemoveTier: "단계 삭제",
	favoriteColorOverflow: "모든 기준 초과",
	favoriteColorThreshold: "기준값 (≤)",
	favoriteColorPicker: "배지 색상",
	autoFavoriteOnDownload: "원본 다운로드 시 자동 즐겨찾기",
	longImage: "긴 이미지",
	longImageAspectRatio: "긴 이미지 세로 비율 기준",
	longImageAspectRatioDesc: "세로/가로 비율이 이 값 이상이고 화면보다 긴 이미지는 상단부터 선명하게 표시하며 세로 스크롤로 탐색합니다.",
	tags: "태그",
	hideFavorited: "즐겨찾기 숨기기",
	downloads: "다운로드",
	download: "원본 다운로드",
	downloadTooltip: "원본 다운로드 (Ctrl+D, 고정 시 D)",
	backToTop: "맨 위로",
	previous: "이전 이미지",
	next: "다음 이미지",
	close: "닫기",
	fullscreen: "전체 화면 (Shift로 전환)",
	exitFullscreen: "전체 화면 종료 (Shift로 전환)",
	save: "저장",
	saved: "설정을 저장했습니다.",
	restore: "기본값으로 되돌리기",
	restoreAll: "모든 설정을 기본값으로 되돌리기",
	undo: "변경 전으로 되돌리기",
	unlimited: "무제한",
	invalid: "올바른 옵션을 선택해 주세요.",
	errRequired: "값을 입력해 주세요.",
	errNumber: "유효한 유한수를 입력해 주세요.",
	errInteger: "정수를 입력해 주세요.",
	errPositive: "0보다 커야 합니다.",
	errNonNegative: "0 이상이어야 합니다.",
	errMin: "%1 이상이어야 합니다.",
	errMax: "%1 이하여야 합니다.",
	errColor: "올바른 색상을 선택하세요.",
	errThresholdOrder: "이전 단계 기준값보다 커야 합니다.",
	errOption: "올바른 옵션을 선택해 주세요.",
	saveFailed: "설정을 저장하지 못했습니다.",
	loading: "불러오는 중…",
	downloaded: "저장됨",
	sentToBrowser: "브라우저로 전달됨",
	downloading: "다운로드 중",
	downloadingHere: "다운로드 중 %1",
	downloadingElsewhere: "다른 탭에서 다운로드 중 %1",
	failed: "실패",
	interrupted: "중단됨",
	cancelled: "취소됨",
	timeout: "다운로드 시간이 초과되었습니다",
	completed: "완료됨",
	retryable: "확인 필요",
	cancel: "취소",
	retry: "다시 시도",
	remove: "제거",
	clearCompleted: "완료된 기록 지우기",
	retryAll: "모두 다시 시도",
	clearRetryable: "재시도 대기 모두 지우기",
	noDownloads: "다운로드 기록이 없습니다.",
	restoreField: "%1 기본값으로 되돌리기",
	undoField: "%1 변경 전으로 되돌리기",
	confirmDiscard: "저장하지 않은 변경 사항이 있습니다. 변경 사항을 버리고 닫을까요?",
	validationFailed: "%1 값을 확인해 주세요(%2)",
	closeDownloads: "다운로드 기록 닫기",
	clearCompletedHelp: "완료된 다운로드 기록 지우기",
	retryFailed: "실패한 다운로드 모두 다시 시도",
	moreActions: "추가 작업",
	clearRetryableHelp: "재시도 대기 기록 모두 지우기",
	downloadList: "이미지 다운로드 목록",
	downloadSummary: "다운로드 중 %1개 · 완료 %2개 · 재시도 대기 %3개",
	downloadProgress: "%1 다운로드 진행률",
	abortDownload: "%1 다운로드 중지",
	retryDownload: "%1 다운로드 다시 시도",
	removeDownload: "%1 기록 삭제",
	downloadFailed: "다운로드 실패: %1",
	downloadNetworkError: "네트워크 오류",
	separateSensitiveDownloads: "민감한 미디어를 별도 폴더에 저장",
	separateSensitiveDownloadsDesc: "민감하거나 극단적인 미디어를 브라우저 기본 다운로드 폴더의 하위 폴더에 저장합니다. Tampermonkey의 브라우저 API 다운로드 모드가 필요합니다.",
	sensitiveDownloadDirectory: "민감한 미디어 폴더",
	sensitiveDownloadDirectoryDesc: "기본 다운로드 폴더 기준 상대 경로(예: sensitive 또는 nsfw). 비워 두면 sensitive를 사용합니다.",
	extremeDownloadDirectory: "극단적 미디어 폴더",
	extremeDownloadDirectoryDesc: "R-18G 또는 잔혹한 폭력 미디어용 상대 경로. 비워 두면 extreme을 사용합니다.",
	errBrowserApiDownloadModeRequired: "Tampermonkey 브라우저 API 다운로드 모드가 필요합니다. Tampermonkey 대시보드 → 설정 → 설정 모드: 고급 → 다운로드 BETA → 다운로드 모드: 브라우저 API로 변경한 뒤 페이지를 새로고침하세요.",
	errDownloadDirectory: "유효한 상대 폴더 경로를 입력하세요(선행 슬래시, 드라이브 문자, \"..\" 및 특수문자 불가)."
};

// ../../packages/core/src/i18n/messages/ru.ts
var ru_default$1 = {
	settings: "Настройки",
	general: "Общие",
	preview: "Предпросмотр",
	advanced: "Расширенные настройки",
	language: "Язык интерфейса",
	auto: "Как на странице",
	enablePreview: "Включить предпросмотр",
	hoverDelay: "Задержка при наведении",
	holdDelay: "Длительность удержания",
	overlayDelay: "Задержка индикатора загрузки страницы",
	downloadNoticeMs: "Длительность уведомления о загрузке",
	favorite: "Избранное",
	showFavoriteCount: "Показывать число добавлений в избранное",
	favoriteColorTiers: "Цвета значка (%1)",
	favoriteColorTiersDesc: "Сравнение по порогам по возрастанию (≤); выше всех порогов используется отдельный цвет.",
	favoriteColorAddTier: "Добавить уровень",
	favoriteColorRemoveTier: "Удалить уровень",
	favoriteColorOverflow: "Выше всех порогов",
	favoriteColorThreshold: "Порог (≤)",
	favoriteColorPicker: "Цвет значка",
	autoFavoriteOnDownload: "Автоматически добавлять в избранное при скачивании оригинала",
	longImage: "Длинное",
	longImageAspectRatio: "Порог пропорций длинных изображений",
	longImageAspectRatioDesc: "Изображения с отношением высоты к ширине не ниже этого порога (и выше окна) открываются с чётким верхом и вертикальной прокруткой.",
	tags: "Теги",
	hideFavorited: "Скрыть избранное",
	downloads: "Загрузки",
	download: "Скачать оригинал",
	downloadTooltip: "Скачать оригинал (Ctrl+D или D при закреплении)",
	backToTop: "Наверх",
	previous: "Предыдущее изображение",
	next: "Следующее изображение",
	close: "Закрыть",
	fullscreen: "Полноэкранный режим (Shift для переключения)",
	exitFullscreen: "Выйти из полноэкранного режима (Shift для переключения)",
	save: "Сохранить",
	saved: "Настройки сохранены.",
	restore: "По умолчанию",
	restoreAll: "Сбросить всё",
	undo: "Отменить изменение",
	unlimited: "Без ограничений",
	invalid: "Выберите допустимый вариант.",
	errRequired: "Введите значение.",
	errNumber: "Введите корректное конечное число.",
	errInteger: "Введите целое число.",
	errPositive: "Должно быть больше 0.",
	errNonNegative: "Не может быть меньше 0.",
	errMin: "Не может быть меньше %1.",
	errMax: "Не может быть больше %1.",
	errColor: "Выберите корректный цвет.",
	errThresholdOrder: "Значение должно быть больше предыдущего порога.",
	errOption: "Выберите допустимый вариант.",
	saveFailed: "Не удалось сохранить настройки.",
	loading: "Загрузка…",
	downloaded: "Сохранено",
	sentToBrowser: "Передано браузеру",
	downloading: "Загрузка",
	downloadingHere: "Загрузка %1",
	downloadingElsewhere: "Загрузка в другой вкладке %1",
	failed: "Ошибка",
	interrupted: "Прервано",
	cancelled: "Отменено",
	timeout: "Превышено время ожидания",
	completed: "Завершено",
	retryable: "Требует внимания",
	cancel: "Отмена",
	retry: "Повторить",
	remove: "Удалить",
	clearCompleted: "Очистить завершённые",
	retryAll: "Повторить все",
	clearRetryable: "Скрыть ожидающие повтора",
	noDownloads: "Загрузок пока нет.",
	restoreField: "Сбросить «%1» по умолчанию",
	undoField: "Отменить изменения для «%1»",
	confirmDiscard: "Есть несохранённые изменения. Закрыть и отменить их?",
	validationFailed: "Проверьте значение «%1» (%2)",
	closeDownloads: "Закрыть историю загрузок",
	clearCompletedHelp: "Удалить записи о завершённых загрузках",
	retryFailed: "Повторить неудачные загрузки",
	moreActions: "Другие действия",
	clearRetryableHelp: "Удалить все записи, ожидающие повтора",
	downloadList: "Список загрузок изображений",
	downloadSummary: "Загружается: %1 · Завершено: %2 · Ожидают повтора: %3",
	downloadProgress: "Прогресс загрузки %1",
	abortDownload: "Остановить загрузку %1",
	retryDownload: "Повторить загрузку %1",
	removeDownload: "Удалить запись %1",
	downloadFailed: "Ошибка загрузки: %1",
	downloadNetworkError: "Ошибка сети",
	separateSensitiveDownloads: "Сохранять чувствительный контент в отдельные папки",
	separateSensitiveDownloadsDesc: "Сохраняет чувствительные и экстремальные медиа в подпапки стандартной папки загрузок браузера. Требуется режим загрузки Tampermonkey «API браузера».",
	sensitiveDownloadDirectory: "Папка для чувствительного контента",
	sensitiveDownloadDirectoryDesc: "Относительный путь внутри папки загрузок (например, sensitive или nsfw). Оставьте пустым для «sensitive».",
	extremeDownloadDirectory: "Папка для экстремального контента",
	extremeDownloadDirectoryDesc: "Относительный путь для R-18G или сцен насилия. Оставьте пустым для «extreme».",
	errBrowserApiDownloadModeRequired: "Требуется режим загрузки Tampermonkey «API браузера». Откройте панель Tampermonkey → Настройки → Режим конфигурации: Продвинутый → Загрузки BETA → Режим загрузки: API браузера, затем обновите страницу.",
	errDownloadDirectory: "Введите корректный относительный путь к папке (без начального слеша, буквы диска, «..» и запрещённых символов)."
};

// ../../packages/core/src/i18n/messages/zh-cn.ts
var zh_cn_default = {
	settings: "设置",
	general: "常规",
	preview: "预览",
	advanced: "高级设置",
	language: "语言",
	auto: "跟随页面语言",
	enablePreview: "启用预览",
	hoverDelay: "悬停延迟",
	holdDelay: "长按时长",
	overlayDelay: "翻页加载进度条延迟",
	downloadNoticeMs: "下载提示时长",
	favorite: "收藏",
	showFavoriteCount: "显示收藏数",
	favoriteColorTiers: "%1徽章颜色层级",
	favoriteColorTiersDesc: "按阈值从小到大匹配（≤）；高于所有阈值时使用最高档颜色。",
	favoriteColorAddTier: "添加层级",
	favoriteColorRemoveTier: "删除层级",
	favoriteColorOverflow: "高于所有阈值",
	favoriteColorThreshold: "阈值（≤）",
	favoriteColorPicker: "徽章颜色",
	autoFavoriteOnDownload: "下载原图时自动收藏",
	longImage: "长图",
	longImageAspectRatio: "长图高宽比阈值",
	longImageAspectRatioDesc: "高宽比达到或超过此值且高度超出视口的竖图，将启用顶部清晰预览与纵向滚动浏览。",
	tags: "标签",
	hideFavorited: "过滤已收藏",
	downloads: "下载管理",
	download: "原图",
	downloadTooltip: "下载原图（Ctrl+D，单手模式按 D）",
	backToTop: "回到顶部",
	previous: "上一张",
	next: "下一张",
	close: "关闭",
	fullscreen: "全屏（按 Shift 切换）",
	exitFullscreen: "退出全屏（按 Shift 切换）",
	save: "保存",
	saved: "设置已保存。",
	restore: "恢复默认",
	restoreAll: "全部恢复默认",
	undo: "撤销修改",
	unlimited: "不限",
	invalid: "请输入有效范围内的值。",
	errRequired: "请输入数值，不能为空。",
	errNumber: "请输入有效的有限数值。",
	errInteger: "必须为整数。",
	errPositive: "必须大于 0。",
	errNonNegative: "不能小于 0。",
	errMin: "不能小于 %1。",
	errMax: "不能大于 %1。",
	errColor: "请选择有效的颜色。",
	errThresholdOrder: "必须大于上一档阈值。",
	errOption: "请选择有效的选项。",
	saveFailed: "设置保存失败。",
	loading: "正在加载…",
	downloaded: "已保存",
	sentToBrowser: "已交给浏览器",
	downloading: "下载中",
	downloadingHere: "下载中 %1",
	downloadingElsewhere: "其他标签页下载中 %1",
	failed: "失败",
	interrupted: "中断",
	cancelled: "已取消",
	timeout: "下载超时",
	completed: "已完成",
	retryable: "待处理",
	cancel: "取消",
	retry: "重试",
	remove: "移除",
	clearCompleted: "清除已完成",
	retryAll: "全部重试",
	clearRetryable: "忽略待重试项",
	noDownloads: "暂无下载。",
	restoreField: "将%1恢复默认",
	undoField: "撤销对%1的修改",
	confirmDiscard: "有未保存的修改。关闭并放弃这些修改吗？",
	validationFailed: "请检查%1的值（%2）",
	closeDownloads: "关闭下载记录",
	clearCompletedHelp: "清除已完成的下载记录",
	retryFailed: "重试所有失败的下载",
	moreActions: "更多操作",
	clearRetryableHelp: "忽略所有待重试的记录",
	downloadList: "图片下载列表",
	downloadSummary: "%1 项下载中 · %2 项已完成 · %3 项待重试",
	downloadProgress: "%1 的下载进度",
	abortDownload: "停止下载 %1",
	retryDownload: "重试下载 %1",
	removeDownload: "移除 %1 的记录",
	downloadFailed: "下载失败：%1",
	downloadNetworkError: "网络错误",
	separateSensitiveDownloads: "敏感内容单独存放到子目录",
	separateSensitiveDownloadsDesc: "将敏感与极端敏感内容保存到浏览器默认下载目录下的子文件夹。需要 Tampermonkey 开启「浏览器 API」下载模式。",
	sensitiveDownloadDirectory: "敏感内容目录名",
	sensitiveDownloadDirectoryDesc: "相对浏览器默认下载目录的路径（如 sensitive 或 nsfw），留空则使用默认目录 sensitive。",
	extremeDownloadDirectory: "极端敏感内容目录名",
	extremeDownloadDirectoryDesc: "用于 R-18G 或暴力血腥内容的相对路径，留空则使用默认目录 extreme。",
	errBrowserApiDownloadModeRequired: "需要 Tampermonkey「浏览器 API」下载模式。请打开 Tampermonkey 管理面板 → 设置 → 配置模式改为高级 → 下载 BETA → 下载模式选择「浏览器 API」，保存后刷新页面再开启。",
	errDownloadDirectory: "请输入合法的相对目录路径（不能以斜杠或盘符开头，不能包含 .. 或非法文件名字符）。"
};

// ../../packages/core/src/i18n/messages/zh-tw.ts
var zh_tw_default$1 = {
	settings: "設定",
	general: "一般",
	preview: "預覽",
	advanced: "進階設定",
	language: "介面語言",
	auto: "跟隨頁面語言",
	enablePreview: "啟用預覽",
	hoverDelay: "懸停延遲",
	holdDelay: "長按時長",
	overlayDelay: "翻頁載入進度條延遲",
	downloadNoticeMs: "下載提示時長",
	favorite: "收藏",
	showFavoriteCount: "顯示收藏數",
	favoriteColorTiers: "%1徽章顏色層級",
	favoriteColorTiersDesc: "按閾值由小到大比對（≤）；高於所有閾值時使用最高檔顏色。",
	favoriteColorAddTier: "新增層級",
	favoriteColorRemoveTier: "刪除層級",
	favoriteColorOverflow: "高於所有閾值",
	favoriteColorThreshold: "閾值（≤）",
	favoriteColorPicker: "徽章顏色",
	autoFavoriteOnDownload: "下載原圖時自動收藏",
	longImage: "長圖",
	longImageAspectRatio: "長圖高寬比閾值",
	longImageAspectRatioDesc: "高寬比達到或超過此值且高度超出視窗的直圖，將啟用頂部清晰預覽與縱向捲動瀏覽。",
	tags: "標籤",
	hideFavorited: "隱藏已收藏",
	downloads: "下載",
	download: "下載原圖",
	downloadTooltip: "下載原圖（Ctrl+D，單手模式按 D）",
	backToTop: "回到頂部",
	previous: "上一張",
	next: "下一張",
	close: "關閉",
	fullscreen: "全螢幕（按 Shift 切換）",
	exitFullscreen: "退出全螢幕（按 Shift 切換）",
	save: "儲存",
	saved: "設定已儲存。",
	restore: "還原預設值",
	restoreAll: "全部還原預設值",
	undo: "還原至修改前",
	unlimited: "不限",
	invalid: "請選擇有效的選項。",
	errRequired: "請輸入數值，不能為空。",
	errNumber: "請輸入有效的有限數值。",
	errInteger: "必須為整數。",
	errPositive: "必須大於 0。",
	errNonNegative: "不能小於 0。",
	errMin: "不能小於 %1。",
	errMax: "不能大於 %1。",
	errColor: "請選擇有效的顏色。",
	errThresholdOrder: "必須大於上一檔閾值。",
	errOption: "請選擇有效的選項。",
	saveFailed: "設定儲存失敗。",
	loading: "正在載入…",
	downloaded: "已儲存",
	sentToBrowser: "已交給瀏覽器",
	downloading: "下載中",
	downloadingHere: "下載中 %1",
	downloadingElsewhere: "其他分頁下載中 %1",
	failed: "失敗",
	interrupted: "中斷",
	cancelled: "已取消",
	timeout: "下載逾時",
	completed: "已完成",
	retryable: "待處理",
	cancel: "取消",
	retry: "重試",
	remove: "移除",
	clearCompleted: "清除已完成",
	retryAll: "全部重試",
	clearRetryable: "忽略待重試項",
	noDownloads: "尚無下載。",
	restoreField: "將%1還原預設值",
	undoField: "復原對%1的修改",
	confirmDiscard: "有未儲存的修改。關閉並放棄這些修改嗎？",
	validationFailed: "請檢查%1的值（%2）",
	closeDownloads: "關閉下載紀錄",
	clearCompletedHelp: "清除已完成的下載紀錄",
	retryFailed: "重試所有失敗的下載",
	moreActions: "更多操作",
	clearRetryableHelp: "忽略所有待重試的紀錄",
	downloadList: "圖片下載列表",
	downloadSummary: "%1 項下載中 · %2 項已完成 · %3 項待重試",
	downloadProgress: "%1 的下載進度",
	abortDownload: "停止下載 %1",
	retryDownload: "重試下載 %1",
	removeDownload: "移除 %1 的紀錄",
	downloadFailed: "下載失敗：%1",
	downloadNetworkError: "網路錯誤",
	separateSensitiveDownloads: "敏感內容單獨存放至子資料夾",
	separateSensitiveDownloadsDesc: "將敏感與極端敏感內容儲存至瀏覽器預設下載目錄下的子資料夾。需要 Tampermonkey 開啟「瀏覽器 API」下載模式。",
	sensitiveDownloadDirectory: "敏感內容資料夾名稱",
	sensitiveDownloadDirectoryDesc: "相對於瀏覽器預設下載目錄的路徑（如 sensitive 或 nsfw），留空則使用預設資料夾 sensitive。",
	extremeDownloadDirectory: "極端敏感內容資料夾名稱",
	extremeDownloadDirectoryDesc: "用於 R-18G 或暴力血腥內容的相對路徑，留空則使用預設資料夾 extreme。",
	errBrowserApiDownloadModeRequired: "需要 Tampermonkey「瀏覽器 API」下載模式。請開啟 Tampermonkey 管理面板 → 設定 → 設定模式改為進階 → 下載 BETA → 下載模式選擇「瀏覽器 API」，儲存後重新整理頁面再開啟。",
	errDownloadDirectory: "請輸入合法的相對資料夾路徑（不可使用斜線或磁碟機代號開頭，不可包含 .. 或非法字元）。"
};

// ../../packages/core/src/i18n/index.ts
const messages = {
	de: de_default$1,
	en: en_default$1,
	fr: fr_default$1,
	ja: ja_default$1,
	ko: ko_default$1,
	ru: ru_default$1,
	"zh-CN": zh_cn_default,
	"zh-TW": zh_tw_default$1
};
function resolveLanguage(choice, page, supported = Object.keys(messages)) {
	const requested = (choice === "auto" ? page : choice).trim().toLowerCase().replace(/_/g, "-");
	if (!requested) return "en";
	const parts = requested.split("-");
	const primary = parts[0];
	if (primary === "zh") {
		const preferred = parts.includes("hant") || !parts.includes("hans") && parts.some((part) => part === "tw" || part === "hk" || part === "mo") ? "zh-tw" : "zh-cn";
		const chineseMatch = supported.find((language) => language.toLowerCase() === preferred);
		if (chineseMatch) return chineseMatch;
	}
	return supported.find((language) => language.toLowerCase() === requested) ?? supported.find((language) => language.toLowerCase().split("-")[0] === primary) ?? "en";
}
function formatMessage(message, ...values) {
	return message.replace(/%(\d+)/g, (placeholder, index) => String(values[Number(index) - 1] ?? placeholder));
}
function createI18n(initial, overrides = {}, getPageLanguage = () => document.documentElement.lang) {
	let choice = initial;
	const supported = [.../* @__PURE__ */ new Set([...Object.keys(messages), ...Object.keys(overrides)])];
	let locale = resolveLanguage(choice, getPageLanguage(), supported);
	const listeners = /* @__PURE__ */ new Set();
	function refresh() {
		const next = resolveLanguage(choice, getPageLanguage(), supported);
		if (next === locale) return;
		locale = next;
		for (const listener of listeners) listener();
	}
	function translate(key) {
		return overrides[locale]?.[key] ?? messages[locale]?.[key] ?? overrides.en?.[key] ?? messages.en[key] ?? key;
	}
	return {
		t: translate,
		format(key, ...values) {
			return formatMessage(translate(key), ...values);
		},
		get locale() {
			return locale;
		},
		setLanguage(next) {
			choice = next;
			refresh();
		},
		refresh,
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		}
	};
}

// src/i18n/de.ts
var de_default = {
	install_title: "Willkommen bei Pixiv Previewer L v%1",
	upgrade_body: "<p>Dieses Skript basiert auf %1 und wurde an die Bedürfnisse des Entwicklers angepasst. Vorschläge für das Originalskript können auf der %2 oder als %3 eingereicht werden.</p><p>Änderungen an diesem Skript finden Sie im %4.</p>",
	upgrade_feedback: "Greasy-Fork-Feedback-Seite",
	upgrade_issue: "GitHub-Issue",
	upgrade_versions: "Versionsverlauf",
	close: "Schließen",
	setting_clearFollowingCache: "Cache leeren",
	setting_clearFollowingCacheHelp: "Werkdetails, Bildseiten, Ugoira-Frames und Tag-Informationen sind lokal zwischengespeichert. Nach dem Leeren werden sie bei Bedarf erneut abgerufen.\n\nCache wirklich leeren?",
	setting_followingCacheCleared: "Cache geleert. Bitte laden Sie die Seite neu.",
	setting_clearCacheFailed: "Einige zwischengespeicherte Daten konnten nicht gelöscht werden. Bitte versuchen Sie es später erneut.",
	cache_usage: "Cache-Nutzung",
	cache_usageHelp: "Werkdetails: %1 · Bildseiten: %2 · Ugoira-Frames: %3 (%4) · Tag-Übersetzungen: %5",
	label_sort: "Werke sortieren",
	label_sorting: "Werke werden sortiert",
	label_nextPage: "Zur nächsten Seite",
	label_hideFav: "Gespeicherte Werke ausblenden",
	sort_failed: "Werke konnten nicht sortiert werden",
	sort_listMissing: "Die zu sortierende Werkliste wurde nicht gefunden.",
	sort_listAmbiguous: "Es wurden %1 Werklisten gefunden. Die zu sortierende Liste ist nicht eindeutig.",
	sort_nextPageNotReady: "Die Werkliste auf der nächsten Seite wurde nicht vollständig geladen.",
	sort_emptyWorksPage: "Pixiv hat für Seite %1 eine leere Werkliste zurückgegeben. Die Sortierung wurde abgebrochen.",
	sort_invalidWorksResponse: "Pixiv hat die Werkliste in einem unerwarteten Format zurückgegeben.",
	sort_reportIssue: "Problem auf GitHub melden",
	sort_rateLimited: "Anfragelimit bei Pixiv (HTTP 429)",
	sort_rateLimitHelp: "Pixiv hat einige Sortieranfragen begrenzt. Du kannst auf weitere Versuche warten oder die Sortierung abbrechen.",
	sort_rateLimitRetry: "Wiederholungsversuch %1 läuft.",
	sort_abort: "Sortierung abbrechen",
	sort_bookmark: "Werk als Lesezeichen speichern",
	sort_removeBookmark: "Lesezeichen entfernen",
	sort_bookmarkFailed: "Lesezeichen konnte nicht geändert werden",
	sort_bookmarkSignIn: "Melde dich bei Pixiv an, um Werke als Lesezeichen zu speichern.",
	sort_bookmarkUnconfirmed: "Pixiv hat keine Lesezeichen-ID zurückgegeben.",
	sort_partialTitle: "Lesezeichenanzahl einiger Werke nicht verfügbar",
	sort_partialBody: "%1 Werke ohne Lesezeichenanzahl wurden durch den Mindestfilter ausgeschlossen.",
	sort_getUserWorks: "Werke dieses Nutzers werden geladen…",
	sort_getWorks: "Werke auf Seite %1 werden geladen…",
	sort_retryWorks: "Seite %1 wird erneut geladen (Versuch %2)…",
	sort_getDetails: "Werkdetails werden geladen (%1/%2)…",
	sort_filtering: "Werke werden gefiltert…",
	sort_sorting: "Ergebnisse werden sortiert…",
	preview_original: "Original",
	preview_tags: "Tags",
	preview_ugoira: "Ugoira",
	preview_downloadUgoira: "Ugoira herunterladen",
	preview_previous: "Vorheriges Bild",
	preview_next: "Nächstes Bild",
	preview_loading: "Wird geladen…",
	preview_failed: "Fehlgeschlagen",
	preview_favorite: "Lesezeichen",
	artwork_aiGenerated: "KI-generiert",
	artwork_aiAssisted: "KI-gestützt",
	download_title: "Download-Verlauf",
	download_close: "Download-Verlauf schließen",
	download_clearCompleted: "Abgeschlossene leeren",
	download_clearCompletedHelp: "Abgeschlossene Download-Einträge entfernen",
	download_retryFailed: "Fehlgeschlagene wiederholen",
	download_moreActions: "Weitere Aktionen",
	download_ignoreRetryable: "Ausstehende Wiederholungen verwerfen",
	download_ignoreRetryableHelp: "Alle fehlgeschlagenen und unterbrochenen Download-Einträge entfernen",
	download_list: "Bild-Downloads",
	download_empty: "Noch keine Downloads. Klicken Sie in der Vorschau auf „Original“, um einen Download zu starten.",
	download_summary: "%1 aktiv · %2 abgeschlossen · %3 ausstehend",
	download_progress: "Download-Fortschritt für %1",
	download_abort: "Download von %1 abbrechen",
	download_retry: "Download von %1 wiederholen",
	download_remove: "Eintrag für %1 entfernen",
	download_downloading: "Wird geladen",
	download_downloadingHere: "Wird geladen %1",
	download_downloadingElsewhere: "Lädt in anderem Tab %1",
	download_completed: "Heruntergeladen",
	download_retryable: "Ausstehend",
	download_cancel: "Abbrechen",
	download_retryBtn: "Wiederholen",
	download_removeBtn: "Entfernen",
	download_retryAll: "Alle wiederholen",
	download_interrupted: "Download unterbrochen. Auf Wiederholen klicken, um erneut zu laden.",
	download_failed: "Download fehlgeschlagen: %1",
	download_errorNetwork: "Netzwerkfehler",
	download_errorTimeout: "Zeitüberschreitung beim Download",
	download_errorCanceled: "Download abgebrochen",
	tag_details: "Tag-Details",
	tag_openPreview: "Vorgeschautes Werk in neuem Tab öffnen",
	tag_adding: "Wird hinzugefügt…",
	tag_addFailed: "Tag konnte nicht hinzugefügt werden. Zum Wiederholen klicken.",
	tag_add: "Zu lokalen Tags hinzufügen",
	tag_total: "Illustrationen und Manga gesamt: %1",
	tag_totalAdded: "Illustrationen und Manga gesamt: %1 (+%2)",
	tag_totalRemoved: "Illustrationen und Manga gesamt: %1 (-%2)",
	tag_loadingDetails: "Tag-Details werden geladen…",
	tag_noDescription: "Keine Tag-Beschreibung",
	tag_thumbnail: "Vorschaubild für %1",
	tag_loadFailed: "Tag-Details konnten nicht geladen werden. Zum Wiederholen erneut über den Tag fahren.",
	tag_manage: "Lokale Tags verwalten",
	tag_autoSort: "Automatisch sortieren (häufigste zuerst)",
	tag_empty: "Noch keine lokalen Tags. Fahren Sie über einen beliebigen Tag und wählen Sie „Zu lokalen Tags hinzufügen“.",
	tag_visits: "Aufrufe: %1",
	tag_dragSort: "Zum Sortieren ziehen",
	tag_reorder: "%1 neu anordnen",
	tag_labelPlaceholder: "Spitznamen eingeben",
	tag_label: "Anzeigename für %1",
	tag_saveLabel: "Spitznamen speichern",
	tag_moveUp: "Nach oben",
	tag_moveDown: "Nach unten",
	tag_moveUpNamed: "%1 nach oben",
	tag_moveDownNamed: "%1 nach unten",
	tag_remove: "%1 entfernen",
	settings_title: "Einstellungen",
	settings_save: "Speichern",
	settings_restoreDefault: "Standard",
	settings_revertToPrevious: "Änderung verwerfen",
	settings_restoreField: "Standard für %1 wiederherstellen",
	settings_revertField: "Änderungen an %1 verwerfen",
	settings_restoreAll: "Alle zurücksetzen",
	settings_confirmDiscard: "Es gibt ungespeicherte Änderungen. Schließen und Änderungen verwerfen?",
	settings_saveSuccess: "Einstellungen gespeichert und angewendet.",
	settings_saveFailed: "Einstellungen konnten nicht gespeichert werden (%1)",
	settings_saveStorageError: "Schreiben in den lokalen Speicher fehlgeschlagen. Einstellungen unverändert.",
	settings_validationFailed: "Ungültiger Wert für %1 (%2)",
	settings_group_general: "Allgemein",
	settings_group_preview: "Werkvorschau",
	settings_group_sort: "Werksortierung",
	settings_group_localTags: "Lokale Tags",
	settings_advancedToggle: "Erweiterte Einstellungen",
	settings_group_cache: "Cache",
	settings_group_download: "Downloads",
	settings_group_network: "Netzwerk",
	settings_group_scheduling: "Zeitplanung",
	settings_unit_ms: "ms",
	settings_unit_s: "s",
	settings_unit_hour: "Std.",
	settings_unit_day: "Tage",
	settings_unit_pages: "Seiten",
	settings_unit_bookmarks: "Lesezeichen",
	settings_unit_images: "Bilder",
	settings_unit_entries: "Einträge",
	settings_unit_works: "Werke",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "Bytes",
	settings_unit_times: "Versuche",
	settings_field_language_label: "Sprache",
	settings_field_language_desc: "Anzeigesprache der Skript-Oberfläche. Folgt standardmäßig der Seitensprache mit Fallback auf Englisch.",
	settings_option_languageAuto: "Seitensprache folgen",
	settings_field_enablePreview_label: "Werkvorschau aktivieren",
	settings_field_enablePreview_desc: "Wenn deaktiviert, werden keine Werk- und Ugoira-Vorschauen angezeigt.",
	settings_field_enableAnimePreview_label: "Ugoira-Vorschau",
	settings_field_enableAnimePreview_desc: "Erfordert, dass die Werkvorschau aktiviert ist.",
	settings_field_ugoiraDownloadFormat_label: "Ugoira-Downloadformat",
	settings_field_ugoiraDownloadFormat_desc: "GIF ist weitgehend kompatibel; APNG ist verlustfrei und bei PNG-Animationen schneller.",
	settings_option_ugoiraFormatGif: "GIF",
	settings_option_ugoiraFormatApng: "APNG",
	settings_field_showFavoriteCount_label: "Lesezeichenzahl anzeigen",
	settings_field_showFavoriteCount_desc: "Zeigt Lesezeichenanzahl und Status oben links in der Vorschau an.",
	settings_field_autoFavoriteOnDownload_label: "Beim Original-Download automatisch als Lesezeichen speichern",
	settings_field_autoFavoriteOnDownload_desc: "Speichert noch nicht gemerkte Werke automatisch als Lesezeichen, wenn Originale oder Ugoira aus der Vorschau heruntergeladen werden.",
	settings_field_previewDelay_label: "Hover-Verzögerung",
	settings_field_previewDelay_desc: "Wartezeit nach dem Überfahren eines Bildes bis zur Anzeige der Vorschau.",
	settings_field_linkBlank_label: "Werke in neuem Tab öffnen",
	settings_field_linkBlank_desc: "Gilt für Werk-Links. Künstler- und Tag-Links bleiben unverändert.",
	settings_field_previewHoldMs_label: "Haltedauer für Einhand-Vorschau",
	settings_field_previewHoldMs_desc: "So lange die Maustaste gedrückt halten, um den Einhand-Vorschaumodus zu aktivieren.",
	settings_field_previewLoadingOverlayDelayMs_label: "Verzögerung der Ladeanzeige",
	settings_field_previewLoadingOverlayDelayMs_desc: "Wartezeit vor Anzeige des Fortschrittsbalkens oben, falls das nächste Bild noch lädt.",
	settings_field_previewDownloadNoticeMs_label: "Anzeigedauer der Download-Bestätigung",
	settings_field_previewDownloadNoticeMs_desc: "Wie lange die Vorschau-Schaltfläche nach erfolgreichem Download den Status anzeigt.",
	settings_field_pageCount_label: "Seiten pro Sortierung",
	settings_field_pageCount_desc: "Weniger Seiten verringern das Risiko, Pixivs Anfragelimits auszulösen.",
	settings_field_favFilter_label: "Mindestanzahl Lesezeichen",
	settings_field_favFilter_desc: "Zeigt in sortierten Ergebnissen nur Werke mit mindestens so vielen Lesezeichen.",
	settings_field_orderType_label: "Sortieren nach",
	settings_field_orderType_desc: "Legt die Reihenfolge der Werke in den sortierten Ergebnissen fest.",
	settings_option_orderByBookmark: "Lesezeichenzahl",
	settings_option_orderByDate: "Veröffentlichungsdatum",
	settings_field_aiFilter_label: "KI-generierte Werke ausblenden",
	settings_field_aiFilter_desc: "Schließt KI-generierte Werke aus den sortierten Ergebnissen aus.",
	settings_field_aiAssistedFilter_label: "KI-gestützte Werke ausblenden",
	settings_field_aiAssistedFilter_desc: "Schließt KI-gestützte Werke aus den sortierten Ergebnissen aus.",
	settings_field_hideFavorite_label: "Gespeicherte Werke ausblenden",
	settings_field_hideFavorite_desc: "Schließt als Lesezeichen gespeicherte Werke aus den sortierten Ergebnissen aus.",
	settings_field_hideByTag_label: "Tag-Filterung aktivieren",
	settings_field_hideByTag_desc: "Schließt Werke mit den angegebenen Tags aus den sortierten Ergebnissen aus.",
	settings_field_hideByTagList_label: "Ausgeschlossene Tags",
	settings_field_hideByTagList_placeholder: "Tags durch Komma (,) getrennt eingeben",
	settings_field_hideByTagList_desc: "Gilt bei aktiver Tag-Filterung. Groß-/Kleinschreibung und Randleerzeichen werden ignoriert.",
	settings_field_enableLocalTags_label: "Lokale Tags aktivieren",
	settings_field_enableLocalTags_desc: "Deaktivieren blendet die Steuerelemente aus und pausiert die Zählung. Gespeicherte Tags bleiben erhalten.",
	settings_field_localTagPopoverShowDelayMs_label: "Öffnungsverzögerung für Tag-Details",
	settings_field_localTagPopoverShowDelayMs_desc: "Wartezeit nach Hover oder Fokus auf einem Tag vor dem Öffnen der Details.",
	settings_field_localTagPopoverHideDelayMs_label: "Schließverzögerung für Tag-Details",
	settings_field_localTagPopoverHideDelayMs_desc: "Wartezeit nach Verlassen des Tags oder Popups vor dem Schließen.",
	settings_field_previewPreloadCount_label: "Vorschau-Vorladefenster",
	settings_field_previewPreloadCount_desc: "Anzahl vorzuladender Bilder inklusive aktueller Seite. Der Cache für dekodierte Bilder fasst das Doppelte.",
	settings_field_previewCacheMaxEntries_label: "Vorschau-Cache-Kapazität im RAM",
	settings_field_previewCacheMaxEntries_desc: "Maximale Einträge im Arbeitsspeicher jeweils für Vorschau-Seiten-URLs und Ugoira-Metadaten.",
	settings_field_previewDetailsMaxStaleMs_label: "Zusätzliche Toleranz für Vorschau-Details",
	settings_field_previewDetailsMaxStaleMs_desc: "Zusätzliche Zeit über die Cache-Laufzeit veränderlicher Werkdetails hinaus.",
	settings_field_illustrationMutableCacheTtlMs_label: "Cache-Laufzeit veränderlicher Werkdetails",
	settings_field_illustrationMutableCacheTtlMs_desc: "Speicherdauer veränderlicher Daten wie Lesezeichenzahl und -status.",
	settings_field_illustrationStaticCacheTtlMs_label: "Cache-Laufzeit statischer Werkdetails",
	settings_field_illustrationStaticCacheTtlMs_desc: "Speicherdauer statischer Daten wie Titel, Tags und Seitenzahl.",
	settings_field_illustrationCacheMaxEntries_label: "Kapazität des Werkdetail-Caches",
	settings_field_illustrationCacheMaxEntries_desc: "Maximale Anzahl an Werkdetail-Einträgen in IndexedDB.",
	settings_field_newIllustrationNoCacheMs_label: "Cache-Sperrfrist für neue Werke",
	settings_field_newIllustrationNoCacheMs_desc: "Details von Werken, die innerhalb dieses Zeitfensters veröffentlicht wurden, nicht cachen.",
	settings_field_illustPagesCacheTtlMs_label: "Cache-Laufzeit für Bildseiten",
	settings_field_illustPagesCacheTtlMs_desc: "Speicherdauer von Bildseiten-URLs in IndexedDB.",
	settings_field_illustPagesCacheMaxEntries_label: "Kapazität des Bildseiten-Caches",
	settings_field_illustPagesCacheMaxEntries_desc: "Maximale Anzahl an Bildseiten-Einträgen in IndexedDB.",
	settings_field_userIllustrationsCacheTtlMs_label: "Cache-Laufzeit für Nutzer-Werklisten",
	settings_field_userIllustrationsCacheTtlMs_desc: "Speicherdauer der Werklisten von Nutzern im Session Storage.",
	settings_field_ugoiraCacheTtlMs_label: "Cache-Laufzeit für Ugoira-Frames",
	settings_field_ugoiraCacheTtlMs_desc: "Speicherdauer von Ugoira-Frames in IndexedDB.",
	settings_field_ugoiraCacheMaxEntries_label: "Werk-Limit im Ugoira-Frame-Cache",
	settings_field_ugoiraCacheMaxEntries_desc: "Maximale Anzahl an Werken, deren Frames in IndexedDB gespeichert werden.",
	settings_field_ugoiraCacheMaxBytes_label: "Größenlimit des Ugoira-Frame-Caches",
	settings_field_ugoiraCacheMaxBytes_desc: "Maximaler Speicherplatz für Ugoira-Frames in IndexedDB (in Bytes eine positive Ganzzahl).",
	settings_field_localTagMetadataCacheTtlMs_label: "Cache-Laufzeit für lokale Tag-Details",
	settings_field_localTagMetadataCacheTtlMs_desc: "Speicherdauer von Beschreibungen und Vorschaubildern lokaler Tags.",
	settings_field_tagTranslationCacheTtlMs_label: "Cache-Laufzeit für Tag-Übersetzungen",
	settings_field_tagTranslationCacheTtlMs_desc: "Speicherdauer chinesischer Tag-Übersetzungen.",
	settings_field_tagTranslationCacheMaxEntries_label: "Kapazität für Tag-Übersetzungen",
	settings_field_tagTranslationCacheMaxEntries_desc: "Mindestens 2 Einträge. Bei Überschreitung werden älteste Einträge auf die abgerundete Hälfte reduziert.",
	settings_field_completedDownloadsMaxEntries_label: "Limit abgeschlossener Downloads",
	settings_field_completedDownloadsMaxEntries_desc: "Entfernt ältere abgeschlossene Einträge über diesem Limit beim Schreiben oder Aktualisieren.",
	settings_field_retryableDownloadsMaxEntries_label: "Limit wiederholbarer Downloads",
	settings_field_retryableDownloadsMaxEntries_desc: "Entfernt ältere fehlgeschlagene oder unterbrochene Einträge über diesem Limit beim Schreiben oder Aktualisieren.",
	settings_field_downloadProgressPersistMs_label: "Speicherintervall für Download-Fortschritt",
	settings_field_downloadProgressPersistMs_desc: "Mindestintervall zwischen Fortschrittsspeicherungen (höchstens das Stillstands-Timeout).",
	settings_field_downloadStallTimeoutMs_label: "Download-Stillstands-Timeout",
	settings_field_downloadStallTimeoutMs_desc: "Bricht einen Download als wiederholbar ab, wenn der Fortschritt so lange stillsteht.",
	settings_field_requestRetryIntervalMs_label: "Anfrage-Wiederholungsintervall",
	settings_field_requestRetryIntervalMs_desc: "Wartezeit zwischen Versuchen (mindestens 1 Sekunde).",
	settings_field_requestMaxAttempts_label: "Maximale Anfrageversuche",
	settings_field_requestMaxAttempts_desc: "Enthält den ersten Versuch. Leer lassen oder „Unbegrenzt“ eingeben, um weiter zu wiederholen.",
	settings_field_requestMaxAttempts_placeholder: "Leer lassen für unbegrenzt",
	settings_unlimited: "Unbegrenzt",
	settings_field_tagRequestTimeoutMs_label: "Timeout für Tag-Anfragen",
	settings_field_tagRequestTimeoutMs_desc: "Zeitlimit je Anfrage für Tag-Details oder Übersetzungen.",
	settings_field_ugoiraChunkBytes_label: "Ugoira-Download-Blockgröße",
	settings_field_ugoiraChunkBytes_desc: "Blockgröße beim stückweisen Laden nicht gecachter Ugoira-Archive (mindestens 65.536 Bytes).",
	settings_field_ugoiraTrailerBytes_label: "Ugoira-ZIP-End-Scan-Größe",
	settings_field_ugoiraTrailerBytes_desc: "Zu lesende Bytes vom Ende einer Ugoira-ZIP-Datei für das Central Directory (mindestens 22 Bytes).",
	settings_field_databaseOpenTimeoutMs_label: "Datenbank-Öffnungs-Timeout",
	settings_field_databaseOpenTimeoutMs_desc: "Maximale Wartezeit auf das Öffnen einer IndexedDB-Verbindung.",
	settings_field_domProbeIntervalMs_label: "DOM-Prüfintervall",
	settings_field_domProbeIntervalMs_desc: "Zeitabstand zwischen Prüfungen auf asynchron geladene Seitenelemente.",
	settings_field_domProbeMaxAttempts_label: "Maximale DOM-Prüfungen",
	settings_field_domProbeMaxAttempts_desc: "Maximale Anzahl an Prüfungen inklusive der ersten.",
	settings_field_localTagRenderDebounceMs_label: "Verzögerung der Tag-UI-Aktualisierung",
	settings_field_localTagRenderDebounceMs_desc: "Wartet auf das Abklingen von DOM-Änderungen vor dem Aktualisieren lokaler Tag-Elemente.",
	settings_field_localTagPersistDelayMs_label: "Speicherverzögerung für lokale Tags",
	settings_field_localTagPersistDelayMs_desc: "Wartezeit vor dem gemeinsamen Speichern von Tag-Änderungen; ausstehende Änderungen bleiben erhalten.",
	settings_field_cacheCleanupIdleTimeoutMs_label: "Max. Wartezeit für Leerlauf-Cache-Bereinigung",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "Maximale Wartezeit auf einen Leerlauf-Callback des Browsers zur Cache-Bereinigung.",
	settings_err_required: "Wert eingeben.",
	settings_err_number: "Gültige endliche Zahl eingeben.",
	settings_err_integer: "Ganze Zahl eingeben.",
	settings_err_positive: "Muss größer als 0 sein.",
	settings_err_nonNegative: "Muss mindestens 0 sein.",
	settings_err_min: "Muss mindestens %1 betragen.",
	settings_err_max: "Darf höchstens %1 betragen.",
	settings_err_option: "Gültige Option wählen.",
	settings_err_progressExceedsStallTimeout: "Darf höchstens dem Stillstands-Timeout entsprechen."
};

// src/i18n/en.ts
var en_default = {
	install_title: "Welcome to Pixiv Previewer L v%1",
	upgrade_body: "<p>This script is based on %1 and adapted to the developer's needs. Share suggestions for the original script on its %2 or by opening a %3.</p><p>See what changed in this script's %4.</p>",
	upgrade_feedback: "Greasy Fork feedback page",
	upgrade_issue: "GitHub issue",
	upgrade_versions: "version history",
	close: "Close",
	setting_clearFollowingCache: "Clear cache",
	setting_clearFollowingCacheHelp: "Artwork details, image pages, Ugoira frames, and tag information are cached locally. Clearing the cache will fetch them again when needed.\n\nClear the cache?",
	setting_followingCacheCleared: "Cache cleared. Please reload the page.",
	setting_clearCacheFailed: "Some cached data could not be cleared. Try again later.",
	cache_usage: "Cache usage",
	cache_usageHelp: "Artwork details: %1 · Image page entries: %2 · Ugoira frame entries: %3 (%4) · Tag translations: %5",
	label_sort: "Sort artworks",
	label_sorting: "Sorting artworks",
	label_nextPage: "Go to the next page",
	label_hideFav: "Hide bookmarked artworks",
	sort_failed: "Could not sort artworks",
	sort_listMissing: "Could not find the artwork list to sort.",
	sort_listAmbiguous: "Found %1 artwork lists. The sort target is ambiguous.",
	sort_nextPageNotReady: "The artwork list on the next page did not finish loading.",
	sort_emptyWorksPage: "Pixiv returned an empty artwork list for page %1. Sorting stopped.",
	sort_invalidWorksResponse: "Pixiv returned artwork list data in an unexpected format.",
	sort_reportIssue: "Report this problem on GitHub",
	sort_rateLimited: "Pixiv rate limit (HTTP 429)",
	sort_rateLimitHelp: "Pixiv limited some sorting requests. You can wait for retries or stop sorting.",
	sort_rateLimitRetry: "Retry attempt %1 is in progress.",
	sort_abort: "Stop sorting",
	sort_bookmark: "Bookmark artwork",
	sort_removeBookmark: "Remove bookmark",
	sort_bookmarkFailed: "Could not update bookmark",
	sort_bookmarkSignIn: "Sign in to Pixiv to bookmark artworks.",
	sort_bookmarkUnconfirmed: "Pixiv did not return a bookmark ID.",
	sort_partialTitle: "Some bookmark counts are unavailable",
	sort_partialBody: "%1 artworks had no bookmark count and were excluded by the minimum bookmark filter.",
	sort_getUserWorks: "Loading this user's artworks…",
	sort_getWorks: "Loading artworks on page %1…",
	sort_retryWorks: "Retrying page %1 (retry %2)…",
	sort_getDetails: "Loading artwork details (%1/%2)…",
	sort_filtering: "Filtering artworks…",
	sort_sorting: "Sorting results…",
	preview_original: "Original",
	preview_tags: "Tags",
	preview_ugoira: "Ugoira",
	preview_downloadUgoira: "Ugoira",
	preview_previous: "Previous image",
	preview_next: "Next image",
	preview_loading: "Loading…",
	preview_failed: "Failed",
	preview_favorite: "Bookmark",
	artwork_aiGenerated: "AI-generated",
	artwork_aiAssisted: "AI-assisted",
	download_title: "Download history",
	download_close: "Close download history",
	download_clearCompleted: "Clear completed downloads",
	download_clearCompletedHelp: "Clear completed download records",
	download_retryFailed: "Retry all failed downloads",
	download_moreActions: "More actions",
	download_ignoreRetryable: "Dismiss all pending retries",
	download_ignoreRetryableHelp: "Remove all failed and interrupted download records",
	download_list: "Image downloads",
	download_empty: "No downloads yet. Select “Original” in the preview to start a download.",
	download_summary: "%1 downloading · %2 completed · %3 awaiting retry",
	download_progress: "Download progress for %1",
	download_abort: "Stop downloading %1",
	download_retry: "Retry downloading %1",
	download_remove: "Remove the record for %1",
	download_downloading: "Downloading",
	download_downloadingHere: "Downloading %1",
	download_downloadingElsewhere: "Downloading in another tab %1",
	download_completed: "Downloaded",
	download_retryable: "Needs attention",
	download_cancel: "Cancel",
	download_retryBtn: "Retry",
	download_removeBtn: "Remove",
	download_retryAll: "Retry all",
	download_interrupted: "Download interrupted. Select Retry to download again.",
	download_failed: "Download failed: %1",
	download_errorNetwork: "Network error",
	download_errorTimeout: "Download timed out",
	download_errorCanceled: "Download canceled",
	tag_details: "Tag details",
	tag_openPreview: "Open the previewed artwork in a new tab",
	tag_adding: "Adding…",
	tag_addFailed: "Could not add tag. Select to retry.",
	tag_add: "Add to local tags",
	tag_total: "Total illustrations and manga: %1",
	tag_totalAdded: "Total illustrations and manga: %1 (%2 added)",
	tag_totalRemoved: "Total illustrations and manga: %1 (%2 fewer)",
	tag_loadingDetails: "Loading tag details…",
	tag_noDescription: "No tag description",
	tag_thumbnail: "Thumbnail for %1",
	tag_loadFailed: "Could not load tag details. Hover over the tag again to retry.",
	tag_manage: "Manage local tags",
	tag_autoSort: "Sort automatically (most visited first)",
	tag_empty: "No local tags yet. Hover over any tag and select “Add to local tags”.",
	tag_visits: "Visits: %1",
	tag_dragSort: "Drag to reorder",
	tag_reorder: "Reorder %1",
	tag_labelPlaceholder: "Enter a nickname",
	tag_label: "Display name for %1",
	tag_saveLabel: "Save nickname",
	tag_moveUp: "Move up",
	tag_moveDown: "Move down",
	tag_moveUpNamed: "Move %1 up",
	tag_moveDownNamed: "Move %1 down",
	tag_remove: "Remove %1",
	settings_title: "Settings",
	settings_save: "Save",
	settings_restoreDefault: "Restore default",
	settings_revertToPrevious: "Revert change",
	settings_restoreField: "Restore the default for %1",
	settings_revertField: "Revert changes to %1",
	settings_restoreAll: "Restore all defaults",
	settings_confirmDiscard: "You have unsaved changes. Close and discard them?",
	settings_saveSuccess: "Settings saved and applied.",
	settings_saveFailed: "Could not save settings (%1)",
	settings_saveStorageError: "Could not write to local storage. Your settings are unchanged.",
	settings_validationFailed: "Check the value for %1 (%2)",
	settings_group_general: "General",
	settings_group_preview: "Artwork preview",
	settings_group_sort: "Artwork sorting",
	settings_group_localTags: "Local tags",
	settings_advancedToggle: "Advanced settings",
	settings_group_cache: "Cache",
	settings_group_download: "Downloads",
	settings_group_network: "Network",
	settings_group_scheduling: "Scheduling",
	settings_unit_ms: "ms",
	settings_unit_s: "s",
	settings_unit_hour: "h",
	settings_unit_day: "days",
	settings_unit_pages: "pages",
	settings_unit_bookmarks: "bookmarks",
	settings_unit_images: "images",
	settings_unit_entries: "entries",
	settings_unit_works: "artworks",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "bytes",
	settings_unit_times: "attempts",
	settings_field_language_label: "Language",
	settings_field_language_desc: "Display language for the script UI. Follows the page language by default and falls back to English.",
	settings_option_languageAuto: "Follow page language",
	settings_field_enablePreview_label: "Enable artwork previews",
	settings_field_enablePreview_desc: "When off, artwork and Ugoira previews stop appearing.",
	settings_field_enableAnimePreview_label: "Preview Ugoira",
	settings_field_enableAnimePreview_desc: "Requires artwork previews to be enabled.",
	settings_field_ugoiraDownloadFormat_label: "Ugoira download format",
	settings_field_ugoiraDownloadFormat_desc: "GIF is widely compatible; APNG is lossless and faster for PNG-based animations.",
	settings_option_ugoiraFormatGif: "GIF",
	settings_option_ugoiraFormatApng: "APNG",
	settings_field_showFavoriteCount_label: "Show bookmark count",
	settings_field_showFavoriteCount_desc: "Display the artwork bookmark count and status at the top-left of the preview.",
	settings_field_autoFavoriteOnDownload_label: "Auto-bookmark on original download",
	settings_field_autoFavoriteOnDownload_desc: "Automatically bookmark unbookmarked artworks when downloading originals or Ugoira from the preview.",
	settings_field_previewDelay_label: "Hover delay",
	settings_field_previewDelay_desc: "Wait this long after hovering over an image before showing the preview.",
	settings_field_linkBlank_label: "Open artworks in a new tab",
	settings_field_linkBlank_desc: "Applies to artwork links. Artist and tag links are unaffected.",
	settings_field_previewHoldMs_label: "Press duration for one-handed preview",
	settings_field_previewHoldMs_desc: "Hold the mouse button this long to enter one-handed preview mode.",
	settings_field_previewLoadingOverlayDelayMs_label: "Page loading bar delay",
	settings_field_previewLoadingOverlayDelayMs_desc: "Wait this long before showing the top progress bar if the next image is still loading.",
	settings_field_previewDownloadNoticeMs_label: "Download confirmation duration",
	settings_field_previewDownloadNoticeMs_desc: "How long the preview button shows the download confirmation before its label resets.",
	settings_field_pageCount_label: "Pages per sort",
	settings_field_pageCount_desc: "Use fewer pages to reduce the chance of hitting Pixiv's request limits.",
	settings_field_favFilter_label: "Minimum bookmarks",
	settings_field_favFilter_desc: "Only show artworks with at least this many bookmarks in sorted results.",
	settings_field_orderType_label: "Sort by",
	settings_field_orderType_desc: "Controls the order of artworks in the sorted results.",
	settings_option_orderByBookmark: "Bookmark count",
	settings_option_orderByDate: "Publication date",
	settings_field_aiFilter_label: "Hide AI-generated artworks",
	settings_field_aiFilter_desc: "Exclude AI-generated artworks from sorted results.",
	settings_field_aiAssistedFilter_label: "Hide AI-assisted artworks",
	settings_field_aiAssistedFilter_desc: "Exclude AI-assisted artworks from sorted results.",
	settings_field_hideFavorite_label: "Hide bookmarked artworks",
	settings_field_hideFavorite_desc: "Exclude bookmarked artworks from sorted results.",
	settings_field_hideByTag_label: "Enable tag filtering",
	settings_field_hideByTag_desc: "Exclude artworks with the specified tags from sorted results.",
	settings_field_hideByTagList_label: "Excluded tags",
	settings_field_hideByTagList_placeholder: "Enter tags separated by commas (,)",
	settings_field_hideByTagList_desc: "Applies when tag filtering is enabled. Capitalization and surrounding spaces are ignored.",
	settings_field_enableLocalTags_label: "Enable local tags",
	settings_field_enableLocalTags_desc: "Turning this off hides the local tag controls and pauses tracking. Your saved tags are kept.",
	settings_field_localTagPopoverShowDelayMs_label: "Tag details opening delay",
	settings_field_localTagPopoverShowDelayMs_desc: "Wait this long after hovering over or focusing a tag before showing its details.",
	settings_field_localTagPopoverHideDelayMs_label: "Tag details closing delay",
	settings_field_localTagPopoverHideDelayMs_desc: "Wait this long after leaving the tag or its details before closing the popup.",
	settings_field_previewPreloadCount_label: "Preview preload window",
	settings_field_previewPreloadCount_desc: "Number of images to preload, including the current page. The decoded image cache holds up to twice this count.",
	settings_field_previewCacheMaxEntries_label: "In-memory preview cache capacity",
	settings_field_previewCacheMaxEntries_desc: "Maximum entries each for cached preview page URLs and Ugoira metadata in memory.",
	settings_field_previewDetailsMaxStaleMs_label: "Extra time to reuse cached preview details",
	settings_field_previewDetailsMaxStaleMs_desc: "Additional time beyond the cache lifetime for changing artwork details.",
	settings_field_illustrationMutableCacheTtlMs_label: "Cache lifetime for changing artwork details",
	settings_field_illustrationMutableCacheTtlMs_desc: "How long to cache changing details such as bookmark count and status.",
	settings_field_illustrationStaticCacheTtlMs_label: "Cache lifetime for static artwork details",
	settings_field_illustrationStaticCacheTtlMs_desc: "How long to cache details such as titles, tags, and page counts.",
	settings_field_illustrationCacheMaxEntries_label: "Artwork details cache capacity",
	settings_field_illustrationCacheMaxEntries_desc: "Maximum artwork detail entries in IndexedDB.",
	settings_field_newIllustrationNoCacheMs_label: "Delay before caching new artworks",
	settings_field_newIllustrationNoCacheMs_desc: "Skip persisting details to IndexedDB for artworks published within this window and reuse them in Session Storage instead.",
	settings_field_illustPagesCacheTtlMs_label: "Image page cache lifetime",
	settings_field_illustPagesCacheTtlMs_desc: "How long to cache image page URLs in IndexedDB.",
	settings_field_illustPagesCacheMaxEntries_label: "Image page cache capacity",
	settings_field_illustPagesCacheMaxEntries_desc: "Maximum image page entries in IndexedDB.",
	settings_field_userIllustrationsCacheTtlMs_label: "User artwork list cache lifetime",
	settings_field_userIllustrationsCacheTtlMs_desc: "How long to cache users' artwork lists in session storage.",
	settings_field_ugoiraCacheTtlMs_label: "Ugoira frame cache lifetime",
	settings_field_ugoiraCacheTtlMs_desc: "How long to cache Ugoira frames in IndexedDB.",
	settings_field_ugoiraCacheMaxEntries_label: "Ugoira frame cache capacity",
	settings_field_ugoiraCacheMaxEntries_desc: "Maximum artworks whose frames are cached in IndexedDB.",
	settings_field_ugoiraCacheMaxBytes_label: "Ugoira frame cache size limit",
	settings_field_ugoiraCacheMaxBytes_desc: "Maximum space for Ugoira frames in IndexedDB. Must convert to a positive whole number of bytes.",
	settings_field_localTagMetadataCacheTtlMs_label: "Local tag details cache lifetime",
	settings_field_localTagMetadataCacheTtlMs_desc: "How long to cache local tag descriptions and thumbnails.",
	settings_field_tagTranslationCacheTtlMs_label: "Tag translation cache lifetime",
	settings_field_tagTranslationCacheTtlMs_desc: "How long to cache Chinese tag translations.",
	settings_field_tagTranslationCacheMaxEntries_label: "Tag translation cache capacity",
	settings_field_tagTranslationCacheMaxEntries_desc: "At least 2 entries. When full, evict the oldest entries up to half the capacity, rounded down.",
	settings_field_completedDownloadsMaxEntries_label: "Completed download record limit",
	settings_field_completedDownloadsMaxEntries_desc: "When records are written or updated, drop older completed records above this limit.",
	settings_field_retryableDownloadsMaxEntries_label: "Retryable download record limit",
	settings_field_retryableDownloadsMaxEntries_desc: "When records are written or updated, drop older failed or interrupted records above this limit.",
	settings_field_downloadProgressPersistMs_label: "Download progress save interval",
	settings_field_downloadProgressPersistMs_desc: "Minimum interval between progress saves to shared storage. It must be at most the stall timeout.",
	settings_field_downloadStallTimeoutMs_label: "Download stall timeout",
	settings_field_downloadStallTimeoutMs_desc: "Abort a download as retryable if byte progress stalls for this long.",
	settings_field_requestRetryIntervalMs_label: "Request retry interval",
	settings_field_requestRetryIntervalMs_desc: "Wait between attempts (at least 1 second).",
	settings_field_requestMaxAttempts_label: "Maximum request attempts",
	settings_field_requestMaxAttempts_desc: "Includes the first attempt. Leave blank or enter “Unlimited” to keep retrying.",
	settings_field_requestMaxAttempts_placeholder: "Leave blank for unlimited retries",
	settings_unlimited: "Unlimited",
	settings_field_tagRequestTimeoutMs_label: "Tag request timeout",
	settings_field_tagRequestTimeoutMs_desc: "Timeout for each tag details or translation request.",
	settings_field_ugoiraChunkBytes_label: "Ugoira download chunk size",
	settings_field_ugoiraChunkBytes_desc: "Chunk size when downloading an Ugoira archive whose frames are not cached (at least 65,536 bytes).",
	settings_field_ugoiraTrailerBytes_label: "Ugoira ZIP end scan size",
	settings_field_ugoiraTrailerBytes_desc: "Amount to read from the end of an Ugoira ZIP to find its central directory (at least 22 bytes).",
	settings_field_databaseOpenTimeoutMs_label: "Database open timeout",
	settings_field_databaseOpenTimeoutMs_desc: "Maximum wait for an IndexedDB connection to open.",
	settings_field_domProbeIntervalMs_label: "DOM check interval",
	settings_field_domProbeIntervalMs_desc: "Time between checks for page elements that load asynchronously.",
	settings_field_domProbeMaxAttempts_label: "Maximum DOM checks",
	settings_field_domProbeMaxAttempts_desc: "Maximum number of checks, including the first one.",
	settings_field_localTagRenderDebounceMs_label: "Local tag UI refresh delay",
	settings_field_localTagRenderDebounceMs_desc: "Wait for DOM changes to settle before refreshing local tag controls.",
	settings_field_localTagPersistDelayMs_label: "Local tag save delay",
	settings_field_localTagPersistDelayMs_desc: "Wait before saving tag edits together. Changing this setting keeps unsaved edits queued.",
	settings_field_cacheCleanupIdleTimeoutMs_label: "Maximum wait for idle cache cleanup",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "Maximum wait for an idle browser callback to clean up persistent caches.",
	settings_err_required: "Enter a value.",
	settings_err_number: "Enter a valid, finite number.",
	settings_err_integer: "Enter a whole number.",
	settings_err_positive: "Must be greater than 0.",
	settings_err_nonNegative: "Must be 0 or greater.",
	settings_err_min: "Must be at least %1.",
	settings_err_max: "Must be at most %1.",
	settings_err_option: "Choose a valid option.",
	settings_err_progressExceedsStallTimeout: "Must be at most the download stall timeout."
};

// src/i18n/fr.ts
var fr_default = {
	install_title: "Bienvenue dans Pixiv Previewer L v%1",
	upgrade_body: "<p>Ce script est basé sur %1 et adapté aux besoins du développeur. Partagez vos suggestions pour le script original sur sa %2 ou en ouvrant une %3.</p><p>Consultez les nouveautés dans l'%4 de ce script.</p>",
	upgrade_feedback: "page de retours Greasy Fork",
	upgrade_issue: "issue GitHub",
	upgrade_versions: "historique des versions",
	close: "Fermer",
	setting_clearFollowingCache: "Vider le cache",
	setting_clearFollowingCacheHelp: "Les détails des œuvres, pages d'images, images ugoira et informations sur les tags sont mis en cache localement. Après suppression, ils seront rechargés si nécessaire.\n\nVider le cache ?",
	setting_followingCacheCleared: "Cache vidé. Veuillez recharger la page.",
	setting_clearCacheFailed: "Certaines données en cache n'ont pas pu être supprimées. Réessayez plus tard.",
	cache_usage: "Utilisation du cache",
	cache_usageHelp: "Détails d'œuvres : %1 · Pages d'images : %2 · Images ugoira : %3 (%4) · Traductions de tags : %5",
	label_sort: "Trier les œuvres",
	label_sorting: "Tri des œuvres en cours",
	label_nextPage: "Page suivante",
	label_hideFav: "Masquer les œuvres en favoris",
	sort_failed: "Impossible de trier les œuvres",
	sort_listMissing: "La liste d’œuvres à trier est introuvable.",
	sort_listAmbiguous: "%1 listes d’œuvres ont été trouvées. La liste à trier est ambiguë.",
	sort_nextPageNotReady: "La liste d’œuvres de la page suivante ne s’est pas chargée complètement.",
	sort_emptyWorksPage: "Pixiv a renvoyé une liste d’œuvres vide pour la page %1. Le tri a été arrêté.",
	sort_invalidWorksResponse: "Pixiv a renvoyé les données de la liste d’œuvres dans un format inattendu.",
	sort_reportIssue: "Signaler le problème sur GitHub",
	sort_rateLimited: "Limite de requêtes Pixiv (HTTP 429)",
	sort_rateLimitHelp: "Pixiv a limité certaines requêtes de tri. Vous pouvez attendre les nouvelles tentatives ou arrêter le tri.",
	sort_rateLimitRetry: "Nouvelle tentative n° %1 en cours.",
	sort_abort: "Arrêter le tri",
	sort_bookmark: "Ajouter l’œuvre aux favoris",
	sort_removeBookmark: "Retirer des favoris",
	sort_bookmarkFailed: "Impossible de modifier le favori",
	sort_bookmarkSignIn: "Connectez-vous à Pixiv pour ajouter des œuvres aux favoris.",
	sort_bookmarkUnconfirmed: "Pixiv n’a renvoyé aucun identifiant de favori.",
	sort_partialTitle: "Nombre de favoris indisponible pour certaines œuvres",
	sort_partialBody: "%1 œuvres sans nombre de favoris ont été exclues par le filtre de minimum de favoris.",
	sort_getUserWorks: "Chargement des œuvres de cet utilisateur…",
	sort_getWorks: "Chargement des œuvres de la page %1…",
	sort_retryWorks: "Nouvelle tentative pour la page %1 (essai %2)…",
	sort_getDetails: "Chargement des détails (%1/%2)…",
	sort_filtering: "Filtrage des œuvres…",
	sort_sorting: "Tri des résultats…",
	preview_original: "Original",
	preview_tags: "Tags",
	preview_ugoira: "Ugoira",
	preview_downloadUgoira: "Télécharger l'ugoira",
	preview_previous: "Image précédente",
	preview_next: "Image suivante",
	preview_loading: "Chargement…",
	preview_failed: "Échec",
	preview_favorite: "Favori",
	artwork_aiGenerated: "Généré par IA",
	artwork_aiAssisted: "Assisté par IA",
	download_title: "Historique des téléchargements",
	download_close: "Fermer l'historique des téléchargements",
	download_clearCompleted: "Effacer les terminés",
	download_clearCompletedHelp: "Effacer les enregistrements de téléchargements terminés",
	download_retryFailed: "Réessayer les échecs",
	download_moreActions: "Plus d'actions",
	download_ignoreRetryable: "Ignorer toutes les reprises",
	download_ignoreRetryableHelp: "Supprimer tous les téléchargements échoués ou interrompus",
	download_list: "Téléchargements d'images",
	download_empty: "Aucun téléchargement pour le moment. Sélectionnez « Original » dans l'aperçu pour démarrer.",
	download_summary: "%1 en cours · %2 terminé(s) · %3 en attente",
	download_progress: "Progression du téléchargement pour %1",
	download_abort: "Arrêter le téléchargement de %1",
	download_retry: "Réessayer le téléchargement de %1",
	download_remove: "Supprimer l'entrée pour %1",
	download_downloading: "Téléchargement",
	download_downloadingHere: "Téléchargement %1",
	download_downloadingElsewhere: "Téléchargement dans un autre onglet %1",
	download_completed: "Téléchargé",
	download_retryable: "À vérifier",
	download_cancel: "Annuler",
	download_retryBtn: "Réessayer",
	download_removeBtn: "Supprimer",
	download_retryAll: "Tout réessayer",
	download_interrupted: "Téléchargement interrompu. Cliquez sur Réessayer pour relancer.",
	download_failed: "Échec du téléchargement : %1",
	download_errorNetwork: "Erreur réseau",
	download_errorTimeout: "Délai de téléchargement dépassé",
	download_errorCanceled: "Téléchargement annulé",
	tag_details: "Détails du tag",
	tag_openPreview: "Ouvrir l'œuvre prévisualisée dans un nouvel onglet",
	tag_adding: "Ajout en cours…",
	tag_addFailed: "Impossible d'ajouter le tag. Cliquez pour réessayer.",
	tag_add: "Ajouter aux tags locaux",
	tag_total: "Total illustrations et mangas : %1",
	tag_totalAdded: "Total illustrations et mangas : %1 (+%2)",
	tag_totalRemoved: "Total illustrations et mangas : %1 (-%2)",
	tag_loadingDetails: "Chargement des détails du tag…",
	tag_noDescription: "Aucune description pour ce tag",
	tag_thumbnail: "Miniature pour %1",
	tag_loadFailed: "Impossible de charger les détails du tag. Survolez à nouveau le tag pour réessayer.",
	tag_manage: "Gérer les tags locaux",
	tag_autoSort: "Tri automatique (les plus visités d'abord)",
	tag_empty: "Aucun tag local. Survolez un tag et cliquez sur « Ajouter aux tags locaux ».",
	tag_visits: "Visites : %1",
	tag_dragSort: "Glisser pour réorganiser",
	tag_reorder: "Réorganiser %1",
	tag_labelPlaceholder: "Saisir un surnom",
	tag_label: "Nom affiché pour %1",
	tag_saveLabel: "Enregistrer le surnom",
	tag_moveUp: "Monter",
	tag_moveDown: "Descendre",
	tag_moveUpNamed: "Monter %1",
	tag_moveDownNamed: "Descendre %1",
	tag_remove: "Supprimer %1",
	settings_title: "Paramètres",
	settings_save: "Enregistrer",
	settings_restoreDefault: "Par défaut",
	settings_revertToPrevious: "Annuler la modification",
	settings_restoreField: "Rétablir la valeur par défaut de %1",
	settings_revertField: "Annuler les modifications de %1",
	settings_restoreAll: "Tout réinitialiser",
	settings_confirmDiscard: "Vous avez des modifications non enregistrées. Fermer et les ignorer ?",
	settings_saveSuccess: "Paramètres enregistrés et appliqués.",
	settings_saveFailed: "Impossible d'enregistrer les paramètres (%1)",
	settings_saveStorageError: "Impossible d'écrire dans le stockage local. Vos paramètres sont inchangés.",
	settings_validationFailed: "Vérifiez la valeur de %1 (%2)",
	settings_group_general: "Général",
	settings_group_preview: "Aperçu des œuvres",
	settings_group_sort: "Tri des œuvres",
	settings_group_localTags: "Tags locaux",
	settings_advancedToggle: "Paramètres avancés",
	settings_group_cache: "Cache",
	settings_group_download: "Téléchargements",
	settings_group_network: "Réseau",
	settings_group_scheduling: "Planification",
	settings_unit_ms: "ms",
	settings_unit_s: "s",
	settings_unit_hour: "h",
	settings_unit_day: "jours",
	settings_unit_pages: "pages",
	settings_unit_bookmarks: "favoris",
	settings_unit_images: "images",
	settings_unit_entries: "entrées",
	settings_unit_works: "œuvres",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "octets",
	settings_unit_times: "essais",
	settings_field_language_label: "Langue",
	settings_field_language_desc: "Langue d'affichage de l'interface du script. Suit la langue de la page par défaut avec repli sur l'anglais.",
	settings_option_languageAuto: "Suivre la langue de la page",
	settings_field_enablePreview_label: "Activer l'aperçu des œuvres",
	settings_field_enablePreview_desc: "Une fois désactivé, les aperçus d'œuvres et d'ugoira n'apparaissent plus.",
	settings_field_enableAnimePreview_label: "Aperçu des ugoira",
	settings_field_enableAnimePreview_desc: "Nécessite que l'aperçu des œuvres soit activé.",
	settings_field_ugoiraDownloadFormat_label: "Format de téléchargement des ugoira",
	settings_field_ugoiraDownloadFormat_desc: "GIF est compatible partout ; APNG est sans perte et plus rapide pour les animations PNG.",
	settings_option_ugoiraFormatGif: "GIF",
	settings_option_ugoiraFormatApng: "APNG",
	settings_field_showFavoriteCount_label: "Afficher le nombre de favoris",
	settings_field_showFavoriteCount_desc: "Affiche le nombre de favoris et l'état en haut à gauche de l'aperçu.",
	settings_field_autoFavoriteOnDownload_label: "Ajouter aux favoris lors du téléchargement de l'original",
	settings_field_autoFavoriteOnDownload_desc: "Ajoute automatiquement aux favoris les œuvres non enregistrées lors du téléchargement d'originaux ou d'ugoira depuis l'aperçu.",
	settings_field_previewDelay_label: "Délai au survol",
	settings_field_previewDelay_desc: "Temps d'attente après le survol d'une image avant d'afficher l'aperçu.",
	settings_field_linkBlank_label: "Ouvrir les œuvres dans un nouvel onglet",
	settings_field_linkBlank_desc: "S'applique aux liens d'œuvres. Les liens d'artistes et de tags ne sont pas modifiés.",
	settings_field_previewHoldMs_label: "Durée d'appui pour l'aperçu à une main",
	settings_field_previewHoldMs_desc: "Maintenir le bouton de la souris aussi longtemps pour passer en mode aperçu à une main.",
	settings_field_previewLoadingOverlayDelayMs_label: "Délai de l'indicateur de chargement de page",
	settings_field_previewLoadingOverlayDelayMs_desc: "Attente avant d'afficher la barre de progression en haut si l'image suivante charge encore.",
	settings_field_previewDownloadNoticeMs_label: "Durée de confirmation du téléchargement",
	settings_field_previewDownloadNoticeMs_desc: "Durée d'affichage de la confirmation sur le bouton d'aperçu avant sa réinitialisation.",
	settings_field_pageCount_label: "Pages par tri",
	settings_field_pageCount_desc: "Moins de pages réduit le risque d'atteindre les limites de requêtes de Pixiv.",
	settings_field_favFilter_label: "Minimum de favoris",
	settings_field_favFilter_desc: "N'afficher dans les résultats triés que les œuvres ayant au moins ce nombre de favoris.",
	settings_field_orderType_label: "Trier par",
	settings_field_orderType_desc: "Détermine l'ordre des œuvres dans les résultats triés.",
	settings_option_orderByBookmark: "Nombre de favoris",
	settings_option_orderByDate: "Date de publication",
	settings_field_aiFilter_label: "Masquer les œuvres générées par IA",
	settings_field_aiFilter_desc: "Exclure les œuvres générées par IA des résultats triés.",
	settings_field_aiAssistedFilter_label: "Masquer les œuvres assistées par IA",
	settings_field_aiAssistedFilter_desc: "Exclure les œuvres assistées par IA des résultats triés.",
	settings_field_hideFavorite_label: "Masquer les œuvres en favoris",
	settings_field_hideFavorite_desc: "Exclure des résultats triés les œuvres déjà ajoutées aux favoris.",
	settings_field_hideByTag_label: "Activer le filtrage par tag",
	settings_field_hideByTag_desc: "Exclure des résultats triés les œuvres portant les tags indiqués.",
	settings_field_hideByTagList_label: "Tags exclus",
	settings_field_hideByTagList_placeholder: "Entrez les tags séparés par des virgules (,)",
	settings_field_hideByTagList_desc: "S'applique lorsque le filtrage par tag est activé. La casse et les espaces autour sont ignorés.",
	settings_field_enableLocalTags_label: "Activer les tags locaux",
	settings_field_enableLocalTags_desc: "La désactivation masque les contrôles de tags locaux et suspend le suivi. Vos tags enregistrés sont conservés.",
	settings_field_localTagPopoverShowDelayMs_label: "Délai d'ouverture des détails de tag",
	settings_field_localTagPopoverShowDelayMs_desc: "Attente après le survol ou le focus d'un tag avant d'afficher ses détails.",
	settings_field_localTagPopoverHideDelayMs_label: "Délai de fermeture des détails de tag",
	settings_field_localTagPopoverHideDelayMs_desc: "Attente après avoir quitté le tag ou ses détails avant de fermer l'infobulle.",
	settings_field_previewPreloadCount_label: "Fenêtre de préchargement d'aperçu",
	settings_field_previewPreloadCount_desc: "Nombre d'images à précharger, page actuelle incluse. Le cache d'images décodées stocke jusqu'au double.",
	settings_field_previewCacheMaxEntries_label: "Capacité du cache d'aperçu en mémoire",
	settings_field_previewCacheMaxEntries_desc: "Nombre maximal d'entrées en mémoire chacun pour les URL de pages d'aperçu et les métadonnées ugoira.",
	settings_field_previewDetailsMaxStaleMs_label: "Délai supplémentaire de réutilisation des détails",
	settings_field_previewDetailsMaxStaleMs_desc: "Temps supplémentaire au-delà de la durée de cache des détails évolutifs d'une œuvre.",
	settings_field_illustrationMutableCacheTtlMs_label: "Durée du cache des détails évolutifs",
	settings_field_illustrationMutableCacheTtlMs_desc: "Durée de mise en cache des données évolutives comme le nombre et l'état de favoris.",
	settings_field_illustrationStaticCacheTtlMs_label: "Durée du cache des détails statiques",
	settings_field_illustrationStaticCacheTtlMs_desc: "Durée de mise en cache des informations comme le titre, les tags et le nombre de pages.",
	settings_field_illustrationCacheMaxEntries_label: "Capacité du cache des détails d'œuvres",
	settings_field_illustrationCacheMaxEntries_desc: "Nombre maximal d'entrées de détails d'œuvres dans IndexedDB.",
	settings_field_newIllustrationNoCacheMs_label: "Délai avant mise en cache des nouvelles œuvres",
	settings_field_newIllustrationNoCacheMs_desc: "Ne pas mettre en cache les détails des œuvres publiées dans cette fenêtre temporelle.",
	settings_field_illustPagesCacheTtlMs_label: "Durée du cache des pages d'images",
	settings_field_illustPagesCacheTtlMs_desc: "Durée de mise en cache des URL de pages d'images dans IndexedDB.",
	settings_field_illustPagesCacheMaxEntries_label: "Capacité du cache des pages d'images",
	settings_field_illustPagesCacheMaxEntries_desc: "Nombre maximal d'entrées de pages d'images dans IndexedDB.",
	settings_field_userIllustrationsCacheTtlMs_label: "Durée du cache des listes d'œuvres utilisateur",
	settings_field_userIllustrationsCacheTtlMs_desc: "Durée de mise en cache des listes d'œuvres des utilisateurs dans Session Storage.",
	settings_field_ugoiraCacheTtlMs_label: "Durée du cache des images ugoira",
	settings_field_ugoiraCacheTtlMs_desc: "Durée de mise en cache des images ugoira dans IndexedDB.",
	settings_field_ugoiraCacheMaxEntries_label: "Capacité du cache d'images ugoira",
	settings_field_ugoiraCacheMaxEntries_desc: "Nombre maximal d'œuvres dont les images sont en cache dans IndexedDB.",
	settings_field_ugoiraCacheMaxBytes_label: "Limite de taille du cache d'images ugoira",
	settings_field_ugoiraCacheMaxBytes_desc: "Espace maximal pour les images ugoira dans IndexedDB (doit correspondre à un entier positif en octets).",
	settings_field_localTagMetadataCacheTtlMs_label: "Durée du cache des détails de tags locaux",
	settings_field_localTagMetadataCacheTtlMs_desc: "Durée de mise en cache des descriptions et miniatures des tags locaux.",
	settings_field_tagTranslationCacheTtlMs_label: "Durée du cache des traductions de tags",
	settings_field_tagTranslationCacheTtlMs_desc: "Durée de mise en cache des traductions chinoises des tags.",
	settings_field_tagTranslationCacheMaxEntries_label: "Capacité du cache des traductions de tags",
	settings_field_tagTranslationCacheMaxEntries_desc: "Au moins 2 entrées. Une fois plein, supprime les plus anciennes jusqu'à la moitié de la capacité (arrondi en dessous).",
	settings_field_completedDownloadsMaxEntries_label: "Limite de téléchargements terminés",
	settings_field_completedDownloadsMaxEntries_desc: "Lors de l'écriture ou mise à jour, supprime les anciens téléchargements terminés dépassant cette limite.",
	settings_field_retryableDownloadsMaxEntries_label: "Limite de téléchargements réessayables",
	settings_field_retryableDownloadsMaxEntries_desc: "Lors de l'écriture ou mise à jour, supprime les anciens échecs ou interruptions dépassant cette limite.",
	settings_field_downloadProgressPersistMs_label: "Intervalle d'enregistrement de progression",
	settings_field_downloadProgressPersistMs_desc: "Intervalle minimal entre deux sauvegardes de progression dans le stockage partagé (au plus le délai d'expiration d'interruption).",
	settings_field_downloadStallTimeoutMs_label: "Délai d'expiration d'interruption",
	settings_field_downloadStallTimeoutMs_desc: "Marquer un téléchargement comme interrompu s'il n'a pas progressé depuis ce délai (au moins l'intervalle d'enregistrement).",
	settings_field_requestRetryIntervalMs_label: "Intervalle entre tentatives de requête",
	settings_field_requestRetryIntervalMs_desc: "Attente entre les tentatives (au moins 1 seconde).",
	settings_field_requestMaxAttempts_label: "Nombre maximal de tentatives",
	settings_field_requestMaxAttempts_desc: "Inclut la première tentative. Laissez vide ou saisissez « Illimité » pour continuer à réessayer.",
	settings_field_requestMaxAttempts_placeholder: "Laisser vide si illimité",
	settings_unlimited: "Illimité",
	settings_field_tagRequestTimeoutMs_label: "Délai d'expiration des requêtes de tag",
	settings_field_tagRequestTimeoutMs_desc: "Délai maximal pour chaque requête de détails ou de traduction de tag.",
	settings_field_ugoiraChunkBytes_label: "Taille de bloc ugoira",
	settings_field_ugoiraChunkBytes_desc: "Taille des blocs lors du téléchargement d'une archive ugoira hors cache (au moins 65 536 octets).",
	settings_field_ugoiraTrailerBytes_label: "Taille de lecture fin ZIP ugoira",
	settings_field_ugoiraTrailerBytes_desc: "Volume lu depuis la fin d'un ZIP ugoira pour trouver le répertoire central (au moins 22 octets).",
	settings_field_databaseOpenTimeoutMs_label: "Délai d'ouverture de base de données",
	settings_field_databaseOpenTimeoutMs_desc: "Attente maximale pour l'ouverture d'une connexion IndexedDB.",
	settings_field_domProbeIntervalMs_label: "Intervalle de vérification DOM",
	settings_field_domProbeIntervalMs_desc: "Délai entre les vérifications d'éléments de page chargés de manière asynchrone.",
	settings_field_domProbeMaxAttempts_label: "Nombre maximal de vérifications DOM",
	settings_field_domProbeMaxAttempts_desc: "Nombre maximal de vérifications, première incluse.",
	settings_field_localTagRenderDebounceMs_label: "Délai de rafraîchissement UI des tags locaux",
	settings_field_localTagRenderDebounceMs_desc: "Attendre la stabilisation du DOM avant de rafraîchir les contrôles des tags locaux.",
	settings_field_localTagPersistDelayMs_label: "Délai d'enregistrement des tags locaux",
	settings_field_localTagPersistDelayMs_desc: "Attente avant d'enregistrer les modifications groupées ; changer ce délai conserve la file en attente.",
	settings_field_cacheCleanupIdleTimeoutMs_label: "Attente max pour le nettoyage en veille",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "Attente maximale d'un rappel d'inactivité du navigateur pour nettoyer les caches persistants.",
	settings_err_required: "Saisissez une valeur.",
	settings_err_number: "Saisissez un nombre fini valide.",
	settings_err_integer: "Saisissez un nombre entier.",
	settings_err_positive: "Doit être supérieur à 0.",
	settings_err_nonNegative: "Doit être supérieur ou égal à 0.",
	settings_err_min: "Doit être d'au moins %1.",
	settings_err_max: "Doit être d'au plus %1.",
	settings_err_option: "Choisissez une option valide.",
	settings_err_progressExceedsStallTimeout: "Ne doit pas dépasser le délai d'inactivité du téléchargement."
};

// src/i18n/ja.ts
var ja_default = {
	install_title: "Pixiv Previewer L v%1 へようこそ",
	upgrade_body: "<p>このスクリプトは、開発者自身の使い方に合わせて %1 を改変したものです。元のスクリプトへのご意見やご提案は %2 または %3 からお寄せください。</p><p>このスクリプトの更新内容は %4 をご覧ください。</p>",
	upgrade_feedback: "Greasy Fork のフィードバックページ",
	upgrade_issue: "GitHub の Issue",
	upgrade_versions: "バージョン履歴",
	close: "閉じる",
	setting_clearFollowingCache: "キャッシュを削除",
	setting_clearFollowingCacheHelp: "作品詳細、各ページの画像情報、うごイラのフレーム、タグ情報をキャッシュしています。削除すると、次回のアクセス時に再取得します。\n\nキャッシュを削除しますか？",
	setting_followingCacheCleared: "キャッシュを削除しました。ページを再読み込みしてください。",
	setting_clearCacheFailed: "一部のキャッシュを削除できませんでした。しばらくしてから再試行してください。",
	cache_usage: "キャッシュ使用状況",
	cache_usageHelp: "作品詳細 %1 件 · ページ画像情報 %2 件 · うごイラフレーム %3 件（%4）· タグ翻訳 %5 件",
	label_sort: "作品を並べ替え",
	label_sorting: "作品を並べ替え中",
	label_nextPage: "次のページへ",
	label_hideFav: "ブックマーク済みの作品を非表示",
	sort_failed: "作品を並べ替えられませんでした",
	sort_listMissing: "並べ替え対象の作品一覧が見つかりませんでした。",
	sort_listAmbiguous: "作品一覧が %1 件見つかったため、並べ替え対象を特定できません。",
	sort_nextPageNotReady: "次のページの作品一覧を読み込めませんでした。",
	sort_emptyWorksPage: "Pixiv から %1 ページ目の作品が返されなかったため、並べ替えを中止しました。",
	sort_invalidWorksResponse: "Pixiv が予期しない形式の作品一覧データを返しました。",
	sort_reportIssue: "GitHub の Issue ページで報告",
	sort_rateLimited: "Pixiv のアクセス制限（HTTP 429）",
	sort_rateLimitHelp: "並べ替え中のリクエストが一部制限されました。再試行を待つか、並べ替えを中止できます。",
	sort_rateLimitRetry: "%1 回目の再試行中です。",
	sort_abort: "並べ替えを中止",
	sort_bookmark: "作品をブックマーク",
	sort_removeBookmark: "ブックマークを解除",
	sort_bookmarkFailed: "ブックマークを変更できませんでした",
	sort_bookmarkSignIn: "作品をブックマークするには Pixiv にログインしてください。",
	sort_bookmarkUnconfirmed: "Pixiv からブックマーク ID が返されませんでした。",
	sort_partialTitle: "一部の作品のブックマーク数を取得できません",
	sort_partialBody: "%1 件の作品はブックマーク数を取得できなかったため、最小ブックマーク数の条件で除外されました。",
	sort_getUserWorks: "このユーザーの作品を取得中…",
	sort_getWorks: "%1 ページ目の作品を取得中…",
	sort_retryWorks: "%1 ページ目の作品を再取得中（%2 回目）…",
	sort_getDetails: "作品詳細を取得中（%1/%2）…",
	sort_filtering: "作品を絞り込み中…",
	sort_sorting: "絞り込んだ作品を並べ替え中…",
	preview_original: "原寸画像",
	preview_tags: "タグ",
	preview_ugoira: "うごイラ",
	preview_downloadUgoira: "うごイラをダウンロード",
	preview_previous: "前の画像",
	preview_next: "次の画像",
	preview_loading: "読み込み中…",
	preview_failed: "読み込みに失敗しました",
	preview_favorite: "ブックマーク",
	artwork_aiGenerated: "AI生成",
	artwork_aiAssisted: "AI補助",
	download_title: "ダウンロード履歴",
	download_close: "ダウンロード履歴を閉じる",
	download_clearCompleted: "完了した履歴を消去",
	download_clearCompletedHelp: "完了したダウンロードの履歴を消去",
	download_retryFailed: "失敗したダウンロードをすべて再試行",
	download_moreActions: "その他の操作",
	download_ignoreRetryable: "再試行待ちの履歴をすべて消去",
	download_ignoreRetryableHelp: "失敗・中断したダウンロードの履歴をすべて消去",
	download_list: "画像ダウンロード一覧",
	download_empty: "ダウンロード履歴はありません。プレビューの「原寸画像」からダウンロードできます。",
	download_summary: "ダウンロード中 %1 件 · 完了 %2 件 · 再試行待ち %3 件",
	download_progress: "%1 のダウンロード進捗",
	download_abort: "%1 のダウンロードを中止",
	download_retry: "%1 のダウンロードを再試行",
	download_remove: "%1 の履歴を削除",
	download_downloading: "ダウンロード中",
	download_downloadingHere: "ダウンロード中 %1",
	download_downloadingElsewhere: "別のタブでダウンロード中 %1",
	download_completed: "ダウンロード済み",
	download_retryable: "再試行待ち",
	download_cancel: "キャンセル",
	download_retryBtn: "再試行",
	download_removeBtn: "削除",
	download_retryAll: "すべて再試行",
	download_interrupted: "ダウンロードが中断されました。再試行ボタンでもう一度ダウンロードできます。",
	download_failed: "ダウンロードに失敗しました（%1）",
	download_errorNetwork: "ネットワークエラー",
	download_errorTimeout: "ダウンロードがタイムアウトしました",
	download_errorCanceled: "ダウンロードがキャンセルされました",
	tag_details: "タグ詳細",
	tag_openPreview: "プレビュー中の作品を新しいタブで開く",
	tag_adding: "追加中…",
	tag_addFailed: "タグを追加できませんでした。クリックして再試行してください。",
	tag_add: "ローカルタグに追加",
	tag_total: "イラスト・マンガの合計 %1 件",
	tag_totalAdded: "イラスト・マンガの合計 %1 件（%2 件増加）",
	tag_totalRemoved: "イラスト・マンガの合計 %1 件（%2 件減少）",
	tag_loadingDetails: "タグ詳細を読み込み中…",
	tag_noDescription: "タグの説明はありません",
	tag_thumbnail: "%1 のサムネイル",
	tag_loadFailed: "タグ詳細を読み込めませんでした。しばらくしてから、タグにもう一度カーソルを合わせてください。",
	tag_manage: "ローカルタグの管理",
	tag_autoSort: "自動で並べ替え（アクセス回数が多い順）",
	tag_empty: "ローカルタグはまだありません。タグにカーソルを合わせて「ローカルタグに追加」を選んでください。",
	tag_visits: "アクセス %1 回",
	tag_dragSort: "ドラッグして並べ替え",
	tag_reorder: "%1 の順序を変更",
	tag_labelPlaceholder: "覚えやすい名前を入力",
	tag_label: "%1 の表示名",
	tag_saveLabel: "表示名を保存",
	tag_moveUp: "上に移動",
	tag_moveDown: "下に移動",
	tag_moveUpNamed: "%1 を上に移動",
	tag_moveDownNamed: "%1 を下に移動",
	tag_remove: "%1 を削除",
	settings_title: "設定",
	settings_save: "保存",
	settings_restoreDefault: "初期値に戻す",
	settings_revertToPrevious: "変更前に戻す",
	settings_restoreField: "%1 を初期値に戻す",
	settings_revertField: "%1 を変更前に戻す",
	settings_restoreAll: "すべて初期値に戻す",
	settings_confirmDiscard: "未保存の変更があります。変更を破棄して閉じますか？",
	settings_saveSuccess: "設定を保存して反映しました。",
	settings_saveFailed: "設定を保存できませんでした（%1）",
	settings_saveStorageError: "ローカルストレージに書き込めなかったため、設定は変更されていません。",
	settings_validationFailed: "%1 の値を確認してください（%2）",
	settings_group_general: "一般設定",
	settings_group_preview: "作品プレビュー",
	settings_group_sort: "作品の並べ替え",
	settings_group_localTags: "ローカルタグ",
	settings_advancedToggle: "詳細設定",
	settings_group_cache: "キャッシュ",
	settings_group_download: "ダウンロード管理",
	settings_group_network: "ネットワーク",
	settings_group_scheduling: "内部処理のスケジュール",
	settings_unit_ms: "ミリ秒",
	settings_unit_s: "秒",
	settings_unit_hour: "時間",
	settings_unit_day: "日",
	settings_unit_pages: "ページ",
	settings_unit_bookmarks: "ブックマーク",
	settings_unit_images: "枚",
	settings_unit_entries: "件",
	settings_unit_works: "作品",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "バイト",
	settings_unit_times: "回",
	settings_field_language_label: "表示言語",
	settings_field_language_desc: "スクリプト UI の表示言語です。初期設定ではページの言語に従い、未対応の言語では英語を使用します。",
	settings_option_languageAuto: "ページの言語に従う",
	settings_field_enablePreview_label: "作品プレビューを有効にする",
	settings_field_enablePreview_desc: "オフにすると、作品とうごイラのプレビューが表示されなくなります。",
	settings_field_enableAnimePreview_label: "うごイラをプレビュー",
	settings_field_enableAnimePreview_desc: "作品プレビューが有効なときに使えます。",
	settings_field_ugoiraDownloadFormat_label: "うごイラの保存形式",
	settings_field_ugoiraDownloadFormat_desc: "GIF は互換性が高く、APNG は PNG ベースの作品で可逆かつ高速です。",
	settings_option_ugoiraFormatGif: "GIF",
	settings_option_ugoiraFormatApng: "APNG",
	settings_field_showFavoriteCount_label: "ブックマーク数を表示",
	settings_field_showFavoriteCount_desc: "プレビューの左上に作品のブックマーク数と状態を表示します。",
	settings_field_autoFavoriteOnDownload_label: "オリジナル保存時に自動でブックマーク",
	settings_field_autoFavoriteOnDownload_desc: "プレビューからオリジナル画像やうごイラを保存する際、未ブックマークなら自動でブックマークします。",
	settings_field_previewDelay_label: "ホバー時の待ち時間",
	settings_field_previewDelay_desc: "画像にカーソルを合わせてからプレビューが表示されるまでの時間です。",
	settings_field_linkBlank_label: "作品を新しいタブで開く",
	settings_field_linkBlank_desc: "作品リンクだけに適用されます。作者とタグのリンクには影響しません。",
	settings_field_previewHoldMs_label: "片手プレビューの長押し時間",
	settings_field_previewHoldMs_desc: "マウスボタンを押し続けて片手プレビューモードに入るまでの時間です。",
	settings_field_previewLoadingOverlayDelayMs_label: "ページ読み込みインジケーターの待ち時間",
	settings_field_previewLoadingOverlayDelayMs_desc: "ページを切り替えたとき、画像の読み込みが終わっていなければ、指定時間の後に上部のプログレスバーを表示します。",
	settings_field_previewDownloadNoticeMs_label: "ダウンロード完了表示の時間",
	settings_field_previewDownloadNoticeMs_desc: "原寸画像をダウンロードした後、プレビューボタンに完了と表示する時間です。",
	settings_field_pageCount_label: "並べ替えの対象ページ数",
	settings_field_pageCount_desc: "ページ数を少なくすると、pixiv のアクセス制限にかかりにくくなります。",
	settings_field_favFilter_label: "ブックマーク数の下限",
	settings_field_favFilter_desc: "並べ替え後、このブックマーク数以上の作品を表示します。",
	settings_field_orderType_label: "並べ替え順",
	settings_field_orderType_desc: "並べ替え後に作品を表示する順序です。",
	settings_option_orderByBookmark: "ブックマーク数順",
	settings_option_orderByDate: "投稿日順",
	settings_field_aiFilter_label: "AI生成作品を除外",
	settings_field_aiFilter_desc: "並べ替えの結果から AI生成作品を除外します。",
	settings_field_aiAssistedFilter_label: "AI補助作品を除外",
	settings_field_aiAssistedFilter_desc: "並べ替えの結果から AI補助作品を除外します。",
	settings_field_hideFavorite_label: "ブックマーク済みの作品を除外",
	settings_field_hideFavorite_desc: "並べ替えの結果からブックマーク済みの作品を除外します。",
	settings_field_hideByTag_label: "タグでの絞り込みを有効にする",
	settings_field_hideByTag_desc: "並べ替えの結果から指定したタグの付いた作品を除外します。",
	settings_field_hideByTagList_label: "除外するタグ",
	settings_field_hideByTagList_placeholder: "タグを半角カンマ（,）で区切って入力",
	settings_field_hideByTagList_desc: "タグでの絞り込みを有効にすると適用されます。タグの前後の空白と大文字・小文字の違いは無視されます。",
	settings_field_enableLocalTags_label: "ローカルタグを有効にする",
	settings_field_enableLocalTags_desc: "オフにするとローカルタグの操作部分が非表示になり、集計を停止します。保存済みのタグは保持されます。",
	settings_field_localTagPopoverShowDelayMs_label: "タグ詳細を開くまでの時間",
	settings_field_localTagPopoverShowDelayMs_desc: "タグにカーソルを合わせるかフォーカスしてから詳細が表示されるまでの時間です。",
	settings_field_localTagPopoverHideDelayMs_label: "タグ詳細を閉じるまでの時間",
	settings_field_localTagPopoverHideDelayMs_desc: "タグまたは詳細のポップアップからカーソルを外してから、ポップアップが閉じるまでの時間です。",
	settings_field_previewPreloadCount_label: "プレビューの先読み枚数",
	settings_field_previewPreloadCount_desc: "現在のページを含む先読み枚数です。デコード済み画像のキャッシュ上限はこの枚数の 2 倍です。",
	settings_field_previewCacheMaxEntries_label: "プレビューのメモリキャッシュ容量",
	settings_field_previewCacheMaxEntries_desc: "プレビューのページ URL と、うごイラのメタデータをメモリにキャッシュする最大件数です。それぞれに適用されます。",
	settings_field_previewDetailsMaxStaleMs_label: "プレビュー詳細キャッシュの追加利用時間",
	settings_field_previewDetailsMaxStaleMs_desc: "「変化する作品詳細のキャッシュ有効期間」を超えて再利用できる時間です。",
	settings_field_illustrationMutableCacheTtlMs_label: "変化する作品詳細のキャッシュ有効期間",
	settings_field_illustrationMutableCacheTtlMs_desc: "ブックマーク数や登録状態など、変化する情報の有効期間です。",
	settings_field_illustrationStaticCacheTtlMs_label: "固定の作品詳細のキャッシュ有効期間",
	settings_field_illustrationStaticCacheTtlMs_desc: "タイトル、タグ、ページ数などの情報をキャッシュする期間です。",
	settings_field_illustrationCacheMaxEntries_label: "作品詳細のキャッシュ容量",
	settings_field_illustrationCacheMaxEntries_desc: "IndexedDB に保存する作品詳細の最大件数です。",
	settings_field_newIllustrationNoCacheMs_label: "新着作品をキャッシュするまでの時間",
	settings_field_newIllustrationNoCacheMs_desc: "投稿から指定時間が経過するまで、その作品の詳細をキャッシュしません。",
	settings_field_illustPagesCacheTtlMs_label: "ページ画像情報のキャッシュ有効期間",
	settings_field_illustPagesCacheTtlMs_desc: "各ページの画像 URL を IndexedDB にキャッシュする期間です。",
	settings_field_illustPagesCacheMaxEntries_label: "ページ画像情報のキャッシュ容量",
	settings_field_illustPagesCacheMaxEntries_desc: "IndexedDB に保存するページ画像情報の最大件数です。",
	settings_field_userIllustrationsCacheTtlMs_label: "ユーザーの作品一覧のキャッシュ有効期間",
	settings_field_userIllustrationsCacheTtlMs_desc: "ユーザーの作品一覧をセッションストレージにキャッシュする期間です。",
	settings_field_ugoiraCacheTtlMs_label: "うごイラフレームのキャッシュ有効期間",
	settings_field_ugoiraCacheTtlMs_desc: "うごイラのフレームを IndexedDB にキャッシュする期間です。",
	settings_field_ugoiraCacheMaxEntries_label: "うごイラフレームのキャッシュ作品数上限",
	settings_field_ugoiraCacheMaxEntries_desc: "フレームを IndexedDB に保存するうごイラの最大作品数です。",
	settings_field_ugoiraCacheMaxBytes_label: "うごイラフレームのキャッシュサイズ上限",
	settings_field_ugoiraCacheMaxBytes_desc: "IndexedDB に保存するうごイラフレームの合計容量です。バイト換算で正の整数になる値を指定してください。",
	settings_field_localTagMetadataCacheTtlMs_label: "ローカルタグ詳細のキャッシュ有効期間",
	settings_field_localTagMetadataCacheTtlMs_desc: "ローカルタグの説明とサムネイルをキャッシュする期間です。",
	settings_field_tagTranslationCacheTtlMs_label: "タグ翻訳のキャッシュ有効期間",
	settings_field_tagTranslationCacheTtlMs_desc: "タグの中国語訳をキャッシュする期間です。",
	settings_field_tagTranslationCacheMaxEntries_label: "タグ翻訳のキャッシュ容量",
	settings_field_tagTranslationCacheMaxEntries_desc: "最低 2 件です。上限を超えると、容量の半分（端数切り捨て）の件数を古い順に削除します。",
	settings_field_completedDownloadsMaxEntries_label: "完了したダウンロード履歴の上限",
	settings_field_completedDownloadsMaxEntries_desc: "履歴を保存または更新するとき、上限を超えた分の古い完了履歴を削除します。",
	settings_field_retryableDownloadsMaxEntries_label: "再試行できるダウンロード履歴の上限",
	settings_field_retryableDownloadsMaxEntries_desc: "履歴を保存または更新するとき、上限を超えた分の古い失敗・中断履歴を削除します。",
	settings_field_downloadProgressPersistMs_label: "ダウンロード進捗の保存間隔",
	settings_field_downloadProgressPersistMs_desc: "進捗を共有ストレージに保存する最短間隔です。停滞タイムアウト以下にしてください。",
	settings_field_downloadStallTimeoutMs_label: "ダウンロード停滞タイムアウト",
	settings_field_downloadStallTimeoutMs_desc: "この時間だけ進捗がない場合にダウンロードを中止し、再試行可能にします。",
	settings_field_requestRetryIntervalMs_label: "リクエストの再試行間隔",
	settings_field_requestRetryIntervalMs_desc: "再試行のたびに待機する時間です（最短 1 秒）。",
	settings_field_requestMaxAttempts_label: "リクエストの最大試行回数",
	settings_field_requestMaxAttempts_desc: "最初のリクエストを含みます。空欄または「無制限」で、回数を制限せずに再試行します。",
	settings_field_requestMaxAttempts_placeholder: "空欄で無制限",
	settings_unlimited: "無制限",
	settings_field_tagRequestTimeoutMs_label: "タグ情報リクエストのタイムアウト",
	settings_field_tagRequestTimeoutMs_desc: "タグ詳細や翻訳を取得する各リクエストのタイムアウトです。",
	settings_field_ugoiraChunkBytes_label: "うごイラのダウンロード分割サイズ",
	settings_field_ugoiraChunkBytes_desc: "フレームがキャッシュされていない場合に、うごイラの ZIP を分割ダウンロードするサイズです（最小 65,536 バイト）。",
	settings_field_ugoiraTrailerBytes_label: "うごイラ ZIP 末尾の読み取りサイズ",
	settings_field_ugoiraTrailerBytes_desc: "うごイラ ZIP の中央ディレクトリを探す際に末尾から読み取る長さです（最小 22 バイト）。",
	settings_field_databaseOpenTimeoutMs_label: "データベース接続のタイムアウト",
	settings_field_databaseOpenTimeoutMs_desc: "IndexedDB への接続が開くまで待つ最大時間です。",
	settings_field_domProbeIntervalMs_label: "DOM の確認間隔",
	settings_field_domProbeIntervalMs_desc: "非同期で表示されるページ要素を確認する間隔です。",
	settings_field_domProbeMaxAttempts_label: "DOM の最大確認回数",
	settings_field_domProbeMaxAttempts_desc: "最初の確認を含めた最大回数です。",
	settings_field_localTagRenderDebounceMs_label: "ローカルタグ表示の更新待ち時間",
	settings_field_localTagRenderDebounceMs_desc: "DOM の変更が落ち着いてからローカルタグの操作部分を更新するまでの待ち時間です。",
	settings_field_localTagPersistDelayMs_label: "ローカルタグを保存するまでの時間",
	settings_field_localTagPersistDelayMs_desc: "タグの編集をまとめて保存するまでの待ち時間です。この値を変えても保存待ちの編集は保持されます。",
	settings_field_cacheCleanupIdleTimeoutMs_label: "アイドル時のキャッシュ整理までの最大待ち時間",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "永続キャッシュを整理するために、ブラウザーのアイドルコールバックを待つ最大時間です。",
	settings_err_required: "値を入力してください。",
	settings_err_number: "有限の数値を入力してください。",
	settings_err_integer: "整数を入力してください。",
	settings_err_positive: "0 より大きい値を入力してください。",
	settings_err_nonNegative: "0 以上の値を入力してください。",
	settings_err_min: "%1 以上にしてください。",
	settings_err_max: "%1 以下にしてください。",
	settings_err_option: "有効な項目を選択してください。",
	settings_err_progressExceedsStallTimeout: "ダウンロード停滞タイムアウト以下にしてください。"
};

// src/i18n/ko.ts
var ko_default = {
	install_title: "Pixiv Previewer L v%1에 오신 것을 환영합니다",
	upgrade_body: "<p>이 스크립트는 개발자의 사용 방식에 맞춰 %1를 수정한 버전입니다. 원본 스크립트에 대한 의견이나 제안은 %2 또는 %3을 통해 보내 주세요.</p><p>이 스크립트의 변경 사항은 %4에서 확인할 수 있습니다.</p>",
	upgrade_feedback: "Greasy Fork 피드백 페이지",
	upgrade_issue: "GitHub 이슈",
	upgrade_versions: "버전 기록",
	close: "닫기",
	setting_clearFollowingCache: "캐시 지우기",
	setting_clearFollowingCacheHelp: "작품 상세 정보, 페이지별 이미지 정보, 우고이라 프레임, 태그 정보가 캐시되어 있습니다. 캐시를 지우면 다음에 필요할 때 다시 가져옵니다.\n\n캐시를 지울까요?",
	setting_followingCacheCleared: "캐시를 지웠습니다. 페이지를 새로고침해 주세요.",
	setting_clearCacheFailed: "일부 캐시를 지우지 못했습니다. 잠시 후 다시 시도해 주세요.",
	cache_usage: "캐시 사용량",
	cache_usageHelp: "작품 상세 정보 %1개 · 페이지별 이미지 정보 %2개 · 우고이라 프레임 %3개(%4) · 태그 번역 %5개",
	label_sort: "작품 정렬",
	label_sorting: "작품 정렬 중",
	label_nextPage: "다음 페이지로 이동",
	label_hideFav: "북마크한 작품 숨기기",
	sort_failed: "작품을 정렬하지 못했습니다",
	sort_listMissing: "정렬할 작품 목록을 찾을 수 없습니다.",
	sort_listAmbiguous: "작품 목록이 %1개 있어 정렬 대상을 확인할 수 없습니다.",
	sort_nextPageNotReady: "다음 페이지의 작품 목록을 불러오지 못했습니다.",
	sort_emptyWorksPage: "Pixiv가 %1페이지의 빈 작품 목록을 반환하여 정렬을 중단했습니다.",
	sort_invalidWorksResponse: "Pixiv의 작품 목록 데이터 형식이 올바르지 않습니다.",
	sort_reportIssue: "GitHub 이슈 페이지에서 문제 신고",
	sort_rateLimited: "Pixiv 요청 제한(HTTP 429)",
	sort_rateLimitHelp: "일부 정렬 요청이 제한되었습니다. 재시도를 기다리거나 정렬을 중단할 수 있습니다.",
	sort_rateLimitRetry: "%1번째 재시도 중입니다.",
	sort_abort: "정렬 중단",
	sort_bookmark: "작품 북마크",
	sort_removeBookmark: "북마크 해제",
	sort_bookmarkFailed: "북마크를 변경하지 못했습니다",
	sort_bookmarkSignIn: "작품을 북마크하려면 Pixiv에 로그인하세요.",
	sort_bookmarkUnconfirmed: "Pixiv가 북마크 ID를 반환하지 않았습니다.",
	sort_partialTitle: "일부 작품의 북마크 수를 사용할 수 없습니다",
	sort_partialBody: "북마크 수를 가져오지 못한 작품 %1개가 최소 북마크 수 필터에서 제외되었습니다.",
	sort_getUserWorks: "이 사용자의 작품을 불러오는 중…",
	sort_getWorks: "%1페이지의 작품을 불러오는 중…",
	sort_retryWorks: "%1페이지의 작품을 다시 불러오는 중(%2번째 재시도)…",
	sort_getDetails: "작품 상세 정보를 불러오는 중(%1/%2)…",
	sort_filtering: "작품 필터링 중…",
	sort_sorting: "필터링된 작품을 정렬 중…",
	preview_original: "원본",
	preview_tags: "태그",
	preview_ugoira: "우고이라",
	preview_downloadUgoira: "우고이라 다운로드",
	preview_previous: "이전 이미지",
	preview_next: "다음 이미지",
	preview_loading: "불러오는 중…",
	preview_failed: "불러오지 못했습니다",
	preview_favorite: "북마크",
	artwork_aiGenerated: "AI 생성",
	artwork_aiAssisted: "AI 보조",
	download_title: "다운로드 기록",
	download_close: "다운로드 기록 닫기",
	download_clearCompleted: "완료된 기록 지우기",
	download_clearCompletedHelp: "완료된 다운로드 기록 지우기",
	download_retryFailed: "실패한 다운로드 모두 다시 시도",
	download_moreActions: "추가 작업",
	download_ignoreRetryable: "재시도 대기 기록 모두 지우기",
	download_ignoreRetryableHelp: "실패하거나 중단된 다운로드 기록 모두 삭제",
	download_list: "이미지 다운로드 목록",
	download_empty: "다운로드 기록이 없습니다. 미리보기에서 ‘원본’을 눌러 다운로드하세요.",
	download_summary: "다운로드 중 %1개 · 완료 %2개 · 재시도 대기 %3개",
	download_progress: "%1 다운로드 진행률",
	download_abort: "%1 다운로드 중지",
	download_retry: "%1 다운로드 다시 시도",
	download_remove: "%1 기록 삭제",
	download_downloading: "다운로드 중",
	download_downloadingHere: "다운로드 중 %1",
	download_downloadingElsewhere: "다른 탭에서 다운로드 중 %1",
	download_completed: "다운로드 완료",
	download_retryable: "재시도 대기",
	download_cancel: "취소",
	download_retryBtn: "재시도",
	download_removeBtn: "제거",
	download_retryAll: "모두 다시 시도",
	download_interrupted: "다운로드가 중단되었습니다. 다시 시도 버튼을 눌러 다운로드하세요.",
	download_failed: "다운로드 실패: %1",
	download_errorNetwork: "네트워크 오류",
	download_errorTimeout: "다운로드 시간이 초과되었습니다",
	download_errorCanceled: "다운로드가 취소되었습니다",
	tag_details: "태그 상세 정보",
	tag_openPreview: "미리 본 작품을 새 탭에서 열기",
	tag_adding: "추가 중…",
	tag_addFailed: "태그를 추가하지 못했습니다. 눌러서 다시 시도하세요.",
	tag_add: "로컬 태그에 추가",
	tag_total: "일러스트·만화 작품 수 %1개",
	tag_totalAdded: "일러스트·만화 작품 수 %1개(%2개 증가)",
	tag_totalRemoved: "일러스트·만화 작품 수 %1개(%2개 감소)",
	tag_loadingDetails: "태그 상세 정보를 불러오는 중…",
	tag_noDescription: "태그 설명이 없습니다",
	tag_thumbnail: "%1 썸네일",
	tag_loadFailed: "태그 상세 정보를 불러오지 못했습니다. 잠시 후 태그에 마우스를 다시 올려 주세요.",
	tag_manage: "로컬 태그 관리",
	tag_autoSort: "자동 정렬(방문 횟수가 많은 순)",
	tag_empty: "로컬 태그가 없습니다. 태그에 마우스를 올리고 ‘로컬 태그에 추가’를 선택하세요.",
	tag_visits: "방문 %1회",
	tag_dragSort: "드래그하여 순서 변경",
	tag_reorder: "%1 순서 변경",
	tag_labelPlaceholder: "기억하기 쉬운 이름 입력",
	tag_label: "%1 표시 이름",
	tag_saveLabel: "표시 이름 저장",
	tag_moveUp: "위로 이동",
	tag_moveDown: "아래로 이동",
	tag_moveUpNamed: "%1 위로 이동",
	tag_moveDownNamed: "%1 아래로 이동",
	tag_remove: "%1 삭제",
	settings_title: "설정",
	settings_save: "저장",
	settings_restoreDefault: "기본값으로 되돌리기",
	settings_revertToPrevious: "변경 전으로 되돌리기",
	settings_restoreField: "%1 기본값으로 되돌리기",
	settings_revertField: "%1 변경 전으로 되돌리기",
	settings_restoreAll: "모든 설정을 기본값으로 되돌리기",
	settings_confirmDiscard: "저장하지 않은 변경 사항이 있습니다. 변경 사항을 버리고 닫을까요?",
	settings_saveSuccess: "설정을 저장하고 적용했습니다.",
	settings_saveFailed: "설정을 저장하지 못했습니다(%1)",
	settings_saveStorageError: "로컬 저장소에 쓰지 못해 설정이 변경되지 않았습니다.",
	settings_validationFailed: "%1 값을 확인해 주세요(%2)",
	settings_group_general: "일반 설정",
	settings_group_preview: "작품 미리보기",
	settings_group_sort: "작품 정렬",
	settings_group_localTags: "로컬 태그",
	settings_advancedToggle: "고급 설정",
	settings_group_cache: "캐시",
	settings_group_download: "다운로드 관리",
	settings_group_network: "네트워크",
	settings_group_scheduling: "내부 작업 스케줄링",
	settings_unit_ms: "밀리초",
	settings_unit_s: "초",
	settings_unit_hour: "시간",
	settings_unit_day: "일",
	settings_unit_pages: "페이지",
	settings_unit_bookmarks: "북마크",
	settings_unit_images: "장",
	settings_unit_entries: "항목",
	settings_unit_works: "작품",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "바이트",
	settings_unit_times: "회",
	settings_field_language_label: "표시 언어",
	settings_field_language_desc: "스크립트 인터페이스의 표시 언어입니다. 기본값은 페이지 언어를 따르며 지원하지 않는 언어는 영어로 표시됩니다.",
	settings_option_languageAuto: "페이지 언어 따르기",
	settings_field_enablePreview_label: "작품 미리보기 사용",
	settings_field_enablePreview_desc: "끄면 작품과 우고이라 미리보기가 표시되지 않습니다.",
	settings_field_enableAnimePreview_label: "우고이라 미리보기",
	settings_field_enableAnimePreview_desc: "작품 미리보기를 켠 경우에만 사용할 수 있습니다.",
	settings_field_ugoiraDownloadFormat_label: "우고이라 저장 형식",
	settings_field_ugoiraDownloadFormat_desc: "GIF는 호환성이 높고, APNG는 PNG 기반 작품에서 무손실이며 더 빠릅니다.",
	settings_option_ugoiraFormatGif: "GIF",
	settings_option_ugoiraFormatApng: "APNG",
	settings_field_showFavoriteCount_label: "북마크 수 표시",
	settings_field_showFavoriteCount_desc: "미리보기 왼쪽 위에 작품의 북마크 수와 상태를 표시합니다.",
	settings_field_autoFavoriteOnDownload_label: "원본 다운로드 시 자동 북마크",
	settings_field_autoFavoriteOnDownload_desc: "미리보기에서 원본 이미지나 우고이라를 다운로드할 때 북마크되지 않은 작품을 자동으로 북마크합니다.",
	settings_field_previewDelay_label: "마우스 오버 대기 시간",
	settings_field_previewDelay_desc: "이미지에 마우스를 올린 후 미리보기가 표시되기까지 기다리는 시간입니다.",
	settings_field_linkBlank_label: "작품을 새 탭에서 열기",
	settings_field_linkBlank_desc: "작품 링크에만 적용되며 작가와 태그 링크에는 영향을 주지 않습니다.",
	settings_field_previewHoldMs_label: "한 손 미리보기 길게 누르기 시간",
	settings_field_previewHoldMs_desc: "마우스 버튼을 이 시간 동안 누르면 한 손 미리보기 모드가 켜집니다.",
	settings_field_previewLoadingOverlayDelayMs_label: "페이지 로딩 표시 대기 시간",
	settings_field_previewLoadingOverlayDelayMs_desc: "페이지를 바꿀 때 이미지 로딩이 끝나지 않았다면 이 시간 후에 상단 진행 표시줄을 표시합니다.",
	settings_field_previewDownloadNoticeMs_label: "다운로드 완료 알림 표시 시간",
	settings_field_previewDownloadNoticeMs_desc: "원본 다운로드 후 미리보기 버튼에 완료 상태를 표시하는 시간입니다.",
	settings_field_pageCount_label: "한 번에 정렬할 페이지 수",
	settings_field_pageCount_desc: "페이지 수를 줄이면 픽시브 요청 제한에 걸릴 가능성이 낮아집니다.",
	settings_field_favFilter_label: "최소 북마크 수",
	settings_field_favFilter_desc: "정렬 결과에서 북마크 수가 이 값 이상인 작품만 표시합니다.",
	settings_field_orderType_label: "정렬 기준",
	settings_field_orderType_desc: "정렬 결과에 작품을 표시할 순서입니다.",
	settings_option_orderByBookmark: "북마크 수순",
	settings_option_orderByDate: "게시일순",
	settings_field_aiFilter_label: "AI 생성 작품 숨기기",
	settings_field_aiFilter_desc: "정렬 결과에서 AI 생성 작품을 제외합니다.",
	settings_field_aiAssistedFilter_label: "AI 보조 작품 숨기기",
	settings_field_aiAssistedFilter_desc: "정렬 결과에서 AI 보조 작품을 제외합니다.",
	settings_field_hideFavorite_label: "북마크한 작품 숨기기",
	settings_field_hideFavorite_desc: "정렬 결과에서 북마크한 작품을 제외합니다.",
	settings_field_hideByTag_label: "태그 필터 사용",
	settings_field_hideByTag_desc: "정렬 결과에서 지정한 태그가 있는 작품을 제외합니다.",
	settings_field_hideByTagList_label: "제외할 태그",
	settings_field_hideByTagList_placeholder: "태그를 쉼표(,)로 구분해 입력",
	settings_field_hideByTagList_desc: "태그 필터를 켰을 때 적용됩니다. 대소문자와 태그 앞뒤의 공백은 무시합니다.",
	settings_field_enableLocalTags_label: "로컬 태그 사용",
	settings_field_enableLocalTags_desc: "끄면 로컬 태그 인터페이스가 숨겨지고 집계가 중지됩니다. 저장한 태그는 유지됩니다.",
	settings_field_localTagPopoverShowDelayMs_label: "태그 상세 창 열기 대기 시간",
	settings_field_localTagPopoverShowDelayMs_desc: "태그에 마우스를 올리거나 포커스를 둔 후 상세 창이 열리기까지 기다리는 시간입니다.",
	settings_field_localTagPopoverHideDelayMs_label: "태그 상세 창 닫기 대기 시간",
	settings_field_localTagPopoverHideDelayMs_desc: "태그나 상세 창에서 마우스를 벗긴 후 창이 닫히기까지 기다리는 시간입니다.",
	settings_field_previewPreloadCount_label: "미리보기 미리 로드 범위",
	settings_field_previewPreloadCount_desc: "현재 페이지를 포함해 미리 불러올 이미지 수입니다. 디코딩된 이미지 캐시 한도는 이 값의 두 배입니다.",
	settings_field_previewCacheMaxEntries_label: "미리보기 메모리 캐시 용량",
	settings_field_previewCacheMaxEntries_desc: "미리보기 페이지 URL과 우고이라 메타데이터를 메모리에 캐시할 때 각각 적용할 최대 항목 수입니다.",
	settings_field_previewDetailsMaxStaleMs_label: "미리보기 상세 정보 캐시 추가 사용 시간",
	settings_field_previewDetailsMaxStaleMs_desc: "‘변경 가능한 작품 정보의 캐시 유효 기간’이 지난 후에도 캐시를 사용할 수 있는 추가 시간입니다.",
	settings_field_illustrationMutableCacheTtlMs_label: "변경 가능한 작품 정보의 캐시 유효 기간",
	settings_field_illustrationMutableCacheTtlMs_desc: "북마크 수나 북마크 여부처럼 바뀔 수 있는 정보를 캐시에 보관하는 기간입니다.",
	settings_field_illustrationStaticCacheTtlMs_label: "고정 작품 정보의 캐시 유효 기간",
	settings_field_illustrationStaticCacheTtlMs_desc: "제목, 태그, 페이지 수 등의 정보를 캐시에 보관하는 기간입니다.",
	settings_field_illustrationCacheMaxEntries_label: "작품 상세 정보 캐시 용량",
	settings_field_illustrationCacheMaxEntries_desc: "IndexedDB에 보관할 작품 상세 정보의 최대 항목 수입니다.",
	settings_field_newIllustrationNoCacheMs_label: "새 작품 캐시 시작 대기 시간",
	settings_field_newIllustrationNoCacheMs_desc: "게시 후 이 시간이 지나지 않은 작품의 상세 정보는 캐시하지 않습니다.",
	settings_field_illustPagesCacheTtlMs_label: "페이지별 이미지 정보의 캐시 유효 기간",
	settings_field_illustPagesCacheTtlMs_desc: "페이지별 이미지 URL을 IndexedDB에 캐시하는 기간입니다.",
	settings_field_illustPagesCacheMaxEntries_label: "페이지별 이미지 정보 캐시 용량",
	settings_field_illustPagesCacheMaxEntries_desc: "IndexedDB에 보관할 페이지별 이미지 정보의 최대 항목 수입니다.",
	settings_field_userIllustrationsCacheTtlMs_label: "사용자 작품 목록의 캐시 유효 기간",
	settings_field_userIllustrationsCacheTtlMs_desc: "사용자의 작품 목록을 세션 저장소에 캐시하는 기간입니다.",
	settings_field_ugoiraCacheTtlMs_label: "우고이라 프레임 캐시 유효 기간",
	settings_field_ugoiraCacheTtlMs_desc: "우고이라 프레임을 IndexedDB에 캐시하는 기간입니다.",
	settings_field_ugoiraCacheMaxEntries_label: "우고이라 프레임 캐시 작품 수 한도",
	settings_field_ugoiraCacheMaxEntries_desc: "IndexedDB에 프레임을 캐시할 우고이라 작품의 최대 수입니다.",
	settings_field_ugoiraCacheMaxBytes_label: "우고이라 프레임 캐시 크기 한도",
	settings_field_ugoiraCacheMaxBytes_desc: "IndexedDB에 저장하는 우고이라 프레임의 최대 용량입니다. 바이트로 환산한 값은 양의 정수여야 합니다.",
	settings_field_localTagMetadataCacheTtlMs_label: "로컬 태그 상세 정보의 캐시 유효 기간",
	settings_field_localTagMetadataCacheTtlMs_desc: "로컬 태그 설명과 썸네일을 캐시하는 기간입니다.",
	settings_field_tagTranslationCacheTtlMs_label: "태그 번역 캐시 유효 기간",
	settings_field_tagTranslationCacheTtlMs_desc: "태그의 중국어 번역을 캐시하는 기간입니다.",
	settings_field_tagTranslationCacheMaxEntries_label: "태그 번역 캐시 용량",
	settings_field_tagTranslationCacheMaxEntries_desc: "최소 2개입니다. 용량을 초과하면 용량의 절반(소수점 이하 버림)만큼 오래된 항목부터 제거합니다.",
	settings_field_completedDownloadsMaxEntries_label: "완료된 다운로드 기록 한도",
	settings_field_completedDownloadsMaxEntries_desc: "기록을 저장하거나 갱신할 때 한도를 초과한 오래된 완료 기록을 제거합니다.",
	settings_field_retryableDownloadsMaxEntries_label: "재시도 가능한 다운로드 기록 한도",
	settings_field_retryableDownloadsMaxEntries_desc: "기록을 저장하거나 갱신할 때 한도를 초과한 오래된 실패·중단 기록을 제거합니다.",
	settings_field_downloadProgressPersistMs_label: "다운로드 진행률 저장 간격",
	settings_field_downloadProgressPersistMs_desc: "진행률을 공유 저장소에 저장하는 최소 간격입니다. 정체 제한 시간 이하여야 합니다.",
	settings_field_downloadStallTimeoutMs_label: "다운로드 정체 제한 시간",
	settings_field_downloadStallTimeoutMs_desc: "이 시간 동안 새 바이트 진행이 없으면 다운로드를 중단하고 재시도 가능 상태로 전환합니다.",
	settings_field_requestRetryIntervalMs_label: "요청 재시도 간격",
	settings_field_requestRetryIntervalMs_desc: "재시도 사이에 기다리는 시간입니다(최소 1초).",
	settings_field_requestMaxAttempts_label: "최대 요청 시도 횟수",
	settings_field_requestMaxAttempts_desc: "최초 요청을 포함합니다. 비워 두거나 ‘무제한’을 입력하면 계속 재시도합니다.",
	settings_field_requestMaxAttempts_placeholder: "비워 두면 무제한",
	settings_unlimited: "무제한",
	settings_field_tagRequestTimeoutMs_label: "태그 요청 제한 시간",
	settings_field_tagRequestTimeoutMs_desc: "태그 상세 정보나 번역을 가져오는 각 요청의 제한 시간입니다.",
	settings_field_ugoiraChunkBytes_label: "우고이라 다운로드 청크 크기",
	settings_field_ugoiraChunkBytes_desc: "프레임이 캐시에 없을 때 우고이라 압축 파일을 나누어 내려받는 단위입니다(최소 65,536바이트).",
	settings_field_ugoiraTrailerBytes_label: "우고이라 ZIP 끝부분 스캔 크기",
	settings_field_ugoiraTrailerBytes_desc: "우고이라 ZIP의 중앙 디렉터리를 찾기 위해 끝부분에서 읽는 길이입니다(최소 22바이트).",
	settings_field_databaseOpenTimeoutMs_label: "데이터베이스 열기 제한 시간",
	settings_field_databaseOpenTimeoutMs_desc: "IndexedDB 연결이 열리기까지 기다리는 최대 시간입니다.",
	settings_field_domProbeIntervalMs_label: "DOM 확인 간격",
	settings_field_domProbeIntervalMs_desc: "비동기로 로드되는 페이지 요소를 확인하는 간격입니다.",
	settings_field_domProbeMaxAttempts_label: "최대 DOM 확인 횟수",
	settings_field_domProbeMaxAttempts_desc: "첫 확인을 포함한 최대 확인 횟수입니다.",
	settings_field_localTagRenderDebounceMs_label: "로컬 태그 인터페이스 새로고침 대기 시간",
	settings_field_localTagRenderDebounceMs_desc: "DOM 변경이 멈춘 후 로컬 태그 인터페이스를 새로고침하기까지 기다리는 시간입니다.",
	settings_field_localTagPersistDelayMs_label: "로컬 태그 저장 대기 시간",
	settings_field_localTagPersistDelayMs_desc: "태그 변경 사항을 모아서 저장하기 전까지 기다리는 시간입니다. 이 설정을 바꿔도 저장 대기 중인 변경 사항은 유지됩니다.",
	settings_field_cacheCleanupIdleTimeoutMs_label: "유휴 시 캐시 정리 최대 대기 시간",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "영구 캐시 정리를 위한 브라우저 유휴 콜백을 기다리는 최대 시간입니다.",
	settings_err_required: "값을 입력해 주세요.",
	settings_err_number: "유효한 유한수를 입력해 주세요.",
	settings_err_integer: "정수를 입력해 주세요.",
	settings_err_positive: "0보다 커야 합니다.",
	settings_err_nonNegative: "0 이상이어야 합니다.",
	settings_err_min: "%1 이상이어야 합니다.",
	settings_err_max: "%1 이하여야 합니다.",
	settings_err_option: "올바른 옵션을 선택해 주세요.",
	settings_err_progressExceedsStallTimeout: "다운로드 정체 제한 시간 이하여야 합니다."
};

// src/i18n/ru.ts
var ru_default = {
	install_title: "Добро пожаловать в Pixiv Previewer L v%1",
	upgrade_body: "<p>Этот скрипт основан на %1 и доработан под нужды разработчика. Пожелания по оригинальному скрипту можно оставить на %2 или в %3.</p><p>Список изменений этого скрипта доступен в %4.</p>",
	upgrade_feedback: "странице отзывов Greasy Fork",
	upgrade_issue: "задачах GitHub",
	upgrade_versions: "истории версий",
	close: "Закрыть",
	setting_clearFollowingCache: "Очистить кэш",
	setting_clearFollowingCacheHelp: "Детали работ, страницы изображений, кадры угоира и данные тегов сохранены локально. После очистки они будут загружены заново при следующем обращении.\n\nОчистить кэш?",
	setting_followingCacheCleared: "Кэш очищен. Обновите страницу.",
	setting_clearCacheFailed: "Не удалось очистить часть кэша. Повторите попытку позже.",
	cache_usage: "Использование кэша",
	cache_usageHelp: "Детали работ: %1 · Страницы изображений: %2 · Кадры угоира: %3 (%4) · Переводы тегов: %5",
	label_sort: "Сортировать работы",
	label_sorting: "Сортировка работ",
	label_nextPage: "На следующую страницу",
	label_hideFav: "Скрыть работы в закладках",
	sort_failed: "Не удалось отсортировать работы",
	sort_listMissing: "Не найден список работ для сортировки.",
	sort_listAmbiguous: "Найдено несколько списков работ (%1). Не удалось определить, какой список сортировать.",
	sort_nextPageNotReady: "Список работ на следующей странице не загрузился.",
	sort_emptyWorksPage: "Pixiv вернул пустой список работ для страницы %1. Сортировка остановлена.",
	sort_invalidWorksResponse: "Pixiv вернул список работ в неожиданном формате.",
	sort_reportIssue: "Сообщить о проблеме на GitHub",
	sort_rateLimited: "Ограничение запросов Pixiv (HTTP 429)",
	sort_rateLimitHelp: "Pixiv ограничил часть запросов сортировки. Можно дождаться повторных попыток или остановить сортировку.",
	sort_rateLimitRetry: "Выполняется повторная попытка № %1.",
	sort_abort: "Остановить сортировку",
	sort_bookmark: "Добавить работу в закладки",
	sort_removeBookmark: "Убрать из закладок",
	sort_bookmarkFailed: "Не удалось изменить закладку",
	sort_bookmarkSignIn: "Войдите в Pixiv, чтобы добавлять работы в закладки.",
	sort_bookmarkUnconfirmed: "Pixiv не вернул идентификатор закладки.",
	sort_partialTitle: "Число закладок некоторых работ недоступно",
	sort_partialBody: "Работы без числа закладок (%1) исключены фильтром минимального числа закладок.",
	sort_getUserWorks: "Загрузка работ автора…",
	sort_getWorks: "Загрузка работ на странице %1…",
	sort_retryWorks: "Повторная загрузка страницы %1 (попытка %2)…",
	sort_getDetails: "Загрузка сведений о работе (%1/%2)…",
	sort_filtering: "Фильтрация работ…",
	sort_sorting: "Сортировка результатов…",
	preview_original: "Оригинал",
	preview_tags: "Теги",
	preview_ugoira: "Угоира",
	preview_downloadUgoira: "Скачать угоиру",
	preview_previous: "Предыдущее изображение",
	preview_next: "Следующее изображение",
	preview_loading: "Загрузка…",
	preview_failed: "Ошибка загрузки",
	preview_favorite: "Закладки",
	artwork_aiGenerated: "Создано ИИ",
	artwork_aiAssisted: "Помощь ИИ",
	download_title: "История загрузок",
	download_close: "Закрыть историю загрузок",
	download_clearCompleted: "Очистить завершённые",
	download_clearCompletedHelp: "Удалить записи о завершённых загрузках",
	download_retryFailed: "Повторить неудачные",
	download_moreActions: "Другие действия",
	download_ignoreRetryable: "Скрыть все ожидающие повтора",
	download_ignoreRetryableHelp: "Удалить все записи о неудачных и прерванных загрузках",
	download_list: "Список загрузок изображений",
	download_empty: "Загрузок пока нет. Нажмите «Оригинал» в предпросмотре, чтобы начать загрузку.",
	download_summary: "Загружается: %1 · Завершено: %2 · Ожидают повтора: %3",
	download_progress: "Прогресс загрузки %1",
	download_abort: "Остановить загрузку %1",
	download_retry: "Повторить загрузку %1",
	download_remove: "Удалить запись %1",
	download_downloading: "Загрузка",
	download_downloadingHere: "Загрузка %1",
	download_downloadingElsewhere: "Загрузка в другой вкладке %1",
	download_completed: "Скачано",
	download_retryable: "Ожидают повтора",
	download_cancel: "Отмена",
	download_retryBtn: "Повторить",
	download_removeBtn: "Удалить",
	download_retryAll: "Повторить все",
	download_interrupted: "Загрузка прервана. Нажмите «Повторить», чтобы скачать снова.",
	download_failed: "Ошибка загрузки: %1",
	download_errorNetwork: "Ошибка сети",
	download_errorTimeout: "Превышено время ожидания",
	download_errorCanceled: "Загрузка отменена",
	tag_details: "Сведения о теге",
	tag_openPreview: "Открыть работу из предпросмотра в новой вкладке",
	tag_adding: "Добавление…",
	tag_addFailed: "Не удалось добавить тег. Нажмите для повтора.",
	tag_add: "Добавить в локальные теги",
	tag_total: "Всего иллюстраций и манги: %1",
	tag_totalAdded: "Всего иллюстраций и манги: %1 (+%2)",
	tag_totalRemoved: "Всего иллюстраций и манги: %1 (-%2)",
	tag_loadingDetails: "Загрузка сведений о теге…",
	tag_noDescription: "Описание тега отсутствует",
	tag_thumbnail: "Миниатюра для %1",
	tag_loadFailed: "Не удалось загрузить сведения о теге. Наведите на тег снова для повтора.",
	tag_manage: "Локальные теги",
	tag_autoSort: "Автосортировка (сначала часто посещаемые)",
	tag_empty: "Локальных тегов пока нет. Наведите на любой тег и нажмите «Добавить в локальные теги».",
	tag_visits: "Посещений: %1",
	tag_dragSort: "Перетащите для изменения порядка",
	tag_reorder: "Изменить порядок: %1",
	tag_labelPlaceholder: "Введите понятную заметку",
	tag_label: "Отображаемое имя для %1",
	tag_saveLabel: "Сохранить",
	tag_moveUp: "Вверх",
	tag_moveDown: "Вниз",
	tag_moveUpNamed: "Переместить %1 вверх",
	tag_moveDownNamed: "Переместить %1 вниз",
	tag_remove: "Удалить %1",
	settings_title: "Настройки",
	settings_save: "Сохранить",
	settings_restoreDefault: "По умолчанию",
	settings_revertToPrevious: "Отменить изменение",
	settings_restoreField: "Сбросить «%1» по умолчанию",
	settings_revertField: "Отменить изменения для «%1»",
	settings_restoreAll: "Сбросить всё",
	settings_confirmDiscard: "Есть несохранённые изменения. Закрыть и отменить их?",
	settings_saveSuccess: "Настройки сохранены и применены.",
	settings_saveFailed: "Не удалось сохранить настройки (%1)",
	settings_saveStorageError: "Не удалось записать в локальное хранилище. Настройки не изменены.",
	settings_validationFailed: "Проверьте значение «%1» (%2)",
	settings_group_general: "Основные",
	settings_group_preview: "Предпросмотр работ",
	settings_group_sort: "Сортировка работ",
	settings_group_localTags: "Локальные теги",
	settings_advancedToggle: "Расширенные настройки",
	settings_group_cache: "Кэш",
	settings_group_download: "Загрузки",
	settings_group_network: "Сеть",
	settings_group_scheduling: "Планирование",
	settings_unit_ms: "мс",
	settings_unit_s: "с",
	settings_unit_hour: "ч",
	settings_unit_day: "дн.",
	settings_unit_pages: "стр.",
	settings_unit_bookmarks: "закл.",
	settings_unit_images: "изобр.",
	settings_unit_entries: "зап.",
	settings_unit_works: "работ",
	settings_unit_mib: "МиБ",
	settings_unit_bytes: "байт",
	settings_unit_times: "попыт.",
	settings_field_language_label: "Язык интерфейса",
	settings_field_language_desc: "Язык интерфейса скрипта. По умолчанию следует языку страницы с откатом на английский.",
	settings_option_languageAuto: "Как на странице",
	settings_field_enablePreview_label: "Включить предпросмотр работ",
	settings_field_enablePreview_desc: "Если выключено, предпросмотр иллюстраций и угоира не отображается.",
	settings_field_enableAnimePreview_label: "Предпросмотр угоира",
	settings_field_enableAnimePreview_desc: "Работает только при включённом предпросмотре работ.",
	settings_field_ugoiraDownloadFormat_label: "Формат сохранения угоира",
	settings_field_ugoiraDownloadFormat_desc: "GIF совместим везде; APNG не теряет качество и быстрее для анимаций на основе PNG.",
	settings_option_ugoiraFormatGif: "GIF",
	settings_option_ugoiraFormatApng: "APNG",
	settings_field_showFavoriteCount_label: "Показывать число закладок",
	settings_field_showFavoriteCount_desc: "Отображать число закладок и статус в левом верхнем углу предпросмотра.",
	settings_field_autoFavoriteOnDownload_label: "Автоматически добавлять в закладки при скачивании оригинала",
	settings_field_autoFavoriteOnDownload_desc: "Автоматически добавляет работу в закладки при скачивании оригинала или угоира из предпросмотра, если она ещё не в закладках.",
	settings_field_previewDelay_label: "Задержка при наведении",
	settings_field_previewDelay_desc: "Время ожидания после наведения на изображение до показа предпросмотра.",
	settings_field_linkBlank_label: "Открывать работы в новой вкладке",
	settings_field_linkBlank_desc: "Применяется только к ссылкам на работы; ссылки на авторов и теги не затрагиваются.",
	settings_field_previewHoldMs_label: "Удержание для режима одной рукой",
	settings_field_previewHoldMs_desc: "Длительность зажатия кнопки мыши для фиксации предпросмотра одной рукой.",
	settings_field_previewLoadingOverlayDelayMs_label: "Задержка индикатора загрузки страницы",
	settings_field_previewLoadingOverlayDelayMs_desc: "Ожидание перед показом полосы прогресса сверху, если следующее изображение ещё загружается.",
	settings_field_previewDownloadNoticeMs_label: "Длительность уведомления о загрузке",
	settings_field_previewDownloadNoticeMs_desc: "Как долго кнопка в предпросмотре показывает статус завершения перед сбросом.",
	settings_field_pageCount_label: "Страниц за сортировку",
	settings_field_pageCount_desc: "Меньшее число страниц снижает риск срабатывания ограничений запросов Pixiv.",
	settings_field_favFilter_label: "Минимум закладок",
	settings_field_favFilter_desc: "Показывать в отсортированных результатах работы с числом закладок не ниже указанного.",
	settings_field_orderType_label: "Порядок сортировки",
	settings_field_orderType_desc: "Определяет порядок отображения отсортированных работ.",
	settings_option_orderByBookmark: "По закладкам",
	settings_option_orderByDate: "По дате публикации",
	settings_field_aiFilter_label: "Скрывать работы ИИ",
	settings_field_aiFilter_desc: "Исключать работы, сгенерированные ИИ, из результатов сортировки.",
	settings_field_aiAssistedFilter_label: "Скрывать работы с помощью ИИ",
	settings_field_aiAssistedFilter_desc: "Исключать работы, созданные при участии ИИ, из результатов сортировки.",
	settings_field_hideFavorite_label: "Скрывать добавленные в закладки",
	settings_field_hideFavorite_desc: "Исключать работы из ваших закладок из результатов сортировки.",
	settings_field_hideByTag_label: "Фильтрация по тегам",
	settings_field_hideByTag_desc: "Исключать работы с указанными тегами из результатов сортировки.",
	settings_field_hideByTagList_label: "Исключённые теги",
	settings_field_hideByTagList_placeholder: "Введите теги через запятую (,)",
	settings_field_hideByTagList_desc: "Действует при включённой фильтрации по тегам. Регистр и пробелы по краям игнорируются.",
	settings_field_enableLocalTags_label: "Включить локальные теги",
	settings_field_enableLocalTags_desc: "Отключение скрывает элементы локальных тегов и приостанавливает учёт. Сохранённые теги сохраняются.",
	settings_field_localTagPopoverShowDelayMs_label: "Задержка показа сведений о теге",
	settings_field_localTagPopoverShowDelayMs_desc: "Ожидание после наведения или фокуса на теге перед открытием всплывающей карточки.",
	settings_field_localTagPopoverHideDelayMs_label: "Задержка скрытия сведений о теге",
	settings_field_localTagPopoverHideDelayMs_desc: "Ожидание после ухода курсора с тега или карточки перед её закрытием.",
	settings_field_previewPreloadCount_label: "Окно предзагрузки предпросмотра",
	settings_field_previewPreloadCount_desc: "Число предзагружаемых изображений, включая текущую страницу. Кэш декодированных изображений вмещает вдвое больше.",
	settings_field_previewCacheMaxEntries_label: "Ёмкость кэша предпросмотра в памяти",
	settings_field_previewCacheMaxEntries_desc: "Максимум записей в памяти отдельно для URL страниц предпросмотра и метаданных угоира.",
	settings_field_previewDetailsMaxStaleMs_label: "Доп. время использования кэша деталей",
	settings_field_previewDetailsMaxStaleMs_desc: "Дополнительное время сверх срока хранения изменяемых деталей работы.",
	settings_field_illustrationMutableCacheTtlMs_label: "Срок кэша изменяемых деталей работы",
	settings_field_illustrationMutableCacheTtlMs_desc: "Срок хранения изменяемых данных, таких как число закладок и статус.",
	settings_field_illustrationStaticCacheTtlMs_label: "Срок кэша статических деталей работы",
	settings_field_illustrationStaticCacheTtlMs_desc: "Срок хранения таких данных, как название, теги и число страниц.",
	settings_field_illustrationCacheMaxEntries_label: "Ёмкость кэша деталей работ",
	settings_field_illustrationCacheMaxEntries_desc: "Максимум записей деталей работ в IndexedDB.",
	settings_field_newIllustrationNoCacheMs_label: "Окно без кэша для новых работ",
	settings_field_newIllustrationNoCacheMs_desc: "Не кэшировать детали работ, опубликованных в пределах этого времени.",
	settings_field_illustPagesCacheTtlMs_label: "Срок кэша страниц изображений",
	settings_field_illustPagesCacheTtlMs_desc: "Срок хранения URL страниц изображений в IndexedDB.",
	settings_field_illustPagesCacheMaxEntries_label: "Ёмкость кэша страниц изображений",
	settings_field_illustPagesCacheMaxEntries_desc: "Максимум записей страниц изображений в IndexedDB.",
	settings_field_userIllustrationsCacheTtlMs_label: "Срок кэша списка работ автора",
	settings_field_userIllustrationsCacheTtlMs_desc: "Срок хранения списков работ пользователей в Session Storage.",
	settings_field_ugoiraCacheTtlMs_label: "Срок кэша кадров угоира",
	settings_field_ugoiraCacheTtlMs_desc: "Срок хранения кадров угоира в IndexedDB.",
	settings_field_ugoiraCacheMaxEntries_label: "Лимит работ в кэше кадров угоира",
	settings_field_ugoiraCacheMaxEntries_desc: "Максимум работ угоира, кадры которых хранятся в IndexedDB.",
	settings_field_ugoiraCacheMaxBytes_label: "Лимит объёма кэша кадров угоира",
	settings_field_ugoiraCacheMaxBytes_desc: "Максимальный объём кадров угоира в IndexedDB (в байтах должно быть целым положительным числом).",
	settings_field_localTagMetadataCacheTtlMs_label: "Срок кэша сведений о локальных тегах",
	settings_field_localTagMetadataCacheTtlMs_desc: "Срок хранения описаний и миниатюр локальных тегов.",
	settings_field_tagTranslationCacheTtlMs_label: "Срок кэша переводов тегов",
	settings_field_tagTranslationCacheTtlMs_desc: "Срок хранения китайских переводов тегов.",
	settings_field_tagTranslationCacheMaxEntries_label: "Ёмкость кэша переводов тегов",
	settings_field_tagTranslationCacheMaxEntries_desc: "Не менее 2 записей. При переполнении удаляются самые старые до половины ёмкости (с округлением вниз).",
	settings_field_completedDownloadsMaxEntries_label: "Лимит завершённых загрузок",
	settings_field_completedDownloadsMaxEntries_desc: "При записи или обновлении удаляет старые завершённые записи сверх лимита.",
	settings_field_retryableDownloadsMaxEntries_label: "Лимит загрузок для повтора",
	settings_field_retryableDownloadsMaxEntries_desc: "При записи или обновлении удаляет старые ошибочные и прерванные записи сверх лимита.",
	settings_field_downloadProgressPersistMs_label: "Интервал сохранения прогресса",
	settings_field_downloadProgressPersistMs_desc: "Минимальный интервал записи прогресса в общее хранилище (не больше таймаута простоя).",
	settings_field_downloadStallTimeoutMs_label: "Таймаут простоя загрузки",
	settings_field_downloadStallTimeoutMs_desc: "Прерывать загрузку с возможностью повтора при отсутствии прогресса в течение этого времени.",
	settings_field_requestRetryIntervalMs_label: "Интервал повтора запроса",
	settings_field_requestRetryIntervalMs_desc: "Ожидание между попытками (минимум 1 секунда).",
	settings_field_requestMaxAttempts_label: "Максимум попыток запроса",
	settings_field_requestMaxAttempts_desc: "Включая первую попытку. Оставьте пустым или введите «Без ограничений» для постоянных повторов.",
	settings_field_requestMaxAttempts_placeholder: "Пусто — без ограничений",
	settings_unlimited: "Без ограничений",
	settings_field_tagRequestTimeoutMs_label: "Таймаут запроса тега",
	settings_field_tagRequestTimeoutMs_desc: "Таймаут каждого запроса сведений о теге или его перевода.",
	settings_field_ugoiraChunkBytes_label: "Размер чанка загрузки угоира",
	settings_field_ugoiraChunkBytes_desc: "Размер фрагмента при загрузке архива угоира без кэша кадров (минимум 65 536 байт).",
	settings_field_ugoiraTrailerBytes_label: "Размер чтения конца ZIP угоира",
	settings_field_ugoiraTrailerBytes_desc: "Объём чтения с конца ZIP угоира для поиска центрального каталога (минимум 22 байта).",
	settings_field_databaseOpenTimeoutMs_label: "Таймаут открытия базы данных",
	settings_field_databaseOpenTimeoutMs_desc: "Максимальное время ожидания открытия соединения IndexedDB.",
	settings_field_domProbeIntervalMs_label: "Интервал проверки DOM",
	settings_field_domProbeIntervalMs_desc: "Пауза между проверками асинхронно загружаемых элементов страницы.",
	settings_field_domProbeMaxAttempts_label: "Максимум проверок DOM",
	settings_field_domProbeMaxAttempts_desc: "Максимальное число проверок, включая первую.",
	settings_field_localTagRenderDebounceMs_label: "Задержка обновления UI локальных тегов",
	settings_field_localTagRenderDebounceMs_desc: "Ожидание стабилизации DOM перед обновлением элементов локальных тегов.",
	settings_field_localTagPersistDelayMs_label: "Задержка сохранения локальных тегов",
	settings_field_localTagPersistDelayMs_desc: "Задержка перед пакетным сохранением правок тегов; изменение не теряет ожидающие записи.",
	settings_field_cacheCleanupIdleTimeoutMs_label: "Макс. ожидание фоновой очистки кэша",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "Максимальное время ожидания простоя браузера для очистки постоянного кэша.",
	settings_err_required: "Введите значение.",
	settings_err_number: "Введите корректное конечное число.",
	settings_err_integer: "Введите целое число.",
	settings_err_positive: "Должно быть больше 0.",
	settings_err_nonNegative: "Не может быть меньше 0.",
	settings_err_min: "Не может быть меньше %1.",
	settings_err_max: "Не может быть больше %1.",
	settings_err_option: "Выберите допустимый вариант.",
	settings_err_progressExceedsStallTimeout: "Не должно превышать таймаут простоя загрузки."
};

// src/i18n/zh.ts
const zh = {
	install_title: "欢迎使用 Pixiv Previewer L v%1",
	upgrade_body: "<p>本脚本基于 %1 二次开发，旨在满足开发者自己的使用需求。如果您有想法或建议，欢迎前往原脚本的 %2 或在 %3 提出。</p><p>如需查看功能更新记录，请前往此脚本的 %4。</p>",
	upgrade_feedback: "Greasy Fork 反馈页面",
	upgrade_issue: "GitHub 议题",
	upgrade_versions: "版本历史页面",
	close: "关闭",
	setting_clearFollowingCache: "清除缓存",
	setting_clearFollowingCacheHelp: "本地缓存了作品详情、作品分页、动图帧与标签信息。清除后再次访问会重新请求接口。\n\n确定要清除吗？",
	setting_followingCacheCleared: "已清除缓存，请刷新页面。",
	setting_clearCacheFailed: "部分缓存清除失败，请稍后重试。",
	cache_usage: "缓存占用",
	cache_usageHelp: "作品详情 %1 个 · 作品分页 %2 个 · 动图帧 %3 个（%4）· 标签翻译 %5 个",
	label_sort: "排序作品",
	label_sorting: "正在排序作品",
	label_nextPage: "前往下一页",
	label_hideFav: "隐藏已收藏作品",
	sort_failed: "作品排序失败",
	sort_listMissing: "找不到可排序的作品列表。",
	sort_listAmbiguous: "找到 %1 个作品列表，无法确定要排序的列表。",
	sort_nextPageNotReady: "下一页的作品列表未能完成渲染。",
	sort_emptyWorksPage: "Pixiv 第 %1 页的作品接口返回了空列表，排序已中止。",
	sort_invalidWorksResponse: "作品接口返回的数据格式异常。",
	sort_reportIssue: "前往 GitHub Issue 页反馈",
	sort_rateLimited: "Pixiv 请求限流（HTTP 429）",
	sort_rateLimitHelp: "部分排序请求被限流。你可以等待重试，或中断本次排序。",
	sort_rateLimitRetry: "正在进行第 %1 次重试。",
	sort_abort: "中断排序",
	sort_bookmark: "收藏作品",
	sort_removeBookmark: "取消收藏",
	sort_bookmarkFailed: "修改收藏失败",
	sort_bookmarkSignIn: "请登录 Pixiv 后再收藏作品。",
	sort_bookmarkUnconfirmed: "Pixiv 未返回收藏编号。",
	sort_partialTitle: "部分作品的收藏数不可用",
	sort_partialBody: "有 %1 个作品未获取到收藏数，已被最低收藏数筛选排除。",
	sort_getUserWorks: "正在获取当前用户的作品…",
	sort_getWorks: "正在获取第 %1 页作品…",
	sort_retryWorks: "正在重新获取第 %1 页作品（第 %2 次重试）…",
	sort_getDetails: "正在获取作品详情（%1/%2）…",
	sort_filtering: "正在过滤作品…",
	sort_sorting: "正在对筛选结果排序…",
	preview_original: "原图",
	preview_tags: "标签",
	preview_ugoira: "动图",
	preview_downloadUgoira: "动图",
	preview_previous: "上一张",
	preview_next: "下一张",
	preview_loading: "正在加载…",
	preview_failed: "加载失败",
	preview_favorite: "收藏",
	artwork_aiGenerated: "AI 生成",
	artwork_aiAssisted: "AI 辅助",
	download_title: "下载记录",
	download_close: "关闭下载记录",
	download_clearCompleted: "清空已完成记录",
	download_clearCompletedHelp: "清空已完成的下载记录",
	download_retryFailed: "重试所有失败记录",
	download_moreActions: "更多操作",
	download_ignoreRetryable: "忽略所有待重试记录",
	download_ignoreRetryableHelp: "移除所有失败和中断的下载记录",
	download_list: "图片下载列表",
	download_empty: "暂无下载记录，点击预览中的“原图”开始下载。",
	download_summary: "%1 项下载中 · %2 项已完成 · %3 项待重试",
	download_progress: "%1 的下载进度",
	download_abort: "中止下载 %1",
	download_retry: "重试下载 %1",
	download_remove: "删除记录 %1",
	download_downloading: "下载中",
	download_downloadingHere: "下载中 %1",
	download_downloadingElsewhere: "其他标签页下载中 %1",
	download_completed: "已下载",
	download_retryable: "待重试",
	download_cancel: "取消",
	download_retryBtn: "重试",
	download_removeBtn: "移除",
	download_retryAll: "全部重试",
	download_interrupted: "下载已中断，点击重试重新下载",
	download_failed: "下载失败：%1",
	download_errorNetwork: "网络错误",
	download_errorTimeout: "下载超时",
	download_errorCanceled: "下载已取消",
	tag_details: "标签详情",
	tag_openPreview: "在新标签页打开预览作品",
	tag_adding: "正在添加…",
	tag_addFailed: "添加失败，点击重试",
	tag_add: "添加到本地标签",
	tag_total: "插画漫画作品总数：%1 件",
	tag_totalAdded: "插画漫画作品总数：%1 件（新增 %2 件）",
	tag_totalRemoved: "插画漫画作品总数：%1 件（减少 %2 件）",
	tag_loadingDetails: "正在加载标签详情…",
	tag_noDescription: "暂无标签简介",
	tag_thumbnail: "%1 的缩略图",
	tag_loadFailed: "标签详情加载失败，请稍后重新悬浮重试。",
	tag_manage: "本地标签管理",
	tag_autoSort: "自动排序（访问次数越多越靠前）",
	tag_empty: "暂无本地标签。悬浮任意标签，点击“添加到本地标签”。",
	tag_visits: "访问 %1 次",
	tag_dragSort: "拖拽排序",
	tag_reorder: "调整 %1 的位置",
	tag_labelPlaceholder: "填写便于记忆的备注名",
	tag_label: "%1 的显示名称",
	tag_saveLabel: "保存备注名",
	tag_moveUp: "上移",
	tag_moveDown: "下移",
	tag_moveUpNamed: "上移 %1",
	tag_moveDownNamed: "下移 %1",
	tag_remove: "删除 %1",
	settings_title: "设置",
	settings_save: "保存",
	settings_restoreDefault: "恢复默认",
	settings_revertToPrevious: "恢复到修改前",
	settings_restoreField: "恢复 %1 的默认值",
	settings_revertField: "撤销对 %1 的修改",
	settings_restoreAll: "全部恢复默认",
	settings_confirmDiscard: "存在未保存的修改，关闭将放弃这些修改，确定要关闭吗？",
	settings_saveSuccess: "设置已保存并生效。",
	settings_saveFailed: "保存失败：%1",
	settings_saveStorageError: "写入本地存储失败，配置未更改。",
	settings_validationFailed: "存在无效配置，请修正 %1（%2）",
	settings_group_general: "通用配置",
	settings_group_preview: "作品预览",
	settings_group_sort: "作品排序",
	settings_group_localTags: "本地标签",
	settings_advancedToggle: "高级设置",
	settings_group_cache: "缓存",
	settings_group_download: "下载管理",
	settings_group_network: "网络",
	settings_group_scheduling: "内部调度",
	settings_unit_ms: "毫秒",
	settings_unit_s: "秒",
	settings_unit_hour: "小时",
	settings_unit_day: "天",
	settings_unit_pages: "页",
	settings_unit_bookmarks: "收藏",
	settings_unit_images: "张",
	settings_unit_entries: "条",
	settings_unit_works: "个作品",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "字节",
	settings_unit_times: "次",
	settings_field_language_label: "界面语言",
	settings_field_language_desc: "脚本界面的显示语言；默认跟随页面语言，不支持的语言回退为英文",
	settings_option_languageAuto: "跟随页面语言",
	settings_field_enablePreview_label: "启用作品预览",
	settings_field_enablePreview_desc: "关闭后停止弹出作品与动图预览",
	settings_field_enableAnimePreview_label: "预览动图",
	settings_field_enableAnimePreview_desc: "受“启用作品预览”总开关约束",
	settings_field_ugoiraDownloadFormat_label: "动图下载格式",
	settings_field_ugoiraDownloadFormat_desc: "GIF 兼容性最好；APNG 对 PNG 动图无损且转换更快",
	settings_option_ugoiraFormatGif: "GIF",
	settings_option_ugoiraFormatApng: "APNG",
	settings_field_showFavoriteCount_label: "显示收藏数",
	settings_field_showFavoriteCount_desc: "在预览窗口左上角显示作品收藏数及收藏状态",
	settings_field_autoFavoriteOnDownload_label: "下载原图时自动收藏",
	settings_field_autoFavoriteOnDownload_desc: "点击预览窗口下载原图或动图时，若作品尚未收藏则自动收藏",
	settings_field_previewDelay_label: "悬停延迟",
	settings_field_previewDelay_desc: "鼠标悬停在图片上到显示预览窗口的等待时长",
	settings_field_linkBlank_label: "在新标签页打开作品",
	settings_field_linkBlank_desc: "仅作用于作品链接，不影响作者与标签链接",
	settings_field_previewHoldMs_label: "单手预览长按时间",
	settings_field_previewHoldMs_desc: "鼠标长按进入单手预览模式的时长",
	settings_field_previewLoadingOverlayDelayMs_label: "翻页加载进度条延迟",
	settings_field_previewLoadingOverlayDelayMs_desc: "翻页而图片未就绪时，显示顶部进度条前的等待时长",
	settings_field_previewDownloadNoticeMs_label: "下载成功提示保留时间",
	settings_field_previewDownloadNoticeMs_desc: "下载原图成功后，恢复按钮文字的等待时长",
	settings_field_pageCount_label: "每次排序页数",
	settings_field_pageCount_desc: "建议设置较少的页码数，避免触发请求风控",
	settings_field_favFilter_label: "最低收藏数",
	settings_field_favFilter_desc: "排序后根据收藏数过滤展示的作品",
	settings_field_orderType_label: "排序依据",
	settings_field_orderType_desc: "排序后展示作品的顺序",
	settings_option_orderByBookmark: "按收藏数",
	settings_option_orderByDate: "按发布时间",
	settings_field_aiFilter_label: "排序过滤 AI 生成",
	settings_field_aiFilter_desc: "排序后是否过滤 AI 生成的作品",
	settings_field_aiAssistedFilter_label: "排序过滤 AI 辅助",
	settings_field_aiAssistedFilter_desc: "排序后是否过滤 AI 辅助的作品",
	settings_field_hideFavorite_label: "排序过滤已收藏",
	settings_field_hideFavorite_desc: "排序后是否过滤已收藏的作品",
	settings_field_hideByTag_label: "启用排序标签过滤",
	settings_field_hideByTag_desc: "排序后是否过滤指定标签的作品",
	settings_field_hideByTagList_label: "排序排除标签列表",
	settings_field_hideByTagList_placeholder: "排序后自定义过滤的作品标签，多个标签用英文逗号 , 分隔",
	settings_field_hideByTagList_desc: "仅在“启用排序标签过滤”时有效，忽略首尾空白且不区分大小写",
	settings_field_enableLocalTags_label: "启用本地标签管理",
	settings_field_enableLocalTags_desc: "停用会移除界面并停止统计，但保留已有本地标签数据",
	settings_field_localTagPopoverShowDelayMs_label: "浮层显示延迟",
	settings_field_localTagPopoverShowDelayMs_desc: "悬浮或聚焦标签后弹出详情浮层的延迟",
	settings_field_localTagPopoverHideDelayMs_label: "浮层关闭延迟",
	settings_field_localTagPopoverHideDelayMs_desc: "离开标签或浮层后延迟关闭的时间",
	settings_field_previewPreloadCount_label: "预览预加载窗口",
	settings_field_previewPreloadCount_desc: "包含当前页在内的预加载张数；解码缓存上限按其两倍自动计算",
	settings_field_previewCacheMaxEntries_label: "预览内部缓存容量",
	settings_field_previewCacheMaxEntries_desc: "预览分页地址与动图元数据内存 LRU 缓存各自的容量上限",
	settings_field_previewDetailsMaxStaleMs_label: "预览详情额外陈旧容忍",
	settings_field_previewDetailsMaxStaleMs_desc: "叠加在“作品详情可变信息有效期”之上使用",
	settings_field_illustrationMutableCacheTtlMs_label: "作品详情可变信息有效期",
	settings_field_illustrationMutableCacheTtlMs_desc: "控制收藏数、收藏状态等可变信息的新鲜度",
	settings_field_illustrationStaticCacheTtlMs_label: "作品详情静态信息有效期",
	settings_field_illustrationStaticCacheTtlMs_desc: "控制标题、标签、页数等静态信息的持久化有效期",
	settings_field_illustrationCacheMaxEntries_label: "作品详情缓存容量",
	settings_field_illustrationCacheMaxEntries_desc: "IndexedDB 作品详情表最大条数",
	settings_field_newIllustrationNoCacheMs_label: "新作品免缓存窗口",
	settings_field_newIllustrationNoCacheMs_desc: "发布未满该时长的作品不写入 IndexedDB，仅在当前会话的 Session Storage 中复用",
	settings_field_illustPagesCacheTtlMs_label: "作品分页缓存有效期",
	settings_field_illustPagesCacheTtlMs_desc: "IndexedDB 作品分页链接缓存有效期",
	settings_field_illustPagesCacheMaxEntries_label: "作品分页缓存容量",
	settings_field_illustPagesCacheMaxEntries_desc: "IndexedDB 作品分页表最大条数",
	settings_field_userIllustrationsCacheTtlMs_label: "用户作品列表有效期",
	settings_field_userIllustrationsCacheTtlMs_desc: "Session Storage 用户作品列表缓存有效期",
	settings_field_ugoiraCacheTtlMs_label: "动图帧缓存有效期",
	settings_field_ugoiraCacheTtlMs_desc: "IndexedDB 动图帧缓存有效期",
	settings_field_ugoiraCacheMaxEntries_label: "动图帧缓存作品数上限",
	settings_field_ugoiraCacheMaxEntries_desc: "IndexedDB 动图帧表最多保留的作品数",
	settings_field_ugoiraCacheMaxBytes_label: "动图帧缓存空间上限",
	settings_field_ugoiraCacheMaxBytes_desc: "IndexedDB 动图帧总占用上限（换算为字节需为正整数）",
	settings_field_localTagMetadataCacheTtlMs_label: "本地标签详情有效期",
	settings_field_localTagMetadataCacheTtlMs_desc: "本地标签摘要与缩略图缓存有效期",
	settings_field_tagTranslationCacheTtlMs_label: "标签翻译缓存有效期",
	settings_field_tagTranslationCacheTtlMs_desc: "标签中文翻译缓存有效期",
	settings_field_tagTranslationCacheMaxEntries_label: "标签翻译缓存容量",
	settings_field_tagTranslationCacheMaxEntries_desc: "至少 2 条；超限时按容量一半向下取整淘汰最旧条目",
	settings_field_completedDownloadsMaxEntries_label: "已完成下载记录上限",
	settings_field_completedDownloadsMaxEntries_desc: "后续记录写入或更新时淘汰超出上限的旧已完成记录",
	settings_field_retryableDownloadsMaxEntries_label: "可重试下载记录上限",
	settings_field_retryableDownloadsMaxEntries_desc: "后续记录写入或更新时淘汰超出上限的旧失败/中断记录",
	settings_field_downloadProgressPersistMs_label: "进度持久化间隔",
	settings_field_downloadProgressPersistMs_desc: "下载进度写入共享存储的最小间隔（不能大于进度停滞超时）",
	settings_field_downloadStallTimeoutMs_label: "进度停滞超时",
	settings_field_downloadStallTimeoutMs_desc: "连续超过该时长无新字节进度时自动中止下载并标记为可重试",
	settings_field_requestRetryIntervalMs_label: "请求重试间隔",
	settings_field_requestRetryIntervalMs_desc: "每次重试等待时间（最短 1 秒）",
	settings_field_requestMaxAttempts_label: "最大尝试次数",
	settings_field_requestMaxAttempts_desc: "包含首次请求；留空或填“不限”表示持续重试",
	settings_field_requestMaxAttempts_placeholder: "留空表示不限",
	settings_unlimited: "不限",
	settings_field_tagRequestTimeoutMs_label: "标签请求超时",
	settings_field_tagRequestTimeoutMs_desc: "标签详情与翻译接口单次请求的超时时间",
	settings_field_ugoiraChunkBytes_label: "动图下载分块大小",
	settings_field_ugoiraChunkBytes_desc: "未命中帧缓存时分段下载动图压缩包的分块大小（至少 65536 字节）",
	settings_field_ugoiraTrailerBytes_label: "动图尾部探测大小",
	settings_field_ugoiraTrailerBytes_desc: "读取动图 ZIP 中央目录的尾部探测长度（至少 22 字节）",
	settings_field_databaseOpenTimeoutMs_label: "数据库打开超时",
	settings_field_databaseOpenTimeoutMs_desc: "等待 IndexedDB 连接打开的最大时长",
	settings_field_domProbeIntervalMs_label: "通用 DOM 探测间隔",
	settings_field_domProbeIntervalMs_desc: "等待页面异步节点渲染的探测间隔",
	settings_field_domProbeMaxAttempts_label: "通用 DOM 探测次数",
	settings_field_domProbeMaxAttempts_desc: "包含首次探测在内的最大尝试次数",
	settings_field_localTagRenderDebounceMs_label: "标签界面更新防抖",
	settings_field_localTagRenderDebounceMs_desc: "DOM 变动后刷新本地标签入口的防抖延迟",
	settings_field_localTagPersistDelayMs_label: "本地标签延迟保存",
	settings_field_localTagPersistDelayMs_desc: "合并标签编辑写入存储的延迟，调整时不丢失待保存数据",
	settings_field_cacheCleanupIdleTimeoutMs_label: "空闲缓存清理最长等待",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "浏览器空闲回调清理持久化缓存的最大等待时长",
	settings_err_required: "请输入数值，不能为空",
	settings_err_number: "请输入有效的有限数值",
	settings_err_integer: "必须为整数",
	settings_err_positive: "必须大于 0",
	settings_err_nonNegative: "不能小于 0",
	settings_err_min: "不能小于 %1",
	settings_err_max: "不能大于 %1",
	settings_err_option: "请选择有效的选项",
	settings_err_progressExceedsStallTimeout: "不能大于进度停滞超时"
};

// src/i18n/zh-tw.ts
var zh_tw_default = {
	install_title: "歡迎使用 Pixiv Previewer L v%1",
	upgrade_body: "<p>本腳本基於 %1 二次開發，旨在滿足開發者自己的使用需求。如果您有想法或建議，歡迎前往原腳本的 %2 或在 %3 提出。</p><p>如需查看功能更新紀錄，請前往此腳本的 %4。</p>",
	upgrade_feedback: "Greasy Fork 意見回饋頁面",
	upgrade_issue: "GitHub 議題",
	upgrade_versions: "版本歷史頁面",
	close: "關閉",
	setting_clearFollowingCache: "清除快取",
	setting_clearFollowingCacheHelp: "本機快取了作品詳情、作品分頁、動圖影格與標籤資訊。清除後再次存取會重新請求介面。\n\n確定要清除嗎？",
	setting_followingCacheCleared: "已清除快取，請重新整理頁面。",
	setting_clearCacheFailed: "部分快取清除失敗，請稍後再試。",
	cache_usage: "快取佔用",
	cache_usageHelp: "作品詳情 %1 筆 · 作品分頁 %2 筆 · 動圖影格 %3 筆（%4）· 標籤翻譯 %5 筆",
	label_sort: "排序作品",
	label_sorting: "正在排序作品",
	label_nextPage: "前往下一頁",
	label_hideFav: "隱藏已收藏作品",
	sort_failed: "作品排序失敗",
	sort_listMissing: "找不到可排序的作品清單。",
	sort_listAmbiguous: "找到 %1 個作品清單，無法確定要排序的清單。",
	sort_nextPageNotReady: "下一頁的作品清單未能完成顯示。",
	sort_emptyWorksPage: "Pixiv 第 %1 頁的作品介面傳回空清單，排序已中止。",
	sort_invalidWorksResponse: "作品介面傳回的資料格式異常。",
	sort_reportIssue: "前往 GitHub Issue 頁回報問題",
	sort_rateLimited: "Pixiv 請求頻率受限（HTTP 429）",
	sort_rateLimitHelp: "部分排序請求受到頻率限制。你可以等待重試，或中斷這次排序。",
	sort_rateLimitRetry: "正在進行第 %1 次重試。",
	sort_abort: "中斷排序",
	sort_bookmark: "收藏作品",
	sort_removeBookmark: "取消收藏",
	sort_bookmarkFailed: "變更收藏失敗",
	sort_bookmarkSignIn: "請登入 Pixiv 後再收藏作品。",
	sort_bookmarkUnconfirmed: "Pixiv 未傳回收藏編號。",
	sort_partialTitle: "部分作品的收藏數不可用",
	sort_partialBody: "有 %1 個作品未取得收藏數，已被最低收藏數篩選排除。",
	sort_getUserWorks: "正在取得目前使用者的作品…",
	sort_getWorks: "正在取得第 %1 頁作品…",
	sort_retryWorks: "正在重新取得第 %1 頁作品（第 %2 次重試）…",
	sort_getDetails: "正在取得作品詳情（%1/%2）…",
	sort_filtering: "正在過濾作品…",
	sort_sorting: "正在為篩選結果排序…",
	preview_original: "原圖",
	preview_tags: "標籤",
	preview_ugoira: "動圖",
	preview_downloadUgoira: "動圖",
	preview_previous: "上一張",
	preview_next: "下一張",
	preview_loading: "正在載入…",
	preview_failed: "載入失敗",
	preview_favorite: "收藏",
	artwork_aiGenerated: "AI 生成",
	artwork_aiAssisted: "AI 輔助",
	download_title: "下載紀錄",
	download_close: "關閉下載紀錄",
	download_clearCompleted: "清空已完成紀錄",
	download_clearCompletedHelp: "清空已完成的下載紀錄",
	download_retryFailed: "重試所有失敗紀錄",
	download_moreActions: "更多操作",
	download_ignoreRetryable: "忽略所有待重試紀錄",
	download_ignoreRetryableHelp: "移除所有失敗與中斷的下載紀錄",
	download_list: "圖片下載清單",
	download_empty: "尚無下載紀錄，點擊預覽中的「原圖」開始下載。",
	download_summary: "%1 項下載中 · %2 項已完成 · %3 項待重試",
	download_progress: "%1 的下載進度",
	download_abort: "中止下載 %1",
	download_retry: "重試下載 %1",
	download_remove: "刪除紀錄 %1",
	download_downloading: "下載中",
	download_downloadingHere: "下載中 %1",
	download_downloadingElsewhere: "其他分頁下載中 %1",
	download_completed: "已下載",
	download_retryable: "待重試",
	download_cancel: "取消",
	download_retryBtn: "重試",
	download_removeBtn: "移除",
	download_retryAll: "全部重試",
	download_interrupted: "下載已中斷，點擊重試重新下載",
	download_failed: "下載失敗：%1",
	download_errorNetwork: "網路錯誤",
	download_errorTimeout: "下載逾時",
	download_errorCanceled: "下載已取消",
	tag_details: "標籤詳情",
	tag_openPreview: "在新分頁開啟預覽作品",
	tag_adding: "正在新增…",
	tag_addFailed: "新增失敗，點擊重試",
	tag_add: "新增至本地標籤",
	tag_total: "插畫漫畫作品總數：%1 件",
	tag_totalAdded: "插畫漫畫作品總數：%1 件（新增 %2 件）",
	tag_totalRemoved: "插畫漫畫作品總數：%1 件（減少 %2 件）",
	tag_loadingDetails: "正在載入標籤詳情…",
	tag_noDescription: "尚無標籤簡介",
	tag_thumbnail: "%1 的縮圖",
	tag_loadFailed: "標籤詳情載入失敗，請稍後重新懸停重試。",
	tag_manage: "本地標籤管理",
	tag_autoSort: "自動排序（存取次數越多越靠前）",
	tag_empty: "尚無本地標籤。懸停任意標籤，點擊「新增至本地標籤」。",
	tag_visits: "存取 %1 次",
	tag_dragSort: "拖曳排序",
	tag_reorder: "調整 %1 的位置",
	tag_labelPlaceholder: "填寫便於記憶的備註名稱",
	tag_label: "%1 的顯示名稱",
	tag_saveLabel: "儲存備註名稱",
	tag_moveUp: "上移",
	tag_moveDown: "下移",
	tag_moveUpNamed: "上移 %1",
	tag_moveDownNamed: "下移 %1",
	tag_remove: "刪除 %1",
	settings_title: "設定",
	settings_save: "儲存",
	settings_restoreDefault: "還原預設值",
	settings_revertToPrevious: "還原至修改前",
	settings_restoreField: "還原 %1 的預設值",
	settings_revertField: "復原對 %1 的修改",
	settings_restoreAll: "全部還原預設值",
	settings_confirmDiscard: "存在未儲存的修改，關閉將放棄這些修改，確定要關閉嗎？",
	settings_saveSuccess: "設定已儲存並生效。",
	settings_saveFailed: "儲存失敗：%1",
	settings_saveStorageError: "寫入本機儲存空間失敗，設定未變更。",
	settings_validationFailed: "存在無效設定，請修正 %1（%2）",
	settings_group_general: "一般設定",
	settings_group_preview: "作品預覽",
	settings_group_sort: "作品排序",
	settings_group_localTags: "本地標籤",
	settings_advancedToggle: "進階設定",
	settings_group_cache: "快取",
	settings_group_download: "下載管理",
	settings_group_network: "網路",
	settings_group_scheduling: "內部排程",
	settings_unit_ms: "毫秒",
	settings_unit_s: "秒",
	settings_unit_hour: "小時",
	settings_unit_day: "天",
	settings_unit_pages: "頁",
	settings_unit_bookmarks: "收藏",
	settings_unit_images: "張",
	settings_unit_entries: "筆",
	settings_unit_works: "個作品",
	settings_unit_mib: "MiB",
	settings_unit_bytes: "位元組",
	settings_unit_times: "次",
	settings_field_language_label: "介面語言",
	settings_field_language_desc: "腳本介面的顯示語言；預設跟隨頁面語言，不支援的語言將回退為英文",
	settings_option_languageAuto: "跟隨頁面語言",
	settings_field_enablePreview_label: "啟用作品預覽",
	settings_field_enablePreview_desc: "關閉後停止彈出作品與動圖預覽",
	settings_field_enableAnimePreview_label: "預覽動圖",
	settings_field_enableAnimePreview_desc: "受「啟用作品預覽」總開關約束",
	settings_field_ugoiraDownloadFormat_label: "動圖下載格式",
	settings_field_ugoiraDownloadFormat_desc: "GIF 相容性最好；APNG 對 PNG 動圖無損且轉換更快",
	settings_option_ugoiraFormatGif: "GIF",
	settings_option_ugoiraFormatApng: "APNG",
	settings_field_showFavoriteCount_label: "顯示收藏數",
	settings_field_showFavoriteCount_desc: "在預覽視窗左上角顯示作品收藏數及收藏狀態",
	settings_field_autoFavoriteOnDownload_label: "下載原圖時自動收藏",
	settings_field_autoFavoriteOnDownload_desc: "點擊預覽視窗下載原圖或動圖時，若作品尚未收藏則自動收藏",
	settings_field_previewDelay_label: "懸停延遲",
	settings_field_previewDelay_desc: "滑鼠懸停在圖片上到顯示預覽視窗的等待時長",
	settings_field_linkBlank_label: "在新分頁開啟作品",
	settings_field_linkBlank_desc: "僅作用於作品連結，不影響作者與標籤連結",
	settings_field_previewHoldMs_label: "單手預覽長按時間",
	settings_field_previewHoldMs_desc: "滑鼠長按進入單手預覽模式的時長",
	settings_field_previewLoadingOverlayDelayMs_label: "翻頁載入進度條延遲",
	settings_field_previewLoadingOverlayDelayMs_desc: "翻頁而圖片尚未就緒時，顯示頂部進度條前的等待時長",
	settings_field_previewDownloadNoticeMs_label: "下載成功提示保留時間",
	settings_field_previewDownloadNoticeMs_desc: "下載原圖成功後，恢復按鈕文字的等待時長",
	settings_field_pageCount_label: "每次排序頁數",
	settings_field_pageCount_desc: "建議設定較少的頁碼數，避免觸發請求風控",
	settings_field_favFilter_label: "最低收藏數",
	settings_field_favFilter_desc: "排序後依收藏數過濾顯示的作品",
	settings_field_orderType_label: "排序依據",
	settings_field_orderType_desc: "排序後顯示作品的順序",
	settings_option_orderByBookmark: "依收藏數",
	settings_option_orderByDate: "依發佈時間",
	settings_field_aiFilter_label: "排序過濾 AI 生成",
	settings_field_aiFilter_desc: "排序後是否過濾 AI 生成的作品",
	settings_field_aiAssistedFilter_label: "排序過濾 AI 輔助",
	settings_field_aiAssistedFilter_desc: "排序後是否過濾 AI 輔助的作品",
	settings_field_hideFavorite_label: "排序過濾已收藏",
	settings_field_hideFavorite_desc: "排序後是否過濾已收藏的作品",
	settings_field_hideByTag_label: "啟用排序標籤過濾",
	settings_field_hideByTag_desc: "排序後是否過濾指定標籤的作品",
	settings_field_hideByTagList_label: "排序排除標籤清單",
	settings_field_hideByTagList_placeholder: "排序後自訂過濾的作品標籤，多個標籤以半形逗號 , 分隔",
	settings_field_hideByTagList_desc: "僅在「啟用排序標籤過濾」時有效，忽略前後空白且不區分大小寫",
	settings_field_enableLocalTags_label: "啟用本地標籤管理",
	settings_field_enableLocalTags_desc: "停用會移除介面並停止統計，但保留已有本地標籤資料",
	settings_field_localTagPopoverShowDelayMs_label: "浮層顯示延遲",
	settings_field_localTagPopoverShowDelayMs_desc: "懸停或聚焦標籤後彈出詳情浮層的延遲",
	settings_field_localTagPopoverHideDelayMs_label: "浮層關閉延遲",
	settings_field_localTagPopoverHideDelayMs_desc: "離開標籤或浮層後延遲關閉的時間",
	settings_field_previewPreloadCount_label: "預覽預載視窗",
	settings_field_previewPreloadCount_desc: "包含目前頁面在內的預載張數；解碼快取上限依其兩倍自動計算",
	settings_field_previewCacheMaxEntries_label: "預覽內部快取容量",
	settings_field_previewCacheMaxEntries_desc: "預覽分頁網址與動圖中繼資料記憶體 LRU 快取各自的容量上限",
	settings_field_previewDetailsMaxStaleMs_label: "預覽詳情額外陳舊容忍",
	settings_field_previewDetailsMaxStaleMs_desc: "疊加在「作品詳情可變資訊有效期限」之上使用",
	settings_field_illustrationMutableCacheTtlMs_label: "作品詳情可變資訊有效期限",
	settings_field_illustrationMutableCacheTtlMs_desc: "控制收藏數、收藏狀態等可變資訊的新鮮度",
	settings_field_illustrationStaticCacheTtlMs_label: "作品詳情靜態資訊有效期限",
	settings_field_illustrationStaticCacheTtlMs_desc: "控制標題、標籤、頁數等靜態資訊的持久化有效期限",
	settings_field_illustrationCacheMaxEntries_label: "作品詳情快取容量",
	settings_field_illustrationCacheMaxEntries_desc: "IndexedDB 作品詳情表最大筆數",
	settings_field_newIllustrationNoCacheMs_label: "新作品免快取視窗",
	settings_field_newIllustrationNoCacheMs_desc: "發佈未滿該時長的作品不寫入詳情快取",
	settings_field_illustPagesCacheTtlMs_label: "作品分頁快取有效期限",
	settings_field_illustPagesCacheTtlMs_desc: "IndexedDB 作品分頁連結快取有效期限",
	settings_field_illustPagesCacheMaxEntries_label: "作品分頁快取容量",
	settings_field_illustPagesCacheMaxEntries_desc: "IndexedDB 作品分頁表最大筆數",
	settings_field_userIllustrationsCacheTtlMs_label: "使用者作品清單有效期限",
	settings_field_userIllustrationsCacheTtlMs_desc: "Session Storage 使用者作品清單快取有效期限",
	settings_field_ugoiraCacheTtlMs_label: "動圖影格快取有效期限",
	settings_field_ugoiraCacheTtlMs_desc: "IndexedDB 動圖影格快取有效期限",
	settings_field_ugoiraCacheMaxEntries_label: "動圖影格快取作品數上限",
	settings_field_ugoiraCacheMaxEntries_desc: "IndexedDB 動圖影格表最多保留的作品數",
	settings_field_ugoiraCacheMaxBytes_label: "動圖影格快取空間上限",
	settings_field_ugoiraCacheMaxBytes_desc: "IndexedDB 動圖影格總佔用上限（換算為位元組須為正整數）",
	settings_field_localTagMetadataCacheTtlMs_label: "本地標籤詳情有效期限",
	settings_field_localTagMetadataCacheTtlMs_desc: "本地標籤摘要與縮圖快取有效期限",
	settings_field_tagTranslationCacheTtlMs_label: "標籤翻譯快取有效期限",
	settings_field_tagTranslationCacheTtlMs_desc: "標籤中文翻譯快取有效期限",
	settings_field_tagTranslationCacheMaxEntries_label: "標籤翻譯快取容量",
	settings_field_tagTranslationCacheMaxEntries_desc: "至少 2 筆；超限時依容量一半無條件捨去淘汰最舊項目",
	settings_field_completedDownloadsMaxEntries_label: "已完成下載紀錄上限",
	settings_field_completedDownloadsMaxEntries_desc: "後續紀錄寫入或更新時淘汰超出上限的舊已完成紀錄",
	settings_field_retryableDownloadsMaxEntries_label: "可重試下載紀錄上限",
	settings_field_retryableDownloadsMaxEntries_desc: "後續紀錄寫入或更新時淘汰超出上限的舊失敗／中斷紀錄",
	settings_field_downloadProgressPersistMs_label: "進度持久化間隔",
	settings_field_downloadProgressPersistMs_desc: "下載進度寫入共享儲存空間的最小間隔（不能大於進度停滯逾時）",
	settings_field_downloadStallTimeoutMs_label: "進度停滯逾時",
	settings_field_downloadStallTimeoutMs_desc: "連續超過該時長無新位元組進度時自動中止下載並標記為可重試",
	settings_field_requestRetryIntervalMs_label: "請求重試間隔",
	settings_field_requestRetryIntervalMs_desc: "每次重試等待時間（最短 1 秒）",
	settings_field_requestMaxAttempts_label: "最大嘗試次數",
	settings_field_requestMaxAttempts_desc: "包含首次請求；留空或輸入「不限」表示持續重試",
	settings_field_requestMaxAttempts_placeholder: "留空表示不限",
	settings_unlimited: "不限",
	settings_field_tagRequestTimeoutMs_label: "標籤請求逾時",
	settings_field_tagRequestTimeoutMs_desc: "標籤詳情與翻譯介面單次請求的逾時時間",
	settings_field_ugoiraChunkBytes_label: "動圖下載分塊大小",
	settings_field_ugoiraChunkBytes_desc: "未命中影格快取時分段下載動圖壓縮檔的分塊大小（至少 65,536 位元組）",
	settings_field_ugoiraTrailerBytes_label: "動圖尾部探測大小",
	settings_field_ugoiraTrailerBytes_desc: "讀取動圖 ZIP 中央目錄的尾部探測長度（至少 22 位元組）",
	settings_field_databaseOpenTimeoutMs_label: "資料庫開啟逾時",
	settings_field_databaseOpenTimeoutMs_desc: "等待 IndexedDB 連線開啟的最大時長",
	settings_field_domProbeIntervalMs_label: "一般 DOM 探測間隔",
	settings_field_domProbeIntervalMs_desc: "等待頁面非同步節點渲染的探測間隔",
	settings_field_domProbeMaxAttempts_label: "一般 DOM 探測次數",
	settings_field_domProbeMaxAttempts_desc: "包含首次探測在內的最大嘗試次數",
	settings_field_localTagRenderDebounceMs_label: "標籤介面更新防抖動",
	settings_field_localTagRenderDebounceMs_desc: "DOM 變動後重新整理本地標籤入口的防抖動延遲",
	settings_field_localTagPersistDelayMs_label: "本地標籤延遲儲存",
	settings_field_localTagPersistDelayMs_desc: "合併標籤編輯寫入儲存空間的延遲，調整時不遺失待儲存資料",
	settings_field_cacheCleanupIdleTimeoutMs_label: "閒置快取清理最長等待",
	settings_field_cacheCleanupIdleTimeoutMs_desc: "瀏覽器閒置回呼清理持久化快取的最大等待時長",
	settings_err_required: "請輸入數值，不能為空",
	settings_err_number: "請輸入有效的有限數值",
	settings_err_integer: "必須為整數",
	settings_err_positive: "必須大於 0",
	settings_err_nonNegative: "不能小於 0",
	settings_err_min: "不能小於 %1",
	settings_err_max: "不能大於 %1",
	settings_err_option: "請選擇有效的選項",
	settings_err_progressExceedsStallTimeout: "不能大於進度停滯逾時"
};

// src/adapters/i18n.ts
function buildCatalog(m) {
	return {
		...m,
		settings: m.settings_title,
		general: m.settings_group_general,
		preview: m.settings_group_preview,
		advanced: m.settings_advancedToggle,
		language: m.settings_field_language_label,
		auto: m.settings_option_languageAuto,
		enablePreview: m.settings_field_enablePreview_label,
		hoverDelay: m.settings_field_previewDelay_label,
		holdDelay: m.settings_field_previewHoldMs_label,
		overlayDelay: m.settings_field_previewLoadingOverlayDelayMs_label,
		downloadNoticeMs: m.settings_field_previewDownloadNoticeMs_label,
		favorite: m.preview_favorite,
		tags: m.preview_tags,
		showFavoriteCount: m.settings_field_showFavoriteCount_label,
		autoFavoriteOnDownload: m.settings_field_autoFavoriteOnDownload_label,
		hideFavorited: m.label_hideFav,
		downloads: m.download_title,
		download: m.preview_original,
		downloaded: m.download_completed,
		previous: m.preview_previous,
		next: m.preview_next,
		close: m.close,
		save: m.settings_save,
		saved: m.settings_saveSuccess,
		restore: m.settings_restoreDefault,
		restoreAll: m.settings_restoreAll,
		undo: m.settings_revertToPrevious,
		unlimited: m.settings_unlimited,
		invalid: m.settings_err_option,
		errRequired: m.settings_err_required,
		errNumber: m.settings_err_number,
		errInteger: m.settings_err_integer,
		errPositive: m.settings_err_positive,
		errNonNegative: m.settings_err_nonNegative,
		errMin: m.settings_err_min,
		errMax: m.settings_err_max,
		errOption: m.settings_err_option,
		saveFailed: m.settings_saveStorageError,
		loading: m.preview_loading,
		downloading: m.download_downloading,
		downloadingHere: m.download_downloadingHere,
		downloadingElsewhere: m.download_downloadingElsewhere,
		failed: m.preview_failed,
		interrupted: m.download_interrupted,
		cancelled: m.download_errorCanceled,
		timeout: m.download_errorTimeout,
		completed: m.download_completed,
		retryable: m.download_retryable,
		cancel: m.download_cancel,
		retry: m.download_retryBtn,
		remove: m.download_removeBtn,
		clearCompleted: m.download_clearCompleted,
		retryAll: m.download_retryAll,
		clearRetryable: m.download_ignoreRetryable,
		noDownloads: m.download_empty,
		restoreField: m.settings_restoreField,
		undoField: m.settings_revertField,
		confirmDiscard: m.settings_confirmDiscard,
		validationFailed: m.settings_validationFailed,
		closeDownloads: m.download_close,
		clearCompletedHelp: m.download_clearCompletedHelp,
		retryFailed: m.download_retryFailed,
		moreActions: m.download_moreActions,
		clearRetryableHelp: m.download_ignoreRetryableHelp,
		downloadList: m.download_list,
		downloadSummary: m.download_summary,
		downloadProgress: m.download_progress,
		abortDownload: m.download_abort,
		retryDownload: m.download_retry,
		removeDownload: m.download_remove,
		downloadFailed: m.download_failed,
		downloadNetworkError: m.download_errorNetwork
	};
}
const overrides = {
	de: buildCatalog(de_default),
	en: buildCatalog(en_default),
	fr: buildCatalog(fr_default),
	ja: buildCatalog(ja_default),
	ko: buildCatalog(ko_default),
	ru: buildCatalog(ru_default),
	"zh-CN": buildCatalog(zh),
	"zh-TW": buildCatalog(zh_tw_default)
};
let overriddenPageLang;
const pixivI18n = createI18n("auto", overrides, () => overriddenPageLang ?? (typeof document !== "undefined" ? document.documentElement?.lang ?? "" : ""));

// ../../packages/core/src/infra/lru.ts
function createLru(capacity) {
	let limit = Math.max(0, Math.floor(capacity));
	const entries = /* @__PURE__ */ new Map();
	function evictOverflow() {
		while (entries.size > limit) {
			const oldest = entries.keys().next();
			if (oldest.done) break;
			entries.delete(oldest.value);
		}
	}
	return {
		get(key) {
			const value = entries.get(key);
			if (value !== void 0) {
				entries.delete(key);
				entries.set(key, value);
			}
			return value;
		},
		set(key, value) {
			if (limit <= 0) return;
			entries.delete(key);
			entries.set(key, value);
			evictOverflow();
		},
		setMaxSize(nextMaxSize) {
			limit = Math.max(0, Math.floor(nextMaxSize));
			evictOverflow();
		},
		size() {
			return entries.size;
		},
		maxSize() {
			return limit;
		}
	};
}

// ../../packages/core/src/preview/favorite-color.ts
/** 收藏数徽章默认四档阈值与五档背景色（含高于所有阈值时的颜色）。 */
const DEFAULT_FAVORITE_COLOR_CONFIG = Object.freeze({
	tiers: Object.freeze([
		Object.freeze({
			max: 1e3,
			color: "#475569"
		}),
		Object.freeze({
			max: 5e3,
			color: "#15803d"
		}),
		Object.freeze({
			max: 1e4,
			color: "#1d4ed8"
		}),
		Object.freeze({
			max: 5e4,
			color: "#dc2626"
		})
	]),
	overflowColor: "#9f1239"
});
function getFavoriteBadgeColor(count, config = DEFAULT_FAVORITE_COLOR_CONFIG) {
	for (const tier of config.tiers) if (count <= tier.max) return tier.color;
	return config.overflowColor;
}

// ../../packages/core/src/preview/layout.ts
const previewGap = 20;
const DEFAULT_LONG_IMAGE_ASPECT_RATIO = 3;
const MIN_LONG_IMAGE_ASPECT_RATIO = 2.5;
const FULLSCREEN_LONG_IMAGE_WIDTH_RATIOS = [
	{
		minWidth: 1024,
		ratio: .4
	},
	{
		minWidth: 768,
		ratio: .6
	},
	{
		minWidth: 640,
		ratio: .8
	}
];
function getFullscreenLongImageMaxWidth(vw) {
	const tier = FULLSCREEN_LONG_IMAGE_WIDTH_RATIOS.find(({ minWidth }) => vw >= minWidth);
	return tier ? Math.round(vw * tier.ratio) : vw;
}
function isLongImage(width, height, availableHeight, minAspectRatio = 3) {
	return width > 0 && height > 0 && availableHeight > 0 && Number.isFinite(minAspectRatio) && height / width >= minAspectRatio && height > availableHeight;
}
function readTargetImageSize(target) {
	const image = target.tagName === "IMG" ? target : typeof target.querySelector === "function" ? target.querySelector("img") : null;
	if (!image) return;
	const width = image.naturalWidth;
	const height = image.naturalHeight;
	return width > 0 && height > 0 ? {
		width,
		height
	} : void 0;
}
function selectPreviewSide(x, y, width, height, vw, vh, longImageAspectRatio) {
	const usableWidth = Math.max(0, vw);
	const usableHeight = Math.max(0, vh);
	const candidates = [
		{
			side: "left",
			width: Math.max(0, x - 20),
			height: usableHeight
		},
		{
			side: "right",
			width: Math.max(0, vw - x - 20),
			height: usableHeight
		},
		{
			side: "top",
			width: usableWidth,
			height: Math.max(0, y - 20)
		},
		{
			side: "bottom",
			width: usableWidth,
			height: Math.max(0, vh - y - 20)
		}
	];
	let best = {
		side: candidates[0].side,
		width: 0,
		height: 0,
		longImage: false
	};
	for (const candidate of candidates) {
		let fitWidth;
		let fitHeight;
		let longImage = false;
		if (longImageAspectRatio !== void 0 && isLongImage(width, height, candidate.height, longImageAspectRatio)) {
			fitWidth = Math.min(candidate.width, width);
			const scaledHeight = Math.round(height * fitWidth / width);
			if (scaledHeight > candidate.height) {
				fitHeight = candidate.height;
				longImage = fitWidth > 0 && fitHeight > 0;
			} else fitHeight = scaledHeight;
		} else {
			const scale = Math.min(candidate.width / width, candidate.height / height);
			fitWidth = Math.min(candidate.width, Math.round(width * scale));
			fitHeight = Math.min(candidate.height, Math.round(height * scale));
		}
		if (fitWidth * fitHeight > best.width * best.height) best = {
			side: candidate.side,
			width: fitWidth,
			height: fitHeight,
			longImage
		};
	}
	return best;
}
function calculatePreviewLayout(x, y, width, height, vw, vh, longImageAspectRatio = 3) {
	const best = selectPreviewSide(x, y, width, height, vw, vh, longImageAspectRatio);
	const horizontal = best.side === "left" || best.side === "right";
	const left = horizontal ? best.side === "right" ? x + 20 : x - 20 - best.width : Math.floor(x - best.width / 2);
	const top = horizontal ? Math.floor(y - best.height / 2) : best.side === "bottom" ? y + 20 : y - 20 - best.height;
	return {
		left: Math.max(0, Math.min(left, vw - best.width)),
		top: Math.max(0, Math.min(top, vh - best.height)),
		width: best.width,
		height: best.height,
		longImage: best.longImage
	};
}
function calculateFullscreenSize(width, height, vw, vh, longImageAspectRatio = 3) {
	if (width <= 0 || height <= 0 || vw <= 0 || vh <= 0) return;
	if (isLongImage(width, height, vh, longImageAspectRatio)) {
		const maxWidth = getFullscreenLongImageMaxWidth(vw);
		const displayWidth = Math.max(1, Math.min(width, maxWidth));
		const displayHeight = Math.max(1, Math.round(height * displayWidth / width));
		if (displayHeight > vh) return {
			width: displayWidth,
			height: displayHeight,
			longImage: true
		};
	}
	const scale = Math.min(vw / width, vh / height);
	return {
		width: Math.max(1, Math.round(width * scale)),
		height: Math.max(1, Math.round(height * scale)),
		longImage: false
	};
}
const previewLoadingSize = 52;
function calculateLoadingPosition(x, y, vw, vh, width = 1, height = 1) {
	const { side } = selectPreviewSide(x, y, Math.max(1, width), Math.max(1, height), vw, vh);
	const horizontal = side === "left" || side === "right";
	const left = horizontal ? side === "right" ? x + 20 : x - 20 - previewLoadingSize : x - previewLoadingSize / 2;
	const top = horizontal ? y - previewLoadingSize / 2 : side === "bottom" ? y + 20 : y - 20 - previewLoadingSize;
	return {
		left: Math.max(0, Math.min(left, Math.max(0, vw - previewLoadingSize))),
		top: Math.max(0, Math.min(top, Math.max(0, vh - previewLoadingSize)))
	};
}

// ../../packages/core/src/preview/long-image-scroll.ts
const LONG_IMAGE_EDGE_EPSILON = 1;
const LONG_IMAGE_GESTURE_GAP_MS = 150;
const LONG_IMAGE_REACCEL_RATIO = 2.5;
const LONG_IMAGE_REACCEL_MIN_DELTA = 20;
const LONG_IMAGE_DECAY_MAX_DELTA = 12;
function createLongImageEdgeTurn() {
	let blockReason = "none";
	let blockDirection = 0;
	let lastEventAt = 0;
	let peakAbsDelta = 0;
	let lastAbsDelta = 0;
	let sawDecay = false;
	function clearBlock() {
		blockReason = "none";
		blockDirection = 0;
		lastEventAt = 0;
		peakAbsDelta = 0;
		lastAbsDelta = 0;
		sawDecay = false;
	}
	function startBlock(reason, dir, absDelta, now) {
		blockReason = reason;
		blockDirection = dir;
		lastEventAt = now;
		peakAbsDelta = absDelta;
		lastAbsDelta = absDelta;
		sawDecay = false;
	}
	function isNewGesture(absDelta, now) {
		if (now - lastEventAt >= 150) return true;
		return sawDecay && absDelta >= 20 && absDelta >= lastAbsDelta * 2.5;
	}
	function recordInertiaEvent(absDelta, now) {
		lastEventAt = now;
		peakAbsDelta = Math.max(peakAbsDelta, absDelta);
		if (absDelta <= 12 && absDelta <= peakAbsDelta * .4) sawDecay = true;
		lastAbsDelta = absDelta;
	}
	return {
		consumeTurnInertia(deltaY, now) {
			if (blockReason !== "turn" || deltaY === 0) return false;
			const dir = deltaY > 0 ? 1 : -1;
			const absDelta = Math.abs(deltaY);
			if (dir !== blockDirection || isNewGesture(absDelta, now)) {
				clearBlock();
				return false;
			}
			recordInertiaEvent(absDelta, now);
			return true;
		},
		notifyEdgeReached(dir, now) {
			startBlock("edge", dir, 0, now);
		},
		reset(keepTurnInertia = false) {
			if (keepTurnInertia && blockReason === "turn") return;
			clearBlock();
		},
		stepWheel(input) {
			const { deltaY, scrollTop, maxScroll, canTurn, now } = input;
			if (deltaY === 0) return {
				scrollDelta: 0,
				turn: 0
			};
			const dir = deltaY > 0 ? 1 : -1;
			const absDelta = Math.abs(deltaY);
			const atTop = scrollTop <= 1;
			const atBottom = scrollTop >= maxScroll - 1;
			if (!(dir === -1 && atTop || dir === 1 && atBottom)) {
				const nextScrollTop = Math.max(0, Math.min(maxScroll, scrollTop + deltaY));
				if (dir === 1 && nextScrollTop >= maxScroll - 1 || dir === -1 && nextScrollTop <= 1) startBlock("edge", dir, absDelta, now);
				else clearBlock();
				return {
					scrollDelta: deltaY,
					turn: 0
				};
			}
			if (!canTurn) {
				clearBlock();
				return {
					scrollDelta: 0,
					turn: 0
				};
			}
			if (blockReason === "edge" && blockDirection === dir) {
				if (!isNewGesture(absDelta, now)) {
					recordInertiaEvent(absDelta, now);
					return {
						scrollDelta: 0,
						turn: 0
					};
				}
			}
			startBlock("turn", dir, absDelta, now);
			return {
				scrollDelta: 0,
				turn: dir
			};
		}
	};
}

// ../../packages/core/src/preview/styles.ts
const previewStyle = `
  .hover-preview {
    position: fixed;
    z-index: 999999;
    box-sizing: content-box;
    border: 2px solid rgb(0, 150, 250);
    border-radius: 8px;
    background: rgba(31, 31, 31, 0.8);
    text-align: center;
    pointer-events: none;
    contain: layout style;
  }
  .hover-preview.interactive { pointer-events: auto; }
  .hover-preview.fullscreen {
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 0;
    background: #000;
    box-sizing: border-box;
    pointer-events: auto;
  }
  .preview-stage, .preview-custom { width: 100%; height: 100%; }
  .preview-stage[hidden], .preview-custom[hidden] { display: none; }
  .hover-preview.fullscreen .preview-stage,
  .hover-preview.fullscreen .preview-custom {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .hover-preview.fullscreen .preview-stage[hidden],
  .hover-preview.fullscreen .preview-custom[hidden] {
    display: none;
  }
  .preview-stage > img, .preview-custom > canvas, .preview-custom > video {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 8px;
  }
  .hover-preview.fullscreen .preview-stage > img,
  .hover-preview.fullscreen .preview-custom > canvas,
  .hover-preview.fullscreen .preview-custom > video {
    width: var(--fullscreen-w, auto);
    height: var(--fullscreen-h, auto);
    max-width: 100%;
    max-height: 100%;
    border-radius: 0;
  }
  .hover-preview[data-long-image="true"]:not(.fullscreen) {
    overflow: hidden;
  }
  .hover-preview[data-long-image="true"] .preview-stage {
    overflow: hidden;
  }
  .hover-preview[data-long-image="true"] .preview-stage > img {
    width: 100%;
    height: auto;
    border-radius: 0;
  }
  .hover-preview[data-long-image="true"]:not(.interactive):not(.fullscreen)::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 48px;
    pointer-events: none;
    background: linear-gradient(to bottom, transparent, rgba(0, 0, 0, 0.55));
    z-index: 1;
  }
  .hover-preview[data-long-image="true"].interactive .preview-stage {
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.45) transparent;
  }
  .hover-preview[data-long-image="true"].fullscreen .preview-stage {
    align-items: flex-start;
    justify-content: center;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .hover-preview[data-long-image="true"].fullscreen .preview-stage > img {
    width: var(--fullscreen-w, auto);
    height: auto;
    max-width: 100%;
    max-height: none;
    flex-shrink: 0;
  }
  .hover-preview.fullscreen .preview-loading[data-overlay="true"] {
    border-radius: 0;
  }
  .preview-spinner > svg {
    display: block;
    box-sizing: border-box;
    padding: 12px;
    animation: pp-spin 1s linear infinite;
    will-change: transform;
  }
  .preview-loading[data-overlay="true"] {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    pointer-events: none;
    background: rgba(31, 31, 31, 0.55);
  }
  .preview-progress {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    overflow: hidden;
    border-radius: 6px 6px 0 0;
    z-index: 3;
    pointer-events: none;
    background: rgba(0, 150, 250, 0.22);
  }
  .preview-progress::before {
    content: "";
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 40%;
    background: linear-gradient(90deg, rgb(0, 150, 250), #8fd8ff);
    animation: pp-progress 1.1s ease-in-out infinite;
    will-change: transform;
  }
  .preview-retry {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 6px;
    border: 0;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.6);
    color: rgb(245, 245, 245);
    cursor: pointer;
  }
  .preview-retry > svg { width: 100%; height: 100%; }
  .preview-retry:focus-visible { outline: 2px solid rgb(0, 150, 250); }
  .hover-preview.interactive .preview-retry { pointer-events: auto; }
  .preview-header {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    padding: 5px;
    display: flex;
    gap: 5px;
    align-items: center;
    z-index: 2;
  }
  .preview-meta {
    display: flex;
    gap: 5px;
    align-items: center;
    margin-right: auto;
  }
  .preview-badge {
    box-sizing: border-box;
    height: 24px;
    border-radius: 12px;
    color: rgb(245, 245, 245);
    background: rgba(0, 0, 0, 0.32);
    font-family: inherit;
    font-size: 12px;
    line-height: 1;
    font-weight: bold;
    padding: 0 8px;
    display: flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
  }
  button.preview-badge { border: 0; cursor: pointer; }
  button.preview-badge:disabled { cursor: default; opacity: .7; }
  .preview-badge[data-favorited] {
    position: relative;
    overflow: hidden;
  }
  .preview-badge[data-favorited="true"] > svg {
    filter: drop-shadow(0 0 3px rgba(255, 59, 92, 0.55));
  }
  .preview-favorite {
    transition: filter 150ms ease, transform 120ms ease;
  }
  .preview-favorite:hover { filter: brightness(1.15); }
  .preview-favorite:active:not(:disabled) { transform: scale(0.94); }
  .preview-favorite[aria-busy="true"] > svg {
    animation: pp-favorite-pending 700ms ease-in-out infinite;
  }
  .preview-badge[data-favorite-anim="like"]::after {
    content: "";
    position: absolute;
    inset: -2px auto -2px 0;
    width: 45%;
    pointer-events: none;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.55), transparent);
    animation: pp-favorite-sheen 480ms ease-out forwards;
  }
  .preview-badge[data-favorite-anim="like"] > svg {
    transform-origin: center;
    animation: pp-favorite-like 420ms cubic-bezier(0.22, 1.4, 0.36, 1);
  }
  .preview-badge[data-favorite-anim="unlike"] > svg {
    transform-origin: center;
    animation: pp-favorite-unlike 260ms ease-out;
  }
  .preview-badge[data-downloading="true"] {
    pointer-events: none;
    background-image: linear-gradient(to right, rgba(0, 150, 250, 0.28), rgba(0, 150, 250, 0.28));
    background-repeat: no-repeat;
  }
  .preview-press-ring {
    position: fixed;
    width: 32px;
    height: 32px;
    z-index: 1000000;
    pointer-events: none;
  }
  .preview-press-ring:not([hidden]) circle:last-child {
    animation: pp-one-handed-progress var(--hold-duration) linear forwards;
  }
  @keyframes pp-spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  @keyframes pp-progress {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(250%); }
  }
  @keyframes pp-one-handed-progress {
    to { stroke-dashoffset: 0; }
  }
  @keyframes pp-favorite-pending {
    0%, 100% { scale: 1; opacity: 1; }
    50% { scale: 0.86; opacity: 0.65; }
  }
  @keyframes pp-favorite-like {
    0% { scale: 0.72; filter: drop-shadow(0 0 0 rgba(255, 59, 92, 0)); }
    45% { scale: 1.32; filter: drop-shadow(0 0 6px rgba(255, 110, 140, 0.9)); }
    75% { scale: 0.94; filter: drop-shadow(0 0 4px rgba(255, 59, 92, 0.65)); }
    100% { scale: 1; filter: drop-shadow(0 0 3px rgba(255, 59, 92, 0.55)); }
  }
  @keyframes pp-favorite-sheen {
    0% { transform: translateX(-140%) skewX(-22deg); opacity: 0; }
    25% { opacity: 0.75; }
    100% { transform: translateX(260%) skewX(-22deg); opacity: 0; }
  }
  @keyframes pp-favorite-unlike {
    0% { scale: 1.08; opacity: 0.75; }
    45% { scale: 0.8; opacity: 0.9; }
    100% { scale: 1; opacity: 1; }
  }
  @media (prefers-reduced-motion: reduce) {
    .preview-favorite[aria-busy="true"] > svg,
    .preview-badge[data-favorite-anim] > svg,
    .preview-badge[data-favorite-anim]::after {
      animation: none;
    }
  }
`;

// ../../packages/core/src/preview/index.ts
function createPreviewSettings(overrides = {}) {
	return [
		{
			key: "enablePreview",
			kind: "boolean",
			defaultValue: true,
			group: "preview",
			...overrides.enablePreview
		},
		{
			key: "hoverDelay",
			kind: "number",
			defaultValue: 250,
			min: 0,
			max: 5e3,
			unit: "ms",
			group: "preview",
			...overrides.hoverDelay
		},
		{
			key: "holdDelay",
			kind: "number",
			defaultValue: 450,
			min: 100,
			max: 5e3,
			unit: "ms",
			group: "preview",
			...overrides.holdDelay
		},
		{
			key: "overlayDelay",
			kind: "number",
			defaultValue: 150,
			min: 0,
			max: 5e3,
			unit: "ms",
			group: "preview",
			...overrides.overlayDelay
		},
		{
			key: "downloadNoticeMs",
			kind: "number",
			defaultValue: 1500,
			min: 0,
			max: 1e4,
			unit: "ms",
			group: "preview",
			...overrides.downloadNoticeMs
		},
		{
			key: "showFavoriteCount",
			kind: "boolean",
			defaultValue: true,
			group: "preview",
			...overrides.showFavoriteCount
		},
		{
			key: "favoriteColorTiers",
			kind: "color-tiers",
			labelArgs: ["favorite"],
			description: "favoriteColorTiersDesc",
			defaultValue: DEFAULT_FAVORITE_COLOR_CONFIG,
			group: "preview",
			...overrides.favoriteColorTiers
		},
		{
			key: "autoFavoriteOnDownload",
			kind: "boolean",
			defaultValue: false,
			group: "preview",
			...overrides.autoFavoriteOnDownload
		},
		{
			key: "longImageAspectRatio",
			kind: "number",
			defaultValue: 3,
			min: MIN_LONG_IMAGE_ASPECT_RATIO,
			max: 10,
			section: "advanced",
			group: "preview",
			description: "longImageAspectRatioDesc",
			...overrides.longImageAspectRatio
		}
	];
}
const previewSettings = createPreviewSettings();
function getDecodedCacheCapacity(preloadCount) {
	return Math.max(1, Math.floor(preloadCount)) * 2;
}
/** 进度环最晚在按住这么久后出现，较长按时间时按一半时长提前显示。 */
const pressRevealLimit = 200;
const defaultFavoriteIcon = {
	active: favoriteActiveIcon,
	inactive: favoriteInactiveIcon
};
function createPreviewEngine(host, adapter, i18n, options) {
	addShadowStyle(host.root, previewStyle);
	const doc = host.root.ownerDocument;
	const win = doc.defaultView;
	const getPreloadCount = () => Math.max(1, Math.floor(options.preloadCount?.() ?? 2));
	const decoded = createLru(getDecodedCacheCapacity(getPreloadCount()));
	const visitedPages = createLru(300);
	const longImageScrollPositions = createLru(300);
	const edgeTurn = createLongImageEdgeTurn();
	const autoFavoriteInFlight = /* @__PURE__ */ new Map();
	const panel = doc.createElement("section");
	panel.className = "hover-preview";
	panel.hidden = true;
	function layer(className) {
		const div = doc.createElement("div");
		div.className = className;
		return div;
	}
	function button(icon, text) {
		const control = doc.createElement("button");
		control.type = "button";
		control.className = "preview-badge";
		control.innerHTML = icon;
		control.append(text);
		return control;
	}
	const stage = layer("preview-stage");
	const custom = layer("preview-custom");
	custom.hidden = true;
	const loading = layer("preview-loading");
	const spinner = layer("preview-spinner");
	spinner.setAttribute("role", "status");
	spinner.innerHTML = loadingIcon;
	const retry = doc.createElement("button");
	retry.type = "button";
	retry.className = "preview-retry";
	retry.innerHTML = retryIcon;
	retry.hidden = true;
	loading.append(spinner, retry);
	loading.hidden = true;
	const progress = layer("preview-progress");
	progress.setAttribute("role", "progressbar");
	progress.hidden = true;
	const header = layer("preview-header");
	const meta = layer("preview-meta");
	const fullscreenToggle = doc.createElement("button");
	fullscreenToggle.type = "button";
	fullscreenToggle.className = "preview-badge";
	fullscreenToggle.innerHTML = fullscreenIcon;
	const pageNumber = doc.createElement("span");
	const counter = button(pageIcon, pageNumber);
	const downloadText = doc.createElement("span");
	const download = button(downloadIcon, downloadText);
	header.append(meta, fullscreenToggle, counter, download);
	panel.append(stage, custom, loading, header, progress);
	const press = layer("preview-press-ring");
	press.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="12" fill="none"
      stroke="rgba(0, 0, 0, 0.35)" stroke-width="4" />
    <circle cx="16" cy="16" r="12" fill="none"
      stroke="rgb(0, 150, 250)" stroke-width="4" stroke-linecap="round"
      pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"
      transform="rotate(-90 16 16)" />
  </svg>`;
	press.hidden = true;
	host.root.append(panel, press);
	let target = null;
	let targetId = null;
	let lastEventTarget = null;
	let hover;
	let page;
	let disposeMedia;
	let session;
	let hoverTimer;
	let overlayTimer;
	let holdTimer;
	let pressTimer;
	let noticeTimer;
	let pointerX = 0;
	let pointerY = 0;
	let originX = 0;
	let originY = 0;
	let width = 0;
	let height = 0;
	let hintWidth = 1;
	let hintHeight = 1;
	let modifier = false;
	let pinned = false;
	let fullscreen = false;
	let longImage = false;
	let suppressClick = false;
	let displayed;
	let displayedScrollKey = null;
	let imageLoading = false;
	let downloadState = "download";
	let mediaActions = [];
	let viewportWidth = doc.documentElement.clientWidth;
	let viewportHeight = doc.documentElement.clientHeight;
	let positionFrame;
	const applied = {
		left: "",
		top: "",
		width: "",
		height: ""
	};
	function applyLayout(name, value) {
		if (applied[name] === value) return;
		applied[name] = value;
		panel.style.setProperty(name, value);
	}
	function getLongImageAspectRatio() {
		const raw = options.settings().longImageAspectRatio;
		return typeof raw === "number" && Number.isFinite(raw) ? Math.max(MIN_LONG_IMAGE_ASPECT_RATIO, raw) : 3;
	}
	function canTurnPage() {
		return Boolean(session && session.gallery.items.length >= 2 && (custom.hidden || session.gallery.customMediaPaging === true));
	}
	function getLongImageScrollKey(galleryId, item) {
		return galleryId + "\0" + (item.previewUrl ?? item.originalUrl);
	}
	function saveLongImageScroll() {
		if (!longImage || !displayedScrollKey) return;
		const maxScroll = Math.max(0, stage.scrollHeight - stage.clientHeight);
		if (maxScroll <= 0) return;
		const ratio = Math.max(0, Math.min(1, stage.scrollTop / maxScroll));
		longImageScrollPositions.set(displayedScrollKey, ratio);
	}
	function restoreLongImageScroll(key) {
		if (!longImage || !key) return;
		const ratio = longImageScrollPositions.get(key);
		if (ratio === void 0) return;
		const maxScroll = Math.max(0, stage.scrollHeight - stage.clientHeight);
		if (maxScroll <= 0) return;
		stage.scrollTop = Math.round(ratio * maxScroll);
	}
	function setLongImage(next) {
		if (longImage === next) return;
		longImage = next;
		panel.dataset.longImage = String(next);
		if (!next) {
			edgeTurn.reset(true);
			stage.scrollTop = 0;
		}
		updateMeta();
	}
	function scrollLongImage(deltaY) {
		if (!deltaY) return;
		const maxScroll = Math.max(0, stage.scrollHeight - stage.clientHeight);
		stage.scrollTop = Math.max(0, Math.min(maxScroll, stage.scrollTop + deltaY));
		saveLongImageScroll();
	}
	function position() {
		const minAspectRatio = !disposeMedia && custom.hidden ? getLongImageAspectRatio() : Number.POSITIVE_INFINITY;
		if (fullscreen) {
			applyLayout("left", "");
			applyLayout("top", "");
			applyLayout("width", "");
			applyLayout("height", "");
			const size = calculateFullscreenSize(width, height, viewportWidth, viewportHeight, minAspectRatio);
			setLongImage(Boolean(size?.longImage));
			if (size) {
				panel.style.setProperty("--fullscreen-w", size.width + "px");
				panel.style.setProperty("--fullscreen-h", size.height + "px");
			} else {
				panel.style.setProperty("--fullscreen-w", "");
				panel.style.setProperty("--fullscreen-h", "");
			}
			return;
		}
		panel.style.setProperty("--fullscreen-w", "");
		panel.style.setProperty("--fullscreen-h", "");
		if (!width || !height) {
			setLongImage(false);
			const bounds = calculateLoadingPosition(originX, originY, viewportWidth, viewportHeight, hintWidth, hintHeight);
			applyLayout("left", bounds.left + "px");
			applyLayout("top", bounds.top + "px");
			applyLayout("width", "");
			applyLayout("height", "");
			return;
		}
		const bounds = calculatePreviewLayout(originX, originY, width, height, viewportWidth, viewportHeight, minAspectRatio);
		setLongImage(bounds.longImage);
		applyLayout("left", bounds.left + "px");
		applyLayout("top", bounds.top + "px");
		applyLayout("width", bounds.width + "px");
		applyLayout("height", bounds.height + "px");
	}
	function schedulePosition() {
		if (positionFrame !== void 0) return;
		positionFrame = win.requestAnimationFrame(() => {
			positionFrame = void 0;
			if (!panel.hidden) position();
		});
	}
	function fit(w, h) {
		width = Math.max(1, w);
		height = Math.max(1, h);
		position();
	}
	function movePress() {
		press.style.left = pointerX - 16 + "px";
		press.style.top = pointerY - 16 + "px";
	}
	function showPress(remaining) {
		press.style.setProperty("--hold-duration", remaining + "ms");
		movePress();
		press.hidden = false;
	}
	function resetHold() {
		win.clearTimeout(holdTimer);
		win.clearTimeout(pressTimer);
		holdTimer = pressTimer = void 0;
		press.hidden = true;
	}
	function hasDownloadTarget(current = session) {
		if (!current || !options.download) return false;
		return Boolean(current.gallery.items[current.requestedIndex] || current.gallery.resolveDownloadItem);
	}
	function resetNotice() {
		win.clearTimeout(noticeTimer);
		downloadState = "download";
		downloadText.textContent = i18n.t(downloadState);
		download.dataset.downloading = "false";
		download.disabled = !hasDownloadTarget();
	}
	function setMediaActionText(item) {
		const key = item.phase === "running" ? "downloading" : item.phase === "done" ? "downloaded" : item.phase === "sent" ? "sentToBrowser" : item.action.label;
		item.text.textContent = i18n.t(key);
		labelButton(item.button, i18n.t(item.action.label));
	}
	function clearMediaActions() {
		for (const item of mediaActions) {
			item.phase = "idle";
			win.clearTimeout(item.resetTimer);
			item.button.remove();
		}
		mediaActions = [];
	}
	function addMediaAction(action) {
		const text = doc.createElement("span");
		const control = button(downloadIcon, text);
		const item = {
			action,
			button: control,
			text,
			phase: "idle"
		};
		setMediaActionText(item);
		control.addEventListener("click", async () => {
			if (item.phase === "running") return;
			const current = session;
			win.clearTimeout(item.resetTimer);
			item.phase = "running";
			control.disabled = true;
			control.dataset.downloading = "true";
			control.style.setProperty("background-size", "0% 100%");
			setMediaActionText(item);
			if (current) triggerAutoFavorite(current);
			let outcome = false;
			try {
				outcome = await action.run((percent) => {
					control.style.setProperty("background-size", Math.min(100, Math.max(0, percent)) + "% 100%");
				});
			} catch {}
			if (item.phase !== "running") return;
			control.disabled = false;
			control.dataset.downloading = "false";
			if (outcome === "completed" || outcome === "sent") {
				item.phase = outcome === "completed" ? "done" : "sent";
				setMediaActionText(item);
				item.resetTimer = win.setTimeout(() => {
					item.phase = "idle";
					control.style.setProperty("background-size", "");
					setMediaActionText(item);
				}, options.settings().downloadNoticeMs);
			} else {
				item.phase = "idle";
				control.style.setProperty("background-size", "");
				setMediaActionText(item);
			}
		});
		mediaActions.push(item);
		header.insertBefore(control, download);
	}
	function setMediaActions(actions) {
		clearMediaActions();
		for (const action of actions) addMediaAction(action);
	}
	function showLoading(overlay, state = "loading") {
		loading.dataset.overlay = String(overlay);
		spinner.hidden = state === "retry";
		retry.hidden = state === "loading";
		loading.hidden = false;
		progress.hidden = true;
	}
	function showProgress() {
		loading.hidden = true;
		progress.hidden = false;
	}
	function showTurnLoading() {
		loading.dataset.overlay = "true";
		spinner.hidden = true;
		retry.hidden = true;
		loading.hidden = false;
		progress.hidden = false;
	}
	function clearCustomMedia() {
		disposeMedia?.();
		disposeMedia = void 0;
		clearMediaActions();
		custom.replaceChildren();
		custom.hidden = true;
		stage.hidden = false;
	}
	function clearPage() {
		page?.abort();
		clearCustomMedia();
		win.clearTimeout(overlayTimer);
		loading.hidden = true;
		progress.hidden = true;
		imageLoading = false;
		resetNotice();
	}
	function dismiss() {
		win.clearTimeout(hoverTimer);
		if (positionFrame !== void 0) {
			win.cancelAnimationFrame(positionFrame);
			positionFrame = void 0;
		}
		resetHold();
		saveLongImageScroll();
		displayed = void 0;
		displayedScrollKey = null;
		edgeTurn.reset(false);
		if (session && autoFavoriteInFlight.get(session.gallery.id) !== session.metaController) session.metaController.abort();
		session = void 0;
		clearPage();
		hover?.abort();
		target = targetId = null;
		lastEventTarget = null;
		stage.replaceChildren();
		meta.replaceChildren();
		pinned = false;
		fullscreen = false;
		setLongImage(false);
		stage.scrollTop = 0;
		panel.classList.toggle("fullscreen", false);
		panel.style.setProperty("--fullscreen-w", "");
		panel.style.setProperty("--fullscreen-h", "");
		updateFullscreenButton();
		width = height = 0;
		hintWidth = hintHeight = 1;
		header.hidden = true;
		panel.hidden = true;
		updateInteractive();
	}
	function updateFullscreenButton() {
		const icon = fullscreen ? exitFullscreenIcon : fullscreenIcon;
		if (fullscreenToggle.innerHTML !== icon) fullscreenToggle.innerHTML = icon;
		labelButton(fullscreenToggle, i18n.t(fullscreen ? "exitFullscreen" : "fullscreen"));
	}
	function updateInteractive() {
		panel.classList.toggle("interactive", modifier || pinned || fullscreen);
	}
	function setFullscreen(next) {
		if (fullscreen === next) return;
		saveLongImageScroll();
		edgeTurn.reset(false);
		fullscreen = next;
		if (fullscreen) {
			resetHold();
			pinned = true;
		}
		panel.classList.toggle("fullscreen", fullscreen);
		updateFullscreenButton();
		updateInteractive();
		position();
		if (longImage && displayedScrollKey) restoreLongImageScroll(displayedScrollKey);
		else stage.scrollTop = 0;
	}
	function updateMediaControls() {
		const customVisible = !custom.hidden;
		const keepPaging = customVisible && session?.gallery.customMediaPaging === true;
		const items = session?.gallery.items.length ?? 0;
		counter.hidden = customVisible && !keepPaging || items < 2;
		download.hidden = !hasDownloadTarget();
	}
	function updateMeta() {
		updateMediaControls();
		const data = session?.meta;
		meta.replaceChildren();
		function add(text, background, label) {
			const badge = doc.createElement("span");
			badge.className = "preview-badge";
			badge.textContent = text;
			if (background) badge.style.background = background;
			if (label) badge.setAttribute("aria-label", label);
			meta.append(badge);
			return badge;
		}
		const beforeBadges = (data?.badges ?? []).filter((badge) => badge.position !== "after");
		const afterBadges = (data?.badges ?? []).filter((badge) => badge.position === "after");
		for (const badge of beforeBadges) add(i18n.t(badge.text), badge.background);
		if (longImage) {
			const badge = add(i18n.t("longImage"), "rgb(14, 116, 144)");
			badge.dataset.longImageBadge = "true";
		}
		const currentSettings = options.settings();
		if (data?.favorite && currentSettings.showFavoriteCount) {
			const favorite = data.favorite;
			const favoriteIcon = options.favoriteIcon ?? defaultFavoriteIcon;
			const icon = favorite.favorited ? favoriteIcon.active : favoriteIcon.inactive;
			const text = String(favorite.count);
			const label = i18n.t("favorite") + " " + favorite.count;
			const anim = session?.favoriteAnim;
			if (session) session.favoriteAnim = void 0;
			const background = favorite.background ?? getFavoriteBadgeColor(favorite.count, currentSettings.favoriteColorTiers);
			if (adapter.toggleFavorite && session) {
				const current = session;
				const pending = current.favoritePending || autoFavoriteInFlight.has(current.gallery.id);
				const control = doc.createElement("button");
				control.type = "button";
				control.className = "preview-badge preview-favorite";
				control.innerHTML = icon;
				const countEl = doc.createElement("span");
				countEl.textContent = text;
				control.append(countEl);
				control.style.background = background;
				control.dataset.favorited = String(favorite.favorited);
				if (anim) control.dataset.favoriteAnim = anim;
				control.title = label;
				control.setAttribute("aria-label", label);
				control.setAttribute("aria-pressed", String(favorite.favorited));
				control.disabled = pending;
				if (pending) control.setAttribute("aria-busy", "true");
				control.addEventListener("click", () => {
					toggleFavorite(current, favorite);
				});
				meta.append(control);
			} else {
				const badge = doc.createElement("span");
				badge.className = "preview-badge";
				badge.innerHTML = icon;
				const countEl = doc.createElement("span");
				countEl.textContent = text;
				badge.append(countEl);
				badge.style.background = background;
				badge.dataset.favorited = String(favorite.favorited);
				if (anim) badge.dataset.favoriteAnim = anim;
				badge.setAttribute("aria-label", label);
				meta.append(badge);
			}
		}
		for (const badge of afterBadges) add(i18n.t(badge.text), badge.background);
	}
	function setFavorite(current, favorite) {
		const previous = current.meta?.favorite?.favorited;
		if (previous !== void 0 && previous !== favorite.favorited) current.favoriteAnim = favorite.favorited ? "like" : "unlike";
		current.meta = {
			...current.meta,
			favorite
		};
	}
	async function toggleFavorite(current, favorite) {
		if (current.favoritePending || autoFavoriteInFlight.has(current.gallery.id) || !adapter.toggleFavorite || session !== current || current.signal.aborted) return;
		current.favoritePending = true;
		updateMeta();
		try {
			const next = await adapter.toggleFavorite({
				gallery: current.gallery,
				context: current.gallery.context,
				favorite,
				signal: current.signal
			});
			if (next && session === current) setFavorite(current, next);
		} catch {} finally {
			current.favoritePending = false;
			if (session === current) updateMeta();
		}
	}
	async function triggerAutoFavorite(current) {
		const { gallery, metaController } = current;
		if (!options.settings().autoFavoriteOnDownload || !adapter.toggleFavorite || current.favoritePending || current.meta?.favorite?.favorited || autoFavoriteInFlight.has(gallery.id)) return;
		autoFavoriteInFlight.set(gallery.id, metaController);
		updateMeta();
		try {
			if (!current.meta?.favorite) await current.metaPromise;
			const favorite = current.meta?.favorite;
			if (!favorite || favorite.favorited) return;
			const next = await adapter.toggleFavorite({
				gallery,
				context: gallery.context,
				favorite,
				signal: metaController.signal
			});
			if (next && session?.gallery.id === gallery.id) setFavorite(session, next);
		} catch {} finally {
			autoFavoriteInFlight.delete(gallery.id);
			if (session?.gallery.id === gallery.id) updateMeta();
		}
	}
	function load(item, current) {
		const key = item.previewUrl ?? item.originalUrl;
		const cached = decoded.get(key);
		if (cached) return Promise.resolve(cached);
		const pending = current.pending.get(key);
		if (pending) return pending;
		const fetchImage = async () => {
			if (item.loadImage) return item.loadImage(current.signal);
			const element = doc.createElement("img");
			element.draggable = false;
			const abort = () => element.removeAttribute("src");
			current.signal.addEventListener("abort", abort, { once: true });
			try {
				element.src = key;
				await element.decode();
				return element;
			} finally {
				current.signal.removeEventListener("abort", abort);
			}
		};
		const request = fetchImage().then((loaded) => {
			if (!loaded?.naturalWidth || !loaded.naturalHeight) return;
			if (!current.signal.aborted) decoded.set(key, loaded);
			return loaded;
		}).catch(() => void 0).finally(() => current.pending.delete(key));
		current.pending.set(key, request);
		return request;
	}
	function fallbackToStatic() {
		clearCustomMedia();
		if (displayed) fit(displayed.naturalWidth, displayed.naturalHeight);
		else if (imageLoading) showLoading(false);
		else {
			dismiss();
			return;
		}
		updateMediaControls();
	}
	function tryCustomMedia(current, signal) {
		if (disposeMedia || !adapter.renderCustomMedia) return;
		let stopped = false;
		const cleanup = adapter.renderCustomMedia({
			gallery: current.gallery,
			container: custom,
			meta: current.meta,
			pageIndex: current.requestedIndex,
			signal,
			setActions(actions) {
				if (signal.aborted || stopped) return;
				setMediaActions(actions);
			},
			onReady(w, h) {
				if (signal.aborted || stopped) return;
				stage.hidden = true;
				custom.hidden = false;
				updateMediaControls();
				header.hidden = false;
				win.clearTimeout(overlayTimer);
				loading.hidden = true;
				progress.hidden = true;
				fit(w, h);
			},
			onError() {
				if (signal.aborted || stopped) return;
				stopped = true;
				fallbackToStatic();
			}
		});
		if (!cleanup) return;
		if (stopped) {
			cleanup();
			return;
		}
		disposeMedia = () => {
			stopped = true;
			cleanup();
		};
	}
	function showPage() {
		if (!session) return;
		saveLongImageScroll();
		const loadingVisible = !loading.hidden || !progress.hidden;
		clearPage();
		const current = session;
		const { gallery, requestedIndex } = current;
		const item = gallery.items[requestedIndex];
		const signal = (page = new AbortController()).signal;
		const hasImage = Boolean(displayed);
		updateMediaControls();
		if (!hasImage) showLoading(false);
		if (!item) {
			tryCustomMedia(current, signal);
			if (!disposeMedia) dismiss();
			return;
		}
		imageLoading = true;
		if (!hasImage && item.width !== void 0 && item.height !== void 0 && item.width > 0 && item.height > 0 && Number.isFinite(item.width) && Number.isFinite(item.height)) {
			fit(item.width, item.height);
			header.hidden = false;
			showProgress();
		}
		pageNumber.textContent = requestedIndex + 1 + "/" + gallery.items.length;
		if (gallery.items.length > 1 && options.rememberLastPage?.()) visitedPages.set(gallery.id, requestedIndex);
		if (hasImage && !decoded.get(item.previewUrl ?? item.originalUrl)) {
			if (loadingVisible) showTurnLoading();
			else overlayTimer = win.setTimeout(showTurnLoading, options.settings().overlayDelay);
		}
		load(item, current).then((loaded) => {
			if (signal.aborted) return;
			imageLoading = false;
			win.clearTimeout(overlayTimer);
			if (!loaded) {
				if (custom.hidden && hasImage) showLoading(true, "retry");
				else if (!hasImage && !disposeMedia) dismiss();
				return;
			}
			saveLongImageScroll();
			displayed = loaded;
			displayedScrollKey = getLongImageScrollKey(current.gallery.id, item);
			stage.replaceChildren(loaded);
			stage.scrollTop = 0;
			header.hidden = false;
			loading.hidden = true;
			progress.hidden = true;
			if (custom.hidden) {
				fit(loaded.naturalWidth, loaded.naturalHeight);
				restoreLongImageScroll(displayedScrollKey);
			}
			const end = Math.min(requestedIndex + getPreloadCount(), gallery.items.length);
			for (let adjacent = requestedIndex + 1; adjacent < end; adjacent++) load(gallery.items[adjacent], current);
		});
		tryCustomMedia(current, signal);
	}
	function turn(direction) {
		if (!session || session.gallery.items.length < 2) return;
		if (!custom.hidden && !session.gallery.customMediaPaging) return;
		saveLongImageScroll();
		edgeTurn.reset(true);
		const length = session.gallery.items.length;
		session.requestedIndex = (session.requestedIndex + direction + length) % length;
		showPage();
	}
	function isPromiseLike(value) {
		return typeof value === "object" && value !== null && "then" in value && typeof value.then === "function";
	}
	async function open(candidate, current) {
		try {
			if (current.signal.aborted) return;
			if (!candidate.isConnected) {
				dismiss();
				return;
			}
			viewportWidth = doc.documentElement.clientWidth;
			viewportHeight = doc.documentElement.clientHeight;
			const imageSize = readTargetImageSize(candidate);
			hintWidth = imageSize?.width ?? 1;
			hintHeight = imageSize?.height ?? 1;
			const maybeGallery = adapter.resolveGallery(candidate, current.signal);
			let gallery;
			if (isPromiseLike(maybeGallery)) {
				header.hidden = true;
				showLoading(false);
				panel.hidden = false;
				position();
				gallery = await maybeGallery;
				if (target !== candidate || session) return;
			} else gallery = maybeGallery;
			if (current.signal.aborted) return;
			if (!candidate.isConnected) {
				dismiss();
				return;
			}
			if (!gallery || !gallery.items.length && !adapter.renderCustomMedia) {
				dismiss();
				return;
			}
			const preferred = gallery.explicitIndex ?? (options.rememberLastPage?.() ? visitedPages.get(gallery.id) : void 0) ?? gallery.initialIndex ?? 0;
			const index = preferred >= 0 && preferred < gallery.items.length ? preferred : 0;
			const opened = {
				gallery,
				requestedIndex: index,
				signal: current.signal,
				metaController: new AbortController(),
				pending: /* @__PURE__ */ new Map(),
				favoritePending: false
			};
			session = opened;
			adapter.subscribeFavorite?.(gallery.context, current.signal, (favorite) => {
				if (current.signal.aborted || session !== opened) return;
				setFavorite(opened, favorite);
				updateMeta();
			});
			panel.hidden = false;
			position();
			showPage();
			opened.metaPromise = Promise.resolve().then(() => adapter.loadMeta?.(candidate, gallery.id, opened.metaController.signal, gallery.context)).then((data) => {
				opened.meta = opened.meta?.favorite ? {
					...data,
					favorite: opened.meta.favorite
				} : data;
				if (!current.signal.aborted && session === opened) {
					updateMeta();
					if (page && !page.signal.aborted) tryCustomMedia(opened, page.signal);
				}
			}).catch(() => void 0);
		} catch {
			if (!current.signal.aborted && target === candidate) dismiss();
		}
	}
	function changeTarget(candidate) {
		const id = candidate ? adapter.getTargetId(candidate) : null;
		if (candidate === target && id === targetId) return;
		if (candidate && id !== null && id === targetId && target && (!target.isConnected || candidate.parentElement !== null && candidate.parentElement === target.parentElement)) {
			target = candidate;
			if (!session && !panel.hidden && hover) open(candidate, hover);
			return;
		}
		dismiss();
		if (!candidate || id === null) return;
		target = candidate;
		targetId = id;
		const current = hover = new AbortController();
		adapter.onHoverTarget?.(candidate);
		hoverTimer = win.setTimeout(() => {
			if (target) open(target, current);
		}, options.settings().hoverDelay);
	}
	function setModifier(held) {
		if (held === modifier) return;
		modifier = held;
		updateInteractive();
		if (held && panel.hidden && target) dismiss();
		if (!modifier && !pinned && target) {
			const top = doc.elementFromPoint(pointerX, pointerY);
			const pointed = top === host.root.host ? host.root.elementFromPoint?.(pointerX, pointerY) ?? top : top;
			if (adapter.findTarget(pointed) !== target) dismiss();
		}
	}
	async function startDownload() {
		const current = session;
		if (!page || !current || !options.download || download.hidden || download.disabled) return;
		const signal = page.signal;
		let item = current.gallery.items[current.requestedIndex];
		if (!item) {
			if (!current.gallery.resolveDownloadItem) return;
			download.disabled = true;
			try {
				item = await current.gallery.resolveDownloadItem() ?? void 0;
			} catch {}
			if (!item) {
				if (!signal.aborted && session === current) resetNotice();
				return;
			}
			if (signal.aborted || session !== current) return;
		}
		const loadedUrl = item.loadImage ? decoded.get(item.previewUrl ?? item.originalUrl)?.src : void 0;
		const sources = item.downloadSources ?? [];
		const url = loadedUrl || sources[0]?.url || item.originalUrl;
		const alternates = sources.filter((source) => source.url !== url);
		const file = {
			url,
			filename: item.filename ?? sources.find((source) => source.url === url)?.filename ?? new URL(url).pathname.split("/").pop(),
			recordLink: item.recordLink,
			...item.resolveDirectory ? { resolveDirectory: item.resolveDirectory } : {},
			...alternates.length ? { alternates } : {}
		};
		win.clearTimeout(noticeTimer);
		download.disabled = true;
		download.dataset.downloading = "true";
		download.style.setProperty("background-size", "0% 100%");
		downloadState = "downloading";
		downloadText.textContent = i18n.t(downloadState);
		triggerAutoFavorite(current);
		try {
			const status = await options.download(file, (record) => {
				if (signal.aborted || record.status !== "downloading") return;
				const percent = typeof record.total === "number" && Number.isFinite(record.total) && record.total > 0 ? Math.min(100, Math.max(0, Math.round(record.loaded / record.total * 100))) : 0;
				download.style.setProperty("background-size", percent + "% 100%");
			}, current.signal, current.gallery.context);
			if (signal.aborted) return;
			if (status === "completed" || status === "sent") {
				downloadState = status === "completed" ? "downloaded" : "sentToBrowser";
				downloadText.textContent = i18n.t(downloadState);
				download.dataset.downloading = "false";
				download.disabled = false;
				noticeTimer = win.setTimeout(resetNotice, options.settings().downloadNoticeMs);
				return;
			}
		} catch {}
		if (!signal.aborted) resetNotice();
	}
	download.addEventListener("click", () => {
		startDownload();
	});
	retry.addEventListener("click", showPage);
	fullscreenToggle.addEventListener("click", () => setFullscreen(!fullscreen));
	counter.addEventListener("click", () => turn(1));
	stage.addEventListener("click", (event) => {
		if (event.target === stage.firstElementChild) turn(1);
		else if (fullscreen && event.target === stage) dismiss();
	});
	stage.addEventListener("scroll", () => {
		saveLongImageScroll();
	}, { passive: true });
	custom.addEventListener("click", (event) => {
		if (fullscreen && event.target === custom) dismiss();
	});
	panel.addEventListener("click", (event) => {
		if (fullscreen && event.target === panel) dismiss();
	});
	function resolveEventTarget(event) {
		if (event.target === host.root.host) return event.composedPath()[0] ?? event.target;
		return event.target;
	}
	doc.addEventListener("pointermove", (event) => {
		if (event.pointerType !== "mouse" || !options.settings().enablePreview) return;
		pointerX = event.clientX;
		pointerY = event.clientY;
		if (holdTimer !== void 0) movePress();
		setModifier(Boolean(event.ctrlKey || event.metaKey));
		if (pinned || modifier) return;
		originX = pointerX;
		originY = pointerY;
		if (!event.composedPath().includes(panel)) {
			const resolved = resolveEventTarget(event);
			if (resolved !== lastEventTarget || target !== null && (!target.isConnected || adapter.getTargetId(target) !== targetId)) {
				changeTarget(adapter.findTarget(resolved));
				lastEventTarget = resolved;
			}
		}
		if (!panel.hidden) schedulePosition();
	}, true);
	doc.addEventListener("pointerout", (event) => {
		if (event.pointerType === "mouse" && !event.relatedTarget && !modifier && !pinned) dismiss();
	}, true);
	doc.addEventListener("pointerdown", (event) => {
		if (event.pointerType !== "mouse" || event.button !== 0) return;
		suppressClick = false;
		if (pinned || modifier || panel.hidden || !target || adapter.findTarget(resolveEventTarget(event)) !== target) return;
		const duration = options.settings().holdDelay;
		holdTimer = win.setTimeout(() => {
			resetHold();
			pinned = suppressClick = true;
			updateInteractive();
		}, duration);
		const revealDelay = Math.min(duration / 2, pressRevealLimit);
		pressTimer = win.setTimeout(() => showPress(duration - revealDelay), revealDelay);
	}, true);
	doc.addEventListener("pointerup", resetHold, true);
	doc.addEventListener("pointercancel", resetHold, true);
	doc.addEventListener("dragstart", resetHold, true);
	doc.addEventListener("click", (event) => {
		if (!event.isTrusted) return;
		if (suppressClick) {
			suppressClick = false;
			event.preventDefault();
			event.stopImmediatePropagation();
		} else if (pinned && !event.composedPath().includes(panel)) dismiss();
	}, true);
	doc.addEventListener("keydown", (event) => {
		if (event.key === "Control" || event.key === "Meta") setModifier(true);
		if (event.defaultPrevented || panel.hidden) return;
		if (event.key === "Escape" && (pinned || fullscreen)) {
			event.preventDefault();
			dismiss();
			return;
		}
		const focused = event.composedPath()[0];
		if (focused instanceof Element && focused.closest("[role=\"dialog\"], input, textarea, select, [contenteditable]")) return;
		if (event.key === "Shift" && !event.repeat) {
			if (fullscreen) {
				event.preventDefault();
				setFullscreen(false);
			} else if (pinned || event.ctrlKey || event.metaKey || modifier) {
				event.preventDefault();
				setFullscreen(true);
			}
			return;
		}
		if ((event.key === "d" || event.key === "D") && !event.repeat && !event.altKey && (pinned || event.ctrlKey || event.metaKey || modifier)) {
			event.preventDefault();
			startDownload();
			return;
		}
		if (!pinned && !event.ctrlKey && !event.metaKey) return;
		if (longImage) {
			const step = Math.max(80, Math.round((stage.clientHeight || 400) * .2));
			const maxScroll = Math.max(0, stage.scrollHeight - stage.clientHeight);
			if (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "PageUp" || event.key === "PageDown") {
				const prev = stage.scrollTop;
				const delta = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : event.key === "PageUp" ? -Math.round((stage.clientHeight || 400) * .85) : Math.round((stage.clientHeight || 400) * .85);
				scrollLongImage(delta);
				if (stage.scrollTop !== prev) {
					if (delta < 0 && stage.scrollTop <= 1) edgeTurn.notifyEdgeReached(-1, Date.now());
					else if (delta > 0 && stage.scrollTop >= maxScroll - 1) edgeTurn.notifyEdgeReached(1, Date.now());
				}
			} else if (event.key === "Home") {
				const prev = stage.scrollTop;
				stage.scrollTop = 0;
				saveLongImageScroll();
				if (stage.scrollTop !== prev) edgeTurn.notifyEdgeReached(-1, Date.now());
			} else if (event.key === "End") {
				const prev = stage.scrollTop;
				stage.scrollTop = maxScroll;
				saveLongImageScroll();
				if (stage.scrollTop !== prev) edgeTurn.notifyEdgeReached(1, Date.now());
			} else if (event.key === "ArrowRight") turn(1);
			else if (event.key === "ArrowLeft") turn(-1);
			else return;
			event.preventDefault();
			return;
		}
		if (event.key === "ArrowUp" || event.key === "ArrowRight") turn(1);
		else if (event.key === "ArrowDown" || event.key === "ArrowLeft") turn(-1);
		else return;
		event.preventDefault();
	});
	doc.addEventListener("keyup", (event) => {
		if (event.key === "Control" || event.key === "Meta") setModifier(Boolean(event.ctrlKey || event.metaKey));
	});
	doc.addEventListener("wheel", (event) => {
		if (panel.hidden || !pinned && !event.ctrlKey && !event.metaKey) return;
		event.preventDefault();
		const delta = event.deltaMode === 1 ? event.deltaY * 40 : event.deltaMode === 2 ? event.deltaY * (stage.clientHeight || 400) : event.deltaY;
		const now = Date.now();
		if (edgeTurn.consumeTurnInertia(delta, now)) return;
		if (longImage) {
			const result = edgeTurn.stepWheel({
				deltaY: delta,
				scrollTop: stage.scrollTop,
				maxScroll: Math.max(0, stage.scrollHeight - stage.clientHeight),
				canTurn: canTurnPage(),
				now
			});
			if (result.scrollDelta) scrollLongImage(result.scrollDelta);
			if (result.turn !== 0) turn(result.turn);
			return;
		}
		if (event.deltaY) turn(Math.sign(event.deltaY));
	}, {
		capture: true,
		passive: false
	});
	win.addEventListener("resize", () => {
		viewportWidth = doc.documentElement.clientWidth;
		viewportHeight = doc.documentElement.clientHeight;
		if (!panel.hidden) schedulePosition();
	});
	win.addEventListener("blur", () => {
		resetHold();
		setModifier(false);
	});
	function translate() {
		labelButton(counter, i18n.t("next"));
		updateFullscreenButton();
		labelButton(download, i18n.t("downloadTooltip"));
		spinner.setAttribute("aria-label", i18n.t("loading"));
		progress.setAttribute("aria-label", i18n.t("loading"));
		labelButton(retry, i18n.t("retry"));
		downloadText.textContent = i18n.t(downloadState);
		for (const item of mediaActions) setMediaActionText(item);
		updateMeta();
	}
	i18n.subscribe(translate);
	let lastHoverDelay = options.settings().hoverDelay;
	options.subscribeSettings(() => {
		const currentSettings = options.settings();
		decoded.setMaxSize(getDecodedCacheCapacity(getPreloadCount()));
		if (!currentSettings.enablePreview) dismiss();
		else if (currentSettings.hoverDelay !== lastHoverDelay && !session) {
			win.clearTimeout(hoverTimer);
			hover?.abort();
			target = targetId = null;
		}
		lastHoverDelay = currentSettings.hoverDelay;
		updateMeta();
		if (!panel.hidden) position();
	});
	translate();
	return {
		dismiss,
		stopCustomMedia() {
			if (disposeMedia) fallbackToStatic();
		}
	};
}

// src/enums/index.ts
/** 插画（漫画）作品排序类型 */
let IllustSortType = /* @__PURE__ */ function(IllustSortType) {
	/** @link https://www.pixiv.net/tags/%E5%A4%A9%E7%AB%A5%E3%82%A2%E3%83%AA%E3%82%B9/artworks */
	IllustSortType[IllustSortType["TAG_ARTWORK"] = 0] = "TAG_ARTWORK";
	/** @link https://www.pixiv.net/tags/%E5%A4%A9%E7%AB%A5%E3%82%A2%E3%83%AA%E3%82%B9/illustrations */
	IllustSortType[IllustSortType["TAG_ILLUST"] = 1] = "TAG_ILLUST";
	/** @link https://www.pixiv.net/tags/%E5%A4%A9%E7%AB%A5%E3%82%A2%E3%83%AA%E3%82%B9/manga */
	IllustSortType[IllustSortType["TAG_MANGA"] = 2] = "TAG_MANGA";
	/** @link https://www.pixiv.net/search?q=%E5%A4%A9%E7%AB%A5%E3%82%A2%E3%83%AA%E3%82%B9&s_mode=tag&type=illust_ugoira */
	IllustSortType[IllustSortType["SEARCH_ILLUST"] = 3] = "SEARCH_ILLUST";
	/** @link https://www.pixiv.net/search?q=%E5%A4%A9%E7%AB%A5%E3%82%A2%E3%83%AA%E3%82%B9&s_mode=tag&type=manga */
	IllustSortType[IllustSortType["SEARCH_MANGA"] = 4] = "SEARCH_MANGA";
	/** @link https://www.pixiv.net/bookmark_new_illust.php */
	IllustSortType[IllustSortType["BOOKMARK_NEW"] = 5] = "BOOKMARK_NEW";
	/** @link https://www.pixiv.net/bookmark_new_illust_r18.php */
	IllustSortType[IllustSortType["BOOKMARK_NEW_R18"] = 6] = "BOOKMARK_NEW_R18";
	/** @link https://www.pixiv.net/users/333556/artworks */
	IllustSortType[IllustSortType["USER_ARTWORK"] = 7] = "USER_ARTWORK";
	/** @link https://www.pixiv.net/users/333556/illustrations */
	IllustSortType[IllustSortType["USER_ILLUST"] = 8] = "USER_ILLUST";
	/** @link https://www.pixiv.net/users/49906039/manga */
	IllustSortType[IllustSortType["USER_MANGA"] = 9] = "USER_MANGA";
	/** @link https://www.pixiv.net/users/17435436/bookmarks/artworks */
	IllustSortType[IllustSortType["USER_BOOKMARK"] = 10] = "USER_BOOKMARK";
	return IllustSortType;
}({});

// src/adapters/settings-schema.ts
const [enablePreviewField, hoverDelayField, holdDelayField, overlayDelayField, downloadNoticeField, showFavoriteCountField, favoriteColorTiersField, autoFavoriteOnDownloadField, longImageAspectRatioField] = createPreviewSettings({
	enablePreview: {
		label: "settings_field_enablePreview_label",
		description: "settings_field_enablePreview_desc",
		defaultValue: true
	},
	hoverDelay: {
		label: "settings_field_previewDelay_label",
		description: "settings_field_previewDelay_desc",
		defaultValue: 300,
		min: 0,
		max: void 0,
		unit: "settings_unit_ms"
	},
	holdDelay: {
		label: "settings_field_previewHoldMs_label",
		description: "settings_field_previewHoldMs_desc",
		defaultValue: 300,
		min: void 0,
		exclusiveMin: 0,
		max: void 0,
		unit: "settings_unit_ms"
	},
	overlayDelay: {
		label: "settings_field_previewLoadingOverlayDelayMs_label",
		description: "settings_field_previewLoadingOverlayDelayMs_desc",
		defaultValue: 120,
		min: 0,
		max: void 0,
		unit: "settings_unit_ms"
	},
	downloadNoticeMs: {
		label: "settings_field_previewDownloadNoticeMs_label",
		description: "settings_field_previewDownloadNoticeMs_desc",
		defaultValue: 3e3,
		min: 0,
		max: void 0,
		scale: 1e3,
		unit: "settings_unit_s"
	},
	showFavoriteCount: {
		label: "settings_field_showFavoriteCount_label",
		description: "settings_field_showFavoriteCount_desc",
		defaultValue: true
	},
	favoriteColorTiers: { unit: "settings_unit_bookmarks" },
	autoFavoriteOnDownload: {
		label: "settings_field_autoFavoriteOnDownload_label",
		description: "settings_field_autoFavoriteOnDownload_desc",
		defaultValue: false
	},
	longImageAspectRatio: { defaultValue: 4 }
});
const generalSettingsFields = [{
	key: "language",
	kind: "select",
	group: "general",
	label: "settings_field_language_label",
	description: "settings_field_language_desc",
	defaultValue: "auto",
	options: [
		{
			value: "auto",
			label: "settings_option_languageAuto"
		},
		{
			value: "zh-CN",
			label: "简体中文"
		},
		{
			value: "zh-TW",
			label: "繁體中文"
		},
		{
			value: "en",
			label: "English"
		},
		{
			value: "ja",
			label: "日本語"
		},
		{
			value: "ko",
			label: "한국어"
		},
		{
			value: "ru",
			label: "Русский"
		},
		{
			value: "de",
			label: "Deutsch"
		},
		{
			value: "fr",
			label: "Français"
		}
	]
}];
const previewSettingsFields = [
	enablePreviewField,
	{
		key: "enableAnimePreview",
		kind: "boolean",
		group: "preview",
		label: "settings_field_enableAnimePreview_label",
		description: "settings_field_enableAnimePreview_desc",
		defaultValue: true
	},
	{
		key: "ugoiraDownloadFormat",
		kind: "select",
		group: "preview",
		label: "settings_field_ugoiraDownloadFormat_label",
		description: "settings_field_ugoiraDownloadFormat_desc",
		defaultValue: "gif",
		options: [{
			value: "gif",
			label: "settings_option_ugoiraFormatGif"
		}, {
			value: "apng",
			label: "settings_option_ugoiraFormatApng"
		}]
	},
	hoverDelayField,
	{
		key: "linkBlank",
		kind: "boolean",
		group: "preview",
		label: "settings_field_linkBlank_label",
		description: "settings_field_linkBlank_desc",
		defaultValue: true
	},
	holdDelayField,
	overlayDelayField,
	downloadNoticeField,
	showFavoriteCountField,
	favoriteColorTiersField,
	autoFavoriteOnDownloadField,
	longImageAspectRatioField
];
const sortSettingsFields = [
	{
		key: "pageCount",
		kind: "number",
		group: "settings_group_sort",
		label: "settings_field_pageCount_label",
		description: "settings_field_pageCount_desc",
		defaultValue: 2,
		min: 1,
		integer: true,
		unit: "settings_unit_pages"
	},
	{
		key: "favFilter",
		kind: "number",
		group: "settings_group_sort",
		label: "settings_field_favFilter_label",
		description: "settings_field_favFilter_desc",
		defaultValue: 500,
		min: 0,
		integer: true,
		unit: "settings_unit_bookmarks"
	},
	{
		key: "orderType",
		kind: "select",
		group: "settings_group_sort",
		label: "settings_field_orderType_label",
		description: "settings_field_orderType_desc",
		defaultValue: "bookmark",
		options: [{
			value: "bookmark",
			label: "settings_option_orderByBookmark"
		}, {
			value: "date",
			label: "settings_option_orderByDate"
		}]
	},
	{
		key: "aiFilter",
		kind: "boolean",
		group: "settings_group_sort",
		label: "settings_field_aiFilter_label",
		description: "settings_field_aiFilter_desc",
		defaultValue: false
	},
	{
		key: "aiAssistedFilter",
		kind: "boolean",
		group: "settings_group_sort",
		label: "settings_field_aiAssistedFilter_label",
		description: "settings_field_aiAssistedFilter_desc",
		defaultValue: false
	},
	{
		key: "hideFavorite",
		kind: "boolean",
		group: "settings_group_sort",
		label: "settings_field_hideFavorite_label",
		description: "settings_field_hideFavorite_desc",
		defaultValue: true
	},
	{
		key: "hideByTag",
		kind: "boolean",
		group: "settings_group_sort",
		label: "settings_field_hideByTag_label",
		description: "settings_field_hideByTag_desc",
		defaultValue: false
	},
	{
		key: "hideByTagList",
		kind: "text",
		group: "settings_group_sort",
		label: "settings_field_hideByTagList_label",
		description: "settings_field_hideByTagList_desc",
		defaultValue: "",
		placeholder: "settings_field_hideByTagList_placeholder"
	}
];
const localTagsSettingsFields = [
	{
		key: "enableLocalTags",
		kind: "boolean",
		group: "settings_group_localTags",
		label: "settings_field_enableLocalTags_label",
		description: "settings_field_enableLocalTags_desc",
		defaultValue: true
	},
	{
		key: "localTagPopoverShowDelayMs",
		kind: "number",
		group: "settings_group_localTags",
		label: "settings_field_localTagPopoverShowDelayMs_label",
		description: "settings_field_localTagPopoverShowDelayMs_desc",
		defaultValue: 200,
		min: 0,
		unit: "settings_unit_ms"
	},
	{
		key: "localTagPopoverHideDelayMs",
		kind: "number",
		group: "settings_group_localTags",
		label: "settings_field_localTagPopoverHideDelayMs_label",
		description: "settings_field_localTagPopoverHideDelayMs_desc",
		defaultValue: 180,
		min: 0,
		unit: "settings_unit_ms"
	}
];
const cacheSettingsFields = [
	{
		key: "previewPreloadCount",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_previewPreloadCount_label",
		description: "settings_field_previewPreloadCount_desc",
		defaultValue: 5,
		min: 1,
		integer: true,
		unit: "settings_unit_images"
	},
	{
		key: "previewCacheMaxEntries",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_previewCacheMaxEntries_label",
		description: "settings_field_previewCacheMaxEntries_desc",
		defaultValue: 100,
		min: 1,
		integer: true,
		unit: "settings_unit_entries"
	},
	{
		key: "previewDetailsMaxStaleMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_previewDetailsMaxStaleMs_label",
		description: "settings_field_previewDetailsMaxStaleMs_desc",
		defaultValue: 864e5,
		exclusiveMin: 0,
		scale: 36e5,
		unit: "settings_unit_hour"
	},
	{
		key: "illustrationMutableCacheTtlMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_illustrationMutableCacheTtlMs_label",
		description: "settings_field_illustrationMutableCacheTtlMs_desc",
		defaultValue: 216e5,
		exclusiveMin: 0,
		scale: 36e5,
		unit: "settings_unit_hour"
	},
	{
		key: "illustrationStaticCacheTtlMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_illustrationStaticCacheTtlMs_label",
		description: "settings_field_illustrationStaticCacheTtlMs_desc",
		defaultValue: 2592e6,
		exclusiveMin: 0,
		scale: 864e5,
		unit: "settings_unit_day"
	},
	{
		key: "illustrationCacheMaxEntries",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_illustrationCacheMaxEntries_label",
		description: "settings_field_illustrationCacheMaxEntries_desc",
		defaultValue: 5e3,
		min: 1,
		integer: true,
		unit: "settings_unit_entries"
	},
	{
		key: "newIllustrationNoCacheMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_newIllustrationNoCacheMs_label",
		description: "settings_field_newIllustrationNoCacheMs_desc",
		defaultValue: 432e5,
		exclusiveMin: 0,
		scale: 36e5,
		unit: "settings_unit_hour"
	},
	{
		key: "illustPagesCacheTtlMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_illustPagesCacheTtlMs_label",
		description: "settings_field_illustPagesCacheTtlMs_desc",
		defaultValue: 6048e5,
		exclusiveMin: 0,
		scale: 864e5,
		unit: "settings_unit_day"
	},
	{
		key: "illustPagesCacheMaxEntries",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_illustPagesCacheMaxEntries_label",
		description: "settings_field_illustPagesCacheMaxEntries_desc",
		defaultValue: 1500,
		min: 1,
		integer: true,
		unit: "settings_unit_entries"
	},
	{
		key: "userIllustrationsCacheTtlMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_userIllustrationsCacheTtlMs_label",
		description: "settings_field_userIllustrationsCacheTtlMs_desc",
		defaultValue: 108e5,
		exclusiveMin: 0,
		scale: 36e5,
		unit: "settings_unit_hour"
	},
	{
		key: "ugoiraCacheTtlMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_ugoiraCacheTtlMs_label",
		description: "settings_field_ugoiraCacheTtlMs_desc",
		defaultValue: 6048e5,
		exclusiveMin: 0,
		scale: 864e5,
		unit: "settings_unit_day"
	},
	{
		key: "ugoiraCacheMaxEntries",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_ugoiraCacheMaxEntries_label",
		description: "settings_field_ugoiraCacheMaxEntries_desc",
		defaultValue: 20,
		min: 1,
		integer: true,
		unit: "settings_unit_works"
	},
	{
		key: "ugoiraCacheMaxBytes",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_ugoiraCacheMaxBytes_label",
		description: "settings_field_ugoiraCacheMaxBytes_desc",
		defaultValue: 67108864,
		exclusiveMin: 0,
		scale: 1048576,
		integer: true,
		unit: "settings_unit_mib"
	},
	{
		key: "localTagMetadataCacheTtlMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_localTagMetadataCacheTtlMs_label",
		description: "settings_field_localTagMetadataCacheTtlMs_desc",
		defaultValue: 2592e6,
		exclusiveMin: 0,
		scale: 864e5,
		unit: "settings_unit_day"
	},
	{
		key: "tagTranslationCacheTtlMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_tagTranslationCacheTtlMs_label",
		description: "settings_field_tagTranslationCacheTtlMs_desc",
		defaultValue: 6048e5,
		exclusiveMin: 0,
		scale: 864e5,
		unit: "settings_unit_day"
	},
	{
		key: "tagTranslationCacheMaxEntries",
		kind: "number",
		section: "advanced",
		group: "settings_group_cache",
		label: "settings_field_tagTranslationCacheMaxEntries_label",
		description: "settings_field_tagTranslationCacheMaxEntries_desc",
		defaultValue: 2e3,
		min: 2,
		integer: true,
		unit: "settings_unit_entries"
	}
];
const sensitiveDownloadFields = createSensitiveDownloadSettings({
	group: "settings_group_download",
	section: "common"
});
const downloadSettingsFields = [
	...sensitiveDownloadFields,
	{
		key: "completedDownloadsMaxEntries",
		kind: "number",
		section: "advanced",
		group: "settings_group_download",
		label: "settings_field_completedDownloadsMaxEntries_label",
		description: "settings_field_completedDownloadsMaxEntries_desc",
		defaultValue: 200,
		min: 1,
		integer: true,
		unit: "settings_unit_entries"
	},
	{
		key: "retryableDownloadsMaxEntries",
		kind: "number",
		section: "advanced",
		group: "settings_group_download",
		label: "settings_field_retryableDownloadsMaxEntries_label",
		description: "settings_field_retryableDownloadsMaxEntries_desc",
		defaultValue: 200,
		min: 1,
		integer: true,
		unit: "settings_unit_entries"
	},
	{
		key: "downloadProgressPersistMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_download",
		label: "settings_field_downloadProgressPersistMs_label",
		description: "settings_field_downloadProgressPersistMs_desc",
		defaultValue: 1e3,
		exclusiveMin: 0,
		scale: 1e3,
		unit: "settings_unit_s"
	},
	{
		key: "downloadStallTimeoutMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_download",
		label: "settings_field_downloadStallTimeoutMs_label",
		description: "settings_field_downloadStallTimeoutMs_desc",
		defaultValue: 3e4,
		exclusiveMin: 0,
		scale: 1e3,
		unit: "settings_unit_s"
	}
];
const networkSettingsFields = [
	{
		key: "requestRetryIntervalMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_network",
		label: "settings_field_requestRetryIntervalMs_label",
		description: "settings_field_requestRetryIntervalMs_desc",
		defaultValue: 1e4,
		min: 1e3,
		scale: 1e3,
		unit: "settings_unit_s"
	},
	{
		key: "requestMaxAttempts",
		kind: "number",
		section: "advanced",
		group: "settings_group_network",
		label: "settings_field_requestMaxAttempts_label",
		description: "settings_field_requestMaxAttempts_desc",
		defaultValue: null,
		min: 1,
		integer: true,
		allowNullUnlimited: true,
		placeholder: "settings_field_requestMaxAttempts_placeholder",
		unit: "settings_unit_times"
	},
	{
		key: "tagRequestTimeoutMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_network",
		label: "settings_field_tagRequestTimeoutMs_label",
		description: "settings_field_tagRequestTimeoutMs_desc",
		defaultValue: 1e4,
		exclusiveMin: 0,
		scale: 1e3,
		unit: "settings_unit_s"
	},
	{
		key: "ugoiraChunkBytes",
		kind: "number",
		section: "advanced",
		group: "settings_group_network",
		label: "settings_field_ugoiraChunkBytes_label",
		description: "settings_field_ugoiraChunkBytes_desc",
		defaultValue: 3e5,
		min: 65536,
		integer: true,
		unit: "settings_unit_bytes"
	},
	{
		key: "ugoiraTrailerBytes",
		kind: "number",
		section: "advanced",
		group: "settings_group_network",
		label: "settings_field_ugoiraTrailerBytes_label",
		description: "settings_field_ugoiraTrailerBytes_desc",
		defaultValue: 3e4,
		min: 22,
		integer: true,
		unit: "settings_unit_bytes"
	}
];
const schedulingSettingsFields = [
	{
		key: "databaseOpenTimeoutMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_scheduling",
		label: "settings_field_databaseOpenTimeoutMs_label",
		description: "settings_field_databaseOpenTimeoutMs_desc",
		defaultValue: 1e4,
		exclusiveMin: 0,
		scale: 1e3,
		unit: "settings_unit_s"
	},
	{
		key: "domProbeIntervalMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_scheduling",
		label: "settings_field_domProbeIntervalMs_label",
		description: "settings_field_domProbeIntervalMs_desc",
		defaultValue: 300,
		exclusiveMin: 0,
		unit: "settings_unit_ms"
	},
	{
		key: "domProbeMaxAttempts",
		kind: "number",
		section: "advanced",
		group: "settings_group_scheduling",
		label: "settings_field_domProbeMaxAttempts_label",
		description: "settings_field_domProbeMaxAttempts_desc",
		defaultValue: 10,
		min: 1,
		integer: true,
		unit: "settings_unit_times"
	},
	{
		key: "localTagRenderDebounceMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_scheduling",
		label: "settings_field_localTagRenderDebounceMs_label",
		description: "settings_field_localTagRenderDebounceMs_desc",
		defaultValue: 100,
		min: 0,
		unit: "settings_unit_ms"
	},
	{
		key: "localTagPersistDelayMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_scheduling",
		label: "settings_field_localTagPersistDelayMs_label",
		description: "settings_field_localTagPersistDelayMs_desc",
		defaultValue: 500,
		min: 0,
		unit: "settings_unit_ms"
	},
	{
		key: "cacheCleanupIdleTimeoutMs",
		kind: "number",
		section: "advanced",
		group: "settings_group_scheduling",
		label: "settings_field_cacheCleanupIdleTimeoutMs_label",
		description: "settings_field_cacheCleanupIdleTimeoutMs_desc",
		defaultValue: 3e3,
		exclusiveMin: 0,
		scale: 1e3,
		unit: "settings_unit_s"
	}
];
const pixivSettingsFields = [
	...generalSettingsFields,
	...previewSettingsFields,
	...downloadSettingsFields,
	...sortSettingsFields,
	...localTagsSettingsFields,
	...cacheSettingsFields,
	...networkSettingsFields,
	...schedulingSettingsFields
];
function validatePixivSettings(value) {
	return value.downloadProgressPersistMs > value.downloadStallTimeoutMs ? { downloadProgressPersistMs: "settings_err_progressExceedsStallTimeout" } : {};
}
function createPixivSettingsSchema(isUnlimited) {
	return composeSettingsSchema(pixivSettingsFields, validatePixivSettings, isUnlimited);
}

// src/adapters/settings.ts
const PIXIV_SETTINGS_NAMESPACE = "pixiv-previewer-l";
const VERSION_STORAGE_KEY = "pixiv-previewer-l.internal.version";
const pixivSettingsSchema = createPixivSettingsSchema((raw) => raw.trim().toLowerCase() === pixivI18n.t("unlimited").toLowerCase());
function createPixivSettingsStore() {
	return createSettingsStore(PIXIV_SETTINGS_NAMESPACE, pixivSettingsSchema);
}
let activeStore;
function getSettingsStore() {
	if (!activeStore) {
		activeStore = createPixivSettingsStore();
		pixivI18n.setLanguage(activeStore.value.language);
		activeStore.subscribe((next, prev) => {
			if (next.language !== prev.language) pixivI18n.setLanguage(next.language);
		});
	}
	return activeStore;
}
function getSettings() {
	return getSettingsStore().value;
}
function subscribeSettings(listener) {
	return getSettingsStore().subscribe(listener);
}
function getStoredVersion() {
	const version = GM_getValues([VERSION_STORAGE_KEY])[VERSION_STORAGE_KEY];
	return typeof version === "string" ? version : void 0;
}
function setStoredVersion(version) {
	GM_setValues({ [VERSION_STORAGE_KEY]: version });
}

// src/adapters/downloads.ts
const PIXIV_DOWNLOADS_NAMESPACE = "pixiv-previewer-l";
function resolvePixivRecordLink(record) {
	if (record.recordLink) return record.recordLink;
	const match = record.filename.match(/^(\d+)(?:-[0-9a-zA-Z]+)?_p(\d+)/);
	if (match) {
		const page = Number(match[2]) + 1;
		return `https://www.pixiv.net/artworks/${match[1]}#${page}`;
	}
	return record.url;
}
const pixivOriginalPath = /^\/img-original\/(.+)\/(\d+_p\d+)\.[a-z0-9]+$/i;
/** 由原图地址推导列表缩略图与悬浮预览地址。 */
function pixivRecordImages(record) {
	if (record.thumbnail) return {
		thumbnail: record.thumbnail,
		preview: record.thumbnail
	};
	let parsed;
	try {
		parsed = new URL(record.url);
	} catch {
		return;
	}
	if (parsed.hostname !== "i.pximg.net") return;
	const match = pixivOriginalPath.exec(parsed.pathname);
	if (!match) return;
	const base = `${match[1]}/${match[2]}`;
	return {
		thumbnail: `https://i.pximg.net/c/360x360_70/img-master/${base}_square1200.jpg`,
		preview: `https://i.pximg.net/c/540x540_70/img-master/${base}_master1200.jpg`
	};
}
function createPixivDownloadManager() {
	return createDownloadManager({
		namespace: PIXIV_DOWNLOADS_NAMESPACE,
		buildRequestOptions: () => ({ headers: { Referer: "https://www.pixiv.net/" } }),
		resolveRecordLink: resolvePixivRecordLink,
		stallTimeoutMs: () => getSettings().downloadStallTimeoutMs,
		progressPersistMs: () => getSettings().downloadProgressPersistMs,
		completedLimit: () => getSettings().completedDownloadsMaxEntries,
		retryableLimit: () => getSettings().retryableDownloadsMaxEntries,
		onDirectoryFallback: (directory) => {
			iLog.w(`Unable to save download to directory "${directory}", falling back to default download directory.`);
		}
	});
}
let activeManager;
function getPixivDownloadManager() {
	activeManager ??= createPixivDownloadManager();
	return activeManager;
}
function createPixivDownloads(host, options) {
	const manager = getPixivDownloadManager();
	mountDownloadPanel(host, manager, pixivI18n, {
		onOpen: options?.onOpen,
		recordImages: pixivRecordImages
	});
	return manager;
}

// ../../packages/core/src/fav-filter/index.ts
function createFavoriteFilter(host, i18n, adapter, page = window) {
	const button = host.addDockButton(i18n.t("hideFavorited"), hideFavoritesIcon);
	let previous;
	const refresh = () => {
		const url = page.location.href;
		if (url === previous) return;
		previous = url;
		button.hidden = !adapter.isSupportedPage(new URL(url));
	};
	const stopUrlChange = onUrlChange(refresh, page);
	button.addEventListener("click", () => {
		refresh();
		if (!button.hidden) adapter.hideFavoritedItems();
	});
	i18n.subscribe(() => labelButton(button, i18n.t("hideFavorited")));
	refresh();
	return stopUrlChange;
}

// src/adapters/fav-filter.ts
function hideFavoritedArtworks(doc = document) {
	const view = doc.defaultView ?? window;
	const itemsToHide = /* @__PURE__ */ new Set();
	for (const svg of doc.querySelectorAll("li svg, div.col-span-2 svg")) {
		const item = svg.closest("li, div.col-span-2");
		if (!item || item.dataset.ppFavHidden === "true" || itemsToHide.has(item)) continue;
		if (view.getComputedStyle(svg).color !== "rgb(255, 64, 96)") continue;
		itemsToHide.add(item);
	}
	for (const item of itemsToHide) {
		item.hidden = true;
		item.style.setProperty("display", "none", "important");
		item.dataset.ppFavHidden = "true";
	}
}
function mountPixivFavoriteFilter(host) {
	createFavoriteFilter(host, pixivI18n, {
		isSupportedPage: () => true,
		hideFavoritedItems: () => hideFavoritedArtworks()
	}, unsafeWindow);
}

// ../../packages/core/src/infra/async.ts
const pause = (ms, signal) => new Promise((resolve, reject) => {
	signal?.throwIfAborted();
	const abort = () => {
		clearTimeout(timer);
		reject(signal?.reason);
	};
	const timer = setTimeout(() => {
		signal?.removeEventListener("abort", abort);
		resolve();
	}, ms);
	signal?.addEventListener("abort", abort, { once: true });
});
const execLimitConcurrentPromises = async (tasks, limit = 48) => {
	const results = [];
	const workerCount = Math.max(1, Math.floor(limit));
	let index = 0;
	const executeNext = async () => {
		if (index >= tasks.length) return;
		const currentIndex = index++;
		results[currentIndex] = await tasks[currentIndex]();
		await executeNext();
	};
	await Promise.all(Array.from({ length: Math.min(workerCount, tasks.length) }, executeNext));
	return results;
};
/**
* 合并同一 key 的并发请求：在 `task` 完成前重复调用会复用同一个 Promise。
*/
const createPendingPromiseCache = () => {
	const pending = /* @__PURE__ */ new Map();
	return { run(key, task) {
		const existing = pending.get(key);
		if (existing) return existing;
		const promise = task().finally(() => {
			if (pending.get(key) === promise) pending.delete(key);
		});
		pending.set(key, promise);
		return promise;
	} };
};
/**
* 让当前调用方响应取消信号，而不中止底层共享的 Promise。
*/
const raceWithSignal = (promise, signal) => {
	if (!signal) return promise;
	if (signal.aborted) return Promise.reject(signal.reason);
	return new Promise((resolve, reject) => {
		const onAbort = () => reject(signal.reason);
		signal.addEventListener("abort", onAbort, { once: true });
		promise.then((value) => {
			signal.removeEventListener("abort", onAbort);
			resolve(value);
		}, (error) => {
			signal.removeEventListener("abort", onAbort);
			reject(error);
		});
	});
};

// src/constants/index.ts
/** 版本号，发生改变时将会弹窗 */
const g_version = "2026.1231.0";
/** 默认设置 */
const g_defaultSettings = pixivSettingsSchema.defaults;
/** 加载中占位图片 */
const g_loadingImage = "https://pp-1252089172.cos.ap-chengdu.myqcloud.com/loading.gif";
/** 排序事件名称 */
const SORT_EVENT_NAME = "PIXIV_PREVIEWER_RUN_SORT";
/** 下一页事件名称 */
const SORT_NEXT_PAGE_EVENT_NAME = "PIXIV_PREVIEWER_JUMP_TO_NEXT_PAGE";
/** 各模块注入的 `<style>` 节点 ID，用于避免重复注入 */
const PREVIEW_STYLE_ID = "pp-preview-styles";
const LOCAL_TAGS_STYLE_ID = "pp-local-tags-styles";
/** R18 标签列表，全小写 */
const R18_TAGS = ["r-18", "r18"];
/** R18G 标签列表，全小写 */
const R18G_TAGS = ["r-18g", "r18g"];
/** AI 辅助标签列表，全小写 */
const AI_ASSISTED_TAGS = [
	"aiイラスト",
	"ai-generated",
	"ai-assisted",
	"ai-shoujo",
	"ai生成",
	"ai輔助",
	"ai辅助",
	"ai加筆",
	"ai加笔",
	"ai绘图",
	"ai繪圖"
];
/** 动图标签列表，全小写 */
const UGOIRA_TAGS = [
	"うごイラ",
	"ugoira",
	"动图",
	"動圖"
];

// src/databases/cache-policy.ts
/** 剩余可用空间比例低于该值时不再写入缓存，避免挤占 Pixiv 自身的存储 */
const MIN_FREE_STORAGE_RATIO = .2;
const isCacheExpired = (cachedAt, maxAgeMs, now) => now - cachedAt > maxAgeMs;
const isWithinNoCacheWindow = (uploadTimestampSec, noCacheWindowMs, now) => now - uploadTimestampSec * 1e3 <= noCacheWindowMs;
const hasEnoughStorageQuota = (quota, usage, requiredBytes, minFreeRatio = MIN_FREE_STORAGE_RATIO) => {
	if (!quota || usage === void 0) return true;
	return quota - usage - requiredBytes > quota * minFreeRatio;
};
/**
* 计算需要淘汰的动图缓存条目 ID：
* 先淘汰过期条目，再按 `lastAccessedAt` 升序（近似 LRU）淘汰直到满足条目与字节上限。
*/
const selectUgoiraEvictionIds = (entries, limits) => {
	const toDelete = [];
	const liveEntries = [];
	let totalCount = 0;
	let totalSize = 0;
	for (const entry of entries) {
		if (isCacheExpired(entry.cacheDate, limits.maxAgeMs, limits.now)) {
			toDelete.push(entry.id);
			continue;
		}
		const size = entry.size ?? 0;
		liveEntries.push({
			id: entry.id,
			size,
			lastAccessedAt: entry.lastAccessedAt ?? entry.cacheDate
		});
		totalCount += 1;
		totalSize += size;
	}
	liveEntries.sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
	for (const entry of liveEntries) {
		if (totalCount <= limits.maxEntries && totalSize <= limits.maxBytes) break;
		toDelete.push(entry.id);
		totalCount -= 1;
		totalSize -= entry.size;
	}
	return toDelete;
};
const isValidUgoiraFrame = (frame) => {
	if (!frame || typeof frame !== "object") return false;
	const candidate = frame;
	return typeof candidate.file === "string" && typeof candidate.delay === "number" && Number.isFinite(candidate.delay) && candidate.delay >= 0 && candidate.blob instanceof Blob;
};
const createIdleCoalescer = (getTimeoutMs, scheduleIdle = (callback, options) => requestIdleCallback(callback, options)) => {
	const scheduled = /* @__PURE__ */ new Set();
	return {
		schedule(key, task) {
			if (scheduled.has(key)) return;
			scheduled.add(key);
			scheduleIdle(() => {
				scheduled.delete(key);
				task();
			}, { timeout: getTimeoutMs() });
		},
		clear(key) {
			if (key === void 0) scheduled.clear();
			else scheduled.delete(key);
		}
	};
};

// src/databases/connection.ts
const INDEX_DB_NAME = "PIXIV_PREVIEWER_L";
/** 5：重建缓存表，作品详情改用账号与作品 ID 组成的缓存键 */
const INDEX_DB_VERSION = 5;
const ILLUSTRATION_DETAILS_CACHE_TABLE_KEY = "illustrationDetailsCache";
const ILLUST_PAGES_CACHE_TABLE_KEY = "illustPagesCache";
const UGOIRA_FRAMES_CACHE_TABLE_KEY = "ugoiraFramesCache";
const STATIC_DATE_INDEX = "staticDate";
const CACHE_DATE_INDEX = "cacheDate";
const LAST_ACCESSED_AT_INDEX = "lastAccessedAt";
const CACHE_TABLE_KEYS = [
	ILLUSTRATION_DETAILS_CACHE_TABLE_KEY,
	ILLUST_PAGES_CACHE_TABLE_KEY,
	UGOIRA_FRAMES_CACHE_TABLE_KEY
];
let dbPromise = null;
let hasLoggedOpenError = false;
const pendingAccessUpdates = /* @__PURE__ */ new Map();
const accessFlushCoalescer = createIdleCoalescer(() => getSettings().cacheCleanupIdleTimeoutMs);
const logTransactionFailure = (message, error, logLevel = "error") => {
	if (logLevel === "warn") iLog.w(message, error);
	else iLog.e(message, error);
};
const openDatabase = () => new Promise((resolve, reject) => {
	if (typeof indexedDB === "undefined") {
		reject(/* @__PURE__ */ new Error("IndexedDB is not available"));
		return;
	}
	let settled = false;
	const settle = (action) => {
		if (settled) return;
		settled = true;
		clearTimeout(timeout);
		action();
	};
	const timeout = setTimeout(() => {
		settle(() => reject(/* @__PURE__ */ new Error("Opening IndexedDB timed out")));
	}, getSettings().databaseOpenTimeoutMs);
	const request = indexedDB.open(INDEX_DB_NAME, INDEX_DB_VERSION);
	request.onupgradeneeded = () => {
		const db = request.result;
		CACHE_TABLE_KEYS.forEach((key) => {
			if (db.objectStoreNames.contains(key)) db.deleteObjectStore(key);
		});
		const detailsStore = db.createObjectStore(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, { keyPath: "cacheKey" });
		detailsStore.createIndex(STATIC_DATE_INDEX, "staticDate");
		detailsStore.createIndex(LAST_ACCESSED_AT_INDEX, "lastAccessedAt");
		const pagesStore = db.createObjectStore(ILLUST_PAGES_CACHE_TABLE_KEY, { keyPath: "id" });
		pagesStore.createIndex(CACHE_DATE_INDEX, "cacheDate");
		pagesStore.createIndex(LAST_ACCESSED_AT_INDEX, "lastAccessedAt");
		const framesStore = db.createObjectStore(UGOIRA_FRAMES_CACHE_TABLE_KEY, { keyPath: "id" });
		framesStore.createIndex(CACHE_DATE_INDEX, "cacheDate");
		framesStore.createIndex(LAST_ACCESSED_AT_INDEX, "lastAccessedAt");
	};
	request.onsuccess = () => {
		const db = request.result;
		iLog.d("Open IndexedDB successfully:", db);
		db.onversionchange = () => {
			db.close();
			dbPromise = null;
		};
		settle(() => resolve(db));
	};
	request.onerror = () => {
		if (!hasLoggedOpenError) {
			hasLoggedOpenError = true;
			iLog.e("An error occurred while requesting IndexedDB", request.error);
		}
		settle(() => reject(request.error ?? /* @__PURE__ */ new Error("Failed to open IndexedDB")));
	};
	request.onblocked = () => {
		iLog.w("IndexedDB upgrade is blocked by another tab, cache disabled.");
		settle(() => reject(/* @__PURE__ */ new Error("IndexedDB upgrade is blocked")));
	};
});
/** 获取数据库连接；打开失败时返回 `null`，所有缓存操作降级为直接回源 */
const getDatabase = () => {
	if (!dbPromise) dbPromise = openDatabase().catch((error) => {
		dbPromise = null;
		throw error;
	});
	return dbPromise.catch((error) => {
		iLog.e("IndexedDB is unavailable, cache is disabled:", error);
		return null;
	});
};
/** 执行单次请求，任何失败都返回 `null` 而不是抛出 */
const runRequest = async (storeName, mode, createRequest) => {
	const db = await getDatabase();
	if (!db) return null;
	return new Promise((resolve) => {
		try {
			const transaction = db.transaction(storeName, mode);
			const request = createRequest(transaction.objectStore(storeName));
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => {
				iLog.e(`IndexedDB request on \`${storeName}\` failed`, request.error);
				resolve(null);
			};
			transaction.onabort = () => {
				iLog.e(`IndexedDB transaction on \`${storeName}\` aborted`, transaction.error);
				resolve(null);
			};
		} catch (error) {
			iLog.e(`IndexedDB transaction on \`${storeName}\` failed`, error);
			resolve(null);
		}
	});
};
/** 执行只读事务查询（如游标聚合），失败时返回 `fallback` */
const runReadOnlyQuery = async (storeName, fallback, query) => {
	const db = await getDatabase();
	if (!db) return fallback;
	return new Promise((resolve) => {
		let settled = false;
		const finish = (value) => {
			if (settled) return;
			settled = true;
			resolve(value);
		};
		try {
			const transaction = db.transaction(storeName, "readonly");
			transaction.onerror = () => finish(fallback);
			transaction.onabort = () => finish(fallback);
			query(transaction.objectStore(storeName), finish);
		} catch {
			finish(fallback);
		}
	});
};
/** 在一个事务中执行多次写入，以事务完成作为成功标志 */
const runTransaction = async (storeName, mutate, options) => {
	const db = await getDatabase();
	if (!db) return false;
	const logLevel = options?.logLevel ?? "error";
	const actionLabel = options?.actionLabel ?? `IndexedDB transaction on \`${storeName}\``;
	return new Promise((resolve) => {
		try {
			const transaction = db.transaction(storeName, "readwrite");
			transaction.oncomplete = () => resolve(true);
			transaction.onerror = () => {
				logTransactionFailure(`${actionLabel} failed`, transaction.error, logLevel);
				resolve(false);
			};
			transaction.onabort = () => {
				logTransactionFailure(`${actionLabel} aborted`, transaction.error, logLevel);
				resolve(false);
			};
			mutate(transaction.objectStore(storeName));
		} catch (error) {
			logTransactionFailure(`${actionLabel} failed`, error, logLevel);
			resolve(false);
		}
	});
};
const flushAccessUpdatesForStore = async (storeName) => {
	const updates = pendingAccessUpdates.get(storeName);
	if (!updates?.size) return;
	pendingAccessUpdates.delete(storeName);
	await runTransaction(storeName, (store) => {
		updates.forEach((accessedAt, id) => {
			const request = store.get(id);
			request.onsuccess = () => {
				const record = request.result;
				if (!record) return;
				if (typeof record.lastAccessedAt === "number" && record.lastAccessedAt >= accessedAt) return;
				store.put({
					...record,
					lastAccessedAt: accessedAt
				});
			};
		});
	});
};
/** 记录缓存命中时间并在空闲期批量回写，避免每次读取都触发写事务 */
const touchCacheAccess = (storeName, id, now = Date.now()) => {
	let updates = pendingAccessUpdates.get(storeName);
	if (!updates) {
		updates = /* @__PURE__ */ new Map();
		pendingAccessUpdates.set(storeName, updates);
	}
	const prev = updates.get(id);
	if (prev === void 0 || prev < now) updates.set(id, now);
	accessFlushCoalescer.schedule(storeName, () => {
		flushAccessUpdatesForStore(storeName);
	});
};
/** 清理尚未落盘的访问时间记录，供删除或清空缓存时调用 */
const clearPendingAccessUpdates = (storeName, ids) => {
	if (!storeName) {
		pendingAccessUpdates.clear();
		return;
	}
	const updates = pendingAccessUpdates.get(storeName);
	if (!updates) return;
	if (!ids) {
		pendingAccessUpdates.delete(storeName);
		return;
	}
	for (const id of ids) updates.delete(id);
	if (!updates.size) pendingAccessUpdates.delete(storeName);
};
/** 立即刷盘指定表的待回写访问时间 */
const flushPendingAccessUpdates = async (storeName) => {
	if (storeName) {
		await flushAccessUpdatesForStore(storeName);
		return;
	}
	await Promise.all(Array.from(pendingAccessUpdates.keys()).map((key) => flushAccessUpdatesForStore(key)));
};
/** 删除指定缓存表中的若干主键，并同步清理待回写访问记录 */
const deleteCacheKeys = (storeName, ids, onDeleteError) => {
	if (!ids.length) return Promise.resolve(true);
	clearPendingAccessUpdates(storeName, ids);
	return runTransaction(storeName, (store) => {
		ids.forEach((id) => {
			const request = store.delete(id);
			if (onDeleteError) request.onerror = () => onDeleteError(id, request.error);
		});
	});
};
/**
* 清理单个缓存表：先按 TTL 索引删除过期记录，再按 `lastAccessedAt` 升序（近似 LRU）淘汰超限记录。
*/
const pruneCacheTable = async (storeName, ttlIndexName, maxAge, maxEntries, onlyOverflow = false) => {
	await flushPendingAccessUpdates(storeName);
	const cutoff = Date.now() - maxAge;
	await runTransaction(storeName, (store) => {
		const pruneOverflow = () => {
			const countRequest = store.count();
			countRequest.onsuccess = () => {
				let overLimit = Math.max(0, countRequest.result - maxEntries);
				if (overLimit <= 0) return;
				const lruCursorRequest = store.index(LAST_ACCESSED_AT_INDEX).openKeyCursor();
				lruCursorRequest.onsuccess = () => {
					const cursor = lruCursorRequest.result;
					if (!cursor || overLimit <= 0) return;
					overLimit -= 1;
					store.delete(cursor.primaryKey);
					cursor.continue();
				};
			};
		};
		if (onlyOverflow) pruneOverflow();
		else {
			const ttlCursorRequest = store.index(ttlIndexName).openKeyCursor(IDBKeyRange.upperBound(cutoff));
			ttlCursorRequest.onsuccess = () => {
				const cursor = ttlCursorRequest.result;
				if (!cursor) {
					pruneOverflow();
					return;
				}
				store.delete(cursor.primaryKey);
				cursor.continue();
			};
		}
	}, {
		logLevel: "warn",
		actionLabel: `Pruning \`${storeName}\``
	});
};
/** 清空指定缓存表 */
const clearCacheTables = async (storeNames) => {
	storeNames.forEach((storeName) => clearPendingAccessUpdates(storeName));
	return (await Promise.all(storeNames.map((storeName) => runTransaction(storeName, (store) => {
		store.clear();
	})))).every(Boolean);
};
/** 统计指定缓存表的条目数 */
const countCacheTable = async (storeNames) => {
	const counts = await Promise.all(storeNames.map((storeName) => runRequest(storeName, "readonly", (store) => store.count())));
	return Object.fromEntries(storeNames.map((storeName, index) => [storeName, counts[index] ?? 0]));
};

// src/databases/illustration-cache.ts
const DETAIL_WRITE_BATCH_DELAY_MS = 200;
const DETAIL_WRITE_BATCH_MAX_SIZE = 30;
const pendingDetailsBatch = /* @__PURE__ */ new Map();
let detailsBatchTimer = null;
let detailsCacheGeneration = 0;
let pagehideFlushRegistered$1 = false;
const pruneIllustrationCache = (store, onlyOverflow = false) => {
	const settings = getSettings();
	if (store === "illustrationDetailsCache") return pruneCacheTable(store, STATIC_DATE_INDEX, settings.illustrationStaticCacheTtlMs, settings.illustrationCacheMaxEntries, onlyOverflow);
	return pruneCacheTable(store, CACHE_DATE_INDEX, settings.illustPagesCacheTtlMs, settings.illustPagesCacheMaxEntries, onlyOverflow);
};
const overflowCheckCoalescer = createIdleCoalescer(() => getSettings().cacheCleanupIdleTimeoutMs);
const scheduleOverflowCheck = (store) => {
	overflowCheckCoalescer.schedule(store, () => {
		pruneIllustrationCache(store, true);
	});
};
const ensurePagehideFlushListener$1 = () => {
	if (pagehideFlushRegistered$1 || typeof window === "undefined") return;
	pagehideFlushRegistered$1 = true;
	window.addEventListener("pagehide", () => {
		flushIllustrationDetailsCache();
	});
};
/** 立即把微批队列中的作品详情写入 IndexedDB */
const flushIllustrationDetailsCache = async () => {
	if (detailsBatchTimer !== null) {
		clearTimeout(detailsBatchTimer);
		detailsBatchTimer = null;
	}
	if (!pendingDetailsBatch.size) return true;
	const batch = Array.from(pendingDetailsBatch.values());
	pendingDetailsBatch.clear();
	return writeIllustrationDetailsBatch(batch);
};
/** 丢弃尚未落盘的作品详情微批队列，供“清除缓存”使用 */
const discardPendingIllustrationDetailsCache = () => {
	detailsCacheGeneration += 1;
	if (detailsBatchTimer !== null) {
		clearTimeout(detailsBatchTimer);
		detailsBatchTimer = null;
	}
	pendingDetailsBatch.clear();
};
/** 将作品详情加入微批队列，合并排序或连续预览时的多次单条写入 */
const enqueueIllustrationDetailsCache = (cacheKey, illustration) => {
	pendingDetailsBatch.set(cacheKey, {
		cacheKey,
		details: { ...illustration }
	});
	if (pendingDetailsBatch.size >= DETAIL_WRITE_BATCH_MAX_SIZE) {
		flushIllustrationDetailsCache();
		return;
	}
	if (detailsBatchTimer !== null) return;
	ensurePagehideFlushListener$1();
	detailsBatchTimer = setTimeout(() => {
		flushIllustrationDetailsCache();
	}, DETAIL_WRITE_BATCH_DELAY_MS);
};
const writeIllustrationDetailsBatch = async (items, now = Date.now()) => {
	const { newIllustrationNoCacheMs } = getSettings();
	const cacheable = items.filter(({ details }) => !isWithinNoCacheWindow(details.uploadTimestamp, newIllustrationNoCacheMs, now));
	if (!cacheable.length) return true;
	const generation = detailsCacheGeneration;
	const saved = await runTransaction(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, (store) => {
		if (generation !== detailsCacheGeneration) return;
		cacheable.forEach(({ cacheKey, details: illustration, dirty }) => {
			const request = store.get(cacheKey);
			request.onsuccess = () => {
				const existing = request.result;
				const entry = {
					...illustration,
					cacheKey,
					staticDate: existing?.staticDate ?? now,
					cacheDate: dirty ? 0 : now,
					lastAccessedAt: now
				};
				const putRequest = store.put(entry);
				putRequest.onerror = () => {
					iLog.e(`An error occurred while caching illustration details of ${illustration.id}`, putRequest.error);
				};
			};
			request.onerror = () => {
				iLog.e(`An error occurred while reading cached details of illustration ${illustration.id}`, request.error);
			};
		});
	});
	if (saved && generation === detailsCacheGeneration) scheduleOverflowCheck(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY);
	return saved;
};
/** 读取作品详情缓存。静态字段超过有效期时删除缓存并返回 `null` */
const getCachedIllustrationDetails = async (cacheKey, now = Date.now(), mutableMaxAge = getSettings().illustrationMutableCacheTtlMs) => {
	const queued = pendingDetailsBatch.get(cacheKey);
	if (queued) return {
		details: { ...queued.details },
		mutableFresh: !queued.dirty
	};
	const { illustrationStaticCacheTtlMs } = getSettings();
	const entry = await runRequest(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, "readonly", (store) => store.get(cacheKey));
	if (!entry) return null;
	if (isCacheExpired(entry.staticDate, illustrationStaticCacheTtlMs, now)) {
		deleteCachedIllustrationDetails([cacheKey]);
		return null;
	}
	touchCacheAccess(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, cacheKey, now);
	return {
		details: stripCacheMetadata(entry),
		mutableFresh: !isCacheExpired(entry.cacheDate, mutableMaxAge, now)
	};
};
/** 移除只用于缓存管理的时间字段，避免泄露到业务数据中 */
const stripCacheMetadata = (entry) => {
	const details = { ...entry };
	delete details.cacheKey;
	delete details.staticDate;
	delete details.cacheDate;
	delete details.lastAccessedAt;
	return details;
};
/**
* 收藏状态变更后原地更新缓存中的 `bookmarkId` 并将 `cacheDate` 标脏，
* 保留静态字段与 stale-if-error 兜底能力。
*/
const patchCachedIllustrationBookmark = async (cacheKey, bookmarkId) => {
	const queued = pendingDetailsBatch.get(cacheKey);
	if (queued) {
		const next = { ...queued.details };
		if (bookmarkId) next.bookmarkId = bookmarkId;
		else delete next.bookmarkId;
		pendingDetailsBatch.set(cacheKey, {
			cacheKey,
			details: next,
			dirty: true
		});
	}
	return runTransaction(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, (store) => {
		const request = store.get(cacheKey);
		request.onsuccess = () => {
			const existing = request.result;
			if (!existing) return;
			const next = {
				...existing,
				cacheDate: 0
			};
			if (bookmarkId) next.bookmarkId = bookmarkId;
			else delete next.bookmarkId;
			const putRequest = store.put(next);
			putRequest.onerror = () => {
				iLog.w(`An error occurred while patching cached bookmark of illustration ${existing.id}`, putRequest.error);
			};
		};
	});
};
const deleteCachedIllustrationDetails = (ids) => {
	if (!ids.length) return Promise.resolve(true);
	for (const id of ids) pendingDetailsBatch.delete(id);
	return deleteCacheKeys(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY, ids, (id, error) => {
		iLog.w(`An error occurred while deleting cached details of illustration ${id}`, error);
	});
};
/** 缓存作品分页信息（图片访问链接与原始尺寸） */
const cacheIllustPages = async (id, pages, now = Date.now()) => {
	const saved = await runTransaction(ILLUST_PAGES_CACHE_TABLE_KEY, (store) => {
		const entry = {
			id,
			...pages,
			cacheDate: now,
			lastAccessedAt: now
		};
		const request = store.put(entry);
		request.onerror = () => {
			iLog.e(`An error occurred while caching pages of illust ${id}`, request.error);
		};
	});
	if (saved) scheduleOverflowCheck(ILLUST_PAGES_CACHE_TABLE_KEY);
	return saved;
};
/** 读取作品分页信息缓存，过期时删除 */
const getCachedIllustPages = async (id, now = Date.now()) => {
	const { illustPagesCacheTtlMs } = getSettings();
	const entry = await runRequest(ILLUST_PAGES_CACHE_TABLE_KEY, "readonly", (store) => store.get(id));
	if (!entry) return null;
	if (isCacheExpired(entry.cacheDate, illustPagesCacheTtlMs, now)) {
		deleteCacheKeys(ILLUST_PAGES_CACHE_TABLE_KEY, [id]);
		return null;
	}
	touchCacheAccess(ILLUST_PAGES_CACHE_TABLE_KEY, id, now);
	return {
		regularUrls: entry.regularUrls,
		originalUrls: entry.originalUrls,
		widths: entry.widths,
		heights: entry.heights
	};
};
/** 清理过期的作品详情与分页缓存 */
const pruneIllustrationCaches = async () => {
	await flushIllustrationDetailsCache();
	await Promise.all([pruneIllustrationCache(ILLUSTRATION_DETAILS_CACHE_TABLE_KEY), pruneIllustrationCache(ILLUST_PAGES_CACHE_TABLE_KEY)]);
};

// src/databases/ugoira-cache.ts
const ugoiraPruneCoalescer = createIdleCoalescer(() => getSettings().cacheCleanupIdleTimeoutMs);
const scheduleUgoiraPrune = () => {
	ugoiraPruneCoalescer.schedule(UGOIRA_FRAMES_CACHE_TABLE_KEY, () => {
		pruneUgoiraFrameCache();
	});
};
const sumFrameSize = (frames) => frames.reduce((total, frame) => total + frame.blob.size, 0);
/** 存储空间是否足够写入新的动图帧缓存 */
const hasEnoughStorage = async (size) => {
	try {
		const estimate = await navigator.storage?.estimate?.();
		return hasEnoughStorageQuota(estimate?.quota, estimate?.usage, size);
	} catch {
		return true;
	}
};
/** 读取缓存的动图帧，过期或损坏时返回 `null` */
const getCachedUgoiraFrames = async (id, now = Date.now()) => {
	const { ugoiraCacheTtlMs } = getSettings();
	const entry = await runRequest(UGOIRA_FRAMES_CACHE_TABLE_KEY, "readonly", (store) => store.get(id));
	if (!entry?.frames?.length) return null;
	if (isCacheExpired(entry.cacheDate, ugoiraCacheTtlMs, now)) {
		deleteCacheKeys(UGOIRA_FRAMES_CACHE_TABLE_KEY, [id]);
		return null;
	}
	if (!entry.frames.every(isValidUgoiraFrame)) {
		iLog.w(`Cached ugoira frames of ${id} are corrupted, dropping them.`);
		deleteCacheKeys(UGOIRA_FRAMES_CACHE_TABLE_KEY, [id]);
		return null;
	}
	touchCacheAccess(UGOIRA_FRAMES_CACHE_TABLE_KEY, id, now);
	return { frames: entry.frames };
};
/** 缓存动图帧。空间不足或数据超出容量上限时跳过缓存 */
const cacheUgoiraFrames = async (id, data) => {
	const size = sumFrameSize(data);
	if (!data.length || size > getSettings().ugoiraCacheMaxBytes) return false;
	if (!await hasEnoughStorage(size)) return false;
	const now = Date.now();
	const cached = await runTransaction(UGOIRA_FRAMES_CACHE_TABLE_KEY, (store) => {
		const entry = {
			id,
			frames: data,
			size,
			cacheDate: now,
			lastAccessedAt: now
		};
		const request = store.put(entry);
		request.onerror = () => {
			iLog.w(`Failed to cache ugoira frames of ${id}:`, request.error);
		};
	});
	if (cached) scheduleUgoiraPrune();
	return cached;
};
/**
* 清理动图帧缓存：先删除过期条目，再按 `lastAccessedAt` 升序（近似 LRU）删除直到满足条目与字节上限。
* Blob 在 IndexedDB 中是惰性引用，读取时不会真正加载字节。
*/
const pruneUgoiraFrameCache = async () => {
	await flushPendingAccessUpdates(UGOIRA_FRAMES_CACHE_TABLE_KEY);
	const { ugoiraCacheTtlMs, ugoiraCacheMaxEntries, ugoiraCacheMaxBytes } = getSettings();
	const now = Date.now();
	await runTransaction(UGOIRA_FRAMES_CACHE_TABLE_KEY, (store) => {
		const request = store.index(CACHE_DATE_INDEX).openCursor();
		const entries = [];
		request.onsuccess = () => {
			const cursor = request.result;
			if (!cursor) {
				const evictionIds = selectUgoiraEvictionIds(entries, {
					maxAgeMs: ugoiraCacheTtlMs,
					maxEntries: ugoiraCacheMaxEntries,
					maxBytes: ugoiraCacheMaxBytes,
					now
				});
				for (const id of evictionIds) store.delete(id);
				return;
			}
			const value = cursor.value;
			entries.push({
				id: value.id,
				size: value.size ?? 0,
				cacheDate: value.cacheDate,
				lastAccessedAt: value.lastAccessedAt
			});
			cursor.continue();
		};
		request.onerror = () => {
			iLog.w("Failed to read ugoira frames cache:", request.error);
		};
	}, {
		logLevel: "warn",
		actionLabel: "Pruning ugoira frames cache"
	});
};
/** 统计动图帧缓存的条目数与占用字节数 */
const getUgoiraFrameCacheStats = async () => runReadOnlyQuery(UGOIRA_FRAMES_CACHE_TABLE_KEY, {
	count: 0,
	bytes: 0
}, (store, finish) => {
	const request = store.openCursor();
	let count = 0;
	let bytes = 0;
	request.onsuccess = () => {
		const cursor = request.result;
		if (!cursor) {
			finish({
				count,
				bytes
			});
			return;
		}
		const entry = cursor.value;
		count += 1;
		bytes += entry.size ?? 0;
		cursor.continue();
	};
	request.onerror = () => finish({
		count: 0,
		bytes: 0
	});
});

// src/features/apng.ts
const PNG_SIGNATURE = new Uint8Array([
	137,
	80,
	78,
	71,
	13,
	10,
	26,
	10
]);
const CRC_TABLE = (() => {
	const table = /* @__PURE__ */ new Uint32Array(256);
	for (let index = 0; index < table.length; index += 1) {
		let value = index;
		for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ value >>> 1 : value >>> 1;
		table[index] = value >>> 0;
	}
	return table;
})();
function crc32(data) {
	let crc = 0xffffffff;
	for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 255] ^ crc >>> 8;
	return (crc ^ 0xffffffff) >>> 0;
}
function readUint32(data, offset) {
	return (data[offset] << 24 | data[offset + 1] << 16 | data[offset + 2] << 8 | data[offset + 3]) >>> 0;
}
function writeUint32(data, offset, value) {
	data[offset] = value >>> 24 & 255;
	data[offset + 1] = value >>> 16 & 255;
	data[offset + 2] = value >>> 8 & 255;
	data[offset + 3] = value & 255;
}
function writeUint16(data, offset, value) {
	data[offset] = value >>> 8 & 255;
	data[offset + 1] = value & 255;
}
function concatBytes(parts) {
	const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
	let offset = 0;
	for (const part of parts) {
		result.set(part, offset);
		offset += part.length;
	}
	return result;
}
function createChunk(type, data) {
	const typeBytes = new TextEncoder().encode(type);
	const chunk = new Uint8Array(12 + data.length);
	writeUint32(chunk, 0, data.length);
	chunk.set(typeBytes, 4);
	chunk.set(data, 8);
	writeUint32(chunk, 8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
	return chunk;
}
function parsePng(data) {
	if (data.length < PNG_SIGNATURE.length) return null;
	for (let index = 0; index < PNG_SIGNATURE.length; index += 1) if (data[index] !== PNG_SIGNATURE[index]) return null;
	let offset = PNG_SIGNATURE.length;
	let ihdr;
	const idat = [];
	while (offset + 12 <= data.length) {
		const length = readUint32(data, offset);
		const end = offset + 12 + length;
		if (end > data.length) return null;
		const type = String.fromCharCode(data[offset + 4], data[offset + 5], data[offset + 6], data[offset + 7]);
		const chunkData = data.subarray(offset + 8, offset + 8 + length);
		if (type === "IHDR") {
			if (chunkData[9] === 3) return null;
			ihdr = chunkData.slice();
		} else if (type === "tRNS") return null;
		else if (type === "IDAT") idat.push(chunkData);
		else if (type === "IEND") break;
		offset = end;
	}
	if (!ihdr || !idat.length) return null;
	return {
		ihdr,
		idat: concatBytes(idat)
	};
}
function sameIhdr(left, right) {
	return left.length === right.length && left.every((value, index) => value === right[index]);
}
/**
* 将尺寸与 PNG 头一致的帧组装为无限循环的 APNG。
* 任一帧无法直接复用或 IHDR 不一致时抛错，调用方应改用重编码路径。
*/
function buildApng(frames) {
	if (!frames[0]) throw new Error("No frames for APNG");
	const parsed = frames.map(({ data }) => parsePng(data));
	const first = parsed[0];
	if (!first) throw new Error("The first APNG frame requires re-encoding");
	if (!parsed.every((png) => png !== null && sameIhdr(png.ihdr, first.ihdr))) throw new Error("APNG frames must share the same PNG header");
	const width = readUint32(first.ihdr, 0);
	const height = readUint32(first.ihdr, 4);
	const parts = [PNG_SIGNATURE.slice(), createChunk("IHDR", first.ihdr)];
	const animationControl = /* @__PURE__ */ new Uint8Array(8);
	writeUint32(animationControl, 0, frames.length);
	writeUint32(animationControl, 4, 0);
	parts.push(createChunk("acTL", animationControl));
	let sequence = 0;
	frames.forEach(({ delay }, index) => {
		const png = parsed[index];
		const frameControl = /* @__PURE__ */ new Uint8Array(26);
		writeUint32(frameControl, 0, sequence++);
		writeUint32(frameControl, 4, width);
		writeUint32(frameControl, 8, height);
		writeUint32(frameControl, 12, 0);
		writeUint32(frameControl, 16, 0);
		writeUint16(frameControl, 20, Math.min(65535, Math.max(1, Math.round(delay))));
		writeUint16(frameControl, 22, 1e3);
		parts.push(createChunk("fcTL", frameControl));
		if (index === 0) parts.push(createChunk("IDAT", png.idat));
		else {
			const frameData = new Uint8Array(4 + png.idat.length);
			writeUint32(frameData, 0, sequence++);
			frameData.set(png.idat, 4);
			parts.push(createChunk("fdAT", frameData));
		}
	});
	parts.push(createChunk("IEND", /* @__PURE__ */ new Uint8Array(0)));
	return concatBytes(parts);
}

// ../../packages/core/src/infra/cache.ts
/**
* 为 `GM_getValues` 一类全量反序列化的读取提供内存缓存。
* 调用 `invalidate()` 后下次读取会重新从存储加载。
*/
const createReadThroughCache = (read) => {
	let cached;
	let valid = false;
	const load = () => {
		if (!valid) {
			cached = read();
			valid = true;
		}
		return cached;
	};
	return {
		get: load,
		/** 直接修改缓存值（调用方负责持久化） */
		peek: load,
		invalidate() {
			valid = false;
		}
	};
};

// src/utils/tags.ts
const LOCAL_TAGS_KEY = "PIXIV_PREVIEWER_L_LOCAL_TAGS";
const LOCAL_TAG_TRANSLATIONS_KEY = "PIXIV_PREVIEWER_L_TAG_TRANSLATIONS";
const emptyLocalTagState = () => ({
	tags: [],
	autoSort: false
});
const emptyTagTranslationState = () => ({ translations: {} });
const pendingEdits = [];
const pendingTranslationEdits = [];
const readLocalTagState = () => GM_getValues({ [LOCAL_TAGS_KEY]: emptyLocalTagState() })[LOCAL_TAGS_KEY];
const readTagTranslationState = () => {
	const raw = GM_getValues({ [LOCAL_TAG_TRANSLATIONS_KEY]: emptyTagTranslationState() })[LOCAL_TAG_TRANSLATIONS_KEY];
	return { translations: raw?.translations && typeof raw.translations === "object" ? { ...raw.translations } : {} };
};
const localTagState = createReadThroughCache(() => {
	const state = readLocalTagState();
	for (const edit of pendingEdits) edit(state);
	return state;
});
let tagTranslationGmSubscribed = false;
const ensureTagTranslationGmListener = () => {
	if (tagTranslationGmSubscribed) return;
	tagTranslationGmSubscribed = true;
	if (typeof GM_addValueChangeListener === "function") GM_addValueChangeListener(LOCAL_TAG_TRANSLATIONS_KEY, (_key, _oldValue, _newValue, remote) => {
		if (remote) tagTranslationState.invalidate();
	});
};
const tagTranslationState = createReadThroughCache(() => {
	ensureTagTranslationGmListener();
	const state = readTagTranslationState();
	for (const edit of pendingTranslationEdits) edit(state);
	return state;
});
let persistTimer = null;
let translationPersistTimer = null;
let persistSettingsSubscribed = false;
let pagehideFlushRegistered = false;
const ensurePagehideFlushListener = () => {
	if (pagehideFlushRegistered || typeof window === "undefined") return;
	pagehideFlushRegistered = true;
	window.addEventListener("pagehide", () => {
		flushLocalTagState();
		flushTagTranslationState();
	});
};
const ensurePersistSettingsListener = () => {
	if (persistSettingsSubscribed) return;
	persistSettingsSubscribed = true;
	subscribeSettings((next, prev) => {
		if (next.localTagPersistDelayMs === prev.localTagPersistDelayMs) return;
		if (persistTimer !== null) {
			if (next.localTagPersistDelayMs === 0) flushLocalTagState();
			else {
				clearTimeout(persistTimer);
				persistTimer = null;
				schedulePersist();
			}
		}
		if (translationPersistTimer !== null) {
			if (next.localTagPersistDelayMs === 0) flushTagTranslationState();
			else {
				clearTimeout(translationPersistTimer);
				translationPersistTimer = null;
				scheduleTranslationPersist();
			}
		}
	});
};
/** 延迟批量落盘，合并同一轮操作中的多次写入 */
const schedulePersist = () => {
	ensurePersistSettingsListener();
	ensurePagehideFlushListener();
	if (persistTimer !== null) return;
	persistTimer = setTimeout(flushLocalTagState, getSettings().localTagPersistDelayMs);
};
/** 延迟批量落盘标签翻译，避免批量翻译时反复全量序列化写回 GM 存储 */
const scheduleTranslationPersist = () => {
	ensurePersistSettingsListener();
	ensurePagehideFlushListener();
	if (translationPersistTimer !== null) return;
	translationPersistTimer = setTimeout(flushTagTranslationState, getSettings().localTagPersistDelayMs);
};
/** 在浏览器锁内把待提交操作应用到最新的存储状态。 */
const flushLocalTagState = async () => {
	if (persistTimer !== null) {
		clearTimeout(persistTimer);
		persistTimer = null;
	}
	if (!pendingEdits.length) return true;
	try {
		await navigator.locks.request(LOCAL_TAGS_KEY, async () => {
			if (!pendingEdits.length) return;
			const state = readLocalTagState();
			let changed = false;
			for (const edit of pendingEdits) if (edit(state)) changed = true;
			if (changed) GM_setValues({ [LOCAL_TAGS_KEY]: state });
			pendingEdits.length = 0;
			localTagState.invalidate();
		});
		return true;
	} catch (error) {
		iLog.e("Failed to save local tags:", error);
		return false;
	}
};
/** 在浏览器锁内把待提交的标签翻译写入应用到最新的存储状态。 */
const flushTagTranslationState = async () => {
	ensureTagTranslationGmListener();
	if (translationPersistTimer !== null) {
		clearTimeout(translationPersistTimer);
		translationPersistTimer = null;
	}
	if (!pendingTranslationEdits.length) return;
	try {
		await navigator.locks.request(LOCAL_TAG_TRANSLATIONS_KEY, () => {
			if (!pendingTranslationEdits.length) return;
			const state = readTagTranslationState();
			let changed = false;
			for (const edit of pendingTranslationEdits) if (edit(state)) changed = true;
			if (changed) GM_setValues({ [LOCAL_TAG_TRANSLATIONS_KEY]: state });
			pendingTranslationEdits.length = 0;
			tagTranslationState.invalidate();
		});
	} catch (error) {
		iLog.e("Failed to update tag translation cache:", error);
	}
};
const invalidateLocalTagState = () => localTagState.invalidate();
const editLocalTags = (edit) => {
	if (!edit(getLocalTagState())) return;
	pendingEdits.push(edit);
	schedulePersist();
};
const editLocalTag = (tag, edit) => {
	editLocalTags(({ tags }) => {
		const item = tags.find((entry) => entry.tag === tag);
		return item ? edit(item) : false;
	});
};
const getLocalTagState = () => localTagState.get();
const getLocalTag = (tag) => getLocalTagState().tags.find((item) => item.tag === tag);
const hasLocalTag = (tag) => getLocalTagState().tags.some((item) => item.tag === tag);
const recordLocalTagTotal = (tag, total) => {
	if (!Number.isFinite(total) || total < 0) return;
	editLocalTag(tag, (item) => {
		if (item.lastTotal === total) return false;
		item.lastTotal = total;
		return true;
	});
};
const getCachedLocalTagDetails = (tag) => {
	const metadata = getLocalTag(tag)?.metadata;
	if (!metadata) return;
	const age = Date.now() - metadata.cachedAt;
	if (age >= 0 && age < getSettings().localTagMetadataCacheTtlMs) return metadata.details;
	editLocalTag(tag, (item) => {
		if (item.metadata?.cachedAt !== metadata.cachedAt) return false;
		delete item.metadata;
		return true;
	});
};
const cacheLocalTagDetails = (tag, details) => {
	const metadata = {
		details,
		cachedAt: Date.now()
	};
	editLocalTag(tag, (item) => {
		if (item.metadata && item.metadata.cachedAt > metadata.cachedAt) return false;
		item.metadata = metadata;
		return true;
	});
};
/** 清理所有本地标签中已过期的详情缓存 */
const pruneLocalTagMetadataCache = async () => {
	const ttl = getSettings().localTagMetadataCacheTtlMs;
	const now = Date.now();
	editLocalTags(({ tags }) => {
		let changed = false;
		for (const item of tags) {
			if (!item.metadata) continue;
			const age = now - item.metadata.cachedAt;
			if (age < 0 || age >= ttl) {
				delete item.metadata;
				changed = true;
			}
		}
		return changed;
	});
	await flushLocalTagState();
};
const getSortedLocalTags = () => {
	const { tags, autoSort } = getLocalTagState();
	return autoSort ? tags.slice().sort((a, b) => b.visits - a.visits) : tags;
};
const addLocalTag = (tag, label) => {
	editLocalTags(({ tags }) => {
		if (tags.some((item) => item.tag === tag)) return false;
		tags.push({
			tag,
			label: label.trim(),
			visits: 0
		});
		return true;
	});
};
const removeLocalTag = (tag) => {
	editLocalTags(({ tags }) => {
		const index = tags.findIndex((item) => item.tag === tag);
		if (index < 0) return false;
		tags.splice(index, 1);
		return true;
	});
};
const renameLocalTag = (tag, label) => {
	const trimmed = label.trim();
	editLocalTag(tag, (item) => {
		if (item.label === trimmed) return false;
		item.label = trimmed;
		return true;
	});
};
const moveLocalTag = (tag, target) => {
	const targetTag = getLocalTagState().tags[target]?.tag;
	if (targetTag === void 0 || targetTag === tag) return;
	editLocalTags(({ tags, autoSort }) => {
		if (autoSort) return false;
		const from = tags.findIndex((item) => item.tag === tag);
		const to = tags.findIndex((item) => item.tag === targetTag);
		if (from < 0 || to < 0) return false;
		const [item] = tags.splice(from, 1);
		tags.splice(to, 0, item);
		return true;
	});
};
const setLocalTagAutoSort = (autoSort) => {
	editLocalTags((state) => {
		if (state.autoSort === autoSort) return false;
		state.autoSort = autoSort;
		return true;
	});
};
const recordLocalTagVisit = (tag) => {
	editLocalTag(tag, (item) => {
		item.visits++;
		return true;
	});
};
/** 读取标签中文翻译缓存 */
const getCachedTagTranslation = (tag) => {
	ensureTagTranslationGmListener();
	const entry = tagTranslationState.get().translations[tag];
	if (!entry) return void 0;
	if (Date.now() - entry.cachedAt > getSettings().tagTranslationCacheTtlMs) {
		delete tagTranslationState.peek().translations[tag];
		return;
	}
	return entry.translation;
};
/** 统计当前标签翻译缓存条目数（含尚未落盘的内存写入） */
const getTagTranslationCount = () => {
	ensureTagTranslationGmListener();
	return Object.keys(tagTranslationState.get().translations).length;
};
const evictOverflowTagTranslations = (state, maxEntries) => {
	const entries = Object.entries(state.translations);
	if (entries.length <= maxEntries) return false;
	const keepCount = Math.floor(maxEntries / 2);
	const kept = entries.sort((a, b) => b[1].cachedAt - a[1].cachedAt).slice(0, keepCount);
	state.translations = Object.fromEntries(kept);
	return true;
};
/** 缓存标签中文翻译；先更新内存态并防抖批量落盘，条目数超限时按容量一半向下取整淘汰最旧条目 */
const cacheTagTranslation = (tag, translation) => {
	ensureTagTranslationGmListener();
	const cachedAt = Date.now();
	const maxEntries = getSettings().tagTranslationCacheMaxEntries;
	const edit = (state) => {
		state.translations[tag] = {
			translation,
			cachedAt
		};
		evictOverflowTagTranslations(state, maxEntries);
		return true;
	};
	edit(tagTranslationState.get());
	pendingTranslationEdits.push(edit);
	scheduleTranslationPersist();
};
/** 按当前有效期与容量清理已保存的标签翻译缓存 */
const pruneTagTranslationCache = async () => {
	await flushTagTranslationState();
	const { tagTranslationCacheTtlMs, tagTranslationCacheMaxEntries } = getSettings();
	const now = Date.now();
	try {
		await navigator.locks.request(LOCAL_TAG_TRANSLATIONS_KEY, () => {
			const state = readTagTranslationState();
			let changed = false;
			for (const [tag, entry] of Object.entries(state.translations)) if (now - entry.cachedAt > tagTranslationCacheTtlMs) {
				delete state.translations[tag];
				changed = true;
			}
			if (evictOverflowTagTranslations(state, tagTranslationCacheMaxEntries)) changed = true;
			if (changed) GM_setValues({ [LOCAL_TAG_TRANSLATIONS_KEY]: state });
			tagTranslationState.invalidate();
		});
	} catch (error) {
		iLog.e("Failed to prune tag translation cache:", error);
	}
};
const getTagFromPath = (pathname) => {
	const match = pathname.match(/^\/(?:en\/)?tags\/([^/]+)/);
	if (!match) return null;
	try {
		return decodeURIComponent(match[1]);
	} catch {
		return null;
	}
};
/** 供“清除缓存”使用：清除本地标签附带的详情缓存与全部标签翻译缓存（保留用户保存的本地标签列表） */
const clearLocalTagCaches = async () => {
	ensureTagTranslationGmListener();
	if (translationPersistTimer !== null) {
		clearTimeout(translationPersistTimer);
		translationPersistTimer = null;
	}
	pendingTranslationEdits.length = 0;
	editLocalTags(({ tags }) => {
		let changed = false;
		for (const item of tags) if (item.metadata) {
			delete item.metadata;
			changed = true;
		}
		return changed;
	});
	const [metadataCleared, translationsCleared] = await Promise.all([flushLocalTagState(), navigator.locks.request(LOCAL_TAG_TRANSLATIONS_KEY, async () => {
		GM_deleteValues([LOCAL_TAG_TRANSLATIONS_KEY]);
		return true;
	}).catch((error) => {
		iLog.e("Failed to clear tag translation cache:", error);
		return false;
	})]);
	localTagState.invalidate();
	tagTranslationState.invalidate();
	return metadataCleared && translationsCleared;
};

// ../../packages/core/src/infra/object.ts
const convertObjectKeysFromSnakeToCamel = (obj) => {
	function snakeToCamel(snake) {
		return snake.replace(/_([a-z])/g, (result) => result[1].toUpperCase());
	}
	const newResponse = {};
	for (const key in obj) newResponse[snakeToCamel(key)] = obj[key];
	return newResponse;
};

// src/i18n/index.ts
const Texts = new Proxy({}, { get(_target, prop) {
	if (typeof prop !== "string") return void 0;
	return pixivI18n.t(prop);
} });
const formatText = formatMessage;

// ../../packages/core/src/infra/network-interceptor.ts
const subscribersByPage = /* @__PURE__ */ new WeakMap();
function jsonType(contentType) {
	return /[/+]json$/i.test(contentType?.split(";")[0].trim() ?? "");
}
function parseJsonText(text, isJsonContentType) {
	const trimmed = text.trimStart();
	if (!isJsonContentType && !trimmed.startsWith("{") && !trimmed.startsWith("[")) return;
	return JSON.parse(text);
}
function requestFields(body) {
	if (typeof body === "string") {
		if (body.trimStart().startsWith("{")) return JSON.parse(body);
		return Object.fromEntries(new URLSearchParams(body));
	}
	if (body && "get" in body && "forEach" in body) {
		const fields = Object.create(null);
		body.forEach((value, key) => {
			fields[key] = value;
		});
		return fields;
	}
	return {};
}
function matchingBody(subscribers, body) {
	let fields;
	return subscribers.filter(({ matchesBody }) => {
		try {
			if (!matchesBody) return true;
			fields ??= requestFields(body);
			return matchesBody(fields);
		} catch {
			return false;
		}
	});
}
function matching(subscribers, url) {
	return subscribers.filter(({ matches }) => {
		try {
			return matches(url);
		} catch {
			return false;
		}
	});
}
async function dispatch(subscribers, data, url) {
	await Promise.allSettled(subscribers.map(async ({ consume }) => consume(data, url)));
}
function install(page, subscribers) {
	const fetch = page.fetch;
	page.fetch = function(...args) {
		let listeners = Array.from(subscribers);
		const [input, init] = args;
		const request = input && typeof input === "object" && "url" in input ? input : void 0;
		const requestUrl = request?.url ?? String(input);
		let body;
		try {
			if (init?.body == null && request?.body && listeners.some((s) => s.matchesBody && s.matches(requestUrl))) {
				const copy = request.clone();
				body = (copy.headers.get("content-type")?.startsWith("multipart/form-data") ? copy.formData() : copy.text()).catch(() => void 0);
			}
		} catch {}
		if (!body) listeners = matchingBody(listeners, init?.body);
		const result = Reflect.apply(fetch, this, args);
		result.then(async (response) => {
			const url = response.url || requestUrl;
			const receivers = matching(listeners, url);
			if (!receivers.length) return;
			const clone = response.clone();
			const targets = body ? matchingBody(receivers, await body) : receivers;
			if (!targets.length) return;
			const parsed = jsonType(response.headers.get("content-type")) ? await clone.json() : parseJsonText(await clone.text(), false);
			if (parsed !== void 0) await dispatch(targets, parsed, url);
		}).catch(() => {});
		return result;
	};
	const prototype = page.XMLHttpRequest.prototype;
	const send = prototype.send;
	const observed = /* @__PURE__ */ new WeakMap();
	prototype.send = function(body) {
		if (!observed.has(this)) this.addEventListener("load", () => {
			try {
				const url = this.responseURL;
				const receivers = matching(observed.get(this) ?? [], url);
				observed.set(this, []);
				if (!receivers.length) return;
				const isJson = jsonType(this.getResponseHeader("content-type"));
				const kind = this.responseType;
				const response = kind === "" || kind === "text" ? this.responseText : this.response;
				Promise.resolve().then(async () => {
					if (kind === "json") {
						if (response !== null && response !== void 0) await dispatch(receivers, structuredClone(response), url);
					} else {
						const text = response instanceof Blob ? await response.text() : response instanceof ArrayBuffer ? new TextDecoder().decode(response) : response;
						if (typeof text === "string") {
							const parsed = parseJsonText(text, isJson);
							if (parsed !== void 0) await dispatch(receivers, parsed, url);
						}
					}
				}).catch(() => {});
			} catch {}
		});
		observed.set(this, matchingBody(Array.from(subscribers), body));
		return send.call(this, body);
	};
}
function interceptNetwork(page, matches, consume, matchesBody) {
	let subscribers = subscribersByPage.get(page);
	if (!subscribers) {
		subscribers = /* @__PURE__ */ new Set();
		install(page, subscribers);
		subscribersByPage.set(page, subscribers);
	}
	const subscription = {
		matches,
		consume,
		matchesBody
	};
	subscribers.add(subscription);
	return () => {
		subscribers.delete(subscription);
	};
}

// ../../packages/core/src/infra/native-favorite.ts
const defaultTimeoutMs = 8e3;
const defaultSettleDelayMs = 50;
function abortError(signal) {
	return signal.reason instanceof Error ? signal.reason : new DOMException("The operation was aborted.", "AbortError");
}
function isNativeFavoriteButtonEnabled(button) {
	if (!button.isConnected) return false;
	if ("disabled" in button && Boolean(button.disabled)) return false;
	if (button.getAttribute("aria-disabled") === "true") return false;
	return typeof button.click === "function";
}
function resolveNativeFavoriteButton(options) {
	const { target, expectedFavorited, findScope, isExcludedTarget, verifyScope, findButtons, readState } = options;
	if (!target || !target.isConnected) return null;
	const scope = findScope(target);
	if (!scope || !scope.isConnected) return null;
	if (isExcludedTarget?.(target, scope)) return null;
	if (verifyScope && !verifyScope(scope, target)) return null;
	const candidates = Array.from(findButtons(scope));
	if (candidates.length !== 1) return null;
	const button = candidates[0];
	if (!isNativeFavoriteButtonEnabled(button)) return null;
	const favorited = readState(button);
	if (favorited === void 0) return null;
	return {
		status: favorited === expectedFavorited ? "ready" : "conflict",
		button,
		favorited
	};
}
async function clickNativeFavoriteButton(options) {
	const { button, favorited, signal, matchesUrl, confirmPayload, readState, resolveCurrentButton, observeTarget, observeOptions, ensureSession, label = "Native favorite", timeoutMs = defaultTimeoutMs, flipTimeoutMs, settleDelayMs = defaultSettleDelayMs } = options;
	ensureSession?.();
	if (signal.aborted) throw abortError(signal);
	const expectedFavorited = favorited;
	const previousFavorited = !favorited;
	const page = options.page ?? globalThis;
	const readCurrentState = () => {
		if (button.isConnected) return readState(button);
		const current = resolveCurrentButton?.();
		return current ? readState(current) : void 0;
	};
	if (readCurrentState() !== previousFavorited) throw new Error(`${label} native button state no longer matches expected pre-click state.`);
	return new Promise((resolve, reject) => {
		let settled = false;
		let hasFlipped = false;
		let confirmedResult;
		let flipTimer;
		let settleTimer;
		let observer;
		const cleanup = () => {
			if (flipTimer !== void 0) clearTimeout(flipTimer);
			if (settleTimer !== void 0) clearTimeout(settleTimer);
			clearTimeout(timeoutTimer);
			observer?.disconnect();
			unsubscribe();
			signal.removeEventListener("abort", onAbort);
		};
		const finishResolve = (value) => {
			if (settled) return;
			settled = true;
			cleanup();
			resolve(value);
		};
		const finishReject = (error) => {
			if (settled) return;
			settled = true;
			cleanup();
			reject(error instanceof Error ? error : new Error(String(error)));
		};
		const checkDomState = () => {
			if (settled) return;
			const current = readCurrentState();
			if (current === expectedFavorited) {
				hasFlipped = true;
				if (flipTimer !== void 0) {
					clearTimeout(flipTimer);
					flipTimer = void 0;
				}
				if (confirmedResult) finishResolve(confirmedResult.value);
			} else if (hasFlipped && current === previousFavorited) finishReject(/* @__PURE__ */ new Error(`${label} rolled back on the page.`));
			else if (confirmedResult && hasFlipped && current === void 0) finishResolve(confirmedResult.value);
		};
		const onAbort = () => finishReject(abortError(signal));
		signal.addEventListener("abort", onAbort, { once: true });
		if (typeof MutationObserver === "function") {
			const targetNode = observeTarget ?? button;
			try {
				observer = new MutationObserver(checkDomState);
				observer.observe(targetNode, observeOptions ?? (targetNode === button ? { attributes: true } : {
					attributes: true,
					subtree: true,
					childList: true
				}));
			} catch {
				observer = void 0;
			}
		}
		const onResponse = (payload, url) => {
			if (settled) return;
			let result;
			try {
				result = confirmPayload(payload, url);
			} catch (error) {
				finishReject(error);
				return;
			}
			checkDomState();
			if (settled) return;
			const current = readCurrentState();
			if (current === expectedFavorited || hasFlipped && current === void 0) {
				finishResolve(result);
				return;
			}
			if (flipTimeoutMs !== void 0) {
				finishReject(/* @__PURE__ */ new Error(`${label} did not update the native button.`));
				return;
			}
			confirmedResult = { value: result };
			if (settleTimer === void 0) settleTimer = setTimeout(() => {
				checkDomState();
				if (!settled) finishResolve(result);
			}, settleDelayMs);
		};
		const unsubscribe = interceptNetwork(page, matchesUrl, onResponse, options.matchesBody);
		const timeoutTimer = setTimeout(() => {
			finishReject(/* @__PURE__ */ new Error(`${label} timed out.`));
		}, timeoutMs);
		if (flipTimeoutMs !== void 0) flipTimer = setTimeout(() => {
			checkDomState();
			if (!settled && !hasFlipped) finishReject(/* @__PURE__ */ new Error(`${label} native button did not respond.`));
		}, flipTimeoutMs);
		try {
			button.click();
		} catch (error) {
			finishReject(error);
			return;
		}
		checkDomState();
	});
}

// src/services/native-bookmark.ts
const pixivHosts = /* @__PURE__ */ new Set(["www.pixiv.net", "pixiv.net"]);
const artworkPathRe = /^\/(?:[a-z]{2}\/)?artworks\/(\d+)(?:\/|$)/;
const defaultBookmarkTimeoutMs = 8e3;
function readPageProps(element) {
	const rawPageData = element?.textContent;
	if (!rawPageData) return;
	let pageData;
	try {
		pageData = JSON.parse(rawPageData);
	} catch {
		return;
	}
	return pageData?.props?.pageProps;
}
const viewers = /* @__PURE__ */ new WeakMap();
function readPixivViewerId() {
	const element = document.getElementById("__NEXT_DATA__");
	const node = element?.firstChild;
	if (node && viewers.has(node)) return viewers.get(node);
	const props = readPageProps(element);
	const viewer = props?.isLoggedIn === false ? "guest" : props?.isLoggedIn && props.gaUserData?.userId;
	if (!viewer) return;
	if (node) viewers.set(node, String(viewer));
	return String(viewer);
}
function readPixivSession(signInMessage = "Pixiv bookmarks require a signed-in session.") {
	const props = readPageProps(document.getElementById("__NEXT_DATA__"));
	if (!props?.isLoggedIn || !props.serverSerializedPreloadedState) throw new Error(signInMessage);
	let state;
	try {
		state = JSON.parse(props.serverSerializedPreloadedState);
	} catch {
		throw new Error(signInMessage);
	}
	const token = state.api?.token;
	if (!token) throw new Error(signInMessage);
	return {
		token,
		userId: props.gaUserData?.userId ? String(props.gaUserData.userId) : void 0
	};
}
function extractArtworkId(anchor) {
	const rawHref = anchor.getAttribute("href");
	if (!rawHref) return void 0;
	try {
		const url = new URL(rawHref, location.origin);
		if (url.origin !== location.origin) return void 0;
		return artworkPathRe.exec(url.pathname)?.[1];
	} catch {
		return;
	}
}
function currentArtworkPageId() {
	try {
		return artworkPathRe.exec(location.pathname)?.[1];
	} catch {
		return;
	}
}
function collectArtworkIds(container) {
	const ids = /* @__PURE__ */ new Set();
	for (const anchor of container.querySelectorAll("a[href*=\"/artworks/\"]")) {
		const id = extractArtworkId(anchor);
		if (id) ids.add(id);
	}
	return ids;
}
function isSortBookmarkButton(button) {
	return button.matches(".pp-sort-bookmark");
}
function isPixivRedColor(raw) {
	if (!raw) return false;
	const normalized = raw.trim().toLowerCase().replace(/\s+/g, "");
	return normalized === "rgb(255,64,96)" || normalized === "#ff4060";
}
function readPixivBookmarkButtonState(button) {
	const pressed = button.getAttribute("aria-pressed");
	if (pressed === "true") return true;
	if (pressed === "false") return false;
	const svg = button.querySelector("svg");
	if (!svg) return void 0;
	if (typeof getComputedStyle === "function") try {
		const computed = getComputedStyle(svg);
		if (isPixivRedColor(computed?.color) || isPixivRedColor(computed?.fill)) return true;
	} catch {}
	const svgStyle = svg.style;
	if (isPixivRedColor(svgStyle?.color) || isPixivRedColor(svgStyle?.fill) || isPixivRedColor(svg.getAttribute("color")) || isPixivRedColor(svg.getAttribute("fill"))) return true;
	for (const path of svg.querySelectorAll("path")) if (isPixivRedColor(path.style?.fill) || isPixivRedColor(path.getAttribute("fill"))) return true;
	return false;
}
function findCardBookmarkButtons(container) {
	const candidates = [];
	for (const button of container.querySelectorAll("button")) {
		if (isSortBookmarkButton(button)) continue;
		if (readPixivBookmarkButtonState(button) === void 0) continue;
		candidates.push(button);
	}
	return candidates;
}
function findMainBookmarkButtons(container) {
	const candidates = [];
	for (const button of container.querySelectorAll("button.gtm-main-bookmark")) {
		if (isSortBookmarkButton(button)) continue;
		if (readPixivBookmarkButtonState(button) === void 0) continue;
		candidates.push(button);
	}
	return candidates;
}
function findPixivBookmarkScope(target, illustId) {
	for (let current = target.parentElement; current && current.tagName !== "BODY" && current.tagName !== "HTML"; current = current.parentElement) {
		const ids = collectArtworkIds(current);
		if (ids.size > 1) break;
		if (ids.size === 1 && !ids.has(illustId)) break;
		if (current.querySelector(".pp-sort-bookmark")) return {
			scope: current,
			mode: "card"
		};
		if (ids.size === 1 && ids.has(illustId)) {
			if (findCardBookmarkButtons(current).length > 0) return {
				scope: current,
				mode: "card"
			};
		}
	}
	if (currentArtworkPageId() === illustId && !target.closest("aside, nav")) {
		const main = target.closest("main");
		if (main && findMainBookmarkButtons(main).length === 1) return {
			scope: main,
			mode: "detail"
		};
	}
	return null;
}
function isBookmarkMutationUrl(input, action) {
	try {
		const url = new URL(input, location.origin);
		return pixivHosts.has(url.hostname) && url.pathname === `/ajax/illusts/bookmarks/${action}`;
	} catch {
		return false;
	}
}
function confirmPixivBookmarkPayload(payload, favorited, unconfirmedMessage = "Pixiv bookmark update was not confirmed.") {
	const body = typeof payload === "object" && payload !== null && !Array.isArray(payload) ? payload : void 0;
	if (!body || body.error) throw new Error(body?.message || "Pixiv bookmark request failed.");
	if (favorited) {
		const bookmarkId = body.body?.last_bookmark_id;
		if (!bookmarkId) throw new Error(unconfirmedMessage);
		return String(bookmarkId);
	}
}
function resolveNativeBookmarkButton(target, illustId, expectedFavorited) {
	let scopeMode = "card";
	return resolveNativeFavoriteButton({
		target,
		expectedFavorited,
		findScope: (node) => {
			const matched = findPixivBookmarkScope(node, illustId);
			if (!matched) return null;
			scopeMode = matched.mode;
			return matched.scope;
		},
		isExcludedTarget: (_node, scope) => Boolean(scope.querySelector(".pp-sort-bookmark")),
		verifyScope: (scope) => {
			if (scopeMode === "detail") return currentArtworkPageId() === illustId;
			const ids = collectArtworkIds(scope);
			return ids.size === 1 && ids.has(illustId);
		},
		findButtons: (scope) => scopeMode === "detail" ? findMainBookmarkButtons(scope) : findCardBookmarkButtons(scope),
		readState: readPixivBookmarkButtonState
	});
}
async function clickNativeBookmarkButton$1(button, favorited, signal, options) {
	const action = favorited ? "add" : "delete";
	return clickNativeFavoriteButton({
		button,
		favorited,
		signal,
		page: options.page,
		label: `Pixiv bookmark ${action}`,
		ensureSession: () => {
			readPixivSession(options.signInMessage);
		},
		matchesUrl: (url) => isBookmarkMutationUrl(url, action),
		matchesBody: (fields) => String(fields[favorited ? "illust_id" : "bookmark_id"]) === options.targetId,
		confirmPayload: (payload) => confirmPixivBookmarkPayload(payload, favorited, options.unconfirmedMessage),
		readState: readPixivBookmarkButtonState,
		observeTarget: button,
		observeOptions: {
			attributes: true,
			subtree: true,
			childList: true
		},
		timeoutMs: options.timeoutMs ?? defaultBookmarkTimeoutMs,
		settleDelayMs: options.settleDelayMs
	});
}

// src/services/request.ts
const request = (options) => {
	const { headers, ...restOptions } = options;
	return window.GM.xmlHttpRequest({
		responseType: "json",
		...restOptions,
		headers: {
			referer: "https://www.pixiv.net/",
			...headers
		}
	});
};
const requestAttempt = (options, signal) => {
	signal?.throwIfAborted();
	const pending = request(options);
	if (!signal) return pending;
	let abort;
	return new Promise((resolve, reject) => {
		abort = () => {
			reject(signal.reason);
			pending.abort();
		};
		signal.addEventListener("abort", abort, { once: true });
		pending.then(resolve, reject);
	}).finally(() => signal.removeEventListener("abort", abort));
};
const retryableStatuses = /* @__PURE__ */ new Set([
	0,
	408,
	429,
	500,
	502,
	503,
	504
]);
const requestWithRetry = async (options) => {
	const { retryDelay, maxRetryTimes, onRetry, onRateLimit, signal, ...restOptions } = options;
	const maxAttempts = maxRetryTimes === void 0 ? getSettings().requestMaxAttempts ?? 1e400 : maxRetryTimes ?? 1e400;
	let response;
	let lastError;
	let attempts = 0;
	while (attempts < maxAttempts) {
		signal?.throwIfAborted();
		response = void 0;
		lastError = void 0;
		try {
			response = await requestAttempt(restOptions, signal);
		} catch (error) {
			signal?.throwIfAborted();
			lastError = error;
		}
		signal?.throwIfAborted();
		if (response?.status === 200) {
			const responseData = response.response;
			if (responseData && !responseData.error) return response;
		}
		attempts += 1;
		if (response && !retryableStatuses.has(response.status)) break;
		const willRetry = attempts < maxAttempts;
		if (response?.status === 429 && onRateLimit) onRateLimit(willRetry ? attempts : attempts - 1);
		else if (willRetry) onRetry?.(response ?? lastError, attempts);
		if (willRetry) await pause(retryDelay ?? getSettings().requestRetryIntervalMs, signal);
	}
	if (!response && lastError !== void 0) throw lastError instanceof Error ? lastError : /* @__PURE__ */ new Error(`Request for ${restOptions.url} failed: ${String(lastError)}`);
	throw Object.assign(/* @__PURE__ */ new Error(`Request for ${restOptions.url} failed (HTTP ${response?.status}): ${response?.responseText}`), { status: response?.status });
};

// src/services/bookmark.ts
const postBookmark = async (action, data) => {
	const session = readPixivSession(Texts.sort_bookmarkSignIn);
	const response = await request({
		url: `/ajax/illusts/bookmarks/${action}`,
		method: "POST",
		headers: {
			"Content-Type": typeof data === "string" ? "application/json" : "application/x-www-form-urlencoded;charset=UTF-8",
			"x-csrf-token": session.token,
			...session.userId ? { "x-user-id": session.userId } : {}
		},
		data: data.toString()
	});
	const result = response.response;
	if (response.status !== 200 || !result || result.error) throw new Error(result?.message || `HTTP ${response.status}`);
	return result.body;
};
const addBookmark = async (illustId) => {
	const result = await postBookmark("add", JSON.stringify({
		illust_id: illustId,
		restrict: 0,
		comment: "",
		tags: []
	}));
	if (!result?.last_bookmark_id) throw new Error(Texts.sort_bookmarkUnconfirmed);
	return String(result.last_bookmark_id);
};
const deleteBookmark = async (bookmarkId) => {
	await postBookmark("delete", new URLSearchParams({ bookmark_id: bookmarkId }));
};
const clickNativeBookmarkButton = async (button, favorited, signal, options) => {
	const viewer = readPixivViewerId();
	const result = await clickNativeBookmarkButton$1(button, favorited, signal, {
		signInMessage: Texts.sort_bookmarkSignIn,
		unconfirmedMessage: Texts.sort_bookmarkUnconfirmed,
		...options
	});
	if (viewer !== readPixivViewerId()) throw new Error(Texts.sort_bookmarkUnconfirmed);
	return result;
};
const getIllustrationCacheKey = (illustId) => {
	const viewer = readPixivViewerId();
	return viewer ? `${viewer}:${illustId}` : void 0;
};
function applyBookmarkState(details, bookmarkId) {
	const delta = Number(Boolean(bookmarkId)) - Number(Boolean(details.bookmarkId));
	details.bookmarkId = bookmarkId;
	if (delta) details.bookmarkUserTotal = Math.max(0, details.bookmarkUserTotal + delta);
}
const listeners = /* @__PURE__ */ new Map();
/** 本页最近一次成功的收藏状态及其递增版本号，供之后打开或重建的控件复用。 */
const knownBookmarks = /* @__PURE__ */ new Map();
let bookmarkVersion = 0;
const getBookmarkVersion = () => bookmarkVersion;
/** 订阅作品收藏状态；`signal` 中止时自动取消订阅。 */
const subscribeBookmark = (illustId, listener, signal) => {
	const key = getIllustrationCacheKey(illustId) ?? illustId;
	const set = listeners.get(key) ?? /* @__PURE__ */ new Set();
	set.add(listener);
	listeners.set(key, set);
	const known = knownBookmarks.get(key);
	if (known && !known.reconciled) listener(known.bookmarkId);
	signal.addEventListener("abort", () => {
		set.delete(listener);
		if (!set.size) listeners.delete(key);
	}, { once: true });
};
/** 缓存读取和网络请求都可能晚于收藏操作完成。 */
const newerBookmark = (key, sinceVersion) => {
	const known = knownBookmarks.get(key);
	return known && known.version > sinceVersion ? known : void 0;
};
/** 保留版本号，防止更早发出的详情请求在校正后才返回。 */
const reconcileBookmark = (key, bookmarkId, sinceVersion) => {
	const fresh = bookmarkId || void 0;
	const known = knownBookmarks.get(key);
	if (known) {
		if (known.version > sinceVersion) return known.bookmarkId;
		known.reconciled = true;
		if (known.bookmarkId === fresh) return fresh;
		known.bookmarkId = fresh;
	}
	for (const listener of listeners.get(key) ?? []) listener(fresh);
	return fresh;
};
const clearKnownBookmark = (illustId) => {
	knownBookmarks.delete(getIllustrationCacheKey(illustId) ?? illustId);
};
/** 同步原生按钮代理点击或直调接口后的收藏状态，失效详情缓存并通知订阅者。 */
const syncNativeBookmark = (illustId, nextBookmarkId) => {
	const next = nextBookmarkId || void 0;
	bookmarkVersion += 1;
	const cacheKey = getIllustrationCacheKey(illustId);
	const key = cacheKey ?? illustId;
	knownBookmarks.set(key, {
		bookmarkId: next,
		version: bookmarkVersion,
		reconciled: false
	});
	if (cacheKey) patchIllustrationBookmarkCache(cacheKey, next);
	for (const listener of listeners.get(key) ?? []) listener(next);
	return next;
};
/** 切换作品收藏，成功后让缓存的详情失效并通知所有订阅者。 */
const toggleBookmark = async (illustId, bookmarkId) => {
	const viewer = readPixivViewerId();
	let next;
	if (bookmarkId) await deleteBookmark(bookmarkId);
	else next = await addBookmark(illustId);
	if (viewer !== readPixivViewerId()) throw new Error(Texts.sort_bookmarkUnconfirmed);
	return syncNativeBookmark(illustId, next);
};

// src/services/illustration.ts
const USER_ILLUSTRATIONS_CACHE_PREFIX = "PIXIV_PREVIEWER_CACHED_ARTWORKS_OF_USER_";
const USER_ILLUSTRATIONS_CACHE_VERSION = 1;
const NEW_ILLUSTRATION_CACHE_PREFIX = "PIXIV_PREVIEWER_CACHED_NEW_ILLUST_";
const NEW_ILLUSTRATION_CACHE_VERSION = 1;
const pendingIllustrationDetails = createPendingPromiseCache();
const getNewIllustrationCacheKey = (id) => `${NEW_ILLUSTRATION_CACHE_PREFIX}${id}`;
const listNewIllustrationCacheKeys = () => {
	if (typeof sessionStorage === "undefined") return [];
	const keys = [];
	for (let i = 0; i < sessionStorage.length; i += 1) {
		const key = sessionStorage.key(i);
		if (key?.startsWith(NEW_ILLUSTRATION_CACHE_PREFIX)) keys.push(key);
	}
	return keys;
};
const readNewIllustrationCache = (id) => {
	if (typeof sessionStorage === "undefined") return null;
	try {
		const raw = sessionStorage.getItem(getNewIllustrationCacheKey(id));
		if (!raw) return null;
		const entry = JSON.parse(raw);
		if (entry.version !== NEW_ILLUSTRATION_CACHE_VERSION || typeof entry.cachedAt !== "number" || !entry.details || typeof entry.details !== "object") return null;
		return entry;
	} catch (error) {
		iLog.i("Failed to read new illustration session cache:", error);
		return null;
	}
};
const writeNewIllustrationCache = (cacheKey, details, now = Date.now()) => {
	if (typeof sessionStorage === "undefined") return;
	const key = getNewIllustrationCacheKey(cacheKey);
	const value = JSON.stringify({
		version: NEW_ILLUSTRATION_CACHE_VERSION,
		cachedAt: now,
		details
	});
	try {
		sessionStorage.setItem(key, value);
		return;
	} catch (error) {
		iLog.w("Failed to write new illustration session cache, retrying:", error);
	}
	try {
		listNewIllustrationCacheKeys().forEach((item) => sessionStorage.removeItem(item));
		sessionStorage.setItem(key, value);
	} catch (error) {
		iLog.w("Failed to write new illustration session cache:", error);
	}
};
const deleteNewIllustrationCache = (id) => {
	if (typeof sessionStorage === "undefined") return;
	try {
		sessionStorage.removeItem(getNewIllustrationCacheKey(id));
	} catch {}
};
const patchNewIllustrationBookmark = (id, bookmarkId) => {
	const existing = readNewIllustrationCache(id);
	if (!existing) return;
	const nextDetails = { ...existing.details };
	if (bookmarkId) nextDetails.bookmarkId = bookmarkId;
	else delete nextDetails.bookmarkId;
	writeNewIllustrationCache(id, nextDetails, 0);
};
/** 清理 Session Storage 中缓存的新作品详情，供“清除缓存”使用 */
const clearNewIllustrationsCache = () => {
	if (typeof sessionStorage === "undefined") return;
	listNewIllustrationCacheKeys().forEach((item) => sessionStorage.removeItem(item));
};
/** 使指定作品在 IndexedDB 与 Session Storage 中的详情缓存同时失效 */
const invalidateIllustrationDetailsCache = (id) => {
	const cacheKey = getIllustrationCacheKey(id);
	if (!cacheKey) return Promise.resolve(false);
	deleteNewIllustrationCache(cacheKey);
	return deleteCachedIllustrationDetails([cacheKey]);
};
/** 收藏状态变更后原地更新 IndexedDB 与 Session Storage 中的缓存记录 */
const patchIllustrationBookmarkCache = (cacheKey, bookmarkId) => {
	patchNewIllustrationBookmark(cacheKey, bookmarkId);
	return patchCachedIllustrationBookmark(cacheKey, bookmarkId);
};
/** 请求指定作品的详细信息 */
const requestIllustrationDetails = async (id, retry) => {
	const requestUrl = `/touch/ajax/illust/details?illust_id=${id}`;
	const getIllustDetailsRes = retry ? await requestWithRetry({
		...retry,
		url: requestUrl,
		onRetry: (response, retryTimes) => {
			iLog.w(`Get illustration details via api \`${requestUrl}\` failed:`, response, `${retryTimes} times retrying...`);
		}
	}) : await request({ url: requestUrl });
	if (getIllustDetailsRes.status !== 200) return null;
	return convertObjectKeysFromSnakeToCamel(getIllustDetailsRes.response.body.illust_details);
};
/**
* 从 IndexedDB / Session Storage 或接口获取指定作品的详细信息。
* 静态字段与可变字段分别控制有效期：可变字段过期时会重新请求，
* 请求失败则退回缓存数据，避免排序因单个作品请求失败而中断。
* 发布未满 `newIllustrationNoCacheMs` 的新作品不写入 IndexedDB，而是缓存于 Session Storage 在同一会话内复用。
*
* @param maxStale 可变字段的额外容忍时长（毫秒）。预览等不要求收藏数实时的场景
* 可以传入更大的值，减少重复请求。
*/
const getIllustrationDetailsWithCache = (id, { maxStale = 0, retry } = {}) => {
	const signal = retry?.signal;
	const cacheKey = getIllustrationCacheKey(id);
	const key = cacheKey ?? id;
	const startVersion = getBookmarkVersion();
	const getDetails = async () => {
		signal?.throwIfAborted();
		const { illustrationMutableCacheTtlMs, newIllustrationNoCacheMs } = getSettings();
		const now = Date.now();
		const mutableMaxAge = illustrationMutableCacheTtlMs + maxStale;
		let cached = cacheKey ? await getCachedIllustrationDetails(cacheKey, now, mutableMaxAge) : null;
		signal?.throwIfAborted();
		if (getIllustrationCacheKey(id) !== cacheKey) return null;
		if (!cached && cacheKey) {
			const sessionEntry = readNewIllustrationCache(cacheKey);
			if (sessionEntry) cached = {
				details: sessionEntry.details,
				mutableFresh: now - sessionEntry.cachedAt <= mutableMaxAge
			};
		}
		const cachedDetails = () => {
			if (!cached) return null;
			const newer = newerBookmark(key, startVersion);
			if (newer) applyBookmarkState(cached.details, newer.bookmarkId);
			return cached.details;
		};
		if (cached?.mutableFresh) {
			iLog.d(`Use cached details of illustration ${id}`, cached.details);
			return cachedDetails();
		}
		try {
			const illustDetails = await requestIllustrationDetails(id, retry);
			signal?.throwIfAborted();
			if (getIllustrationCacheKey(id) !== cacheKey) return null;
			if (illustDetails) {
				const bookmarkId = reconcileBookmark(key, illustDetails.bookmarkId, startVersion);
				applyBookmarkState(illustDetails, bookmarkId);
				if (!cacheKey) return illustDetails;
				const fetchedAt = Date.now();
				if (fetchedAt - illustDetails.uploadTimestamp * 1e3 <= newIllustrationNoCacheMs) writeNewIllustrationCache(cacheKey, illustDetails, fetchedAt);
				else {
					deleteNewIllustrationCache(cacheKey);
					enqueueIllustrationDetailsCache(cacheKey, illustDetails);
				}
				return illustDetails;
			}
		} catch (error) {
			signal?.throwIfAborted();
			if (!(retry?.onRateLimit && error instanceof Error && "status" in error && error.status === 429)) iLog.w(`Failed to fetch details of illustration ${id}:`, error);
		}
		return getIllustrationCacheKey(id) === cacheKey ? cachedDetails() : null;
	};
	return retry || !cacheKey ? getDetails() : pendingIllustrationDetails.run(`${cacheKey}|${maxStale}`, getDetails);
};
/** 获取用户发布的所有作品，按照发布时间倒叙 */
const getUserIllustrations = async (userId, controls) => {
	const responseData = (await requestWithRetry({
		...controls,
		maxRetryTimes: 1,
		url: `/ajax/user/${userId}/profile/all?sensitiveFilterMode=userSetting&lang=zh`
	})).response.body;
	const illusts = Object.keys(responseData.illusts).reverse();
	const manga = Object.keys(responseData.manga).reverse();
	return {
		illusts,
		manga,
		artworks: [...illusts, ...manga].sort((a, b) => Number(b) - Number(a))
	};
};
const getUserIllustrationsCacheKey = (userId) => `${USER_ILLUSTRATIONS_CACHE_PREFIX}${userId}`;
/** 读取未过期的用户作品列表缓存 */
const readUserIllustrationsCache = (userId) => {
	try {
		const cacheString = sessionStorage.getItem(getUserIllustrationsCacheKey(userId));
		if (!cacheString) return null;
		const entry = JSON.parse(cacheString);
		if (entry.version !== USER_ILLUSTRATIONS_CACHE_VERSION || typeof entry.cachedAt !== "number" || !Array.isArray(entry.artworks) || !Array.isArray(entry.illusts) || !Array.isArray(entry.manga)) return null;
		if (Date.now() - entry.cachedAt > getSettings().userIllustrationsCacheTtlMs) return null;
		return entry;
	} catch (error) {
		iLog.i("Failed to read user illustrations cache:", error);
		return null;
	}
};
/** 列出 Session Storage 中本功能写入的 key（先在遍历中收集，避免边删边遍历） */
const listUserIllustrationsCacheKeys = () => {
	if (typeof sessionStorage === "undefined") return [];
	const keys = [];
	for (let i = 0; i < sessionStorage.length; i += 1) {
		const key = sessionStorage.key(i);
		if (key?.startsWith(USER_ILLUSTRATIONS_CACHE_PREFIX)) keys.push(key);
	}
	return keys;
};
/** 写入用户作品列表缓存；超出配额时清理后重试一次 */
const writeUserIllustrationsCache = (userId, illustrations) => {
	const key = getUserIllustrationsCacheKey(userId);
	const entry = {
		...illustrations,
		version: USER_ILLUSTRATIONS_CACHE_VERSION,
		cachedAt: Date.now()
	};
	const value = JSON.stringify(entry);
	try {
		sessionStorage.setItem(key, value);
		return;
	} catch (error) {
		iLog.w("Failed to write user illustrations cache, retrying:", error);
	}
	try {
		listUserIllustrationsCacheKeys().forEach((item) => sessionStorage.removeItem(item));
		sessionStorage.setItem(key, value);
	} catch (error) {
		iLog.w("Failed to write user illustrations cache:", error);
	}
};
/** 从 Session Storage 或接口获取指定用户的作品列表 */
const getUserIllustrationsWithCache = async (userId, { onRequesting, ...controls }) => {
	controls.signal?.throwIfAborted();
	const cached = readUserIllustrationsCache(userId);
	if (cached) return {
		illusts: cached.illusts,
		manga: cached.manga,
		artworks: cached.artworks
	};
	onRequesting?.();
	const userIllustrations = await getUserIllustrations(userId, controls);
	writeUserIllustrationsCache(userId, userIllustrations);
	return userIllustrations;
};
/** 清理用户作品列表缓存，供“清除缓存”使用 */
const clearUserIllustrationsCache = () => {
	listUserIllustrationsCacheKeys().forEach((item) => sessionStorage.removeItem(item));
};

// src/services/cache.ts
let hasPruned = false;
let activePrunePromise = null;
let rerunPruneRequested = false;
/** 页面解析期间不抢占主线程，空闲时再执行重型清理 */
const whenIdle = (task) => {
	requestIdleCallback(task, { timeout: getSettings().cacheCleanupIdleTimeoutMs });
};
const runCachePrune = () => {
	if (activePrunePromise) {
		rerunPruneRequested = true;
		return activePrunePromise;
	}
	activePrunePromise = (async () => {
		try {
			do {
				rerunPruneRequested = false;
				await new Promise((resolve) => whenIdle(resolve));
				try {
					await Promise.all([
						pruneLocalTagMetadataCache(),
						pruneTagTranslationCache(),
						pruneIllustrationCaches(),
						pruneUgoiraFrameCache()
					]);
				} catch (error) {
					iLog.w("Failed to prune caches:", error);
				}
			} while (rerunPruneRequested);
		} finally {
			activePrunePromise = null;
		}
	})();
	return activePrunePromise;
};
/**
* 提前建立 IndexedDB 连接。
* 连接需在首次读写缓存时才建立，提前打开可让悬浮预览直接命中缓存，
* 不必等页面渲染完成后才开始握手。
*/
const warmUpCacheDatabase = () => {
	getDatabase();
};
/**
* 启动后清理一次过期缓存。
* 清理过程中的失败都在数据库层降级为日志，不会抛出；
* 本流程在页面生命周期内只执行一次。
*/
const pruneCachesOnStartup = async () => {
	if (hasPruned) return;
	hasPruned = true;
	await runCachePrune();
};
/**
* 在配置缩小缓存上限或有效期后安排一次持久化缓存清理，不受启动单次标记阻止。
*/
const scheduleCachePrune = () => runCachePrune();
const getCacheUsage = async () => {
	const [counts, ugoira] = await Promise.all([countCacheTable(CACHE_TABLE_KEYS), getUgoiraFrameCacheStats()]);
	return {
		illustrationDetails: counts["illustrationDetailsCache"] ?? 0,
		illustPages: counts["illustPagesCache"] ?? 0,
		ugoiraFrames: counts["ugoiraFramesCache"] ?? 0,
		ugoiraBytes: ugoira.bytes,
		tagTranslations: getTagTranslationCount()
	};
};
/** 清空全部本地缓存（IndexedDB、会话存储、标签元数据与翻译） */
const clearAllLocalCaches = async () => {
	discardPendingIllustrationDetailsCache();
	clearPendingAccessUpdates();
	let sessionCleared = true;
	try {
		clearUserIllustrationsCache();
		clearNewIllustrationsCache();
	} catch (error) {
		sessionCleared = false;
		iLog.e("Failed to clear session storage:", error);
	}
	const [tagsCleared, tablesCleared] = await Promise.all([clearLocalTagCaches(), clearCacheTables(CACHE_TABLE_KEYS)]);
	if (!tablesCleared) iLog.w("Failed to clear some IndexedDB caches.");
	return sessionCleared && tagsCleared && tablesCleared;
};

// src/services/preview.ts
/** 获取图片分页信息和访问链接 */
const getIllustPagesRequestUrl = (id) => {
	return `/ajax/illust/${id}/pages`;
};
/** 获取动图下载链接的链接 */
const getUgoiraMetadataRequestUrl = (id) => {
	return `/ajax/illust/${id}/ugoira_meta`;
};

// src/services/tags.ts
const pendingDetails = createPendingPromiseCache();
const pendingTotals = createPendingPromiseCache();
const pendingTranslations = createPendingPromiseCache();
/** 从标签搜索响应中提取插画漫画作品总数 */
const getIllustMangaTotal = (body) => {
	const searchBody = body;
	const illustMangaTotal = searchBody?.illustManga?.total;
	if (typeof illustMangaTotal === "number") return illustMangaTotal;
	if (!searchBody?.illust && !searchBody?.manga) return void 0;
	const illustTotal = searchBody.illust?.total ?? 0;
	const mangaTotal = searchBody.manga?.total ?? 0;
	if (typeof illustTotal === "number" && typeof mangaTotal === "number") return illustTotal + mangaTotal;
};
/** 如果标签在本地列表中且功能已启用，记录其插画漫画作品总数 */
const recordTagTotal = (tag, body) => {
	if (!getSettings().enableLocalTags) return;
	if (!hasLocalTag(tag)) return;
	const total = getIllustMangaTotal(body);
	if (total !== void 0) recordLocalTagTotal(tag, total);
};
const requestTagTopBody = async (tag) => {
	const response = await request({
		method: "GET",
		url: `/ajax/search/top/${encodeURIComponent(tag)}?lang=zh`,
		timeout: getSettings().tagRequestTimeoutMs
	});
	const data = response.response;
	if (response.status !== 200 || data.error || !data.body) throw new Error(data.message || "标签信息加载失败");
	return data.body;
};
/** 提取中文翻译，未找到翻译或翻译与标签相同时返回空字符串 */
const getBodyTranslation = (tag, body) => {
	const translation = body.tagTranslation?.[tag]?.zh?.trim() ?? "";
	return translation === tag ? "" : translation;
};
/** 获取标签的中文翻译，优先使用本地缓存 */
const getTagTranslation = (tag) => {
	const cached = getCachedTagTranslation(tag);
	if (cached !== void 0) return Promise.resolve(cached);
	return pendingTranslations.run(tag, async () => {
		const body = await requestTagTopBody(tag);
		const translation = getBodyTranslation(tag, body);
		cacheTagTranslation(tag, translation);
		return translation;
	});
};
/** 查询标签当前的插画漫画作品总数，不改变上次访问记录 */
const getTagCurrentTotal = (tag) => pendingTotals.run(tag, () => requestTagTopBody(tag).then((body) => getIllustMangaTotal(body)));
const getTagDetails = (tag) => {
	const cached = getCachedLocalTagDetails(tag);
	if (cached) return Promise.resolve(cached);
	return pendingDetails.run(tag, () => request({
		method: "GET",
		url: `/ajax/tag/info?tag=${encodeURIComponent(tag)}&lang=zh`,
		timeout: getSettings().tagRequestTimeoutMs
	}).then((response) => {
		const data = response.response;
		if (response.status !== 200 || data.error || !data.body) throw new Error(data.message || "标签详情加载失败");
		cacheLocalTagDetails(tag, data.body);
		return data.body;
	}));
};

// src/utils/ugoira-player.ts
var ZipImagePlayer = class {
	options;
	context;
	requests = /* @__PURE__ */ new Set();
	files = /* @__PURE__ */ new Map();
	images = [];
	stopped = false;
	timer;
	frame = 0;
	nextFrame = 0;
	decoding = false;
	buffer;
	head = 0;
	nextHead = 0;
	nextOffset = 0;
	tail = 0;
	constructor(options) {
		const context = options.canvas.getContext("2d");
		if (!context) throw new Error("Failed to get Ugoira canvas context");
		if (!options.metadata.frames.length) throw new Error("No frames in Ugoira metadata");
		this.options = options;
		this.context = context;
		if (options.cachedFrames) this.loadNextFrame();
		else this.loadZip();
	}
	stop() {
		if (this.stopped) return;
		this.stopped = true;
		clearTimeout(this.timer);
		for (const request of this.requests) request.abort();
		this.requests.clear();
		this.images.length = 0;
		this.buffer = void 0;
	}
	fail(error) {
		if (this.stopped) return;
		this.stop();
		this.options.onError(error);
	}
	request(method, onLoad, range) {
		const xhr = new XMLHttpRequest();
		xhr.open(method, this.options.source);
		if (method === "GET") xhr.responseType = "arraybuffer";
		if (range) {
			const [offset, length] = range;
			xhr.setRequestHeader("Range", `bytes=${offset}-${offset + length - 1}`);
		}
		xhr.addEventListener("load", () => {
			if (this.stopped) return;
			try {
				onLoad(xhr);
			} catch (error) {
				this.fail(error);
			}
		});
		xhr.addEventListener("error", () => this.fail(/* @__PURE__ */ new Error("Ugoira ZIP request failed")));
		xhr.addEventListener("loadend", () => this.requests.delete(xhr), { once: true });
		this.requests.add(xhr);
		xhr.send();
	}
	loadZip() {
		this.request("HEAD", (xhr) => {
			if ((xhr.status < 200 || xhr.status >= 300) && xhr.status !== 304) throw new Error(`Ugoira ZIP length request failed (HTTP ${xhr.status})`);
			const size = Number(xhr.getResponseHeader("Content-Length"));
			if (!size) {
				this.loadBytes(() => this.loadDirectory());
				return;
			}
			this.buffer = new ArrayBuffer(size);
			this.tail = Math.max(0, size - this.options.trailerBytes);
			this.loadBytes(() => this.loadDirectory(), [this.tail, size - this.tail]);
		});
	}
	loadBytes(onLoad, range) {
		this.request("GET", (xhr) => {
			if (this.tail === 0 && this.head > 0) return;
			const bytes = xhr.response;
			if (xhr.status === 200) {
				this.buffer = bytes;
				this.head = bytes.byteLength;
				this.tail = 0;
			} else {
				if (xhr.status !== 206 || !range) throw new Error(`Unexpected Ugoira ZIP status ${xhr.status}`);
				const [offset, length] = range;
				if (bytes.byteLength !== length) throw new Error("Unexpected Ugoira ZIP range length");
				new Uint8Array(this.buffer).set(new Uint8Array(bytes), offset);
			}
			onLoad();
		}, range);
	}
	loadDirectory() {
		const buffer = this.buffer;
		const end = new DataView(buffer, buffer.byteLength - 22, 22);
		if (end.getUint32(0, true) !== 0x6054b50) throw new Error("End of ZIP central directory not found");
		const count = end.getUint16(10, true);
		const size = end.getUint32(12, true);
		const offset = end.getUint32(16, true);
		if (offset < this.tail) this.loadBytes(() => {
			if (this.tail !== 0) this.tail = offset;
			this.readDirectory(offset, size, count);
		}, [offset, this.tail - offset]);
		else this.readDirectory(offset, size, count);
	}
	readDirectory(offset, size, count) {
		const buffer = this.buffer;
		const directory = new DataView(buffer, offset, size);
		const decoder = new TextDecoder();
		let position = 0;
		for (let i = 0; i < count; i++) {
			if (directory.getUint32(position, true) !== 33639248) throw new Error("Invalid ZIP central directory signature");
			if (directory.getUint16(position + 10, true) !== 0) throw new Error("Unsupported ZIP compression method");
			const length = directory.getUint32(position + 24, true);
			const nameLength = directory.getUint16(position + 28, true);
			const extraLength = directory.getUint16(position + 30, true);
			const commentLength = directory.getUint16(position + 32, true);
			const entryOffset = directory.getUint32(position + 42, true);
			position += 46;
			const name = decoder.decode(new Uint8Array(buffer, offset + position, nameLength));
			position += nameLength + extraLength + commentLength;
			this.files.set(name, {
				offset: entryOffset,
				size: length
			});
		}
		if (this.tail === 0) {
			this.head = buffer.byteLength;
			this.loadNextFrame();
		} else {
			this.loadNextChunk();
			this.loadNextChunk();
		}
	}
	loadNextChunk() {
		const offset = this.nextOffset;
		if (offset >= this.tail) return;
		const length = Math.min(this.options.chunkSize, this.tail - offset);
		this.nextOffset += length;
		this.loadBytes(() => {
			if (this.tail === 0) {
				this.loadNextFrame();
				return;
			}
			if (offset === this.head) {
				this.head = this.nextHead || offset + length;
				this.nextHead = 0;
				if (this.head >= this.tail) this.head = this.buffer.byteLength;
				this.loadNextFrame();
			} else this.nextHead = offset + length;
			this.loadNextChunk();
		}, [offset, length]);
	}
	readFrame(file) {
		const entry = this.files.get(file);
		if (!entry) throw new Error(`File ${file} not found in Ugoira ZIP`);
		if (this.head < entry.offset + 30) return;
		const buffer = this.buffer;
		const header = new DataView(buffer, entry.offset, 30);
		const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
		const end = start + entry.size;
		if (this.head < end) return;
		return new Blob([buffer.slice(start, end)], { type: this.options.metadata.mime_type ?? "image/png" });
	}
	loadNextFrame() {
		if (this.stopped || this.decoding) return;
		const index = this.nextFrame;
		const metadata = this.options.metadata.frames[index];
		if (!metadata) return;
		const cached = this.options.cachedFrames;
		const blob = cached ? cached[index] : this.readFrame(metadata.file);
		if (!blob) return;
		if (!cached) this.options.onFrameDecoded?.({
			...metadata,
			index,
			blob
		});
		this.nextFrame++;
		this.decoding = true;
		const image = new Image();
		const url = URL.createObjectURL(blob);
		image.src = url;
		image.decode().then(() => {
			if (this.stopped) return;
			this.images[index] = image;
			this.decoding = false;
			if (this.timer === void 0) this.drawFrame();
			if (index === 0) this.options.onFirstFrame(image.naturalWidth, image.naturalHeight);
			if (this.nextFrame === this.options.metadata.frames.length) this.buffer = void 0;
			else this.loadNextFrame();
		}).catch((error) => this.fail(error)).finally(() => URL.revokeObjectURL(url));
	}
	drawFrame() {
		const image = this.images[this.frame];
		if (!image) return;
		const { canvas } = this.options;
		const { naturalWidth: width, naturalHeight: height } = image;
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
		}
		this.context.clearRect(0, 0, width, height);
		this.context.drawImage(image, 0, 0);
		const { frames } = this.options.metadata;
		this.timer = setTimeout(() => {
			this.timer = void 0;
			this.frame = (this.frame + 1) % frames.length;
			this.drawFrame();
		}, frames[this.frame].delay);
	}
};

// src/features/ugoira-renderer.ts
const ugoiraMetaCache = createLru(100);
const pendingUgoiraMeta = createPendingPromiseCache();
function setUgoiraMetaCacheMaxEntries(maxEntries) {
	ugoiraMetaCache.setMaxSize(maxEntries);
}
async function getUgoiraMetadata(galleryId, signal) {
	const cached = ugoiraMetaCache.get(galleryId);
	if (cached) return cached;
	if (signal?.aborted) return Promise.reject(signal.reason);
	return raceWithSignal(pendingUgoiraMeta.run(galleryId, async () => {
		const response = await fetch(getUgoiraMetadataRequestUrl(galleryId), { credentials: "same-origin" });
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		const data = await response.json();
		if (data.error || !data.body) throw new Error(data.message || "Invalid Ugoira metadata");
		ugoiraMetaCache.setMaxSize(getSettings().previewCacheMaxEntries);
		ugoiraMetaCache.set(galleryId, data.body);
		return data.body;
	}), signal);
}
function renderPixivUgoira({ galleryId, container, signal, onReady, onError }) {
	let disposed = false;
	let player;
	const cleanup = () => {
		if (disposed) return;
		disposed = true;
		if (player) {
			player.stop();
			player = void 0;
		}
		container.replaceChildren();
	};
	function fail(error) {
		if (disposed || signal.aborted) return;
		iLog.e(`Failed to load Ugoira preview of illust ${galleryId}:`, error);
		cleanup();
		onError();
	}
	(async () => {
		try {
			const settings = getSettings();
			ugoiraMetaCache.setMaxSize(settings.previewCacheMaxEntries);
			const cached = await getCachedUgoiraFrames(galleryId).catch(() => null);
			if (disposed || signal.aborted) return;
			const canvas = container.ownerDocument.createElement("canvas");
			const { ugoiraChunkBytes, ugoiraTrailerBytes } = getSettings();
			if (cached?.frames.length) {
				player = new ZipImagePlayer({
					canvas,
					chunkSize: ugoiraChunkBytes,
					trailerBytes: ugoiraTrailerBytes,
					onError: fail,
					source: "",
					metadata: {
						mime_type: cached.frames[0]?.blob.type || "image/jpeg",
						frames: cached.frames.map(({ file, delay }) => ({
							file,
							delay
						}))
					},
					cachedFrames: cached.frames.map((frame) => frame.blob),
					onFirstFrame: (width, height) => {
						if (disposed || signal.aborted) return;
						container.replaceChildren(canvas);
						onReady(width, height);
					}
				});
				return;
			}
			const metadata = await getUgoiraMetadata(galleryId, signal);
			if (disposed || signal.aborted) return;
			const decodedFrames = [];
			let decodedFrameCount = 0;
			player = new ZipImagePlayer({
				canvas,
				chunkSize: ugoiraChunkBytes,
				trailerBytes: ugoiraTrailerBytes,
				onError: fail,
				source: metadata.src,
				metadata: {
					mime_type: metadata.mime_type,
					frames: metadata.frames
				},
				onFrameDecoded: ({ index, file, delay, blob }) => {
					decodedFrames[index] = {
						file,
						delay,
						blob
					};
					decodedFrameCount += 1;
					if (decodedFrameCount < metadata.frames.length) return;
					cacheUgoiraFrames(galleryId, decodedFrames);
				},
				onFirstFrame: (width, height) => {
					if (disposed || signal.aborted) return;
					container.replaceChildren(canvas);
					onReady(width, height);
				}
			});
		} catch (error) {
			fail(error);
		}
	})();
	return cleanup;
}

// src/features/ugoira-download.ts
const ZIP_PROGRESS_END = 40;
const FRAMES_PROGRESS_END = 95;
let warnedMissingDependencies = false;
function getUgoiraDownloadTools() {
	const { fflate, __pixivPreviewerGifenc: gifenc } = window;
	if (!fflate || !gifenc || typeof ImageDecoder !== "function" || typeof fflate.unzipSync !== "function" || typeof gifenc.GIFEncoder !== "function") {
		if (!warnedMissingDependencies) {
			warnedMissingDependencies = true;
			iLog.w("Ugoira download dependencies are unavailable.");
		}
		return null;
	}
	return {
		unzipSync: fflate.unzipSync,
		...gifenc
	};
}
function yieldToMain() {
	const scheduler = globalThis.scheduler;
	if (scheduler?.yield) return scheduler.yield();
	return new Promise((resolve) => setTimeout(resolve, 0));
}
async function fetchUgoiraZip(source, onProgress, onBytes, signal) {
	signal.throwIfAborted();
	let lastPercent = -1;
	const request = requestBlob(source, { headers: { Referer: "https://www.pixiv.net/" } }, (loaded, total) => {
		onBytes(loaded);
		if (!total) return;
		const percent = Math.min(ZIP_PROGRESS_END, loaded / total * ZIP_PROGRESS_END);
		if (percent < lastPercent + 1) return;
		lastPercent = percent;
		onProgress(percent);
	});
	const abort = () => request.abort();
	signal.addEventListener("abort", abort, { once: true });
	try {
		const blob = await request.promise;
		return new Uint8Array(await blob.arrayBuffer());
	} finally {
		signal.removeEventListener("abort", abort);
	}
}
async function loadFrameSource({ tools, metadata, onProgress, onBytes, signal, cachedFrames }) {
	if (cachedFrames) {
		onProgress(ZIP_PROGRESS_END);
		return { cachedFrames };
	}
	const zip = await fetchUgoiraZip(metadata.src, onProgress, onBytes, signal);
	signal.throwIfAborted();
	return { entries: tools.unzipSync(zip) };
}
async function readFrameData(source, index, file) {
	const cached = source.cachedFrames?.[index];
	if (cached) return new Uint8Array(await cached.blob.arrayBuffer());
	const data = source.entries?.[file];
	if (!data) throw new Error(`Frame ${file} is missing from the Ugoira ZIP`);
	return data;
}
function frameProgress(index, total) {
	return ZIP_PROGRESS_END + Math.round((index + 1) / total * 55);
}
async function encodeUgoiraGif({ tools, metadata, source, onProgress, signal }) {
	const frames = metadata.frames;
	if (!frames.length) throw new Error("No frames in the Ugoira metadata");
	const encoder = tools.GIFEncoder();
	const hasAlpha = metadata.mime_type.startsWith("image/png");
	const format = hasAlpha ? "rgba4444" : "rgb565";
	let canvas;
	let context = null;
	let width = 0;
	let height = 0;
	for (let index = 0; index < frames.length; index += 1) {
		signal.throwIfAborted();
		const frame = frames[index];
		const data = await readFrameData(source, index, frame.file);
		const decoder = new ImageDecoder({
			data,
			type: metadata.mime_type
		});
		let rgba;
		try {
			const { image } = await decoder.decode();
			try {
				signal.throwIfAborted();
				if (!canvas || !context) {
					width = image.displayWidth;
					height = image.displayHeight;
					canvas = new OffscreenCanvas(width, height);
					const created = canvas.getContext("2d", { willReadFrequently: true });
					if (!created) throw new Error("Unable to create the Ugoira GIF canvas");
					context = created;
				}
				const surface = context;
				surface.clearRect(0, 0, width, height);
				surface.drawImage(image, 0, 0);
				rgba = surface.getImageData(0, 0, width, height).data;
			} finally {
				image.close();
			}
		} finally {
			decoder.close();
		}
		const palette = tools.quantize(rgba, 256, hasAlpha ? {
			format,
			oneBitAlpha: true
		} : { format });
		const indexed = tools.applyPalette(rgba, palette, format);
		const transparentIndex = hasAlpha ? palette.findIndex((color) => color[3] === 0) : -1;
		encoder.writeFrame(indexed, width, height, {
			palette,
			delay: frame.delay,
			transparent: transparentIndex >= 0,
			transparentIndex: transparentIndex >= 0 ? transparentIndex : 0
		});
		onProgress(frameProgress(index, frames.length));
		await yieldToMain();
	}
	signal.throwIfAborted();
	encoder.finish();
	onProgress(100);
	return new Blob([encoder.bytes()], { type: "image/gif" });
}
async function encodeUgoiraApng({ metadata, source, onProgress, signal }) {
	const frames = metadata.frames;
	if (!frames.length) throw new Error("No frames in the Ugoira metadata");
	const rawFrames = [];
	for (let index = 0; index < frames.length; index += 1) {
		signal.throwIfAborted();
		rawFrames.push(await readFrameData(source, index, frames[index].file));
	}
	try {
		const bytes = buildApng(rawFrames.map((data, index) => ({
			data,
			delay: frames[index].delay
		})));
		onProgress(FRAMES_PROGRESS_END);
		onProgress(100);
		return new Blob([bytes], { type: "image/apng" });
	} catch {}
	const canvas = new OffscreenCanvas(1, 1);
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) throw new Error("Unable to create the Ugoira APNG canvas");
	let width = 0;
	let height = 0;
	const pngFrames = [];
	for (let index = 0; index < rawFrames.length; index += 1) {
		signal.throwIfAborted();
		const decoder = new ImageDecoder({
			data: rawFrames[index],
			type: metadata.mime_type
		});
		try {
			const { image } = await decoder.decode();
			try {
				signal.throwIfAborted();
				if (!width || !height) {
					width = image.displayWidth;
					height = image.displayHeight;
					canvas.width = width;
					canvas.height = height;
				}
				context.clearRect(0, 0, width, height);
				context.drawImage(image, 0, 0, width, height);
			} finally {
				image.close();
			}
		} finally {
			decoder.close();
		}
		const blob = await canvas.convertToBlob({ type: "image/png" });
		pngFrames.push(new Uint8Array(await blob.arrayBuffer()));
		onProgress(frameProgress(index, frames.length));
		await yieldToMain();
	}
	const bytes = buildApng(pngFrames.map((data, index) => ({
		data,
		delay: frames[index].delay
	})));
	onProgress(100);
	return new Blob([bytes], { type: "image/apng" });
}
async function createUgoiraAnimation({ tools, galleryId, format, onProgress, onBytes, signal }) {
	const cached = await getCachedUgoiraFrames(galleryId).catch(() => null);
	signal.throwIfAborted();
	const cachedFrames = cached?.frames.length ? cached.frames : void 0;
	const metadata = cachedFrames ? {
		src: "",
		originalSrc: "",
		mime_type: cachedFrames[0]?.blob.type || "image/jpeg",
		frames: cachedFrames.map(({ file, delay }) => ({
			file,
			delay
		}))
	} : await getUgoiraMetadata(galleryId, signal);
	signal.throwIfAborted();
	const source = await loadFrameSource({
		tools,
		metadata,
		onProgress,
		onBytes,
		signal,
		cachedFrames
	});
	return format === "apng" ? encodeUgoiraApng({
		metadata,
		source,
		onProgress,
		signal
	}) : encodeUgoiraGif({
		tools,
		metadata,
		source,
		onProgress,
		signal
	});
}

// src/utils/artwork-link.ts
const LINK_BLANK_ATTR = "data-pp-link-blank";
const SORT_ARTWORK_ATTR = "data-pp-sort-artwork";
const originalAttrsMap = /* @__PURE__ */ new WeakMap();
const stopClickPropagation = (event) => {
	event.stopPropagation();
};
/** 判断元素是否为作品详情链接，仅处理 `/artworks/<id>` 链接，不影响作者与标签链接 */
const getArtworkAnchor = (target) => {
	const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
	if (!element) return null;
	const link = element.closest("a");
	if (!(link instanceof HTMLAnchorElement)) return null;
	const href = link.getAttribute("href");
	if (!href || !/\/artworks\/(\d+)(#(\d+))?/.test(href)) return null;
	return link;
};
/** 为作品链接应用新标签页打开属性，首次修改前记录原属性以便关闭时还原 */
const applyArtworkLinkBlank = (anchor) => {
	if (!anchor.hasAttribute(LINK_BLANK_ATTR)) {
		originalAttrsMap.set(anchor, {
			target: anchor.getAttribute("target"),
			rel: anchor.getAttribute("rel")
		});
		anchor.setAttribute(LINK_BLANK_ATTR, "1");
	}
	anchor.setAttribute("target", "_blank");
	anchor.setAttribute("rel", "external");
	anchor.removeEventListener("click", stopClickPropagation);
	anchor.addEventListener("click", stopClickPropagation);
};
/** 仅撤销脚本对作品链接改写的属性和事件，恢复页面原本行为 */
const revertArtworkLinkBlank = (anchor) => {
	if (!anchor.hasAttribute(LINK_BLANK_ATTR)) return;
	const original = originalAttrsMap.get(anchor);
	if (original?.target !== null && original?.target !== void 0) anchor.setAttribute("target", original.target);
	else anchor.removeAttribute("target");
	if (original?.rel !== null && original?.rel !== void 0) anchor.setAttribute("rel", original.rel);
	else anchor.removeAttribute("rel");
	anchor.removeAttribute(LINK_BLANK_ATTR);
	anchor.removeEventListener("click", stopClickPropagation);
	originalAttrsMap.delete(anchor);
};
/** 标记由脚本排序生成的作品链接，并根据当前设置决定是否强制新标签页打开 */
const markSortedArtworkLink = (anchor, linkBlankEnabled) => {
	anchor.setAttribute(SORT_ARTWORK_ATTR, "1");
	if (linkBlankEnabled) applyArtworkLinkBlank(anchor);
};
/** 在“在新标签页打开作品”配置变更后同步页面中由脚本处理过的作品链接 */
const syncArtworkLinksBlank = (enabled) => {
	if (!enabled) {
		document.querySelectorAll(`a[${LINK_BLANK_ATTR}="1"]`).forEach(revertArtworkLinkBlank);
		return;
	}
	document.querySelectorAll(`a[${SORT_ARTWORK_ATTR}="1"]`).forEach(applyArtworkLinkBlank);
};

// src/utils/illustration.ts
const checkUsingTags = (tags, targetTags) => {
	for (const tag of tags) if (targetTags.includes(tag.toLowerCase())) return true;
	return false;
};
const checkIsR18 = (tags) => {
	return checkUsingTags(tags, R18_TAGS);
};
const checkIsR18G = (tags) => {
	return checkUsingTags(tags, R18G_TAGS);
};
const getIllustrationSensitivity = (tags) => {
	if (checkIsR18G(tags)) return "extreme";
	if (checkIsR18(tags)) return "sensitive";
	return "none";
};
/**
* 获取作品原图或动图下载时使用的子目录。
* 开启敏感内容分目录后，R18G 优先归入 extreme 目录，R18 归入 sensitive 目录，其余返回 `undefined`。
*/
const getDownloadDirectory = (tags, settings) => {
	return resolveSensitiveDownloadDirectory(settings, getIllustrationSensitivity(tags));
};
const checkIsUgoira = (illustType) => {
	return illustType === 2;
};
const checkIsUgoiraUsingTags = (tags) => {
	return checkUsingTags(tags, UGOIRA_TAGS);
};
const checkIsAiGenerated = (aiType) => {
	return aiType === 2;
};
const checkIsAiAssisted = (tags) => {
	return checkUsingTags(tags, AI_ASSISTED_TAGS);
};

// src/utils/utils.ts
/**
* 将 Pixiv 原图链接中形如 `123456-abcdef_p0.png` 的文件名规范化为 `123456_p0.png`
* （部分作品原图链接文件名中会插入一段哈希值，与 Pixiv 网页端展示的文件名不一致）
*/
const sanitizeIllustFilename = (filename) => {
	return filename.replace(/^(\d+)-[0-9a-zA-Z]+(_.*)$/, "$1$2");
};

// src/adapters/preview.ts
const ARTWORK_HREF_RE = /\/artworks\/(\d+)(#(\d+))?/;
function parseArtworkHref(href) {
	const match = href?.match(ARTWORK_HREF_RE);
	if (!match) return null;
	return {
		illustId: match[1],
		explicitIndex: match[3] ? Math.max(0, Number(match[3]) - 1) : void 0
	};
}
function isDirectUgoiraAnchor(anchor) {
	if (anchor.classList.contains("ugoku-illust")) return true;
	return Boolean(anchor.querySelector(":scope > div:first-of-type svg, :scope > div:first-of-type pixiv-icon[name=\"24/Play\"]"));
}
function disableUgoiraPlayOverlay(target) {
	target.parentElement?.querySelectorAll(":scope > svg").forEach((icon) => {
		icon.style.pointerEvents = "none";
	});
}
/** 把收藏状态写回详情；重复应用同一状态不会再次改变收藏数。 */
function applyBookmark(details, bookmarkId) {
	applyBookmarkState(details, bookmarkId);
	return {
		count: details.bookmarkUserTotal,
		favorited: Boolean(bookmarkId)
	};
}
function buildItems(illustId, pages) {
	return pages.regularUrls.map((previewUrl, index) => {
		const originalUrl = pages.originalUrls[index] ?? previewUrl;
		const rawName = new URL(originalUrl).pathname.split("/").pop() || "";
		return {
			previewUrl,
			originalUrl,
			filename: sanitizeIllustFilename(rawName || `${illustId}_p${index}.jpg`),
			width: pages.widths[index],
			height: pages.heights[index],
			recordLink: `https://www.pixiv.net/artworks/${illustId}#${index + 1}`
		};
	});
}
function isUgoiraArtwork({ type, tags }) {
	return checkIsUgoira(type) || checkIsUgoiraUsingTags(tags);
}
function buildMeta(details) {
	const { aiType, bookmarkId, bookmarkUserTotal, tags } = details;
	const badges = [];
	const isR18 = checkIsR18(tags);
	const isR18G = checkIsR18G(tags);
	const isAi = checkIsAiGenerated(aiType);
	const isAiAssisted = checkIsAiAssisted(tags);
	if (isR18 || isR18G) badges.push({
		text: isR18G ? "R-18G" : "R-18",
		background: "rgb(255, 64, 96)"
	});
	if (isUgoiraArtwork(details)) badges.push({
		text: "preview_ugoira",
		background: "rgb(14, 116, 144)"
	});
	if (isAi) badges.push({
		text: "artwork_aiGenerated",
		background: "rgb(162, 28, 175)"
	});
	else if (isAiAssisted) badges.push({
		text: "artwork_aiAssisted",
		background: "rgb(109, 40, 217)"
	});
	return {
		favorite: {
			count: bookmarkUserTotal,
			favorited: Boolean(bookmarkId)
		},
		badges
	};
}
function createPixivPreview(host, downloadManager) {
	injectStyle(`
._layout-thumbnail img + div {
  pointer-events: none;
}
pixiv-icon[name="24/Play"] {
  pointer-events: none;
}`, PREVIEW_STYLE_ID);
	const initialCacheMax = getSettings().previewCacheMaxEntries;
	const pagesCache = createLru(initialCacheMax);
	const pendingIllustPages = createPendingPromiseCache();
	setUgoiraMetaCacheMaxEntries(initialCacheMax);
	async function loadIllustPages(illustId, signal) {
		const memoryCached = pagesCache.get(illustId);
		if (memoryCached) return memoryCached;
		if (signal?.aborted) return Promise.reject(signal.reason);
		return raceWithSignal(pendingIllustPages.run(illustId, async () => {
			const persisted = await getCachedIllustPages(illustId).catch(() => null);
			if (persisted) {
				pagesCache.set(illustId, persisted);
				return persisted;
			}
			const response = await fetch(getIllustPagesRequestUrl(illustId), { credentials: "same-origin" });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const data = await response.json();
			if (data.error) {
				iLog.e(`An error occurred while requesting preview urls of illust ${illustId}: ${data.message}`);
				return null;
			}
			const pages = {
				regularUrls: data.body.map((item) => item.urls.regular),
				originalUrls: data.body.map((item) => item.urls.original),
				widths: data.body.map((item) => item.width),
				heights: data.body.map((item) => item.height)
			};
			pagesCache.set(illustId, pages);
			cacheIllustPages(illustId, pages);
			return pages;
		}), signal);
	}
	document.addEventListener("pointermove", (event) => {
		if (event.ctrlKey || event.metaKey || event.target === host.root.host || !getSettings().linkBlank) return;
		const anchor = getArtworkAnchor(event.target);
		if (anchor) applyArtworkLinkBlank(anchor);
	}, {
		capture: true,
		passive: true
	});
	const engine = createPreviewEngine(host, {
		findTarget(eventTarget) {
			return getArtworkAnchor(eventTarget);
		},
		getTargetId(target) {
			return target.getAttribute("href");
		},
		resolveGallery(target, signal) {
			const parsed = parseArtworkHref(target.getAttribute("href"));
			if (!parsed) return null;
			const { illustId, explicitIndex } = parsed;
			const directUgoira = isDirectUgoiraAnchor(target);
			if (directUgoira && !getSettings().enableAnimePreview) return null;
			const context = {
				target,
				details: getIllustrationDetailsWithCache(illustId, { maxStale: getSettings().previewDetailsMaxStaleMs }).catch((error) => {
					iLog.e(`An error occurred while fetching illustration details of ${illustId}:`, error);
					return null;
				})
			};
			if (directUgoira) {
				disableUgoiraPlayOverlay(target);
				return {
					id: illustId,
					items: [],
					context,
					async resolveDownloadItem() {
						try {
							const pages = await loadIllustPages(illustId);
							const [item] = pages ? buildItems(illustId, pages) : [];
							return item ?? null;
						} catch (error) {
							iLog.e(`Failed to request the Ugoira cover of illust ${illustId}:`, error);
							return null;
						}
					}
				};
			}
			const memoryCached = pagesCache.get(illustId);
			if (memoryCached) return {
				id: illustId,
				items: buildItems(illustId, memoryCached),
				explicitIndex,
				context
			};
			return (async () => {
				const pages = await loadIllustPages(illustId, signal);
				if (signal.aborted || !pages) return null;
				return {
					id: illustId,
					items: buildItems(illustId, pages),
					explicitIndex,
					context
				};
			})().catch((error) => {
				if (!signal.aborted) iLog.e(`An error occurred while requesting preview urls of illust ${illustId}:`, error);
				return null;
			});
		},
		async loadMeta(target, _galleryId, signal, context) {
			if (!context) return null;
			const details = await context.details;
			if (signal.aborted || !details) return null;
			context.resolved = details;
			if (isUgoiraArtwork(details) && getSettings().enableAnimePreview) disableUgoiraPlayOverlay(target);
			return buildMeta(details);
		},
		async toggleFavorite({ context, signal }) {
			const details = context?.resolved ?? await context?.details;
			if (!details) return null;
			signal.throwIfAborted();
			const currentlyBookmarked = Boolean(details.bookmarkId);
			const nextBookmarked = !currentlyBookmarked;
			try {
				const nativeMatch = resolveNativeBookmarkButton(context?.target, details.id, currentlyBookmarked);
				if (nativeMatch?.status === "ready") {
					const nextBookmarkId = await clickNativeBookmarkButton(nativeMatch.button, nextBookmarked, signal, {
						page: unsafeWindow,
						targetId: details.bookmarkId || details.id
					});
					return applyBookmark(details, syncNativeBookmark(details.id, nextBookmarkId));
				}
				return applyBookmark(details, await toggleBookmark(details.id, details.bookmarkId));
			} catch (error) {
				iLog.e(`Failed to change bookmark for illustration ${details.id}:`, error);
				throw error;
			}
		},
		subscribeFavorite(context, signal, onChange) {
			context?.details.then((details) => {
				if (!details || signal.aborted) return;
				subscribeBookmark(details.id, (bookmarkId) => {
					if (!signal.aborted) onChange(applyBookmark(details, bookmarkId));
				}, signal);
			});
		},
		renderCustomMedia({ gallery, container, signal, onReady, onError, setActions }) {
			if (!getSettings().enableAnimePreview) return false;
			const details = gallery.context?.resolved;
			if (gallery.items.length && (!details || !isUgoiraArtwork(details))) return false;
			const tools = getUgoiraDownloadTools();
			if (tools) setActions?.([{
				label: "preview_downloadUgoira",
				async run(onProgress) {
					const format = getSettings().ugoiraDownloadFormat;
					let tags = gallery.context?.resolved?.tags;
					if (!tags) gallery.context?.details.then((details) => {
						tags = details?.tags ?? [];
					});
					let cover = gallery.items[0]?.previewUrl;
					if (!cover) try {
						cover = (await gallery.resolveDownloadItem?.())?.previewUrl;
					} catch {}
					try {
						const status = await downloadManager.startGenerated({
							filename: `${gallery.id}_ugoira.${format}`,
							recordLink: `https://www.pixiv.net/artworks/${gallery.id}`,
							thumbnail: cover,
							resolveDirectory: () => getDownloadDirectory(tags ?? [], getSettings()),
							createBlob: (report, signal, onBytes) => createUgoiraAnimation({
								tools,
								galleryId: gallery.id,
								format,
								onProgress: report,
								onBytes,
								signal
							})
						}, onProgress);
						return status === "completed" || status === "sent" ? status : false;
					} catch (error) {
						iLog.e(`Failed to download Ugoira ${gallery.id} as ${format.toUpperCase()}:`, error);
						return false;
					}
				}
			}]);
			return renderPixivUgoira({
				galleryId: gallery.id,
				container,
				signal,
				onReady,
				onError
			});
		}
	}, pixivI18n, {
		settings: getSettings,
		subscribeSettings: (listener) => subscribeSettings(() => listener()),
		preloadCount: () => getSettings().previewPreloadCount,
		rememberLastPage: () => true,
		download(input, onProgress, _gallerySignal, context) {
			let tags;
			context?.details.then((details) => {
				tags = details?.tags ?? [];
			});
			return downloadManager.start({
				...input,
				resolveDirectory: () => getDownloadDirectory(tags ?? [], getSettings())
			}, onProgress);
		}
	});
	subscribeSettings((next, prev) => {
		if (next.previewCacheMaxEntries !== prev.previewCacheMaxEntries) {
			pagesCache.setMaxSize(next.previewCacheMaxEntries);
			setUgoiraMetaCacheMaxEntries(next.previewCacheMaxEntries);
		}
		if (next.linkBlank !== prev.linkBlank) syncArtworkLinksBlank(next.linkBlank);
		if (!next.enableAnimePreview && prev.enableAnimePreview) engine.stopCustomMedia();
	});
	return engine;
}

// src/features/local-tags-store.ts
let gmTagListenerRegistered = false;
let onRemoteLocalTagsUpdate = null;
let visitUrlWatcherRegistered = false;
let lastRecordedVisitTag = null;
/** 仅按路径变更重置已记录的访问标签，避免在同一标签页重复启停功能时重复计数 */
const resetLocalTagVisitTrackingOnPath = (pathname) => {
	if (getTagFromPath(pathname) !== lastRecordedVisitTag) lastRecordedVisitTag = null;
};
/** 同一路径下仅记录一次本地标签访问计数 */
const syncLocalTagVisitForPath = (pathname) => {
	const tag = getTagFromPath(pathname);
	if (tag && tag !== lastRecordedVisitTag) {
		lastRecordedVisitTag = tag;
		recordLocalTagVisit(tag);
		return true;
	}
	if (!tag) lastRecordedVisitTag = null;
	return false;
};
const setRemoteLocalTagsUpdateHandler = (handler) => {
	onRemoteLocalTagsUpdate = handler;
};
const ensureLocalTagGmListener = () => {
	if (gmTagListenerRegistered) return;
	gmTagListenerRegistered = true;
	GM_addValueChangeListener(LOCAL_TAGS_KEY, (_key, _oldValue, _newValue, remote) => {
		if (!remote) return;
		invalidateLocalTagState();
		onRemoteLocalTagsUpdate?.();
	});
};
const ensureLocalTagVisitUrlWatcher = () => {
	if (visitUrlWatcherRegistered) return;
	visitUrlWatcherRegistered = true;
	onUrlChange(() => resetLocalTagVisitTrackingOnPath(location.pathname));
};
const bindLocalTagFlushOnPageHide = () => {
	const onPageHide = () => void flushLocalTagState();
	const onVisibilityChange = () => {
		if (document.visibilityState === "hidden") onPageHide();
	};
	window.addEventListener("pagehide", onPageHide);
	document.addEventListener("visibilitychange", onVisibilityChange);
	return () => {
		window.removeEventListener("pagehide", onPageHide);
		document.removeEventListener("visibilitychange", onVisibilityChange);
	};
};

// src/icons/settings.svg
var settings_default = "<svg\n  xmlns=\"http://www.w3.org/2000/svg\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  aria-hidden=\"true\"\n  focusable=\"false\"\n>\n  <path\n    d=\"m9.2 4.6.8-2.6h4l.8 2.6 2.1 1.2 2.6-.6 2 3.5-1.8 2v2.5l1.8 2-2 3.5-2.6-.6-2.1 1.2L14 22h-4l-.8-2.6-2.1-1.2-2.6.6-2-3.5 1.8-2v-2.5l-1.8-2 2-3.5 2.6.6Z\"\n  />\n  <circle cx=\"12\" cy=\"12\" r=\"3\" />\n</svg>";

// src/utils/tag-colors.ts
const backgrounds = Object.values({
	red: [
		"#e7000b",
		"#c10007",
		"#9f0712"
	],
	orange: [
		"#f54a00",
		"#ca3500",
		"#9f2d00"
	],
	amber: [
		"#e17100",
		"#bb4d00",
		"#973c00"
	],
	yellow: [
		"#d08700",
		"#a65f00",
		"#894b00"
	],
	lime: [
		"#5ea500",
		"#497d00",
		"#3c6300"
	],
	green: [
		"#00a63e",
		"#008236",
		"#016630"
	],
	emerald: [
		"#009966",
		"#007a55",
		"#006045"
	],
	teal: [
		"#009689",
		"#00786f",
		"#005f5a"
	],
	cyan: [
		"#0092b8",
		"#007595",
		"#005f78"
	],
	sky: [
		"#0084d1",
		"#0069a8",
		"#00598a"
	],
	blue: [
		"#155dfc",
		"#1447e6",
		"#193cb8"
	],
	indigo: [
		"#4f39f6",
		"#432dd7",
		"#372aac"
	],
	violet: [
		"#7f22fe",
		"#7008e7",
		"#5d0ec0"
	],
	purple: [
		"#9810fa",
		"#8200db",
		"#6e11b0"
	],
	fuchsia: [
		"#c800de",
		"#a800b7",
		"#8a0194"
	],
	pink: [
		"#e60076",
		"#c6005c",
		"#a3004c"
	],
	rose: [
		"#ec003f",
		"#c70036",
		"#a50036"
	],
	slate: [
		"#45556c",
		"#314158",
		"#1d293d"
	],
	gray: [
		"#4a5565",
		"#364153",
		"#1e2939"
	],
	zinc: [
		"#52525c",
		"#3f3f47",
		"#27272a"
	],
	neutral: [
		"#525252",
		"#404040",
		"#262626"
	],
	stone: [
		"#57534d",
		"#44403b",
		"#292524"
	],
	mauve: [
		"#594c5b",
		"#463947",
		"#2a212c"
	],
	olive: [
		"#5b5b4b",
		"#474739",
		"#2b2b22"
	],
	mist: [
		"#4b585b",
		"#394447",
		"#22292b"
	],
	taupe: [
		"#5b4f4b",
		"#473c39",
		"#2b2422"
	]
}).flat();
const getLocalTagColor = (tag) => {
	const characters = Array.from(tag);
	const first = characters[0]?.codePointAt(0) ?? 0;
	const last = characters.at(-1)?.codePointAt(0) ?? 0;
	return backgrounds[(first * 31 + last) % backgrounds.length];
};

// src/features/local-tags-ui.ts
const TAG_LINK_SELECTOR = "a[href*=\"/tags/\"]:not(nav > a, .gtm-new-work-tag-event-click, .gtm-new-work-translate-tag-event-click, .gtm-new-work-tag-thumbnail-event-click, [data-ga4-label=\"tab_link\"], [data-ga4-label=\"suggest_chip\"], [data-ga4-label=\"delete_button\"], [data-ga4-label=\"submit_button\"])";
const PIXIV_FAVORITE_TAG_BUTTON_LABELS = [
	/^(?:编辑|編輯|(?:添加|新增)(?:进|到|至))(?:喜欢|喜爱|喜歡|喜愛)的(?:标签|標籤)$/,
	/^(?:Add to (?:your )?(?:favorites|favorite tags)|Edit (?:your )?favorite tags)$/i,
	/^お気に入り(?:に登録|タグを編集)$/,
	/^즐겨찾기(?:에 등록| 태그를 편집)$/
];
const POPOVER_ID = "pp-local-tag-popover";
const MANAGER_ID = "pp-local-tags-manager";
const STRIP_CLASS = "pp-local-tags";
const isFavoriteTagButtonLabel = (label) => {
	const trimmed = label.trim();
	return PIXIV_FAVORITE_TAG_BUTTON_LABELS.some((pattern) => pattern.test(trimmed));
};
const isLocalTagStripHostPath = (pathname) => {
	const normalized = pathname.replace(/^\/en(?=\/|$)/, "") || "/";
	return /^\/(?:illustration\/?|manga\/?|cate_r18\.php)?$/.test(normalized);
};
const extractArtworkIdFromThumbnail = (thumbnailUrl) => thumbnailUrl.match(/\/(\d+)(?:-[\da-zA-Z]+)?_p\d+/)?.[1] ?? null;
const calculatePopoverPosition = ({ linkOffsetLeft, linkOffsetTop, linkHeight, scrollLeft, scrollTop, viewportWidth, viewportHeight, popoverWidth, popoverHeight }) => {
	const linkTop = linkOffsetTop - scrollTop;
	const linkBottom = linkTop + linkHeight;
	return {
		left: Math.max(12, Math.min(linkOffsetLeft - scrollLeft, viewportWidth - popoverWidth - 12)),
		top: linkBottom + popoverHeight + 8 <= viewportHeight - 12 ? linkBottom + 8 : Math.max(12, linkTop - popoverHeight - 8)
	};
};
const injectLocalTagsStyles = () => {
	injectStyle(`
    #${POPOVER_ID}, #${MANAGER_ID}, .${STRIP_CLASS} {
      --pp-tag-bg: #fff; --pp-tag-fg: #333; --pp-tag-muted: #666;
      --pp-tag-border: #ddd; --pp-tag-chip: #f0f6fa;
      --pp-tag-danger: #dc2626; --pp-tag-danger-hover: #b91c1c;
      color: var(--pp-tag-fg); font: 14px/1.5 sans-serif;
      box-sizing: border-box;
    }
    #${POPOVER_ID} *, #${MANAGER_ID} *, .${STRIP_CLASS} * { box-sizing: border-box; }
    #${POPOVER_ID} {
      position: fixed; z-index: 100000; width: min(340px, calc(100vw - 24px));
      max-height: calc(100vh - 24px); overflow: auto; padding: 0;
      background: var(--pp-tag-bg); border: 1px solid var(--pp-tag-border);
      border-radius: 12px; box-shadow: 0 8px 32px #0003;
    }
    #${POPOVER_ID}[hidden] { display: none; }
    #${POPOVER_ID} .pp-tag-preview {
      display: block; height: 200px; overflow: hidden;
      border-radius: 11px 11px 0 0; background: var(--pp-tag-chip);
    }
    #${POPOVER_ID} .pp-tag-preview:focus-visible { outline-offset: -2px; }
    #${POPOVER_ID} img { display: block; width: 100%; height: 100%; object-fit: cover; }
    #${POPOVER_ID} img[hidden] { display: none; }
    #${POPOVER_ID} .pp-tag-content { padding: 16px; }
    #${POPOVER_ID} h2, #${MANAGER_ID} h2 { font-size: 18px; margin: 0 0 12px; overflow-wrap: anywhere; }
    #${POPOVER_ID} p { margin: 12px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    #${POPOVER_ID} .pp-tag-stats { color: var(--pp-tag-muted); font-size: 13px; }
    #${POPOVER_ID} .pp-tag-stats[hidden] { display: none; }
    #${POPOVER_ID} button, #${MANAGER_ID} button, .${STRIP_CLASS} button,
    .${STRIP_CLASS} a {
      border: 1px solid var(--pp-tag-border); border-radius: 6px;
      padding: 6px 10px; color: var(--pp-tag-fg); background: var(--pp-tag-chip);
      cursor: pointer; font: inherit; text-decoration: none; white-space: nowrap;
    }
    #${POPOVER_ID} button:hover, #${MANAGER_ID} button:hover,
    .${STRIP_CLASS} button:hover, .${STRIP_CLASS} a:hover { border-color: #0096fa; }
    #${MANAGER_ID} button.pp-tag-danger {
      color: #fff; background: var(--pp-tag-danger); border-color: var(--pp-tag-danger);
    }
    #${MANAGER_ID} button.pp-tag-danger:hover {
      background: var(--pp-tag-danger-hover); border-color: var(--pp-tag-danger-hover);
    }
    #${MANAGER_ID} button.pp-tag-icon, .${STRIP_CLASS} button.pp-tag-icon {
      display: inline-flex; align-items: center; justify-content: center;
      width: 32px; flex-shrink: 0; padding: 6px;
    }
    #${MANAGER_ID} .pp-tag-icon svg, .${STRIP_CLASS} .pp-tag-icon svg {
      width: 18px; height: 18px;
    }
    #${POPOVER_ID} :focus-visible, #${MANAGER_ID} :focus-visible,
    .${STRIP_CLASS} :focus-visible { outline: 2px solid #0096fa; outline-offset: 2px; }
    #${MANAGER_ID} {
      width: min(720px, calc(100vw - 32px)); max-height: calc(100vh - 48px);
      padding: 24px; border: 1px solid var(--pp-tag-border); border-radius: 12px;
      background: var(--pp-tag-bg); overflow: auto;
    }
    #${MANAGER_ID}::backdrop { background: #0006; }
    #${MANAGER_ID} header { display: flex; align-items: start; justify-content: space-between; gap: 16px; }
    #${MANAGER_ID} label { display: flex; align-items: center; gap: 8px; }
    #${MANAGER_ID} ul { list-style: none; padding: 0; margin: 16px 0 0; }
    #${MANAGER_ID} li { padding: 12px 0; border-top: 1px solid var(--pp-tag-border); }
    #${MANAGER_ID} li.pp-tag-dragging { opacity: .4; }
    #${MANAGER_ID} .pp-tag-heading { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
    #${MANAGER_ID} .pp-tag-metadata { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    #${MANAGER_ID} a { color: inherit; text-decoration: none; }
    #${MANAGER_ID} a:hover { text-decoration: underline; }
    #${MANAGER_ID} .pp-tag-drag {
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      width: 28px; height: 28px; padding: 0; cursor: grab;
    }
    #${MANAGER_ID} .pp-tag-drag:active { cursor: grabbing; }
    #${MANAGER_ID} .pp-tag-drag::before {
      content: ""; width: 2px; height: 2px; margin: -10px 5px 0 0;
      background: currentColor; border-radius: 50%;
      box-shadow: 5px 0, 0 5px, 5px 5px, 0 10px, 5px 10px;
    }
    #${MANAGER_ID} form { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    #${MANAGER_ID} input[type=text] {
      flex: 1; min-width: 120px; padding: 7px 10px; border: 1px solid var(--pp-tag-border);
      border-radius: 6px; color: var(--pp-tag-fg); background: var(--pp-tag-bg); font: inherit;
    }
    #${MANAGER_ID} small { color: var(--pp-tag-muted); margin-bottom: 8px; overflow-wrap: anywhere; }
    #${MANAGER_ID} button:disabled { opacity: .4; cursor: default; }
    .${STRIP_CLASS} { display: inline-flex; align-items: center; gap: 8px; margin-right: 8px; flex-shrink: 0; }
    .${STRIP_CLASS} [data-tag-links] { display: inline-flex; gap: 8px; }
    .${STRIP_CLASS} a { display: inline-flex; flex-direction: column; justify-content: center; line-height: 1.35; }
    .${STRIP_CLASS} a span { font-size: 14px; font-weight: bold; }
    .${STRIP_CLASS} a small { font-size: 10px; color: inherit; }
    @media (prefers-color-scheme: dark) {
      #${POPOVER_ID}, #${MANAGER_ID}, .${STRIP_CLASS} {
        --pp-tag-bg: #222; --pp-tag-fg: #eee; --pp-tag-muted: #aaa;
        --pp-tag-border: #555; --pp-tag-chip: #303c45;
      }
    }
  `, LOCAL_TAGS_STYLE_ID);
};
const createButton = (label, onClick) => {
	return $("<button>").attr("type", "button").text(label).css("height", "100%").on("click", onClick);
};
const createIconButton = (label, icon, onClick) => createButton(label, onClick).addClass("pp-tag-icon").attr({
	title: label,
	"aria-label": label
}).html(icon).css("height", "32px");
const createTagLink = ({ tag, label }) => {
	const background = getLocalTagColor(tag);
	const link = $("<a>").attr({
		href: `/tags/${encodeURIComponent(tag)}`,
		title: tag
	}).css({
		backgroundColor: background,
		color: "#fff"
	}).append($("<span>").text(label || tag));
	if (label) link.append($("<small>").text(tag));
	return link;
};
const getTagLink = (target) => {
	if (!(target instanceof Element)) return null;
	const link = $(target).closest(TAG_LINK_SELECTOR).get(0);
	if (!link) return null;
	const url = new URL($(link).prop("href"));
	if (url.origin !== location.origin) return null;
	return getTagFromPath(url.pathname) ? link : null;
};
const createLocalTagPopover = (deps) => {
	const popover = $("<div>").attr({
		id: POPOVER_ID,
		role: "dialog",
		"aria-label": Texts.tag_details
	}).prop("hidden", true);
	const preview = $("<a>").attr({
		class: "pp-tag-preview",
		target: "_blank",
		rel: "noopener noreferrer",
		"aria-label": Texts.tag_openPreview
	});
	const thumbnail = $("<img>").appendTo(preview);
	const content = $("<div>").addClass("pp-tag-content");
	const title = $("<h2>");
	const abstract = $("<p>").attr("aria-live", "polite");
	const stats = $("<p>").addClass("pp-tag-stats").attr("aria-live", "polite").prop("hidden", true);
	thumbnail.on("error", () => {
		thumbnail.prop("hidden", true);
		preview.removeAttr("href");
	});
	let activeLink = null;
	let activeTag = null;
	let scrollParents = $();
	const action = createButton(Texts.tag_add, () => {
		if (activeTag) deps.onAddTag(activeTag, action);
	});
	content.append(title, abstract, stats, action);
	popover.append(preview, content);
	popover.appendTo("body");
	const hide = () => {
		popover.prop("hidden", true);
		scrollParents.off("scroll.ppLocalTags");
		scrollParents = $();
		activeLink = null;
		activeTag = null;
	};
	const updateAction = () => {
		const pending = !!activeTag && deps.getAddingTag() === activeTag;
		action.prop("hidden", !activeTag || hasLocalTag(activeTag)).prop("disabled", pending).text(pending ? Texts.tag_adding : Texts.tag_add);
	};
	const position = () => {
		if (!activeLink || popover.prop("hidden")) return;
		const link = $(activeLink);
		const offset = link.offset();
		const viewport = $(window);
		const coords = calculatePopoverPosition({
			linkOffsetLeft: offset.left,
			linkOffsetTop: offset.top,
			linkHeight: link.outerHeight(),
			scrollLeft: viewport.scrollLeft(),
			scrollTop: viewport.scrollTop(),
			viewportWidth: viewport.width(),
			viewportHeight: viewport.height(),
			popoverWidth: popover.outerWidth(),
			popoverHeight: popover.outerHeight()
		});
		popover.css(coords);
	};
	const updateStats = async (tag, link) => {
		if (!hasLocalTag(tag)) return;
		const lastTotal = getLocalTag(tag)?.lastTotal;
		stats.text(formatText(Texts.tag_total, lastTotal ?? "-"));
		stats.prop("hidden", false);
		try {
			const total = await getTagCurrentTotal(tag);
			if (deps.isDisposed() || total === void 0 || activeLink !== link || activeTag !== tag) return;
			if (lastTotal === void 0) stats.text(formatText(Texts.tag_total, total));
			else {
				const added = total - lastTotal;
				stats.text(added >= 0 ? formatText(Texts.tag_totalAdded, total, added) : formatText(Texts.tag_totalRemoved, total, -added));
			}
			position();
		} catch {}
	};
	const show = async (link) => {
		if (deps.isDisposed()) return;
		const tag = getTagFromPath(new URL($(link).prop("href")).pathname);
		if (!tag || !$.contains($("html").get(0), link) || deps.isManagerOpen()) return;
		activeLink = link;
		activeTag = tag;
		title.text(tag);
		abstract.text(Texts.tag_loadingDetails);
		stats.prop("hidden", true).text("");
		thumbnail.prop("hidden", true).removeAttr("src");
		preview.removeAttr("href");
		popover.prop("hidden", false);
		scrollParents.off("scroll.ppLocalTags");
		scrollParents = $(link).parents();
		scrollParents.on("scroll.ppLocalTags", deps.onScrollHide);
		updateAction();
		position();
		updateStats(tag, link);
		try {
			const details = await getTagDetails(tag);
			if (deps.isDisposed() || activeLink !== link || activeTag !== tag) return;
			title.text(details.tag || tag);
			abstract.text(details.abstract || Texts.tag_noDescription);
			if (details.thumbnail) {
				const artworkId = extractArtworkIdFromThumbnail(details.thumbnail);
				if (artworkId) preview.attr("href", `https://www.pixiv.net/artworks/${artworkId}`);
				thumbnail.attr({
					alt: formatText(Texts.tag_thumbnail, details.tag || tag),
					src: details.thumbnail
				}).prop("hidden", false);
			}
		} catch {
			if (deps.isDisposed() || activeLink !== link || activeTag !== tag) return;
			abstract.text(Texts.tag_loadFailed);
		}
		if (!deps.isDisposed()) position();
	};
	const destroy = () => {
		scrollParents.off("scroll.ppLocalTags");
		scrollParents = $();
		activeLink = null;
		activeTag = null;
		popover.remove();
	};
	return {
		element: popover,
		getActiveLink: () => activeLink,
		getActiveTag: () => activeTag,
		isActionButton: (button) => button === action,
		show,
		hide,
		position,
		updateAction,
		destroy
	};
};
const createLocalTagsManager = (deps) => {
	const manager = $("<dialog>").attr({
		id: MANAGER_ID,
		closedby: "any",
		"aria-labelledby": "pp-local-tags-heading"
	}).appendTo("body");
	const isOpen = () => Boolean(manager.prop("open"));
	const close = () => {
		if (isOpen()) manager.get(0).close();
	};
	const render = () => {
		const focusKey = manager.find(":focus").attr("data-focus-key");
		const drafts = new Map(manager.find("input[type=\"text\"]").toArray().filter((input) => $(input).val() !== $(input).prop("defaultValue")).map((input) => [$(input).attr("data-focus-key"), $(input).val()]));
		manager.empty();
		const header = $("<header>");
		const heading = $("<h2>").attr("id", "pp-local-tags-heading").text(Texts.tag_manage);
		header.append(heading, createButton(Texts.close, () => manager.get(0).close()));
		const sortLabel = $("<label>");
		const autoSort = $("<input>").attr({
			type: "checkbox",
			"data-focus-key": "auto-sort"
		}).prop("checked", getLocalTagState().autoSort);
		autoSort.on("change", () => {
			setLocalTagAutoSort(autoSort.prop("checked"));
			deps.onRefresh();
		});
		sortLabel.append(autoSort, Texts.tag_autoSort);
		manager.append(header, sortLabel);
		const tags = getSortedLocalTags();
		if (!tags.length) manager.append($("<p>").text(Texts.tag_empty));
		const list = $("<ul>");
		let draggedRow = null;
		list.on("drop", (event) => {
			if (!draggedRow) return;
			event.preventDefault();
			moveLocalTag(draggedRow.attr("data-tag"), list.children().index(draggedRow));
			draggedRow = null;
			deps.onRefresh();
		});
		tags.forEach((item, index) => {
			const row = $("<li>").attr("data-tag", item.tag);
			const metadata = $("<div>").addClass("pp-tag-metadata").append($("<a>").attr({
				href: `/tags/${encodeURIComponent(item.tag)}`,
				target: "_blank",
				rel: "noopener noreferrer"
			}).text(item.tag), $("<small>").text(` · ${formatText(Texts.tag_visits, item.visits)}`));
			const rowHeading = $("<div>").addClass("pp-tag-heading");
			if (!autoSort.prop("checked")) {
				const handle = $("<button>").attr({
					type: "button",
					draggable: "true",
					title: Texts.tag_dragSort,
					"aria-label": formatText(Texts.tag_reorder, item.label || item.tag),
					"data-focus-key": `sort:${item.tag}`
				}).addClass("pp-tag-drag").on("dragstart", (event) => {
					draggedRow = row;
					const transfer = event.originalEvent.dataTransfer;
					transfer.effectAllowed = "move";
					transfer.setData("text/plain", item.tag);
					transfer.setDragImage(row.get(0), 0, 0);
					row.addClass("pp-tag-dragging");
				}).on("dragend", () => {
					if (!draggedRow) return;
					draggedRow = null;
					deps.onRefresh();
				}).on("keydown", (event) => {
					if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
					event.preventDefault();
					moveLocalTag(item.tag, index + (event.key === "ArrowUp" ? -1 : 1));
					deps.onRefresh();
				});
				rowHeading.append(handle);
				row.on("dragover", (event) => {
					if (!draggedRow) return;
					event.preventDefault();
					event.originalEvent.dataTransfer.dropEffect = "move";
					if (draggedRow.is(row)) return;
					const { top, height } = row.get(0).getBoundingClientRect();
					if (event.originalEvent.clientY < top + height / 2) row.before(draggedRow);
					else row.after(draggedRow);
				});
			}
			rowHeading.append(metadata);
			const form = $("<form>");
			const input = $("<input>").attr({
				type: "text",
				placeholder: Texts.tag_labelPlaceholder,
				"aria-label": formatText(Texts.tag_label, item.tag),
				"data-focus-key": `label:${item.tag}`
			}).prop("defaultValue", item.label).val(drafts.get(`label:${item.tag}`) ?? item.label);
			const save = $("<button>").attr({
				type: "submit",
				"data-focus-key": `save:${item.tag}`
			}).text(Texts.tag_saveLabel);
			form.on("submit", (event) => {
				event.preventDefault();
				const label = input.val().trim();
				renameLocalTag(item.tag, label);
				input.val(label).prop("defaultValue", label);
				deps.onRefresh();
			});
			const up = createButton(Texts.tag_moveUp, () => {
				moveLocalTag(item.tag, index - 1);
				deps.onRefresh();
			});
			const down = createButton(Texts.tag_moveDown, () => {
				moveLocalTag(item.tag, index + 1);
				deps.onRefresh();
			});
			up.attr({
				"data-focus-key": `up:${item.tag}`,
				"aria-label": formatText(Texts.tag_moveUpNamed, item.label || item.tag)
			}).prop({
				hidden: autoSort.prop("checked"),
				disabled: index === 0
			});
			down.attr({
				"data-focus-key": `down:${item.tag}`,
				"aria-label": formatText(Texts.tag_moveDownNamed, item.label || item.tag)
			}).prop({
				hidden: autoSort.prop("checked"),
				disabled: index === tags.length - 1
			});
			const remove = createIconButton(formatText(Texts.tag_remove, item.label || item.tag), trashIcon, () => {
				removeLocalTag(item.tag);
				deps.onRefresh();
			}).addClass("pp-tag-danger");
			form.append(input, save, up, down, remove);
			row.append(rowHeading, form);
			list.append(row);
		});
		manager.append(list);
		if (focusKey) manager.find("[data-focus-key]").filter((_, element) => $(element).attr("data-focus-key") === focusKey).trigger("focus");
	};
	const open = () => {
		if (!isOpen()) manager.empty();
		render();
		if (!isOpen()) manager.get(0).showModal();
	};
	const destroy = () => {
		close();
		manager.remove();
	};
	return {
		element: manager,
		isOpen,
		open,
		close,
		render,
		destroy
	};
};
const createLocalTagStripController = (deps) => {
	const renderStrip = (strip) => {
		strip.empty();
		const tag = getTagFromPath(location.pathname);
		if (tag) {
			if (hasLocalTag(tag)) strip.append(createButton(Texts.tag_manage, deps.onOpenManager));
			else {
				const addButton = createButton(Texts.tag_add, () => deps.onAddTag(tag, addButton));
				strip.append(addButton);
			}
			return;
		}
		const tags = getSortedLocalTags();
		strip.append(tags.length >= 10 ? createIconButton(Texts.tag_manage, settings_default, deps.onOpenManager) : createButton(Texts.tag_manage, deps.onOpenManager));
		const links = $("<span>").attr("data-tag-links", "");
		links.append(...tags.map(createTagLink));
		strip.append(links);
	};
	const mountStrip = (parent, before) => {
		if (parent.children(`.${"pp-local-tags"}`).length) return;
		const strip = $(parent.is("ul") ? "<li>" : "<span>").addClass(STRIP_CLASS);
		renderStrip(strip);
		before.before(strip);
	};
	const mountEntries = () => {
		if ($(`.${"pp-local-tags"}`).length) return;
		if (getTagFromPath(location.pathname)) {
			const edit = $("button").filter((_, button) => isFavoriteTagButtonLabel($(button).text())).first();
			if (edit.length) mountStrip(edit.parent(), edit);
		} else if (isLocalTagStripHostPath(location.pathname)) {
			const firstTag = $(TAG_LINK_SELECTOR).filter((_, link) => !$(link).closest(`.${"pp-local-tags"}, header`).length && !!getTagLink(link)).first();
			if (!firstTag.length) return;
			let first = firstTag;
			let parent = firstTag.parent();
			while (parent.length && !parent.is("body")) {
				if (parent.find("a[href*=\"/artworks/\"]").length) return;
				if (parent.find("a[href*=\"/tags/\"]:not(nav > a, .gtm-new-work-tag-event-click, .gtm-new-work-translate-tag-event-click, .gtm-new-work-tag-thumbnail-event-click, [data-ga4-label=\"tab_link\"], [data-ga4-label=\"suggest_chip\"], [data-ga4-label=\"delete_button\"], [data-ga4-label=\"submit_button\"])").length > 1 || parent.is("nav, ul, [role=tablist]") || ["flex", "inline-flex"].includes(parent.css("display"))) {
					mountStrip(parent, first);
					return;
				}
				first = parent;
				parent = parent.parent();
			}
		}
	};
	const refreshAll = () => {
		$(`.${STRIP_CLASS}`).each((_, strip) => renderStrip($(strip)));
	};
	const removeAll = () => {
		$(`.${STRIP_CLASS}`).remove();
	};
	return {
		refreshAll,
		mountEntries,
		removeAll
	};
};

// src/features/local-tags-interceptor.ts
const getTagFromSearchUrl = (url, baseHref = location.href, expectedOrigin = location.origin) => {
	try {
		const parsed = new URL(url, baseHref);
		if (parsed.origin !== expectedOrigin) return null;
		const match = parsed.pathname.match(/^\/ajax\/search\/top\/([^/]+)\/?$/);
		if (!match) return null;
		return decodeURIComponent(match[1]);
	} catch {
		return null;
	}
};
const extractTagSearchBody = (data) => {
	const response = data;
	if (!response || response.error) return void 0;
	return response.body;
};
const recordTagSearchTotal = (tag, data) => {
	if (!getSettings().enableLocalTags || getTagFromPath(location.pathname) !== tag) return false;
	const body = extractTagSearchBody(data);
	if (body === void 0) return false;
	recordTagTotal(tag, body);
	return true;
};
let isSearchIntercepted = false;
/** 拦截页面自身的标签 top 搜索请求，记录访问标签页时的作品总数（仅安装一次） */
const interceptTagSearchRequests = () => {
	if (isSearchIntercepted) return;
	isSearchIntercepted = true;
	try {
		interceptNetwork(unsafeWindow, (url) => getSettings().enableLocalTags && getTagFromSearchUrl(url) !== null, (data, url) => {
			const tag = getTagFromSearchUrl(url);
			if (tag) recordTagSearchTotal(tag, data);
		});
	} catch (error) {
		iLog.w("Failed to intercept requests for local tags:", error);
	}
};

// src/features/local-tags.ts
let activeLocalTagsTeardown = null;
const unloadLocalTags = () => {
	if (!activeLocalTagsTeardown) return;
	activeLocalTagsTeardown();
	activeLocalTagsTeardown = null;
};
const loadLocalTags = () => {
	if (activeLocalTagsTeardown || $(`#${"pp-local-tag-popover"}`).length) return;
	ensureLocalTagVisitUrlWatcher();
	ensureLocalTagGmListener();
	injectLocalTagsStyles();
	let disposed = false;
	let addingTag = null;
	let showTimer;
	let hideTimer;
	const clearTimers = () => {
		clearTimeout(showTimer);
		clearTimeout(hideTimer);
		showTimer = void 0;
		hideTimer = void 0;
	};
	const manager = createLocalTagsManager({ onRefresh: () => refresh() });
	const hidePopover = () => {
		clearTimers();
		popover.hide();
	};
	const addTagFromApi = (tag, button) => {
		if (addingTag) return;
		addingTag = tag;
		button?.prop("disabled", true);
		button?.text(Texts.tag_adding);
		popover.updateAction();
		getTagTranslation(tag).then((label) => {
			if (disposed || !getSettings().enableLocalTags) return;
			addLocalTag(tag, label);
			refresh();
		}).finally(() => {
			addingTag = null;
			if (disposed) return;
			button?.prop("disabled", false);
			popover.updateAction();
		}).catch((error) => {
			if (disposed) return;
			if (!popover.isActionButton(button) || popover.getActiveTag() === tag) button?.text(Texts.tag_addFailed);
			iLog.w("Failed to add local tag:", error);
		});
	};
	const popover = createLocalTagPopover({
		isDisposed: () => disposed,
		isManagerOpen: () => manager.isOpen(),
		getAddingTag: () => addingTag,
		onAddTag: addTagFromApi,
		onScrollHide: hidePopover
	});
	const openManager = () => {
		hidePopover();
		manager.open();
	};
	const strips = createLocalTagStripController({
		onOpenManager: openManager,
		onAddTag: addTagFromApi
	});
	function refresh() {
		if (disposed) return;
		strips.refreshAll();
		popover.updateAction();
		popover.position();
		if (manager.isOpen()) manager.render();
	}
	const enter = (event) => {
		const target = event.target;
		if ($(target).closest(popover.element).length) {
			clearTimeout(hideTimer);
			hideTimer = void 0;
			return;
		}
		const link = getTagLink(target);
		if (!link || $(link).closest(manager.element).length) return;
		clearTimeout(hideTimer);
		hideTimer = void 0;
		if (link === popover.getActiveLink()) return;
		clearTimeout(showTimer);
		showTimer = setTimeout(() => void popover.show(link), getSettings().localTagPopoverShowDelayMs);
	};
	const leave = (event) => {
		const link = getTagLink(event.target);
		const target = event.target;
		if (!link && !$(target).closest(popover.element).length) return;
		const related = event.relatedTarget;
		if (related instanceof Node && ($(related).closest(popover.element).length || link && $(related).closest(link).length)) return;
		clearTimeout(showTimer);
		showTimer = void 0;
		clearTimeout(hideTimer);
		hideTimer = setTimeout(hidePopover, getSettings().localTagPopoverHideDelayMs);
	};
	$(document).on("mouseover.ppLocalTags", enter).on("focusin.ppLocalTags", enter).on("mouseout.ppLocalTags", leave).on("focusout.ppLocalTags", leave).on("keydown.ppLocalTags", (event) => {
		if (event.key === "Escape") hidePopover();
	}).on("scroll.ppLocalTags", hidePopover);
	$(window).on("resize.ppLocalTags", popover.position);
	const visitPage = () => {
		if (disposed) return;
		if (syncLocalTagVisitForPath(location.pathname)) refresh();
	};
	const stopUrlChange = onUrlChange(() => {
		if (disposed) return;
		hidePopover();
		manager.close();
		strips.removeAll();
		visitPage();
		strips.mountEntries();
	});
	setRemoteLocalTagsUpdateHandler(refresh);
	const unbindPageHide = bindLocalTagFlushOnPageHide();
	const debouncedObserver = debounce(() => {
		if (disposed) return;
		const activeLink = popover.getActiveLink();
		if (activeLink && !$.contains($("html").get(0), activeLink)) hidePopover();
		strips.mountEntries();
	}, () => getSettings().localTagRenderDebounceMs, { maxWait: () => Math.max(500, getSettings().localTagRenderDebounceMs * 3) });
	const observer = new MutationObserver(debouncedObserver);
	observer.observe($("body").get(0), {
		childList: true,
		subtree: true
	});
	const unsubscribeSettings = subscribeSettings((next, prev) => {
		if (next.localTagPopoverShowDelayMs !== prev.localTagPopoverShowDelayMs || next.localTagPopoverHideDelayMs !== prev.localTagPopoverHideDelayMs) clearTimers();
		if (next.localTagRenderDebounceMs !== prev.localTagRenderDebounceMs && debouncedObserver.isPending()) {
			debouncedObserver.cancel();
			debouncedObserver();
		}
	});
	activeLocalTagsTeardown = () => {
		disposed = true;
		unsubscribeSettings();
		flushLocalTagState();
		clearTimers();
		debouncedObserver.cancel();
		observer.disconnect();
		popover.destroy();
		$(document).off(".ppLocalTags");
		$(window).off(".ppLocalTags");
		stopUrlChange();
		unbindPageHide();
		setRemoteLocalTagsUpdateHandler(null);
		manager.destroy();
		strips.removeAll();
	};
	visitPage();
	strips.mountEntries();
};

// src/utils/dom.ts
/**
* 等待条件成立后取一次值并执行操作。
* Pixiv 的部分节点由前端异步渲染，`DOMContentLoaded` 时未必存在，
* 因此需要有限次重试；用尽后通过 `onGiveUp` 告知调用方。
*/
const waitFor = (probe, action, { interval, maxAttempts, onGiveUp } = {}) => {
	const settings = getSettings();
	const probeInterval = interval ?? settings.domProbeIntervalMs;
	const probeMaxAttempts = maxAttempts ?? settings.domProbeMaxAttempts;
	let attempt = 1;
	let timer;
	const step = () => {
		const value = probe();
		if (value) {
			action(value);
			return;
		}
		if (attempt >= probeMaxAttempts) {
			onGiveUp?.();
			return;
		}
		attempt += 1;
		timer = setTimeout(deferredStep, probeInterval);
	};
	/**
	* 后续尝试在定时器中执行，异常无法传播回调用方，只能就地记录并停止。
	* 首次尝试不经过这里，其异常会照常抛给调用方的 `try/catch`。
	*/
	const deferredStep = () => {
		try {
			step();
		} catch (error) {
			iLog.e("Failed to wait for a condition:", error);
		}
	};
	step();
	return () => clearTimeout(timer);
};

// src/icons/play.svg
var play_default = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg viewBox=\"0 0 24 24\"\n     style=\"width: 48px; height: 48px; stroke: none; line-height: 0; font-size: 0px; vertical-align: middle;\">\n    <circle cx=\"12\"\n            cy=\"12\"\n            r=\"10\"\n            style=\"fill: rgba(0, 0, 0, 0.32);\" />\n    <path d=\"M9,8.74841664 L9,15.2515834 C9,15.8038681 9.44771525,16.2515834 10,16.2515834&#xA;C10.1782928,16.2515834 10.3533435,16.2039156 10.5070201,16.1135176 L16.0347118,12.8619342&#xA;C16.510745,12.5819147 16.6696454,11.969013 16.3896259,11.4929799&#xA;C16.3034179,11.3464262 16.1812655,11.2242738 16.0347118,11.1380658 L10.5070201,7.88648243&#xA;C10.030987,7.60646294 9.41808527,7.76536339 9.13806578,8.24139652&#xA;C9.04766776,8.39507316 9,8.57012386 9,8.74841664 Z\"\n          style=\"fill: rgb(245, 245, 245);\" />\n</svg>";

// src/icons/heart.svg
var heart_default = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg viewBox=\"0 0 32 32\"\n     width=\"32\"\n     height=\"32\">\n    <path d=\"&#xA;M21,5.5 C24.8659932,5.5 28,8.63400675 28,12.5 C28,18.2694439 24.2975093,23.1517313 17.2206059,27.1100183&#xA;C16.4622493,27.5342993 15.5379984,27.5343235 14.779626,27.110148 C7.70250208,23.1517462 4,18.2694529 4,12.5&#xA;C4,8.63400691 7.13400681,5.5 11,5.5 C12.829814,5.5 14.6210123,6.4144028 16,7.8282366&#xA;C17.3789877,6.4144028 19.170186,5.5 21,5.5 Z\" />\n    <path d=\"M16,11.3317089 C15.0857201,9.28334665 13.0491506,7.5 11,7.5&#xA;C8.23857625,7.5 6,9.73857647 6,12.5 C6,17.4386065 9.2519779,21.7268174 15.7559337,25.3646328&#xA;C15.9076021,25.4494645 16.092439,25.4494644 16.2441073,25.3646326 C22.7480325,21.7268037 26,17.4385986 26,12.5&#xA;C26,9.73857625 23.7614237,7.5 21,7.5 C18.9508494,7.5 16.9142799,9.28334665 16,11.3317089 Z\"\n          style=\"fill: #fafafa;\" />\n</svg>";

// src/icons/heart-filled.svg
var heart_filled_default = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg viewBox=\"0 0 32 32\"\n     width=\"32\"\n     height=\"32\">\n    <path d=\"&#xA;M21,5.5 C24.8659932,5.5 28,8.63400675 28,12.5 C28,18.2694439 24.2975093,23.1517313 17.2206059,27.1100183&#xA;C16.4622493,27.5342993 15.5379984,27.5343235 14.779626,27.110148 C7.70250208,23.1517462 4,18.2694529 4,12.5&#xA;C4,8.63400691 7.13400681,5.5 11,5.5 C12.829814,5.5 14.6210123,6.4144028 16,7.8282366&#xA;C17.3789877,6.4144028 19.170186,5.5 21,5.5 Z\" />\n    <path d=\"M16,11.3317089 C15.0857201,9.28334665 13.0491506,7.5 11,7.5&#xA;C8.23857625,7.5 6,9.73857647 6,12.5 C6,17.4386065 9.2519779,21.7268174 15.7559337,25.3646328&#xA;C15.9076021,25.4494645 16.092439,25.4494644 16.2441073,25.3646326 C22.7480325,21.7268037 26,17.4385986 26,12.5&#xA;C26,9.73857625 23.7614237,7.5 21,7.5 C18.9508494,7.5 16.9142799,9.28334665 16,11.3317089 Z\"\n          style=\"fill: #dc2626;\" />\n</svg>";

// src/features/sort-notice.ts
const SORT_ERROR_PANEL_ID = "pp-sort-error";
const SORT_RATE_LIMIT_PANEL_ID = "pp-sort-rate-limit";
const SORT_PARTIAL_PANEL_ID = "pp-sort-partial";
const showSortNotice = (id, title, message, actions) => {
	injectStyle(`
      .pp-sort-notice {
        position: fixed; right: 20px; bottom: 20px; z-index: 100002;
        width: min(400px, calc(100vw - 40px)); max-height: calc(100vh - 40px);
        box-sizing: border-box; padding: 14px 16px; overflow: auto;
        overflow-wrap: anywhere; font: 14px/1.5 sans-serif;
        color-scheme: light dark; background: Canvas; color: CanvasText;
        border: 1px solid GrayText; border-radius: 12px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, .24);
      }
      #${SORT_RATE_LIMIT_PANEL_ID} { z-index: 100003; }
      .pp-sort-notice p { margin: 6px 0 12px; }
      .pp-sort-notice footer {
        display: flex; align-items: center; flex-wrap: wrap;
        justify-content: space-between; gap: 8px;
      }
      .pp-sort-notice a { color: LinkText; text-decoration: underline; }
      .pp-sort-notice button {
        padding: 4px 8px; border: 1px solid GrayText; border-radius: 6px;
        background: Canvas; color: inherit; font: inherit; cursor: pointer;
      }
      .pp-sort-notice :is(a, button):focus-visible {
        outline: 2px solid Highlight; outline-offset: 2px;
      }
    `, "pp-sort-notice-style");
	$(`#${id}`).remove();
	const alert = $("<div>").attr("role", "alert");
	const panel = $("<aside>").attr("id", id).addClass("pp-sort-notice").append(alert, $("<footer>").append(actions)).appendTo("body");
	alert.append($("<strong>").text(title), $("<p>").text(message));
	return panel;
};
const showSortError = (error, title = Texts.sort_failed, returnFocus = null) => {
	const message = error instanceof Error ? error.message : String(error);
	const close = () => {
		const hadFocus = panel.get(0)?.contains(document.activeElement);
		panel.remove();
		if (hadFocus) returnFocus?.focus();
	};
	const issueLink = $("<a>").attr({
		href: "https://github.com/LolipopJ/PixivPreviewerL/issues",
		target: "_blank",
		rel: "noopener noreferrer"
	}).text(Texts.sort_reportIssue);
	const closeButton = $("<button>").attr("type", "button").text(Texts.close).on("click", close);
	const panel = showSortNotice(SORT_ERROR_PANEL_ID, title, message, issueLink.add(closeButton));
	panel.on("keydown", (event) => {
		if (event.key !== "Escape") return;
		event.preventDefault();
		event.stopPropagation();
		close();
	});
};
const showSortPartial = (missingCounts) => {
	const closeButton = $("<button>").attr("type", "button").text(Texts.close);
	const panel = showSortNotice(SORT_PARTIAL_PANEL_ID, Texts.sort_partialTitle, formatText(Texts.sort_partialBody, missingCounts), closeButton);
	closeButton.on("click", () => panel.remove());
};
const showSortRateLimit = (abort, returnFocus = null) => {
	const button = $("<button>").attr("type", "button").text(Texts.sort_abort).on("click", () => {
		const hadFocus = button.is(":focus");
		abort();
		panel.remove();
		if (hadFocus) returnFocus?.focus();
	});
	const panel = showSortNotice(SORT_RATE_LIMIT_PANEL_ID, Texts.sort_rateLimited, Texts.sort_rateLimitHelp, button);
	return {
		setRetryTimes: (retryTimes) => panel.find("p").text(`${Texts.sort_rateLimitHelp} ${formatText(Texts.sort_rateLimitRetry, retryTimes)}`),
		remove: () => panel.remove()
	};
};

// src/features/sort-bookmark.ts
const createSortBookmarkButton = (illustId, initialBookmarkId, onToggle, signal) => {
	injectStyle(`
      .pp-sort-bookmark {
        position: absolute; right: 4px; bottom: 4px;
        display: grid; place-items: end center; width: 36px; height: 36px;
        padding: 0; border: 0; border-radius: 50%;
        background: transparent; cursor: pointer;
      }
      .pp-sort-bookmark:disabled { cursor: wait; opacity: .65; }
      .pp-sort-bookmark:focus-visible { outline: 2px solid #0096fa; }
      .pp-sort-bookmark svg {
        display: block; width: 32px; height: 32px;
        /* 补偿 SVG 底部留白，使爱心图案的底边与收藏数对齐。 */
        transform: translateY(4.6px);
      }
    `, "pp-sort-bookmark-style");
	let bookmarkId = initialBookmarkId;
	const button = $("<button>").attr({
		type: "button",
		"aria-label": Texts.sort_bookmark
	}).addClass("pp-sort-bookmark");
	const render = () => {
		button.attr({
			"aria-pressed": String(Boolean(bookmarkId)),
			title: bookmarkId ? Texts.sort_removeBookmark : Texts.sort_bookmark
		}).html(bookmarkId ? heart_filled_default : heart_default).find("svg").attr("aria-hidden", "true");
	};
	render();
	subscribeBookmark(illustId, (next) => {
		const bookmarked = Boolean(next);
		const prevBookmarked = Boolean(bookmarkId);
		bookmarkId = next;
		if (bookmarked === prevBookmarked) return;
		render();
		onToggle(bookmarked);
	}, signal);
	button.on("click", async (event) => {
		event.stopPropagation();
		if (button.prop("disabled")) return;
		button.prop("disabled", true).attr("aria-busy", "true");
		try {
			await toggleBookmark(illustId, bookmarkId);
		} catch (error) {
			iLog.e("Failed to change bookmark for illustration:", illustId, error);
			const element = button.get(0);
			if (element?.isConnected) showSortError(error, Texts.sort_bookmarkFailed, element);
		} finally {
			button.prop("disabled", false).removeAttr("aria-busy");
		}
	});
	return button;
};

// src/features/sort-pipeline.ts
const USER_TYPE_ARTWORKS_PER_PAGE = 48;
const SEARCH_RESULT_SORT_TYPES = /* @__PURE__ */ new Set([
	0,
	1,
	2,
	3,
	4
]);
const USER_PROFILE_SORT_TYPES = /* @__PURE__ */ new Set([
	7,
	8,
	9
]);
const GAP_LIST_SORT_TYPES = /* @__PURE__ */ new Set([
	5,
	6,
	7,
	8,
	9,
	10
]);
const isSearchResultSortType = (type) => SEARCH_RESULT_SORT_TYPES.has(type);
const isUserProfileSortType = (type) => USER_PROFILE_SORT_TYPES.has(type);
const isGapListSortType = (type) => GAP_LIST_SORT_TYPES.has(type);
const getSortPathname = (url) => url.pathname.replace(/^\/en(?=\/)/, "");
const getSortPageKey = (url) => {
	const params = new URLSearchParams(url.search);
	params.sort();
	return `${getSortPathname(url)}?${params}`;
};
const mergeSortUrlSearchParams = (baseSearchParams, pageSearchParams) => {
	const merged = new URLSearchParams(baseSearchParams);
	pageSearchParams.forEach((value, key) => {
		merged.set(key, value);
	});
	return merged;
};
const selectUserIllustrationIds = (type, collection) => {
	if (type === 7) return collection.artworks;
	if (type === 8) return collection.illusts;
	return collection.manga;
};
const buildSortPageSearchParams = (type, baseSearchParams, page, userWorkIds) => {
	const searchParams = new URLSearchParams(baseSearchParams);
	searchParams.set("p", String(page));
	if (isUserProfileSortType(type)) {
		searchParams.set("is_first_page", page > 1 ? "0" : "1");
		searchParams.delete("ids[]");
		const ids = userWorkIds ?? [];
		const lastPage = Math.ceil(ids.length / 48);
		if (page > lastPage) throw new Error(formatText(Texts.sort_emptyWorksPage, page));
		const fromIndex = (page - 1) * 48;
		ids.slice(fromIndex, page * 48).forEach((id) => searchParams.append("ids[]", id));
		return {
			searchParams,
			lastPage
		};
	}
	if (type === 10) searchParams.set("offset", String((page - 1) * 48));
	return { searchParams };
};
const shouldStopOnEmptyArtworkPage = ({ page, startPage, lastPage, responseLastPage }) => {
	const expectedLastPage = lastPage ?? responseLastPage;
	if (page === startPage || expectedLastPage !== void 0 && page <= expectedLastPage) return false;
	return true;
};
const filterAndSortDetailedIllustrations = (detailedIllustrations, { favFilter, orderType }) => {
	let missingBookmarkCounts = 0;
	const filtered = [];
	for (const illustration of detailedIllustrations) if (illustration.bookmarkCountUnknown) {
		missingBookmarkCounts += 1;
		if (favFilter <= 0) filtered.push(illustration);
	} else if (illustration.bookmarkUserTotal >= favFilter) filtered.push(illustration);
	filtered.sort(orderType === "bookmark" ? (a, b) => b.bookmarkUserTotal - a.bookmarkUserTotal : (a, b) => Date.parse(b.createDate) - Date.parse(a.createDate));
	return {
		illustrations: filtered,
		missingBookmarkCounts
	};
};
const resolveNextSortPageNumber = ({ currentUrlHref, trackedPageHref, currentPageNumber, nextSortPage, isListConnected }) => {
	if (currentUrlHref === trackedPageHref && nextSortPage && isListConnected) return nextSortPage;
	return currentPageNumber + 1;
};
const parseExcludedTags = (raw) => raw.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean);
/** 仅依据列表字段即可判定的过滤条件，在请求作品详情前先剔除。 */
const filterListIllustrations = (illustrations, { hideFavorite, hideByTag, hideByTagList, aiFilter, aiAssistedFilter }) => {
	const excludedTags = hideByTag ? parseExcludedTags(hideByTagList) : [];
	return illustrations.filter((illustration) => {
		if (String(illustration.userId) === "0") return false;
		if (hideFavorite && illustration.bookmarkData) return false;
		if (aiFilter && checkIsAiGenerated(illustration.aiType)) return false;
		if (aiAssistedFilter && checkIsAiAssisted(illustration.tags)) return false;
		if (excludedTags.length > 0 && illustration.tags.some((tag) => excludedTags.includes(tag.toLowerCase()))) return false;
		return true;
	});
};
/** 根据当前路由获取接口参数 */
function getSortOptionsFromUrl(url) {
	const { searchParams } = url;
	const pathname = getSortPathname(url);
	let type;
	let api;
	let defaultSearchParams;
	let searchWord;
	let match;
	if (match = pathname.match(/^\/tags\/([^/]+)\/(artworks|illustrations|manga)$/)) {
		const tagName = match[1];
		switch (match[2]) {
			case "artworks":
				type = 0;
				api = `/ajax/search/artworks/${tagName}`;
				defaultSearchParams = `word=${tagName}&order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=all&lang=zh`;
				break;
			case "illustrations":
				type = 1;
				api = `/ajax/search/illustrations/${tagName}`;
				defaultSearchParams = `word=${tagName}&order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=illust_and_ugoira&lang=zh`;
				break;
			case "manga":
				type = 2;
				api = `/ajax/search/manga/${tagName}`;
				defaultSearchParams = `word=${tagName}&order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=manga&lang=zh`;
		}
	} else if (pathname === "/search") {
		searchWord = searchParams.get("q")?.trim();
		if (!searchWord) return;
		const tagName = encodeURIComponent(searchWord);
		switch (searchParams.get("type")) {
			case "illust_ugoira":
				type = 3;
				api = `/ajax/search/illustrations/${tagName}`;
				defaultSearchParams = "order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=illust_and_ugoira&lang=zh";
				break;
			case "manga":
				type = 4;
				api = `/ajax/search/manga/${tagName}`;
				defaultSearchParams = "order=date_d&mode=all&p=1&csw=0&s_mode=s_tag_full&type=manga&lang=zh";
		}
	} else if (match = pathname.match(/^\/bookmark_new_illust(_r18)?\.php$/)) {
		const isR18 = !!match[1];
		api = "/ajax/follow_latest/illust";
		type = isR18 ? 6 : 5;
		defaultSearchParams = `mode=${isR18 ? "r18" : "all"}&lang=zh`;
	} else if (match = pathname.match(/^\/users\/(\d+)\/bookmarks\/artworks$/)) {
		const userId = match[1];
		type = 10;
		api = `/ajax/user/${userId}/illusts/bookmarks`;
		defaultSearchParams = `tag=&offset=0&limit=${48}&rest=show&lang=zh`;
	} else if (match = pathname.match(/^\/users\/(\d+)\/(artworks|illustrations|manga)$/)) {
		const userId = match[1];
		const filterType = match[2];
		api = `/ajax/user/${userId}/profile/illusts`;
		switch (filterType) {
			case "artworks":
				type = 7;
				defaultSearchParams = `work_category=illustManga&is_first_page=1&sensitiveFilterMode=userSetting&user_id=${userId}&lang=zh`;
				break;
			case "illustrations":
				type = 8;
				defaultSearchParams = `work_category=illust&is_first_page=1&sensitiveFilterMode=userSetting&user_id=${userId}&lang=zh`;
				break;
			case "manga":
				type = 9;
				defaultSearchParams = `work_category=manga&is_first_page=1&sensitiveFilterMode=userSetting&user_id=${userId}&lang=zh`;
		}
	}
	if (type === void 0 || api === void 0 || defaultSearchParams === void 0) return;
	const params = new URLSearchParams(defaultSearchParams);
	if (searchWord !== void 0) params.set("word", searchWord);
	return {
		type,
		api,
		searchParams: params
	};
}
function getArtworkPageFromResponse(type, response) {
	const body = response?.body;
	if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error(Texts.sort_invalidWorksResponse);
	let page;
	switch (type) {
		case 0:
			page = body.illustManga;
			break;
		case 1:
		case 3:
			page = body.illust;
			break;
		case 2:
		case 4:
			page = body.manga;
			break;
		case 5:
		case 6:
			page = { data: body.thumbnails?.illust };
			break;
		case 7:
		case 8:
		case 9:
		case 10: if (body.works && typeof body.works === "object") {
			page = { data: Object.values(body.works) };
			if (type === 10 && typeof body.total === "number") page.lastPage = Math.ceil(body.total / 48);
		}
	}
	const { data, lastPage } = page ?? {};
	if (!Array.isArray(data) || data.some((work) => !work || typeof work.id !== "string" && typeof work.id !== "number")) throw new Error(Texts.sort_invalidWorksResponse);
	return {
		illustrations: data,
		lastPage: lastPage !== void 0 && Number.isSafeInteger(lastPage) && lastPage >= 0 ? lastPage : void 0
	};
}

// src/features/sort-dom.ts
const ARTWORK_LINK_SELECTOR = "a[href*=\"/artworks/\"]";
const SEARCH_WORKS_CONTENT_SELECTOR = "div[data-ga4-label=\"works_content\"]";
const EXCLUDED_LIST_ANCESTOR_SELECTOR = "nav, aside, header, footer";
const querySearchWorksContent = (root) => {
	const lastDiv = Array.from(root.querySelectorAll(SEARCH_WORKS_CONTENT_SELECTOR)).flatMap((container) => Array.from(container.children).filter((child) => child.tagName === "DIV")).at(-1);
	return lastDiv ? [lastDiv] : [];
};
const queryArtworkListContainers = (root, selector) => {
	const matched = Array.from(root.querySelectorAll(selector)).filter((element) => !element.closest(EXCLUDED_LIST_ANCESTOR_SELECTOR) && element.querySelector("a[href*=\"/artworks/\"]") !== null);
	if (matched.length > 1) {
		const insideMain = matched.filter((element) => element.closest("main") !== null);
		if (insideMain.length === 1) return insideMain;
	}
	return matched;
};
const getListQueryStrategies = (type) => {
	if (isSearchResultSortType(type)) return [
		{
			label: `${SEARCH_WORKS_CONTENT_SELECTOR} > div:last-child`,
			query: querySearchWorksContent
		},
		{
			label: "section ul",
			query: (root) => queryArtworkListContainers(root, "section ul")
		},
		{
			label: "main ul",
			query: (root) => queryArtworkListContainers(root, "main ul")
		}
	];
	if (isUserProfileSortType(type)) return [
		{
			label: ".__top_side_menu_body ul",
			query: (root) => queryArtworkListContainers(root, ".__top_side_menu_body ul")
		},
		{
			label: "section ul",
			query: (root) => queryArtworkListContainers(root, "section ul")
		},
		{
			label: "main ul",
			query: (root) => queryArtworkListContainers(root, "main ul")
		}
	];
	return [
		{
			label: "section ul",
			query: (root) => queryArtworkListContainers(root, "section ul")
		},
		{
			label: "main ul",
			query: (root) => queryArtworkListContainers(root, "main ul")
		},
		{
			label: "ul",
			query: (root) => queryArtworkListContainers(root, "ul")
		}
	];
};
/** 按语义与结构优先级降级查找作品列表容器，避免依赖易失效的 hashed class。 */
function resolveIllustrationsListCandidates(type, root = document) {
	const strategies = getListQueryStrategies(type);
	for (let index = 0; index < strategies.length; index += 1) {
		const strategy = strategies[index];
		const elements = strategy.query(root);
		if (elements.length > 0) return {
			elements,
			matchedSelector: strategy.label,
			usedFallback: index > 0
		};
	}
	return {
		elements: [],
		matchedSelector: null,
		usedFallback: false
	};
}
/** 获取作品列表候选节点 */
function findIllustrationsListDom(type) {
	return $(resolveIllustrationsListCandidates(type).elements);
}
function getIllustrationsListDom(type) {
	const { elements, matchedSelector, usedFallback } = resolveIllustrationsListCandidates(type);
	if (!elements.length) throw new Error(Texts.sort_listMissing);
	if (elements.length > 1) throw new Error(formatText(Texts.sort_listAmbiguous, elements.length));
	if (usedFallback && matchedSelector) iLog.w("Primary artwork list selector missed; using fallback selector:", IllustSortType[type], matchedSelector);
	return $(elements);
}
function createSortProgressController(listElement) {
	const progressElement = $(document.createElement("div")).attr({ id: "pp-sort-progress" }).css({
		width: "100%",
		display: "flex",
		"flex-direction": "column",
		"align-items": "center",
		"justify-content": "center",
		gap: "6px"
	}).append($(new Image(96, 96)).attr({
		id: "sort-progress__loading",
		src: g_loadingImage
	}).css({ "border-radius": "50%" })).prependTo(listElement).hide();
	const progressText = $(document.createElement("div")).attr({ id: "pp-sort-progress__text" }).css({
		"text-align": "center",
		"font-size": "16px",
		"font-weight": "bold",
		color: "initial"
	}).appendTo(progressElement);
	return {
		setProgress(text) {
			progressText.text(text);
			progressElement.show();
		},
		hide() {
			progressText.text("");
			progressElement.hide();
		},
		remove() {
			progressElement.remove();
		}
	};
}
const getBookmarkBadgeBackground = (bookmarkUserTotal) => {
	if (bookmarkUserTotal > 5e4) return "rgb(159, 18, 57)";
	if (bookmarkUserTotal > 1e4) return "rgb(220, 38, 38)";
	if (bookmarkUserTotal > 5e3) return "rgb(29, 78, 216)";
	if (bookmarkUserTotal > 1e3) return "rgb(21, 128, 61)";
	return "rgb(71, 85, 105)";
};
function renderSortedIllustrations({ listElement, type, illustrations, linkBlank, signal }) {
	const fragment = document.createDocumentFragment();
	for (const { aiType, alt, bookmarkData, bookmarkCountUnknown, bookmarkUserTotal, id, illustType, pageCount, profileImageUrl, tags, title, url, userId, userName } of illustrations) {
		const isR18 = checkIsR18(tags);
		const isR18G = checkIsR18G(tags);
		const isUgoira = checkIsUgoira(illustType);
		const isAi = checkIsAiGenerated(aiType);
		const isAiAssisted = checkIsAiAssisted(tags);
		const listItem = document.createElement("li");
		listItem.className = "col-span-2";
		const container = document.createElement("div");
		container.style = "width: 184px;";
		const illustrationAnchor = document.createElement("a");
		illustrationAnchor.setAttribute("data-gtm-value", id);
		illustrationAnchor.setAttribute("data-gtm-user-id", userId);
		illustrationAnchor.href = `/artworks/${id}`;
		const illustrationTitle = illustrationAnchor.cloneNode();
		markSortedArtworkLink(illustrationAnchor, linkBlank);
		markSortedArtworkLink(illustrationTitle, linkBlank);
		illustrationAnchor.style = "display: block; position: relative; width: 184px;";
		const illustrationImageWrapper = document.createElement("div");
		illustrationImageWrapper.style = "position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;";
		const illustrationImage = document.createElement("img");
		illustrationImage.src = url;
		illustrationImage.alt = alt;
		illustrationImage.style = "object-fit: cover; object-position: center center; width: 100%; height: 100%; border-radius: 4px; background-color: rgb(31, 31, 31);";
		const ugoiraSvg = document.createElement("div");
		ugoiraSvg.style = "position: absolute;";
		ugoiraSvg.innerHTML = play_default;
		const illustrationMeta = document.createElement("div");
		illustrationMeta.style = "position: absolute; top: 0px; left: 0px; right: 0px; display: flex; align-items: flex-start; padding: 4px 4px 0; pointer-events: none; font-size: 10px;";
		illustrationMeta.innerHTML = `
          ${isR18G ? "<div style=\"padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(255, 64, 96); font-weight: bold; line-height: 16px; user-select: none;\">R-18G</div>" : isR18 ? "<div style=\"padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(255, 64, 96); font-weight: bold; line-height: 16px; user-select: none;\">R-18</div>" : ""}
          ${isAi ? `<div style="padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(162, 28, 175); font-weight: bold; line-height: 16px; user-select: none;">${Texts.artwork_aiGenerated}</div>` : isAiAssisted ? `<div style="padding: 0px 4px; border-radius: 4px; color: rgb(245, 245, 245); background: rgb(109, 40, 217); font-weight: bold; line-height: 16px; user-select: none;">${Texts.artwork_aiAssisted}</div>` : ""}
          ${pageCount > 1 ? `
                <div style="margin-left: auto;">
                  <div style="display: flex; justify-content: center; align-items: center; height: 20px; min-width: 20px; color: rgb(245, 245, 245); font-weight: bold; padding: 0px 6px; background: rgba(0, 0, 0, 0.32); border-radius: 10px; line-height: 10px;">
                    ${pageIcon}
                    <span>${pageCount}</span>
                  </div>
                </div>` : ""}
        `;
		const bookmarkCount = document.createElement("span");
		bookmarkCount.style = `position: absolute; bottom: 4px; left: 4px; padding: 0 4px; border-radius: 4px; color: rgb(245, 245, 245); background: ${getBookmarkBadgeBackground(bookmarkUserTotal)}; font-size: 12px; font-weight: bold; line-height: 16px; pointer-events: none; user-select: none;`;
		let visibleBookmarkCount = bookmarkUserTotal;
		bookmarkCount.textContent = bookmarkCountUnknown ? "❤ ?" : `❤ ${visibleBookmarkCount}`;
		const bookmarkButton = createSortBookmarkButton(id, bookmarkData?.id, (bookmarked) => {
			visibleBookmarkCount = Math.max(0, visibleBookmarkCount + (bookmarked ? 1 : -1));
			bookmarkCount.textContent = `❤ ${visibleBookmarkCount}`;
		}, signal);
		illustrationTitle.textContent = title;
		illustrationTitle.style = "display: block; margin-top: 4px; max-width: 100%; overflow: hidden; text-decoration: none; text-overflow: ellipsis; white-space: nowrap; line-height: 22px; font-size: 14px; font-weight: bold; color: rgb(245, 245, 245); transition: color 0.2s;";
		const illustrationAuthor = document.createElement("a");
		illustrationAuthor.setAttribute("data-gtm-value", userId);
		illustrationAuthor.href = `/users/${userId}`;
		illustrationAuthor.target = "_blank";
		illustrationAuthor.rel = "external";
		illustrationAuthor.style = "display: flex; align-items: center; margin-top: 4px;";
		const avatar = document.createElement("img");
		avatar.src = profileImageUrl;
		avatar.alt = userName;
		avatar.style.cssText = "object-fit: cover; object-position: center top; width: 24px; height: 24px; border-radius: 50%; margin-right: 4px;";
		const authorName = document.createElement("span");
		authorName.textContent = userName;
		authorName.style.cssText = "min-width: 0px; line-height: 22px; font-size: 14px; color: rgb(214, 214, 214); text-decoration: none; text-overflow: ellipsis; white-space: nowrap; overflow: hidden;";
		illustrationAuthor.append(avatar, authorName);
		illustrationImageWrapper.appendChild(illustrationImage);
		if (isUgoira) illustrationImageWrapper.appendChild(ugoiraSvg);
		illustrationAnchor.appendChild(illustrationImageWrapper);
		illustrationAnchor.appendChild(illustrationMeta);
		illustrationAnchor.appendChild(bookmarkCount);
		const thumbnail = document.createElement("div");
		thumbnail.style.position = "relative";
		thumbnail.append(illustrationAnchor, bookmarkButton[0]);
		container.append(thumbnail, illustrationTitle, illustrationAuthor);
		listItem.appendChild(container);
		fragment.appendChild(listItem);
	}
	if (type !== void 0 && isGapListSortType(type)) listElement.css({ gap: "24px" });
	listElement.children().remove();
	listElement.append(fragment);
}

// src/features/sort.ts
const NEXT_SORT_PAGE_STORAGE_KEY = "PIXIV_PREVIEWER_L_NEXT_SORT_PAGE";
const takeNextSortPage = () => {
	try {
		const pageKey = sessionStorage.getItem(NEXT_SORT_PAGE_STORAGE_KEY);
		if (pageKey !== null) sessionStorage.removeItem(NEXT_SORT_PAGE_STORAGE_KEY);
		return pageKey;
	} catch (error) {
		iLog.w("Failed to read pending artwork sort page:", error);
		return null;
	}
};
let isInitialized = false;
const loadIllustSort = (setButtonsVisible, sortButton) => {
	if (isInitialized) return;
	const setSortBusy = (busy) => {
		if (!sortButton) return;
		labelButton(sortButton, busy ? Texts.label_sorting : Texts.label_sort);
		sortButton.setAttribute("aria-busy", String(busy));
	};
	class IllustSorter {
		type;
		illustrations = [];
		nextSortPage;
		listElement = $();
		bookmarkChanges;
		progress;
		reset(type) {
			this.type = type;
			this.illustrations = [];
			this.nextSortPage = void 0;
			this.listElement = getIllustrationsListDom(type);
			this.progress?.remove();
			this.progress = createSortProgressController(this.listElement);
		}
		async sort({ type, api, searchParams, settings, isCurrentPage, retryControls }) {
			iLog.i("Start to sort illustrations.");
			const { pageCount, favFilter, orderType } = settings;
			try {
				setSortBusy(true);
				const illustrationsById = /* @__PURE__ */ new Map();
				const startPage = Number(searchParams.get("p") ?? 1);
				let nextPage = startPage;
				let lastPage;
				for (let page = startPage; page < startPage + pageCount && page <= (lastPage ?? 1e400); page += 1) {
					let userWorkIds;
					if (isUserProfileSortType(type)) {
						const userId = searchParams.get("user_id") || "";
						const userIllustrations = await getUserIllustrationsWithCache(userId, {
							...retryControls,
							onRequesting: () => this.progress?.setProgress(Texts.sort_getUserWorks)
						});
						if (!isCurrentPage()) return;
						userWorkIds = selectUserIllustrationIds(type, userIllustrations);
					}
					const pageRequest = buildSortPageSearchParams(type, searchParams, page, userWorkIds);
					lastPage = pageRequest.lastPage ?? lastPage;
					this.progress?.setProgress(formatText(Texts.sort_getWorks, page));
					const requestUrl = `${api}?${pageRequest.searchParams}`;
					const getIllustRes = await requestWithRetry({
						...retryControls,
						url: requestUrl,
						onRetry: (response, retryTimes) => {
							iLog.w(`Get illustration list through \`${requestUrl}\` failed:`, response, `${retryTimes} times retrying...`);
							this.progress?.setProgress(formatText(Texts.sort_retryWorks, page, retryTimes));
						}
					});
					if (!isCurrentPage()) return;
					const artworkPage = getArtworkPageFromResponse(type, getIllustRes.response);
					if (artworkPage.illustrations.length === 0) {
						if (!shouldStopOnEmptyArtworkPage({
							page,
							startPage,
							lastPage,
							responseLastPage: artworkPage.lastPage
						})) throw new Error(formatText(Texts.sort_emptyWorksPage, page));
						break;
					}
					lastPage = artworkPage.lastPage ?? lastPage;
					for (const illustration of artworkPage.illustrations) illustrationsById.set(illustration.id, illustration);
					nextPage = page + 1;
				}
				const candidates = filterListIllustrations(Array.from(illustrationsById.values()), settings);
				const getDetailedIllustrationPromises = candidates.map((illustration, index) => async () => {
					retryControls.signal.throwIfAborted();
					this.progress?.setProgress(formatText(Texts.sort_getDetails, index + 1, candidates.length));
					const bookmarkUserTotal = (await getIllustrationDetailsWithCache(illustration.id, { retry: retryControls }))?.bookmarkUserTotal;
					return {
						...illustration,
						bookmarkUserTotal: bookmarkUserTotal ?? 0,
						bookmarkCountUnknown: bookmarkUserTotal === void 0
					};
				});
				const detailedIllustrations = await execLimitConcurrentPromises(getDetailedIllustrationPromises);
				if (!isCurrentPage()) return;
				iLog.d("Queried detailed illustrations:", detailedIllustrations);
				this.progress?.setProgress(Texts.sort_sorting);
				const { illustrations: sortedIllustrations, missingBookmarkCounts } = filterAndSortDetailedIllustrations(detailedIllustrations, {
					favFilter,
					orderType
				});
				iLog.d("Filtered and sorted illustrations:", sortedIllustrations);
				if (!this.listElement.get(0)?.isConnected) throw new Error(Texts.sort_listMissing);
				this.illustrations = sortedIllustrations;
				this.showIllustrations();
				this.nextSortPage = nextPage;
				if (favFilter > 0 && missingBookmarkCounts) showSortPartial(missingBookmarkCounts);
				iLog.i("Sort illustrations successfully.");
			} finally {
				this.progress?.hide();
				setSortBusy(false);
			}
		}
		showIllustrations() {
			this.bookmarkChanges?.abort();
			const bookmarkChanges = this.bookmarkChanges = new AbortController();
			renderSortedIllustrations({
				listElement: this.listElement,
				type: this.type,
				illustrations: this.illustrations,
				linkBlank: getSettings().linkBlank,
				signal: bookmarkChanges.signal
			});
		}
	}
	const illustSorter = new IllustSorter();
	let currentPage;
	let activeSort;
	let cancelAutoSort;
	const diagnoseSortPage = debounce((url, type) => {
		if (url.href !== location.href) return;
		try {
			getIllustrationsListDom(type);
		} catch (error) {
			iLog.w("Artwork sorting page check failed:", url.href, IllustSortType[type], error);
		}
	}, () => {
		const { domProbeIntervalMs, domProbeMaxAttempts } = getSettings();
		return domProbeIntervalMs * (domProbeMaxAttempts - 1);
	});
	const refreshSortPage = () => {
		const url = new URL(location.href);
		if (url.href === currentPage?.href) return;
		currentPage = url;
		cancelAutoSort?.();
		cancelAutoSort = void 0;
		activeSort?.abort();
		illustSorter.nextSortPage = void 0;
		illustSorter.progress?.remove();
		$(`#${SORT_ERROR_PANEL_ID}, #${SORT_PARTIAL_PANEL_ID}, #${SORT_RATE_LIMIT_PANEL_ID}`).remove();
		const options = getSortOptionsFromUrl(url);
		setButtonsVisible(Boolean(options));
		diagnoseSortPage.cancel();
		const pendingNextPage = takeNextSortPage();
		if (!options) return;
		if (pendingNextPage !== getSortPageKey(url)) {
			diagnoseSortPage(url, options.type);
			return;
		}
		const isDestination = () => currentPage === url && location.href === url.href;
		cancelAutoSort = waitFor(() => {
			if (activeSort) return false;
			const list = findIllustrationsListDom(options.type);
			return list.length === 1 && list.find("a[href*=\"/artworks/\"]").length > 0;
		}, () => {
			if (isDestination()) sortCurrentPage();
		}, { onGiveUp: () => {
			cancelAutoSort = void 0;
			if (!isDestination()) return;
			const error = new Error(Texts.sort_nextPageNotReady);
			iLog.e("Next artwork page did not render:", url.href, error);
			showSortError(error, Texts.sort_failed, sortButton ?? null);
		} });
	};
	const sortCurrentPage = async () => {
		cancelAutoSort?.();
		cancelAutoSort = void 0;
		if (activeSort) {
			iLog.w("Current is in sorting progress.");
			return;
		}
		const url = new URL(location.href);
		const page = currentPage;
		const isCurrentPage = () => page === currentPage && url.href === location.href;
		const controller = new AbortController();
		let rateLimitPanel;
		let highestRetry = 0;
		const logRateLimit = debounce(() => {
			iLog.w("Pixiv rate-limited artwork sorting (HTTP 429):", url.href);
		}, 250);
		const onRateLimit = (retryTimes) => {
			logRateLimit();
			rateLimitPanel ??= showSortRateLimit(() => controller.abort(), sortButton ?? null);
			if (retryTimes <= highestRetry) return;
			highestRetry = retryTimes;
			rateLimitPanel.setRetryTimes(highestRetry);
		};
		activeSort = controller;
		try {
			const options = getSortOptionsFromUrl(url);
			if (!options) return;
			const { type, api, searchParams } = options;
			const mergedSearchParams = mergeSortUrlSearchParams(searchParams, url.searchParams);
			$(`#${SORT_ERROR_PANEL_ID}, #${SORT_PARTIAL_PANEL_ID}`).remove();
			illustSorter.reset(type);
			await illustSorter.sort({
				type,
				api,
				searchParams: mergedSearchParams,
				settings: getSettings(),
				isCurrentPage,
				retryControls: {
					signal: controller.signal,
					onRateLimit
				}
			});
		} catch (error) {
			if (controller.signal.aborted || !isCurrentPage()) return;
			iLog.e("Sort illustrations failed:", url.href, error);
			showSortError(error, Texts.sort_failed, sortButton ?? null);
		} finally {
			controller.abort();
			rateLimitPanel?.remove();
			activeSort = void 0;
		}
	};
	window.addEventListener(SORT_EVENT_NAME, sortCurrentPage);
	window.addEventListener(SORT_NEXT_PAGE_EVENT_NAME, () => {
		const url = new URL(location.href);
		if (!getSortOptionsFromUrl(url)) return;
		const { searchParams } = url;
		const currentPageNumber = Number(searchParams.get("p") ?? 1);
		const nextPage = resolveNextSortPageNumber({
			currentUrlHref: url.href,
			trackedPageHref: currentPage?.href,
			currentPageNumber,
			nextSortPage: illustSorter.nextSortPage,
			isListConnected: Boolean(illustSorter.listElement.get(0)?.isConnected)
		});
		if (nextPage !== currentPageNumber + 1) iLog.i("Illustrations in current page are sorted, jump to next available page...");
		searchParams.set("p", String(nextPage));
		url.hash = "";
		try {
			sessionStorage.setItem(NEXT_SORT_PAGE_STORAGE_KEY, getSortPageKey(url));
			location.href = url.href;
		} catch (error) {
			iLog.e("Failed to open the next artwork sort page:", url.href, error);
			showSortError(error);
		}
	});
	onUrlChange(refreshSortPage);
	refreshSortPage();
	isInitialized = true;
};

// src/features/upgrade-notice.ts
const UPGRADE_STYLE = `
  #pp-upgrade-panel {
    --pp-upgrade-bg: #fff;
    --pp-upgrade-fg: #222;
    --pp-upgrade-border: #ddd;
    --pp-upgrade-action: #006eb8;
    position: fixed;
    right: 20px;
    bottom: 20px;
    z-index: 100001;
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    width: min(420px, calc(100vw - 24px));
    max-height: min(480px, calc(100vh - 24px));
    box-sizing: border-box;
    border: 1px solid var(--pp-upgrade-border);
    border-radius: 12px;
    background: var(--pp-upgrade-bg);
    color: var(--pp-upgrade-fg);
    box-shadow: 0 12px 36px rgba(0, 0, 0, .24);
    font: 14px/1.6 sans-serif;
  }
  #pp-upgrade-panel *, #pp-upgrade-panel *::before, #pp-upgrade-panel *::after {
    box-sizing: border-box;
  }
  #pp-upgrade-panel header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--pp-upgrade-border);
    flex-shrink: 0;
  }
  #pp-upgrade-panel h2 {
    margin: 0;
    font-size: 16px;
    line-height: 1.4;
    color: inherit;
  }
  #pp-upgrade-panel .pp-upgrade-body {
    padding: 12px 16px;
    overflow-y: auto;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  #pp-upgrade-panel p {
    margin: 0;
  }
  #pp-upgrade-panel a {
    color: var(--pp-upgrade-action);
    text-decoration: none;
  }
  #pp-upgrade-panel a:hover {
    text-decoration: underline;
  }
  #pp-upgrade-panel button {
    border: 1px solid var(--pp-upgrade-border);
    border-radius: 6px;
    padding: 4px 8px;
    background: var(--pp-upgrade-bg);
    color: var(--pp-upgrade-fg);
    cursor: pointer;
    font: 13px/1.45 sans-serif;
    white-space: nowrap;
    flex-shrink: 0;
  }
  #pp-upgrade-panel button:hover {
    border-color: var(--pp-upgrade-action);
  }
  #pp-upgrade-panel button:focus-visible,
  #pp-upgrade-panel a:focus-visible {
    outline: 2px solid var(--pp-upgrade-action);
    outline-offset: 2px;
  }
  @media (prefers-color-scheme: dark) {
    #pp-upgrade-panel {
      --pp-upgrade-bg: #222;
      --pp-upgrade-fg: #eee;
      --pp-upgrade-border: #444;
      --pp-upgrade-action: #4ea8de;
    }
  }
`;
const styledRoots = /* @__PURE__ */ new WeakSet();
function buildUpgradeLinks(i18n) {
	return {
		"%1": {
			url: "https://greasyfork.org/scripts/30766-pixiv-previewer",
			label: "Pixiv Previewer"
		},
		"%2": {
			url: "https://greasyfork.org/scripts/30766-pixiv-previewer/feedback",
			label: i18n.t("upgrade_feedback")
		},
		"%3": {
			url: "https://github.com/Ocrosoft/PixivPreviewer/issues",
			label: i18n.t("upgrade_issue")
		},
		"%4": {
			url: "https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/pixiv/CHANGELOG.md",
			label: i18n.t("upgrade_versions")
		}
	};
}
function renderUpgradeBody(doc, container, i18n) {
	const raw = i18n.t("upgrade_body");
	const links = buildUpgradeLinks(i18n);
	const paragraphs = Array.from(raw.matchAll(/<p>([\s\S]*?)<\/p>/g), (m) => m[1]);
	const nodes = (paragraphs.length > 0 ? paragraphs : [raw]).map((segment) => {
		const p = doc.createElement("p");
		for (const part of segment.split(/(%[1-4])/g)) {
			const linkDef = links[part];
			if (linkDef) {
				const anchor = doc.createElement("a");
				anchor.href = linkDef.url;
				anchor.target = "_blank";
				anchor.rel = "noopener noreferrer";
				anchor.textContent = linkDef.label;
				p.append(anchor);
			} else if (part) p.append(doc.createTextNode(part));
		}
		return p;
	});
	container.replaceChildren(...nodes);
}
function showUpgradeNotice(host, i18n, version, onClose) {
	const root = host.root;
	const doc = root.ownerDocument;
	if (!styledRoots.has(root)) {
		addShadowStyle(root, UPGRADE_STYLE);
		styledRoots.add(root);
	}
	root.getElementById("pp-upgrade-panel")?.remove();
	const headingId = "pp-upgrade-heading";
	const panel = doc.createElement("div");
	panel.id = "pp-upgrade-panel";
	panel.setAttribute("role", "dialog");
	panel.setAttribute("aria-modal", "false");
	panel.setAttribute("aria-labelledby", headingId);
	const header = doc.createElement("header");
	const heading = doc.createElement("h2");
	heading.id = headingId;
	const closeButton = doc.createElement("button");
	closeButton.type = "button";
	const body = doc.createElement("div");
	body.className = "pp-upgrade-body";
	const renderTexts = () => {
		heading.textContent = i18n.format("install_title", version);
		closeButton.textContent = i18n.t("close");
		closeButton.setAttribute("aria-label", i18n.t("close"));
		renderUpgradeBody(doc, body, i18n);
	};
	renderTexts();
	const unsubscribe = i18n.subscribe(renderTexts);
	const close = () => {
		unsubscribe();
		onClose();
		panel.remove();
	};
	closeButton.addEventListener("click", close);
	panel.addEventListener("keydown", (event) => {
		if (event.key === "Escape") {
			event.preventDefault();
			event.stopPropagation();
			close();
		}
	});
	header.append(heading, closeButton);
	panel.append(header, body);
	root.append(panel);
	return close;
}

// src/icons/next-page.svg
var next_page_default = "<svg\n  xmlns=\"http://www.w3.org/2000/svg\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"m6.5 5 7 7-7 7M17.5 5v14\" />\n</svg>";

// src/icons/sort.svg
var sort_default = "<svg\n  xmlns=\"http://www.w3.org/2000/svg\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M4 6h16M4 12h10M4 18h4m9-4 3 3 3-3m-3-5v8\" />\n</svg>";

// src/index.ts
let g_settings;
function showSearchLinksForDeletedArtworks() {
	const searchEngines = [
		{
			name: "Google",
			url: "https://www.google.com/search?q="
		},
		{
			name: "Bing",
			url: "https://www.bing.com/search?q="
		},
		{
			name: "Baidu",
			url: "https://www.baidu.com/s?wd="
		}
	];
	document.querySelectorAll("span[to]").forEach((span) => {
		const artworkPath = span.getAttribute("to");
		if (span.textContent.trim() === "-----" && artworkPath !== null && artworkPath.startsWith("/artworks/")) {
			const keyword = `pixiv "${artworkPath.slice(10)}"`;
			const container = document.createElement("span");
			container.className = span.className;
			searchEngines.forEach((engine, i) => {
				const link = document.createElement("a");
				link.href = engine.url + encodeURIComponent(keyword);
				link.textContent = engine.name;
				link.target = "_blank";
				container.appendChild(link);
				if (i < searchEngines.length - 1) container.appendChild(document.createTextNode(" | "));
			});
			if (span.parentNode) span.parentNode.replaceChild(container, span);
		}
	});
}
const registerSettingsMenu = (openSettings) => {
	const openClearCache = () => {
		if (!confirm(Texts.setting_clearFollowingCacheHelp)) return;
		clearAllLocalCaches().then((cleared) => {
			if (!cleared) {
				alert(Texts.setting_clearCacheFailed);
				return;
			}
			alert(Texts.setting_followingCacheCleared);
			location.reload();
		});
	};
	const openCacheUsage = () => {
		getCacheUsage().then((usage) => {
			alert(formatText(Texts.cache_usageHelp, usage.illustrationDetails, usage.illustPages, usage.ugoiraFrames, formatBytes(usage.ugoiraBytes), usage.tagTranslations));
		});
	};
	const settingsMenuId = GM_registerMenuCommand(`⚙️ ${Texts.settings_title}`, openSettings);
	const clearCacheMenuId = GM_registerMenuCommand(`🧹 ${Texts.setting_clearFollowingCache}`, openClearCache);
	const cacheUsageMenuId = GM_registerMenuCommand(`📊 ${Texts.cache_usage}`, openCacheUsage);
	pixivI18n.subscribe(() => {
		GM_registerMenuCommand(`⚙️ ${Texts.settings_title}`, openSettings, { id: settingsMenuId });
		GM_registerMenuCommand(`🧹 ${Texts.setting_clearFollowingCache}`, openClearCache, { id: clearCacheMenuId });
		GM_registerMenuCommand(`📊 ${Texts.cache_usage}`, openCacheUsage, { id: cacheUsageMenuId });
	});
};
const invalidateArtworkDetails = () => {
	const artworkId = location.pathname.match(/^\/(?:en\/)?artworks\/(\d+)\/?$/)?.[1];
	if (artworkId) {
		clearKnownBookmark(artworkId);
		invalidateIllustrationDetailsCache(artworkId);
	}
};
/**
* 初始化不依赖 DOM 的功能。
* 在 `document-start` 执行，避免页面渲染期间功能尚不可用。
*/
const initializeEarly = () => {
	try {
		g_settings = getSettings();
		iLog.i("Start to initialize Pixiv Previewer with global settings:", g_settings);
		warmUpCacheDatabase();
		pruneCachesOnStartup();
		subscribeSettings((next, prev, source) => {
			if (source !== "local") return;
			if (next.illustrationCacheMaxEntries < prev.illustrationCacheMaxEntries || next.illustPagesCacheMaxEntries < prev.illustPagesCacheMaxEntries || next.ugoiraCacheMaxEntries < prev.ugoiraCacheMaxEntries || next.ugoiraCacheMaxBytes < prev.ugoiraCacheMaxBytes || next.tagTranslationCacheMaxEntries < prev.tagTranslationCacheMaxEntries || next.illustrationStaticCacheTtlMs < prev.illustrationStaticCacheTtlMs || next.illustPagesCacheTtlMs < prev.illustPagesCacheTtlMs || next.ugoiraCacheTtlMs < prev.ugoiraCacheTtlMs || next.tagTranslationCacheTtlMs < prev.tagTranslationCacheTtlMs || next.localTagMetadataCacheTtlMs < prev.localTagMetadataCacheTtlMs) scheduleCachePrune();
		});
		invalidateArtworkDetails();
		onUrlChange(invalidateArtworkDetails);
	} catch (e) {
		iLog.e("An error occurred while initializing:", e);
	}
};
/**
* 初始化需要 DOM 的功能。
* `body` 就绪后即可执行，无需等待页面内容渲染完成。
*/
const initializeDom = () => {
	try {
		if (!g_settings) return;
		pixivI18n.setLanguage(getSettings().language);
		new MutationObserver(pixivI18n.refresh).observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["lang"]
		});
		const host = createUiHost();
		const openSettings = mountSettingsPanel(host, getSettingsStore(), pixivI18n);
		registerSettingsMenu(() => {
			preview.dismiss();
			openSettings();
		});
		const sortButton = host.addDockButton(Texts.label_sort, sort_default);
		sortButton.hidden = true;
		sortButton.addEventListener("click", () => window.dispatchEvent(new Event(SORT_EVENT_NAME)));
		const nextPageButton = host.addDockButton(Texts.label_nextPage, next_page_default);
		nextPageButton.hidden = true;
		nextPageButton.addEventListener("click", () => window.dispatchEvent(new Event(SORT_NEXT_PAGE_EVENT_NAME)));
		mountPixivFavoriteFilter(host);
		const downloadManager = createPixivDownloads(host, { onOpen: () => preview.dismiss() });
		const preview = createPixivPreview(host, downloadManager);
		pixivI18n.subscribe(() => {
			labelButton(sortButton, sortButton.getAttribute("aria-busy") === "true" ? Texts.label_sorting : Texts.label_sort);
			labelButton(nextPageButton, Texts.label_nextPage);
		});
		if (getSettings().enableLocalTags) loadLocalTags();
		subscribeSettings((next, prev) => {
			if (next.language !== prev.language && next.enableLocalTags) {
				unloadLocalTags();
				loadLocalTags();
			}
			if (next.enableLocalTags === prev.enableLocalTags) return;
			if (next.enableLocalTags) loadLocalTags();
			else unloadLocalTags();
		});
		if (getStoredVersion() !== "2026.1231.0") showUpgradeNotice(host, pixivI18n, g_version, () => setStoredVersion(g_version));
		let cancelDeletedArtworkProbe;
		const refreshDeletedArtworkLinks = () => {
			cancelDeletedArtworkProbe?.();
			const { pathname } = location;
			cancelDeletedArtworkProbe = /^\/(?:en\/)?users\/\d+(?:\/|$)/.test(pathname) ? waitFor(() => location.pathname === pathname && document.querySelector("span[to^=\"/artworks/\"]"), showSearchLinksForDeletedArtworks) : void 0;
		};
		refreshDeletedArtworkLinks();
		onUrlChange(refreshDeletedArtworkLinks);
		loadIllustSort((visible) => {
			sortButton.hidden = !visible;
			nextPageButton.hidden = !visible;
		}, sortButton);
	} catch (e) {
		iLog.e("An error occurred while initializing:", e);
	}
};
interceptTagSearchRequests();
initializeEarly();
onDomReady(initializeDom);
