import assert from "node:assert/strict";
import test from "node:test";

import { createDownloadManager } from "../src/downloads/manager.ts";

function arrange() {
  const storage = new Map();
  const pending = [];
  const held = new Set();
  Object.assign(globalThis, {
    window: new EventTarget(),
    document: {
      createElement: () => ({ click() {}, remove() {} }),
      body: { append() {} },
    },
    GM_listValues: () => [...storage.keys()],
    GM_getValue: (key) => structuredClone(storage.get(key)),
    GM_getValues: (keys) =>
      Object.fromEntries(
        keys.map((key) => [key, structuredClone(storage.get(key))])
      ),
    GM_setValue: (key, value) => storage.set(key, structuredClone(value)),
    GM_setValues: (entries) => {
      for (const [key, value] of Object.entries(entries))
        storage.set(key, structuredClone(value));
    },
    GM_deleteValue: (key) => storage.delete(key),
    GM_addValueChangeListener: () => {},
    GM_xmlhttpRequest: (handlers) => {
      const request = {
        progress: (loaded) =>
          handlers.onprogress({ loaded, total: 100, lengthComputable: true }),
        complete: () =>
          handlers.onload({
            status: 200,
            response: new Blob(["image"], { type: "image/png" }),
          }),
        fail: () => handlers.onerror(),
        aborted: false,
      };
      pending.push(request);
      return {
        abort() {
          request.aborted = true;
          handlers.onabort();
        },
      };
    },
  });
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: {
      async request(key, _options, run) {
        if (held.has(key)) return run(null);
        held.add(key);
        try {
          return await run({ name: key });
        } finally {
          held.delete(key);
        }
      },
    },
  });
  const item = (name) => ({
    url: "https://pbs.twimg.com/media/" + name,
    filename: name + ".png",
  });
  return { pending, item };
}

test("tabs write independent records and the same retry starts only once", async () => {
  const { pending, item } = arrange();
  const a = createDownloadManager({ namespace: "same" });
  const b = createDownloadManager({ namespace: "same" });
  const c = createDownloadManager({ namespace: "different" });
  const first = a.start(item("one"));
  const second = b.start(item("two"));
  assert.equal(a.records().length, 2);
  assert.equal(b.records().length, 2);
  assert.equal(c.records().length, 0);
  pending[0].fail();
  pending[1].complete();
  await Promise.all([first, second]);
  const failed = a.records().find(({ status }) => status === "failed");
  const retry = a.retry(failed.id);
  assert.equal(await b.retry(failed.id), undefined);
  assert.equal(pending.length, 3);
  pending[2].complete();
  assert.equal(await retry, "completed");
});

test("advancing bytes keep a 70-second download alive", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const { pending, item } = arrange();
  const manager = createDownloadManager({ namespace: "steady" });
  const result = manager.start(item("large"));
  for (let index = 1; index <= 7; index++) {
    t.mock.timers.tick(10_000);
    pending[0].progress(index);
  }
  assert.equal(pending[0].aborted, false);
  pending[0].complete();
  assert.equal(await result, "completed");
});

test("repeated byte counts do not extend the 30-second stall deadline", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const { pending, item } = arrange();
  const manager = createDownloadManager({ namespace: "stalled" });
  const result = manager.start(item("stall"));
  pending[0].progress(1);
  t.mock.timers.tick(29_999);
  pending[0].progress(1);
  assert.equal(pending[0].aborted, false);
  t.mock.timers.tick(1);
  assert.equal(await result, "failed");
  assert.equal(pending[0].aborted, true);
  assert.equal(manager.records()[0].error, "timeout");
});
