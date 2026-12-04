# WeiboPreviewer

[简体中文](README.zh.md) · [Changelog](CHANGELOG.md)

WeiboPreviewer requires Chrome 107 or newer. It supports Weibo feed pages and the album tab of user profiles on `weibo.com`.

### Page support

- Feed pages are detected from page markup rather than a route list: the script enables previews and shortcuts when the page renders Weibo posts (`article`, `[action-type='feed_list_item']`, or `.vue-feed-item`), covering the home feed, hot feed, group feeds such as `/mygroups?gid=...`, profile feeds, and post detail pages.
- Album routes: profile paths with `?tabtype=album`, including `/u/<uid>?tabtype=album`.
- Gallery items are `img.woo-picture-img`, focus-cropped `img[class*="_focusImg_"]`, animated-poster `img[class*="_customPoster_"]`, or autoplaying-GIF `video[poster]` elements inside `.woo-picture-main`; avatars, play overlays, and statuses without photos are ignored.
- Shortcuts attach above the native back-to-top control: inside `woo-panel-main[node-type="scrollToTop"]` on legacy markup, and anchored directly above the current `_backTop_` control while leaving that control untouched. The button reuses Weibo's floating-panel shell and `woo-font` icon so it matches the site's own controls.
- Album image-wall entries provide one `mid` per tile in display order. The script scopes tiles to the `_album_` grid, pairs them with those entries, and loads a status detail once for the full gallery, Live photo motion, and like state.
- Media and like state come from Weibo JSON (`pic_ids`/`pic_infos`, Live photo `video`, and `attitudes_status`).

[Install WeiboPreviewer](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/weibo/dist/weibo-previewer.user.js)

- Hover a post photo to open its gallery at that photo. Hold Ctrl/Meta or long-press the thumbnail to use the preview controls. Turn pages using the wheel, the arrow keys, or a click on the preview.
- The home feed and album tab never read or remember the last page. Every preview starts at the thumbnail you hovered.
- Live photos count as one gallery page. Once the motion is ready, the page plays it muted on a loop and keeps the page counter, paging, and current-page download available. If the motion is missing or cannot play, the preview keeps the static photo.
- The preview download button saves the static original of the page you are viewing, including while a Live photo plays. The download button in the native panel opens the cross-tab list with progress and cancellation; each photo shows a thumbnail, and hovering it previews the larger image. GIF entries use their static cover frame as the thumbnail.
- The **Downloads** button sits directly above the native **Back to top** control on both supported pages.
- Open **Settings** in the Tampermonkey menu to change the display, language, and preview timings. The preview shows the Weibo like count and your like state when the page data provides them.

## Development

From the repository root, run `pnpm --filter weibo-previewer test` for the media and session-index tests, or `pnpm --filter weibo-previewer run build` to generate the userscript. Use `--out-dir <temporary-directory>` to inspect a build without writing `apps/weibo/dist/`. See the [release workflow](../../README.md#release) and the [Tampermonkey checklist](../../README.md#tampermonkey-acceptance).
