<div align="center">
  <a href="https://greasyfork.org/en/scripts/608992">
    <img src="https://img.shields.io/badge/tampermonkey-%2300485B.svg?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Tampermonkey">
  </a>
  <a href="https://github.com/LolipopJ/PixivPreviewerL">
    <img src="https://img.shields.io/github/stars/LolipopJ/PixivPreviewerL" alt="Github">
  </a>
</div>

---

Pixiv Previewer ([GitHub](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/pixiv/README.md) · [Tampermonkey](https://greasyfork.org/en/scripts/533844)) | **X Previewer** | Weibo Previewer ([GitHub](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/weibo/README.md) · [Tampermonkey](https://greasyfork.org/en/scripts/608994))

# XPreviewer

**English** | [中文](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/x/README.zh.md)

XPreviewer adds hover previews for X photos: open a post's original gallery, like the post, hide liked posts, and manage downloads across tabs.

## Features

- **Original gallery.** Hover over a post photo or GIF (including embedded/attributed GIFs and mixed photo+GIF posts) to open the post's original gallery starting at the media you hovered. Regular videos are not previewed.
- **One-handed mode.** Hold `Ctrl`/`Command` or long-press the primary mouse button to keep the preview open. Turn pages with the wheel anywhere on the page, the arrow keys, or a click on the preview. Press `Esc` or click outside the preview to exit.
- **Clean view mode.** Hold `Alt` (`Option` on macOS) while previewing to hide the preview header and overlays and view only the image itself; preview shortcuts remain active.
- **Long-image preview.** Tall vertical photos (height/width ≥ 3.0 by default and taller than the viewport) show the top portion at a readable width with a subtle bottom fade while hovering. In one-handed or fullscreen mode, scroll vertically with the wheel or `↑`/`↓` keys (stopping cleanly at the top and bottom), and turn gallery pages with `←`/`→` or a click on the image.
- **Retry on failure.** If a gallery page fails to load, the preview keeps the previous photo and shows a retry button.
- **Likes.** The preview shows the post's current like count and your like state. Click the like count to like or unlike the post; when the post's native like button is available on the page, it clicks that button so X's own icon and count stay in sync, and falls back to the direct API on `/media` grids or quoted posts.
- **Remembered page.** On a profile's `/media` page, the preview remembers the last page you viewed for each post. Other pages start at the photo you hovered.
- **Hide liked posts.** On a profile's `/media` page, click **Hide liked posts** to hide currently loaded liked posts. Click it again after scrolling to filter newly loaded posts.
- **Cross-tab downloads.** The preview download button saves the selected original, including while it loads. GIFs export as animated `.gif` files by default (transcoded via WebCodecs in a background worker) or as original `.mp4` files via **GIF download format** in Settings. The **Downloads** button in the bottom-right toolbar opens the cross-tab list with progress, cancellation, and retries. GIF retries keep the original export format even after a reload. Each record shows a static thumbnail you can hover to preview the larger image, and downloads, including **Retry all**, run up to five at a time.
- **Image sources.** If a response is empty or invalid, the script tries the next available format. Retrying after a save failure starts with the last successful URL and tries each other URL at most once.
- **Back to top.** On wide layouts the toolbar sits 12 px above X's own bottom-right floating buttons (Grok, chat, messages) and reuses their size, shape, colors, and shadow; when those buttons are absent it keeps the Pixiv-style 48 px round buttons at the bottom-right (28 px from the right, 48 px from the bottom). The back-to-top button stays visible and is disabled until you scroll down 400 px.
- **Settings.** Open **Settings** in the Tampermonkey menu to turn previews on or off, and change the hover delay, long-press duration, page-loading bar delay, download message duration, like count display, like-badge color tiers, language, and the long-image aspect ratio threshold (under **Advanced settings**, minimum `2.5`). The UI follows the page language by default and is available in English, Simplified Chinese, Traditional Chinese, Japanese, Korean, Russian, German, and French.

## Compatibility

Requires Chrome 107 or newer. Supports X, Twitter, mobile Twitter, and direct `pbs.twimg.com/media/` image pages.

## Installation

Install [XPreviewer on Greasy Fork](https://greasyfork.org/en/scripts/608992), or import the prebuilt userscript [`dist/x-previewer.user.js`](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/x/dist/x-previewer.user.js) directly into Tampermonkey.

## Limitations

- Previews cover photos and GIFs in posts; regular videos are not supported. Embedded GIFs are skipped if the post cannot be identified.
- Direct `pbs.twimg.com/media/` image pages only provide the preview. Likes, filtering, downloads, and back-to-top are available on X only.

## Development

Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm --filter x-previewer typecheck
pnpm --filter x-previewer lint
pnpm --filter x-previewer test
pnpm --filter x-previewer run build
```

Edit [the X source](src/) and [userscript metadata](tsdown.config.ts) in this directory. The build writes [the X userscript](dist/x-previewer.user.js). See the [changelog](CHANGELOG.md) and [workspace release instructions](../../README.md#release).
