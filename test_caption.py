import unittest
from tempfile import TemporaryDirectory
from pathlib import Path
from credits import message
from worker import timestamp, subtitle


class Caption(unittest.TestCase):
    def draw(self, value, at=12):
        with TemporaryDirectory() as d:
            p = Path(d)/'test.ass'
            subtitle(p, '', 0, 1)
            message(p, dict(screenText=value), 1, at, timestamp)
            return p.read_text()

    def test_one(self):
        s = self.draw('昼')
        self.assertNotIn('78491C', s)
        self.assertIn('m 0 0 l 88 0 88 89', s)
        self.assertIn(r'\an5\pos(90.0,106.5)', s)
        self.assertIn('}昼', s)
        self.assertNotIn('Dialogue:', self.draw('  '))

    def test_other(self):
        self.assertEqual(self.draw('翌朝', 0).count('Dialogue: 3,'), 2)
        for text in ['New York', '三か月後。', '午前１０時３０分', 'あ'*32]:
            s = self.draw(text)
            self.assertIn('}'+text, s)
            self.assertNotIn('78491C', s)
        self.assertIn('78491C', self.draw('速報\nテスト'))
        self.assertNotIn(r'\pos(2,7)', self.draw(r'{\pos(2,7)}昼'))
