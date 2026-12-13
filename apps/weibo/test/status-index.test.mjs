import assert from "node:assert/strict";
import test from "node:test";

import {
  createStatusIndex,
  isWeiboAjax,
  requestWeiboStatus,
} from "../src/status-index.ts";

test("the session index resolves ids, aliases, and pictures", () => {
  const index = createStatusIndex();
  index.add({
    data: {
      list: [
        {
          mid: "900",
          mblogid: "Short900",
          pic_ids: ["p1"],
          pic_infos: {
            p1: {
              type: "pic",
              largest: { url: "https://wx1.sinaimg.cn/large/one.jpg" },
            },
          },
        },
      ],
    },
  });
  assert.equal(index.get("900")?.mblogid, "Short900");
  assert.equal(index.get("Short900")?.id, "900");
  assert.equal(index.byPicture("p1")?.id, "900");
  assert.equal(index.get("missing"), undefined);
});

test("status detail lookup keeps likes and the complete gallery", async () => {
  let requests = 0;
  const index = createStatusIndex({
    requestDetail: async (id) => {
      requests += 1;
      assert.equal(id, "600");
      return {
        ok: 1,
        mid: "600",
        attitudes_status: 1,
        attitudes_count: 12,
        pic_ids: ["a", "b"],
        pic_infos: {
          a: {
            type: "livephoto",
            largest: { url: "https://wx1.sinaimg.cn/large/a.jpg" },
            video: "https://f.video.weibocdn.com/a.mov",
          },
          b: {
            largest: { url: "https://wx1.sinaimg.cn/large/b.jpg" },
          },
        },
      };
    },
  });
  index.add({ data: { list: [{ mid: "600", pic_ids: ["a", "b"] }] } });
  assert.equal(index.get("600")?.complete, false);
  assert.equal(index.get("600")?.liked, undefined);

  const liked = await index.resolve("600");
  assert.equal(requests, 1);
  assert.equal(liked?.liked, true);
  assert.equal(liked?.likeCount, 12);
  assert.equal(liked?.complete, true);
  assert.equal(
    liked?.pictures[0].animatedUrl,
    "https://f.video.weibocdn.com/a.mov"
  );

  await index.resolve("600");
  assert.equal(requests, 1);
});

test("the image wall keeps one mid per album tile and scopes albums per uid", () => {
  const index = createStatusIndex();
  const wall =
    "https://weibo.com/ajax/profile/getImageWall?uid=1&sinceid=0&has_album=true";
  index.add(
    { ok: 1, data: { list: [{ mid: "a" }, { mid: "b" }, { mid: "b" }] } },
    wall
  );
  assert.equal(index.albumStatusAt(0), "a");
  assert.equal(index.albumStatusAt(1), "b");
  assert.equal(index.albumStatusAt(2), "b");
  assert.equal(index.albumStatusAt(3), undefined);

  index.add(
    { ok: 1, data: { list: [{ mid: "c" }] } },
    "https://weibo.com/ajax/profile/getImageWall?uid=1&sinceid=123"
  );
  assert.equal(index.albumStatusAt(3), "c");

  index.add(
    { ok: 1, data: { list: [{ mid: "a" }, { mid: "b" }, { mid: "b" }] } },
    wall
  );
  assert.equal(index.albumStatusAt(3), "c");

  index.add(
    { ok: 1, data: { list: [{ mid: "d" }] } },
    "https://weibo.com/ajax/profile/getImageWall?uid=2&sinceid=0&has_album=true"
  );
  assert.equal(index.albumStatusAt(0), "d");
  assert.equal(index.albumStatusAt(0, "2"), "d");
  assert.equal(index.albumStatusAt(1), undefined);

  // A late paginated response from profile 1 must not hijack profile 2 or wipe it.
  index.add(
    { ok: 1, data: { list: [{ mid: "e" }] } },
    "https://weibo.com/ajax/profile/getImageWall?uid=1&sinceid=456"
  );
  assert.equal(index.albumStatusAt(0), "d");
  assert.equal(index.albumStatusAt(0, "2"), "d");
  assert.equal(index.albumStatusAt(4, "1"), "e");
  assert.equal(index.albumStatusAt(0, "3"), undefined);
});

test("album entries with pid resolve by picture and reject mismatched pictures", () => {
  const index = createStatusIndex();
  index.add(
    {
      ok: 1,
      data: {
        list: [
          { mid: "m1", pid: "p1" },
          { mid: "m2", pic_id: "p2" },
        ],
      },
    },
    "https://weibo.com/ajax/profile/getImageWall?uid=10&sinceid=0&has_album=true"
  );
  assert.equal(index.albumStatusByPicture("p1", "10"), "m1");
  assert.equal(index.albumStatusByPicture("p2", "10"), "m2");
  assert.equal(index.albumStatusByPicture("p1", "99"), undefined);
  assert.equal(index.albumStatusAt(0, "10", "p1"), "m1");
  assert.equal(index.albumStatusAt(0, "10", "other"), undefined);
  assert.equal(index.albumStatusAt(1, "10", "p2"), "m2");
  assert.equal(index.albumStatusAt(1, "10", "other"), undefined);
});

test("subscribers receive later like updates for the previewed status", () => {
  const index = createStatusIndex();
  const seen = [];
  const unsubscribe = index.subscribe((record) => {
    seen.push({ id: record.id, liked: record.liked, count: record.likeCount });
  });
  index.add({ mid: "900", pic_ids: ["p1"] });
  index.add({ mid: "900", attitudes_status: 1, attitudes_count: 4 });
  unsubscribe();
  index.add({ mid: "900", attitudes_status: 0, attitudes_count: 3 });
  assert.deepEqual(seen, [
    { id: "900", liked: undefined, count: undefined },
    { id: "900", liked: true, count: 4 },
  ]);
});

test("only Weibo JSON endpoints are observed", () => {
  assert.equal(
    isWeiboAjax("https://weibo.com/ajax/feed/allGroups?gid=1"),
    true
  );
  assert.equal(
    isWeiboAjax("https://www.weibo.com/ajax/profile/getImageWall?uid=1"),
    true
  );
  assert.equal(isWeiboAjax("https://weibo.com/ajax/statuses/setLike"), false);
  assert.equal(
    isWeiboAjax("https://weibo.com/ajax/statuses/cancelLike"),
    false
  );
  assert.equal(isWeiboAjax("https://weibo.com/u/12345"), false);
  assert.equal(isWeiboAjax("https://example.com/ajax/statuses/show"), false);
});

test("retweeted statuses index under the original id and alias outer keys", () => {
  const index = createStatusIndex();
  const seen = [];
  const unsubscribe = index.subscribe((record) => {
    seen.push({ id: record.id, liked: record.liked, count: record.likeCount });
  });
  index.add({
    mid: "500",
    mblogid: "RuyryjbzQ",
    attitudes_status: 0,
    attitudes_count: 3,
    user: { idstr: "1750916184" },
    retweeted_status: {
      mid: "400",
      mblogid: "Rusn6A4li",
      attitudes_status: 0,
      attitudes_count: 561,
      user: { idstr: "5248085623" },
      pic_ids: ["p1"],
      pic_infos: {
        p1: {
          type: "pic",
          largest: { url: "https://wx4.sinaimg.cn/large/p1.jpg" },
        },
      },
    },
  });

  assert.equal(index.get("Rusn6A4li")?.id, "400");
  assert.equal(index.get("Rusn6A4li")?.likeCount, 561);
  assert.equal(index.get("RuyryjbzQ")?.id, "400");
  assert.equal(index.get("500")?.likeCount, 561);
  assert.equal(index.byPicture("p1")?.id, "400");

  // Liking the outer retweet does not overwrite the original status.
  index.add({ mid: "500", attitudes_status: 1, attitudes_count: 4 });
  assert.equal(index.get("400")?.likeCount, 561);
  assert.equal(index.get("400")?.liked, false);

  // Liking the original status updates the indexed record and notifies listeners.
  index.add({ mid: "400", attitudes_status: 1, attitudes_count: 562 });
  unsubscribe();
  assert.equal(index.get("400")?.likeCount, 562);
  assert.equal(index.get("400")?.liked, true);
  assert.deepEqual(seen, [
    { id: "400", liked: false, count: 561 },
    { id: "500", liked: true, count: 4 },
    { id: "400", liked: true, count: 562 },
  ]);
});

test("setLike updates the original status through aliases and notifies subscribers", () => {
  const index = createStatusIndex();
  const seen = [];
  const unsubscribe = index.subscribe((record) => {
    seen.push({ id: record.id, liked: record.liked, count: record.likeCount });
  });
  index.add({
    mid: "500",
    mblogid: "RuyryjbzQ",
    retweeted_status: {
      mid: "400",
      mblogid: "Rusn6A4li",
      attitudes_status: 0,
      attitudes_count: 561,
      pic_ids: ["p1"],
    },
  });

  const updated = index.setLike("RuyryjbzQ", true, 562);
  unsubscribe();
  assert.equal(updated.id, "400");
  assert.equal(index.get("400")?.liked, true);
  assert.equal(index.get("400")?.likeCount, 562);
  assert.deepEqual(seen.at(-1), { id: "400", liked: true, count: 562 });
});

test("requestWeiboStatus uses GM_xmlhttpRequest against weibo.com on s.weibo.com", async () => {
  const originalLocation = globalThis.location;
  const originalGm = globalThis.GM_xmlhttpRequest;
  const gmCalls = [];
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { origin: "https://s.weibo.com", hostname: "s.weibo.com" },
  });
  globalThis.GM_xmlhttpRequest = (details) => {
    gmCalls.push(details);
    details.onload?.({
      status: 200,
      responseText: JSON.stringify({ ok: 1, mid: "777", pic_ids: ["p1"] }),
    });
    return { abort() {} };
  };
  try {
    const payload = await requestWeiboStatus("777");
    assert.deepEqual(payload, { ok: 1, mid: "777", pic_ids: ["p1"] });
    assert.equal(gmCalls.length, 1);
    assert.equal(gmCalls[0].method, "GET");
    assert.equal(
      gmCalls[0].url,
      "https://weibo.com/ajax/statuses/show?id=777&locale=zh-CN&isGetLongText=true"
    );
    assert.equal(gmCalls[0].anonymous, false);
    assert.equal(gmCalls[0].headers.Referer, "https://weibo.com/");
  } finally {
    if (originalLocation === undefined) {
      delete globalThis.location;
    } else {
      Object.defineProperty(globalThis, "location", {
        configurable: true,
        value: originalLocation,
      });
    }
    if (originalGm === undefined) {
      delete globalThis.GM_xmlhttpRequest;
    } else {
      globalThis.GM_xmlhttpRequest = originalGm;
    }
  }
});
