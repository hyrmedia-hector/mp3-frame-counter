import type { Readable } from "node:stream";
import { finished } from "node:stream/promises";
import { Busboy } from "@fastify/busboy";
import { Data, Deferred, Effect } from "effect";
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

class FileTooLargeError extends Data.TaggedError("FileTooLargeError") {}
class MissingFileError extends Data.TaggedError("MissingFileError") {}
class FormError extends Data.TaggedError("FormError")<{ cause: unknown }> {}
class ReadError extends Data.TaggedError("ReadError")<{ cause: unknown }> {}

function readFailure(cause: unknown) {
  return cause instanceof FileTooLargeError ? cause : new ReadError({ cause });
}

const countFile = Effect.fn("upload.countFile")(function* (stream: Readable, limit: number) {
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

  const count = Effect.tryPromise({
    try: () => countFrames(chunks()),
    catch: (cause) => (cause instanceof InvalidMp3Error ? cause : readFailure(cause)),
  });

  return yield* count.pipe(
    Effect.map((frameCount): UploadResult => ({ status: 200, body: { frameCount } })),
    Effect.catchIf(
      (error) => error instanceof InvalidMp3Error,
      (error) =>
        Effect.tryPromise({
          // A size error takes priority over an invalid header, even for chunked uploads.
          try: async () => {
            for await (const chunk of stream.iterator({ destroyOnReturn: false })) checkSize(chunk);
            return failure(422, error.message);
          },
          catch: readFailure,
        }),
    ),
  );
});

const countForm = Effect.fn("upload.countForm")(function* (
  stream: Readable,
  type: string,
  fileLimit: number,
) {
  const form = yield* Effect.try({
    try: () =>
      new Busboy({
        headers: { "content-type": type },
        limits: { parts: 1, fields: 0, fileSize: fileLimit },
      }),
    catch: (cause) => new FormError({ cause }),
  });
  const fileReady = yield* Deferred.make<Readable, MissingFileError>();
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
    // A truncated body emits errors on both the form and the part.
    // Close the form without emitting the same failure a second time.
    file.on("error", () => form.destroy());
    if (name !== instructions.fileField) {
      form.destroy(new MissingFileError());
      return;
    }
    file.once("limit", () => form.destroy(new FileTooLargeError()));
    Deferred.doneUnsafe(fileReady, Effect.succeed(file));
  });

  const receive = Effect.tryPromise({
    try: async () => {
      const done = finished(form, { cleanup: true });
      stream.on("error", abort);
      stream.on("data", checkBody);
      stream.pipe(form);
      await done;
      if (!part) Deferred.doneUnsafe(fileReady, Effect.fail(new MissingFileError()));
    },
    catch: (cause) =>
      cause instanceof FileTooLargeError || cause instanceof MissingFileError
        ? cause
        : new FormError({ cause }),
  });

  // Consume the file as soon as Busboy finds it. A count is valid only after
  // the entire form has finished, including the check for a second part.
  const count = Deferred.await(fileReady).pipe(
    Effect.flatMap((file) => countFile(file, fileLimit)),
    Effect.catchTag("ReadError", (cause) => Effect.fail(new FormError({ cause }))),
  );
  return yield* Effect.zipWith(receive, count, (_, result) => result, { concurrent: true }).pipe(
    Effect.ensuring(
      Effect.sync(() => {
        stream.unpipe(form);
        stream.off("error", abort);
        stream.off("data", checkBody);
        part?.destroy();
        form.destroy();
      }),
    ),
  );
});

export const upload = Effect.fn("upload")(function* (
  stream: Readable,
  type: string,
  length: number,
  fileLimit = maxFileBytes,
) {
  const mediaType = type.split(";", 1)[0]?.trim().toLowerCase();
  const multipart = mediaType === "multipart/form-data";
  if (!multipart && mediaType !== "audio/mpeg") {
    return failure(415, "Use multipart/form-data or audio/mpeg.");
  }
  if (length > fileLimit + (multipart ? formOverhead : 0)) return tooLarge;
  const count: Effect.Effect<
    UploadResult,
    FileTooLargeError | MissingFileError | FormError | ReadError
  > = multipart ? countForm(stream, type, fileLimit) : countFile(stream, fileLimit);
  return yield* count.pipe(
    Effect.catchTags({
      FileTooLargeError: () => Effect.succeed(tooLarge),
      MissingFileError: () => Effect.succeed(missingFile),
      FormError: () => Effect.succeed(badForm),
    }),
    Effect.onInterrupt(() => Effect.sync(() => stream.destroy())),
  );
});
