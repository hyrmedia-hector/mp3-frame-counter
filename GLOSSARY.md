# MP3 glossary

The [frame count](docs/adr/0001-count-audio-frames.md) includes complete audio frames. An MP3 file can also contain an index frame and metadata.

| Term         | Meaning                                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Audio frame  | An MPEG frame that contains encoded audio, including silence.                                                                            |
| Frame count  | The number of complete audio frames in the file.                                                                                         |
| Frame header | The first four bytes of an MPEG frame. The header specifies the MPEG version, layer, bit rate index, sample rate index, and padding bit. |
| ID3 frame    | One item in an ID3v2 tag, such as the title or the artist name.                                                                          |
| ID3 tag      | A block of metadata about the file. A tag can contain text or cover art.                                                                 |
| Index frame  | The first MPEG frame when it contains a Xing or Info index. The index helps a player find a position in the audio.                       |
| MPEG frame   | A unit of the MPEG-1 Layer III stream. Each frame starts with a frame header.                                                            |
