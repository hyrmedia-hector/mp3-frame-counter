# Check the file size limit

The service accepts files up to 100 MiB in either upload format.

## Sub-features

The driver checks the limit and the next byte.

- `raw-limit` and `form-limit` send exactly 104,857,600 file bytes.
- `raw-over` and `form-over` add one byte to the file.

## How to get to it (user POV)

Send the MP3 to `POST /file-upload` as the request body or in the `file` form field.

## Driving it with the HTTP driver

1. Check the [prerequisites](README.md#baseline).
2. Run `npm run verify:api -- limits`.
3. At 100 MiB, expect HTTP 200 for both files. Check for `{"frameCount":2}` on the raw upload and `{"frameCount":1092266}` on the form upload.
4. For the larger file, expect HTTP 413 and `{"error":"The file exceeds the upload size limit."}` in both formats.

## Gotchas

The raw file has a large ID3v2 tag and two audio frames. The form file has a 64-byte tag and 1,092,266 frames of 96 bytes each. The report gives the size of the full request body. Form headers and boundaries increase that size without changing the file size. A proxy can have a separate request limit.
