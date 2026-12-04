import type { WeiboPicture } from "#media";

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
  video.autoplay = true;
  video.draggable = false;
  video.src = picture.animatedUrl;
  let settled = false;
  let disposed = false;

  const fail = () => {
    if (settled || disposed || signal.aborted) return;
    settled = true;
    onError();
  };

  const play = () => {
    if (settled || disposed || signal.aborted) return;
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return;
    void video
      .play()
      .then(() => {
        if (settled || disposed || signal.aborted) return;
        settled = true;
        onReady(width, height);
      })
      .catch(fail);
  };

  video.addEventListener("loadedmetadata", play);
  video.addEventListener("canplay", play);
  video.addEventListener("error", fail);
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener("abort", dispose);
    video.removeEventListener("loadedmetadata", play);
    video.removeEventListener("canplay", play);
    video.removeEventListener("error", fail);
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
  };
  signal.addEventListener("abort", dispose, { once: true });
  container.append(video);
  return dispose;
}
