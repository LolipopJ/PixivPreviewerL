export const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted();
    const abort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });

export const execLimitConcurrentPromises = async <T>(
  tasks: (() => Promise<T>)[],
  limit = 48
) => {
  const results: T[] = [];
  const workerCount = Math.max(1, Math.floor(limit));
  let index = 0;

  const executeNext = async (): Promise<void> => {
    if (index >= tasks.length) return;
    const currentIndex = index++;
    results[currentIndex] = await tasks[currentIndex]();
    await executeNext();
  };

  await Promise.all(
    Array.from({ length: Math.min(workerCount, tasks.length) }, executeNext)
  );
  return results;
};

/**
 * 合并同一 key 的并发请求：在 `task` 完成前重复调用会复用同一个 Promise。
 */
export const createPendingPromiseCache = <T>() => {
  const pending = new Map<string, Promise<T>>();
  return {
    run(key: string, task: () => Promise<T>): Promise<T> {
      const existing = pending.get(key);
      if (existing) return existing;
      const promise = task().finally(() => {
        if (pending.get(key) === promise) pending.delete(key);
      });
      pending.set(key, promise);
      return promise;
    },
  };
};

/**
 * 让当前调用方响应取消信号，而不中止底层共享的 Promise。
 */
export const raceWithSignal = <T>(
  promise: Promise<T>,
  signal?: AbortSignal
): Promise<T> => {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      }
    );
  });
};
