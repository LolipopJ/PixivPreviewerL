// ==UserScript==
// @name                Weibo Previewer
// @name:zh-CN          微博图片预览器
// @name:zh-TW          微博圖片預覽器
// @name:ja             Weibo Previewer
// @name:ko             Weibo Previewer
// @name:ru             Weibo Previewer
// @name:de             Weibo Previewer
// @name:fr             Weibo Previewer
// @namespace           https://github.com/LolipopJ/PixivPreviewerL/tree/master/apps/weibo
// @version             2026.1231.0
// @description         Hover to preview and download original photos on Weibo.
// @description:zh-CN   悬浮预览并下载微博原图。
// @description:zh-TW   懸浮預覽並下載微博原圖。
// @description:ja      Weibo の投稿写真をホバーでプレビューし、原寸画像をダウンロード。
// @description:ko      Weibo 게시물 사진을 마우스 오버로 미리보고 원본 이미지를 다운로드합니다.
// @description:ru      Предпросмотр и скачивание оригинальных фото из постов Weibo при наведении.
// @description:de      Fotos aus Weibo-Beiträgen per Hover ansehen und im Original herunterladen.
// @description:fr      Aperçu et téléchargement des photos originales des posts Weibo au survol.
// @author              LolipopJ
// @license             GPL-3.0-only
// @homepageURL         https://github.com/LolipopJ/PixivPreviewerL/tree/master/apps/weibo
// @supportURL          https://github.com/LolipopJ/PixivPreviewerL/issues
// @icon                https://weibo.com/favicon.ico
// @compatible          chrome 107+
// @updateURL           https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/weibo/dist/weibo-previewer.user.js
// @downloadURL         https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/weibo/dist/weibo-previewer.user.js
// @match               *://*.weibo.com/*
// @match               *://t.cn/*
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
          fill="currentColor"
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
function throttle(func, delay = 100, host = globalThis) {
	let timer = null;
	let latestArgs;
	const throttled = function(...args) {
		latestArgs = args;
		if (timer !== null) return;
		const wait = typeof delay === "function" ? delay() : delay;
		timer = host.setTimeout(() => {
			timer = null;
			const nextArgs = latestArgs;
			latestArgs = void 0;
			if (nextArgs) func(...nextArgs);
		}, wait);
	};
	throttled.cancel = () => {
		if (timer !== null) {
			host.clearTimeout(timer);
			timer = null;
		}
		latestArgs = void 0;
	};
	throttled.isPending = () => timer !== null;
	return throttled;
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

// ../../packages/core/src/infra/format.ts
function formatBytes(bytes) {
	const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
	if (safe < 1024) return `${safe} B`;
	if (safe < 1048576) return `${(safe / 1024).toFixed(1)} KB`;
	return `${(safe / 1048576).toFixed(1)} MB`;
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
var zh_cn_default$1 = {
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
const messages$1 = {
	de: de_default$1,
	en: en_default$1,
	fr: fr_default$1,
	ja: ja_default$1,
	ko: ko_default$1,
	ru: ru_default$1,
	"zh-CN": zh_cn_default$1,
	"zh-TW": zh_tw_default$1
};
const languageOptions = [
	{
		value: "auto",
		label: "auto"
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
];
function resolveLanguage(choice, page, supported = Object.keys(messages$1)) {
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
	const supported = [.../* @__PURE__ */ new Set([...Object.keys(messages$1), ...Object.keys(overrides)])];
	let locale = resolveLanguage(choice, getPageLanguage(), supported);
	const listeners = /* @__PURE__ */ new Set();
	function refresh() {
		const next = resolveLanguage(choice, getPageLanguage(), supported);
		if (next === locale) return;
		locale = next;
		for (const listener of listeners) listener();
	}
	function translate(key) {
		return overrides[locale]?.[key] ?? messages$1[locale]?.[key] ?? overrides.en?.[key] ?? messages$1.en[key] ?? key;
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
function statusIds(node) {
	return {
		mid: text(node.mid) ?? text(node.idstr),
		mblogid: text(node.mblogid)
	};
}
function resolveMediaSource(node) {
	const outerAliases = [];
	let current = node;
	for (let depth = 0; depth <= 2; depth += 1) {
		if (hasMedia(current)) break;
		const retweeted = object(current.retweeted_status);
		if (!retweeted) break;
		const nextIds = statusIds(retweeted);
		if (!nextIds.mid && !nextIds.mblogid && !hasMedia(retweeted)) break;
		const currentIds = statusIds(current);
		if (currentIds.mid) outerAliases.push(currentIds.mid);
		if (currentIds.mblogid) outerAliases.push(currentIds.mblogid);
		current = retweeted;
	}
	return {
		source: current,
		outerAliases
	};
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
	const outerIds = statusIds(node);
	if (!outerIds.mid && !outerIds.mblogid || !looksLikeStatus(node)) return;
	const { source, outerAliases } = resolveMediaSource(node);
	const sourceIds = statusIds(source);
	const mid = sourceIds.mid ?? (source === node ? outerIds.mid : void 0);
	const mblogid = sourceIds.mblogid ?? (source === node ? outerIds.mblogid : void 0);
	const id = mid ?? mblogid ?? outerIds.mid ?? outerIds.mblogid;
	const user = object(source.user);
	const uid = text(user?.idstr) ?? text(user?.id);
	const pictures = parsePictures(source);
	const liking = readLiked(source);
	const likeCount = number(source.attitudes_count);
	const link = uid && mblogid ? `https://weibo.com/${uid}/${mblogid}` : `https://weibo.com/detail/${id}`;
	const ownKeys = /* @__PURE__ */ new Set([
		id,
		mid,
		mblogid
	]);
	const aliases = Array.from(new Set(outerAliases)).filter((alias) => !ownKeys.has(alias));
	return {
		id,
		...mid ? { mid } : {},
		...mblogid ? { mblogid } : {},
		...uid ? { uid } : {},
		link,
		...liking === void 0 ? {} : { liked: liking },
		...likeCount === void 0 ? {} : { likeCount },
		pictures,
		...aliases.length ? { aliases } : {},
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
const pictureImageSelector = "img.woo-picture-img, img[class*='_focusImg_'], img[class*='_customPoster_'], .media-piclist img, .media-pic img";
const pictureTargetSelector = `${pictureImageSelector}, video[poster]`;
const pictureContainerSelector = ".woo-picture-main, .media-piclist li, .media-pic";
const postSelector = "article, [action-type='feed_list_item'], .vue-feed-item";
const retweetSelector = ".retweet, [class*='_retweet_'], .card-comment";
const commentSelector = ".item1 .con1, .card-review";
function readImageUrl(image) {
	const url = normalizeImageUrl(image.currentSrc || image.src);
	return url ? toLargeImageUrl(url) : void 0;
}
function isAnimatedVideo(video) {
	return /(?:^|[?&])(?:label=(?:gif|dynamic)_mp4(?:&|$)|livephoto=)/i.test(video.currentSrc || video.src) || /\.gif(?:[?#]|$)/i.test(video.poster);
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
	return element instanceof HTMLVideoElement && isAnimatedVideo(element) && readTargetUrl(element) !== void 0;
}
function isVideoCover(container) {
	return Boolean(container.querySelector("[class*=\"_videotime_\"], [class*=\"_videobox_\"], [class*=\"woo-picture-video\"], .woo-font--play, .media-video, .wbpv-poster, .icon-play"));
}
function findPictureTarget(eventTarget) {
	if (!(eventTarget instanceof Element)) return;
	const direct = eventTarget.closest(pictureTargetSelector);
	const container = (direct ?? eventTarget).closest(pictureContainerSelector);
	if (!container || isVideoCover(container)) return;
	if (direct && isPictureTarget(direct)) return direct;
	return Array.from(container.querySelectorAll(pictureTargetSelector)).find(isPictureTarget);
}
function readStatusAttribute$1(holder) {
	const attribute = holder?.getAttribute("mid") ?? holder?.getAttribute("data-mid");
	return attribute && /^[A-Za-z0-9]+$/.test(attribute) ? attribute : void 0;
}
function readActionDataMid(scope) {
	for (const node of scope.querySelectorAll("[action-data]")) {
		const data = node.getAttribute("action-data") ?? "";
		const match = /(?:^|&)mid=([A-Za-z0-9]+)(?:&|$)/.exec(data);
		if (match?.[1]) return match[1];
	}
}
function readStatusLink(scope, direct) {
	const candidates = [direct ?? null, ...scope.querySelectorAll("a[href]")];
	for (const link of candidates) {
		if (!link) continue;
		const match = /weibo\.com\/(?:u\/)?\d+\/([A-Za-z0-9]+)/.exec(link.href) ?? /weibo\.com\/(?:detail|status)\/([A-Za-z0-9]+)/.exec(link.href);
		if (match) return match[1];
	}
}
function findRetweetScope(element) {
	return element.closest(retweetSelector);
}
function findStatusKey(element) {
	const retweet = findRetweetScope(element);
	const holder = element.closest("[mid], [data-mid]");
	if (holder && (!retweet || retweet.contains(holder))) {
		const attribute = readStatusAttribute$1(holder);
		if (attribute) return attribute;
	}
	const directLink = element.closest("a[href]");
	if (retweet) {
		const retweetKey = readStatusLink(retweet, directLink) ?? readActionDataMid(retweet);
		if (retweetKey) return retweetKey;
	}
	const fallbackAttribute = readStatusAttribute$1(holder);
	if (fallbackAttribute) return fallbackAttribute;
	return readStatusLink(findPostScope(element) ?? element.closest(pictureContainerSelector) ?? element, directLink);
}
function findPostScope(element) {
	return element.closest(postSelector);
}
/** 评论正文容器；嵌套回复各自位于自己的 `.item1` 内。 */
function findCommentScope(element) {
	return element.closest(commentSelector);
}
function findAlbumScope(element) {
	return element.closest("[class*=\"_album_\"]");
}
function findAlbumUid(pathname = typeof location === "undefined" ? "" : location.pathname) {
	return /^\/(?:u\/)?(\d+)(?:\/|$)/.exec(pathname)?.[1];
}
function findFeedSurface(scope = document) {
	return scope.querySelector("[class*=\"_album_\"]") ?? scope.querySelector(postSelector) ?? scope.querySelector(".media-piclist");
}
function findGalleryScope(image, album) {
	if (album) return document;
	return findCommentScope(image) ?? findRetweetScope(image) ?? findPostScope(image) ?? image.closest(pictureContainerSelector)?.parentElement ?? document;
}
function collectPostImages(image, album) {
	if (album) return [image];
	const scope = findGalleryScope(image, album);
	const comment = findCommentScope(image);
	const inRetweet = Boolean(findRetweetScope(image));
	return Array.from(scope.querySelectorAll(pictureTargetSelector)).filter((candidate) => {
		if (findCommentScope(candidate) !== comment) return false;
		if (!inRetweet) {
			const nestedRetweet = findRetweetScope(candidate);
			if (nestedRetweet && nestedRetweet !== scope && scope.contains(nestedRetweet)) return false;
		}
		const container = candidate.closest(pictureContainerSelector);
		return !container || !isVideoCover(container) && isPictureTarget(candidate);
	}).filter((candidate) => isPictureTarget(candidate));
}
function findAlbumImages(scope = document) {
	const album = scope instanceof Element && scope.matches("[class*=\"_album_\"]") ? scope : scope.querySelector("[class*=\"_album_\"]");
	return Array.from((album ?? scope).querySelectorAll(pictureImageSelector));
}

// src/i18n/de.ts
var de_default = {
	favorite: "Gefällt mir",
	showFavoriteCount: "Anzahl der Gefällt-mir-Angaben anzeigen",
	autoFavoriteOnDownload: "Beim Original-Download automatisch mit „Gefällt mir“ markieren"
};

// src/i18n/en.ts
var en_default = {
	favorite: "Like",
	showFavoriteCount: "Show like count",
	autoFavoriteOnDownload: "Auto-like on original download"
};

// src/i18n/fr.ts
var fr_default = {
	favorite: "J'aime",
	showFavoriteCount: "Afficher le nombre de J'aime",
	autoFavoriteOnDownload: "Aimer automatiquement lors du téléchargement de l'original"
};

// src/i18n/ja.ts
var ja_default = {
	favorite: "いいね",
	showFavoriteCount: "いいね数を表示",
	autoFavoriteOnDownload: "オリジナル保存時に自動でいいね"
};

// src/i18n/ko.ts
var ko_default = {
	favorite: "좋아요",
	showFavoriteCount: "좋아요 수 표시",
	autoFavoriteOnDownload: "원본 다운로드 시 자동 좋아요"
};

// src/i18n/ru.ts
var ru_default = {
	favorite: "Нравится",
	showFavoriteCount: "Показывать число отметок «Нравится»",
	autoFavoriteOnDownload: "Автоматически ставить «Нравится» при скачивании оригинала"
};

// src/i18n/zh-cn.ts
var zh_cn_default = {
	favorite: "点赞",
	showFavoriteCount: "显示点赞数",
	autoFavoriteOnDownload: "下载原图时自动点赞"
};

// src/i18n/zh-tw.ts
var zh_tw_default = {
	favorite: "點讚",
	showFavoriteCount: "顯示點讚數",
	autoFavoriteOnDownload: "下載原圖時自動點讚"
};

// src/i18n/index.ts
const messages = {
	de: de_default,
	en: en_default,
	fr: fr_default,
	ja: ja_default,
	ko: ko_default,
	ru: ru_default,
	"zh-CN": zh_cn_default,
	"zh-TW": zh_tw_default
};

// src/native-dock.ts
const legacyPanelSelector = ".woo-panel-main[node-type=\"scrollToTop\"], #pl_common_scrollToTop .woo-panel-main, .m-gotop.woo-panel-main";
const backTopSelector = ".woo-panel-main[class*=\"_backTop_\"], .woo-panel-main[class*=\"_backtop_\"], .woo-panel-main[class*=\"_backTop\"], #pl_common_scrollToTop .m-gotop, .m-gotop";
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
	let cachedLegacyPanel = null;
	let cachedBackTop = null;
	let observedBackTop = null;
	let backTopObserver;
	const applied = {
		position: "",
		left: "",
		right: "",
		bottom: "",
		zIndex: "",
		visibility: ""
	};
	const setStyle = (key, value) => {
		if (applied[key] === value) return;
		applied[key] = value;
		dock.style[key] = value;
	};
	const watchBackTop = (element) => {
		if (element === observedBackTop) return;
		backTopObserver?.disconnect();
		backTopObserver = void 0;
		observedBackTop = element;
		if (!element) return;
		backTopObserver = new MutationObserver(schedule);
		backTopObserver.observe(element, {
			attributes: true,
			attributeFilter: [
				"class",
				"style",
				"hidden"
			]
		});
	};
	const sync = () => {
		const legacyPanel = cachedLegacyPanel?.isConnected ? cachedLegacyPanel : doc.querySelector(legacyPanelSelector);
		cachedLegacyPanel = legacyPanel;
		const legacyAnchor = legacyPanel ? findLegacyAnchor(legacyPanel) : null;
		if (legacyPanel && legacyAnchor) {
			watchBackTop(null);
			cachedBackTop = null;
			setStyle("position", "relative");
			setStyle("left", "");
			setStyle("right", "");
			setStyle("bottom", "");
			setStyle("zIndex", "");
			setStyle("visibility", "visible");
			if (dock.parentElement !== legacyPanel || dock.nextElementSibling !== legacyAnchor) legacyPanel.insertBefore(dock, legacyAnchor);
			return;
		}
		const backTop = cachedBackTop?.isConnected ? cachedBackTop : doc.querySelector(backTopSelector);
		cachedBackTop = backTop;
		watchBackTop(backTop);
		if (!backTop) {
			setStyle("visibility", "hidden");
			return;
		}
		if (dock.parentElement !== doc.body) doc.body.append(dock);
		const rect = backTop.getBoundingClientRect();
		const style = view.getComputedStyle(backTop);
		const dockWidth = dock.offsetWidth || 40;
		const backTopVisible = rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
		setStyle("position", "fixed");
		setStyle("zIndex", "99");
		if (backTopVisible) {
			setStyle("right", "");
			setStyle("left", `${rect.left + rect.width / 2 - dockWidth / 2}px`);
			setStyle("bottom", `${Math.max(0, view.innerHeight - rect.top + 6)}px`);
			setStyle("visibility", "visible");
		} else if (backTop.matches(".m-gotop")) {
			setStyle("left", "");
			setStyle("right", "20px");
			setStyle("bottom", "72px");
			setStyle("visibility", "visible");
		} else setStyle("visibility", "hidden");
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
		if (cachedLegacyPanel?.isConnected && dock.parentElement === cachedLegacyPanel || observedBackTop?.isConnected) return;
		schedule();
	});
	observer.observe(doc.body, {
		childList: true,
		subtree: true
	});
	const scheduleScroll = throttle(schedule, 180, view);
	const stopUrlChange = onUrlChange(schedule, view);
	view.addEventListener("scroll", scheduleScroll, { passive: true });
	view.addEventListener("resize", schedule);
	sync();
	return {
		sync,
		disconnect() {
			observer.disconnect();
			backTopObserver?.disconnect();
			stopUrlChange();
			view.removeEventListener("scroll", scheduleScroll);
			view.removeEventListener("resize", schedule);
			scheduleScroll.cancel();
			if (frame !== void 0) view.cancelAnimationFrame(frame);
		}
	};
}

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

// src/ajax.ts
const weiboMainHosts = /* @__PURE__ */ new Set(["weibo.com", "www.weibo.com"]);
const weiboMainOrigin = "https://weibo.com";
let cachedWeiboCsrfToken;
function isMainWeiboHost(hostname) {
	return Boolean(hostname && weiboMainHosts.has(hostname.toLowerCase()));
}
function isWeiboSearchHost(hostname) {
	return Boolean(hostname && hostname.toLowerCase() === "s.weibo.com");
}
function isMainWeiboOrigin(loc) {
	if (!loc) return true;
	let hostname = loc.hostname;
	if (!hostname && loc.origin) try {
		hostname = new URL(loc.origin).hostname;
	} catch {
		hostname = "";
	}
	return !hostname || isMainWeiboHost(hostname);
}
function extractCsrfFromHeaders(headers) {
	if (!headers) return;
	const match = /(?:^|\r?\n)set-cookie:\s*[^;\r\n]*\bXSRF-TOKEN=([^;\r\n]+)/i.exec(headers);
	if (!match?.[1]) return;
	try {
		return decodeURIComponent(match[1].trim());
	} catch {
		return match[1].trim();
	}
}
function readCookieCsrfToken() {
	if (typeof document === "undefined") return;
	const raw = document.cookie.split(";").map((entry) => entry.trim()).find((entry) => entry.startsWith("XSRF-TOKEN="))?.slice(11);
	if (!raw) return;
	try {
		return decodeURIComponent(raw);
	} catch {
		return raw;
	}
}
function requestViaGm(url, options) {
	const { method = "GET", headers, body, errorPrefix, signal } = options;
	if (signal?.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
	if (typeof GM_xmlhttpRequest !== "function") return Promise.reject(/* @__PURE__ */ new Error("GM_xmlhttpRequest is unavailable."));
	return new Promise((resolve, reject) => {
		let settled = false;
		const finish = (fn) => {
			if (settled) return;
			settled = true;
			signal?.removeEventListener("abort", onAbort);
			fn();
		};
		const onAbort = () => {
			handle.abort();
			finish(() => reject(new DOMException("Aborted", "AbortError")));
		};
		const handle = GM_xmlhttpRequest({
			method,
			url,
			anonymous: false,
			headers: {
				Referer: `${weiboMainOrigin}/`,
				...method === "POST" ? { Origin: weiboMainOrigin } : {},
				...headers
			},
			...body !== void 0 ? { data: body } : {},
			onload: (event) => {
				const headerToken = extractCsrfFromHeaders(event.responseHeaders);
				if (headerToken) cachedWeiboCsrfToken = headerToken;
				finish(() => {
					if (event.status < 200 || event.status >= 300) {
						reject(/* @__PURE__ */ new Error(errorPrefix ? `${errorPrefix} failed with HTTP ${event.status}` : `HTTP ${event.status}`));
						return;
					}
					try {
						resolve(JSON.parse(event.responseText));
					} catch {
						reject(/* @__PURE__ */ new Error(errorPrefix ? `${errorPrefix} returned an unreadable response.` : "Unreadable JSON response"));
					}
				});
			},
			onerror: () => finish(() => reject(/* @__PURE__ */ new Error("Network error"))),
			onabort: () => finish(() => reject(new DOMException("Aborted", "AbortError"))),
			ontimeout: () => finish(() => reject(/* @__PURE__ */ new Error("Request timed out")))
		});
		if (!settled) signal?.addEventListener("abort", onAbort, { once: true });
	});
}
async function ensureWeiboCsrfToken(signal, statusId) {
	const cookieToken = readCookieCsrfToken();
	if (cookieToken) return cookieToken;
	if (isMainWeiboOrigin((typeof unsafeWindow === "undefined" ? globalThis : unsafeWindow).location ?? (typeof location === "undefined" ? void 0 : location))) throw new Error("Weibo likes require a signed-in session.");
	if (cachedWeiboCsrfToken) return cachedWeiboCsrfToken;
	if (statusId && typeof GM_xmlhttpRequest === "function") try {
		await requestViaGm(`${weiboMainOrigin}/ajax/statuses/show?id=${encodeURIComponent(statusId)}&locale=zh-CN`, {
			path: "",
			signal,
			headers: {
				Accept: "application/json, text/plain, */*",
				"X-Requested-With": "XMLHttpRequest"
			}
		});
	} catch {}
	if (cachedWeiboCsrfToken) return cachedWeiboCsrfToken;
	throw new Error("Weibo likes require a signed-in session.");
}
async function requestWeiboAjaxJson(options) {
	const page = typeof unsafeWindow === "undefined" ? globalThis : unsafeWindow;
	const loc = page.location ?? (typeof location === "undefined" ? void 0 : location);
	const { method = "GET", path, headers, body, errorPrefix, signal } = options;
	if (!isMainWeiboOrigin(loc)) return requestViaGm(`${weiboMainOrigin}${path}`, options);
	const origin = loc?.origin ?? weiboMainOrigin;
	const response = await page.fetch.bind(page)(`${origin}${path}`, {
		method,
		credentials: "same-origin",
		signal,
		headers,
		...body !== void 0 ? { body } : {}
	});
	if (!response.ok) throw new Error(errorPrefix ? `${errorPrefix} failed with HTTP ${response.status}` : `HTTP ${response.status}`);
	try {
		return await response.json();
	} catch {
		throw new Error(errorPrefix ? `${errorPrefix} returned an unreadable response.` : "Unreadable JSON response");
	}
}

// src/likes.ts
const defaultLikeTimeoutMs = 8e3;
function requireCsrfToken() {
	const token = readCookieCsrfToken();
	if (!token) throw new Error("Weibo likes require a signed-in session.");
	return token;
}
function assertLikePayload(payload, operation) {
	const body = typeof payload === "object" && payload !== null && !Array.isArray(payload) ? payload : void 0;
	if (body?.ok !== 1 && String(body?.code ?? "") !== "100000") {
		const detail = typeof body?.msg === "string" && body.msg.trim() ? body.msg.trim() : typeof body?.message === "string" && body.message.trim() ? body.message.trim() : void 0;
		throw new Error(detail ? `${operation} failed: ${detail}` : `${operation} did not confirm the update.`);
	}
}
function isWeiboLikeMutationUrl(input, operation) {
	try {
		const url = new URL(input, location.origin);
		if (isMainWeiboHost(url.hostname)) return url.pathname === `/ajax/statuses/${operation}`;
		if (isWeiboSearchHost(url.hostname)) {
			if (url.pathname === "/ajax/statuses/" + operation) return true;
			if (/\/ajax_Mblog\/likeAdd(?:\/|$)/i.test(url.pathname)) return true;
			return operation === "setLike" ? /\/(?:ajax_Mblog\/(?:like|addLike|setLike|attitude(?:Add)?|praise(?:Add)?)|aj\/v6\/like\/(?:add|objectlike)|ajax\/like\/(?:add|setLike|like))(?:\/|$)/i.test(url.pathname) : /\/(?:ajax_Mblog\/(?:like(?:Del|Cancel)?|delLike|cancelLike|unlike|attitude(?:Del|Cancel)?|praise(?:Del|Cancel)?)|aj\/v6\/like\/(?:del|cancel|objectlike)|ajax\/like\/(?:del|cancel|cancelLike|unlike))(?:\/|$)/i.test(url.pathname);
		}
		return false;
	} catch {
		return false;
	}
}
function isInsideRetweet(node, scope) {
	const retweet = findRetweetScope(node);
	return Boolean(retweet && retweet !== scope && scope.contains(retweet));
}
function isInsideComment(node, scope) {
	const comment = findCommentScope(node);
	return Boolean(comment && comment !== scope && scope.contains(comment));
}
function extractWeiboStatusKeyFromHref(rawHref) {
	if (!rawHref) return void 0;
	return (/weibo\.com\/(?:u\/)?\d+\/([A-Za-z0-9]+)/.exec(rawHref) ?? /weibo\.com\/(?:detail|status)\/([A-Za-z0-9]+)/.exec(rawHref) ?? /^\/(?:u\/)?\d+\/([A-Za-z0-9]+)(?:[/?#]|$)/.exec(rawHref) ?? /^\/(?:detail|status)\/([A-Za-z0-9]+)(?:[/?#]|$)/.exec(rawHref))?.[1];
}
function readStatusAttribute(holder) {
	const attribute = holder?.getAttribute("mid") ?? holder?.getAttribute("data-mid");
	return attribute && /^[A-Za-z0-9]+$/.test(attribute) ? attribute : void 0;
}
function collectScopeStatusKeys(scope, excludeRetweet) {
	const keys = /* @__PURE__ */ new Set();
	const selfAttr = readStatusAttribute(scope);
	if (selfAttr) keys.add(selfAttr);
	for (const holder of scope.querySelectorAll("[mid], [data-mid]")) {
		if (isInsideComment(holder, scope)) continue;
		if (excludeRetweet && isInsideRetweet(holder, scope)) continue;
		const attr = readStatusAttribute(holder);
		if (attr) keys.add(attr);
	}
	for (const node of scope.querySelectorAll("[action-data]")) {
		if (isInsideComment(node, scope)) continue;
		if (excludeRetweet && isInsideRetweet(node, scope)) continue;
		const data = node.getAttribute("action-data") ?? "";
		const match = /(?:^|&)mid=([A-Za-z0-9]+)(?:&|$)/.exec(data);
		if (match?.[1]) keys.add(match[1]);
	}
	for (const link of scope.querySelectorAll("a[href]")) {
		if (isInsideComment(link, scope)) continue;
		if (excludeRetweet && isInsideRetweet(link, scope)) continue;
		const key = extractWeiboStatusKeyFromHref(link.href || link.getAttribute("href"));
		if (key) keys.add(key);
	}
	return keys;
}
function normalizeExpectedKeys(statusKeys) {
	const set = /* @__PURE__ */ new Set();
	if (typeof statusKeys === "string") {
		if (statusKeys) set.add(statusKeys);
		return set;
	}
	for (const key of statusKeys) if (key) set.add(key);
	return set;
}
function isNativeLikeButtonElement(button) {
	if (button.tagName !== "BUTTON") return false;
	return button.matches(".woo-like-main, a[action-type=\"feed_list_like\"]") || Boolean(button.querySelector(".woo-like-iconWrap"));
}
function findWeiboLikeButtons(scope, excludeRetweet) {
	const candidates = [];
	for (const button of scope.querySelectorAll("button")) {
		if (!isNativeLikeButtonElement(button)) continue;
		if (isInsideComment(button, scope)) continue;
		if (excludeRetweet && isInsideRetweet(button, scope)) continue;
		candidates.push(button);
	}
	if (candidates.length) return candidates;
	for (const anchor of scope.querySelectorAll("a[action-type=\"feed_list_like\"]")) {
		if (isInsideComment(anchor, scope)) continue;
		if (excludeRetweet && isInsideRetweet(anchor, scope)) continue;
		candidates.push(anchor);
	}
	return candidates;
}
const likedTokenRe = /(?:^|[_-])liked(?:$|[_-])/i;
const likedSvgHrefRe = /#?[^#]*liked\b/i;
const unlikedTokenRe = /unliked/i;
function hasLikedClassName(element) {
	if (!element) return false;
	if (element.matches(".woo-like-liked, .woo-like-an, .woo-font--liked, a[action-type=\"feed_list_like\"].cur")) return true;
	const raw = element.getAttribute("class") ?? "";
	for (const token of raw.split(/\s+/)) {
		if (!token || unlikedTokenRe.test(token)) continue;
		if (likedTokenRe.test(token)) return true;
	}
	return false;
}
function hasLikedSvgUse(button) {
	for (const use of button.querySelectorAll("use")) {
		const href = use.getAttribute("xlink:href") ?? use.getAttribute("href") ?? "";
		if (href && !unlikedTokenRe.test(href) && likedSvgHrefRe.test(href)) return true;
	}
	return false;
}
function isWeiboLikedColor(raw) {
	if (!raw) return false;
	const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(raw.trim());
	if (rgb) {
		const r = Number(rgb[1]);
		const g = Number(rgb[2]);
		const b = Number(rgb[3]);
		return r >= 200 && g <= 160 && b <= 120 && r - b >= 100;
	}
	const hex = /^#([0-9a-f]{6})$/i.exec(raw.trim());
	if (hex) {
		const r = parseInt(hex[1].slice(0, 2), 16);
		const g = parseInt(hex[1].slice(2, 4), 16);
		const b = parseInt(hex[1].slice(4, 6), 16);
		return r >= 200 && g <= 160 && b <= 120 && r - b >= 100;
	}
	return false;
}
function hasLikedColor(button) {
	const targets = [
		button,
		button.querySelector(".woo-like-iconWrap"),
		button.querySelector("svg"),
		...Array.from(button.querySelectorAll("svg path"))
	];
	for (const node of targets) {
		if (!node) continue;
		if (typeof getComputedStyle === "function") try {
			const computed = getComputedStyle(node);
			if (isWeiboLikedColor(computed?.color) || isWeiboLikedColor(computed?.fill)) return true;
		} catch {}
		const style = node.style;
		if (isWeiboLikedColor(style?.color) || isWeiboLikedColor(style?.fill) || isWeiboLikedColor(node.getAttribute("color")) || isWeiboLikedColor(node.getAttribute("fill"))) return true;
	}
	return false;
}
function hasLikedIndicator(button) {
	if (hasLikedClassName(button) || hasLikedClassName(button.parentElement)) return true;
	if (button.querySelector(".woo-like-liked, .woo-like-an, .woo-font--liked")) return true;
	for (const child of button.querySelectorAll("[class]")) if (hasLikedClassName(child)) return true;
	if (hasLikedSvgUse(button)) return true;
	if (hasLikedColor(button)) return true;
	return false;
}
function readWeiboLikeButtonState(button) {
	const pressed = button.getAttribute("aria-pressed");
	const pressedState = pressed === "true" ? true : pressed === "false" ? false : void 0;
	const parentTitle = (button.parentElement?.getAttribute("title") ?? "").trim();
	const title = (button.getAttribute("title") ?? "").trim() || parentTitle;
	const titleLiked = title === "取消赞" || title.toLowerCase() === "unlike" || parentTitle === "取消赞" || parentTitle.toLowerCase() === "unlike";
	const titleUnliked = title === "赞" || title.toLowerCase() === "like";
	if (titleLiked || hasLikedIndicator(button)) {
		if (pressedState === false) return void 0;
		return true;
	}
	if (pressedState !== void 0) return pressedState;
	if (titleUnliked || button.matches(".woo-like-main") || Boolean(button.querySelector(".woo-like-iconWrap"))) return false;
}
function resolveNativeLikeButton(target, statusKeys, expectedFavorited) {
	const expected = normalizeExpectedKeys(statusKeys);
	if (!expected.size) return null;
	let isRetweet = false;
	return resolveNativeFavoriteButton({
		target,
		expectedFavorited,
		findScope: (node) => {
			if (findCommentScope(node) || findAlbumScope(node)) return null;
			const retweet = findRetweetScope(node);
			if (retweet) {
				isRetweet = true;
				return retweet;
			}
			isRetweet = false;
			return findPostScope(node);
		},
		verifyScope: (scope, node) => {
			const scopeKeys = collectScopeStatusKeys(scope, !isRetweet);
			const targetKey = findStatusKey(node);
			if (targetKey) scopeKeys.add(targetKey);
			if (!scopeKeys.size) return false;
			for (const key of scopeKeys) if (expected.has(key)) return true;
			return false;
		},
		findButtons: (scope) => findWeiboLikeButtons(scope, !isRetweet),
		readState: readWeiboLikeButtonState
	});
}
async function clickNativeLikeButton(button, liked, signal, options) {
	const operation = liked ? "setLike" : "cancelLike";
	const page = options.page ?? (typeof unsafeWindow === "undefined" ? globalThis : unsafeWindow);
	const retweetScope = findRetweetScope(button);
	const postScope = retweetScope ? null : findPostScope(button);
	const scope = retweetScope ?? postScope;
	return clickNativeFavoriteButton({
		button,
		favorited: liked,
		signal,
		page,
		label: operation,
		ensureSession: () => {
			if (isMainWeiboOrigin(typeof location === "undefined" ? void 0 : location)) requireCsrfToken();
		},
		matchesUrl: (url) => isWeiboLikeMutationUrl(url, operation),
		matchesBody: ({ id, mid }) => String(mid ?? id) === options.statusId,
		confirmPayload: (payload) => {
			assertLikePayload(payload, operation);
		},
		readState: readWeiboLikeButtonState,
		resolveCurrentButton: () => {
			if (!scope?.isConnected) return void 0;
			const buttons = findWeiboLikeButtons(scope, !retweetScope);
			return buttons.length === 1 ? buttons[0] : void 0;
		},
		observeTarget: button.parentElement ?? button,
		observeOptions: {
			attributes: true,
			subtree: true,
			childList: true
		},
		timeoutMs: options.timeoutMs ?? defaultLikeTimeoutMs,
		settleDelayMs: options.settleDelayMs
	});
}
async function setStatusLike(statusId, liked, signal) {
	if (!/^\d+$/.test(statusId)) throw new Error("Weibo likes require a numeric status id.");
	const token = await ensureWeiboCsrfToken(signal, statusId);
	const operation = liked ? "setLike" : "cancelLike";
	assertLikePayload(await requestWeiboAjaxJson({
		method: "POST",
		path: `/ajax/statuses/${operation}`,
		signal,
		errorPrefix: operation,
		headers: {
			Accept: "application/json, text/plain, */*",
			"Content-Type": "application/x-www-form-urlencoded",
			"X-Requested-With": "XMLHttpRequest",
			"X-XSRF-TOKEN": token
		},
		body: new URLSearchParams({ id: statusId }).toString()
	}), operation);
}

// src/live-photo.ts
const canPlayFallbackMs = 800;
function renderLivePhoto(container, picture, signal, onReady, onError) {
	if (!picture.animatedUrl) return false;
	const video = document.createElement("video");
	video.muted = true;
	video.loop = true;
	video.playsInline = true;
	video.preload = "auto";
	video.draggable = false;
	let starting = false;
	let settled = false;
	let disposed = false;
	let fallbackTimer;
	const clearFallback = () => {
		if (fallbackTimer !== void 0) {
			window.clearTimeout(fallbackTimer);
			fallbackTimer = void 0;
		}
	};
	const fail = () => {
		if (settled || disposed || signal.aborted) return;
		settled = true;
		clearFallback();
		onError();
	};
	const play = () => {
		if (starting || settled || disposed || signal.aborted) return;
		const width = video.videoWidth;
		const height = video.videoHeight;
		if (!width || !height) return;
		starting = true;
		clearFallback();
		if (video.parentElement !== container) container.append(video);
		video.play().then(() => {
			if (settled || disposed || signal.aborted) return;
			settled = true;
			onReady(width, height);
		}).catch(fail);
	};
	const onCanPlay = () => {
		if (starting || settled || disposed || signal.aborted) return;
		if (video.readyState >= 4) {
			play();
			return;
		}
		if (fallbackTimer === void 0) fallbackTimer = window.setTimeout(play, canPlayFallbackMs);
	};
	video.addEventListener("canplaythrough", play);
	video.addEventListener("canplay", onCanPlay);
	video.addEventListener("error", fail);
	video.src = picture.animatedUrl;
	video.load();
	const dispose = () => {
		if (disposed) return;
		disposed = true;
		clearFallback();
		signal.removeEventListener("abort", dispose);
		video.removeEventListener("canplaythrough", play);
		video.removeEventListener("canplay", onCanPlay);
		video.removeEventListener("error", fail);
		video.pause();
		video.removeAttribute("src");
		video.load();
		video.remove();
	};
	signal.addEventListener("abort", dispose, { once: true });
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
function buildGallery(record, statusId, target, albumScope) {
	const hovered = readTargetUrl(target);
	const hoveredId = hovered ? pictureId(hovered) : void 0;
	if (!hovered || !hoveredId) return null;
	const album = Boolean(albumScope);
	const comment = album ? void 0 : findCommentScope(target);
	const indexed = comment ? [] : record?.pictures ?? [];
	let pictures = indexed.length ? indexed : collectPostImages(target, album).map(readDomPicture).filter((picture) => Boolean(picture));
	if (!pictures.some((picture) => matchesPicture(picture, hoveredId))) pictures = [{
		id: hoveredId,
		url: hovered
	}, ...pictures];
	if (pictures.some((picture) => picture.width === void 0 || picture.height === void 0)) {
		const scope = findGalleryScope(target, album);
		const sizes = /* @__PURE__ */ new Map();
		const candidates = album ? findAlbumImages(albumScope ?? document) : scope.querySelectorAll(pictureImageSelector);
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
	}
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
			target,
			statusId: statusId ?? record?.id,
			record,
			pictures,
			...comment ? { comment: true } : {}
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
			if (findAlbumScope(target)) {
				const key = findStatusKey(target);
				return key && index.get(key)?.video ? null : target;
			}
			if (findCommentScope(target)) return target;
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
			if (findCommentScope(target)) return buildGallery(void 0, void 0, target, null);
			const key = findStatusKey(target);
			const albumScope = findAlbumScope(target);
			const albumUid = albumScope ? findAlbumUid() : void 0;
			const byPictureRecord = index.byPicture(id);
			const albumPidKey = albumScope ? index.albumStatusByPicture(id, albumUid) : void 0;
			let statusKey = key ?? albumPidKey ?? byPictureRecord?.id;
			let usedPositional = false;
			if (!statusKey && albumScope) {
				const position = findAlbumImages(albumScope).findIndex((candidate) => candidate === target);
				statusKey = position >= 0 ? index.albumStatusAt(position, albumUid, id) : void 0;
				usedPositional = Boolean(statusKey);
			}
			let record = statusKey ? index.get(statusKey) : byPictureRecord;
			if (statusKey && (!record || !record.complete)) record = await index.resolve(statusKey, signal, true) ?? record;
			if (signal.aborted) return null;
			if (record?.video) return null;
			if (usedPositional && record && !record.pictures.some((picture) => matchesPicture(picture, id))) {
				record = void 0;
				statusKey = void 0;
			}
			return buildGallery(record, record?.id ?? statusKey, target, albumScope);
		},
		async loadMeta(_image, galleryId, signal, context) {
			if (context?.comment) return null;
			if (options.showFavoriteCount && !options.showFavoriteCount() && !options.autoFavoriteOnDownload?.()) return null;
			const statusId = context?.record?.id ?? context?.statusId ?? galleryId;
			const record = index.get(statusId) ?? context?.record;
			if (signal.aborted || !record || record.likeCount === void 0 || record.liked === void 0) return null;
			return { favorite: {
				count: record.likeCount,
				favorited: record.liked
			} };
		},
		async toggleFavorite({ gallery, context, favorite, signal }) {
			if (context?.comment) return null;
			const statusKey = context?.record?.id ?? context?.statusId ?? gallery.id;
			let record = (statusKey ? index.get(statusKey) : void 0) ?? context?.record;
			let mid = record?.mid ?? (record?.id && /^\d+$/.test(record.id) ? record.id : void 0) ?? (statusKey && /^\d+$/.test(statusKey) ? statusKey : void 0);
			if (!mid && statusKey) {
				record = await index.resolve(statusKey, signal, true) ?? record;
				mid = record?.mid ?? (record?.id && /^\d+$/.test(record.id) ? record.id : void 0);
			}
			if (!mid || signal.aborted) return null;
			const liked = !favorite.favorited;
			const nativeMatch = resolveNativeLikeButton(context?.target, [
				mid,
				record?.id,
				record?.mblogid,
				context?.statusId
			], favorite.favorited);
			if (nativeMatch?.status === "ready") await clickNativeLikeButton(nativeMatch.button, liked, signal, { statusId: mid });
			else await (options.setLike ?? setStatusLike)(mid, liked, signal);
			const count = Math.max(0, favorite.count + (liked ? 1 : -1));
			index.setLike(record?.id ?? mid, liked, count);
			return {
				...favorite,
				count,
				favorited: liked
			};
		},
		subscribeFavorite(context, signal, onChange) {
			if (context?.comment) return;
			if (options.showFavoriteCount && !options.showFavoriteCount() && !options.autoFavoriteOnDownload?.()) return;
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

// src/status-index.ts
async function requestWeiboStatus(id, signal) {
	return requestWeiboAjaxJson({
		path: `/ajax/statuses/show?id=${encodeURIComponent(id)}&locale=zh-CN&isGetLongText=true`,
		signal,
		headers: {
			Accept: "application/json, text/plain, */*",
			"X-Requested-With": "XMLHttpRequest"
		}
	});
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
	const albums = createLru(16);
	let activeAlbumUid;
	function addAlbumPage(url, payload) {
		const params = new URL(url).searchParams;
		const uid = params.get("uid") ?? "";
		const since = params.get("sinceid") ?? params.get("since_id") ?? (params.has("has_album") ? "0" : "");
		if (!since) return;
		const album = albums.get(uid) ?? {
			pages: /* @__PURE__ */ new Map(),
			entries: [],
			byPid: /* @__PURE__ */ new Map()
		};
		const entries = readAlbumEntries(payload);
		if (since === "0" && !album.pages.has("0")) album.pages = new Map([["0", entries], ...album.pages]);
		else album.pages.set(since, entries);
		album.entries = Array.from(album.pages.values()).flat();
		album.byPid = /* @__PURE__ */ new Map();
		for (const entry of album.entries) if (entry.pid) album.byPid.set(entry.pid, entry.mid);
		albums.set(uid, album);
		if (since === "0" || activeAlbumUid === void 0) activeAlbumUid = uid;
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
		const { aliases: recordAliases, ...rest } = record;
		const existing = records.get(rest.id);
		const picturesFromRecord = rest.complete || !existing?.pictures.length ? rest.pictures : existing.pictures;
		const merged = {
			...existing,
			...rest,
			mid: rest.mid ?? existing?.mid,
			mblogid: rest.mblogid ?? existing?.mblogid,
			uid: rest.uid ?? existing?.uid,
			link: rest.link ?? existing?.link,
			liked: rest.liked === void 0 ? existing?.liked : rest.liked,
			likeCount: rest.likeCount ?? existing?.likeCount,
			pictures: picturesFromRecord,
			complete: Boolean(rest.complete || existing?.complete),
			video: rest.complete ? rest.video : rest.video ?? existing?.video
		};
		records.set(merged.id, merged);
		for (const alias of [
			merged.id,
			merged.mid,
			merged.mblogid,
			...recordAliases ?? []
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
	function albumStatusAt(position, uid, picture) {
		const targetUid = uid ?? activeAlbumUid;
		const entry = (targetUid !== void 0 ? albums.get(targetUid) : void 0)?.entries[position];
		if (entry && picture && entry.pid && entry.pid !== picture) return;
		return entry?.mid;
	}
	function albumStatusByPicture(picture, uid) {
		if (!picture) return void 0;
		const targetUid = uid ?? activeAlbumUid;
		return (targetUid !== void 0 ? albums.get(targetUid) : void 0)?.byPid.get(picture);
	}
	function setLike(id, liked, likeCount) {
		const key = aliases.get(id) ?? id;
		const existing = records.get(key);
		const updated = existing ? {
			...existing,
			liked,
			likeCount
		} : {
			id: key,
			.../^\d+$/.test(key) ? { mid: key } : {},
			liked,
			likeCount,
			pictures: []
		};
		records.set(updated.id, updated);
		for (const alias of [
			updated.id,
			updated.mid,
			updated.mblogid
		]) if (alias) remember(aliases, alias, updated.id);
		for (const listener of listeners) try {
			listener(updated);
		} catch {}
		return updated;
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
		albumStatusByPicture,
		setLike,
		subscribe,
		resolve
	};
}
function isWeiboAjax(url) {
	try {
		const parsed = new URL(url);
		return /(?:^|\.)weibo\.com$/i.test(parsed.hostname) && parsed.pathname.includes("/ajax/") && !/\/ajax\/statuses\/(?:setLike|cancelLike)(?:\/|$)/i.test(parsed.pathname);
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
function readAlbumEntries(payload) {
	if (typeof payload !== "object" || payload === null) return [];
	const data = payload.data;
	if (typeof data !== "object" || data === null) return [];
	const list = data.list;
	if (!Array.isArray(list)) return [];
	return list.flatMap((item) => {
		if (typeof item !== "object" || item === null) return [];
		const record = item;
		const mid = record.mid;
		if (typeof mid !== "string") return [];
		const pid = typeof record.pid === "string" ? record.pid : typeof record.pic_id === "string" ? record.pic_id : void 0;
		return [pid ? {
			mid,
			pid
		} : { mid }];
	});
}
function captureStatuses(page, capacity) {
	const index = createStatusIndex({ capacity });
	interceptNetwork(page, isWeiboAjax, (payload, url) => index.add(payload, url));
	return index;
}

// src/index.ts
const statuses = captureStatuses(unsafeWindow);
const weiboLikeIcon = {
	inactive: `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10v11"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>`,
	active: `<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M2 12a2 2 0 0 1 2-2h2v12H4a2 2 0 0 1-2-2v-8Zm6-2.45a2 2 0 0 0 .55-.9L12 2a3.13 3.13 0 0 1 3 3.88L14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H8V9.55Z"/></svg>`
};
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
		options: languageOptions
	}, ...previewSettings]);
	const settings = createSettingsStore("weibopreviewer", schema);
	const i18n = createI18n(settings.value.language, messages);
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
	const preview = createPreviewEngine(host, createWeiboPreviewAdapter(statuses, {
		showFavoriteCount: () => settings.value.showFavoriteCount,
		autoFavoriteOnDownload: () => settings.value.autoFavoriteOnDownload
	}), i18n, {
		settings: () => settings.value,
		subscribeSettings: settings.subscribe,
		favoriteIcon: weiboLikeIcon,
		download(input, onProgress, _signal, context) {
			const picture = context?.pictures.find((candidate) => candidate.url === input.url);
			return downloads.start(picture?.thumbnailUrl ? {
				...input,
				thumbnail: picture.thumbnailUrl
			} : input, onProgress);
		}
	});
	const dock = mountNativeDock(dockHost);
	let feedSurface = null;
	const syncDock = () => {
		feedSurface = findFeedSurface();
		const supported = Boolean(feedSurface);
		dockHost.hidden = !supported;
		dockHost.style.display = supported ? "flex" : "none";
		if (!supported) preview.dismiss();
		dock.sync();
	};
	onUrlChange(() => {
		feedSurface = null;
		syncDock();
	}, unsafeWindow);
	let dockTimer;
	new MutationObserver(() => {
		if (feedSurface?.isConnected) return;
		window.clearTimeout(dockTimer);
		dockTimer = window.setTimeout(syncDock, 250);
	}).observe(document.body, {
		childList: true,
		subtree: true
	});
	syncDock();
});
