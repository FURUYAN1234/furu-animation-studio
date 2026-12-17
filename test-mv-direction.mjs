import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cameraPrompt,planMvDirection,validateMvIdeas} from './mv-direction.mjs';
import {expandMvIdea,suggestMvIdeas} from './mv-concepts.mjs';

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
    {label:'駅の見開き',frames:144,settings:{motion:'craneDown',angle:'high',light:'切り紙に朝日が透ける'},
      notes:{visualBeat:'駅がせり上がる',soundCue:'折り目の音で曲入り',transition:'紙の白から空に切り替える'}},
  ]};
  const plan=planMvDirection(input);
  assert.deepEqual(plan.shots.map(shot=>[shot.label,shot.startFrame,shot.frames]),[
    ['静かな指先',0,72],['駅の見開き',72,144],
  ]);
  assert.match(plan.shots[1].prompt,/切り紙に朝日が透ける/);
  assert.equal(plan.shots[1].notes.soundCue,'折り目の音で曲入り');
  assert.throws(()=>planMvDirection({...input,seconds:10}),/フレーム数の合計/);
});

test('concepts describe distinct opening actions, turns and final images',()=>{
  const first={title:'水面の入口',premise:'水滴だけが先に風の向きを知る',opening:'ガラスの水滴が上へ動く',
    turn:'窓を開けると街の旗が静止する',ending:'窓を閉めた室内で影だけが揺れる',
    sound:'窓の留め具で伴奏が入る',technique:'窓ガラスは実写、室内の影は2Dで合成'};
  const second={...first,title:'風の見取り図',premise:'紙の地図が街の風を記憶する',
    opening:'閉じた地図の折り目から紙吹雪が出る',turn:'紙吹雪が進んだ道の形に並ぶ',
    ending:'地図の端だけが元の形に巻き戻る'};
  assert.deepEqual(validateMvIdeas([first,second]),[first,second]);
  assert.throws(()=>validateMvIdeas([first,{...first,title:'別名'}]),/導入/);
});

test('the approved provider workflow uses the brief and accepts an original cut rhythm',async()=>{
  const first={title:'シャッターの音',premise:'店の音が順番に戻る',opening:'真っ暗な店で鍵だけ光る',
    turn:'閉じたシャッターに外から光の筋が入る',ending:'鍵を抜いた手に朝日が当たる',
    sound:'鍵の音から伴奏につなぐ',technique:'手元の2Dと通りの3Dを同じ撮影でつなぐ'};
  const second={...first,title:'通りの息づかい',premise:'見下ろした窓から順番に朝が始まる',
    opening:'遠景の屋根から湯気が一筋上がる',turn:'開店を待つ影が店の中へ入る',ending:'最後の窓だけまだ暗い'};
  const request={brief:'明け方の商店街',keep:'声は入れない',references:'影の変化で最初の転換を見せる',seconds:9};
  let calls=0;
  const api={hasKey:provider=>provider==='openai',send:async(url,payload)=>{
    calls++;
    assert.equal(url,'https://api.openai.com/v1/responses');
    assert.equal(payload.store,false);
    const input=JSON.parse(payload.input[1].content);
    assert.equal(input.keep,'声は入れない');
    assert.equal(input.references,request.references);
    const result=calls===1?{ideas:[first,second]}:{shots:[
      {frames:64,label:'鍵の光',settings:{subject:'鍵',framing:'close'}},
      {frames:152,label:'通りを見せる',settings:{motion:'crane',light:'店の窓から薄明かり'},
        notes:{soundCue:'足音が止まった後に曲を入れる'}},
    ]};
    return {output:[{content:[{type:'output_text',text:JSON.stringify(result)}]}]};
  }};
  await assert.rejects(suggestMvIdeas({...api,allowWrite:false},request),/接続/);
  assert.equal(calls,0);
  const ideas=await suggestMvIdeas(api,request);
  const plan=await expandMvIdea(api,{...request,idea:ideas.ideas[0]});
  assert.equal(calls,2);
  assert.deepEqual(plan.shots.map(shot=>[shot.startFrame,shot.frames]),[[0,64],[64,152]]);
  assert.equal(plan.shots[1].notes.soundCue,'足音が止まった後に曲を入れる');
});
