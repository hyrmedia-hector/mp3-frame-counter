# Find the upload route

A client can request the upload instructions before it sends a file.

## Sub-features

The `discovery` request checks the method, path, content types, and form field name.

## How to get to it (user POV)

Send `GET /` without a request body.

## Driving it with the HTTP driver

1. Check the [prerequisites](README.md#baseline).
2. Run `npm run verify:api -- doctor`.
3. On each runtime, compare the HTTP 200 response with the [upload instructions](../../../../docs/api.md#upload-instructions).

## Gotchas

A server can accept a connection without serving the correct route. This check confirms the instructions. It sends no file.
