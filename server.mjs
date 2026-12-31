import {installSkill,skillStatus,runSkill} from './ffmpeg-skill.mjs'
import {lstat} from 'node:fs/promises'
import {basename} from 'node:path'
import {matchProviders,artRoute,voiceRoute,requireProviders,advice} from './routing.mjs';
import {record,model as speechModel} from './openai-dialogue.mjs';
import {fxSetup,fxBytes} from './fx-runtime.mjs';
import {chooseFx} from './fx-plan.mjs';
import {prepareThree,previewThree,threeFile,exportThree} from './three-job.mjs';
import {validateSceneAsset} from './scene-assets.mjs';
import {extendedStages} from './scene-plan.mjs';
import {createSceneProjects} from './scene-projects.mjs';
import {createSceneRenderer} from './scene-render.mjs';
import {suggestSceneDirection} from './scene-direction.mjs';
import {adoptMvIdeas,mvIdeaContext,planMvDirection} from './mv-direction.mjs';
import {expandMvIdea,suggestMvIdeas} from './mv-concepts.mjs';
import {formFrameStatus} from './formframe-setup.mjs';
import {saveKit} from './prompt-kit.mjs';
import {saveOutputs,selection} from './downloads.mjs'
import {inspect,inspectMv,retake,improved} from './review.mjs'
import {normalizeChecks} from './ui.js'
import {copyFile,open} from 'node:fs/promises'
import {keyArt,pick,imageModels} from './art.mjs';
import {createServer} from 'node:http';
import {createReadStream,createWriteStream,existsSync} from 'node:fs';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {mvCaptionMode,mvProject,recommendShort} from './mv-plan.mjs';
import {createLogo,logoId,logoRequestLimit,readLogo,savedLogo} from './mv-logo.mjs';
import {readFile,writeFile,mkdir,rm,stat,rename} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {direct,speech,validate,voices,models,local} from './providers.mjs';
import {videoSettings,renderMuse,resumeMuse} from './muse.mjs';
const root=fileURLToPath(new URL('.',import.meta.url)),data=join(root,'data'),cache=join(data,'cache');
const win=process.platform==='win32';
const loopback='127.0.0.1';
const studioPort=()=>Number(process.env.STUDIO_PORT||18748);
const alternatePortCount=5;
const wslDistribution=process.env.STUDIO_WSL_DISTRO||'Ubuntu';
const uncRoot=win?root.match(/^\\\\wsl(?:\.localhost|\$)\\([^\\]+)\\(.*)$/i):null;
if(uncRoot&&uncRoot[1].toLowerCase()!==wslDistribution.toLowerCase())throw Error('Studioの配布場所と利用するUbuntuが一致しません');
const dir=win?(uncRoot?'/'+uncRoot[2]:root.replace(/^([A-Za-z]):/,(_,d)=>'/mnt/'+d.toLowerCase())).replaceAll('\\','/'):root;
const token=()=>randomBytes(30).toString('hex');
const mcpLifetime=75_000;
const mvAssets=join(data,'mv-assets'), sceneAssets=join(data,'scene-assets');
const sceneProjects=createSceneProjects({directory:join(data,'scene-projects'),mediaDirectory:mvAssets,sceneMediaDirectory:sceneAssets});
const sceneRenderer=createSceneRenderer({data,projects:sceneProjects,run});
const mediaId=/^[a-f0-9-]{36}$/;
const optionalThreeTools=['blender','3d-world-building','cinematic-city','blender-anything','physika'];
// Check replacement tracks before any paid image, voice or video operation.
export async function checkPcm(file){
 const f=await open(file,'r')
 const invalid=()=>{throw Error('Sound素材にはモノラルまたはステレオのPCM WAVを指定してください')}
 try{
  const {size}=await f.stat()
  const header=Buffer.alloc(32)
  const chunk=async(at,n)=>{if((await f.read(header,0,n,at)).bytesRead!==n)invalid()}
  await chunk(0,12)
  if(header.toString('latin1',0,4)!=='RIFF'||header.toString('latin1',8,12)!=='WAVE')invalid()
  let pcm=false,byteRate=0
  for(let i=0,at=12;i<256&&at+8<=size;i++){
   await chunk(at,8)
   const tag=header.toString('latin1',0,4),len=header.readUInt32LE(4)
   if(at+8+len>size)invalid()
   if(tag==='fmt '){
    if(len<16)invalid()
    await chunk(at+8,16)
    byteRate=header.readUInt32LE(4)*header.readUInt16LE(2)*header.readUInt16LE(14)/8;pcm=header.readUInt16LE(0)===1&&[1,2].includes(header.readUInt16LE(2))&&header.readUInt32LE(4)>0&&[8,16,24,32].includes(header.readUInt16LE(14))
   }
   if(tag==='data'){if(!pcm||!len)invalid();return len/byteRate}
   at+=8+len+(len%2)
  }
  invalid()
 }finally{await f.close()}
}
async function uploadMv(req,scene=false){
 const role=req.headers['x-studio-media'];
 const allowed=scene?['mask','glb','camera']:['audio','video','graphic'];
 if(!allowed.includes(role))throw Error(scene?'人物マスク、GLBまたはカメラ解析用JSONを指定してください':'曲または映像クリップを指定してください');
 const destination=scene?sceneAssets:mvAssets;
 await mkdir(destination,{recursive:true});
 const id=randomUUID(),temp=join(destination,id+'.part');
 let metadata;
 let bytes=0;
 const limit=new Transform({transform(chunk,_enc,done){
  bytes+=chunk.length;
  const limit=role==='camera'?256*1024:160*1024*1024;
  done(bytes>limit?Error(role==='camera'?'カメラ解析のJSONは256 KiB以内です':'素材は1ファイル160MB以内です'):null,chunk);
 }});
 try{
  await pipeline(req,limit,createWriteStream(temp,{flags:'wx'}));
  if(!bytes)throw Error('空の素材を読み込めません');
  if(scene)metadata=await validateSceneAsset(temp,role);
  await rename(temp,join(destination,id+'.'+role));
 }finally{await rm(temp,{force:true})}
 return {id,...metadata};
}
export function run(args,p,cb=()=>{}){
 return new Promise((ok,bad)=>{
 const script='set -e; export COMFY_HOME="${COMFY_HOME:-$HOME/ComfyUI}"; py="$PWD/.venv/bin/python"; if [ "$1" = upscale.py ] && [ -x "$COMFY_HOME/.venv/bin/python" ]; then py="$COMFY_HOME/.venv/bin/python"; fi; if [ ! -x "$py" ]; then py="$COMFY_HOME/.venv/bin/python"; fi; if [ ! -x "$py" ]; then py=python3; fi; exec "$py" -u "$@"';
 const params=['bash','-c',script,'studio',...args];
 const proc=spawn(win?'wsl.exe':'bash',win?['-d',wslDistribution,'--cd',dir,'--exec',...params]:params.slice(1),{windowsHide:true,...(win?{}:{cwd:root})});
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
async function body(req,limit=64*1024*1024){
 const chunks=[];let n=0;for await(const c of req){n+=c.length;if(n>limit)throw Error('入力が大きすぎます');chunks.push(c)}
 return Buffer.concat(chunks).toString()
}
export async function start(api=local(),{stdio=false,port=studioPort()}={}){
 await mkdir(cache,{recursive:true});
 let origin,grant,valid=0,cookie=token(),task={},setup={},plan=null,review=null;
 const key='studio_'+token().slice(0,10),auth=()=>({openai:api.hasKey('openai'),gemini:api.hasKey('gemini'),muse:api.hasKey('muse')});
 let approval;
 function awaitReview(current,route,p,url){
   approval={id:current.id,route,project:structuredClone(p)};
   current.draftUrl=url;
   current.awaitingMuse=true;
   current.stage='H3試作 • 映像を確認し、Museで作り直すか選んでください';
 }
 let directMcp=stdio,attachment=null;
 const attachmentNow=()=>{
  if(attachment&&attachment.expires<Date.now())attachment=null;
  return attachment;
 };
 const mcpState=()=>{
  const peer=attachmentNow();
  return {connected:directMcp||peer?.approved===true,available:stdio||Boolean(peer),
   code:peer&&!peer.approved?peer.id.slice(-6):null};
 };
 function mcpAccess(p){
  if(typeof p?.on!=='boolean')throw Error('MCP接続状態を確認してください');
  const peer=attachmentNow();
  if(stdio){directMcp=p.on;return mcpState()}
  if(!peer||p.code!==peer.id.slice(-6))throw Error('MCPクライアントを起動し、照合番号を確認してください');
  peer.approved=p.on;
  return mcpState();
 }
 function nativeMcp(p){
  if(stdio||!p||!(/^[a-f0-9]{60}$/).test(p.id)||!['offer','call','release'].includes(p.action))return {forbidden:true};
  const peer=attachmentNow();
  if(peer&&peer.id!==p.id)return {forbidden:true};
  if(p.action==='offer'){
   attachment=peer||{id:p.id,approved:false};
   attachment.expires=Date.now()+mcpLifetime;
   return {connected:attachment.approved};
  }
  if(!peer)return {forbidden:true};
  if(p.action==='release'){attachment=null;return {}}
  if(!peer.approved)return {forbidden:true};
  peer.expires=Date.now()+mcpLifetime;
  return {call:true};
 }
 function ready(p){
   requireProviders(api,p)
   if(p.shots.some(s=>s.line.trim()&&voiceRoute(p,s).provider==='openai')&&p.speechApproved!==true)
     throw Error('OpenAIの音声生成料金と送信先を確認してください')
 }
 async function dialogue(p,s){
   const v=voiceRoute(p,s)
   try{return await speech(api,s,cache,p)}
   catch(err){throw Error(s.actor+' / '+v.provider+' • '+err.message+'。'+advice(v.provider,err))}
 }
 async function artFor(p,s,progress){
   try{return await keyArt(api,p,{...s,art:artRoute(p,s)},cache,run,progress)}
   catch(err){throw Error(err.message+'。'+advice('art',err))}
 }
 function idle(){if(task.busy||setup.busy)throw Error('実行中の処理が完了してからお試しください')}
 function beginSetup(group,options={license:false}){
  setup={busy:true,stage:'準備中',group,id:options.id,start:Date.now()};
  const prepare=group==='AutoStart'?Promise.resolve():rm(join(data,'pause'),{force:true});
  prepare.then(()=>run(['installer.py',group],options,x=>Object.assign(setup,x,{updated:Date.now()})))
    .catch(e=>setup.error=e.message).finally(()=>setup.busy=false);
  return setup;
 }
 let exportTitle='',saving=false,productionMode='manga',shortMaterial={spans:[],songSpan:null,seconds:null,updated:0}
 const filmingPlans=new Map(),filmingIdeas=new Map();
 let planningFilm=false;
 function filmMode(p){
   if(!['mv','short'].includes(productionMode))throw Error('OP／MVまたは縦型ショートで企画してください');
   if(productionMode==='short'&&p?.seconds>30)throw Error('縦型ショートの撮影案は30秒までです');
   return productionMode;
 }
 async function planWithProvider(action){
   if(planningFilm)throw Error('実行中の企画処理が終わってからお試しください');
   planningFilm=true;
   try{return await action();}
   finally{planningFilm=false;}
 }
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
 async function production(p,id,settings){
   if(p.quality==='anime1080'&&(!p.sceneCuts||p.sceneCuts.some((cut,index)=>!cut&&!p.shots[index].pvCard))){
     task.stage='AnimeSharpV2 • 実行環境を確認';
     await run(['upscale.py','check'],{});
   }
   const folder=join(data,id);await mkdir(folder);
   await writeFile(join(folder,'page'),image(p));
   for(const s of p.shots){delete s.audio;delete s.keyframe;delete s.overlay}
   const script=Object.fromEntries(['scenarioModel','aiMode','voiceProvider','artProvider','soundtrack','effectsTrack','productionMode','pages','pageOrder','fixedOrder','width','height','title','note','actorMotion','worldMotion','cameraWork','music','musicEngine','checks','repair','seEnabled','subtitles','blender','quality','captionRaised','stabilize','showTitle','author','showAuthor','showWatermark','showFooter','footer1','footer2','thumbnailCut','watermark','finish','shots'].map(k=>[k,p[k]]));
   script.videoProvider=settings.use;
   script.videoUpscale=settings.upscale;
   await writeFile(join(folder,'project.json'),JSON.stringify(script,null,2));
   const temp=join(data,id+'.recent')
   await writeFile(temp,id);await rename(temp,join(data,'recent.txt'))
   for(const [i,s] of p.shots.entries())if(s.line.trim()){
      task.stage=(voiceRoute(p,s).provider==='openai'?'OpenAI Realtime':'Gemini TTS')+' • '+(i+1)+' / '+p.shots.length;
      s.audio=await dialogue(p,s)
   }
   for(const [i,s] of p.shots.entries()){
     delete s.keyframe;delete s.overlay;
     if(p.sceneCuts?.[i])continue;
     const art=await artFor(p,s,n=>task.stage=n+' • 原画 '+(i+1)+' / '+p.shots.length);
     if(art){s.keyframe=art.key;s.overlay=art.overlay}
   }
   const input={...script,sceneCuts:p.sceneCuts};
   if(settings.use==='muse'){
     const plan=await run(['worker.py',id,'references'],input);
     await renderMuse(api,folder,plan.refs,task);
   }
   await run(['worker.py',id],input,x=>Object.assign(task,x));
   task.url='/movie/'+id;
   task.thumbnail='/thumbnail/'+id;
   const done=task.stage
   exportTitle=p.title||'FURU Animation'
   try{
     task.stage='完成動画を再検査中'
     task.checks=await inspect(run,folder,id,script)
     const fix=p.sceneCuts||settings.use!=='h3'?null:retake(script,task.checks)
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
   }
   if(settings.use==='review'){
     awaitReview(task,'render',p,task.url);
     return;
   }
   task.stage='ダウンロードに保存中'
   const selected=selection(p.downloads);
   if(p.downloads===undefined||selected.includes('movie'))await bundle(task,p);
   await persist(selected.filter(k=>k!=='movie'||!task.kit||task.kit.failed))
   const hasIssues=task.checks?.events?.length||task.checks?.rows?.some(row=>Object.values(row.results).includes('issue'));
   task.stage=done+(hasIssues||task.checks?.partial||task.checks?.failed?' • 内容を確認してください':'');

 }
 async function bundle(job,p){
  if(p.kit===false||api.allowWrite===false)return;
  const stage=job.stage;
  job.stage='他アプリ用の資料と動画を保存中';
  try{job.kit=await saveKit({data,run},job.id,p.kitBrief)}
  catch{job.kit={failed:true}}
  finally{job.stage=stage}
 }
 const threeContext={projects:sceneProjects,run,data};
 let sampling=false,lastThreeHash=null;
 let finishing=false
 async function finishMovie({action,id}){
   if(action==='status')return skillStatus()
   if(finishing)throw Error('仕上げ処理の完了をお待ちください')
   finishing=true
   try{
    if(action==='install')return await installSkill()
    if(typeof id!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)||
       !(await lstat(join(data,id))).isDirectory()||(task.busy&&task.id===id))throw Error('完成した動画を選んでください')
    const {summary,output,report}=await runSkill(join(data,id,'anime.mp4'),action)
    return {summary,report,url:output?'/finished/'+id+'/'+basename(output):null}
   }finally{finishing=false}
 }
 async function op(route,p){
   if(route==='draft'&&p)p=matchProviders(p,auth());
   if(approval&&['render','muse-resume','mv-clip','mv-render','short-render','mv-score','production-mode','three-render','scene-render','plan'].includes(route))
     throw Error('H3試作の確認を終えてから次の操作に進んでください');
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
    case 'status':return {recent:existsSync(join(data,'recent.txt')),voicePreview:true,installDefaults:true,generationAllowed:api.allowWrite!==false,keys:auth(),linked:!!api.source,imageModels,models,voices,task,setup,sample:existsSync(join(root,'sample.png'))&&existsSync(join(root,'sample.json')),review,productionMode,mcp:mcpState()};
    case 'mcp-access':return mcpAccess(p);
    case 'production-mode':{
      if(!['manga','mv','trailer','short'].includes(p?.value))throw Error('制作モードを確認してください');
      productionMode=p.value;return {productionMode};
    }
    case 'short-material':{
      if(!Array.isArray(p.spans)||p.spans.length>120||p.spans.some(x=>!Number.isFinite(x)||x<=0||x>3600)||
         (p.songSpan!=null&&(!Number.isFinite(p.songSpan)||p.songSpan<0||p.songSpan>3600))||
         (p.seconds!=null&&(!Number.isFinite(p.seconds)||p.seconds<6||p.seconds>30)))throw Error('使用する素材と希望尺を確認してください');
      shortMaterial={spans:p.spans,songSpan:p.songSpan??null,seconds:p.seconds??null,updated:Date.now()};
      return {saved:true};
    }
    case 'short-advice':{
      if(productionMode!=='short')throw Error('制作モードを縦型ショートに切り替えてください');
      const {spans,songSpan,seconds,updated}=shortMaterial;
      return {preferredSeconds:seconds,clipCount:spans.length,songSpan,updated,
       recommendation:seconds===null?recommendShort(spans,songSpan):null};
    }
    case 'keys':if(!api.register)throw Error('この接続ではアプリからキーを変更できません。');await api.register(p);return auth();
    case 'clear':idle();api.clear?.();return auth();
    case 'sample':return {...JSON.parse(await readFile(join(root,'sample.json'),'utf8')),image:'data:image/png;base64,'+(await readFile(join(root,'sample.png'))).toString('base64')};
    case 'inspect':return {...await run(['installer.py','inspect']),formframe:await formFrameStatus()};
    case '3d-tools-status':
      if(p?.id!==undefined&&!optionalThreeTools.includes(p.id))throw Error('検証する3Dツールを確認してください');
      return run(['installer.py','ThreeToolsInspect'],{id:p?.id});
    case '3d-tools-install':{
      idle();
      const group={install:'ThreeTools',update:'ThreeToolsUpdate',repair:'ThreeToolsRepair'}[p?.action];
      if(typeof group!=='string'||p.confirmed!==true||p.id!==undefined&&!optionalThreeTools.includes(p.id))
        throw Error('導入・更新・修復の対象と許可を確認してください');
      return beginSetup(group,{id:p.id});
    }
    case 'pause':if(setup.busy&&setup.group!=='AutoStart')await writeFile(join(data,'pause'),'');return {};
    case 'install':{
      idle();if((p.group==='YuE2'||p.group?.includes('Flash'))&&p.license!==true)throw Error('Flash利用規約の確認が必要です');if(!['YuE2','Flash','FlashUpdate','StudioFlash','RequiredFlash','Visual','Studio','Runtime','Music','Start','Required','H3','ACE','Blender','AnimeSharpV2'].includes(p.group)||p.confirm!==true)throw Error('取得するモデルを確認してください');
      return beginSetup(p.group,{license:p.license===true})}
    case 'plan':{
     idle();image(p);
     task.busy=true;
     let board;
     try{board=await direct(api,p)}catch(e){throw Error(e.message+'。'+advice('plan',e))}finally{task.busy=false}
     board.shots.forEach((s,i)=>s.art=pick(s,i,board.shots.length));return board
    }
    case 'voice':{
      idle();validate(p);if(p.shots.length!==1||!p.shots[0].line.trim())throw Error('試聴する台詞を選んでください');
      const last=task;task={busy:true,stage:'試聴用の音声を準備中'};
      try{
        const s=p.shots[0],v=voiceRoute(p,s);
        if(!api.hasKey(v.provider))throw Error(v.provider+' 未接続。'+advice(v.provider,'未接続'))
        const id=await dialogue(p,s);
        return {provider:v.provider,voice:v.voice,model:v.provider==='openai'?speechModel:models.gemini,audio:'data:audio/wav;base64,'+(await readFile(join(cache,id+'.wav'))).toString('base64')}
      }finally{task=last}
    }
    case 'art':{
     idle();image(p);validate(p);requireProviders(api,{...p,sceneCuts:null,shots:p.shots.map(s=>({...s,line:""}))});if(p.shots.length!==1)throw Error('1カットを選択してください');
     const lastTask=task;task={busy:true,stage:'原画を準備中'};
     try{return await artFor(p,p.shots[0],n=>task.stage=n)||{mode:'raw'}}
     finally{task=lastTask}
    }
    case 'reviewed':review=null;return {};
    case 'draft':image(p);if(plan?.image!==p.image)review=null;plan=p;return {saved:true};
    case 'mv-ideas':{
      const mode=filmMode(p);
      const result=p.ideas!==undefined
        ?adoptMvIdeas(mvIdeaContext(p),p)
        :p.confirmed===true?await planWithProvider(()=>suggestMvIdeas(api,p)):filmingIdeas.get(mode);
      if(!result)throw Error('この制作モードに読み込める企画がありません');
      filmingIdeas.set(mode,result);
      if(result.plan&&(p.ideas!==undefined||p.confirmed===true))filmingPlans.set(mode,result.plan);
      return result;
    }
    case 'mv-direction':{
      const mode=filmMode(p);
      if(p.study!==undefined&&p.confirmed===true)throw Error('ローカル演出案とAIによる企画の展開は別々に実行してください');
      const generated=p.shots===undefined&&p.confirmed===true&&p.idea!==undefined;
      const result=generated?await planWithProvider(()=>expandMvIdea(api,p)):planMvDirection(p);
      if(p.shots!==undefined||generated||result.study)filmingPlans.set(mode,result);
      return result;
    }
    case 'mv-direction-read':{
      const result=filmingPlans.get(productionMode);
      if(!result)throw Error('この制作モードに読み込める撮影案がありません');
      return result;
    }
    case 'mv-logo':{
      if(p?.format!==filmMode({}))throw Error('題字の制作モードを編集画面と合わせてください');
      const create=()=>createLogo(p,{api,run,directory:mvAssets});
      if(p.action==='suggest')return create();
      idle();
      return ['direct','generate'].includes(p.action)?planWithProvider(create):create();
    }
    case 'mv-import-agent':{
      if(!['glb','camera','audio'].includes(p?.kind))filmMode({});
      if(p?.confirmed!==true||typeof p.base64!=='string'||p.base64.length>27962028||
         p.base64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(p.base64)){
        throw Error('20 MiB以内の取り込み素材をBase64で指定してください');
      }
      const bytes=Buffer.from(p.base64,'base64');
      if(bytes.length>20*1024*1024)throw Error('MCPの素材は20 MiBまでです');
        if(['glb','camera'].includes(p.kind)){
          const model=Readable.from([bytes]);
          model.headers={'x-studio-media':p.kind};
          return uploadMv(model,true);
        }
        const prefix=bytes.toString('ascii',0,4);
      const mp4=bytes.toString('ascii',4,8)==='ftyp';
      const webm=bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
      const audio=mp4||prefix==='OggS'||prefix==='fLaC'||
        prefix==='RIFF'&&bytes.toString('ascii',8,12)==='WAVE'||
        prefix.startsWith('ID3')||bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0;
      if(!(p.kind==='audio'?audio:p.kind==='video'?mp4||webm:p.kind==='graphic'&&webm)){
        throw Error('参照先を含まない音声、動画または透過WebMを指定してください');
      }
      const stream=Readable.from([bytes]);
      stream.headers={'x-studio-media':p.kind};
      return uploadMv(stream);
    }
    case 'mv-dialogue':
    case 'mv-dialogue-openai':{
      filmMode({});idle();
      if(approval)throw Error('先に試作を確認してください');
      const provider=route==='mv-dialogue-openai'?'openai':(p.provider??(auth().gemini&&!auth().openai?'gemini':'openai'));
      if(!['openai','gemini'].includes(provider)||!auth()[provider])throw Error('台詞の音声AIに接続してください');
      if(provider==='gemini'){
        const {voice,line,style}=p;
        if(p.confirmed!==true||api.allowWrite===false||!voices.includes(voice)||typeof line!=='string'||!line.trim()||line.length>200||typeof style!=='string'||style.length>1800)throw Error('台詞・声・演技と生成の許可を確認してください');
        const last=task;task={busy:true,stage:'Gemini TTS 台詞生成'};
        try{
          const key=await speech(api,{voice,line,style},cache,{aiMode:'gemini'});
          const wav=join(cache,key+'.wav'),seconds=await checkPcm(wav);
          const data=await readFile(wav);
          const stream=Readable.from([data]);stream.headers={'x-studio-media':'audio'};
          const {id}=await uploadMv(stream);
          return {id,model:models.gemini,voice,seconds}
        }finally{task=last}
      }
      const last=task;task={busy:true,stage:'OpenAI Realtime 台詞生成'};
      try{return await record(api,mvAssets,p)}finally{task=last}
    }
    case 'mv-mix':{
      filmMode({});
      idle();
      const {song,guide,duckDb}=p;
      if(!Number.isFinite(duckDb)||duckDb<0||duckDb>24)throw Error('曲を下げる量は0〜24 dBです');
      if(song===guide)throw Error('伴奏と声は別の素材を指定してください');
      for(const id of [song,guide]){
        if(typeof id!=='string'||!mediaId.test(id)||!(await stat(join(mvAssets,id+'.audio')).catch(()=>null))?.isFile())
          throw Error('曲と声の素材を確認してください');
      }
      return run(['mv_worker.py','mix',randomUUID()],{song,guide,duckDb});
    }
    case 'muse-review':{
      idle();
      if(!approval||task.id!==p.id||p.id!==approval.id||typeof p.approve!=='boolean')throw Error('対象のH3試作を確認してください');
      if(!p.approve){
        approval=null;task.awaitingMuse=false;task.stage='H3試作を保持しました';return task;
      }
      if(p.watched!==true)throw Error('先にH3試作を再生して確認してください');
      const saved=approval;
      const input={...saved.project,videoProvider:'muse'};
      videoSettings(input,api,saved.route==='mv-clip');
      approval=null;
      try{
        const result=await op(saved.route,input);
        result.draftId=saved.id;return result;
      }catch(error){approval=saved;throw error}
    }
    case 'muse-resume':{
      idle();
      const id=p.id;
      if(typeof id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))throw Error('Studioのクリップ番号を確認してください');
      const folder=join(data,id);
      const input=await readFile(join(folder,'clip-recovery.json'),'utf8').then(JSON.parse).catch(()=>null);
      if(!input||input.use!=='muse'||typeof input.vertical!=='boolean'||existsSync(join(mvAssets,id+'.video')))
        throw Error('未取得のMuseクリップを指定してください。');
      videoSettings({seconds:input.seconds,videoProvider:'muse',videoAudio:input.audio,videoUpscale:input.upscale},api,true);
      const current=task={id,videoProvider:'muse',videoAudio:input.audio,videoUpscale:input.upscale,
        stage:'Muse • 受付済みの動画を取得',busy:true,start:Date.now(),draftId:input.draftId};
      (async()=>{
        await resumeMuse(api,folder,0,current);
        await run(['mv_worker.py','clip',id],{...input,motion:''},x=>Object.assign(current,x));
        current.clipUrl='/mv-clip/'+id;
      })().catch(e=>current.error=e.message).finally(()=>current.busy=false);
      return current;
    }
    case 'mv-clip':{
      idle();
      const settings=videoSettings(p,api,true);
      const seconds=p.seconds,motion=String(p.motion||'').trim();
      const vertical=p.format==='short';
      const singing=p.singing;
      if(singing!=null){
       if(singing.delivery!==undefined&&!['singing','speech'].includes(singing.delivery))throw Error('口の動きは歌唱または台詞を選んでください');
       if(singing.delivery==='speech'&&(typeof singing.lyrics!=='string'||!singing.lyrics.trim()))throw Error('口パクに使う台詞を入力してください');
       if(!mediaId.test(singing.song)||!Number.isInteger(singing.start)||singing.start<0||singing.start>3600*24||
          typeof singing.singer!=='string'||!singing.singer.trim()||singing.singer.length>280||
          (singing.guide!=null&&!mediaId.test(singing.guide))||!Number.isInteger(singing.offset??0)||Math.abs(singing.offset??0)>480000||
          typeof (singing.lyrics??'')!=='string'||(singing.lyrics??'').length>280)
        throw Error('歌手と歌唱範囲を確認してください');
       for(const id of [singing.song,singing.guide].filter(Boolean)){
        if(!(await stat(join(mvAssets,id+'.audio')).catch(()=>null))?.isFile())throw Error('歌唱素材を取り込み直してください');
       }
       idle();
      }
      if(!motion||motion.length>1200)throw Error('動かす内容を指定してください');
      const id=randomUUID(),folder=join(data,id);
      const page=image(p);
      task={id,videoProvider:settings.use,videoAudio:settings.audio,videoUpscale:settings.upscale,stage:'OP／MV • クリップを準備中',busy:true,start:Date.now(),cutLabels:['キーフレームから生成']};
      const current=task;
      (async()=>{
       await mkdir(folder);await writeFile(join(folder,'page'),page);
       const input={seconds,motion,vertical,singing,...settings};
       if(settings.use==='muse'){
         if(settings.upscale==='anime')await run(['upscale.py','check'],{});
         const plan=await run(['mv_worker.py','references',id],input);
         await writeFile(join(folder,'clip-recovery.json'),JSON.stringify({
           seconds,vertical,use:'muse',audio:settings.audio,upscale:settings.upscale,draftId:current.draftId
         }));
         await renderMuse(api,folder,plan.refs,current);
       }
       await run(['mv_worker.py','clip',id],input,x=>Object.assign(current,x));
       current.clipUrl='/mv-clip/'+id;
       if(settings.use==='review')awaitReview(current,'mv-clip',p,current.clipUrl);
      })().catch(e=>current.error=e.message).finally(()=>current.busy=false);
      return task}
    case 'mv-score':{
      idle();
      const {brief,seconds,bpm,kind,lyrics='',musicEngine='flash'}=p;
      if(!['flash','yue2'].includes(musicEngine))throw Error('曲の音質を確認してください');
      if(typeof brief!=='string'||!brief.trim()||brief.length>1000||
        !Number.isInteger(seconds)||seconds<10||seconds>180||
        !Number.isInteger(bpm)||bpm<50||bpm>220||!['instrumental','vocal'].includes(kind)||
        typeof lyrics!=='string'||lyrics.length>2000||(kind==='vocal'&&!lyrics.trim()))
       throw Error('曲の方向性、10〜180秒、50〜220 BPM、歌入りの場合は歌詞を確認してください');
      const id=randomUUID();
      task={id,stage:'ACE Music • 曲を準備中',busy:true,start:Date.now()};
      const current=task;
      run(['mv_worker.py','score',id],{brief,seconds,bpm,kind,lyrics,musicEngine},x=>Object.assign(current,x))
        .catch(e=>current.error=e.message).finally(()=>current.busy=false);
      return task}
    case 'three-import':
    case 'background-import':{
      idle();filmMode({});
      if(p.confirmed!==true)throw Error('映像の取り込みを確認してください');
      let media;
      if(route==='three-import'){
       if(typeof p.runId!=='string'||!mediaId.test(p.runId))throw Error('書き出し番号を確認してください');
       const folder=join(data,p.runId);
       const spec=JSON.parse(await readFile(join(folder,'three.json'),'utf8'));
       media={file:join(folder,'anime.mp4'),frames:spec.frames};
       if(!Number.isInteger(spec.frames)||spec.frames<2||spec.frames>1440||!(await stat(media.file)).size)throw Error('完成した3D動画を選択してください');
      }else media=await sceneRenderer.reusable(p.runId,p.cutId);
      const id=randomUUID();
      await mkdir(mvAssets,{recursive:true});
      const draft=join(mvAssets,id+'.part');
      try{
        await copyFile(media.file,draft);
        await rename(draft,join(mvAssets,id+'.video'));
      }finally{await rm(draft,{force:true});}
      return {id,duration:media.frames/24};
    }
    case 'scene-export':
    case 'short-render':
    case 'mv-render':{
      idle();
      const useScene=route==='scene-export';
      const short=useScene?productionMode==='short':route==='short-render';
      let design;
      if(useScene){
       if(!['mv','short'].includes(productionMode))throw Error('作品と同じ制作モードで書き出してください');
       if(p.confirmed!==true)throw Error('本番の書き出しを承認してください');
       design=await sceneRenderer.exportSource(p.runId,productionMode);
       if(p.cuts!==undefined&&(!Array.isArray(p.cuts)||p.cuts.length!==design.cuts.length))
        throw Error('カットごとの説明を作品と照合してください');
      }
      const project=mvProject({...p,...design,format:short?'short':undefined,
        ...(design?{cuts:design.cuts.map((cut,i)=>({...p.cuts?.[i],...cut}))}:{})});
      if(design)project.sceneCuts=design.cuts.map(cut=>cut.scene??null);
      if(project.titleCues.length&&['ai','upload'].includes(project.titleStyle)&&!(await savedLogo(mvAssets,project.titleLogo)))
       throw Error('透過PNGの題字を取り込み直してください');
      const modeName=short?'縦型ショート':'OP／MV';
      // Read the generated song's own metadata, so direct clients get the same check as the UI.
      const song=project.song&&await readFile(join(mvAssets,project.song+'.score.json'),'utf8').then(JSON.parse).catch(error=>{
        if(error.code!=='ENOENT')throw error;
        return null;
      });
      project.captionStatus=mvCaptionMode(project.captionMode,project.lyrics,project.song?song?.kind:'instrumental',true);
      project.songKind=project.song?(song?.kind??'unknown'):'instrumental';
      idle();
      const id=randomUUID(),folder=join(data,id);
      task={id,stage:modeName+' • 素材とカットを照合中',busy:true,start:Date.now(),cutLabels:project.cuts.map(c=>c.label)};
      const current=task;
      (async()=>{
       const videos=new Set(project.cuts.flatMap((c,i)=>[...(project.sceneCuts?.[i]?.pure?[]:[c.asset]),...c.layers.map(layer=>layer.asset)]));
       const graphics=new Set(project.cuts.map(c=>c.graphic).filter(Boolean));
       for(const [asset,role] of [...(project.song?[[project.song,'audio']]:[]),...[...videos].map(asset=>[asset,'video']),
                                  ...[...graphics].map(asset=>[asset,'graphic'])]){
        if(!mediaId.test(asset)||!(await stat(join(mvAssets,asset+'.'+role)).catch(()=>null))?.isFile())
         throw Error('OP／MVの素材を取り込み直してください');
       }
       await mkdir(folder);await writeFile(join(folder,'mv.json'),JSON.stringify(project));
       await run(['mv_worker.py','render',id],project,x=>Object.assign(current,x));
       current.url='/movie/'+id;current.thumbnail='/thumbnail/'+id;
       current.stage=modeName+' • 完成映像を再検査中';
       try{
        current.checks=await inspectMv(run,folder,id,project,(cut,total)=>{
          current.stage=modeName+' • 連続性を確認 '+cut+' / '+total;
        });
       }catch{current.checks={mv:true,failed:true};}
       await bundle(current,p);
       const flags=current.checks?.events?.length||current.checks.track==='issue'||
        current.checks?.rows?.some(row=>Object.values(row.results).includes('issue'));
       current.stage=modeName+' 書き出し完了'+(current.checks.failed||current.checks.partial||flags?' • 内容を確認してください':'');
      })().catch(e=>current.error=e.message).finally(()=>current.busy=false);
      return task}
    case 'fx-plan':return chooseFx(p);
    case 'fx-status':return {...await fxSetup(),external:await run(['fx_worker.py','status'],{})};
    case 'fx-install':{
      idle();
      if(api.allowWrite===false||p?.confirmed!==true||!['pack','genesis','infinigen'].includes(p.id))throw Error('追加する演出と許可を確認してください');
      if(p.id==='pack')return fxSetup(true);
      setup={busy:true,group:'Fx',stage:'追加中'};
      try{return await run(['fx_worker.py','install',p.id],{})}
      finally{setup.busy=false}
    }
    case 'three-reopen':{
      if(typeof p?.id!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(p.id))throw Error('作品番号が不正です');
      return JSON.parse(await readFile(join(data,p.id,'three.json'),'utf8'));
    }
    case 'three-plan':{
      const {plan,hash,aux}=await prepareThree(p,threeContext);
      return {plan,hash,aux,url:'/three-model/'+(plan.assetId??plan.stage)};
    }
    case 'three-preview':{
      idle();if(sampling)throw Error('試写中です');
      sampling=true;try{
       const result=await previewThree(p,threeContext);
       lastThreeHash=result.backgroundOnly?null:result.hash;
       return result;
      }finally{sampling=false}
    }
    case 'three-render':{
      idle();
      if(sampling||p.confirmed!==true||api.allowWrite===false)throw Error('試写と書き出しの許可を確認してください');
      if(!lastThreeHash||lastThreeHash!==p.hash)throw Error('このセッションで最新の設計を試写してください');
      const job=task={id:randomUUID(),busy:true,kind:'three',start:Date.now(),stage:'設計を照合中'};
      exportThree(p,threeContext,job).then(()=>bundle(job,p)).catch(e=>{job.error=e.message;job.stage='書き出し失敗'}).finally(()=>job.busy=false);
      return {...job};
    }
    case 'scene-save':{
      if(p?.plan?.mode!==productionMode)throw Error('現在の制作モードで設計を保存してください');
      return sceneProjects.write(p);
    }
    case 'scene-status':return p?.runId?sceneRenderer.status(p.runId):sceneProjects.status(p.id);
    case 'scene-subject-frame':return run(['scene_worker.py','subject-frame'],p);
    case 'scene-adopt':{
      const project=await sceneProjects.status(p.id);
      if(project.design.mode!==productionMode)throw Error('現在の制作モードで演出を採用してください');
      return sceneProjects.adopt(p);
    }
    case 'scene-plan':{
      const project=await sceneProjects.status(p.id);
      if(project.design.mode!==productionMode||p.revision!==project.revision)throw Error('提案する作品と版を再確認してください');
      return suggestSceneDirection(api,project,p,sceneProjects.reserveDirection);
    }
    case 'background-create':
    case 'scene-render':{
      if(setup.busy||task.busy&&task.kind!=='scene')idle();
      let request=p;
      if(route==='background-create'){
        idle();
        if(p?.confirmed!==true||api.allowWrite===false||!extendedStages.includes(p.cut?.sceneId)||
           typeof p.vertical!=='boolean'||typeof p.preview!=='boolean')
          throw Error('試写する背景と描画の許可を確認してください');
        const cutId=randomUUID();
        const project=await sceneProjects.write({plan:{schemaVersion:1,mode:p.vertical?'short':'manga',fps:24,
          strength:'active',budget:{seconds:1800},cuts:[{...p.cut,cutId,startFrame:0,mode:'scene3d',
          source:{kind:'scene'},engine:'blender'}]}});
        const {id,revision,hash}=project;
        request={id,revision,hash,confirmed:true,resolution:p.preview?720:p.resolution??1080,...(p.preview?{cutId}:{})};
        await sceneProjects.adopt(request);
        idle();
      }else{
        const project=await sceneProjects.status(p.id);
        if(project.design.mode!==productionMode)throw Error('現在の制作モードで描画してください');
      }
      const point={kind:'scene',busy:true,stage:'3Dカットを準備中',start:Date.now()};
      const run=await sceneRenderer.begin(request,{
        onUpdate(ledger){if(task.id===ledger.id){task.stage='3Dカットの描画';task.scene=ledger}},
        onComplete(ledger){if(task.id===ledger.id){task.busy=false;task.stage=ledger.status==='complete'?'3Dカットの描画完了':'3Dカットに要確認項目があります';task.scene=ledger}},
      });
      if(task.id!==run.id)task={...point,id:run.id,busy:run.status==='running',scene:run};
      return run;
    }
    case 'prompt-kit':{
      idle();
      if(p.confirmed!==true||saving||api.allowWrite===false)throw Error('資料の保存条件を確認してください');
      saving=true;
      try{
       const result=await saveKit({data,run},p.id,p.kitBrief);
       if(task.id===p.id)task.kit=result;
       return result;
      }catch{throw Error('資料を保存できません。完成動画、変更希望の内容、保存先の空き容量を確認してください。')}
      finally{saving=false}
    }
    case 'retry-save':{
      if(!task.url||p.id!==task.id||!task.downloads?.failed.length||saving)throw Error('再保存できるファイルがありません')
      return persist(task.downloads.failed)
    }
    case 'render':{
      const settings=videoSettings(p,api);
      if(settings.use==='muse')p.quality=settings.upscale==='native'?'preview720':'anime1080';
      selection(p.downloads)
      if(saving)throw Error('保存中です')
      idle();image(p);validate(p);
      delete p.sceneCuts;
      if(p.background&&p.sceneRunId)throw Error('カットへの背景指定と本番3D描画IDは一方だけ指定してください');
      if(p.background){
        if(!['manga','trailer'].includes(productionMode)||p.productionMode!==productionMode)
          throw Error('漫画または予告の制作モードと台本を合わせてください');
        const {runId,cutId,shot}=p.background;
        const source=await sceneRenderer.reusable(runId,cutId);
        const target=Number.isInteger(shot)?p.shots[shot-1]:null;
        if(!target||target.pvCard||source.vertical||source.resolution!==(p.quality==='anime1080'?1080:720)||
           source.frames!==Math.ceil(target.seconds*24))
          throw Error('対象のカットと3D背景の尺・画質を合わせてください');
        p.sceneCuts=p.shots.map((_,i)=>i===shot-1?{runId:source.runId,cutId,frames:source.frames,sha256:source.sha256}:null);

      }else if(p.sceneRunId){
        if(!['manga','trailer'].includes(productionMode)||p.productionMode!==productionMode)
          throw Error('漫画または予告の制作モードと台本を合わせてください');
        const linked=await sceneRenderer.exportSource(p.sceneRunId,productionMode);
        if(linked.cuts.length!==p.shots.length||linked.resolution!==(p.quality==='anime1080'?1080:720))
          throw Error('同じカット数と画質で描画した3D演出を指定してください');
        if(linked.cuts.some((cut,index)=>cut.scene&&p.shots[index].pvCard))
          throw Error('予告の文字カードには元の背景映像を使ってください');
        p.sceneCuts=linked.cuts.map(cut=>cut.scene?{...cut.scene,frames:cut.frames}:null);
        if(!p.sceneCuts.some(Boolean))throw Error('描画済みの3Dカットを1件以上指定してください');

      }
      ready(p);
      for(const field of ['soundtrack','effectsTrack']){
        if(field==='soundtrack'&&!p.music.trim()||field==='effectsTrack'&&p.seEnabled===false)continue
        const asset=p[field]
        if(asset!=null&&(!mediaId.test(asset)||typeof asset!=='string'||!(await stat(join(mvAssets,asset+'.audio')).catch(()=>null))?.isFile()))
          throw Error('Sound素材を再度取り込んでください')
        if(asset)await checkPcm(join(mvAssets,asset+'.audio'))
      }
      idle();
      p.checks=normalizeChecks(p.checks)
      if(p.repair!==undefined&&typeof p.repair!=='boolean')throw Error('自動修正の指定を確認してください')
      if(p.shots.some(s=>s.line.trim()&&s.voiceGroup==='unknown'))throw Error('声の区分を選択してください');
      if(p.shots.some(s=>s.box[2]>p.width||s.box[3]>p.height))throw Error('コマ範囲を原稿内に収めてください');
      if(p.showTitle!==false&&p.blender&&!String(p.title||'').trim())throw Error('立体タイトルを入力してください');
      const id=randomUUID();task={id,stage:'準備中',busy:true,start:Date.now(),cutLabels:p.shots.map(s=>s.label||'')};
      task.videoProvider=settings.use;
      task.videoUpscale=settings.upscale;
      production(p,id,settings).catch(e=>{
        const stage=/ACE|Flash|YuE2|BGM/i.test(task.stage+' '+e.message)?'music':settings.use==='review'?'h3':settings.use
        task.error=e.message+(e.message.includes('自動切替')?'':'。'+advice(stage,e))
      }).finally(()=>task.busy=false);return task}
    default:throw Error('未対応の操作');
   }
 }
 const http=createServer(async(req,res)=>{
   const route=req.url;const json=(x,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(x))};
   res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
   res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: data:; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'");
   try{
    if('http://'+req.headers.host!==origin)return json({},403);
    if(route==='/mcp-attach'&&req.method==='POST'){
     if(req.headers.origin||req.headers['sec-fetch-site']||req.headers['content-type']!=='application/json')
      return json({},403);
     const maxBody=attachmentNow()?.approved?28*1024*1024:256*1024;
     const message=JSON.parse(await body(req,maxBody)),state=nativeMcp(message);
     if(state.forbidden)return json({error:'スタジオ画面でMCPを接続してください'},403);
     if(!state.call)return json(state);
     const {invoke}=await import('./mcp.mjs');
     if(attachmentNow()?.id!==message.id||!attachment.approved)
      return json({error:'スタジオ画面でMCPを接続してください'},403);
     return json({value:await invoke(studio,message.tool,message.args)});
    }
    const set=()=>res.setHeader('Set-Cookie',key+'='+cookie+'; HttpOnly; SameSite=Strict; Path=/');
    if(api.source&&route==='/activate'&&req.method==='POST'&&req.headers.origin===new URL(api.source).origin&&grant&&valid>Date.now()&&new URLSearchParams(await body(req)).get('grant')===grant){
      grant=null;set();res.writeHead(303,{Location:'/'});return res.end()
    }
    if(!api.source&&req.method==='GET'&&route==='/'&&req.headers['sec-fetch-site']!=='cross-site')set();
    else if(!req.headers.cookie?.split(/;\s*/).includes(key+'='+cookie))return json({error:'接続を開始してください'},403);
    if(req.method==='POST'){
      if(req.headers.origin!==origin)return json({},403);
      if(route==='/mv-upload')return json(await uploadMv(req));
      if(route==='/scene-upload')return json(await uploadMv(req,true));
      if(req.headers['content-type']!=='application/json')return json({},403);
      if(route==='/finish-movie')return json(await finishMovie(JSON.parse(await body(req))))
      return json(await op(route.slice(1),JSON.parse(await body(req,route==='/mv-logo'?logoRequestLimit:undefined))));
    }
    if(req.method==='GET'&&(route==='/manual-download.pdf'||route==='/skill.zip')){
     const skill=route==='/skill.zip';
     const content=skill?Buffer.from((await run(['skill_archive.py'])).zip,'base64'):await readFile(join(root,'manual.pdf'));
     const name=skill?'furu-animation-studio-skill.zip':'FURU-Animation-Studio-Manual.pdf';
     res.writeHead(200,{'Content-Type':skill?'application/zip':'application/pdf',
       'Content-Disposition':'attachment; filename="'+name+'"','Content-Length':content.length});
     return res.end(content);
    }
    const types={'/routing.mjs':['routing.mjs','text/javascript'],'/LICENSE-ACE-Music.txt':['LICENSE-ACE-Music.txt','text/plain; charset=utf-8'],'/':['studio.html','text/html; charset=utf-8'],'/ui.css':['ui.css','text/css'],'/ui.js':['ui.js','text/javascript'],'/mv-ui.js':['mv-ui.js','text/javascript'],'/mv-plan.mjs':['mv-plan.mjs','text/javascript'],'/background-ui.js':['background-ui.js','text/javascript'],'/manual.pdf':['manual.pdf','application/pdf']};
    const model=/^\/three-model\/([a-zA-Z0-9-]+)$/.exec(route);
    if(req.method==='GET'&&model){
     const stage=model[1],path=await threeFile(stage.length===36?{stage:'glb',assetId:stage}:{stage},data,run);
     res.writeHead(200,{'Content-Type':'model/gltf-binary'});return res.end(await readFile(path));
    }
    if(route==='/fx-view.mjs'){
     const bytes=await fxBytes('view');
     res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});return res.end(bytes);
    }
    if(route==='/three-view.mjs'||route==='/three-ui.js'){
     res.writeHead(200,{'Content-Type':'text/javascript'});
     return res.end(await readFile(join(root,route==='/three-ui.js'?'three-ui.js':'assets/three-view.mjs')));
    }
    if(route==='/mv-direction.mjs'){
     res.writeHead(200,{'Content-Type':'text/javascript'});
     return res.end(await readFile(join(root,'mv-direction.mjs')));
    }
    if(Object.hasOwn(types,route)){
     const [f,t]=types[route];const b=await readFile(join(root,f));res.writeHead(200,{'Content-Type':t});return res.end(b)
    }
    if(req.method==='GET'&&route.startsWith('/mv-logo/')){
     const id=route.slice('/mv-logo/'.length);
     if(!logoId.test(id))return json({},404);
     const bytes=await readLogo(mvAssets,id);
     if(!bytes)return json({},404);
     res.writeHead(200,{'Content-Type':'image/png','Content-Length':bytes.length,'Cache-Control':'no-store'});
     return res.end(bytes);
    }
    if(/^\/mv-audio\/[a-f0-9-]{36}$/.test(route)){
     const file=join(mvAssets,route.slice(10)+'.audio');
     const {size}=await stat(file);
     res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':size});
     return createReadStream(file).pipe(res);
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
    const finished=/^\/finished\/([a-f0-9-]{36})\/(finish-(?:vertical|normalize)-[a-f0-9-]{36}\.mp4)$/.exec(route)
    if(req.method==='GET'&&finished){
     const folder=join(data,finished[1]),file=join(folder,finished[2])
     if(!(await lstat(folder)).isDirectory()||!(await lstat(file)).isFile())return json({},404)
     res.writeHead(200,{'Content-Type':'video/mp4','Content-Length':(await stat(file)).size,'Content-Disposition':'attachment; filename="'+finished[2]+'"'})
     return createReadStream(file).pipe(res)
    }
    const sceneCut=/^\/scene-cut\/([a-f0-9-]{36})\/([a-f0-9-]{36})$/.exec(route);
    const clip=/^\/mv-clip\/([a-f0-9-]{36})$/.exec(route);
    if(req.method==='GET'&&(sceneCut||clip||/^\/movie\/[a-f0-9-]{36}$/.test(route))){
     const f=clip?join(mvAssets,clip[1]+'.video'):sceneCut?await sceneRenderer.preview(sceneCut[1],sceneCut[2]):join(data,route.slice(7),'anime.mp4');
     const {size}=await stat(f);
     const r=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||''),a=r?+r[1]:0,b=r?.[2]?Math.min(size-1,+r[2]):size-1;
     if(a>b)return json({},416);
     res.writeHead(r?206:200,{'Accept-Ranges':'bytes','Content-Type':'video/mp4','Content-Length':b-a+1,...(r?{'Content-Range':'bytes '+a+'-'+b+'/'+size}:{})});
     return createReadStream(f,{start:a,end:b}).pipe(res)
    }
    json({},404);
   }catch(e){if(!res.headersSent)json({error:e instanceof SyntaxError?'入力形式エラー':e.message},400)}
 });
 await new Promise((ok,bad)=>http.once('error',bad).listen(api.source?0:port,loopback,ok));
 origin='http://'+loopback+':'+http.address().port;
 const studio={origin,startComfy(){return beginSetup('AutoStart')},issue(){grant=token();valid=Date.now()+60000;return {action:origin+'/activate',grant}},revoke(){grant=null;cookie=token();attachment=null},close(){api.clear?.();http.close()},op,getDraft:()=>plan,propose:x=>review=x,
  mcpEnabled:()=>directMcp};
 return studio;
}
const versionLabel=/(<footer>FURU ANIMATION STUDIO\s*\/\s*)(\d+\.\d+\.\d+)(?= <span>)/u;
const portConflict=port=>Error('ポート '+port+' は使用中ですが、この版の FURU Animation Studio を確認できません。');

async function probeStudio(port,editor,attach=false){
 if(port===0)return {port,available:true};
 const origin='http://'+loopback+':'+port;
 let response;
 try{
   response=await fetch(origin,{redirect:'manual',signal:AbortSignal.timeout(1500)});
 }catch(error){
   return error.cause?.code==='ECONNREFUSED'?{port,available:true}:{port};
 }
 // A checker-linked editor requires its browser cookie even for GET /.
 // Only an explicitly targeted native MCP client may discover this endpoint.
 // Neither request creates a grant, an attachment, or a browser session.
 if(attach&&response.status===403&&response.headers.get('cache-control')==='no-store'&&
    response.headers.get('content-type')==='application/json; charset=utf-8'){
   const denied=await response.json().catch(()=>null);
   if(denied?.error!=='接続を開始してください')return {port};
   const check=await fetch(origin+'/mcp-attach',{method:'POST',headers:{'Content-Type':'application/json'},
     body:'{}',redirect:'error',signal:AbortSignal.timeout(1500)});
   if(check.status===403&&(await check.json().catch(()=>null))?.error==='スタジオ画面でMCPを接続してください')
     return {port,origin,linked:true};
   return {port};
 }
 // Only reuse a Studio editor, never a generic HTTP listener.
 const studioCookie=/^studio_[a-f0-9]{10}=[a-f0-9]{60};/.test(response.headers.get('set-cookie')||'');
 if(!response.ok||!studioCookie){
   await response.body?.cancel();
   return {port};
 }
 const served=await response.text().catch(()=>null);
 if(!served)return {port};
 const version=served.match(versionLabel)?.[2];
 const localVersion=editor.match(versionLabel)?.[2];
 if(served===editor||(version&&localVersion&&served.replace(versionLabel,'$1')===editor.replace(versionLabel,'$1'))){
   return {port,origin,version,localVersion};
 }
 return {port,otherVersion:version};
}

export async function startupTarget(port=studioPort(),allowAlternates=!process.env.STUDIO_PORT,attach=false){
 const editor=await readFile(join(root,'studio.html'),'utf8');
 const preferred=await probeStudio(port,editor,attach&&!allowAlternates);
 if(port===0||(preferred.origin&&preferred.version===preferred.localVersion))return preferred;
 if(!allowAlternates||(!preferred.available&&!preferred.origin&&!preferred.otherVersion)){
   if(preferred.available||preferred.origin)return preferred;
   throw portConflict(port);
 }
 // A conflicting Studio is allowed to keep its session. Search this app's
 // small, loopback-only range for this version before reserving a new port.
 let available=preferred.available?preferred:null;
 for(let offset=1;offset<=alternatePortCount;offset++){
   const candidate=await probeStudio(port+offset,editor);
   if(candidate.origin&&candidate.version===candidate.localVersion)return candidate;
   if(candidate.available&&!available)available=candidate;
 }
 if(preferred.origin)return preferred;
 if(available)return available;
 throw Error('旧版はポート '+port+' で稼働中で、新しい編集画面用の空きポートがありません。STUDIO_PORT に空きポートを指定してください。');
}

function openStudio(origin){
 console.log(origin);
 if(win&&process.env.STUDIO_NO_OPEN!=='1'){
   spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin],{windowsHide:true,stdio:'ignore'}).unref();
 }
}

async function reopenStudio(existing,startComfy){
 console.log('[Studio] Running instance found.');
 if(existing.version&&existing.version!==existing.localVersion){
   console.log('[Studio] 編集中の v'+existing.version+' を表示します。v'+existing.localVersion+' へ切り替えるときは編集を保存し、旧版の起動バッチを終了してから開き直してください。');
 }
 openStudio(existing.origin);
 if(startComfy)await run(['installer.py','AutoStart']).then(x=>console.log('[Studio] '+x.stage),error=>console.error('[Studio] '+error.message));
}

async function startWithBrowser(startComfy){
 for(let attempt=0; ;attempt++){
   const target=await startupTarget();
   if(target.origin)return reopenStudio(target,startComfy);
   let studio;
   try{
     studio=await start(local(),{port:target.port});
   }catch(error){
     // A concurrent launcher can bind the chosen port during setup.
     if(error.code==='EADDRINUSE'&&attempt===0)continue;
     throw error;
   }
   if(target.port!==0&&target.port!==studioPort())console.log('[Studio] 既存の編集画面を保持し、ポート '+target.port+' で起動します。');
   if(startComfy)studio.startComfy();
   openStudio(studio.origin);
   return;
 }
}

async function main(){
 const mcp=process.argv.includes('--mcp');
 if(mcp&&process.argv.includes('--attach-running')){
  const target=await startupTarget(studioPort(),!process.env.STUDIO_PORT,true);
  if(!target.origin)throw Error('起動中の FURU Animation Studio が見つかりません。Start.cmd で開いてください。');
  const {serveAttached}=await import('./mcp.mjs');
  return serveAttached(target.origin);
 }
 const startComfy=process.argv.includes('--start-comfy');
 if(!mcp&&process.argv.includes('--reuse-running')){
   const target=await startupTarget();
   if(target.origin)await reopenStudio(target,startComfy);
   else process.exitCode=2;
   return;
 }
 if(!mcp&&process.argv.includes('--open'))return startWithBrowser(startComfy);
 const studio=await start(local(),{stdio:mcp});
 if(mcp){
   console.error(studio.origin);
   const {serve}=await import('./mcp.mjs');
   serve(studio);
 }else console.log(studio.origin);
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{await main()}
 catch(error){console.error('[Studio] '+error.message);process.exitCode=1}
}
