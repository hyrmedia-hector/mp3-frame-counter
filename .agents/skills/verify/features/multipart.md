# Send a file in a form

A client can upload one MP3 in the `file` field.

## Sub-features

The driver checks three forms.

- `mono` contains a mono file with an Info index.
- `wrong-field` uses the field name `audio`.
- `duplicate` contains two file parts.

## How to get to it (user POV)

Send a `multipart/form-data` request to `POST /file-upload`. Put one MP3 in the `file` field.

## Driving it with the HTTP driver

1. Check the [prerequisites](README.md#baseline).
2. Run `npm run verify:api -- multipart`.
3. Compare each response with the expected result.

| Form          | HTTP status | Response body                                               |
| ------------- | ----------: | ----------------------------------------------------------- |
| One mono file |         200 | `{"frameCount":2}`                                          |
| Wrong field   |         400 | `{"error":"Upload one file in the \"file\" field."}`        |
| Two files     |         400 | `{"error":"Send a complete multipart form with one file."}` |

## Gotchas

The file name and the field name are separate values. Both files in the last form are valid. The service must reject the form even if it can count the first file.
