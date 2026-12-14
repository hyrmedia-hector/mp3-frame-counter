import Fastify from "fastify";
import { instructions, serverError, upload } from "./upload.ts";

export function buildApp({ fileLimit }: { fileLimit?: number } = {}) {
  const app = Fastify();
  app.removeAllContentTypeParsers();
  app.addContentTypeParser("*", (_request, payload, done) => done(null, payload));

  app.setErrorHandler((error, request, reply) => {
    if (request.raw.aborted) return;
    request.log.error(error);
    reply.code(serverError.status).send(serverError.body);
  });

  app.get("/", async () => instructions);
  app.post("/file-upload", async (request, reply) => {
    const { status, body } = await upload(
      request.raw,
      request.headers["content-type"] ?? "",
      Number(request.headers["content-length"]),
      fileLimit,
    );
    if (!request.raw.complete) reply.header("connection", "close");
    return reply.code(status).send(body);
  });
  return app;
}
