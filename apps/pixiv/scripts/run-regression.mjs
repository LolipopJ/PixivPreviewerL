import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import svg from "rollup-plugin-svg";
import { build } from "tsdown";

const outDir = await mkdtemp(join(tmpdir(), "pixiv-regression-"));
const entryFileNames = "verify-regression.mjs";

try {
  await build({
    config: false,
    entry: ["scripts/verify-regression.ts"],
    outDir,
    format: "esm",
    platform: "node",
    target: "node24",
    deps: {
      alwaysBundle: [/^@previewer\/core/, "@bbrc-studios/gifenc", "fflate"],
    },
    dts: false,
    logLevel: "warn",
    outputOptions: { codeSplitting: false, entryFileNames },
    plugins: [svg()],
  });
  execFileSync(process.execPath, [join(outDir, entryFileNames)], {
    stdio: "inherit",
  });
} finally {
  await rm(outDir, { recursive: true, force: true });
}
