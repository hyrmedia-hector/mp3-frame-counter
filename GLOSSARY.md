# MP3 file analysis

An MP3 file can contain both MPEG frames and ID3 frames. This glossary describes the difference.

## Language

**MPEG frame**

A unit of the MPEG-1 Audio Layer III stream. Each unit starts with a **frame header**.

**Audio frame**

An **MPEG frame** that contains encoded audio. The audio can be silent.

**Index frame**

An **MPEG frame** at the start of the stream that contains seek information instead of audio. It can contain a Xing or Info header.

**Frame count**

The number of complete **audio frames** in the file. The count excludes the **index frame** and all **ID3 frames**.

**Frame header**

The first four bytes of an **MPEG frame**. The header specifies the MPEG version, layer, bit rate index, sample rate index, and padding bit.

**ID3 tag**

A block of metadata about an MP3 file. The tag can contain the title, artist name, or cover art.

**ID3 frame**

A unit of metadata in version 2 of an **ID3 tag**. For example, the title and the artist name occupy separate ID3 frames.
