import {recommendShort, mvCaptionMode,mvFps,mvLayouts,mvLyrics,mvProject,mvTitleCues} from './mv-plan.mjs';

const $=id=>document.getElementById(id);
let short=false,adviceTimer;
let assets=[];
let graphics=[];
let cuts=[];
const editingFields=['mvTitle','mvTitlePlacement','mvLyrics','mvCaptionMode','shortSeconds','shortSongStart','shortResolution','mvAuthor','mvEnding'];
const editingChecks=['mvShowAuthor','mvShowEnding'];
let activeMode='mv';
const projects=new Map();
let song, audioUrl, currentJob, lastClip, lastScore, pending=false, studioBusy=false;
let currentJobMode;
let defaultFields;
const framesFor=seconds=>Math.round(seconds*mvFps);
const seconds=frames=>(frames/mvFps).toFixed(3);

async function request(path, body, headers={'Content-Type':'application/json'}){
 const reply=await fetch(path,{method:'POST',headers,body});
 const result=await reply.json();
 if(!reply.ok)throw Error(result.error||'スタジオとの通信を確認してください');
 return result;
}

function buttons(){
 const locked=studioBusy||pending;
 $('productionMode').disabled=locked;
 for(const id of ['mvSong','mvVideos','mvGraphics','mvScore','mvStill','mvGenerate','mvVocalGuide'])$(id).disabled=locked;
 $('mvAdd').disabled=locked||!assets.length||cuts.length>=120;
 $('mvRender').disabled=locked||(!short&&!song)||!cuts.length;
}

function titleHint(frames){
 const mode=$('mvTitlePlacement').value;
 const hint=$('mvTitleHint');
 if(mode==='none'){
  hint.textContent='カットごとに指定した題字と透過ロゴはそのまま表示します。';
  return;
 }
 let cues;
 try{cues=mvTitleCues(mode,frames)}catch(error){hint.textContent=error.message;return}
 const times=cues.map(c=>seconds(c.start)+'〜'+seconds(c.end)+'秒').join(' ／ ');
 hint.textContent=(times||'曲の冒頭・末尾に最長3秒ずつ表示できます。')+
  '　作品名が空欄なら表示しません。カットの題字・ロゴとの重なりにご注意ください。';
}
$('mvTitlePlacement').onchange=updateSchedule;

function updateSchedule(){
 $('mvAuthor').disabled=!$('mvShowAuthor').checked;
 $('mvEnding').disabled=!$('mvShowEnding').checked;
 let position=0;
 [...$('mvRows').children].forEach((row,index)=>{
  row.querySelector('time').textContent=seconds(position)+'秒';
  position+=framesFor(cuts[index].length)||0;
 });
 titleHint(position);
 const difference=song?position-framesFor(song.duration):0;
 if(short){
  const requested=$('shortSeconds').valueAsNumber;
  const usableSong=song?Math.max(0,song.duration-($('shortSongStart').valueAsNumber||0)):null;
  const spans=cuts.map(c=>c.to-c.from).filter(x=>Number.isFinite(x)&&x>0);
  const pick=recommendShort(spans,usableSong);
  clearTimeout(adviceTimer);
  adviceTimer=setTimeout(()=>{
   const valid=Number.isFinite(requested)&&requested>=6&&requested<=30;
   void request('/short-material',JSON.stringify({spans,songSpan:usableSong,seconds:valid?requested:null})).catch(()=>{});
  },160);
  $('shortAdvice').textContent=Number.isFinite(requested)?'希望尺 '+requested+'秒。':pick?.reason||'希望の秒数を入力するか、映像素材を入れてください。';
  $('shortApply').disabled=!cuts.length||(!Number.isFinite(requested)&&!pick)||studioBusy||pending;
 }
 $('mvSchedule').textContent=cuts.length?(
  '映像 '+seconds(position)+' 秒（'+position+'フレーム）'+
  (!short&&song?(difference?' ／ 曲との尺差 '+(difference>0?'+':'')+difference+'フレーム':' ／ 曲と映像の尺が一致'):'')
 ):'映像クリップを取り込むとカットを編集できます。';
 buttons();
 saveWorkspace();
}

function node(tag,label){
 const element=document.createElement(tag);
 if(label)element.textContent=label;
 return element;
}

function defaultCut(asset){
 return {asset,from:0,to:asset.duration,length:framesFor(asset.duration)/mvFps,layout:'single',layers:[],title:'',reviewNote:''};
}

function options(select,items){
 for(const [value,label] of items){
  const option=node('option',label);
  option.value=value;
  select.append(option);
 }
}

function composition(cut){
 const editor=node('details');
 editor.className='mv-composition';
 editor.open=Boolean(cut.title||cut.graphic||cut.reviewNote||cut.layout!=='single');
 editor.append(node('summary','画面分割・タイトル・確認条件'));
 const select=node('select');
 select.setAttribute('aria-label','映像の配置');
 options(select,[['single','1画面'],['duet','2画面（斜め分割）'],['cast','5画面（キャスト紹介）']]);
 select.value=cut.layout;
 const group=node('div');
 group.className='fields';
 const field=node('label','映像の配置');
 const titleField=node('label','画面に重ねる題字');
 const title=node('input');
 Object.assign(title,{maxLength:32,value:cut.title});
 title.oninput=()=>{cut.title=title.value;saveWorkspace()};
 field.append(select);
 titleField.append(title);
 group.append(field,titleField);
 if(graphics.length){
  const label=node('label','透過アニメーションロゴ');
  const graphic=node('select');
  graphic.setAttribute('aria-label','透過アニメーションロゴ');
  options(graphic,[['','なし'],...graphics.map(asset=>[asset.id,asset.name])]);
  graphic.value=cut.graphic||'';
  graphic.onchange=()=>{cut.graphic=graphic.value};
  label.append(graphic);
  group.append(label);
 }
 editor.append(group);
 const review=node('label','このカットで守る条件');
 const notes=node('textarea');
 Object.assign(notes,{rows:2,maxLength:500,value:cut.reviewNote,
  placeholder:'人物や物の位置、動作の前後で変わるもの・変わらないもの'});
 notes.oninput=()=>{cut.reviewNote=notes.value;saveWorkspace()};
 review.append(notes);
 editor.append(review);
 const layerRows=node('div');
 editor.append(layerRows);
 function drawLayers(){
  layerRows.replaceChildren();
  cut.layers.forEach((layer,index)=>{
   const row=node('div');
   row.className='fields';
   const name=node('label','追加映像 '+(index+1));
   const image=node('select');
   image.setAttribute('aria-label','追加映像 '+(index+1));
   options(image,assets.map(asset=>[asset.id,asset.name]));
   image.value=layer.asset;
   image.onchange=()=>{layer.asset=image.value;layer.from=0;drawLayers()};
   const start=node('label','追加映像の開始（秒）');
   const time=node('input');
   Object.assign(time,{type:'number',min:'0',step:'any',value:layer.from});
   time.oninput=()=>{layer.from=time.valueAsNumber;saveWorkspace()};
   name.append(image);
   start.append(time);
   row.append(name,start);
   layerRows.append(row);
  });
 }
 select.onchange=()=>{
  cut.layout=select.value;
  cut.layers=Array.from({length:mvLayouts[cut.layout]},(_,index)=>
   cut.layers[index]||{asset:(assets.filter(asset=>asset!==cut.asset)[index]||cut.asset).id,from:0});
  drawLayers();
 };
 drawLayers();
 return editor;
}

function draw(){
 const rows=$('mvRows');
 rows.replaceChildren();
 cuts.forEach((cut,index)=>{
  const row=node('div');
  row.className='mv-cut';
  const clock=node('time');
  clock.setAttribute('aria-label','カット '+(index+1)+' の開始時刻');
  row.append(clock);
  const source=node('label','映像素材');
  source.className='mv-source';
  const menu=node('select');
  menu.setAttribute('aria-label','映像素材');
  options(menu,assets.map(asset=>[asset.id,asset.name]));
  menu.value=cut.asset.id;
  menu.onchange=()=>{
   const asset=assets.find(item=>item.id===menu.value);
   Object.assign(cut,{asset,from:0,to:asset.duration});
   draw();
  };
  source.append(menu);
  row.append(source);
  for(const [key,label,max] of [
   ['from','素材の開始（秒）',cut.asset.duration],
   ['to','素材の終了（秒）',cut.asset.duration],
   ['length','映像の尺（秒）',300],
  ]){
   const field=node('label',label);
   const input=node('input');
   Object.assign(input,{type:'number',min:'0',max:String(max),step:'any',value:seconds(cut[key]*mvFps)});
   input.disabled=Boolean(cut.asset.singing);
   input.oninput=()=>{
    cut[key]=input.valueAsNumber;
    updateSchedule();
   };
   field.append(input);
   row.append(field);
  }
  const actions=node('div');
  actions.className='mv-cut-actions';
  for(const [label,title,disabled,action] of [
   ['↑','カットを前へ移動',!index,()=>{
    cuts.splice(index,1);
    cuts.splice(index-1,0,cut);
   }],
   ['↓','カットを後ろへ移動',index===cuts.length-1,()=>{
    cuts.splice(index,1);
    cuts.splice(index+1,0,cut);
   }],
   ['削除','カットを削除',false,()=>cuts.splice(index,1)],
  ]){
   const button=node('button',label);
   Object.assign(button,{type:'button',title,disabled});
   button.setAttribute('aria-label',title);
   button.onclick=()=>{action();draw()};
   actions.append(button);
  }
  if(cut.asset.singing){
   const sync=cut.asset.singing;
   row.append(node('p','歌唱カット　元曲 '+seconds(sync.start)+'秒から。元の速さで使用します。'));
  }
  if(short){
   const label=node('label','縦型の切り抜き位置（左 ← → 右）');
   const input=node('input');
   Object.assign(input,{type:'range',min:'0',max:'1',step:'.01',value:String(cut.focus??.5)});
   input.oninput=()=>{cut.focus=input.valueAsNumber;saveWorkspace()};
   label.append(input);row.append(label);
  }
  row.append(actions,composition(cut));
  rows.append(row);
 });
 updateSchedule();
}

function mediaDuration(file,type){
 return new Promise((resolve,reject)=>{
  const media=document.createElement(type);
  const url=URL.createObjectURL(file);
  media.preload='metadata';
  const complete=error=>{
   URL.revokeObjectURL(url);
   if(error||!Number.isFinite(media.duration)||!media.duration){
    reject(Error(file.name+' の長さを取得できません。別の形式でお試しください。'));
   }else resolve(media.duration);
  };
  media.onloadedmetadata=()=>complete(false);
  media.onerror=()=>complete(true);
  media.src=url;
 });
}

async function load(file,kind){
 if(file.size>160*1024*1024)throw Error(file.name+' は160MBを超えています');
 const duration=await mediaDuration(file,kind==='graphic'?'video':kind);
 const {id}=await request('/mv-upload',file,{'X-Studio-Media':kind});
 return {id,name:file.name,duration};
}

async function perform(operation){
 if(pending||studioBusy)return;
 pending=true;
 $('mvError').textContent='';
 buttons();
 try{await operation()}catch(error){$('mvError').textContent=error.message}
 finally{pending=false;buttons()}
}

$('mvSong').onchange=()=>{
 const file=$('mvSong').files[0];
 if(!file)return;
 void perform(async()=>{
  song=await load(file,'audio');
  if(audioUrl)URL.revokeObjectURL(audioUrl);
  audioUrl=URL.createObjectURL(file);
  $('mvListen').src=audioUrl;
  $('mvListen').hidden=false;
  $('mvAudioInfo').textContent=song.name+' ／ '+seconds(song.duration*mvFps)+'秒';
  updateSchedule();
 });
};

$('mvVideos').onchange=()=>{
 const files=[...$('mvVideos').files];
 $('mvVideos').value='';
 if(!files.length)return;
 void perform(async()=>{
  try{
   for(const file of files){
    if(assets.length>=120)throw Error('映像素材は120点まで読み込めます');
    const asset=await load(file,'video');
    assets.push(asset);
    if(cuts.length<120)cuts.push(defaultCut(asset));
   }
  }finally{draw()}
 });
};

$('mvGraphics').onchange=()=>{
 const files=[...$('mvGraphics').files];
 $('mvGraphics').value='';
 if(!files.length)return;
 void perform(async()=>{
  for(const file of files){
   if(graphics.length>=24||!/\.webm$/i.test(file.name))throw Error('透過WebMは24点まで取り込めます');
   graphics.push(await load(file,'graphic'));
  }
  draw();
 });
};

$('mvScoreKind').onchange=()=>{$('mvScoreLyricsField').hidden=$('mvScoreKind').value!=='vocal'};
$('mvScore').onclick=()=>void perform(async()=>{
 const brief=$('mvScoreBrief').value.trim(),seconds=$('mvScoreLength').valueAsNumber,bpm=$('mvScoreBpm').valueAsNumber;
 const kind=$('mvScoreKind').value;
 const lyrics=kind==='vocal'?$('mvScoreLyrics').value.trim():'';
 const job=await request('/mv-score',JSON.stringify({brief,seconds,bpm,kind,lyrics}));
 currentJob=job.id;currentJobMode=activeMode;
 studioBusy=true;
});

$('mvAdd').onclick=()=>{
 cuts.push(defaultCut(assets.at(-1)));
 draw();
};

$('mvRender').onclick=()=>void perform(async()=>{
 const project=mvProject({
  ...(short?{format:'short',resolution:Number($('shortResolution').value),songStart: song?framesFor($('shortSongStart').valueAsNumber):0}:{}),
  captionRaised:true,
  showAuthor:$('mvShowAuthor').checked,author:$('mvAuthor').value,
  showWatermark:$('mvShowEnding').checked,watermark:$('mvEnding').value,
  title:$('mvTitle').value,
  titlePlacement:$('mvTitle').value.trim()?$('mvTitlePlacement').value:'none',
  song:song?.id??null,
  cuts:cuts.map(({asset,from,to,length,layout,layers,title,graphic,reviewNote,focus})=>({asset:asset.id,from,to,frames:framesFor(length),
   label:asset.name,layout,layers,title,graphic,reviewNote,focus})),
  lyrics:mvLyrics($('mvLyrics').value),
  captionMode:$('mvCaptionMode').value,
 });
 mvCaptionMode(project.captionMode,project.lyrics,song?song.kind:'instrumental',true);
 if(short&&$('shortSeconds').value&&project.durationFrames!==framesFor($('shortSeconds').valueAsNumber)){
  throw Error('希望尺とカットの尺が一致しません。尺に合わせるか、希望の秒数を調整してください。');
 }
 if(!short&&Math.abs(project.durationFrames-framesFor(song.duration))>1){
  throw Error('曲の長さに合わせて、カットの尺を調整してください');
 }
 const job=await request(short?'/short-render':'/mv-render',JSON.stringify(project));
 currentJob=job.id;currentJobMode=activeMode;
 studioBusy=true;
});

function readImage(file){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(Error('原画を読み込めません'));
  reader.onload=()=>{
   const picture=new Image();
   picture.onerror=reader.onerror;
   picture.onload=()=>resolve({image:reader.result,width:picture.naturalWidth,height:picture.naturalHeight});
   picture.src=reader.result;
  };
  reader.readAsDataURL(file);
 });
}

$('mvGenerate').onclick=()=>void perform(async()=>{
 const file=$('mvStill').files[0];
 if(!file||file.size>30*1024*1024)throw Error('30MB以内のPNG・JPG・WebP原画を指定してください');
 const motion=$('mvMotion').value.trim();
 const length=$('mvNewSeconds').valueAsNumber;
 if(!motion||!(length>=1&&length<=8))throw Error('動きと1〜8秒の尺を指定してください');
 const singer=$('mvSinger').value.trim();
 const start=$('mvSingStart').valueAsNumber;
 const guideFile=$('mvVocalGuide').files[0];
 let singing;
 if(singer||Number.isFinite(start)||guideFile){
  if(!singer||!song||!Number.isFinite(start)||start<0)throw Error('基準の曲、歌手、元曲の歌い出しの時刻を指定してください。');
  const guide=guideFile?(await load(guideFile,'audio')).id:null;
  singing={song:song.id,singer,start:framesFor(start),guide,lyrics:$('mvSingLine').value.trim()};
 }
 const job=await request('/mv-clip',JSON.stringify({...await readImage(file),seconds:length,motion,format:short?'short':'mv',singing}));
 currentJob=job.id;currentJobMode=activeMode;
 studioBusy=true;
});

document.addEventListener('studio-task',({detail:{task,setup}})=>{
 studioBusy=Boolean(task.busy||setup.busy);
 if(task.id===currentJob&&!task.busy&&task.error)$('mvError').textContent=task.error;
 if(task.id===currentJob&&currentJobMode===activeMode&&task.mvScore&&lastScore!==task.mvScore.id){
  lastScore=task.mvScore.id;
  song={id:lastScore,duration:task.mvScore.seconds,name:'ACE Musicで作った曲',kind:task.mvScore.kind};
  if(audioUrl)URL.revokeObjectURL(audioUrl);
  audioUrl=undefined;
  $('mvListen').src='/mv-audio/'+lastScore;
  $('mvListen').hidden=false;
  $('mvAudioInfo').textContent=song.name+' ／ '+seconds(song.duration*mvFps)+'秒';
  updateSchedule();
 }
 if(task.id===currentJob&&currentJobMode===activeMode&&task.mvClip&&lastClip!==task.mvClip.id){
  lastClip=task.mvClip.id;
  const asset={id:lastClip,duration:task.mvClip.seconds,singing:task.mvClip.singing,name:'H3で生成したカット '+(assets.length+1)};
  assets.push(asset);
  if(cuts.length<120)cuts.push(defaultCut(asset));
  draw();
  if(task.mvClip.events===null)$('mvError').textContent='生成したカットの全フレーム検査を完了できませんでした。';
  else if(task.mvClip.events?.length){
   const mark=task.mvClip.events[0];
   $('mvError').textContent='生成したカットの '+mark.time+' 秒付近に暗転・急変の候補があります。';
  }
 }
 buttons();
});
function saveWorkspace(){
 if(!defaultFields)return;
 const fields=Object.fromEntries(editingFields.map(id=>[id,$(id).value]));
 const checked=Object.fromEntries(editingChecks.map(id=>[id,$(id).checked]));
 const snapshot={assets,graphics,cuts,song,fields,checked};
 projects.set(activeMode,snapshot);
 try{sessionStorage.setItem('studio.media.'+activeMode,JSON.stringify(snapshot));}catch{}
}
function restoreWorkspace(mode){
 let previous=projects.get(mode);
 if(!previous){
  try{previous=JSON.parse(sessionStorage.getItem('studio.media.'+mode));}catch{}
 }
 assets=previous?.assets||[];
 graphics=previous?.graphics||[];
 cuts=previous?.cuts||[];
 song=previous?.song;
 for(const id of editingFields)$(id).value=previous?.fields?.[id]??(mode==='short'&&id==='mvTitlePlacement'?'none':defaultFields[id]);
 for(const id of editingChecks)$(id).checked=previous?.checked?.[id]===true;
 if(audioUrl)URL.revokeObjectURL(audioUrl);
 audioUrl=undefined;
 const listen=$('mvListen');
 if(song){listen.src='/mv-audio/'+song.id;$('mvAudioInfo').textContent=song.name+' ／ '+seconds(song.duration*mvFps)+'秒';}
 else{listen.removeAttribute('src');listen.load();$('mvAudioInfo').textContent='';}
 listen.hidden=!song;
}
defaultFields=Object.fromEntries(editingFields.map(id=>[id,$(id).value]));
restoreWorkspace(activeMode);
draw();

document.addEventListener('studio-production-mode',({detail})=>{
 if(detail!=='short'&&detail!=='mv')return;
 clearTimeout(adviceTimer);
 if(activeMode!==detail){
  saveWorkspace();
  activeMode=detail;
  restoreWorkspace(detail);
 }
 short=detail==='short';
 $('shortSettings').hidden=!short;
 $('mvRender').textContent=short?'縦型ショートを書き出す':'OP／MVを書き出す';
 draw();
});
for(const id of ['shortSeconds','shortSongStart','shortResolution','mvTitle','mvLyrics','mvCaptionMode','mvAuthor','mvEnding',...editingChecks]) $(id).oninput=updateSchedule;
$('shortApply').onclick=()=>{
 const input=$('shortSeconds');
 const songSpan=song?Math.max(0,song.duration-($('shortSongStart').valueAsNumber||0)):null;
 const pick=recommendShort(cuts.map(c=>c.to-c.from),songSpan);
 if(cuts.some(c=>c.asset.singing)){
  $('mvError').textContent='歌唱カットの尺は固定です。他のカットを手動で調整してください。';
  return;
 }
 const frames=Number.isFinite(input.valueAsNumber)?framesFor(input.valueAsNumber):pick?.frames;
 if(!frames||frames<144||frames>720||frames<cuts.length||!cuts.every(c=>c.to>c.from)){
  $('mvError').textContent='6〜30秒の尺と、各カットの使える範囲を確認してください。';
  return;
 }
 let remain=frames;
 let weight=cuts.reduce((n,c)=>n+c.to-c.from,0);
 for(const [i,c] of cuts.entries()){
  const span=c.to-c.from;
  const count=i===cuts.length-1?remain:Math.max(1,Math.min(remain-(cuts.length-i-1),Math.round(remain*span/weight)));
  c.length=count/mvFps;
  remain-=count;
  weight-=span;
 }
 input.value=Number((frames/mvFps).toFixed(3));
 $('mvError').textContent='';
 draw();
};
