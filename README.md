# Previewer userscripts

[简体中文](README.zh.md)

These userscripts require Chrome 107 or newer.

| App               | Features                                                                                                  | Documentation                                                               |
| ----------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Pixiv Previewer L | Hover previews for illustrations, manga, and Ugoira, bookmark sorting, original downloads, and local tags | [Pixiv README](apps/pixiv/README.md) · [Changelog](apps/pixiv/CHANGELOG.md) |
| XPreviewer        | Original photo galleries, like counts, on-demand filtering of liked posts, and download management        | [X README](apps/x/README.md) · [Changelog](apps/x/CHANGELOG.md)             |

## Workspace

`apps/pixiv` and `apps/x` each own their userscript source, settings, metadata, and release files. `packages/core` supplies the Shadow DOM host and dock, preview engine, download manager, settings store/panel, localization, favorite filter, and network/browser utilities used by both Pixiv and X.

The next stages are to add a Weibo app and display post hashtags in the preview.

Use Node.js 24 and pnpm 12 for workspace development.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm --filter pixiv-previewer-l verify:regression
```

Installing dependencies sets up the Husky pre-commit hook. It runs lint-staged to fix ESLint issues in staged JavaScript and TypeScript and format staged files supported by Prettier.

Run `pnpm build` to build both userscripts. To check a build temporarily, run `pnpm --filter x-previewer run build --no-clean --out-dir <temporary-directory>`. Use the Pixiv package name `pixiv-previewer-l` for its build.

## Release

From the default branch, open **Actions → Release → Run workflow**, select `pixiv` or `x`, and enter the next version. The workflow updates the selected app’s package and changelog, builds and verifies its userscript, and publishes an app-specific tag such as `pixiv-v1.10.3` or `x-v0.1.1`. Tampermonkey update URLs point to each app’s file in `apps/<app>/dist/`. If GitHub Release publication fails after the tag is pushed, rerun the workflow with the same app and version.

```sh
node scripts/release.mjs --app x --version 0.1.1 --dry-run
```
