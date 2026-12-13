import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";

import { build } from "tsdown";

let outDir;
let hideFavoritedArtworks;

before(async () => {
  outDir = await mkdtemp(join(tmpdir(), "pixiv-fav-filter-test-"));
  await build({
    config: false,
    entry: { "fav-filter": "src/adapters/fav-filter.ts" },
    outDir,
    format: "esm",
    platform: "node",
    target: "node24",
    dts: false,
    clean: false,
    logLevel: "error",
    deps: { alwaysBundle: [/^@previewer\/core/] },
  });
  ({ hideFavoritedArtworks } = await import(
    pathToFileURL(join(outDir, "fav-filter.mjs")).href
  ));
});

after(async () => {
  if (outDir) await rm(outDir, { recursive: true, force: true });
});

test("hideFavoritedArtworks batches reads before writes and skips hidden or duplicate items", () => {
  const events = [];
  const makeItem = (id, alreadyHidden = false) => {
    const item = {
      id,
      hidden: alreadyHidden,
      dataset: alreadyHidden ? { ppFavHidden: "true" } : {},
      style: {
        setProperty(prop, value, priority) {
          events.push(`write:${id}:${prop}=${value}!${priority}`);
        },
      },
    };
    return item;
  };

  const favItem = makeItem("fav1");
  const alreadyHiddenItem = makeItem("hidden1", true);
  const normalItem = makeItem("normal1");

  const svgs = [
    { id: "svg-fav-1", color: "rgb(255, 64, 96)", item: favItem },
    { id: "svg-fav-2", color: "rgb(255, 64, 96)", item: favItem },
    { id: "svg-hidden", color: "rgb(255, 64, 96)", item: alreadyHiddenItem },
    { id: "svg-normal", color: "rgb(100, 100, 100)", item: normalItem },
  ].map((entry) => ({
    id: entry.id,
    color: entry.color,
    closest() {
      return entry.item;
    },
  }));

  let queriedSelector = "";
  const doc = {
    defaultView: {
      getComputedStyle(svg) {
        events.push(`read:${svg.id}`);
        return { color: svg.color };
      },
    },
    querySelectorAll(selector) {
      queriedSelector = selector;
      return svgs;
    },
  };

  hideFavoritedArtworks(doc);

  assert.equal(queriedSelector, "li svg, div.col-span-2 svg");
  assert.equal(favItem.hidden, true);
  assert.equal(favItem.dataset.ppFavHidden, "true");
  assert.equal(normalItem.hidden, false);

  const reads = events.filter((e) => e.startsWith("read:"));
  assert.deepEqual(reads, ["read:svg-fav-1", "read:svg-normal"]);

  const lastReadIndex = events.findLastIndex((e) => e.startsWith("read:"));
  const firstWriteIndex = events.findIndex((e) => e.startsWith("write:"));
  assert.equal(lastReadIndex < firstWriteIndex, true);
});
