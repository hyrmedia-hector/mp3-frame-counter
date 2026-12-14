# Correct an invalid upload

A client can identify a type error or an incomplete file and then send a valid file.

## Sub-features

- `wrong-type` rejects an unsupported content type.
- `short-raw` and `short-form` reject the same incomplete frame in both formats.
- `recovery` accepts the next complete upload.

## How to get to it (user POV)

Send `POST /file-upload` with an incorrect type, an incomplete raw body or an incomplete file in a form. Then send a complete raw file.

## Driving it with the HTTP driver

**Preconditions** Use the [baseline](README.md#baseline). Run `npm run verify:api -- errors`.

- **Type** Send a valid file as `text/plain`. Expect HTTP 415 and a message with both supported types.
- **Truncation** Remove the last byte of the second frame. Send the remaining 240 bytes by each method. Expect HTTP 422 and `{"error":"Truncated MP3 data."}` for each.
- **Recovery** Send all 241 bytes to the same instance. Expect HTTP 200 and `{"frameCount":2}`.

## Gotchas

Keep the form boundary intact. An incomplete form and an incomplete MP3 are different errors. A partial count is a failure.
