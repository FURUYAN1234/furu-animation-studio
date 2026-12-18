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

test('timing-only plans seed editable H3 directions and retain them through sharing',()=>{
  const instructions={actorMotion:'腰を落として跳ぶ',worldMotion:'水面が割れる',cameraWork:'足元から真上に回り込む'};
  const guide=planMvDirection({seconds:9,...instructions});
  const shots=guide.shots.map(({label,frames,settings})=>({label,frames,settings}));
  const shared=planMvDirection({seconds:9,...instructions,shots});
  assert.deepEqual(shared,guide);
  for(const shot of shared.shots){
    for(const text of Object.values(instructions))assert.ok(shot.prompt.includes(text));
    assert.doesNotMatch(shot.prompt,/固定する|目の高さ/);
    assert.match(cameraPrompt({...shot.settings,cameraWork:''}),/固定する/);
  }
  assert.throws(()=>planMvDirection({seconds:9,cameraWork:'長'.repeat(181)}),/180/);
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

test('the approved provider turns a still image into the strongest concept and its edit-ready shots',async()=>{
  const first={title:'シャッターの音',premise:'店の音が順番に戻る',opening:'真っ暗な店で鍵だけ光る',
    turn:'閉じたシャッターに外から光の筋が入る',ending:'鍵を抜いた手に朝日が当たる',
    sound:'鍵の音から伴奏につなぐ',technique:'手元の2Dと通りの3Dを同じ撮影でつなぐ'};
  const second={...first,title:'通りの息づかい',premise:'見下ろした窓から順番に朝が始まる',
    opening:'遠景の屋根から湯気が一筋上がる',turn:'開店を待つ影が店の中へ入る',ending:'最後の窓だけまだ暗い'};
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOkk3GkAAAAASUVORK5CYII=';
  const movement={actorMotion:'駆け出す',worldMotion:'店の軒先が波打つ',cameraWork:'横から追う'};
  const request={...movement,keep:'声は入れない',imageNotes:'商店街の影',referenceImages:[png],seconds:9};
  const shots=[
    {frames:64,label:'一本の湯気',settings:{subject:'屋根から立ちのぼる湯気',framing:'close'}},
    {frames:152,label:'通りを見せる',settings:{motion:'crane',light:'店の窓から薄明かり'},
      notes:{soundCue:'足音が止まった後に曲を入れる'}},
  ];
  const reason='静かな遠景の中で湯気だけが動き、観客の視線が自然に集まる。';
  let calls=0;
  const api={hasKey:provider=>provider==='openai',send:async(url,payload)=>{
    calls++;
    assert.equal(url,'https://api.openai.com/v1/responses');
    assert.equal(payload.store,false);
    const [brief,image]=payload.input[1].content;
    const input=JSON.parse(brief.text);
    assert.match(payload.input[0].content,/人物と背景が大きく動く/);
    for(const [key,value] of Object.entries(movement))assert.equal(input[key],value);
    assert.equal(input.keep,'声は入れない');
    assert.equal(input.imageNotes,request.imageNotes);
    assert.equal(input.brief,'');
    assert.equal(input.totalFrames,216);
    assert.equal(Object.hasOwn(input,'references'),false);
    assert.equal(Object.hasOwn(input,'referenceImages'),false);
    assert.deepEqual(image,{type:'input_image',image_url:png});
    const result=calls===1?{ideas:[first,second],selectedIndex:1,selectionReason:reason,shots}:{shots};
    return {output:[{content:[{type:'output_text',text:JSON.stringify(result)}]}]};
  }};
  await assert.rejects(suggestMvIdeas({...api,allowWrite:false},request),/接続/);
  await assert.rejects(suggestMvIdeas(api,{...request,referenceImages:[]}),/参考画像/);
  await assert.rejects(suggestMvIdeas(api,{...request,referenceImages:['https://example.com/video.mp4']}),/静止画像/);
  await assert.rejects(suggestMvIdeas(api,{...request,referenceImages:[png.replace('iVBORw0KGgo','AAAAAAAAAAA')]}),/ファイル形式/);
  assert.equal(calls,0);
  await assert.rejects(suggestMvIdeas(api,{...request,actorMotion:'走'.repeat(181)}),/180/);
  assert.equal(calls,0);
  const ideas=await suggestMvIdeas(api,request);
  for(const [key,value] of Object.entries(movement))assert.equal(ideas.plan[key],value);
  assert.equal(calls,1);
  assert.equal(ideas.selectedIndex,1);
  assert.equal(ideas.selectionReason,reason);
  assert.deepEqual(ideas.plan.idea,second);
  assert.equal(JSON.stringify(ideas).includes(png),false);
  const plan=await expandMvIdea(api,{...request,idea:ideas.plan.idea});
  for(const [key,value] of Object.entries(movement))assert.equal(plan[key],value);
  assert.equal(calls,2);
  assert.deepEqual(plan.shots.map(shot=>[shot.startFrame,shot.frames]),[[0,64],[64,152]]);
  assert.equal(plan.shots[1].notes.soundCue,'足音が止まった後に曲を入れる');
});

test('editable anime studies carry visual acting to H3 and leave quick inserts for editing',()=>{
  for(const performance of ['glance','rush','faceoff','chase'])for(const lens of ['auto','round','floor','depth','locked']){
    for(const seconds of [6,15,24,24.1,30,72,300]){
      const study={performance,lens,finish:'ink',motif:'銀の糸',insert:true};
      const plan=planMvDirection({study,seconds,bpm:151,firstBeat:.17});
      let at=0;
      for(const shot of plan.shots){
        assert.equal(shot.startFrame,at);
        at+=shot.frames;
        assert.ok(shot.frames>=24&&shot.frames<=192);
        assert.equal(shot.prompt,cameraPrompt(shot.settings));
        assert.match(shot.prompt,/銀の糸/);
        assert.doesNotMatch(shot.prompt,/フレーム|強拍|編集時/);
        if(lens==='locked')assert.match(shot.prompt,/固定カメラ/);
      }
      assert.equal(at,Math.round(seconds*24));
      assert.equal(plan.shots.filter(s=>s.notes.transition.includes('2〜4')).length,1);
      assert.equal(new Set(plan.shots.slice(0,4).map(s=>s.settings.action)).size,4);
      const shots=plan.shots.map(({frames,label,settings,notes})=>({frames,label,settings,notes}));
      assert.deepEqual(planMvDirection({study,seconds,bpm:151,firstBeat:.17,shots}),plan);
    }
  }
});

test('study is opt-in, accepts personal overrides and rejects malformed values',()=>{
  const study={performance:'glance'};
  const plan=planMvDirection({seconds:15,study});
  assert.match(plan.shots[0].prompt,/真上.*魚眼/);
  assert.match(plan.shots[2].notes.visualBeat,/開始画.*人差し指/);
  assert.doesNotMatch(plan.shots[2].prompt,/開始画/);
  assert.doesNotMatch(JSON.stringify(plan),/2〜4/);
  assert.equal(planMvDirection({seconds:15}).study,undefined);
  const custom=planMvDirection({seconds:15,study,cameraWork:'横位置で固定',actorMotion:'手を振る',worldMotion:'凪'});
  assert.match(custom.shots[0].prompt,/横位置で固定/);
  assert.doesNotMatch(custom.shots[0].prompt,/魚眼|振り返る/);
  for(const invalid of [null,[],{},{performance:'constructor'},{...study,bad:true},{...study,insert:1},{...study,lens:'toString'},{...study,finish:'unknown'},{...study,motif:'x'.repeat(61)}]){
    assert.throws(()=>planMvDirection({seconds:10,study:invalid}),/演出案/);
  }
});

test('pursuit commits to full-body changes and a camera path with visible endpoints',()=>{
  const study={performance:'chase'};
  const {shots}=planMvDirection({seconds:16,study});
  assert.match(shots[0].prompt,/左右の脚.*入れ替わり/);
  assert.match(shots[0].prompt,/真横.*追い越し.*90度.*正面顔/);
  assert.match(shots[1].prompt,/足の下.*背を追う/);
  assert.match(shots[2].prompt,/背後.*進路全体/);
  assert.match(shots[3].prompt,/足元.*目元/);
  const fixed=planMvDirection({seconds:16,study,cameraWork:'動かさない'});
  assert.ok(fixed.shots.every(s=>s.settings.cameraWork==='動かさない'));
});
