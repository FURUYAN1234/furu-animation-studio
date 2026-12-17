import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cameraPrompt,planMvDirection} from './mv-direction.mjs';

test('the timing guide produces contiguous H3-sized cuts for short and full videos',()=>{
    for(const seconds of [6,12,23.667,179,300]){
      const result=planMvDirection({seconds,bpm:127});
      let cursor=0;
      for(const cut of result.shots){
        assert.equal(cut.startFrame,cursor);
        assert(cut.frames>=24&&cut.frames<=192);
        assert.equal(cut.prompt,cameraPrompt(cut.settings));
        cursor+=cut.frames;
      }
      assert.equal(cursor,Math.round(seconds*24));
    }
});

test('manual choices share the same output format and preserve direction and zoom values',()=>{
  const plan=planMvDirection({brief:'宇宙軌道の救出劇',seconds:12});
  assert.equal(plan.shots[0].settings.setting,'宇宙軌道の救出劇');
  const settings={...plan.shots[1].settings,framing:'medium',motion:'zoom',angle:'low',direction:'left',fov:30,endFov:12};
  assert.match(cameraPrompt(settings),/30度から12度/);
  assert.match(cameraPrompt(settings),/右側から左側/);
  assert.match(cameraPrompt(settings),/見上げる/);
  assert.throws(()=>cameraPrompt({...settings,endFov:1}),/画角/);
  assert.throws(()=>planMvDirection({seconds:5}),/全体尺/);
});

test('an offset first beat aligns the cuts and the brief reaches the shared shot settings',()=>{
  const plan=planMvDirection({brief:'波止場で出会う救助機',seconds:12,bpm:120,firstBeat:.25});
  assert.deepEqual(plan.shots.map(shot=>shot.startFrame),[0,78,150,222]);
  assert.equal(plan.shots[0].settings.setting,'波止場で出会う救助機');
  assert.throws(()=>planMvDirection({seconds:12,firstBeat:.25}),/BPM/);
});

test('AI-authored shots preserve free staging and unequal frame lengths without a genre preset',()=>{
  const input={seconds:9,brief:'指先から紙の駅が起き上がる',shots:[
    {label:'静かな指先',frames:72,settings:{framing:'close',subject:'紙の車掌',action:'切符に指を置く'}},
    {label:'駅の見開き',frames:144,settings:{motion:'craneDown',angle:'high',light:'切り紙に朝日が透ける'}},
  ]};
  const plan=planMvDirection(input);
  assert.deepEqual(plan.shots.map(shot=>[shot.label,shot.startFrame,shot.frames]),[
    ['静かな指先',0,72],['駅の見開き',72,144],
  ]);
  assert.match(plan.shots[1].prompt,/切り紙に朝日が透ける/);
  assert.throws(()=>planMvDirection({...input,seconds:10}),/フレーム数の合計/);
});
