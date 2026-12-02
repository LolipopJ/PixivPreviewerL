import assert from "node:assert/strict";
import test from "node:test";

import { createLru } from "../src/infra/lru.ts";

test("LRU tracks size, evicts oldest on shrink, and handles zero capacity", () => {
  const lru = createLru(5);
  assert.equal(lru.maxSize(), 5);
  assert.equal(lru.size(), 0);

  for (let i = 1; i <= 5; i++) lru.set(`k${i}`, i);
  assert.equal(lru.size(), 5);
  assert.equal(lru.get("k1"), 1);

  lru.setMaxSize(3);
  assert.equal(lru.maxSize(), 3);
  assert.equal(lru.size(), 3);
  assert.equal(lru.get("k2"), undefined);
  assert.equal(lru.get("k3"), undefined);
  assert.equal(lru.get("k1"), 1);
  assert.equal(lru.get("k4"), 4);
  assert.equal(lru.get("k5"), 5);

  lru.setMaxSize(0);
  assert.equal(lru.maxSize(), 0);
  assert.equal(lru.size(), 0);
  lru.set("k6", 6);
  assert.equal(lru.size(), 0);
});
