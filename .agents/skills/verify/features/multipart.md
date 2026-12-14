# Send a file in a form

A client can send one MP3 in the form field named `file`.

## Sub-features

- `mono` counts a mono file with an Info index.
- `wrong-field` rejects the field name `audio`.
- `duplicate` rejects a second file.

## How to get to it (user POV)

Send a `multipart/form-data` request to `POST /file-upload`. Select one file in the `file` field.

## Driving it with the HTTP driver

**Preconditions** Use the [baseline](README.md#baseline). Run `npm run verify:api -- multipart`.

- **One file** Send the mono file. Expect HTTP 200 and `{"frameCount":2}`.
- **Wrong field** Use `audio` as the field name. Expect HTTP 400 and a message that specifies the `file` field.
- **Two files** Send two `file` parts. Expect HTTP 400 and a message that requests one complete form with one file.

## Gotchas

A file name does not set the field name. The first file in the duplicate request is valid. Returning its count would hide the second file.
