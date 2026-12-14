import {saveOutputs,selection} from './downloads.mjs'
import {inspect,retake,improved} from './review.mjs'
import {normalizeChecks} from './ui.js'
import {copyFile} from 'node:fs/promises'
import {keyArt,pick,imageModels} from './art.mjs';
import {createServer} from 'node:http';
import {createReadStream,existsSync} from 'node:fs';
import {readFile,writeFile,mkdir,rm,stat,rename} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {direct,speech,validate,voices,models,local} from './providers.mjs';
const root=fileURLToPath(new URL('.',import.meta.url)),data=join(root,'data'),cache=join(data,'cache');
const win=process.platform==='win32';
const loopback='127.0.0.1';
const studioPort=()=>Number(process.env.STUDIO_PORT||18748);
const dir=win?root.replace(/^\\\\wsl(?:\.localhost|\$)\\Ubuntu\\/i,'/').replace(/^([A-Za-z]):/,(_,d)=>'/mnt/'+d.toLowerCase()).replaceAll('\\','/'):root;
const token=()=>randomBytes(30).toString('hex');
export function run(args,p,cb=()=>{}){
 return new Promise((ok,bad)=>{
 const script='set -e; export COMFY_HOME="${COMFY_HOME:-$HOME/ComfyUI}"; py="$PWD/.venv/bin/python"; if [ "$1" = upscale.py ] && [ -x "$COMFY_HOME/.venv/bin/python" ]; then py="$COMFY_HOME/.venv/bin/python"; fi; if [ ! -x "$py" ]; then py="$COMFY_HOME/.venv/bin/python"; fi; if [ ! -x "$py" ]; then py=python3; fi; exec "$py" -u "$@"';
 const params=['bash','-c',script,'studio',...args];
 const proc=spawn(win?'wsl.exe':'bash',win?['-d','Ubuntu','--cd',dir,'--exec',...params]:params.slice(1),{windowsHide:true,...(win?{}:{cwd:root})});
 let last;
 proc.on('error',bad);proc.stdin.on('error',()=>{});proc.stderr.resume();
 createInterface({input:proc.stdout}).on('line',l=>{try{last=JSON.parse(l);cb(last)}catch{}});
 proc.on('close',c=>c||!last?bad(Error(last?.error||'実行環境を確認してください。Ubuntu、Python、ComfyUI、FFmpeg が必要です。')):ok(last));
 proc.stdin.end(JSON.stringify(p||{}));
 })
}
function image(p){
 if(!Number.isInteger(p.width)||!Number.isInteger(p.height)||p.width<40||p.height<40||p.width*p.height>36000000)throw Error('画像サイズを確認してください');
 if(!/^data:image\/(?:png|jpeg|webp);base64,/.test(p.image))throw Error('PNG / JPG / WebP 原稿が必要です');
 return Buffer.from(p.image.split(',')[1],'base64');
}
async function body(req){
 const chunks=[];let n=0;for await(const c of req){n+=c.length;if(n>64*1024*1024)throw Error('入力が大きすぎます');chunks.push(c)}
 return Buffer.concat(chunks).toString()
}
export async function start(api=local()){
 await mkdir(cache,{recursive:true});
 let origin,grant,valid=0,cookie=token(),task={},setup={},plan=null,review=null;
 const key='studio_'+token().slice(0,10),auth=()=>({openai:api.hasKey('openai'),gemini:api.hasKey('gemini')});
 function ready(){if(!auth().gemini||!auth().openai)throw Error('OpenAI と Gemini の両方を接続してください')}
 function idle(){if(task.busy||setup.busy)throw Error('実行中の処理が完了してからお試しください')}
 function beginSetup(group,license=false){
  setup={busy:true,stage:'準備中',group,start:Date.now()};
  const prepare=group==='AutoStart'?Promise.resolve():rm(join(data,'pause'),{force:true});
  prepare.then(()=>run(['installer.py',group],{license},x=>Object.assign(setup,x,{updated:Date.now()})))
    .catch(e=>setup.error=e.message).finally(()=>setup.busy=false);
  return setup;
 }
 let exportTitle='',saving=false
 async function persist(items){
  if(saving)throw Error('保存中です')
  const current=task
  saving=true
  try{
    const result=await saveOutputs(join(data,current.id),exportTitle,items)
    current.downloads={saved:[...(current.downloads?.saved||[]),...result.saved],failed:result.failed}
  }catch{current.downloads={saved:current.downloads?.saved||[],failed:items}}
  finally{saving=false}
  return current.downloads
 }
 async function production(p,id){
   if(p.quality==='anime1080'){
     task.stage='AnimeSharpV2 • 実行環境を確認';
     await run(['upscale.py','check'],{});
   }
   const folder=join(data,id);await mkdir(folder);
   await writeFile(join(folder,'page'),image(p));
   for(const s of p.shots){delete s.audio;delete s.keyframe;delete s.overlay}
   const script=Object.fromEntries(['pages','pageOrder','fixedOrder','width','height','title','note','music','musicEngine','checks','repair','seEnabled','subtitles','blender','quality','stabilize','showTitle','author','showAuthor','showWatermark','showFooter','footer1','footer2','thumbnailCut','watermark','finish','shots'].map(k=>[k,p[k]]));
   await writeFile(join(folder,'project.json'),JSON.stringify(script,null,2));
   const temp=join(data,id+'.recent')
   await writeFile(temp,id);await rename(temp,join(data,'recent.txt'))
   for(const [i,s] of p.shots.entries())if(s.line.trim()){
      task.stage='Gemini TTS • '+(i+1)+' / '+p.shots.length;
      s.audio=await speech(api,s,cache)
   }
   for(const [i,s] of p.shots.entries()){
     delete s.keyframe;delete s.overlay;
     const art=await keyArt(api,p,s,cache,run,n=>task.stage=n+' • 原画 '+(i+1)+' / '+p.shots.length);
     if(art){s.keyframe=art.key;s.overlay=art.overlay}
   }
   await run(['worker.py',id],script,x=>Object.assign(task,x));
   task.url='/movie/'+id;
   task.thumbnail='/thumbnail/'+id;
   const done=task.stage
   exportTitle=p.title||'FURU Animation'
   task.stage='ダウンロードに保存中'
   await persist(selection(p.downloads))
   try{
     task.stage='完成動画を再検査中'
     task.checks=await inspect(run,folder,id,script)
     const fix=retake(script,task.checks)
     if(fix){
       const rid=randomUUID(),dest=join(data,rid)
       task.retake={cut:fix.cut,id:rid,status:'running'}
       await mkdir(dest)
       await copyFile(join(folder,'page'),join(dest,'page'))
       await writeFile(join(dest,'project.json'),JSON.stringify(fix.script))
       const candidate=await run(['worker.py',rid],fix.script,x=>{
         task.stage='カット '+fix.cut+' の修正候補 • '+(x.stage||'生成中')
         if(x.job)task.retake.job=x.job
       })
       task.stage='修正候補の再検査中'
       const result=await inspect(run,dest,rid,fix.script,fix.cut)
       const row=result.rows[0],before=task.checks.rows.find(r=>r.cut===fix.cut)
       task.retake={cut:fix.cut,id:rid,status:improved(before,row)?'improved':'review',row,url:'/movie/'+rid,file:candidate.file}
       await writeFile(join(folder,'retake.json'),JSON.stringify(task.retake))
     }
   }catch{
     if(task.retake)task.retake.status='failed'
     else task.checks={partial:true,failed:true,rows:[]}
   }finally{task.stage=done}

 }
 async function op(route,p){
   switch(route){
    case 'restore':{
      const id=(await readFile(join(data,'recent.txt'),'utf8')).trim()
      if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))throw Error('保存済みの作品番号が不正です')
      const folder=join(data,id)
      const a=JSON.parse(await readFile(join(folder,'project.json'),'utf8'))
      const page=await readFile(join(folder,'page'))
      const mime=page[0]===255?'jpeg':page[0]===137?'png':'webp'
      return {project:{...a,image:'data:image/'+mime+';base64,'+page.toString('base64')},movie:existsSync(join(folder,'anime.mp4'))?'/movie/'+id:null}
    }
    case 'status':return {recent:existsSync(join(data,'recent.txt')),voicePreview:true,installDefaults:true,generationAllowed:api.allowWrite!==false,keys:auth(),linked:!!api.source,imageModels,models,voices,task,setup,sample:existsSync(join(root,'sample.png'))&&existsSync(join(root,'sample.json')),review};
    case 'keys':if(!api.register)throw Error('API検証パネルから登録してください');await api.register(p);return auth();
    case 'clear':idle();api.clear?.();return auth();
    case 'sample':return {...JSON.parse(await readFile(join(root,'sample.json'),'utf8')),image:'data:image/png;base64,'+(await readFile(join(root,'sample.png'))).toString('base64')};
    case 'inspect':return run(['installer.py','inspect']);
    case 'pause':if(setup.busy&&setup.group!=='AutoStart')await writeFile(join(data,'pause'),'');return {};
    case 'install':{
      idle();if(p.group?.includes('Flash')&&p.license!==true)throw Error('Flash利用規約の確認が必要です');if(!['Flash','FlashUpdate','StudioFlash','RequiredFlash','Visual','Studio','Runtime','Music','Start','Required','H3','ACE','Blender','AnimeSharpV2'].includes(p.group)||p.confirm!==true)throw Error('取得するモデルを確認してください');
      return beginSetup(p.group,p.license===true)}
    case 'plan':{
     idle();ready();image(p);
     task.busy=true;
     let board;
     try{board=await direct(api,p)}finally{task.busy=false}
     board.shots.forEach((s,i)=>s.art=pick(s,i,board.shots.length));return board
    }
    case 'voice':{
      idle();validate(p);if(p.shots.length!==1||!p.shots[0].line.trim())throw Error('試聴する台詞を選んでください');
      const last=task;task={busy:true,stage:'試聴用の音声を準備中'};
      try{
        const id=await speech({send:(...args)=>{if(!auth().gemini)throw Error('Geminiを接続してください');return api.send(...args)}},p.shots[0],cache);
        return {audio:'data:audio/wav;base64,'+(await readFile(join(cache,id+'.wav'))).toString('base64')}
      }finally{task=last}
    }
    case 'art':{
     idle();ready();image(p);validate(p);if(p.shots.length!==1)throw Error('1カットを選択してください');
     const lastTask=task;task={busy:true,stage:'原画を準備中'};
     try{return await keyArt(api,p,p.shots[0],cache,run,n=>task.stage=n)||{mode:'raw'}}
     finally{task=lastTask}
    }
    case 'reviewed':review=null;return {};
    case 'draft':image(p);if(plan?.image!==p.image)review=null;plan=p;return {saved:true};
    case 'retry-save':{
      if(!task.url||p.id!==task.id||!task.downloads?.failed.length||saving)throw Error('再保存できるファイルがありません')
      return persist(task.downloads.failed)
    }
    case 'render':{
      selection(p.downloads)
      if(saving)throw Error('保存中です')
      idle();ready();image(p);validate(p);
      p.checks=normalizeChecks(p.checks)
      if(p.repair!==undefined&&typeof p.repair!=='boolean')throw Error('自動修正の指定を確認してください')
      if(p.shots.some(s=>s.line.trim()&&s.voiceGroup==='unknown'))throw Error('声の区分を選択してください');
      if(p.shots.some(s=>s.box[2]>p.width||s.box[3]>p.height))throw Error('コマ範囲を原稿内に収めてください');
      if(p.showTitle!==false&&p.blender&&!String(p.title||'').trim())throw Error('立体タイトルを入力してください');
      const id=randomUUID();task={id,stage:'準備中',busy:true,start:Date.now(),cutLabels:p.shots.map(s=>s.label||'')};
      production(p,id).catch(e=>task.error=e.message).finally(()=>task.busy=false);return task}
    default:throw Error('未対応の操作');
   }
 }
 const http=createServer(async(req,res)=>{
   const route=req.url;const json=(x,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(x))};
   res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
   res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: data:; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'");
   try{
    if('http://'+req.headers.host!==origin)return json({},403);
    const set=()=>res.setHeader('Set-Cookie',key+'='+cookie+'; HttpOnly; SameSite=Strict; Path=/');
    if(api.source&&route==='/activate'&&req.method==='POST'&&req.headers.origin===new URL(api.source).origin&&grant&&valid>Date.now()&&new URLSearchParams(await body(req)).get('grant')===grant){
      grant=null;set();res.writeHead(303,{Location:'/'});return res.end()
    }
    if(!api.source&&req.method==='GET'&&route==='/'&&req.headers['sec-fetch-site']!=='cross-site')set();
    else if(!req.headers.cookie?.split(/;\s*/).includes(key+'='+cookie))return json({error:'接続を開始してください'},403);
    if(req.method==='POST'){
      if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return json({},403);
      return json(await op(route.slice(1),JSON.parse(await body(req))));
    }
    if(req.method==='GET'&&(route==='/manual-download.pdf'||route==='/skill.zip')){
     const skill=route==='/skill.zip';
     const content=skill?Buffer.from((await run(['skill_archive.py'])).zip,'base64'):await readFile(join(root,'manual.pdf'));
     const name=skill?'furu-animation-studio-skill.zip':'FURU-Animation-Studio-Manual.pdf';
     res.writeHead(200,{'Content-Type':skill?'application/zip':'application/pdf',
       'Content-Disposition':'attachment; filename="'+name+'"','Content-Length':content.length});
     return res.end(content);
    }
    const types={'/LICENSE-ACE-Music.txt':['LICENSE-ACE-Music.txt','text/plain; charset=utf-8'],'/':['studio.html','text/html; charset=utf-8'],'/ui.css':['ui.css','text/css'],'/ui.js':['ui.js','text/javascript'],'/manual.pdf':['manual.pdf','application/pdf']};
    if(Object.hasOwn(types,route)){
     const [f,t]=types[route];const b=await readFile(join(root,f));res.writeHead(200,{'Content-Type':t});return res.end(b)
    }
    if(/^\/thumbnail\/[a-f0-9-]{36}$/.test(route)){
     const b=await readFile(join(data,route.slice(11),'thumbnail.png'));
     res.writeHead(200,{'Content-Type':'image/png','Content-Length':b.length});
     return res.end(b)
    }
    const grid=route.match(/^\/compare\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})\/([1-9]|1[0-9]|2[0-4])$/)
    if(grid){
     const f=join(data,grid[1],'compare-'+grid[2]+'.jpg')
     if(!existsSync(f))return json({},404)
     res.writeHead(200,{'Content-Type':'image/jpeg'});return res.end(await readFile(f))
    }
    if(/^\/movie\/[a-f0-9-]{36}$/.test(route)){
     const f=join(data,route.slice(7),'anime.mp4'),{size}=await stat(f);
     const r=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||''),a=r?+r[1]:0,b=r?.[2]?Math.min(size-1,+r[2]):size-1;
     if(a>b)return json({},416);
     res.writeHead(r?206:200,{'Accept-Ranges':'bytes','Content-Type':'video/mp4','Content-Length':b-a+1,...(r?{'Content-Range':'bytes '+a+'-'+b+'/'+size}:{})});
     return createReadStream(f,{start:a,end:b}).pipe(res)
    }
    json({},404);
   }catch(e){if(!res.headersSent)json({error:e instanceof SyntaxError?'入力形式エラー':e.message},400)}
 });
 await new Promise((ok,bad)=>http.once('error',bad).listen(api.source?0:studioPort(),loopback,ok));
 origin='http://'+loopback+':'+http.address().port;
 return {origin,startComfy(){return beginSetup('AutoStart')},issue(){grant=token();valid=Date.now()+60000;return {action:origin+'/activate',grant}},revoke(){grant=null;cookie=token()},close(){api.clear?.();http.close()},op,getDraft:()=>plan,propose:x=>review=x};
}
async function runningStudio(){
 const port=studioPort();
 if(port===0)return null;
 const origin='http://'+loopback+':'+port;
 const conflict=()=>Error('ポート '+port+' は使用中ですが、この版の FURU Animation Studio を確認できません。');
 let response;
 try{
   response=await fetch(origin,{redirect:'manual',signal:AbortSignal.timeout(1500)});
 }catch(error){
   if(error.cause?.code==='ECONNREFUSED')return null;
   throw conflict();
 }
 // Older running instances already identify the editor with this session cookie and page.
 const studioCookie=/^studio_[a-f0-9]{10}=[a-f0-9]{60};/.test(response.headers.get('set-cookie')||'');
 if(!response.ok||!studioCookie){
   await response.body?.cancel();
   throw conflict();
 }
 const editor=await readFile(join(root,'studio.html'),'utf8');
 const served=await response.text().catch(()=>{throw conflict()});
 const versionLabel=/(<footer>FURU ANIMATION STUDIO\s*\/\s*)(\d+\.\d+\.\d+)(?= <span>)/u;
 const version=served.match(versionLabel)?.[2];
 const localVersion=editor.match(versionLabel)?.[2];
 // Compatible launcher-only updates can reopen the same editor without losing its session.
 if(served!==editor&&(!version||!localVersion||served.replace(versionLabel,'$1')!==editor.replace(versionLabel,'$1')))throw conflict();
 return {origin,version,localVersion};
}

function openStudio(origin){
 console.log(origin);
 if(win&&process.env.STUDIO_NO_OPEN!=='1'){
   spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin],{windowsHide:true,stdio:'ignore'}).unref();
 }
}

async function reuseStudio(){
 const existing=await runningStudio();
 if(!existing)return false;
 console.log('[Studio] Running instance found.');
 if(existing.version&&existing.version!==existing.localVersion){
   console.log('[Studio] 編集中の v'+existing.version+' を表示します。v'+existing.localVersion+' へ切り替えるときは編集を保存し、旧版の起動バッチを終了してから開き直してください。');
 }
 openStudio(existing.origin);
 if(process.argv.includes('--start-comfy'))await run(['installer.py','AutoStart']).then(x=>console.log('[Studio] '+x.stage),error=>console.error('[Studio] '+error.message));
 return true;
}

async function main(){
 const mcp=process.argv.includes('--mcp');
 if(!mcp&&process.argv.includes('--reuse-running')){
   if(!await reuseStudio())process.exitCode=2;
   return;
 }
 const open=!mcp&&process.argv.includes('--open');
 // Another launcher may finish starting while this one checks its prerequisites.
 const studio=await start().catch(async error=>{
   if(open&&error.code==='EADDRINUSE'&&await reuseStudio())return null;
   throw error;
 });
 if(!studio)return;
 if(mcp){
   console.error(studio.origin);
   const {serve}=await import('./mcp.mjs');
   serve(studio);
 }else if(open){
   if(process.argv.includes('--start-comfy'))studio.startComfy();
   openStudio(studio.origin);
 }
 else console.log(studio.origin);
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{await main()}
 catch(error){console.error('[Studio] '+error.message);process.exitCode=1}
}
