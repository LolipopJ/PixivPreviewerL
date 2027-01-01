# Changelog

[简体中文](CHANGELOG.zh.md)

## [Unreleased]

### Changed

- Reuse the shared `renderLoopingVideo` helper from `@previewer/core/preview` for Live photos, adding post-playback error fallback to the static cover.

## [2026.1214.0] - 2026-12-14

### Added

- Support Weibo search pages (`s.weibo.com`): recognize `.media-piclist` / `.media-pic` photos, `.card-comment` retweets, and `.card-review` comment photos; fetch full status details (including Live photos and like counts) via `GM_xmlhttpRequest`; proxy-click native search like buttons (confirming legacy search endpoints and `code: "100000"`) with cross-origin `setStatusLike` fallback using `weibo.com` `XSRF-TOKEN` headers; and keep the downloads dock button accessible above `#pl_common_scrollToTop .m-gotop` (including when `.m-gotop` is hidden at the top of the page).

### Fixed

- Keep photos from posts, comments, and nested replies in separate galleries when reading the page.
- Fetch the numeric status ID needed for likes when cached photo details contain only a short ID.
- Check the post ID before confirming native likes and unlikes on Weibo and Weibo Search.
- Eliminate frame drops while hovering loading Weibo Live photos by scoping the native dock observer to the mounted back-to-top control without layout thrashing (with throttled scroll sync and deduplicated feed-surface checks) and buffering Live videos off-DOM until ready for a single playback start.
- Fix like state not being recorded after triggering a like on `s.weibo.com` by parsing JSON payloads from `text/html` XHR responses, recognizing `/ajax_Mblog/likeAdd` as a toggle endpoint for both liking and unliking (alongside other search-page like endpoints), and reading liked state from the wrapping `a[action-type="feed_list_like"]` element.

## [2026.1209.0] - 2026-12-09

### Added

- Support downloading the current image via keyboard shortcut (`Ctrl`/`Meta`+`D`, or `D` in one-handed pinned mode) with localized tooltip hints.
- Support fullscreen image and Live photo preview via `@previewer/core/preview`: click the top-right fullscreen button (to the left of the page counter) or press `Shift` while holding `Ctrl`/`Meta` or in one-handed pinned mode to toggle an aspect-ratio-preserving fullscreen view on an opaque black backdrop (auto-locked on entry; press `Shift` or click the top-right button to exit fullscreen, or press `Esc` / click the black backdrop to close).
- Add the **Auto-like on original download** (`autoFavoriteOnDownload`, default off) setting across all 8 languages and continue loading like state when `showFavoriteCount` is disabled so original downloads can still auto-like unliked posts.
- Use a thumbs-up icon (hollow when unliked, filled when liked) for the hover preview like-count badge instead of the default heart glyph.
- Color the hover preview like-count badge using `@previewer/core/preview` and expose configurable `favoriteColorTiers` (add/remove tiers, custom thresholds, custom tier and overflow colors) in the settings panel.

## [2026.1207.0] - 2026-12-07

### Added

- Like or unlike the original Weibo post directly by clicking the like badge in the hover preview.

### Changed

- Proxy-click Weibo's native like button when toggling likes from the hover preview badge if a unique, state-matched native button belongs to the target post, confirming `/ajax/statuses/setLike` or `/ajax/statuses/cancelLike` to keep the page button and count in sync; fall back to direct API requests for retweeted embedded posts (avoiding the outer repost button), album grids, detached/missing controls, or state conflicts.

### Fixed

- Resolve retweeted post previews to the original retweeted status so preview metadata (like count and liked state), live like updates, and download record links reflect the original Weibo post instead of the outer repost.
- Recognize playing Live photo `<video>` elements (`livephoto=` URLs with a valid poster) as previewable picture targets so hovering them opens the preview gallery.

## [2026.1206.0] - 2026-12-06

### Fixed

- Scope profile album indexing per UID and prefer verified picture/status IDs over positional fallback, discarding mismatched positional statuses so late responses from one profile no longer hijack another profile's album previews.
- Skip scanning all album thumbnails on pointer move over album tiles and skip DOM image-size scans when media dimensions are already known.
- Limit comment photo previews to the hovered comment's own images and hide the post's like metadata there, so comment paging no longer includes the main post and the preview only shows the page counter and download button.

## [2026.1204.0] - 2026-12-04

### Added

- Translate the settings, preview, download, and dock UI, including the pinned userscript name and description, into Simplified Chinese, Traditional Chinese, Japanese, Korean, Russian, German, and French.
- Show a thumbnail before each record in the download list and preview the larger image when hovering the thumbnail; GIF records use their static cover frame as the thumbnail.
- Preview post photos on Weibo feed pages and a user’s album tab, opening each gallery at the hovered photo without page memory.
- Preview feed photos that Weibo crops with a focus point instead of showing in its large viewer.
- Detect feed pages from rendered posts, so group feeds such as `/mygroups?gid=...`, profile feeds, and detail pages work without a route allowlist.
- Play Live photos as gallery pages with muted looping motion and the static photo as the fallback.
- Download the static original of the current gallery page through the shared cross-tab download manager.
- Place the download button above Weibo’s native back-to-top control, styled with the site’s floating-panel shell and `woo-font` icon.
- Show the Weibo like count and your like state when the page data provides them, with settings text in the UI languages.
- Publish Weibo Previewer in the shared GitHub Release with the workspace calendar version.

### Fixed

- Open previews for animated GIF and Live tiles whose visible image is a custom poster instead of a static thumbnail, including GIFs that Weibo plays as a `gif_mp4` video, and keep a GIF's animated variant when the status payload provides one.

[unreleased]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1214.0...master
[2026.1214.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1211.0...v2026.1214.0
[2026.1209.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1207.0...v2026.1209.0
[2026.1207.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1206.0...v2026.1207.0
[2026.1206.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1204.0...v2026.1206.0
[2026.1204.0]: https://github.com/LolipopJ/PixivPreviewerL/releases/tag/v2026.1204.0
