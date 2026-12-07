import assert from "node:assert/strict";
import test from "node:test";

import {
  collectStatuses,
  normalizeImageUrl,
  normalizeVideoUrl,
  pictureFilename,
  pictureId,
  toLargeImageUrl,
  toThumbnailUrl,
} from "../src/media.ts";

test("a retweeted status uses the retweeted media, link, and like state", () => {
  const records = collectStatuses({
    data: {
      list: [
        {
          mid: "500",
          mblogid: "RuyryjbzQ",
          attitudes_status: 1,
          attitudes_count: 3,
          user: { idstr: "1750916184" },
          retweeted_status: {
            mid: "400",
            mblogid: "Rusn6A4li",
            attitudes_status: 0,
            attitudes_count: 561,
            user: { idstr: "5248085623" },
            pic_ids: ["p1", "p2"],
            pic_infos: {
              p1: {
                type: "livephoto",
                largest: { url: "https://wx2.sinaimg.cn/orj360/a.jpg" },
                video: "//f.video.weibocdn.com/live.mov?Expires=1",
              },
              p2: {
                type: "pic",
                largest: { url: "https://wx3.sinaimg.cn/mw690/b.png" },
              },
            },
          },
        },
      ],
    },
  });
  assert.equal(records.length, 1);
  const original = records[0];
  assert.ok(original);
  assert.equal(original.id, "400");
  assert.equal(original.mid, "400");
  assert.equal(original.mblogid, "Rusn6A4li");
  assert.equal(original.uid, "5248085623");
  assert.equal(original.link, "https://weibo.com/5248085623/Rusn6A4li");
  assert.equal(original.liked, false);
  assert.equal(original.likeCount, 561);
  assert.deepEqual(original.aliases, ["500", "RuyryjbzQ"]);
  assert.equal(original.complete, true);
  assert.deepEqual(
    original.pictures.map(({ id, url, animatedUrl }) => ({
      id,
      url,
      animatedUrl,
    })),
    [
      {
        id: "p1",
        url: "https://wx2.sinaimg.cn/large/a.jpg",
        animatedUrl: "https://f.video.weibocdn.com/live.mov?Expires=1",
      },
      {
        id: "p2",
        url: "https://wx3.sinaimg.cn/large/b.png",
        animatedUrl: undefined,
      },
    ]
  );
});

test("a retweet with a deleted stub falls back to the outer status", () => {
  const [record] = collectStatuses({
    mid: "501",
    mblogid: "OuterOnly",
    attitudes_status: 0,
    attitudes_count: 2,
    user: { idstr: "42" },
    retweeted_status: {
      text: "抱歉，此微博已被作者删除。",
    },
  });
  assert.ok(record);
  assert.equal(record.id, "501");
  assert.equal(record.mblogid, "OuterOnly");
  assert.equal(record.likeCount, 2);
  assert.equal(record.aliases, undefined);
});

test("an image-wall entry without metadata keeps pic order and marks itself incomplete", () => {
  const [record] = collectStatuses({
    data: { list: [{ mid: "600", pic_ids: ["p3", "p4"] }] },
  });
  assert.ok(record);
  assert.equal(record.complete, false);
  assert.equal(record.link, "https://weibo.com/detail/600");
  assert.deepEqual(
    record.pictures.map(({ id, url }) => ({ id, url })),
    [
      { id: "p3", url: "https://wx1.sinaimg.cn/large/p3.jpg" },
      { id: "p4", url: "https://wx1.sinaimg.cn/large/p4.jpg" },
    ]
  );
});

test("mixed media keeps pictures and skips video items", () => {
  const [record] = collectStatuses({
    mid: "700",
    mix_media_info: {
      items: [
        {
          type: "pic",
          data: {
            largest: { url: "https://wx1.sinaimg.cn/large/cover.jpg" },
            type: "pic",
          },
        },
        {
          type: "video",
          data: { media_info: { stream_url: "https://video.weibo.com/a.mp4" } },
        },
      ],
    },
  });
  assert.ok(record);
  assert.equal(record.complete, true);
  assert.deepEqual(
    record.pictures.map((picture) => picture.id),
    ["mix-1"]
  );
});

test("a video-only status is marked so its cover does not open a photo gallery", () => {
  const [record] = collectStatuses({
    mid: "800",
    page_info: {
      type: 11,
      page_pic: { url: "https://wx1.sinaimg.cn/large/v.jpg" },
    },
  });
  assert.ok(record);
  assert.equal(record.video, true);
  assert.equal(record.pictures.length, 0);
});

test("a gif keeps its animated variant even when a static variant comes first", () => {
  const [record] = collectStatuses({
    mid: "900",
    pic_ids: ["gif1"],
    pic_infos: {
      gif1: {
        type: "gif",
        largest: { url: "https://wx1.sinaimg.cn/large/gif1.jpg" },
        large: { url: "https://wx1.sinaimg.cn/large/gif1.gif" },
      },
    },
  });
  assert.ok(record);
  assert.equal(
    record.pictures[0]?.url,
    "https://wx1.sinaimg.cn/large/gif1.gif"
  );
  assert.equal(
    record.pictures[0]?.thumbnailUrl,
    "https://wx1.sinaimg.cn/orj360/gif1.jpg"
  );
});

test("a gif without a static variant has no list thumbnail", () => {
  const [record] = collectStatuses({
    mid: "901",
    pic_ids: ["gif2"],
    pic_infos: {
      gif2: {
        type: "gif",
        large: { url: "https://wx1.sinaimg.cn/large/gif2.gif" },
      },
    },
  });
  assert.ok(record);
  assert.equal(
    record.pictures[0]?.url,
    "https://wx1.sinaimg.cn/large/gif2.gif"
  );
  assert.equal(record.pictures[0]?.thumbnailUrl, undefined);
});

test("URL helpers reject avatars and normalize Weibo media sizes", () => {
  assert.equal(
    normalizeImageUrl("//wx1.sinaimg.cn/orj360/a.jpg"),
    "https://wx1.sinaimg.cn/orj360/a.jpg"
  );
  assert.equal(
    normalizeImageUrl("http://wx1.sinaimg.cn/large/a.jpg"),
    "https://wx1.sinaimg.cn/large/a.jpg"
  );
  assert.equal(
    normalizeImageUrl("https://tvax1.sinaimg.cn/crop.0.0.1.1.180/a.jpg"),
    undefined
  );
  assert.equal(normalizeImageUrl("https://example.com/a.jpg"), undefined);
  assert.equal(normalizeVideoUrl("javascript:void(0)"), undefined);
  assert.equal(
    normalizeVideoUrl("http://f.video.weibocdn.com/a.mov"),
    "https://f.video.weibocdn.com/a.mov"
  );
  assert.equal(
    toLargeImageUrl("https://wx1.sinaimg.cn/mw690/abc.jpg"),
    "https://wx1.sinaimg.cn/large/abc.jpg"
  );
  assert.equal(
    toLargeImageUrl("https://wx1.sinaimg.cn/large/abc.jpg"),
    "https://wx1.sinaimg.cn/large/abc.jpg"
  );
  assert.equal(
    toThumbnailUrl("https://wx1.sinaimg.cn/large/abc.jpg"),
    "https://wx1.sinaimg.cn/orj360/abc.jpg"
  );
  assert.equal(
    toThumbnailUrl("https://example.com/abc.jpg"),
    "https://example.com/abc.jpg"
  );
  assert.equal(pictureId("https://wx1.sinaimg.cn/large/abc.jpg"), "abc");
  assert.equal(
    pictureFilename({
      id: "abc",
      url: "https://wx1.sinaimg.cn/large/abc.png",
    }),
    "abc.png"
  );
});
