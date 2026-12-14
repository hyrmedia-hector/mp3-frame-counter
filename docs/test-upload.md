# Test an upload with FFmpeg and FFprobe

Use a one-second tone to check both [upload formats](api.md#post-file-upload) against an independent frame count.

## Create the test file

1. [Start the local service](../README.md#run-the-service-locally) on port 3000.
2. Open a second terminal in a directory that has no `tone.mp3` file.
3. Use FFmpeg with the `libmp3lame` encoder to create the file.

```sh
ffmpeg -n -v error -f lavfi -i 'sine=frequency=440:duration=1:sample_rate=44100' \
	-c:a libmp3lame -q:a 4 tone.mp3
```

## Count the frames with FFprobe

Set `file` to the name of the MP3. For the generated tone, expect `40`.

```sh
file=tone.mp3
ffprobe -v error -select_streams a:0 -count_frames \
	-show_entries stream=nb_read_frames -of csv=p=0 "$file"
```

If you have the assessment file, use `file='sample (2).mp3'` on the first line. Expect [6,089 audio frames](adr/0001-count-audio-frames.md) for that file.

## Compare the two responses

In the same terminal, send the MP3 in the `file` form field. Let `curl` set the form boundary.

```sh
curl -i -F "file=@$file" http://127.0.0.1:3000/file-upload
```

Send the same bytes as the request body.

```sh
curl -i -H 'Content-Type: audio/mpeg' --data-binary "@$file" \
	http://127.0.0.1:3000/file-upload
```

Check that both responses have HTTP status 200. Compare each `frameCount` with the FFprobe result. For `tone.mp3`, expect `{"frameCount":40}`. If a request fails, look up the [HTTP status](api.md#errors).
