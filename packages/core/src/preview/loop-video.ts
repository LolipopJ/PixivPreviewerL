const canPlayFallbackMs = 800;

export function renderLoopingVideo(
  container: HTMLElement,
  url: string | undefined,
  signal: AbortSignal,
  onReady: (width: number, height: number) => void,
  onError: () => void
) {
  if (!url) return false;
  const doc = container.ownerDocument ?? document;
  const win = doc.defaultView ?? window;
  const video = doc.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = "auto";
  video.draggable = false;
  video.disablePictureInPicture = true;
  let started = false;
  let failed = false;
  let disposed = false;
  let fallbackTimer: number | undefined;

  const clearFallback = () => {
    if (fallbackTimer !== undefined) {
      win.clearTimeout(fallbackTimer);
      fallbackTimer = undefined;
    }
  };

  const fail = () => {
    if (failed || disposed || signal.aborted) return;
    failed = true;
    clearFallback();
    onError();
  };

  const play = () => {
    if (started || failed || disposed || signal.aborted) return;
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return;
    started = true;
    clearFallback();
    if (video.parentElement !== container) container.append(video);
    void video
      .play()
      .then(() => {
        if (failed || disposed || signal.aborted) return;
        onReady(width, height);
      })
      .catch(fail);
  };

  const onCanPlay = () => {
    if (started || failed || disposed || signal.aborted) return;
    if (video.readyState >= 4) {
      play();
      return;
    }
    if (fallbackTimer === undefined) {
      fallbackTimer = win.setTimeout(play, canPlayFallbackMs);
    }
  };

  video.addEventListener("canplaythrough", play);
  video.addEventListener("canplay", onCanPlay);
  video.addEventListener("error", fail);
  video.src = url;
  video.load();

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    clearFallback();
    signal.removeEventListener("abort", dispose);
    video.removeEventListener("canplaythrough", play);
    video.removeEventListener("canplay", onCanPlay);
    video.removeEventListener("error", fail);
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
  };
  signal.addEventListener("abort", dispose, { once: true });
  return dispose;
}
