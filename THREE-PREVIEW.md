# Three.js camera rehearsal

The standalone panel uses the bundled Three.js 0.187.0 module, a local browser with WebGL 2, and Studio’s Python/FFmpeg environment. Windows rendering looks for Chrome in Program Files or Edge in Program Files (x86). A render uses a temporary browser profile, never the editor’s session or a debugging port. No model or API key is required for this rendering path.

Open the Three.js panel. Choose a stage or a self-contained animated GLB and optionally a WAV. Adjust length, orientation, sky, water, fog, bloom and particles. Select a frame with the scrubber, drag to orbit, use the wheel to adjust vertical field of view, and record the pose. Rehearse before exporting. JSON holds local media IDs. Use the same Studio data directory to reopen. Title, author and end credit are optional. Use the source song at the intended duration. A short recording is padded and a longer recording stops at the end of the shot.

## Plan

Use 2 to 1440 frames at 24 fps. Supply ascending camera keys covering frame zero through the last frame. Coordinates are Y-up. The water plane is at zero. Use cut on the first key after a hard edit. Use linear on a segment's first key for a straight motion. Other segments use cubic Hermite interpolation, constrained to each shot. Set clip to the zero-based GLB animation index. The first animation plays once and holds its final pose. An example for a two-second shot follows.

```json
{"stage":"nightPlatform","frames":48,"keys":[{"frame":0,"eye":[-2,1,5],"target":[0,2,-7],"fov":51},{"frame":47,"eye":[2,3,0],"target":[0,1,-7],"roll":-4,"fov":35}]}
```

The built-in stage rehearsal uses the existing Python stage geometry and 24 fps camera sampler. This view excludes live-action mattes, actors and foreground compositing. Verify those in the existing final render. Standalone scenes can be rendered as 1080p MP4 in horizontal or portrait format. The editor and MCP use the same renderer and plan validation. Preview framing, then inspect the finished file. The dark or low-detail frame detector can miss occlusion or flag intentional transitions.

## MCP

Call studio_three_preview with plan and optionally frames (up to eight). For background-only rehearsal use a saved design id, revision, hash and cutId. Inspect returned JPEGs, change timing and composition as needed and preview again. After authorization call studio_three_render with the standalone plan, matching hash and confirmed true. Inspect studio_status including checks.reviewFrames. Use studio_three_reopen with the run id for editing. The editor link ends in /#three=RUN_ID. Import embedded GLB or WAV via studio_mv_import in MV or short mode.

## Bundle provenance

The checked-in browser bundle includes Three.js and the loader and postprocessing passes from the same MIT-licensed package. See assets/LICENSE-three.txt. From a development tree with three@0.187.0 and esbuild@0.25.12 installed, regenerate via esbuild three-view.js --bundle --minify --legal-comments=inline --format=esm --outfile=assets/three-view.mjs and copy the package LICENSE to assets/LICENSE-three.txt. No npm install is required to run the bundled app.
