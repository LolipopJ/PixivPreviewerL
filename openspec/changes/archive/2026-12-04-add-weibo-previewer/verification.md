# Verification

## Automated checks

Run on 2026-12-04:

- `pnpm install --frozen-lockfile`
- `pnpm typecheck`
- `pnpm lint`
- `pnpm format:check`
- `pnpm test`
- `pnpm --filter pixiv-previewer-l verify:regression`
- `pnpm --filter pixiv-previewer-l|x-previewer|weibo-previewer run build --out-dir <temporary-directory>`

All commands passed. Each app produced one CJS userscript targeting Chrome 107.

## Chrome checks against the live site

The built Weibo script was injected into Chrome with the Tampermonkey APIs stubbed in memory. Checks covered the public album tab `https://weibo.com/u/2803301701?tabtype=album`, the signed-out hot feed, and a public post detail page.

- The download button mounted directly above the current `_backTop_` control. Its 40 × 40 size, card background, dividing-line border, 4 px radius, and `--w-sub` icon color matched the native control's computed style.
- The button content used the `woo-box-flex woo-box-alignCenter woo-box-justifyCenter` shell with a `woo-font--download` icon. Hovering switched it to `--w-hover` and `--w-brand`, and the native control stayed untouched and still scrolled to the top.
- Clicking the button opened **下载管理** beside it with the empty list, and the download-count badge rendered with its absolute position and accent color inside the inline dock.
- The button followed the native control's visibility: hidden at the top and visible after scrolling.
- SPA history changes to a route without posts or the album grid hid the button; returning to a supported page showed it again.
- Hovering the first album tile opened page `1/6`; hovering the fourth tile of the same post opened page `4/6`. Turning a page updated the counter and image. Closing and reopening the first tile returned to `1/6`.
- A recommendation/video card outside the `_album_` grid did not open a preview.
- The preview download saved the current page's `/large/` image, sent the status page as `Referer`, and added a completed record with the expected filename and record link. The download panel showed the completed entry.
- The Tampermonkey settings entry opened the settings panel. Switching to English showed **Downloads** and **Show like count**; switching back to auto restored Chinese. Saving reported success.
- The same build ran on the signed-out hot feed at `https://weibo.com/newlogin?tabtype=weibo&gid=102803&openLoginLayer=0`. Feed pages are now detected from rendered posts (`article`) instead of a route list, and the dock appeared.
- A public post detail page, `https://weibo.com/7736490820/RtNbmDSRd`, also gained the dock and a `1/4` gallery preview without any route change.
- Hovering focus-cropped thumbnails (`img[class*="_focusImg_"]`) opened their galleries at the hovered photo: the first of six opened `1/6`, the third opened `3/6`, and Ctrl+wheel advanced to `4/6`. The preview showed the post's like count.
- Hovering a video cover left the preview closed.
- A synthetic tile matching Weibo's animated-GIF markup (placeholder `img.woo-picture-img` plus a `_customPoster_` GIF in the slot) opened the preview at `1/1` and loaded the `/large/` GIF at its natural size. Live tiles use the same poster structure and now reach the gallery too.
- A synthetic tile matching the autoplaying-GIF markup (`video[poster]` with `label=gif_mp4` and a GIF poster) opened the preview at `1/1` and loaded the `/large/` GIF poster at `800×450` while the native video kept playing.
- SPA navigation from the album tab to the signed-out feed tab removed the posts and hid the dock; returning to the album tab restored it once the grid rendered.
- Opening `https://weibo.com/mygroups?gid=110006594477718` while signed out redirected to the hot feed, where the dock and previews worked. The group feed itself is behind the login wall.

## Not covered

- The signed-in home feed, group feed, and profile feed are behind a login wall.
- A real animated-GIF post was not present in the signed-out feed. The hover fix was checked with a tile mirroring Weibo's GIF markup, and the payload variant selection has a unit test.
- No public album sample with a Live photo was found among the checked profiles, so Live playback and cover fallback were not exercised live.
- The checks used direct injection with stubbed Tampermonkey APIs rather than a real Tampermonkey installation.
- Pixiv and X live checks were limited to their automated tests and the Pixiv regression script.
