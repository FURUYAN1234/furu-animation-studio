# FURU Animation Studio　導入と詳細調整

## Story and music in v1.9.0 / シナリオと高音質の曲を作る

**Choosing a script model.** Choose Gemini 4 Carbon, Gemini 4 Neon or GPT-6.3 Astra in the scenario selector. A new session starts with Carbon when Gemini is registered. With OpenAI alone, it uses Astra. With one provider, planning, speech and AI redraws use that provider. Direct references, imported tracks and separate motion settings are preserved. Check the selected service before sending pages, dialogue or images. These calls can incur charges. A failed request does not trigger a switch. / **シナリオを選ぶ**　「シナリオ・企画のAI」でGemini 4 Carbon、Gemini 4 Neon、GPT-6.3 Astraを選べます。Geminiがあれば初期値はCarbon、OpenAIだけならAstraです。片方だけ登録した場合、台本・音声・原画の描き直しはそのサービスに揃います。原稿の直接参照、取り込み音源、動画生成の指定は維持します。送信前に原稿・台詞・画像の送信先と費用を確認してください。失敗時に別のサービスへ自動送信しません。

**Music quality.** Prepare ComfyUI and its Python environment. Under Environment and API settings, review the [ACE Music terms](LICENSE-ACE-Music.txt) and select the high-quality installer. It verifies two model files (about 18.4 GB combined) and installs a separate ComfyUI 0.50.0 runtime and audio libraries. Allow additional disk space for these and temporary files. Keep the standard Flash CLI for a smaller additional download when it is already installed. Choose high quality in the BGM engine or the OP/MV and short song controls. ACE Music v1 Flash composes the song. YuE2 renders the same audio codes to a 48 kHz, 24-bit stereo WAV. The video export encodes its own audio. The production skill defaults to high quality for new local music. Existing selections and imported WAVs take priority. / **曲の音質を選ぶ**　ComfyUIとそのPython環境を準備し、「環境・API設定」で[ACE Musicの利用条件](LICENSE-ACE-Music.txt)を確認して「高音質を導入・再開」を押します。モデル2点で約18.4 GB、別途ComfyUI 0.50.0の専用環境、音楽用ライブラリと作業用の空き容量が必要です。導入済みの標準Flashをそのまま使うこともできます。漫画・予告編のBGM欄、またはOP・MVや縦型ショートの曲の「音質」で高音質を選びます。ACE Music v1 Flashで作曲し、YuE2で48 kHz・24 bitステレオのWAVにします。動画への書き出し時には音声を再エンコードします。制作スキルで新しくローカル生成する曲は高音質が初期案です。指定済みの音源や取り込んだWAVを優先します。

**Example.** For a short ballad, choose vocals, enter your own lyrics and leave room for the intro and last chord. The requested length is a limit. Listen through the ending. If the last line is missing, increase the length. The end warning checks the last 120 ms for sustained energy and cannot verify lyrics. In MCP use `studio_environment` to check `yue2.ready`, then `musicEngine: "yue2"` for `studio_mv_score` or `studio_propose`. Choose `flash` for standard quality. / **歌入りの例**　バラードなら「歌入り」を選び、歌詞を入れて前奏と余韻を含めた秒数を指定します。秒数は上限です。最後の一行まで聴き、途中で切れたら秒数を増やします。終端の注意表示は末尾120ミリ秒の音量が基準で、歌詞の一致は判定しません。MCPでは `studio_environment` の `yue2.ready` を確認し、`studio_mv_score` または `studio_propose` に `musicEngine: "yue2"` を指定します。標準は `flash` です。

Gemini alone uses Nano Banana 3 for title artwork and Gemini TTS for spoken lines. Review the resulting transparency and pronunciation. / Geminiだけを登録したときは題字にNano Banana 3、台詞にGemini TTSを使います。透過と発音を確認してください。

## 音声と原画の選び方（1.9.0）

「台本・音声・原画」で漫画・予告編の生成先を選びます。新しい作品の動画は **MiniMax H3** が初期設定です。Museにキーを登録していても、動画生成で「自動」「Muse」「試作後にMuse」を指定するまで使いません。

| 設定 | 台詞・語り | 原画 |
|---|---|---|
| 標準 | Gemini TTS | カットの原画指定を維持 |
| OpenAI優先 | OpenAI Realtime | 描き直すカットをGPT Imageに変更 |
| カスタム | 基本音声と話者ごとの選択 | カット指定・Nano Banana・GPT Image |

漫画の直接参照はどの設定でも維持します。自動台本は選択したシナリオAIを使います。手動で編集するか、CodexからMCPで台本を提案する方法もあります。声を変えるときは「カスタム」で対象の話者を選び、声と演技指示を設定して「この台詞」で試聴します。同じ話者の全カットに声を反映します。初回生成は有料です。声の響きや読みが異なるため、変更後は作品を通して確認してください。

APIの上限や通信障害に遭遇したら、まず送信済みの結果を確認します。別の提供元への切替は手動です。APIに送る内容と費用を確認してから生成します。GPUのメモリ不足時にはMuseも選べますが、書き出しや高画質化にはローカル処理が残ります。

**音楽と効果音**　通常はACEと内蔵効果音を使います。CodexのSoundプラグインで作成した曲や効果音は「SoundなどのWAVを使う」から取り込みます。StudioからSoundを直接呼ぶ機能はありません。BGMと効果音のそれぞれを有効にし、モノラルまたはステレオのPCM WAVを指定してください。各ファイルを冒頭から一度だけ再生し、映像の終わりで終了します。素材は同じStudio内のIDで参照します。別のPCでは取り込み直してください。OP・MVと縦型ショートでは「基準の曲」と「台詞用の声をOpenAIで作成」を使えます。

## Choosing a voice and image provider in 1.9.0

New projects start with local MiniMax H3. Choosing Auto explicitly allows a registered Muse account to be used. The manga and trailer editor offers Standard (Gemini voices and the existing shot art), OpenAI first (Realtime voices and GPT Image redraws) and Custom (voice per speaker and art by project or shot). All modes preserve direct panel references. Automatic storyboards use the selected scenario model. You can edit manually or review a proposal from Codex over MCP.

Preview one line before rendering. A voice choice applies to every cut with the same speaker name. Check pronunciation and acting after a change. Review the providers and charges before submitting. When a quota, network or GPU error occurs, check any accepted job before choosing another provider. Studio never changes a cast member's voice in response to an error.

ACE and the built-in sound effects remain available. To replace either track, create audio separately with the Sound plugin and import mono or stereo PCM WAV. Each enabled track plays once from the beginning and ends with the video. The editor stores asset IDs locally. Import the files again when moving a project. For MV and vertical shorts, load a master track and use the paid Realtime dialogue action for speech.

## Meta Muse Video 2 のAPIキーを準備する

MiniMax H3だけで映像を作る場合は、Metaの登録を省略して「MiniMax H3 のみ」を選べます。

1. Meta Model APIの利用権限があるアカウントで[API keys](https://dev.meta.ai/api-keys)を開きます。「Create API key」を選び、用途が分かる名前を付けて発行します。コピーしたキーは安全に保管し、原稿・画面写真・共有ファイルには含めないでください。[Metaのキー発行手順](https://dev.meta.ai/help/api-keys/create-api-key)
2. 下の手順で登録すると、Studioはモデル一覧（GET https://api.meta.ai/v1/models）に muse-video-2.0 があるか確認します。ここでは動画を生成しません。登録できないときはキーの発行元チームとモデルの利用権限を確認してください。
3. 「自動」での有料送信を含め、生成（POST https://api.meta.ai/v1/videos）の前に[料金と利用上限](https://dev.meta.ai/docs/pricing-rate-limits)を確認してください。4.2秒のカット2本なら、1本ずつ5秒に切り上げて合計10秒分です。接続できても生成の権限や上限で送信できないことがあります。
4. 受付後に通信が切れたら、再送の前に生成番号と処理状況を確認します。OP・MVや縦型ショートでは「受付済みのMuseクリップを再取得」に「Studioのクリップ番号」を入力し、「同じ番号で取得のみ再試行」を押します。「キーを消去」は全提供元の登録をアプリから消します。発行済みキーを失効させるにはMeta側で削除します。

## Museの接続と試作の確認

1. 「環境・API設定」の「Meta Muse API キー（任意）」にキーを入力し、「接続を確認して登録」を押します。キーは起動中のメモリに保持します。H3の映像生成だけならMetaの登録は不要です。漫画の自動台本、原画、台詞などはそれぞれOpenAIとGeminiを使います。
2. 「映像の作り方」で方式を選びます。「自動」はMuseを登録するとMetaへの有料送信になります。送信するのは原画、指示と指定した音声ガイドです。映像を端末内で作るには「MiniMax H3 のみ」を選びます。
3. 「H3 で試作 → 確認後に Muse」では、最後まで再生して演技・画角・発声のタイミングを確認します。「H3 を残して終了」で試作を使えます。有料の再生成では元の画像と演出から新しく生成します。送信の結果が不明なときは、二重送信を避けるためMetaの履歴とジョブ番号を確認します。
4. OP・MVや縦型ショートでMuseの音を使う場合は、まだ曲もカットもない状態で整数秒を指定します。曲や台詞を優先する場合はStudioの音声を選びます。字幕は台詞や歌詞のタイミングに合わせてStudio側で付けます。
5. 「Muse の画質」でAnimeSharpV2を選ぶと、720pの素材を字幕合成前に超解像処理します。モデルとGPUの準備状況を確認してください。直接生成は1カット最大30秒です。短いカットでも最低4秒分が課金されます。

## カメラの試写と動画の作り直し

「Three.js」で舞台とカメラの位置を決め、時間を動かして構図を確認します。カメラの位置と注視点を変えると回り込み、画角を変えると広角・望遠、ロールを変えると傾きを試せます。単独の3D映像は試写した設計から書き出せます。合成用の背景を確認するときは、人物の向き・足元・遮りも本番の合成映像で確認してください。

「他アプリで作り直すための資料」は初期設定でオンです。作品の完成時にWindowsの「ダウンロード」へ「作品名 - Studio」を作ります。漫画では動画（MP4）も選んでください。試作1カットは手動保存です。サムネイルの自動保存は従来どおり別に選べます。

- `01_動画` は完成MP4です。既存の同名フォルダーは連番で残ります。
- `02_プロンプト` には画像から動画を作るための共通版1本とモデル別16本と「最初に読む_貼り付け方.txt」が入ります。専用TXTがあればその1本を貼ります。専用版がないサービスや複数の演出を比較するときは `00-Common.txt` を使います。保存後の編集は他のTXTには反映されません。
- `03_参照画像` には完成動画から抜き出したPNG候補が入ります。文字や崩れのないコマを選び、利用先で対応する枚数と尺を確認してください。
- `00_使い方.txt` で画像と時刻を確認できます。例として変更希望に「赤い剣士の刀は最初から最後まで一本」と入力し、完成済みの動画からもう一度保存すると、新しい資料一式で試せます。動画の再生成も外部サービスへの自動送信もありません。

資料は保存済みの構図・動作やカット名を基にした下書きです。映像をAIで再解析する機能ではありません。変更希望は480文字まで。リンクや認証情報を入れないでください。保存に失敗した場合は空き容量・書き込み権限と入力を確認して保存を再試行してください。

### Geminiに貼るならどれを選ぶか

Geminiアプリの「動画を作成」でGemini Omni 1.2 Flashを使う場合は、12-Gemini-Omni.txtを選びます。横長にしたい場合は横長のPNGを選び、まず1枚で試します。画像は最大5枚です。画像を入れると、その画像の縦横比が初期値になります。通常は3～10秒、Google AI Ultraは最長15秒です。音声も一緒に作るよう本文で指示します。日本語の指定歌詞を歌える前提は置きません。

[Google Flow](https://support.google.com/flow/answer/16352836?hl=ja)など複数のモデルを選べる画面では、選択中のモデル名を先に確認します。Omni Flash 1.2なら12、Veo 3.1なら04の文章を基に、画面で選べる秒数に合わせます。サービス名が同じでも、モデルによって設定が変わります。

### 文章と画像だけで、どこまで引き継げるか

画像と本文をそのまま動画生成に使えるモードを選びます。11番は欠番です。12番以降は旧版と同じ番号です。共通版は画像から動画を作れる他のサービスで使います。

「同じ場面をもう少し遠くから撮りたい」ときは、まず画像と動きだけで試せます。会話を聞かせたい場合は「声」か「声＋字幕」、曲に合わせて人物に歌わせたい場合は「歌＋伴奏」の行を選んでください。

表はStudioがTXTに書き出す内容です。画像の枚数は今回の推奨入力で、各社が受け付ける最大枚数とは限りません。「映像」は構図と動きに絞ります。「—」の欄には音楽の指示を入れません。追加の音源、演技動画、別工程が必要な機能や、対応を確認できなかった指示も省きます。

たとえばKlingやH3で字幕を有効にし、「待って。」と一人が言う場面なら、話す人だけ口を動かし、発話に合わせて「待って。」を出すよう指定します。語りは画面内の人の口を動かしません。字幕オフの指定は保ちます。短い囁きはMuse用の文から外します。

台詞がある区間では声を優先し、伴奏を付けられる場合は小さくするよう頼みます。元の設定が無音なら新しいBGMは指定しません。歌が場面を盛り上げる役割なら、声質や曲調を優先します。歌い手が映る場面や時間指定の歌詞字幕がある作品では、歌唱対応のモードで尺に収まる歌詞を使います。たとえばMuseでは、画像を添付した順に @Image1 から役割を指定します。登場人物が歌わない場面なら「画面外の歌」と書き、歌詞字幕は依頼しません。日本語の歌詞そのものが重要なら、生成された音声を原文と聞き比べてください。歌声が聞こえるよう伴奏を控えめにする希望を添えます。画面外の歌に登場人物が口を合わせることは避けます。歌唱を指示しない版では歌詞も歌詞字幕も省きます。伴奏の音量や停止時刻を数値どおりに固定できるとは限りません。原曲や声そのものの再現、音源からの文字起こしは行いません。

台詞や歌が入る設定でも、文字が欠けたり、題字や作者名が別の字になったりすることがあります。題字や台詞字幕を依頼するのは01・02・10です。歌詞字幕は10で歌詞がある場合に限ります。Muse Video 2では、題字を引用符で囲み、表示する場所を指定します。長い作品では冒頭の短い場面から試し、続きは対応する画像とその場面の指示に切り替えます。

## 初回の準備

Windows 11で配布ZIPを展開し、`start.bat` を実行します。最初にCPU、メモリ、NVIDIA GPUと空き容量を点検します。環境が足りない場合はNode.js 22以降、WSL2、Ubuntu 24.04 LTSの導入を案内します。GPUドライバーはWindows Updateで機器IDの一致するNVIDIAパッケージを確認します。管理者の確認や再起動の案内に従い、Ubuntuの初回ユーザー設定が表示された場合は完了してから起動を続けます。

`start.bat` は `Start.cmd` を呼び出します。追加のモデルを導入する場合は取得量を確認し、y を入力します。準備だけ行う場合は `Setup.cmd`、確認だけの場合は `start.bat --check` が使えます。Ubuntuを手動で準備する場合はPython 3.12、python3-venv、FFmpeg、ffprobe、日本語フォントを用意します。StudioのPython環境は既存のものを確認してから用意します。venvの準備に必要なensurepipがない場合は、導入済みのuvまたは別環境を指定できるpipも利用できます。後から「環境・API設定」でも次の操作を選べます。

- 「まとめて導入」で ComfyUI、追加ノード、H3、ACE Music v1 Flash、AnimeSharpV2 を準備します。新規の環境用に約25GB、映像用モデルに約40.5GB、Flashの専用環境とモデルに約18GiB（構成例）、さらに予備の空きを確保してください。実際の使用量はキャッシュとパッケージにより変わります。
- 「ComfyUI 本体と追加ノードのみ」はモデルを取得しません。「旧作品用　ComfyUI ＋ ACE-Step」は本体とACE-Stepのチェックポイントを準備し、H3用のモデルと追加ノードは取得しません。音楽はComfyUI内のACE-Step 1.5 Turboで生成します。
- 取得元は本体がGitHubの固定版、専用環境のライブラリがPyPI、5種類の追加ノードが同梱の studio-nodes.zip です。本体とノードはSHA-256を照合して展開します。大容量モデルは取得中の速度・容量・残り時間を表示し、中断後に同じ操作で再開します。依存ライブラリは処理名と経過時間を表示し、再試行時には導入済みのものを再利用します。
- 標準の保存先はUbuntuの ~/ComfyUI です。`Start.cmd` は、準備済みのComfyUIを127.0.0.1の8188番で背後起動します。停止中は「環境・API設定」の「ComfyUI を起動」も使えます。すでに同じポートでComfyUIが動いていれば、その接続を使います。既存の本体や同名ノードを置換せず、既存プロセスを再起動しません。新しいノードを既存環境に足す際は、対応した .venv と必要ライブラリが前提です。追加後の再起動は進行中のジョブが終わってから行ってください。Windows 11、LM Studio、個別の検査用モデルは別途用意します。機器に一致するドライバーがWindows Updateにない場合は、利用機器に合う公式ドライバーをWindowsに導入してください。

## 街や外部GLBの背景を描画する

「環境・API設定」の「3D制作ツール」から Blender 5.3.1、3DWorldBuilding.skill、Cinematic City Blender、Blender Anything の状態を確認できます。Blenderは3D背景の描画に使います。3DWorldBuilding.skillとCinematic City Blenderは舞台や撮影の参考資料です。Blender Anythingは対応するカットのカメラ設計を補助します。利用可能な項目を個別または一括で導入・検証・更新・修復できます。開始前に配布ファイルの容量と保存先を確認します。

- `Setup.cmd --3d-check` で状態を確認します。`Setup.cmd --3d-only` で環境を導入し、`Update.cmd --3d-only` で更新します。どちらも `--3d-repair` で修復できます。
- 「街・GLBの3D背景を作る」で街並みまたは外部GLBを選びます。街並みは配置番号と壁の崩落を指定できます。外部GLBは96 MiBまでです。テクスチャなどをファイル内に含めてください。
- 時間帯、天候、カメラ、移動距離、画角を選び、構図を試写します。本描画は1〜30秒、720pまたは1080pで、縦型も選択できます。完成後はMP4を保存するか、「現在の編集に取り込む」を押します。
- OP・MVの「3D背景とカメラ」では、曲と映像を並べた後で演出案を作ります。各カットの設計を確認して採用し、描画後は曲の同期、背景と人物の視差、足元を確認します。OpenAIの演出案は登録済みのキーと送信確認が必要です。

## OP・MVの題字と生成AIの設定

「作品名・題字」で表示位置と登場演出を設定します。「AIで描き起こす」を選ぶと、画風や希望からローカルでデザイン案を作るか、確認を経て選択したAIに提案を依頼できます。プロンプトをコピーして外部で制作することもできます。「画像生成の条件を確認」からOpenAIで画像を生成する場合、GPT Image 2.6のmediumで横1536×864または縦864×1536の透過PNGを取得します。作品名・説明・画風・採用したデザイン案と、生成用の画像を使用します。OpenAIによる提案と画像生成にはそれぞれ利用料金がかかります。

手元の透過PNGを使う場合は「透過PNGを使う」を選び、8 MiB以内の画像を登録します。生成・登録した画像は正しい文字と透過を確かめ、「この題字を使う」で採用します。カット内に設定したロゴや透過WebMと重複しないか、冒頭と末尾を再生して確認してください。

OpenAIの機能は「環境・API設定」のOpenAI APIキー欄から「接続を確認して登録」を押します。キーは動作中のStudioプロセスに保持され、「キーを消去」で解除できます。ローカルの題字提案・透過PNG登録・3D背景の描画にはAPIキーが不要です。API設定、料金の確認先、操作手順は[操作・API設定マニュアル](manual.pdf)の4・27〜30ページも参照してください。

MCPでは `studio_mv_logo` で案の作成・画像生成・透過PNGの登録を行い、採用した題字のIDを `titleLogo` に指定します。単独背景は `studio_background_create`、進捗と結果は `studio_scene_status` で確認します。既存タイムラインの3Dカットは `studio_scene_save` → 演出案 → `studio_scene_adopt` → `studio_scene_render` → `studio_scene_export` の順です。API利用や描画・書き出しの許可を画面で照合してから実行します。


## 制作

上部の「制作モード」を作品に合わせて選びます。

- **まんがアニメ化（原稿・台詞主体）**は、原稿の読順と話者・台詞を基準にします。照合したい台詞があれば、画面外の声に「［語り］」を付けて1行1発話で入力できます。
- **縦型ショート（9:16）**は、希望の秒数を入力するか、映像を読み込んでおすすめの秒数を確認します。6〜30秒に収め、横素材はカットごとに切り抜き位置を調整します。曲を使う場合は元曲の開始時刻を指定します。無音も選べます。720×1280または1080×1920で書き出します。キャッチコピーの画像は、透過WebMとして読み込み、重ねたいカットで選びます。書き出した縦画面で文字の大きさ、顔や字幕との重なりを確認してください。
- **OP・MV（曲主体）**は、先に基準の曲を入れます。映像クリップを並べ、素材の開始・終了と完成版で使う尺を決めます。「作品名」に題名を入れ、「作品名・題字」の「表示位置」で冒頭、末尾、冒頭と末尾から選びます。各区間は最長3秒で、短い曲では全体の3分の1までに縮まります。空欄や「表示しない」の場合は作品名を重ねません。専用ロゴとの二重表示を避け、試写で最初と最後を確認してください。「画面分割・タイトル・確認条件」では題字、2画面、5画面をカットごとに選べます。歌入り曲は既定で歌詞をSRT形式で入れ、実際の歌い出しに合わせます。歌詞を使わない場合は「字幕なし」を選びます。曲と映像の合計尺をそろえて書き出します。必要な映像は原画からH3で追加できます。曲の方向性や歌詞を入力して、ACE Musicで曲を新規に作れます。透過WebMのアニメーションは、取り込み後にカットの「画面分割・タイトル・確認条件」で選びます。
- **予告編・作品PV（作品の見せ場・ナレーション主体）**は、作品を読み込んで見せ場を指定します。予告専用の動くカットを3〜5本設計し、冒頭、中盤、締めの台詞と、映像に重ねる短文を作品に合わせて編集します。透過PNGの作品ロゴを最後の映像に重ねられます。作者名はクレジット欄で確認できます。

漫画をまとめてドロップし、「おまかせ」で「シナリオ自動作成」を押すと、読順に沿った台本と各項目の設定が入ります。変更は任意です。「動画作成」でそのまま有料生成を開始します。手動では「漫画から台本を自動解析」を使うか、カットを追加して自分で入力します。再解析はカットを置き換えるため、必要なら先に編集JSONを保存します。自動作成後の修正は任意です。

作者名と動画末尾のクレジットはそれぞれ任意で、新規作品ではオフです。表示する場合は該当欄をオンにし、文言を入力します。OP・MVと縦型ショートでは「作者名と末尾のクレジット（任意）」で設定します。保存済みの表示選択は引き継ぎます。

「詳細調整」では声量、話速、劇伴の音量・フェード・テンポ・生成秒数・シード、字幕の組み方や表示時刻、題名・作者・透かし、圧縮方法を変更できます。話速を変えると、音声駆動のカットの動きも作り直します。字幕のサイズは720pを基準に換算します。立体タイトルのデザインはBlender側で固定です。

### 参考画像からMVや縦型ショートの台本を作る

「キーフレームからH3映像を作る」の「撮影案とカットの設定」で、PNG・JPEG・WebPの参考画像を1〜4枚選びます。画像は1枚6 MiB、合計16 MiBまでです。原画欄の画像も企画の参考として使えます。作品の内容、守りたい要素、活かしたい部分は必要に応じて入力し、全体の尺を指定します。

「画像から企画と台本を作る」を選び、画像を送る確認に同意すると、AIが画像と依頼をもとに異なる映像案を考え、冒頭の引きと見せ場で一案を選びます。採用理由とカット台本を画面に表示し、最初のカットをH3欄に読み込みます。生成前に原画と動きが合うか確かめ、歌唱カットでは曲、歌手、開始時刻を指定します。

カットを手入力で作る場合も、尺、被写体、動き、照明、画角、撮影位置、音の合図、つなぎを調整できます。2D人物と3D背景を合成するカットでは、人物が向きを変えるタイミングと、背景の柱や床の視差が一致するように撮影します。「撮影案をMCPに渡す」で手動修正した台本をエージェントから読み直せます。

### ACE Music v1 Flash を導入する

新規作品の標準音源は [ACE Music](https://acemusic.ai) v1 Flash です。アプリ本体にモデルは含まれません。初回は Setup.cmd または「環境・API設定」で「Flash を導入・再開」を選びます。[利用規約と用途制限](LICENSE-ACE-Music.txt) を確認し、同意した場合に公式CLIとモデルを個別に取得します。利用条件には売上規模に応じた通知・別契約の規定があります。[提供元の規約](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE) をご確認ください。

「Flash の更新を確認・適用」は公式の安定版と配布物のSHA-256を照合してからセットアップとモデル取得を実行します。バージョンごとに別の領域を使い、完了後に切り替えます。モデルと専用環境の合計は一例で約18 GiBです。更新時は新旧両方の空き容量を見込んでください。旧作品のACE-Stepは「従来版」で選べます。保存済みのMP4の音は変更されません。

### 導入後に更新するとき

Update.cmd はWindowsのNode.js LTSの更新を選択でき、Ubuntu側のアプリ専用Python環境があれば依存関係を更新します。停止中のStudio管理環境では、同意後にComfyUIの依存ライブラリを更新し、足りない追加ノードを補います。既存の外部環境、同名ノード、ComfyUI本体の版は維持します。アプリ本体は新しい配布版を別フォルダーに展開してください。確認だけなら Update.cmd --check を実行します。

`Start.cmd` を再実行すると、同じ編集画面を使う起動済みのStudioを開きます。互換性のない旧版のStudioが起動中なら、新版は空いているローカルポートを使い、旧版は動作を続けます。新しいフォルダーからもう一度起動すると、新版の編集画面を開き直せます。ポートは起動バッチの表示を確認してください。既定ポートをStudio以外のアプリが使っている場合は、使用中のポートが表示されます。

### 動画を見直す

「完成後の再検査と自動修正」の11項目は標準でオンです。各カットの前半・中央・後半を原稿と並べます。人物の取り違えや分身、髪型、髪色、眼鏡、服装、小物、背景、顔や手足を自動で比べるには、LM Studioで画像対応モデルを studio-vision という識別名で読み込み、127.0.0.1 のポート1235で提供します。H3用のポート1234とは別です。画像判定は約3分を目安に打ち切り、未接続時や判断が難しい箇所は保留します。

声は配役設定と生成音声の対応、台詞は完成音声と元の波形、字幕は出力用データと発声位置を照合します。声紋による本人識別や、映像全体の字幕の文字認識は行いません。明らかな映像の不一致が複数の時点に残るときは、最初の対象1カットだけローカルで修正を試します。追加の有料APIは使いません。「元動画のこの場面へ」で再生位置を合わせ、元動画と修正候補のどちらを使うか選んでください。

## CodexとMCP

通常起動したStudioをMCPから使う場合は、登録引数を `--mcp --attach-running` にします。画面とクライアントに出る照合番号を確認し、上部の「MCP 接続」を押してください。「MCP 切断」でそのクライアントの操作を解除できます。進行中の制作やAPI接続を確認するには同じ画面を使います。独立したStudioを開く場合は `--mcp` を使い、その画面に漫画を入れます。独立した画面ごとに台本と認証を管理します。「この漫画をテンポよくアニメにして。まず台本を見せて」のように指示できます。studio_plan の brief は任意です。APIを使う解析と生成にはそれぞれ実行の許可が必要です。studio_propose の finish に変更したい項目だけを渡せます。画面で提案を採用し、studio_storyboard で反映を確認してから studio_render で生成します。


## 効果音

SEは標準オンです。動きに合わせて候補を入れ、必要な音だけ残します。カット内の位置、左右と音量を変更できます。SEをオフにすると効果音と環境音を止め、台詞とBGMは保持します。

## 完成した動画の保存先を確認する

「動画作成」のすぐ上で、動画（MP4）とサムネイル（PNG）を選びます。初期設定では両方を Windows の「ダウンロード」に自動保存します。片方だけ選択することも、両方外して手動で保存することもできます。既存の同名ファイルは上書きせず、連番を付けます。

自動保存できなかった場合は、空き容量や書き込み権限を確認し、「保存だけ再試行」を押すと失敗した分だけ保存できます。再生成は行いません。１カットの試作と修正候補は手動保存です。編集を再開するには「編集データを保存」で別途 JSON を保存してください。

## 動作からカメラと音を決める

「OP／MV」または「縦型ショート」で「キーフレームからH3映像を作る」→「撮影案とカットの設定」→「劇場アニメの演出案を組む」を開きます。演技は視線の駆け引き、全身アクションと追走、手前へ飛び出す、静かな対峙の4種類。撮り方、光と色、小物を選び、人物と周囲の動き、カメラをカットごとに直せます。ローカルの撮影案は文章です。画像解析や動画生成は別の工程です。

例えば、傘の縁から片目だけを見せて相手を誘う。手首で傘を返すとレンズの前を布が横切る。その一拍だけドラムを抜き、雨粒の向こうで目が合った瞬間にベースを戻す。動き出す理由と音が戻る瞬間を決めると、カットごとに速さを変えられます。

「曲と映像素材」で伴奏を選ぶか、ACE Musicでインストを作ります。「声に合わせて伴奏を下げる」で、曲の先頭から発話までの無音を入れた声だけの音源を選びます。話す間の下げ幅を0〜24 dBから選び、更新して試聴します。設定し直すと元の伴奏から再計算します。音源は各180秒以内、声は伴奏の長さ以内。調整は同期カットを配置する前に行います。

画面で話す人物には「声の種類」で「台詞」を選び、人物、台詞、カット開始時刻を指定します。ミックスで使った声が口の動きのガイドになります。別のガイドを選んだときはそのファイルを優先します。複数人の会話では話者ごとに同じ時間軸の声を用意してください。最後に口の開閉、語尾、音楽が戻る位置を動画で確認します。

## Direct motion, camera and sound together

In OP/MV or vertical short mode, open H3 keyframes, shot settings and the local theatrical study. Choose an exchange of glances, a full-body chase, a move toward the lens or a quiet confrontation. Edit the camera, lighting, recurring detail and action in each shot. The local study produces text. Image analysis and rendering are separate steps.

For example, a performer peeks over an umbrella and flicks it across the lens. Drop the drums as the fabric crosses the frame. Bring the bass back when the eyes meet through the rain.

Load an instrumental or generate one with ACE Music. Before placing synced shots, add a separate voice recording with leading silence aligned to the track. Set music reduction to 0–24 dB and audition the updated mix. Both inputs must fit within 180 seconds and the voice must end within the music. Each adjustment starts from the original instrumental.

Select speech and enter the speaker, line and shot start. The isolated voice guides H3 unless a separate guide is selected. For dialogue, prepare a guide per speaker on the same clock. Check the mouth, final syllables and music recovery in the finished video.

## 絵コンテから見せ場を作る（v2.0.0）

「制作スキル ZIP」から2つのスキルを導入し、制作を依頼するAIに原画と台本を渡します。例えば「二人が長く組んできたことを、台詞を増やさずに伝えて」と頼みます。相手が必要とする道具を先に差し出す芝居なら、手元を見せてから受け手の反応へつなぎます。

[創作映像スキル](skill/creative-video-direction/SKILL.md)で人物紹介、二人の掛け合い、攻防、追走、静かな芝居を場面ごとに設計できます。OP・MVとショートでは動作とカメラを撮影設定に、音の合図とつなぎを編集メモに分けます。既存の台本にも使えます。

## 3D FX · 3D演出パック（v1.10.0）

「OP・MV」→「Three.js」→「演出パック」→「追加・修復」で基本演出を追加します。場面の説明に「夜の駅、雨に濡れた水面を照らす魔法の光。ゆっくり旋回」と書き、「説明から選ぶ」を押してください。端末内の分類器が雨、魔法、発光、波・屈折、緩急を選びます。チェックを変えると手動に切り替わり、「使わない」で従来の描画に戻ります。

「立体表示」で動きを見て、構図を試写し、フルHD・24 fpsで書き出します。変更したらもう一度試写します。出力をMVやショートへ追加でき、保存した設計も開き直せます。対象は単独の3Dカットです。既存の漫画や2D素材には自動適用しません。

- 基本演出は Update.cmd --fx でも追加・修復できます。three.quarks で雨・炎・煙・火花・魔法、postprocessing で発光、Rapier で破片の衝突を描画します。波・屈折とカメラの緩急はStudio独自の実装です。
- ドミノ（Genesis）と森林（Infinigen）は同じ画面から個別に追加、または Update.cmd --fx-all で基本演出とまとめて導入できます。初回は通信と Ubuntu x86-64 側で各6 GiB以上の空きが必要です。0〜7の各パターンは初回に計算し、結果を再利用します。通常の更新では外部環境を自動取得しません。
- [利用条件・依存関係と制限](FX-NOTICE.md)を確認してください。

## 3D FX

Select OP/MV → Three.js → 演出パック. Use 追加・修復 or run Update.cmd --fx to verify and restore the bundled pack. Describe a shot, e.g. “rain, magic, neon, water, slow dolly”, and select 説明から選ぶ. Edit the suggested effects manually, preview, then render at 1080p24. Reopen the design or import the MP4 into MV or Short. Legacy shots default to off.

The pack uses three.quarks, postprocessing, Rapier, an original wave shader and camera interpolation. Optional Genesis dominoes and Infinigen trees require a network connection and 6 GiB free per installation on x86-64 Ubuntu. Install individually from the editor or use Update.cmd --fx-all. See [licenses and limitations](FX-NOTICE.md).


## MP4 finishing / MP4の仕上げ・検査

「MP4の仕上げ・検査」または `Start.cmd --install-ffmpeg-skill` で任意導入。完成した動画の黒画面・静止・音量と映像音声の長さの差を調べます。意図した静止や間は再生して判断します。音量調整版と縦動画は元のMP4を保持し、それぞれ別に保存します。

Optional ffmpeg-skill 5.6.7 runs locally after export. The launcher and editor share a per-user installation with SHA-256 verification. Check the finished file, then use separate copies for a −14 LUFS mix or 1080×1920 padded portrait output. Review timing in playback, including intentional pauses and still frames.
