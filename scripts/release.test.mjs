import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatReleaseNotes, prepareChangelog } from "./release.mjs";

describe("prepareChangelog", () => {
  const sampleZh = `# 更新日志

## [Unreleased]

### 新增

- 新增中文更新日志支持。

## [2026.1209.0] - 2026-12-09

### 修复

- 修复问题。

[unreleased]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1209.0...master
[2026.1209.0]: https://github.com/LolipopJ/PixivPreviewerL/releases/tag/v2026.1209.0
`;

  it("moves Unreleased entries to a dated version and updates comparison links", () => {
    const result = prepareChangelog(sampleZh, {
      file: "apps/pixiv/CHANGELOG.zh.md",
      version: "2026.1210.0",
      date: "2026-12-10",
      repo: "https://github.com/LolipopJ/PixivPreviewerL",
      branch: "master",
      releasedLink:
        "https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1209.0...v2026.1210.0",
      tag: "v2026.1210.0",
    });

    assert.equal(result.notes, "### 新增\n\n- 新增中文更新日志支持。");
    assert.ok(
      result.contents.includes(
        "## [Unreleased]\n\n## [2026.1210.0] - 2026-12-10\n\n### 新增"
      )
    );
    assert.ok(
      result.contents.includes(
        "[unreleased]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1210.0...master\n[2026.1210.0]: https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1209.0...v2026.1210.0"
      )
    );
  });

  it("skips writing when Unreleased is empty", () => {
    const emptyZh = sampleZh.replace(
      "### 新增\n\n- 新增中文更新日志支持。\n\n",
      ""
    );
    const result = prepareChangelog(emptyZh, {
      file: "apps/pixiv/CHANGELOG.zh.md",
      version: "2026.1210.0",
      date: "2026-12-10",
      repo: "https://github.com/LolipopJ/PixivPreviewerL",
      branch: "master",
      releasedLink:
        "https://github.com/LolipopJ/PixivPreviewerL/compare/v2026.1209.0...v2026.1210.0",
      tag: "v2026.1210.0",
    });

    assert.equal(result.notes, "");
    assert.equal(result.contents, undefined);
  });

  it("reads shipped version notes on resume", () => {
    const result = prepareChangelog(sampleZh, {
      file: "apps/pixiv/CHANGELOG.zh.md",
      version: "2026.1209.0",
      date: "2026-12-09",
      repo: "https://github.com/LolipopJ/PixivPreviewerL",
      branch: "master",
      releasedLink:
        "https://github.com/LolipopJ/PixivPreviewerL/releases/tag/v2026.1209.0",
      tag: "v2026.1209.0",
      resume: true,
    });

    assert.equal(result.notes, "### 修复\n\n- 修复问题。");
    assert.equal(result.contents, undefined);
  });
});

describe("formatReleaseNotes", () => {
  it("appends Chinese release notes below English release notes", () => {
    const output = formatReleaseNotes(
      {
        name: "@previewer/core",
        notes: "### Added\n\n- Shared feature.",
        notesZh: "### 新增\n\n- 共用功能。",
      },
      [
        {
          name: "pixiv-previewer-l",
          notes: "### Fixed\n\n- Fix Pixiv bug.",
          notesZh: "### 修复\n\n- 修复 Pixiv 问题。",
        },
        {
          name: "weibo-previewer",
          notes: "",
          notesZh: "",
        },
      ]
    );

    assert.equal(
      output,
      `## @previewer/core

### Added

- Shared feature.

## pixiv-previewer-l

### Fixed

- Fix Pixiv bug.

## weibo-previewer

_No app-specific changes (includes \`@previewer/core\` updates)._

---

# 中文更新日志

## @previewer/core

### 新增

- 共用功能。

## pixiv-previewer-l

### 修复

- 修复 Pixiv 问题。

## weibo-previewer

_无应用独立变更（包含 \`@previewer/core\` 更新）。_
`
    );
  });

  it("omits Chinese section when no Chinese notes exist", () => {
    const output = formatReleaseNotes(
      { name: "@previewer/core", notes: "", notesZh: "" },
      [{ name: "pixiv-previewer-l", notes: "### Fixed\n\n- Bug.", notesZh: "" }]
    );

    assert.equal(output, "## pixiv-previewer-l\n\n### Fixed\n\n- Bug.\n");
  });

  it("returns empty string when neither language has notes", () => {
    const output = formatReleaseNotes(
      { name: "@previewer/core", notes: "", notesZh: "" },
      [{ name: "pixiv-previewer-l", notes: "", notesZh: "" }]
    );

    assert.equal(output, "");
  });
});
