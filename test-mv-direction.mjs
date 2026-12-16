import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cameraPrompt,filmProfiles,planMvDirection} from './mv-direction.mjs';

test('every profile produces contiguous H3-sized cuts for short and full music videos',()=>{
  for(const profile of Object.keys(filmProfiles)){
    for(const seconds of [6,12,23.667,179,300]){
      const result=planMvDirection({profile,seconds,bpm:127});
      let cursor=0;
      for(const cut of result.shots){
        assert.equal(cut.startFrame,cursor);
        assert(cut.frames>=24&&cut.frames<=192);
        assert.equal(cut.prompt,cameraPrompt(cut.settings));
        cursor+=cut.frames;
      }
      assert.equal(cursor,Math.round(seconds*24));
    }
  }
});

test('manual choices share the same output format and preserve direction and zoom values',()=>{
  const plan=planMvDirection({profile:'auto',brief:'宇宙軌道の救出劇',seconds:12});
  assert.equal(plan.profile,'space');
  const settings={...plan.shots[1].settings,framing:'medium',motion:'zoom',angle:'low',direction:'left',fov:30,endFov:12};
  assert.match(cameraPrompt(settings),/30度から12度/);
  assert.match(cameraPrompt(settings),/右側から左側/);
  assert.match(cameraPrompt(settings),/見上げる/);
  assert.throws(()=>cameraPrompt({...settings,endFov:1}),/画角/);
  assert.throws(()=>planMvDirection({seconds:5}),/全体尺/);
});
