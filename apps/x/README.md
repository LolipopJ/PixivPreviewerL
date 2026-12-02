# XPreviewer

[简体中文](README.zh.md) · [Changelog](CHANGELOG.md)

XPreviewer is a Tampermonkey userscript for Chrome 107 and newer. It supports X, Twitter, mobile Twitter, and direct `pbs.twimg.com/media/` image pages.

[Install XPreviewer](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/x/dist/x-previewer.user.js)

- Hover over a post photo to see the original gallery. Use the wheel, arrows, or image click to turn pages. Hold Ctrl/Meta or long-press the thumbnail to use the preview controls.
- The preview can show the like count and whether you liked the post. Open **Settings** in the Tampermonkey menu to change the display, language, and preview timings.
- Use the preview download button to save the original. The download button at the bottom right opens the cross-tab list with progress, cancellation, and retries.
- On a profile’s `/media` page, click **Hide liked posts** to hide currently loaded likes. Click it again after scrolling to apply the filter to newly loaded posts.

## Development

From the repository root, run `pnpm --filter x-previewer test` for the photo and timeline tests, or `pnpm --filter x-previewer run build` to generate the userscript. See the [release workflow](../../README.md#release) and the [Tampermonkey checklist](../../README.md#tampermonkey-acceptance).
