# HTTP checks

Each command checks the [HTTP API](../../../../docs/api.md) on Node.js and on a local Cloudflare Worker.

## Baseline

Use a Git checkout, Node.js 24.24.0, and the [locked dependencies](../SKILL.md#launch). The [driver](../../../../verification/api.ts) starts both instances, generates the files, and checks `GET /` before uploads.

## Features

Each group includes one request to `GET /`. The full run sends that request once per runtime.

| User action                                | Command                           | Requests per runtime |
| ------------------------------------------ | --------------------------------- | -------------------: |
| [Find the upload route](discovery.md)      | `npm run verify:api -- doctor`    |                    1 |
| [Send the MP3 as the request body](raw.md) | `npm run verify:api -- raw`       |                    3 |
| [Send a file in a form](multipart.md)      | `npm run verify:api -- multipart` |                    4 |
| [Correct an invalid upload](errors.md)     | `npm run verify:api -- errors`    |                    5 |
| [Check the file size limit](limits.md)     | `npm run verify:api -- limits`    |                    5 |
| Run all checks                             | `npm run verify:api`              |                   14 |

## Proof

Follow the [evidence checks](../SKILL.md#evidence) for each request ID. Keep the report after cleanup.

If a check fails, give the command, runtime, request ID, and reason. List the requests that did not run. A result covers only the format and runtime that the driver checked.

For each new request, update the driver and the corresponding feature file together.
