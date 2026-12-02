// ==UserScript==
// @name         XPreviewer
// @namespace    https://github.com/LolipopJ/XPreviewer
// @version      0.1.0
// @description  Hover to preview and download original photos on X.
// @description:zh-CN  悬浮预览并下载 X 推文原图。
// @author       LolipopJ
// @license      GPL-3.0-only
// @homepageURL  https://github.com/LolipopJ/PixivPreviewerL/tree/master/apps/x
// @supportURL   https://github.com/LolipopJ/PixivPreviewerL/issues
// @icon         https://abs.twimg.com/favicons/twitter.3.ico
// @compatible   chrome 107+
// @updateURL    https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/x/dist/x-previewer.user.js
// @downloadURL  https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/x/dist/x-previewer.user.js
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
function isRetryable(record) {
	return record.status !== "downloading" && record.status !== "completed";
}
function saveWithTampermonkey(blob, name, signal) {
	return new Promise((resolve, reject) => {
		const fail = () => reject(/* @__PURE__ */ new Error("Unable to save to the requested directory"));
		function settle(callback) {
			signal.removeEventListener("abort", abort);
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
		signal.addEventListener("abort", abort, { once: true });
	});
}
async function saveOriginal(blob, record, signal) {
	if (record.directory && typeof GM_download === "function") try {
		await saveWithTampermonkey(blob, record.directory + "/" + record.filename, signal);
		return;
	} catch {
		if (signal.aborted) return;
	}
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = record.filename;
	link.hidden = true;
	document.body.append(link);
	try {
		link.click();
	} finally {
		link.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1e3);
	}
}
function createDownloadManager(options) {
	const prefix = options.namespace + ".download.";
	const changed = options.namespace + ".downloads.changed";
	const timeout = options.stallTimeoutMs ?? 3e4;
	const historyLimit = options.historyLimit ?? 200;
	const active = /* @__PURE__ */ new Map();
	const listeners = /* @__PURE__ */ new Set();
	let expiry;
	const recordKey = (id) => prefix + id;
	const read = (id) => GM_getValue(recordKey(id));
	const withStatus = (record) => record.status === "downloading" && Date.now() >= record.expiresAt ? {
		...record,
		status: "interrupted"
	} : record;
	function records() {
		const keys = GM_listValues().filter((key) => key.startsWith(prefix));
		if (!keys.length) return [];
		return Object.values(GM_getValues(keys)).filter((record) => record !== void 0).map(withStatus).sort((a, b) => b.createdAt - a.createdAt);
	}
	function update() {
		clearTimeout(expiry);
		if (!listeners.size) return;
		const snapshot = records();
		const next = snapshot.reduce((min, record) => record.status === "downloading" ? Math.min(min, record.expiresAt) : min, 1e400);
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
	function transfer(record, progress) {
		return new Promise((resolve) => {
			let timer;
			let request;
			let persisted = Date.now();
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
							error
						};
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
					request?.abort();
					saveSignal.abort();
				}
			}
			function resetTimer() {
				clearTimeout(timer);
				timer = setTimeout(() => stop("failed", "timeout"), timeout);
			}
			active.set(record.id, stop);
			try {
				write(record);
				progress?.({ ...record });
				resetTimer();
				request = requestBlob(record.url, options.buildRequestOptions?.(record) ?? {}, (loaded, total) => {
					if (loaded <= record.loaded || !owns()) return;
					const now = Date.now();
					record.loaded = loaded;
					record.total = total;
					record.expiresAt = now + timeout + 5e3;
					resetTimer();
					if (now - persisted >= 250) {
						persisted = now;
						write(record);
					}
					progress?.({ ...record });
				});
				request.promise.then(async (blob) => {
					if (!owns()) return;
					if (!(blob instanceof Blob) || !blob.type.startsWith("image/")) {
						finish("failed", "request");
						return;
					}
					clearTimeout(timer);
					await saveOriginal(blob, record, saveSignal.signal);
					record.loaded = record.total = blob.size;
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
			GM_deleteValue(recordKey(record.id));
			return true;
		})))).includes(true)) {
			GM_setValue(changed, crypto.randomUUID());
			update();
		}
	}
	async function start(id, input, progress) {
		const result = await navigator.locks.request(recordKey(id), { ifAvailable: true }, (lock) => {
			if (!lock) return;
			const stored = read(id);
			const previous = stored && withStatus(stored);
			if (previous?.status === "downloading" || !input && (!previous || !isRetryable(previous))) return;
			const photo = input ?? previous;
			const now = Date.now();
			return transfer({
				...photo,
				id,
				status: "downloading",
				attempt: crypto.randomUUID(),
				createdAt: now,
				expiresAt: now + timeout + 5e3,
				loaded: 0,
				total: null,
				error: void 0
			}, progress);
		});
		if (result) {
			const matches = result === "completed" ? (record) => record.status === "completed" : isRetryable;
			await forget(records().filter(matches).slice(historyLimit));
		}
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
		retry: (id) => start(id),
		isLocal: (id) => active.has(id),
		cancel: (id) => active.get(id)?.("cancelled"),
		remove(group, id) {
			return forget(records().filter((record) => (!id || record.id === id) && (group === "completed" ? record.status === "completed" : isRetryable(record))));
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
function onDomReady(callback) {
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", callback, { once: true });
	else callback();
}
function addShadowStyle(root, css) {
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(css);
	root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
}

// ../../packages/core/src/host/index.ts
const hostStyle = `
  :host {
    all: initial !important;
    display: block !important;
    position: fixed !important;
    inset: 0 !important;
    z-index: 2147483647 !important;
    pointer-events: none !important;
    color-scheme: light dark !important;
    color: var(--ui-text) !important;
    font: 14px/1.4 system-ui, sans-serif !important;
    --ui-surface: #fff !important;
    --ui-text: #1b232c !important;
    --ui-muted: #4f5b69 !important;
    --ui-edge: #cbd5df !important;
    --ui-accent: #005e9b !important;
    --ui-danger: #b81436 !important;
    --ui-shadow: 0 12px 40px #0c182c30 !important;
  }
  @media (prefers-color-scheme: dark) {
    :host {
      --ui-surface: #19212b !important;
      --ui-text: #f0f4f9 !important;
      --ui-muted: #b8c4d0 !important;
      --ui-edge: #485666 !important;
      --ui-accent: #8aceff !important;
      --ui-danger: #ff7797 !important;
      --ui-shadow: 0 12px 40px #0008 !important;
    }
  }
  *, *::before, *::after { box-sizing: border-box; }
  [hidden] { display: none !important; }
  button, input, select { font: inherit; }
  button {
    color: inherit;
    background: var(--ui-surface);
    border: 1px solid var(--ui-edge);
    border-radius: 7px;
    padding: .35rem .65rem;
    cursor: pointer;
  }
  button:disabled { opacity: .55; cursor: default; }
  :focus-visible { outline: 2px solid var(--ui-accent); outline-offset: 2px; }
  .dock {
    position: absolute;
    right: 16px;
    bottom: 16px;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .dock-button {
    position: relative;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    box-shadow: var(--ui-shadow);
    pointer-events: auto;
    font-size: 20px;
  }
  .panel {
    position: absolute;
    right: 16px;
    bottom: 70px;
    width: min(380px, calc(100% - 32px));
    max-height: calc(100% - 86px);
    overflow: auto;
    padding: 16px;
    border: 1px solid var(--ui-edge);
    border-radius: 12px;
    background: var(--ui-surface);
    box-shadow: var(--ui-shadow);
    pointer-events: auto;
  }
  .panel h2 { font-size: 1.15rem; margin: 0; }
  .panel header, .panel footer { display: flex; justify-content: space-between; gap: 8px; align-items: center; flex-wrap: wrap; }
`;
function labelButton(button, label) {
	button.title = label;
	button.setAttribute("aria-label", label);
}
const hosts = /* @__PURE__ */ new WeakMap();
function createUiHost(doc = document) {
	const existing = hosts.get(doc);
	if (existing?.root.host.isConnected) return existing;
	const element = doc.createElement("div");
	const root = element.attachShadow({ mode: "open" });
	const dock = doc.createElement("div");
	dock.className = "dock";
	addShadowStyle(root, hostStyle);
	root.append(dock);
	doc.body.append(element);
	const host = {
		root,
		addDockButton(label, glyph) {
			const button = doc.createElement("button");
			button.type = "button";
			button.className = "dock-button";
			button.textContent = glyph;
			labelButton(button, label);
			dock.append(button);
			return button;
		}
	};
	hosts.set(doc, host);
	return host;
}

// ../../packages/core/src/downloads/panel.ts
const css$1 = `
  .download-badge {
    min-width: 16px;
    padding: 0 3px;
    position: absolute;
    top: -4px;
    right: -5px;
    border-radius: 10px;
    background: var(--ui-accent);
    color: var(--ui-surface);
    font-size: 11px;
  }
  .download-error-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    position: absolute;
    top: 1px;
    left: 1px;
    background: var(--ui-danger);
  }
  .download-summary { color: var(--ui-muted); }
  .download-records { list-style: none; padding: 0; margin: 12px 0; }
  .download-records li { padding: 8px 0; border-block-start: 1px solid var(--ui-edge); display: grid; gap: 4px; overflow-wrap: anywhere; }
  .download-records a { color: var(--ui-accent); }
  .download-records progress { width: 100%; accent-color: var(--ui-accent); }
  .download-actions { display: flex; gap: 4px; }
`;
function mountDownloadPanel(host, manager, i18n) {
	addShadowStyle(host.root, css$1);
	const doc = host.root.ownerDocument;
	const toggle = host.addDockButton(i18n.t("downloads"), "↓");
	const count = doc.createElement("span");
	count.className = "download-badge";
	count.setAttribute("aria-hidden", "true");
	const dot = doc.createElement("span");
	dot.className = "download-error-dot";
	dot.setAttribute("aria-hidden", "true");
	toggle.append(count, dot);
	const panel = doc.createElement("section");
	panel.className = "panel download-panel";
	panel.id = "previewer-downloads";
	panel.setAttribute("role", "dialog");
	panel.setAttribute("aria-labelledby", "previewer-downloads-title");
	toggle.setAttribute("aria-controls", panel.id);
	panel.hidden = true;
	panel.tabIndex = -1;
	const title = doc.createElement("h2");
	title.id = "previewer-downloads-title";
	const header = doc.createElement("header");
	const summary = doc.createElement("p");
	summary.className = "download-summary";
	const list = doc.createElement("ul");
	list.className = "download-records";
	const footer = doc.createElement("footer");
	let records = [];
	function button(label, run, actionId = label) {
		const action = doc.createElement("button");
		action.type = "button";
		action.textContent = i18n.t(label);
		action.dataset.action = actionId;
		action.addEventListener("click", run);
		return action;
	}
	function draw() {
		const running = records.filter((record) => record.status === "downloading");
		const retryable = records.filter(isRetryable);
		const completed = records.length - running.length - retryable.length;
		count.textContent = String(running.length);
		count.hidden = running.length === 0;
		dot.hidden = retryable.length === 0;
		labelButton(toggle, i18n.t("downloads") + (running.length ? " (" + running.length + ")" : ""));
		if (panel.hidden) return;
		const focused = host.root.activeElement?.dataset.action;
		title.textContent = i18n.t("downloads");
		summary.textContent = records.length ? [
			running.length + " " + i18n.t("downloading"),
			completed + " " + i18n.t("completed"),
			retryable.length + " " + i18n.t("retryable")
		].join(" · ") : i18n.t("noDownloads");
		header.replaceChildren(title, button("close", () => show(false)));
		list.replaceChildren(...records.map((record) => {
			const row = doc.createElement("li");
			const href = manager.resolveRecordLink?.(record);
			if (href) {
				const link = doc.createElement("a");
				link.href = href;
				link.target = "_blank";
				link.rel = "noopener noreferrer";
				link.textContent = record.filename;
				row.append(link);
			} else row.append(record.filename);
			const status = doc.createElement("span");
			status.textContent = i18n.t(record.error === "timeout" ? "timeout" : record.status);
			row.append(status);
			const actions = doc.createElement("div");
			actions.className = "download-actions";
			if (record.status === "downloading") {
				const bar = doc.createElement("progress");
				bar.setAttribute("aria-label", i18n.t("downloading"));
				if (record.total) {
					bar.max = record.total;
					bar.value = record.loaded;
					status.textContent += " " + Math.min(100, Math.floor(record.loaded / record.total * 100)) + "%";
				}
				row.append(bar);
				if (manager.isLocal(record.id)) actions.append(button("cancel", () => manager.cancel(record.id), "cancel" + record.id));
			} else {
				if (isRetryable(record)) actions.append(button("retry", () => {
					manager.retry(record.id);
				}, "retry" + record.id));
				actions.append(button("remove", () => {
					manager.remove(record.status === "completed" ? "completed" : "retryable", record.id);
				}, "remove" + record.id));
			}
			if (actions.childElementCount) row.append(actions);
			return row;
		}));
		const clear = button("clearCompleted", () => {
			manager.remove("completed");
		});
		clear.disabled = completed === 0;
		const retryAll = button("retryAll", () => {
			(async () => {
				for (const record of retryable) await manager.retry(record.id);
			})();
		});
		const dismiss = button("clearRetryable", () => {
			manager.remove("retryable");
		});
		retryAll.disabled = dismiss.disabled = retryable.length === 0;
		footer.replaceChildren(clear, retryAll, dismiss);
		if (focused) Array.from(panel.querySelectorAll("button")).find((action) => action.dataset.action === focused)?.focus();
	}
	function show(open, restore = true) {
		panel.hidden = !open;
		toggle.setAttribute("aria-expanded", String(open));
		if (open) {
			draw();
			panel.focus();
		} else if (restore) toggle.focus();
	}
	panel.append(header, summary, list, footer);
	host.root.append(panel);
	toggle.setAttribute("aria-expanded", "false");
	toggle.addEventListener("click", () => show(panel.hidden === true));
	doc.addEventListener("pointerdown", (event) => {
		if (!panel.hidden && !event.composedPath().includes(panel) && !event.composedPath().includes(toggle)) show(false, false);
	});
	panel.addEventListener("keydown", (event) => {
		if (event.key === "Escape") {
			event.stopPropagation();
			show(false);
		}
	});
	manager.subscribe((snapshot) => {
		records = snapshot;
		draw();
	});
	i18n.subscribe(draw);
}

// ../../packages/core/src/fav-filter/index.ts
function createFavoriteFilter(host, i18n, adapter, page = window) {
	const button = host.addDockButton(i18n.t("hideFavorited"), "♡");
	let previous;
	const refresh = () => {
		const url = page.location.href;
		if (url === previous) return;
		previous = url;
		button.hidden = !adapter.isSupportedPage(new URL(url));
	};
	for (const method of ["pushState", "replaceState"]) {
		const original = page.history[method];
		page.history[method] = function(...args) {
			original.apply(this, args);
			refresh();
		};
	}
	page.addEventListener("popstate", refresh);
	page.addEventListener("urlchange", refresh);
	button.addEventListener("click", () => {
		refresh();
		if (!button.hidden) adapter.hideFavoritedItems();
	});
	i18n.subscribe(() => labelButton(button, i18n.t("hideFavorited")));
	refresh();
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
		overlayDelay: "Loading overlay delay",
		downloadNoticeMs: "Download message duration",
		favorite: "Favorite",
		showFavoriteCount: "Show favorite count",
		hideFavorited: "Hide favorites",
		downloads: "Downloads",
		download: "Download original",
		previous: "Previous image",
		next: "Next image",
		close: "Close",
		save: "Save",
		restore: "Restore default",
		restoreAll: "Restore all defaults",
		undo: "Undo edit",
		invalid: "Enter a value within the permitted range.",
		saveFailed: "Settings could not be saved.",
		loading: "Loading…",
		downloaded: "Saved",
		downloading: "Downloading",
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
		noDownloads: "No downloads yet"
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
		overlayDelay: "加载遮罩延迟",
		downloadNoticeMs: "下载提示时长",
		favorite: "收藏",
		showFavoriteCount: "显示收藏数",
		hideFavorited: "过滤已收藏",
		downloads: "下载管理",
		download: "下载原图",
		previous: "上一张",
		next: "下一张",
		close: "关闭",
		save: "保存",
		restore: "恢复默认",
		restoreAll: "全部恢复默认",
		undo: "撤销修改",
		invalid: "请输入有效范围内的值。",
		saveFailed: "设置保存失败。",
		loading: "正在加载…",
		downloaded: "已保存",
		downloading: "下载中",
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
		noDownloads: "暂无下载。"
	}
};
function resolveLanguage(choice, page, supported = Object.keys(messages)) {
	const requested = (choice === "auto" ? page : choice).toLowerCase();
	const primary = requested.split("-")[0];
	return supported.find((language) => language.toLowerCase() === requested) ?? supported.find((language) => language.toLowerCase().split("-")[0] === primary) ?? "en";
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
	return {
		t(key) {
			return overrides[locale]?.[key] ?? messages[locale]?.[key] ?? overrides.en?.[key] ?? messages.en[key] ?? key;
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

// ../../packages/core/src/infra/lru.ts
function createLru(capacity) {
	const entries = /* @__PURE__ */ new Map();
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
			entries.delete(key);
			entries.set(key, value);
			if (entries.size > capacity) {
				const oldest = entries.keys().next();
				if (!oldest.done) entries.delete(oldest.value);
			}
		}
	};
}

// ../../packages/core/src/preview/styles.ts
const previewStyle = `
  .hover-preview {
    position: absolute;
    overflow: hidden;
    isolation: isolate;
    border-radius: 8px;
    box-shadow: var(--ui-shadow);
    background: var(--ui-surface);
    pointer-events: none;
  }
  .hover-preview.interactive { pointer-events: auto; }
  .preview-stage, .preview-custom { width: 100%; height: 100%; }
  .preview-stage > img { display: block; width: 100%; height: 100%; object-fit: contain; }
  .preview-loading {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    backdrop-filter: blur(10px);
    background: #161d2860;
    color: white;
    pointer-events: none;
  }
  .preview-top-left, .preview-top-right, .preview-meta {
    position: absolute;
    top: 6px;
    display: flex;
    gap: 4px;
    align-items: center;
  }
  .preview-top-left { left: 6px; max-width: 46%; }
  .preview-meta { position: static; flex-wrap: wrap; }
  .preview-top-right { right: 6px; max-width: 54%; }
  .preview-badge, .preview-top-right button {
    border: 0;
    border-radius: 6px;
    padding: 2px 5px;
    background: #111a27dd;
    color: #fff;
    white-space: nowrap;
  }
  .preview-badge[data-tone="accent"] { color: #a1d7ff; }
  .preview-badge[data-tone="danger"] { color: #ffa2be; }
  .preview-badge[data-tone="info"] { color: #abe8ce; }
  .preview-press-ring {
    position: absolute;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    -webkit-mask-image: radial-gradient(transparent 55%, #000 58%);
    mask-image: radial-gradient(transparent 55%, #000 58%);
  }
`;

// ../../packages/core/src/preview/index.ts
const previewSettings = [
	{
		key: "enablePreview",
		kind: "boolean",
		defaultValue: true,
		group: "preview"
	},
	{
		key: "hoverDelay",
		kind: "number",
		defaultValue: 250,
		min: 0,
		max: 5e3,
		unit: "ms",
		group: "preview"
	},
	{
		key: "holdDelay",
		kind: "number",
		defaultValue: 450,
		min: 100,
		max: 5e3,
		unit: "ms",
		group: "preview"
	},
	{
		key: "overlayDelay",
		kind: "number",
		defaultValue: 150,
		min: 0,
		max: 5e3,
		unit: "ms",
		group: "preview"
	},
	{
		key: "downloadNoticeMs",
		kind: "number",
		defaultValue: 1500,
		min: 0,
		max: 1e4,
		unit: "ms",
		group: "preview"
	},
	{
		key: "showFavoriteCount",
		kind: "boolean",
		defaultValue: true,
		group: "preview"
	}
];
function calculatePosition(x, y, width, height, vw, vh) {
	const margin = 8;
	const gap = 16;
	const directions = [
		[
			vw - x - gap - margin,
			vh - y - gap - margin,
			1,
			1
		],
		[
			x - gap - margin,
			vh - y - gap - margin,
			-1,
			1
		],
		[
			vw - x - gap - margin,
			y - gap - margin,
			1,
			-1
		],
		[
			x - gap - margin,
			y - gap - margin,
			-1,
			-1
		]
	];
	let bestScale = 0;
	let result = {
		left: margin,
		top: margin,
		width: 1,
		height: 1
	};
	for (const [availableW, availableH, directionX, directionY] of directions) {
		const scale = Math.min(1, availableW / width, availableH / height);
		if (scale <= bestScale) continue;
		bestScale = scale;
		const renderedW = Math.max(1, width * scale);
		const renderedH = Math.max(1, height * scale);
		result = {
			left: directionX > 0 ? x + gap : x - gap - renderedW,
			top: directionY > 0 ? y + gap : y - gap - renderedH,
			width: renderedW,
			height: renderedH
		};
	}
	return result;
}
function createPreviewEngine(host, adapter, i18n, options) {
	addShadowStyle(host.root, previewStyle);
	const doc = host.root.ownerDocument;
	const win = doc.defaultView;
	const decoded = createLru(12);
	const visitedPages = createLru(300);
	const panel = doc.createElement("section");
	panel.className = "hover-preview";
	panel.hidden = true;
	function layer(className) {
		const div = doc.createElement("div");
		div.className = className;
		return div;
	}
	function button(text) {
		const control = doc.createElement("button");
		control.type = "button";
		control.textContent = text;
		return control;
	}
	const stage = layer("preview-stage");
	const custom = layer("preview-custom");
	const loading = layer("preview-loading");
	loading.setAttribute("role", "status");
	loading.hidden = true;
	const left = layer("preview-top-left");
	const meta = layer("preview-meta");
	const tags = layer("preview-tags");
	tags.hidden = true;
	left.append(meta, tags);
	const right = layer("preview-top-right");
	const previous = button("‹");
	const counter = button("");
	const next = button("›");
	const download = button("↓");
	right.append(previous, counter, next, download);
	panel.append(stage, custom, loading, left, right);
	const press = layer("preview-press-ring");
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
	let holdAnimation;
	let noticeTimer;
	let pointerX = 0;
	let pointerY = 0;
	let originX = 0;
	let originY = 0;
	let width = 360;
	let height = 240;
	let modifier = false;
	let pinned = false;
	let suppressClick = false;
	let wheelAt = -1e400;
	let image;
	let downloadState;
	function position() {
		const bounds = calculatePosition(originX, originY, width, height, win.innerWidth, win.innerHeight);
		for (const [key, value] of Object.entries(bounds)) panel.style.setProperty(key, value + "px");
	}
	function resetHold() {
		win.clearTimeout(holdTimer);
		if (holdAnimation !== void 0) win.cancelAnimationFrame(holdAnimation);
		holdTimer = holdAnimation = void 0;
		press.hidden = true;
	}
	function resetNotice() {
		win.clearTimeout(noticeTimer);
		downloadState = void 0;
		download.textContent = "↓";
		download.disabled = !image;
	}
	function clearPage() {
		page?.abort();
		disposeMedia?.();
		disposeMedia = void 0;
		custom.replaceChildren();
		custom.hidden = true;
		stage.hidden = false;
		win.clearTimeout(overlayTimer);
		loading.hidden = true;
		image = void 0;
		resetNotice();
	}
	function dismiss() {
		win.clearTimeout(hoverTimer);
		resetHold();
		clearPage();
		hover?.abort();
		target = targetId = null;
		session = void 0;
		stage.replaceChildren();
		meta.replaceChildren();
		pinned = false;
		panel.hidden = true;
		updateInteractive();
	}
	function updateInteractive() {
		panel.classList.toggle("interactive", modifier || pinned);
	}
	function updateMeta() {
		const data = session?.meta;
		meta.replaceChildren();
		function add(text, tone, label) {
			const badge = doc.createElement("span");
			badge.className = "preview-badge";
			badge.textContent = text;
			if (tone) badge.dataset.tone = tone;
			if (label) badge.setAttribute("aria-label", label);
			meta.append(badge);
		}
		if (data?.favorite && options.settings().showFavoriteCount) {
			const { count, favorited } = data.favorite;
			add((favorited ? "♥ " : "♡ ") + count.toLocaleString(i18n.locale), favorited ? "danger" : void 0, i18n.t("favorite") + " " + count);
		}
		for (const badge of data?.badges ?? []) add(badge.text, badge.tone);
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
			if (loaded && !current.signal.aborted) decoded.set(key, loaded);
			return loaded;
		}).catch(() => void 0).finally(() => current.pending.delete(key));
		current.pending.set(key, request);
		return request;
	}
	function showPage() {
		if (!session) return;
		clearPage();
		const current = session;
		const { gallery, index } = current;
		const item = gallery.items[index];
		const signal = (page = new AbortController()).signal;
		const multiple = gallery.items.length > 1;
		previous.hidden = next.hidden = counter.hidden = !multiple;
		counter.textContent = index + 1 + "/" + gallery.items.length;
		download.hidden = !options.download;
		download.disabled = true;
		function ready(w, h) {
			if (signal.aborted) return;
			win.clearTimeout(overlayTimer);
			loading.hidden = true;
			width = Math.max(1, w);
			height = Math.max(1, h);
			position();
			download.disabled = false;
		}
		function failed() {
			if (signal.aborted) return;
			win.clearTimeout(overlayTimer);
			loading.textContent = i18n.t("failed");
			loading.hidden = false;
		}
		loading.textContent = i18n.t("loading");
		overlayTimer = win.setTimeout(() => {
			loading.hidden = false;
		}, options.settings().overlayDelay);
		const cleanup = adapter.renderCustomMedia?.({
			galleryId: gallery.id,
			container: custom,
			signal,
			onReady: ready,
			onError: failed
		});
		if (cleanup) {
			disposeMedia = cleanup;
			custom.hidden = false;
			stage.hidden = true;
			return;
		}
		load(item, current).then((loaded) => {
			if (signal.aborted) return;
			if (!loaded) {
				failed();
				return;
			}
			image = loaded;
			stage.replaceChildren(loaded);
			ready(loaded.naturalWidth, loaded.naturalHeight);
			if (multiple) {
				const before = (index + gallery.items.length - 1) % gallery.items.length;
				const after = (index + 1) % gallery.items.length;
				for (const adjacent of /* @__PURE__ */ new Set([before, after])) load(gallery.items[adjacent], current);
			}
		});
	}
	function turn(direction) {
		if (!session || session.gallery.items.length < 2) return;
		const length = session.gallery.items.length;
		session.index = (session.index + direction + length) % length;
		visitedPages.set(session.gallery.id, session.index);
		showPage();
	}
	async function open(candidate, current) {
		try {
			const gallery = await adapter.resolveGallery(candidate, current.signal);
			if (current.signal.aborted || !candidate.isConnected || !gallery?.items.length) return;
			const preferred = visitedPages.get(gallery.id) ?? gallery.initialIndex ?? 0;
			session = {
				gallery,
				index: Math.min(gallery.items.length - 1, Math.max(0, preferred)),
				signal: current.signal,
				pending: /* @__PURE__ */ new Map()
			};
			panel.hidden = false;
			width = 360;
			height = 240;
			position();
			showPage();
			Promise.resolve().then(() => adapter.loadMeta?.(candidate, gallery.id, current.signal)).then((data) => {
				if (!current.signal.aborted && session?.gallery === gallery) {
					session.meta = data;
					updateMeta();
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
		if (!modifier && !pinned && target && adapter.findTarget(doc.elementFromPoint(pointerX, pointerY)) !== target) dismiss();
	}
	function updateButton(record) {
		if (record.status !== "downloading") return;
		const total = record.total;
		downloadState = total ? Math.min(100, Math.floor(record.loaded / total * 100)) + "%" : "…";
		download.textContent = downloadState;
	}
	download.addEventListener("click", async () => {
		if (!page || !session || !options.download || download.disabled) return;
		const signal = page.signal;
		const item = session.gallery.items[session.index];
		const url = item.loadImage && image?.src || item.originalUrl;
		const file = {
			url,
			filename: item.filename ?? new URL(url).pathname.split("/").pop(),
			directory: item.directory,
			recordLink: item.recordLink
		};
		download.disabled = true;
		download.textContent = "…";
		let status;
		try {
			status = await options.download(file, (record) => {
				if (!signal.aborted) updateButton(record);
			});
		} catch {
			status = "failed";
		}
		if (signal.aborted) return;
		downloadState = status === "completed" ? "downloaded" : status ?? "downloading";
		download.textContent = i18n.t(downloadState);
		noticeTimer = win.setTimeout(() => {
			resetNotice();
			download.disabled = false;
		}, options.settings().downloadNoticeMs);
	});
	previous.addEventListener("click", () => turn(-1));
	next.addEventListener("click", () => turn(1));
	counter.addEventListener("click", () => turn(1));
	stage.addEventListener("click", (event) => {
		if (event.target === image) turn(1);
	});
	doc.addEventListener("pointermove", (event) => {
		if (event.pointerType !== "mouse" || !options.settings().enablePreview) return;
		pointerX = event.clientX;
		pointerY = event.clientY;
		setModifier(event.ctrlKey || event.metaKey);
		if (pinned || modifier && session) return;
		originX = pointerX;
		originY = pointerY;
		changeTarget(adapter.findTarget(event.target));
		if (session) position();
	}, true);
	doc.addEventListener("pointerout", (event) => {
		if (event.pointerType === "mouse" && !event.relatedTarget && !modifier && !pinned) dismiss();
	}, true);
	doc.addEventListener("pointerdown", (event) => {
		if (event.pointerType !== "mouse" || event.button !== 0) return;
		suppressClick = false;
		if (pinned && !event.composedPath().includes(panel)) {
			dismiss();
			return;
		}
		if (pinned || modifier || !session || !target || adapter.findTarget(event.target) !== target) return;
		const duration = options.settings().holdDelay;
		const started = win.performance.now();
		press.hidden = false;
		function draw(now) {
			const angle = Math.min(360, (now - started) / duration * 360);
			press.style.left = pointerX + "px";
			press.style.top = pointerY + "px";
			press.style.background = "conic-gradient(var(--ui-accent) " + angle + "deg, var(--ui-edge) 0)";
			holdAnimation = win.requestAnimationFrame(draw);
		}
		holdAnimation = win.requestAnimationFrame(draw);
		holdTimer = win.setTimeout(() => {
			resetHold();
			pinned = suppressClick = true;
			updateInteractive();
		}, duration);
	}, true);
	doc.addEventListener("pointerup", resetHold, true);
	doc.addEventListener("pointercancel", resetHold, true);
	doc.addEventListener("dragstart", (event) => {
		if (holdTimer !== void 0) event.preventDefault();
	}, true);
	doc.addEventListener("click", (event) => {
		if (!suppressClick || event.detail === 0) return;
		suppressClick = false;
		event.preventDefault();
		event.stopImmediatePropagation();
	}, true);
	doc.addEventListener("keydown", (event) => {
		if (event.key === "Control" || event.key === "Meta") setModifier(true);
		if (event.key === "Escape") {
			dismiss();
			return;
		}
		if (!session || event.altKey || event.defaultPrevented || session.gallery.items.length < 2) return;
		if (event.composedPath()[0] instanceof Element && event.composedPath()[0].closest(".panel, input, textarea, select, [contenteditable]")) return;
		if ([
			"ArrowLeft",
			"ArrowUp",
			"ArrowRight",
			"ArrowDown"
		].includes(event.key)) {
			event.preventDefault();
			turn(event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1);
		}
	});
	doc.addEventListener("keyup", (event) => {
		if (event.key === "Control" || event.key === "Meta") setModifier(event.ctrlKey || event.metaKey);
	});
	doc.addEventListener("wheel", (event) => {
		if (!session || session.gallery.items.length < 2 || !event.deltaY) return;
		if (!event.composedPath().includes(panel) && adapter.findTarget(event.target) !== target) return;
		event.preventDefault();
		if (event.timeStamp - wheelAt < 120) return;
		wheelAt = event.timeStamp;
		turn(Math.sign(event.deltaY));
	}, {
		capture: true,
		passive: false
	});
	win.addEventListener("resize", () => {
		if (session) position();
	});
	win.addEventListener("blur", () => setModifier(false));
	function translate() {
		labelButton(previous, i18n.t("previous"));
		labelButton(next, i18n.t("next"));
		labelButton(counter, i18n.t("next"));
		labelButton(download, i18n.t("download"));
		if (downloadState && !downloadState.endsWith("%") && downloadState !== "…") download.textContent = i18n.t(downloadState);
		updateMeta();
	}
	i18n.subscribe(translate);
	options.subscribeSettings(() => {
		if (!options.settings().enablePreview) dismiss();
		updateMeta();
	});
	translate();
}

// ../../packages/core/src/infra/logger.ts
function createLogger(name) {
	return (level, message, error) => {
		console[level]("[" + name + "] " + message, error ?? "");
	};
}

// ../../packages/core/src/settings/panel.ts
const css = `
  .settings-panel fieldset { padding: 0; border: 0; margin: 0; min-width: 0; }
  .settings-panel section { display: grid; gap: 6px; margin-block: 12px; }
  .settings-panel h3 { margin: 0; font-size: 1rem; }
  .settings-panel details { margin-block: 12px; }
  .settings-panel summary { cursor: pointer; }
  .setting-field { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 8px; align-items: center; }
  .setting-actions { grid-column: 1 / -1; display: flex; gap: 4px; flex-wrap: wrap; }
  .setting-actions button { font-size: .8rem; }
  .setting-field input[type="number"] { width: 6.5em; }
  .setting-field input[aria-invalid="true"] { outline: 1px solid var(--ui-danger); }
  .setting-error { grid-column: 1 / -1; color: var(--ui-danger); }
`;
function mountSettingsPanel(host, store, i18n) {
	addShadowStyle(host.root, css);
	const doc = host.root.ownerDocument;
	const form = doc.createElement("form");
	form.className = "panel settings-panel";
	form.hidden = true;
	form.noValidate = true;
	form.tabIndex = -1;
	form.setAttribute("role", "dialog");
	const title = doc.createElement("h2");
	title.id = "previewer-settings-title";
	form.setAttribute("aria-labelledby", title.id);
	const header = doc.createElement("header");
	const fields = doc.createElement("fieldset");
	const footer = doc.createElement("footer");
	const message = doc.createElement("p");
	message.className = "setting-error";
	message.setAttribute("role", "alert");
	const translations = [];
	const controls = /* @__PURE__ */ new Map();
	let session;
	let opener = null;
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
	function close() {
		form.hidden = true;
		session = void 0;
		opener?.focus();
		opener = null;
	}
	translate(title, "settings");
	header.append(title, button("close", close));
	const advanced = store.fields.some((field) => field.section === "advanced") ? doc.createElement("details") : void 0;
	if (advanced) {
		const summary = doc.createElement("summary");
		translate(summary, "advanced");
		advanced.append(summary);
	}
	const sections = /* @__PURE__ */ new Map();
	const updateFields = [];
	for (const field of store.fields) {
		const parent = field.section === "advanced" ? advanced : fields;
		const group = field.group ?? "general";
		const sectionKey = (field.section ?? "common") + ":" + group;
		let section = sections.get(sectionKey);
		if (!section) {
			section = doc.createElement("section");
			const heading = doc.createElement("h3");
			translate(heading, group);
			section.append(heading);
			parent.append(section);
			sections.set(sectionKey, section);
		}
		const row = doc.createElement("div");
		row.className = "setting-field";
		const label = doc.createElement("label");
		translate(label, field.label ?? field.key);
		const input = doc.createElement(field.kind === "select" ? "select" : "input");
		input.id = "previewer-setting-" + field.key;
		label.htmlFor = input.id;
		if (field.kind === "select" && input instanceof HTMLSelectElement) for (const choice of field.options) {
			const option = doc.createElement("option");
			option.value = choice.value;
			translate(option, choice.label);
			input.append(option);
		}
		else if (input instanceof HTMLInputElement) {
			input.type = field.kind === "boolean" ? "checkbox" : "number";
			if (field.kind === "number") {
				input.step = "any";
				if (field.min !== void 0) input.min = String(field.min);
				if (field.max !== void 0) input.max = String(field.max);
			}
		}
		const control = doc.createElement("div");
		control.append(input);
		if (field.kind === "number" && field.unit) control.append(" " + field.unit);
		const error = doc.createElement("span");
		error.id = input.id + "-error";
		error.className = "setting-error";
		error.hidden = true;
		input.setAttribute("aria-describedby", error.id);
		const actions = doc.createElement("div");
		actions.className = "setting-actions";
		function clearError() {
			error.hidden = true;
			input.removeAttribute("aria-invalid");
		}
		function syncInput() {
			if (!session) return;
			const value = session.get(field.key);
			if (input instanceof HTMLInputElement && input.type === "checkbox") input.checked = value === true;
			else input.value = String(value ?? "");
			undo.disabled = !session.dirty(field.key);
		}
		const restore = button("restore", () => {
			session?.restore(field.key);
			clearError();
			syncInput();
		});
		const undo = button("undo", () => {
			session?.undo(field.key);
			clearError();
			syncInput();
		});
		actions.append(restore, undo);
		input.addEventListener("input", () => {
			const value = input instanceof HTMLInputElement && input.type === "checkbox" ? input.checked : input.value;
			session?.set(field.key, value);
			undo.disabled = !session?.dirty(field.key);
			clearError();
		});
		row.append(label, control, error, actions);
		section.append(row);
		controls.set(field.key, {
			input,
			error
		});
		updateFields.push(syncInput);
	}
	if (advanced) fields.append(advanced);
	const clearErrors = () => {
		message.textContent = "";
		for (const { input, error } of controls.values()) {
			input.removeAttribute("aria-invalid");
			error.hidden = true;
		}
	};
	const reset = button("restoreAll", () => {
		session?.restoreAll();
		clearErrors();
		updateFields.forEach((update) => update());
	});
	const save = button("save");
	footer.append(reset, save);
	form.append(header, fields, message, footer);
	host.root.append(form);
	form.addEventListener("keydown", (event) => {
		if (event.key !== "Escape") return;
		event.stopPropagation();
		close();
	});
	const log = createLogger("Previewer settings");
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const draft = session;
		if (!draft || save.disabled) return;
		clearErrors();
		fields.disabled = true;
		reset.disabled = save.disabled = true;
		try {
			const result = await draft.save();
			if (session !== draft) return;
			if (result.ok) {
				close();
				return;
			}
			let firstError;
			for (const [key, label] of Object.entries(result.errors)) {
				const control = controls.get(key);
				if (!control) continue;
				control.error.textContent = i18n.t(label);
				control.error.hidden = false;
				control.input.setAttribute("aria-invalid", "true");
				firstError ??= control.input;
			}
			const errorSection = firstError?.closest("details");
			if (errorSection) errorSection.open = true;
			fields.disabled = false;
			firstError?.focus();
		} catch (error) {
			if (session === draft) message.textContent = i18n.t("saveFailed");
			log("warn", i18n.t("saveFailed"), error);
		} finally {
			fields.disabled = reset.disabled = save.disabled = false;
		}
	});
	function translateAll() {
		translations.forEach((update) => update());
	}
	translateAll();
	i18n.subscribe(translateAll);
	store.subscribe(() => updateFields.forEach((update) => update()));
	return () => {
		if (!session) {
			const focused = doc.activeElement;
			opener = focused instanceof HTMLElement && focused !== host.root.host ? focused : null;
			session = store.draft();
			if (advanced) advanced.open = false;
			clearErrors();
			updateFields.forEach((update) => update());
			form.hidden = false;
		}
		form.focus();
	};
}

// ../../packages/core/src/settings/store.ts
function parsed(field, value) {
	if (field.kind === "boolean") return typeof value === "boolean" ? value : void 0;
	if (field.kind === "select") return field.options.find((option) => option.value === value)?.value;
	const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
	if (typeof number === "number" && Number.isFinite(number) && (field.min === void 0 || number >= field.min) && (field.max === void 0 || number <= field.max)) return number;
}
function composeSettingsSchema(fields, crossValidate) {
	const entries = fields.map((field) => [field.key, field.defaultValue]);
	const keys = new Set(entries.map(([key]) => key));
	if (keys.size !== fields.length || keys.has("version")) throw new Error("Settings require unique field keys separate from version metadata.");
	return {
		fields,
		defaults: Object.freeze(Object.fromEntries(entries)),
		read(values) {
			return Object.freeze(Object.fromEntries(fields.map((field) => [field.key, parsed(field, values[field.key]) ?? field.defaultValue])));
		},
		validate(input) {
			const numbersAndChoices = {};
			let errors = {};
			for (const field of fields) {
				const value = parsed(field, input[field.key]);
				if (value === void 0) errors[field.key] = "invalid";
				else numbersAndChoices[field.key] = value;
			}
			const values = numbersAndChoices;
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
	function refresh() {
		const next = read();
		if (schema.fields.every(({ key }) => Object.is(at(current, key), at(next, key)))) return;
		current = next;
		for (const listener of listeners) listener();
	}
	GM_addValueChangeListener(changed, (_key, _old, _new, remote) => {
		if (remote) refresh();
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
				if (Object.is(parsed(field, value), at(current, key))) edits.delete(key);
				else edits.set(key, value);
			},
			dirty: (key) => edits.has(key),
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
						GM_setValues(Object.fromEntries(Array.from(patch.keys(), (key) => [prefix + key, at(result.values, key)])));
						GM_setValue(changed, crypto.randomUUID());
					}
					for (const [key, value] of patch) if (Object.is(edits.get(key), value)) edits.delete(key);
					refresh();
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

// src/photos.ts
const photoLinkSelector = "a[href*=\"/status/\"][href*=\"/photo/\"]";
const photoPath = /^\/(?:\w+|i\/web)\/status\/(\d+)\/photo\/([1-9]\d*)\/?$/;
const mediaPrefix = "https://pbs.twimg.com/media/";
const mediaPath = /^\/media\/([\w-]+)(?:\.([a-z]+))?(?::[\w-]+)?$/i;
function photoLink(anchor) {
	if (anchor.origin !== location.origin) return;
	const match = photoPath.exec(anchor.pathname);
	if (match) return {
		status: match[1],
		page: Number(match[2])
	};
}
function findPhotoAnchor(target) {
	if (!(target instanceof Element)) return;
	const anchor = target.closest(photoLinkSelector);
	if (anchor && photoLink(anchor)) return anchor;
}
function readPhoto(source, alt) {
	if (!source?.startsWith(mediaPrefix)) return;
	const url = new URL(source);
	const media = mediaPath.exec(url.pathname);
	if (media) return {
		asset: media[1],
		format: url.searchParams.get("format") ?? media[2],
		alt
	};
}
function readThumbnail(anchor) {
	for (const image of anchor.querySelectorAll("img")) {
		const photo = readPhoto(image.src, image.alt) ?? readPhoto(image.currentSrc, image.alt);
		if (photo) return photo;
	}
}
function readPostTweet(anchor, status) {
	const key = Object.keys(anchor).find((name) => name.startsWith("__reactFiber$"));
	const fibers = anchor;
	for (let fiber = key ? fibers[key] : void 0; fiber; fiber = fiber.return) {
		const props = fiber.memoizedProps;
		const store = props?.store ?? props?.value?.store;
		if (typeof store?.getState !== "function") continue;
		const tweet = store.getState().entities?.tweets?.entities?.[status];
		if (tweet) return tweet;
	}
}
function readPostPhotos(anchor, status) {
	return (readPostTweet(anchor, status)?.extended_entities?.media ?? []).flatMap((item) => {
		const photo = item.type === "photo" && readPhoto(item.media_url_https, item.ext_alt_text ?? "");
		return photo ? [photo] : [];
	});
}
function readGallery(anchor, indexed) {
	const target = photoLink(anchor);
	const first = readThumbnail(anchor);
	if (!target || !first) return;
	const links = (anchor.closest("article") ?? document).querySelectorAll(`a[href*="/status/${target.status}/photo/"]`);
	const byPage = /* @__PURE__ */ new Map([[target.page, first]]);
	for (const link of links) {
		const candidate = photoLink(link);
		if (candidate?.status !== target.status || byPage.has(candidate.page)) continue;
		const photo = readThumbnail(link);
		if (photo) byPage.set(candidate.page, photo);
	}
	const rendered = new Set(byPage.values());
	const postPhotos = indexed && indexed.length >= rendered.size && indexed.some((photo) => photo.asset === first.asset) ? indexed : readPostPhotos(anchor, target.status);
	const start = postPhotos.findIndex((photo) => photo.asset === first.asset);
	if (start !== -1 && postPhotos.length >= rendered.size) {
		const byAsset = new Map(Array.from(rendered, (photo) => [photo.asset, photo]));
		return {
			photos: postPhotos.map((photo) => byAsset.get(photo.asset) ?? photo),
			start,
			rendered
		};
	}
	const photos = Array.from(byPage).sort(([a], [b]) => a - b).map(([, photo]) => photo);
	return {
		photos,
		start: photos.indexOf(first),
		rendered
	};
}
function originalSources(photo) {
	const formats = [
		photo.format?.toLowerCase().replace(/^jpeg$/, "jpg") ?? "",
		"jpg",
		"png"
	].filter((format) => /^(jpg|png|gif|webp)$/.test(format));
	return Array.from(new Set(formats), (format) => {
		const filename = `${photo.asset}.${format}`;
		return {
			url: `${mediaPrefix}${filename}?name=orig`,
			filename
		};
	});
}
async function loadOriginalPhoto(photo, signal) {
	const image = new Image();
	image.alt = photo.alt;
	image.draggable = false;
	const abort = () => image.removeAttribute("src");
	signal.addEventListener("abort", abort, { once: true });
	try {
		for (const original of originalSources(photo)) {
			if (signal.aborted) return;
			image.src = original.url;
			try {
				await image.decode();
				return image;
			} catch {
				continue;
			}
		}
	} finally {
		signal.removeEventListener("abort", abort);
	}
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

// src/tweets.ts
const watchedOperations = /* @__PURE__ */ new Set([
	"Bookmarks",
	"HomeLatestTimeline",
	"HomeTimeline",
	"Likes",
	"SearchTimeline",
	"TweetDetail",
	"TweetResultByRestId",
	"TweetResultsByRestIds",
	"UserLikes",
	"UserMedia",
	"UserTweets",
	"UserTweetsAndReplies"
]);
const xHosts = /* @__PURE__ */ new Set([
	"x.com",
	"twitter.com",
	"mobile.twitter.com"
]);
function isGraphqlTimeline(input) {
	const url = new URL(input);
	const operation = /^\/i\/api\/graphql\/[^/]+\/([\w]+)\/?$/.exec(url.pathname)?.[1];
	return xHosts.has(url.hostname) && !!operation && watchedOperations.has(operation);
}
function object(value) {
	if (typeof value === "object" && value !== null && !Array.isArray(value)) return value;
}
function parse(node) {
	const legacy = object(node.legacy);
	const id = node.rest_id;
	if (typeof id !== "string" || !/^\d+$/.test(id) || !legacy) return;
	const favoriteCount = legacy.favorite_count;
	const favorited = legacy.favorited;
	const media = object(legacy.extended_entities)?.media;
	if (node.__typename !== "Tweet" && typeof favoriteCount !== "number" && typeof favorited !== "boolean" && !Array.isArray(media) && typeof legacy.full_text !== "string") return;
	const tweet = { id };
	if (typeof favoriteCount === "number") tweet.favoriteCount = favoriteCount;
	if (typeof favorited === "boolean") tweet.favorited = favorited;
	if (Array.isArray(media)) tweet.photos = media.flatMap((entity) => {
		const item = object(entity);
		if (item?.type !== "photo" || typeof item.media_url_https !== "string") return [];
		const photo = readPhoto(item.media_url_https, typeof item.ext_alt_text === "string" ? item.ext_alt_text : "");
		return photo ? [photo] : [];
	});
	const tags = object(legacy.entities)?.hashtags;
	if (Array.isArray(tags)) tweet.hashtags = tags.flatMap((entry) => {
		const text = object(entry)?.text;
		return typeof text === "string" ? [text] : [];
	});
	return tweet;
}
function createTweetIndex(capacity = 1e3) {
	const index = createLru(capacity);
	return {
		get: index.get,
		add(payload) {
			const pending = [payload];
			while (pending.length) {
				const value = pending.pop();
				if (Array.isArray(value)) {
					for (const child of value) pending.push(child);
					continue;
				}
				const node = object(value);
				if (!node) continue;
				const tweet = parse(node);
				if (tweet) index.set(tweet.id, {
					...index.get(tweet.id),
					...tweet
				});
				for (const child of Object.values(node)) if (child && typeof child === "object") pending.push(child);
			}
		}
	};
}
function captureTweets(page) {
	const index = createTweetIndex();
	interceptNetwork(page, isGraphqlTimeline, index.add);
	return index;
}

// src/index.ts
const isDirectMedia = location.hostname === "pbs.twimg.com";
const tweets = isDirectMedia ? void 0 : captureTweets(unsafeWindow);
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
function item(photo, status) {
	return {
		originalUrl: originalSources(photo)[0].url,
		recordLink: status ? location.origin + "/i/web/status/" + status : void 0,
		loadImage: (signal) => loadOriginalPhoto(photo, signal)
	};
}
function metadata(target, id) {
	const captured = tweets?.get(id);
	const fallback = captured?.favorited === void 0 || captured.favoriteCount === void 0 ? readPostTweet(target, id) : void 0;
	return {
		count: captured?.favoriteCount ?? fallback?.favorite_count,
		favorited: captured?.favorited ?? fallback?.favorited
	};
}
const preview = {
	findTarget(eventTarget) {
		if (isDirectMedia) return eventTarget instanceof HTMLImageElement ? eventTarget : null;
		return findPhotoAnchor(eventTarget) ?? null;
	},
	getTargetId(target) {
		return target instanceof HTMLAnchorElement ? target.pathname : target.currentSrc || target.src;
	},
	resolveGallery(target) {
		if (target instanceof HTMLImageElement) {
			const photo = readPhoto(target.currentSrc || target.src, target.alt);
			return photo ? {
				id: photo.asset,
				items: [item(photo)]
			} : null;
		}
		const link = photoLink(target);
		if (!link) return null;
		const gallery = readGallery(target, tweets?.get(link.status)?.photos);
		return gallery ? {
			id: link.status,
			items: gallery.photos.map((photo) => item(photo, link.status)),
			initialIndex: gallery.start
		} : null;
	},
	async loadMeta(target, id) {
		if (!(target instanceof HTMLAnchorElement)) return null;
		const { count, favorited } = metadata(target, id);
		return count !== void 0 && favorited !== void 0 ? { favorite: {
			count,
			favorited
		} } : null;
	}
};
function hideLikedTiles() {
	for (const anchor of document.querySelectorAll("a[href*=\"/status/\"][href*=\"/photo/\"]")) {
		const post = photoLink(anchor);
		if (!post) continue;
		if ((tweets?.get(post.status)?.favorited ?? readPostTweet(anchor, post.status)?.favorited) !== true) continue;
		const tile = anchor.closest("article") ?? anchor;
		tile.hidden = true;
		tile.style.setProperty("display", "none", "important");
		tile.dataset.previewerHidden = post.status;
	}
}
onDomReady(() => {
	const settings = createSettingsStore("xpreviewer", schema);
	const i18n = createI18n(settings.value.language, {
		en: {
			favorite: "Like",
			hideFavorited: "Hide liked posts",
			showFavoriteCount: "Show like count"
		},
		"zh-CN": {
			favorite: "爱心",
			hideFavorited: "过滤已爱心",
			showFavoriteCount: "显示爱心数"
		}
	});
	settings.subscribe(() => i18n.setLanguage(settings.value.language));
	new MutationObserver(i18n.refresh).observe(document.documentElement, {
		attributes: true,
		attributeFilter: ["lang"]
	});
	const host = createUiHost();
	const openSettings = mountSettingsPanel(host, settings, i18n);
	const menu = GM_registerMenuCommand(i18n.t("settings"), openSettings);
	i18n.subscribe(() => {
		GM_registerMenuCommand(i18n.t("settings"), openSettings, { id: menu });
	});
	const downloads = isDirectMedia ? void 0 : createDownloadManager({
		namespace: "xpreviewer",
		buildRequestOptions: () => ({ anonymous: true }),
		resolveRecordLink: (record) => record.recordLink
	});
	if (downloads) {
		mountDownloadPanel(host, downloads, i18n);
		createFavoriteFilter(host, i18n, {
			isSupportedPage: (url) => /^\/[a-z\d_]+\/media\/?$/i.test(url.pathname),
			hideFavoritedItems: hideLikedTiles
		}, unsafeWindow);
	}
	createPreviewEngine(host, preview, i18n, {
		settings: () => settings.value,
		subscribeSettings: settings.subscribe,
		download: downloads?.start
	});
});
