# XPreviewer

[简体中文](README.zh.md) · [Changelog](CHANGELOG.md)

XPreviewer requires Chrome 107 or newer. It supports X, Twitter, mobile Twitter, and direct `pbs.twimg.com/media/` image pages.

[Install XPreviewer](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/x/dist/x-previewer.user.js)

- Hover over a post photo to see the original gallery. Hold Ctrl/Meta or long-press the thumbnail to use the preview controls. Turn pages using the wheel anywhere on the page, the arrow keys, or a click on the preview image.
- If a photo fails to load when paging through a gallery, the preview keeps the previous photo and shows a retry button.
- The preview can show the current like count, whether you liked the post, and post hashtags. Open **Settings** in the Tampermonkey menu to change the display, language, and preview timings.
- Use the preview download button to save the selected photo, including while it loads. The download button at the bottom right opens the cross-tab list with progress and cancellation. **Retry failed** works through five downloads at a time.
- On a profile’s `/media` page, click **Hide liked posts** to hide currently loaded likes. Click it again after scrolling to apply the filter to newly loaded posts.

## Development

From the repository root, run `pnpm --filter x-previewer test` for the photo and timeline tests, or `pnpm --filter x-previewer run build` to generate the userscript. See the [release workflow](../../README.md#release) and the [Tampermonkey checklist](../../README.md#tampermonkey-acceptance).
