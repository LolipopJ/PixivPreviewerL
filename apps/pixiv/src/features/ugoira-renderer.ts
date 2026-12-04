import { createLru } from "@previewer/core/infra/lru";

import { getSettings } from "../adapters/settings";
import {
  cacheUgoiraFrames,
  getCachedUgoiraFrames,
  type UgoiraCachedFrame,
} from "../databases";
import {
  getUgoiraMetadataRequestUrl,
  type GetUgoiraMetaResponse,
  type GetUgoiraMetaResponseData,
} from "../services";
import { iLog } from "../utils/logger";
import ZipImagePlayer from "../utils/ugoira-player";

const ugoiraMetaCache = createLru<GetUgoiraMetaResponseData>(100);

export function setUgoiraMetaCacheMaxEntries(maxEntries: number) {
  ugoiraMetaCache.setMaxSize(maxEntries);
}

export async function getUgoiraMetadata(
  galleryId: string,
  signal?: AbortSignal
): Promise<GetUgoiraMetaResponseData> {
  const cached = ugoiraMetaCache.get(galleryId);
  if (cached) return cached;

  const response = await fetch(getUgoiraMetadataRequestUrl(galleryId), {
    signal,
    credentials: "same-origin",
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const data = (await response.json()) as GetUgoiraMetaResponse;
  if (data.error || !data.body) {
    throw new Error(data.message || "Invalid Ugoira metadata");
  }
  ugoiraMetaCache.setMaxSize(getSettings().previewCacheMaxEntries);
  ugoiraMetaCache.set(galleryId, data.body);
  return data.body;
}

export function renderPixivUgoira({
  galleryId,
  container,
  signal,
  onReady,
  onError,
}: {
  galleryId: string;
  container: HTMLElement;
  signal: AbortSignal;
  onReady: (width: number, height: number) => void;
  onError: () => void;
}) {
  let disposed = false;
  let player: ZipImagePlayer | undefined;

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    if (player) {
      player.stop();
      player = undefined;
    }
    container.replaceChildren();
  };

  function fail(error: unknown) {
    if (disposed || signal.aborted) return;
    iLog.e(`Failed to load Ugoira preview of illust ${galleryId}:`, error);
    cleanup();
    onError();
  }

  void (async () => {
    try {
      const settings = getSettings();
      ugoiraMetaCache.setMaxSize(settings.previewCacheMaxEntries);

      const metadata = await getUgoiraMetadata(galleryId, signal);

      if (disposed || signal.aborted) return;

      const cached = await getCachedUgoiraFrames(galleryId).catch(() => null);
      if (disposed || signal.aborted) return;

      const canvas = container.ownerDocument.createElement("canvas");
      const decodedFrames: UgoiraCachedFrame[] = [];
      let decodedFrameCount = 0;
      const hasCachedFrames = cached?.frames.length === metadata.frames.length;
      const { ugoiraChunkBytes, ugoiraTrailerBytes } = getSettings();

      player = new ZipImagePlayer({
        canvas,
        chunkSize: ugoiraChunkBytes,
        trailerBytes: ugoiraTrailerBytes,
        onError: fail,
        source: metadata.src,
        metadata: {
          mime_type: metadata.mime_type,
          frames: metadata.frames,
        },
        cachedFrames: hasCachedFrames
          ? cached.frames.map((frame) => frame.blob)
          : undefined,
        onFrameDecoded: ({ index, file, delay, blob }) => {
          decodedFrames[index] = { file, delay, blob };
          decodedFrameCount += 1;
          if (decodedFrameCount < metadata.frames.length) return;
          void cacheUgoiraFrames(galleryId, decodedFrames);
        },
        onFirstFrame: (width, height) => {
          if (disposed || signal.aborted) return;
          container.replaceChildren(canvas);
          onReady(width, height);
        },
      });
    } catch (error) {
      fail(error);
    }
  })();

  return cleanup;
}
