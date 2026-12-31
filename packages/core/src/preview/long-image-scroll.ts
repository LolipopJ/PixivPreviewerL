export const LONG_IMAGE_EDGE_EPSILON = 1;
export const LONG_IMAGE_GESTURE_GAP_MS = 150;
export const LONG_IMAGE_REACCEL_RATIO = 2.5;
export const LONG_IMAGE_REACCEL_MIN_DELTA = 20;
export const LONG_IMAGE_DECAY_MAX_DELTA = 12;

export interface LongImageWheelInput {
  deltaY: number;
  scrollTop: number;
  maxScroll: number;
  canTurn: boolean;
  now: number;
}

export interface LongImageWheelResult {
  scrollDelta: number;
  turn: -1 | 0 | 1;
}

export function createLongImageEdgeTurn() {
  let blockReason: "none" | "edge" | "turn" = "none";
  let blockDirection: -1 | 0 | 1 = 0;
  let lastEventAt = 0;
  let peakAbsDelta = 0;
  let lastAbsDelta = 0;
  let sawDecay = false;

  function clearBlock() {
    blockReason = "none";
    blockDirection = 0;
    lastEventAt = 0;
    peakAbsDelta = 0;
    lastAbsDelta = 0;
    sawDecay = false;
  }

  function startBlock(
    reason: "edge" | "turn",
    dir: -1 | 1,
    absDelta: number,
    now: number
  ) {
    blockReason = reason;
    blockDirection = dir;
    lastEventAt = now;
    peakAbsDelta = absDelta;
    lastAbsDelta = absDelta;
    sawDecay = false;
  }

  function isNewGesture(absDelta: number, now: number) {
    if (now - lastEventAt >= LONG_IMAGE_GESTURE_GAP_MS) return true;
    return (
      sawDecay &&
      absDelta >= LONG_IMAGE_REACCEL_MIN_DELTA &&
      absDelta >= lastAbsDelta * LONG_IMAGE_REACCEL_RATIO
    );
  }

  function recordInertiaEvent(absDelta: number, now: number) {
    lastEventAt = now;
    peakAbsDelta = Math.max(peakAbsDelta, absDelta);
    if (
      absDelta <= LONG_IMAGE_DECAY_MAX_DELTA &&
      absDelta <= peakAbsDelta * 0.4
    ) {
      sawDecay = true;
    }
    lastAbsDelta = absDelta;
  }

  return {
    consumeTurnInertia(deltaY: number, now: number) {
      if (blockReason !== "turn" || deltaY === 0) return false;
      const dir: -1 | 1 = deltaY > 0 ? 1 : -1;
      const absDelta = Math.abs(deltaY);
      if (dir !== blockDirection || isNewGesture(absDelta, now)) {
        clearBlock();
        return false;
      }
      recordInertiaEvent(absDelta, now);
      return true;
    },
    notifyEdgeReached(dir: -1 | 1, now: number) {
      startBlock("edge", dir, 0, now);
    },
    reset(keepTurnInertia = false) {
      if (keepTurnInertia && blockReason === "turn") return;
      clearBlock();
    },
    stepWheel(input: LongImageWheelInput): LongImageWheelResult {
      const { deltaY, scrollTop, maxScroll, canTurn, now } = input;
      if (deltaY === 0) return { scrollDelta: 0, turn: 0 };

      const dir: -1 | 1 = deltaY > 0 ? 1 : -1;
      const absDelta = Math.abs(deltaY);
      const atTop = scrollTop <= LONG_IMAGE_EDGE_EPSILON;
      const atBottom = scrollTop >= maxScroll - LONG_IMAGE_EDGE_EPSILON;
      const atTargetEdge = (dir === -1 && atTop) || (dir === 1 && atBottom);

      if (!atTargetEdge) {
        const nextScrollTop = Math.max(
          0,
          Math.min(maxScroll, scrollTop + deltaY)
        );
        const reachedEdge =
          (dir === 1 && nextScrollTop >= maxScroll - LONG_IMAGE_EDGE_EPSILON) ||
          (dir === -1 && nextScrollTop <= LONG_IMAGE_EDGE_EPSILON);
        if (reachedEdge) {
          startBlock("edge", dir, absDelta, now);
        } else {
          clearBlock();
        }
        return { scrollDelta: deltaY, turn: 0 };
      }

      if (!canTurn) {
        clearBlock();
        return { scrollDelta: 0, turn: 0 };
      }

      if (blockReason === "edge" && blockDirection === dir) {
        if (!isNewGesture(absDelta, now)) {
          recordInertiaEvent(absDelta, now);
          return { scrollDelta: 0, turn: 0 };
        }
      }

      startBlock("turn", dir, absDelta, now);
      return { scrollDelta: 0, turn: dir };
    },
  };
}
