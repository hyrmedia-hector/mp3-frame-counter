# MP3 upload performance

On 14 December 2026, the [change from `61ca7da` to `b8b41ec`](https://github.com/hyrmedia-hector/mp3-frame-counter/compare/61ca7da1a762d3fa74c278b220c0c8b4086359a2...b8b41ec9d1bac35b6d9af96421722373bbc1d1f7) reduced median Worker CPU time by **68%**. All 36 uploads to `https://fh.hyrivera.com/file-upload` returned HTTP 200 and `{"frameCount":6089}`. The [expected count](adr/0001-count-audio-frames.md) excludes the first frame, which contains a Xing index.

## Time to upload the sample

Each request sent the same 1,458,172-byte MP3 as a multipart form over HTTPS. Each pair of requests used one HTTP/2 connection. The first request opened the connection. The second reused it.

| Measurement                           | Before (12 uploads) | After (24 uploads) |
| ------------------------------------- | ------------------: | -----------------: |
| Median upload time, new connection    |            368.5 ms |           314.3 ms |
| Median upload time, reused connection |            257.0 ms |           187.4 ms |
| Median upload time, all requests      |            288.7 ms |           262.9 ms |
| Mean upload time, all requests        |              325 ms |             391 ms |
| Median Worker CPU time                |             44.2 ms |            13.9 ms |

One request after deployment took **3.44 seconds**. It raised the mean even though the median fell. The results include that request. The measurements do not identify the cause of the delay.

`curl` measured the time from the start of each request to the end of the response. This includes connection setup, data transfer, and the wait for the response.

Cloudflare reported median CPU time by Worker version in Atlanta (`ATL`). The medians were 44,235 and 13,940 microseconds. These figures do not show how much CPU time a specific upload used.

<details>
<summary>Check all 36 upload times in milliseconds</summary>

The test sent six pairs before deployment and two sets of six pairs after deployment. Combine both sets after deployment before you calculate the mean or median.

| Pair | Before, new | Before, reused | After 1, new | After 1, reused | After 2, new | After 2, reused |
| ---: | ----------: | -------------: | -----------: | --------------: | -----------: | --------------: |
|    1 |       436.6 |          250.2 |        306.4 |           148.1 |        259.2 |           143.0 |
|    2 |       300.4 |          389.1 |        266.5 |           172.5 |        297.5 |           159.2 |
|    3 |       277.0 |          171.3 |        313.8 |           215.7 |        373.1 |           225.2 |
|    4 |       517.2 |          263.8 |        314.7 |           181.5 |        326.0 |           203.5 |
|    5 |       483.0 |          353.6 |        270.1 |           154.9 |        349.1 |           193.3 |
|    6 |       275.0 |          181.2 |       3437.5 |           194.0 |        331.1 |           555.7 |

To measure one pair, run this command in the directory that contains the assessment file. It sends the file to the live API twice. Check the status and frame count for both responses. `curl` reports the time in seconds. The number of new connections must be `1` and then `0`.

```sh
url=https://fh.hyrivera.com/file-upload
form='file=@sample (2).mp3;filename=audio.mp3;type=audio/mpeg'
stats='\nHTTP %{http_code}, %{time_total} s, new connections %{num_connects}\n'
curl --http2 -sS -w "$stats" -F "$form" "$url" \
  --next --http2 -sS -w "$stats" -F "$form" "$url"
```

</details>

## What changed after the review

Neon, an AI agent, reviewed the upload handler and the parser. The live measurements show the combined effect of the changes to both.

The [Worker](../src/worker.ts) now uses the Fetch API directly. It combines small reads into blocks of up to 64 KiB. The Node.js server still uses Fastify. Both use the same [upload handler](../src/upload.ts).

| Measurement                               |     Before |     After |      Change |
| ----------------------------------------- | ---------: | --------: | ----------: |
| Worker bundle size after gzip compression | 283.18 KiB | 14.74 KiB | 95% smaller |
| Median time to parse 100 MiB locally      |   72.33 ms |   5.41 ms |  13× faster |

To check the bundle size, run `pnpm install --frozen-lockfile` and `pnpm run deploy --dry-run` at each commit. Compare the `gzip` values that Wrangler prints. A dry run does not deploy the Worker.

After it checks the first frame for an index, the [parser](../src/mp3.ts) reads complete headers in place. The local test timed only `countFrames` on Node.js 24.24.0. It used the median of five runs after one warm-up run.

The test file contained a 64-byte ID3v2 tag and 1,092,266 silent 96-byte frames. FFmpeg generated the audio at 48 kHz and 32 kbps in mono. The test sent 682 frames per chunk, except for the last chunk. [FFprobe](test-upload.md#count-the-frames-with-ffprobe) confirmed the frame count.

## How verification catches an incorrect result

A 100 MiB file can contain a large tag and only two audio frames. The parser can skip the tag after it reads the tag size. This case alone cannot show how fast the parser reads a million headers.

The [HTTP checks](../verification/api.ts) now send two [100 MiB files](../verification/fixtures.ts) to both Node.js and the local Worker. The raw upload must return 2 frames. The multipart upload must return 1,092,266 frames. One extra byte must cause HTTP 413 in both cases.

The upload handler also rejects oversized requests earlier. A [Node.js test](../test/app.test.ts) leaves the request open and waits for HTTP 413. This test fails if the server waits for the entire body.

[GitHub Actions passed at `b8b41ec`](https://github.com/hyrmedia-hector/mp3-frame-counter/actions/runs/49338186389) with 13 tests, 254,623 parser cases, and 28 HTTP checks. The [verification procedure](verification.md) compares the reports byte for byte. It excludes timing data and sends no requests to the live API.
