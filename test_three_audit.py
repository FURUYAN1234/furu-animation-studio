from unittest import TestCase
from three_audit import inspect_luma

class ReviewTest(TestCase):
    def test_occlusion(self):
        bright=bytes([57,156])*648
        wall=bytes([11,13])*648
        flat=bytes([94,95])*648
        self.assertEqual(inspect_luma([bright,wall,bright,flat,bright]),[1,3])
    def test_intentional_low_key(self):
        self.assertEqual(inspect_luma([bytes([12,36])*648]*16),[])
