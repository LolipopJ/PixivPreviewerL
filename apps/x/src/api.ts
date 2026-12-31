export const apiHost = "api.x.com";
export const apiOrigin = `https://${apiHost}`;
export const graphqlPath = /^\/graphql\/([^/]+)\/([\w]+)\/?$/;

// X's public web-client bearer is embedded in every x.com page, not a user credential.
export const xBearer =
  "AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA";

export function csrfToken(): string | undefined {
  if (typeof document === "undefined") return undefined;
  return document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("ct0="))
    ?.slice(4);
}

export function requireCsrfToken(): string {
  const token = csrfToken();
  if (!token) throw new Error("X likes require a signed-in session.");
  return token;
}

export function xApiHeaders(
  token: string,
  contentType?: string
): Record<string, string> {
  return {
    authorization: "Bearer " + xBearer,
    ...(contentType ? { "content-type": contentType } : {}),
    "x-csrf-token": token,
    "x-twitter-active-user": "yes",
    "x-twitter-auth-type": "OAuth2Session",
  };
}

export function parseGraphqlOperation(input: string, base?: string) {
  try {
    const url = base ? new URL(input, base) : new URL(input);
    if (url.hostname !== apiHost) return undefined;
    const match = graphqlPath.exec(url.pathname);
    if (!match) return undefined;
    return { queryId: match[1], operation: match[2], url };
  } catch {
    return undefined;
  }
}
