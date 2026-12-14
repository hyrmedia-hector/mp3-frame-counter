# HTTP API reference

The public API runs at [https://fh.hyrivera.com](https://fh.hyrivera.com/). The [local service](../README.md#run-the-service-locally) uses `http://127.0.0.1:3000` by default. The `PORT` environment variable sets the local port.

Both routes return `application/json`.

## POST /file-upload

The request contains one MPEG-1 Layer III file. The service accepts either request format.

| Content type          | Request body                                                             |
| --------------------- | ------------------------------------------------------------------------ |
| `multipart/form-data` | One file part named `file`. The content type includes the form boundary. |
| `audio/mpeg`          | The MP3 bytes. The file name is optional.                                |

The file limit is 100 MiB, or 104,857,600 bytes. Form headers and boundaries do not count toward the file size. The entire multipart body must fit within 100 MiB plus 64 KiB. A proxy can apply a separate limit to the entire request.

The parser supports sample rates of 32, 44.1, and 48 kHz. The bit rate can change between frames. Free-format streams lack the bit rate that the parser needs to calculate the frame length.

### Success

An HTTP 200 response contains the integer `frameCount`. It counts [complete audio frames](adr/0001-count-audio-frames.md). The [one-second test file](test-upload.md) gives this response.

```json
{ "frameCount": 40 }
```

### Errors

The service checks the file size even after it detects an invalid frame. If the file exceeds the limit, HTTP 413 takes priority over HTTP 422.

An error response contains an `error` string. An incomplete final frame gives HTTP 422, even if the file starts with complete frames.

```json
{ "error": "Truncated MP3 data." }
```

| HTTP status | Cause                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------- |
| 400         | The form is incomplete, has extra parts, or lacks a file in the `file` field.                     |
| 413         | The file or the multipart body exceeds its size limit.                                            |
| 415         | The request has no `Content-Type` header or specifies an unsupported type.                        |
| 422         | The file has no audio frames, uses an unsupported format, or contains invalid or incomplete data. |
| 500         | The service encountered an unexpected error during the upload.                                    |

## Upload instructions

`GET /` takes no request body. HTTP 200 returns the upload method, path, content types, and form field name.

```json
{
  "endpoint": "POST /file-upload",
  "accepts": ["audio/mpeg", "multipart/form-data"],
  "fileField": "file"
}
```
