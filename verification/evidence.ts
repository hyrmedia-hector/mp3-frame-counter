import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function sha256(...chunks: Uint8Array[]) {
  const hash = createHash("sha256");
  for (const chunk of chunks) hash.update(chunk);
  return hash.digest("hex");
}

export type RecordCheck = (check: object) => void;

export async function verify(name: string, run: (record: RecordCheck) => Promise<void>) {
  const root = "artifacts/verification";
  mkdirSync(root, { recursive: true });
  const path = join(mkdtempSync(join(root, `${name}-`)), "report.json");
  const checks: object[] = [];
  const files = [
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "wrangler.jsonc",
    "src/app.ts",
    "src/upload.ts",
    "src/server.ts",
    "src/worker.ts",
    "src/mp3.ts",
    "verification/fixtures.ts",
    "verification/evidence.ts",
    `verification/${name}.ts`,
  ];
  const report = {
    revision: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    modifiedInputs: Boolean(execFileSync("git", ["status", "--porcelain", "--", ...files]).length),
    node: process.version,
    command: ["node", `verification/${name}.ts`, ...process.argv.slice(2)],
    sha256: Object.fromEntries(files.map((file) => [file, sha256(readFileSync(file))])),
    checks,
  };

  function save(result: "pass" | "fail", failure?: string) {
    writeFileSync(path, `${JSON.stringify({ ...report, result, failure }, null, 2)}\n`);
    process.stdout.write(`${name} ${result} ${path}\n`);
  }

  try {
    await run((check) => checks.push(check));
    if (checks.length === 0) throw new Error("No checks ran.");
    save("pass");
  } catch (error) {
    save("fail", error instanceof Error ? error.message : String(error));
    throw error;
  }
}
