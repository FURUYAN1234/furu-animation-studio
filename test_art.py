import unittest,base64,io
from PIL import Image,ImageDraw
from art import process,encode,decode
from graphs import reference,animate
class Art(unittest.TestCase):
    def setUp(self):
        self.a=Image.new('RGB',(640,360),'navy')
        d=ImageDraw.Draw(self.a)
        for i in range(0,640,4):d.line((i,0,i,360),fill='red')
        self.url=encode(self.a)
    def test_page_context(self):
        im=Image.new('RGB',(400,12132),'navy')
        im.paste('yellow',(0,3000,400,6000))
        payload=dict(mode='context',image=encode(im),page=dict(width=400,height=3000,y=3000))
        context=decode(process(payload)['image'])
        self.assertEqual(context.height,2048)
        self.assertEqual(context.getpixel((1,1)),(255,255,0))
        payload['page']['y']=12000
        with self.assertRaises(ValueError):process(payload)
    def test_depth(self):
        m=Image.new('L',(640,360));ImageDraw.Draw(m).rectangle((320,0,640,360),fill=255)
        out=decode(process(dict(mode='depth',images=[self.url,encode(m)]))['image'])
        self.assertGreater(out.crop((670,100,1000,250)).getextrema()[0][1],out.crop((50,100,430,250)).getextrema()[0][1]+60)
        with self.assertRaises(ValueError):process(dict(mode='depth',images=[self.url,encode(Image.new('L',m.size))]))
    def test_pano(self):
        m=Image.new('RGB',(1024,512),'blue');ImageDraw.Draw(m).rectangle((0,0,510,512),fill='red')
        def center(yaw):return decode(process(dict(mode='panorama',images=[encode(m)],yaw=yaw))['image']).getpixel((576,324))
        self.assertEqual(center(90),(0,0,255));self.assertEqual(center(-90),(255,0,0));self.assertEqual(center(-180),center(180))
        with self.assertRaises(ValueError):process(dict(mode='panorama',images=[self.url]))
    def test_stage(self):
        m=Image.new('RGBA',(640,360));ImageDraw.Draw(m).rectangle((0,0,100,360),fill='green')
        out=process(dict(mode='stage',images=[self.url,encode(m)]))
        self.assertEqual(decode(out['overlay']).getpixel((5,10))[-1],255)
        self.assertEqual(decode(out['overlay']).getpixel((700,10))[-1],0)
        self.assertEqual(decode(process(dict(mode='layers',images=[self.url,encode(m)]))['image']).getpixel((5,10)),(0,128,0))
        with self.assertRaises(ValueError):process(dict(mode='layers',images=[self.url]))
    def test_ensemble(self):
        for size in [2,5]:
            people=[f"person with coat {i}" for i in range(size)]
            text=reference('a.png',' | '.join(people),'turn',5,1,'one')['138']['inputs']['external_h3_prompt']
            self.assertIn(f'Exactly {size} distinct people',text)
            for i in range(size):
                self.assertEqual(text.count(f'<Subject {i+1}> is {people[i]} in <Picture 1>'),1)
            self.assertNotIn(f'<Subject {size+1}>',text)
        with self.assertRaises(ValueError):reference('a.png','a | | b','turn',5,1,'one')
    def test_opening(self):
        for seconds in [5,12]:
            text=reference('a.png','actor','sits down',seconds,1,'one')['138']['inputs']['external_h3_prompt']
            timed=animate('a.png','turns',seconds,1,'one')['138']['inputs']['external_h3_prompt']
            for prompt,action in ((text,'sits down'),(timed,'turns')):
                spans=[line for line in prompt.splitlines() if line.startswith('00:')]
                self.assertEqual(spans,[f'00:00.000-00:{seconds:06.3f}'])
                self.assertIn(action,prompt)
                self.assertIn('<Picture 1>',prompt)
                self.assertNotIn('[Shot 2]',prompt)
if __name__=='__main__':unittest.main()
