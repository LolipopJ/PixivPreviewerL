# AGENTS.md

This pnpm workspace maintains Tampermonkey userscripts for Pixiv, X, and Weibo on Chrome 107 and newer. See the [workspace README](README.md) for platform scope and releases.

## Repository layout

- `apps/pixiv/src/` contains Pixiv platform adapters over `@previewer/core` plus Pixiv-specific jQuery features (`sort*.ts`, `local-tags.ts`, `ugoira-player.ts`), IndexedDB cache, and services. The [Pixiv README](apps/pixiv/README.md) covers scope, settings, and cache limits.
- `apps/x/src/` contains X photo gallery adapters, GraphQL tweet indexing, and X-specific settings, filtering, and translations.
- `apps/weibo/src/` contains desktop Weibo route and media parsing, passive JSON indexing, Live photo rendering, and the native floating-panel mount. The [Weibo README](apps/weibo/README.md) covers supported pages and behavior.
- `packages/core/src/` contains shared Shadow DOM UI and Dock, preview, downloads, settings, localization, favorite filtering, and browser utilities. Keep Core free of runtime dependencies and record core changes in `packages/core/CHANGELOG.md` and `packages/core/CHANGELOG.zh.md`.
- `apps/<app>/tsdown.config.ts` holds each userscript’s build config and metadata banner. Each app owns its `CHANGELOG.md`, `CHANGELOG.zh.md`, and `dist/` output. The root `package.json` owns the shared version.
- `scripts/release.mjs` and `.github/workflows/release.yml` release all userscripts together.

## Checks

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm --filter pixiv-previewer-l verify:regression
```

Run the relevant lint checks on touched files. Build any userscript with `pnpm --filter <package-name> run build --out-dir <temporary-directory>` during development. Verify the touched app in Chrome with Tampermonkey on the live site and report which browser checks were exercised.

## Build and release

- Build userscripts with tsdown targeting `chrome107`, using CJS and `minify: false`. Keep each result a single userscript file. Update metadata in the app’s tsdown banner and add grants there for any additional Tampermonkey API.
- Run the Release workflow from the default branch. It assigns a shared `YYYY.MDD.N` version in Asia/Shanghai, updates the root manifest and changed changelogs (`packages/core/CHANGELOG.md`, `packages/core/CHANGELOG.zh.md`, `apps/*/CHANGELOG.md`, and `apps/*/CHANGELOG.zh.md`), and publishes all userscripts under one `v<version>` tag with `@previewer/core` notes at the top, explicit markers for apps without app-specific changes, and Chinese release notes appended below. Move shipped entries from `Unreleased` to `## [<version>] - YYYY-MM-DD` and keep comparison links up to date.
- Name each tracked dist file `<package-name>.user.js`. Generate the distributables with tsdown for releases or when requested. The shared version also drives the Pixiv upgrade dialog.
- Declare Pixiv build-time values such as `VERSION` and `BUG_REPORT_PAGE` in its tsdown `env`.

## Conventions

- Use strict TypeScript with ESM and `verbatimModuleSyntax`. Use `import type` for type-only imports and extensionless relative TypeScript imports. Follow simple-import-sort, Prettier, and LF line endings.
- Keep jQuery types and globals in `apps/pixiv`. Match existing jQuery usage in Pixiv-specific modules (`sort*.ts`, `local-tags.ts`, `ugoira-player.ts`), keep shared adapters (`adapters/*.ts`, `upgrade-notice.ts`, `artwork-link.ts`, `utils/dom.ts`) free of jQuery, and assemble Core modules explicitly.
- Keep userscript UI strings in the relevant i18n module. Follow the site language by default and fall back to English. Match surrounding comments and reserve comments for behavior or platform quirks that need explanation.
- Use per-record download keys and browser locks for shared downloads. Keep GM writes idempotent. The X interceptor observes timeline JSON in memory, leaving page request results intact.
- Prefer stable platform selectors. Handle missing or changed markup using the app’s logger.
- Follow Conventional Commits and use `release v<version>` for release commits.
- After coding tasks, use the `caveman-commit` skill to suggest an English Conventional Commit message. Stage or commit only when explicitly requested.

### Pixiv

- Keep `@match` limited to `www.pixiv.net`. Use `services/request.ts` for Pixiv requests and retain the existing referer policy, cache, and `requestWithRetry`. Bound parallel requests and delay retries to respect Pixiv rate limits.
- Update the cache constants and both Pixiv README tables together. For IndexedDB schema changes, increment `INDEX_DB_VERSION` and update its comment about cache recreation.
- Keep `g_defaultSettings` and `GlobalSettings` in sync. Preserve `//#region` blocks and `g_` naming in the Pixiv entry point.
- Keep Pixiv credentials outside scripts, storage, output, and repository files. Keep local Serena cache and project settings out of Git.

## Docs

Update English and Chinese app READMEs when a feature, setting, cache policy, or compatibility statement changes. Record each completed code change under `Unreleased` in both the English and Chinese changelogs of the affected package or app (`packages/core/CHANGELOG.md` + `packages/core/CHANGELOG.zh.md`, or `apps/*/CHANGELOG.md` + `apps/*/CHANGELOG.zh.md`) using the appropriate Keep a Changelog category. Use the root READMEs only for shared workspace instructions.
