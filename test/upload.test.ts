import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { Cause, Effect, Exit } from "effect";
import { upload } from "../src/upload.ts";

const frame = Buffer.alloc(417);
frame.set([0xff, 0xfb, 0x90, 0]);
const part = Buffer.from(
  '--boundary\r\nContent-Disposition: form-data; name="file"; filename="one.mp3"\r\n\r\n',
);

const cases = [
  ["audio/mpeg", frame],
  ["multipart/form-data; boundary=boundary", Buffer.concat([part, frame])],
] as const;

await Promise.all(
  cases.map(([type, start]) =>
    test(
      `interrupting ${type} closes the input without returning a partial count`,
      { timeout: 3000 },
      async (t) => {
        const waiting = Promise.withResolvers<void>();
        let sent = false;
        const stream = new Readable({
          highWaterMark: 1,
          read() {
            if (sent) {
              waiting.resolve();
            } else {
              sent = true;
              this.push(start);
            }
          },
        });
        t.after(() => {
          stream.destroy();
        });
        const controller = new AbortController();
        const result = Effect.runPromiseExit(upload(stream, type, Number.NaN), {
          signal: controller.signal,
        });
        await waiting.promise;
        await setImmediate();

        controller.abort();
        const exit = await result;
        assert.ok(Exit.isFailure(exit) && Cause.hasInterrupts(exit.cause));
        assert.equal(stream.destroyed, true);
        assert.equal(stream.listenerCount("data"), 0);
      },
    ),
  ),
);
