#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import * as parser from "../src/mp3.ts";
import { sha256, verify } from "./evidence.ts";
import { bare, indexedMono, tagged } from "./fixtures.ts";

type Vector = { name: string; bytes: Buffer; ends: Record<number, number> };

const vectors: Vector[] = [
  { name: "bare", bytes: bare, ends: { 96: 1, 241: 2 } },
  { name: "tagged", bytes: tagged, ends: { 331: 1, 476: 2, 604: 2 } },
  { name: "mono", bytes: indexedMono, ends: { 192: 1, 288: 2 } },
];

async function observe(vector: Vector, end: number, cut: number, code = parser) {
  async function* chunks() {
    yield vector.bytes.subarray(0, cut);
    yield vector.bytes.subarray(cut, end);
  }

  const expected = vector.ends[end] ?? "InvalidMp3Error";
  let actual: number | string;
  try {
    actual = await code.countFrames(chunks());
  } catch (error) {
    actual =
      error instanceof code.InvalidMp3Error
        ? "InvalidMp3Error"
        : `Unexpected error: ${String(error)}`;
  }
  return { vector: vector.name, end, cut, expected, actual };
}

async function* cases() {
  for (const vector of vectors) {
    for (let end = 0; end <= vector.bytes.length; end++) {
      for (let cut = 0; cut <= end; cut++) yield observe(vector, end, cut);
    }
  }
}

const faults = [
  {
    name: "drop partial header",
    from: "offset + size), filled)",
    to: "offset + size), 0)",
    vector: "bare",
    end: 96,
    cut: 1,
    wrong: "InvalidMp3Error",
  },
  {
    name: "accept truncation",
    from: "filled > 0 || skip > 0",
    to: "filled > 0",
    vector: "bare",
    end: 95,
    cut: 20,
    wrong: 1,
  },
  {
    name: "ignore padding",
    from: "+ padding;",
    to: "+ 0;",
    vector: "bare",
    end: 240,
    cut: 96,
    wrong: 2,
  },
  {
    name: "count the index",
    from: 'marker !== "Xing"',
    to: 'marker !== "None"',
    vector: "tagged",
    end: 331,
    cut: 10,
    wrong: 2,
  },
];

async function control(fault: (typeof faults)[number]) {
  const vector = vectors.find((item) => item.name === fault.vector);
  assert.ok(vector);
  const source = readFileSync("src/mp3.ts", "utf8");
  assert.equal(source.split(fault.from).length, 2, `Review the mutation for ${fault.name}`);
  const dir = mkdtempSync(join(tmpdir(), "mp3-fault-"));
  try {
    const path = join(dir, "mp3.mts");
    writeFileSync(path, source.replace(fault.from, fault.to));
    const changed: typeof parser = await import(pathToFileURL(path).href);
    const result = await observe(vector, fault.end, fault.cut, changed);
    assert.notEqual(result.actual, result.expected, `Missed fault: ${fault.name}`);
    assert.equal(result.actual, fault.wrong, `Unexpected failure: ${fault.name}`);
    return { detected: fault.name, ...result };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

await verify("frames", async (record) => {
  const [name, end, cut] = process.argv.slice(2);
  if (process.argv.length > 2) {
    const vector = vectors.find((item) => item.name === name);
    assert.ok(vector && process.argv.length === 5, "Use a vector name, prefix length and cut.");
    const length = Number(end);
    const split = Number(cut);
    assert.ok(Number.isInteger(length) && length <= vector.bytes.length);
    assert.ok(Number.isInteger(split) && split >= 0 && split <= length);
    const result = await observe(vector, length, split);
    record(result);
    assert.equal(result.actual, result.expected);
    return;
  }

  for (const vector of vectors) {
    record({
      vector: vector.name,
      bytes: vector.bytes.length,
      sha256: sha256(vector.bytes),
      ends: vector.ends,
    });
  }
  let checked = 0;
  let accepted = 0;
  for await (const result of cases()) {
    checked++;
    if (result.actual !== result.expected) {
      record({ counterexample: result });
      throw new Error(
        `Replay with npm run verify:frames -- ${result.vector} ${result.end} ${result.cut}. Expected ${result.expected}, got ${result.actual}.`,
      );
    }
    if (typeof result.actual === "number") accepted++;
  }
  record({ checked, accepted, rejected: checked - accepted });
  assert.equal(checked, 254623);
  assert.equal(accepted, 2235);
  const controls = await Promise.all(faults.map(control));
  assert.equal(controls.length, 4);
  for (const result of controls) record(result);
  process.stdout.write(
    `${checked} prefix and split cases passed. Detected ${controls.length} faults.\n`,
  );
});
