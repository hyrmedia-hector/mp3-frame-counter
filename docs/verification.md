# Verify a change

To reproduce a result, start with a clean checkout of the commit that the agent tested. Use the Node.js version in [`.node-version`](../.node-version). The checks need no recording, Cloudflare account, or AI service.

## Run the checks

1. Run `pnpm install --frozen-lockfile` to install the locked dependencies.
2. Run `pnpm run check` to generate the Worker types and check TypeScript, formatting, lint rules, and tests.
3. Run `pnpm run verify` to check the parser and the HTTP API.
4. Keep the two report paths that the command prints under `artifacts/verification/`. Follow the [instructions for agents](../AGENTS.md) when you report the results.

## Review the evidence

Compare the `revision` in each report with `git rev-parse HEAD`. Check that `result` is `pass` and `modifiedInputs` is `false`. If an input differs from the commit, identify the local change before you share the report.

| Report                                          | Expected result                                                                                                                    |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [Parser](../.agents/skills/mp3-frames/SKILL.md) | All 254,623 cases match the expected frame counts or errors. Each of four faults in temporary copies causes its predicted failure. |
| [HTTP API](../.agents/skills/verify/SKILL.md)   | All 14 requests pass on Node.js and again on the local Worker. The checks compare the status, content type, and JSON body.         |

For an independent run, open [GitHub Actions](https://github.com/hyrmedia-hector/mp3-frame-counter/actions/workflows/check.yml). Select the commit and download its verification reports. The [workflow](../.github/workflows/check.yml) runs both checks twice and compares each pair of reports byte for byte. Use the SHA-256 hashes in the reports to compare the inputs.

For a performance change, check the frame counts first. Record timings separately because they vary between runs. The [performance report](performance.md) shows how to compare two versions and keep all upload times in the results.

## Replay a failure

For a parser failure, run the command in the error message. The arguments specify the stream, the number of bytes to send, and the split position.

```sh
pnpm run verify:frames bare 95 20
```

In this example, the first frame needs 96 bytes. The checker sends 20 bytes, then 75 bytes. A passing check means the parser rejected the incomplete frame. The temporary copy that ignores the missing byte returns `1`.

For an HTTP failure, find the request ID in the [HTTP checks](../.agents/skills/verify/features/README.md). Run the command for that group. Compare the recorded request and response on each runtime.

## Select a development check

Use an individual command to isolate a failure. Run both full checks again after the fix.

| Command                  | Purpose                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| `pnpm run typecheck`     | Generate Worker types and check TypeScript.                                                            |
| `pnpm run format:check`  | Check formatting with Oxfmt.                                                                           |
| `pnpm run format`        | Apply Oxfmt changes to files.                                                                          |
| `pnpm run lint`          | Run type-aware Oxlint and Biome. Biome also checks import order.                                       |
| `pnpm test`              | Run the Node.js tests, including the local Worker test.                                                |
| `pnpm run verify:frames` | Check every prefix and two-chunk split of three fixed streams.                                         |
| `pnpm run verify:api`    | Send both upload formats to both local runtimes. Include files at 100 MiB and one byte over the limit. |

The parser check does not cover other byte streams or all possible chunk sequences. The HTTP check does not test the public Cloudflare network.
