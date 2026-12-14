export class InvalidMp3Error extends Error {
  override name = "InvalidMp3Error";
}

const bitRatesKbps = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const sampleRatesHz = [44100, 48000, 32000];
const headerBytes = 4;
const stereoIndexOffset = 36;
const monoIndexOffset = 21;
const markerBytes = 4;

function readHeader(bytes: Buffer) {
  const flags = bytes.readUInt8(1);
  const rates = bytes.readUInt8(2);
  const mode = bytes.readUInt8(3);
  const bitRate = bitRatesKbps[rates >> 4];
  const sampleRate = sampleRatesHz[(rates >> 2) & 3];
  const padding = (rates >> 1) & 1;
  const isMpeg1Layer3 = bytes[0] === 0xff && (flags & 0xfe) === 0xfa;
  const reservedEmphasis = (mode & 3) === 2;

  if (!isMpeg1Layer3 || !bitRate || !sampleRate || reservedEmphasis) {
    throw new InvalidMp3Error("Expected an MPEG-1 Layer III frame header.");
  }

  const length = Math.floor((144000 * bitRate) / sampleRate) + padding;
  const indexOffset = mode >> 6 === 3 ? monoIndexOffset : stereoIndexOffset;
  return { length, indexOffset };
}

function id3PayloadSize(header: Buffer): number {
  const version = header.readUInt8(3);
  const revision = header.readUInt8(4);
  const flags = header.readUInt8(5);
  const sizeBytes = header.subarray(6, 10);
  if (version < 2 || version > 4 || revision === 255 || sizeBytes.some((byte) => byte > 127)) {
    throw new InvalidMp3Error("Invalid ID3v2 tag header.");
  }

  const size = sizeBytes.reduce((total, byte) => total * 128 + byte, 0);
  const hasFooter = version === 4 && (flags & 0x10) !== 0;
  return hasFooter ? size + 10 : size;
}

export async function countFrames(chunks: AsyncIterable<Uint8Array>): Promise<number> {
  const prefix = Buffer.alloc(stereoIndexOffset + markerBytes);
  let phase: "start" | "tag" | "header" | "index" | "end" = "start";
  let needed = headerBytes;
  let filled = 0;
  let skip = 0;
  let frameLength = 0;
  let frameCount = 0;

  for await (const chunk of chunks) {
    let offset = 0;
    while (offset < chunk.length) {
      if (skip > 0) {
        const size = Math.min(skip, chunk.length - offset);
        skip -= size;
        offset += size;
        continue;
      }
      if (phase === "end") {
        throw new InvalidMp3Error("Unexpected data after the ID3v1 tag.");
      }

      const size = Math.min(needed - filled, chunk.length - offset);
      prefix.set(chunk.subarray(offset, offset + size), filled);
      filled += size;
      offset += size;
      if (filled < needed) continue;

      if (phase === "start" && prefix.toString("latin1", 0, 3) === "ID3") {
        phase = "tag";
        needed = 10;
        continue;
      }

      if (phase === "tag") {
        skip = id3PayloadSize(prefix);
      } else if (phase === "index") {
        const marker = prefix.toString("latin1", needed - markerBytes, needed);
        if (marker !== "Xing" && marker !== "Info") frameCount++;
        skip = frameLength - needed;
      } else {
        if (frameLength > 0 && prefix.toString("latin1", 0, 3) === "TAG") {
          phase = "end";
          skip = 128 - needed;
          filled = 0;
          continue;
        }

        const { length, indexOffset } = readHeader(prefix);
        const firstFrame = frameLength === 0;
        frameLength = length;
        if (firstFrame) {
          phase = "index";
          needed = indexOffset + markerBytes;
          continue;
        }
        frameCount++;
        skip = length - needed;
      }

      phase = "header";
      needed = headerBytes;
      filled = 0;
    }
  }

  if (filled > 0 || skip > 0) {
    throw new InvalidMp3Error("Truncated MP3 data.");
  }
  if (frameCount === 0) {
    throw new InvalidMp3Error("The file contains no MPEG-1 Layer III audio frames.");
  }
  return frameCount;
}
