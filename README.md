# MP3 frame counter

`POST /file-upload` returns the number of complete MPEG-1 Layer III audio frames in an MP3. The TypeScript service reads the file as a stream and does not save it.

## Try the live API

Open a terminal in the directory that contains your MP3. If you use a different file, replace `sample (2).mp3` in the command.

```sh
curl -i -F 'file=@sample (2).mp3' https://fh.hyrivera.com/file-upload
```

For the assessment file, the API returns HTTP 200 and `{"frameCount":6089}`.

The repository does not include the recording. You can [generate a test file and check the count with FFprobe](docs/test-upload.md).

## Run the service locally

Use Git, pnpm, and Node.js 24 or later. GitHub Actions uses the [version in `.node-version`](.node-version).

```sh
git clone https://github.com/hyrmedia-hector/mp3-frame-counter.git
cd mp3-frame-counter
pnpm install --frozen-lockfile
pnpm start
```

Wait for `Listening on http://127.0.0.1:3000`. In a second terminal, send the file from the directory that contains it.

```sh
curl -i -F 'file=@sample (2).mp3' http://127.0.0.1:3000/file-upload
```

## Verify a change

Run both commands in the repository directory. The checks generate their own test data.

```sh
pnpm run check
pnpm run verify
```

[GitHub Actions](https://github.com/hyrmedia-hector/mp3-frame-counter/actions/workflows/check.yml) runs verification twice. The job fails unless the JSON reports match byte for byte.

## Documentation

| Topic       | Guide                                                                        |
| ----------- | ---------------------------------------------------------------------------- |
| HTTP API    | [Upload formats, file limits, and errors](docs/api.md)                       |
| Test file   | [Compare both upload formats with FFprobe](docs/test-upload.md)              |
| Code review | [Verify an agent's changes and replay failures](docs/verification.md)        |
| Performance | [Worker CPU time, upload latency, and parser speed](docs/performance.md)     |
| Parser      | [Why the sample has 6,089 audio frames](docs/adr/0001-count-audio-frames.md) |
| Terminology | [MP3 glossary](GLOSSARY.md)                                                  |
| Cloudflare  | [Run or deploy the Worker](docs/worker.md)                                   |
