import { Readable } from "node:stream";
import { Cause, Effect, Exit } from "effect";
import { instructions, serverError, upload } from "./upload.ts";

const maxDiscardBytes = 1024 * 1024;

// Batch small network reads before passing them to the Node.js stream adapter.
async function* readBody(reader: ReadableStreamBYOBReader | undefined) {
  if (!reader) return;
  const chunkSize = 64 * 1024;
  while (true) {
    // oxlint-disable-next-line no-await-in-loop -- Read only when the consumer requests more data.
    const { value, done } = await reader.readAtLeast(chunkSize, new Uint8Array(chunkSize));
    if (value?.byteLength) yield value;
    if (done) return;
  }
}

const handleUpload = Effect.fn("worker.handleUpload")(function* (request: Request) {
  const reader = yield* Effect.acquireRelease(
    Effect.sync(() => request.body?.getReader({ mode: "byob" })),
    (bodyReader, exit) => {
      if (!bodyReader) return Effect.void;
      const release = Effect.sync(() => bodyReader.releaseLock());
      if (Exit.isFailure(exit) && Cause.hasInterrupts(exit.cause)) {
        // Interrupt a pending readAtLeast before releasing the reader.
        return Effect.tryPromise(() => bodyReader.cancel()).pipe(
          Effect.ignore,
          Effect.ensuring(release),
        );
      }
      return release;
    },
  );
  const stream = yield* Effect.acquireRelease(
    Effect.sync(() => Readable.from(readBody(reader), { objectMode: false })),
    (input) => Effect.sync(() => input.destroy()),
  );

  const { status, body } = yield* upload(
    stream,
    request.headers.get("content-type") ?? "",
    Number(request.headers.get("content-length")),
  );

  // The local Worker proxy can drop a response while a rejected form is still in flight.
  if (status === 400 && request.headers.has("content-length")) {
    yield* Effect.tryPromise(async () => {
      let discarded = 0;
      for await (const chunk of stream) {
        discarded += chunk.byteLength;
        if (discarded >= maxDiscardBytes) break;
      }
    });
  }
  return Response.json(body, { status });
});

export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/" && (request.method === "GET" || request.method === "HEAD")) {
      return Response.json(instructions);
    }
    if (pathname !== "/file-upload" || request.method !== "POST") {
      return Response.json({ error: "Route not found." }, { status: 404 });
    }

    return Effect.runPromise(
      handleUpload(request).pipe(
        Effect.scoped,
        Effect.catchCause(() =>
          Effect.succeed(Response.json(serverError.body, { status: serverError.status })),
        ),
      ),
      { signal: request.signal },
    );
  },
};
