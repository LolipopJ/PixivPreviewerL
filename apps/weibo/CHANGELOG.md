# Changelog

## [Unreleased]

### Fixed

- Scope profile album indexing per UID and prefer verified picture/status IDs over positional fallback, discarding mismatched positional statuses so late responses from one profile no longer hijack another profile's album previews.
- Skip scanning all album thumbnails on pointer move over album tiles and skip DOM image-size scans when media dimensions are already known.
- Wait for Tampermonkey download completion before marking saves complete (falling back to "Sent to browser" when completion isn't reported), reset the fallback timeout when download progress arrives, cancel queued local downloads properly, and dismiss the hover preview if its thumbnail detaches from the DOM.
- Turn a download left running by a reloaded or closed tab into an interrupted record right away, so the download list can retry it instead of showing it as active.
- Scope download records, change notifications, and locks to the page origin, so `weibo.com` and `www.weibo.com` pages no longer interrupt or duplicate each other's running downloads.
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

[unreleased]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1204.0...master
[2026.1204.0]: https://github.com/LolipopJ/PixivPreviewerL/releases/tag/v2026.1204.0
