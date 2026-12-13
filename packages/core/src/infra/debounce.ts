// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DebouncedFunction<T extends (...args: any[]) => void> = ((
  ...args: Parameters<T>
) => void) & {
  cancel: () => void;
  isPending: () => boolean;
};

export interface DebounceOptions {
  maxWait?: number | (() => number);
}

interface TimerHost {
  setTimeout: typeof globalThis.setTimeout;
  clearTimeout: typeof globalThis.clearTimeout;
}

interface RafHost {
  requestAnimationFrame?: typeof globalThis.requestAnimationFrame;
  cancelAnimationFrame?: typeof globalThis.cancelAnimationFrame;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function debounce<T extends (...args: any[]) => void>(
  func: T,
  delay: number | (() => number) = 100,
  options: DebounceOptions = {}
): DebouncedFunction<T> {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  let maxTimeout: ReturnType<typeof setTimeout> | null = null;
  let latestArgs: Parameters<T> | undefined;

  const clearTimers = () => {
    if (timeout !== null) {
      clearTimeout(timeout);
      timeout = null;
    }
    if (maxTimeout !== null) {
      clearTimeout(maxTimeout);
      maxTimeout = null;
    }
  };

  const invoke = () => {
    const args = latestArgs;
    latestArgs = undefined;
    clearTimers();
    if (args) func(...args);
  };

  const debounced = function (...args: Parameters<T>) {
    latestArgs = args;
    if (timeout !== null) {
      clearTimeout(timeout);
    }
    const wait = typeof delay === "function" ? delay() : delay;
    timeout = setTimeout(invoke, wait);
    if (options.maxWait !== undefined && maxTimeout === null) {
      const maxWait =
        typeof options.maxWait === "function"
          ? options.maxWait()
          : options.maxWait;
      if (Number.isFinite(maxWait) && maxWait >= 0) {
        maxTimeout = setTimeout(invoke, maxWait);
      }
    }
  } as DebouncedFunction<T>;

  debounced.cancel = () => {
    latestArgs = undefined;
    clearTimers();
  };

  debounced.isPending = () => timeout !== null || maxTimeout !== null;

  return debounced;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function throttle<T extends (...args: any[]) => void>(
  func: T,
  delay: number | (() => number) = 100,
  host: TimerHost = globalThis
): DebouncedFunction<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let latestArgs: Parameters<T> | undefined;

  const throttled = function (...args: Parameters<T>) {
    latestArgs = args;
    if (timer !== null) return;
    const wait = typeof delay === "function" ? delay() : delay;
    timer = host.setTimeout(() => {
      timer = null;
      const nextArgs = latestArgs;
      latestArgs = undefined;
      if (nextArgs) func(...nextArgs);
    }, wait);
  } as DebouncedFunction<T>;

  throttled.cancel = () => {
    if (timer !== null) {
      host.clearTimeout(timer);
      timer = null;
    }
    latestArgs = undefined;
  };

  throttled.isPending = () => timer !== null;

  return throttled;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function rafThrottle<T extends (...args: any[]) => void>(
  func: T,
  host: RafHost | null | undefined = globalThis,
  options: { leading?: boolean } = {}
): DebouncedFunction<T> {
  let frame: number | null = null;
  let pendingTrailing = false;
  let latestArgs: Parameters<T> | undefined;

  const run = () => {
    frame = null;
    if (!pendingTrailing) return;
    const args = latestArgs;
    latestArgs = undefined;
    pendingTrailing = false;
    if (args) func(...args);
  };

  const throttled = function (...args: Parameters<T>) {
    const raf = host?.requestAnimationFrame;
    if (typeof raf !== "function") {
      func(...args);
      return;
    }
    if (options.leading && frame === null) {
      frame = raf.call(host, run);
      try {
        func(...args);
      } catch (error) {
        throttled.cancel();
        throw error;
      }
      return;
    }
    latestArgs = args;
    pendingTrailing = true;
    if (frame === null) {
      frame = raf.call(host, run);
    }
  } as DebouncedFunction<T>;

  throttled.cancel = () => {
    if (frame !== null && typeof host?.cancelAnimationFrame === "function") {
      host.cancelAnimationFrame(frame);
    }
    frame = null;
    pendingTrailing = false;
    latestArgs = undefined;
  };

  throttled.isPending = () => frame !== null;

  return throttled;
}

export default debounce;
