import {test} from 'node:test';
import assert from 'node:assert/strict';
import {start,startupTarget} from './server.mjs';
import {invoke} from './mcp.mjs';
import {direct,validate} from './providers.mjs';
import {execFile,spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {promisify} from 'node:util';
process.env.STUDIO_PORT='0';
const board={image:'data:image/png;base64,AAAA',width:1200,height:1600,subtitles:true,music:'pop',shots:[{box:[0,0,500,500],label:'test',actor:'A',voice:'Kore',seconds:5,seed:1,line:'こんにちは',style:'明るく',subject:'woman',action:'turn'}]};
test('standalone guards, editing, MCP proposal and consent',async()=>{
 const app=await start();try{
 const r=await fetch(app.origin);
 assert.equal(r.status,200);
 const cookie=r.headers.get('Set-Cookie').split(';')[0];
 const post=(route,origin)=>fetch(app.origin+'/'+route,{method:'POST',headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(board)});
 assert.equal((await post('render','http://bad.local')).status,403);
 assert.equal((await post('render',app.origin)).status,400);
 assert.equal((await post('draft',app.origin)).status,200);
 const draft=await invoke(app,'studio_storyboard');
 assert(!draft.image);assert.equal(draft.shots[0].voice,'Kore');
 await assert.rejects(invoke(app,'studio_render',{}),/承認/);
 await assert.rejects(invoke(app,'studio_plan',{}),/承認/);
 await assert.rejects(invoke(app,'studio_propose',{quality:'bad'}),/画質/);
 await invoke(app,'studio_propose',{music:'jazz',quality:'anime1080'});
 assert.equal((await app.op('status')).review.proposal.quality,'anime1080');
 assert.equal((await app.op('status')).review.proposal.music,'jazz');
 assert.equal((await invoke(app,'studio_storyboard')).music,'pop')
 }finally{app.close()}
});
test('one-use verifier activation, forbidden origins, no session in URLs',async()=>{
 const a=await start({source:'http://127.0.0.1:12345',hasKey:()=>true});
 try{
 const port=Number(new URL(a.origin).port);
 await assert.rejects(startupTarget(port,false),/確認できません/);
 assert.deepEqual(await startupTarget(port,false,true),{port,origin:a.origin,linked:true});
 assert.equal((await fetch(a.origin)).status,403);
 assert.equal((await a.op('status')).mcp.connected,false);
 const {action,grant}=a.issue();
 const send=origin=>fetch(action,{method:'POST',headers:{origin},body:new URLSearchParams({grant}),redirect:'manual'});
 assert.equal((await send('https://invalid.test')).status,403);
 assert.equal((await send('http://127.0.0.1:12345')).status,303);
 assert.equal((await send('http://127.0.0.1:12345')).status,403)
 }finally{a.close()}
});
test('launcher reuses the running editor and rejects an unrelated listener',async()=>{
 const editor=await start();
 const unrelated=createServer((req,res)=>res.end('<title>FURU Animation Studio</title>'));
 const run=(flag,port)=>promisify(execFile)(process.execPath,['server.mjs',flag],{
  env:{...process.env,STUDIO_PORT:port,STUDIO_NO_OPEN:'1'},timeout:5000
 });
 try{
  const {port}=new URL(editor.origin);
  for(const flag of ['--reuse-running','--open']){
   const {stdout}=await run(flag,port);
   assert.match(stdout,/Running instance found/);
   assert.ok(stdout.includes(editor.origin));
  }
  assert.equal((await fetch(editor.origin)).status,200);
  await new Promise((resolve,reject)=>unrelated.once('error',reject).listen(0,'127.0.0.1',resolve));
  await assert.rejects(startupTarget(unrelated.address().port,false,true),/確認できません/);
  for(const flag of ['--reuse-running','--open']){
   await assert.rejects(run(flag,String(unrelated.address().port)),{
    code:1,stderr:/この版の FURU Animation Studio を確認できません/
   });
  }
 }finally{
  editor.close();
  unrelated.close();
 }
});
test('launcher preserves the previous editor session during a compatible update',async()=>{
 const editor=await readFile(new URL('./studio.html',import.meta.url),'utf8');
 const previous=editor.replace(/(　\/　)\d+\.\d+\.\d+(?= <span>)/u,(_,prefix)=>prefix+'1.0.0');
 assert.notEqual(previous,editor);
 const legacy=createServer((req,res)=>{
  res.setHeader('Set-Cookie','studio_0000000000='+'0'.repeat(60)+'; HttpOnly; SameSite=Strict; Path=/');
  res.end(previous);
 });
 try{
  await new Promise((resolve,reject)=>legacy.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port=String(legacy.address().port);
  const {stdout}=await promisify(execFile)(process.execPath,['server.mjs','--reuse-running'],{
   env:{...process.env,STUDIO_PORT:port,STUDIO_NO_OPEN:'1'},timeout:5000
  });
  assert.match(stdout,/Running instance found/);
  assert.match(stdout,/編集中の v1\.0\.0/);
  assert.ok(stdout.includes('http://127.0.0.1:'+port));
  assert.equal(await (await fetch('http://127.0.0.1:'+port)).text(),previous);
 }finally{legacy.close()}
});
test('launcher prefers this version beside an earlier Studio and keeps the earlier editor running',async()=>{
 const current=await readFile(new URL('./studio.html',import.meta.url),'utf8');
 const compatible=current.replace(/(　\/　)\d+\.\d+\.\d+(?= <span>)/u,(_,prefix)=>prefix+'1.0.1');
 let previous=compatible.replace('FURU Animation Studio','FURU Animation Studio legacy example');
 const legacy=createServer((req,res)=>{
  res.setHeader('Set-Cookie','studio_0000000000='+'0'.repeat(60)+'; HttpOnly; SameSite=Strict; Path=/');
  res.end(previous);
 });
 let currentEditor;
 try{
  await new Promise((resolve,reject)=>legacy.once('error',reject).listen(0,'127.0.0.1',resolve));
  const oldPort=legacy.address().port;
  const unused=await startupTarget(oldPort,true);
  assert.ok(unused.available);
  assert.ok(unused.port>oldPort&&unused.port<=oldPort+5);
  await assert.rejects(startupTarget(oldPort,false),/この版の FURU Animation Studio を確認できません/);
  currentEditor=await start(undefined,{port:unused.port});
  assert.equal((await startupTarget(oldPort,true)).origin,currentEditor.origin);
  assert.equal(await (await fetch(currentEditor.origin)).text(),current);
  assert.equal(await (await fetch('http://127.0.0.1:'+oldPort)).text(),previous);
  previous=compatible;
  assert.equal((await startupTarget(oldPort,true)).origin,currentEditor.origin);
  assert.equal((await startupTarget(oldPort,false)).version,'1.0.1');
 }finally{
  currentEditor?.close();
  legacy.close();
 }
});
test('panel coordinates, consistent casting, bad bounds',async()=>{
 const p=await direct({send:async()=>({output:[{content:[{type:'output_text',text:JSON.stringify(board)}]}]})},board);
 assert.deepEqual(p.shots[0].box,[0,0,600,800]);p.shots[0].box[2]=1;
 assert.throws(()=>validate(p))
});
test('stdio initialization, tool discovery and live status',async()=>{
 const cp=spawn(process.execPath,['server.mjs','--mcp'],{windowsHide:true});
 const it=createInterface({input:cp.stdout})[Symbol.asyncIterator]();
 async function rpc(id,method,params){
 cp.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
 if(id)return JSON.parse((await it.next()).value).result
 }
 try{
 assert.equal((await rpc(1,'initialize',{protocolVersion:'2025-06-18'})).protocolVersion,'2025-06-18');
 await rpc(undefined,'notifications/initialized',{});
 assert.deepEqual((await rpc(2,'tools/list',{})).tools.map(t=>t.name).sort(),[
  'studio_3d_tools_setup','studio_3d_tools_status','studio_background_create','studio_background_import',
  'studio_environment','studio_fx_install','studio_fx_plan','studio_fx_status','studio_muse_resume','studio_muse_review','studio_mv_clip','studio_mv_dialogue','studio_mv_direction','studio_mv_direction_read','studio_mv_export','studio_mv_ideas','studio_mv_import','studio_mv_logo','studio_mv_mix','studio_mv_score',
  'studio_plan','studio_production_mode','studio_prompt_kit','studio_propose','studio_render','studio_scene_adopt','studio_scene_direction',
  'studio_scene_export','studio_scene_render','studio_scene_save','studio_scene_status',
  'studio_short_advice','studio_status','studio_storyboard','studio_three_import','studio_three_preview','studio_three_render','studio_three_reopen'
 ]);
 const out=await rpc(3,'tools/call',{name:'studio_status',arguments:{}});
 assert.equal(JSON.parse(out.content[0].text).keys.openai,false)
 }finally{cp.stdin.end()}
});
test('speaker type, consistency and uncertainty',async()=>{
 const b=structuredClone(board);b.shots[0].voiceGroup='male';
 assert.throws(()=>validate(b),/区分/);
 b.shots[0].voice='Orus';validate(b);
 b.shots.push({...b.shots[0],voice:'Puck'});
 assert.throws(()=>validate(b),/統一/);
 const plan=await direct({send:async()=>({output:[{content:[{type:'output_text',text:JSON.stringify(b)}]}]})},b);
 assert.deepEqual(plan.shots.map(s=>s.voice),['Orus','Orus']);
 assert.equal(plan.shots[0].art,'gpt')
});

test('cue limits and distinct character voices',()=>{
 const b=structuredClone(board);b.shots[0].cue=-1;assert.throws(()=>validate(b),/開始/);
 b.shots[0].cue=2.19;assert.equal(validate(b).shots[0].cue,2.19)
});test('automatic speech beats, silent reaction and user timing',async()=>{
 const p=structuredClone(board);Object.assign(p.shots[0],{lead:.12,tail:.26,seconds:1.5});
 p.shots.push({...p.shots[0],line:'',seconds:.75});
 const plan=await direct({send:async()=>({output:[{content:[{type:'output_text',text:JSON.stringify(p)}]}]})},p);
 assert.equal(plan.shots[0].lead,.12);assert.equal(plan.shots[0].timing,'auto');assert.equal(plan.shots[1].seconds,.75);
 p.shots[0].tail=-1;assert.throws(()=>validate(p),/前後/);
 p.shots[0].tail=0;p.shots[0].timing='manual';p.watermark='';p.showTitle=false;validate(p);
 p.shots[0].speechMode='bad';assert.throws(()=>validate(p),/動き/);
});
test('credits remain editable when hidden; validate two-line notices and thumbnail',async()=>{
 const app=await start();
 try{
  const values={author:'作家',showAuthor:false,showTitle:true,showWatermark:false,watermark:'工房',showFooter:true,footer1:'原作',footer2:'制作',thumbnailCut:1};
  await app.op('draft',structuredClone(board));
  await invoke(app,'studio_propose',values);
  const prop=(await app.op('status')).review.proposal;
  for(const [key,v] of Object.entries(values))assert.equal(prop[key],v);
  for(const arg of [{showAuthor:1},{author:'文'.repeat(73)},{showFooter:'off'},{thumbnailCut:0},{footer1:123},{footer2:'行\n行'}])assert.throws(()=>validate({...board,...arg}));
  assert.throws(()=>validate({...board,shots:[{...board.shots[0],screenText:'1\n2\n3'}]}));
 }finally{app.close()}
});

test('short editor timing advice is shared through the production MCP',async()=>{
 const app=await start();
 try{
  await assert.rejects(invoke(app,'studio_short_advice'),/切り替え/);
  await app.op('production-mode',{value:'short'});
  assert.equal((await invoke(app,'studio_short_advice')).recommendation,null);
  const r=await fetch(app.origin);
  const cookie=r.headers.get('set-cookie').split(';')[0];
  const post=p=>fetch(app.origin+'/short-material',{
   method:'POST',headers:{cookie,origin:app.origin,'content-type':'application/json'},body:JSON.stringify(p)
  });
  assert.equal((await post({spans:[4,4,4],songSpan:20})).status,200);
  assert.equal((await invoke(app,'studio_short_advice')).recommendation.seconds,12);
  assert.equal((await post({spans:[4,4],seconds:10})).status,200);
  const chosen=await invoke(app,'studio_short_advice');
  assert.equal(chosen.preferredSeconds,10);
  assert.equal(chosen.recommendation,null);
  assert.equal((await post({spans:[-5]})).status,400);
  await assert.rejects(invoke(app,'studio_render',{confirmed:true}),/専用画面/);
 }finally{app.close()}
});

test('MV speech requires a line and accepts only known sync modes before launching H3',async t=>{
 const app=await start();t.after(()=>app.close());
 await invoke(app,'studio_production_mode',{value:'mv',confirmed:true});
 const initial=structuredClone((await app.op("status")).task);
 const clip=singing=>invoke(app,'studio_mv_clip',{...board,motion:'move',seconds:2,confirmed:true,singing});
 await assert.rejects(clip({delivery:'speech',lyrics:'  '}),/台詞/);
 await assert.rejects(clip({delivery:'wrong'}),/口の動き/);
 for(const delivery of ['singing',undefined,'speech'])await assert.rejects(clip({delivery,lyrics:'はい'}),/歌手/);
 assert.deepEqual((await app.op('status')).task,initial);
});

test('3D background and installer reject changes without the corresponding permission',async t=>{
 const app=await start(undefined,{port:0});
 t.after(()=>app.close());
 await assert.rejects(invoke(app,'studio_3d_tools_setup',{action:'install',id:'blender'}),/許可/);
 await assert.rejects(invoke(app,'studio_3d_tools_setup',{action:'repair',id:'../blender',confirmed:true}),/対象/);
 await assert.rejects(invoke(app,'studio_background_create',{vertical:false,preview:true}),/許可/);
 await assert.rejects(invoke(app,'studio_background_create',{vertical:false,preview:true,confirmed:true,
  cut:{sceneId:'customGlb',frames:24,camera:{move:'hold',verticalFovDeg:42,keys:[0,23]}}}),/glb素材/);
 await assert.rejects(invoke(app,'studio_background_import',{confirmed:true}),/OP／MVまたは縦型ショート/);
 assert.equal(Boolean((await app.op('status')).setup.busy),false);
});

test('MCP score uses the existing music validation and requires explicit approval',async t=>{
 const app=await start(undefined,{port:0});
 t.after(()=>app.close());
 const options={brief:'simple song',seconds:12,bpm:105,kind:'vocal'};
 await assert.rejects(invoke(app,'studio_mv_score',options),/承認/);
 await app.op('production-mode',{value:'mv'});
 await assert.rejects(invoke(app,'studio_mv_score',{...options,confirmed:true}),/歌詞/);
 assert.equal(Boolean((await app.op('status')).task.busy),false);
});
