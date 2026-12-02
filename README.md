# Previewer userscripts

[简体中文](README.zh.md)

These Tampermonkey userscripts run on Chrome 107 and newer.

| App               | Features                                                                                                  | Documentation                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Pixiv Previewer L | Hover previews for illustrations, manga, and Ugoira, bookmark sorting, original downloads, and local tags | [Pixiv README](apps/pixiv/README.md) · [Changelog](apps/pixiv/CHANGELOG.md) |
| XPreviewer        | Original photo galleries, like counts, on-demand filtering of liked posts, and download management        | [X README](apps/x/README.md) · [Changelog](apps/x/CHANGELOG.md)             |

## Workspace

`apps/pixiv` and `apps/x` each own their userscript source, settings, metadata, and release files. `packages/core` supplies the Shadow DOM host, preview engine, download manager, settings, localization, and favorite filter used by X.

The next stages are to adopt Core in Pixiv, add a Weibo app, and display post hashtags in the preview.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm --filter pixiv-previewer-l verify:regression
```

Run `pnpm build` to build both userscripts. To check a build temporarily, run `pnpm --filter x-previewer run build --out-dir <temporary-directory>`. Use the Pixiv package name `pixiv-previewer-l` for its build.

## Release

From the default branch, open **Actions → Release → Run workflow**, select `pixiv` or `x`, and enter the next version. The workflow updates the selected app’s package and changelog, builds and verifies its userscript, and publishes an app-specific tag such as `pixiv-v1.10.3` or `x-v0.1.1`. Tampermonkey update URLs point to each app’s file in `apps/<app>/dist/`. If GitHub Release publication fails after the tag is pushed, rerun the workflow with the same app and version.

```sh
node scripts/release.mjs --app x --version 0.1.1 --dry-run
```

## Tampermonkey acceptance

Install the locally built userscripts in Tampermonkey on Chrome and check the following on the live sites.

- On the X home timeline and a profile’s `/media` tab, hover a multi-photo post. Check original images, pagination, Ctrl/Meta, and long press without link navigation.
- Preview a liked post with like counts enabled. Check the filled heart and count, then turn counts off in Settings and confirm the badge disappears.
- Open X Settings in two tabs. Save a change in one while keeping an unsaved edit in the other. Check that the second tab keeps its edit and adopts the saved setting.
- Start an original download on X. Check steady progress past 30 seconds, timeout after 30 seconds without new bytes, and retry from another tab.
- On an X `/media` tab, run **Hide liked posts**, scroll to load more tiles, then run it again. Check that new liked tiles are hidden on the second click and previously hidden tiles stay hidden. Navigate away and check that the filter button disappears.
- Open a `pbs.twimg.com/media/…` image directly. Check preview and Settings and confirm that the download and filter buttons are hidden.
- On Pixiv, check illustration, manga, and Ugoira previews, bookmark sorting, original downloads, hidden favorites, local tags, and the settings panel.
