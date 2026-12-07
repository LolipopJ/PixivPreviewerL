function csrfToken() {
  const raw = document.cookie
    .split(";")
    .map((entry) => entry.trim())
    .find((entry) => entry.startsWith("XSRF-TOKEN="))
    ?.slice("XSRF-TOKEN=".length);
  if (!raw) return;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function setStatusLike(
  statusId: string,
  liked: boolean,
  signal: AbortSignal
): Promise<void> {
  if (!/^\d+$/.test(statusId)) {
    throw new Error("Weibo likes require a numeric status id.");
  }
  const token = csrfToken();
  if (!token) throw new Error("Weibo likes require a signed-in session.");

  const operation = liked ? "setLike" : "cancelLike";
  const page = typeof unsafeWindow === "undefined" ? globalThis : unsafeWindow;
  const request = page.fetch.bind(page);
  const origin = page.location?.origin ?? location.origin;
  const response = await request(`${origin}/ajax/statuses/${operation}`, {
    method: "POST",
    credentials: "same-origin",
    signal,
    headers: {
      Accept: "application/json, text/plain, */*",
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Requested-With": "XMLHttpRequest",
      "X-XSRF-TOKEN": token,
    },
    body: new URLSearchParams({ id: statusId }).toString(),
  });
  if (!response.ok) {
    throw new Error(`${operation} failed with HTTP ${response.status}`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`${operation} returned an unreadable response.`);
  }
  const body =
    typeof payload === "object" && payload !== null && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : undefined;
  if (body?.ok !== 1) {
    const detail =
      typeof body?.msg === "string" && body.msg.trim()
        ? body.msg.trim()
        : typeof body?.message === "string" && body.message.trim()
          ? body.message.trim()
          : undefined;
    throw new Error(
      detail
        ? `${operation} failed: ${detail}`
        : `${operation} did not confirm the update.`
    );
  }
}
