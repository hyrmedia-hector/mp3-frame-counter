# MP3 frame counter

`POST /file-upload` counts complete MPEG-1 Layer III audio frames in one MP3 file. The TypeScript service reads the upload as a stream. It does not save the file.

## Try the live API

The [public API](https://fh.hyrivera.com/) runs on Cloudflare Workers. Send one MP3 file to `https://fh.hyrivera.com/file-upload`.

```sh
curl -i -F 'file=@sample (2).mp3' https://fh.hyrivera.com/file-upload
```

The reference file returns HTTP 200 with `{"frameCount":6089}`. You can also send the file as the request body with the `audio/mpeg` content type.

## Run the service locally

Install Node.js 24 or later and npm. Then run these commands.

```sh
git clone https://github.com/hyrmedia-hector/mp3-frame-counter.git
cd mp3-frame-counter
npm ci
npm start
```

The service listens on `http://127.0.0.1:3000`. To change the port, set `PORT` before you start the service.

## Upload an MP3 file

Open a second terminal in the directory that contains your MP3 file. Set `file` to the name of the file. Use the form field `file` for a multipart upload.

```sh
file="sample (2).mp3"
curl -i -F "file=@$file" http://127.0.0.1:3000/file-upload
```

To send the file directly, use `audio/mpeg` as the request type.

```sh
curl -i -H 'Content-Type: audio/mpeg' --data-binary "@$file" http://127.0.0.1:3000/file-upload
```

Both requests return HTTP 200 and a JSON object. The reference file gives this result.

```json
{ "frameCount": 6089 }
```

The repository does not include the reference recording. If you have FFmpeg, you can generate a one-second tone. The expected count is 40.

```sh
file=generated.mp3
ffmpeg -v error -f lavfi -i 'sine=frequency=440:duration=1:sample_rate=44100' -c:a libmp3lame -q:a 4 "$file"
curl -F "file=@$file" http://127.0.0.1:3000/file-upload
```

Use FFprobe to check the count independently.

```sh
ffprobe -v error -select_streams a:0 -count_frames -show_entries stream=nb_read_frames -of csv=p=0 "$file"
```

## Handle errors

The service returns a JSON error instead of a partial count. For example, if the last frame is incomplete, the service returns HTTP 422 with this body.

```json
{ "error": "Truncated MP3 data." }
```

| HTTP status | Cause                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| 400         | The multipart request is invalid or does not contain exactly one file in the `file` field.            |
| 413         | The file is larger than 100 MiB.                                                                      |
| 415         | The request type is neither `multipart/form-data` nor `audio/mpeg`.                                   |
| 422         | The file has no audio frames, uses an unsupported format, or contains an invalid or incomplete frame. |

## How the count works

If the file starts with an [ID3v2 tag](https://id3.org/id3v2.4.0-structure), the parser skips the tag. It reads each four-byte frame header and calculates the [frame length](https://github.com/FFmpeg/FFmpeg/blob/master/libavcodec/mpegaudiodecheader.c) in bytes.

```text
frame length = floor(144 × bit rate in bits per second / sample rate in Hz) + padding bit
```

The bit rate and padding can change between frames. The parser uses the length to find the next header. This prevents a byte sequence inside the audio data from adding a false frame.

The count excludes a leading Xing or Info index frame and a final ID3v1 tag. The parser does not use the total in the index. See [why the reference count is 6,089](docs/adr/0001-count-audio-frames.md) and the [glossary](GLOSSARY.md).

The parser checks frame boundaries. It does not decode the audio or verify the checksum. It supports standard MPEG-1 Layer III bit rates and sample rates of 32, 44.1, and 48 kHz. It rejects free-format streams because their headers do not specify a bit rate.

## Run the checks

```sh
npm run check
```

This command generates the Worker types, checks TypeScript, verifies formatting, runs both linters, and runs the tests. GitHub Actions runs the same command.

- Use `npm run format` to format files with Oxfmt.
- Use `npm run format:check` to check formatting without changing files.
- Use `npm run lint` to run type-aware Oxlint and Biome. Biome also checks import order.
- Use `npm test` to run the Node.js tests. They start a local Worker and create their own data. They require no Cloudflare account, audio tools, or external files.

## Run the Worker

Use `npm run dev:worker` to run the same Fastify application in the local Workers runtime. Use the URL that Wrangler prints.

The Worker initializes Fastify before it receives requests. It disables the Fastify plugin timer during startup because the Workers runtime restricts timers at that point.

To deploy your own copy, change the custom domain in [wrangler.jsonc](wrangler.jsonc) to a hostname in your Cloudflare account. Sign in with `npx wrangler login`. Then run `npm run deploy`.
