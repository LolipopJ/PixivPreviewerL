import { execFileSync } from "node:child_process";
import { appendFileSync, globSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

const UNRELEASED_LINK = /^\[unreleased\]: .+$/im;

export function notesFor(changelog, heading, file, { optional = false } = {}) {
  const section = changelog
    .split(/^(?:## |\[unreleased\]: )/im)
    .find((entry) => entry.startsWith(heading));
  if (!section) {
    if (optional) return "";
    throw new Error(`Missing ${heading.trim()} in ${file}`);
  }
  const newline = section.indexOf("\n");
  return newline === -1 ? "" : section.slice(newline + 1).trim();
}

export function prepareChangelog(
  source,
  { file, version, date, repo, branch, releasedLink, tag, resume = false }
) {
  if (!source) return { changelog: file, notes: "" };
  const heading = resume ? `[${version}] - ` : "[Unreleased]\n";
  const notes = notesFor(source, heading, file, { optional: resume });
  if (resume) return { changelog: file, notes };
  if (!UNRELEASED_LINK.test(source)) {
    throw new Error(`Missing [unreleased] link in ${file}`);
  }
  if (!notes) return { changelog: file, notes };
  const contents = source
    .replace(
      "## [Unreleased]\n",
      `## [Unreleased]\n\n## [${version}] - ${date}\n`
    )
    .replace(
      UNRELEASED_LINK,
      `[unreleased]: ${repo}/compare/${tag}...${branch}\n[${version}]: ${releasedLink}`
    );
  return { changelog: file, notes, contents };
}

function formatLocaleNotes(
  coreEntry,
  appEntries,
  { field, emptyWithCore, emptyWithoutCore }
) {
  const coreNotes = coreEntry[field] ?? "";
  const hasAnyNotes =
    Boolean(coreNotes) || appEntries.some((entry) => Boolean(entry[field]));
  if (!hasAnyNotes) return "";

  const emptyAppNote = coreNotes ? emptyWithCore : emptyWithoutCore;
  const sections = [];
  if (coreNotes) {
    sections.push(`## ${coreEntry.name}\n\n${coreNotes}\n`);
  }
  for (const entry of appEntries) {
    sections.push(`## ${entry.name}\n\n${entry[field] || emptyAppNote}\n`);
  }
  return sections.join("\n");
}

export function formatReleaseNotes(coreEntry, appEntries) {
  const enNotes = formatLocaleNotes(coreEntry, appEntries, {
    field: "notes",
    emptyWithCore: `_No app-specific changes (includes \`${coreEntry.name}\` updates)._`,
    emptyWithoutCore: "_No changes in this release._",
  });
  const zhNotes = formatLocaleNotes(coreEntry, appEntries, {
    field: "notesZh",
    emptyWithCore: `_无应用独立变更（包含 \`${coreEntry.name}\` 更新）。_`,
    emptyWithoutCore: "_此版本无变更。_",
  });
  if (enNotes && zhNotes) {
    return `${enNotes}\n---\n\n# 中文更新日志\n\n${zhNotes}`;
  }
  if (zhNotes) {
    return `# 中文更新日志\n\n${zhNotes}`;
  }
  return enNotes;
}

function git(...args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function main() {
  const { values } = parseArgs({
    options: {
      "dry-run": { type: "boolean" },
      verify: { type: "boolean" },
    },
  });
  const packageFile = "package.json";
  const workspace = JSON.parse(readFileSync(packageFile, "utf8"));
  const { GITHUB_OUTPUT, GITHUB_REF_NAME, GITHUB_RUN_ID, RUNNER_TEMP } =
    process.env;
  const releaseCommit =
    !values.verify && GITHUB_RUN_ID
      ? git(
          "log",
          "-1",
          "--format=%H",
          `--grep=^GitHub-Run-Id: ${GITHUB_RUN_ID}$`
        )
      : "";
  const resume = Boolean(releaseCommit);
  const readReleaseFile = (file) =>
    resume
      ? git("show", `${releaseCommit}:${file}`)
      : readFileSync(file, "utf8");
  const readOptionalReleaseFile = (file) => {
    if (!resume) return readReleaseFile(file);
    try {
      return readReleaseFile(file);
    } catch {
      return "";
    }
  };

  const corePackage = "packages/core/package.json";
  const core = {
    name: JSON.parse(readReleaseFile(corePackage)).name,
    changelog: "packages/core/CHANGELOG.md",
    changelogZh: "packages/core/CHANGELOG.zh.md",
  };

  const appPackages = resume
    ? git("ls-tree", "-rz", "--name-only", releaseCommit, "--", "apps")
        .split("\0")
        .filter((file) => /^apps\/[^/]+\/package\.json$/.test(file))
    : globSync("apps/*/package.json");
  const apps = appPackages.sort().map((file) => {
    const { name } = JSON.parse(readReleaseFile(file));
    const dir = dirname(file).replaceAll("\\", "/");
    return {
      name,
      changelog: `${dir}/CHANGELOG.md`,
      changelogZh: `${dir}/CHANGELOG.zh.md`,
      userscript: `${dir}/dist/${name}.user.js`,
    };
  });
  if (!apps.length) throw new Error("No userscripts found in apps/.");

  if (values.verify) {
    for (const { userscript } of apps) {
      const header = readFileSync(userscript, "utf8").split(
        "// ==/UserScript=="
      )[0];
      const version = /^\/\/\s+@version\s+(\S+)/m.exec(header)?.[1];
      const urls = [
        ...header.matchAll(/^\/\/\s+@(updateURL|downloadURL)\s+(\S+)/gm),
      ];
      if (
        version !== workspace.version ||
        urls.length !== 2 ||
        urls[0][1] === urls[1][1] ||
        urls.some(([, , value]) => {
          const url = new URL(value);
          return (
            url.hostname !== "raw.githubusercontent.com" ||
            !url.pathname.endsWith(`/${userscript}`)
          );
        })
      ) {
        throw new Error(`Unexpected version or update URLs in ${userscript}`);
      }
      console.log(`Verified ${userscript} for v${version}`);
    }
    process.exit(0);
  }

  const date = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Shanghai",
  });
  const [year, month, day] = date.split("-");
  const dayVersion = `${year}.${Number(month + day)}`;
  const [currentYear, currentDay, currentSequence] =
    workspace.version.split(".");
  // The workspace can already have the day’s first version before it is tagged.
  const previousTag = resume
    ? ""
    : git("tag", "--list", `v${workspace.version}`);
  const sequence =
    previousTag && `${currentYear}.${currentDay}` === dayVersion
      ? Number(currentSequence) + 1
      : 0;
  const version = resume
    ? JSON.parse(readReleaseFile(packageFile)).version
    : `${dayVersion}.${sequence}`;
  const tag = `v${version}`;

  if (resume) {
    if (
      git("rev-parse", "--verify", `refs/tags/${tag}^{commit}`) !==
      releaseCommit
    ) {
      throw new Error(`Tag ${tag} must point to the release commit.`);
    }
  } else if (git("tag", "--list", tag)) {
    throw new Error(`Tag already exists: ${tag}`);
  }

  const branch = GITHUB_REF_NAME || git("branch", "--show-current");
  const repo = workspace.repository.url
    .replace(/^git\+/, "")
    .replace(/\.git$/, "");
  const releasedLink = previousTag
    ? `${repo}/compare/${previousTag}...${tag}`
    : `${repo}/releases/tag/${tag}`;

  function prepareChange({ name, changelog, changelogZh }) {
    const options = { version, date, repo, branch, releasedLink, tag, resume };
    const en = prepareChangelog(readReleaseFile(changelog), {
      ...options,
      file: changelog,
    });
    const zh = prepareChangelog(readOptionalReleaseFile(changelogZh), {
      ...options,
      file: changelogZh,
    });
    return {
      name,
      notes: en.notes,
      notesZh: zh.notes,
      updates: [en, zh].filter(({ contents }) => contents),
    };
  }

  const coreChange = prepareChange(core);
  const appChanges = apps.map(prepareChange);
  const allChanges = [coreChange, ...appChanges];
  const changelogUpdates = allChanges.flatMap(({ updates }) => updates);

  const plan = {
    version,
    tag,
    resume,
    latest: !resume || version === workspace.version,
    userscripts: apps.map(({ userscript }) => userscript),
    files: [
      packageFile,
      ...changelogUpdates.map(({ changelog }) => changelog),
      ...apps.map(({ userscript }) => userscript),
    ],
  };
  if (values["dry-run"]) {
    console.log(JSON.stringify(plan, null, 2));
    process.exit(0);
  }

  if (!resume) {
    for (const { changelog, contents } of changelogUpdates) {
      writeFileSync(changelog, contents);
    }
    workspace.version = version;
    writeFileSync(packageFile, JSON.stringify(workspace, null, 2) + "\n");
  }
  if (RUNNER_TEMP && GITHUB_OUTPUT) {
    const notes = formatReleaseNotes(coreChange, appChanges);
    writeFileSync(join(RUNNER_TEMP, "release-notes.md"), notes);
    appendFileSync(
      GITHUB_OUTPUT,
      Object.entries(plan)
        .map(
          ([key, value]) =>
            `${key}=${Array.isArray(value) ? JSON.stringify(value) : value}\n`
        )
        .join("")
    );
  }
  console.log(`Prepared ${tag}`);
}

if (import.meta.main) {
  main();
}
