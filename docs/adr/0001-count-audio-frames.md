# Count audio frames

The reference file contains 6,090 MPEG frames. The first frame contains a Xing index, so MediaInfo and FFprobe report 6,089 audio frames.

Exclude a leading Xing or Info index frame from the count. Read each frame header to find the next frame because the index can contain an incorrect total.
