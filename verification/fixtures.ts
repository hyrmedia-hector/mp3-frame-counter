import { Buffer } from "node:buffer";

function block(length: number, header: number[]) {
  const bytes = Buffer.alloc(length);
  bytes.set(header);
  return bytes;
}

const stereo = block(96, [0xff, 0xfb, 0x14, 0]);
stereo.set([0xff, 0xfb, 0x14, 0], 52);
const padded = block(145, [0xff, 0xfb, 0x36, 0]);
const tag = block(139, [0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 1, 1]);
const tail = block(128, [0x54, 0x41, 0x47]);
const xing = block(96, [0xff, 0xfb, 0x14, 0]);
xing.write("Xing", 36);
xing.writeUInt32BE(1, 40);
xing.writeUInt32BE(123, 44);
const info = block(96, [0xff, 0xfa, 0x14, 0xc0]);
info.write("Info", 21);
info.writeUInt32BE(1, 25);
info.writeUInt32BE(99, 29);
const mono = block(96, [0xff, 0xfb, 0x14, 0xc0]);

export const bare = Buffer.concat([stereo, padded]);
export const tagged = Buffer.concat([tag, xing, bare, tail]);
export const indexedMono = Buffer.concat([info, mono, mono]);

// A single ID3v2.4 tag fills all but the last two frames of a 100 MiB file.
// Reuse one block so the driver does not need a 100 MiB allocation.
export function atLimit() {
  const blockSize = 1024 * 1024;
  const zeros = Buffer.alloc(blockSize);
  const header = block(10, [0x49, 0x44, 0x33, 4]);
  const tagBytes = 100 * blockSize - header.length - bare.length;
  for (let i = 0; i < 4; i++) header[9 - i] = (tagBytes >> (7 * i)) & 127;
  return [
    header,
    ...Array.from({ length: 99 }, () => zeros),
    zeros.subarray(0, tagBytes % blockSize),
    bare,
  ];
}

// 64 tag bytes plus 1,092,266 complete 96-byte frames fill exactly 100 MiB.
export function denseAtLimit() {
  const header = block(64, [0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 54]);
  const frames = Buffer.alloc(1024 * mono.length, mono);
  const bytes = 100 * 1024 * 1024 - header.length;
  return [
    header,
    ...Array.from({ length: Math.floor(bytes / frames.length) }, () => frames),
    frames.subarray(0, bytes % frames.length),
  ];
}
