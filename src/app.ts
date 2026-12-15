import { Effect } from "effect";
import Fastify from "fastify";
import { instructions, serverError, upload } from "./upload.ts";

export function buildApp({ fileLimit }: { fileLimit?: number } = {}) {
  // A client can leave an upload open indefinitely during shutdown.
  const app = Fastify({ forceCloseConnections: true });
  app.removeAllContentTypeParsers();
  app.addContentTypeParser("*", (_request, payload, done) => done(null, payload));

  app.setErrorHandler((error, request, reply) => {
    if (request.raw.aborted) return;
    request.log.error(error);
    reply.code(serverError.status).send(serverError.body);
  });

  app.get("/", async () => instructions);
  app.post("/file-upload", async (request, reply) => {
    // The request stream also closes on a complete body. Only an early response
    // close means the client has disconnected before we can send a count.
    const controller = new AbortController();
    const cancel = () => controller.abort();
    reply.raw.once("close", cancel);
    try {
      const { status, body } = await Effect.runPromise(
        upload(
          request.raw,
          request.headers["content-type"] ?? "",
          Number(request.headers["content-length"]),
          fileLimit,
        ),
        { signal: controller.signal },
      );
      if (!request.raw.complete) reply.header("connection", "close");
      return reply.code(status).send(body);
    } finally {
      reply.raw.off("close", cancel);
    }
  });
  return app;
}
