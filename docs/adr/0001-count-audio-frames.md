# Why the sample has 6,089 audio frames

The assessment file `sample (2).mp3` contains 6,090 MPEG frames. The first frame holds a Xing index. The other 6,089 frames contain audio. MediaInfo and [FFprobe](../test-upload.md#count-the-frames-with-ffprobe) report the audio frame count.

The API excludes a leading Xing or Info [index frame](../../GLOSSARY.md). The stored count can be wrong. For example, the [tagged test file](../../verification/fixtures.ts) declares 123 frames in its index but contains two audio frames.

## How the parser finds the next frame

The [parser](../../src/mp3.ts) skips a leading [ID3v2 tag](https://id3.org/id3v2.4.0-structure). It reads each four-byte MPEG header and calculates the [frame length](https://github.com/FFmpeg/FFmpeg/blob/master/libavcodec/mpegaudiodecheader.c) in bytes.

```text
frame length = floor(144 × bit rate in bits per second / sample rate in Hz) + padding bit
```

The bit rate and padding can change with each frame. At 48 kHz, a frame at 32 kilobits per second occupies 96 bytes without padding. The next header starts 96 bytes after the current header. A byte sequence that resembles a header inside that frame cannot increase the count.

## What happens when the upload ends

After the first frame, the parser reads complete headers in place. A network chunk can end in the middle of a header or a frame. The parser keeps the partial header or the number of bytes left in the frame. It can continue when the next chunk arrives.

The parser skips a final ID3v1 tag. If the file ends inside a frame or tag, the API returns [HTTP 422](../api.md#errors). A count of the preceding frames would hide the incomplete upload.

The parser checks frame boundaries. It does not decode the audio or verify checksums. The [parser checks](../../.agents/skills/mp3-frames/SKILL.md) cover every two-chunk split of three fixed streams.
