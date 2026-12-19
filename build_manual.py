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
        ("AIで描き起こす", "画風と希望を記入し「ローカルで提案する」または「OpenAIで提案する」を選びます。", "「画像生成の条件を確認」で送信する内容と課金の案内を確認します。", "生成後は文字と透過を確かめ「この題字を使う」で採用します。"),
        ("自分の透過PNGを使う", "8 MiBまでの透過PNGを登録し、見た目を確認して採用します。", "既に題字のあるカットや透過WebMと重複していないか試写で確認します。", "冒頭と末尾それぞれで背景に対する読みやすさを確認します。"),
        ("作者名と末尾のクレジット", "作者名と末尾のクレジットは、新規作品ではそれぞれオフです。", "表示したい項目だけをオンにして文言を入力します。", "編集データを開き直すと、保存済みの表示選択を引き継ぎます。"),
    ]),
    ("API AND MCP", "演出案と題字のAPIを設定する", [
        ("環境・API設定で登録する", "OpenAIの題字案・題字画像・3D演出案にはOpenAI APIキーを使います。", "専用欄で「接続を確認して登録」を押します。キーはStudioのプロセスに保持し、", "使用後は「キーを消去」で解除できます。発行と料金の案内は4ページにあります。"),
        ("送信内容と従量課金を確認する", "OpenAIの題字提案は題名と画風・説明を、画像生成は採用案と生成用画像を送ります。", "画像は GPT Image 2.6、medium、横1536×864／縦864×1536の透過PNGです。", "題字案・画像・OpenAIの演出案はそれぞれの確認を経て実行します。"),
        ("ローカルで進める", "ローカルの題字提案、透過PNGの登録、単独3D背景にはAPIキーは不要です。", "許可や残高に関するエラーが表示されたら、OpenAI側の設定と請求を確認します。", "Gemini対応の原画作成には従来どおりGemini APIキーを使います。"),
        ("MCPから使う", "起動中の画面には --mcp --attach-running で接続します。画面の照合番号を確認します。", "studio_mv_logo で提案・生成・取り込みを行い、採用IDを titleLogo に渡します。", "studio_background_create の描画状況は studio_scene_status で確認します。"),
    ]),
]

UPDATES = {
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
            replacement = text.replace("1.5.0", "1.6.0")
        elif page.number == 1 and text == "1.3.1" and 100 < y < 125:
            replacement = "1.6.0"
        elif page.number == 1 and 100 < y < 125 and 348 < x < 370 and text.startswith("1.3"):
            substitutions.append((pymupdf.Rect(x, y, 371, bottom), "1.6.0", "hebo"))
            continue
        elif text == "26" and y < 55 and (x > 520 or page.number == 19):
            replacement = str(total)
        else:
            continue
        substitutions.append((pymupdf.Rect(x, y, right, bottom), replacement, "hebo"))
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            for span in line["spans"]:
                if span["text"] in UPDATES:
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
            overlay.setFont("JP", 9)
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
            top = 190 + index * 138
            line(42, top, f"{index + 1:02d}   {head}", 15, "#06634A")
            for row, sentence in enumerate(body):
                line(47, top + 30 + row * 22, sentence)
        pdf.setStrokeColor("#B0C4BC")
        pdf.line(40, 52, 555, 52)
        line(40, 811, "FURU    /    1.6.0    WINDOWS", 9, "#19292B", "Helvetica-Bold")
        pdf.showPage()
    pdf.save()
    doc.insert_pdf(pymupdf.open(stream=buffer.getvalue(), filetype="pdf"))
    metadata = doc.metadata
    metadata["title"] = "FURU Animation Studio 1.6.0 操作・API設定マニュアル"
    doc.set_metadata(metadata)
    doc.save(args.output, garbage=4, deflate=True)


if __name__ == "__main__":
    parser = ArgumentParser(description="Update the v1.5.0 manual and add the v1.6.0 guide.")
    parser.add_argument("--base", type=Path, help="Use a copy of the v1.5.0 manual instead of Git.")
    parser.add_argument("--font", type=Path, default=Path("C:/Windows/Fonts/meiryo.ttc"))
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("manual.pdf"))
    build(parser.parse_args())
