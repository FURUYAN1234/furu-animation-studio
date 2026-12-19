import {execFile} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,mkdtemp,readFile,rename,writeFile,copyFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import {formFrameExecutable,formFrameResponse,formFrameStatus} from './formframe-setup.mjs';
import {extendedStages,sceneAssetId} from './scene-plan.mjs';

const execute = promisify(execFile);
const previewSeconds = 90;
const resolutionChoices = [720,1080];

export async function replaceJson(path,value,{renameFile=rename,platform=process.platform}={}){
  const draft=path+'.'+randomUUID()+'.part';
  const retryDelays=[25,50,100,200,400,800];
  try{
    await writeFile(draft,JSON.stringify(value)+'\n',{flag:'wx'});
    for(let attempt=0;;attempt++){
      try{await renameFile(draft,path);break;}
      catch(error){
        if(platform!=='win32'||!['EPERM','EACCES','EBUSY'].includes(error.code)||attempt>=retryDelays.length)throw error;
        await delay(retryDelays[attempt]);
      }
    }
  }finally{await rm(draft,{force:true});}
}

async function readJson(path){
  try {return JSON.parse(await readFile(path,'utf8'));}
  catch(error){if(error.code==='ENOENT')return null;throw error;}
}

async function classify(cut){
  if(cut.mode==='keep2d')return 'keep2d';
  if(cut.actor&&cut.engine==='formframe')throw Error('この管理版では3D人物の動きにBlenderを使ってください');
  if(cut.foregroundIds.includes('particles'))throw Error('粒子の遮蔽パスは未確認です。カットを保留します');
  if(cut.foregroundIds.includes('pillar')&&cut.engine==='formframe')throw Error('このFormFrame版では柱の透過合成を選べません');
  if(extendedStages.includes(cut.sceneId))return 'blender';
  if(cut.engine!=='auto')return cut.engine;
  if(cut.actor||cut.mode==='hybrid'||cut.foregroundIds.length)return 'blender';
  return (await formFrameStatus()).state==='ready'?'formframe':'blender';
}

async function formFrame(inputFolder,timeout){
  const binary=await formFrameExecutable();
  const job=JSON.parse(await readFile(join(inputFolder,'formframe.json'),'utf8'));
  // Win32 tools cannot use a WSL UNC path as their current directory.
  const cache=join(process.env.LOCALAPPDATA,'FURUAnimationStudio','frames');
  await mkdir(cache,{recursive:true});
  const scratch=await mkdtemp(join(cache,'render-'));
  try {
    await copyFile(join(inputFolder,'stage.glb'),join(scratch,'stage.glb'));
    await writeFile(join(scratch,'scene.json'),JSON.stringify(job),{flag:'wx'});
    let result;
    try {
      const {stdout}=await execute(binary,['shot','--standalone','--threads','4','--json','scene.json'],{
        cwd:scratch,windowsHide:true,timeout:timeout*1000,maxBuffer:512*1024,
      });
      result=formFrameResponse(stdout);
    } catch (error) {
      if(error.killed)throw Error('FormFrameの描画が処理時間の上限に達しました。');
      throw Error('FormFrameの描画に失敗しました。対象カットを確認してください');
    }
    if(result.frames!==job.end_frame+1||result.width!==job.width||result.height!==job.height||
       !['cpu','gpu'].includes(result.renderer))throw Error('FormFrameの出力検査に失敗しました');
    const source=join(scratch,'formframe'),target=join(inputFolder,'formframe');
    await mkdir(target);
    for(let i=0;i<result.frames;i++){
      const name='rgb_'+String(i).padStart(4,'0')+'.png';
      await copyFile(join(source,name),join(target,name));
    }
    return {engine:'formframe',renderer:result.renderer,
      device:typeof result.gpu_device==='string'?result.gpu_device.slice(0,160):null,
      fallback:result.renderer_fallback===undefined||result.renderer_fallback===null?null:true};
  } finally {await rm(scratch,{recursive:true,force:true});}
}

export function createSceneRenderer({data,projects,run}){
  const home=join(data,'scene-runs');
  const active=new Map();
  const initializations=new Map();
  const path=id=>{
    if(!sceneAssetId(id))throw Error('描画の実行IDを確認してください');
    return join(home,id);
  };
  const status=async id=>{
    const folder=path(id);
    const published=active.get(id);
    // Keep Windows readers away from the directory entry while the worker replaces it.
    if(published)return structuredClone(published);
    const saved=await readJson(join(folder,'progress.json'));
    if(!saved)throw Error('描画の実行情報がありません');
    return saved.status==='running'&&!active.has(id)?{...saved,status:'interrupted'}:saved;
  };

  function material(ledger,cut){
    if(cut?.state!=='complete'||!sceneAssetId(cut.cutId)||!/^[a-f0-9]{64}$/.test(cut.sha256??'')){
      throw Error('3Dカットの描画結果を確認してください');
    }
    const runId=cut.originRun??ledger.id;
    return {runId,cutId:cut.cutId,sha256:cut.sha256,file:join(path(runId),cut.cutId,'cut.mp4')};
  }

  async function preview(id,cutId){
    const ledger=await status(id);
    const media=material(ledger,ledger.cuts.find(cut=>cut.cutId===cutId));
    const hash=createHash('sha256');
    for await(const chunk of createReadStream(media.file))hash.update(chunk);
    if(hash.digest('hex')!==media.sha256)throw Error('描画後にカットの内容が変わりました');
    return media.file;
  }

  async function reusable(id,cutId){
    const ledger=await status(id);
    if(ledger.status!=='complete'||ledger.preview)throw Error('再利用する背景の本番描画を完了してください');
    const {design}=await projects.accepted({id:ledger.projectId,revision:ledger.revision,hash:ledger.hash});
    const cut=design.cuts.find(cut=>cut.cutId===cutId);
    if(!cut||cut.mode!=='scene3d')throw Error('3D背景だけのカットを選んでください');
    const state=ledger.cuts.find(cut=>cut.cutId===cutId);
    const media=material(ledger,state);
    const file=await preview(id,cutId);
    return {...media,file,frames:cut.frames,resolution:ledger.resolution,vertical:design.mode==='short'};
  }

  async function exportSource(id,mode) {
    const ledger=await status(id);
    if(ledger.status!=='complete'||ledger.preview)throw Error('先に全カットの本番描画を完了してください');
    const {design}=await projects.accepted({id:ledger.projectId,revision:ledger.revision,hash:ledger.hash});
    if(design.mode!==mode||mode==='mv'&&(design.songStart!==0||ledger.resolution!==1080)){
      throw Error('現在の制作モード、曲の位置、解像度に合わせて描画してください');
    }
    const cuts=design.cuts.map((cut,index)=>{
      const derived=cut.mode!=='keep2d';
      const from=(cut.source.inFrame??0)/24;
      const to=(cut.source.outFrame??((cut.source.inFrame??0)+cut.frames))/24;
      const result={asset:cut.source.assetId??cut.cutId,from,to,frames:cut.frames};
      if(derived){
        const {file,...media}=material(ledger,ledger.cuts[index]);
        result.scene={...media,pure:cut.mode==='scene3d'};
      }
      return result;
    });
    return {song:design.songId,songStart:design.songStart,resolution:ledger.resolution,cuts};
  }

  async function begin(request,{onUpdate=()=>{},onComplete=()=>{}}={}){
    if(request.confirmed!==true)throw Error('試写または本番の描画を承認してください');
    const project=await projects.accepted(request);
    const resolution=request.resolution??1080;
    if(!resolutionChoices.includes(resolution))throw Error('書き出しの解像度を確認してください');
    const preview=request.cutId!==undefined;
    const selected=preview?project.design.cuts.filter(cut=>cut.cutId===request.cutId):project.design.cuts;
    if(!selected.length)throw Error('試写のカットを確認してください');
    const fingerprint=createHash('sha256').update(JSON.stringify([project.id,project.revision,project.hash,resolution,request.cutId??null])).digest('hex');
    const index=join(home,'lookup',fingerprint+'.json');
    const previous=await readJson(index);
    if(previous?.id){
      const prior=await status(previous.id);
      if(prior.status==='running'||prior.status==='complete')return prior;
    }
    const initializing=initializations.get(fingerprint);
    if(initializing)return structuredClone(await initializing);
    if(active.size)throw Error('先に実行中の3D描画を完了してください');

    const id=randomUUID();
    const ledger={id,projectId:project.id,revision:project.revision,hash:project.hash,resolution,
      preview,status:'running',startedAt:new Date().toISOString(),
      cuts:selected.map(cut=>({cutId:cut.cutId,state:'pending'}))};
    const progress=join(path(id),'progress.json');
    active.set(id,null);
    const initialized=(async()=>{
      await mkdir(path(id),{recursive:true});
      await mkdir(join(home,'lookup'),{recursive:true});
      await replaceJson(progress,ledger);
      const published=structuredClone(ledger);
      active.set(id,published);
      await replaceJson(index,{id});
      return published;
    })();
    initializations.set(fingerprint,initialized);
    let submitted;
    try{submitted=await initialized;}
    catch(error){active.delete(id);throw error;}
    finally{initializations.delete(fingerprint);}

    const update=async()=>{
      await replaceJson(progress,ledger);
      active.set(id,structuredClone(ledger));
      onUpdate(structuredClone(ledger));
    };
    void (async()=>{
      const modernPreview=preview&&selected.some(cut=>extendedStages.includes(cut.sceneId));
      const deadline=Date.now()+Math.min(project.design.budget.seconds,preview?(modernPreview?180:previewSeconds):7200)*1000;
      for(const [i,cut] of selected.entries()){
        const state=ledger.cuts[i];
        try {
          if(previous?.id){
            const older=await status(previous.id);
            const entry=older.cuts.find(row=>row.cutId===cut.cutId&&row.state==='complete'&&row.sha256);
            if(entry){
              // The next export verifies the saved hash again through the worker.
              Object.assign(state,entry,{originRun:entry.originRun??older.id});
              await update();
              continue;
            }
          }
          if(cut.mode==='keep2d'){Object.assign(state,{state:'complete',engine:'keep2d'});await update();continue;}
          if(cut.source.kind==='pending-video')throw Error('先に2D人物素材を作成してください');
          const remaining=()=>{
            const seconds=Math.floor((deadline-Date.now())/1000);
            if(seconds<1)throw Error('承認した処理時間の上限に達しました');
            return seconds;
          };
          remaining();
          const engine=await classify(cut);
          Object.assign(state,{state:'running',engine});
          await update();
          const opts={runId:id,cut,assets:project.assets,mode:project.design.mode,resolution,engine,
            ...(modernPreview?{preview:true,budget:remaining()}:{})};
          await run(['scene_worker.py','stage'],opts);
          const details=engine==='blender'
            ?await run(['scene_worker.py','blender'],{...opts,budget:remaining()})
            :await formFrame(join(path(id),cut.cutId),remaining());
          const result=await run(['scene_worker.py','finish'],{...opts,budget:remaining()});
          Object.assign(state,{state:'complete',renderer:details.renderer,device:details.device??null,
            fallback:details.fallback??null,frames:result.frames,sha256:result.sha256});
        }catch(error){Object.assign(state,{state:'held',error:error.message});}
        await update();
      }
      await projects.accepted(request);
      ledger.status=ledger.cuts.every(row=>row.state==='complete')?'complete':'held';
    })().catch(error=>{
      ledger.status='held';
      ledger.error=error.message;
    }).finally(async()=>{
      try{await update();}
      catch(error){
        ledger.status='held';
        ledger.error='描画の実行結果を保存できません。'+error.message;
      }finally{
        active.delete(id);
        onComplete(structuredClone(ledger));
      }
    }).catch(()=>{});
    return structuredClone(submitted);
  }

  return {begin,status,preview,reusable,exportSource};
}
