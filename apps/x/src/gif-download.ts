import { requestBlob } from "@previewer/core/infra/request";

import type { DemuxedMp4Track } from "#mp4";
import { demuxMp4 } from "#mp4";

type GifencModule = typeof import("@bbrc-studios/gifenc");

const MAX_GIF_FPS = 20;
const MAX_GIF_DIMENSION = 720;
const DECODE_QUEUE_LIMIT = 8;
const FETCH_PROGRESS_END = 20;
const ENCODE_PROGRESS_END = 99;
const QUEUE_KEEP_ALIVE_MS = 10_000;

export interface TranscodeParams {
  buffer: ArrayBuffer;
  track: DemuxedMp4Track;
  maxFps: number;
  maxDimension: number;
  decodeQueueLimit: number;
}

interface WorkerReadyMessage {
  type: "ready";
}

interface WorkerProgressMessage {
  type: "progress";
  percent: number;
}

interface WorkerDoneMessage {
  type: "done";
  bytes: Uint8Array;
}

interface WorkerErrorMessage {
  type: "error";
  message: string;
}

type WorkerOutMessage =
  | WorkerReadyMessage
  | WorkerProgressMessage
  | WorkerDoneMessage
  | WorkerErrorMessage;

interface WorkerScopeLike {
  onmessage: ((event: MessageEvent<TranscodeParams>) => void) | null;
  postMessage(message: WorkerOutMessage, transfer?: Transferable[]): void;
}

function createAbortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

function getMainThreadGifenc(): GifencModule | null {
  const globalObj = (
    typeof unsafeWindow !== "undefined" ? unsafeWindow : globalThis
  ) as { __xPreviewerGifenc?: GifencModule };
  const mod =
    globalObj.__xPreviewerGifenc ??
    (globalThis as { __xPreviewerGifenc?: GifencModule }).__xPreviewerGifenc;
  if (
    !mod ||
    typeof mod.GIFEncoder !== "function" ||
    typeof mod.quantize !== "function" ||
    typeof mod.applyPalette !== "function"
  ) {
    return null;
  }
  return mod;
}

function readResourceGifencSource(): string | null {
  if (typeof GM_getResourceText !== "function") return null;
  try {
    const source = GM_getResourceText("gifenc");
    return source && source.trim() ? source : null;
  } catch {
    return null;
  }
}

function defaultYieldToMain(): Promise<void> {
  const scheduler = (
    globalThis as { scheduler?: { yield?: () => Promise<void> } }
  ).scheduler;
  if (scheduler?.yield) return scheduler.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// Serialized via `.toString()` into a Dedicated Web Worker: do not reference
// any outer module symbols, constants, or helpers inside this function.
export async function transcodeMp4TrackToGif(
  gifenc: GifencModule,
  params: TranscodeParams,
  onProgress: (percent: number) => void,
  signal: AbortSignal | undefined,
  yieldToMain?: () => Promise<void>
): Promise<Uint8Array> {
  const { buffer, track, maxFps, maxDimension, decodeQueueLimit } = params;
  const samples = track.samples;
  if (!samples.length) {
    throw new Error("MP4 video track contains no samples");
  }
  if (typeof VideoDecoder !== "function") {
    throw new Error("WebCodecs VideoDecoder is unavailable");
  }
  if (typeof EncodedVideoChunk !== "function") {
    throw new Error("WebCodecs EncodedVideoChunk is unavailable");
  }
  if (typeof OffscreenCanvas !== "function") {
    throw new Error("OffscreenCanvas is unavailable");
  }

  const abortError = () => new DOMException("Aborted", "AbortError");
  if (signal?.aborted) {
    throw abortError();
  }

  const minIntervalUs = Math.max(
    1,
    Math.round(1_000_000 / Math.max(1, maxFps))
  );
  const sampleEpsilonUs = 500;
  const defaultDurationUs =
    track.defaultFrameDurationUs > 0
      ? track.defaultFrameDurationUs
      : minIntervalUs;

  const encoder = gifenc.GIFEncoder();
  let canvas: OffscreenCanvas | undefined;
  let context: OffscreenCanvasRenderingContext2D | null = null;
  let outWidth = 0;
  let outHeight = 0;
  let wroteFrames = 0;
  let delayRemainderMs = 0;
  let lastPercent = -1;
  let decodedCount = 0;
  let nextSampleUs: number | undefined;
  let fatalError: unknown = null;
  let aborted = false;
  let backpressureWaiters: Array<() => void> = [];

  const wakeBackpressureWaiters = () => {
    if (!backpressureWaiters.length) return;
    const waiters = backpressureWaiters;
    backpressureWaiters = [];
    for (const resolve of waiters) resolve();
  };

  let rejectAbort: ((reason: DOMException) => void) | undefined;
  const abortPromise = new Promise<never>((_resolve, reject) => {
    rejectAbort = reject;
  });
  abortPromise.catch(() => {});

  let prev:
    | {
        rgba: Uint8ClampedArray;
        startUs: number;
        endUs: number;
      }
    | undefined;

  const reportProgress = (percent: number) => {
    const clamped = Math.min(100, Math.max(0, Math.round(percent)));
    if (clamped <= lastPercent && clamped < 100) return;
    lastPercent = clamped;
    onProgress(clamped);
  };

  const emitFrame = (rgba: Uint8ClampedArray, durationUs: number) => {
    const idealMs = Math.max(1, durationUs / 1000) + delayRemainderMs;
    const roundedMs = Math.max(20, Math.round(idealMs / 10) * 10);
    delayRemainderMs = idealMs - roundedMs;
    const palette = gifenc.quantize(rgba, 256, { format: "rgb565" });
    const indexed = gifenc.applyPalette(rgba, palette, "rgb565");
    encoder.writeFrame(indexed, outWidth, outHeight, {
      palette,
      delay: roundedMs,
      ...(wroteFrames === 0 ? { repeat: 0 } : {}),
    });
    wroteFrames += 1;
  };

  const handleFrame = (frame: VideoFrame) => {
    let closed = false;
    try {
      if (fatalError || aborted) return;
      decodedCount += 1;
      const startUs = Number.isFinite(frame.timestamp) ? frame.timestamp : 0;
      const durationUs =
        typeof frame.duration === "number" && frame.duration > 0
          ? frame.duration
          : defaultDurationUs;
      const endUs = startUs + durationUs;

      if (
        prev &&
        nextSampleUs !== undefined &&
        startUs + sampleEpsilonUs < nextSampleUs
      ) {
        if (endUs > prev.endUs) prev.endUs = endUs;
        return;
      }

      const displayW =
        frame.displayWidth > 0 ? frame.displayWidth : track.codedWidth;
      const displayH =
        frame.displayHeight > 0 ? frame.displayHeight : track.codedHeight;
      if (!canvas || !context) {
        const largest = Math.max(displayW, displayH);
        const scale = largest > maxDimension ? maxDimension / largest : 1;
        outWidth = Math.max(1, Math.round(displayW * scale));
        outHeight = Math.max(1, Math.round(displayH * scale));
        canvas = new OffscreenCanvas(outWidth, outHeight);
        context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) {
          throw new Error("Unable to create GIF OffscreenCanvas context");
        }
      }

      context.drawImage(frame, 0, 0, outWidth, outHeight);
      const rgba = context.getImageData(0, 0, outWidth, outHeight).data;
      frame.close();
      closed = true;

      if (!prev) {
        nextSampleUs = startUs + minIntervalUs;
      } else {
        const spanUs =
          startUs > prev.startUs
            ? startUs - prev.startUs
            : Math.max(1, prev.endUs - prev.startUs);
        emitFrame(prev.rgba, spanUs);
        while (
          nextSampleUs !== undefined &&
          nextSampleUs <= startUs + sampleEpsilonUs
        ) {
          nextSampleUs += minIntervalUs;
        }
      }
      prev = { rgba, startUs, endUs };
      reportProgress((decodedCount / samples.length) * 95);
    } catch (error) {
      fatalError = fatalError ?? error;
      wakeBackpressureWaiters();
    } finally {
      if (!closed) frame.close();
    }
  };

  const decoder = new VideoDecoder({
    output: (frame) => {
      if (fatalError || aborted) {
        frame.close();
        return;
      }
      handleFrame(frame);
    },
    error: (error) => {
      fatalError = fatalError ?? error;
      wakeBackpressureWaiters();
    },
  });

  const onDequeue = () => {
    if (decoder.decodeQueueSize < decodeQueueLimit) {
      wakeBackpressureWaiters();
    }
  };
  if (typeof decoder.addEventListener === "function") {
    decoder.addEventListener("dequeue", onDequeue);
  }

  const onAbort = () => {
    if (aborted) return;
    aborted = true;
    wakeBackpressureWaiters();
    if (decoder.state !== "closed") {
      decoder.close();
    }
    rejectAbort?.(abortError());
  };
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    decoder.configure({
      codec: track.codec,
      codedWidth: track.codedWidth,
      codedHeight: track.codedHeight,
      description: track.description,
    });

    for (let i = 0; i < samples.length; i += 1) {
      if (fatalError) throw fatalError;
      if (aborted) throw abortError();
      while (
        decoder.decodeQueueSize >= decodeQueueLimit &&
        !fatalError &&
        !aborted
      ) {
        await new Promise<void>((resolve) => {
          backpressureWaiters.push(resolve);
        });
      }
      if (fatalError) throw fatalError;
      if (aborted) throw abortError();

      const sample = samples[i];
      const chunk = new EncodedVideoChunk({
        type: sample.key ? "key" : "delta",
        timestamp: sample.timestampUs,
        duration: sample.durationUs,
        data: new Uint8Array(buffer, sample.offset, sample.size),
      });
      decoder.decode(chunk);
      if (yieldToMain) {
        await yieldToMain();
      }
    }

    if (fatalError) throw fatalError;
    if (aborted) throw abortError();
    await Promise.race([decoder.flush(), abortPromise]);
    if (fatalError) throw fatalError;
    if (aborted) throw abortError();

    if (prev) {
      const lastDurationUs =
        prev.endUs > prev.startUs
          ? prev.endUs - prev.startUs
          : defaultDurationUs;
      emitFrame(prev.rgba, lastDurationUs);
      prev = undefined;
    }
    if (!wroteFrames) {
      throw new Error("MP4 video track produced no decodable frames");
    }

    encoder.finish();
    reportProgress(100);
    return encoder.bytes();
  } finally {
    wakeBackpressureWaiters();
    signal?.removeEventListener("abort", onAbort);
    if (typeof decoder.removeEventListener === "function") {
      decoder.removeEventListener("dequeue", onDequeue);
    }
    if (decoder.state !== "closed") {
      decoder.close();
    }
  }
}

// Serialized via `.toString()` into a Dedicated Web Worker: do not reference
// any outer module symbols inside this function.
function gifWorkerBootstrap(
  gifenc: GifencModule,
  transcode: typeof transcodeMp4TrackToGif
) {
  const scope = self as unknown as WorkerScopeLike;
  scope.onmessage = (event: MessageEvent<TranscodeParams>) => {
    const params = event.data;
    void transcode(
      gifenc,
      params,
      (percent) => scope.postMessage({ type: "progress", percent }),
      undefined
    ).then(
      (bytes) => {
        scope.postMessage({ type: "done", bytes }, [bytes.buffer]);
      },
      (error: unknown) => {
        const message =
          error instanceof Error ? error.message : String(error ?? "Failed");
        scope.postMessage({ type: "error", message });
      }
    );
  };
  scope.postMessage({ type: "ready" });
}

export function buildGifWorkerScript(gifencSource: string): string {
  return [
    '"use strict";',
    "var exports = {}; var module = { exports: exports };",
    gifencSource,
    `const transcode = ${transcodeMp4TrackToGif.toString()};`,
    `(${gifWorkerBootstrap.toString()})(exports, transcode);`,
  ].join("\n");
}

let activeTranscode = false;
const transcodeWaiters: Array<() => void> = [];

export function runTranscodeExclusive<T>(
  signal: AbortSignal,
  onWaitKeepAlive: () => void,
  task: () => Promise<T>
): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }
  const execute = async () => {
    try {
      signal.throwIfAborted();
      return await task();
    } finally {
      const next = transcodeWaiters.shift();
      if (next) next();
      else activeTranscode = false;
    }
  };
  if (!activeTranscode) {
    activeTranscode = true;
    return execute();
  }
  return new Promise<T>((resolve, reject) => {
    const keepAlive = setInterval(onWaitKeepAlive, QUEUE_KEEP_ALIVE_MS);
    const cleanup = () => {
      clearInterval(keepAlive);
      signal.removeEventListener("abort", onAbort);
    };
    const grant = () => {
      cleanup();
      void execute().then(resolve, reject);
    };
    const onAbort = () => {
      cleanup();
      const index = transcodeWaiters.indexOf(grant);
      if (index >= 0) transcodeWaiters.splice(index, 1);
      reject(createAbortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    transcodeWaiters.push(grant);
  });
}

function runTranscodeInWorker(
  gifencSource: string,
  params: TranscodeParams,
  onProgress: (percent: number) => void,
  signal: AbortSignal
): Promise<{ status: "done"; bytes: Uint8Array } | { status: "unavailable" }> {
  if (
    typeof Worker !== "function" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return Promise.resolve({ status: "unavailable" });
  }
  const script = buildGifWorkerScript(gifencSource);
  const blobUrl = URL.createObjectURL(
    new Blob([script], { type: "text/javascript" })
  );
  let worker: Worker | undefined;
  try {
    worker = new Worker(blobUrl);
  } catch {
    URL.revokeObjectURL(blobUrl);
    return Promise.resolve({ status: "unavailable" });
  }
  const activeWorker = worker;
  return new Promise((resolve, reject) => {
    let settled = false;
    let ready = false;

    const cleanup = () => {
      signal.removeEventListener("abort", onAbort);
      activeWorker.terminate();
      URL.revokeObjectURL(blobUrl);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(createAbortError());
    };

    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });

    activeWorker.onmessage = (event: MessageEvent<WorkerOutMessage>) => {
      if (settled) return;
      const msg = event.data;
      if (msg.type === "ready") {
        ready = true;
        try {
          activeWorker.postMessage(params, [
            params.buffer,
            params.track.description.buffer,
          ]);
        } catch {
          settled = true;
          cleanup();
          resolve({ status: "unavailable" });
        }
      } else if (msg.type === "progress") {
        onProgress(msg.percent);
      } else if (msg.type === "done") {
        settled = true;
        cleanup();
        resolve({ status: "done", bytes: msg.bytes });
      } else if (msg.type === "error") {
        settled = true;
        cleanup();
        reject(new Error(msg.message));
      }
    };

    activeWorker.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (!ready) {
        resolve({ status: "unavailable" });
      } else {
        reject(new Error("GIF transcoding worker failed"));
      }
    };
  });
}

async function fetchMp4Buffer(
  url: string,
  onProgress: (percent: number) => void,
  onBytes: (loaded: number) => void,
  signal: AbortSignal
): Promise<ArrayBuffer> {
  signal.throwIfAborted();
  let lastPercent = -1;
  const request = requestBlob(url, { anonymous: true }, (loaded, total) => {
    onBytes(loaded);
    if (!total) return;
    const percent = Math.min(
      FETCH_PROGRESS_END,
      (loaded / total) * FETCH_PROGRESS_END
    );
    if (percent < lastPercent + 1) return;
    lastPercent = percent;
    onProgress(percent);
  });
  const abort = () => request.abort();
  signal.addEventListener("abort", abort, { once: true });
  try {
    const blob = await request.promise;
    if (
      !(blob instanceof Blob) ||
      blob.size <= 0 ||
      (blob.type &&
        !blob.type.startsWith("video/") &&
        blob.type !== "application/octet-stream")
    ) {
      throw new Error("GIF source did not return a video");
    }
    onProgress(FETCH_PROGRESS_END);
    return await blob.arrayBuffer();
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

export async function createTwitterGif({
  url,
  onProgress,
  onBytes,
  signal,
}: {
  url: string;
  onProgress: (percent: number) => void;
  onBytes: (loaded: number) => void;
  signal: AbortSignal;
}): Promise<Blob> {
  const buffer = await fetchMp4Buffer(url, onProgress, onBytes, signal);
  signal.throwIfAborted();

  let keepAliveBytes = buffer.byteLength;
  const mapEncodeProgress = (percent: number) => {
    const mapped =
      FETCH_PROGRESS_END +
      Math.round(
        (Math.min(100, Math.max(0, percent)) / 100) *
          (ENCODE_PROGRESS_END - FETCH_PROGRESS_END)
      );
    onProgress(mapped);
  };

  return runTranscodeExclusive(
    signal,
    () => {
      keepAliveBytes += 1;
      onBytes(keepAliveBytes);
    },
    async () => {
      const track = demuxMp4(buffer);
      const params: TranscodeParams = {
        buffer,
        track,
        maxFps: MAX_GIF_FPS,
        maxDimension: MAX_GIF_DIMENSION,
        decodeQueueLimit: DECODE_QUEUE_LIMIT,
      };
      const gifencSource = readResourceGifencSource();
      let gifBytes: Uint8Array | undefined;
      if (gifencSource) {
        const result = await runTranscodeInWorker(
          gifencSource,
          params,
          mapEncodeProgress,
          signal
        );
        if (result.status === "done") {
          gifBytes = result.bytes;
        }
      }
      if (!gifBytes) {
        signal.throwIfAborted();
        const gifenc = getMainThreadGifenc();
        if (!gifenc) {
          throw new Error("gifenc dependency is unavailable");
        }
        gifBytes = await transcodeMp4TrackToGif(
          gifenc,
          params,
          mapEncodeProgress,
          signal,
          defaultYieldToMain
        );
      }
      onProgress(100);
      return new Blob([gifBytes as Uint8Array<ArrayBuffer>], {
        type: "image/gif",
      });
    }
  );
}
