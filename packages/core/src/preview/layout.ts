export const previewGap = 20;
export const DEFAULT_LONG_IMAGE_ASPECT_RATIO = 3;
export const MIN_LONG_IMAGE_ASPECT_RATIO = 2.5;
const FULLSCREEN_LONG_IMAGE_WIDTH_RATIOS = [
  { minWidth: 1024, ratio: 0.4 },
  { minWidth: 768, ratio: 0.6 },
  { minWidth: 640, ratio: 0.8 },
] as const;

function getFullscreenLongImageMaxWidth(vw: number) {
  const tier = FULLSCREEN_LONG_IMAGE_WIDTH_RATIOS.find(
    ({ minWidth }) => vw >= minWidth
  );
  return tier ? Math.round(vw * tier.ratio) : vw;
}

export function isLongImage(
  width: number,
  height: number,
  availableHeight: number,
  minAspectRatio = DEFAULT_LONG_IMAGE_ASPECT_RATIO
) {
  return (
    width > 0 &&
    height > 0 &&
    availableHeight > 0 &&
    Number.isFinite(minAspectRatio) &&
    height / width >= minAspectRatio &&
    height > availableHeight
  );
}

export function readTargetImageSize(target: Element) {
  const image =
    target.tagName === "IMG"
      ? target
      : typeof target.querySelector === "function"
        ? target.querySelector("img")
        : null;
  if (image) {
    const width = (image as HTMLImageElement).naturalWidth;
    const height = (image as HTMLImageElement).naturalHeight;
    if (width > 0 && height > 0) return { width, height };
  }
  const video =
    target.tagName === "VIDEO"
      ? target
      : typeof target.querySelector === "function"
        ? target.querySelector("video")
        : null;
  if (!video) return;
  const width = (video as HTMLVideoElement).videoWidth;
  const height = (video as HTMLVideoElement).videoHeight;
  return width > 0 && height > 0 ? { width, height } : undefined;
}

type PreviewSide = "left" | "right" | "top" | "bottom";

function selectPreviewSide(
  x: number,
  y: number,
  width: number,
  height: number,
  vw: number,
  vh: number,
  longImageAspectRatio?: number
) {
  const usableWidth = Math.max(0, vw);
  const usableHeight = Math.max(0, vh);
  const candidates: { side: PreviewSide; width: number; height: number }[] = [
    { side: "left", width: Math.max(0, x - previewGap), height: usableHeight },
    {
      side: "right",
      width: Math.max(0, vw - x - previewGap),
      height: usableHeight,
    },
    { side: "top", width: usableWidth, height: Math.max(0, y - previewGap) },
    {
      side: "bottom",
      width: usableWidth,
      height: Math.max(0, vh - y - previewGap),
    },
  ];
  let best = {
    side: candidates[0].side,
    width: 0,
    height: 0,
    longImage: false,
  };
  for (const candidate of candidates) {
    let fitWidth: number;
    let fitHeight: number;
    let longImage = false;
    if (
      longImageAspectRatio !== undefined &&
      isLongImage(width, height, candidate.height, longImageAspectRatio)
    ) {
      fitWidth = Math.min(candidate.width, width);
      const scaledHeight = Math.round((height * fitWidth) / width);
      if (scaledHeight > candidate.height) {
        fitHeight = candidate.height;
        longImage = fitWidth > 0 && fitHeight > 0;
      } else {
        fitHeight = scaledHeight;
      }
    } else {
      const scale = Math.min(
        candidate.width / width,
        candidate.height / height
      );
      fitWidth = Math.min(candidate.width, Math.round(width * scale));
      fitHeight = Math.min(candidate.height, Math.round(height * scale));
    }
    if (fitWidth * fitHeight > best.width * best.height) {
      best = {
        side: candidate.side,
        width: fitWidth,
        height: fitHeight,
        longImage,
      };
    }
  }
  return best;
}

export function calculatePreviewLayout(
  x: number,
  y: number,
  width: number,
  height: number,
  vw: number,
  vh: number,
  longImageAspectRatio = DEFAULT_LONG_IMAGE_ASPECT_RATIO
) {
  const best = selectPreviewSide(
    x,
    y,
    width,
    height,
    vw,
    vh,
    longImageAspectRatio
  );

  const horizontal = best.side === "left" || best.side === "right";
  const left = horizontal
    ? best.side === "right"
      ? x + previewGap
      : x - previewGap - best.width
    : Math.floor(x - best.width / 2);
  const top = horizontal
    ? Math.floor(y - best.height / 2)
    : best.side === "bottom"
      ? y + previewGap
      : y - previewGap - best.height;

  return {
    left: Math.max(0, Math.min(left, vw - best.width)),
    top: Math.max(0, Math.min(top, vh - best.height)),
    width: best.width,
    height: best.height,
    longImage: best.longImage,
  };
}

export function calculatePosition(
  x: number,
  y: number,
  width: number,
  height: number,
  vw: number,
  vh: number
) {
  const {
    left,
    top,
    width: fitWidth,
    height: fitHeight,
  } = calculatePreviewLayout(
    x,
    y,
    width,
    height,
    vw,
    vh,
    Number.POSITIVE_INFINITY
  );
  return { left, top, width: fitWidth, height: fitHeight };
}

export function calculateFullscreenSize(
  width: number,
  height: number,
  vw: number,
  vh: number,
  longImageAspectRatio = DEFAULT_LONG_IMAGE_ASPECT_RATIO
) {
  if (width <= 0 || height <= 0 || vw <= 0 || vh <= 0) return;
  if (isLongImage(width, height, vh, longImageAspectRatio)) {
    const maxWidth = getFullscreenLongImageMaxWidth(vw);
    const displayWidth = Math.max(1, Math.min(width, maxWidth));
    const displayHeight = Math.max(
      1,
      Math.round((height * displayWidth) / width)
    );
    if (displayHeight > vh) {
      return { width: displayWidth, height: displayHeight, longImage: true };
    }
  }
  const scale = Math.min(vw / width, vh / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    longImage: false,
  };
}

const previewLoadingSize = 52;

export function calculateLoadingPosition(
  x: number,
  y: number,
  vw: number,
  vh: number,
  width = 1,
  height = 1
) {
  const { side } = selectPreviewSide(
    x,
    y,
    Math.max(1, width),
    Math.max(1, height),
    vw,
    vh
  );

  const horizontal = side === "left" || side === "right";
  const left = horizontal
    ? side === "right"
      ? x + previewGap
      : x - previewGap - previewLoadingSize
    : x - previewLoadingSize / 2;
  const top = horizontal
    ? y - previewLoadingSize / 2
    : side === "bottom"
      ? y + previewGap
      : y - previewGap - previewLoadingSize;

  return {
    left: Math.max(0, Math.min(left, Math.max(0, vw - previewLoadingSize))),
    top: Math.max(0, Math.min(top, Math.max(0, vh - previewLoadingSize))),
  };
}
