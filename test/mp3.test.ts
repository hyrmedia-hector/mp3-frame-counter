import assert from "node:assert/strict";
import { test } from "node:test";
import { countFrames, InvalidMp3Error } from "../src/mp3.ts";

async function* chunks(bytes: Buffer, size = bytes.length || 1) {
  for (let offset = 0; offset < bytes.length; offset += size) {
    yield bytes.subarray(offset, offset + size);
  }
}

function frame(length = 417, rate = 0x90, mode = 0, flags = 0xfb) {
  const bytes = Buffer.alloc(length);
  bytes.set([0xff, flags, rate, mode]);
  return bytes;
}

await test("counts frames with different rates and padding across single-byte chunks", async () => {
  const first = frame();
  first.set([0xff, 0xfb, 0x90, 0], 100);
  const padded = frame(385, 0x96);
  const variable = frame(864, 0xb8);
  assert.equal(await countFrames(chunks(Buffer.concat([first, padded, variable]), 1)), 3);
});

await test("skips ID3v2 metadata with a synchsafe size and footer, and trailing ID3v1", async () => {
  const header = Buffer.from([0x49, 0x44, 0x33, 4, 0, 0x10, 0, 0, 1, 1]);
  const metadata = Buffer.alloc(129, 0xff);
  const footer = Buffer.from(header);
  footer.write("3DI");
  const tail = Buffer.alloc(128);
  tail.write("TAG");
  const input = Buffer.concat([header, metadata, footer, frame(), tail]);
  assert.equal(await countFrames(chunks(input, 3)), 1);
  await assert.rejects(countFrames(chunks(input.subarray(0, -1))), InvalidMp3Error);
  await assert.rejects(countFrames(chunks(Buffer.concat([input, Buffer.of(1)]))), InvalidMp3Error);
});

await test("excludes a leading Xing or Info index at the expected offset", async () => {
  const stereo = frame();
  stereo.write("Xing", 36);
  stereo.writeUInt32BE(1, 40);
  stereo.writeUInt32BE(123, 44);
  const mono = frame(417, 0x90, 0xc0);
  mono.write("Info", 21);

  assert.equal(await countFrames(chunks(Buffer.concat([stereo, frame(), frame()]), 2)), 2);
  assert.equal(await countFrames(chunks(Buffer.concat([mono, frame()]), 5)), 1);
  assert.equal(await countFrames(chunks(Buffer.concat([frame(), stereo]))), 2);

  const misplaced = frame();
  misplaced.write("Xing", 21);
  assert.equal(await countFrames(chunks(misplaced)), 1);
});

await test("a CRC does not move the Xing or Info marker in a LAME index frame", async () => {
  const stereo = frame(417, 0x90, 0x64, 0xfa);
  stereo.write("Xing", 36);
  const mono = frame(417, 0x90, 0xc0, 0xfa);
  mono.write("Info", 21);

  assert.equal(await countFrames(chunks(Buffer.concat([stereo, frame()]))), 1);
  assert.equal(await countFrames(chunks(Buffer.concat([mono, frame()]))), 1);
});

await test("rejects an index frame without any audio", async () => {
  const index = frame();
  index.write("Xing", 36);
  await assert.rejects(countFrames(chunks(index)), InvalidMp3Error);
});

await test("rejects missing, unsupported, corrupt, and incomplete frame data", async () => {
  const inputs = [
    Buffer.alloc(0),
    Buffer.from("not an MP3"),
    Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0x80]),
    Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 1]),
    Buffer.from([0xff, 0xf3, 0x90, 0]),
    Buffer.from([0xff, 0xfd, 0x90, 0]),
    Buffer.from([0xff, 0xfb, 0x00, 0]),
    Buffer.from([0xff, 0xfb, 0xfc, 0]),
    Buffer.from([0xff, 0xfb, 0x90, 2]),
    frame().subarray(0, 3),
    frame().subarray(0, -1),
    Buffer.concat([frame(), Buffer.from("junk"), frame()]),
  ];
  await Promise.all(
    inputs.map((input) => assert.rejects(countFrames(chunks(input, 7)), InvalidMp3Error)),
  );
});

await test("skips a Xing index after ID3 even when all headers fit in one chunk", async () => {
  const id3 = Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]);
  const index = frame();
  index.write("Xing", 36);
  const file = Buffer.concat([id3, index, frame(), frame()]);
  assert.equal(await countFrames(chunks(file)), 2);
  await assert.rejects(countFrames(chunks(file.subarray(0, -1))), InvalidMp3Error);
});
