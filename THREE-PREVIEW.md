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

## Blender background rendering in v1.6.0

Open **街・GLBの3D背景を作る** and choose a procedural city or import a self-contained GLB (up to 96 MiB in the UI). Configure the time of day, weather, camera and duration, then select **構図を試写する** for an initial framing check. Select **背景を描画する** for a 720p or 1080p MP4 at 24 fps. The background panel accepts one to 30 seconds. The 3D tools panel shows the optional Studio installation. Blender 5.3.1 runs in the Linux x64 runtime, including Ubuntu WSL 2 on Windows. For authorized setup through MCP, use `studio_3d_tools_setup` with `action: "install" | "update" | "repair"` and `confirmed: true`. Read progress using `studio_status`.

- Call `studio_background_create` with `preview: true`, `vertical`, `confirmed: true` and a `cut` with a frame count, stage and camera. For a city set `sceneId: "ruinedCity"` and optionally `city.seed` and `city.collapse`. For a GLB set `sceneId: "customGlb"` and use its imported `stageAssetId`. Camera keys, when supplied, include frames zero and `frames - 1`.
- For a Blender Anything solve, register the corresponding source video and the camera analysis JSON using `studio_mv_import` with the appropriate asset kind. Camera JSON is limited to 256 KiB via MCP. Use `camera.move: "solve"`, `travelM: 0`, `sourceAssetId` and `solveAssetId`. Check the movement from the original source and the preview before rendering. Manual camera points work for shots that lack a solve.
- Poll `studio_scene_status` with `runId` and inspect the preview. Submit with `preview: false` for a full render. Read the resulting `cutId` and call `studio_background_import` with that ID, the run ID and `confirmed: true` in MV or short mode. The returned asset ID and duration go into the timeline. The editor offers the same workflow using **現在の編集に取り込む** or **MP4を保存**.
- For a full scene project, save the ordered 24 fps plan with `studio_scene_save`, review it and adopt the saved ID, revision and hash with `studio_scene_adopt`. Render with `studio_scene_render` and read the completed run using `studio_scene_status`. Use `studio_scene_export` for a completed scene's MP4. To include an illustrated title, supply the adopted PNG ID from `studio_mv_logo` as `titleLogo`, its `titleStyle`, `titlePlacement` and `titleEffect`. For credits, the flags and text are `showAuthor` / `author` and `showWatermark` / `watermark`. Review the picture and the original song timing through the ending.

## 3D FX · 3D演出パック（v1.10.0）

「OP・MV」→「Three.js」→「演出パック」→「追加・修復」で基本演出を追加します。場面の説明に「夜の駅、雨に濡れた水面を照らす魔法の光。ゆっくり旋回」と書き、「説明から選ぶ」を押してください。端末内の分類器が雨、魔法、発光、波・屈折、緩急を選びます。チェックを変えると手動に切り替わり、「使わない」で従来の描画に戻ります。

「立体表示」で動きを見て、構図を試写し、フルHD・24 fpsで書き出します。変更したらもう一度試写します。出力をMVやショートへ追加でき、保存した設計も開き直せます。対象は単独の3Dカットです。既存の漫画や2D素材には自動適用しません。

- 基本演出は Update.cmd --fx でも追加・修復できます。three.quarks で雨・炎・煙・火花・魔法、postprocessing で発光、Rapier で破片の衝突を描画します。波・屈折とカメラの緩急はStudio独自の実装です。
- ドミノ（Genesis）と森林（Infinigen）は同じ画面から個別に追加、または Update.cmd --fx-all で基本演出とまとめて導入できます。初回は通信と Ubuntu x86-64 側で各6 GiB以上の空きが必要です。0〜7の各パターンは初回に計算し、結果を再利用します。通常の更新では外部環境を自動取得しません。
- [利用条件・依存関係と制限](FX-NOTICE.md)を確認してください。

## 3D FX

Select OP/MV → Three.js → 演出パック. Use 追加・修復 or run Update.cmd --fx to verify and restore the bundled pack. Describe a shot, e.g. “rain, magic, neon, water, slow dolly”, and select 説明から選ぶ. Edit the suggested effects manually, preview, then render at 1080p24. Reopen the design or import the MP4 into MV or Short. Legacy shots default to off.

The pack uses three.quarks, postprocessing, Rapier, an original wave shader and camera interpolation. Optional Genesis dominoes and Infinigen trees require a network connection and 6 GiB free per installation on x86-64 Ubuntu. Install individually from the editor or use Update.cmd --fx-all. See [licenses and limitations](FX-NOTICE.md).
