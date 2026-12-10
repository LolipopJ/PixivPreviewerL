# Previewer userscripts

[简体中文](README.zh.md)

These userscripts require Chrome 107 or newer.

| App                                                         | Features                                                                                                  | Documentation                                                         |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [Pixiv Previewer](https://greasyfork.org/en/scripts/533844) | Hover previews for illustrations, manga, and Ugoira, bookmark sorting, original downloads, and local tags | [README](apps/pixiv/README.md) · [Changelog](apps/pixiv/CHANGELOG.md) |
| [X Previewer](https://greasyfork.org/en/scripts/608992)     | Original photo galleries, like counts, on-demand filtering of liked posts, and download management        | [README](apps/x/README.md) · [Changelog](apps/x/CHANGELOG.md)         |
| [Weibo Previewer](https://greasyfork.org/en/scripts/608994) | Original photo and Live photo previews, current-page downloads, and native floating shortcuts             | [README](apps/weibo/README.md) · [Changelog](apps/weibo/CHANGELOG.md) |

## Workspace

`apps/pixiv`, `apps/x`, and `apps/weibo` each own their userscript source, settings, metadata, and release files. `packages/core` ([changelog](packages/core/CHANGELOG.md)) supplies the Shadow DOM host and dock, preview engine, download manager, settings store/panel, localization, favorite filter, and network/browser utilities used by all three apps.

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

Run `pnpm build` to build all userscripts. To check a build temporarily, run `pnpm --filter x-previewer run build --no-clean --out-dir <temporary-directory>`. Use the package names `pixiv-previewer-l` and `weibo-previewer` for the other builds.

## Release

From the default branch, open **Actions → Release → Run workflow**. The workflow updates the root `package.json` and changed changelogs (`packages/core` and `apps/*`), builds and verifies all userscripts, and publishes them as assets of a single GitHub Release. Both English and Chinese changelogs (`CHANGELOG.md` and `CHANGELOG.zh.md`) are updated together; when `@previewer/core` has changes, its release notes appear at the top of the GitHub Release, apps without app-specific changes are marked accordingly, and Chinese release notes are appended below. Tampermonkey update URLs point to each app’s file in `apps/<app>/dist/`.

Versions follow `YYYY.MDD.N` in the Asia/Shanghai time zone. Combine the month and two-digit day into one number, such as `105` for January 5. `N` starts at 0 each day. For example, `v2026.1204.0` is the first release on December 4, 2026, and `v2026.1204.1` is the second. If publishing fails after the tag is pushed, rerun the same workflow run to finish publishing that version.

```sh
node scripts/release.mjs --dry-run
```
