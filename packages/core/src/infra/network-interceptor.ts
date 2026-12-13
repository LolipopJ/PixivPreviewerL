type PageNetwork = Pick<typeof globalThis, "fetch" | "XMLHttpRequest">;
type Subscriber = {
  matches: (url: string) => boolean;
  consume: (json: unknown, url: string) => unknown;
};

const subscribersByPage = new WeakMap<PageNetwork, Set<Subscriber>>();

function jsonType(contentType: string | null) {
  return /[/+]json$/i.test(contentType?.split(";")[0].trim() ?? "");
}

function parseJsonText(text: string, isJsonContentType: boolean): unknown {
  const trimmed = text.trimStart();
  if (
    !isJsonContentType &&
    !trimmed.startsWith("{") &&
    !trimmed.startsWith("[")
  ) {
    return undefined;
  }
  return JSON.parse(text);
}

function matching(subscribers: Set<Subscriber>, url: string) {
  return Array.from(subscribers).filter(({ matches }) => {
    try {
      return matches(url);
    } catch {
      return false;
    }
  });
}

async function dispatch(subscribers: Subscriber[], data: unknown, url: string) {
  await Promise.allSettled(
    subscribers.map(async ({ consume }) => consume(data, url))
  );
}

function install(page: PageNetwork, subscribers: Set<Subscriber>) {
  const fetch = page.fetch;
  page.fetch = function (this: unknown, ...args) {
    const result = Reflect.apply(fetch, this, args);
    void result
      .then(async (response: Response) => {
        const input = args[0];
        const url =
          response.url ||
          (typeof input === "object" && "url" in input
            ? input.url
            : String(input));
        const receivers = matching(subscribers, url);
        if (!receivers.length) return;
        const isJson = jsonType(response.headers.get("content-type"));
        if (isJson) {
          await dispatch(receivers, await response.clone().json(), url);
          return;
        }
        const clone = response.clone();
        if (typeof clone.text !== "function") return;
        const parsed = parseJsonText(await clone.text(), false);
        if (parsed !== undefined) await dispatch(receivers, parsed, url);
      })
      .catch(() => {});
    return result;
  };

  const prototype = page.XMLHttpRequest.prototype;
  const send = prototype.send;
  const observed = new WeakSet<XMLHttpRequest>();
  prototype.send = function (this: XMLHttpRequest, body) {
    if (!observed.has(this)) {
      this.addEventListener("load", () => {
        try {
          const url = this.responseURL;
          const receivers = matching(subscribers, url);
          if (!receivers.length) return;
          const isJson = jsonType(this.getResponseHeader("content-type"));
          const kind = this.responseType;
          const response: unknown =
            kind === "" || kind === "text" ? this.responseText : this.response;
          void Promise.resolve()
            .then(async () => {
              if (kind === "json") {
                if (response !== null && response !== undefined) {
                  await dispatch(receivers, structuredClone(response), url);
                }
              } else {
                const text =
                  response instanceof Blob
                    ? await response.text()
                    : response instanceof ArrayBuffer
                      ? new TextDecoder().decode(response)
                      : response;
                if (typeof text === "string") {
                  const parsed = parseJsonText(text, isJson);
                  if (parsed !== undefined) {
                    await dispatch(receivers, parsed, url);
                  }
                }
              }
            })
            .catch(() => {});
        } catch {
          // The page owns the request, including its response type and lifetime.
        }
      });
      observed.add(this);
    }
    return send.call(this, body);
  };
}

export function interceptNetwork(
  page: PageNetwork,
  matches: Subscriber["matches"],
  consume: Subscriber["consume"]
) {
  let subscribers = subscribersByPage.get(page);
  if (!subscribers) {
    subscribers = new Set();
    install(page, subscribers);
    subscribersByPage.set(page, subscribers);
  }
  const subscription = { matches, consume };
  subscribers.add(subscription);
  return () => {
    subscribers.delete(subscription);
  };
}
