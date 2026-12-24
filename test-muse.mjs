import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {videoSettings,makePayload,generateMuse,localMuse,model} from './muse.mjs';
import {invoke} from './mcp.mjs';
const api={hasKey:k=>k==='muse',muse:()=>{},allowWrite:true};

test('optional Muse, local override and permission boundaries',()=>{
 assert.equal(videoSettings({},{hasKey:()=>false}).use,'h3');
 assert.equal(videoSettings({},api).use,'h3');
 assert.equal(videoSettings({videoProvider:'auto'},api).use,'muse');
 assert.equal(videoSettings({videoProvider:'h3'},api).use,'h3');
 assert.equal(videoSettings({videoProvider:'review'},{hasKey:()=>false}).use,'review');
 assert.throws(()=>videoSettings({videoProvider:'muse'},{hasKey:()=>false}));
 assert.throws(()=>videoSettings({videoProvider:'auto'},{...api,allowWrite:false}));
 assert.throws(()=>videoSettings({videoProvider:'unknown'},api));
 for(const p of [{seconds:3,videoAudio:'muse'},{seconds:4.5,videoAudio:'muse'},{seconds:4,videoAudio:'muse',singing:{}},{seconds:31},{seconds:9,videoProvider:'review'}]){
   assert.throws(()=>videoSettings({videoProvider:'muse',...p},api,true));
 }
 assert.equal(videoSettings({videoProvider:'muse',seconds:4,videoAudio:'muse'},api,true).audio,'muse');
});
test('rounded billing and guides, no video upload',()=>{
 const payload=makePayload({frames:97,vertical:true,image:'local',audio:'track',motion:'glide'});
 assert.equal(payload.duration,5);
 assert.equal(payload.ratio,'9:16');
 assert.equal(payload.model,model);
 assert.equal(payload.reference_videos,undefined);
 assert.equal(payload.reference_audios[0].audio_url,'track');
 assert.match(payload.prompt,/@Audio1/);
 assert.equal(makePayload({frames:1}).duration,4);
 assert.throws(()=>makePayload({frames:721}));
});
test('disallow arbitrary service targets and unconfirmed MCP request',async()=>{
 for(const path of ['https://example.com','/v1/videos/../users','/v1/videos/a?leak=1']){
   await assert.rejects(localMuse('placeholder',path));
 }
 const calls=[];
 await assert.rejects(invoke({op:async name=>{calls.push(name);return {}}},'studio_muse_review',{approve:true,watched:true}));
 assert.deepEqual(calls,['status']);
});
test('accepted job cannot be silently replaced or resubmitted',async t=>{
 const tmp=await mkdtemp(join(tmpdir(),'studio-muse-'));
 t.after(()=>rm(tmp,{recursive:true,force:true}));
 for(const [failure,pattern] of [['id',/一致/],['api',/HTTP 403/],['file',/MP4/],['fail',/失敗/],['lost',/不明/],['pass',null]]){
   const calls=[],task={};
   const upstream={muse:async(path,payload)=>{
     calls.push(path);
     if(payload&&failure==='lost')throw Error('do not echo this');
     if(failure==='api')return {status:403};
     if(path.endsWith('content'))return {status:200,bytes:Buffer.from(failure==='file'?'invalid':'0000ftypmp42')};
     const status=payload?'queued':failure==='fail'?'failed':calls.length===2?'in_progress':'completed';
     return {status:200,bytes:Buffer.from(JSON.stringify({id:failure==='id'&&!payload?'other':'abc_9',status}))};
   }};
   const go=generateMuse(upstream,makePayload({frames:72}),tmp,0,task,{pause:async()=>{}});
   if(pattern)await assert.rejects(go,pattern);
   else {
     await go;
     assert.equal(task.museStatus,'completed');
     assert.equal(JSON.parse(await readFile(join(tmp,'muse-0.json'),'utf8')).id,task.museJob);
   }
   assert.equal(calls.filter(x=>x==='/v1/videos').length,1);
 }
});

test('retry reads only, recover the same accepted job after an interrupted download',async t=>{
 const tmp=await mkdtemp(join(tmpdir(),'muse-retry-'));
 t.after(()=>rm(tmp,{recursive:true,force:true}));
 let posts=0,reads=0,downloads=0;
 const api={muse:async(path,body)=>{
   if(body)posts++;
   else if(path==='/v1/videos/video_1'){
     if(++reads===1)return {status:404};
     if(reads===2)throw Error('socket');
   }else if(path==='/v1/videos/video_1/content'){
     if(++downloads===1)return {status:503};
     return {status:200,bytes:Buffer.from('0000ftypmp42')};
   }else assert.fail('unexpected target');
   return {status:200,bytes:Buffer.from(JSON.stringify({id:'video_1',status:'completed'}))};
 }};
 const payload=makePayload({frames:96}),pause=async()=>{};
 await generateMuse(api,payload,tmp,0,{},{pause});
 assert.deepEqual([posts,reads,downloads],[1,3,2]);
 const {resumeMuse}=await import('./muse.mjs');
 await resumeMuse(api,tmp,0,{},{pause});
 assert.equal(posts,1);
 let attempts=0;
 await assert.rejects(resumeMuse({muse:async(path,body)=>{assert.equal(body,undefined);attempts++;return {status:404}}},tmp,0,{},{pause}),/404/);
 assert.ok(attempts>1&&attempts<12);
 await assert.rejects(resumeMuse(api,tmp,1,{},{pause}),/保存/);
 assert.equal(posts,1);
});
