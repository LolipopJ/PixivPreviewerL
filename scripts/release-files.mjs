import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function isNewerVersion(version, currentVersion) {
  const currentParts = currentVersion.split(".").map(BigInt);
  for (const [index, part] of version.split(".").map(BigInt).entries()) {
    if (part !== currentParts[index]) return part > currentParts[index];
  }
  return false;
}

function getNotes(changelog, heading) {
  const section = changelog
    .split(/^## /m)
    .find((entry) => entry.startsWith(heading));
  if (!section)
    throw new Error(`Missing ${heading.trim()} section in CHANGELOG.md.`);
  return section.slice(section.indexOf("\n") + 1).trim();
}

const version = (process.env.INPUT_VERSION ?? "").trim().replace(/^v/i, "");
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
  throw new Error("Enter a stable version such as 1.10.3 or v1.10.3.");
}

const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
const currentVersion = packageJson.version;
const tag = `refs/tags/${version}`;
const resume = version === currentVersion;
let notes;

if (resume) {
  try {
    execFileSync(
      "git",
      ["merge-base", "--is-ancestor", `${tag}^{commit}`, "HEAD"],
      {
        stdio: "ignore",
      }
    );
  } catch {
    throw new Error(
      `Version ${version} can only be retried if its tag is on the release branch.`
    );
  }
  const changelog = execFileSync("git", ["show", `${tag}:CHANGELOG.md`], {
    encoding: "utf8",
  });
  notes = getNotes(changelog, `[${version}] - `);
} else {
  if (!isNewerVersion(version, currentVersion)) {
    throw new Error(
      `The release version must be newer than ${currentVersion}.`
    );
  }
  if (
    execFileSync("git", ["tag", "--list", version], { encoding: "utf8" }).trim()
  ) {
    throw new Error(`Tag ${version} already exists.`);
  }

  const changelog = readFileSync("CHANGELOG.md", "utf8");
  const unreleasedLink = /^\[unreleased\]: .+$/im;
  if (!unreleasedLink.test(changelog)) {
    throw new Error("Missing [unreleased] comparison link in CHANGELOG.md.");
  }
  notes = getNotes(changelog, "[Unreleased]\n");

  const date = new Date().toLocaleDateString("sv-SE");
  const compareUrl = `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/compare`;
  const updatedChangelog = changelog
    .replace(
      "## [Unreleased]\n",
      `## [Unreleased]\n\n## [${version}] - ${date}\n`
    )
    .replace(
      unreleasedLink,
      `[unreleased]: ${compareUrl}/${version}...${process.env.GITHUB_REF_NAME}\n[${version}]: ${compareUrl}/${currentVersion}...${version}`
    );

  packageJson.version = version;
  writeFileSync("package.json", JSON.stringify(packageJson, null, 2) + "\n");
  writeFileSync("CHANGELOG.md", updatedChangelog);
}

writeFileSync(
  join(process.env.RUNNER_TEMP, "release-notes.md"),
  notes ? `${notes}\n` : ""
);
appendFileSync(
  process.env.GITHUB_OUTPUT,
  `version=${version}\nresume=${resume}\n`
);
