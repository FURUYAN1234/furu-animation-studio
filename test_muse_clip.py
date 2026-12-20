"""Exercise the shared H3/Muse clip path with a local stand-in for each provider."""
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image
import mv_worker as mv


class MuseClip(unittest.TestCase):
    def test_review_with_future_muse_audio(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)
            draft=root/'abcd1234'
            draft.mkdir()
            Image.new('RGB',(120,80),'navy').save(draft/'page',format='PNG')
            movie=root/'raw.mp4'
            subprocess.run(['ffmpeg','-v','error','-nostdin','-f','lavfi','-i','color=c=blue:s=1280x720:r=24',
                            '-f','lavfi','-i','sine=frequency=450:sample_rate=48000','-t','4','-c:v','libx264',
                            '-preset','ultrafast','-c:a','aac',str(movie)],check=True)
            events=[]
            def collect(**event):
                if 'mvClip' in event:events.append(event['mvClip'])
            with patch.object(mv,'ASSETS',root),patch.object(mv,'CACHE',root/'cache'),\
                 patch.object(mv,'report',collect),patch.object(mv,'driven',return_value=()),\
                 patch.object(mv,'render',return_value=movie) as local:
                cfg=dict(seconds=4,motion='pan',use='review',audio='muse',upscale='native')
                mv.make_clip(cfg,draft)
                self.assertFalse(events[0]['nativeAudio'])
                self.assertIsNone(events[0]['singing'])
                self.assertFalse((root/'abcd1234.audio').exists())
                dest=root/'fedcba98'
                dest.mkdir()
                shutil.copyfile(draft/'page',dest/'page')
                shutil.copyfile(movie,dest/'muse-0.mp4')
                mv.make_clip(dict(cfg,use='muse'),dest)
                self.assertTrue(events[1]['nativeAudio'])
                self.assertEqual(events[1]['singing']['song'],dest.name)
                self.assertTrue((root/'abcd1234.video').exists())
                self.assertTrue((root/'fedcba98.audio').exists())
                self.assertIn('aac',mv.cmd('ffprobe','-v','error','-show_entries','stream=codec_name',root/'fedcba98.video'))
                local.assert_called_once()
