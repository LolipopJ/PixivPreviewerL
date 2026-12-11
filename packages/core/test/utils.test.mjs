import assert from "node:assert/strict";
import test from "node:test";

import {
  createPendingPromiseCache,
  execLimitConcurrentPromises,
} from "../src/infra/async.ts";
import { createReadThroughCache } from "../src/infra/cache.ts";
import { formatBytes } from "../src/infra/format.ts";
import { onUrlChange } from "../src/infra/navigation.ts";
import { convertObjectKeysFromSnakeToCamel } from "../src/infra/object.ts";

test("execLimitConcurrentPromises preserves order and respects the limit", async () => {
  let active = 0;
  let maxActive = 0;
  const tasks = Array.from({ length: 5 }, (_, index) => async () => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active -= 1;
    return index;
  });

  assert.deepEqual(
    await execLimitConcurrentPromises(tasks, 2),
    [0, 1, 2, 3, 4]
  );
  assert.equal(maxActive, 2);
});

test("createPendingPromiseCache dedupes concurrent tasks", async () => {
  let runs = 0;
  let resolve;
  const cache = createPendingPromiseCache();
  const task = () => {
    runs += 1;
    return new Promise((done) => {
      resolve = done;
    });
  };

  const first = cache.run("key", task);
  const second = cache.run("key", task);
  assert.equal(first, second);
  assert.equal(runs, 1);

  resolve(42);
  assert.equal(await first, 42);
  assert.equal(await cache.run("key", async () => 7), 7);
  assert.equal(runs, 1);
});

test("createReadThroughCache reads once and invalidates", () => {
  let reads = 0;
  const cache = createReadThroughCache(() => {
    reads += 1;
    return reads;
  });

  assert.equal(cache.get(), 1);
  assert.equal(cache.peek(), 1);
  assert.equal(reads, 1);
  cache.invalidate();
  assert.equal(cache.get(), 2);
});

test("convertObjectKeysFromSnakeToCamel converts top-level keys", () => {
  const result = convertObjectKeysFromSnakeToCamel({
    illust_details: { bookmark_user_total: 1 },
    static_date: 2,
  });
  assert.deepEqual(result, {
    illustDetails: { bookmark_user_total: 1 },
    staticDate: 2,
  });
});

test("formatBytes formats byte sizes", () => {
  assert.equal(formatBytes(-1), "0 B");
  assert.equal(formatBytes(Number.NaN), "0 B");
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1536), "1.5 KB");
  assert.equal(formatBytes(2 * 1024 * 1024), "2.0 MB");
});

test("onUrlChange listens to history and page navigation once per URL", () => {
  const page = Object.assign(new EventTarget(), {
    location: { href: "https://example.com/a" },
    history: {
      pushState(_state, _title, path) {
        page.location.href = new URL(path, page.location.href).href;
      },
      replaceState(state, title, path) {
        this.pushState(state, title, path);
      },
    },
  });
  let calls = 0;
  const stop = onUrlChange(() => calls++, page);

  page.history.pushState({}, "", "/b");
  assert.equal(calls, 1);
  page.history.replaceState({}, "", "/b");
  assert.equal(calls, 1);

  page.location.href = "https://example.com/c";
  page.dispatchEvent(new Event("urlchange"));
  assert.equal(calls, 2);
  page.dispatchEvent(new Event("urlchange"));
  assert.equal(calls, 2);

  stop();
  page.location.href = "https://example.com/d";
  page.dispatchEvent(new Event("popstate"));
  assert.equal(calls, 2);
});
