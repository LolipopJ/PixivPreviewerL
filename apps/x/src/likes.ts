// X's public web-client bearer is embedded in every x.com page, not a user credential.
const bearer =
  "AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA";

const operations = {
  favorite: {
    name: "FavoriteTweet",
    queryId: "lI07N6Otwv1PhnEgXILM7A",
    resultKey: "favorite_tweet",
  },
  unfavorite: {
    name: "UnfavoriteTweet",
    queryId: "ZYKSe-w7KEslx3JhSIk5LA",
    resultKey: "unfavorite_tweet",
  },
};

function csrfToken() {
  return document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("ct0="))
    ?.slice(4);
}

export async function setTweetLike(
  tweetId: string,
  favorited: boolean,
  signal: AbortSignal
) {
  const token = csrfToken();
  if (!token) throw new Error("X likes require a signed-in session.");
  const operation = favorited ? operations.favorite : operations.unfavorite;
  const response = await fetch(
    `${location.origin}/i/api/graphql/${operation.queryId}/${operation.name}`,
    {
      method: "POST",
      credentials: "same-origin",
      signal,
      headers: {
        authorization: "Bearer " + bearer,
        "content-type": "application/json",
        "x-csrf-token": token,
        "x-twitter-active-user": "yes",
        "x-twitter-auth-type": "OAuth2Session",
      },
      body: JSON.stringify({
        variables: { tweet_id: tweetId },
        queryId: operation.queryId,
      }),
    }
  );
  if (!response.ok) {
    throw new Error(`${operation.name} failed with HTTP ${response.status}`);
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`${operation.name} returned an unreadable response.`);
  }
  const body =
    typeof payload === "object" && payload !== null && !Array.isArray(payload)
      ? (payload as {
          errors?: unknown[];
          data?: Record<string, unknown>;
        })
      : undefined;
  if (Array.isArray(body?.errors) && body.errors.length) {
    throw new Error(`${operation.name} returned an error.`);
  }
  if (body?.data?.[operation.resultKey] !== "Done") {
    throw new Error(`${operation.name} did not confirm the update.`);
  }
}
