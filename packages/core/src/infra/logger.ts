export interface Logger {
  v(...values: unknown[]): void;
  i(...values: unknown[]): void;
  w(...values: unknown[]): void;
  e(...values: unknown[]): void;
  d(...values: unknown[]): void;
}

export function createLogger(name: string): Logger {
  const prefix = "%c " + name;
  const base = "color:#333 ;background-color: #fff";
  return {
    v(...values) {
      console.log(prefix + " [VERBOSE] ", base, ...values);
    },
    i(...values) {
      console.info(prefix + " [INFO] ", base + ";", ...values);
    },
    w(...values) {
      console.warn(
        prefix + " [WARNING] ",
        "color:#111 ;background-color:#ffa500;",
        ...values
      );
    },
    e(...values) {
      console.error(
        prefix + " [ERROR] ",
        "color:#111 ;background-color:#ff0000;",
        ...values
      );
    },
    d(...values) {
      console.log(prefix + " [DATA] ", base, ...values);
    },
  };
}
