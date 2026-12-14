import assert from "node:assert/strict";
import test from "node:test";

import {
  buildSensitiveBadges,
  extractSensitiveMediaWarning,
  mediaImage,
  mergePhotoWarnings,
  parseSensitiveMediaWarning,
  photoSensitivity,
  readGallery,
} from "../src/photos.ts";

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
                            original_info: { width: 1600, height: 900 },
                          },
                          {
                            type: "photo",
                            media_url_https: media + "last.png",
                            ext_alt_text: "Last photo",
                            original_info: { width: 800, height: 600 },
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
  assert.equal(gallery.photos[1].width, 1600);
  assert.equal(gallery.photos[1].height, 900);
  assert.equal(gallery.photos[2].alt, "Last photo");
  assert.equal(gallery.photos[2].width, 800);
  assert.equal(gallery.photos[2].height, 600);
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

test("media image variants swap the size hint and reject other hosts", () => {
  assert.equal(
    mediaImage("https://pbs.twimg.com/media/abc.jpg?name=orig", "360x360"),
    "https://pbs.twimg.com/media/abc.jpg?name=360x360"
  );
  assert.equal(
    mediaImage("https://example.com/media/abc.jpg?name=orig", "large"),
    undefined
  );
  assert.equal(mediaImage("", "large"), undefined);
});

test("sensitive warning parsing, sensitivity routing, and badge priority", () => {
  assert.deepEqual(parseSensitiveMediaWarning("sensitive"), { other: true });
  assert.deepEqual(parseSensitiveMediaWarning("adult content"), {
    adultContent: true,
  });
  assert.deepEqual(parseSensitiveMediaWarning("graphic violence"), {
    graphicViolence: true,
  });
  assert.deepEqual(
    parseSensitiveMediaWarning({ adult_content: true, other: false }),
    { adultContent: true }
  );
  assert.deepEqual(parseSensitiveMediaWarning(["graphic_violence", "other"]), {
    graphicViolence: true,
    other: true,
  });
  assert.equal(parseSensitiveMediaWarning({}), undefined);

  const extremePhoto = {
    asset: "a",
    format: "jpg",
    alt: "",
    sensitiveWarning: { adultContent: true, graphicViolence: true },
  };
  const nsfwPhoto = {
    asset: "b",
    format: "jpg",
    alt: "",
    sensitiveWarning: { adultContent: true },
  };
  const otherPhoto = {
    asset: "c",
    format: "jpg",
    alt: "",
    sensitiveWarning: { other: true },
  };
  const plainPhoto = { asset: "d", format: "jpg", alt: "" };

  assert.equal(photoSensitivity(extremePhoto), "extreme");
  assert.equal(photoSensitivity(nsfwPhoto), "sensitive");
  assert.equal(photoSensitivity(otherPhoto), "sensitive");
  assert.equal(photoSensitivity(plainPhoto), "none");
  assert.equal(
    photoSensitivity(plainPhoto, {
      possiblySensitive: true,
      includePossiblySensitive: false,
    }),
    "none"
  );
  assert.equal(
    photoSensitivity(plainPhoto, {
      possiblySensitive: true,
      includePossiblySensitive: true,
    }),
    "sensitive"
  );
  assert.equal(
    photoSensitivity(extremePhoto, {
      possiblySensitive: true,
      includePossiblySensitive: true,
    }),
    "extreme"
  );

  assert.deepEqual(buildSensitiveBadges([extremePhoto, otherPhoto]), [
    { text: "badgeExtreme", background: "rgb(185, 28, 28)" },
  ]);
  assert.deepEqual(buildSensitiveBadges([nsfwPhoto, otherPhoto]), [
    { text: "badgeNsfw", background: "rgb(255, 64, 96)" },
  ]);
  assert.deepEqual(buildSensitiveBadges([otherPhoto]), [
    { text: "badgeSensitive", background: "rgb(180, 83, 9)" },
  ]);
  assert.deepEqual(buildSensitiveBadges([otherPhoto], true), [
    { text: "badgeSensitive", background: "rgb(180, 83, 9)" },
  ]);
  assert.deepEqual(buildSensitiveBadges([plainPhoto], true), [
    { text: "badgePotential", background: "rgb(161, 98, 7)" },
  ]);
  assert.deepEqual(buildSensitiveBadges([plainPhoto]), []);

  // Empty sensitive_media_warning should not shadow ext_sensitive_media_warning or nested ext/media_results
  assert.deepEqual(
    extractSensitiveMediaWarning({
      sensitive_media_warning: {},
      ext_sensitive_media_warning: { AdultContent: true },
    }),
    { adultContent: true }
  );
  assert.deepEqual(
    extractSensitiveMediaWarning({
      ext: { sensitive_media_warning: { r: { ok: ["GraphicViolence"] } } },
    }),
    { graphicViolence: true }
  );
  assert.deepEqual(
    extractSensitiveMediaWarning({
      media_results: { result: { sensitive_media_warning: { other: true } } },
    }),
    { other: true }
  );
  assert.deepEqual(
    mergePhotoWarnings(
      [plainPhoto],
      [{ ...plainPhoto, sensitiveWarning: { other: true } }]
    ),
    [{ ...plainPhoto, sensitiveWarning: { other: true } }]
  );
  assert.deepEqual(buildSensitiveBadges([plainPhoto], false), []);
});
