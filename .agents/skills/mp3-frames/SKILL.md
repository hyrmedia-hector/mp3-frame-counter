---
name: mp3-frames
description: Check the MP3 frame counter after changes to MPEG headers, tags, index frames, chunk handling, or end-of-stream checks. Replay a failing prefix and split.
---

# Check MP3 frame boundaries

A complete prefix must give the same audio frame count at every two-chunk split. All other prefixes must raise `InvalidMp3Error`.
A wrong result can make a client accept an incomplete upload or report an incorrect count.

## Run the check

From the repository root, use Node.js 24.24.0 and run `npm ci` once. Then run this command.

```sh
npm run verify:frames
```

[The checker](../../../verification/frames.ts) sends two byte slices to the actual TypeScript `countFrames` function. Node can execute the full finite set directly. This avoids a second implementation of the parser.

For each [fixed byte stream](../../../verification/fixtures.ts) of length N, take every prefix of length 0 through N. Split each prefix at every byte position from 0 through its length. Include empty chunks. The table gives **all** valid prefix lengths in bytes. The number in parentheses is the expected count.

| Stream   |   N | Valid lengths and counts  | Reason                                                                                     |
| -------- | --: | ------------------------- | ------------------------------------------------------------------------------------------ |
| `bare`   | 241 | 96 (1), 241 (2)           | The first frame contains a false header. The second frame includes one padding byte.       |
| `tagged` | 604 | 331 (1), 476 (2), 604 (2) | Skip 139 ID3v2 bytes and a 96-byte Xing frame. Count the two frames. Skip 128 ID3v1 bytes. |
| `mono`   | 288 | 192 (1), 288 (2)          | Skip the first 96-byte Info frame. Count each 96-byte mono frame after it.                 |

At 48 kHz, 32 kbit/s gives 96 bytes. At 48 kbit/s, padding increases 144 bytes to 145. Derive the table from the bytes and the [counting decision](../../../docs/adr/0001-count-audio-frames.md). Never take an expected count from the parser or the index.

Expect 254,623 cases, with 2,235 counts and 252,388 rejections. Require four detected faults. The checker changes separate temporary copies of the parser and deletes them on exit. Each fault must give its specified wrong result. A missing edit or a different failure also fails the check.

This bound covers three byte streams with one split. It excludes other byte values, arbitrary chunk sequences, audio decoding, and HTTP. Use [verify](../verify/SKILL.md) for uploads.

## Review a failure

1. Open the printed `artifacts/verification/frames-*/report.json`. Find the first counterexample. The checker orders cases by stream, prefix length, then split.
2. Replay the printed command. For example, run `npm run verify:frames -- bare 95 20`. This sends 20 bytes, then 75 bytes, then ends the upload. The first frame needs 96 bytes. If the final check ignores `skip`, the parser returns 1 with one byte missing.
3. Compare the fixture bytes with the table. If the bytes or expected boundaries are wrong, document the error and correct the fixture or the table. If the bytes and table agree, report the product defect with the command, input hashes, expected result, and actual result. Keep the failing case. Do not change the product during verification.
4. If a fault edit no longer matches, inspect the changed source. Move the edit to the equivalent operation. Show that the broken copy still gives the specified failure. Run the complete check again.

## Coverage and source changes

Last reviewed [src/mp3.ts](../../../src/mp3.ts) at `611daf590b7301b7af71db522730add9c99587d4`.

| Code             | Checks                                                                             |
| ---------------- | ---------------------------------------------------------------------------------- |
| `readHeader`     | Frame length, padding and mono or stereo marker position                           |
| `id3PayloadSize` | The two size bytes for the 129-byte tag payload                                    |
| `countFrames`    | Partial headers, payload skips, first index, final tag, incomplete input and count |

```sh
git diff 611daf590b7301b7af71db522730add9c99587d4 -- src/mp3.ts
```

In a shallow clone, compare `git hash-object src/mp3.ts` with `ef9a2aeedfb387a1e277f224f7e08f5e84fdfe55`. Review any difference. For an intended change, confirm the contract first. Update the streams, table, bounds and fault checks together. Check a broken copy and the restored code. Advance the review commit and file hash only after you confirm the checks describe that committed source.
