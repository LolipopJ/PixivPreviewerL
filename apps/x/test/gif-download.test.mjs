import assert from "node:assert/strict";
import test from "node:test";

import {
  buildGifWorkerScript,
  runTranscodeExclusive,
  transcodeMp4TrackToGif,
} from "../src/gif-download.ts";

function installWebCodecsMocks({
  decodedFrames,
  onConfigure,
  onDecode,
  dequeueAfter = 0,
}) {
  const prev = {
    VideoDecoder: globalThis.VideoDecoder,
    EncodedVideoChunk: globalThis.EncodedVideoChunk,
    OffscreenCanvas: globalThis.OffscreenCanvas,
  };
  let canvasSize = null;
  let closedCount = 0;
  let maxQueueSeen = 0;

  globalThis.EncodedVideoChunk = class {
    constructor(init) {
      Object.assign(this, init);
    }
  };

  globalThis.OffscreenCanvas = class {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      canvasSize = { width, height };
    }
    getContext() {
      return {
        drawImage() {},
        getImageData(_x, _y, w, h) {
          return { data: new Uint8ClampedArray(w * h * 4) };
        },
      };
    }
  };

  globalThis.VideoDecoder = class extends EventTarget {
    constructor({ output, error }) {
      super();
      this.output = output;
      this.error = error;
      this.decodeQueueSize = 0;
      this.state = "unconfigured";
    }
    configure(config) {
      this.state = "configured";
      onConfigure?.(config);
    }
    decode(chunk) {
      this.decodeQueueSize += 1;
      if (this.decodeQueueSize > maxQueueSeen) {
        maxQueueSeen = this.decodeQueueSize;
      }
      onDecode?.(chunk, this);
      if (dequeueAfter > 0 && this.decodeQueueSize >= dequeueAfter) {
        setTimeout(() => {
          this.decodeQueueSize = Math.max(
            0,
            this.decodeQueueSize - dequeueAfter
          );
          this.dispatchEvent(new Event("dequeue"));
        }, 5);
      }
    }
    async flush() {
      for (const spec of decodedFrames) {
        const frame = {
          timestamp: spec.timestamp,
          duration: spec.duration,
          displayWidth: spec.width,
          displayHeight: spec.height,
          close() {
            closedCount += 1;
          },
        };
        this.output(frame);
      }
    }
    close() {
      this.state = "closed";
    }
  };

  return {
    getCanvasSize: () => canvasSize,
    getClosedCount: () => closedCount,
    getMaxQueueSeen: () => maxQueueSeen,
    restore() {
      globalThis.VideoDecoder = prev.VideoDecoder;
      globalThis.EncodedVideoChunk = prev.EncodedVideoChunk;
      globalThis.OffscreenCanvas = prev.OffscreenCanvas;
    },
  };
}

function createMockGifenc() {
  const frames = [];
  let finished = false;
  // Match real gifenc behavior: bytes() already returns a sliced copy.
  const backing = new Uint8Array(64);
  backing.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
  return {
    frames,
    isFinished: () => finished,
    module: {
      GIFEncoder: () => ({
        writeFrame(_index, width, height, opts) {
          frames.push({ width, height, ...opts });
        },
        finish() {
          finished = true;
        },
        bytes() {
          return backing.slice(0, 6);
        },
      }),
      quantize: () => [[0, 0, 0]],
      applyPalette: () => new Uint8Array(1),
    },
  };
}

test("transcodeMp4TrackToGif caps at 20fps with drift-free delays, closes all frames, applies backpressure, and slices bytes", async () => {
  const decodedFrames = [
    { timestamp: 0, duration: 33_333, width: 480, height: 640 },
    { timestamp: 33_333, duration: 33_333, width: 480, height: 640 }, // dropped (< 50ms)
    { timestamp: 66_666, duration: 33_333, width: 480, height: 640 }, // kept
    { timestamp: 100_000, duration: 33_333, width: 480, height: 640 }, // dropped
    { timestamp: 133_333, duration: 33_333, width: 480, height: 640 }, // kept
  ];
  const mocks = installWebCodecsMocks({ decodedFrames, dequeueAfter: 2 });
  const gif = createMockGifenc();
  try {
    const buffer = new Uint8Array(50).buffer;
    const samples = Array.from({ length: 5 }, (_, i) => ({
      key: i === 0,
      timestampUs: i * 33_333,
      durationUs: 33_333,
      offset: i * 10,
      size: 10,
    }));
    const bytes = await transcodeMp4TrackToGif(
      gif.module,
      {
        buffer,
        track: {
          codec: "avc1.64001f",
          codedWidth: 480,
          codedHeight: 640,
          description: new Uint8Array([1, 0x64, 0, 0x1f]),
          defaultFrameDurationUs: 33_333,
          samples,
        },
        maxFps: 20,
        maxDimension: 720,
        decodeQueueLimit: 2,
      },
      () => {},
      undefined,
      () => Promise.resolve()
    );

    assert.equal(gif.isFinished(), true);
    assert.equal(bytes.byteLength, 6);
    assert.equal(bytes.buffer.byteLength, 6);
    assert.equal(mocks.getClosedCount(), 5);
    assert.equal(mocks.getMaxQueueSeen(), 2);
    // 480x640 is <= 720 so preserved untouched
    assert.deepEqual(mocks.getCanvasSize(), { width: 480, height: 640 });
    assert.equal(gif.frames.length, 3);
    assert.equal(gif.frames[0].repeat, 0);
    assert.equal(gif.frames[1].repeat, undefined);
    assert.deepEqual(
      gif.frames.map((f) => f.delay),
      [70, 30, 70]
    );
  } finally {
    mocks.restore();
  }
});

test("transcodeMp4TrackToGif preserves playback speed for 19-30fps and variable-duration last frames", async () => {
  for (const fps of [19, 20, 21, 22, 23, 30]) {
    const durationUs = 1_000_000 / fps;
    const decodedFrames = Array.from({ length: fps }, (_, i) => ({
      timestamp: Math.round(i * durationUs),
      duration: Math.round(durationUs),
      width: 100,
      height: 100,
    }));
    const mocks = installWebCodecsMocks({ decodedFrames });
    const gif = createMockGifenc();
    try {
      await transcodeMp4TrackToGif(
        gif.module,
        {
          buffer: new Uint8Array(fps).buffer,
          track: {
            codec: "avc1.64001f",
            codedWidth: 100,
            codedHeight: 100,
            description: new Uint8Array([1, 0x64, 0, 0x1f]),
            defaultFrameDurationUs: Math.round(durationUs),
            samples: decodedFrames.map((f, i) => ({
              key: i === 0,
              timestampUs: f.timestamp,
              durationUs: f.duration,
              offset: i,
              size: 1,
            })),
          },
          maxFps: 20,
          maxDimension: 720,
          decodeQueueLimit: fps + 1,
        },
        () => {},
        undefined,
        () => Promise.resolve()
      );
      const totalMs = gif.frames.reduce((sum, f) => sum + f.delay, 0);
      assert.equal(totalMs, 1000, `${fps}fps total delay mismatch`);
    } finally {
      mocks.restore();
    }
  }

  // Two frames: 500ms then 50ms -> must preserve 550ms instead of inflating last frame
  const vfrFrames = [
    { timestamp: 0, duration: 500_000, width: 100, height: 100 },
    { timestamp: 500_000, duration: 50_000, width: 100, height: 100 },
  ];
  const mocks = installWebCodecsMocks({ decodedFrames: vfrFrames });
  const gif = createMockGifenc();
  try {
    await transcodeMp4TrackToGif(
      gif.module,
      {
        buffer: new Uint8Array(2).buffer,
        track: {
          codec: "avc1.64001f",
          codedWidth: 100,
          codedHeight: 100,
          description: new Uint8Array([1, 0x64, 0, 0x1f]),
          defaultFrameDurationUs: 275_000,
          samples: vfrFrames.map((f, i) => ({
            key: i === 0,
            timestampUs: f.timestamp,
            durationUs: f.duration,
            offset: i,
            size: 1,
          })),
        },
        maxFps: 20,
        maxDimension: 720,
        decodeQueueLimit: 8,
      },
      () => {},
      undefined,
      () => Promise.resolve()
    );
    assert.deepEqual(
      gif.frames.map((f) => f.delay),
      [500, 50]
    );
  } finally {
    mocks.restore();
  }
});

test("transcodeMp4TrackToGif downscales frames exceeding maxDimension and aborts cleanly", async () => {
  const mocks = installWebCodecsMocks({
    decodedFrames: [
      { timestamp: 0, duration: 50_000, width: 1440, height: 960 },
    ],
  });
  const gif = createMockGifenc();
  try {
    const buffer = new Uint8Array(10).buffer;
    const track = {
      codec: "avc1.64001f",
      codedWidth: 1440,
      codedHeight: 960,
      description: new Uint8Array([1, 0x64, 0, 0x1f]),
      defaultFrameDurationUs: 50_000,
      samples: [
        { key: true, timestampUs: 0, durationUs: 50_000, offset: 0, size: 10 },
      ],
    };
    await transcodeMp4TrackToGif(
      gif.module,
      { buffer, track, maxFps: 20, maxDimension: 720, decodeQueueLimit: 8 },
      () => {},
      undefined,
      () => Promise.resolve()
    );
    assert.deepEqual(mocks.getCanvasSize(), { width: 720, height: 480 });

    const abortedController = new AbortController();
    abortedController.abort();
    await assert.rejects(
      transcodeMp4TrackToGif(
        gif.module,
        { buffer, track, maxFps: 20, maxDimension: 720, decodeQueueLimit: 8 },
        () => {},
        abortedController.signal,
        () => Promise.resolve()
      ),
      { name: "AbortError" }
    );
  } finally {
    mocks.restore();
  }
});

test("aborting a stalled decode queue closes decoder immediately and releases exclusive slot", async () => {
  const prev = {
    VideoDecoder: globalThis.VideoDecoder,
    EncodedVideoChunk: globalThis.EncodedVideoChunk,
    OffscreenCanvas: globalThis.OffscreenCanvas,
  };
  let closed = false;
  globalThis.EncodedVideoChunk = class {
    constructor(init) {
      Object.assign(this, init);
    }
  };
  globalThis.OffscreenCanvas = class {
    constructor(width, height) {
      this.width = width;
      this.height = height;
    }
    getContext() {
      return {
        drawImage() {},
        getImageData: (_x, _y, w, h) => ({
          data: new Uint8ClampedArray(w * h * 4),
        }),
      };
    }
  };
  globalThis.VideoDecoder = class extends EventTarget {
    constructor() {
      super();
      this.decodeQueueSize = 0;
      this.state = "unconfigured";
    }
    configure() {
      this.state = "configured";
    }
    decode() {
      // Saturate queue and never emit dequeue
      this.decodeQueueSize = 8;
    }
    flush() {
      return new Promise(() => {});
    }
    close() {
      this.state = "closed";
      closed = true;
    }
  };

  try {
    const controller = new AbortController();
    const gif = createMockGifenc();
    const track = {
      codec: "avc1.64001f",
      codedWidth: 100,
      codedHeight: 100,
      description: new Uint8Array([1, 0x64, 0, 0x1f]),
      defaultFrameDurationUs: 50_000,
      samples: [
        { key: true, timestampUs: 0, durationUs: 50_000, offset: 0, size: 1 },
        {
          key: false,
          timestampUs: 50_000,
          durationUs: 50_000,
          offset: 1,
          size: 1,
        },
      ],
    };
    const stalled = runTranscodeExclusive(
      controller.signal,
      () => {},
      () =>
        transcodeMp4TrackToGif(
          gif.module,
          {
            buffer: new Uint8Array(2).buffer,
            track,
            maxFps: 20,
            maxDimension: 720,
            decodeQueueLimit: 2,
          },
          () => {},
          controller.signal,
          () => Promise.resolve()
        )
    );
    let secondStarted = false;
    const second = runTranscodeExclusive(
      new AbortController().signal,
      () => {},
      async () => {
        secondStarted = true;
        return "ok";
      }
    );
    await Promise.resolve();
    assert.equal(secondStarted, false);

    controller.abort();
    await assert.rejects(stalled, { name: "AbortError" });
    assert.equal(closed, true);
    assert.equal(await second, "ok");
    assert.equal(secondStarted, true);
  } finally {
    globalThis.VideoDecoder = prev.VideoDecoder;
    globalThis.EncodedVideoChunk = prev.EncodedVideoChunk;
    globalThis.OffscreenCanvas = prev.OffscreenCanvas;
  }
});

test("synchronous frame close keeps at most 1 live VideoFrame under async dequeue and delayed output burst", async () => {
  const prev = {
    VideoDecoder: globalThis.VideoDecoder,
    EncodedVideoChunk: globalThis.EncodedVideoChunk,
    OffscreenCanvas: globalThis.OffscreenCanvas,
  };
  let liveFrames = 0;
  let peakLiveFrames = 0;
  let submitted = 0;
  const pendingChunks = [];
  globalThis.EncodedVideoChunk = class {
    constructor(init) {
      Object.assign(this, init);
    }
  };
  globalThis.OffscreenCanvas = class {
    constructor(width, height) {
      this.width = width;
      this.height = height;
    }
    getContext() {
      return {
        drawImage() {},
        getImageData: (_x, _y, w, h) => ({
          data: new Uint8ClampedArray(w * h * 4),
        }),
      };
    }
  };
  globalThis.VideoDecoder = class extends EventTarget {
    constructor({ output }) {
      super();
      this.output = output;
      this.decodeQueueSize = 0;
      this.state = "unconfigured";
    }
    configure() {
      this.state = "configured";
    }
    decode(chunk) {
      submitted += 1;
      pendingChunks.push(chunk);
      this.decodeQueueSize += 1;
      // Dequeue asynchronously before any output(frame) callback is delivered
      queueMicrotask(() => {
        if (this.decodeQueueSize > 0) {
          this.decodeQueueSize -= 1;
          this.dispatchEvent(new Event("dequeue"));
        }
      });
    }
    async flush() {
      // Deliver all 24 decoded frames in a burst after every chunk was dequeued
      for (const chunk of pendingChunks) {
        liveFrames += 1;
        if (liveFrames > peakLiveFrames) peakLiveFrames = liveFrames;
        this.output({
          timestamp: chunk.timestamp,
          duration: chunk.duration,
          displayWidth: 100,
          displayHeight: 100,
          close() {
            liveFrames -= 1;
          },
        });
      }
    }
    close() {
      this.state = "closed";
    }
  };

  try {
    const samples = Array.from({ length: 24 }, (_, i) => ({
      key: i === 0,
      timestampUs: i * 50_000,
      durationUs: 50_000,
      offset: i,
      size: 1,
    }));
    const gif = createMockGifenc();
    await transcodeMp4TrackToGif(
      gif.module,
      {
        buffer: new Uint8Array(24).buffer,
        track: {
          codec: "avc1.64001f",
          codedWidth: 100,
          codedHeight: 100,
          description: new Uint8Array([1, 0x64, 0, 0x1f]),
          defaultFrameDurationUs: 50_000,
          samples,
        },
        maxFps: 20,
        maxDimension: 720,
        decodeQueueLimit: 8,
      },
      () => {},
      undefined,
      () => new Promise((resolve) => setTimeout(resolve, 1))
    );
    assert.equal(submitted, 24);
    assert.equal(peakLiveFrames, 1);
    assert.equal(liveFrames, 0);
  } finally {
    globalThis.VideoDecoder = prev.VideoDecoder;
    globalThis.EncodedVideoChunk = prev.EncodedVideoChunk;
    globalThis.OffscreenCanvas = prev.OffscreenCanvas;
  }
});

test("runTranscodeExclusive serializes tasks and cancels queued task on abort", async () => {
  const events = [];
  let releaseFirst;
  const first = runTranscodeExclusive(
    new AbortController().signal,
    () => {},
    async () => {
      events.push("start-1");
      await new Promise((resolve) => (releaseFirst = resolve));
      events.push("end-1");
      return 1;
    }
  );
  const queuedAbort = new AbortController();
  const cancelled = runTranscodeExclusive(
    queuedAbort.signal,
    () => {},
    async () => {
      events.push("should-not-run");
      return 2;
    }
  );
  const third = runTranscodeExclusive(
    new AbortController().signal,
    () => {},
    async () => {
      events.push("start-3");
      return 3;
    }
  );
  queuedAbort.abort();
  await assert.rejects(cancelled, { name: "AbortError" });
  releaseFirst();
  assert.deepEqual(await Promise.all([first, third]), [1, 3]);
  assert.deepEqual(events, ["start-1", "end-1", "start-3"]);
});

test("buildGifWorkerScript has no unbound outer references and completes ready/start handshake", async () => {
  const mocks = installWebCodecsMocks({
    decodedFrames: [
      { timestamp: 0, duration: 50_000, width: 100, height: 100 },
    ],
  });
  try {
    const messages = [];
    let resolveDone;
    const donePromise = new Promise((resolve) => (resolveDone = resolve));
    const fakeSelf = {
      onmessage: null,
      postMessage(msg) {
        messages.push(msg);
        if (msg.type === "done" || msg.type === "error") resolveDone(msg);
      },
    };
    const mockGifencSource = `
      exports.GIFEncoder = function () {
        var out = new Uint8Array([1, 2, 3]);
        return {
          writeFrame: function () {},
          finish: function () {},
          bytes: function () { return out; }
        };
      };
      exports.quantize = function () { return [[0, 0, 0]]; };
      exports.applyPalette = function () { return new Uint8Array([0]); };
    `;
    const script = buildGifWorkerScript(mockGifencSource);
    new Function("self", script)(fakeSelf);

    assert.equal(messages[0]?.type, "ready");
    fakeSelf.onmessage({
      data: {
        buffer: new Uint8Array(10).buffer,
        track: {
          codec: "avc1.64001f",
          codedWidth: 100,
          codedHeight: 100,
          description: new Uint8Array([1, 0x64, 0, 0x1f]),
          defaultFrameDurationUs: 50_000,
          samples: [
            {
              key: true,
              timestampUs: 0,
              durationUs: 50_000,
              offset: 0,
              size: 10,
            },
          ],
        },
        maxFps: 20,
        maxDimension: 720,
        decodeQueueLimit: 8,
      },
    });
    const result = await donePromise;
    assert.equal(result.type, "done");
    assert.deepEqual(Array.from(result.bytes), [1, 2, 3]);
  } finally {
    mocks.restore();
  }
});
