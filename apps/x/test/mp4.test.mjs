import assert from "node:assert/strict";
import test from "node:test";

import { demuxMp4 } from "../src/mp4.ts";

function concat(parts) {
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function u8(value) {
  return new Uint8Array([value & 0xff]);
}

function u16(value) {
  const buf = new Uint8Array(2);
  new DataView(buf.buffer).setUint16(0, value, false);
  return buf;
}

function u32(value) {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setUint32(0, value, false);
  return buf;
}

function i32(value) {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setInt32(0, value, false);
  return buf;
}

function u64(value) {
  const buf = new Uint8Array(8);
  new DataView(buf.buffer).setBigUint64(0, BigInt(value), false);
  return buf;
}

function ascii(text) {
  return Uint8Array.from(text, (ch) => ch.charCodeAt(0));
}

function box(type, ...payloadParts) {
  const payload = concat(payloadParts);
  return concat([u32(8 + payload.byteLength), ascii(type), payload]);
}

function buildAvcSampleEntry({ width, height, avcCPayload, type = "avc1" }) {
  // 78 bytes fixed VisualSampleEntry header inside box payload
  const header = new Uint8Array(78);
  const view = new DataView(header.buffer);
  view.setUint16(24, width, false);
  view.setUint16(26, height, false);
  return box(type, header, box("avcC", avcCPayload));
}

function buildMp4({
  width = 480,
  height = 640,
  timescale = 1000,
  avcCPayload = new Uint8Array([1, 0x64, 0x00, 0x1f, 0xff]),
  sampleSizes = [10, 12, 8],
  uniformSize = 0,
  stscEntries = [
    { firstChunk: 1, samplesPerChunk: 2 },
    { firstChunk: 2, samplesPerChunk: 1 },
  ],
  sttsEntries = [{ count: 3, delta: 50 }],
  ctts = null,
  stss = null,
  useCo64 = false,
  includeAudioTrack = false,
  chunkData = new Uint8Array(100),
} = {}) {
  const ftyp = box("ftyp", ascii("isom"), u32(0), ascii("isom"));
  const mdatPayloadOffset = ftyp.byteLength + 8;
  // Build moov with placeholder offsets first to measure exact size
  const makeChunkOffsets = (baseOffset) => {
    const offsets = [baseOffset, baseOffset + 22];
    if (useCo64) {
      return box("co64", u32(0), u32(offsets.length), ...offsets.map(u64));
    }
    return box("stco", u32(0), u32(offsets.length), ...offsets.map(u32));
  };

  const makeMoov = (baseOffset) => {
    const tracks = [];
    if (includeAudioTrack) {
      tracks.push(
        box("trak", box("mdia", box("hdlr", u32(0), u32(0), ascii("soun"))))
      );
    }
    const stsz =
      uniformSize > 0
        ? box("stsz", u32(0), u32(uniformSize), u32(sampleSizes.length))
        : box(
            "stsz",
            u32(0),
            u32(0),
            u32(sampleSizes.length),
            ...sampleSizes.map(u32)
          );
    const stsc = box(
      "stsc",
      u32(0),
      u32(stscEntries.length),
      ...stscEntries.flatMap((entry) => [
        u32(entry.firstChunk),
        u32(entry.samplesPerChunk),
        u32(1),
      ])
    );
    const stts = box(
      "stts",
      u32(0),
      u32(sttsEntries.length),
      ...sttsEntries.flatMap((entry) => [u32(entry.count), u32(entry.delta)])
    );
    const optional = [];
    if (ctts) {
      optional.push(
        box(
          "ctts",
          u8(ctts.version),
          new Uint8Array(3),
          u32(ctts.entries.length),
          ...ctts.entries.flatMap((entry) => [
            u32(entry.count),
            ctts.version === 1 ? i32(entry.offset) : u32(entry.offset),
          ])
        )
      );
    }
    if (stss) {
      optional.push(box("stss", u32(0), u32(stss.length), ...stss.map(u32)));
    }
    const stsd = box(
      "stsd",
      u32(0),
      u32(1),
      buildAvcSampleEntry({ width, height, avcCPayload })
    );
    const stbl = box(
      "stbl",
      stsd,
      stts,
      stsc,
      stsz,
      makeChunkOffsets(baseOffset),
      ...optional
    );
    const mdhd = box(
      "mdhd",
      u32(0),
      u32(0),
      u32(0),
      u32(timescale),
      u32(150),
      u16(0),
      u16(0)
    );
    const hdlr = box("hdlr", u32(0), u32(0), ascii("vide"));
    tracks.push(box("trak", box("mdia", mdhd, hdlr, box("minf", stbl))));
    return box("moov", ...tracks);
  };

  const sizedMoov = makeMoov(0);
  const mdatStart = ftyp.byteLength + sizedMoov.byteLength + 8;
  const finalMoov = makeMoov(mdatStart);
  const mdat = box("mdat", chunkData);
  const file = concat([ftyp, finalMoov, mdat]);
  assert.equal(mdatPayloadOffset, ftyp.byteLength + 8);
  return { buffer: file.buffer, mdatStart };
}

test("demuxMp4 extracts AVC codec, raw avcC, multi-chunk offsets, and skips non-video tracks", () => {
  const avcC = new Uint8Array([1, 0x64, 0x00, 0x1f, 0xff]);
  const { buffer, mdatStart } = buildMp4({
    width: 480,
    height: 640,
    timescale: 1000,
    avcCPayload: avcC,
    sampleSizes: [10, 12, 8],
    stscEntries: [
      { firstChunk: 1, samplesPerChunk: 2 },
      { firstChunk: 2, samplesPerChunk: 1 },
    ],
    sttsEntries: [{ count: 3, delta: 50 }],
    stss: [1, 3],
    includeAudioTrack: true,
  });

  const track = demuxMp4(buffer);
  assert.equal(track.codec, "avc1.64001f");
  assert.equal(track.codedWidth, 480);
  assert.equal(track.codedHeight, 640);
  assert.deepEqual(track.description, avcC);
  assert.equal(track.defaultFrameDurationUs, 50_000);
  assert.deepEqual(track.samples, [
    {
      key: true,
      timestampUs: 0,
      durationUs: 50_000,
      offset: mdatStart,
      size: 10,
    },
    {
      key: false,
      timestampUs: 50_000,
      durationUs: 50_000,
      offset: mdatStart + 10,
      size: 12,
    },
    {
      key: true,
      timestampUs: 100_000,
      durationUs: 50_000,
      offset: mdatStart + 22,
      size: 8,
    },
  ]);
});

test("demuxMp4 supports ctts v0/v1 (normalizing negative CTS), uniform stsz, co64, and absent stss", () => {
  const v0 = buildMp4({
    uniformSize: 10,
    stscEntries: [{ firstChunk: 1, samplesPerChunk: 2 }],
    ctts: {
      version: 0,
      entries: [
        { count: 1, offset: 50 },
        { count: 1, offset: 0 },
        { count: 1, offset: 0 },
      ],
    },
    useCo64: true,
  });
  const trackV0 = demuxMp4(v0.buffer);
  assert.deepEqual(
    trackV0.samples.map((s) => s.key),
    [true, true, true]
  );
  assert.deepEqual(
    trackV0.samples.map((s) => s.timestampUs),
    [50_000, 50_000, 100_000]
  );

  const v1 = buildMp4({
    sampleSizes: [10, 12, 8],
    ctts: {
      version: 1,
      entries: [
        { count: 1, offset: 0 },
        { count: 1, offset: -100 },
        { count: 1, offset: 0 },
      ],
    },
  });
  const trackV1 = demuxMp4(v1.buffer);
  assert.deepEqual(
    trackV1.samples.map((s) => s.timestampUs),
    [50_000, 0, 150_000]
  );
});

test("demuxMp4 rejects truncated or missing moov boxes", () => {
  assert.throws(() => demuxMp4(new Uint8Array([0, 0, 0]).buffer), /Truncated/);
  assert.throws(
    () => demuxMp4(box("ftyp", ascii("isom")).buffer),
    /missing moov/
  );
  assert.throws(
    () => demuxMp4(new Uint8Array([0, 0, 0, 50, 109, 111, 111, 118]).buffer),
    /Invalid MP4 box bounds/
  );
});

test("demuxMp4 rejects implausible uniform stsz sample counts before allocating", () => {
  const avcC = new Uint8Array([1, 0x64, 0x00, 0x1f, 0xff]);
  const stsd = box(
    "stsd",
    u32(0),
    u32(1),
    buildAvcSampleEntry({ width: 100, height: 100, avcCPayload: avcC })
  );
  const stsz = box("stsz", u32(0), u32(1), u32(1_000_000));
  const stsc = box("stsc", u32(0), u32(1), u32(1), u32(1), u32(1));
  const stts = box("stts", u32(0), u32(1), u32(1), u32(50));
  const stco = box("stco", u32(0), u32(1), u32(0));
  const stbl = box("stbl", stsd, stts, stsc, stsz, stco);
  const mdhd = box(
    "mdhd",
    u32(0),
    u32(0),
    u32(0),
    u32(1000),
    u32(50),
    u16(0),
    u16(0)
  );
  const hdlr = box("hdlr", u32(0), u32(0), ascii("vide"));
  const file = box(
    "moov",
    box("trak", box("mdia", mdhd, hdlr, box("minf", stbl)))
  );

  assert.throws(() => demuxMp4(file.buffer), /exceeds buffer size/);
});
