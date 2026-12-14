import assert from "node:assert/strict";
import test from "node:test";

import { interceptNetwork } from "../src/infra/network-interceptor.ts";

const url = "https://x.com/i/api/graphql/id/UserMedia";

function makePage(response) {
  return {
    fetch: async () => response,
    XMLHttpRequest: class extends EventTarget {
      responseURL = url;
      responseType = "json";
      response = { tweet: 2 };
      getResponseHeader() {
        return "application/json";
      }
      send() {
        this.dispatchEvent(new Event("load"));
      }
    },
  };
}

test("observes fetch and reused XHRs without wrapping twice", async () => {
  const original = Response.json({ tweet: 1 });
  const page = makePage(original);
  const seen = [];
  const record = (value) => seen.push(value.tweet);
  interceptNetwork(
    page,
    (target) => target === url,
    () => {
      throw new Error("subscriber");
    }
  );
  const wrapped = page.fetch;
  interceptNetwork(page, (target) => target === url, record);
  assert.equal(page.fetch, wrapped);

  const response = await page.fetch(url);
  assert.equal(response, original);
  assert.deepEqual(await response.json(), { tweet: 1 });
  const request = new page.XMLHttpRequest();
  request.send();
  request.send();
  await new Promise(setImmediate);
  assert.deepEqual(seen.sort(), [1, 2, 2]);
  assert.deepEqual(request.response, { tweet: 2 });
});

test("matches the body sent by each Request and reused XHR without consuming page data", async () => {
  const page = makePage(Response.json({ tweet: 1 }));
  page.fetch = async (input) => Response.json({ id: (await input.json()).id });
  const seen = [];
  interceptNetwork(
    page,
    () => true,
    (data) => seen.push(data),
    (fields) => fields.id === "2"
  );
  const response = await page.fetch(
    new Request(url, { method: "POST", body: '{"id":"2"}' })
  );
  assert.deepEqual(await response.json(), { id: "2" });
  const xhr = new page.XMLHttpRequest();
  xhr.send("id=1");
  xhr.send("id=2");
  xhr.send();
  await new Promise(setImmediate);
  assert.deepEqual(new Set(seen), new Set([{ id: "2" }, { tweet: 2 }]));
});

test("skips non-JSON and unmatched responses", async () => {
  const page = makePage(new Response("text"));
  const seen = [];
  interceptNetwork(
    page,
    (target) => target === url,
    (data) => seen.push(data)
  );
  assert.equal(await (await page.fetch(url)).text(), "text");
  const request = new page.XMLHttpRequest();
  request.responseURL = "https://x.com/unmatched";
  request.send();
  await new Promise(setImmediate);
  assert.deepEqual(seen, []);
});

test("parses JSON bodies on matched URLs even when Content-Type is text/html", async () => {
  const page = {
    fetch: async () =>
      new Response(JSON.stringify({ code: "100000" }), {
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
    XMLHttpRequest: class extends EventTarget {
      responseURL = url;
      responseType = "";
      responseText = JSON.stringify({ code: "100000", from: "xhr" });
      getResponseHeader() {
        return "text/html; charset=utf-8";
      }
      send() {
        this.dispatchEvent(new Event("load"));
      }
    },
  };
  const seen = [];
  interceptNetwork(
    page,
    (target) => target === url,
    (data) => seen.push(data)
  );
  await page.fetch(url);
  await new Promise(setImmediate);
  const request = new page.XMLHttpRequest();
  request.send();
  await new Promise(setImmediate);
  assert.deepEqual(seen, [{ code: "100000" }, { code: "100000", from: "xhr" }]);
});
