import assert from "node:assert/strict";
import { test } from "node:test";
import { unstable_dev } from "wrangler";

await test("the Worker serves both upload formats and rejects a second file", async (t) => {
  const worker = await unstable_dev("src/worker.ts", {
    local: true,
    port: 0,
    logLevel: "error",
    experimental: { disableExperimentalWarning: true },
  });
  t.after(() => worker.stop());

  const url = `http://${worker.address}:${worker.port}/file-upload`;
  const frame = new Uint8Array(417);
  frame.set([0xff, 0xfb, 0x90, 0]);
  const audio = new Blob([frame], { type: "audio/mpeg" });
  const form = new FormData();
  form.append("file", audio, "audio.mp3");

  async function checkUpload(body: Blob | FormData) {
    const upload = await fetch(url, { method: "POST", body });
    assert.equal(upload.status, 200);
    assert.deepEqual(await upload.json(), { frameCount: 1 });
  }

  await checkUpload(audio);
  await checkUpload(form);
  form.append("file", new Blob([new Uint8Array(1024 * 1024)]), "extra.mp3");
  const response = await fetch(url, { method: "POST", body: form });
  assert.equal(response.status, 400);
  assert.match(response.headers.get("content-type") ?? "", /^application\/json/);
});
