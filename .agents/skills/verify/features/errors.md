# Correct an invalid upload

A client can correct a failed upload and send a complete file to the same instance.

## Sub-features

The driver checks each failure and the next valid upload.

- `wrong-type` sends a valid MP3 as `text/plain`.
- `short-raw` and `short-form` omit the last byte of the second frame.
- `recovery` sends the complete file.

## How to get to it (user POV)

Send an invalid request to `POST /file-upload`. Correct the content type or file, then repeat the request.

## Driving it with the HTTP driver

1. Check the [prerequisites](README.md#baseline).
2. Run `npm run verify:api -- errors`.
3. Compare the responses in request order.

| Request                             | HTTP status | Response body                                        |
| ----------------------------------- | ----------: | ---------------------------------------------------- |
| Unsupported content type            |         415 | `{"error":"Use multipart/form-data or audio/mpeg."}` |
| First 240 bytes as the request body |         422 | `{"error":"Truncated MP3 data."}`                    |
| First 240 bytes in a form           |         422 | `{"error":"Truncated MP3 data."}`                    |
| All 241 bytes as the request body   |         200 | `{"frameCount":2}`                                   |

## Gotchas

Keep the form boundary intact. An incomplete form gives HTTP 400. An incomplete MP3 in a complete form gives HTTP 422.
