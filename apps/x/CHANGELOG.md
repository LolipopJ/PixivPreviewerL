# Changelog

[简体中文](CHANGELOG.zh.md)

## [Unreleased]

### Added

- Support hover preview and downloading for X GIF tweets (including embedded/attributed GIFs such as `2138142867533201474`, mixed photo+GIF galleries in DOM order, quoted-tweet GIFs, and `/media` grid tiles) while excluding regular videos: reuse `@previewer/core/preview`'s `renderLoopingVideo` with post-playback error fallback, show a per-page `GIF` badge, keep static poster thumbnails in the download list, isolate gallery video scanning to the tweet or quote container, and ignore attribution links inside `[data-press-control]` during target and tweet-ID resolution.
- Add the **GIF download format** (`gifDownloadFormat`) setting across all 8 languages, defaulting to animated `.gif` (single-pass WebCodecs `VideoDecoder` + `gifenc` streaming transcode capped at 20 fps / 720 px with timeline-grid sampling, accurate final-frame duration, synchronous `VideoFrame` close with decode-queue backpressure, abortable stalled decode, serialized transcoding, `stsz` allocation bounds check, Dedicated Web Worker via `@resource gifenc`, and chunked main-thread fallback) with an option to save the original `.mp4` file directly.

### Fixed

- Retry failed or interrupted GIF downloads individually or in bulk using the original MP4 URL and export format.
- Skip embedded GIFs whose post cannot be identified so downloads and likes cannot target the thread owner by mistake.

## [2026.1231.0] - 2026-12-31

### Fixed

- Update X DOM, Relay store, `api.x.com` GraphQL, like button/mutation, `xds-dock`, and `/media` grid (`[role="listitem"]`) bindings for X's upgraded `x-web` frontend, and fetch `TweetResultByRestId` on demand when `/media` (`UserPhotoTimeline`) omits viewer like state and `possibly_sensitive`.

## [2026.1214.0] - 2026-12-14

### Added

- Show a localized `POTENTIAL` badge (`rgb(161, 98, 7)`) in the hover preview header for `possibly_sensitive` posts without per-media sensitive warnings, and localize all sensitivity badges (`EXTREME`, `NSFW`, `SENSITIVE`, `POTENTIAL`) across all 8 languages.

### Changed

- Scope the native dock observer to connected floating drawers and reuse computed styles to reduce DOM observation and layout overhead during scrolling and media playback (keeping attribute and resize tracking active across hide/show toggles), and rAF-throttle the back-to-top scroll listener with state diffing.
- Enable **Include possibly_sensitive posts in sensitive folder** (`includePossiblySensitiveDownloads`) by default so `possibly_sensitive` posts are saved into the configured `sensitive` folder when sensitive subdirectory routing is turned on.

### Fixed

- Recognize `sensitive`, `adult content` and `graphic violence` warnings when choosing preview badges and download folders.
- Only confirm a native like or unlike when the GraphQL request targets the selected post.

## [2026.1211.0] - 2026-12-11

### Fixed

- Fix the `mediaStatusPath` regular expression in `apps/x/src/likes.ts` so photo and video status links are accurately identified as media links when resolving a post's tweet ID without a `<time>` anchor.

## [2026.1209.0] - 2026-12-09

### Added

- Support downloading the current image via keyboard shortcut (`Ctrl`/`Meta`+`D`, or `D` in one-handed pinned mode) with localized tooltip hints.
- Support fullscreen image preview via `@previewer/core/preview`: click the top-right fullscreen button (to the left of the page counter) or press `Shift` while holding `Ctrl`/`Meta` or in one-handed pinned mode to toggle an aspect-ratio-preserving fullscreen view on an opaque black backdrop (auto-locked on entry; press `Shift` or click the top-right button to exit fullscreen, or press `Esc` / click the black backdrop to close).
- Add the **Auto-like on original download** (`autoFavoriteOnDownload`, default off) setting across all 8 languages so downloading originals from the preview automatically likes unliked posts.
- Color the hover preview like-count badge using `@previewer/core/preview` and expose configurable `favoriteColorTiers` (add/remove tiers, custom thresholds, custom tier and overflow colors) in the settings panel.

## [2026.1207.0] - 2026-12-07

### Changed

- Proxy-click X's native like/unlike button when toggling likes from the hover preview badge if a unique, state-matched native button belongs to the target post, confirming the GraphQL response and button state to keep the page heart and count in sync; fall back to direct `FavoriteTweet`/`UnfavoriteTweet` requests for quoted-tweet photos, `/media` grids, detached/missing controls, or state conflicts.

## [2026.1206.0] - 2026-12-06

### Changed

- Show the dock above X's bottom-right floating buttons (Grok, chat, messages) on wide layouts, inheriting their size, shape, colors, and shadow, and move it with them as they appear or disappear; narrow layouts keep the fixed Pixiv-style 48 px buttons.

### Fixed

- Require valid JSON without API errors and a confirmed `Done` result from X's like/unlike GraphQL responses before treating a toggle as succeeded.
- Nudge preview badge text down by 1 px for X's Western font stack so labels sit optically centered in their pills, keeping the download and page icons aligned with the text.

## [2026.1204.0] - 2026-12-04

### Added

- Translate the settings, preview, download, and dock UI, including the pinned userscript name and description, into Simplified Chinese, Traditional Chinese, Japanese, Korean, Russian, German, and French.
- Show a thumbnail for each image in the download list and preview the larger photo by hovering its thumbnail.
- Add a back-to-top dock button that stays visible and is disabled until the page is scrolled down.
- Like or unlike a post by clicking the like count in the hover preview.
- Remember the last viewed gallery page on a profile’s `/media` page.
- Pre-size hover previews from post media dimensions before the original photo loads.
- Show original photos from X post galleries and display like counts and your like status in the preview.
- Hide currently loaded liked posts on a profile’s media tab when the filter button is clicked.
- Edit preview and language settings in a Shadow DOM panel with cross-tab draft merging.
- Manage original downloads across tabs with progress-based stall detection, cancellation, and retries.
- Run ESLint and Prettier on staged files before commits with Husky and lint-staged.

### Changed

- Use the workspace calendar version for X builds and the shared GitHub Release.
- Reveal the long-press progress ring only after half of the configured hold delay (capped at 200 ms), so a single click no longer flashes the preview-mode animation.
- Place the hide-liked dock button above downloads to match Pixiv's dock order.
- Keep the semi-transparent overlay while a hover preview swaps photos, replacing its center spinner with a top progress bar, and keep the expanded, pre-sized window free of the center spinner.
- Show the page counter and original download button as soon as pre-fetched dimensions size the hover preview, instead of waiting for the image to decode.
- Hide post hashtag rows in the hover preview for now.
- Run up to five downloads at a time, including when retrying all failed downloads.
- Reuse the shared preview gallery context and URL navigation helpers from `@previewer/core`.
- Build XPreviewer from the pnpm workspace with its own changelog and update URL.
- Use the shared Pixiv 1.10.2 styling and controls for previews, the vertical dock, download history, and settings.
- Use batch userscript storage APIs for settings and downloads.

### Fixed

- Keep the previous page's aspect ratio in the hover preview until the next page decodes, instead of stretching it to pre-fetched dimensions.
- Place the loading preview on the side with the most space instead of always right of the cursor, so it expands toward the final preview.
- Keep preview movement smooth during image loading by removing backdrop blur and coalescing layout updates.
- Capture Ctrl/Meta wheel events over the whole page while a preview is open, and keep ordinary wheel scrolling available outside one-handed mode.
- Keep the current photo on screen and offer a retry when a gallery page fails to load.
- Download the selected gallery photo while it is loading or unavailable.
- Prefer the page’s current like count and like status in previews and media filtering.
- Give X's native like state priority once it changes from the state observed before a like or unlike made from the preview, including changes seen without a new timeline response.
- Download and retry the same original URL candidates used by the preview, keeping the filename of the URL that succeeds and moving on when a candidate succeeds with a non-image body.

[unreleased]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1231.0...master
[2026.1231.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1214.0...v2026.1231.0
[2026.1214.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1211.0...v2026.1214.0
[2026.1211.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1209.0...v2026.1211.0
[2026.1209.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1207.0...v2026.1209.0
[2026.1207.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1206.0...v2026.1207.0
[2026.1206.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1204.0...v2026.1206.0
[2026.1204.0]: https://github.com/LolipopJ/PixivPreviewerL/releases/tag/v2026.1204.0
