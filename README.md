# FURU Animation Studio

[![FURU Animation Studio 全機能ガイドを YouTube で再生](assets/guide/animation-guide.png)](https://www.youtube.com/watch?v=WMRwHJHddio)

[▶ 全機能ガイドを再生](https://www.youtube.com/watch?v=WMRwHJHddio)　·　[画像付きの導入ガイドを読む（note）](https://note.com/happy_duck780/n/nf9a11835069c)

上の画像をクリックすると、ナレーション付きの解説が始まります。[原稿の読み込みから見る](https://www.youtube.com/watch?v=WMRwHJHddio&t=89s)　·　[声と音の調整から見る](https://www.youtube.com/watch?v=WMRwHJHddio&t=161s)　·　[完成作例を続けて見る](https://www.youtube.com/watch?v=WMRwHJHddio&t=328s)

漫画の表紙・扉絵・本文を読み込み、シナリオ、芝居、声、劇伴、効果音を編集してアニメを書き出すWindows向けのローカルアプリです。1〜24ページ、合計24カットまで。台詞の多い長編は場面ごとに分けてください。

[技術解説](TECHNICAL-JA.md) ・ [Technical paper](TECHNICAL-EN.md) ・ [操作マニュアル](manual.pdf) ・ [API設定ガイド（PDFの４ページ目）](manual.pdf#page=4) ・ [導入と詳細調整](SETUP-AND-EDITING.md)

音楽生成　[ACE Music](https://acemusic.ai) v1 Flash ・ [利用規約](LICENSE-ACE-Music.txt)

## 原稿を入れたら、ボタンは2つ

1. **シナリオ自動作成**　「おまかせ」を選び、表紙と本文をまとめてドロップします。このボタンで原稿をOpenAIに送り、読順、話者、台詞、演技、動き、声、間、BGM、SE、字幕、画質、クレジットを設定します。ここでは動画を作りません。
2. **動画作成**　シナリオ欄の上にあるボタンで開始します。おまかせではこの操作で原稿や台詞を必要なAPIに送り、生成料金が発生します。初回の環境準備とAPI登録は先に済ませてください。

カットを選ぶと、候補からの選択や自由入力で変更できます。例として、同じ登場人物の声をまとめて変更し、最後の一言だけ間を少し延ばせます。「シナリオを作り直す」は編集済みカットを置き換えるため、今の状態を残すときは先に編集データを保存します。題名や著者名が読み取れなければ非表示で進みます。チェックを入れると手入力できます。

![おまかせでシナリオを作成する](assets/guide/scene-08.jpg)

![カットごとに台詞や演出を見直す](assets/guide/scene-10.jpg)

## PC環境の目安

起動バッチとアプリの「PC環境」で項目別に確認できます。数値はWSLに割り当てた資源と保存先を基にした目安で、生成時間や動作の保証はありません。

|項目|普通の目安|快適の目安|
|---|---:|---:|
|CPU（論理スレッド）|4|8以上|
|メモリ|32 GiB|64 GiB以上|
|ビデオカード|WSLから認識できるNVIDIA GPU|同左|
|VRAM搭載量|12 GiB|16 GiB以上|
|導入後に残す空き容量|20 GiB|60 GiB以上|

「未確認」は情報を取得できない状態です。GPUが見えなければWindowsとUbuntuで nvidia-smi を確認してください。新規導入時は映像モデル約40.5 GB、Flash環境約18 GiB（例）と本体用の約25 GBも見込みます。空きVRAMが少ない場合はほかのGPU処理が終わってから試します。

![CPU、メモリ、ビデオカードと空き容量を確認する](assets/guide/scene-02.jpg)

## 最初の１カット

1. Windows 11 に Node.js 22 以降、WSL2 Ubuntu に Python 3.10 以降、venv、FFmpeg、ffprobe、日本語フォントを用意します。FFmpeg は libx264 と libass が必要です。Ubuntu のシステム Python は tarfile の data_filter 対応版を使用してください。
2. 既存の環境を使う場合はUbuntu 側で対応する ComfyUI を 127.0.0.1 のポート 8188 で起動します。既定の場所は ~/ComfyUI です。必要な追加ノードは [H3ワークフロー](https://github.com/FURUYAN1234/comfyui-h3-workflows) の構成を確認してください。MiniMaxH3LongReferenceSampler、H3SLAAttention、H3StandardPrompt、TimestampedSaveVideo などが必要です。ローカルの検査用モデルとその接続先（既定は 127.0.0.1 のポート 1234）も確認してください。
3. 展開したフォルダーで Setup.cmd を実行し、続けて Start.cmd で開きます。Ubuntu で直接実行する場合は bash setup.sh と node server.mjs の順で起動します。既定のURLは http://127.0.0.1:18748 です。 初回の取得量を確認し、導入する場合は y を入力します。起動後に「環境・API設定」からまとめて導入することもできます。
4. 「環境・API設定」で ComfyUI の接続、空き容量、不足ノードを確認します。必要なモデルを選んで取得します。既存モデルの置換は行いません。追加後にモデル一覧が変わらない場合、他のジョブが終わってから ComfyUI を再起動してください。
5. OpenAI と Gemini の両方を登録し、原稿をまとめてドロップします。「自由入力」では「最後のひと言で全員が振り返る」のように指示できます。「手動で作成・編集」では画像をドラッグして範囲を選ぶか、自動解析を使います。
6. 話者と台詞を確認し、必要なら原画を先に生成します。「このカットだけ試す」で芝居と音を確認したら、全体を書き出します。生成済みの映像や音声は条件が同じなら再利用されます。

![制作環境のセットアップ](assets/guide/scene-04.jpg)

![表紙と本文を読み込む](assets/guide/scene-07.jpg)

## 使う機能と外部送信

|工程|処理先|入力|
|---|---|---|
|おまかせのカット設計|OpenAI GPT-6.3 Astra|原稿、演出希望|
|背景、深度、レイヤー|Gemini Nano Banana 3|参照画像、原稿または中間原画、指示|
|人物原画、背景との統合|OpenAI GPT Image 2.6 Sunburst|人物の参照範囲と背景または原稿、指示|
|音声|Gemini 3.8 Flash TTS|台詞、声の指定、演技指示|
|人物の動きと劇伴|ローカルの ComfyUI、H3、ACE Music v1 Flash（旧作はACE-Stepも選択可）|参照画像、動き、楽曲の指定|
|任意の立体タイトルと最終編集|Blender、FFmpeg|タイトル、動画、字幕、音声|

外部APIは従量課金です。画像APIの利用回数はカットごとに確認できます。画像の生成は任意です。360度背景は２対１の推定パノラマから向きを選びます。深度は生成した明暗をぼかしに使い、前景モードは固定した物の裏に映像を重ねます。精密な３Ｄ復元、自動歩行経路、音素単位のリップシンクには対応していません。

## ダウンロードと保存

「動画作成」のすぐ上で、完成時に自動保存するファイルを確認します。初期設定は動画（MP4）とサムネイル（PNG）の両方で、Windowsの「ダウンロード」フォルダーに保存されます。片方だけ選ぶことも、両方外して手動保存にすることもできます。既存ファイルがあれば連番を付けます。保存に失敗したときは「保存だけ再試行」を選ぶと、失敗した分だけを再保存します。動画を作り直す必要はありません。1カットの試作と修正候補は手動保存です。

- モデル名、取得元の固定リビジョン、サイズ、SHA-256は [models.json](models.json) を参照してください。利用条件は各配布元で確認してください。重み、原稿、APIキーは同梱しません。
- H3 約40.44GB、Flash は構成により変動します。旧作専用のACE-Step は約10.03GB。Blender は任意で、WSL側のPATHになければアプリ内の data/tools に取得・展開します。ComfyUI本体と追加ノードは初回導入に対応します。OS、GPUドライバー、ローカル検査モデルは別途用意してください。
- 一時停止したファイルは .part のまま残ります。同じ対象を選ぶと続きから取得します。配布元が部分取得に応じない場合は先頭から取得します。破損した取得ファイルは .bad- 付きで隔離され、既存ファイルは保持されます。
- 初期設定はフルHD 1920×1080、軽量版は1280×720。いずれも24fps、H.264/AAC のMP4です。H3の生成解像度は通常の動画で864×480、音声駆動で1024×576、音声駆動の精細モードで1280×736です。字幕は初期設定でオン、オフにして再出力も可能です。元の絵を動かすモードと新しい原画から始めるモードがあります。
- ComfyUI/output/FURU_Animation 以下に完成動画、アプリ内 data に途中素材、台本、原稿、音声や原画のキャッシュを保存します。ComfyUIの入出力や履歴にも素材が残ります。保存した編集JSONには原稿が含まれます。キーはローカルプロセスのメモリだけに保持します。
- 同じPCを使うほかのプロセスを信頼できる環境で利用してください。ネットワークへの公開やポート転送はしないでください。長い台詞は息継ぎや話者の切り替わりに合わせて分割してください。

![動画とサムネイルの保存を指定する](assets/guide/scene-23.jpg)

## フルHDで仕上げる

「環境・API設定」の AnimeSharpV2 から [Kim2091 のモデル](https://github.com/Kim2091/Kim2091-Models) 2x-AnimeSharpV2_RPLKSR_Soft（約29.6 MB）を取得します。配布元とハッシュは models.json にあります。ComfyUI の .venv に CUDA対応PyTorch と spandrel が必要です。「書き出し画質」でフルHDを選ぶと、API生成を始める前に重みと実行環境を確認します。未導入のまま試すときは「軽量 720p」を選んでください。

通常の元映像は864×480から1728×960へ、音声駆動は1024×576から2048×1152へ各フレームを高画質化し、縦横比を保って1920×1080に合わせ、左右端をわずかに切ります。字幕・前景・立体タイトルはこの後に重ねます。高画質化の進捗はカットと処理フレーム数で表示します。途中素材は data/cache に保存し、同じ映像で字幕だけを変える場合に再利用します。以前の画質指定のない編集JSONは720pで読み込みます。超解像は推定を含むので、髪や線のちらつき、顔の輪郭を確認してください。

## 登場人物の資料・声・台詞のタイミング

- 「人物資料」で、同じ話者名の一人のカットから最大４点の参照画像をまとめます。切り抜きの一覧なので、正面や背面を新しく描く処理はありません。人物の選択範囲を直したり、別人を含むコマを除外したりできます。設定画を枠にドロップすると同じ話者で共有します。集合カットは元の配置を優先します。おまかせでは横長のアニメ原画を先に生成します。軽く試す場合は「漫画を直接参照」に変更できます。
- 作画時には漫画と人物資料が選択した画像APIに送信されます。設定画付き編集JSONも原稿と同様に取り扱ってください。キャラクター名、話し方、声の区分を確認し、各役の声を選びます。同じ話者の全カットで声と声質は共通、感情や間は各カットで指定します。手動で声の区分を「要確認」にした場合は書き出し前に選択します。試聴はGemini TTSを使い、同じ指示の音声は再利用します。
- 台詞の開始を各カットの先頭から秒で指定できます。声と字幕が同時に移動します。映像の動き方を見てから指定してください。動画の長さは台詞に合わせて延長します。台詞に合わせるモードは「話す前」と「話した後」を指定し、手動モードは秒数と開始位置を指定します。
- 線や色の安定化ではOpenCVで前後のフレームの移動を推定し、色が近い部分だけを重ねます。別カットの画像は混ぜません。動きが速い箇所で残像が気になるときはオフにできます。初回は Setup.cmd を実行してください。

![人物資料を用意する](assets/guide/scene-11.jpg)

![登場人物の声と演技を試す](assets/guide/scene-13.jpg)

## BGMと効果音

おまかせでは作品ごとに楽器とテンポを決め、台詞が聞こえるようカットごとのBGM音量を調整できます。SEは初期設定でオンです。雨の環境音と、足音、紙をめくる音、水しぶき、金属音など19種類の効果音を使えます。必要のないカットは無音のままにできます。効果音はカット内の位置、音量、左右を調整できます。SEをオフにしても声とBGMは残ります。

![効果音を動作に合わせる](assets/guide/scene-15.jpg)

![音楽を場面に合わせる](assets/guide/scene-16.jpg)

### ACE Music v1 Flash を導入する

新規作品の標準音源は [ACE Music](https://acemusic.ai) v1 Flash です。アプリ本体にモデルは含まれません。初回は Setup.cmd または「環境・API設定」で「Flash を導入・再開」を選びます。[利用規約と用途制限](LICENSE-ACE-Music.txt) を確認し、同意した場合に公式CLIとモデルを個別に取得します。利用条件には売上規模に応じた通知・別契約の規定があります。[提供元の規約](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE) をご確認ください。

「Flash の更新を確認・適用」は公式の安定版と配布物のSHA-256を照合してからセットアップとモデル取得を実行します。バージョンごとに別の領域を使い、完了後に切り替えます。モデルと専用環境の合計は一例で約18 GiBです。更新時は新旧両方の空き容量を見込んでください。旧作品のACE-Stepは「従来版」で選べます。保存済みのMP4の音は変更されません。

### 導入後に更新するとき

Update.cmd はWindowsのNode.js LTSの更新を選択でき、Ubuntu側のアプリ専用Python環境があれば依存関係を更新します。停止中のStudio管理環境では、同意後にComfyUIの依存ライブラリを更新し、足りない追加ノードを補います。既存の外部環境、同名ノード、ComfyUI本体の版は維持します。アプリ本体は新しい配布版を別フォルダーに展開してください。確認だけなら Update.cmd --check を実行します。

### 動画を見直す

「完成後の再検査と自動修正」の11項目は標準でオンです。各カットの前半・中央・後半を原稿と並べます。人物の取り違えや分身、髪型、髪色、眼鏡、服装、小物、背景、顔や手足を自動で比べるには、LM Studioで画像対応モデルを studio-vision という識別名で読み込み、127.0.0.1 のポート1235で提供します。H3用のポート1234とは別です。画像判定は約3分を目安に打ち切り、未接続時や判断が難しい箇所は保留します。

声は配役設定と生成音声の対応、台詞は完成音声と元の波形、字幕は出力用データと発声位置を照合します。声紋による本人識別や、映像全体の字幕の文字認識は行いません。明らかな映像の不一致が複数の時点に残るときは、最初の対象1カットだけローカルで修正を試します。追加の有料APIは使いません。「元動画のこの場面へ」で再生位置を合わせ、元動画と修正候補のどちらを使うか選んでください。

![完成動画の再検査](assets/guide/scene-20.jpg)

![必要なカットを再調整する](assets/guide/scene-22.jpg)

## MCP と制作スキル

MCP クライアントの stdio サーバーに node を指定し、引数に server.mjs の絶対パスと --mcp を指定してください。通常起動とポートが競合する場合は環境変数 STUDIO_PORT に空きポートを指定します。studio_status が返したURLの画面に原稿とキーを入力します。別プロセスのAPIキーや編集状態は共有されません。

- studio_environment と studio_status で機材・進捗を確認します。
- studio_storyboard で画像本体を除く編集中の情報を取得します。
- studio_plan で原稿を解析し、studio_propose で編集案を提示します。画面で反映した後に再確認してください。
- studio_render は選択カットまたは全カットを生成します。外部APIを使う操作は利用者の依頼範囲で confirmed を true にします。
- [制作スキル](skill/furu-animation-studio/SKILL.md) はフォルダーごと使用するクライアントのスキルディレクトリへ入れてください。

## 検査

Node.js で node --test を実行します。Python の依存を用意した環境で python -m unittest discover -v を実行します。これらのテストでは外部の有料生成を行いません。実際の品質は、生成した動画の動き、人物、声と背景音、字幕を再生して確認します。自動検査が実施できなかったカットは要確認として表示します。

## セリフに合わせた動画と再生

原画を作る発話カットは、ComfyUI 側に VRGDG_MiniMaxH3AudioDrive（comfyui-vrgamedevgirl）、MiniMaxH3ImageToVideo、LoadAudio 等が必要です。「環境・API設定」で不足ノードを確認してください。モデルの取得だけではカスタムノードは追加されません。台詞の音声はこのPCの ComfyUI/input にも残ります。音声駆動は専用の生成経路を使い、長尺ワークフローの自動監査は通りません。話者の口と眼の動き、ほかの人物が話し始めていないかを目視で確認してください。

おまかせでは原稿ごとにAstraが話者、芝居、発話前後の秒数を決めます。選択した声で測った台詞長に前後の間を足し、24fps単位に切り上げます。例えば1.62秒の台詞の前に0.1秒、後ろに0.22秒を置くと47フレームです。無言の場面は演出の秒数を使います。H3の内部フレーム単位に合わせた余分な末尾は書き出しに含めません。漫画の直接参照と、口の動きで後付けを選んだカットは音声駆動になりません。

冒頭の題名の初期値は3.7秒、最後の透かしの初期値は2.15秒。「詳細調整」で変更できます。立体タイトルの使用時は通常の題名を重ねません。透かしは空欄で消せます。
別ブラウザーで再生する場合は、このフォルダーで `node player.mjs 実行ID` を実行します。実行IDは完成した anime.mp4 が入るフォルダー名です。複数指定は空白区切りで、起動中の同じPCでのみリンクを利用できます。

## タイトルとサムネイル

「動画の冒頭　タイトルと作者名」で題名と作者名を入力します。表示をオンにすると、左上に題名、その下に作者名を表示します。作者名は未入力なら表示しません。片方だけを残せます。「動画の最後」にある右下のウォーターマークも独立して切り替えられます。オフにしても入力した文字は編集JSONに残ります。

「サムネイル PNG」で使用するカットを選びます。その冒頭に同じタイトルと作者名を入れ、下部の説明は2行まで編集できます。説明全体をオフにするか、不要な行を空欄にします。書き出し後はMP4の横にある「サムネイルを保存」から取得できます。保存先のファイル名は thumbnail.png です。 「動画末尾の文言を2行目にコピー」はサムネイル用の欄だけを更新します。コピー後は別々に変更できます。

![タイトル・作者名とエンディングの透かしを設定する](assets/guide/scene-17.jpg)

## 台詞のあるカットを仕上げる

- 「画面内の文字」は字幕と別に表示します。スマホの投稿などは見出しと本文を各32文字まで入力してください。左側に重なるため、演技の指示では左に余白を取ります。
- 原画・台詞を保って動きだけを直すには、シードと「動き・カメラ」を維持し「動きの再指定」に新しい演技を入力します。空欄に戻すと元の指示を使います。
- 細い髪や服の柄が重要なカットは、描き直した原画と音声で口を動かす設定で「精細モード」をオンにします。1536×864の原画を中間処理で縮小せずに渡し、H3で生成した映像を上下8ピクセルずつ切って16対9に整えます。フルHDではさらにAnimeSharpV2で2倍に処理します。時間とGPUメモリの使用量が増えます。細部の再現にはカットごとに差があります。


## 作例　街が、声を覚える。

[▶ 短編ホラーアニメ『街が、声を覚える。』本編をYouTubeで観る（67.5秒・作／FURU）](https://www.youtube.com/watch?v=ZAGqyrKSq_s)

[▶ 短編ホラーアニメ『街が、声を覚える。』本編をXで観る（67.5秒・作／FURU）](https://x.com/FURUYAN123456/status/2132059499527590116)

[▶ 短編ホラーアニメ『街が、声を覚える。』の抜粋を観る（本編67.5秒・作／FURU）](https://www.youtube.com/watch?v=WMRwHJHddio&t=334s)

水に沈んだ地下駅で、姉と弟が逃げ込んだのは放送室。台車の金属音、足元の水しぶき、マイクを通した声の違いに耳を澄ませてください。原作は扉絵と本文5ページです。映像はMiniMax H3、声はGemini TTS、作例の音楽はACE-Stepで制作しました。ホラー表現を含みます。

## English quick start

Review the [Flash terms](LICENSE-ACE-Music.txt) before installing the model separately. Use Update.cmd to check the runtime and update Flash. Existing ACE-Step scores remain available. The optional local image review needs a vision model named studio-vision on port 1235. Review checks are enabled by default. Unknown findings are left for manual review. One local retake can be saved separately from the original.

FURU Animation Studio turns manga into animated scenes with dialogue, music and sound effects. It runs locally on Windows 11 with Ubuntu on WSL2 and an NVIDIA GPU. Story planning, key art and speech use paid OpenAI and Google APIs. Only process material you are allowed to share with the selected providers.

1. Install Node.js 22 or later on Windows. Prepare Python with venv, FFmpeg with libx264 and libass, ffprobe, Japanese fonts and compatible GPU drivers in Ubuntu. Allow 4 logical CPUs, 32 GiB RAM, 12 GiB VRAM and 20 GiB of free space after installation. Recommended figures are 8 threads, 64 GiB RAM, 16 GiB VRAM and 60 GiB free after installation.
2. Run Setup.cmd and Start.cmd. Check space for approximately 40.5 GB of video models, 18 GiB for Flash (example configuration) and 25 GB for a new environment. Use the setup prompt or the settings panel for ComfyUI, required custom nodes, H3, [ACE Music](https://acemusic.ai) v1 Flash and AnimeSharpV2. Check the local prompt and verification services before rendering.
3. Connect both APIs and drop the cover and pages together. In おまかせ, select シナリオ自動作成 to prepare an editable plan. Select 動画作成 to start paid generation. You can change individual shots before rendering. Sound effects start enabled.
4. Save the MP4, thumbnail and editable JSON separately. The JSON includes artwork. Keep it private. Read the [setup guide](SETUP-AND-EDITING.md) and [illustrated manual](manual.pdf) for details.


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
| Codex Usage / Codex 残量 | Windows usage overlay / Windows用の利用枠表示ツール | [GitHub / ソースコード](https://github.com/FURUYAN1234/codex-usage-overlay) · [Guide / 解説](https://note.com/happy_duck780/n/n98e53f17d74a) |
| Local Handoff MCP / ローカルの作業引き継ぎ | Resume work between Codex and Antigravity in the same project folder / 同じ作業フォルダーでCodexとAntigravityの作業を引き継ぐ | [GitHub](https://github.com/FURUYAN1234/local-handoff-mcp) · [Guide / 解説](https://note.com/happy_duck780/n/n806c7bc6de94) |
| AI Tracer Nazori-kun / AIトレーサー なぞり君 | Replay inking and original-color fills in a browser / ブラウザーでペン入れと元色の彩色を再生 | [GitHub](https://github.com/FURUYAN1234/ai-tracer-nazori-kun) · [Guide / 解説](https://note.com/happy_duck780/n/n75301de9493a) |
| CLIP Drop / 習作・ベータ版 | Extract vector strokes and export PSD / CLIP原稿の線をSVGに抽出しPSDを保存 | [GitHub](https://github.com/FURUYAN1234/clip-drop) · [Guide / 解説](https://note.com/happy_duck780/n/n8a38199a75db) |
