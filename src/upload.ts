import type { Readable } from "node:stream";
import { finished } from "node:stream/promises";
import { Busboy } from "@fastify/busboy";
import { countFrames, InvalidMp3Error } from "./mp3.ts";

export const instructions = {
  endpoint: "POST /file-upload",
  accepts: ["audio/mpeg", "multipart/form-data"],
  fileField: "file",
};

const maxFileBytes = 100 * 1024 * 1024;
const formOverhead = 64 * 1024;

type UploadResult = { status: number; body: { frameCount: number } | { error: string } };

function failure(status: number, error: string): UploadResult {
  return { status, body: { error } };
}

const tooLarge = failure(413, "The file exceeds the upload size limit.");
const badForm = failure(400, "Send a complete multipart form with one file.");
const missingFile = failure(400, 'Upload one file in the "file" field.');
export const serverError = failure(500, "Unable to process the upload.");

class FileTooLargeError extends Error {}
class MissingFileError extends Error {}

async function countFile(stream: Readable, limit: number): Promise<UploadResult> {
  let bytes = 0;
  function checkSize(chunk: Uint8Array) {
    bytes += chunk.byteLength;
    if (bytes > limit) throw new FileTooLargeError();
  }

  async function* chunks() {
    for await (const chunk of stream.iterator({ destroyOnReturn: false })) {
      checkSize(chunk);
      yield chunk;
    }
  }

  try {
    return { status: 200, body: { frameCount: await countFrames(chunks()) } };
  } catch (error) {
    if (!(error instanceof InvalidMp3Error)) throw error;
    // A size error takes priority over an invalid header, even for chunked uploads.
    for await (const chunk of stream.iterator({ destroyOnReturn: false })) checkSize(chunk);
    return failure(422, error.message);
  }
}

async function countForm(stream: Readable, type: string, fileLimit: number): Promise<UploadResult> {
  const form = new Busboy({
    headers: { "content-type": type },
    limits: { parts: 1, fields: 0, fileSize: fileLimit },
  });
  let result: Promise<UploadResult> | undefined;
  let part: Readable | undefined;
  let bytes = 0;
  function checkBody(chunk: Uint8Array) {
    bytes += chunk.byteLength;
    if (bytes > fileLimit + formOverhead) form.destroy(new FileTooLargeError());
  }
  function abort(error: Error) {
    form.destroy(error);
  }

  form.once("partsLimit", () => form.destroy(new Error("Unexpected extra part")));
  form.once("fieldsLimit", () => form.destroy(new MissingFileError()));
  form.on("file", (name, file) => {
    part = file;
    if (name !== instructions.fileField) {
      file.on("error", abort);
      form.destroy(new MissingFileError());
      return;
    }
    file.once("limit", () => form.destroy(new FileTooLargeError()));
    result = countFile(file, fileLimit).catch(() => badForm);
  });

  stream.on("error", abort);
  stream.on("data", checkBody);
  try {
    const done = finished(form, { cleanup: true });
    stream.pipe(form);
    await done;
    return result ?? missingFile;
  } finally {
    stream.unpipe(form);
    part?.destroy();
    stream.off("error", abort);
    stream.off("data", checkBody);
  }
}

export async function upload(
  stream: Readable,
  type: string,
  length: number,
  fileLimit = maxFileBytes,
): Promise<UploadResult> {
  const mediaType = type.split(";", 1)[0]?.trim().toLowerCase();
  const multipart = mediaType === "multipart/form-data";
  if (!multipart && mediaType !== "audio/mpeg") {
    return failure(415, "Use multipart/form-data or audio/mpeg.");
  }
  if (length > fileLimit + (multipart ? formOverhead : 0)) return tooLarge;
  try {
    return multipart
      ? await countForm(stream, type, fileLimit)
      : await countFile(stream, fileLimit);
  } catch (error) {
    if (error instanceof FileTooLargeError) return tooLarge;
    if (error instanceof MissingFileError) return missingFile;
    if (multipart) return badForm;
    throw error;
  }
}
