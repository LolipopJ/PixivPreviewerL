import { requestBlob } from "@previewer/core/infra/request";

import { getCachedUgoiraFrames } from "../databases";
import type { GetUgoiraMetaResponseData } from "../services";
import { iLog } from "../utils/logger";
import { buildApng } from "./apng";
import { getUgoiraMetadata } from "./ugoira-renderer";

const ZIP_PROGRESS_END = 40;
const FRAMES_PROGRESS_END = 95;

export type UgoiraDownloadFormat = "gif" | "apng";

type FflateModule = typeof import("fflate");
type GifencModule = typeof import("@bbrc-studios/gifenc");

type UgoiraDownloadTools = Pick<FflateModule, "unzipSync"> & GifencModule;

type UgoiraDownloadGlobals = {
  fflate?: FflateModule;
  __pixivPreviewerGifenc?: GifencModule;
};

interface UgoiraFrameSource {
  cachedFrames?: { file: string; blob: Blob }[];
  entries?: Record<string, Uint8Array>;
}

let warnedMissingDependencies = false;

// gifenc 只发布 CommonJS 构建，@require 中的 data URL 先为它注入 exports。
// gifenc 1.x 没有官方类型，@bbrc-studios/gifenc 提供同版本的声明文件，仅用于类型检查。
export function getUgoiraDownloadTools(): UgoiraDownloadTools | null {
  const { fflate, __pixivPreviewerGifenc: gifenc } = window as Window &
    UgoiraDownloadGlobals;
  if (
    !fflate ||
    !gifenc ||
    typeof ImageDecoder !== "function" ||
    typeof fflate.unzipSync !== "function" ||
    typeof gifenc.GIFEncoder !== "function"
  ) {
    if (!warnedMissingDependencies) {
      warnedMissingDependencies = true;
      iLog.w("Ugoira download dependencies are unavailable.");
    }
    return null;
  }
  return { unzipSync: fflate.unzipSync, ...gifenc };
}

function yieldToMain(): Promise<void> {
  const scheduler = (
    globalThis as { scheduler?: { yield?: () => Promise<void> } }
  ).scheduler;
  if (scheduler?.yield) return scheduler.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function fetchUgoiraZip(
  source: string,
  onProgress: (percent: number) => void,
  onBytes: (loaded: number) => void,
  signal: AbortSignal
) {
  signal.throwIfAborted();
  let lastPercent = -1;
  const request = requestBlob(
    source,
    { headers: { Referer: "https://www.pixiv.net/" } },
    (loaded, total) => {
      onBytes(loaded);
      if (!total) return;
      const percent = Math.min(
        ZIP_PROGRESS_END,
        (loaded / total) * ZIP_PROGRESS_END
      );
      if (percent < lastPercent + 1) return;
      lastPercent = percent;
      onProgress(percent);
    }
  );
  const abort = () => request.abort();
  signal.addEventListener("abort", abort, { once: true });
  try {
    const blob = await request.promise;
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

async function loadFrameSource({
  tools,
  metadata,
  onProgress,
  onBytes,
  signal,
  cachedFrames,
}: {
  tools: UgoiraDownloadTools;
  metadata: GetUgoiraMetaResponseData;
  onProgress: (percent: number) => void;
  onBytes: (loaded: number) => void;
  signal: AbortSignal;
  cachedFrames?: { file: string; blob: Blob }[];
}): Promise<UgoiraFrameSource> {
  if (cachedFrames) {
    onProgress(ZIP_PROGRESS_END);
    return { cachedFrames };
  }
  const zip = await fetchUgoiraZip(metadata.src, onProgress, onBytes, signal);
  signal.throwIfAborted();
  return { entries: tools.unzipSync(zip) };
}

async function readFrameData(
  source: UgoiraFrameSource,
  index: number,
  file: string
) {
  const cached = source.cachedFrames?.[index];
  if (cached) return new Uint8Array(await cached.blob.arrayBuffer());
  const data = source.entries?.[file];
  if (!data) throw new Error(`Frame ${file} is missing from the Ugoira ZIP`);
  return data;
}

function frameProgress(index: number, total: number) {
  return (
    ZIP_PROGRESS_END +
    Math.round(((index + 1) / total) * (FRAMES_PROGRESS_END - ZIP_PROGRESS_END))
  );
}

async function encodeUgoiraGif({
  tools,
  metadata,
  source,
  onProgress,
  signal,
}: {
  tools: UgoiraDownloadTools;
  metadata: GetUgoiraMetaResponseData;
  source: UgoiraFrameSource;
  onProgress: (percent: number) => void;
  signal: AbortSignal;
}): Promise<Blob> {
  const frames = metadata.frames;
  if (!frames.length) {
    throw new Error("No frames in the Ugoira metadata");
  }
  const encoder = tools.GIFEncoder();
  const hasAlpha = metadata.mime_type.startsWith("image/png");
  const format = hasAlpha ? "rgba4444" : "rgb565";
  let canvas: OffscreenCanvas | undefined;
  let context: OffscreenCanvasRenderingContext2D | null = null;
  let width = 0;
  let height = 0;

  for (let index = 0; index < frames.length; index += 1) {
    signal.throwIfAborted();
    const frame = frames[index];
    const data = await readFrameData(source, index, frame.file);
    const decoder = new ImageDecoder({ data, type: metadata.mime_type });
    let rgba: Uint8ClampedArray;
    try {
      const { image } = await decoder.decode();
      try {
        signal.throwIfAborted();
        if (!canvas || !context) {
          width = image.displayWidth;
          height = image.displayHeight;
          canvas = new OffscreenCanvas(width, height);
          const created = canvas.getContext("2d", {
            willReadFrequently: true,
          });
          if (!created) {
            throw new Error("Unable to create the Ugoira GIF canvas");
          }
          context = created;
        }
        const surface = context;
        surface.clearRect(0, 0, width, height);
        surface.drawImage(image, 0, 0);
        rgba = surface.getImageData(0, 0, width, height).data;
      } finally {
        image.close();
      }
    } finally {
      decoder.close();
    }

    // 每帧单独量化；复用时首帧之外的调色板会丢失后续帧新增的颜色。
    const palette = tools.quantize(
      rgba,
      256,
      hasAlpha ? { format, oneBitAlpha: true } : { format }
    );
    const indexed = tools.applyPalette(rgba, palette, format);
    const transparentIndex = hasAlpha
      ? palette.findIndex((color) => color[3] === 0)
      : -1;
    encoder.writeFrame(indexed, width, height, {
      palette,
      delay: frame.delay,
      transparent: transparentIndex >= 0,
      transparentIndex: transparentIndex >= 0 ? transparentIndex : 0,
    });
    onProgress(frameProgress(index, frames.length));
    // Give the preview UI a chance to repaint between frames.
    await yieldToMain();
  }

  signal.throwIfAborted();
  encoder.finish();
  onProgress(100);
  // gifenc 的类型声明为 ArrayBufferLike，运行时缓冲始终由普通 ArrayBuffer 支持。
  return new Blob([encoder.bytes() as Uint8Array<ArrayBuffer>], {
    type: "image/gif",
  });
}

async function encodeUgoiraApng({
  metadata,
  source,
  onProgress,
  signal,
}: {
  metadata: GetUgoiraMetaResponseData;
  source: UgoiraFrameSource;
  onProgress: (percent: number) => void;
  signal: AbortSignal;
}): Promise<Blob> {
  const frames = metadata.frames;
  if (!frames.length) {
    throw new Error("No frames in the Ugoira metadata");
  }
  const rawFrames: Uint8Array[] = [];
  for (let index = 0; index < frames.length; index += 1) {
    signal.throwIfAborted();
    rawFrames.push(await readFrameData(source, index, frames[index].file));
  }

  // PNG 动图可直接复用原始帧数据，无需解码或重新压缩。
  try {
    const bytes = buildApng(
      rawFrames.map((data, index) => ({
        data,
        delay: frames[index].delay,
      }))
    );
    onProgress(FRAMES_PROGRESS_END);
    onProgress(100);
    return new Blob([bytes as Uint8Array<ArrayBuffer>], {
      type: "image/apng",
    });
  } catch {
    // JPEG、索引色、透明色或 PNG 头不一致时，改用原生 PNG 编码重新组装。
  }

  const canvas = new OffscreenCanvas(1, 1);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("Unable to create the Ugoira APNG canvas");
  }
  let width = 0;
  let height = 0;
  const pngFrames: Uint8Array[] = [];

  for (let index = 0; index < rawFrames.length; index += 1) {
    signal.throwIfAborted();
    const decoder = new ImageDecoder({
      data: rawFrames[index],
      type: metadata.mime_type,
    });
    try {
      const { image } = await decoder.decode();
      try {
        signal.throwIfAborted();
        if (!width || !height) {
          width = image.displayWidth;
          height = image.displayHeight;
          canvas.width = width;
          canvas.height = height;
        }
        context.clearRect(0, 0, width, height);
        context.drawImage(image, 0, 0, width, height);
      } finally {
        image.close();
      }
    } finally {
      decoder.close();
    }
    const blob = await canvas.convertToBlob({ type: "image/png" });
    pngFrames.push(new Uint8Array(await blob.arrayBuffer()));
    onProgress(frameProgress(index, frames.length));
    await yieldToMain();
  }

  const bytes = buildApng(
    pngFrames.map((data, index) => ({
      data,
      delay: frames[index].delay,
    }))
  );
  onProgress(100);
  return new Blob([bytes as Uint8Array<ArrayBuffer>], {
    type: "image/apng",
  });
}

export async function createUgoiraAnimation({
  tools,
  galleryId,
  format,
  onProgress,
  onBytes,
  signal,
}: {
  tools: UgoiraDownloadTools;
  galleryId: string;
  format: UgoiraDownloadFormat;
  onProgress: (percent: number) => void;
  onBytes: (loaded: number) => void;
  signal: AbortSignal;
}) {
  // 优先复用 IndexedDB 已缓存的动图帧，命中时无需再请求 ugoira_meta
  const cached = await getCachedUgoiraFrames(galleryId).catch(() => null);
  signal.throwIfAborted();
  const cachedFrames = cached?.frames.length ? cached.frames : undefined;
  const metadata: GetUgoiraMetaResponseData = cachedFrames
    ? {
        src: "",
        originalSrc: "",
        mime_type: cachedFrames[0]?.blob.type || "image/jpeg",
        frames: cachedFrames.map(({ file, delay }) => ({ file, delay })),
      }
    : await getUgoiraMetadata(galleryId, signal);
  signal.throwIfAborted();
  const source = await loadFrameSource({
    tools,
    metadata,
    onProgress,
    onBytes,
    signal,
    cachedFrames,
  });
  return format === "apng"
    ? encodeUgoiraApng({ metadata, source, onProgress, signal })
    : encodeUgoiraGif({ tools, metadata, source, onProgress, signal });
}
