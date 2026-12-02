export function createLru<Value>(capacity: number) {
  let limit = Math.max(0, Math.floor(capacity));
  const entries = new Map<string, Value>();

  function evictOverflow() {
    while (entries.size > limit) {
      const oldest = entries.keys().next();
      if (oldest.done) break;
      entries.delete(oldest.value);
    }
  }

  return {
    get(key: string): Value | undefined {
      const value = entries.get(key);
      if (value !== undefined) {
        entries.delete(key);
        entries.set(key, value);
      }
      return value;
    },
    set(key: string, value: Value) {
      if (limit <= 0) return;
      entries.delete(key);
      entries.set(key, value);
      evictOverflow();
    },
    setMaxSize(nextMaxSize: number) {
      limit = Math.max(0, Math.floor(nextMaxSize));
      evictOverflow();
    },
    size() {
      return entries.size;
    },
    maxSize() {
      return limit;
    },
  };
}
