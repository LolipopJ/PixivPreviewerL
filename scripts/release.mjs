import { execFileSync } from "node:child_process";
import { appendFileSync, globSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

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

export function formatReleaseNotes(coreEntry, appEntries) {
  const hasAnyNotes =
    Boolean(coreEntry.notes) || appEntries.some(({ notes }) => notes);
  if (!hasAnyNotes) return "";

  const emptyAppNote = coreEntry.notes
    ? `_No app-specific changes (includes \`${coreEntry.name}\` updates)._`
    : "_No changes in this release._";
  const sections = [];
  if (coreEntry.notes) {
    sections.push(`## ${coreEntry.name}\n\n${coreEntry.notes}\n`);
  }
  for (const { name, notes } of appEntries) {
    sections.push(`## ${name}\n\n${notes || emptyAppNote}\n`);
  }
  return sections.join("\n");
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

  const corePackage = "packages/core/package.json";
  const core = {
    name: JSON.parse(readReleaseFile(corePackage)).name,
    changelog: "packages/core/CHANGELOG.md",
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
  const unreleasedLink = /^\[unreleased\]: .+$/im;

  function prepareChange({ name, changelog }) {
    const source = readReleaseFile(changelog);
    const heading = resume ? `[${version}] - ` : "[Unreleased]\n";
    const notes = notesFor(source, heading, changelog, { optional: resume });
    if (resume) return { name, changelog, notes };
    if (!unreleasedLink.test(source)) {
      throw new Error(`Missing [unreleased] link in ${changelog}`);
    }
    if (!notes) return { name, changelog, notes };
    const contents = source
      .replace(
        "## [Unreleased]\n",
        `## [Unreleased]\n\n## [${version}] - ${date}\n`
      )
      .replace(
        unreleasedLink,
        `[unreleased]: ${repo}/compare/${tag}...${branch}\n[${version}]: ${releasedLink}`
      );
    return { name, changelog, notes, contents };
  }

  const coreChange = prepareChange(core);
  const appChanges = apps.map(prepareChange);
  const allChanges = [coreChange, ...appChanges];

  const plan = {
    version,
    tag,
    resume,
    latest: !resume || version === workspace.version,
    userscripts: apps.map(({ userscript }) => userscript),
    files: [
      packageFile,
      ...allChanges
        .filter(({ contents }) => contents)
        .map(({ changelog }) => changelog),
      ...apps.map(({ userscript }) => userscript),
    ],
  };
  if (values["dry-run"]) {
    console.log(JSON.stringify(plan, null, 2));
    process.exit(0);
  }

  if (!resume) {
    for (const { changelog, contents } of allChanges) {
      if (contents) writeFileSync(changelog, contents);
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
