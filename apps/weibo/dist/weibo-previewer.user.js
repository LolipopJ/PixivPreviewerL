// ==UserScript==
// @name         WeiboPreviewer
// @namespace    https://github.com/LolipopJ/PixivPreviewerL
// @version      0.1.0
// @description  Hover to preview and download original photos on Weibo.
// @description:zh-CN  悬浮预览并下载微博原图。
// @author       LolipopJ
// @license      GPL-3.0-only
// @homepageURL  https://github.com/LolipopJ/PixivPreviewerL/tree/master/apps/weibo
// @supportURL   https://github.com/LolipopJ/PixivPreviewerL/issues
// @icon         https://weibo.com/favicon.ico
// @compatible   chrome 107+
// @updateURL    https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/weibo/dist/weibo-previewer.user.js
// @downloadURL  https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/weibo/dist/weibo-previewer.user.js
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
				onprogress: (event) => onProgress(event.loaded, event.lengthComputable ? event.total : null),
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

// ../../packages/core/src/downloads/manager.ts
function readNumber(value, fallback) {
	const resolved = typeof value === "function" ? value() : value;
	return typeof resolved === "number" && Number.isFinite(resolved) ? resolved : fallback;
}
const downloadConcurrency = 5;
function isRetryable(record) {
	return !record.generated && record.status !== "downloading" && record.status !== "completed";
}
function isImageBlob(blob) {
	return blob instanceof Blob && (!blob.type || blob.type.startsWith("image/") || blob.type === "application/octet-stream");
}
function saveWithTampermonkey(blob, name, signal) {
	return new Promise((resolve, reject) => {
		const fail = () => reject(/* @__PURE__ */ new Error("Unable to save to the requested directory"));
		function settle(callback) {
			signal?.removeEventListener("abort", abort);
			callback();
		}
		function abort() {
			request?.abort();
			settle(fail);
		}
		const request = GM_download({
			url: blob,
			name,
			onload: () => settle(resolve),
			onerror: () => settle(fail),
			ontimeout: () => settle(fail)
		});
		signal?.addEventListener("abort", abort, { once: true });
	});
}
async function saveDownloadBlob({ blob, filename, directory, signal, onDirectoryFallback }) {
	if (directory) {
		if (typeof GM_download === "function" && globalThis.GM_info?.downloadMode !== "native" && globalThis.GM_info?.downloadMode !== "disabled") try {
			await saveWithTampermonkey(blob, directory + "/" + filename, signal);
			return;
		} catch {
			if (signal?.aborted) return;
		}
		onDirectoryFallback?.(directory);
	}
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
}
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
	const prefix = options.namespace + ".download.";
	const changed = options.namespace + ".downloads.changed";
	const getStallTimeoutMs = () => Math.max(1, readNumber(options.stallTimeoutMs, 3e4));
	const getProgressPersistMs = () => Math.max(0, readNumber(options.progressPersistMs, 250));
	const getCompletedLimit = () => Math.max(0, Math.floor(readNumber(options.completedLimit, 200)));
	const getRetryableLimit = () => Math.max(0, Math.floor(readNumber(options.retryableLimit, 200)));
	const active = /* @__PURE__ */ new Map();
	const listeners = /* @__PURE__ */ new Set();
	let expiry;
	let updateId = 0;
	let running = 0;
	const waiting = [];
	const pending = /* @__PURE__ */ new Set();
	function acquireSlot() {
		if (running < downloadConcurrency) {
			running += 1;
			return releaseSlot;
		}
		return new Promise((resolve) => waiting.push(resolve));
	}
	function releaseSlot() {
		const next = waiting.shift();
		if (next) next(releaseSlot);
		else running -= 1;
	}
	const recordKey = (id) => prefix + id;
	const read = (id) => {
		const key = recordKey(id);
		return GM_getValues([key])[key];
	};
	const withStatus = (record, locked = false) => record.status === "downloading" && (record.expiresAt === null ? !locked : Date.now() >= record.expiresAt) ? {
		...record,
		status: "interrupted"
	} : record;
	async function records() {
		const keys = GM_listValues().filter((key) => key.startsWith(prefix));
		if (!keys.length) return [];
		const snapshot = Object.values(GM_getValues(keys)).filter((record) => record !== void 0);
		const held = snapshot.some((record) => record.status === "downloading" && record.expiresAt === null) ? new Set((await navigator.locks.query()).held?.map(({ name }) => name)) : void 0;
		return snapshot.map((record) => withStatus(record, held?.has(recordKey(record.id)))).sort((a, b) => b.createdAt - a.createdAt);
	}
	async function update() {
		const id = ++updateId;
		clearTimeout(expiry);
		if (!listeners.size) return;
		const snapshot = await records();
		if (id !== updateId || !listeners.size) return;
		const nextLockCheck = Date.now() + 1e3;
		const next = snapshot.reduce((min, record) => record.status === "downloading" ? Math.min(min, record.expiresAt ?? nextLockCheck) : min, 1e400);
		if (Number.isFinite(next)) expiry = setTimeout(update, Math.max(1, next - Date.now()));
		for (const listener of listeners) listener(snapshot);
	}
	function write(record) {
		GM_setValues({
			[recordKey(record.id)]: { ...record },
			[changed]: crypto.randomUUID()
		});
		update();
	}
	GM_addValueChangeListener(changed, (_key, _old, _new, remote) => {
		if (remote) update();
	});
	async function transfer(record, resolveDirectory, progress, load) {
		record.expiresAt = null;
		write(record);
		trimHistory();
		const slot = acquireSlot();
		const release = typeof slot === "function" ? slot : await slot;
		try {
			return await runTransfer(record, resolveDirectory, progress, load);
		} finally {
			pending.delete(record.id);
			release();
		}
	}
	function runTransfer(record, resolveDirectory, progress, load) {
		return new Promise((resolve) => {
			let timer;
			let persisted = Date.now();
			const loadSignal = new AbortController();
			const saveSignal = new AbortController();
			const owns = () => active.get(record.id) === stop && read(record.id)?.attempt === record.attempt;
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
							completedAt: status === "completed" ? Date.now() : record.completedAt
						};
						if (status === "completed") delete result.progress;
						write(result);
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
				if (update.loaded !== void 0) {
					if (update.loaded <= record.loaded) return;
					record.loaded = update.loaded;
					record.total = update.total ?? null;
				}
				if (update.progress !== void 0) record.progress = Math.min(100, Math.max(0, Math.round(update.progress)));
				const now = Date.now();
				record.expiresAt = now + getStallTimeoutMs() + 5e3;
				resetTimer();
				if (now - persisted >= getProgressPersistMs()) {
					persisted = now;
					write(record);
				}
				progress?.({ ...record });
			}
			active.set(record.id, stop);
			try {
				record.expiresAt = Date.now() + getStallTimeoutMs() + 5e3;
				write(record);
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
						record.expiresAt = null;
						write(record);
					}
					await saveOriginal(blob, record, saveSignal.signal, options.onDirectoryFallback);
					finish("completed");
				}).catch(() => finish("failed", "request"));
			} catch {
				finish("failed", "request");
			}
		});
	}
	async function forget(snapshot) {
		if ((await Promise.all(snapshot.map((record) => navigator.locks.request(recordKey(record.id), { ifAvailable: true }, (lock) => {
			if (!lock) return false;
			const stored = read(record.id);
			if (!stored || stored.attempt !== record.attempt || withStatus(stored).status !== record.status) return false;
			GM_deleteValues([recordKey(record.id)]);
			return true;
		})))).includes(true)) {
			GM_setValues({ [changed]: crypto.randomUUID() });
			update();
		}
	}
	async function trimHistory() {
		const snapshot = await records();
		const excess = [...snapshot.filter((record) => !pending.has(record.id)).filter((record) => record.status === "completed").slice(getCompletedLimit()), ...snapshot.filter((record) => !pending.has(record.id)).filter((record) => record.status !== "downloading" && record.status !== "completed").slice(getRetryableLimit())];
		if (excess.length) await forget(excess);
	}
	/** 依次尝试原始地址，成功后改用实际成功的地址与文件名。 */
	async function loadOriginal(record, report, signal) {
		const sources = [{
			url: record.url,
			filename: record.filename
		}, ...record.alternates ?? []];
		for (const [index, source] of sources.entries()) {
			signal.throwIfAborted();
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
		const result = await navigator.locks.request(recordKey(id), { ifAvailable: true }, (lock) => {
			if (!lock) return;
			const stored = read(id);
			const previous = stored && withStatus(stored);
			if (previous?.status === "downloading" || !input && (!previous || !isRetryable(previous))) return;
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
				expiresAt: null,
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
		const result = await navigator.locks.request(recordKey(id), { ifAvailable: true }, (lock) => {
			if (!lock) return;
			const stored = read(id);
			if (stored && withStatus(stored).status === "downloading") return;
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
				expiresAt: null,
				loaded: 0,
				total: null,
				progress: 0,
				generated: true,
				error: void 0
			}, input.resolveDirectory, void 0, (report, signal) => input.createBlob((percent) => {
				report({ progress: percent });
				onProgress?.(percent);
			}, signal));
		});
		if (result) await trimHistory();
		return result;
	}
	window.addEventListener("pagehide", (event) => {
		if (!event.persisted) for (const stop of active.values()) stop("interrupted");
	});
	window.addEventListener("pageshow", update);
	return {
		records,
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
			return forget((await records()).filter((record) => (!id || record.id === id) && (group === "completed" ? record.status === "completed" : isRetryable(record))));
		},
		async removeRecord(id) {
			return forget((await records()).filter((record) => record.id === id));
		},
		resolveRecordLink: options.resolveRecordLink,
		subscribe(listener) {
			listeners.add(listener);
			update();
			return () => {
				listeners.delete(listener);
				if (!listeners.size) clearTimeout(expiry);
			};
		}
	};
}

// ../../packages/core/src/infra/dom.ts
function onDomReady(callback, doc = document) {
	if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", callback, { once: true });
	else callback();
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
          fill="#ffffff"
          p-id="24409" />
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
          fill="#ffffff" />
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

// ../../packages/core/src/infra/format.ts
function formatBytes(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / 1048576).toFixed(1)} MB`;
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
  #pp-downloads-panel progress { display: block; width: 100%; height: 6px; margin-top: 8px; accent-color: #0096fa; }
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
	const toggle = host.addDockButton(i18n.t("downloads"), options.icon ?? "<svg aria-hidden=\"true\" focusable=\"false\" t=\"1742281193586\"\n     class=\"icon\"\n     viewBox=\"0 0 1024 1024\"\n     version=\"1.1\"\n     xmlns=\"http://www.w3.org/2000/svg\"\n     p-id=\"24408\"\n     width=\"10\"\n     height=\"10\">\n    <path d=\"M1024 896v128H0v-320h128v192h768v-192h128v192zM576 554.688L810.688 320 896 405.312l-384 384-384-384L213.312 320 448 554.688V0h128v554.688z\"\n          fill=\"#ffffff\"\n          p-id=\"24409\" />\n</svg>");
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
		const retryable = isRetryable(record);
		const removable = retryable || record.generated === true && !running && record.status !== "completed";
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
		row.retry.hidden = !retryable;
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
				} else if (record.total) {
					const percent = Math.min(100, Math.floor(record.loaded / record.total * 100));
					row.progress.value = percent;
					progressText = `${percent}% · ${progressText} / ${formatBytes(record.total)}`;
				} else row.progress.removeAttribute("value");
				row.status.textContent = i18n.format(local ? "downloadingHere" : "downloadingElsewhere", progressText);
				break;
			}
			case "completed": {
				const parts = [i18n.t("completed"), formatBytes(record.loaded)];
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
		const completed = records.filter(({ status }) => status === "completed").length;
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
	new ResizeObserver(() => {
		positionPanel();
		if (preview && previewAnchor && !preview.hidden) positionPreview();
	}).observe(panel, { box: "border-box" });
	list.addEventListener("scroll", hidePreview, { passive: true });
	win.addEventListener("resize", hidePreview);
	win.addEventListener("resize", positionPanel);
	manager.subscribe((snapshot) => {
		records = snapshot;
		draw();
	});
	i18n.subscribe(translate);
	translate();
}

// ../../packages/core/src/i18n/index.ts
const messages = {
	en: {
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
		tags: "Tags",
		hideFavorited: "Hide favorites",
		downloads: "Downloads",
		download: "Download original",
		backToTop: "Back to top",
		previous: "Previous image",
		next: "Next image",
		close: "Close",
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
		errOption: "Choose a valid option.",
		saveFailed: "Settings could not be saved.",
		loading: "Loading…",
		downloaded: "Saved",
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
		downloadNetworkError: "Network error"
	},
	"zh-CN": {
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
		tags: "标签",
		hideFavorited: "过滤已收藏",
		downloads: "下载管理",
		download: "原图",
		backToTop: "回到顶部",
		previous: "上一张",
		next: "下一张",
		close: "关闭",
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
		errOption: "请选择有效的选项。",
		saveFailed: "设置保存失败。",
		loading: "正在加载…",
		downloaded: "已保存",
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
		downloadNetworkError: "网络错误"
	}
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
  }
  .hover-preview.interactive { pointer-events: auto; }
  .preview-stage, .preview-custom { width: 100%; height: 100%; }
  .preview-stage > img, .preview-custom > canvas, .preview-custom > video {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 8px;
  }
  .preview-spinner > svg {
    display: block;
    box-sizing: border-box;
    padding: 12px;
    animation: pp-spin 1s linear infinite;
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
    box-shadow: 0 0 6px rgba(120, 205, 255, 0.8);
    animation: pp-progress 1.1s ease-in-out infinite;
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
  .preview-favorite:hover { filter: brightness(1.15); }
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
		}
	];
}
const previewSettings = createPreviewSettings();
function getDecodedCacheCapacity(preloadCount) {
	return Math.max(1, Math.floor(preloadCount)) * 2;
}
const previewGap = 20;
/** 进度环最晚在按住这么久后出现，较长按时间时按一半时长提前显示。 */
const pressRevealLimit = 200;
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
function selectPreviewSide(x, y, width, height, vw, vh) {
	const usableWidth = Math.max(0, vw);
	const usableHeight = Math.max(0, vh);
	const candidates = [
		{
			side: "left",
			width: Math.max(0, x - previewGap),
			height: usableHeight
		},
		{
			side: "right",
			width: Math.max(0, vw - x - previewGap),
			height: usableHeight
		},
		{
			side: "top",
			width: usableWidth,
			height: Math.max(0, y - previewGap)
		},
		{
			side: "bottom",
			width: usableWidth,
			height: Math.max(0, vh - y - previewGap)
		}
	];
	let best = {
		side: candidates[0].side,
		width: 0,
		height: 0
	};
	for (const candidate of candidates) {
		const scale = Number(Math.min(candidate.width / width, candidate.height / height).toFixed(3));
		const fitWidth = Math.floor(width * scale);
		const fitHeight = Math.floor(height * scale);
		if (fitWidth * fitHeight > best.width * best.height) best = {
			side: candidate.side,
			width: fitWidth,
			height: fitHeight
		};
	}
	return best;
}
function calculatePosition(x, y, width, height, vw, vh) {
	const best = selectPreviewSide(x, y, width, height, vw, vh);
	const horizontal = best.side === "left" || best.side === "right";
	const left = horizontal ? best.side === "right" ? x + previewGap : x - previewGap - best.width : Math.floor(x - best.width / 2);
	const top = horizontal ? Math.floor(y - best.height / 2) : best.side === "bottom" ? y + previewGap : y - previewGap - best.height;
	return {
		left: Math.max(0, Math.min(left, vw - best.width)),
		top: Math.max(0, Math.min(top, vh - best.height)),
		width: best.width,
		height: best.height
	};
}
const previewLoadingSize = 52;
function calculateLoadingPosition(x, y, vw, vh, width = 1, height = 1) {
	const { side } = selectPreviewSide(x, y, Math.max(1, width), Math.max(1, height), vw, vh);
	const horizontal = side === "left" || side === "right";
	const left = horizontal ? side === "right" ? x + previewGap : x - previewGap - previewLoadingSize : x - previewLoadingSize / 2;
	const top = horizontal ? y - previewLoadingSize / 2 : side === "bottom" ? y + previewGap : y - previewGap - previewLoadingSize;
	return {
		left: Math.max(0, Math.min(left, Math.max(0, vw - previewLoadingSize))),
		top: Math.max(0, Math.min(top, Math.max(0, vh - previewLoadingSize)))
	};
}
function createPreviewEngine(host, adapter, i18n, options) {
	addShadowStyle(host.root, previewStyle);
	const doc = host.root.ownerDocument;
	const win = doc.defaultView;
	const getPreloadCount = () => Math.max(1, Math.floor(options.preloadCount?.() ?? 2));
	const decoded = createLru(getDecodedCacheCapacity(getPreloadCount()));
	const visitedPages = createLru(300);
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
	const pageNumber = doc.createElement("span");
	const counter = button(pageIcon, pageNumber);
	const downloadText = doc.createElement("span");
	const download = button(downloadIcon, downloadText);
	header.append(meta, counter, download);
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
	let suppressClick = false;
	let displayed;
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
	function position() {
		if (!width || !height) {
			const bounds = calculateLoadingPosition(originX, originY, viewportWidth, viewportHeight, hintWidth, hintHeight);
			applyLayout("left", bounds.left + "px");
			applyLayout("top", bounds.top + "px");
			applyLayout("width", "");
			applyLayout("height", "");
			return;
		}
		const bounds = calculatePosition(originX, originY, width, height, viewportWidth, viewportHeight);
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
		const key = item.phase === "running" ? "downloading" : item.phase === "done" ? "downloaded" : item.action.label;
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
			win.clearTimeout(item.resetTimer);
			item.phase = "running";
			control.disabled = true;
			control.dataset.downloading = "true";
			control.style.setProperty("background-size", "0% 100%");
			setMediaActionText(item);
			let completed = false;
			try {
				completed = await action.run((percent) => {
					control.style.setProperty("background-size", Math.min(100, Math.max(0, percent)) + "% 100%");
				});
			} catch {}
			if (item.phase !== "running") return;
			control.disabled = false;
			control.dataset.downloading = "false";
			if (completed) {
				item.phase = "done";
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
		displayed = void 0;
		session = void 0;
		clearPage();
		hover?.abort();
		target = targetId = null;
		stage.replaceChildren();
		meta.replaceChildren();
		pinned = false;
		width = height = 0;
		hintWidth = hintHeight = 1;
		header.hidden = true;
		panel.hidden = true;
		updateInteractive();
	}
	function updateInteractive() {
		panel.classList.toggle("interactive", modifier || pinned);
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
		}
		for (const badge of data?.badges ?? []) add(i18n.t(badge.text), badge.background);
		if (data?.favorite && options.settings().showFavoriteCount) {
			const favorite = data.favorite;
			const text = (favorite.favorited ? "❤️ " : "❤ ") + favorite.count;
			const label = i18n.t("favorite") + " " + favorite.count;
			if (adapter.toggleFavorite && session) {
				const current = session;
				const pending = current.favoritePending;
				const control = doc.createElement("button");
				control.type = "button";
				control.className = "preview-badge preview-favorite";
				control.textContent = text;
				if (favorite.background) control.style.background = favorite.background;
				control.title = label;
				control.setAttribute("aria-label", label);
				control.setAttribute("aria-pressed", String(favorite.favorited));
				control.disabled = pending;
				if (pending) control.setAttribute("aria-busy", "true");
				control.addEventListener("click", () => {
					toggleFavorite(current, favorite);
				});
				meta.append(control);
			} else add(text, favorite.background, label);
		}
	}
	async function toggleFavorite(current, favorite) {
		if (current.favoritePending || !adapter.toggleFavorite || session !== current || current.signal.aborted) return;
		current.favoritePending = true;
		updateMeta();
		try {
			const next = await adapter.toggleFavorite({
				gallery: current.gallery,
				context: current.gallery.context,
				favorite,
				signal: current.signal
			});
			if (next && session === current && !current.signal.aborted && current.meta) current.meta = {
				...current.meta,
				favorite: next
			};
		} catch {} finally {
			current.favoritePending = false;
			if (session === current) updateMeta();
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
			displayed = loaded;
			stage.replaceChildren(loaded);
			header.hidden = false;
			loading.hidden = true;
			progress.hidden = true;
			if (custom.hidden) fit(loaded.naturalWidth, loaded.naturalHeight);
			const end = Math.min(requestedIndex + getPreloadCount(), gallery.items.length);
			for (let adjacent = requestedIndex + 1; adjacent < end; adjacent++) load(gallery.items[adjacent], current);
		});
		tryCustomMedia(current, signal);
	}
	function turn(direction) {
		if (!session || session.gallery.items.length < 2) return;
		if (!custom.hidden && !session.gallery.customMediaPaging) return;
		const length = session.gallery.items.length;
		session.requestedIndex = (session.requestedIndex + direction + length) % length;
		showPage();
	}
	function isPromiseLike(value) {
		return typeof value === "object" && value !== null && "then" in value && typeof value.then === "function";
	}
	async function open(candidate, current) {
		try {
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
			} else gallery = maybeGallery;
			if (current.signal.aborted || !candidate.isConnected) return;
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
				pending: /* @__PURE__ */ new Map(),
				favoritePending: false
			};
			session = opened;
			adapter.subscribeFavorite?.(gallery.context, current.signal, (favorite) => {
				if (current.signal.aborted || session !== opened) return;
				opened.favorite = favorite;
				if (!opened.meta) return;
				opened.meta = {
					...opened.meta,
					favorite
				};
				updateMeta();
			});
			panel.hidden = false;
			position();
			showPage();
			Promise.resolve().then(() => adapter.loadMeta?.(candidate, gallery.id, current.signal, gallery.context)).then((data) => {
				if (!current.signal.aborted && session === opened) {
					opened.meta = data && opened.favorite ? {
						...data,
						favorite: opened.favorite
					} : data;
					updateMeta();
					if (page && !page.signal.aborted) tryCustomMedia(opened, page.signal);
				}
			}).catch(() => {});
		} catch {
			if (!current.signal.aborted) dismiss();
		}
	}
	function changeTarget(candidate) {
		const id = candidate ? adapter.getTargetId(candidate) : null;
		if (candidate === target && id === targetId) return;
		dismiss();
		if (!candidate || id === null) return;
		target = candidate;
		targetId = id;
		const current = hover = new AbortController();
		adapter.onHoverTarget?.(candidate);
		hoverTimer = win.setTimeout(() => {
			open(candidate, current);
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
	download.addEventListener("click", async () => {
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
			...alternates.length ? { alternates } : {}
		};
		win.clearTimeout(noticeTimer);
		download.disabled = true;
		download.dataset.downloading = "true";
		download.style.setProperty("background-size", "0% 100%");
		downloadState = "downloading";
		downloadText.textContent = i18n.t(downloadState);
		try {
			const status = await options.download(file, (record) => {
				if (signal.aborted || record.status !== "downloading") return;
				const percent = record.total ? Math.min(100, Math.round(record.loaded / record.total * 100)) : 0;
				download.style.setProperty("background-size", percent + "% 100%");
			}, current.signal, current.gallery.context);
			if (signal.aborted) return;
			if (status === "completed") {
				downloadState = "downloaded";
				downloadText.textContent = i18n.t(downloadState);
				download.dataset.downloading = "false";
				download.disabled = false;
				noticeTimer = win.setTimeout(resetNotice, options.settings().downloadNoticeMs);
				return;
			}
		} catch {}
		if (!signal.aborted) resetNotice();
	});
	retry.addEventListener("click", showPage);
	counter.addEventListener("click", () => turn(1));
	stage.addEventListener("click", (event) => {
		if (event.target === stage.firstElementChild) turn(1);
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
		setModifier(event.ctrlKey || event.metaKey);
		if (pinned || modifier) return;
		originX = pointerX;
		originY = pointerY;
		if (!event.composedPath().includes(panel)) changeTarget(adapter.findTarget(resolveEventTarget(event)));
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
		if (event.key === "Escape" && pinned) {
			event.preventDefault();
			dismiss();
			return;
		}
		if (!pinned && !event.ctrlKey && !event.metaKey) return;
		const focused = event.composedPath()[0];
		if (focused instanceof Element && focused.closest("[role=\"dialog\"], input, textarea, select, [contenteditable]")) return;
		if (event.key === "ArrowUp" || event.key === "ArrowRight") turn(1);
		else if (event.key === "ArrowDown" || event.key === "ArrowLeft") turn(-1);
		else return;
		event.preventDefault();
	});
	doc.addEventListener("keyup", (event) => {
		if (event.key === "Control" || event.key === "Meta") setModifier(event.ctrlKey || event.metaKey);
	});
	doc.addEventListener("wheel", (event) => {
		if (panel.hidden || !pinned && !event.ctrlKey && !event.metaKey) return;
		event.preventDefault();
		if (event.deltaY) turn(Math.sign(event.deltaY));
	}, {
		capture: true,
		passive: false
	});
	win.addEventListener("resize", () => {
		viewportWidth = doc.documentElement.clientWidth;
		viewportHeight = doc.documentElement.clientHeight;
		if (!panel.hidden) position();
	});
	win.addEventListener("blur", () => {
		resetHold();
		setModifier(false);
	});
	function translate() {
		labelButton(counter, i18n.t("next"));
		labelButton(download, i18n.t("download"));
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
	});
	translate();
	return {
		dismiss,
		stopCustomMedia() {
			if (disposeMedia) fallbackToStatic();
		}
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

// ../../packages/core/src/settings/store.ts
function parseField(field, value, isUnlimited) {
	if (field.kind === "boolean") return typeof value === "boolean" ? {
		ok: true,
		value
	} : {
		ok: false,
		error: "errOption"
	};
	if (field.kind === "text") return typeof value === "string" ? {
		ok: true,
		value
	} : {
		ok: false,
		error: "errRequired"
	};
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
		validate(input) {
			const parsedValues = {};
			let errors = {};
			for (const field of fields) {
				const parsedValue = parseField(field, input[field.key], isUnlimited);
				if (!parsedValue.ok) errors[field.key] = parsedValue.error;
				else parsedValues[field.key] = parsedValue.value;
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
		if (schema.fields.every(({ key }) => Object.is(at(current, key), at(next, key)))) return;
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
				if (parsedValue.ok && Object.is(parsedValue.value, at(current, key))) edits.delete(key);
				else edits.set(key, value);
			},
			dirty(key) {
				if (!edits.has(key)) return false;
				const field = fieldsByKey.get(key);
				if (!field) return false;
				const parsedValue = parseField(field, edits.get(key), schema.isUnlimited);
				return !parsedValue.ok || !Object.is(parsedValue.value, at(current, key));
			},
			isDefault(key) {
				const field = fieldsByKey.get(key);
				if (!field) return false;
				const parsedValue = parseField(field, edits.has(key) ? edits.get(key) : at(current, key), schema.isUnlimited);
				return parsedValue.ok && Object.is(parsedValue.value, at(schema.defaults, key));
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
					const result = schema.validate({
						...read(),
						...Object.fromEntries(patch)
					});
					if (!result.ok) return result;
					if (patch.size) {
						const stored = Object.fromEntries(Array.from(patch.keys(), (key) => [prefix + key, at(result.values, key)]));
						lastChangeId = crypto.randomUUID();
						GM_setValues({
							...stored,
							[changed]: lastChangeId
						});
					}
					for (const [key, value] of patch) if (Object.is(edits.get(key), value)) edits.delete(key);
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

// ../../packages/core/src/settings/panel.ts
const css = `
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
function mountSettingsPanel(host, store, i18n) {
	addShadowStyle(host.root, css);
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
	function translate(node, key) {
		translations.push(() => {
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
	function formatFieldError(field, code) {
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
		const row = doc.createElement("div");
		row.className = "pp-settings-field";
		row.dataset.control = field.kind;
		row.dataset.settingKey = field.key;
		const mainRow = doc.createElement("div");
		mainRow.className = "pp-settings-row";
		const label = doc.createElement("label");
		label.className = "pp-settings-label";
		const labelKey = field.label ?? field.key;
		translate(label, labelKey);
		const input = doc.createElement(field.kind === "select" ? "select" : "input");
		input.id = "pp-setting-" + field.key;
		label.htmlFor = input.id;
		if (field.kind === "select" && input instanceof HTMLSelectElement) for (const choice of field.options) {
			const option = doc.createElement("option");
			option.value = choice.value;
			translate(option, choice.label);
			input.append(option);
		}
		else if (input instanceof HTMLInputElement && field.kind !== "select") {
			if (field.kind === "boolean") input.type = "checkbox";
			else if (field.kind === "text") {
				input.type = "text";
				if (field.placeholder) {
					const placeholderKey = field.placeholder;
					translations.push(() => {
						input.placeholder = i18n.t(placeholderKey);
					});
				}
			} else {
				input.type = "text";
				input.inputMode = field.integer ? "numeric" : "decimal";
				if (field.placeholder) {
					const placeholderKey = field.placeholder;
					translations.push(() => {
						input.placeholder = i18n.t(placeholderKey);
					});
				}
			}
		}
		const control = doc.createElement("div");
		control.className = "pp-settings-control";
		control.append(input);
		if (field.kind === "number" && field.unit) {
			const unitEl = doc.createElement("span");
			unitEl.className = "pp-settings-unit";
			translate(unitEl, field.unit);
			control.append(unitEl);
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
				error.textContent = formatFieldError(field, entry.errorCode);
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
			if (!session) return;
			const dirty = session.dirty(field.key);
			const isDefault = session.isDefault(field.key);
			if (dirty) row.dataset.modified = "true";
			else row.removeAttribute("data-modified");
			restore.hidden = isDefault;
			undo.hidden = !dirty;
			undo.disabled = !dirty;
			syncAdvancedState();
		}
		function syncInput() {
			if (!session) return;
			const value = session.get(field.key);
			if (input instanceof HTMLInputElement && input.type === "checkbox") input.checked = value === true;
			else input.value = String(formatSettingInput(field, value));
			syncRowState();
		}
		function iconButton(key, label, icon, action) {
			const node = doc.createElement("button");
			node.type = "button";
			node.className = "pp-settings-icon-btn";
			node.innerHTML = icon;
			translations.push(() => {
				node.title = i18n.t(key);
				node.setAttribute("aria-label", i18n.format(label, i18n.t(labelKey)));
			});
			node.addEventListener("click", action);
			return node;
		}
		const restore = iconButton("restore", "restoreField", restoreDefaultIcon, () => {
			const wasFocused = host.root.activeElement === restore;
			session?.restore(field.key);
			clearError();
			clearStatus();
			syncInput();
			if (wasFocused && restore.hidden) input.focus();
		});
		const undo = iconButton("undo", "undoField", undoIcon, () => {
			const wasFocused = host.root.activeElement === undo;
			session?.undo(field.key);
			clearError();
			clearStatus();
			syncInput();
			if (wasFocused && undo.hidden) input.focus();
		});
		undo.classList.add("pp-settings-revert-one");
		control.prepend(restore, undo);
		const onChange = () => {
			let value;
			if (input instanceof HTMLInputElement && input.type === "checkbox") value = input.checked;
			else if (field.kind === "number" && field.allowNullUnlimited) value = input.value.trim().toLowerCase() === i18n.t("unlimited").toLowerCase() ? null : input.value;
			else value = input.value;
			session?.set(field.key, value);
			clearError();
			clearStatus();
			syncRowState();
		};
		input.addEventListener("input", onChange);
		if (field.kind === "select" || field.kind === "boolean") input.addEventListener("change", onChange);
		mainRow.append(label, control);
		row.append(mainRow);
		if (descEl) row.append(descEl);
		row.append(error);
		section.append(row);
		controls.set(field.key, entry);
		updateFields.push(syncInput);
		rowUpdaters.push(() => {
			if (!(host.root.activeElement === input) || !session?.dirty(field.key)) syncInput();
			else syncRowState();
		});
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
				entry.error.textContent = formatFieldError(entry.field, code);
				entry.error.hidden = false;
				entry.input.setAttribute("aria-invalid", "true");
				const ids = entry.field.description ? `${entry.input.id}-desc ${entry.error.id}` : entry.error.id;
				entry.input.setAttribute("aria-describedby", ids);
				if (entry.field.section === "advanced") expandAdvanced(true);
				if (!firstError) {
					firstError = entry.input;
					showStatus("error", () => i18n.format("validationFailed", i18n.t(entry.field.label ?? key), formatFieldError(entry.field, code)));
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

// src/media.ts
const imageHostPattern = /(?:^|\.)(?:sinaimg\.cn|sina\.cn)$/i;
const videoHostPattern = /(?:^|\.)(?:weibocdn\.com|weibo\.com|weibo\.cn|sinaimg\.cn|sina\.cn)$/i;
const imageSizePattern = /\/(?:thumb180|thumb300|thumbnail|square|bmiddle|mw690|mw1024|mw2000|orj360|orj480|orj1080|webp720|small|wap\d+|large)\//;
const gifPattern = /\.gif(?:[?#]|$)/i;
const avatarPattern = /\/crop\.|\/avatar|default_avatar|_cute|_online/i;
function object(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
function text(value) {
	return typeof value === "string" && value.trim() ? value.trim() : void 0;
}
function number(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function variantUrl(value) {
	return typeof value === "string" ? value : text(object(value)?.url);
}
function isAvatarImage(url) {
	return avatarPattern.test(url);
}
function normalizeImageUrl(value) {
	const raw = text(value);
	if (!raw) return;
	const normalized = raw.startsWith("//") ? "https:" + raw : raw.replace(/^http:\/\//i, "https://");
	try {
		const url = new URL(normalized);
		if (url.protocol !== "https:" || !imageHostPattern.test(url.hostname)) return;
		return isAvatarImage(url.href) ? void 0 : url.href;
	} catch {
		return;
	}
}
function normalizeVideoUrl(value) {
	const raw = text(value);
	if (!raw || /^(?:javascript|data|blob):/i.test(raw)) return;
	const normalized = raw.startsWith("//") ? "https:" + raw : raw.replace(/^http:\/\//i, "https://");
	try {
		const url = new URL(normalized);
		return url.protocol === "https:" && videoHostPattern.test(url.hostname) ? url.href : void 0;
	} catch {
		return;
	}
}
function toLargeImageUrl(url) {
	if (!imageSizePattern.test(url)) return url;
	return url.replace(imageSizePattern, "/large/");
}
function toThumbnailUrl(url) {
	if (!imageSizePattern.test(url)) return url;
	return url.replace(imageSizePattern, "/orj360/");
}
function pictureId(url) {
	try {
		return (new URL(url).pathname.split("/").pop() ?? "").replace(/\.[a-z0-9]+$/i, "") || void 0;
	} catch {
		return;
	}
}
function pictureFilename(picture) {
	try {
		const name = new URL(picture.url).pathname.split("/").pop() ?? "";
		if (/\.[a-z0-9]+$/i.test(name)) return name;
	} catch {}
	return picture.id + ".jpg";
}
function readLiked(node) {
	const status = node.attitudes_status;
	if (status === 1 || status === true) return true;
	if (status === 0 || status === false) return false;
	const liked = node.liked;
	if (liked === 1 || liked === true) return true;
	if (liked === 0 || liked === false) return false;
}
function readPicture(id, info) {
	const type = text(info?.type)?.toLowerCase();
	if (type === "video") return;
	const variants = info ? [
		info.largest,
		info.original,
		info.large,
		info.bmiddle,
		info.thumbnail,
		info.pic_big,
		info.pic_middle,
		info.pic_small,
		info.url
	].map(variantUrl).map(normalizeImageUrl).filter((candidate) => candidate !== void 0) : [];
	const cover = toLargeImageUrl((type === "gif" || type === "dynamic" ? variants.find((candidate) => gifPattern.test(candidate)) ?? variants[0] : variants[0]) ?? `https://wx1.sinaimg.cn/large/${id}.jpg`);
	const stillCover = gifPattern.test(cover) ? variants.find((candidate) => !gifPattern.test(candidate)) : void 0;
	const media = info ? object(info.media_info) : void 0;
	const animated = [
		variantUrl(info?.video),
		variantUrl(info?.videoSrc),
		media?.video_url,
		media?.stream_url_hd,
		media?.stream_url
	].map(normalizeVideoUrl).find((candidate) => candidate !== void 0);
	const isLive = type === "livephoto" || !type && animated !== void 0 && (/livephoto/i.test(animated) || /\.mov(?:[?#]|$)/i.test(animated));
	const largest = info ? object(info.largest) : void 0;
	const width = number(info?.width) ?? number(largest?.width);
	const height = number(info?.height) ?? number(largest?.height);
	return {
		id,
		url: cover,
		...stillCover ? { thumbnailUrl: toThumbnailUrl(stillCover) } : {},
		...isLive && animated ? { animatedUrl: animated } : {},
		...width ? { width } : {},
		...height ? { height } : {}
	};
}
function parsePictures(node) {
	const pictures = [];
	const infos = object(node.pic_infos) ?? {};
	const ids = Array.isArray(node.pic_ids) ? node.pic_ids.filter((value) => typeof value === "string") : Object.keys(infos);
	for (const id of ids) {
		const picture = readPicture(id, object(infos[id]));
		if (picture) pictures.push(picture);
	}
	if (!pictures.length && Array.isArray(node.pics)) node.pics.forEach((value, index) => {
		const info = object(value);
		if (!info) return;
		const picture = readPicture(text(info.pid) ?? `pic-${index + 1}`, info);
		if (picture) pictures.push(picture);
	});
	if (!pictures.length) {
		const items = object(node.mix_media_info)?.items;
		if (Array.isArray(items)) items.forEach((value, index) => {
			const item = object(value);
			const data = object(item?.data);
			if (!item || !data) return;
			if ((text(item.type) ?? text(data.object_type))?.toLowerCase() === "video") return;
			const info = object(data.pic_info) ?? data;
			const picture = readPicture(text(info.pid) ?? text(data.id) ?? text(data.media_id) ?? `mix-${index + 1}`, info);
			if (picture) pictures.push(picture);
		});
	}
	const seen = /* @__PURE__ */ new Set();
	return pictures.filter((picture) => {
		if (seen.has(picture.id)) return false;
		seen.add(picture.id);
		return true;
	});
}
function hasMedia(node) {
	const items = object(node.mix_media_info)?.items;
	return Array.isArray(node.pic_ids) && node.pic_ids.length > 0 || Array.isArray(node.pics) && node.pics.length > 0 || Array.isArray(items) && items.length > 0;
}
function mediaSource(node, depth = 0) {
	if (hasMedia(node) || depth > 2) return node;
	const retweeted = object(node.retweeted_status);
	return retweeted ? mediaSource(retweeted, depth + 1) : node;
}
function looksLikeStatus(node) {
	return hasMedia(node) || object(node.pic_infos) !== void 0 || object(node.page_info) !== void 0 || object(node.retweeted_status) !== void 0 || typeof node.text === "string" || typeof node.text_raw === "string" || typeof node.attitudes_count === "number" || typeof node.attitudes_status === "number";
}
function hasVideoContent(node) {
	const pageInfo = object(node.page_info);
	const pageType = pageInfo?.type;
	const pageObjectType = text(pageInfo?.object_type)?.toLowerCase();
	if (pageType === 11 || pageType === "11" || text(pageType)?.toLowerCase() === "video" || pageObjectType === "video") return true;
	const items = object(node.mix_media_info)?.items;
	return Array.isArray(items) && items.some((value) => {
		const item = object(value);
		const data = object(item?.data);
		return (text(item?.type) ?? text(data?.object_type))?.toLowerCase() === "video";
	});
}
function parseStatus(node) {
	const mid = text(node.mid) ?? text(node.idstr);
	const mblogid = text(node.mblogid);
	if (!mid && !mblogid || !looksLikeStatus(node)) return;
	const user = object(node.user);
	const uid = text(user?.idstr) ?? text(user?.id);
	const source = mediaSource(node);
	const pictures = parsePictures(source);
	const liking = readLiked(node);
	const likeCount = number(node.attitudes_count);
	const id = mid ?? mblogid;
	const link = uid && mblogid ? `https://weibo.com/${uid}/${mblogid}` : `https://weibo.com/detail/${id}`;
	return {
		id,
		...mid ? { mid } : {},
		...mblogid ? { mblogid } : {},
		...uid ? { uid } : {},
		link,
		...liking === void 0 ? {} : { liked: liking },
		...likeCount === void 0 ? {} : { likeCount },
		pictures,
		...pictures.length === 0 && hasVideoContent(source) ? { video: true } : {},
		complete: source !== node || object(source.pic_infos) !== void 0 || object(source.page_info) !== void 0 || Array.isArray(source.pics) || object(source.mix_media_info) !== void 0
	};
}
function collectStatuses(payload) {
	const records = [];
	const seen = /* @__PURE__ */ new WeakSet();
	const pending = [payload];
	let visits = 0;
	while (pending.length && visits < 5e4) {
		const value = pending.pop();
		visits += 1;
		if (Array.isArray(value)) {
			for (const item of value) pending.push(item);
			continue;
		}
		const node = object(value);
		if (!node || seen.has(node)) continue;
		seen.add(node);
		const record = parseStatus(node);
		if (record) {
			records.push(record);
			continue;
		}
		for (const child of Object.values(node)) if (typeof child === "object" && child !== null) pending.push(child);
	}
	return records;
}

// src/dom.ts
const pictureImageSelector = "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_']";
const pictureTargetSelector = `${pictureImageSelector}, video[poster]`;
const pictureContainerSelector = ".woo-picture-main";
const postSelector = "article, [action-type='feed_list_item'], .vue-feed-item";
function readImageUrl(image) {
	const url = normalizeImageUrl(image.currentSrc || image.src);
	return url ? toLargeImageUrl(url) : void 0;
}
function isAnimatedVideo(video) {
	return /(?:^|[?&])label=(?:gif|dynamic)_mp4(?:&|$)/i.test(video.currentSrc || video.src) || /\.gif(?:[?#]|$)/i.test(video.poster);
}
function readTargetUrl(target) {
	if (target instanceof HTMLVideoElement) {
		const url = normalizeImageUrl(target.poster);
		return url ? toLargeImageUrl(url) : void 0;
	}
	return readImageUrl(target);
}
function isPictureTarget(element) {
	if (element instanceof HTMLImageElement) return readImageUrl(element) !== void 0;
	return element instanceof HTMLVideoElement && isAnimatedVideo(element);
}
function isVideoCover(container) {
	return Boolean(container.querySelector("[class*=\"_videotime_\"], [class*=\"_videobox_\"], [class*=\"woo-picture-video\"], .woo-font--play"));
}
function findPictureTarget(eventTarget) {
	if (!(eventTarget instanceof Element)) return;
	const direct = eventTarget.closest(pictureTargetSelector);
	const container = (direct ?? eventTarget).closest(pictureContainerSelector);
	if (!container || isVideoCover(container)) return;
	if (direct && isPictureTarget(direct)) return direct;
	return Array.from(container.querySelectorAll(pictureTargetSelector)).find(isPictureTarget);
}
function findStatusKey(element) {
	const holder = element.closest("[mid], [data-mid]");
	const attribute = holder?.getAttribute("mid") ?? holder?.getAttribute("data-mid");
	if (attribute && /^[A-Za-z0-9]+$/.test(attribute)) return attribute;
	const scope = element.closest("article") ?? element.closest(pictureContainerSelector) ?? element;
	const candidates = [element.closest("a[href]"), ...scope.querySelectorAll("a[href]")];
	for (const link of candidates) {
		if (!link) continue;
		const match = /weibo\.com\/(?:u\/)?\d+\/([A-Za-z0-9]+)/.exec(link.href) ?? /weibo\.com\/(?:detail|status)\/([A-Za-z0-9]+)/.exec(link.href);
		if (match) return match[1];
	}
}
function findPostScope(element) {
	return element.closest(postSelector);
}
function findAlbumScope(element) {
	return element.closest("[class*=\"_album_\"]");
}
function hasFeedSurface(scope = document) {
	return Boolean(scope.querySelector("[class*=\"_album_\"]") ?? scope.querySelector(postSelector));
}
function collectPostImages(image, album) {
	if (album) return [image];
	const scope = findPostScope(image) ?? image.closest(pictureContainerSelector)?.parentElement ?? document;
	return Array.from(scope.querySelectorAll(pictureTargetSelector)).filter((candidate) => {
		const container = candidate.closest(pictureContainerSelector);
		return !container || !isVideoCover(container) && isPictureTarget(candidate);
	}).filter((candidate) => isPictureTarget(candidate));
}
function findAlbumImages(scope = document) {
	const album = scope.querySelector("[class*=\"_album_\"]");
	return Array.from((album ?? scope).querySelectorAll(pictureImageSelector));
}

// src/native-dock.ts
const legacyPanelSelector = ".woo-panel-main[node-type=\"scrollToTop\"], #pl_common_scrollToTop .woo-panel-main, .m-gotop.woo-panel-main";
const backTopSelector = ".woo-panel-main[class*=\"_backTop_\"], .woo-panel-main[class*=\"_backtop_\"], .woo-panel-main[class*=\"_backTop\"]";
/** 复用微博原生浮动项的尺寸、配色和 woo-font 图标。 */
const nativeDockStyle = `
  .dock { gap: 6px; }
  .dock-button {
    width: 40px; height: 40px; margin-top: 0;
    border: 1px solid var(--w-dividing-line, #f2f2f2);
    border-radius: var(--w-border-radius, 8px);
    background: var(--w-card-background, #fff); color: var(--w-sub, #666);
    transition: opacity .1s ease;
  }
  .dock-button:hover { background: var(--w-hover, #f7f7f7); color: var(--w-brand, #eb7350); }
  .dock-button:disabled { opacity: .45; }
  .dock-button:disabled:hover { background: var(--w-card-background, #fff); color: var(--w-sub, #666); }
  .dock-button:focus-visible { outline: 2px solid var(--w-brand, #eb7350); outline-offset: -2px; }
  .dock-button .woo-box-flex { display: flex; }
  .dock-button .woo-box-alignCenter { align-items: center; }
  .dock-button .woo-box-justifyCenter { justify-content: center; }
  .dock-button .woo-font {
    display: inline-block; font-family: woo; font-size: 16px; font-style: normal;
    font-weight: 400; line-height: 1; -webkit-font-smoothing: antialiased;
  }
  /* woo-font--download 的字形码位来自微博自带的图标字体。 */
  .dock-button .woo-font--download::before { content: "\\e04d"; }
  .dock-button[aria-busy="true"] .woo-font { animation: pp-toolbar-pulse 1s ease-in-out infinite; }
  @media (prefers-reduced-motion: reduce) {
    .dock-button[aria-busy="true"] .woo-font { animation: none; }
  }
`;
/** 与微博原生浮动项相同的外壳结构；图标字体由站点加载。 */
const downloadDockIcon = { html: "<div class=\"woo-box-flex woo-box-alignCenter woo-box-justifyCenter _mainin_1q064_17\"><i class=\"woo-font woo-font--download\"></i></div>" };
function findLegacyAnchor(panel) {
	return panel.querySelector("a.backtop, .backtop") ?? panel.lastElementChild;
}
function mountNativeDock(dock, doc = document) {
	const view = doc.defaultView ?? window;
	let frame;
	const sync = () => {
		const legacyPanel = doc.querySelector(legacyPanelSelector);
		const legacyAnchor = legacyPanel ? findLegacyAnchor(legacyPanel) : null;
		if (legacyPanel && legacyAnchor) {
			dock.style.position = "relative";
			dock.style.left = "";
			dock.style.bottom = "";
			dock.style.zIndex = "";
			dock.style.visibility = "visible";
			if (dock.parentElement !== legacyPanel || dock.nextElementSibling !== legacyAnchor) legacyPanel.insertBefore(dock, legacyAnchor);
			return;
		}
		const backTop = doc.querySelector(backTopSelector);
		if (!backTop) {
			dock.style.visibility = "hidden";
			return;
		}
		if (dock.parentElement !== doc.body) doc.body.append(dock);
		const rect = backTop.getBoundingClientRect();
		const style = view.getComputedStyle(backTop);
		dock.style.position = "fixed";
		dock.style.zIndex = "99";
		const dockWidth = dock.offsetWidth || 40;
		dock.style.left = `${rect.left + rect.width / 2 - dockWidth / 2}px`;
		dock.style.bottom = `${Math.max(0, view.innerHeight - rect.top + 6)}px`;
		dock.style.visibility = rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden" ? "visible" : "hidden";
	};
	const schedule = () => {
		if (frame !== void 0) return;
		frame = view.requestAnimationFrame(() => {
			frame = void 0;
			sync();
		});
	};
	const observer = new MutationObserver((records) => {
		if (records.every((record) => record.target === dock || dock.contains(record.target))) return;
		schedule();
	});
	observer.observe(doc.body, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: [
			"class",
			"style",
			"hidden"
		]
	});
	const stopUrlChange = onUrlChange(schedule, view);
	view.addEventListener("scroll", schedule, { passive: true });
	view.addEventListener("resize", schedule);
	sync();
	return {
		sync,
		disconnect() {
			observer.disconnect();
			stopUrlChange();
			view.removeEventListener("scroll", schedule);
			view.removeEventListener("resize", schedule);
			if (frame !== void 0) view.cancelAnimationFrame(frame);
		}
	};
}

// src/live-photo.ts
function renderLivePhoto(container, picture, signal, onReady, onError) {
	if (!picture.animatedUrl) return false;
	const video = document.createElement("video");
	video.muted = true;
	video.loop = true;
	video.playsInline = true;
	video.preload = "auto";
	video.autoplay = true;
	video.draggable = false;
	video.src = picture.animatedUrl;
	let settled = false;
	let disposed = false;
	const fail = () => {
		if (settled || disposed || signal.aborted) return;
		settled = true;
		onError();
	};
	const play = () => {
		if (settled || disposed || signal.aborted) return;
		const width = video.videoWidth;
		const height = video.videoHeight;
		if (!width || !height) return;
		video.play().then(() => {
			if (settled || disposed || signal.aborted) return;
			settled = true;
			onReady(width, height);
		}).catch(fail);
	};
	video.addEventListener("loadedmetadata", play);
	video.addEventListener("canplay", play);
	video.addEventListener("error", fail);
	const dispose = () => {
		if (disposed) return;
		disposed = true;
		signal.removeEventListener("abort", dispose);
		video.removeEventListener("loadedmetadata", play);
		video.removeEventListener("canplay", play);
		video.removeEventListener("error", fail);
		video.pause();
		video.removeAttribute("src");
		video.load();
		video.remove();
	};
	signal.addEventListener("abort", dispose, { once: true });
	container.append(video);
	return dispose;
}

// src/preview.ts
function matchesPicture(picture, id) {
	return Boolean(id && (picture.id === id || pictureId(picture.url) === id));
}
function readDomPicture(target) {
	const url = readTargetUrl(target);
	const id = url ? pictureId(url) : void 0;
	return url && id ? {
		id,
		url
	} : void 0;
}
function buildGallery(record, statusId, target, album) {
	const hovered = readTargetUrl(target);
	const hoveredId = hovered ? pictureId(hovered) : void 0;
	if (!hovered || !hoveredId) return null;
	const indexed = record?.pictures ?? [];
	let pictures = indexed.length ? indexed : collectPostImages(target, album).map(readDomPicture).filter((picture) => Boolean(picture));
	if (!pictures.some((picture) => matchesPicture(picture, hoveredId))) pictures = [{
		id: hoveredId,
		url: hovered
	}, ...pictures];
	const scope = album ? document : findPostScope(target) ?? document;
	const sizes = /* @__PURE__ */ new Map();
	const candidates = album ? findAlbumImages() : scope.querySelectorAll(pictureImageSelector);
	for (const candidate of candidates) {
		if (!(candidate instanceof HTMLImageElement)) continue;
		const url = readTargetUrl(candidate);
		const id = url ? pictureId(url) : void 0;
		if (id && candidate.naturalWidth > 0 && candidate.naturalHeight > 0 && !sizes.has(id)) sizes.set(id, {
			width: candidate.naturalWidth,
			height: candidate.naturalHeight
		});
	}
	pictures = pictures.map((picture) => {
		const size = sizes.get(picture.id);
		return {
			...picture,
			width: picture.width ?? size?.width,
			height: picture.height ?? size?.height
		};
	});
	const initialIndex = Math.max(0, pictures.findIndex((picture) => matchesPicture(picture, hoveredId)));
	return {
		id: statusId ?? record?.id ?? hoveredId,
		items: pictures.map((picture) => ({
			originalUrl: picture.url,
			previewUrl: picture.url,
			filename: pictureFilename(picture),
			recordLink: record?.link,
			width: picture.width,
			height: picture.height
		})),
		initialIndex,
		context: {
			statusId: statusId ?? record?.id,
			record,
			pictures
		},
		customMediaPaging: true
	};
}
function createWeiboPreviewAdapter(index, options = {}) {
	return {
		findTarget(eventTarget) {
			const target = findPictureTarget(eventTarget);
			if (!target) return null;
			const id = pictureId(readTargetUrl(target) ?? "");
			if (index.byPicture(id)?.video) return null;
			const album = findAlbumScope(target);
			if (album) {
				const position = findAlbumImages(album).findIndex((candidate) => candidate === target);
				return (position >= 0 ? index.get(index.albumStatusAt(position)) : void 0)?.video ? null : target;
			}
			const key = findStatusKey(target);
			if (key && index.get(key)?.video) return null;
			return findPostScope(target) ? target : null;
		},
		getTargetId(target) {
			const url = readTargetUrl(target);
			const fallback = target instanceof HTMLVideoElement ? target.poster || target.src : target.src;
			return (url ? pictureId(url) : void 0) ?? (fallback || null);
		},
		async resolveGallery(target, signal) {
			const url = readTargetUrl(target);
			const id = url ? pictureId(url) : void 0;
			if (!id) return null;
			const key = findStatusKey(target);
			const album = Boolean(findAlbumScope(target));
			const position = album ? findAlbumImages().findIndex((candidate) => candidate === target) : -1;
			const orderedKey = position >= 0 ? index.albumStatusAt(position) : void 0;
			const statusKey = album ? orderedKey ?? index.byPicture(id)?.id ?? key : key ?? index.byPicture(id)?.id;
			let record = index.get(statusKey) ?? index.byPicture(id);
			if (statusKey && (!record || !record.complete)) record = await index.resolve(statusKey, signal, true) ?? record;
			if (signal.aborted) return null;
			if (record?.video) return null;
			return buildGallery(record, record?.id ?? statusKey, target, album);
		},
		async loadMeta(_image, galleryId, signal, context) {
			if (options.showFavoriteCount && !options.showFavoriteCount()) return null;
			const statusId = context?.statusId ?? context?.record?.id ?? galleryId;
			const record = context?.record ?? index.get(statusId);
			if (signal.aborted || !record || record.likeCount === void 0 || record.liked === void 0) return null;
			return { favorite: {
				count: record.likeCount,
				favorited: record.liked
			} };
		},
		subscribeFavorite(context, signal, onChange) {
			if (options.showFavoriteCount && !options.showFavoriteCount()) return;
			const statusId = context?.statusId ?? context?.record?.id;
			if (!statusId) return;
			const unsubscribe = index.subscribe((record) => {
				if (record.id !== statusId && record.mid !== statusId && record.mblogid !== statusId) return;
				if (record.likeCount === void 0 || record.liked === void 0) return;
				onChange({
					count: record.likeCount,
					favorited: record.liked
				});
			});
			signal.addEventListener("abort", unsubscribe, { once: true });
			if (signal.aborted) unsubscribe();
		},
		renderCustomMedia({ gallery, container, pageIndex, signal, onReady, onError }) {
			const picture = gallery.context?.pictures[pageIndex];
			if (!picture?.animatedUrl) return false;
			return renderLivePhoto(container, picture, signal, onReady, onError);
		}
	};
}

// ../../packages/core/src/infra/network-interceptor.ts
const subscribersByPage = /* @__PURE__ */ new WeakMap();
function jsonType(contentType) {
	return /[/+]json$/i.test(contentType?.split(";")[0].trim() ?? "");
}
function matching(subscribers, url) {
	return Array.from(subscribers).filter(({ matches }) => {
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
		const result = Reflect.apply(fetch, this, args);
		result.then(async (response) => {
			if (!jsonType(response.headers.get("content-type"))) return;
			const input = args[0];
			const url = response.url || (typeof input === "object" && "url" in input ? input.url : String(input));
			const receivers = matching(subscribers, url);
			if (receivers.length) await dispatch(receivers, await response.clone().json(), url);
		}).catch(() => {});
		return result;
	};
	const prototype = page.XMLHttpRequest.prototype;
	const send = prototype.send;
	const observed = /* @__PURE__ */ new WeakSet();
	prototype.send = function(body) {
		if (!observed.has(this)) {
			this.addEventListener("load", () => {
				try {
					const url = this.responseURL;
					if (!jsonType(this.getResponseHeader("content-type"))) return;
					const receivers = matching(subscribers, url);
					if (!receivers.length) return;
					const kind = this.responseType;
					const response = kind === "" || kind === "text" ? this.responseText : this.response;
					Promise.resolve().then(async () => {
						if (kind === "json") await dispatch(receivers, structuredClone(response), url);
						else {
							const text = response instanceof Blob ? await response.text() : response instanceof ArrayBuffer ? new TextDecoder().decode(response) : response;
							if (typeof text === "string") await dispatch(receivers, JSON.parse(text), url);
						}
					}).catch(() => {});
				} catch {}
			});
			observed.add(this);
		}
		return send.call(this, body);
	};
}
function interceptNetwork(page, matches, consume) {
	let subscribers = subscribersByPage.get(page);
	if (!subscribers) {
		subscribers = /* @__PURE__ */ new Set();
		install(page, subscribers);
		subscribersByPage.set(page, subscribers);
	}
	const subscription = {
		matches,
		consume
	};
	subscribers.add(subscription);
	return () => {
		subscribers.delete(subscription);
	};
}

// src/status-index.ts
async function requestWeiboStatus(id, signal) {
	const page = typeof unsafeWindow === "undefined" ? window : unsafeWindow;
	const response = await page.fetch.bind(page)(`${page.location.origin}/ajax/statuses/show?id=${encodeURIComponent(id)}&locale=zh-CN&isGetLongText=true`, {
		credentials: "same-origin",
		signal,
		headers: {
			Accept: "application/json, text/plain, */*",
			"X-Requested-With": "XMLHttpRequest"
		}
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return response.json();
}
function createStatusIndex(options = {}) {
	const capacity = Math.max(1, Math.floor(options.capacity ?? 500));
	const records = createLru(capacity);
	const aliases = /* @__PURE__ */ new Map();
	const pictures = /* @__PURE__ */ new Map();
	const inflight = /* @__PURE__ */ new Map();
	const listeners = /* @__PURE__ */ new Set();
	const aliasLimit = Math.max(1e3, capacity * 8);
	const requestDetail = options.requestDetail ?? requestWeiboStatus;
	let albumUid;
	let albumPages = /* @__PURE__ */ new Map();
	let albumMids = [];
	function addAlbumPage(url, payload) {
		const params = new URL(url).searchParams;
		const uid = params.get("uid") ?? "";
		if (uid !== albumUid) {
			albumUid = uid;
			albumPages = /* @__PURE__ */ new Map();
			albumMids = [];
		}
		const since = params.get("sinceid") ?? params.get("since_id") ?? (params.has("has_album") ? "0" : "");
		if (!since) return;
		const mids = readAlbumMids(payload);
		if (since === "0" && !albumPages.has("0")) albumPages = new Map([["0", mids], ...albumPages]);
		else albumPages.set(since, mids);
		albumMids = Array.from(albumPages.values()).flat();
	}
	function remember(map, key, value) {
		map.delete(key);
		map.set(key, value);
		while (map.size > aliasLimit) {
			const oldest = map.keys().next();
			if (oldest.done) break;
			map.delete(oldest.value);
		}
	}
	function store(record) {
		const existing = records.get(record.id);
		const picturesFromRecord = record.complete || !existing?.pictures.length ? record.pictures : existing.pictures;
		const merged = {
			...existing,
			...record,
			mid: record.mid ?? existing?.mid,
			mblogid: record.mblogid ?? existing?.mblogid,
			uid: record.uid ?? existing?.uid,
			link: record.link ?? existing?.link,
			liked: record.liked === void 0 ? existing?.liked : record.liked,
			likeCount: record.likeCount ?? existing?.likeCount,
			pictures: picturesFromRecord,
			complete: Boolean(record.complete || existing?.complete),
			video: record.complete ? record.video : record.video ?? existing?.video
		};
		records.set(merged.id, merged);
		for (const alias of [
			merged.id,
			merged.mid,
			merged.mblogid
		]) if (alias) remember(aliases, alias, merged.id);
		for (const picture of merged.pictures) remember(pictures, picture.id, merged.id);
		for (const listener of listeners) try {
			listener(merged);
		} catch {}
	}
	function get(id) {
		if (!id) return;
		const key = aliases.get(id) ?? id;
		return records.get(key);
	}
	function byPicture(id) {
		if (!id) return;
		const key = pictures.get(id);
		return key ? records.get(key) : void 0;
	}
	function add(payload, url) {
		if (url && isImageWall(url)) addAlbumPage(url, payload);
		for (const record of collectStatuses(payload)) store(record);
	}
	function albumStatusAt(position) {
		return albumMids[position];
	}
	function subscribe(listener) {
		listeners.add(listener);
		return () => {
			listeners.delete(listener);
		};
	}
	function load(id, signal) {
		const pending = inflight.get(id);
		if (pending) return pending;
		const request = requestDetail(id, signal).then((payload) => {
			add(payload);
			return get(id);
		}).finally(() => inflight.delete(id));
		inflight.set(id, request);
		return request;
	}
	async function resolve(id, signal, force = false) {
		const existing = get(id);
		if (!force && existing?.complete) return existing;
		try {
			return await load(id, signal) ?? existing;
		} catch {
			return existing;
		}
	}
	return {
		add,
		get,
		byPicture,
		albumStatusAt,
		subscribe,
		resolve
	};
}
function isWeiboAjax(url) {
	try {
		const parsed = new URL(url);
		return /(?:^|\.)weibo\.com$/i.test(parsed.hostname) && parsed.pathname.includes("/ajax/");
	} catch {
		return false;
	}
}
function isImageWall(url) {
	try {
		return new URL(url).pathname.includes("/ajax/profile/getImageWall");
	} catch {
		return false;
	}
}
function readAlbumMids(payload) {
	if (typeof payload !== "object" || payload === null) return [];
	const data = payload.data;
	if (typeof data !== "object" || data === null) return [];
	const list = data.list;
	if (!Array.isArray(list)) return [];
	return list.flatMap((item) => {
		if (typeof item !== "object" || item === null) return [];
		const mid = item.mid;
		return typeof mid === "string" ? [mid] : [];
	});
}
function captureStatuses(page, capacity) {
	const index = createStatusIndex({ capacity });
	interceptNetwork(page, isWeiboAjax, (payload, url) => index.add(payload, url));
	return index;
}

// src/index.ts
const statuses = captureStatuses(unsafeWindow);
function downloadImages(record) {
	const url = normalizeImageUrl(record.url);
	if (!url) return;
	if (record.thumbnail) return {
		thumbnail: record.thumbnail,
		preview: url
	};
	if (/\.gif(?:[?#]|$)/i.test(url)) return;
	return {
		thumbnail: toThumbnailUrl(url),
		preview: url
	};
}
onDomReady(() => {
	const schema = composeSettingsSchema([{
		key: "language",
		kind: "select",
		defaultValue: "auto",
		options: [
			{
				value: "auto",
				label: "auto"
			},
			{
				value: "en",
				label: "English"
			},
			{
				value: "zh-CN",
				label: "简体中文"
			}
		]
	}, ...previewSettings]);
	const settings = createSettingsStore("weibopreviewer", schema);
	const i18n = createI18n(settings.value.language, {
		en: {
			favorite: "Like",
			showFavoriteCount: "Show like count"
		},
		"zh-CN": {
			favorite: "点赞",
			showFavoriteCount: "显示点赞数"
		}
	});
	settings.subscribe(() => i18n.setLanguage(settings.value.language));
	new MutationObserver(i18n.refresh).observe(document.documentElement, {
		attributes: true,
		attributeFilter: ["lang"]
	});
	const dockHost = document.createElement("div");
	dockHost.id = "weibo-previewer-dock";
	dockHost.style.cssText = "all:initial;display:flex;width:40px;flex-direction:column;align-items:center;pointer-events:auto;";
	const host = createUiHost(document, { dockMount: dockHost });
	addShadowStyle(host.dockRoot, nativeDockStyle);
	const openSettings = mountSettingsPanel(host, settings, i18n);
	const menu = GM_registerMenuCommand(i18n.t("settings"), openSettings);
	i18n.subscribe(() => {
		GM_registerMenuCommand(i18n.t("settings"), openSettings, { id: menu });
	});
	const downloads = createDownloadManager({
		namespace: "weibopreviewer",
		buildRequestOptions: (record) => ({ headers: { Referer: record.recordLink ?? "https://weibo.com/" } }),
		resolveRecordLink: (record) => record.recordLink
	});
	mountDownloadPanel(host, downloads, i18n, {
		icon: downloadDockIcon,
		recordImages: downloadImages
	});
	const preview = createPreviewEngine(host, createWeiboPreviewAdapter(statuses, { showFavoriteCount: () => settings.value.showFavoriteCount }), i18n, {
		settings: () => settings.value,
		subscribeSettings: settings.subscribe,
		download(input, onProgress, _signal, context) {
			const picture = context?.pictures.find((candidate) => candidate.url === input.url);
			return downloads.start(picture?.thumbnailUrl ? {
				...input,
				thumbnail: picture.thumbnailUrl
			} : input, onProgress);
		}
	});
	const dock = mountNativeDock(dockHost);
	const syncDock = () => {
		const supported = hasFeedSurface();
		dockHost.hidden = !supported;
		dockHost.style.display = supported ? "flex" : "none";
		if (!supported) preview.dismiss();
		dock.sync();
	};
	onUrlChange(syncDock, unsafeWindow);
	let dockTimer;
	new MutationObserver(() => {
		window.clearTimeout(dockTimer);
		dockTimer = window.setTimeout(syncDock, 250);
	}).observe(document.body, {
		childList: true,
		subtree: true
	});
	syncDock();
});
