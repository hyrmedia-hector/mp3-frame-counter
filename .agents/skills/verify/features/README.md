# MP3 API feature map

Use this index to select a check. Keep it in sync with the HTTP routes and the requests in the [driver](../../../../verification/api.ts).

## Baseline

Follow [Launch](../SKILL.md#launch) in the verification skill. Use a Git checkout, Node.js 24.24.0 and the locked dependencies. Each command starts its own Node server and local Worker. The driver supplies all upload bytes and checks discovery before each group.

## Features

| User action                            | Command                           | Requests per runtime, including discovery |
| -------------------------------------- | --------------------------------- | ----------------------------------------: |
| [Find the upload route](discovery.md)  | `npm run verify:api -- doctor`    |                                         1 |
| [Send the MP3 as the body](raw.md)     | `npm run verify:api -- raw`       |                                         3 |
| [Send a file in a form](multipart.md)  | `npm run verify:api -- multipart` |                                         4 |
| [Correct an invalid upload](errors.md) | `npm run verify:api -- errors`    |                                         5 |
| [Check the file size limit](limits.md) | `npm run verify:api -- limits`    |                                         5 |

## Proof

Run `npm run verify:api` to send all 14 requests once per runtime. For each ID, compare the recorded request and response with the feature file. All responses must have a JSON content type. Confirm that the Node directory stays empty. Keep the report after cleanup.

If a prerequisite or request fails, give the command, runtime, action ID and reason. Identify any remaining paths as unverified. Do not count one format or runtime as evidence for the other. Add each new user path to the driver and its feature file together.
