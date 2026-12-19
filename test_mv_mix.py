import unittest
import tempfile
import wave
from pathlib import Path
from unittest.mock import patch
import numpy as np
import mv_worker


class Mix(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        scope = patch.object(mv_worker, 'ASSETS', self.root)
        scope.start()
        self.addCleanup(scope.stop)
        self.tone = np.rint(14000*np.sin(np.arange(96000)*np.pi/40)).astype('<i2')
        self.track('bed', self.tone)
        self.voice = np.zeros_like(self.tone)
        self.voice[24000:48000] = self.tone[24000:48000]
        self.track('voice', self.voice)
        self.settings = dict(song='bed', guide='voice', duckDb=12)

    def track(self, name, x):
        with wave.open(str(self.root/(name+'.audio')), 'wb') as stream:
            stream.setparams((2, 2, 48000, 0, 'NONE', ''))
            stream.writeframes(np.column_stack((x, x*0) if name == 'bed' else (x*0, x)).tobytes())

    def test_music_returns_and_voice_is_intact(self):
        info = mv_worker.mix_voice(self.settings, 'out')
        self.assertEqual(info['seconds'], 2)
        with wave.open(str(self.root/'out.audio')) as stream:
            music, voice = np.frombuffer(stream.readframes(96000), '<i2').reshape(-1, 2).T
        np.testing.assert_array_equal(voice, self.voice)
        for a, b, gain in [(0, 18000, 1), (28000, 44000, 10**(-12/20)), (72000, 96000, 1)]:
            np.testing.assert_allclose(music[a:b], self.tone[a:b]*gain, atol=1)

    def test_no_cut_and_no_silent_track(self):
        for samples, reason in [(np.zeros_like(self.voice), '無音'),
                                (np.tile(self.tone, 2), '語尾')]:
            self.track('voice', samples)
            with self.assertRaisesRegex(ValueError, reason):
                mv_worker.mix_voice(self.settings, 'out')
            self.assertFalse((self.root/'out.audio').exists())
