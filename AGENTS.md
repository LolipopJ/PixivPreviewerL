# AGENTS.md

This pnpm workspace maintains Tampermonkey userscripts for Pixiv, X, and Weibo on Chrome 107 and newer. See the [workspace README](README.md) for platform scope and releases.

## Repository layout

- `apps/pixiv/src/` contains Pixiv platform adapters over `@previewer/core` plus Pixiv-specific jQuery features (`sort*.ts`, `local-tags.ts`, `ugoira-player.ts`), IndexedDB cache, and services. The [Pixiv README](apps/pixiv/README.md) covers scope, settings, and cache limits.
- `apps/x/src/` contains X photo gallery adapters, GraphQL tweet indexing, and X-specific settings, filtering, and translations.
- `apps/weibo/src/` contains desktop Weibo route and media parsing, passive JSON indexing, Live photo rendering, and the native floating-panel mount. The [Weibo README](apps/weibo/README.md) covers supported pages and behavior.
- `packages/core/src/` contains shared Shadow DOM UI and Dock, preview, downloads, settings, localization, favorite filtering, and browser utilities. Keep Core free of runtime dependencies.
- `apps/<app>/tsdown.config.ts` holds each userscript’s build config and metadata banner. Each app owns its version, `CHANGELOG.md`, and `dist/` output.
- `scripts/release.mjs` and `.github/workflows/release.yml` release one app at a time. `docs/` holds Pixiv README images.

## Checks

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm --filter pixiv-previewer-l verify:regression
```

Run the relevant lint checks on touched files. Build any userscript with `pnpm --filter <package-name> run build --out-dir <temporary-directory>` during development. Follow the [Tampermonkey checklist](README.md#tampermonkey-acceptance) for live verification and report which browser checks were exercised.

## Build and release

- Build userscripts with tsdown targeting `chrome107`, using CJS and `minify: false`. Keep each result a single userscript file. Update metadata in the app’s tsdown banner and add grants there for any additional Tampermonkey API.
- Use the workflow’s `app` and `version` inputs. A release updates the chosen app’s package version, changelog, and distributable and creates an `<app>-v<version>` tag. Move shipped entries from `Unreleased` to `## [x.y.z] - YYYY-MM-DD` and keep comparison links up to date.
- The Pixiv dist file is tracked. Rebuild it for releases or when requested and generate all distributables with tsdown. The Pixiv version also drives the upgrade dialog.
- Declare Pixiv build-time values such as `VERSION` and `BUG_REPORT_PAGE` in its tsdown `env`.

## Conventions

- Use strict TypeScript with ESM and `verbatimModuleSyntax`. Use `import type` for type-only imports and extensionless relative TypeScript imports. Follow simple-import-sort, Prettier, and LF line endings.
- Keep jQuery types and globals in `apps/pixiv`. Match existing jQuery usage in Pixiv-specific modules (`sort*.ts`, `local-tags.ts`, `ugoira-player.ts`), keep shared adapters (`adapters/*.ts`, `upgrade-notice.ts`, `artwork-link.ts`, `utils/dom.ts`) free of jQuery, and assemble Core modules explicitly.
- Keep userscript UI strings in the relevant i18n module. Follow the site language by default and fall back to English. Match surrounding comments and reserve comments for behavior or platform quirks that need explanation.
- Use per-record download keys and browser locks for shared downloads. Keep GM writes idempotent. The X interceptor observes timeline JSON in memory, leaving page request results intact.
- Prefer stable platform selectors. Handle missing or changed markup using the app’s logger.
- Follow Conventional Commits and use `release <app>-v<version>` for release commits.

### Pixiv

- Keep `@match` limited to `www.pixiv.net`. Use `services/request.ts` for Pixiv requests and retain the existing referer policy, cache, and `requestWithRetry`. Bound parallel requests and delay retries to respect Pixiv rate limits.
- Update the cache constants and both Pixiv README tables together. For IndexedDB schema changes, increment `INDEX_DB_VERSION` and update its comment about cache recreation.
- Keep `g_defaultSettings` and `GlobalSettings` in sync. Preserve `//#region` blocks and `g_` naming in the Pixiv entry point.
- Keep Pixiv credentials outside scripts, storage, output, and repository files. Keep local Serena cache and project settings out of Git.

## Docs

Update English and Chinese app READMEs when a feature, setting, cache policy, or compatibility statement changes. Record each completed code change under `Unreleased` in its app changelog using the appropriate Keep a Changelog category. Use the root READMEs only for shared workspace instructions.
