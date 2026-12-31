# FURU Animation Studio

## 完成MP4の検査とコピー / MP4 finishing (v2.0.2)

「MP4の仕上げ・検査」→「ffmpeg-skill を導入」、または `Start.cmd --install-ffmpeg-skill` で導入します。Windows x64の同じユーザーならナレーション動画メーカーと共用できます。通常の書き出しには不要です。動画の完成後、または前回の作品を開いた後に検査・音量調整・縦動画を選べます。音量調整と縦動画はそれぞれ元のMP4から作ります。保存リンクからコピーを取得してください。

Use the panel or the launcher option above. This downloads [ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill) 5.6.7 from GitHub (~12 MB, MIT). Windows x64 downloads [FFmpeg Essentials](https://github.com/GyanD/codexffmpeg) 9.1 (~120 MB) if a suitable local build is missing. Linux x64 uses system FFmpeg. Files are checked against pinned SHA-256 values. Processing stays local. The duration comparison cannot determine lip sync. Review pauses and held frames in context. The −14 LUFS mix and padded portrait copy preserve the original file.

## 3D素材の準備 / Optional 3D assets (v2.0.1)

[3D素材を作る手順](skill/furu-animation-studio/3D.md)。このアプリだけで使えます。制作スキルZIPを展開し、スキルのフォルダーで `python shared_3d.py install sculta`（約7.3 MB）、次に `python shared_3d.py sample` を実行します。Windows x64とPython 3.10以上が必要です。自己完結したGLBは「街・GLBの3D背景を作る」で読み込む。カメラ位置、軸、人物との縮尺を合わせ、移動のあるカットは始点・最接近・終点で確認する。 同じPCで別の対応アプリを追加した場合は、取得済みのツールを再利用します。

[Optional 3D resources](skill/furu-animation-studio/3D.md). Each app works independently. Choose one tool at a time. Reuse verified downloads in the per-user folder. Third-party sources and model weights have separate requirements.

## 絵コンテから見せ場を作る（v2.0.0）

「制作スキル ZIP」から2つのスキルを導入し、制作を依頼するAIに原画と台本を渡します。例えば「二人が長く組んできたことを、台詞を増やさずに伝えて」と頼みます。相手が必要とする道具を先に差し出す芝居なら、手元を見せてから受け手の反応へつなぎます。

[創作映像スキル](skill/creative-video-direction/SKILL.md)で人物紹介、二人の掛け合い、攻防、追走、静かな芝居を場面ごとに設計できます。OP・MVとショートでは動作とカメラを撮影設定に、音の合図とつなぎを編集メモに分けます。既存の台本にも使えます。

Install both folders from the production skill ZIP in your AI client. The direction skill helps stage a reveal, an exchange, a turn in a fight, a pursuit or a quiet reaction. The Studio skill separates motion instructions from sound and cut notes for editing.

## 3D FX · 3D演出パック（v1.10.0）

「OP・MV」→「Three.js」→「演出パック」→「追加・修復」で基本演出を追加します。場面の説明に「夜の駅、雨に濡れた水面を照らす魔法の光。ゆっくり旋回」と書き、「説明から選ぶ」を押してください。端末内の分類器が雨、魔法、発光、波・屈折、緩急を選びます。チェックを変えると手動に切り替わり、「使わない」で従来の描画に戻ります。

「立体表示」で動きを見て、構図を試写し、フルHD・24 fpsで書き出します。変更したらもう一度試写します。出力をMVやショートへ追加でき、保存した設計も開き直せます。対象は単独の3Dカットです。既存の漫画や2D素材には自動適用しません。

- 基本演出は Update.cmd --fx でも追加・修復できます。three.quarks で雨・炎・煙・火花・魔法、postprocessing で発光、Rapier で破片の衝突を描画します。波・屈折とカメラの緩急はStudio独自の実装です。
- ドミノ（Genesis）と森林（Infinigen）は同じ画面から個別に追加、または Update.cmd --fx-all で基本演出とまとめて導入できます。初回は通信と Ubuntu x86-64 側で各6 GiB以上の空きが必要です。0〜7の各パターンは初回に計算し、結果を再利用します。通常の更新では外部環境を自動取得しません。
- [利用条件・依存関係と制限](FX-NOTICE.md)を確認してください。

## 3D FX

Select OP/MV → Three.js → 演出パック. Use 追加・修復 or run Update.cmd --fx to verify and restore the bundled pack. Describe a shot, e.g. “rain, magic, neon, water, slow dolly”, and select 説明から選ぶ. Edit the suggested effects manually, preview, then render at 1080p24. Reopen the design or import the MP4 into MV or Short. Legacy shots default to off.

The pack uses three.quarks, postprocessing, Rapier, an original wave shader and camera interpolation. Optional Genesis dominoes and Infinigen trees require a network connection and 6 GiB free per installation on x86-64 Ubuntu. Install individually from the editor or use Update.cmd --fx-all. See [licenses and limitations](FX-NOTICE.md).

[![YouTube · FURU Animation Studio v1.10.0 全機能ガイド / Full walkthrough (12:27)](assets/guide/youtube-guide-1100.jpg)](https://www.youtube.com/watch?v=6t_abKB4svw)

**[▶ YouTubeで全機能ガイドを再生 / Watch the full guide on YouTube · v1.10.0](https://www.youtube.com/watch?v=6t_abKB4svw)**

漫画の台詞と動き、Museへの指示、OP・MV、3D演出の試写と書き出しを紹介します。 / See how to animate manga, direct shots in Muse, make music videos and preview 3D effects.

[![Download the Windows ZIP and run Start.cmd / Windows版をダウンロードして Start.cmd で起動](assets/guide/studio-windows-zip.png)](https://github.com/FURUYAN1234/furu-animation-studio/archive/refs/heads/main.zip)

[Source repository / ソースリポジトリ](https://github.com/FURUYAN1234/furu-animation-studio)

[![Read the illustrated note guide / noteの操作ガイドを読む](assets/guide/studio-note-guide.png)](https://note.com/happy_duck780/n/nf9a11835069c)

Import a manga cover, title page, and story pages into this local Windows app. Edit the script, acting, voices, score, and sound effects, then export an animated video. Projects support 1–24 pages and up to 24 shots in total. Split longer, dialogue-heavy works into scenes. / 漫画の表紙・扉絵・本文を読み込み、シナリオ、芝居、声、劇伴、効果音を編集してアニメを書き出すWindows向けのローカルアプリです。1〜24ページ、合計24カットまで。台詞の多い長編は場面ごとに分けてください。

[Technical explanation (Japanese) / 技術解説](TECHNICAL-JA.md) · [Technical paper (English) / 技術論文（英語）](TECHNICAL-EN.md) · [User manual / 操作マニュアル](manual.pdf) · [API setup guide (PDF page 4) / API設定ガイド（PDFの４ページ目）](manual.pdf#page=4) · [Setup and advanced editing / 導入と詳細調整](SETUP-AND-EDITING.md)

[![Open the application manual PDF / 操作マニュアルPDFを開く](assets/guide/studio-manual.png)](manual.pdf)

For API charges, check the provider's current rates for the models used in this app. / API料金は、本アプリが使うモデルの提供元公式料金をご確認ください。 [Gemini 4 Carbon](https://ai.google.dev/gemini-api/docs/pricing#gemini-4-carbon) · [Gemini 4 Neon](https://ai.google.dev/gemini-api/docs/pricing#gemini-4-neon) · [GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra) · [GPT-Image-2.6 Sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst) · [GPT-Realtime-2.1 mini](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) · [Gemini 3.8 Flash TTS](https://aistudio.google.com/docs/pricing#gemini-3.8-flash-tts) · [Gemini Nano Banana 3](https://aistudio.google.com/docs/pricing#gemini-nano-banana-3)

Music generation / 音楽生成　[ACE Music](https://acemusic.ai) v1 Flash · [Terms of use / 利用規約](LICENSE-ACE-Music.txt)

Author and ending credits are optional and start off for new projects. Edit each label and turn it on when needed. / 作者名と末尾クレジットは新規作品ではオフです。表示の有無と文言はそれぞれ自由に変更できます。

## Story and music in v1.9.0 / シナリオと高音質の曲を作る

**Choosing a script model.** Choose Gemini 4 Carbon, Gemini 4 Neon or GPT-6.3 Astra in the scenario selector. A new session starts with Carbon when Gemini is registered. With OpenAI alone, it uses Astra. With one provider, planning, speech and AI redraws use that provider. Direct references, imported tracks and separate motion settings are preserved. Check the selected service before sending pages, dialogue or images. These calls can incur charges. A failed request does not trigger a switch. / **シナリオを選ぶ**　「シナリオ・企画のAI」でGemini 4 Carbon、Gemini 4 Neon、GPT-6.3 Astraを選べます。Geminiがあれば初期値はCarbon、OpenAIだけならAstraです。片方だけ登録した場合、台本・音声・原画の描き直しはそのサービスに揃います。原稿の直接参照、取り込み音源、動画生成の指定は維持します。送信前に原稿・台詞・画像の送信先と費用を確認してください。失敗時に別のサービスへ自動送信しません。

**Music quality.** Prepare ComfyUI and its Python environment. Under Environment and API settings, review the [ACE Music terms](LICENSE-ACE-Music.txt) and select the high-quality installer. It verifies two model files (about 18.4 GB combined) and installs a separate ComfyUI 0.50.0 runtime and audio libraries. Allow additional disk space for these and temporary files. Keep the standard Flash CLI for a smaller additional download when it is already installed. Choose high quality in the BGM engine or the OP/MV and short song controls. ACE Music v1 Flash composes the song. YuE2 renders the same audio codes to a 48 kHz, 24-bit stereo WAV. The video export encodes its own audio. The production skill defaults to high quality for new local music. Existing selections and imported WAVs take priority. / **曲の音質を選ぶ**　ComfyUIとそのPython環境を準備し、「環境・API設定」で[ACE Musicの利用条件](LICENSE-ACE-Music.txt)を確認して「高音質を導入・再開」を押します。モデル2点で約18.4 GB、別途ComfyUI 0.50.0の専用環境、音楽用ライブラリと作業用の空き容量が必要です。導入済みの標準Flashをそのまま使うこともできます。漫画・予告編のBGM欄、またはOP・MVや縦型ショートの曲の「音質」で高音質を選びます。ACE Music v1 Flashで作曲し、YuE2で48 kHz・24 bitステレオのWAVにします。動画への書き出し時には音声を再エンコードします。制作スキルで新しくローカル生成する曲は高音質が初期案です。指定済みの音源や取り込んだWAVを優先します。

**Example.** For a short ballad, choose vocals, enter your own lyrics and leave room for the intro and last chord. The requested length is a limit. Listen through the ending. If the last line is missing, increase the length. The end warning checks the last 120 ms for sustained energy and cannot verify lyrics. In MCP use `studio_environment` to check `yue2.ready`, then `musicEngine: "yue2"` for `studio_mv_score` or `studio_propose`. Choose `flash` for standard quality. / **歌入りの例**　バラードなら「歌入り」を選び、歌詞を入れて前奏と余韻を含めた秒数を指定します。秒数は上限です。最後の一行まで聴き、途中で切れたら秒数を増やします。終端の注意表示は末尾120ミリ秒の音量が基準で、歌詞の一致は判定しません。MCPでは `studio_environment` の `yue2.ready` を確認し、`studio_mv_score` または `studio_propose` に `musicEngine: "yue2"` を指定します。標準は `flash` です。

Gemini alone uses Nano Banana 3 for title artwork and Gemini TTS for spoken lines. Review the resulting transparency and pronunciation. / Geminiだけを登録したときは題字にNano Banana 3、台詞にGemini TTSを使います。透過と発音を確認してください。

## Choosing a voice and image provider in 1.9.0

New projects start with local MiniMax H3. Choosing Auto explicitly allows a registered Muse account to be used. The manga and trailer editor offers Standard (Gemini voices and the existing shot art), OpenAI first (Realtime voices and GPT Image redraws) and Custom (voice per speaker and art by project or shot). All modes preserve direct panel references. Automatic storyboards use the selected scenario model. You can edit manually or review a proposal from Codex over MCP.

Preview one line before rendering. A voice choice applies to every cut with the same speaker name. Check pronunciation and acting after a change. Review the providers and charges before submitting. When a quota, network or GPU error occurs, check any accepted job before choosing another provider. Studio never changes a cast member's voice in response to an error.

ACE and the built-in sound effects remain available. To replace either track, create audio separately with the Sound plugin and import mono or stereo PCM WAV. Each enabled track plays once from the beginning and ends with the video. The editor stores asset IDs locally. Import the files again when moving a project. Studio does not call Sound directly. For OP/MV and vertical shorts, paid dialogue generation uses OpenAI Realtime or, with Gemini alone, Gemini TTS. If a master track is loaded, the dialogue starts at the beginning of that track.

## 音声と原画の選び方（1.9.0）

「台本・音声・原画」で漫画・予告編の生成先を選びます。新しい作品の動画は **MiniMax H3** が初期設定です。Museにキーを登録していても、動画生成で「自動」「Muse」「試作後にMuse」を指定するまで使いません。

| 設定 | 台詞・語り | 原画 |
|---|---|---|
| 標準 | Gemini TTS | カットの原画指定を維持 |
| OpenAI優先 | OpenAI Realtime | 描き直すカットをGPT Imageに変更 |
| カスタム | 基本音声と話者ごとの選択 | カット指定・Nano Banana・GPT Image |

漫画の直接参照はどの設定でも維持します。自動台本は選択したシナリオAIを使います。手動で編集するか、CodexからMCPで台本を提案する方法もあります。声を変えるときは「カスタム」で対象の話者を選び、声と演技指示を設定して「この台詞」で試聴します。同じ話者の全カットに声を反映します。初回生成は有料です。声の響きや読みが異なるため、変更後は作品を通して確認してください。

APIの上限や通信障害に遭遇したら、まず送信済みの結果を確認します。別の提供元への切替は手動です。APIに送る内容と費用を確認してから生成します。GPUのメモリ不足時にはMuseも選べますが、書き出しや高画質化にはローカル処理が残ります。

**音楽と効果音**　通常はACEと内蔵効果音を使います。CodexのSoundプラグインで作成した曲や効果音は「SoundなどのWAVを使う」から取り込みます。StudioからSoundを直接呼ぶ機能はありません。BGMと効果音のそれぞれを有効にし、モノラルまたはステレオのPCM WAVを指定してください。各ファイルを冒頭から一度だけ再生し、映像の終わりで終了します。素材は同じStudio内のIDで参照します。別のPCでは取り込み直してください。OP・MVと縦型ショートでは「台詞用の声をOpenAIで作成」でRealtimeの声を有料で生成できます。「基準の曲」があれば、曲の冒頭から台詞を重ねます。

## v1.7.1 · Staging and timing in automatic storyboards / 自動シナリオで動きと間を設計する

In Automatic mode, load the manga and choose **シナリオ自動作成**. Check the path into the scene and where the character lands. For a single strike, look for one contact and a reaction in the direction of the force. Keep the camera steady for dialogue and reserve an orbit for a moment that benefits from it. / 漫画を読み込み、おまかせで「シナリオ自動作成」を選びます。登場から着地までの動きと、一撃の接触が一度で力の向きに沿って相手が反応するかを確認します。会話は安定した構図を基本にし、見せ場では人物を軸に回り込む撮り方を選べます。

Trim repeated travel while leaving room for a reply or a reveal. For example, let a foot land before the next character answers. Request a spoken title explicitly if needed. Give strong reactions room to sound expressive and keep the title clear. Only animate the visible speaker, including a face on a screen. Preserve intentional silence. After timing edits, play adjacent shots with dialogue, captions, effects and music to check the result. / 移動の重複を詰め、例えば足が着いてから相手が答えるように間を取ります。題名を読ませる場合は演出指示に書きます。リアクションは大胆に、タイトルコールは明瞭に。端末内の顔も含め、話している人の口だけを動かし、意図した無音を保ちます。尺を変えたら前後を再生し、台詞、字幕、効果音、音楽の位置を確認します。

These directions guide the proposed storyboard. They do not detect every contact or automatically repair rendered frames. Explicit staging and timing take priority. / 自動シナリオの初案に使う演出指針です。完成映像の接触をすべて検出して自動補修する機能はありません。明示した演出と間を優先します。

## v1.7.0 · Choose how to animate each shot / 映像の作り方を選ぶ

Open **環境・API設定** to register an optional Meta key. Check **映像の作り方** before starting a shot. / Museを使うときだけ「環境・API設定」でMetaのキーを登録します。生成前に「映像の作り方」を確認します。

| Video method / 動画生成 | What happens / 動作 |
|---|---|
| Auto / 自動 | Prefer Muse when registered. Otherwise use local H3. / Museが登録されていれば優先し、未登録ならローカルのH3を使います。 |
| MiniMax H3 / MiniMax H3 のみ | Generate motion on this PC even with a Meta key. / Meta登録後も映像をPCで生成します。 |
| Muse / Muse で直接生成 | Send each shot to Muse Video 2. Check your account and generation permission first. / Metaに各カットを送信します。利用権限と生成許可を先に確認します。 |
| H3 preview / H3 で試作 → 確認後に Muse | Play the H3 draft to the end. Keep it or approve a paid rebuild from the original image and directions. / 試作を最後まで再生し、「H3 を残して終了」か「確認済み・Muse で再生成（有料）」を選びます。同じ原画と指示から作り直すので動きは変わります。 |

**Example / 操作例**　For an OP or MV, choose a still, describe one action and set four seconds. Check the movement in H3 before you spend credit. The preview video stays on the PC. / OP・MVで開始画像を選び、動作と4秒の尺を指定します。まずH3で動きを見てから課金を判断できます。試作動画自体はMetaへ送りません。

**Sound / 音声**　For an isolated clip, choose Muse audio and describe the voice, music and effects. Use a whole number of seconds from 4 to 30 (up to 8 with H3 preview). Listen before adopting. For performances with an existing master, select Studio audio, assign the singer or speaker and guide, and add timed captions in Studio. / 単独のクリップでは「Muse の音声を基準の曲にする」を選び、声・音楽・効果音を指示します。4〜30秒の整数秒で、H3試作は8秒までです。声や歌が指示どおりか試聴してください。手持ちの曲や台詞があるときはStudioの音声を選び、歌手・話者とガイドを指定し、字幕を編集します。

**Resolution and cost / 画質と料金**　Muse generates 720p at 24 fps. Choose AnimeSharpV2 for HD before adding captions, or keep the 720p source. Each request uses 4–30 whole seconds. Fractions round up. Check [Meta pricing](https://dev.meta.ai/docs/pricing-rate-limits) before generation. / Museは720p・24fpsです。HDで仕上げる場合はAnimeSharpV2で処理してから字幕を重ねます。720pのままでも使えます。課金はカットごとに最低4秒・最大30秒、端数は切り上げです。送信前に[Metaの料金表](https://dev.meta.ai/docs/pricing-rate-limits)をご確認ください。

**Interrupted downloads / 取得の中断**　Studio retries temporary read errors without resubmitting the paid request. For an interrupted OP/MV or vertical clip, keep the local Studio clip number. In the same installation, open the original mode and use “受付済みのMuseクリップを再取得” or `studio_muse_resume` with that number. / 一時的な取得エラーでは同じ番号の読み取りだけを再試行します。OP／MVと縦型ショートのクリップは、同じ環境で元のモードを開き、Studioのクリップ番号を「受付済みのMuseクリップを再取得」に入力します。Meta側で失敗・削除された動画は取得できません。

## v1.6.0 · 3D backgrounds and illustrated title logos / 3D背景と描き起こし題字

Create a city or use your own GLB, rehearse the camera, then save the finished background as an MP4 or reuse it in your edit. OP / MV and vertical shorts can also use a transparent title logo designed for the work, with independent author and ending credits. / 街並みや手持ちのGLBでカメラを試写し、背景の本番MP4を保存したり編集に取り込んだりできます。OP／MVと縦型ショートでは、作品に合わせて描き起こした透過題字を使い、作者名と末尾クレジットを個別に表示できます。

### Install and use the 3D tools / 3Dツールを導入して背景を作る

1. Open the environment settings and inspect the 3D tools panel, or use `Setup.cmd --3d-check`. On Windows, use Ubuntu WSL 2. Install the optional components from the panel or run `Setup.cmd --3d-only`. To include them in initial setup use `Setup.cmd --with-3d`. Use `Update.cmd --3d-only` to update the optional components or `Setup.cmd --3d-repair` to repair an installation. Studio keeps its own Blender 5.3.1 separate from other Blender installations. / 「環境・API設定」の3Dツール欄、または `Setup.cmd --3d-check` で状態を確認します。WindowsではUbuntu WSL 2を使います。画面から導入するか `Setup.cmd --3d-only` を実行します。初回セットアップに含める場合は `Setup.cmd --with-3d`、3Dツールだけの更新は `Update.cmd --3d-only`、修復は `Setup.cmd --3d-repair` を使います。Studio用のBlender 5.3.1は既存のBlenderと分離して管理します。
2. In **Create a city or GLB background** (街・GLBの3D背景を作る), pick the city or register a self-contained GLB (up to 96 MiB). Set the time of day, weather, camera move, travel, field of view and duration. For the city, set a layout seed and optionally enable wall collapse. Choose 720p or 1080p and turn on portrait orientation as needed. / **街・GLBの3D背景を作る** で街並みを選ぶか、単体で使えるGLB（96 MiBまで）を登録します。時間帯、天候、カメラの動き、移動距離、縦画角、長さを設定します。街並みでは配置番号と壁の崩落の有無を指定できます。720pまたは1080pを選び、必要に応じて縦型にします。
3. Rehearse the framing, render the background, then play the result and save the MP4 or import it into the current edit. The background panel accepts up to 30 seconds at 24 fps. For information on tracking and MCP, see the camera guide. / **構図を試写する** で画角を確認し、**背景を描画する** で本番描画します。動画を再生して確認し、**MP4を保存** または **現在の編集に取り込む** を選びます。この背景パネルは24 fpsで最長30秒です。カメラ解析とMCP操作はカメラガイドを参照してください。 [Camera guide / カメラガイド](THREE-PREVIEW.md)

| Component / ツール | Role / 用途 |
| --- | --- |
| [3DWorldBuilding.skill](https://github.com/Newzil-git/3DWorldBuilding.skill) | Scene-building reference / 空間設計の参照資料 |
| [Cinematic City Blender](https://github.com/Prithvi-Web/cinematic-city-blender) | City-building and shot-design reference / 街並みの構築と撮影設計の参照資料 |
| [Blender Anything](https://github.com/TiElixir/blender-anything) | Camera-solve tooling for the tracked-footage workflow / 素材映像のカメラ解析に使うツール |
| [Physika](https://github.com/voyager-so/physika) | Physics for city wall collapse / 街並みの壁の崩落に使う物理演算 |

### Design the title and place the credits / 題字を作りクレジットを置く

1. In OP / MV or Vertical Short, use **作品名・題字** to enter the title and choose a font, an AI-drawn logo, a transparent PNG or no title. Set the appearance position and choose fade, assemble or no entrance effect for an illustrated logo. / OP／MV、または縦型ショートの **作品名・題字** に作品名を入力し、**フォント／AIで描き起こす／透過PNGを使う／表示しない** から選びます。表示位置を指定し、画像題字の登場演出を **フェード／文字が集まる／演出なし** から選べます。
2. For an AI-drawn title, enter the visual style and any notes. Use local suggestions or request AI direction. Review the design and generation settings, then confirm image generation. You can also copy the prompt for an external generator and import its transparent PNG (up to 8 MiB). Check the exact lettering and transparency in the preview before selecting **この題字を使う**. / AIで描き起こす場合は画風や作品説明を入れ、ローカルまたは選択したAIで案を作ります。デザインと生成条件を確認してから画像を生成します。プロンプトをコピーして外部で作った透過PNG（8 MiBまで）も取り込めます。文字と透過部分をプレビューで確認し、**この題字を使う** を押します。
3. In **作者名と末尾のクレジット（任意）**, enable each label you want and enter the text. The author appears under the title when it is shown, or at the opening when the title is hidden. Export and check the title, the author, lyrics and ending in playback. / **作者名と末尾のクレジット（任意）** で出したい項目をオンにして文言を入力します。作者名は題字の下に、題字を出さないときは冒頭に表示します。書き出し後は題字、作者名、歌詞、末尾を再生して確認します。

Local suggestions and PNG import run on the computer. When using OpenAI, design sends the title, style and notes to GPT-6.3 Astra. OpenAI image generation sends the approved prompt and a blank input canvas to GPT-Image-2.6 Sunburst. It requests one medium-quality transparent PNG at 1536×864 for OP / MV or 864×1536 for a short. / ローカル提案とPNG取り込みは端末内で処理します。OpenAI提案では題名・画風・説明をGPT-6.3 Astraへ、画像生成では確認済みの指示と空の入力画像をGPT-Image-2.6 Sunburstへ送ります。画像生成は中画質の透過PNGを1枚、OP／MVでは1536×864、縦型ショートでは864×1536で要求します。

## v1.5.0 · Performance, camera and dialogue / 演技・カメラ・台詞

## Direct motion, camera and sound together

In OP/MV or vertical short mode, open H3 keyframes, shot settings and the local theatrical study. Choose an exchange of glances, a full-body chase, a move toward the lens or a quiet confrontation. Edit the camera, lighting, recurring detail and action in each shot. The local study produces text. Image analysis and rendering are separate steps.

For example, a performer peeks over an umbrella and flicks it across the lens. Drop the drums as the fabric crosses the frame. Bring the bass back when the eyes meet through the rain.

Load an instrumental or generate one with ACE Music. Before placing synced shots, add a separate voice recording with leading silence aligned to the track. Set music reduction to 0–24 dB and audition the updated mix. Both inputs must fit within 180 seconds and the voice must end within the music. Each adjustment starts from the original instrumental.

Select speech and enter the speaker, line and shot start. The isolated voice guides H3 unless a separate guide is selected. For dialogue, prepare a guide per speaker on the same clock. Check the mouth, final syllables and music recovery in the finished video.

## 動作からカメラと音を決める

「OP／MV」または「縦型ショート」で「キーフレームから映像を作る（H3・Muse）」→「撮影案とカットの設定」→「劇場アニメの演出案を組む」を開きます。演技は視線の駆け引き、全身アクションと追走、手前へ飛び出す、静かな対峙の4種類。撮り方、光と色、小物を選び、人物と周囲の動き、カメラをカットごとに直せます。ローカルの撮影案は文章です。画像解析や動画生成は別の工程です。

例えば、傘の縁から片目だけを見せて相手を誘う。手首で傘を返すとレンズの前を布が横切る。その一拍だけドラムを抜き、雨粒の向こうで目が合った瞬間にベースを戻す。動き出す理由と音が戻る瞬間を決めると、カットごとに速さを変えられます。

「曲と映像素材」で伴奏を選ぶか、ACE Musicでインストを作ります。「声に合わせて伴奏を下げる」で、曲の先頭から発話までの無音を入れた声だけの音源を選びます。話す間の下げ幅を0〜24 dBから選び、更新して試聴します。設定し直すと元の伴奏から再計算します。音源は各180秒以内、声は伴奏の長さ以内。調整は同期カットを配置する前に行います。

画面で話す人物には「声の種類」で「台詞」を選び、人物、台詞、カット開始時刻を指定します。ミックスで使った声が口の動きのガイドになります。別のガイドを選んだときはそのファイルを優先します。複数人の会話では話者ごとに同じ時間軸の声を用意してください。最後に口の開閉、語尾、音楽が戻る位置を動画で確認します。

## What changed in v1.4.1 / v1.4.1の変更点

Only video generation prompts are exported. The Runway and Hailuo drafts fit their input limits. / 動画生成用のTXTに絞り、RunwayとHailuoでは入力欄に収まるよう動作の指示をまとめます。Museで歌声を使う場合は、歌の役割に応じて指示を変えます。

**Rehearse the camera.** Preview a Three.js stage, change the eye, target, field of view and roll, and export a standalone plan at 1080p24. Check movement against the actual composite when matching a performer. [Camera guide](THREE-PREVIEW.md) · [Manual, pages 22–23](manual.pdf)

**カメラを試写する。** Three.jsの舞台で位置・注視点・画角・傾きを調整し、単独の3D映像を1080p・24fpsで書き出せます。人物と重ねるときは実際の合成映像でも確認してください。[撮影ガイド](THREE-PREVIEW.md) ・ [操作マニュアル22～23ページ](manual.pdf)

**Try another video tool.** A finished export now saves a work folder in Windows Downloads by default. Choose a clear frame and paste one draft for Muse Video, Kling, Runway, Veo, Seedance, Luma, Pika, Hailuo, Wan, MiniMax H3, Gemini Omni, Grok Imagine, Firefly, PixVerse, Vidu or LTX. Use 00-Common for another service. No automatic upload.

**ほかの動画AIで作り直す。** 初期設定でWindowsの「ダウンロード」に作品別フォルダーを作ります。「他アプリで作り直すための資料」で変更希望を入力できます。01_動画に完成MP4、02_プロンプトに共通台本・16モデル向けの指示と「最初に読む_貼り付け方.txt」、03_参照画像にPNG候補が入ります。使うサービスのTXTを1本選び、必要な画像とともに使います。専用版がないときは00-Commonを使ってください。外部への自動送信はありません。

**Save again without rendering.** Call `studio_prompt_kit` with the completed job id, `confirmed: true` and optional `kitBrief`. Existing folders are preserved. The drafts use saved settings and do not guarantee identical output.

**保存だけやり直す。** MCPでは完成した作品のIDと承認、任意の変更希望を渡します。既存フォルダーを上書きせず連番で保存します。資料は保存済みの設定に基づく下書きで、利用先の再現性は保証されません。

Use text and images only. Pick the matching model in the table below. Paste one TXT body into the image-to-video prompt box. Use one clear opening image, or 2–5 ordered keyframes for Pikaframes. Set duration and aspect ratio, enable audio for sound-capable modes and check the last sentence for truncation. Split long scenes at natural pauses, keeping each line with its speaker and captions. Numbers stay stable across releases. The retired number 11 is skipped.

Common, Runway, Luma, Pika, Firefly and Hailuo focus on movement. Other presets can request speech and effects. Muse, Kling and H3 can also request on-screen captions. Seedance, HappyWan and H3 can use saved words for on-screen singing or timed lyrics. Dialogue takes priority over a concurrent vocal. Backing music stays low during speech and a silent scene gets no new music. Check audio, spelling and timing on playback. No separate audio, performance video, editing or automatic uploads are required. Imported audio is not transcribed. For Muse Video 2, describe the singer and musical character of a background song. Treat story-critical lyrics as a guide for singing, with no promise of exact wording. Keep lyric captions off in this mode. For a longer project, pick one scene per generation. Keep complete lines with their speakers.

### 文章と画像だけで、どこまで引き継げるか

画像と本文をそのまま動画生成に使えるモードを選びます。11番は欠番です。12番以降は旧版と同じ番号です。共通版は画像から動画を作れる他のサービスで使います。

「同じ場面をもう少し遠くから撮りたい」ときは、まず画像と動きだけで試せます。会話を聞かせたい場合は「声」か「声＋字幕」、曲に合わせて人物に歌わせたい場合は「歌＋伴奏」の行を選んでください。

表はStudioがTXTに書き出す内容です。画像の枚数は今回の推奨入力で、各社が受け付ける最大枚数とは限りません。「映像」は構図と動きに絞ります。「—」の欄には音楽の指示を入れません。追加の音源、演技動画、別工程が必要な機能や、対応を確認できなかった指示も省きます。

| TXTと想定モデル | 画像と尺の目安 | 台詞 | 音楽 | 注意点 |
| --- | --- | --- | --- | --- |
| 00 Common | 画像1枚・任意 | 映像 | — | 専用版がないときに使う |
| [01 Muse Video 2](https://dev.meta.ai/docs/skills/muse-video-2-guide.md) | 画像1枚・画面で選択 | 声＋字幕 | 歌の雰囲気 | 原曲や歌詞の一致は未保証 |
| [02 Kling 4.0](https://kling.ai/quickstart/kling-4-model-user-guide) | 画像1枚・3～30秒 | 声＋字幕 | 伴奏 | 日本語の台詞と話者を指定 |
| [03 Runway Gen-4.5](https://help.runwayml.com/hc/en-us/articles/46974685288467-Creating-with-Gen-4-5) | 先頭1枚・2～10秒 | 映像 | — | 1,000字以内。動きを一つに |
| [04 Veo 3.1](https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-veo-3-1) | 先頭1枚・最長8秒 | 声 | — | 短い台詞と環境音を確認 |
| [05 Seedance 2.5](https://docs.volcengine.com/docs/ark/seedance-2-5?lang=en) | 画像1枚・最長30秒 | 声 | 歌＋伴奏 | 歌う人物と画面外の歌を分離 |
| [06 Luma Ray3.14](https://lumalabs.ai/learning-hub/ray3-faq) | 先頭1枚・5秒 | 映像 | — | 画像からの生成では5秒 |
| [07 Pika / Pikaframes](https://pika.art/apps/pikaframes) | 2～5枚・各1～5秒 | 映像 | — | 時系列順。5枚なら720p |
| [08 Hailuo 2.3](https://platform.minimax.io/docs/api-reference/video-generation-i2v) | 先頭1枚・6秒 | 映像 | — | 1080pは6秒。2,000字以内 |
| [09 Wan / HappyWan](https://www.alibabacloud.com/help/en/model-studio/happywan-video-generation-prompt-guide) | 画像1枚・最長45秒 | 声 | 歌＋伴奏 | 旧Wanと区別。歌声は要確認 |
| [10 MiniMax H3](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/docs/VIDEO_PROMPT_WRITING_GUIDE_base_en.md) | 先頭1枚・4～15秒 | 声＋字幕 | 歌＋伴奏 | I2VAで音声出力も有効にする |
| [12 Gemini Omni 1.2](https://support.google.com/gemini/answer/16126339?hl=ja) | 1～5枚・3～10秒 | 声 | — | Flash。AI Ultraは最長15秒 |
| [13 Grok Imagine 1.5](https://docs.x.ai/developers/model-capabilities/video/generation) | 先頭1枚・最長15秒 | 声 | — | 音声を有効に。発話を確認 |
| [14 Adobe Firefly](https://helpx.adobe.com/firefly/web/firefly-video-editor/generate-videos/generate-video-using-firefly-models.html) | 先頭1枚・標準5秒 | 映像 | — | Firefly Videoモデルを選択 |
| [15 PixVerse V7](https://docs.platform.pixverse.ai/image-to-video-generation-13016633e0) | 先頭1枚・3～60秒 | 声 | — | 音声をオン。元画像の縦横比 |
| [16 Vidu Q3](https://www.vidu.com/vidu-q3) | 先頭1枚・最長16秒 | 声 | 伴奏 | 日本語の話者の切替を確認 |
| [17 LTX-2.3 Fast](https://docs.ltx.io/models/ltx-2-3/) | 先頭1枚・6～20秒 | 声 | 伴奏 | 1080p・24fpsなら偶数秒 |

### Geminiに貼るならどれを選ぶか

Geminiアプリの「動画を作成」でGemini Omni 1.2 Flashを使う場合は、12-Gemini-Omni.txtを選びます。横長にしたい場合は横長のPNGを選び、まず1枚で試します。画像は最大5枚です。画像を入れると、その画像の縦横比が初期値になります。通常は3～10秒、Google AI Ultraは最長15秒です。音声も一緒に作るよう本文で指示します。日本語の指定歌詞を歌える前提は置きません。

[Google Flow](https://support.google.com/flow/answer/16352836?hl=ja)など複数のモデルを選べる画面では、選択中のモデル名を先に確認します。Omni Flash 1.2なら12、Veo 3.1なら04の文章を基に、画面で選べる秒数に合わせます。サービス名が同じでも、モデルによって設定が変わります。

たとえばKlingやH3で字幕を有効にし、「待って。」と一人が言う場面なら、話す人だけ口を動かし、発話に合わせて「待って。」を出すよう指定します。語りは画面内の人の口を動かしません。字幕オフの指定は保ちます。短い囁きはMuse用の文から外します。

台詞がある区間では声を優先し、伴奏を付けられる場合は小さくするよう頼みます。元の設定が無音なら新しいBGMは指定しません。歌が場面を盛り上げる役割なら、声質や曲調を優先します。歌い手が映る場面や時間指定の歌詞字幕がある作品では、歌唱対応のモードで尺に収まる歌詞を使います。たとえばMuseでは、画像を添付した順に @Image1 から役割を指定します。登場人物が歌わない場面なら「画面外の歌」と書き、歌詞字幕は依頼しません。日本語の歌詞そのものが重要なら、生成された音声を原文と聞き比べてください。歌声が聞こえるよう伴奏を控えめにする希望を添えます。画面外の歌に登場人物が口を合わせることは避けます。歌唱を指示しない版では歌詞も歌詞字幕も省きます。伴奏の音量や停止時刻を数値どおりに固定できるとは限りません。原曲や声そのものの再現、音源からの文字起こしは行いません。

台詞や歌が入る設定でも、文字が欠けたり、題字や作者名が別の字になったりすることがあります。題字や台詞字幕を依頼するのは01・02・10です。歌詞字幕は10で歌詞がある場合に限ります。Muse Video 2では、題字を引用符で囲み、表示する場所を指定します。長い作品では冒頭の短い場面から試し、続きは対応する画像とその場面の指示に切り替えます。

### 実際に貼り付けるときの手順

1. 「00_使い方.txt」で対象モデルを確認します。同じサービスでも世代やモードで条件が変わります。表のモデルがなければ、まず共通版で動きを試してください。
2. 「画像から動画」を選び、顔、手、衣装が見えるPNGを1枚入れます。先頭画像はそのまま最初の構図になることがあります。元の絵に余分な指や字幕があれば別の画像を選びます。Pikaframesは開始から終了の順に2～5枚を並べます。
3. 対応するTXTを一つ開き、本文だけをプロンプト欄へ貼ります。ファイル名、使い方、Common、別サービスの文を足す必要はありません。元の映像や音源の添付も不要です。
4. 画面で縦横比と秒数を選び、音が必要な場合は音声生成をオンにします。長文を貼った後は最後の一文が残っているか確認してください。上限を超えるときはカットごとに分け、話者、台詞と字幕を一緒に移します。語尾を切って尺を合わせると、口の動きもずれます。
5. 短い場面で試し、話者、口の動き、字幕の出入り、題字の字形、持ち物の数を見ます。歌が実際に出なかった場合はその歌詞と歌詞字幕の指示を外し、伴奏だけで試します。意図した文字や音が生成される保証はありません。

## What changed in v1.3.1 / v1.3.1の変更点

- Add optional free-text direction for character action, movement in the surroundings, and camera work. The storyboard uses the three fields to shape each scene. / 「動きの演出」で人物の動き、背景・周囲の動き、カメラの追い方を自由記述できます。シナリオ作成では、この指定を各場面の演出に反映します。

- The bundled production skill now guides character-appropriate voice casting and calls for checking voice consistency in dialogue and in the final mix. / 同梱の制作スキルに人物像に合う配役と、会話・完成映像で声質の一貫性を確かめる手順を追加しました。

## What changed in v1.3.0 / v1.3.0の変更点

- Develop concepts and a shot plan from one to four still images in OP / MV and Vertical Short. Edit the same shot settings manually or use them through MCP. / OP・MVと縦型ショートで漫画や設定画などの静止画1〜4枚から企画と撮影台本を作れます。同じ項目を手入力で調整したり、MCPで扱ったりできます。
- Combine a 2D performance with a 3D stage. Adjust the background camera to the shot and review the subject mask before exporting each hybrid cut. / 2D人物映像に3D舞台を合わせます。背景カメラを調整し、書き出し前に人物マスクを検査します。
- On Windows, start with the included start.bat. The launcher checks the hardware and installed dependencies before it guides installation or reuses an existing environment. / Windowsでは同梱のstart.batを実行します。PC環境を調べ、必要な導入を案内するか、既存の環境を再利用します。

## Production modes / 制作モード

| Mode / モード | Starting point and result / 入力と出力 |
|---|---|
| Manga animation / まんがアニメ化（原稿・台詞主体） | Start with ordered pages, speakers and dialogue. Check the script, generate the cuts, and export the anime. / 原稿の読順、話者、台詞を基準に、台本を確認してアニメを書き出します。 |
| Vertical short / 縦型ショート（9:16） | Choose or estimate a short duration from the selected material. Reframe each cut, choose a song excerpt or work silently, and add transparent artwork for the copy. / 素材からおすすめの秒数を確認し、縦の切り抜き、曲の範囲、コピーを編集します。 |
| OP / MV / OP・MV（曲主体） | Load the master track and video clips. Set source times and each cut’s length, then time the default SRT lyrics to the vocals. Display the song title at the start, at the end or at both points. Use per-cut titles and diagonal split screens for individual shots. Generate a missing clip from a keyframe with the local H3 environment. / 曲を取り込み、映像の素材範囲とカット尺を合わせます。歌入り曲は既定で歌詞SRTを使います。「作品名の表示」でオープニングのみ、エンディングのみ、両方を選べます。専用ロゴを使うなら自動表示を切れます。カット別の題字と斜めの2画面・5画面も使えます。足りないカットは原画からH3またはMuseで生成できます。ACE Musicで歌詞付きの新曲を作り、カットに透過アニメーションを重ねることもできます。 |
| Trailer / Promo / 予告編・作品PV（作品の見せ場・ナレーション主体） | Design three to five moving scenes for the trailer, then layer short lines, narration and a work-specific ending over the footage. Import a transparent PNG title logo if available. / 予告専用の動く映像を3〜5カット組み、作品固有の言葉と語りを映像に重ねます。透過PNGの題名ロゴを読み込めます。 |

## Two buttons after importing your pages / 原稿を入れたら、ボタンは2つ

1. **Generate Storyboard**. Choose Automatic and drop the cover and story pages together. This sends the pages to the selected provider to set reading order, speakers, lines, acting, motion, voices, pauses, background music, sound effects, subtitles, quality, and credits. This step prepares the plan. / **シナリオ自動作成**　「おまかせ」を選び、表紙と本文をまとめてドロップします。このボタンで原稿を選択したAIに送り、読順、話者、台詞、演技、動き、声、間、BGM、SE、字幕、画質、クレジットを設定します。ここでは動画を作りません。
2. **Create Video**. Use the button above the storyboard. In Automatic mode, this sends the pages and lines to the services required for generation and incurs generation charges. Complete the initial setup and API configuration first. / **動画作成**　シナリオ欄の上にあるボタンで開始します。おまかせではこの操作で原稿や台詞を必要なAPIに送り、生成料金が発生します。初回の環境準備とAPI登録は先に済ませてください。

Select a shot to choose an option or type your own direction. For example, change a character's voice across all shots, then extend the pause on their final line. Regenerate Storyboard replaces edited shots, so save the editable project first if you want to keep your work. If the app cannot read the title or author, it leaves that field hidden. Enable its checkbox to enter it manually. / カットを選ぶと、候補からの選択や自由入力で変更できます。例として、同じ登場人物の声をまとめて変更し、最後の一言だけ間を少し延ばせます。「シナリオを作り直す」は編集済みカットを置き換えるため、今の状態を残すときは先に編集データを保存します。題名や著者名が読み取れなければ非表示で進みます。チェックを入れると手入力できます。

In Manga Animation, the Category setting also offers Character Introduction and Narrated Explainer. Each uses the supplied pages. / 「まんがアニメ化」の「カテゴリ指定」には、表情や台詞から人物を伝える「キャラクター紹介」、原稿の語りと会話を聞き分けられる「ナレーション付き解説」があります。どちらも読み込んだ漫画原稿を使います。

![Generate a storyboard in Automatic mode / おまかせでシナリオを作成する](assets/guide/scene-08.jpg)

![Review the lines and direction for each shot / カットごとに台詞や演出を見直す](assets/guide/scene-10.jpg)

## PC requirements / PC環境の目安

Check each item in the launcher and the app's PC Environment panel. These are estimates based on the resources assigned to WSL and the storage location. Render times and performance vary. / 起動バッチとアプリの「PC環境」で項目別に確認できます。数値はWSLに割り当てた資源と保存先を基にした目安で、生成時間や動作の保証はありません。

| Item / 項目 | Typical / 普通の目安 | Recommended / 快適の目安 |
|---|---:|---:|
| CPU (logical threads) / CPU（論理スレッド） | 4 | 8 or more / 8以上 |
| Memory / メモリ | 32 GiB | 64 GiB or more / 64 GiB以上 |
| Graphics card / ビデオカード | NVIDIA GPU visible to WSL / WSLから認識できるNVIDIA GPU | Same / 同左 |
| VRAM / VRAM搭載量 | 12 GiB | 16 GiB or more / 16 GiB以上 |
| Free space after installation / 導入後に残す空き容量 | 20 GiB | 60 GiB or more / 60 GiB以上 |

An Unknown status means the app could not retrieve the information. If the GPU is missing, run `nvidia-smi` in Windows and Ubuntu. A new setup also needs about 40.5 GB for video models, about 18 GiB for a sample Flash setup, and about 25 GB for the app environment. When VRAM is low, wait for other GPU tasks to finish. / 「未確認」は情報を取得できない状態です。GPUが見えなければWindowsとUbuntuで nvidia-smi を確認してください。新規導入時は映像モデル約40.5 GB、Flash環境約18 GiB（例）と本体用の約25 GBも見込みます。空きVRAMが少ない場合はほかのGPU処理が終わってから試します。

![Check CPU, memory, graphics card, and free space / CPU、メモリ、ビデオカードと空き容量を確認する](assets/guide/scene-02.jpg)

## Create your first shot / 最初の１カット

1. On Windows 11, extract the ZIP and run `start.bat`. The launcher checks CPU, RAM, NVIDIA graphics and free space. If prerequisites are missing, follow the prompts for Node.js 22 or later, WSL2, Ubuntu 24.04 LTS and, when Windows Update offers a matching package, the NVIDIA display driver. Approve elevation or restart when prompted. Finish any Ubuntu first-run account prompt and run `start.bat` again if the launcher asks you to. For a manual Ubuntu setup, use Python 3.10 or later with `venv` and `tarfile.data_filter`, FFmpeg with `libx264` and `libass`, ffprobe and Japanese fonts. / Windows 11 ではZIPを展開し、`start.bat` を実行します。CPU、RAM、NVIDIA GPU、空き容量を確認し、不足があれば Node.js 22 以降、WSL2、Ubuntu 24.04 LTS、Windows Updateに機器IDの合うパッケージがある場合はNVIDIAドライバーの導入を案内します。管理者権限や再起動の表示に従い、Ubuntuの初回ユーザー設定が出た場合は済ませてから、案内に従って `start.bat` を再実行します。Ubuntuを手動で準備する場合は Python 3.10 以降とvenv、tarfile.data_filter、libx264・libass対応のFFmpeg、ffprobe、日本語フォントを用意します。
2. To reuse an existing environment, start a compatible ComfyUI instance in Ubuntu at `127.0.0.1:8188`. The default location is `~/ComfyUI`. Check the linked H3 workflow for the required custom nodes, including `MiniMaxH3LongReferenceSampler`, `H3SLAAttention`, `H3StandardPrompt`, and `TimestampedSaveVideo`. Check the local review model (studio-vision at 127.0.0.1:1235). H3 uses port 1234 separately. / 既存の環境を使う場合はUbuntu 側で対応する ComfyUI を 127.0.0.1 のポート 8188 で起動します。既定の場所は ~/ComfyUI です。必要な追加ノードは [H3ワークフロー](https://github.com/FURUYAN1234/comfyui-h3-workflows) の構成を確認してください。MiniMaxH3LongReferenceSampler、H3SLAAttention、H3StandardPrompt、TimestampedSaveVideo などが必要です。検査用の studio-vision は 127.0.0.1 のポート1235で確認します。H3用のポート1234とは別です。
3. In the extracted folder, run `Start.cmd`. It checks the prerequisites on the first run and opens the editor. Use `Setup.cmd` when you want to prepare the environment without opening the editor. To start directly in Ubuntu, run `bash setup.sh` and then `node server.mjs`. The default address is `http://127.0.0.1:18748`. Review the initial download size and enter `y` to install. You can also run the combined setup from Environment & API Settings after launch. / 展開したフォルダーで `Start.cmd` を実行します。初回は必要な環境を確認して編集画面を開きます。準備だけ行う場合は `Setup.cmd` を使えます。Ubuntu で直接実行する場合は bash setup.sh と node server.mjs の順で起動します。既定のURLは http://127.0.0.1:18748 です。初回の取得量を確認し、導入する場合は y を入力します。起動後に「環境・API設定」からまとめて導入することもできます。

4. In Environment & API Settings, check the ComfyUI connection, free space, and missing nodes. Select and download the required models. Installed models are kept. If the model list does not update, wait for other jobs to finish before restarting ComfyUI. / 「環境・API設定」で ComfyUI の接続、空き容量、不足ノードを確認します。必要なモデルを選んで取得します。既存モデルの置換は行いません。追加後にモデル一覧が変わらない場合、他のジョブが終わってから ComfyUI を再起動してください。
5. Configure the providers required for your project, then drop in the pages together. Use Free Text for directions such as “Everyone turns around on the last line.” In Manual Create/Edit, drag over the image to select a region or use automatic analysis. / OpenAI と Gemini の両方を登録し、原稿をまとめてドロップします。「自由入力」では「最後のひと言で全員が振り返る」のように指示できます。「手動で作成・編集」では画像をドラッグして範囲を選ぶか、自動解析を使います。
6. Check speakers and dialogue. Generate key art first if the shot needs it. Use Test This Shot to check acting and audio, then export the whole project. The app reuses generated video and audio when the inputs match. / 話者と台詞を確認し、必要なら原画を先に生成します。「このカットだけ試す」で芝居と音を確認したら、全体を書き出します。生成済みの映像や音声は条件が同じなら再利用されます。

`Start.cmd` starts a ready ComfyUI installation in the background and reuses a running ComfyUI session. Environment & API Settings also provides **Start ComfyUI** when it is offline. Running `Start.cmd` again gives priority to an editor of the same version in the standard local port range. If an older, incompatible Studio uses the default port, the new release opens on an available local port and leaves the older editor running. MCP attachment searches the same standard range. For a custom port, use the address printed by the launcher. / `Start.cmd` は準備済みのComfyUIを背後で起動し、稼働中なら再利用します。停止中は「環境・API設定」の「ComfyUI を起動」からも起動できます。`Start.cmd` の再実行時は、既定のローカルポート範囲で動いている同じ版の編集画面を優先して開きます。旧版と編集画面の互換性がなく既定ポートが使用中の場合、新版は空いているローカルポートで開き、旧版は動作を続けます。MCPも同じ既定の範囲から接続先を探します。独自ポートの場合は起動バッチに表示されたポートを指定してください。

![Set up the production environment / 制作環境のセットアップ](assets/guide/scene-04.jpg)

![Import a cover and story pages / 表紙と本文を読み込む](assets/guide/scene-07.jpg)

## Features and data sent to services / 使う機能と外部送信

| Stage / 工程 | Service or runtime / 処理先 | Inputs / 入力 |
|---|---|---|
| Automatic shot planning / おまかせのカット設計 | Gemini 4 Carbon / Neon or GPT-6.3 Astra | Source pages and requested direction / 原稿、演出希望 |
| Backgrounds, depth, and layers / 背景、深度、レイヤー | Gemini Nano Banana 3 | Reference images, source pages or intermediate key art, and directions / 参照画像、原稿または中間原画、指示 |
| Character key art and background compositing / 人物原画、背景との統合 | OpenAI GPT Image 2.6 Sunburst | Character reference areas, backgrounds or source pages, and directions / 人物の参照範囲と背景または原稿、指示 |
| Voices / 音声 | Gemini 3.8 Flash TTS (Standard / 標準) or OpenAI Realtime (GPT-Realtime-2.1 mini) | Dialogue, voice settings, and acting directions / 台詞、声の指定、演技指示 |
| Optional motion and sound / 任意の映像・音声 | Meta Muse Video 2 | Keyframe, shot instructions and any selected audio guide / 開始画像、演出指示、選択した音声ガイド |
| Character motion and score / 人物の動きと劇伴 | Local ComfyUI, H3, and ACE Music v1 Flash (ACE-Step also available for older projects) / ローカルの ComfyUI、H3、ACE Music v1 Flash（旧作はACE-Stepも選択可） | Reference images, motion, and music settings / 参照画像、動き、楽曲の指定 |
| Optional 3D titles and final editing / 任意の立体タイトルと最終編集 | Blender、FFmpeg | Titles, footage, subtitles, and audio / タイトル、動画、字幕、音声 |

External APIs are billed by usage. The app shows image API usage per shot, and image generation is optional. For a 360° background, choose a view from an estimated 2:1 panorama. The app uses generated light and dark depth values for blur and composites footage behind fixed objects in foreground mode. Precise 3D reconstruction, automatic walking paths, and phoneme-level lip sync are outside the supported feature set. / 外部APIは従量課金です。画像APIの利用回数はカットごとに確認できます。画像の生成は任意です。360度背景は２対１の推定パノラマから向きを選びます。深度は生成した明暗をぼかしに使い、前景モードは固定した物の裏に映像を重ねます。精密な３Ｄ復元、自動歩行経路、音素単位のリップシンクには対応していません。

## Downloads and saving / ダウンロードと保存

Above Create Video, choose the files to save automatically on completion. By default the MP4 goes in the work folder and the PNG thumbnail goes directly in Windows Downloads. Select either file or clear both to save manually. The app appends a number when a file exists. If saving fails, Retry Saving saves only the failed files and reuses the render. Save single-shot previews and retake candidates manually. / 「動画作成」のすぐ上で、完成時に自動保存するファイルを確認します。初期設定では「ダウンロード」の作品別フォルダー内に動画（MP4）、直下にサムネイル（PNG）を保存します。片方だけ選ぶことも、両方外して手動保存にすることもできます。既存ファイルがあれば連番を付けます。保存に失敗したときは「保存だけ再試行」を選ぶと、失敗した分だけを再保存します。動画を作り直す必要はありません。1カットの試作と修正候補は手動保存です。

- See the linked `models.json` for model names, pinned source revisions, sizes, and SHA-256 checksums. Check each provider's terms. The distribution excludes weights, source pages, and API keys. / モデル名、取得元の固定リビジョン、サイズ、SHA-256は [models.json](models.json) を参照してください。利用条件は各配布元で確認してください。重み、原稿、APIキーは同梱しません。
- H3 is about 40.44 GB, and Flash's size depends on the configuration. ACE-Step for legacy projects is about 10.03 GB. Blender is optional. If it is missing from the WSL `PATH`, the app downloads and extracts it under `data/tools`. First-time setup can install ComfyUI and the custom nodes. Install Windows 11 and the optional local review model separately. Use the Windows driver setup described above if the NVIDIA driver is missing. / H3 約40.44GB、Flash は構成により変動します。旧作専用のACE-Step は約10.03GB。Blender は任意で、WSL側のPATHになければアプリ内の data/tools に取得・展開します。ComfyUI本体と追加ノードは初回導入に対応します。Windows 11 と任意のローカル検査モデルは別途用意します。NVIDIAドライバーがない場合は前述のWindows側の手順を使います。
- Paused downloads remain as `.part` files. Select the same item to resume. Providers that do not support partial downloads restart from the beginning. The app isolates corrupt downloads with `.bad-` and preserves existing files. / 一時停止したファイルは .part のまま残ります。同じ対象を選ぶと続きから取得します。配布元が部分取得に応じない場合は先頭から取得します。破損した取得ファイルは .bad- 付きで隔離され、既存ファイルは保持されます。
- Full HD at 1920×1080 is the default. The lightweight option is 1280×720. Both export 24 fps H.264/AAC MP4s. H3 generates standard shots at 864×480, audio-driven shots at 1024×576, and high-detail audio-driven shots at 1280×736. Subtitles are on by default and can be turned off for a new export. You can animate the source image or start from newly generated key art. / 初期設定はフルHD 1920×1080、軽量版は1280×720。いずれも24fps、H.264/AAC のMP4です。H3の生成解像度は通常の動画で864×480、音声駆動で1024×576、音声駆動の精細モードで1280×736です。字幕は初期設定でオン、オフにして再出力も可能です。元の絵を動かすモードと新しい原画から始めるモードがあります。
- Finished videos go under `ComfyUI/output/FURU_Animation`. The app keeps intermediate assets, scripts, source pages, and voice and key-art caches in `data`. ComfyUI inputs, outputs, and history can also retain assets. Saved project JSON includes the source pages. The local process retains API keys in memory only. / ComfyUI/output/FURU_Animation 以下に完成動画、アプリ内 data に途中素材、台本、原稿、音声や原画のキャッシュを保存します。ComfyUIの入出力や履歴にも素材が残ります。保存した編集JSONには原稿が含まれます。キーはローカルプロセスのメモリだけに保持します。
- Use the app on a PC where you trust the other local processes. Keep the service local and avoid port forwarding. Split long lines at natural breaths or speaker changes. / 同じPCを使うほかのプロセスを信頼できる環境で利用してください。ネットワークへの公開やポート転送はしないでください。長い台詞は息継ぎや話者の切り替わりに合わせて分割してください。

![Choose how to save the video and thumbnail / 動画とサムネイルの保存を指定する](assets/guide/scene-23.jpg)

## Finish in Full HD / フルHDで仕上げる

In Environment & API Settings, use AnimeSharpV2 to download Kim2091's `2x-AnimeSharpV2_RPLKSR_Soft` model (about 29.6 MB). See `models.json` for the source and checksum. The ComfyUI `.venv` needs CUDA-enabled PyTorch and `spandrel`. When you select Full HD in Export Quality, the app checks the weights and runtime before paid generation. Select Lightweight 720p to try the workflow before installing the upscaler. / 「環境・API設定」の AnimeSharpV2 から [Kim2091 のモデル](https://github.com/Kim2091/Kim2091-Models) 2x-AnimeSharpV2_RPLKSR_Soft（約29.6 MB）を取得します。配布元とハッシュは models.json にあります。ComfyUI の .venv に CUDA対応PyTorch と spandrel が必要です。「書き出し画質」でフルHDを選ぶと、API生成を始める前に重みと実行環境を確認します。未導入のまま試すときは「軽量 720p」を選んでください。

The upscaler processes each standard frame from 864×480 to 1728×960 and each audio-driven frame from 1024×576 to 2048×1152. It preserves the aspect ratio when fitting to 1920×1080 and crops a little from both sides. The app then adds subtitles, foreground layers, and 3D titles. Progress shows the shot and processed frame count. The app saves intermediate assets in `data/cache` and reuses them when only subtitles change. Older project JSON without a quality setting opens at 720p. Super-resolution estimates details, so check for flicker in hair and linework and look closely at face contours. / 通常の元映像は864×480から1728×960へ、音声駆動は1024×576から2048×1152へ各フレームを高画質化し、縦横比を保って1920×1080に合わせ、左右端をわずかに切ります。字幕・前景・立体タイトルはこの後に重ねます。高画質化の進捗はカットと処理フレーム数で表示します。途中素材は data/cache に保存し、同じ映像で字幕だけを変える場合に再利用します。以前の画質指定のない編集JSONは720pで読み込みます。超解像は推定を含むので、髪や線のちらつき、顔の輪郭を確認してください。

## Character references, voices, and dialogue timing / 登場人物の資料・声・台詞のタイミング

- In Character References, gather up to four crops from single-character shots with the same speaker name. The panel collects crops from the source. Edit the selection or exclude panels that contain a different character. Drop a reference sheet into the frame to share it across that speaker's shots. Group shots favor the original character placement. Automatic mode generates widescreen key art first. Choose Direct Manga Reference for a lighter test. / 「人物資料」で、同じ話者名の一人のカットから最大４点の参照画像をまとめます。切り抜きの一覧なので、正面や背面を新しく描く処理はありません。人物の選択範囲を直したり、別人を含むコマを除外したりできます。設定画を枠にドロップすると同じ話者で共有します。集合カットは元の配置を優先します。おまかせでは横長のアニメ原画を先に生成します。軽く試す場合は「漫画を直接参照」に変更できます。
- The selected image API receives the manga and character references during art generation. Treat project JSON that includes reference sheets like the original pages. Check each character's name, speaking style, and voice category, then choose a voice for each role. The same speaker shares voice and voice quality across shots. Set emotion and pauses per shot. If the voice category is set to Needs Review, select one before exporting. Select 例文 (sample) or この台詞 (this line) to preview the assigned voice with Gemini TTS or OpenAI Realtime. New recordings incur a charge. Matching cached recordings are reused. / 作画時には漫画と人物資料が選択した画像APIに送信されます。設定画付き編集JSONも原稿と同様に取り扱ってください。キャラクター名、話し方、声の区分を確認し、各役の声を選びます。同じ話者の全カットで声と声質は共通、感情や間は各カットで指定します。手動で声の区分を「要確認」にした場合は書き出し前に選択します。「例文」または「この台詞」を選ぶと、話者に設定したGemini TTSまたはOpenAI Realtimeの声を試聴できます。新規生成は有料です。同じ条件の録音が保存されていれば再利用します。
- Specify when a line begins in seconds from the start of its shot. The voice and subtitles move together. Set the timing after seeing how the shot moves. The app extends the video to fit the line. Dialogue-based timing uses Before Speaking and After Speaking. Manual timing uses the duration and start position. / 台詞の開始を各カットの先頭から秒で指定できます。声と字幕が同時に移動します。映像の動き方を見てから指定してください。動画の長さは台詞に合わせて延長します。台詞に合わせるモードは「話す前」と「話した後」を指定し、手動モードは秒数と開始位置を指定します。
- For line and color stabilization, OpenCV estimates movement between adjacent frames and blends areas with similar colors within the same shot. Disable it if fast motion produces noticeable ghosting. `Start.cmd` checks the required Python packages during initial setup. / 線や色の安定化ではOpenCVで前後のフレームの移動を推定し、色が近い部分だけを重ねます。別カットの画像は混ぜません。動きが速い箇所で残像が気になるときはオフにできます。初回は `Start.cmd` が必要なPythonライブラリを確認します。

![Prepare character reference images / 人物資料を用意する](assets/guide/scene-11.jpg)

![Preview character voices and performances / 登場人物の声と演技を試す](assets/guide/scene-13.jpg)

## Background music and sound effects / BGMと効果音

Automatic mode chooses instruments and tempo for the work. Adjust background music per shot so dialogue stays audible. Sound effects are on by default. Choose rain ambience and 19 effects such as footsteps, page turns, splashes, and metal sounds. Leave shots silent where appropriate. Set each effect's timing, volume, and stereo position within the shot. Disabling sound effects keeps voices and background music. / おまかせでは作品ごとに楽器とテンポを決め、台詞が聞こえるようカットごとのBGM音量を調整できます。SEは初期設定でオンです。雨の環境音と、足音、紙をめくる音、水しぶき、金属音など19種類の効果音を使えます。必要のないカットは無音のままにできます。効果音はカット内の位置、音量、左右を調整できます。SEをオフにしても声とBGMは残ります。

![Time sound effects to the action / 効果音を動作に合わせる](assets/guide/scene-15.jpg)

![Match the music to the scene / 音楽を場面に合わせる](assets/guide/scene-16.jpg)

New manga animation and trailer projects start at 64% BGM volume in Finishing Settings. The per-shot percentage scales that level, so a 65% dialogue shot plays the score at 41.6% before fades. Saved volume settings and explicit zeroes take precedence. / 新規の漫画アニメ・予告編では「仕上げ設定」のBGM音量は64％です。カット別の相対音量を掛けるため、台詞のあるカットを65％にすると、フェード前の劇伴は41.6％になります。保存済みの音量と明示した0％を優先します。

### Install ACE Music v1 Flash / ACE Music v1 Flash を導入する

ACE Music v1 Flash is the standard music model for new projects. The app does not bundle the model. On first use, select Install or Resume Flash from `Setup.cmd` or Environment & API Settings. Review the linked terms and use restrictions. When you accept them, setup downloads the official CLI and model separately. The terms include notification and separate-agreement provisions tied to revenue. Review the provider's linked license. / 新規作品の標準音源は [ACE Music](https://acemusic.ai) v1 Flash です。アプリ本体にモデルは含まれません。初回は Setup.cmd または「環境・API設定」で「Flash を導入・再開」を選びます。[利用規約と用途制限](LICENSE-ACE-Music.txt) を確認し、同意した場合に公式CLIとモデルを個別に取得します。利用条件には売上規模に応じた通知・別契約の規定があります。[提供元の規約](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE) をご確認ください。

Check and Apply Flash Updates checks the official stable version and the distribution's SHA-256 before running setup and downloading the model. Each version has its own directory, and the app switches after setup finishes. The combined model and environment can use about 18 GiB in an example setup. Allow space for both versions during an update. For older projects, choose Legacy to use ACE-Step. Saved MP4 audio is preserved. / 「Flash の更新を確認・適用」は公式の安定版と配布物のSHA-256を照合してからセットアップとモデル取得を実行します。バージョンごとに別の領域を使い、完了後に切り替えます。モデルと専用環境の合計は一例で約18 GiBです。更新時は新旧両方の空き容量を見込んでください。旧作品のACE-Stepは「従来版」で選べます。保存済みのMP4の音は変更されません。

### Update after installation / 導入後に更新するとき

`Update.cmd` can update Node.js LTS on Windows. If Ubuntu has an app-specific Python environment, it updates its dependencies. With a Studio-managed environment stopped, it can update ComfyUI dependencies and fill in missing custom nodes after you consent. External installations, existing nodes of the same name, and the ComfyUI core version are preserved. Extract a new app release into a separate folder. Run `Update.cmd --check` to check only. / Update.cmd はWindowsのNode.js LTSの更新を選択でき、Ubuntu側のアプリ専用Python環境があれば依存関係を更新します。停止中のStudio管理環境では、同意後にComfyUIの依存ライブラリを更新し、足りない追加ノードを補います。既存の外部環境、同名ノード、ComfyUI本体の版は維持します。アプリ本体は新しい配布版を別フォルダーに展開してください。確認だけなら Update.cmd --check を実行します。

### Review the video / 動画を見直す

Manga animation, trailers/PVs, and OP/MV exports look for full-frame blackouts and short visual discontinuities. In OP/MV, lyric subtitles are on by default. Add timed lyrics in SRT format for a vocal track. A Studio-generated instrumental track does not require lyrics. Use the continuity notes on a cut to specify which people, objects, or actions should remain consistent. The report shows all review items and jumps to the relevant time. A finding that cannot be established stays pending. / まんがアニメ化・予告編/PV・OP/MVの全モードで全面暗転と短い映像急変を調べます。OP/MVでは歌詞字幕が初期状態でオンです。歌入りの曲は時刻付きのSRTを入力してください。アプリで作ったインスト曲の歌詞は対象外です。カットごとの確認条件で人物・小物・動作のつながりを指定します。レポートには検査項目と該当時刻が表示され、判断できない項目は保留になります。

The 11 checks under Review and Auto-Correct After Export are on by default. Compare the beginning, middle, and end of each shot with the source pages. For automated checks of wrong or duplicate characters, hairstyle, hair color, glasses, clothing, props, backgrounds, faces, hands, and limbs, load a vision-capable model named `studio-vision` in LM Studio and serve it at `127.0.0.1:1235`. H3 uses the separate port `1234`. Image checks time out after about three minutes. A disconnected model or an uncertain result leaves the shot for manual review. / 「完成後の再検査と自動修正」の11項目は標準でオンです。各カットの前半・中央・後半を原稿と並べます。人物の取り違えや分身、髪型、髪色、眼鏡、服装、小物、背景、顔や手足を自動で比べるには、LM Studioで画像対応モデルを studio-vision という識別名で読み込み、127.0.0.1 のポート1235で提供します。H3用のポート1234とは別です。画像判定は約3分を目安に打ち切り、未接続時や判断が難しい箇所は保留します。

The app compares the saved recording key with the key expected for the current voice, line and acting directions. Listen to check pronunciation and acting. The app also checks dialogue against the source waveform and subtitles against export data and utterance timing. Voiceprint identification and whole-video subtitle OCR are outside the check. If an obvious visual mismatch remains at multiple times, the app attempts one local retake for the first affected shot. This uses no additional paid API calls. Use Go to This Scene in the Original Video to align playback, then choose the original or retake. / 声の割り当ては、保存した録音の識別キーと、現在の声・台詞・演技指示から求めたキーを照合します。発音や演技は実際に聴いて確認してください。台詞は完成音声と元の波形、字幕は出力用データと発声位置を照合します。声紋による本人識別や、映像全体の字幕の文字認識は行いません。明らかな映像の不一致が複数の時点に残るときは、最初の対象1カットだけローカルで修正を試します。追加の有料APIは使いません。「元動画のこの場面へ」で再生位置を合わせ、元動画と修正候補のどちらを使うか選んでください。

![Review the finished video / 完成動画の再検査](assets/guide/scene-20.jpg)

![Adjust shots that need a retake / 必要なカットを再調整する](assets/guide/scene-22.jpg)

## MCP and the production skill / MCP と制作スキル

Use the download buttons near the app's connection status to save the illustrated manual (PDF) and the complete production skill (ZIP). / アプリの接続表示の近くにあるボタンから、操作マニュアル（PDF）と制作スキル一式（ZIP）を保存できます。

To connect to the editor already running, configure the MCP client to run Node with the absolute path to `server.mjs` and the arguments `--mcp --attach-running`. Use the editor’s port as `STUDIO_PORT` if it was launched with a custom port. Match the short code shown by the client to the code in the editor, then press **MCP Connect**. **MCP Disconnect** revokes access and leaves the editor and active jobs running. / 起動済みの編集画面につなぐには、MCPクライアントで Node を指定し、引数に `server.mjs` の絶対パスと `--mcp --attach-running` を設定します。独自ポートを使っていれば、同じ値を `STUDIO_PORT` に指定します。クライアントと画面に表示される照合番号を確認して「MCP 接続」を押します。「MCP 切断」後も編集画面と進行中のジョブは動作します。

To launch a separate editor, use `--mcp` on an available port and open the URL from `studio_status`. Each independent editor holds its own draft and API registration. / 別の編集画面を新規起動するには、空いているポートで `--mcp` を指定し、`studio_status` のURLを開きます。独立して起動した画面ごとに台本とAPI接続を管理します。

- Check hardware and progress with `studio_environment` and `studio_status`. / studio_environment と studio_status で機材・進捗を確認します。
- Use `studio_storyboard` to read the current edit without the image data. / studio_storyboard で画像本体を除く編集中の情報を取得します。
- Use `studio_plan` to analyze the pages and `studio_propose` to prepare edits. Review the changes after applying them in the app. / studio_plan で原稿を解析し、studio_propose で編集案を提示します。画面で反映した後に再確認してください。
- Use `studio_render` to generate the selected shot or all shots. For operations using external APIs, set `confirmed` to `true` within the user's requested scope. / studio_render は選択カットまたは全カットを生成します。外部APIを使う操作は利用者の依頼範囲で confirmed を true にします。
- For illustrated titles, call `studio_mv_logo` with `action`, `format: "mv" | "short"` and `title`. Review the local `suggest` or authorized `direct` result. Send the chosen `design` and `effect` with `generate`, or pass PNG data as `base64` with `import`. Set `confirmed: true` for authorized operations that require it. Use the returned ID as `titleLogo` with `titleStyle: "ai" | "upload"` and the intended `titleEffect` in the export. / 画像題字は `studio_mv_logo` に `action`、`format: "mv" | "short"`、`title` を渡します。ローカルの `suggest` または許可済みの `direct` の案を確認し、採用した `design` と `effect` を `generate` に渡すか、`import` にPNGの `base64` を渡します。確認が必要な操作は許可を得たうえで `confirmed: true` を指定します。返却IDを `titleLogo` に指定し、`titleStyle: "ai" | "upload"` と使う `titleEffect` を書き出しに渡します。
- Pick the production mode before importing a rendered 3D background. Use `studio_3d_tools_status` to inspect the installation, `studio_background_create` to render, `studio_scene_status` to follow the run and `studio_background_import` to obtain a timeline asset ID. / 描画済み3D背景の取り込み前に制作モードを選びます。`studio_3d_tools_status` で導入状態を確認し、`studio_background_create` で描画、`studio_scene_status` で進捗を確認します。`studio_background_import` でタイムライン用素材IDを取得します。
- Install both bundled skill folders in your client's skills directory. / [Studio制作スキル](skill/furu-animation-studio/SKILL.md) と[汎用の創作映像スキル](skill/creative-video-direction/SKILL.md) は、それぞれフォルダーごとクライアントのスキルディレクトリへ入れてください。

## Match a 3D background to an animated character / 2D人物と3D背景の撮影を合わせる

Open **撮影案とカットの設定** in the H3 or Muse clip controls. Add still reference images and any brief or details you want to preserve. The selected scenario model uses the stills and your instructions to explore original directions, select the idea with the strongest opening and payoff, and turn it into an editable shot plan. The app shows the reason for the choice and loads the first shot into the H3 controls. MCP clients can also submit a selected original concept and shot plan. Edit the shot order, duration, subject, camera, sound cue and transition, or plan the shots manually. The timing guide can align cuts to the beat, and sound and transition notes guide assembly in the timeline. Manual edits are available to MCP.

H3・Museのクリップ生成欄にある **撮影案とカットの設定** で参考画像を指定し、必要に応じて作品の内容や残す要素を入力します。選択したAIが静止画と依頼内容から独自の企画を考え、冒頭の引き込みと見せ場で一案を選び、編集できるカット台本にします。画面に採用理由を表示し、最初のカットをH3の設定に読み込みます。MCPクライアントからも採用する企画とカット台本を渡せます。カットの追加・並べ替え、尺、構図、カメラ、音の合図、つなぎは手入力でも設定でき、手動で直した撮影案をMCPにも渡せます。拍に合わせた尺の目安や音とつなぎのメモは、タイムラインでの編集に使います。

The OP / MV and vertical short editors keep separate drafts within the browser session. In a 3D-only cut, choose the camera move, travel and field of view. For a rigged GLB character, select the animation, its start and end frames, the character scale and movement distance. An optional orbit angle switches the camera to follow the actor.

OP／MVと縦型ショートの入力は、ブラウザーセッション内でそれぞれ下書きに残ります。3Dだけのカットではカメラの移動方法、距離、画角を選べます。リグ付きGLBではアニメーション、開始・終了フレーム、人物の縮尺と移動距離を指定できます。回り込み角度を指定したときは、人物を中心にカメラが移動します。

In the OP / MV or vertical short editor, open **3D背景とカメラ** and choose **人物＋3D背景**. Use green-screen extraction for green-screen footage, or mark the same person in the actual frames with **人物を指定して追跡** for a shot of up to ten seconds. This uses locally installed SAM 2.1 Hiera Base Plus. Keep the original song alignment when generating the character footage with H3. For a moving camera, record matching camera points at their exact frames. The 3D stage follows those points. A cut filmed with a fixed camera can use a fixed 3D background.

OP／MVまたは縦型ショートの編集画面で **3D背景とカメラ** を開き、カットの設定を **人物＋3D背景** にします。単色の緑背景なら **緑背景** を選びます。背景の入った映像では **人物を指定して追跡** を選び、素材のフレーム上で同じ人物を囲みます。1カットは10秒以内です。追跡が外れる箇所では、別のフレームにも人物の範囲を指定して再描画できます。追跡にはローカルの [SAM 2.1 Hiera Base Plus](https://github.com/facebookresearch/sam2) と公式チェックポイントを使います。H3の歌唱カットは元の曲と同期させたまま、人物映像と対応する時刻のカメラの位置と画角を背景側へ入力します。人物映像を固定カメラで撮影した場合は背景も固定できます。

| Field / 項目 | Meaning / 入力する内容 |
| --- | --- |
| `frame` | Zero-based frame within the cut at 24 fps. Include the first and last frames. ／ カット内の0から始まるフレーム番号。24 fpsで最初と最後を含めます。 |
| `yaw`, `pitch` | Horizontal and vertical angles in degrees. Positive pitch looks down from a higher camera. ／ 左右と上下の角度。正の `pitch` は高い位置から見下ろします。 |
| `radius`, `fov` | Distance in meters and vertical field of view in degrees. A smaller `fov` at a constant radius zooms in. ／ 距離はメートル、縦画角は度。距離が一定のまま画角を狭めるとズームインします。 |
| `shiftX`, `shiftY` | Optional subject offsets as fractions of the frame, positive toward the right and bottom. ／ 人物の画面上の位置補正。右と下が正。省略できます。 |

For manga animation and trailers, save and adopt the 3D design in the same mode through MCP. Render the design at the storyboard's output resolution, then pass its run ID to `studio_render` as `sceneRunId` or enter it in **この台本の本番3D描画ID**. Keep the original number and order of cuts. Studio uses each adopted shot at its exact frame length and checks it against the timing after speech has been generated. Use ordinary 2D shots for trailer title cards.

漫画のアニメ化と予告編では、MCPで同じ制作モードの3D設計を保存・採用し、台本と同じ解像度で描画します。実行IDを `studio_render` の `sceneRunId` に渡すか、画面の **この台本の本番3D描画ID** に入力します。カット数と順番をそろえてください。採用映像のフレーム数は台詞の確定尺と照合します。予告の文字カードは従来の2Dカットを使用します。

In **カメラ点の手動入力**, edit the start and end values and add intermediate points where the footage changes direction, height or lens setting. Each point uses the same fields as the JSON editor.

**カメラ点の手動入力** で最初と最後の値を調整し、人物映像で撮影方向・高さ・画角が変わる位置に途中の点を追加します。手入力とJSONは同じ項目に対応します。

Review the character and 3D stage together in motion before exporting the approved timeline. Confirm the direction of the move, the moment a foreground object crosses, and the song and caption timing. For a fully 2D cut, keep **元の映像**.

書き出し前に人物と3D背景を通し再生し、カメラの動く方向、前景が横切る位置と時刻、歌と字幕の同期を確認します。人物も背景も2Dのカットは **元の映像** を使います。

## Testing / 検査

Run `node --test` with Node.js. With the Python dependencies installed, run `python -m unittest discover -v`. These tests make no paid external generation calls. Assess actual quality by playing the video and checking motion, characters, voices, background audio, and subtitles. The app marks shots it could not review automatically as Needs Review. / Node.js で node --test を実行します。Python の依存を用意した環境で python -m unittest discover -v を実行します。これらのテストでは外部の有料生成を行いません。実際の品質は、生成した動画の動き、人物、声と背景音、字幕を再生して確認します。自動検査が実施できなかったカットは要確認として表示します。

## Dialogue-driven animation and playback / セリフに合わせた動画と再生

Speech shots that use generated key art need ComfyUI nodes including `VRGDG_MiniMaxH3AudioDrive` (`comfyui-vrgamedevgirl`), `MiniMaxH3ImageToVideo`, and `LoadAudio`. Check missing nodes in Environment & API Settings. Install custom nodes separately from the model weights. Dialogue audio also remains in `ComfyUI/input` on the same PC. Audio-driven shots use their own generation path and bypass the long-video workflow's automatic audit. Watch the speaker's mouth and eyes and check that other characters do not start speaking. / 原画を作る発話カットは、ComfyUI 側に VRGDG_MiniMaxH3AudioDrive（comfyui-vrgamedevgirl）、MiniMaxH3ImageToVideo、LoadAudio 等が必要です。「環境・API設定」で不足ノードを確認してください。モデルの取得だけではカスタムノードは追加されません。台詞の音声はこのPCの ComfyUI/input にも残ります。音声駆動は専用の生成経路を使い、長尺ワークフローの自動監査は通りません。話者の口と眼の動き、ほかの人物が話し始めていないかを目視で確認してください。

In Automatic mode, the selected model sets speakers, acting, and the time before and after each line for the source pages. The app measures the dialogue in the selected voice, adds both pauses, then rounds up to the next frame at 24 fps. For example, a 1.62-second line with 0.1 seconds before and 0.22 seconds after uses 47 frames. Silent scenes use the directed duration. The export trims extra trailing frames introduced by H3's internal frame units. Shots using direct manga reference or post-added mouth motion are outside the audio-driven route. / おまかせでは原稿ごとにAstraが話者、芝居、発話前後の秒数を決めます。選択した声で測った台詞長に前後の間を足し、24fps単位に切り上げます。例えば1.62秒の台詞の前に0.1秒、後ろに0.22秒を置くと47フレームです。無言の場面は演出の秒数を使います。H3の内部フレーム単位に合わせた余分な末尾は書き出しに含めません。漫画の直接参照と、口の動きで後付けを選んだカットは音声駆動になりません。

The opening title defaults to 3.7 seconds and the ending watermark to 2.15 seconds. Change them in Advanced Settings. A 3D title replaces the regular opening title. Clear the watermark field to hide it. / 冒頭の題名の初期値は3.7秒、最後の透かしの初期値は2.15秒。「詳細調整」で変更できます。立体タイトルの使用時は通常の題名を重ねません。透かしは空欄で消せます。
To play the video in a separate browser, run `node player.mjs RUN_ID` from this folder. The run ID is the folder name containing the finished `anime.mp4`. Separate multiple IDs with spaces. The links work only on the same PC while the player server is running. / 別ブラウザーで再生する場合は、このフォルダーで `node player.mjs 実行ID` を実行します。実行IDは完成した anime.mp4 が入るフォルダー名です。複数指定は空白区切りで、起動中の同じPCでのみリンクを利用できます。

## Titles and thumbnails / タイトルとサムネイル

Enter the title and author in Opening Title and Author. When enabled, the app displays the title in the upper left with the author below it. An empty author field stays hidden. You can keep either item on its own. Toggle the end watermark in the lower right independently under End of Video. Disabled text remains in the project JSON. / 「動画の冒頭　タイトルと作者名」で題名と作者名を入力します。表示をオンにすると、左上に題名、その下に作者名を表示します。作者名は未入力なら表示しません。片方だけを残せます。「動画の最後」にある右下のウォーターマークも独立して切り替えられます。オフにしても入力した文字は編集JSONに残ります。

In Thumbnail PNG, choose the shot. Its first frame carries the same title and author, plus up to two editable lines at the bottom. Disable the entire description or clear unused lines. After export, select Save Thumbnail next to the MP4 to save `thumbnail.png`. Copy Ending Text to Line 2 changes only the thumbnail field. Edit either field independently afterward. / 「サムネイル PNG」で使用するカットを選びます。その冒頭に同じタイトルと作者名を入れ、下部の説明は2行まで編集できます。説明全体をオフにするか、不要な行を空欄にします。書き出し後はMP4の横にある「サムネイルを保存」から取得できます。保存先のファイル名は thumbnail.png です。 「動画末尾の文言を2行目にコピー」はサムネイル用の欄だけを更新します。コピー後は別々に変更できます。

![Set the title, author, and ending watermark / タイトル・作者名とエンディングの透かしを設定する](assets/guide/scene-17.jpg)

## Finish shots with dialogue / 台詞のあるカットを仕上げる

- On-screen text appears separately from subtitles. For formats such as phone posts, limit the headline and body to 32 characters each. The text sits on the left, so leave space there when directing the acting. / 「画面内の文字」は字幕と別に表示します。スマホの投稿などは見出しと本文を各32文字まで入力してください。左側に重なるため、演技の指示では左に余白を取ります。
- To revise motion while keeping the key art and dialogue, keep the seed and Motion & Camera settings and enter new acting direction in Revise Motion. Clear the field to restore the original direction. / 原画・台詞を保って動きだけを直すには、シードと「動き・カメラ」を維持し「動きの再指定」に新しい演技を入力します。空欄に戻すと元の指示を使います。
- For shots where fine hair or clothing patterns matter, use redrawn key art, enable audio-driven mouth animation, and turn on High Detail. The app passes 1536×864 key art through without intermediate downscaling and crops 8 pixels from the top and bottom of H3's output for 16:9. Full HD applies another 2× pass with AnimeSharpV2. This uses more time and GPU memory. Detail reproduction varies by shot. / 細い髪や服の柄が重要なカットは、描き直した原画と音声で口を動かす設定で「精細モード」をオンにします。1536×864の原画を中間処理で縮小せずに渡し、H3で生成した映像を上下8ピクセルずつ切って16対9に整えます。フルHDではさらにAnimeSharpV2で2倍に処理します。時間とGPUメモリの使用量が増えます。細部の再現にはカットごとに差があります。


## Earlier YouTube guide / 旧版の操作例

<details>
<summary>v1.4.1 · 『雷環』の制作と章別リンク / Making Raikan (11:43)</summary>

[![Watch the full FURU Animation Studio guide on YouTube / FURU Animation Studio 全機能ガイドをYouTubeで再生（『雷環』・11分43秒）](assets/guide/youtube-full-guide.png)](https://www.youtube.com/watch?v=gy6XDUN93No)

**[Watch the full guide on YouTube / 全機能ガイドを再生](https://www.youtube.com/watch?v=gy6XDUN93No)**

Follow the sword fight in *Raikan* from the original artwork to the camera move. The YouTube guide was recorded with v1.4.1. / 『雷環』の剣士が交差する場面を例に、原画からカメラの動きを決めるまでを解説します。YouTube版はv1.4.1で収録しました。

| [01:26 · Manga and dialogue / 漫画と台詞](https://www.youtube.com/watch?v=gy6XDUN93No&t=86s) | [02:13 · Voices and timing / 声と間](https://www.youtube.com/watch?v=gy6XDUN93No&t=133s) | [08:12 · 3D camera / 3Dカメラ](https://www.youtube.com/watch?v=gy6XDUN93No&t=492s) |
|:---:|:---:|:---:|
| [![Import pages and dialogue / 漫画と台詞の読み込み](assets/guide/guide-manga.jpg)](https://www.youtube.com/watch?v=gy6XDUN93No&t=86s) | [![Choose a voice and adjust pauses / 声の選択と台詞の間](assets/guide/guide-voice.jpg)](https://www.youtube.com/watch?v=gy6XDUN93No&t=133s) | [![Move the camera in Three.js / Three.jsでカメラを動かす](assets/guide/guide-camera.jpg)](https://www.youtube.com/watch?v=gy6XDUN93No&t=492s) |

[05:28 · OP and music videos / OP・MVと曲作り](https://www.youtube.com/watch?v=gy6XDUN93No&t=328s)　·　[09:17 · Export for other video tools / 他の動画AI用に資料を保存](https://www.youtube.com/watch?v=gy6XDUN93No&t=557s)　·　[11:12 · MCP and skills / MCPと制作スキル](https://www.youtube.com/watch?v=gy6XDUN93No&t=672s)

</details>

## Anime opening music video / 作例　はみだせ！

<p><a href="https://www.youtube.com/watch?v=pQdQaXCT3Xs"><img src="assets/guide/super-furu-opening.jpg" alt="Watch the Super FURU AI 4-koma System opening music video on YouTube / Super FURU AI 4-koma SystemのアニメOP『はみだせ！』をYouTubeで観る"><br>▶ Watch the 54-second opening music video on YouTube / 54秒のアニメOP『はみだせ！』をYouTubeで観る</a></p>

Five characters from FURU’s manga appear in this opening music video for Super FURU AI 4-koma System. The animation was made with MiniMax H3 and the song with ACE-Step. / FURUの漫画に登場する5人による、Super FURU AI 4-koma SystemのアニメOP風ミュージックビデオです。映像はMiniMax H3、楽曲はACE-Stepで制作しました。

## The City Remembers Voices (sample film) / 作例　街が、声を覚える。

<p><a href="https://www.youtube.com/watch?v=ZAGqyrKSq_s"><img src="assets/guide/the-city-remembers-voices-youtube.png" alt="YouTube thumbnail for The City Remembers Voices / 『街が、声を覚える。』のYouTubeサムネイル"><br>▶ Watch the full animated horror short The City Remembers Voices on YouTube (67.5 seconds, by FURU) / 短編ホラーアニメ『街が、声を覚える。』本編をYouTubeで観る（67.5秒・作／FURU）</a></p>

<p><a href="https://www.youtube.com/watch?v=WMRwHJHddio&amp;t=334s"><img src="https://i.ytimg.com/vi/WMRwHJHddio/mqdefault.jpg" width="256" alt="YouTube thumbnail for the guide containing the excerpt / 抜粋を収録した解説のYouTubeサムネイル"><br>▶ Watch an excerpt from The City Remembers Voices (full film 67.5 seconds, by FURU) / 短編ホラーアニメ『街が、声を覚える。』の抜粋を観る（本編67.5秒・作／FURU）</a></p>

In a flooded underground station, a sister and brother take refuge in the broadcast booth. Listen for the metallic rattle of the cart, the splash underfoot, and the change in the voice through the microphone. The original manga has a title page and five story pages. The film uses MiniMax H3 for animation, Gemini TTS for voices, and ACE-Step for music. Contains horror imagery. / 水に沈んだ地下駅で、姉と弟が逃げ込んだのは放送室。台車の金属音、足元の水しぶき、マイクを通した声の違いに耳を澄ませてください。原作は扉絵と本文5ページです。映像はMiniMax H3、声はGemini TTS、作例の音楽はACE-Stepで制作しました。ホラー表現を含みます。

## Quick start at a glance / クイックスタート

Review the [Flash terms](LICENSE-ACE-Music.txt) before installing the model separately. Use Update.cmd to check the runtime and update Flash. Existing ACE-Step scores remain available. The optional local image review needs a vision model named studio-vision on port 1235. Review checks are enabled by default. Unknown findings are left for manual review. One local retake can be saved separately from the original. / モデルを別途導入する前に、上記のFlashの利用規約を確認してください。`Update.cmd` で実行環境を点検し、Flashを更新できます。既存のACE-Stepの劇伴は引き続き使えます。任意のローカル画像検査にはポート1235の `studio-vision` が必要です。検査は初期設定で有効です。判断できない箇所は目視確認に回し、ローカル修正候補1件を元動画と別に保存できます。

FURU Animation Studio turns manga into animated scenes with dialogue, music and sound effects. It runs locally on Windows 11 with Ubuntu on WSL2 and an NVIDIA GPU. Automatic planning uses Gemini or OpenAI. Charges for key art and speech depend on the OpenAI or Google services you select. Only process material you are allowed to share with the selected providers. / FURU Animation Studioは漫画を、台詞・音楽・効果音を含むアニメにするアプリです。Windows 11、WSL2のUbuntu、NVIDIA GPUでローカル動作します。自動シナリオにはOpenAIを使います。原画と音声は選択したOpenAIやGoogleのAPIに応じて料金がかかります。選んだ提供先に送信する権利がある素材だけを処理してください。

1. On Windows, begin with `start.bat` and follow the setup prompts above for any missing prerequisites. Allow 4 logical CPUs, 32 GiB RAM, 12 GiB VRAM and 20 GiB of free space after installation. Recommended figures are 8 threads, 64 GiB RAM, 16 GiB VRAM and 60 GiB free after installation. / Windowsでは `start.bat` から始め、不足する実行環境は上記の手順に沿って導入します。通常の目安は論理CPU 4、RAM 32 GiB、VRAM 12 GiB、導入後の空き容量20 GiBです。快適に使う目安は8スレッド、RAM 64 GiB、VRAM 16 GiB、導入後の空き容量60 GiBです。
2. Run `Start.cmd`. For setup only, use `Setup.cmd`. Check space for approximately 40.5 GB of video models, 18 GiB for Flash (example configuration) and 25 GB for a new environment. Use the setup prompt or the settings panel for ComfyUI, required custom nodes, H3, [ACE Music](https://acemusic.ai) v1 Flash and AnimeSharpV2. Check the local prompt and verification services before rendering. / `Start.cmd` を実行します。準備だけ行う場合は `Setup.cmd` を使えます。映像モデル約40.5 GB、Flashの構成例18 GiB、新規環境25 GBの空きを確認します。ComfyUI、必要ノード、H3、ACE Music v1 Flash、AnimeSharpV2はセットアップ画面または設定から導入します。生成前にローカルのプロンプトと検査のサービスを確認します。
3. Connect the selected APIs and drop the cover and pages together. In おまかせ, select シナリオ自動作成 to prepare an editable plan. Review the providers and costs before selecting 動画作成. Automatic planning and new voice previews also incur charges. You can change individual shots before rendering. Sound effects start enabled. / 選択した工程に必要なAPIを接続し、表紙と本文をまとめてドロップします。「おまかせ」で「シナリオ自動作成」を選び、編集できる台本を作ります。「動画作成」を押す前に送信先と費用を確認してください。シナリオ自動作成や試聴用の音声の新規生成にも料金がかかります。生成前にカットごとの調整が可能です。効果音は初期設定で有効です。
4. Save the MP4, thumbnail and editable JSON separately. The JSON includes artwork. Keep it private. Read the [setup guide](SETUP-AND-EDITING.md) and [illustrated manual](manual.pdf) for details. / MP4、サムネイル、編集用JSONを個別に保存します。JSONには原稿が含まれるため公開せずに保管してください。詳しくは上記リンクの導入ガイドと画像付きマニュアルを参照してください。


## AI Manga Creative Suite / アプリとワークフロー一覧

[Overview / シリーズ総合案内](https://note.com/happy_duck780/n/nbdf826604ce7)

| Tool / ツール | Role / 役割 | Repository and guide / 配布元と使い方 |
| --- | --- | --- |
| Super FURU AI 4-koma System / Super FURU AI 4コマシステム | AI 4-panel manga generation / AI 4コマ漫画生成 | [nano-banana-pro](https://github.com/FURUYAN1234/nano-banana-pro) · [Guide / 解説](https://note.com/happy_duck780/n/ndf063558c1f5) |
| Story Maker | Story and plot generation / 物語・プロット生成 | [story-maker](https://github.com/FURUYAN1234/story-maker) · [Guide / 解説](https://note.com/happy_duck780/n/nd3d972922868) |
| AI Character Sheet Maker / AIキャラクターシートメーカー | Character reference generation / キャラクター資料生成 | [character-sheet-maker](https://github.com/FURUYAN1234/character-sheet-maker) · [Guide / 解説](https://note.com/happy_duck780/n/neccbebd7d957) |
| AI Comic Translation Tool / AI漫画翻訳ツール | Manga translation and regeneration / 漫画翻訳・再生成 | [comic-translation](https://github.com/FURUYAN1234/comic-translation) · [Guide / 解説](https://note.com/happy_duck780/n/ne462dfc55ec8) |
| 360° AI Panorama Generator / 360度AIパノラマ生成ツール | 360-degree background generation / 360度背景生成 | [panoforge](https://github.com/FURUYAN1234/panoforge) · [Guide / 解説](https://note.com/happy_duck780/n/nb53b121fef88) |
| AI Voice Comic Maker / AI音声コミックメーカー | Voice comic video generation / フルボイス動画化 | [ai-voice-comic-maker](https://github.com/FURUYAN1234/ai-voice-comic-maker) · [Guide / 解説](https://note.com/happy_duck780/n/ndc6533c1512f) |
| Monogatari Buzz Maker / 物語バズメーカー | Trend research and creative planning / トレンド調査・創作企画 | [viral-radar](https://github.com/FURUYAN1234/viral-radar) · [Guide / 解説](https://note.com/happy_duck780/n/ncc593101d77f) |
| Narration Video Maker / ナレーション動画メーカー | Video generation with narration, subtitles, and BGM / ナレーション・字幕・BGM付き動画生成 | [gemini-narration-studio](https://github.com/FURUYAN1234/gemini-narration-studio) · [Guide / 解説](https://note.com/happy_duck780/n/n97d49c1c98b1) |
| AI Image Bridge / クリスタ用AI画像編集プラグイン | Edit CLIP STUDIO PAINT layers with AI / クリスタのレイヤーをAIで編集 | [GitHub](https://github.com/FURUYAN1234/ai-image-bridge) · [Guide / 解説](https://note.com/happy_duck780/n/n6747a089fce7) |
| MiniMax H3 Video / MiniMax H3動画生成 | T2V, I2V and Ref2V workflows / 文章・開始画像・参照画像から動画生成 | [GitHub](https://github.com/FURUYAN1234/comfyui-h3-workflows) · [Guide / 解説](https://note.com/happy_duck780/n/n15e732b3147b) |
| MiniMax H3 MV / MiniMax H3ミュージックビデオ | Music videos from completed songs / 完成曲からMV制作 | [GitHub](https://github.com/FURUYAN1234/comfyui-h3-workflows) · [Guide / 解説](https://note.com/happy_duck780/n/ne8a84cb6db37) |
| KomaOrbit / 一枚絵から3D構図を探すツール | Explore viewpoints and export images / 視点の調整・画像出力 | [GitHub](https://github.com/FURUYAN1234/comfyui-h3-workflows) · [Guide / 解説](https://note.com/happy_duck780/n/n3f68482d5edd) |
| Long Video AnimeSharp Upscaler / 長尺動画AnimeSharpアップスケーラー | Video upscaling with audio retention / 音声を保持して動画を拡大 | [GitHub](https://github.com/FURUYAN1234/comfyui-long-video-upscaler) · [Guide / 解説](https://note.com/happy_duck780/n/n0f190160e307) |
| Japanese Song Creation / 日本語おまかせ作曲（LM Studio × YuE2） | Lyrics and song creation / 歌詞・歌の制作 | [GitHub](https://github.com/FURUYAN1234/ComfyUI-YuE2-Japanese) · [Guide / 解説](https://note.com/happy_duck780/n/n57df44cf7fd2) |
| Japanese Narration / 日本語おまかせナレーション | Voice consultation and speech synthesis / 声の相談・音声生成 | [GitHub](https://github.com/FURUYAN1234/ComfyUI-Local-Narration-Japanese) · [Guide / 解説](https://note.com/happy_duck780/n/nda7ed302d544) |
| MangaScreen JP / 日本語操作・原寸出力対応版 | Manga lines, fills and screentones / 漫画の線画・ベタ・網点処理 | [GitHub](https://github.com/FURUYAN1234/ComfyUI-MangaScreen-JP) · [Guide / 解説](https://note.com/happy_duck780/n/n5c89a250fb82) |
| AI Usage / 残量（旧：Codex Usage） | Windows AI usage overlay (Codex, Antigravity, Claude, Muse Code) / Codex・Antigravity・Claude・Muse Codeの残量表示ツール | [GitHub / ソースコード](https://github.com/FURUYAN1234/codex-usage-overlay) · [Guide / 解説](https://note.com/happy_duck780/n/n98e53f17d74a) |
| Local Handoff MCP / ローカルの作業引き継ぎ | Resume work between Codex and Antigravity in the same project folder / 同じ作業フォルダーでCodexとAntigravityの作業を引き継ぐ | [GitHub](https://github.com/FURUYAN1234/local-handoff-mcp) · [Guide / 解説](https://note.com/happy_duck780/n/n806c7bc6de94) |
| AI Tracer Nazori-kun / AIトレーサー なぞり君 | Replay inking and original-color fills in a browser / ブラウザーでペン入れと元色の彩色を再生 | [GitHub](https://github.com/FURUYAN1234/ai-tracer-nazori-kun) · [Guide / 解説](https://note.com/happy_duck780/n/n75301de9493a) |
| CLIP Drop / 習作・ベータ版 | Extract vector strokes and export PSD / CLIP原稿の線をSVGに抽出しPSDを保存 | [GitHub](https://github.com/FURUYAN1234/clip-drop) · [Guide / 解説](https://note.com/happy_duck780/n/n8a38199a75db) |
| FURU Voice Lens | Two-model speaker comparison / 2モデルによる声紋照合 | [GitHub](https://github.com/FURUYAN1234/furu-voice-lens) · [Guide / 解説](https://note.com/happy_duck780/n/n500688eb2cb5) |


### FURU Terminal Tidy / Windowsの補助窓を整理

Keep quiet helper consoles in the notification area while jobs continue. / 実行中の処理を止めずに、静かな補助窓を通知領域に収納できます。

[GitHub](https://github.com/FURUYAN1234/furu-terminal-tidy) · [Guide and experiment / 使い方と実験](https://note.com/happy_duck780/n/n77bd4ec04e70)
