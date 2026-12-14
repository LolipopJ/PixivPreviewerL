type PageNetwork = Pick<typeof globalThis, "fetch" | "XMLHttpRequest">;
type RequestFields = Record<string, unknown>;
type Subscriber = {
  matches: (url: string) => boolean;
  matchesBody?: (fields: RequestFields) => boolean;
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

function requestFields(
  body: BodyInit | Document | null | undefined
): RequestFields {
  if (typeof body === "string") {
    if (body.trimStart().startsWith("{")) return JSON.parse(body);
    return Object.fromEntries(new URLSearchParams(body));
  }
  if (body && "get" in body && "forEach" in body) {
    const fields: RequestFields = Object.create(null);
    body.forEach((value, key) => {
      fields[key] = value;
    });
    return fields;
  }
  return {};
}

function matchingBody(
  subscribers: Subscriber[],
  body: BodyInit | Document | null | undefined
) {
  let fields: RequestFields;
  return subscribers.filter(({ matchesBody }) => {
    try {
      if (!matchesBody) return true;
      fields ??= requestFields(body);
      return matchesBody(fields);
    } catch {
      return false;
    }
  });
}

function matching(subscribers: Subscriber[], url: string) {
  return subscribers.filter(({ matches }) => {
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
    // Later subscriptions must not confirm an earlier, still pending request.
    let listeners = Array.from(subscribers);
    const [input, init] = args;
    const request =
      input && typeof input === "object" && "url" in input ? input : undefined;
    const requestUrl = request?.url ?? String(input);
    let body: Promise<string | FormData | undefined> | undefined;
    try {
      if (
        init?.body == null &&
        request?.body &&
        listeners.some((s) => s.matchesBody && s.matches(requestUrl))
      ) {
        const copy = request.clone();
        body = (
          copy.headers.get("content-type")?.startsWith("multipart/form-data")
            ? copy.formData()
            : copy.text()
        ).catch(() => undefined);
      }
    } catch {
      // An unreadable request must not interfere with the page's fetch.
    }
    if (!body) listeners = matchingBody(listeners, init?.body);
    const result = Reflect.apply(fetch, this, args);
    void result
      .then(async (response: Response) => {
        const url = response.url || requestUrl;
        const receivers = matching(listeners, url);
        if (!receivers.length) return;
        const clone = response.clone();
        const targets = body ? matchingBody(receivers, await body) : receivers;
        if (!targets.length) return;
        const parsed = jsonType(response.headers.get("content-type"))
          ? await clone.json()
          : parseJsonText(await clone.text(), false);
        if (parsed !== undefined) await dispatch(targets, parsed, url);
      })
      .catch(() => {});
    return result;
  };

  const prototype = page.XMLHttpRequest.prototype;
  const send = prototype.send;
  const observed = new WeakMap<XMLHttpRequest, Subscriber[]>();
  prototype.send = function (this: XMLHttpRequest, body) {
    if (!observed.has(this)) {
      this.addEventListener("load", () => {
        try {
          const url = this.responseURL;
          const receivers = matching(observed.get(this) ?? [], url);
          observed.set(this, []);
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
    }
    observed.set(this, matchingBody(Array.from(subscribers), body));
    return send.call(this, body);
  };
}

export function interceptNetwork(
  page: PageNetwork,
  matches: Subscriber["matches"],
  consume: Subscriber["consume"],
  matchesBody?: Subscriber["matchesBody"]
) {
  let subscribers = subscribersByPage.get(page);
  if (!subscribers) {
    subscribers = new Set();
    install(page, subscribers);
    subscribersByPage.set(page, subscribers);
  }
  const subscription = { matches, consume, matchesBody };
  subscribers.add(subscription);
  return () => {
    subscribers.delete(subscription);
  };
}
