# FURU Animation Studio v1.0.1 — Shot planning and speech timing for manga animation

## Abstract

A project holds one to 24 pages and up to 24 shots. Each shot connects visual references to a speaker, a performance, movement and sound. An editor can change one performance without repeating page analysis. Node.js runs on Windows and the local rendering environment runs in WSL 2. External APIs handle selected stages, including page analysis and speech synthesis.

## Data flow

|Stage|Inputs|Processing and output|
|---|---|---|
|Planning|Cover, pages and direction|OpenAI returns an editable sequence with reading order, dialogue, speakers and acting notes.|
|Artwork|Selected areas and character references|Use the original artwork or generate backgrounds with Gemini and character or composite images with OpenAI.|
|Speech and motion|Dialogue, voice, artwork and direction|Gemini TTS generates speech. MiniMax H3 in local ComfyUI generates motion.|
|Finishing|Audio, video, captions, score and effects|FFmpeg assembles the track. The movie and thumbnail can be saved separately.|

Pages → Shots → References and casting → Speech and motion → Mix and captions → Review → MP4 / PNG

## Windows startup and updates

`Start.cmd` checks the local HTTP response and opens the running Studio if it serves the same editor. It checks the shape of the Studio session cookie and the editor page. If only the version label differs, the launcher retains the running session and reports both versions. If another service occupies the port, the launcher reports the port and stops. Use `Update.cmd` for dependency maintenance and extract the release ZIP into a separate folder to upgrade the app.

## Synchronization

The same line can take different amounts of time to deliver. Speech timing and pauses inform the shot duration to preserve line endings. Audio drives mouth movement without a phoneme-level alignment guarantee. Install [ACE Music v1 Flash](https://acemusic.ai) separately under the [model license](LICENSE-ACE-Music.txt). Ambience and individual sound effects are separate layers.

## Review boundaries

The local vision model compares frames against references. Persistent differences in identity, hair color, glasses, clothing, props or background can trigger a local repair attempt for the first affected shot. Unavailable or uncertain checks remain unresolved. Voice checks compare casting and generated audio data. They do not perform biometric identification or read captions in every frame. The editor retains the original and decides which version to keep.

## Example and reproduction

The short film made from a cover and five pages runs for 67.5 seconds. This is a single output duration, not a processing benchmark or an accuracy estimate. The short retains its ACE-Step score. The tutorial uses ACE Music v1 Flash. See [setup and hardware requirements](README.md). Render one shot and inspect the end of each line, mouth movement, captions and saved files before rendering the entire sequence.
