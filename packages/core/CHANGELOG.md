# Changelog

[简体中文](CHANGELOG.zh.md)

This file records notable changes to `@previewer/core`, the shared foundation used by all Previewer userscripts. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and workspace releases use calendar versions.

## [Unreleased]

### Added

- Hide preview header, top progress bar, and non-interactive long-image bottom fade while holding `Alt` (`Option` on macOS) in `createPreviewEngine`, suppressing browser/page default `Alt` behaviors while the preview is open and keeping all preview shortcuts (including `D` / `Option+D` download) active.
- Support optional per-page `badges` on `PreviewGalleryItem` in `createPreviewEngine`, advance pageable custom media on click when `customMediaPaging` is enabled, drive main preview download button progress from `record.progress` for generated downloads, and detect `<video>` dimensions in `readTargetImageSize`.
- Add `renderLoopingVideo` to `@previewer/core/preview` so platforms share off-DOM looping video buffering, cleanup, and post-playback error fallback.
- Use the internal `isMediaBlob` helper in `createDownloadManager` to accept `video/*` downloads while still rejecting empty and non-media responses, and add an optional `onRecord` callback to `startGenerated`.

### Fixed

- Show a retry button when playback and poster loading both fail after a page turn so the previous image cannot be mistaken for the current poster.
- Allow individual and bulk retries to rebuild files with registered generators. Include interrupted downloads in bulk retries.

## [2026.1231.0] - 2026-12-31

### Added

- Add inertia-filtered edge page turning for vertical long images in `createPreviewEngine`: reaching the top or bottom absorbs trailing scroll inertia (detecting gesture gaps or re-acceleration after decay) and flips immediately on the next scroll gesture, with post-turn inertia filtering across page turns.
- Remember the last viewed vertical scroll position per gallery image in `createPreviewEngine` across page turns, fullscreen toggles, and reopened previews.

## [2026.1214.0] - 2026-12-14

### Added

- Add `raceWithSignal` to `@previewer/core/infra/async` so callers can react to an `AbortSignal` without aborting a shared promise.
- Add shared `throttle` and `rafThrottle` utilities (plus optional `maxWait` support in `debounce`) in `@previewer/core/infra/debounce`, and apply rAF coalescing to preview resize positioning, download panel resize/progress redraws, and color-tier picker drag updates.
- Show a localized **Long image** badge (`longImage`, e.g. `长图`) in the top-left badge area of `createPreviewEngine` when previewing a vertical long image across all 8 languages.
- Add configurable sensitive content subdirectory routing (`createSensitiveDownloadSettings`, `resolveSensitiveDownloadDirectory`, `normalizeDownloadDirectory`, `isBrowserApiDownloadMode`) with default-off toggle, Browser API download mode enable guard, and customizable `sensitive` / `extreme` relative subdirectories.

### Fixed

- Coalesce burst download store refreshes and history trims so batch retries perform constant full-storage reads instead of scanning all records per task.
- Show favorite counts that arrive after a preview opens without metadata.
- Finish checking whether to favorite a download after the preview closes, and prevent duplicate requests for the same gallery.
- Follow a replacement element with the same ID during the hover delay and while resolving a gallery.
- Reject empty image responses and try the next source when available.
- Keep the last successful URL first on retry and try each remaining URL once, including the original source.
- Reset the stall timer for generated downloads when received bytes increase, independently of percentage updates.
- Match native favorite responses to the target in the original fetch or XMLHttpRequest, even when responses arrive out of order.
- Reduce hover-path overhead in `createPreviewEngine` by caching repeated `pointermove` target lookups, preserving active preview sessions across same-ID media node replacements, and isolating preview panel layout/animation paints.
- Allow `interceptNetwork` to parse JSON payloads on explicitly matched URLs even when the server sends a non-JSON `Content-Type` header (such as `text/html` on legacy endpoints).

## [2026.1211.0] - 2026-12-11

### Added

- Optimize vertical long-image previews in `createPreviewEngine` with a unified fixed-width scrollable container across hover, pinned, and fullscreen modes (detecting images with `height / width >= longImageAspectRatio` and `height > availableHeight`; showing a clear top-aligned viewport with a bottom fade on hover, vertical scrolling via wheel and `ArrowUp`/`ArrowDown` without auto-paging at bounds when pinned or fullscreen, and responsive fullscreen width capped at `min(naturalWidth, 0.4 * vw)` at `>= 1024px`, `0.6 * vw` at `>= 768px`, `0.8 * vw` at `>= 640px`, and `vw` below `640px`), plus the `longImageAspectRatio` advanced setting (default `3.0`, minimum `2.5`) localized across all 8 languages.
- Add favorite/like state transition animations in `createPreviewEngine` (tactile press feedback, pulsing in-flight pending indicator, springy heart pop with a glossy sheen sweep on like, and gentle settle on unlike, respecting `prefers-reduced-motion`).

### Fixed

- Normalize non-positive `total` values reported by `GM_xmlhttpRequest` (such as `-1` when `Content-Length` is unavailable) to `null` across `requestBlob`, `createDownloadManager`, `mountDownloadPanel`, and `createPreviewEngine`, showing only the downloaded byte count with a sliding indeterminate progress bar instead of `-N%` and `-1 B`.
- Replace the default Unicode heart text fallback (`❤` / `❤️`) in `createPreviewEngine` with solid SVG heart icons (`favoriteInactiveIcon` and `favoriteActiveIcon` with a white outline and gloss highlights) so host page font/emoji fallback (such as on X) no longer renders unliked posts as liked.

## [2026.1209.0] - 2026-12-09

### Added

- Support keyboard shortcut to download the current image in `createPreviewEngine` (`Ctrl`/`Meta`+`D`, or `D` in one-handed pinned mode, preventing the browser bookmark shortcut and triggering `autoFavoriteOnDownload` when enabled), with localized shortcut hints on the download button tooltip.
- Add fullscreen preview mode in `createPreviewEngine`: click the top-right header fullscreen button (`fullscreenIcon`, positioned to the left of the page counter) or press `Shift` while holding `Ctrl`/`Meta` or in one-handed pinned mode to toggle a full-viewport, opaque black (`#000`) aspect-ratio-preserving view that auto-locks on entry; press `Shift` or click the top-right exit-fullscreen button (`exitFullscreenIcon`) to return to the normal preview, or press `Esc` / click the black backdrop to dismiss the preview.
- Add the `autoFavoriteOnDownload` preview setting (default `false`) in `createPreviewSettings` and auto-favorite handling in `createPreviewEngine` so downloading original images or custom media actions automatically favorites/likes un-favorited items (awaiting pending `loadMeta` and running with an independent `AbortController`), with localized labels across all 8 languages.
- Support custom `favoriteIcon` SVG icons (`active` / `inactive`) in `createPreviewEngine` so platform adapters can replace the default heart glyph.
- Move the favorite count badge background color logic (`getFavoriteBadgeColor`, `DEFAULT_FAVORITE_COLOR_CONFIG`) into `@previewer/core/preview`, add a `color-tiers` setting control (`favoriteColorTiers`) with default 4 tiers plus an editable overflow color (supporting adding/removing tiers, custom hex colors, and ascending threshold validation), and automatically color preview favorite badges when no custom background is provided.

### Changed

- Split `@previewer/core/settings` panel styles (`settings/styles.ts`) and field control renderers (`settings/controls.ts`) out of `settings/panel.ts`, keeping `mountSettingsPanel` and public exports unchanged.
- Split `@previewer/core/downloads` storage and cross-tab Web Locks coordination into `downloads/store.ts`, keeping `createDownloadManager` and public exports unchanged.

### Fixed

- Fix `calculatePosition` leaving a small top gap (2–5 px) before high-resolution preview images finish loading due to `.toFixed(3)` scale rounding.

## [2026.1207.0] - 2026-12-07

### Added

- Add `@previewer/core/infra/native-favorite` to resolve a unique, enabled native favorite/like button with state-conflict checks and confirm proxy clicks via intercepted network responses and DOM rollback observation.

## [2026.1206.0] - 2026-12-06

### Changed

- Use `currentColor` for the shared download and page SVG icons so platform adapters can style dock buttons to match native site controls.

### Fixed

- Mark a download left running by a reloaded or closed tab as interrupted immediately using Web Locks, so the download list offers retry without waiting for a grace period.
- Scope download records, change notifications, and locks to the page origin so multi-origin sites (such as `x.com` / `twitter.com` and `weibo.com` / `www.weibo.com`) do not interrupt or duplicate each other's active downloads.
- Wait for `GM_download` completion before marking saves complete, fall back to the default download folder when a subdirectory is rejected, fall back to a plain download link with a distinct `"Sent to browser"` status when native download mode or completion reporting is unavailable, reset the fallback timeout on progress, and cancel queued local downloads properly.
- Dismiss the hover preview when its target thumbnail detaches from the DOM before the gallery finishes loading.

## [2026.1204.0] - 2026-12-04

### Added

- Provide the shared Shadow DOM host, floating dock, hover preview engine (with one-handed mode, top progress bar, dimension pre-sizing, retry on failure, and custom media actions), cross-tab download manager (5-way concurrency, thumbnails, cancellation, and retries), settings store and panel, 8-locale i18n, on-demand favorite filter, and network/browser utilities used across Pixiv, X, and Weibo.

[unreleased]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1231.0...master
[2026.1231.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1214.0...v2026.1231.0
[2026.1214.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1211.0...v2026.1214.0
[2026.1211.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1209.0...v2026.1211.0
[2026.1209.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1207.0...v2026.1209.0
[2026.1207.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1206.0...v2026.1207.0
[2026.1206.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1204.0...v2026.1206.0
[2026.1204.0]: https://github.com/LolipopJ/PixivPreviewerL/releases/tag/v2026.1204.0
