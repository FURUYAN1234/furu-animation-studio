import unittest
from unittest.mock import patch
import hardware as hw

class Requirements(unittest.TestCase):
    def test_levels(self):
        for cpu,ram,gpu,space,expected in [(8,63.5,15.9,60,'快適'),(4,32,12,20,'普通'),(2,16,8,12,'不足'),(None,None,None,None,'未確認')]:
            rows=hw.assess(cpu,ram,'NVIDIA',gpu,1,None if space is None else space*hw.GIB)
            self.assertEqual([rows[i]['rank'] for i in (0,1,3,4)],[expected]*4)
    def test_unknown_not_absence(self):
        with patch('hardware.subprocess.run',side_effect=FileNotFoundError):
            self.assertEqual(hw.graphics(),(None,None,None))
        self.assertEqual(hw.assess(8,64,None,None,None,0)[2]['rank'],'未確認')
    def test_budget(self):
        with patch('hardware.measure',return_value=(8,64,'GPU',16,2)):
            rows=hw.report([dict(size=50*hw.GIB,partial=10*hw.GIB,status='未導入',group='H3')],80*hw.GIB,{'core':False})
        self.assertEqual(rows[-1]['rank'],'不足')
        self.assertEqual(rows[3]['rank'],'快適')
