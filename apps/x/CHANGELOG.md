# Changelog

## [Unreleased]

### Added

- Show post hashtags in the hover preview header.
- Show original photos from X post galleries and display like counts and your like status in the preview.
- Hide currently loaded liked posts on a profile’s media tab when the filter button is clicked.
- Edit preview and language settings in a Shadow DOM panel with cross-tab draft merging.
- Manage original downloads across tabs with progress-based stall detection, cancellation, and retries.
- Run ESLint and Prettier on staged files before commits with Husky and lint-staged.

### Changed

- Reuse the shared preview gallery context and URL navigation helpers from `@previewer/core`.
- Build XPreviewer from the pnpm workspace and release it with its own version, changelog, and update URL.
- Use the shared Pixiv 1.10.2 styling and controls for previews, the vertical dock, download history, and settings.
- Use batch userscript storage APIs for settings and downloads.

### Fixed

- Capture Ctrl/Meta wheel events over the whole page while a preview is open, and keep ordinary wheel scrolling available outside one-handed mode.
- Keep the current photo on screen and offer a retry when a gallery page fails to load.
- Download the selected gallery photo while it is loading or unavailable.
- Prefer the page’s current like count and like status in previews and media filtering.
- Retry failed downloads in batches of five.

[unreleased]: https://github.com/LolipopJ/PixivPreviewerL/commits/master/apps/x
