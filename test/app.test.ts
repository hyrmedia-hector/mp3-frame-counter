import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { Readable } from "node:stream";
import { text } from "node:stream/consumers";
import { test } from "node:test";
import { buildApp } from "../src/app.ts";

const frame = Buffer.alloc(417);
frame.set([0xff, 0xfb, 0x90, 0]);
const boundary = "test-boundary";
const multipartType = `multipart/form-data; boundary=${boundary}`;

function file(name: string, payload: Buffer) {
  return Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="audio.mp3"\r\nContent-Type: audio/mpeg\r\n\r\n`,
    ),
    payload,
    Buffer.from("\r\n"),
  ]);
}

function form(...parts: Buffer[]) {
  return Buffer.concat([...parts, Buffer.from(`--${boundary}--\r\n`)]);
}

await test("accepts raw and multipart uploads at the inclusive file limit", async (t) => {
  const app = buildApp({ fileLimit: frame.length });
  t.after(() => app.close());

  async function checkUpload(type: string, payload: Buffer) {
    const response = await app.inject({
      method: "POST",
      url: "/file-upload",
      headers: { "content-type": type },
      payload,
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.match(String(response.headers["content-type"]), /^application\/json\b/);
    assert.deepEqual(response.json(), { frameCount: 1 });
  }

  await checkUpload("audio/mpeg", frame);
  await checkUpload(multipartType, form(file("file", frame)));
});

await test("reports a truncated final frame instead of a partial count", async (t) => {
  const app = buildApp();
  t.after(() => app.close());

  const response = await app.inject({
    method: "POST",
    url: "/file-upload",
    headers: { "content-type": multipartType },
    payload: form(file("file", Buffer.concat([frame, frame.subarray(0, -1)]))),
  });
  assert.equal(response.statusCode, 422);
  assert.match(response.json().error, /truncated/i);
});

await test("reports unsupported types, invalid MP3s, and malformed multipart uploads", async (t) => {
  const app = buildApp();
  t.after(() => app.close());

  const noType = await app.inject({ method: "POST", url: "/file-upload" });
  assert.equal(noType.statusCode, 415);

  const cases = [
    ["text/plain", frame, 415],
    ["application/json", Buffer.from("invalid JSON"), 415],
    ["audio/mpeg", Buffer.alloc(0), 422],
    ["audio/mpeg", frame.subarray(0, -1), 422],
    [multipartType, form(file("file", Buffer.from("bad MP3"))), 422],
    [multipartType, form(), 400],
    [multipartType, form(file("audio", frame)), 400],
    [multipartType, form(file("file", frame), file("file", frame)), 400],
    [multipartType, file("file", frame), 400],
    ["multipart/form-data", frame, 400],
  ] as const;

  await Promise.all(
    cases.map(async ([type, payload, status]) => {
      const response = await app.inject({
        method: "POST",
        url: "/file-upload",
        headers: { "content-type": type },
        payload,
      });
      assert.equal(response.statusCode, status, response.body);
      assert.equal(typeof response.json().error, "string");
    }),
  );
});

await test("answers chunked requests after early parse errors", { timeout: 5000 }, async (t) => {
  const app = buildApp({ fileLimit: frame.length });
  t.after(() => app.close());
  const origin = await app.listen({ host: "127.0.0.1", port: 0 });
  const oversized = Buffer.alloc(32 * 1024);

  const cases = [
    ["audio/mpeg", frame, 200],
    ["audio/mpeg", oversized, 413],
    ["audio/mpeg", Buffer.concat([frame, frame]), 413],
    [multipartType, form(file("file", oversized)), 413],
    [multipartType, file("file", frame), 400],
    [multipartType, form(file("wrong", frame)), 400],
  ] as const;

  await Promise.all(
    cases.map(async ([type, payload, status]) => {
      const outgoing = request(`${origin}/file-upload`, {
        method: "POST",
        headers: { "content-type": type, "transfer-encoding": "chunked" },
      });
      const response = once(outgoing, "response");
      Readable.from([payload.subarray(0, 3), payload.subarray(3)]).pipe(outgoing);
      const [incoming] = await response;
      const json = JSON.parse(await text(incoming));
      assert.equal(incoming.statusCode, status, JSON.stringify(json));
      if (status === 200) assert.deepEqual(json, { frameCount: 1 });
      else assert.equal(typeof json.error, "string");
    }),
  );
});

await test("rejects incomplete requests early and closes the connection", async (t) => {
  const app = buildApp({ fileLimit: frame.length });
  t.after(() => app.close());
  const origin = await app.listen({ host: "127.0.0.1", port: 0 });
  const cases = [
    ["audio/mpeg", frame.length + 1, Buffer.alloc(0), 413],
    [multipartType, 1024 * 1024, Buffer.alloc(0), 413],
    [multipartType, undefined, file("file", Buffer.concat([frame, frame])), 413],
    [multipartType, undefined, Buffer.alloc(128 * 1024), 413],
    [multipartType, undefined, file("audio", frame), 400],
    [multipartType, undefined, Buffer.concat([file("file", frame), file("file", frame)]), 400],
    ["text/plain", 1024 * 1024, Buffer.alloc(0), 415],
  ] as const;
  await Promise.all(
    cases.map(async ([type, length, start, status]) => {
      const outgoing = request(`${origin}/file-upload`, {
        method: "POST",
        headers: {
          "content-type": type,
          ...(length ? { "content-length": length } : { "transfer-encoding": "chunked" }),
        },
      });
      try {
        const response = once(outgoing, "response", { signal: AbortSignal.timeout(2500) });
        outgoing.flushHeaders();
        if (start.length) outgoing.write(start);
        const [incoming] = await response;
        const body = JSON.parse(await text(incoming));
        assert.equal(incoming.statusCode, status);
        assert.equal(incoming.headers.connection, "close");
        assert.equal(typeof body.error, "string");
      } finally {
        outgoing.destroy();
      }
    }),
  );
});

await test("shutdown stops an unfinished upload", { timeout: 5000 }, async (t) => {
  const app = buildApp();
  const origin = await app.listen({ host: "127.0.0.1", port: 0 });
  const started = once(app.server, "request");
  const outgoing = request(`${origin}/file-upload`, {
    method: "POST",
    headers: { "content-type": "audio/mpeg", "transfer-encoding": "chunked" },
  });
  t.after(async () => {
    outgoing.destroy();
    await app.close();
  });
  const disconnected = once(outgoing, "error");
  outgoing.write(frame);
  await started;
  await app.close();
  const [error] = await disconnected;
  assert.equal(error.code, "ECONNRESET");
});
