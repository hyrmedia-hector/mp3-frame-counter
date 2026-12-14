# Check the file size limit

Clients can send a file of up to 100 MiB by either upload method.

## Sub-features

- `raw-limit` and `form-limit` accept a file of exactly 104,857,600 bytes.
- `raw-over` and `form-over` reject one additional byte.

## How to get to it (user POV)

Send `POST /file-upload` with the MP3 as the request body or as the `file` part of a form.

## Driving it with the HTTP driver

**Preconditions** Use the [baseline](README.md#baseline). Run `npm run verify:api -- limits`.

- **At the limit** Send the file with a large ID3v2 tag and two audio frames by each method. Expect HTTP 200 and `{"frameCount":2}`.
- **Over the limit** Add one byte to the file. Repeat both requests. Expect HTTP 413 and `{"error":"The file exceeds the upload size limit."}`.

## Gotchas

The report gives the size of the full request body. Form headers and boundaries increase that size. The application applies the limit to the file alone. An upstream proxy can have a separate request limit.
