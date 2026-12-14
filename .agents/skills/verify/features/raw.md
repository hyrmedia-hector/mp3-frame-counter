# Send the MP3 as the body

A client can count frames without a form or a file name.

## Sub-features

- `one-frame` counts a single frame that contains bytes similar to a header.
- `tagged` excludes leading and trailing tags and a Xing index.

## How to get to it (user POV)

Send the file bytes to `POST /file-upload` with `Content-Type: audio/mpeg`.

## Driving it with the HTTP driver

**Preconditions** Use the [baseline](README.md#baseline). Run `npm run verify:api -- raw`.

- **Single frame** Send 96 bytes. Expect HTTP 200 and `{"frameCount":1}`.
- **Tagged file** Send 604 bytes. Expect HTTP 200 and `{"frameCount":2}`.

## Gotchas

The index reports 123 frames. The two complete audio frames determine the result.
