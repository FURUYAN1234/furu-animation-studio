from argparse import ArgumentParser
from io import BytesIO
from pathlib import Path
import subprocess

import pymupdf
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

PAGES = [
    ("3D SETUP", "3D制作ツールを準備する", [
        ("環境・API設定 → 3D制作ツール", "導入状況と取得量を見て、必要な項目を個別に導入します。", "利用可能な項目を一括導入・更新・修復することもできます。", "配布ファイルと保存先を確認してから実行します。"),
        ("Blender 5.3.1", "Ubuntu側の描画環境です。街並みやGLBの背景を動画にします。", "Studio専用領域を使い、既存のBlender環境とは独立して管理します。"),
        ("背景制作の補助ツール", "3DWorldBuilding.skill は街の舞台づくりの参考資料です。", "Cinematic City Blender は街の撮影とカメラ演出の参考資料です。", "Blender Anything は対応するカットのカメラ設計に利用します。"),
        ("コマンドから確認する", "Setup.cmd --3d-check で導入状況を検証します。", "Setup.cmd --3d-only で導入、Update.cmd --3d-only で更新します。", "破損が疑われる場合は --3d-repair で修復を選べます。"),
    ]),
    ("3D BACKGROUND", "街や外部GLBを背景動画にする", [
        ("街・GLBの3D背景を作る", "街並みでは配置番号、時間帯、天候を選びます。街では壁の崩落も選べます。", "外部GLBでは、利用権のある自己完結した .glb ファイルを登録します。", "GLB は 96 MiB までです。外部参照を持つモデルは素材を内包させてください。"),
        ("先に構図を試写する", "カメラ、移動距離、縦画角を調整し「構図を試写する」を押します。", "始点と終点、近景と遠景の動き、壁や地面との交差を確認します。"),
        ("描画して使う", "長さは 1〜30 秒、解像度は 720p または 1080p。縦型も選べます。", "「背景を描画する」で仕上げ、「MP4を保存」で単独の素材を保存します。", "「現在の編集に取り込む」で制作モードに応じた編集へ取り込みます。"),
        ("OP・MVのカットを設計する", "「3D背景とカメラ」で演出案を読み、対象のカットを選びます。", "「現在の設計を採用して描画」で確定し、元の曲のタイミングを確認します。", "人物映像と合わせる場合は向き、足元、背景の視差を合成結果で確認します。"),
    ]),
    ("MV TITLE", "作品名の題字を作って重ねる", [
        ("作品名・題字", "作品名を入れ、フォント、AIで描き起こす、透過PNGを使う、表示しないから選びます。", "表示位置は冒頭・末尾・両方。最長3秒で、短い曲では全体の3分の1までです。", "登場演出はフェード、文字が集まる、演出なしから選べます。"),
        ("AIで描き起こす", "画風と希望を記入し「ローカルで提案する」または「選択したAIで提案する」を選びます。", "「画像生成の条件を確認」で送信する内容と課金の案内を確認します。", "生成後は文字と透過を確かめ「この題字を使う」で採用します。"),
        ("自分の透過PNGを使う", "8 MiBまでの透過PNGを登録し、見た目を確認して採用します。", "既に題字のあるカットや透過WebMと重複していないか試写で確認します。", "冒頭と末尾それぞれで背景に対する読みやすさを確認します。"),
        ("作者名と末尾のクレジット", "作者名と末尾のクレジットは、新規作品ではそれぞれオフです。", "表示したい項目だけをオンにして文言を入力します。", "編集データを開き直すと、保存済みの表示選択を引き継ぎます。"),
    ]),
    ("API AND MCP", "演出案と題字のAPIを設定する", [
        ("環境・API設定で登録する", "題字案と3D演出案には選択したシナリオAIを使います。", "専用欄で「接続を確認して登録」を押します。キーはStudioのプロセスに保持し、", "使用後は「キーを消去」で解除できます。発行と料金の案内は4ページにあります。"),
        ("送信内容と従量課金を確認する", "外部AIの題字提案は題名と画風・説明を、画像生成は採用案と生成用画像を送ります。", "題字はGPT Image 2.6、Gemini単独ならNano Banana 3で作り、透過を確認します。", "題字案・画像・AIの演出案はそれぞれの確認を経て実行します。"),
        ("ローカルで進める", "ローカルの題字提案、透過PNGの登録、単独3D背景にはAPIキーは不要です。", "許可や残高に関するエラーが表示されたら、提供元の設定と請求を確認します。", "Gemini対応の原画作成には従来どおりGemini APIキーを使います。"),
        ("MCPから使う", "起動中の画面には --mcp --attach-running で接続します。画面の照合番号を確認します。", "studio_mv_logo で提案・生成・取り込みを行い、採用IDを titleLogo に渡します。", "studio_background_create の描画状況は studio_scene_status で確認します。"),
    ]),
    ("VIDEO PROVIDER", "映像の作り方を選ぶ", [
        ("MetaのAPIキーを発行して登録する",
         "Meta Model APIの利用権限があるアカウントで、4ページの「API keys」を開きます。",
         "「Create API key」を選び、名前を付けて発行します。キーをコピーし、安全に保管します。",
         "「環境・API設定」の「Meta Muse API キー（任意）」に貼り、「接続を確認して登録」を押します。",
         "登録時にモデル一覧で muse-video-2.0 を確認します。生成権限や利用上限は別途確認します。",
         "台本、原画、声には登録したOpenAIまたはGeminiを使います。"),
        ("自動、H3のみ、Muse直接生成", "「自動」はMetaのキーを登録すると有料のMuseを使い、未登録ならPCでH3を使います。", "PCで映像を作る場合は「MiniMax H3 のみ」を選びます。", "「Muse で直接生成」では、原画と指示、選択したガイド音声を送信します。",
         "H3にはMetaのキーは不要です。登録済みの場合は、生成前に方式と費用を確認します。",
         "「キーを消去」は全提供元のキーをアプリから消します。Metaでの失効は別途行います。"),
        ("試作を見てから決める", "「H3 で試作 → 確認後に Muse」を選び、試作を最後まで再生します。", "動きや画角を確認し、「H3 を残して終了」か有料の再生成を選びます。", "再生成では元の画像と指示を使い、試作の映像は端末に残します。"),
        ("秒数と費用", "Museは1カット4〜30秒。端数は秒単位で切り上げ、短い指定も4秒分です。", "H3試作のクリップは最大8秒。長い台詞は発話の切れ目で分けます。", "送信結果が不明なときは、再送前に生成番号とMeta側の履歴を確認します。",
         "例えば、4.2秒のカットを2本生成すると、各5秒、合計10秒分が課金対象です。",
         "「受付済みのMuseクリップを再取得」には「Studioのクリップ番号」を入力します。"),
    ]),
    ("VOICE AND FINISH", "歌・声・字幕と画質を仕上げる", [
        ("Museの音を使う", "OP・MVや縦型ショートで、まだ曲とカットがない状態から始めます。", "「Muse の音声を基準の曲にする」を選び、声や音楽を演出に書きます。", "4秒以上の整数秒で生成し、歌や台詞、音楽が最後まで入ったか試聴します。"),
        ("曲や台詞を指定する", "「Studio の曲・歌声・台詞を使う」を選び、曲と開始位置を設定します。", "歌唱や台詞のガイドがあるときは、話者と歌詞または台詞も指定します。", "漫画では台詞と声を設定し、BGMや効果音との音量バランスを確認します。"),
        ("720pの素材から仕上げる", "Museの出力は720pです。HDの制作ではAnimeSharpV2を選びます。", "モデルとGPUの準備を確認し、映像を処理してから字幕や題字を重ねます。", "軽い素材で進めるときは「720p のまま」を選べます。"),
        ("完成した動画を確認する", "字幕の開始と終わりを発声に合わせ、台詞と歌詞を聞き比べてください。", "同じ画角で動きが跳んでいないか、転換の前後を続けて再生します。", "最後の音と映像の余韻、クレジットの表示を確認して書き出します。"),
    ]),
    ("STORYBOARD", "動きの勢いと会話の間を作る", [
        ("シナリオ自動作成", "漫画を読み込み、おまかせで「シナリオ自動作成」を押します。", "カットを順に選び、登場前の位置から移動、着地までの向きを見比べます。", "一撃なら接触は一度。相手の反応と効果音を同じ瞬間に合わせます。"),
        ("カメラを動かす理由を決める", "会話は視線を安定させ、見せ場は人物を軸に回り込むなど緩急をつけます。", "左右の揺れやズームが続くときは、人物の動きが読める構図に戻します。", "固定したい場面はカメラの指示に書きます。"),
        ("声と口元を選ぶ", "大きなリアクションと、聞き取りやすい決め台詞を演じ分けます。", "タイトルを読ませるときは、読み方と語尾を聴き、声の震えを確認します。", "端末内の人物も、話す口だけを動かします。声だけの語りと無音を区別します。"),
        ("前後を通して再生する", "移動の重複は詰め、登場前、台詞の返し、オチの手前は別々に間を取ります。", "前の台詞の後と次の台詞の前を足して聴き、無言の演技は秒数で調整します。", "長さを変えたら効果音、音楽、口元、字幕を前後のカットと一緒に確認します。"),
    ]),
    ("VOICE AND ART", "話者の声と原画を選ぶ", [
        ("台本・音声・原画", "標準はGemini音声とカットごとの原画指定です。動画の初期設定はMiniMax H3です。", "OpenAI優先では声をRealtime、描き直す原画をGPT Imageにします。", "漫画の直接参照は維持します。台本はAIでの作成、手動編集、Codexからの提案が使えます。"),
        ("カスタムで配役を決める", "基本音声を選び、カット編集で話者別に変更します。同じ話者の全カットに適用します。", "「この台詞」で試聴して、発音と演技を確認してください。新規の生成は有料です。"),
        ("音楽・効果音をWAVで取り込む", "Soundプラグインなどで用意したPCM WAVを「SoundなどのWAVを使う」で選択します。", "BGMまたは効果音をオンにします。先頭から一度だけ再生し、映像の終わりで終了します。", "別のPCで編集するときは元のWAVを取り込み直します。"),
        ("障害時の切替", "送信済みの結果を確認します。別の生成先に自動で切り替わることはありません。", "声や原画の設定を変更し、送信先と費用を確認してから再度生成します。"),
    ]),
    ("STORY AND MUSIC", "シナリオと曲の音質を選ぶ", [
        ("使うサービスを決める", "「シナリオ・企画のAI」でGemini 4 Carbon、Neon、GPT-6.3 Astraから選びます。",
         "GeminiがあればCarbonが初期値です。OpenAIだけならAstraになります。",
         "片方だけ登録した場合、音声と原画の再生成も登録したサービスを使います。"),
        ("高音質を準備する", "ComfyUIを準備して「環境・API設定」でACE Musicの条件を確認します。",
         "「高音質を導入・再開」でモデル約18.4 GBと専用環境を取得します。",
         "既存のモデルは検証して再利用します。初回取得には別途、展開用の空き容量が必要です。"),
        ("新しい曲を作る", "漫画や予告編ではBGMの音楽エンジン、OP・MVやショートでは曲の音質で選びます。",
         "高音質ではACE Musicの作曲データをYuE2で48 kHz・24 bitのステレオ音源にします。",
         "制作スキルは新曲に高音質を選びます。既存の曲と読み込んだWAVも使えます。"),
        ("最後の歌詞まで聴く", "歌入りなら歌詞を入力し、前奏と最後の余韻を含めて曲の長さを決めます。",
         "末尾の確認が出たら試聴します。歌が途中で切れた場合は尺を延ばして作り直します。",
         "末尾の検査は音量が基準です。歌詞の一致と終わり方は耳でも確かめてください。"),
    ]),
    ("FX PACK", "雨の駅に光を重ねる", [
        ("基本パックを追加", "OP・MVのThree.jsで「演出パック」を開き、「追加・修復」を押します。", "Update.cmd --fx でも復元できます。外部エンジンはまだ取得しません。"),
        ("言葉から選ぶ", "「夜の駅、雨に濡れた水面に魔法の光。ゆっくり旋回」と入力し、", "「説明から選ぶ」を押します。手動で炎、煙、火花、破片なども選べます。", "不要なときは「使わない」に戻します。"),
        ("動きと構図を確認", "「立体表示」で発光、屈折、カメラの緩急を見ます。構図を試写し、", "変更後は再試写してください。書き出した24 fpsの映像はMVや縦型に追加できます。"),
        ("ドミノと森林を追加", "GenesisとInfinigenは個別に追加します。一括導入は Update.cmd --fx-all です。", "Ubuntu x86-64と通信、各6 GiB以上の空きが必要です。初回の計算後は、", "同じ番号の結果を再利用します。番号は0～7です。"),
    ]),
    ("SHOT DIRECTION", "二人の関係を動きで伝える", [
        ("制作スキルを導入する", "画面上部の「制作スキル ZIP」を保存し、展開した２フォルダーを", "お使いのAIのスキル用フォルダーに入れます。"),
        ("観客に気づいてほしいことを伝える", "原画と台本を添えて「二人の息が合う様子を、台詞を増やさずに見せて」と", "制作を担当するAIに依頼します。元の台本があれば、出来事を保ちます。"),
        ("動きと音を分けて設計する", "道具を使う直前に相棒が差し出すなら、渡す手と受ける手を撮影案に入れます。", "道具を置く音と、受け手の顔に切り替えるタイミングは編集メモに残します。"),
        ("つなぎを再生して確かめる", "OP・MVやショートでは、撮影案を読み込み、動きの向きを確認します。", "音やカットの指示は編集で反映します。切り替わる前後を通して再生し、", "道具の位置がつながり、相手の表情が読めるかを確認します。"),
    ]),
    ("OPTIONAL TOOLS", "3D素材を単独で準備する", [
        ("制作スキル ZIP を展開", "Windows x64 と Python 3.10 以上を使用します。別の動画アプリは不要です。",
         "furu-animation-studio フォルダーの 3D.md に各ツールの用途と使用条件があります。"),
        ("必要なツールを選択", "同じフォルダーで端末を開き、python shared_3d.py status で容量を確認します。",
         "python shared_3d.py install sculta で約 7.3 MB のツールを取得します。"),
        ("作例を読み込む", "python shared_3d.py sample を実行し、表示されたフォルダーを開きます。",
         "「街・GLBの3D背景を作る」で flange.glb を読み込み、角度と寸法を確認します。"),
        ("再利用する", "同一ユーザーの取得済みツールを再利用します。作品や設定は共有しません。",
         "研究用ソースやモデルを使う場合は、個別の依存環境と空き容量を確認します。"),
    ]),
    ("MP4 FINISHING", "完成した動画を検査・調整する", [
        ("必要なときに一度だけ導入", "「MP4の仕上げ・検査」を開き、ffmpeg-skill を導入します。", "または Start.cmd --install-ffmpeg-skill を実行します。", "Windows x64 では必要に応じて FFmpeg も取得します。"),
        ("完成後、または前回の作品を開いたとき", "「映像と音声を検査」で黒画面、静止、音量や無音の目安を確認します。", "映像と音声の長さの差は、口の動きや字幕のずれを保証する値ではありません。"),
        ("音量をそろえる", "音量調整版は全体を −14 LUFS を目標に調整します。", "声と音楽の比率は元の作品で調整してください。"),
        ("縦長のコピーを作る", "元の画角を保ち、余白を加えて 1080 × 1920 にします。", "保存リンクを押し、映像と音声を通して確認します。原本は残ります。"),
    ]),
]


UPDATES = {
    "OpenAI と Gemini を接続します。APIキーの扱いは４ページへ。":
        "使うAPIを接続します。登録は４ページ、配役は34ページへ。",
    "試聴は台詞・声・演技をGeminiに送ります。同じ音声は再利用します。原画を選ぶと声に合わせてH3":
        "試聴は台詞と演技を選択したAPIに送ります。同じ音声は再利用します。原画を選ぶと声に合わせてH3",
    "ComfyUIにVRGDG_MiniMaxH3AudioDriveが必要です。アニメ原画とGemini音声を使います。漫画の":
        "ComfyUIにVRGDG_MiniMaxH3AudioDriveが必要です。アニメ原画と選んだ声を使います。漫画の",
    "聴はGemini TTSを使います。同じ条件で作成済みの音声は再利用します。":
        "聴はGeminiかOpenAIを使います。同じ条件で作成済みの音声は再利用します。",
    "２つのAPIキーを登録する": "使うAPIを登録する",
    "「環境・API設定」で両方のキーを入力し「接続を確認して登録」を押します。両方が接続済みになる":
        "「環境・API設定」にキーを入力し「接続を確認して登録」を押します。漫画の自動制作では、",
    "と制作できます。接続確認に成功しても、各モデルの利用権限や残高までは保証されません。":
        "使うAPIだけ登録します。接続確認でモデルの権限や残高は保証されません。",
    "「キーフレームからH3映像を作る」で「撮影案とカットの設定」を開きます。":
        "「キーフレームから映像を作る（H3・Muse）」で「撮影案とカットの設定」を開きます。",
    "どちらも初期設定はオンです。題名と作者名を入力すると、冒頭の左上に大きな題名、その下に作者":
        "題名は初期設定でオン、作者名はオフです。両方を選ぶと題名の下に作者",
    "作品名が空欄なら自動表示しません。専用ロゴは「自動表示なし」で使えます。":
        "作品名が空欄なら表示しません。透過PNGの題字を直接使う手順は29ページです。",
    "MCPを使う場合は専用サーバーが開く画面に原稿を入れてください。":
        "通常起動した画面へ接続できます。独立起動時はその画面に原稿を入れます。",
    "「作品名」に題名を入れ、その下の「作品名の表示」で位置を選びます。":
        "「作品名・題字」で題名と題字の種類を選び、「表示位置」で位置を決めます。",
}


def revise(page, total):
    pix = page.get_pixmap()
    substitutions = []
    for x, y, right, bottom, text, *_ in page.get_text("words"):
        if "1.5.0" in text:
            replacement = text.replace("1.5.0", "2.0.2")
        elif page.number == 1 and text == "1.3.1" and 100 < y < 125:
            replacement = "2.0.2"
        elif page.number == 1 and 100 < y < 125 and 348 < x < 370 and text.startswith("1.3"):
            substitutions.append((pymupdf.Rect(x, y, 371, bottom), "2.0.2", "hebo"))
            continue
        elif text == "26" and y < 55 and (x > 520 or page.number == 19):
            replacement = str(total)
        else:
            continue
        substitutions.append((pymupdf.Rect(x, y, right, bottom), replacement, "hebo"))
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            for span in line["spans"]:
                current = span["text"]
                updated = current.replace("原稿をOpenAIへ","原稿を選択先へ").replace("条件をOpenAIに","条件を選択先に").replace("Astraが原稿", "AIが原稿").replace("を OpenAI に送って","を選択先に送って").replace("台本を作る（OpenAI）","台本を作る")
                if updated != current:
                    substitutions.append((pymupdf.Rect(span["bbox"]),updated,"jp"))
                elif span["text"] in UPDATES:
                    substitutions.append((pymupdf.Rect(span["bbox"]), UPDATES[span["text"]], "jp"))
    placements = []
    for rect, replacement, font in substitutions:
        bg = tuple(v / 255 for v in pix.pixel(int(rect.x0), max(0, int(rect.y0) - 2)))
        page.add_redact_annot(rect + (-0.2, 0.5, 0.4, -0.5), fill=bg)
        placements.append((rect, replacement, font, bg))
    if placements:
        page.apply_redactions(images=0, graphics=0)
    for rect, replacement, font, bg in placements:
        is_dark = sum(bg) < 1.5
        if font == "jp":
            layer = BytesIO()
            overlay = canvas.Canvas(layer, pagesize=(page.rect.width, page.rect.height))
            overlay.setFont("JP", 21 if rect.height > 22 else 10)
            overlay.setFillColor("#CAEB3B" if is_dark else "#19292B")
            overlay.drawString(rect.x0, page.rect.height - rect.y1 + 2, replacement)
            overlay.save()
            page.show_pdf_page(page.rect, pymupdf.open(stream=layer.getvalue(), filetype="pdf"), 0)
            continue
        page.insert_text(
            (rect.x0, rect.y1 - 2), replacement, fontsize=8, fontname=font,
            color=(.79, .92, .23) if is_dark else (.12, .21, .22),
        )


def build(args):
    source = args.base.read_bytes() if args.base else subprocess.check_output(
        ["git", "show", "d4c0a9f:manual.pdf"], cwd=Path(__file__).resolve().parent,
    )
    doc = pymupdf.open(stream=source, filetype="pdf")
    total = len(doc) + len(PAGES)
    pdfmetrics.registerFont(TTFont("JP", str(args.font), subfontIndex=0))
    for page in doc:
        revise(page, total)
    panel = BytesIO()
    extra = canvas.Canvas(panel, pagesize=(doc[3].rect.width,doc[3].rect.height), invariant=True)
    extra.setFillColor("#06634A")
    extra.setFont("JP",13)
    extra.drawString(54,doc[3].rect.height-620,"Meta Muse（任意）")
    extra.setFillColor("#19292B")
    extra.setFont("JP",10)
    for i,text in enumerate(["Metaのキーを登録すると、自動モードでMuseを優先します。原画、指示、指定した音声を",
                             "Metaへ送信します。接続確認の後、動画を生成すると秒単位で課金されます。",
                             "PCで映像を作る場合は「MiniMax H3 のみ」を選びます。詳しい手順は31〜32ページです。"]):
        extra.drawString(47,doc[3].rect.height-643-18*i,text)
    links = [
        (47, "API keys", "https://dev.meta.ai/api-keys"),
        (136, "Metaのキー発行手順", "https://dev.meta.ai/help/api-keys/create-api-key"),
        (298, "料金と利用上限", "https://dev.meta.ai/docs/pricing-rate-limits"),
        (429, "登録手順へ（31ページ）", None),
    ]
    extra.setFillColor("#06634A")
    extra.setStrokeColor("#06634A")
    extra.setLineWidth(0.65)
    for x, label, uri in links:
        extra.drawString(x, doc[3].rect.height - 709, label)
        extra.line(x, doc[3].rect.height - 712, x + pdfmetrics.stringWidth(label,"JP",10), doc[3].rect.height - 712)
    extra.save()
    doc[3].show_pdf_page(doc[3].rect,pymupdf.open(stream=panel.getvalue(),filetype="pdf"),0)

    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(595, 842), invariant=True)

    def line(x, y, text, size=10.5, color="#19292B", font="JP"):
        if x + pdfmetrics.stringWidth(text, font, size) > 556:
            raise ValueError(f"Line too long: {text}")
        pdf.setFillColor(color)
        pdf.setFont(font, size)
        pdf.drawString(x, 842 - y, text)

    for number, (section, title, groups) in enumerate(PAGES, len(doc) + 1):
        pdf.setFillColor("#19292B")
        pdf.rect(0, 701, 595, 141, fill=True, stroke=False)
        pdf.setFillColor("#CAEB3B")
        pdf.rect(40, 805, 8, 8, fill=True, stroke=False)
        line(57, 37, f"FURU ANIMATION STUDIO    /    {section}", 9, "#FFFFFF", "Helvetica-Bold")
        line(500, 37, f"{number}    /    {total}", 9, "#CAEB3B", "Helvetica-Bold")
        line(40, 89, title, 23, "#FFFFFF")
        for index, (head, *body) in enumerate(groups):
            top = 175 + index * 151 if number == 31 else 190 + index * 138
            line(42, top, f"{index + 1:02d}   {head}", 15, "#06634A")
            for row, sentence in enumerate(body):
                line(47, top + 30 + row * 22, sentence)
        pdf.setStrokeColor("#B0C4BC")
        pdf.line(40, 52, 555, 52)
        line(40, 811, "FURU    /    2.0.2    WINDOWS", 9, "#19292B", "Helvetica-Bold")
        pdf.showPage()
    pdf.save()
    doc.insert_pdf(pymupdf.open(stream=buffer.getvalue(), filetype="pdf"))
    for x, label, uri in links:
        hit = pymupdf.Rect(x-2, 695, x + pdfmetrics.stringWidth(label,"JP",10)+2, 716)
        target = {"kind": pymupdf.LINK_URI, "uri": uri} if uri else {"kind": pymupdf.LINK_GOTO, "page": 30, "to": pymupdf.Point(0,0)}
        doc[3].insert_link({"from": hit, **target})
    metadata = doc.metadata
    metadata["title"] = "FURU Animation Studio 2.0.2 操作・API設定マニュアル"
    doc.set_metadata(metadata)
    doc.save(args.output, garbage=4, deflate=True)


if __name__ == "__main__":
    parser = ArgumentParser(description="Build the v2.0.2 manual from the original v1.5.0 guide.")
    parser.add_argument("--base", type=Path, help="Use a copy of the v1.5.0 manual instead of Git.")
    parser.add_argument("--font", type=Path, default=Path("C:/Windows/Fonts/meiryo.ttc"))
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("manual.pdf"))
    build(parser.parse_args())
