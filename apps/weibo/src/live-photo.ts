import { renderLoopingVideo } from "@previewer/core/preview";

import type { WeiboPicture } from "#media";

export function renderLivePhoto(
  container: HTMLElement,
  picture: WeiboPicture,
  signal: AbortSignal,
  onReady: (width: number, height: number) => void,
  onError: () => void
) {
  return renderLoopingVideo(
    container,
    picture.animatedUrl,
    signal,
    onReady,
    onError
  );
}
