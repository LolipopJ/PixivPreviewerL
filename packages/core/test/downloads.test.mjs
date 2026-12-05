import assert from "node:assert/strict";
import test from "node:test";

import {
  createDownloadManager,
  isRetryable,
} from "../src/downloads/manager.ts";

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
    assert.deepEqual(names, ["r18/late.png"]);
  } finally {
    delete globalThis.GM_download;
  }
});

test("supports dynamic stall timeout, dynamic limits, completedAt, empty MIME, and directory fallback", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const { pending, item } = arrange();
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
  assert.equal(await d1, "completed");
  assert.deepEqual(fallbacks, ["r18"]);
  assert.equal(typeof (await manager.records())[0].completedAt, "number");

  const d2 = manager.start(item("b"));
  t.mock.timers.tick(10);
  pending[1].complete("application/octet-stream");
  assert.equal(await d2, "completed");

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
  await Promise.resolve();
  await Promise.resolve();

  const snapshot = await manager.records();
  assert.equal(snapshot.filter((r) => r.status === "completed").length, 1);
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

test("generated downloads report percent progress and complete into history", async () => {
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

test("failed generated downloads cannot be retried but can be removed", async () => {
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
