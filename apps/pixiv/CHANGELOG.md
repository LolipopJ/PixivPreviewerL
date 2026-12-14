# Changelog

[简体中文](CHANGELOG.zh.md)

This file records notable changes to PixivPreviewerL. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and workspace releases use calendar versions.

For versions 1.9.0 and earlier, see the [Greasy Fork version history](https://greasyfork.org/scripts/533844-pixiv-previewer-l/versions).

## [Unreleased]

## [2026.1214.0] - 2026-12-14

### Changed

- Deduplicate `raceWithSignal` in the Pixiv preview adapter and Ugoira renderer by reusing `@previewer/core/infra/async`.
- Batch style reads and DOM hides in two passes when filtering bookmarked artworks to avoid per-item forced synchronous layouts, and add a `maxWait` cap to the local-tag DOM observer debounce so tag strips continue mounting during continuous scrolling.
- Raise the default long-image aspect ratio threshold (`longImageAspectRatio`) from `3` to `4`.

### Fixed

- Sort works by publication time from newest to oldest, even when the API returns them out of order.
- Report cache clearing failures when session storage, local tag details, or translations cannot be cleared.
- Keep the last visit total unchanged when hovering over a tag or looking up its translation.
- Stop retrying permanent artwork errors during sorting, even with unlimited attempts. Network failures, rate limits and temporary server errors still use the retry settings.
- Re-encode indexed PNG frames and frames with transparent colors through Canvas to preserve APNG colors and transparency.
- Keep Ugoira ZIP downloads active while bytes arrive, even when the total size is unknown or the displayed percentage stays the same.
- Match native bookmark additions by artwork ID and removals by bookmark ID so concurrent operations cannot swap results.
- Isolate cached artwork details by account. The IndexedDB upgrade rebuilds existing caches.
- Preserve the latest bookmark ID and count when an earlier detail request finishes after a bookmark change.

## [2026.1209.0] - 2026-12-09

### Added

- Support downloading the current image via keyboard shortcut (`Ctrl`/`Meta`+`D`, or `D` in one-handed pinned mode) with localized tooltip hints.
- Support fullscreen image and Ugoira preview via `@previewer/core/preview`: click the top-right fullscreen button (to the left of the page counter) or press `Shift` while holding `Ctrl`/`Meta` or in one-handed pinned mode to toggle an aspect-ratio-preserving fullscreen view on an opaque black backdrop (auto-locked on entry; press `Shift` or click the top-right button to exit fullscreen, or press `Esc` / click the black backdrop to close).
- Add the **Auto-bookmark on original download** (`autoFavoriteOnDownload`, default off) setting to the Preview settings panel across all 8 languages so downloading originals or Ugoira from the preview automatically bookmarks unbookmarked artworks.
- Add configurable bookmark badge color tiers (`favoriteColorTiers`, defaulting to 4 tiers at `1000`, `5000`, `10000`, `50000` plus an overflow color) to the Preview settings panel with support for adding/removing tiers and customizing every color.

### Changed

- Delegate bookmark count badge coloring to `@previewer/core/preview` instead of hardcoding thresholds in the Pixiv preview adapter.
- Split Pixiv settings field groups and cross-field validation into `adapters/settings-schema.ts` and extract pure IndexedDB cache policy/eviction and transaction helpers (`databases/cache-policy.ts`, `deleteCacheKeys`, `runReadOnlyQuery`) without changing storage keys or IndexedDB schema version.
- Split Pixiv local tags into network interception (`local-tags-interceptor.ts`), visit/cross-tab persistence (`local-tags-store.ts`), UI controllers (`local-tags-ui.ts`), and orchestration (`local-tags.ts`), with unit tests for pure parsing, visit deduplication, and popover positioning.
- Decouple Pixiv artwork sorting into pure pipeline helpers (`sort-pipeline.ts`), DOM selector/rendering helpers (`sort-dom.ts`), and orchestration (`sort.ts`), replacing the brittle styled-components hashed class selector with a semantic fallback chain and unit tests.
- Raise the default new-artwork IndexedDB no-cache window (`newIllustrationNoCacheMs`) from 1 hour to 12 hours and cache newly published artwork details in `sessionStorage` for reuse within the same tab session.
- Upgrade IndexedDB cache tables to schema version 4 with `lastAccessedAt` indexes for approximate LRU eviction (batched via idle access updates), micro-batch artwork detail writes, debounce tag translation persistence, and schedule Ugoira frame cache pruning during browser idle time.
- Skip `/ajax/illust/:id/ugoira_meta` network requests when cached Ugoira frames already exist in IndexedDB, deduplicate concurrent image page and Ugoira metadata requests, and patch cached `bookmarkId` in place on bookmark toggles while marking mutable fields stale.
- Prune expired local tag `metadata` caches during startup/settings cleanup and strip cached tag `metadata` during "Clear cache" without removing saved local tags.

## [2026.1207.0] - 2026-12-07

### Changed

- Proxy-click Pixiv's native bookmark button when toggling bookmarks from the hover preview badge if a unique, state-matched native button exists for the artwork, confirming `/ajax/illusts/bookmarks/add` or `/ajax/illusts/bookmarks/delete` to keep the page button, local bookmark state (including `last_bookmark_id`), and preview badge in sync; fall back to direct `toggleBookmark` calls on sorted cards (`.pp-sort-bookmark`), detached/missing controls, or state conflicts.

## [2026.1206.0] - 2026-12-06

### Changed

- Pre-filter deleted, bookmarked, AI-generated, AI-assisted, and excluded-tag artworks before fetching artwork details while sorting.
- Gate the GitHub Actions release workflow on workspace typecheck, unit tests, and Pixiv regression verification before building userscripts.

### Removed

- Remove unused Pixiv exports (`getSearchNovelRequestUrl`, `IllustCategory`, `LanguageOption`, `UserSettings`, `UserSettingKey`, and `TextKey`).

### Fixed

- Reconcile remembered in-page bookmark state against fresh Pixiv artwork details (and clear it on artwork page navigation), preserve newer script bookmark toggles, and update bookmark button IDs when state remains bookmarked.
- Retry transient connection errors in `requestWithRetry` while still aborting immediately on cancellation.
- Lock and invalidate the Pixiv tag translation cache across tabs via `navigator.locks` and `GM_addValueChangeListener`, and await translation pruning during cache cleanup so cleared or concurrent updates are not lost.
- Propagate `"sent"` download status for Ugoira exports in native download mode.

## [2026.1204.0] - 2026-12-04

### Added

- Show a thumbnail before each record in the download list and preview the larger image when hovering the thumbnail; Ugoira GIF records use the artwork's cover frame as the thumbnail.
- Add a **Download Ugoira** button to Ugoira hover previews that converts the animation to a GIF in the browser with `fflate` and `gifenc`, loaded through Tampermonkey `@require`, plus the native `ImageDecoder` API; the button appears only when those dependencies are available, and conversion progress plus the saved GIF are recorded in the download history.
- Make the bookmark count badge in the hover preview toggle the artwork bookmark and update its count, state, and color.
- Pre-size hover previews from cached artwork page dimensions before the original image finishes loading.
- Publish Pixiv via the manual GitHub Actions workflow using the shared workspace version.
- Add the **Show bookmark count** (`showFavoriteCount`) setting to control bookmark count badges in hover previews while keeping `R-18`/`R-18G`, Ugoira, and AI badges visible.
- Add a **Ugoira download format** setting (`ugoiraDownloadFormat`, default `gif`) with GIF and APNG options; APNG reuses original PNG frames when possible and falls back to native PNG encoding.
- Isolate script version metadata under the dedicated storage key `pixiv-previewer-l.internal.version`.
- Run ESLint and Prettier on staged files before commits with Husky and lint-staged.

### Changed

- Show the long-press progress ring only after half of the configured hold delay (capped at 200 ms), so a single click no longer flashes the preview-mode animation.
- Keep the semi-transparent overlay while a hover preview swaps pages, replacing its center spinner with a top progress bar, and keep the expanded, pre-sized window free of the center spinner.
- Keep the original download button in Ugoira hover previews so it saves the cover frame's original image, and place the GIF download action to its left.
- Show the page counter and original download button as soon as pre-fetched dimensions size the hover preview, instead of waiting for the image to decode.
- Hide artwork tag rows in the hover preview for now and keep rating, Ugoira, AI, and bookmark badges.
- Limit original-image downloads, including **Retry failed**, to five concurrent transfers.
- Store artwork page dimensions in the IndexedDB page cache and recreate the cache with schema version 3.
- Reuse shared async, DOM, formatting, logging, navigation, and object utilities from `@previewer/core`, and remove unused Pixiv helper modules.
- Pass resolved artwork details through the preview engine's gallery context instead of adapter-side caches.
- Migrate Pixiv UI host, vertical dock, settings storage/panel, 8-locale i18n, original-image download manager/panel, on-demand favorite filter, hover preview engine (including direct and late-detected Ugoira custom rendering and full-span 4-direction positioning), and `/ajax/search/top/<tag>` network interception to `@previewer/core`.
- Render the Shadow DOM vertical dock (`right: 28px`, `bottom: 96px`), settings panel, and upgrade notice without jQuery across all matched `www.pixiv.net` pages; hide-favorites now operates one-way per click on every matched page.
- Replace `downloadHeartbeatMs` and `downloadOwnerTimeoutMs` with `downloadStallTimeoutMs` (default `30s`), keeping `downloadProgressPersistMs <= downloadStallTimeoutMs`.
- Switch `IllustSortOrder` from numeric enum values to `"bookmark"` / `"date"` string values.
- Use batch userscript storage APIs for settings, local tags, and download records.

### Removed

- Remove legacy toolbar probing (`#pp-toolbar`, `._toolmenu`, `toolbarProbeIntervalMs`, `toolbarProbeMaxAttempts`) and duplicate Pixiv preview, download, settings, debounce, and event helpers.
- **Breaking:** Drop legacy storage compatibility and migrations for `PIXIV_PREVIEWER_L_SETTINGS` and `pp-downloads`; existing Pixiv settings and download history reset to defaults under `@previewer/core` per-key storage.
- Remove unused page classifications and Ugoira playback modes and events.

### Fixed

- Reduce main-thread stalls and duplicate work while exporting Ugoira animations by reusing cached preview frames and yielding between frames; each frame is quantized with its own palette so colors introduced after the first frame are preserved.
- Keep sorted artworks whose bookmark counts could not be loaded when **Minimum bookmarks** is `0`, and show a notice when a positive minimum excludes such artworks as partial results; clear that notice when the next sort starts.
- Keep a sorted card's bookmark button and count in sync with bookmark changes made from the hover preview by routing both controls through the shared bookmark service, and let a preview opened during a pending change pick up the result instead of sending another request.
- Read cached timestamps directly now that the IndexedDB schema stores numbers, dropping the legacy `Date` conversion.
- Keep the previous page's aspect ratio in the hover preview until the next page decodes, instead of stretching it to pre-fetched dimensions.
- Place the loading preview on the side with the most space instead of always right of the cursor, so it expands toward the final preview.
- Keep preview movement smooth during image loading by removing backdrop blur and coalescing layout updates.
- Keep the current image, page number, and preview size when a gallery page fails to load, and show a retry button for that page.
- Keep subdirectory downloads active across tabs while Tampermonkey writes the file.
- Link the upgrade notice to the Pixiv changelog in the workspace.
- Merge local tag edits across tabs when saving.
- Preserve literal author names on sorted cards and encode search terms in sorting requests.
- Download the selected gallery page while its preview image is loading or unavailable.
- Start original-image downloads immediately and only apply the rating-based subdirectory when artwork details have already arrived, so a pending details request no longer holds up the download.
- Apply artwork cache invalidation and deleted-artwork links after in-site navigation.
- Cancel outstanding ZIP requests when an Ugoira preview closes.
- Enforce artwork detail and page cache limits during browsing.

## [1.10.2] - 2026-11-30

### Added

- Show a stop button when Pixiv rate-limits sorting and debounce warnings from parallel requests.
- Add bookmark hearts to sorted artwork thumbnails for adding and removing bookmarks. The icons have a transparent background and align with the bottom of the bookmark count.

### Changed

- Automatically sort the next page after its artwork list renders.
- Show the retry attempt number in the sorting rate-limit warning.

### Fixed

- Persist download history snapshots safely across tabs so cleared completed records stay removed and newly failed or updated records are not lost on browser restart.
- Show sorting and next-page controls only on supported Pixiv routes, and update them during navigation.
- Report sorting failures in a bottom-right notice with a link to GitHub Issues, and log artwork-list problems before sorting.
- Stop sorting and preserve the original list when Pixiv returns an invalid response or an unexpectedly empty artwork page.

## [1.10.1] - 2026-11-21

### Changed

- Updated the upgrade notice to link to the project changelog on GitHub.

### Fixed

- Improved artwork preview responsiveness during downloads and reduced the time to open large download histories.

## [1.10.0] - 2026-11-19

This section covers the `1.10.0-20261119` userscript on Greasy Fork, including the locale additions published after the Git tag.

### Added

- Added English, Japanese, Korean, Traditional Chinese, Russian, German, and French interface translations alongside Simplified Chinese.
- Added a **Language** setting for manual selection. By default, the script follows the Pixiv page language and falls back to English for unsupported languages.
- Added an English README alongside the Chinese README.

### Changed

- Updated the userscript listing with localized feature descriptions and declared Chrome 107+ compatibility in the script metadata.
- Localized download history timestamps and common error messages.

### Fixed

- Fixed missing local tag controls on English, Japanese, and Korean Pixiv tag pages.

[unreleased]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1214.0...master
[2026.1214.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1211.0...v2026.1214.0
[2026.1209.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1207.0...v2026.1209.0
[2026.1207.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1206.0...v2026.1207.0
[2026.1206.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1204.0...v2026.1206.0
[2026.1204.0]: https://github.com/LolipopJ/PixivPreviewerL/releases/tag/v2026.1204.0
[1.10.2]: https://github.com/LolipopJ/PixivPreviewerL/compare/1.10.1...1.10.2
[1.10.1]: https://github.com/LolipopJ/PixivPreviewerL/compare/1.10.0...1.10.1
[1.10.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/1.9.0...1.10.0
