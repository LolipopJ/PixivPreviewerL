import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const artifacts = new Map([
  ["pixiv", "pixiv-previewer-l.user.js"],
  ["x", "x-previewer.user.js"],
  ["weibo", "weibo-previewer.user.js"],
]);
const { values } = parseArgs({
  options: {
    app: { type: "string" },
    version: { type: "string" },
    "dry-run": { type: "boolean" },
    verify: { type: "boolean" },
  },
});
const app = values.app;
const artifact = artifacts.get(app);
if (!artifact) throw new Error("Set --app to pixiv, x, or weibo.");

const version = (values.version ?? "").trim().replace(/^v/i, "");
const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
if (!stableVersion.test(version)) {
  throw new Error("Set --version to a stable version such as 1.10.3.");
}

const packageFile = "apps/" + app + "/package.json";
const changelogFile = "apps/" + app + "/CHANGELOG.md";
const userscript = "apps/" + app + "/dist/" + artifact;
const tag = app + "-v" + version;
const data = JSON.parse(readFileSync(packageFile, "utf8"));
const repo = data.repository.url.replace(/^git\+/, "").replace(/\.git$/, "");
const current = data.version;
const resume = version === current;

function git(...args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function isNewer() {
  const currentParts = current.split(".").map(BigInt);
  for (const [index, part] of version.split(".").map(BigInt).entries()) {
    if (part !== currentParts[index]) return part > currentParts[index];
  }
  return false;
}

function notesFor(changelog, heading) {
  const section = changelog
    .split(/^## /m)
    .find((entry) => entry.startsWith(heading));
  if (!section)
    throw new Error("Missing " + heading.trim() + " in " + changelogFile);
  return section.slice(section.indexOf("\n") + 1).trim();
}

if (values.verify) {
  const header = readFileSync(userscript, "utf8").split(
    "// ==/UserScript=="
  )[0];
  const builtVersion = /^\/\/\s+@version\s+(\S+)/m.exec(header)?.[1];
  const stamp = builtVersion?.slice(version.length);
  const validVersion =
    app === "pixiv"
      ? builtVersion?.startsWith(version) && /^-\d{8}$/.test(stamp)
      : builtVersion === version;
  const rawPath = "/" + userscript;
  const paths = Array.from(
    header.matchAll(/^\/\/\s+@(updateURL|downloadURL)\s+(\S+)/gm),
    (match) => match[2]
  );
  if (
    data.version !== version ||
    !validVersion ||
    paths.length !== 2 ||
    paths.some(
      (url) =>
        new URL(url).hostname !== "raw.githubusercontent.com" ||
        !new URL(url).pathname.endsWith(rawPath)
    )
  ) {
    throw new Error("Unexpected version or update URLs in " + userscript);
  }
  console.log("Verified " + userscript + " for " + tag);
  process.exit(0);
}

let notes;
let revisedChangelog;
const branch = process.env.GITHUB_REF_NAME || git("branch", "--show-current");
const tagRef = "refs/tags/" + tag;

if (resume) {
  try {
    git("merge-base", "--is-ancestor", tagRef + "^{commit}", "HEAD");
  } catch {
    throw new Error("Retry requires " + tag + " to be on the release branch.");
  }
  notes = notesFor(
    git("show", tagRef + ":" + changelogFile),
    "[" + version + "] - "
  );
} else {
  if (!isNewer())
    throw new Error("Version must be newer than " + current + ".");
  if (git("tag", "--list", tag)) throw new Error("Tag already exists: " + tag);
  const changelog = readFileSync(changelogFile, "utf8");
  const unreleasedLink = /^\[unreleased\]: .+$/im;
  if (!unreleasedLink.test(changelog))
    throw new Error("Missing [unreleased] link in " + changelogFile);
  notes = notesFor(changelog, "[Unreleased]\n");
  const date = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Shanghai",
  });
  const previousTag = app + "-v" + current;
  const prior =
    git("tag", "--list", previousTag) ||
    (app === "pixiv" ? git("tag", "--list", current) : "");
  const releasedLink = prior
    ? repo + "/compare/" + prior + "..." + tag
    : repo + "/releases/tag/" + tag;
  revisedChangelog = changelog
    .replace(
      "## [Unreleased]\n",
      "## [Unreleased]\n\n## [" + version + "] - " + date + "\n"
    )
    .replace(
      unreleasedLink,
      "[unreleased]: " +
        repo +
        "/compare/" +
        tag +
        "..." +
        branch +
        "\n[" +
        version +
        "]: " +
        releasedLink
    );
}

const plan = {
  app,
  packageName: data.name,
  current,
  version,
  packageFile,
  changelogFile,
  userscript,
  tag,
  resume,
};
if (values["dry-run"]) {
  console.log(JSON.stringify(plan, null, 2));
  process.exit(0);
}

if (!resume) {
  data.version = version;
  writeFileSync(packageFile, JSON.stringify(data, null, 2) + "\n");
  writeFileSync(changelogFile, revisedChangelog);
}
if (process.env.RUNNER_TEMP && process.env.GITHUB_OUTPUT) {
  writeFileSync(
    join(process.env.RUNNER_TEMP, "release-notes.md"),
    notes ? notes + "\n" : ""
  );
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    Object.entries(plan)
      .map(([key, value]) => key + "=" + value + "\n")
      .join("")
  );
}
console.log("Prepared " + tag);
