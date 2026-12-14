import { Readable } from "node:stream";
import { instructions, serverError, upload } from "./upload.ts";

const maxDiscardBytes = 1024 * 1024;

// Batch small network reads before passing them to the Node.js stream adapter.
async function* readBody(body: Request["body"]) {
  if (!body) return;
  const reader = body.getReader({ mode: "byob" });
  const chunkSize = 64 * 1024;
  try {
    while (true) {
      // oxlint-disable-next-line no-await-in-loop -- Read only when the consumer requests more data.
      const { value, done } = await reader.readAtLeast(chunkSize, new Uint8Array(chunkSize));
      if (value?.byteLength) yield value;
      if (done) return;
    }
  } finally {
    reader.releaseLock();
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/" && (request.method === "GET" || request.method === "HEAD")) {
      return Response.json(instructions);
    }
    if (pathname !== "/file-upload" || request.method !== "POST") {
      return Response.json({ error: "Route not found." }, { status: 404 });
    }

    const stream = Readable.from(readBody(request.body), { objectMode: false });
    try {
      const { status, body } = await upload(
        stream,
        request.headers.get("content-type") ?? "",
        Number(request.headers.get("content-length")),
      );
      // The local Worker proxy can drop a response while a rejected form is still in flight.
      if (status === 400 && request.headers.has("content-length")) {
        let discarded = 0;
        for await (const chunk of stream) {
          discarded += chunk.byteLength;
          if (discarded >= maxDiscardBytes) break;
        }
      }
      return Response.json(body, { status });
    } catch {
      return Response.json(serverError.body, { status: serverError.status });
    } finally {
      stream.destroy();
    }
  },
};
