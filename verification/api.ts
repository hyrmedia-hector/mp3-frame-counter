#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { unstable_dev } from "wrangler";
import { type RecordCheck, sha256, verify } from "./evidence.ts";
import { atLimit, bare, denseAtLimit, indexedMono, tagged } from "./fixtures.ts";

const boundary = "mp3-verification";
const multipart = `multipart/form-data; boundary=${boundary}`;
type Upload = { type: string; chunks: Buffer[] };

function raw(...chunks: Buffer[]): Upload {
  return { type: "audio/mpeg", chunks };
}

function form(name: string, ...files: (Buffer | Buffer[])[]): Upload {
  const header = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="test.mp3"\r\nContent-Type: audio/mpeg\r\n\r\n`,
  );
  const chunks: Buffer[] = [];
  for (const file of files) {
    chunks.push(header, ...(Array.isArray(file) ? file : [file]), Buffer.from("\r\n"));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { type: multipart, chunks };
}

function byteLength(chunks: Buffer[]) {
  return chunks.reduce((sum, chunk) => sum + chunk.length, 0);
}

function stream(chunks: Buffer[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
}

const feature = process.argv[2] ?? "all";
const requests = new Map([
  ["doctor", 1],
  ["raw", 3],
  ["multipart", 4],
  ["errors", 5],
  ["limits", 5],
  ["all", 14],
]);

async function drive(runtime: string, origin: string, record: RecordCheck) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  let checked = 0;
  async function check(id: string, status: number, json: object, upload?: Upload) {
    const method = upload ? "POST" : "GET";
    const path = upload ? "/file-upload" : "/";
    const action = {
      runtime,
      id,
      method,
      path,
      ...(upload && {
        type: upload.type,
        bytes: byteLength(upload.chunks),
        sha256: sha256(...upload.chunks),
      }),
      expected: { status, json },
    };
    const init = {
      method,
      ...(upload && {
        headers: { "content-type": upload.type },
        body: stream(upload.chunks),
        duplex: "half",
      }),
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    } as const;
    let response: Response;
    let text: string;
    try {
      response = await fetch(origin + path, init);
      text = await response.text();
    } catch (error) {
      record(action);
      throw error;
    }
    const contentType = response.headers.get("content-type");
    record({ ...action, actual: { status: response.status, contentType, text } });
    const label = `${runtime} ${id}`;
    assert.equal(response.status, status, label);
    assert.match(contentType ?? "", /^application\/json(?:;|$)/i, label);
    assert.deepEqual(JSON.parse(text), json, label);
    checked++;
  }

  await check("discovery", 200, {
    endpoint: "POST /file-upload",
    accepts: ["audio/mpeg", "multipart/form-data"],
    fileField: "file",
  });
  if (feature === "all" || feature === "raw") {
    await check("one-frame", 200, { frameCount: 1 }, raw(bare.subarray(0, 96)));
    await check("tagged", 200, { frameCount: 2 }, raw(tagged));
  }
  if (feature === "all" || feature === "multipart") {
    await check("mono", 200, { frameCount: 2 }, form("file", indexedMono));
    await check(
      "wrong-field",
      400,
      { error: 'Upload one file in the "file" field.' },
      form("audio", bare),
    );
    await check(
      "duplicate",
      400,
      { error: "Send a complete multipart form with one file." },
      form("file", bare, bare),
    );
  }
  if (feature === "all" || feature === "errors") {
    await check(
      "wrong-type",
      415,
      { error: "Use multipart/form-data or audio/mpeg." },
      { type: "text/plain", chunks: [bare] },
    );
    const truncated = bare.subarray(0, -1);
    const error = { error: "Truncated MP3 data." };
    await check("short-raw", 422, error, raw(truncated));
    await check("short-form", 422, error, form("file", truncated));
    await check("recovery", 200, { frameCount: 2 }, raw(bare));
  }
  if (feature === "all" || feature === "limits") {
    const exact = atLimit();
    assert.equal(byteLength(exact), 104857600);
    const over = [...exact, Buffer.from([0])];
    const error = { error: "The file exceeds the upload size limit." };
    await check("raw-limit", 200, { frameCount: 2 }, raw(...exact));
    await check("raw-over", 413, error, raw(...over));
    const dense = denseAtLimit();
    assert.equal(byteLength(dense), 104857600);
    await check("form-limit", 200, { frameCount: 1092266 }, form("file", dense));
    await check("form-over", 413, error, form("file", [...dense, Buffer.from([0])]));
  }
  assert.equal(checked, requests.get(feature));
  process.stdout.write(`${runtime} passed ${checked} HTTP checks.\n`);
}

async function nodeServer(record: RecordCheck) {
  const cwd = mkdtempSync(join(tmpdir(), "mp3-api-"));
  const child = spawn(process.execPath, [resolve("src/server.ts")], {
    cwd,
    env: { ...process.env, PORT: "0", TMPDIR: cwd },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const closed = once(child, "close");
  try {
    const [line] = await once(child.stdout, "data", { signal: AbortSignal.timeout(10000) });
    const origin = /^Listening on (http:\/\/127\.0\.0\.1:\d+)$/.exec(String(line).trim())?.[1];
    assert.ok(origin, "No local Node listener");
    await drive("node", origin, record);
    const files = readdirSync(cwd);
    record({ runtime: "node", files });
    assert.deepEqual(files, []);
  } finally {
    if (child.exitCode === null) child.kill();
    await closed;
    rmSync(cwd, { recursive: true, force: true });
  }
}

await verify("api", async (record) => {
  assert.ok(
    process.argv.length <= 3 && requests.has(feature),
    "Use doctor, raw, multipart, errors, limits or all.",
  );
  await nodeServer(record);
  const worker = await unstable_dev("src/worker.ts", {
    local: true,
    port: 0,
    persist: false,
    inspect: false,
    logLevel: "error",
    experimental: { disableDevRegistry: true, disableExperimentalWarning: true },
  });
  try {
    await drive("worker", `http://${worker.address}:${worker.port}`, record);
  } finally {
    await worker.stop();
  }
});
