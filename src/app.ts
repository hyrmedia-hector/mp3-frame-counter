import { Readable } from "node:stream";
import multipart from "@fastify/multipart";
import Fastify from "fastify";
import { countFrames, InvalidMp3Error } from "./mp3.ts";

const maxFileBytes = 100 * 1024 * 1024;
const uploadTypeError = { error: "Use multipart/form-data or audio/mpeg." };

class FileTooLargeError extends Error {}

async function countUpload(stream: Readable, fileLimit: number): Promise<number | null> {
  let bytes = 0;

  async function* limitedChunks() {
    for await (const chunk of stream.iterator({ destroyOnReturn: false })) {
      bytes += chunk.length;
      if (bytes > fileLimit) throw new FileTooLargeError();
      yield chunk;
    }
  }

  try {
    return await countFrames(limitedChunks());
  } catch (error) {
    if (!(error instanceof InvalidMp3Error)) throw error;
    // Finish reading so an invalid header cannot hide an oversized or malformed upload.
    for await (const _chunk of limitedChunks()) {
    }
    return null;
  }
}

export function buildApp({ fileLimit = maxFileBytes } = {}) {
  const app = Fastify();
  app.removeAllContentTypeParsers();
  app.addContentTypeParser("audio/mpeg", (_request, payload, done) => done(null, payload));
  app.register(multipart, {
    limits: { parts: 1, fileSize: fileLimit },
    throwFileSizeLimit: false,
  });

  app.setErrorHandler((error, request, reply) => {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "FST_ERR_CTP_INVALID_MEDIA_TYPE"
    ) {
      return reply.code(415).send(uploadTypeError);
    }
    request.log.error(error);
    return reply.code(500).send({ error: "Unable to process the upload." });
  });

  app.post("/file-upload", async (request, reply) => {
    if (!request.headers["content-type"]) return reply.code(415).send(uploadTypeError);

    let frameCount: number | null | undefined;
    try {
      if (request.isMultipart()) {
        for await (const part of request.parts()) {
          if (part.type !== "file") continue;
          if (part.fieldname !== "file") {
            part.file.resume();
            continue;
          }
          frameCount = await countUpload(part.file, fileLimit);
          if (part.file.truncated) throw new FileTooLargeError();
        }
      } else {
        const stream = request.body instanceof Readable ? request.body : request.raw;
        const contentLength = Number(request.headers["content-length"]);
        if (contentLength > fileLimit) throw new FileTooLargeError();
        frameCount = await countUpload(stream, fileLimit);
      }
    } catch (error) {
      request.raw.resume();
      if (error instanceof FileTooLargeError) {
        return reply.code(413).send({ error: "The file exceeds the upload size limit." });
      }
      return reply.code(400).send({ error: "The upload is incomplete or malformed." });
    }

    if (frameCount === undefined) {
      return reply.code(400).send({ error: 'Upload one file in the "file" field.' });
    }
    if (frameCount === null) {
      return reply.code(422).send({ error: "Upload a valid MPEG-1 Layer III MP3 file." });
    }
    return { frameCount };
  });

  return app;
}
