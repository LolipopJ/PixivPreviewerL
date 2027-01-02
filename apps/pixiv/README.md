<h3 align="center">
  <a name="readme-top"></a>
  <img src="https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/pixiv/docs/logo.jpg">
</h3>

<div align="center">
  <a href="https://greasyfork.org/en/scripts/533844">
    <img src="https://img.shields.io/badge/tampermonkey-%2300485B.svg?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Tampermonkey">
  </a>
  <a href="https://github.com/LolipopJ/PixivPreviewerL">
    <img src="https://img.shields.io/github/stars/LolipopJ/PixivPreviewerL" alt="Github">
  </a>
</div>

---

**Pixiv Previewer** | X Previewer ([GitHub](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/x/README.md) · [Tampermonkey](https://greasyfork.org/en/scripts/608992)) | Weibo Previewer ([GitHub](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/weibo/README.md) · [Tampermonkey](https://greasyfork.org/en/scripts/608994))

# Pixiv Previewer (LolipopJ Edition)

**English** | [中文](https://github.com/LolipopJ/PixivPreviewerL/blob/master/apps/pixiv/README.zh.md)

> Original project: [Ocrosoft/PixivPreviewer](https://github.com/Ocrosoft/PixivPreviewer), original userscript page: [Pixiv Previewer](https://greasyfork.org/en/scripts/30766)

As a moderate Pixiv digital hoarder, Ocrosoft/PixivPreviewer has been a huge productivity booster and one of my essential browser extensions. I forked the project, modernized its frontend tooling, and now maintain it strictly according to **my own preferences**.

![Artwork preview](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/pixiv/docs/preview.png)

😥 Because of my opinionated choices, this fork has the following trade-offs compared to the original project:

- **No novel support.** I do not use Pixiv to read novels, so novel-related features are neither developed nor maintained.
- **Fewer configuration options.** Settings for features I do not personally use are removed rather than maintained.
- **Narrower browser compatibility.** The build targets `Chrome >= 107`; compatibility with older Chrome versions or other browsers is not guaranteed.

🥰 This repository refactors the original project and focuses on the following improvements:

- **Sorting on more pages.** Adds sorting support to pages where it is useful, such as a user's bookmarked artworks and new artworks from followed artists.
- Improved development ergonomics and type safety.

🤗 In addition, I added the following features for my own workflow:

- **Metadata in the preview window.** Displays ratings, Ugoira, AI badges, and tier-colored bookmark count badges at the top-left of the preview window. Click the bookmark count badge to bookmark or unbookmark the artwork.
  ![Artwork preview with metadata](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/pixiv/docs/preview-meta.png)
- **One-handed preview mode.** Long-press the mouse button while a preview window is open to enter one-handed mode—equivalent to holding `Ctrl`/`Command`—keeping the preview open after releasing the mouse. Press `Esc` or click outside the preview window to exit.
- **Fullscreen preview mode.** While holding `Ctrl`/`Command` or in one-handed mode, press `Shift` or click the button in the top-right corner of the preview window to enter fullscreen viewing mode.
- **Clean view mode.** Hold `Alt` (`Option` on macOS) while previewing to hide the preview header and overlays and view only the image itself.
- **Long-image preview mode.** Tall vertical images open at a readable width from the top while hovering; in one-handed or fullscreen mode, scroll vertically with the mouse wheel or `↑` / `↓` keys and turn pages with `←` / `→` or by clicking the image.
- **Quick original-image download shortcut.** While the preview window is open, press `Ctrl`/`Command` + `D` to download the original image—or simply press `D` in one-handed mode.
- **Download history panel for originals and Ugoira GIFs.** Click the "Downloads" button in the bottom-right toolbar to track original-image downloads and Ugoira GIF conversion, and quickly retry downloads interrupted by network drops or closed tabs.
  ![Download history](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/pixiv/docs/download-record.png)
- **Rating-based subdirectories for original-image downloads.** When Tampermonkey's "Download Mode" is set to "Browser API", the download starts immediately; when the artwork rating is known by the time the image is saved, the file goes into the `r18` or `r18-g` subdirectory under your default downloads folder, otherwise it stays in the default downloads folder.
- **Hide favorites on the current page.** Click the "Hide favorites" button in the bottom-right toolbar to hide artworks already marked with a heart on the current page, making it easier to discover new works.
- **Local tag management.** Save and organize favorite tags locally without Pixiv's 10-tag limit for free accounts. Hover over any tag to view its details and see how many new works were added since your last visit.
  ![Local tag management](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/pixiv/docs/local-tags.png)
- **Multi-layered local caching.** By default, data is cached locally using the following policies (configurable under "Settings → Advanced settings → Cache"):

  | Data                                                      | Storage              | Default TTL   | Default Limit                                               |
  | --------------------------------------------------------- | -------------------- | ------------- | ----------------------------------------------------------- |
  | Artwork details (static fields: title, tags, page count)  | IndexedDB            | 30 days       | 5,000 entries                                               |
  | Artwork details (mutable fields: bookmark count & status) | IndexedDB            | 6 hours       | Same as above (previews tolerate up to 24 hours extra)      |
  | Image pages (preview URLs and dimensions)                 | IndexedDB            | 7 days        | 1,500 entries                                               |
  | Ugoira frames                                             | IndexedDB            | 7 days        | 20 artworks / 64 MiB                                        |
  | Tag details and Chinese translations                      | Tampermonkey storage | 30d / 7d      | 2,000 entries (evicts oldest down to `floor(capacity / 2)`) |
  | User artwork lists                                        | Session Storage      | 3 hours       | Per-tab lifecycle                                           |
  | In-memory preview metadata cache (image pages / Ugoira)   | Memory               | Page lifetime | 100 entries each                                            |
  | Decoded preview images                                    | Memory               | Page lifetime | 10 images (2× the preload window of 5 images)               |

  Details of artwork published within the last 12 hours (by default) are cached in Session Storage for reuse within the current tab session. Opening an artwork page, including through in-site navigation, invalidates its cached details. When writes exceed the artwork detail, image page, or Ugoira frame cache limit, the least recently accessed entries are removed during browser idle time.

  Right-click the Tampermonkey icon and select "Clear cache" to purge all local caches, or "Cache usage" to inspect current entry counts.

## Compatibility

Requires Chrome 107 or newer.

## Installation

To get the same experience, install the script from [PixivPreviewerL on Greasy Fork](https://greasyfork.org/en/scripts/533844), or import the prebuilt userscript [`dist/pixiv-previewer-l.user.js`](https://raw.githubusercontent.com/LolipopJ/PixivPreviewerL/master/apps/pixiv/dist/pixiv-previewer-l.user.js) directly into Tampermonkey.

[Pixiv Plus](https://greasyfork.org/en/scripts/34153) is another essential userscript in my browser. This project is designed to remain compatible with Pixiv Plus and avoids duplicating its features, so you can safely enable both scripts at the same time.

## Limitations

Because Pixiv enforces **strict API rate limits**, it is recommended to keep "Pages per sort" at the default of 2 pages to reduce the risk of triggering rate limiting.

If rate-limited, based on experience, you need to wait 120 seconds for the restriction to be lifted.

## Development

Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm --filter pixiv-previewer-l typecheck
pnpm --filter pixiv-previewer-l lint
pnpm --filter pixiv-previewer-l verify:regression
pnpm --filter pixiv-previewer-l run build
```

Edit [the Pixiv source](src/) and [userscript metadata](tsdown.config.ts) in this directory. The build writes [the Pixiv userscript](dist/pixiv-previewer-l.user.js). See the [changelog](CHANGELOG.md) and [workspace release instructions](../../README.md#release).
