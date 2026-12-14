export class InvalidMp3Error extends Error {
  override name = "InvalidMp3Error";
}

const bitRatesKbps = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const sampleRatesHz = [44100, 48000, 32000];
const headerBytes = 4;
const stereoIndexOffset = 36;
const monoIndexOffset = 21;
const markerBytes = 4;

function frameSize(bytes: Uint8Array, offset: number) {
  const flags = bytes[offset + 1] ?? 0;
  const rates = bytes[offset + 2] ?? 0;
  const mode = bytes[offset + 3] ?? 0;
  const bitRate = bitRatesKbps[rates >> 4];
  const sampleRate = sampleRatesHz[(rates >> 2) & 3];
  const padding = (rates >> 1) & 1;
  const isMpeg1Layer3 = bytes[offset] === 0xff && (flags & 0xfe) === 0xfa;
  const reservedEmphasis = (mode & 3) === 2;

  if (!isMpeg1Layer3 || !bitRate || !sampleRate || reservedEmphasis) {
    throw new InvalidMp3Error("Expected an MPEG-1 Layer III frame header.");
  }

  return Math.floor((144000 * bitRate) / sampleRate) + padding;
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

      // After the index check, most headers fit in the current chunk.
      // Split headers and a possible ID3v1 tag still use the prefix buffer.
      if (
        phase === "header" &&
        frameLength > 0 &&
        filled === 0 &&
        chunk.length - offset >= headerBytes &&
        chunk[offset] === 0xff
      ) {
        const length = frameSize(chunk, offset);
        frameCount++;
        const consumed = Math.min(length, chunk.length - offset);
        offset += consumed;
        skip = length - consumed;
        continue;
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

        const length = frameSize(prefix, 0);
        const firstFrame = frameLength === 0;
        frameLength = length;
        if (firstFrame) {
          phase = "index";
          const indexOffset = prefix.readUInt8(3) >> 6 === 3 ? monoIndexOffset : stereoIndexOffset;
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
