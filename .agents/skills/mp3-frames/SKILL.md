---
name: mp3-frames
description: Check MP3 frame counts after changes to MPEG headers, tags, index frames, chunk boundaries, or end-of-stream checks. Replay a failed case.
---

# Check MP3 frame boundaries

For each prefix in the table, the frame count must be the same at every split. The parser must reject every other prefix with `InvalidMp3Error`. A partial count can make an incomplete upload appear successful.

## Run the check

Use Node.js 24.24.0. In the repository directory, run `pnpm install --frozen-lockfile` once. Then run the [frame checker](../../../verification/frames.ts).

```sh
pnpm run verify:frames
```

Check the report for 254,623 cases. Expect 2,235 counts and 252,388 rejections. Check that all four temporary copies of the parser produce the predicted failures.

The checker calls `countFrames` with two chunks. For each [test stream](../../../verification/fixtures.ts), it takes every prefix, including the empty prefix and the full stream. It splits each prefix at every byte boundary, including both ends.

## Expected counts

Use the byte lengths and the [frame count rule](../../../docs/adr/0001-count-audio-frames.md) to calculate the expected counts. Never use the parser output or the total in the index.

| Stream   | Total bytes | Prefix lengths for one frame | Prefix lengths for two frames |
| -------- | ----------: | ---------------------------: | ----------------------------: |
| `bare`   |         241 |                           96 |                           241 |
| `tagged` |         604 |                          331 |                      476, 604 |
| `mono`   |         288 |                          192 |                           288 |

Each stream checks a different boundary.

- `bare` starts with a 96-byte frame that contains a false header. At 48 kHz and 48 kilobits per second, the second frame needs 144 bytes plus one padding byte.
- `tagged` starts with a 139-byte ID3v2 tag and a 96-byte Xing frame. The two frames in `bare` follow the index. The last 128 bytes form an ID3v1 tag.
- `mono` starts with a 96-byte Info frame. Each of the two audio frames occupies 96 bytes.

The check covers these three streams and one split per prefix. It excludes other bytes, longer chunk sequences, and audio decoding. Use the [HTTP driver](../verify/SKILL.md) for uploads.

## Review a failure

1. Open the `artifacts/verification/frames-*/report.json` path that the checker prints. Find the first counterexample in stream, prefix length, and split order.
2. Run the replay command from the error message. For example, `pnpm run verify:frames bare 95 20` sends 20 bytes and then 75 bytes. The first frame needs 96 bytes. If the final check ignores `skip`, the parser returns `1` with one byte missing.
3. Compare the bytes with the table. If a test stream or an expected length is wrong, document and correct the test error.
4. If the bytes and the table agree, report the parser defect. Include the command, input hashes, expected result, and actual result. Keep the failing case. Leave the product code unchanged during verification.

If a fault no longer applies to the source, find the equivalent operation. Change the edit in the checker. Confirm that the broken copy gives the predicted result. Run the full check again.

## Coverage and source changes

The last review of [src/mp3.ts](../../../src/mp3.ts) used commit `c78e63bb8caf6a7062a71f3824b72cd42be92dcb`.

| Function         | Coverage                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| `frameSize`      | Frame length and padding for complete and split headers                                                            |
| `id3PayloadSize` | The two nonzero size bytes for the 129-byte tag payload                                                            |
| `countFrames`    | Direct header reads, partial headers, mono and stereo index positions, final tags, incomplete input, and the count |

Check for changes since that review.

```sh
git diff c78e63bb8caf6a7062a71f3824b72cd42be92dcb -- src/mp3.ts
```

In a shallow clone, compare `git hash-object src/mp3.ts` with `1b173cd887d655c3ce872484653183c8ffc244f0`. Review each difference.

For an intended change, confirm the new behavior first. Update the streams, table, case totals, and fault checks together. Check a broken copy and the restored code. Update the review commit and file hash only after you confirm that the checks describe the committed code.
