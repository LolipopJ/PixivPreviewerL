import assert from "node:assert/strict";
import test from "node:test";

import {
  canRetry,
  createDownloadManager,
  isRetryable,
} from "../src/downloads/manager.ts";
import { mountDownloadPanel } from "../src/downloads/panel.ts";
import {
  createDownloadStore,
  resolveRecordStatus,
} from "../src/downloads/store.ts";
import {
  isImageBlob,
  isMediaBlob,
  isUnavailableTampermonkeySave,
  isUserCancelledSave,
  saveDownloadBlob,
  saveWithTampermonkey,
  TampermonkeyDownloadError,
} from "../src/downloads/transport.ts";
import { createI18n } from "../src/i18n/index.ts";

function arrange() {
  const storage = new Map();
  const pending = [];
  const held = new Set();
  Object.assign(globalThis, {
    window: new EventTarget(),
    location: { origin: "https://x.com" },
    document: {
      createElement: () => ({ click() {}, remove() {} }),
      body: { append() {} },
    },
    GM_info: { downloadMode: "browser" },
    GM_download: ({ onload }) => {
      onload?.();
      return { abort() {} };
    },
    GM_listValues: () => [...storage.keys()],
    GM_getValues: (keys) =>
      Object.fromEntries(
        keys.map((key) => [key, structuredClone(storage.get(key))])
      ),
    GM_setValues: (entries) => {
      for (const [key, value] of Object.entries(entries))
        storage.set(key, structuredClone(value));
    },
    GM_deleteValues: (keys) => {
      for (const key of keys) storage.delete(key);
    },
    GM_addValueChangeListener: () => {},
    GM_xmlhttpRequest: (handlers) => {
      const request = {
        url: handlers.url,
        progress: (loaded) =>
          handlers.onprogress({ loaded, total: 100, lengthComputable: true }),
        complete: (mimeType = "image/png") =>
          handlers.onload({
            status: 200,
            response: new Blob(["image"], { type: mimeType }),
          }),
        empty: () => handlers.onload({ status: 204, response: new Blob() }),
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
      async query() {
        return { held: [...held].map((name) => ({ name })) };
      },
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
  // 触发页面卸载：浏览器会释放该文档持有的 Web Locks。
  const closePage = () => held.clear();
  return { pending, item, closePage };
}

const flush = async () => {
  for (let index = 0; index < 20; index++) await Promise.resolve();
};

test("tabs write independent records and the same retry starts only once", async () => {
  const { pending, item } = arrange();
  const a = createDownloadManager({ namespace: "same" });
  const b = createDownloadManager({ namespace: "same" });
  const c = createDownloadManager({ namespace: "different" });
  const first = a.start(item("one"));
  const second = b.start(item("two"));
  assert.equal((await a.records()).length, 2);
  assert.equal((await b.records()).length, 2);
  assert.equal((await c.records()).length, 0);
  pending[0].fail();
  pending[1].complete();
  await Promise.all([first, second]);
  const failed = (await a.records()).find(({ status }) => status === "failed");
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
  assert.equal((await manager.records())[0].error, "timeout");
});

test("another tab sees a slow directory write as active until its lock is released", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const { pending, item } = arrange();
  let completeWrite;
  globalThis.GM_download = ({ onload }) => {
    completeWrite = onload;
    return { abort() {} };
  };
  t.after(() => delete globalThis.GM_download);
  const owner = createDownloadManager({ namespace: "shared" });
  const observer = createDownloadManager({ namespace: "shared" });
  const result = owner.start({ ...item("slow"), directory: "r18" });
  pending[0].complete();
  for (let index = 0; index < 5; index++) await Promise.resolve();
  assert.equal(typeof completeWrite, "function");

  t.mock.timers.tick(120_000);
  const [writing] = await observer.records();
  assert.equal(writing.status, "downloading");
  assert.equal(await observer.retry(writing.id), undefined);

  completeWrite();
  assert.equal(await result, "completed");
  assert.equal((await observer.records())[0].status, "completed");
});

test("a directory resolved after the download starts is applied when saving", async () => {
  const { pending, item } = arrange();
  const names = [];
  globalThis.GM_download = ({ name, onload }) => {
    names.push(name);
    onload();
    return { abort() {} };
  };
  try {
    let directory;
    const manager = createDownloadManager({ namespace: "late" });
    const resolved = manager.start({
      ...item("late"),
      resolveDirectory: () => directory,
    });
    assert.equal(pending.length, 1);
    directory = "r18";
    pending[0].complete();
    assert.equal(await resolved, "completed");
    assert.deepEqual(names, ["r18/late.png"]);
    assert.equal((await manager.records())[0].directory, "r18");

    const unresolved = manager.start({
      ...item("unknown"),
      resolveDirectory: () => undefined,
    });
    assert.equal(pending.length, 2);
    pending[1].complete();
    assert.equal(await unresolved, "completed");
    assert.deepEqual(names, ["r18/late.png", "unknown.png"]);
  } finally {
    delete globalThis.GM_download;
  }
});

test("supports dynamic stall timeout, dynamic limits, completedAt, empty MIME, and directory fallback", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const { pending, item } = arrange();
  delete globalThis.GM_download;
  let stallTimeoutMs = 5_000;
  let completedLimit = 5;
  let retryableLimit = 5;
  const fallbacks = [];
  const manager = createDownloadManager({
    namespace: "dynamic",
    stallTimeoutMs: () => stallTimeoutMs,
    progressPersistMs: () => 100,
    completedLimit: () => completedLimit,
    retryableLimit: () => retryableLimit,
    onDirectoryFallback: (dir) => fallbacks.push(dir),
  });

  const d1 = manager.start({ ...item("a"), directory: "r18" });
  t.mock.timers.tick(10);
  pending[0].complete("");
  assert.equal(await d1, "sent");
  assert.deepEqual(fallbacks, ["r18"]);
  assert.equal(typeof (await manager.records())[0].completedAt, "number");

  const d2 = manager.start(item("b"));
  t.mock.timers.tick(10);
  pending[1].complete("application/octet-stream");
  assert.equal(await d2, "sent");

  const d3 = manager.start(item("c"));
  t.mock.timers.tick(10);
  pending[2].fail();
  assert.equal(await d3, "failed");

  const d4 = manager.start(item("d"));
  t.mock.timers.tick(10);
  pending[3].fail();
  assert.equal(await d4, "failed");

  // Shrink limits and start an active download with dynamic stallTimeoutMs
  completedLimit = 1;
  retryableLimit = 1;
  stallTimeoutMs = 2_000;
  const active = manager.start(item("e"));
  await flush();

  const snapshot = await manager.records();
  assert.equal(snapshot.filter((r) => r.status === "sent").length, 1);
  assert.equal(snapshot.filter((r) => r.status === "failed").length, 1);
  assert.equal(snapshot.filter((r) => r.status === "downloading").length, 1);

  t.mock.timers.tick(1_999);
  assert.equal(pending[4].aborted, false);
  t.mock.timers.tick(1);
  assert.equal(await active, "failed");
  assert.equal(
    (await manager.records()).find((r) => r.filename === "e.png").error,
    "timeout"
  );
});

test("starts at most five transfers and queues the rest", async () => {
  const { pending, item } = arrange();
  const manager = createDownloadManager({ namespace: "concurrency" });
  const results = Array.from({ length: 6 }, (_, index) =>
    manager.start(item("queued-" + index))
  );
  await Promise.resolve();
  assert.equal(pending.length, 5);

  pending[0].complete();
  for (let index = 0; index < 20; index++) await Promise.resolve();
  assert.equal(pending.length, 6);

  for (let index = 1; index < 6; index++) pending[index].complete();
  assert.deepEqual(await Promise.all(results), Array(6).fill("completed"));
});

test("a non-image response falls back to the next source", async () => {
  const { pending } = arrange();
  const manager = createDownloadManager({ namespace: "html-fallback" });
  const result = manager.start({
    url: "https://pbs.twimg.com/media/photo.jpg?name=orig",
    filename: "photo.jpg",
    alternates: [
      {
        url: "https://pbs.twimg.com/media/photo.png?name=orig",
        filename: "photo.png",
      },
    ],
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  pending[0].complete("text/html");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(pending.length, 2);
  assert.equal(
    pending[1].url,
    "https://pbs.twimg.com/media/photo.png?name=orig"
  );
  pending[1].complete();
  assert.equal(await result, "completed");
  const [record] = await manager.records();
  assert.equal(record.filename, "photo.png");
});

test("an empty source falls back and a failed save retries each URL once", async () => {
  const { pending, item } = arrange();
  const manager = createDownloadManager({ namespace: "empty-fallback" });
  const primary = item("primary");
  const alternate = item("alternate");
  const save = globalThis.GM_download;
  globalThis.GM_download = ({ onerror }) => onerror({ error: "not_succeeded" });
  const result = manager.start({
    ...primary,
    alternates: [primary, alternate, alternate],
  });
  pending[0].empty();
  await flush();
  pending[1].complete();
  assert.equal(await result, "failed");
  const [failed] = await manager.records();
  assert.equal(failed.filename, alternate.filename);
  assert.deepEqual(failed.alternates, [primary]);

  globalThis.GM_download = save;
  const retry = manager.retry(failed.id);
  pending[2].fail();
  await flush();
  pending[3].complete();
  assert.equal(await retry, "completed");
  assert.deepEqual(
    pending.map(({ url }) => url),
    [primary.url, alternate.url, alternate.url, primary.url]
  );
  assert.equal((await manager.records())[0].filename, primary.filename);
});

test("generated downloads stay active while bytes advance without a percentage", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  arrange();
  const manager = createDownloadManager({ namespace: "generated-stall" });
  let bytes;
  const result = manager.startGenerated({
    filename: "slow.apng",
    createBlob: (_progress, _signal, onBytes) => {
      bytes = onBytes;
      return new Promise(() => {});
    },
  });
  for (let loaded = 1; loaded <= 8; loaded++) {
    t.mock.timers.tick(5_000);
    bytes(loaded);
  }
  assert.equal((await manager.records())[0].status, "downloading");
  t.mock.timers.tick(29_999);
  bytes(8);
  t.mock.timers.tick(1);
  assert.equal(await result, "failed");
  assert.equal((await manager.records())[0].error, "timeout");
});

test("generated downloads report percent progress and complete into history", async () => {
  arrange();
  const manager = createDownloadManager({
    namespace: "generated",
    progressPersistMs: () => 0,
  });
  let release;
  let signal;
  const result = manager.startGenerated({
    filename: "42_ugoira.gif",
    recordLink: "https://www.pixiv.net/artworks/42",
    thumbnail: "https://i.pximg.net/cover.jpg",
    createBlob: async (report, nextSignal) => {
      report(40);
      signal = nextSignal;
      await new Promise((resolve) => (release = resolve));
      return new Blob(["gif"], { type: "image/gif" });
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 0));

  const [active] = await manager.records();
  assert.equal(active.status, "downloading");
  assert.equal(active.progress, 40);
  assert.equal(active.generated, true);
  assert.equal(active.recordLink, "https://www.pixiv.net/artworks/42");
  assert.equal(active.thumbnail, "https://i.pximg.net/cover.jpg");
  assert.equal(manager.isLocal(active.id), true);

  release();
  assert.equal(await result, "completed");
  assert.equal(signal.aborted, false);

  const [done] = await manager.records();
  assert.equal(done.status, "completed");
  assert.equal(done.progress, undefined);
  assert.equal(done.loaded, 3);
  assert.equal(done.thumbnail, "https://i.pximg.net/cover.jpg");

  await manager.removeRecord(done.id);
  assert.equal((await manager.records()).length, 0);
});

test("retry regenerates a GIF from its stored source after reload", async () => {
  arrange();
  const url = "https://video.twimg.com/tweet_video/clip.mp4";
  const namespace = "gif-retry";
  const manager = createDownloadManager({
    namespace,
    generators: {
      gif: async () => {
        throw new Error("encode failed");
      },
    },
  });
  assert.equal(
    await manager.start({ url, filename: "clip.gif", generator: "gif" }),
    "failed"
  );
  const [record] = await manager.records();
  assert.equal(isRetryable(record), true);
  let source;
  const next = createDownloadManager({
    namespace,
    generators: {
      gif: async (input) => {
        source = input.url;
        return new Blob(["gif"], { type: "image/gif" });
      },
    },
  });
  assert.equal(await next.retry(record.id), "completed");
  assert.equal(source, url);
  assert.equal((await next.records())[0].filename, "clip.gif");
});

test("failed generated downloads cannot be retried but can be removed", async () => {
  arrange();
  const manager = createDownloadManager({ namespace: "generated-failed" });
  assert.equal(
    await manager.startGenerated({
      filename: "43_ugoira.gif",
      recordLink: "https://www.pixiv.net/artworks/43",
      createBlob: async () => {
        throw new Error("encode failed");
      },
    }),
    "failed"
  );

  const [record] = await manager.records();
  assert.equal(record.status, "failed");
  assert.equal(record.generated, true);
  assert.equal(await manager.retry(record.id), undefined);

  await manager.removeRecord(record.id);
  assert.equal((await manager.records()).length, 0);
});

test("queued downloads enter history before starting and stay owned until a slot frees", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const { pending, item } = arrange();
  const manager = createDownloadManager({ namespace: "queued-history" });
  const results = Array.from({ length: 6 }, (_, index) =>
    manager.start(item("queued-" + index))
  );
  await Promise.resolve();
  const queued = (await manager.records()).find(
    (record) => record.filename === "queued-5.png"
  );
  assert.equal(queued.status, "downloading");
  assert.equal(isRetryable(queued), false);

  for (let second = 1; second <= 40; second++) {
    for (let index = 0; index < 5; index++) pending[index].progress(second);
    t.mock.timers.tick(1_000);
  }
  assert.equal(
    (await manager.records()).find(
      (record) => record.filename === "queued-5.png"
    ).status,
    "downloading"
  );

  pending[0].complete();
  for (let index = 0; index < 20; index++) await Promise.resolve();
  assert.equal(pending.length, 6);
  const started = (await manager.records()).find(
    (record) => record.filename === "queued-5.png"
  );
  assert.equal(started.status, "downloading");

  for (let index = 1; index < 6; index++) pending[index].complete();
  assert.deepEqual(await Promise.all(results), Array(6).fill("completed"));
});

test("a closed page's download reaches subscribers as interrupted after a lock re-check", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const { pending, item, closePage } = arrange();
  const page = createDownloadManager({ namespace: "reload" });
  const abandoned = page.start(item("stuck"));
  await flush();

  const reloaded = createDownloadManager({ namespace: "reload" });
  const statuses = [];
  const unsubscribe = reloaded.subscribe((records) =>
    statuses.push(records.map(({ status }) => status).join())
  );
  await flush();
  assert.equal(statuses.at(-1), "downloading");

  closePage();
  t.mock.timers.tick(1_000);
  await flush();
  assert.equal(statuses.at(-1), "interrupted");
  assert.equal(isRetryable((await reloaded.records())[0]), true);

  const record = (await reloaded.records())[0];
  const retry = reloaded.retry(record.id);
  await flush();
  assert.equal(pending.length, 2);
  pending[1].complete();
  assert.equal(await retry, "completed");

  // 关闭页面的遗留任务不得覆盖重试后已完成的记录。
  page.cancel(record.id);
  assert.equal(await abandoned, "interrupted");
  assert.equal((await reloaded.records())[0].status, "completed");
  unsubscribe();
});

test("records and locks stay separate per page origin", async () => {
  const { pending, item } = arrange();
  globalThis.location = { origin: "https://weibo.com" };
  const main = createDownloadManager({ namespace: "weibo" });
  const running = main.start(item("cross"));
  await flush();
  assert.equal((await main.records())[0].status, "downloading");

  globalThis.location = { origin: "https://www.weibo.com" };
  const other = createDownloadManager({ namespace: "weibo" });
  assert.deepEqual(await other.records(), []);
  const duplicate = other.start(item("cross"));
  await flush();
  assert.equal(pending.length, 2);
  pending[1].complete();
  assert.equal(await duplicate, "completed");
  assert.equal((await other.records())[0].status, "completed");

  assert.equal((await main.records())[0].status, "downloading");
  pending[0].complete();
  assert.equal(await running, "completed");
});

test("a failed source falls back to an alternate and keeps its filename", async () => {
  const { pending } = arrange();
  const manager = createDownloadManager({ namespace: "alternates" });
  const result = manager.start({
    url: "https://pbs.twimg.com/media/photo.jpg?name=orig",
    filename: "photo.jpg",
    alternates: [
      {
        url: "https://pbs.twimg.com/media/photo.png?name=orig",
        filename: "photo.png",
      },
    ],
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(pending.length, 1);
  assert.equal(
    pending[0].url,
    "https://pbs.twimg.com/media/photo.jpg?name=orig"
  );

  pending[0].fail();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(pending.length, 2);
  assert.equal(
    pending[1].url,
    "https://pbs.twimg.com/media/photo.png?name=orig"
  );

  pending[1].complete();
  assert.equal(await result, "completed");
  const [record] = await manager.records();
  assert.equal(record.url, "https://pbs.twimg.com/media/photo.png?name=orig");
  assert.equal(record.filename, "photo.png");
});

test("default-folder saves wait for GM_download onload and surface not_succeeded as failed", async () => {
  const { pending, item } = arrange();
  const handlers = [];
  globalThis.GM_download = ({ onload, onerror }) => {
    handlers.push({ onload, onerror });
    return { abort() {} };
  };
  const manager = createDownloadManager({ namespace: "gm-confirm" });

  let firstSettled = false;
  const first = manager.start(item("first"));
  void first.then(() => {
    firstSettled = true;
  });
  pending[0].complete();
  await flush();
  assert.equal(handlers.length, 1);
  assert.equal(firstSettled, false);
  assert.equal((await manager.records())[0].status, "downloading");

  handlers[0].onload();
  assert.equal(await first, "completed");
  assert.equal((await manager.records())[0].status, "completed");

  const second = manager.start(item("second"));
  pending[1].complete();
  await flush();
  assert.equal(handlers.length, 2);
  handlers[1].onerror({ error: "not_succeeded" });
  assert.equal(await second, "failed");
  const failedRecord = (await manager.records()).find(
    (record) => record.filename === "second.png"
  );
  assert.equal(failedRecord.status, "failed");
  assert.equal(isRetryable(failedRecord), true);
});

test("plain anchor fallback marks records sent, allows manual retry without attention, and clears with completed", async () => {
  const { pending, item } = arrange();
  globalThis.GM_info = { downloadMode: "native" };
  const manager = createDownloadManager({ namespace: "anchor-fallback" });

  const nativeResult = manager.start(item("native"));
  pending[0].complete();
  assert.equal(await nativeResult, "sent");

  let [record] = await manager.records();
  assert.equal(record.status, "sent");
  assert.equal(isRetryable(record), false);
  assert.equal(canRetry(record), true);

  const retryResult = manager.retry(record.id);
  await flush();
  assert.equal(pending.length, 2);
  pending[1].complete();
  assert.equal(await retryResult, "sent");

  await manager.remove("completed");
  assert.equal((await manager.records()).length, 0);

  globalThis.GM_info = { downloadMode: "browser" };
  globalThis.GM_download = ({ onerror }) => {
    onerror({ error: "not_enabled" });
    return { abort() {} };
  };
  const notEnabledResult = manager.start(item("not-enabled"));
  pending[2].complete();
  assert.equal(await notEnabledResult, "sent");

  [record] = await manager.records();
  assert.equal(record.status, "sent");
  assert.equal(isRetryable(record), false);
  assert.equal(canRetry(record), true);

  const retryNotEnabled = manager.retry(record.id);
  await flush();
  assert.equal(pending.length, 4);
  pending[3].complete();
  assert.equal(await retryNotEnabled, "sent");

  await manager.remove("completed");
  assert.equal((await manager.records()).length, 0);
});

test("fallback source resets byte counter and stall timer", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const { pending } = arrange();
  const manager = createDownloadManager({ namespace: "fallback-reset" });
  const result = manager.start({
    url: "https://pbs.twimg.com/media/photo.jpg?name=orig",
    filename: "photo.jpg",
    alternates: [
      {
        url: "https://pbs.twimg.com/media/photo.png?name=orig",
        filename: "photo.png",
      },
    ],
  });
  await flush();
  assert.equal(pending.length, 1);

  pending[0].progress(80);
  t.mock.timers.tick(10_000);
  pending[0].fail();
  await flush();
  assert.equal(pending.length, 2);

  for (const loaded of [10, 20, 30, 40]) {
    t.mock.timers.tick(10_000);
    pending[1].progress(loaded);
  }
  assert.equal(pending[1].aborted, false);
  pending[1].complete();
  assert.equal(await result, "completed");
});

test("queued local downloads can be cancelled before acquiring a slot", async () => {
  const { pending, item } = arrange();
  const manager = createDownloadManager({ namespace: "cancel-queued" });
  const results = Array.from({ length: 6 }, (_, index) =>
    manager.start(item("queued-" + index))
  );
  await flush();
  assert.equal(pending.length, 5);

  const queued = (await manager.records()).find(
    (record) => record.filename === "queued-5.png"
  );
  assert.equal(manager.isLocal(queued.id), true);

  manager.cancel(queued.id);
  assert.equal(await results[5], "cancelled");
  assert.equal(manager.isLocal(queued.id), false);
  assert.equal(
    (await manager.records()).find(
      (record) => record.filename === "queued-5.png"
    ).status,
    "cancelled"
  );
  assert.equal((await navigator.locks.query()).held.length, 5);

  pending[0].complete();
  await flush();
  assert.equal(pending.length, 5);

  for (let index = 1; index < 5; index++) pending[index].complete();
  assert.deepEqual(
    await Promise.all(results.slice(0, 5)),
    Array(5).fill("completed")
  );
});

test("transport classifies image blobs, user cancellations, and unavailable TM saves", () => {
  assert.equal(isImageBlob(new Blob([], { type: "image/png" })), false);
  assert.equal(isImageBlob(new Blob(["a"], { type: "image/png" })), true);
  assert.equal(isImageBlob(new Blob(["a"], { type: "" })), true);
  assert.equal(
    isImageBlob(new Blob(["a"], { type: "application/octet-stream" })),
    true
  );
  assert.equal(isImageBlob(new Blob(["a"], { type: "text/html" })), false);

  const cancelled = new TampermonkeyDownloadError(
    "not_succeeded",
    "User canceled download"
  );
  assert.equal(isUserCancelledSave(cancelled), true);
  assert.equal(isUnavailableTampermonkeySave(cancelled), false);

  for (const reason of [
    "not_enabled",
    "not_whitelisted",
    "not_permitted",
    "not_supported",
  ]) {
    assert.equal(
      isUnavailableTampermonkeySave(new TampermonkeyDownloadError(reason)),
      true
    );
  }
  assert.equal(
    isUnavailableTampermonkeySave(new TampermonkeyDownloadError("timeout")),
    false
  );
  assert.equal(isUnavailableTampermonkeySave(new Error("unexpected")), true);
});

test("transport falls back from rejected directory save, respects user cancel, and aborts cleanly", async () => {
  arrange();
  const blob = new Blob(["img"], { type: "image/png" });

  // Directory failure (non-cancel) falls back to root filename
  const attempted = [];
  const fallbacks = [];
  globalThis.GM_download = ({ name, onload, onerror }) => {
    attempted.push(name);
    if (name.includes("/")) {
      onerror({ error: "not_succeeded", details: "invalid path" });
    } else {
      onload();
    }
    return { abort() {} };
  };
  const outcome = await saveDownloadBlob({
    blob,
    filename: "pic.png",
    directory: "r18",
    onDirectoryFallback: (dir) => fallbacks.push(dir),
  });
  assert.equal(outcome, "completed");
  assert.deepEqual(attempted, ["r18/pic.png", "pic.png"]);
  assert.deepEqual(fallbacks, ["r18"]);

  // User-cancelled directory save does not fall back
  const cancelFallbacks = [];
  globalThis.GM_download = ({ onerror }) => {
    onerror({ error: "not_succeeded", details: "Download canceled" });
    return { abort() {} };
  };
  await assert.rejects(
    saveDownloadBlob({
      blob,
      filename: "pic.png",
      directory: "r18",
      onDirectoryFallback: (dir) => cancelFallbacks.push(dir),
    }),
    TampermonkeyDownloadError
  );
  assert.deepEqual(cancelFallbacks, []);

  // AbortSignal aborts underlying GM_download request
  let aborted = false;
  globalThis.GM_download = () => ({
    abort() {
      aborted = true;
    },
  });
  const controller = new AbortController();
  const savePromise = saveWithTampermonkey(blob, "pic.png", controller.signal);
  controller.abort();
  await assert.rejects(
    savePromise,
    (error) =>
      error instanceof TampermonkeyDownloadError && error.reason === "aborted"
  );
  assert.equal(aborted, true);
});

test("download store isolates per-record keys, enforces locks, guards forget, and reacts to remote changes", async () => {
  arrange();
  const changeListeners = new Map();
  globalThis.GM_addValueChangeListener = (key, cb) => {
    changeListeners.set(key, cb);
  };

  const store = createDownloadStore({
    namespace: "unit-store",
    origin: "https://example.com",
  });

  const makeRecord = (overrides = {}) => ({
    id: "rec-1",
    attempt: "attempt-1",
    url: "https://example.com/a.png",
    filename: "a.png",
    status: "completed",
    createdAt: 100,
    loaded: 10,
    total: 10,
    ...overrides,
  });

  // Idempotent per-record writes
  store.write(makeRecord({ loaded: 5 }));
  store.write(makeRecord({ loaded: 10 }));
  assert.equal(store.read("rec-1")?.loaded, 10);
  assert.equal(
    globalThis
      .GM_listValues()
      .filter((k) => k.startsWith("unit-store.https://example.com.download."))
      .length,
    1
  );

  // resolveRecordStatus marks unlocked downloading records as interrupted
  const activeRec = makeRecord({ status: "downloading" });
  assert.equal(resolveRecordStatus(activeRec, false).status, "interrupted");
  assert.equal(resolveRecordStatus(activeRec, true).status, "downloading");

  // withRecordLock enforces mutual exclusion while held
  let releaseLock;
  const lockHeld = store.withRecordLock("rec-1", async (stored) => {
    assert.equal(stored?.attempt, "attempt-1");
    await new Promise((resolve) => {
      releaseLock = resolve;
    });
    return "first";
  });
  await flush();
  const second = await store.withRecordLock("rec-1", () => "second");
  assert.equal(second, undefined);

  // forget skips locked records
  await store.forget([makeRecord()]);
  assert.ok(store.read("rec-1"));

  releaseLock();
  assert.equal(await lockHeld, "first");

  // forget skips stale attempt and deletes matching attempt
  await store.forget([makeRecord({ attempt: "stale-attempt" })]);
  assert.ok(store.read("rec-1"));
  await store.forget([makeRecord()]);
  assert.equal(store.read("rec-1"), undefined);

  // Remote change listener triggers subscriber refresh; local event does not
  const updates = [];
  const unsubscribe = store.subscribe((snapshot) =>
    updates.push(snapshot.length)
  );
  await flush();
  assert.deepEqual(updates, [0]);

  const changedKey = "unit-store.https://example.com.downloads.changed";
  const onChange = changeListeners.get(changedKey);
  assert.equal(typeof onChange, "function");

  globalThis.GM_setValues({
    [store.recordKey("rec-2")]: makeRecord({ id: "rec-2" }),
  });
  onChange(changedKey, "a", "b", false);
  await flush();
  assert.deepEqual(updates, [0]);

  onChange(changedKey, "b", "c", true);
  await flush();
  assert.deepEqual(updates, [0, 1]);
  unsubscribe();
});

test("treats negative or non-positive total from GM_xmlhttpRequest as unknown size", async () => {
  const { item } = arrange();
  let progressHandler;
  let loadHandler;
  globalThis.GM_xmlhttpRequest = (handlers) => {
    progressHandler = handlers.onprogress;
    loadHandler = handlers.onload;
    return { abort() {} };
  };
  const seen = [];
  const manager = createDownloadManager({
    namespace: "unknown-total",
    progressPersistMs: () => 0,
  });
  const done = manager.start(item("no-length"), (record) => seen.push(record));
  await flush();

  progressHandler({ loaded: 1536, total: -1, lengthComputable: true });
  assert.equal(seen.at(-1)?.loaded, 1536);
  assert.equal(seen.at(-1)?.total, null);

  progressHandler({ loaded: 2048, total: 0, lengthComputable: true });
  assert.equal(seen.at(-1)?.loaded, 2048);
  assert.equal(seen.at(-1)?.total, null);

  const [stored] = await manager.records();
  assert.equal(stored.loaded, 2048);
  assert.equal(stored.total, null);

  loadHandler({
    status: 200,
    response: new Blob(["image"], { type: "image/png" }),
  });
  assert.equal(await done, "completed");
});

test("download panel shows indeterminate progress bar and downloaded size only when total is missing or negative", async () => {
  class FakeNode extends EventTarget {
    constructor(tagName) {
      super();
      this.tagName = tagName.toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.attributes = new Map();
      this.dataset = {};
      this.style = {};
      this.hidden = false;
      this.textContent = "";
      this.innerHTML = "";
      this.className = "";
      this.id = "";
    }
    get firstElementChild() {
      return this.children[0] ?? null;
    }
    get nextElementSibling() {
      if (!this.parentNode) return null;
      const index = this.parentNode.children.indexOf(this);
      return index >= 0 ? (this.parentNode.children[index + 1] ?? null) : null;
    }
    get isConnected() {
      return this.parentNode !== null;
    }
    append(...nodes) {
      for (const node of nodes) {
        node.parentNode = this;
        this.children.push(node);
      }
    }
    insertBefore(node, ref) {
      if (node.parentNode) {
        const idx = node.parentNode.children.indexOf(node);
        if (idx >= 0) node.parentNode.children.splice(idx, 1);
      }
      node.parentNode = this;
      const refIdx = ref ? this.children.indexOf(ref) : -1;
      if (refIdx >= 0) this.children.splice(refIdx, 0, node);
      else this.children.push(node);
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
    setAttribute(name, value) {
      this.attributes.set(name, String(value));
    }
    getAttribute(name) {
      return this.attributes.get(name) ?? null;
    }
    hasAttribute(name) {
      return this.attributes.has(name);
    }
    removeAttribute(name) {
      this.attributes.delete(name);
    }
    set value(v) {
      this.attributes.set("value", String(v));
    }
    get value() {
      const raw = this.attributes.get("value");
      return raw === undefined ? 0 : Number(raw);
    }
    getBoundingClientRect() {
      return {
        left: 100,
        top: 100,
        right: 140,
        bottom: 140,
        width: 40,
        height: 40,
      };
    }
    closest() {
      return null;
    }
    focus() {}
    querySelector(selector) {
      const match = (node) => {
        if (selector.startsWith("#")) return node.id === selector.slice(1);
        if (selector.startsWith("."))
          return node.className.split(/\s+/).includes(selector.slice(1));
        return node.tagName === selector.toUpperCase();
      };
      const queue = [...this.children];
      while (queue.length) {
        const next = queue.shift();
        if (match(next)) return next;
        queue.push(...next.children);
      }
      return null;
    }
  }

  const win = Object.assign(new EventTarget(), {
    innerWidth: 1280,
    innerHeight: 720,
  });
  const doc = Object.assign(new EventTarget(), {
    defaultView: win,
    createElement: (tag) => new FakeNode(tag),
    addEventListener: EventTarget.prototype.addEventListener,
  });
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  globalThis.CSSStyleSheet = class {
    constructor() {
      this.css = "";
    }
    replaceSync(css) {
      this.css = css;
    }
  };
  const root = Object.assign(new FakeNode("shadow-root"), {
    ownerDocument: doc,
    activeElement: null,
    adoptedStyleSheets: [],
  });
  const dockRoot = Object.assign(new FakeNode("dock-root"), {
    ownerDocument: doc,
    adoptedStyleSheets: [],
  });
  const toggle = new FakeNode("button");
  const host = {
    root,
    dockRoot,
    addDockButton: () => toggle,
  };

  let emitRecords;
  const manager = {
    subscribe: (listener) => {
      emitRecords = listener;
      return () => {};
    },
    isLocal: () => true,
    cancel: () => {},
    retry: async () => undefined,
    remove: async () => 0,
    removeRecord: async () => 0,
  };
  const i18n = createI18n("en", {}, () => "en");

  mountDownloadPanel(host, manager, i18n);
  toggle.dispatchEvent(new Event("click"));

  const styleText = [
    ...root.adoptedStyleSheets.map((sheet) => sheet.css),
    ...root.children
      .filter((node) => node.tagName === "STYLE")
      .map((node) => node.textContent),
  ].join("\n");
  assert.match(styleText, /progress:indeterminate/);
  assert.match(styleText, /@keyframes pp-download-indeterminate/);

  const baseRecord = {
    id: "rec-1",
    attempt: "a1",
    url: "https://i.pximg.net/img-original/1_p0.png",
    filename: "1_p0.png",
    status: "downloading",
    createdAt: Date.now(),
    loaded: 1536,
    total: -1,
  };

  emitRecords([baseRecord]);
  const list = root.querySelector("ul");
  const row = list.children[0];
  const status = row.querySelector("small");
  const progress = row.querySelector("progress");

  assert.equal(progress.hidden, false);
  assert.equal(progress.hasAttribute("value"), false);
  assert.equal(status.textContent, "Downloading 1.5 KB");

  emitRecords([{ ...baseRecord, total: null }]);
  assert.equal(progress.hasAttribute("value"), false);
  assert.equal(status.textContent, "Downloading 1.5 KB");

  emitRecords([{ ...baseRecord, total: 4096 }]);
  assert.equal(progress.hasAttribute("value"), true);
  assert.equal(progress.value, 37);
  assert.equal(status.textContent, "Downloading 37% · 1.5 KB / 4.0 KB");
});

test("batch retry coalesces full store refreshes and history trims", async () => {
  const { pending, item } = arrange();
  const manager = createDownloadManager({ namespace: "batch-retry" });
  const failedRuns = [];
  for (let index = 0; index < 20; index++) {
    failedRuns.push(manager.start(item("batch-" + index)));
  }
  await flush();
  while (pending.length) pending.shift().fail();
  for (let round = 0; round < 5; round++) {
    await flush();
    while (pending.length) pending.shift().fail();
  }
  await Promise.all(failedRuns);

  const failed = (await manager.records()).filter(
    (record) => record.status === "failed"
  );
  assert.equal(failed.length, 20);

  let fullReads = 0;
  let recordsRead = 0;
  const rawListValues = globalThis.GM_listValues;
  const rawGetValues = globalThis.GM_getValues;
  globalThis.GM_listValues = () => {
    fullReads += 1;
    return rawListValues();
  };
  globalThis.GM_getValues = (keys) => {
    if (keys.length > 1) recordsRead += keys.length;
    return rawGetValues(keys);
  };

  let notifications = 0;
  const unsubscribe = manager.subscribe(() => {
    notifications += 1;
  });
  await flush();
  fullReads = 0;
  recordsRead = 0;
  notifications = 0;

  const retries = failed.map(({ id }) => manager.retry(id));
  await flush();

  assert.equal(pending.length, 5);
  assert.equal(fullReads, 2);
  assert.equal(recordsRead, 40);
  assert.equal(notifications, 1);

  while (pending.length) pending.shift().complete();
  for (let round = 0; round < 5; round++) {
    await flush();
    while (pending.length) pending.shift().complete();
  }
  assert.deepEqual(await Promise.all(retries), Array(20).fill("completed"));
  unsubscribe();
});

test("isMediaBlob accepts video blobs and rejects HTML error responses", () => {
  assert.equal(isMediaBlob(new Blob(["mp4"], { type: "video/mp4" })), true);
  assert.equal(isMediaBlob(new Blob(["png"], { type: "image/png" })), true);
  assert.equal(isMediaBlob(new Blob([], { type: "video/mp4" })), false);
  assert.equal(
    isMediaBlob(new Blob(["<html/>"], { type: "text/html" })),
    false
  );
});

test("startGenerated forwards record updates to optional onRecord callback", async () => {
  arrange();
  const manager = createDownloadManager({
    namespace: "generated-record-callback",
    progressPersistMs: () => 0,
  });
  const updates = [];
  const result = manager.startGenerated(
    {
      filename: "clip.gif",
      createBlob: async (report) => {
        report(35);
        report(80);
        return new Blob(["gif"], { type: "image/gif" });
      },
    },
    undefined,
    (record) =>
      updates.push({ status: record.status, progress: record.progress })
  );
  assert.equal(await result, "completed");
  assert.ok(
    updates.some((u) => u.status === "downloading" && u.progress === 35)
  );
  assert.ok(
    updates.some((u) => u.status === "downloading" && u.progress === 80)
  );
  assert.equal(updates.at(-1)?.status, "completed");
});
