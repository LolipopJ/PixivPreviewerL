import assert from "node:assert/strict";
import test from "node:test";

import { readGallery } from "../src/photos.ts";

const origin = "https://x.com";
const status = "123";
const media = "https://pbs.twimg.com/media/";
Object.defineProperty(globalThis, "location", {
  configurable: true,
  value: { origin },
});

function thumbnail(page, asset) {
  return {
    origin,
    pathname: `/author/status/${status}/photo/${page}`,
    querySelectorAll: () => [
      { src: `${media}${asset}?format=jpg`, alt: asset },
    ],
  };
}

test("a profile media tile includes photos absent from the DOM", () => {
  const tile = thumbnail(1, "cover");
  tile.closest = () => ({ querySelectorAll: () => [tile] });
  tile.__reactFiber$test = {
    return: {
      memoizedProps: {
        value: {
          store: {
            getState: () => ({
              entities: {
                tweets: {
                  entities: {
                    [status]: {
                      extended_entities: {
                        media: [
                          {
                            type: "photo",
                            media_url_https: media + "first.jpg",
                          },
                          {
                            type: "video",
                            media_url_https: media + "video.jpg",
                          },
                          {
                            type: "photo",
                            media_url_https: media + "cover.jpg",
                          },
                          {
                            type: "photo",
                            media_url_https: media + "last.png",
                            ext_alt_text: "Last photo",
                          },
                        ],
                      },
                    },
                  },
                },
              },
            }),
          },
        },
      },
    },
  };

  const gallery = readGallery(tile);
  assert.deepEqual(
    gallery.photos.map((photo) => photo.asset),
    ["first", "cover", "last"]
  );
  assert.equal(gallery.start, 1);
  assert.equal(gallery.photos[1].alt, "cover");
  assert.equal(gallery.photos[2].alt, "Last photo");
});

test("a regular post still uses its ordered photo links", () => {
  const first = thumbnail(1, "one");
  const second = thumbnail(2, "two");
  second.closest = () => ({ querySelectorAll: () => [second, first] });
  const gallery = readGallery(second);
  assert.deepEqual(
    gallery.photos.map((photo) => photo.asset),
    ["one", "two"]
  );
  assert.equal(gallery.start, 1);
});
