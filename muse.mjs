import {readFile, writeFile, rename} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

export const model='muse-video-2.0';
export const origin='https://api.meta.ai';
const safeId=/^[a-zA-Z0-9_-]{1,256}$/;
export function videoSettings(p,api,clip=false){
 const requested=p.videoProvider??'auto';
 const audio=p.videoAudio??'studio';
 const upscale=p.videoUpscale??'anime';
 if(!['auto','h3','muse','review'].includes(requested)||!['studio','muse'].includes(audio)||
    !['anime','native'].includes(upscale))throw Error('映像・音声・画質の選択を確認してください');
 const use=requested==='auto'?(api.hasKey('muse')?'muse':'h3'):requested;
 if(use==='muse'&&(!api.hasKey('muse')||!api.muse||api.allowWrite===false))
   throw Error('Museの登録と生成許可を確認してください。別の方式への自動切替は行いません。');
 if(clip){
   const max=use==='muse'?30:8;
   if(!Number.isFinite(p.seconds)||p.seconds<1||p.seconds>max)throw Error('この方式の尺は1〜'+max+'秒です');
   if(use!=='h3'&&audio==='muse'&&(p.seconds<4||!Number.isInteger(p.seconds)||p.singing))
     throw Error('Muse音声を使う場合は4秒以上の整数秒で、既存の歌唱・台詞ガイドを外してください。');
 }
 return {use,audio:clip&&use!=='h3'?audio:'studio',upscale};
}
export async function localMuse(key,path,payload){
 if(!key||!(payload ? path==='/v1/videos'&&payload.model===model : /^\/v1\/videos\/[a-zA-Z0-9_-]{1,256}(?:\/content)?$/.test(path)))
   throw Error('Museの操作を確認してください');
 const response=await fetch(origin+path,{method:payload?'POST':'GET',redirect:'error',
  headers:{Authorization:'Bearer '+key,...(payload?{'Content-Type':'application/json'}:{})},
  ...(payload?{body:JSON.stringify(payload)}:{}),signal:AbortSignal.timeout(180000)});
 if(!response.ok){await response.body?.cancel();return {status:response.status}}
 const bytes=Buffer.from(await response.arrayBuffer());
 if(bytes.includes(key))throw Error('Museの応答を保存できません');
 return {status:response.status,bytes};
}
export function makePayload({frames,vertical,motion,line='',speaker='',image,audio,nativeAudio=false}){
 if(!Number.isInteger(frames)||frames<1||frames>720)throw Error('Museは1カット30秒までです。台詞の区切りで分けてください');
 const duration=Math.max(4,Math.ceil(frames/24));
 const prompt=['@Image1 is the opening keyframe. Preserve the cast, proportions and scene.',
  'One continuous anime shot. No jump cuts, resets, duplicated poses, titles, text or subtitles.',
  motion, frames<duration*24?'Complete the action by '+(frames/24).toFixed(3)+' seconds, then settle.':'',
  speaker, line?JSON.stringify(line):'',
  audio?'Match the timing, voice and mouth movements to @Audio1 exactly. Never repeat the line.':'',
  nativeAudio?'Produce synchronized finished sound as directed, including voice, music and effects.':'The soundtrack will be mixed separately.'].filter(Boolean).join(' ');
 return {model,prompt,duration,ratio:vertical?'9:16':'16:9',resolution:'720p',
   reference_images:[{image_url:image}],...(audio?{reference_audios:[{audio_url:audio}]}:{})};
}
export async function generateMuse(api,payload,folder,index,task,{pause=delay}={}){
 const base=join(folder,'muse-'+index);
 const meta=base+'.json';
 const call=async(path,body)=>{
   let reply;
   try{reply=await api.muse(path,body)}catch{throw Error(body?'Museの受付結果が不明です。重複送信を避け、履歴を確認してください':'Museへの接続を確認してください')}
   if(reply.status<200||reply.status>=300)throw Error('Muse HTTP '+reply.status+(body?' • 再送前に生成履歴を確認してください':' • 取得に失敗しました'));
   if(path.endsWith('/content'))return reply.bytes;
   return JSON.parse(reply.bytes.toString());
 };
 const create=await call('/v1/videos',payload);
 if(!safeId.test(create?.id||'')||typeof create.id!=='string')throw Error('Museのジョブ番号を取得できませんでした。生成履歴を確認してください');
 const saved={id:create.id,model,duration:payload.duration,ratio:payload.ratio,status:'submitted'};
 task.museJob=create.id;
 await writeFile(meta,JSON.stringify(saved));
 return receiveMuse(api,saved,folder,index,task,pause);
}
export async function resumeMuse(api,folder,index,task,{pause=delay}={}){
 const saved=await readFile(join(folder,'muse-'+index+'.json'),'utf8').then(JSON.parse).catch(()=>null);
 if(!saved||saved.model!==model||typeof saved.id!=='string'||!safeId.test(saved.id)||
    !Number.isInteger(saved.duration)||saved.duration<4||saved.duration>30||
    !['16:9','9:16'].includes(saved.ratio)||!['submitted','queued','in_progress','completed'].includes(saved.status))
   throw Error('保存したMuse生成番号と状態を確認してください');
 return receiveMuse(api,saved,folder,index,task,pause);
}
async function receiveMuse(api,saved,folder,index,task,pause){
 const {id,duration,ratio}=saved;
 const path='/v1/videos/'+id,base=join(folder,'muse-'+index),meta=base+'.json';
 task.museJob=id;
 const log=async status=>{
   await writeFile(meta+'.tmp',JSON.stringify({id,status,model,duration,ratio}));
   await rename(meta+'.tmp',meta);
 };
 const call=async target=>{
   for(let n=0;;n++){
     let reply;
     try{reply=await api.muse(target)}catch{reply={status:0}}
     if(reply.status>=200&&reply.status<300){
       if(target.endsWith('/content'))return reply.bytes;
       try{return JSON.parse(reply.bytes.toString())}catch{throw Error('Museの取得結果を読めません')}
     }
     if(n>=6||![0,404,408,429,500,502,503,504].includes(reply.status))
       throw Error((reply.status?'Muse HTTP '+reply.status:'Muse接続失敗')+' • 取得のみ再試行してください。生成番号 '+id);
     task.stage='Muse • 同じ生成番号で取得を再試行 '+(n+1)+' / 6';
     await pause(Math.min(20000,2000*2**n));
   }
 };
 for(let i=0;i<240;i++){
   const job=await call(path);
   if(job.id!==id||!['queued','in_progress','completed','failed'].includes(job.status))throw Error('Museの応答と生成番号が一致しません');
   task.museStatus=job.status;
   await log(job.status);
   if(job.status==='failed')throw Error('Museの生成に失敗しました。'+(job.error?.code==='content_policy_violation'?'素材と指示を確認してください。':'履歴を確認してください。'));
   if(job.status==='completed'){
     const bytes=await call(path+'/content');
     if(!bytes||bytes.toString('ascii',4,8)!=='ftyp')throw Error('MuseのMP4を確認できません');
     await writeFile(base+'.part',bytes);
     await rename(base+'.part',base+'.mp4');
     return;
   }
   await pause(5000);
 }
 throw Error('Museの処理が続いています。生成番号で履歴を確認してください');
}
export async function renderMuse(api,folder,shots,task){
 for(const [index,s] of shots.entries()){
   if(!s)continue;
   const data=async(ext,mime)=>'data:'+mime+';base64,'+(await readFile(join(folder,'ref-'+index+'.'+ext))).toString('base64');
   task.stage='Muse 720p • '+(index+1)+' / '+shots.length;
   const payload=makePayload({...s,image:await data('png','image/png'),audio:s.guide?await data('wav','audio/wav'):undefined});
   await generateMuse(api,payload,folder,index,task);
 }
}
