export function createLogger(name: string) {
  return (level: "warn" | "error", message: string, error?: unknown) => {
    console[level]("[" + name + "] " + message, error ?? "");
  };
}
