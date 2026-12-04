import assert from "node:assert/strict";
import test from "node:test";

import { createStatusIndex, isWeiboAjax } from "../src/status-index.ts";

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

test("the image wall keeps one mid per album tile and resets on a new album", () => {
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
  assert.equal(index.albumStatusAt(1), undefined);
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
  assert.equal(isWeiboAjax("https://weibo.com/u/12345"), false);
  assert.equal(isWeiboAjax("https://example.com/ajax/statuses/show"), false);
});
