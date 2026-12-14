const PNG_SIGNATURE = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < table.length; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readUint32(data: Uint8Array, offset: number) {
  return (
    ((data[offset] << 24) |
      (data[offset + 1] << 16) |
      (data[offset + 2] << 8) |
      data[offset + 3]) >>>
    0
  );
}

function writeUint32(data: Uint8Array, offset: number, value: number) {
  data[offset] = (value >>> 24) & 0xff;
  data[offset + 1] = (value >>> 16) & 0xff;
  data[offset + 2] = (value >>> 8) & 0xff;
  data[offset + 3] = value & 0xff;
}

function writeUint16(data: Uint8Array, offset: number, value: number) {
  data[offset] = (value >>> 8) & 0xff;
  data[offset + 1] = value & 0xff;
}

function concatBytes(parts: Uint8Array[]) {
  const result = new Uint8Array(
    parts.reduce((total, part) => total + part.length, 0)
  );
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function createChunk(type: string, data: Uint8Array) {
  const typeBytes = new TextEncoder().encode(type);
  const chunk = new Uint8Array(12 + data.length);
  writeUint32(chunk, 0, data.length);
  chunk.set(typeBytes, 4);
  chunk.set(data, 8);
  writeUint32(
    chunk,
    8 + data.length,
    crc32(chunk.subarray(4, 8 + data.length))
  );
  return chunk;
}

interface ParsedPng {
  ihdr: Uint8Array;
  idat: Uint8Array;
}

function parsePng(data: Uint8Array): ParsedPng | null {
  if (data.length < PNG_SIGNATURE.length) return null;
  for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
    if (data[index] !== PNG_SIGNATURE[index]) return null;
  }
  let offset = PNG_SIGNATURE.length;
  let ihdr: Uint8Array | undefined;
  const idat: Uint8Array[] = [];
  while (offset + 12 <= data.length) {
    const length = readUint32(data, offset);
    const end = offset + 12 + length;
    if (end > data.length) return null;
    const type = String.fromCharCode(
      data[offset + 4],
      data[offset + 5],
      data[offset + 6],
      data[offset + 7]
    );
    const chunkData = data.subarray(offset + 8, offset + 8 + length);
    // 快速组装只复制 IHDR 和 IDAT，依赖调色板或透明色的帧须先重编码。
    if (type === "IHDR") {
      if (chunkData[9] === 3) return null;
      ihdr = chunkData.slice();
    } else if (type === "tRNS") return null;
    else if (type === "IDAT") idat.push(chunkData);
    else if (type === "IEND") break;
    offset = end;
  }
  if (!ihdr || !idat.length) return null;
  return { ihdr, idat: concatBytes(idat) };
}

function sameIhdr(left: Uint8Array, right: Uint8Array) {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

export interface ApngFrame {
  /** 单帧 PNG 文件内容。 */
  data: Uint8Array;
  /** 帧时长（毫秒）。 */
  delay: number;
}

/**
 * 将尺寸与 PNG 头一致的帧组装为无限循环的 APNG。
 * 任一帧无法直接复用或 IHDR 不一致时抛错，调用方应改用重编码路径。
 */
export function buildApng(frames: ApngFrame[]): Uint8Array {
  const firstFrame = frames[0];
  if (!firstFrame) throw new Error("No frames for APNG");
  const parsed = frames.map(({ data }) => parsePng(data));
  const first = parsed[0];
  if (!first) throw new Error("The first APNG frame requires re-encoding");
  if (!parsed.every((png) => png !== null && sameIhdr(png.ihdr, first.ihdr))) {
    throw new Error("APNG frames must share the same PNG header");
  }

  const width = readUint32(first.ihdr, 0);
  const height = readUint32(first.ihdr, 4);
  const parts: Uint8Array[] = [
    PNG_SIGNATURE.slice(),
    createChunk("IHDR", first.ihdr),
  ];
  const animationControl = new Uint8Array(8);
  writeUint32(animationControl, 0, frames.length);
  writeUint32(animationControl, 4, 0);
  parts.push(createChunk("acTL", animationControl));

  let sequence = 0;
  frames.forEach(({ delay }, index) => {
    const png = parsed[index]!;
    const frameControl = new Uint8Array(26);
    writeUint32(frameControl, 0, sequence++);
    writeUint32(frameControl, 4, width);
    writeUint32(frameControl, 8, height);
    writeUint32(frameControl, 12, 0);
    writeUint32(frameControl, 16, 0);
    writeUint16(
      frameControl,
      20,
      Math.min(65535, Math.max(1, Math.round(delay)))
    );
    writeUint16(frameControl, 22, 1000);
    parts.push(createChunk("fcTL", frameControl));
    if (index === 0) {
      parts.push(createChunk("IDAT", png.idat));
    } else {
      const frameData = new Uint8Array(4 + png.idat.length);
      writeUint32(frameData, 0, sequence++);
      frameData.set(png.idat, 4);
      parts.push(createChunk("fdAT", frameData));
    }
  });

  parts.push(createChunk("IEND", new Uint8Array(0)));
  return concatBytes(parts);
}
