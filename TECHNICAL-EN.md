# FURU Animation Studio v1.5.0 — Manga animation, music-led editing and trailers

## Rehearsing a camera move and remaking a video

Preview a Three.js stage before export. Move the eye and target for an orbit, adjust field of view for framing and roll for tilt. A standalone render requires a matching preview hash. A background-only rehearsal still requires a check of the performer, occlusion and perspective in the composite.

By default Studio creates a numbered, per-work folder in the Windows Downloads location. Keep MP4 selected for manga. Single-shot tests remain manual. The folder contains the movie, 17 editable video prompts (one generic and 16 model-specific) plus a separate paste guide, reference PNGs and a guide with frame times. Paste one service-specific draft or use `00-Common.txt` as the shared storyboard for other tools. Each text file is independent. Choose a clear reference frame and check the target service's input limits.

Rebuild the folder with `studio_prompt_kit` using the completed job id, `confirmed: true` and optional `kitBrief` of up to 480 characters. Keep secrets and links out. Retry saving after checking permissions, free space and the revision request. Drafts use saved shot information and timings. Saving does not analyze the video with AI, regenerate the film or send it elsewhere.

Use text and images only. Pick the matching model in the README. Paste one TXT body into the image-to-video prompt box. Use one clear opening image, or 2–5 ordered keyframes for Pikaframes. Set duration and aspect ratio, enable audio for sound-capable modes and check the last sentence for truncation. Split long scenes at natural pauses, keeping each line with its speaker and captions. Numbers stay stable across releases. The retired number 11 is skipped.

Common, Runway, Luma, Pika, Firefly and Hailuo focus on movement. Other presets can request speech and effects. Muse, Kling and H3 can also request on-screen captions. Seedance, HappyWan and H3 can use saved words for on-screen singing or timed lyrics. Dialogue takes priority over a concurrent vocal. Backing music stays low during speech and a silent scene gets no new music. Check audio, spelling and timing on playback. No separate audio, performance video, editing or automatic uploads are required. Imported audio is not transcribed. For Muse Video 2, describe the singer and musical character of a background song. Treat story-critical lyrics as a guide for singing, with no promise of exact wording. Keep lyric captions off in this mode. For a longer project, pick one scene per generation. Keep complete lines with their speakers.

## Abstract

A project holds one to 24 pages and up to 24 shots. Each shot connects visual references to a speaker, a performance, movement and sound. An editor can change one performance without repeating page analysis. Node.js runs on Windows and the local rendering environment runs in WSL 2. External APIs handle selected stages, including page analysis and speech synthesis.

## Production modes and time references

Manga animation times cuts from speech and pauses. OP / MV locks the timeline to an imported track, assigns whole frames at 24 fps, retimes each selected source range and draws lyrics at track timestamps. Opening, ending or both title cues run for up to 72 frames each, shortened to one third of a short track. They share the final lyric pass after concatenation, so a cut cannot restart the title or extend the music. Legacy projects retain their per-cut lettering. A difference of more than one frame requires the edit to be corrected before export. Trailer / Promo combines three to five motion shots with an opening hook, a spoken escalation and a work-specific payoff. It layers designed words and an optional transparent PNG logo over moving frames. OP / MV supports per-cut alpha WebM and creates a new master track from a musical brief and optional lyrics.

## Visual concepts and shot plans from still images

The Manga storyboard and the OP / MV or Short concept tools accept three optional free-text fields for character action, environmental movement and camera work. Their values shape the planning prompt. Each field allows up to 180 characters. The matching MCP inputs are available on Studio planning and MV direction tools. The bundled skill asks for character and environmental motion to respond to each other in the storyboard, and calls for auditioning voices against the character and scene.

OP / MV and Vertical Short accept one to four still reference images, such as manga art and character designs. The application sends the stills and written direction to OpenAI. It derives alternatives with different openings, turns, endings and uses of sound, then returns a selected concept, its rationale and an editable storyboard. Shots use whole frames at 24 fps, and their sum must match the intended duration. Manual editing and MCP use the same storyboard format.

## 2D characters and 3D stages

A timeline can store a 3D stage and camera trajectory. For a hybrid shot, match the background camera to the direction, elevation and field of view of the generated H3 character footage over time. Camera positions and distance can be edited by hand, and the editor chooses rendered cuts before export. The pipeline supports Blender and compatible FormFrame installations. It verifies source hashes and frame counts when processing the cut.

The application checks the subject matte frame by frame. If the subject disappears from the matte or the entire silhouette moves abruptly, it reports the frame and holds that cut. It considers surrounding motion to distinguish abrupt displacement from a fast, continuous movement. Review the finished cut in continuous playback to check foreground occlusion, orientation and parallax.

## Data flow

|Stage|Inputs|Processing and output|
|---|---|---|
|Planning|Cover, pages and direction|OpenAI returns an editable sequence with reading order, dialogue, speakers and acting notes.|
|Artwork|Selected areas and character references|Use the original artwork or generate backgrounds with Gemini and character or composite images with OpenAI.|
|Speech and motion|Dialogue, voice, artwork and direction|Gemini TTS generates speech. MiniMax H3 in local ComfyUI generates motion.|
|Finishing|Audio, video, captions, score and effects|FFmpeg assembles the track. The movie and thumbnail can be saved separately.|

Pages → Shots → References and casting → Speech and motion → Mix and captions → Review → MP4 / PNG

## Windows startup and updates

`Start.cmd` checks the local HTTP response and opens the running Studio if it serves the same editor. It checks the shape of the Studio session cookie and the editor page. If only the version label differs, the launcher retains the running session and reports both versions. If the default port holds an incompatible Studio editor, the launcher reopens this version from a nearby loopback port or starts it on a free port there. A port explicitly set through STUDIO_PORT remains fixed. If another service occupies the default port, the launcher reports the port and stops. Use `Update.cmd` for dependency maintenance and extract the release ZIP into a separate folder to upgrade the app.

## Synchronization

The same line can take different amounts of time to deliver. Speech timing and pauses inform the shot duration to preserve line endings. Audio drives mouth movement without a phoneme-level alignment guarantee. Install [ACE Music v1 Flash](https://acemusic.ai) separately under the [model license](LICENSE-ACE-Music.txt). Ambience and individual sound effects are separate layers.

For manga animation and trailers, the mixer multiplies the 64% default project music gain by each shot’s relative level before fades and the final limiter. Explicit project and shot levels, including zero, take precedence.

## Review boundaries

The local vision model compares frames against references. Persistent differences in identity, hair color, glasses, clothing, props or background can trigger a local repair attempt for the first affected shot. Unavailable or uncertain checks remain unresolved. Voice checks compare casting and generated audio data. They do not perform biometric identification or read captions in every frame. The editor retains the original and decides which version to keep.

## Example and reproduction

The short film made from a cover and five pages runs for 67.5 seconds. This is a single output duration, not a processing benchmark or an accuracy estimate. The short retains its ACE-Step score. The tutorial uses ACE Music v1 Flash. See [setup and hardware requirements](README.md). Render one shot and inspect the end of each line, mouth movement, captions and saved files before rendering the entire sequence.

## Vertical shorts and singing shots

The vertical editor suggests 6–30 second durations from selected clips and respects a specified length. It exports 720×1280 or 1080×1920 at 24 fps and lets users position each crop. Captions, work titles and transparent artwork are independent layers.

A singing shot stores the source song offset and frame count on a 48 kHz audio clock. A separate vocal guide can drive H3. Export preserves the shot speed, rejects a mismatch with the timeline before encoding, and merges the original soundtrack. A matching soundtrack does not establish phoneme accuracy. Users choose the sung intervals in the editor.

## Direct motion, camera and sound together

In OP/MV or vertical short mode, open H3 keyframes, shot settings and the local theatrical study. Choose an exchange of glances, a full-body chase, a move toward the lens or a quiet confrontation. Edit the camera, lighting, recurring detail and action in each shot. The local study produces text. Image analysis and rendering are separate steps.

For example, a performer peeks over an umbrella and flicks it across the lens. Drop the drums as the fabric crosses the frame. Bring the bass back when the eyes meet through the rain.

Load an instrumental or generate one with ACE Music. Before placing synced shots, add a separate voice recording with leading silence aligned to the track. Set music reduction to 0–24 dB and audition the updated mix. Both inputs must fit within 180 seconds and the voice must end within the music. Each adjustment starts from the original instrumental.

Select speech and enter the speaker, line and shot start. The isolated voice guides H3 unless a separate guide is selected. For dialogue, prepare a guide per speaker on the same clock. Check the mouth, final syllables and music recovery in the finished video.

### Reproducing a dialogue mix

Import each track with studio_mv_import. Call studio_mv_mix with song (instrumental ID), guide (voice ID), duckDb and confirmed. Use the returned id as the song for both editing and sync. Pass guide as singing.guide, speech as singing.delivery, the speaker as singer, the line as lyrics and the 24 fps start frame as start.

The mixer decodes 48 kHz stereo and measures voice RMS in 10 ms windows. It looks ahead about 40 ms, briefly holds the reduction and releases over about 180 ms. A common gain caps the combined peak at 0.95 before 16-bit PCM encoding. Silent inputs and voice overruns are rejected. This measures level, so music leaking into the guide can also lower the backing track.
