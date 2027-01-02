<div align="center">
  <a href="https://greasyfork.org/en/scripts/608994">
    <img src="https://img.shields.io/badge/tampermonkey-%2300485B.svg?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Tampermonkey">
  </a>
  <a href="https://github.com/LolipopJ/PixivPreviewerL">
    <img src="https://img.shields.io/github/stars/LolipopJ/PixivPreviewerL" alt="Github">
  </a>
</div>

---

Pixiv Previewer ([GitHub](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/pixiv/README.md) · [Tampermonkey](https://greasyfork.org/en/scripts/533844)) | X Previewer ([GitHub](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/x/README.md) · [Tampermonkey](https://greasyfork.org/en/scripts/608992)) | **Weibo Previewer**

# WeiboPreviewer

**English** | [中文](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/weibo/README.zh.md)

WeiboPreviewer adds hover previews for Weibo photos: open a post's original gallery, play Live photos, and save the current page through a cross-tab download manager.

## Page support

- Feed pages are detected from page markup rather than a route list: the script enables previews and shortcuts when the page renders Weibo posts (`article`, `[action-type='feed_list_item']`, or `.vue-feed-item`), covering the home feed, hot feed, group feeds such as `/mygroups?gid=...`, profile feeds, post detail pages, and Weibo search pages (`s.weibo.com`).
- Album pages are profile URLs with `?tabtype=album`, including `/u/<uid>?tabtype=album`.
- Gallery items are `img.woo-picture-img`, focus-cropped `img[class*="_focusImg_"]`, animated-poster `img[class*="_customPoster_"]`, or autoplaying GIF `video[poster]` elements inside `.woo-picture-main`, as well as `.media-piclist img` items inside `.media-piclist li` on `s.weibo.com` search result cards. Avatars, play overlays, and standalone videos never open a preview.
- Album image-wall tiles are matched to one `mid` each in display order. The script reads a status detail once for the full gallery, Live photo motion, and like state.
- Media and like state come from Weibo JSON (`pic_ids`/`pic_infos`, Live photo `video`, and `attitudes_status`).
- Comment photos preview inside their own comment: paging only covers that comment's images, and the preview hides like metadata, keeping just the page counter and download button.

## Features

- **Original gallery.** Hover a post photo to open its gallery at that photo. The home feed and album pages never read or remember the last page, so every preview starts at the thumbnail you hovered.
- **One-handed mode.** Hold `Ctrl`/`Command` or long-press the primary mouse button to keep the preview open. Turn pages with the wheel anywhere on the page, the arrow keys, or a click on the preview. Press `Esc` or click outside the preview to exit.
- **Clean view mode.** Hold `Alt` (`Option` on macOS) while previewing to hide the preview header and overlays and view only the image itself; preview shortcuts remain active.
- **Long-image preview.** Tall vertical photos (height/width ≥ 3.0 by default and taller than the viewport) show the top portion at a readable width with a subtle bottom fade while hovering. In one-handed or fullscreen mode, scroll vertically with the wheel or `↑`/`↓` keys (stopping cleanly at the top and bottom), and turn gallery pages with `←`/`→` or a click on the image.
- **Live photos.** A Live photo counts as one gallery page. Once the motion is ready, the page plays it muted on a loop while the page counter, paging, and current-page download stay available. If the motion is missing or cannot play, the preview keeps the static photo.
- **Likes.** The preview shows the Weibo like count and your like state when the page data provides them. Click the like count to like or unlike the original post (clicks Weibo's native like button on feed and detail posts so the page button stays in sync, and falls back to the like API on retweets without an own like button, album grids, or unmounted cards).
- **Cross-tab downloads.** The preview download button saves the static original of the page you are viewing, including while a Live photo plays. The **Downloads** button in the native panel opens the cross-tab list with progress, cancellation, and retries. Each record shows a thumbnail you can hover to preview the larger image, and GIF records use their static cover frame as the thumbnail.
- **Native shortcuts.** The **Downloads** button sits directly above Weibo's native **Back to top** control and reuses the site's floating-panel shell and `woo-font` icon so it matches the site's own controls.
- **Settings.** Open **Settings** in the Tampermonkey menu to turn previews on or off, and change the hover delay, long-press duration, page-loading bar delay, download message duration, like count display, like-badge color tiers, language, and the long-image aspect ratio threshold (under **Advanced settings**, minimum `2.5`). The UI follows the page language by default and is available in English, Simplified Chinese, Traditional Chinese, Japanese, Korean, Russian, German, and French.

## Compatibility

Requires Chrome 107 or newer. Supports desktop `weibo.com` and Weibo search (`s.weibo.com`).

## Installation

Install [WeiboPreviewer on Greasy Fork](https://greasyfork.org/en/scripts/608994), or import the prebuilt userscript [`dist/weibo-previewer.user.js`](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/weibo/dist/weibo-previewer.user.js) directly into Tampermonkey.

## Limitations

- Mobile `m.weibo.cn` is not supported.
- Previews cover photos and Live photos; standalone videos are not previewed.

## Development

Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm --filter weibo-previewer typecheck
pnpm --filter weibo-previewer lint
pnpm --filter weibo-previewer test
pnpm --filter weibo-previewer run build
```

Edit [the Weibo source](src/) and [userscript metadata](tsdown.config.ts) in this directory. The build writes [the Weibo userscript](dist/weibo-previewer.user.js). Use `--out-dir <temporary-directory>` to inspect a build without writing `dist/`. See the [changelog](CHANGELOG.md) and [workspace release instructions](../../README.md#release).
