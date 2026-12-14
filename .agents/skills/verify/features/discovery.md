# Find the upload route

A client can read the upload method, path, content types and file field.

## Sub-features

- `discovery` lists the upload instructions.

## How to get to it (user POV)

Send `GET /` without a request body.

## Driving it with the HTTP driver

**Preconditions** Use the [baseline](README.md#baseline). No file is necessary.

Run `npm run verify:api -- doctor`. Require HTTP 200 on both runtimes. Check that the body lists `POST /file-upload`, the types `audio/mpeg` and `multipart/form-data`, and the field `file`.

## Gotchas

A listening port alone does not show that the correct application is ready. Discovery does not test an upload.
