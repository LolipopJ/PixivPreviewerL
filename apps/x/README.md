# XPreviewer

[简体中文](README.zh.md) · [Changelog](CHANGELOG.md)

XPreviewer requires Chrome 107 or newer. It supports X, Twitter, mobile Twitter, and direct `pbs.twimg.com/media/` image pages.

[Install XPreviewer](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/x/dist/x-previewer.user.js)

- Hover over a post photo to see the original gallery. Hold Ctrl/Meta or long-press the thumbnail to use the preview controls. Turn pages using the wheel anywhere on the page, the arrow keys, or a click on the preview image.
- If a photo fails to load when paging through a gallery, the preview keeps the previous photo and shows a retry button.
- On a profile’s `/media` page, the preview remembers the last page you viewed for each post. Other pages open the photo you hovered.
- The preview can show the current like count and whether you liked the post. Click the like count to like or unlike the post. Open **Settings** in the Tampermonkey menu to change the display, language, and preview timings.
- Use the preview download button to save the selected photo, including while it loads. The download button at the bottom right opens the cross-tab list with progress and cancellation, where each photo shows a thumbnail you can hover to preview the larger image. Downloads, including **Retry failed**, run up to five at a time.
- On a profile’s `/media` page, click **Hide liked posts** to hide currently loaded likes. Click it again after scrolling to apply the filter to newly loaded posts.
- The dock uses the same button size and right-edge alignment as Pixiv, and adds a back-to-top button that stays visible but is disabled until you scroll down.

## Development

From the repository root, run `pnpm --filter x-previewer test` for the photo and timeline tests, or `pnpm --filter x-previewer run build` to generate the userscript. See the [release workflow](../../README.md#release) and the [Tampermonkey checklist](../../README.md#tampermonkey-acceptance).
