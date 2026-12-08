import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  createIdleCoalescer,
  hasEnoughStorageQuota,
  isCacheExpired,
  isValidUgoiraFrame,
  isWithinNoCacheWindow,
  selectUgoiraEvictionIds,
} from "../src/databases/cache-policy.ts";

describe("pixiv database cache policies", () => {
  test("checks cache expiration and new-artwork no-cache window", () => {
    assert.equal(isCacheExpired(1000, 500, 1500), false);
    assert.equal(isCacheExpired(1000, 500, 1501), true);

    const now = 20_000;
    assert.equal(isWithinNoCacheWindow(15, 5000, now), true);
    assert.equal(isWithinNoCacheWindow(14, 5000, now), false);
  });

  test("checks storage quota reserve ratio", () => {
    assert.equal(hasEnoughStorageQuota(undefined, undefined, 1024), true);
    assert.equal(hasEnoughStorageQuota(1000, 500, 200, 0.2), true);
    assert.equal(hasEnoughStorageQuota(1000, 500, 300, 0.2), false);
    assert.equal(hasEnoughStorageQuota(1000, 850, 10, 0.2), false);
  });

  test("selects expired and least-recently-accessed ugoira entries for eviction", () => {
    const now = 10_000;
    const entries = [
      { id: "expired", size: 100, cacheDate: 1000, lastAccessedAt: 9999 },
      { id: "oldest-access", size: 400, cacheDate: 9000, lastAccessedAt: 5000 },
      { id: "mid-access", size: 400, cacheDate: 8000, lastAccessedAt: 7000 },
      { id: "newest-access", size: 400, cacheDate: 7000, lastAccessedAt: 9500 },
    ];

    const evicted = selectUgoiraEvictionIds(entries, {
      maxAgeMs: 5000,
      maxEntries: 2,
      maxBytes: 900,
      now,
    });
    assert.deepEqual(evicted, ["expired", "oldest-access"]);

    const evictedByBytes = selectUgoiraEvictionIds(entries, {
      maxAgeMs: 5000,
      maxEntries: 5,
      maxBytes: 500,
      now,
    });
    assert.deepEqual(evictedByBytes, [
      "expired",
      "oldest-access",
      "mid-access",
    ]);
  });

  test("validates ugoira frame shape", () => {
    const blob = new Blob(["frame"], { type: "image/jpeg" });
    assert.equal(
      isValidUgoiraFrame({ file: "000000.jpg", delay: 40, blob }),
      true
    );
    assert.equal(
      isValidUgoiraFrame({ file: "000000.jpg", delay: -1, blob }),
      false
    );
    assert.equal(
      isValidUgoiraFrame({ file: "000000.jpg", delay: Number.NaN, blob }),
      false
    );
    assert.equal(
      isValidUgoiraFrame({ file: "000000.jpg", delay: 40, blob: null }),
      false
    );
    assert.equal(isValidUgoiraFrame(null), false);
  });

  test("coalesces repeated idle callbacks per key", () => {
    const queued = [];
    const coalescer = createIdleCoalescer(
      () => 3000,
      (cb, options) => {
        queued.push({ cb, options });
        return queued.length;
      }
    );

    let runs = 0;
    coalescer.schedule("tableA", () => {
      runs += 1;
    });
    coalescer.schedule("tableA", () => {
      runs += 10;
    });
    coalescer.schedule("tableB", () => {
      runs += 100;
    });
    assert.equal(queued.length, 2);
    assert.deepEqual(queued[0].options, { timeout: 3000 });

    queued[0].cb({ didTimeout: false, timeRemaining: () => 50 });
    assert.equal(runs, 1);

    coalescer.schedule("tableA", () => {
      runs += 2;
    });
    assert.equal(queued.length, 3);
    queued[2].cb({ didTimeout: false, timeRemaining: () => 50 });
    assert.equal(runs, 3);
  });
});
