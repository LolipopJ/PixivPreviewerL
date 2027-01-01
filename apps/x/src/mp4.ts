export interface Mp4Sample {
  key: boolean;
  timestampUs: number;
  durationUs: number;
  offset: number;
  size: number;
}

export interface DemuxedMp4Track {
  codec: string;
  codedWidth: number;
  codedHeight: number;
  description: Uint8Array;
  defaultFrameDurationUs: number;
  samples: Mp4Sample[];
}

interface Mp4Box {
  type: string;
  start: number;
  dataStart: number;
  end: number;
}

function readFourCC(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  );
}

function hex2(value: number): string {
  return (value & 0xff).toString(16).padStart(2, "0");
}

function readBoxes(
  view: DataView,
  bytes: Uint8Array,
  start: number,
  end: number
): Mp4Box[] {
  const boxes: Mp4Box[] = [];
  let offset = start;
  while (offset < end) {
    if (offset + 8 > end) {
      throw new Error("Truncated MP4 box header");
    }
    const size32 = view.getUint32(offset, false);
    const type = readFourCC(bytes, offset + 4);
    let dataStart = offset + 8;
    let boxEnd: number;
    if (size32 === 1) {
      if (offset + 16 > end) {
        throw new Error(`Truncated 64-bit MP4 box header for ${type}`);
      }
      const size64 = view.getBigUint64(offset + 8, false);
      if (size64 > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error(`MP4 box ${type} exceeds safe size`);
      }
      dataStart = offset + 16;
      boxEnd = offset + Number(size64);
    } else if (size32 === 0) {
      boxEnd = end;
    } else {
      boxEnd = offset + size32;
    }
    if (boxEnd < dataStart || boxEnd > end) {
      throw new Error(`Invalid MP4 box bounds for ${type}`);
    }
    boxes.push({ type, start: offset, dataStart, end: boxEnd });
    offset = boxEnd;
  }
  return boxes;
}

function findBox(
  view: DataView,
  bytes: Uint8Array,
  start: number,
  end: number,
  targetType: string
): Mp4Box | undefined {
  return readBoxes(view, bytes, start, end).find(
    (box) => box.type === targetType
  );
}

function requireBounds(
  offset: number,
  length: number,
  end: number,
  label: string
) {
  if (length < 0 || offset < 0 || offset + length > end) {
    throw new Error(`Truncated MP4 ${label} box`);
  }
}

function parseMdhdTimescale(view: DataView, box: Mp4Box): number {
  requireBounds(box.dataStart, 4, box.end, "mdhd");
  const version = view.getUint8(box.dataStart);
  let timescale: number;
  if (version === 1) {
    requireBounds(box.dataStart, 24, box.end, "mdhd");
    timescale = view.getUint32(box.dataStart + 20, false);
  } else {
    requireBounds(box.dataStart, 16, box.end, "mdhd");
    timescale = view.getUint32(box.dataStart + 12, false);
  }
  if (!timescale || !Number.isFinite(timescale)) {
    throw new Error("Invalid MP4 mdhd timescale");
  }
  return timescale;
}

function parseStsdAvc(view: DataView, bytes: Uint8Array, box: Mp4Box) {
  requireBounds(box.dataStart, 8, box.end, "stsd");
  const entryCount = view.getUint32(box.dataStart + 4, false);
  if (entryCount < 1) {
    throw new Error("MP4 stsd box has no sample entries");
  }
  const entries = readBoxes(view, bytes, box.dataStart + 8, box.end);
  const entry = entries[0];
  if (!entry) {
    throw new Error("MP4 stsd box missing first sample entry");
  }
  if (entry.type !== "avc1" && entry.type !== "avc3") {
    throw new Error(`Unsupported MP4 video codec: ${entry.type}`);
  }
  requireBounds(entry.dataStart, 78, entry.end, entry.type);
  const codedWidth = view.getUint16(entry.dataStart + 24, false);
  const codedHeight = view.getUint16(entry.dataStart + 26, false);
  if (codedWidth <= 0 || codedHeight <= 0) {
    throw new Error("Invalid MP4 video dimensions");
  }
  const avcC = findBox(view, bytes, entry.dataStart + 78, entry.end, "avcC");
  if (!avcC) {
    throw new Error("MP4 video track missing avcC box");
  }
  const description = bytes.slice(avcC.dataStart, avcC.end);
  if (description.length < 4) {
    throw new Error("Truncated MP4 avcC payload");
  }
  const codec = `${entry.type}.${hex2(description[1])}${hex2(description[2])}${hex2(description[3])}`;
  return { codec, codedWidth, codedHeight, description };
}

function parseStsz(view: DataView, box: Mp4Box): number[] {
  requireBounds(box.dataStart, 12, box.end, "stsz");
  const uniformSize = view.getUint32(box.dataStart + 4, false);
  const sampleCount = view.getUint32(box.dataStart + 8, false);
  if (sampleCount < 1) {
    throw new Error("MP4 stsz box contains no samples");
  }
  if (uniformSize > 0) {
    if (sampleCount > Math.floor(view.byteLength / uniformSize)) {
      throw new Error("MP4 stsz sample count exceeds buffer size");
    }
    return Array.from({ length: sampleCount }, () => uniformSize);
  }
  requireBounds(box.dataStart + 12, sampleCount * 4, box.end, "stsz");
  const sizes: number[] = new Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    sizes[i] = view.getUint32(box.dataStart + 12 + i * 4, false);
  }
  return sizes;
}

function parseChunkOffsets(
  view: DataView,
  stcoBox?: Mp4Box,
  co64Box?: Mp4Box
): number[] {
  if (stcoBox) {
    requireBounds(stcoBox.dataStart, 8, stcoBox.end, "stco");
    const count = view.getUint32(stcoBox.dataStart + 4, false);
    requireBounds(stcoBox.dataStart + 8, count * 4, stcoBox.end, "stco");
    const offsets: number[] = new Array(count);
    for (let i = 0; i < count; i += 1) {
      offsets[i] = view.getUint32(stcoBox.dataStart + 8 + i * 4, false);
    }
    return offsets;
  }
  if (co64Box) {
    requireBounds(co64Box.dataStart, 8, co64Box.end, "co64");
    const count = view.getUint32(co64Box.dataStart + 4, false);
    requireBounds(co64Box.dataStart + 8, count * 8, co64Box.end, "co64");
    const offsets: number[] = new Array(count);
    for (let i = 0; i < count; i += 1) {
      const value = view.getBigUint64(co64Box.dataStart + 8 + i * 8, false);
      if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error("MP4 co64 offset exceeds safe integer range");
      }
      offsets[i] = Number(value);
    }
    return offsets;
  }
  throw new Error("MP4 stbl missing stco/co64 chunk offsets");
}

function parseStsc(view: DataView, box: Mp4Box) {
  requireBounds(box.dataStart, 8, box.end, "stsc");
  const entryCount = view.getUint32(box.dataStart + 4, false);
  requireBounds(box.dataStart + 8, entryCount * 12, box.end, "stsc");
  const entries: { firstChunk: number; samplesPerChunk: number }[] = [];
  for (let i = 0; i < entryCount; i += 1) {
    const base = box.dataStart + 8 + i * 12;
    const firstChunk = view.getUint32(base, false);
    const samplesPerChunk = view.getUint32(base + 4, false);
    if (firstChunk < 1 || samplesPerChunk < 1) {
      throw new Error("Invalid MP4 stsc entry");
    }
    entries.push({ firstChunk, samplesPerChunk });
  }
  if (!entries.length) {
    throw new Error("MP4 stsc box has no entries");
  }
  return entries;
}

function parseStts(view: DataView, box: Mp4Box, sampleCount: number) {
  requireBounds(box.dataStart, 8, box.end, "stts");
  const entryCount = view.getUint32(box.dataStart + 4, false);
  requireBounds(box.dataStart + 8, entryCount * 8, box.end, "stts");
  const dts: number[] = new Array(sampleCount);
  const durations: number[] = new Array(sampleCount);
  let cursor = 0;
  let currentDts = 0;
  for (let i = 0; i < entryCount; i += 1) {
    const base = box.dataStart + 8 + i * 8;
    const count = view.getUint32(base, false);
    const delta = view.getUint32(base + 4, false);
    for (let j = 0; j < count && cursor < sampleCount; j += 1) {
      dts[cursor] = currentDts;
      durations[cursor] = delta;
      currentDts += delta;
      cursor += 1;
    }
  }
  if (cursor !== sampleCount) {
    throw new Error("MP4 stts sample count mismatch");
  }
  return { dts, durations };
}

function parseCtts(view: DataView, box: Mp4Box, sampleCount: number): number[] {
  requireBounds(box.dataStart, 8, box.end, "ctts");
  const version = view.getUint8(box.dataStart);
  const entryCount = view.getUint32(box.dataStart + 4, false);
  requireBounds(box.dataStart + 8, entryCount * 8, box.end, "ctts");
  const offsets: number[] = new Array(sampleCount).fill(0);
  let cursor = 0;
  for (let i = 0; i < entryCount; i += 1) {
    const base = box.dataStart + 8 + i * 8;
    const count = view.getUint32(base, false);
    const value =
      version === 1
        ? view.getInt32(base + 4, false)
        : view.getUint32(base + 4, false);
    for (let j = 0; j < count && cursor < sampleCount; j += 1) {
      offsets[cursor] = value;
      cursor += 1;
    }
  }
  return offsets;
}

function parseStss(view: DataView, box: Mp4Box): Set<number> {
  requireBounds(box.dataStart, 8, box.end, "stss");
  const entryCount = view.getUint32(box.dataStart + 4, false);
  requireBounds(box.dataStart + 8, entryCount * 4, box.end, "stss");
  const syncSamples = new Set<number>();
  for (let i = 0; i < entryCount; i += 1) {
    syncSamples.add(view.getUint32(box.dataStart + 8 + i * 4, false));
  }
  return syncSamples;
}

export function demuxMp4(buffer: ArrayBuffer): DemuxedMp4Track {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const moov = findBox(view, bytes, 0, buffer.byteLength, "moov");
  if (!moov) {
    throw new Error("MP4 buffer missing moov box");
  }

  for (const trak of readBoxes(view, bytes, moov.dataStart, moov.end)) {
    if (trak.type !== "trak") continue;
    const mdia = findBox(view, bytes, trak.dataStart, trak.end, "mdia");
    if (!mdia) continue;
    const hdlr = findBox(view, bytes, mdia.dataStart, mdia.end, "hdlr");
    if (!hdlr) continue;
    requireBounds(hdlr.dataStart, 12, hdlr.end, "hdlr");
    if (readFourCC(bytes, hdlr.dataStart + 8) !== "vide") continue;

    const mdhd = findBox(view, bytes, mdia.dataStart, mdia.end, "mdhd");
    const minf = findBox(view, bytes, mdia.dataStart, mdia.end, "minf");
    if (!mdhd || !minf) {
      throw new Error("MP4 video track missing mdhd/minf box");
    }
    const stbl = findBox(view, bytes, minf.dataStart, minf.end, "stbl");
    if (!stbl) {
      throw new Error("MP4 video track missing stbl box");
    }

    const stblBoxes = readBoxes(view, bytes, stbl.dataStart, stbl.end);
    const byType = new Map<string, Mp4Box>();
    for (const box of stblBoxes) {
      if (!byType.has(box.type)) byType.set(box.type, box);
    }

    const stsd = byType.get("stsd");
    const stsz = byType.get("stsz");
    const stsc = byType.get("stsc");
    const stts = byType.get("stts");
    if (!stsd || !stsz || !stsc || !stts) {
      throw new Error("MP4 stbl missing required sample table box");
    }

    const timescale = parseMdhdTimescale(view, mdhd);
    const avc = parseStsdAvc(view, bytes, stsd);
    const sizes = parseStsz(view, stsz);
    const chunkOffsets = parseChunkOffsets(
      view,
      byType.get("stco"),
      byType.get("co64")
    );
    const stscEntries = parseStsc(view, stsc);
    const { dts, durations } = parseStts(view, stts, sizes.length);
    const cttsBox = byType.get("ctts");
    const cto = cttsBox ? parseCtts(view, cttsBox, sizes.length) : undefined;
    const stssBox = byType.get("stss");
    const syncSamples = stssBox ? parseStss(view, stssBox) : undefined;

    const cts: number[] = new Array(sizes.length);
    let minCts = Infinity;
    for (let i = 0; i < sizes.length; i += 1) {
      const value = dts[i] + (cto ? cto[i] : 0);
      cts[i] = value;
      if (value < minCts) minCts = value;
    }
    const ctsShift = minCts < 0 ? -minCts : 0;

    const samples: Mp4Sample[] = [];
    let sampleIndex = 0;
    let stscCursor = 0;
    let totalDurationUs = 0;

    for (let chunkIdx = 0; chunkIdx < chunkOffsets.length; chunkIdx += 1) {
      if (sampleIndex >= sizes.length) break;
      const oneBasedChunk = chunkIdx + 1;
      while (
        stscCursor + 1 < stscEntries.length &&
        oneBasedChunk >= stscEntries[stscCursor + 1].firstChunk
      ) {
        stscCursor += 1;
      }
      const samplesInChunk = stscEntries[stscCursor].samplesPerChunk;
      let offset = chunkOffsets[chunkIdx];
      for (
        let i = 0;
        i < samplesInChunk && sampleIndex < sizes.length;
        i += 1
      ) {
        const size = sizes[sampleIndex];
        if (offset < 0 || size < 0 || offset + size > buffer.byteLength) {
          throw new Error(`MP4 sample ${sampleIndex} exceeds buffer bounds`);
        }
        const timestampUs = Math.round(
          ((cts[sampleIndex] + ctsShift) * 1_000_000) / timescale
        );
        const durationUs = Math.max(
          1,
          Math.round((durations[sampleIndex] * 1_000_000) / timescale)
        );
        totalDurationUs += durationUs;
        samples.push({
          key: syncSamples ? syncSamples.has(sampleIndex + 1) : true,
          timestampUs,
          durationUs,
          offset,
          size,
        });
        offset += size;
        sampleIndex += 1;
      }
    }

    if (samples.length !== sizes.length) {
      throw new Error("MP4 chunk map does not cover all samples");
    }

    const defaultFrameDurationUs =
      samples.length > 0 && totalDurationUs > 0
        ? Math.max(1, Math.round(totalDurationUs / samples.length))
        : 50_000;

    return {
      codec: avc.codec,
      codedWidth: avc.codedWidth,
      codedHeight: avc.codedHeight,
      description: avc.description,
      defaultFrameDurationUs,
      samples,
    };
  }

  throw new Error("MP4 buffer does not contain a video track");
}
