# Send the MP3 as the request body

A client can send MP3 bytes without a form or a file name.

## Sub-features

The driver checks two files.

- `one-frame` contains bytes that resemble a second frame header.
- `tagged` contains a Xing index and two ID3 tags.

## How to get to it (user POV)

Send the file to `POST /file-upload` with `Content-Type: audio/mpeg`.

## Driving it with the HTTP driver

1. Check the [prerequisites](README.md#baseline).
2. Run `npm run verify:api -- raw`.
3. Check that the 96-byte file gives HTTP 200 and `{"frameCount":1}`.
4. Check that the 604-byte file gives HTTP 200 and `{"frameCount":2}`.

## Gotchas

The index declares 123 frames. Only two complete audio frames follow the index.
