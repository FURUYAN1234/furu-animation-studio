import io
import subprocess
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw

from mv_title import entering, load_logo, overlay_filters, title_pictures


def fixture():
    artwork=Image.new("RGBA",(900,500))
    ImageDraw.Draw(artwork).rectangle((200,180,699,319),fill=(206,46,62,255))
    return artwork


class TitleArtwork(unittest.TestCase):
    def test_transparent_margins_and_author_anchor(self):
        with tempfile.TemporaryDirectory() as temporary:
            path=Path(temporary)/"logo.png"
            fixture().save(path)
            logo=load_logo(path)
        self.assertEqual(logo.size,(500,140))
        for width,height in [(1920,1080),(720,1280)]:
            title, author, size, anchor, byline, offset=title_pictures((width,height),"ignored","NOVA",logo)
            self.assertTrue(.75 <= title.width/width <= .85)
            self.assertGreater(byline[1],anchor[1]+title.height)
            self.assertAlmostEqual(anchor[0]+title.width/2,byline[0]+author.width/2,delta=1)
            self.assertLess(offset[1]+size[1],height*(.55 if height>width else .61))

    def test_opaque_empty_invalid_and_symlink_png(self):
        with tempfile.TemporaryDirectory() as temporary:
            root=Path(temporary)
            for color in ((45,30,90,255),(45,30,90,0)):
                path=root/"image.png"
                Image.new("RGBA",(18,20),color).save(path)
                with self.assertRaises(ValueError):
                    load_logo(path)
            path.write_bytes(b"not png")
            with self.assertRaises(ValueError):
                load_logo(path)
            link=root/"linked.png"
            link.symlink_to(path)
            with self.assertRaisesRegex(ValueError,"透過PNG"):
                load_logo(link)

    def test_long_font_title_stays_inside_the_vertical_title_zone(self):
        title, author, size, anchor, byline, offset=title_pictures(
            (720,1280),"霧の港へ手紙を届けろ！遠い灯台から聞こえる歌とあかね色の夜明けへ"*2,
            "作者　NOVA／Blue Lantern Features",
        )
        self.assertLessEqual(title.width,605)
        self.assertLessEqual(title.height,294)
        self.assertLess(offset[1]+byline[1]+author.height,1280*.55)
        self.assertGreaterEqual(anchor[0],0)


class TitleTiming(unittest.TestCase):
    def test_assembly_reconstructs_exact_logo_by_frame_fifteen(self):
        title, author, size, anchor, byline, _=title_pictures((480,270),"ignored","NOVA",fixture().crop((200,180,700,320)))
        frames=list(entering(title,author,size,anchor,byline,"assemble",32))
        self.assertNotEqual(frames[0].tobytes(),frames[14].tobytes())
        self.assertNotEqual(frames[5].tobytes(),frames[9].tobytes())
        static=next(entering(title,author,size,anchor,byline,"none",32))
        self.assertEqual(frames[14].tobytes(),static.tobytes())
        self.assertEqual(frames[-1].tobytes(),static.tobytes())
        self.assertEqual(static.getpixel((anchor[0]+title.width//2,anchor[1]+title.height//2)),(206,46,62,255))

    def test_ending_credit_has_room_above_two_lyric_lines(self):
        from mv_worker import write_mv_credit

        author=io.StringIO()
        write_mv_credit(author,"Studio",144,ending=True,vertical=True,lyric_lines=2)
        self.assertIn(r"\pos(52,930)",author.getvalue())
        self.assertIn("0:00:04.00,0:00:06.00",author.getvalue())
        unchanged=io.StringIO()
        write_mv_credit(unchanged,"Studio",144,ending=True,vertical=True,lyric_lines=1)
        self.assertIn(r"\pos(52,1016)",unchanged.getvalue())

    def test_real_mux_obeys_opening_and_ending_half_open_ranges(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory=Path(temporary)
            size=(320,180)
            logo=fixture().crop((200,180,700,320))
            inputs,graph,mixed=overlay_filters(directory,[{"start":0,"end":3},{"start":7,"end":10}],
                                                size,"ignored","",logo,"none",1)
            process=subprocess.run(
                ["ffmpeg","-nostdin","-v","error","-f","lavfi","-i","color=c=black:s=320x180:r=24",
                 *[str(token) for token in inputs],"-filter_complex_threads","2","-filter_complex",";".join(graph),
                 "-map",f"[{mixed}]","-frames:v","11","-f","rawvideo","-pix_fmt","rgb24","-threads","1","pipe:1"],
                check=True,stdout=subprocess.PIPE,
            )
        stride=320*180*3
        self.assertEqual(len(process.stdout),stride*11)
        center=(int(180*.292)*320+160)*3
        visible=[process.stdout[frame*stride+center]>140 for frame in range(11)]
        self.assertEqual(visible,[True,True,True,False,False,False,False,True,True,True,False])


if __name__=="__main__":
    unittest.main()
