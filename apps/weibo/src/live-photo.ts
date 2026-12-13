import type { WeiboPicture } from "#media";

const canPlayFallbackMs = 800;

export function renderLivePhoto(
  container: HTMLElement,
  picture: WeiboPicture,
  signal: AbortSignal,
  onReady: (width: number, height: number) => void,
  onError: () => void
) {
  if (!picture.animatedUrl) return false;
  const video = document.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = "auto";
  video.draggable = false;
  let starting = false;
  let settled = false;
  let disposed = false;
  let fallbackTimer: number | undefined;

  const clearFallback = () => {
    if (fallbackTimer !== undefined) {
      window.clearTimeout(fallbackTimer);
      fallbackTimer = undefined;
    }
  };

  const fail = () => {
    if (settled || disposed || signal.aborted) return;
    settled = true;
    clearFallback();
    onError();
  };

  const play = () => {
    if (starting || settled || disposed || signal.aborted) return;
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return;
    starting = true;
    clearFallback();
    if (video.parentElement !== container) container.append(video);
    void video
      .play()
      .then(() => {
        if (settled || disposed || signal.aborted) return;
        settled = true;
        onReady(width, height);
      })
      .catch(fail);
  };

  const onCanPlay = () => {
    if (starting || settled || disposed || signal.aborted) return;
    if (video.readyState >= 4) {
      play();
      return;
    }
    if (fallbackTimer === undefined) {
      fallbackTimer = window.setTimeout(play, canPlayFallbackMs);
    }
  };

  video.addEventListener("canplaythrough", play);
  video.addEventListener("canplay", onCanPlay);
  video.addEventListener("error", fail);
  video.src = picture.animatedUrl;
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
