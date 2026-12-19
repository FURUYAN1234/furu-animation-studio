import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {createSceneProjects} from './scene-projects.mjs';
import {songSamples,validateScenePlan} from './scene-plan.mjs';
import {suggestSceneDirection} from './scene-direction.mjs';

const song='00000000-0000-4000-8000-000000000001';
const video='00000000-0000-4000-8000-000000000002';
const cutId='00000000-0000-4000-8000-000000000003';
const assets=new Map([[song,'audio'],[video,'video']]);
const plan=()=>({
  schemaVersion:1,mode:'mv',fps:24,songId:song,strength:'active',
  budget:{seconds:300,maxApiCalls:1},
  cuts:[{cutId,startFrame:0,frames:96,mode:'hybrid',
    source:{kind:'video',assetId:video,inFrame:0,outFrame:96,sync:'locked'},
    camera:{move:'hold',travelM:0,verticalFovDeg:38,keys:[0,95]},
    matte:{kind:'chroma'},sceneId:'platform',protected:['mouth']}],
});

test('a hybrid cut preserves exact 48 kHz sample ranges and rejects bad timings',()=>{
  const input=plan();
  const valid=validateScenePlan(input,assets);
  assert.deepEqual(songSamples(valid,valid.cuts[0]),{start:0,length:192000});
  assert.throws(()=>validateScenePlan({...input,cuts:[{...input.cuts[0],startFrame:1}]},assets),/隙間/);
  assert.throws(()=>validateScenePlan({...input,cuts:[{...input.cuts[0],
    source:{...input.cuts[0].source,outFrame:95}}]},assets),/尺/);
  assert.throws(()=>validateScenePlan({...input,cuts:[{...input.cuts[0],
    camera:{...input.cuts[0].camera,move:'orbit',travelM:.8}}]},assets),/口元/);
  assert.throws(()=>validateScenePlan({...input,cuts:[{...input.cuts[0],
    camera:{...input.cuts[0].camera,move:'truck',travelM:.8}}]},assets),/カメラ軌道/);
});

test('matched camera measurements bind every key and preserve zoom without inventing a 3D actor',()=>{
  const input=plan();
  const start={frame:0,yaw:38,pitch:-13,radius:5,fov:33,shiftX:-.08};
  const end={frame:95,yaw:-22,pitch:24,radius:5,fov:19};
  const camera={move:'match',travelM:0,verticalFovDeg:33,keys:[0,95],track:[start,end]};
  input.cuts[0].camera=camera;
  const valid=validateScenePlan(input,assets).cuts[0];
  assert.equal(valid.camera.track[1].fov,19);
  assert.equal(valid.camera.track[1].shiftY,0);
  assert.throws(()=>validateScenePlan({...input,cuts:[{...input.cuts[0],
    camera:{...camera,track:[start,{...end,frame:94}]}}]},assets),/撮影時刻/);
});

test('tracked subject anchors bind ordered frames and bounded rectangles to the adopted cut',()=>{
  const input=plan();
  const a={frame:40,box:[.1,.15,.8,.99]},b={frame:8,box:[.04,.2,.9,.93]};
  input.cuts[0].matte={kind:'tracked',anchors:[a,b]};
  assert.deepEqual(validateScenePlan(input,assets).cuts[0].matte.anchors,[b,a]);
  input.cuts[0].matte.anchors=[a,{...b,frame:40}];
  assert.throws(()=>validateScenePlan(input,assets),/異なるフレーム/);
  input.cuts[0].matte.anchors=[{...b,box:[.3,.1,.1,.9]}];
  assert.throws(()=>validateScenePlan(input,assets),/囲む範囲/);
  input.cuts[0].matte.anchors=[{...b,frame:96}];
  assert.throws(()=>validateScenePlan(input,assets),/フレームの範囲/);
});

test('approval binds the saved media and limits concurrent direction requests',async t=>{
  const home=await mkdtemp(join(tmpdir(),'studio-scene-test-'));
  t.after(()=>rm(home,{recursive:true,force:true}));
  const media=join(home,'media');
  await mkdir(media);
  const speech=join(media,video+'.singing.json');
  await Promise.all([
    writeFile(join(media,song+'.audio'),'test song'),
    writeFile(join(media,video+'.video'),'test clip'),
    writeFile(speech,JSON.stringify({song,start:0,frames:96})),
  ]);
  const projects=createSceneProjects({directory:join(home,'projects'),mediaDirectory:media,sceneMediaDirectory:media});
  const saved=await projects.write({plan:plan()});
  await assert.rejects(projects.accepted(saved),/先に採用/);
  await projects.adopt({...saved,confirmed:true});
  assert.equal((await projects.accepted(saved)).hash,saved.hash);
  const results=await Promise.allSettled([projects.reserveDirection(saved),projects.reserveDirection(saved)]);
  assert.deepEqual(results.map(result=>result.status).sort(),['fulfilled','rejected']);
  await writeFile(speech,JSON.stringify({song,start:1,frames:96}));
  await assert.rejects(projects.accepted(saved),/開始フレーム/);
});

test('a disabled plan does not issue provider calls and a hybrid suggestion protects the mouth',async()=>{
  let called=false;
  const api={hasKey:()=>true,send:()=>{called=true;}};
  const active=await suggestSceneDirection(api,{design:validateScenePlan(plan(),assets)},{});
  assert.equal(active.rows[0].selection,'hybrid');
  const input=plan();
  input.strength='off';
  const {source}=input.cuts[0];
  input.cuts=[{cutId,startFrame:0,frames:96,mode:'keep2d',source}];
  const disabled=await suggestSceneDirection(api,{design:validateScenePlan(input,assets)},{confirmed:true});
  assert.equal(disabled.rows[0].selection,'keep');
  assert.equal(called,false);
});

test('city and custom stages bind physical settings and registered materials',()=>{
 const input=plan();
 const city={cutId,startFrame:0,frames:96,mode:'scene3d',source:{kind:'scene'},sceneId:'ruinedCity',
  environment:{lighting:'night',weather:'rain'},city:{seed:0,collapse:true},
  camera:{move:'dive',travelM:40,verticalFovDeg:42,keys:[0,95]}};
 input.cuts=[city];
 const normalized=validateScenePlan(input,assets).cuts[0];
 assert.deepEqual(normalized.city,{seed:0,collapse:true,quality:'production'});
 assert.equal(normalized.camera.travelM,40);
 assert.throws(()=>validateScenePlan({...input,cuts:[{...city,engine:'formframe'}]},assets),/描画方式/);
 assert.throws(()=>validateScenePlan({...input,cuts:[{...city,city:{seed:-1}}]},assets),/配置番号/);
 const glb='00000000-0000-4000-8000-000000000004';
 const marks='00000000-0000-4000-8000-000000000005';
 const hybrid={...plan().cuts[0],stageAssetId:glb,sceneId:'customGlb',environment:{lighting:'day'},
  camera:{move:'solve',keys:[0,95],verticalFovDeg:42,sourceAssetId:video,solveAssetId:marks}};
 input.cuts=[hybrid];
 assert.throws(()=>validateScenePlan(input,assets),/camera素材/);
 const registry=new Map([...assets,[glb,'glb'],[marks,'camera']]);
 assert.equal(validateScenePlan(input,registry).cuts[0].stageAssetId,glb);
 assert.throws(()=>validateScenePlan({...input,cuts:[{...hybrid,stageAssetId:video}]},registry),/glb素材/);
});
