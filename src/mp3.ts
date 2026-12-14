export class InvalidMp3Error extends Error {
  override name = "InvalidMp3Error";
}

const bitRates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const sampleRates = [44100, 48000, 32000];

function readHeader(bytes: Buffer) {
  const flags = bytes.readUInt8(1);
  const rates = bytes.readUInt8(2);
  const mode = bytes.readUInt8(3);
  const bitRate = bitRates[rates >> 4];
  const sampleRate = sampleRates[(rates >> 2) & 3];

  if (bytes[0] !== 0xff || (flags & 0xfe) !== 0xfa || !bitRate || !sampleRate || (mode & 3) === 2) {
    throw new InvalidMp3Error("Expected an MPEG-1 Layer III frame header.");
  }

  const length = Math.floor((144000 * bitRate) / sampleRate) + ((rates >> 1) & 1);
  const indexOffset = 4 + ((flags & 1) === 0 ? 2 : 0) + (mode >> 6 === 3 ? 17 : 32);
  return { length, indexOffset };
}

export async function countFrames(chunks: AsyncIterable<Uint8Array>): Promise<number> {
  const prefix = Buffer.alloc(42);
  let phase: "start" | "tag" | "header" | "index" | "end" = "start";
  let needed = 4;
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
        const version = prefix.readUInt8(3);
        const revision = prefix.readUInt8(4);
        const flags = prefix.readUInt8(5);
        const sizeBytes = prefix.subarray(6, 10);
        if (
          version < 2 ||
          version > 4 ||
          revision === 255 ||
          sizeBytes.some((byte) => byte > 127)
        ) {
          throw new InvalidMp3Error("Invalid ID3v2 tag header.");
        }

        skip = sizeBytes.reduce((size, byte) => size * 128 + byte, 0);
        if (version === 4 && (flags & 0x10) !== 0) skip += 10;
      } else if (phase === "index") {
        const marker = prefix.toString("latin1", needed - 4, needed);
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
        if (firstFrame && indexOffset + 4 <= length) {
          phase = "index";
          needed = indexOffset + 4;
          continue;
        }
        frameCount++;
        skip = length - needed;
      }

      phase = "header";
      needed = 4;
      filled = 0;
    }
  }

  if (filled > 0 || skip > 0) {
    throw new InvalidMp3Error("Truncated MP3 data.");
  }
  if (frameLength === 0) {
    throw new InvalidMp3Error("The file contains no MPEG frames.");
  }
  return frameCount;
}
