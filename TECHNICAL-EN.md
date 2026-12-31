# FURU Animation Studio v2.0.0 — Manga animation, music-led editing and trailers

## Directing attention across cuts

The direction skill identifies the instant when a viewer learns something. Keeping the orientation of a tool consistent across a handoff lets attention shift to the recipient’s reaction. In MV and short shot plans, settings carry subject, environment and camera motion. Notes describe the visual beat, sound cue and transition for the editor. They do not perform the edit. Review the object on both sides of the cut and allow time to read the reaction.

## Scenario routing and music rendering

**Choosing a script model.** Choose Gemini 4 Carbon, Gemini 4 Neon or GPT-6.3 Astra in the scenario selector. A new session starts with Carbon when Gemini is registered. With OpenAI alone, it uses Astra. With one provider, planning, speech and AI redraws use that provider. Direct references, imported tracks and separate motion settings are preserved. Check the selected service before sending pages, dialogue or images. These calls can incur charges. A failed request does not trigger a switch.

**Music quality.** Prepare ComfyUI and its Python environment. Under Environment and API settings, review the [ACE Music terms](LICENSE-ACE-Music.txt) and select the high-quality installer. It verifies two model files (about 18.4 GB combined) and installs a separate ComfyUI 0.50.0 runtime and audio libraries. Allow additional disk space for these and temporary files. Keep the standard Flash CLI for a smaller additional download when it is already installed. Choose high quality in the BGM engine or the OP/MV and short song controls. ACE Music v1 Flash composes the song. YuE2 renders the same audio codes to a 48 kHz, 24-bit stereo WAV. The video export encodes its own audio. The production skill defaults to high quality for new local music. Existing selections and imported WAVs take priority.

**Example.** For a short ballad, choose vocals, enter your own lyrics and leave room for the intro and last chord. The requested length is a limit. Listen through the ending. If the last line is missing, increase the length. The end warning checks the last 120 ms for sustained energy and cannot verify lyrics. In MCP use `studio_environment` to check `yue2.ready`, then `musicEngine: "yue2"` for `studio_mv_score` or `studio_propose`. Choose `flash` for standard quality.

Gemini requests use POST /v1beta/interactions. OpenAI planning uses POST /v1/responses. For a single Gemini registration, title artwork uses Nano Banana 3. The two GPU stages run in separate processes. Only numeric audio codes cross the stage boundary, without pickle deserialization. In a test on one six-line manga sample, Carbon, Neon and Astra retained all six lines and the five speaker assignments. Their elapsed times were 33.49, 78.71 and 70.69 seconds. These observations do not establish a general speed ranking. A 49-second cap produced a 48.16-second vocal test with the final line and piano decay intact.

## Choosing a voice and image provider in 1.9.0

New projects start with local MiniMax H3. Choosing Auto explicitly allows a registered Muse account to be used. The manga and trailer editor offers Standard (Gemini voices and the existing shot art), OpenAI first (Realtime voices and GPT Image redraws) and Custom (voice per speaker and art by project or shot). All modes preserve direct panel references. Automatic storyboards use the selected scenario model. You can edit manually or review a proposal from Codex over MCP.

Preview one line before rendering. A voice choice applies to every cut with the same speaker name. Check pronunciation and acting after a change. Review the providers and charges before submitting. When a quota, network or GPU error occurs, check any accepted job before choosing another provider. Studio never changes a cast member's voice in response to an error.

ACE and the built-in sound effects remain available. To replace either track, create audio separately with the Sound plugin and import mono or stereo PCM WAV. Each enabled track plays once from the beginning and ends with the video. The editor stores asset IDs locally. Import the files again when moving a project. For MV and vertical shorts, load a master track and use the paid Realtime dialogue action for speech.

Gemini 3.8 Flash TTS and gpt-realtime-2.1-mini have separate cache keys. The Realtime path sends one response request per WebSocket and stores 24 kHz PCM in WAV. The model, voice, line and direction determine reuse. A project never persists approval to spend.

## v1.7.1 · Staging and timing in automatic storyboards

Automatic manga planning and the corresponding studio_plan request direct the model to describe entry, landing, impact direction and framing in action. The style field directs the voice, including spoken titles, and speechMode controls visible speech. Review tail and the following lead together. Silent actions use seconds. Recheck the percent of each sound event against the retimed motion. These directions guide the proposed storyboard. They do not detect every contact or automatically repair rendered frames. Explicit staging and timing take priority.

## v1.7.0 — Motion generation and draft approval

### From a still to an approved shot

The editor selects MiniMax H3 or [Meta Muse Video 2](https://dev.meta.ai/docs/muse-video) for motion. Automatic selection uses the registered Muse connection when available and H3 otherwise. A failed Muse request leaves the error visible. Review mode retains the still and direction. Approval refers to a specific viewed draft and creates a separate job. The H3 draft stays local.

The Muse request includes the image, instructions and an optional audio guide. Studio uses the returned ID to query status and retrieve the clip. A billable request covers 4–30 whole seconds. The editor conforms each shot to its 24 fps timeline before compositing. Standalone clips with generated sound use whole seconds. Vocal fidelity depends on the generated track. For an exact performance, use the Studio master and timed captions.

### Motion continuity and checks

Image-driven shots use one continuous time interval. Within a shot, a five-frame window tests for an isolated corrupt image or a repeated frame with a catch-up step during a steady pan. Bidirectional motion estimates reconstruct the affected frame without changing frame count or dialogue timing. The filter does not span edit points and is deliberately conservative around held drawings and framing changes.

A local H3 trial produced 96 frames in four seconds. A separate pipeline test used a simulated 720p response with sound. AnimeSharpV2 processed all 96 frames on the GPU and the output contained four seconds each of 1920×1080 H.264 at 24 fps and AAC. This test measures the processing path. It does not measure Muse generation quality.

A separate live run used automatic provider selection with Muse Video 2 registered. A still image and a motion prompt produced a four-second 1280 × 720 clip with one sung Japanese phrase and backing music. Studio processed all 96 frames with AnimeSharpV2, then added a timed lyric, opening author credit and closing credit. The 1920 × 1080 export contained 96 H.264 frames at 24 fps and four seconds of AAC audio. We checked the sung line against the caption and decoded every frame. One short clip cannot establish how accurately a model will reproduce a longer song or dialogue.

## v1.6.0 — Blender backgrounds and illustrated title assets

### Scene generation and camera input

The app provides two background sources: a procedural city built in Blender and a self-contained GLB. A city seed controls layout. Lighting presets, haze or rain, and camera trajectories give the editor repeatable shot inputs. For a wall collapse, Blender integrates Physika simulation. 3DWorldBuilding.skill and Cinematic City Blender supply design references. Blender Anything supplies camera-solve tooling. The render inputs can include a registered source clip and corresponding camera-mark JSON. Review the result against the original clip before adopting the design. Manual camera keys remain available.

The optional setup provisions Blender 5.3.1 and the four pinned components inside the Studio runtime. Downloads are checked against locked size and SHA-256 values before extraction. The installer supports status, install, update and repair. The standalone background path renders a lightweight preview or a reusable 720p/1080p MP4 at 24 fps. In MCP, capture the completed run and cut IDs and import the rendered clip before using it as an asset in an MV or short. Hybrid scenes bind background rendering, camera timing and the character matte to the same cut. See the [camera and MCP procedure](THREE-PREVIEW.md).

### Title direction, raster asset and composition

The title pipeline separates design from rasterization and export. A local proposal produces a design and entrance recommendation. Authorized OpenAI direction uses GPT-6.3 Astra via POST `/v1/responses` and validates a structured design and effect. With separate authorization, Studio sends the reviewed design prompt and a blank input canvas to GPT-Image-2.6 Sunburst via POST `/v1/images/edits`. The request specifies one medium-quality transparent PNG at 1536×864 for OP / MV and 864×1536 for vertical shorts. The import route accepts a transparent PNG of up to 8 MiB. Both image routes validate and normalize alpha before saving the candidate under a local asset ID. Editing the title or switching the target format calls for checking suitability of the title image again.

Export uses the selected title style, asset ID, placement and entrance effect. The compositor places a visibly separate author line below the title or in the opening without a title. The author and the ending credit have independent switches. Both start off in new projects. Song time, title cue time and lyrics stay on the same finished timeline. The manga title layout follows its existing path.

### What was measured on 2026-12-19

- In a 3D candidate test, the six-shot 1920×1080 sample delivered 720 frames at 24 fps over 30 seconds. The frame audit detected zero black frames and zero consecutive identical frames. The 600 source character frames went through AnimeSharpV2. The city sample used manually matched H3 camera trajectories. Automatic camera solving was checked separately with calibration footage.
- In a title candidate test, an externally produced PNG was imported and used in a separate 30-second vocal sample. Full playback confirmed the title, author line, nine lyric cues and ending credit. The AAC track matched the pre-logo vocal export.
- Direct API verification against the v1.6.0 title candidate received HTTP 200 on both OpenAI calls. The returned landscape logo was 1536×864 RGBA with 74% fully transparent pixels. Preview and adoption were exercised. The separate vocal sample used the imported artwork. Portrait generation was specified in the implementation and checked through local UI and export paths. The observed real image API response was landscape.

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

OP / MV and Vertical Short accept one to four still reference images, such as manga art and character designs. The application sends the stills and written direction to the selected scenario provider. It derives alternatives with different openings, turns, endings and uses of sound, then returns a selected concept, its rationale and an editable storyboard. Shots use whole frames at 24 fps, and their sum must match the intended duration. Manual editing and MCP use the same storyboard format.

## 2D characters and 3D stages

A timeline can store a 3D stage and camera trajectory. For a hybrid shot, match the background camera to the direction, elevation and field of view of the generated H3 character footage over time. Camera positions and distance can be edited by hand, and the editor chooses rendered cuts before export. The pipeline supports Blender and compatible FormFrame installations. It verifies source hashes and frame counts when processing the cut.

The application checks the subject matte frame by frame. If the subject disappears from the matte or the entire silhouette moves abruptly, it reports the frame and holds that cut. It considers surrounding motion to distinguish abrupt displacement from a fast, continuous movement. Review the finished cut in continuous playback to check foreground occlusion, orientation and parallax.

## Data flow

|Stage|Inputs|Processing and output|
|---|---|---|
|Planning|Cover, pages and direction|The selected scenario provider returns an editable sequence with reading order, dialogue, speakers and acting notes.|
|Artwork|Selected areas and character references|Use the original artwork or generate backgrounds with Gemini and character or composite images with OpenAI.|
|Speech and motion|Dialogue, voice, artwork and direction|For manga and trailers, Standard uses Gemini TTS, OpenAI first uses OpenAI Realtime, and Custom follows each speaker’s voice settings. New projects use MiniMax H3 in local ComfyUI. Muse Video 2 is available through direct generation, confirmation after an H3 preview, or explicit Auto selection with a registered Muse key. Switching providers after a failure is manual.|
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

## 3D FX

Select OP/MV → Three.js → 演出パック. Use 追加・修復 or run Update.cmd --fx to verify and restore the bundled pack. Describe a shot, e.g. “rain, magic, neon, water, slow dolly”, and select 説明から選ぶ. Edit the suggested effects manually, preview, then render at 1080p24. Reopen the design or import the MP4 into MV or Short. Legacy shots default to off.

The pack uses three.quarks, postprocessing, Rapier, an original wave shader and camera interpolation. Optional Genesis dominoes and Infinigen trees require a network connection and 6 GiB free per installation on x86-64 Ubuntu. Install individually from the editor or use Update.cmd --fx-all. See [licenses and limitations](FX-NOTICE.md).

The local selector matches Japanese and English cues and compares weighted character bigrams against short labelled examples. It does not inspect pixels or transmit prompts. Use separate clauses for exclusions. User choices override automatic selection. Only an explicit setup action may download the external engines. The preview digest covers the normalized plan, source asset, numeric results and the FX view revision.


## MP4 finishing / MP4の仕上げ・検査

「MP4の仕上げ・検査」または `Start.cmd --install-ffmpeg-skill` で任意導入。完成した動画の黒画面・静止・音量と映像音声の長さの差を調べます。意図した静止や間は再生して判断します。音量調整版と縦動画は元のMP4を保持し、それぞれ別に保存します。

Optional ffmpeg-skill 5.6.7 runs locally after export. The launcher and editor share a per-user installation with SHA-256 verification. Check the finished file, then use separate copies for a −14 LUFS mix or 1080×1920 padded portrait output. Review timing in playback, including intentional pauses and still frames.
