---
name: verify
description: Check the MP3 HTTP API on Node.js and the local Cloudflare Worker. Use after changes to uploads, responses, file limits, startup, or deployment code.
---

# Verify the MP3 HTTP API

## Launch

Use a Git checkout and Node.js 24.24.0. Run these commands in the repository directory. You need no account, sample recording, database, or running server.

```sh
pnpm install --frozen-lockfile
pnpm run verify:api
```

The [HTTP driver](../../../verification/api.ts) starts `src/server.ts` with `PORT=0`. It uses one empty directory for the working directory and temporary files. The startup message gives the local address and assigned port.

The driver then starts `src/worker.ts` through Wrangler on a separate local port. Each instance must return the expected upload instructions before the driver sends files. The driver accepts only local addresses and rejects redirects.

## Doctor

If startup or routing fails, run `pnpm run verify:api doctor`. The driver starts fresh instances and sends only `GET /`. Never substitute an existing server on port 3000.

On both instances, require HTTP 200, a JSON content type, and the exact [upload instructions](../../../docs/api.md#upload-instructions). Compare the report revision with `git rev-parse HEAD`. Check `modifiedInputs` and the input hashes.

## Drive

1. Find the affected route and command in the [HTTP checks](features/README.md).
2. Run the command for that group. Use real HTTP requests. Do not substitute mocks, handler calls, or direct state changes.
3. Run `pnpm run verify:api` for all 14 requests on each runtime.
4. If the count is wrong, run the [frame checker](../mp3-frames/SKILL.md).

## Evidence

Keep the command, exit status, and printed path to `artifacts/verification/api-*/report.json`. Require exit code 0 and a `result` of `pass`.

Check the following evidence for each run.

- Match each request ID on both runtimes. Compare the status, JSON content type, and full response body with the expected result.
- For uploads, compare the request type, byte count, and SHA-256 hash with the test data.
- Check that the Node.js directory contains no files after the requests.

The directory check covers only that directory. The local Worker has no storage bindings. The driver does not check the public domain, Cloudflare network limits, DNS, or TLS.

## Cleanup

The driver waits for its Node.js process to close and removes the temporary directory. It calls `worker.stop()` on its own Worker. These steps also run after a failed request.

Never stop a process by name. After the driver exits, open the report to confirm that the evidence remains. Keep failed reports.

## Helpers

Use these commands in the repository directory.

| Command                  | Purpose                                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm run verify:api`    | Run all HTTP checks. Add one of `doctor`, `raw`, `multipart`, `errors`, or `limits` to select a group.                               |
| `pnpm run verify:frames` | Run the [frame checker](../../../verification/frames.ts).                                                                            |
| `pnpm run verify`        | Run both checks with the same [test data](../../../verification/fixtures.ts) and [report writer](../../../verification/evidence.ts). |
