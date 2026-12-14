import { Readable } from "node:stream";
import { finished } from "node:stream/promises";
import multipart from "@fastify/multipart";
import Fastify, { errorCodes } from "fastify";
import { countFrames, InvalidMp3Error } from "./mp3.ts";

const maxFileBytes = 100 * 1024 * 1024;
const uploadTypeError = { error: "Use multipart/form-data or audio/mpeg." };

class FileTooLargeError extends Error {}

type UploadResult = { frameCount: number } | { error: string };

async function countUpload(stream: Readable, fileLimit: number): Promise<UploadResult> {
  let bytes = 0;

  function checkSize(chunk: Uint8Array) {
    bytes += chunk.byteLength;
    if (bytes > fileLimit) throw new FileTooLargeError();
  }

  async function* limitedChunks(): AsyncGenerator<Uint8Array> {
    for await (const chunk of stream.iterator({ destroyOnReturn: false })) {
      checkSize(chunk);
      yield chunk;
    }
  }

  try {
    return { frameCount: await countFrames(limitedChunks()) };
  } catch (error) {
    if (!(error instanceof InvalidMp3Error)) throw error;
    for await (const chunk of stream.iterator({ destroyOnReturn: false })) checkSize(chunk);
    return { error: error.message };
  }
}

interface AppOptions {
  fileLimit?: number;
  pluginTimeout?: number;
}

export function buildApp({ fileLimit = maxFileBytes, ...options }: AppOptions = {}) {
  const app = Fastify(options);
  app.removeAllContentTypeParsers();
  app.addContentTypeParser("audio/mpeg", (_request, payload, done) => done(null, payload));
  app.register(multipart, {
    limits: { parts: 1, fileSize: fileLimit },
    throwFileSizeLimit: false,
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof errorCodes.FST_ERR_CTP_INVALID_MEDIA_TYPE) {
      return reply.code(415).send(uploadTypeError);
    }
    request.log.error(error);
    return reply.code(500).send({ error: "Unable to process the upload." });
  });

  app.get("/", async () => ({
    endpoint: "POST /file-upload",
    accepts: ["audio/mpeg", "multipart/form-data"],
    fileField: "file",
  }));

  app.post("/file-upload", async (request, reply) => {
    if (!request.headers["content-type"]) return reply.code(415).send(uploadTypeError);

    let result: UploadResult | undefined;
    try {
      if (request.isMultipart()) {
        for await (const part of request.parts()) {
          if (part.type !== "file") continue;
          if (part.fieldname !== "file") {
            part.file.resume();
            continue;
          }
          result = await countUpload(part.file, fileLimit);
          if (part.file.truncated) throw new FileTooLargeError();
        }
      } else {
        const stream = request.body instanceof Readable ? request.body : request.raw;
        const contentLength = Number(request.headers["content-length"]);
        if (contentLength > fileLimit) throw new FileTooLargeError();
        result = await countUpload(stream, fileLimit);
      }
    } catch (error) {
      request.raw.resume();
      if (error instanceof FileTooLargeError) {
        return reply.code(413).send({ error: "The file exceeds the upload size limit." });
      }
      if (request.isMultipart()) {
        await finished(request.raw, { cleanup: true });
        return reply.code(400).send({ error: "Send a complete multipart form with one file." });
      }
      throw error;
    }

    if (!result) {
      return reply.code(400).send({ error: 'Upload one file in the "file" field.' });
    }
    if ("error" in result) return reply.code(422).send(result);
    return result;
  });

  return app;
}
