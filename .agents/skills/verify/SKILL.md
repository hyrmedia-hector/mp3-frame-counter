---
name: verify
description: Drive the MP3 frame counter over HTTP on Node and the local Cloudflare Worker. Use after changes to uploads, response bodies, file limits, startup, or deployment code.
---

# Verify the MP3 HTTP API

## Launch

From the repository root, use Git and Node.js 24.24.0. Install the locked dependencies once. Run the complete HTTP check.

```sh
npm ci
npm run verify:api
```

The driver starts `src/server.ts`, the entry point for `npm start`. It sets `PORT=0` and uses a new empty directory for the working and temporary directories. It reads the address from `Listening on http://127.0.0.1` and the assigned port. It then runs `src/worker.ts` with Wrangler in local mode on a second assigned port. Each instance must pass the discovery check before uploads start.

No account, sample recording, database or running server is necessary. The driver generates the data and stops both instances. It accepts only local addresses and rejects redirects. It does not deploy or test the public domain.

## Doctor

Run `npm run verify:api -- doctor` first if startup or routing fails. It starts fresh instances and sends only `GET /`. Require HTTP 200, a JSON content type and this exact object on both instances.

```json
{
  "endpoint": "POST /file-upload",
  "accepts": ["audio/mpeg", "multipart/form-data"],
  "fileField": "file"
}
```

Compare the report revision with `git rev-parse HEAD`. Check `modifiedInputs` and the input hashes. Never substitute a running service on port 3000.

## Drive

Read the [feature map](features/README.md). Use the command for the affected feature. Then run `npm run verify:api` for all 14 requests on each runtime. Use the [frame check](../mp3-frames/SKILL.md) when an upload gives an incorrect count.

## Evidence

Keep the command, exit status and printed path to `artifacts/verification/api-*/report.json`. Require exit code 0 and `result` equal to `pass`. Match each action ID on both runtimes. Check the request type, size and SHA-256 hash against the fixture. Compare the response status, JSON content type and full body with the expected result.

Use real HTTP requests. Do not replace them with mocks, handler calls or direct state changes. Check that the Node directory has no files after the requests. This observation covers only that directory. The local Worker has no storage bindings. The check does not audit other file systems, Cloudflare edge limits, DNS or TLS.

## Cleanup

The driver waits for its own Node child to close, removes its temporary directory and calls `worker.stop()` on its own Worker. It does this on errors too. Never stop a process by name. After the command exits, open the report to confirm that the evidence remains. Keep failed reports.

## Helpers

- [HTTP driver](../../../verification/api.ts) runs with `npm run verify:api`. Select `doctor`, `raw`, `multipart`, `errors` or `limits` after `--`.
- [Frame checker](../../../verification/frames.ts) runs with `npm run verify:frames`.
- Run `npm run verify` for both checks. The scripts share [synthetic data](../../../verification/fixtures.ts) and a [report writer](../../../verification/evidence.ts).
