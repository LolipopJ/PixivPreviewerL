import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";

import svg from "rollup-plugin-svg";
import { build } from "tsdown";

let outDir;
let enums;
let pipeline;
let dom;

class FakeElement {
  constructor(tagName, attrs = {}, children = []) {
    this.tagName = tagName.toUpperCase();
    this.attrs = new Map(Object.entries(attrs));
    this.children = [];
    this.parentElement = null;
    for (const child of children) this.append(child);
  }

  append(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  getAttribute(name) {
    return this.attrs.has(name) ? this.attrs.get(name) : null;
  }

  hasClass(name) {
    return (this.getAttribute("class") ?? "").split(/\s+/).includes(name);
  }

  matchesSingle(selector) {
    const trimmed = selector.trim();
    if (trimmed === 'div[data-ga4-label="works_content"]') {
      return (
        this.tagName === "DIV" &&
        this.getAttribute("data-ga4-label") === "works_content"
      );
    }
    if (trimmed === 'a[href*="/artworks/"]') {
      return (
        this.tagName === "A" &&
        (this.getAttribute("href") ?? "").includes("/artworks/")
      );
    }
    if (trimmed === ".__top_side_menu_body") {
      return this.hasClass("__top_side_menu_body");
    }
    return this.tagName === trimmed.toUpperCase();
  }

  matches(selector) {
    return selector.split(",").some((part) => {
      const chain = part.trim().split(/\s+/);
      if (!this.matchesSingle(chain[chain.length - 1])) return false;
      let cursor = this.parentElement;
      for (let i = chain.length - 2; i >= 0; i -= 1) {
        let matched = false;
        while (cursor) {
          if (cursor.matchesSingle(chain[i])) {
            matched = true;
            cursor = cursor.parentElement;
            break;
          }
          cursor = cursor.parentElement;
        }
        if (!matched) return false;
      }
      return true;
    });
  }

  closest(selector) {
    for (let node = this; node; node = node.parentElement) {
      if (node.matches(selector)) return node;
    }
    return null;
  }

  querySelectorAll(selector) {
    const results = [];
    const visit = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) results.push(child);
        visit(child);
      }
    };
    visit(this);
    return results;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

const makeArtworkList = (id = "1001") =>
  new FakeElement("ul", {}, [
    new FakeElement("li", {}, [
      new FakeElement("a", { href: `/artworks/${id}` }),
    ]),
  ]);

const makeItem = (overrides = {}) => ({
  id: "1001",
  title: "Artwork",
  illustType: 0,
  alt: "Artwork",
  tags: ["miku"],
  userId: "42",
  userName: "Artist",
  url: "https://i.pximg.net/1001.jpg",
  pageCount: 1,
  aiType: 1,
  profileImageUrl: "https://i.pximg.net/avatar.jpg",
  bookmarkData: null,
  ...overrides,
});

before(async () => {
  outDir = await mkdtemp(join(tmpdir(), "pixiv-sort-test-"));
  await build({
    config: false,
    entry: {
      enums: "src/enums/index.ts",
      pipeline: "src/features/sort-pipeline.ts",
      dom: "src/features/sort-dom.ts",
    },
    outDir,
    format: "esm",
    platform: "node",
    target: "node24",
    deps: {
      alwaysBundle: [/^@previewer\/core/],
    },
    dts: false,
    logLevel: "warn",
    plugins: [svg()],
  });
  enums = await import(pathToFileURL(join(outDir, "enums.mjs")).href);
  pipeline = await import(pathToFileURL(join(outDir, "pipeline.mjs")).href);
  dom = await import(pathToFileURL(join(outDir, "dom.mjs")).href);
});

after(async () => {
  if (outDir) await rm(outDir, { recursive: true, force: true });
});

describe("Pixiv sort pipeline", () => {
  test("parses supported Pixiv routes including /en prefix", () => {
    const tag = pipeline.getSortOptionsFromUrl(
      new URL("https://www.pixiv.net/en/tags/miku/artworks")
    );
    assert.equal(tag?.type, enums.IllustSortType.TAG_ARTWORK);
    assert.equal(tag?.api, "/ajax/search/artworks/miku");

    const search = pipeline.getSortOptionsFromUrl(
      new URL(
        "https://www.pixiv.net/search?q=blue%20archive&type=illust_ugoira"
      )
    );
    assert.equal(search?.type, enums.IllustSortType.SEARCH_ILLUST);
    assert.equal(search?.searchParams.get("word"), "blue archive");

    const userWorks = pipeline.getSortOptionsFromUrl(
      new URL("https://www.pixiv.net/users/333556/illustrations")
    );
    assert.equal(userWorks?.type, enums.IllustSortType.USER_ILLUST);
    assert.equal(userWorks?.searchParams.get("user_id"), "333556");

    const bookmarkNew = pipeline.getSortOptionsFromUrl(
      new URL("https://www.pixiv.net/bookmark_new_illust_r18.php")
    );
    assert.equal(bookmarkNew?.type, enums.IllustSortType.BOOKMARK_NEW_R18);

    assert.equal(
      pipeline.getSortOptionsFromUrl(
        new URL("https://www.pixiv.net/artworks/1")
      ),
      undefined
    );
  });

  test("normalizes page keys regardless of query parameter order", () => {
    const keyA = pipeline.getSortPageKey(
      new URL("https://www.pixiv.net/en/tags/miku/artworks?p=2&mode=all")
    );
    const keyB = pipeline.getSortPageKey(
      new URL("https://www.pixiv.net/tags/miku/artworks?mode=all&p=2")
    );
    assert.equal(keyA, keyB);
  });

  test("pre-filters deleted, bookmarked, AI, and excluded-tag artworks", () => {
    const items = [
      makeItem({ id: "1", userId: "0" }),
      makeItem({ id: "2", bookmarkData: { id: "b1", private: false } }),
      makeItem({ id: "3", aiType: enums.AiType.AI }),
      makeItem({ id: "4", tags: ["AI-assisted"] }),
      makeItem({ id: "5", tags: ["R-18G", "sketch"] }),
      makeItem({ id: "6", tags: ["original"] }),
    ];
    const filtered = pipeline.filterListIllustrations(items, {
      hideFavorite: true,
      hideByTag: true,
      hideByTagList: "r-18g, spoiler",
      aiFilter: true,
      aiAssistedFilter: true,
    });
    assert.deepEqual(
      filtered.map((item) => item.id),
      ["6"]
    );
  });

  test("builds pagination params for user profile and bookmark pages", () => {
    const ids = Array.from({ length: 50 }, (_, index) => String(index + 1));
    const base = new URLSearchParams("work_category=illust&user_id=42");

    const page2 = pipeline.buildSortPageSearchParams(
      enums.IllustSortType.USER_ILLUST,
      base,
      2,
      ids
    );
    assert.equal(page2.lastPage, 2);
    assert.equal(page2.searchParams.get("p"), "2");
    assert.equal(page2.searchParams.get("is_first_page"), "0");
    assert.deepEqual(page2.searchParams.getAll("ids[]"), ["49", "50"]);
    assert.equal(base.get("p"), null);

    assert.throws(() =>
      pipeline.buildSortPageSearchParams(
        enums.IllustSortType.USER_ILLUST,
        base,
        3,
        ids
      )
    );

    const bookmarkPage = pipeline.buildSortPageSearchParams(
      enums.IllustSortType.USER_BOOKMARK,
      new URLSearchParams("limit=48"),
      3
    );
    assert.equal(bookmarkPage.searchParams.get("offset"), "96");
  });

  test("handles empty page stopping vs throwing rules", () => {
    assert.equal(
      pipeline.shouldStopOnEmptyArtworkPage({ page: 1, startPage: 1 }),
      false
    );
    assert.equal(
      pipeline.shouldStopOnEmptyArtworkPage({
        page: 2,
        startPage: 1,
        lastPage: 3,
      }),
      false
    );
    assert.equal(
      pipeline.shouldStopOnEmptyArtworkPage({ page: 2, startPage: 1 }),
      true
    );
    assert.equal(
      pipeline.shouldStopOnEmptyArtworkPage({
        page: 4,
        startPage: 1,
        lastPage: 3,
      }),
      true
    );
  });

  test("filters and sorts detailed illustrations without mutating input", () => {
    const detailed = [
      {
        ...makeItem({ id: "a", createDate: "2026-04-01T00:00:00Z" }),
        bookmarkUserTotal: 100,
        bookmarkCountUnknown: false,
      },
      {
        ...makeItem({ id: "b", createDate: "2026-01-01T00:00:00Z" }),
        bookmarkUserTotal: 500,
        bookmarkCountUnknown: false,
      },
      {
        ...makeItem({ id: "c", createDate: "2026-07-01T00:00:00Z" }),
        bookmarkUserTotal: 0,
        bookmarkCountUnknown: true,
      },
    ];

    const byBookmark = pipeline.filterAndSortDetailedIllustrations(detailed, {
      favFilter: 150,
      orderType: enums.IllustSortOrder.BY_BOOKMARK_COUNT,
    });
    assert.deepEqual(
      byBookmark.illustrations.map((item) => item.id),
      ["b"]
    );
    assert.equal(byBookmark.missingBookmarkCounts, 1);
    assert.deepEqual(
      detailed.map((item) => item.id),
      ["a", "b", "c"]
    );

    const byDateNoFilter = pipeline.filterAndSortDetailedIllustrations(
      detailed,
      {
        favFilter: 0,
        orderType: enums.IllustSortOrder.BY_DATE,
      }
    );
    assert.deepEqual(
      byDateNoFilter.illustrations.map((item) => item.id),
      ["c", "a", "b"]
    );
  });

  test("resolves next sort page only when current sorted list is connected", () => {
    assert.equal(
      pipeline.resolveNextSortPageNumber({
        currentUrlHref: "https://www.pixiv.net/tags/miku/artworks?p=1",
        trackedPageHref: "https://www.pixiv.net/tags/miku/artworks?p=1",
        currentPageNumber: 1,
        nextSortPage: 4,
        isListConnected: true,
      }),
      4
    );
    assert.equal(
      pipeline.resolveNextSortPageNumber({
        currentUrlHref: "https://www.pixiv.net/tags/miku/artworks?p=1",
        trackedPageHref: "https://www.pixiv.net/tags/miku/artworks?p=1",
        currentPageNumber: 1,
        nextSortPage: 4,
        isListConnected: false,
      }),
      2
    );
  });
});

describe("Pixiv sort DOM selector fallback chain", () => {
  test("uses works_content > div:last-child first on search pages and falls back cleanly", () => {
    const targetGrid = new FakeElement("div", { id: "works-grid" }, [
      makeArtworkList("10"),
    ]);
    const root = new FakeElement("body", {}, [
      new FakeElement("div", { "data-ga4-label": "works_content" }, [
        new FakeElement("div", { id: "header" }),
        targetGrid,
      ]),
    ]);

    const primary = dom.resolveIllustrationsListCandidates(
      enums.IllustSortType.TAG_ARTWORK,
      root
    );
    assert.equal(primary.usedFallback, false);
    assert.deepEqual(primary.elements, [targetGrid]);

    const fallbackList = makeArtworkList("11");
    const fallbackRoot = new FakeElement("body", {}, [
      new FakeElement("nav", {}, [makeArtworkList("99")]),
      new FakeElement("main", {}, [fallbackList]),
    ]);
    const fallback = dom.resolveIllustrationsListCandidates(
      enums.IllustSortType.SEARCH_ILLUST,
      fallbackRoot
    );
    assert.equal(fallback.usedFallback, true);
    assert.equal(fallback.matchedSelector, "main ul");
    assert.deepEqual(fallback.elements, [fallbackList]);
  });

  test("resolves bookmark list without hashed classes, ignoring nav/aside and narrowing to main", () => {
    const mainList = makeArtworkList("2001");
    const extraSectionList = makeArtworkList("2002");
    const root = new FakeElement("body", {}, [
      new FakeElement("aside", {}, [
        new FakeElement("section", {}, [makeArtworkList("9999")]),
      ]),
      new FakeElement("main", {}, [new FakeElement("section", {}, [mainList])]),
      new FakeElement("section", {}, [extraSectionList]),
    ]);

    const resolved = dom.resolveIllustrationsListCandidates(
      enums.IllustSortType.USER_BOOKMARK,
      root
    );
    assert.equal(resolved.usedFallback, false);
    assert.equal(resolved.matchedSelector, "section ul");
    assert.deepEqual(resolved.elements, [mainList]);
  });

  test("falls back on user artwork pages when __top_side_menu_body is absent", () => {
    const sectionList = makeArtworkList("3001");
    const root = new FakeElement("body", {}, [
      new FakeElement("main", {}, [
        new FakeElement("section", {}, [sectionList]),
      ]),
    ]);

    const resolved = dom.resolveIllustrationsListCandidates(
      enums.IllustSortType.USER_ARTWORK,
      root
    );
    assert.equal(resolved.usedFallback, true);
    assert.equal(resolved.matchedSelector, "section ul");
    assert.deepEqual(resolved.elements, [sectionList]);
  });
});
