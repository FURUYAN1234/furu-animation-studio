import {test} from 'node:test';
import assert from 'node:assert/strict';
import {poseAt,validateThree} from './three-plan.mjs';
import {prepareThree,sampleFrames} from './three-job.mjs';
import {start} from './server.mjs';
import {invoke} from './mcp.mjs';
const keys=[{frame:0,eye:[0,1,3],target:[0,0,0],fov:30},{frame:23,eye:[4,1,3],target:[0,0,0],fov:55}];
const plan={frames:24,keys};
test('camera interpolation, shot boundaries and motion sampling',()=>{
 const p=validateThree(plan);
 assert.deepEqual(poseAt(p.keys,11.5).eye,[2,1,3]);
 assert.equal(poseAt(p.keys,11.5).fov,42.5);
 p.keys[1].cut=true;assert.equal(poseAt(p.keys,22).fov,30);assert.equal(poseAt(p.keys,23).fov,55);
 assert.deepEqual(sampleFrames({frames:2}),[0,1]);
 assert.throws(()=>sampleFrames(p,[0,2,2]));
 assert.throws(()=>sampleFrames(p,[24]));
});
test('reject invalid storage ids, bad keys, unknown stages and overlarge jobs',()=>{
 for(const invalid of [{stage:'../'},{stage:'glb',assetId:'../evil'},{audioId:'file:///abc'},{stars:3.2},{frames:1441},{keys:[keys[0],keys[0]]},{keys:[keys[0],{...keys[1],eye:[0,0,0]}]},{fog:NaN},{title:'a'.repeat(73)}])
  assert.throws(()=>validateThree({...plan,...invalid}));
});
test('a saved project preview must use a current matching revision',async()=>{
 const projects={status:async()=>({revision:2,hash:'latest'})};
 await assert.rejects(prepareThree({id:'a',hash:'old',revision:1},{projects}),/最新/);
});
test('writing requires a live preview and consent; malformed GLB is rejected by importer',async()=>{
 const app=await start(undefined,{port:0});
 try{
  await assert.rejects(invoke(app,'studio_three_render',{plan,confirmed:true,hash:'a'.repeat(64)}),/試写/);
  await assert.rejects(invoke(app,'studio_three_render',{plan}),/許可/);
  await invoke(app,'studio_production_mode',{value:'mv',confirmed:true});
  await assert.rejects(invoke(app,'studio_mv_import',{kind:'glb',base64:'QUFBQQ==',confirmed:true}),/96 MiB/);
 }finally{app.close()}
});
test('isolated renderer retries startup once and never duplicates a failed frame',async()=>{
 const {withRenderer}=await import('./three-job.mjs');
 const calls=[];
 const ok=await withRenderer(['a','b'],async bin=>{
  calls.push(bin);
  if(bin==='a')throw Object.assign(Error('startup'),{code:'STUDIO_BROWSER_START'});
  return 'frame';
 });
 assert.equal(ok,'frame');assert.deepEqual(calls,['a','b']);
 await assert.rejects(withRenderer(['a','b'],async bin=>{calls.push(bin);throw Error('render')}),/render/);
 assert.deepEqual(calls,['a','b','a']);
});
