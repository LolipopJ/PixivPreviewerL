export const previewGap = 20;

export function readTargetImageSize(target: Element) {
  const image =
    target.tagName === "IMG"
      ? target
      : typeof target.querySelector === "function"
        ? target.querySelector("img")
        : null;
  if (!image) return;
  const width = (image as HTMLImageElement).naturalWidth;
  const height = (image as HTMLImageElement).naturalHeight;
  return width > 0 && height > 0 ? { width, height } : undefined;
}

type PreviewSide = "left" | "right" | "top" | "bottom";

function selectPreviewSide(
  x: number,
  y: number,
  width: number,
  height: number,
  vw: number,
  vh: number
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
  let best = { side: candidates[0].side, width: 0, height: 0 };
  for (const candidate of candidates) {
    const scale = Math.min(candidate.width / width, candidate.height / height);
    const fitWidth = Math.min(candidate.width, Math.round(width * scale));
    const fitHeight = Math.min(candidate.height, Math.round(height * scale));
    if (fitWidth * fitHeight > best.width * best.height) {
      best = { side: candidate.side, width: fitWidth, height: fitHeight };
    }
  }
  return best;
}

export function calculatePosition(
  x: number,
  y: number,
  width: number,
  height: number,
  vw: number,
  vh: number
) {
  const best = selectPreviewSide(x, y, width, height, vw, vh);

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
