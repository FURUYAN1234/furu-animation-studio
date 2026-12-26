import {recommendShort, mvCaptionMode,mvFps,mvLayouts,mvLyrics,mvProject,mvTitleCues} from './mv-plan.mjs';
import {cameraPrompt,planMvDirection} from './mv-direction.mjs';

const $=id=>document.getElementById(id);
let mvSpeaker='openai'
const logoService=()=>mvSpeaker==='gemini'?'Gemini Nano Banana 3':'OpenAI GPT Image'
const scenarioName=()=>$('scenarioModel').selectedOptions[0].textContent;
let short=false,adviceTimer;
let assets=[];
let graphics=[];
let cuts=[];
const editingFields=['mvTitle','mvTitleStyle','mvTitlePlacement','mvTitleEffect','mvLogoStyle','mvLogoBrief','mvLyrics','mvCaptionMode','shortSeconds','shortSongStart','shortResolution','mvAuthor','mvEnding','mvSceneStrength','mvSceneBrief'];
const editingChecks=['mvShowAuthor','mvShowEnding'];
let activeMode='mv',reviewId;
const projects=new Map();
let song, audioUrl, currentJob, lastClip, lastScore, pending=false, studioBusy=false;
let currentJobMode;
let sceneRun, previewRun;
let filmingPlan,filmingIdeas;
let appliedCamera='';
let filmingVocal;
let defaultFields;
let titleLogos={}, logoProposal, logoCandidate, logoConsent;
let logoImageReady=false;
const logoId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const logoModes=['ai','upload'];
const framesFor=seconds=>Math.round(seconds*mvFps);
const seconds=frames=>(frames/mvFps).toFixed(3);

async function request(path, body, headers={'Content-Type':'application/json'}){
 const reply=await fetch(path,{method:'POST',headers,body});
 const result=await reply.json();
 if(!reply.ok)throw Error(result.error||'スタジオとの通信を確認してください');
 return result;
}

function buttons(){
 const locked=studioBusy||pending||!!reviewId;
 $('productionMode').disabled=locked;
 $('mvMovement').disabled=locked;
 $('mvTitlePanel').disabled=locked;
 logoControls();
 for(const id of ['mvMixVoice','mvMixDb','mvMixApply','mvSong','mvVideos','mvGraphics','mvScoreEngine','mvScore','mvStill','mvGenerate','mvVocalGuide'])$(id).disabled=locked;
 $('mvAdd').disabled=locked||!assets.length||cuts.length>=120;
 $('mvRender').disabled=locked||(!short&&!song)||!cuts.length;
 const canDesign=cuts.length&&Boolean(short||song);
 for(const id of ['mvSceneSuggest','mvSceneAi','mvSceneRender'])$(id).disabled=locked||!canDesign;
 $('mvSceneRender').disabled||=!cuts.some(cut=>cut.scene?.mode&&cut.scene.mode!=='keep2d');
}

function titleHint(frames){
 const mode=$('mvTitleStyle').value==='none'?'none':$('mvTitlePlacement').value;
 const hint=$('mvTitleHint');
 if(mode==='none'){
  hint.textContent='カットごとに指定した題字と透過ロゴはそのまま表示します。';
  return;
 }
 let cues;
 try{cues=mvTitleCues(mode,frames)}catch(error){hint.textContent=error.message;return}
 const times=cues.map(c=>seconds(c.start)+'〜'+seconds(c.end)+'秒').join(' ／ ');
 hint.textContent=(times||'曲の冒頭・末尾に最長3秒ずつ表示できます。')+
  ($('mvTitle').value.trim()?'':'　作品名を入力してください。');
}
function titleInput(){
 return {title:$('mvTitle').value.trim(),brief:$('mvLogoBrief').value.replace(/[\r\n\t]+/g,' ').trim(),
  style:$('mvLogoStyle').value.trim(),format:activeMode};
}

function pickedLogo(){
 const saved=titleLogos[$('mvTitleStyle').value];
 return saved?.title===titleInput().title&&logoId.test(saved.id)?saved:null;
}

function logoControls(){
 const selected=$('mvTitleStyle').value;
 const useLogo=logoModes.includes(selected);
 $('mvTitlePlacementField').hidden=$('mvTitleEffectField').hidden=selected==='none';
 $('mvLogoControls').hidden=!useLogo;
 if(!useLogo)return;
 const input=titleInput();
 const fresh=JSON.stringify(input)===logoProposal?.input;
 $('mvLogoImportField').hidden=selected!=='upload';
 $('mvLogoSuggest').textContent=selected==='upload'?'外部AI用プロンプトを作る':'ローカルで提案する';
 $('mvLogoSuggest').disabled=$('mvLogoDirect').disabled=!input.title;
 $('mvLogoImport').disabled=!input.title;
 $('mvLogoGenerate').hidden=selected!=='ai'||!fresh;
 $('mvLogoConsent').hidden=!logoConsent||!input.title||(logoConsent==='generate'&&(selected!=='ai'||!fresh));
 $('mvLogoGenerateConfirmed').textContent=logoConsent==='direct'?scenarioName()+'で提案する':logoService()+'で画像を生成する';
 $('mvLogoConsentText').textContent=logoConsent==='direct'
  ?'作品名、作品の説明、画風の指定を'+scenarioName()+'に送信して、文字の造形と登場演出の提案を作ります。テキスト生成には利用料金がかかります。'
  :'作品名、作品の説明、画風の指定、採用するデザイン案を'+logoService()+'に送信します。画像生成には利用料金がかかります。';
 $('mvLogoProposal').hidden=!fresh;
 const adopted=pickedLogo();
 const candidate=logoCandidate?.title===input.title&&logoCandidate.source===selected?logoCandidate:null;
 const current=candidate||adopted;
 $('mvLogoCaption').textContent=candidate?'作品名の表記と読みやすさを確認して採用してください。':'書き出しに使う題字';
 $('mvLogoFigure').hidden=!current;
 $('mvLogoReview').hidden=!candidate;
 $('mvLogoClear').hidden=!adopted||!!candidate;
 const image=$('mvLogoPreview');
 const src=current?.preview||(current?'/mv-logo/'+current.id:null);
 if(src!==image.getAttribute('src')){
  logoImageReady=false;
  if(src)image.src=src;
  else image.removeAttribute('src');
 }
 $('mvLogoAdopt').disabled=!logoImageReady;
}

function resetLogoPreparation(){
 logoCandidate=undefined;
 logoProposal=undefined;
 logoConsent=undefined;
 $('mvLogoStatus').textContent='';
 $('mvLogoError').textContent='';
}

function reviseTitle(){
 const title=titleInput().title;
 for(const mode of logoModes){
  if(titleLogos[mode]&&titleLogos[mode].title!==title)delete titleLogos[mode];
 }
 resetLogoPreparation();
 updateSchedule();
}

async function submitLogo(action,extra={}){
 const input=titleInput();
 if(!input.title)throw Error('作品名を入力してください');
 const source=$('mvTitleStyle').value;
 const signature=JSON.stringify(input);
 const reply=await request('/mv-logo',JSON.stringify({action,...input,...extra,provider:mvSpeaker,scenarioModel:$('scenarioModel').value}));
 if(signature!==JSON.stringify(titleInput())||source!==$('mvTitleStyle').value)return;
 if(action==='suggest'||action==='direct'){
  logoProposal={input:signature,design:reply.design,effect:reply.effect};
  const rows=[];
  for(const [field,label] of [['lettering','文字の形'],['palette','配色'],['composition','構図'],['entrance','登場演出']]){
   if(typeof reply.design?.[field]==='string')rows.push(node('dt',label),node('dd',reply.design[field]));
  }
  $('mvLogoDesign').replaceChildren(...rows);
  $('mvLogoPrompt').value=reply.prompt??'';
  $('mvLogoStatus').textContent=action==='direct'?scenarioName()+'が題字と演出を提案しました。':'題字と演出の提案を作りました。';
 }else{
  if(!logoId.test(reply.id))throw Error('保存された題字を確認できません');
  const preview=typeof reply.preview==='string'&&reply.preview.startsWith('data:image/png;base64,')?reply.preview:null;
  logoCandidate={id:reply.id,title:input.title,source,preview,effect:reply.effect};
  $('mvLogoStatus').textContent='題字の候補を表示しました。';
 }
 logoControls();
}

$('mvTitle').oninput=reviseTitle;
$('mvTitleStyle').onchange=()=>{resetLogoPreparation();updateSchedule();};
$('mvTitlePlacement').onchange=$('mvTitleEffect').onchange=updateSchedule;
for(const key of ['mvLogoStyle','mvLogoBrief'])$(key).oninput=()=>{
 logoProposal=undefined;
 logoConsent=undefined;
 $('mvLogoStatus').textContent='';
 updateSchedule();
};
$('mvLogoSuggest').onclick=()=>void perform(()=>submitLogo('suggest'),'mvLogoError');
function openLogoConsent(action){
 logoConsent=action;
 logoControls();
 $('mvLogoConsent').scrollIntoView({block:'nearest'});
 $('mvLogoGenerateConfirmed').focus();
}
$('scenarioModel').addEventListener('change',()=>{logoConsent=undefined;logoControls()});
$('mvLogoDirect').onclick=()=>openLogoConsent('direct');
$('mvLogoGenerate').onclick=()=>openLogoConsent('generate');
$('mvLogoCancel').onclick=()=>{
 const back=logoConsent==='direct'?'mvLogoDirect':'mvLogoGenerate';
 logoConsent=undefined;
 logoControls();
 $(back).focus();
};
$('mvLogoGenerateConfirmed').onclick=()=>void perform(async()=>{
 const action=logoConsent;
 if(!['direct','generate'].includes(action))return;
 if(action==='generate'&&($('mvTitleStyle').value!=='ai'||logoProposal?.input!==JSON.stringify(titleInput())))
  throw Error('先に現在の作品名と画風で題字の提案を作ってください');
 logoConsent=undefined;
 logoControls();
 $('mvLogoStatus').textContent=action==='direct'?scenarioName()+'が題字と登場演出を考えています…':logoService()+'で題字を生成しています…';
 const design=action==='generate'?{design:logoProposal.design,effect:logoProposal.effect}:{};
 try{await submitLogo(action,{...design,confirmed:true});}
 catch(error){$('mvLogoStatus').textContent='';throw error;}
},'mvLogoError');
$('mvLogoImport').onchange=()=>{
 const file=$('mvLogoImport').files[0];
 $('mvLogoImport').value='';
 if(!file)return;
 void perform(async()=>{
  if(!/\.png$/i.test(file.name)||file.size>8*1024*1024)
   throw Error('8 MiB以内の透過PNGを選んでください');
  const base64=await new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onerror=()=>reject(Error('題字PNGを読み込めません'));
   reader.onload=()=>resolve(String(reader.result).split(',')[1]);
   reader.readAsDataURL(file);
  });
  await submitLogo('import',{base64,confirmed:true});
 },'mvLogoError');
};
$('mvLogoCopy').onclick=async()=>{
 try{
  await navigator.clipboard.writeText($('mvLogoPrompt').value);
  $('mvLogoStatus').textContent='外部AI用プロンプトをコピーしました。';
 }catch{
  $('mvLogoPrompt').select();
  $('mvLogoStatus').textContent='選択したプロンプトをコピーしてください。';
 }
};
$('mvLogoPreview').addEventListener('load',()=>{logoImageReady=true;logoControls();});
$('mvLogoPreview').addEventListener('error',()=>{
 if(!$('mvLogoPreview').getAttribute('src'))return;
 logoImageReady=false;
 logoControls();
 $('mvLogoError').textContent='題字画像を表示できません。PNGを確認してください。';
});
$('mvLogoAdopt').onclick=()=>{
 if(!logoCandidate||!logoImageReady)return;
 const {id,title,source,effect}=logoCandidate;
 titleLogos[source]={id,title};
 logoCandidate=undefined;
 if(source==='ai'&&['assemble','fade','none'].includes(effect))$('mvTitleEffect').value=effect;
 $('mvLogoStatus').textContent='この題字を書き出しに使います。';
 updateSchedule();
};
$('mvLogoDiscard').onclick=()=>{
 logoCandidate=undefined;
 $('mvLogoStatus').textContent='';
 $('mvLogoError').textContent='';
 logoControls();
};
$('mvLogoClear').onclick=()=>{
 delete titleLogos[$('mvTitleStyle').value];
 $('mvLogoStatus').textContent='';
 $('mvLogoError').textContent='';
 updateSchedule();
};

function titleExport(){
 const title=titleInput().title;
 const selected=$('mvTitleStyle').value;
 const logo=pickedLogo();
 if(logoModes.includes(selected)&&!title)throw Error('作品名・題字で作品名を入力してください');
 if(logoModes.includes(selected)&&!logo)
  throw Error('作品名・題字でプレビューを確認し、書き出しに使う題字を選んでください');
 const titleStyle=title?selected:'none';
 return {title,titleStyle,titlePlacement:titleStyle==='none'?'none':$('mvTitlePlacement').value,
  titleEffect:titleStyle==='none'?'none':$('mvTitleEffect').value,...(logo?{titleLogo:logo.id}:{})};
}

function updateSchedule(){
 $('mvAuthor').disabled=!$('mvShowAuthor').checked;
 $('mvEnding').disabled=!$('mvShowEnding').checked;
 let position=0;
 [...$('mvRows').children].forEach((row,index)=>{
  row.querySelector('time').textContent=seconds(position)+'秒';
  position+=framesFor(cuts[index].length)||0;
 });
 titleHint(position);
 if(sceneRun&&sceneRun.fingerprint!==sceneFingerprint()){
  sceneRun=undefined;
  $('mvSceneStatus').textContent='変更したカットは再描画してください。';
  $('mvScenePreview').removeAttribute('src');
  $('mvScenePreview').hidden=true;
 }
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

options($('mvManualFraming'),[['wide','全景・引き'],['medium','人物と身振り'],['close','顔の寄り']]);
options($('mvManualMotion'),[['hold','固定'],['dolly','前へドリー'],['pullback','後ろへドリー'],
 ['orbit','左右へ回り込む'],['truck','横へ移動'],['crane','上がるクレーン'],['craneDown','下がるクレーン'],['zoom','レンズでズーム']]);
options($('mvManualAngle'),[['eye','目の高さ'],['low','アオリ'],['high','フカン']]);
options($('mvManualSide'),[['center','正面または左右指定なし'],['left','右側から左側へ'],['right','左側から右側へ']]);

const manualFields={worldMotion:'mvManualWorld',cameraWork:'mvManualCamera',subject:'mvManualSubject',action:'mvManualAction',setting:'mvManualSetting',
 light:'mvManualLight',framing:'mvManualFraming',motion:'mvManualMotion',angle:'mvManualAngle',
 fov:'mvManualFov',endFov:'mvManualEndFov',direction:'mvManualSide',orbitDegrees:'mvManualOrbit'};
const manualNotes={visualBeat:'mvManualBeat',soundCue:'mvManualSound',transition:'mvManualTransition'};
const motionInputs={actorMotion:'mvActorMotion',worldMotion:'mvWorldMotion',cameraWork:'mvCameraWork'};
const readMotion=()=>Object.fromEntries(Object.entries(motionInputs).map(([key,id])=>[key,$(id).value]));
const studyFields={performance:'mvPerformance',lens:'mvLens',finish:'mvFinish',motif:'mvMotif'};
const filmingFields=[...Object.values(studyFields),...Object.values(motionInputs),'mvDirectionSeconds','mvDirectionBpm','mvDirectionFirstBeat','mvDirectionBrief','mvDirectionKeep','mvDirectionImageNotes',
 'mvManualLabel',...Object.values(manualNotes),
 'mvMotion','mvNewSeconds','mvDelivery','mvSinger','mvSingStart','mvSingLine',...Object.values(manualFields)];
editingFields.push(...filmingFields);
editingChecks.push('mvManualVocal','mvInsert');
for(const id of [...filmingFields,'mvManualVocal','mvInsert'])$(id).addEventListener('input',saveWorkspace);

function syncCameraControls(){
 const override=Boolean($('mvManualCamera').value.trim());
 for(const key of ['framing','motion','angle','fov','endFov','direction','orbitDegrees'])$(manualFields[key]).disabled=override;
}
$('mvManualCamera').addEventListener('input',syncCameraControls);

function readFilmingSettings(vocal){
 return {...Object.fromEntries(Object.entries(manualFields).map(([key,id])=>[key,
  ['fov','endFov','orbitDegrees'].includes(key)?$(id).valueAsNumber:$(id).value])),vocal};
}

function applyCameraPrompt(vocal){
 const prompt=cameraPrompt(readFilmingSettings(vocal&&$('mvDelivery').value!=='speech'));
 let current=$('mvMotion').value.trim();
 if(current.includes(prompt))return;
 if(appliedCamera&&current.endsWith(appliedCamera))current=current.slice(0,-appliedCamera.length).trim();
 const combined=[current,prompt].filter(Boolean).join('\n\n');
 if(combined.length>1200)throw Error('動きの指示は1200文字までです。既存の指示を確認してください。');
 $('mvMotion').value=combined;
 appliedCamera=prompt;
}

function previewDirection(){
 const target=$('mvShotPreview');
 const shot=filmingPlan?.shots[$('mvDirectionShot').selectedIndex];
 target.replaceChildren();
 target.hidden=!shot;
 if(!shot)return;
 target.append(node('strong','生成に使う演技と撮影指示'),node('div',shot.prompt));
 const {visualBeat,soundCue,transition}=shot.notes??{};
 if(visualBeat&&visualBeat!==shot.settings.action)target.append(node('div',visualBeat.startsWith('開始画　')?visualBeat:'見せ場　'+visualBeat));
 if(soundCue)target.append(node('div','音のきっかけ　'+soundCue));
 if(transition)target.append(node('div','編集メモ　'+transition));
}
$('mvDirectionShot').addEventListener('change',previewDirection);

function presentDirections(plan,index=0){
 filmingPlan=plan;
 const picker=$('mvDirectionShot');
 picker.replaceChildren();
 options(picker,filmingPlan.shots.map((shot,index)=>[index,
  seconds(shot.startFrame)+'秒　'+shot.label+'（'+seconds(shot.frames)+'秒）']));
 if(plan.shots.length)picker.selectedIndex=Math.max(0,Math.min(index,plan.shots.length-1));
 $('mvDirectionChoices').hidden=!plan.shots.length;
 $('mvDirectionTotal').textContent='カット合計 '+seconds(plan.frames)+' 秒 ／ 目標 '+$('mvDirectionSeconds').value+' 秒';
 $('mvManualReplace').disabled=!plan.shots.length;
 previewDirection();
}

function readIdeaContext(){
 const bpm=$('mvDirectionBpm').valueAsNumber;
 const firstBeat=$('mvDirectionFirstBeat').valueAsNumber;
 return {
  ...readMotion(),brief:$('mvDirectionBrief').value,keep:$('mvDirectionKeep').value,imageNotes:$('mvDirectionImageNotes').value,
  seconds:$('mvDirectionSeconds').valueAsNumber,...(Number.isFinite(bpm)?{bpm}:{}),
  ...(Number.isFinite(firstBeat)?{firstBeat}:{}),
 };
}

function fillIdeaContext(context){
 for(const [key,id] of Object.entries(motionInputs))$(id).value=context[key]??'';
 for(const [key,id] of Object.entries({seconds:'mvDirectionSeconds',bpm:'mvDirectionBpm',firstBeat:'mvDirectionFirstBeat',
  brief:'mvDirectionBrief',keep:'mvDirectionKeep',imageNotes:'mvDirectionImageNotes'})){
  if(Object.hasOwn(context,key))$(id).value=context[key]??'';
 }
}

function ideaImageFiles(required=false){
 const selected=[...$('mvIdeaImages').files];
 if(!selected.length&&$('mvStill').files[0])selected.push($('mvStill').files[0]);
 if(required&&!selected.length)throw Error('企画のもとにする参考画像を選んでください。');
 if(selected.length>4||selected.some(file=>!['image/png','image/jpeg','image/webp'].includes(file.type)||
     !file.size||file.size>6*1024*1024)||selected.reduce((sum,file)=>sum+file.size,0)>16*1024*1024){
  throw Error('PNG・JPEG・WebPを1〜4枚、1枚6 MB、合計16 MB以内で選んでください。');
 }
 return selected;
}

async function encodeIdeaImages(files){
 return Promise.all(files.map(async file=>(await readImage(file)).image));
}

function showIdeas(result){
 filmingIdeas=result;
 const target=$('mvIdeas');
 target.replaceChildren();
 target.hidden=!result?.ideas?.length;
 if(!result)return;
 const titles={opening:'最初に見せるもの',turn:'見せ場',ending:'最後の画',sound:'音の設計',technique:'必要な素材と作り方'};
 const entries=result.ideas.map((idea,index)=>({idea,index}));
 if(result.selectedIndex!==undefined){
  entries.unshift(...entries.splice(result.selectedIndex,1));
  target.append(node('p','採用理由　'+result.selectionReason));
 }
 for(const {idea,index} of entries){
  const item=node('fieldset');
  item.className='mv-manual-fields';
  item.append(node('legend',(index===result.selectedIndex?'採用案　':'')+idea.title),node('p',idea.premise));
  const description=node('dl');
  for(const [key,title] of Object.entries(titles))description.append(node('dt',title),node('dd',idea[key]));
  item.append(description);
  const manual=node('button','この案を手動でカットにする');
  manual.type='button';
  manual.onclick=()=>void perform(async()=>{
   fillIdeaContext({...result.context,...readMotion()});
   const plan=planMvDirection({...readIdeaContext(),idea});
   presentDirections(plan);
   applySelectedShot();
   saveWorkspace();
  });
  const ai=node('button','撮影案に展開');
  ai.type='button';
  ai.onclick=()=>void perform(async()=>{
   const files=ideaImageFiles();
   if(!confirm('この企画と作品の指示、選択済みの参考画像を'+scenarioName()+'へ送信し、撮影案を作ります。続けますか？'))return;
   const context={...result.context,...readMotion(),bpm:result.context.bpm??undefined};
   const plan=await request('/mv-direction',JSON.stringify({...context,idea,scenarioModel:$('scenarioModel').value,confirmed:true,referenceImages:await encodeIdeaImages(files)}));
   fillIdeaContext(context);
   presentDirections(plan);
   saveWorkspace();
  });
  item.append(manual,ai);
  target.append(item);
 }
}

$('mvSuggestIdeas').onclick=()=>void perform(async()=>{
 const files=ideaImageFiles(true);
 if(!confirm('選んだ参考画像'+files.length+'枚と作品の条件を'+scenarioName()+'へ送り、企画と採用案の台本を作ります。続けますか？'))return;
 useIdeas(await request('/mv-ideas',JSON.stringify({...readIdeaContext(),scenarioModel:$('scenarioModel').value,confirmed:true,referenceImages:await encodeIdeaImages(files)})));
 saveWorkspace();
});
$('mvReadIdeas').onclick=()=>void perform(async()=>{
 useIdeas(await request('/mv-ideas','{}'));
 saveWorkspace();
});
function useIdeas(result){
 showIdeas(result);
 fillIdeaContext(result.context);
 if(result.plan){
  presentDirections(result.plan);
  applySelectedShot();
 }
}
$('mvBuildStudy').onclick=()=>void perform(async()=>{
 const study=Object.fromEntries(Object.entries(studyFields).map(([key,id])=>[key,$(id).value]));
 study.insert=$('mvInsert').checked;
 const plan=await request('/mv-direction',JSON.stringify({...readIdeaContext(),study}));
 presentDirections(plan);
 saveWorkspace();
});
$('mvBuildDirections').onclick=()=>void perform(async()=>{
 presentDirections(await request('/mv-direction',JSON.stringify(readIdeaContext())));
 saveWorkspace();
});
$('mvReadDirection').onclick=()=>void perform(async()=>{
 const plan=await request('/mv-direction-read','{}');
 if(plan.study){
  for(const [key,id] of Object.entries(studyFields))$(id).value=plan.study[key];
  $('mvInsert').checked=plan.study.insert;
 }
 fillIdeaContext({...plan,seconds:plan.frames/mvFps});
 presentDirections(plan);
 saveWorkspace();
});

function applySelectedShot(){
 const shot=filmingPlan?.shots[Number($('mvDirectionShot').value)];
 if(!shot)throw Error('使う撮影案を選んでください。');
 for(const [key,id] of Object.entries(manualFields))$(id).value=shot.settings[key]??'';
 syncCameraControls();
 for(const [key,id] of Object.entries(manualNotes))$(id).value=shot.notes?.[key]??'';
 $('mvManualLabel').value=shot.label;
 $('mvNewSeconds').value=shot.frames/mvFps;
 if(song&&(shot.settings.vocal||$('mvDelivery').value==='speech')){
  const offset=short?framesFor($('shortSongStart').valueAsNumber||0):0;
  $('mvSingStart').value=seconds(offset+shot.startFrame);
 }
 $('mvManualVocal').checked=shot.settings.vocal;
 applyCameraPrompt(shot.settings.vocal);
 filmingVocal=shot.settings.vocal;
 saveWorkspace();
}
$('mvTakeDirection').onclick=()=>void perform(async()=>applySelectedShot());

function readManualShot(){
 const frames=framesFor($('mvNewSeconds').valueAsNumber);
 if(!Number.isInteger(frames)||frames<24||frames>192)throw Error('カットの尺は1〜8秒で指定してください。');
 const label=$('mvManualLabel').value.trim();
 if(!label)throw Error('カット名を入力してください。');
 const settings=readFilmingSettings($('mvManualVocal').checked);
 const notes=Object.fromEntries(Object.entries(manualNotes).map(([key,id])=>[key,$(id).value]));
 return {label,frames,settings,notes,prompt:cameraPrompt(settings)};
}

function saveManualPlan(shots,index){
 if(shots.length>120)throw Error('カットは120件まで指定できます。');
 let frames=0;
 const ordered=shots.map(shot=>{
  const timed={...shot,startFrame:frames};
  frames+=shot.frames;
  return timed;
 });
 if(frames>(activeMode==='short'?30:300)*mvFps)throw Error('カットの合計尺が制作モードの上限を超えています。');
 presentDirections({...filmingPlan,...readIdeaContext(),fps:mvFps,frames,shots:ordered},index);
 saveWorkspace();
}

$('mvManualAppend').onclick=()=>void perform(async()=>{
 const shots=[...(filmingPlan?.shots??[]),readManualShot()];
 saveManualPlan(shots,shots.length-1);
});
$('mvManualReplace').onclick=()=>void perform(async()=>{
 const index=$('mvDirectionShot').selectedIndex;
 const shots=filmingPlan.shots.map((shot,i)=>i===index?readManualShot():shot);
 saveManualPlan(shots,index);
});
$('mvDirectionRemove').onclick=()=>void perform(async()=>{
 const index=$('mvDirectionShot').selectedIndex;
 saveManualPlan(filmingPlan.shots.filter((_,i)=>i!==index),index);
});
$('mvDirectionShare').onclick=()=>void perform(async()=>{
 const index=$('mvDirectionShot').selectedIndex;
 const shots=filmingPlan.shots.map(({label,frames,settings,notes})=>({label,frames,settings,notes}));
 const plan=await request('/mv-direction',JSON.stringify({...readIdeaContext(),idea:filmingPlan.idea,study:filmingPlan.study,shots}));
 presentDirections(plan,index);
 $('mvDirectionTotal').textContent+=' ／ MCPから読めます';
 saveWorkspace();
});
for(const [id,delta] of [['mvDirectionEarlier',-1],['mvDirectionLater',1]]){
 $(id).onclick=()=>void perform(async()=>{
  const index=$('mvDirectionShot').selectedIndex,next=index+delta;
  const shots=filmingPlan.shots.slice();
  if(next<0||next>=shots.length)return;
  [shots[index],shots[next]]=[shots[next],shots[index]];
  saveManualPlan(shots,next);
 });
}

$('mvManualToH3').onclick=()=>void perform(async()=>{
 const vocal=$('mvManualVocal').checked;
 applyCameraPrompt(vocal);
 filmingVocal=vocal;
 saveWorkspace();
});
for(const id of ['mvDelivery','mvSinger','mvSingStart','mvVocalGuide','mvSingLine']){
 $(id).addEventListener('change',()=>{
  filmingVocal=undefined;
  $('mvManualVocal').checked=Boolean($('mvSinger').value.trim());
  saveWorkspace();
 });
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
   row.append(node('p',(sync.delivery==='speech'?'台詞':'歌唱')+'カット　元曲 '+seconds(sync.start)+'秒から。元の速さで使用します。'));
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
 drawSceneRows();
 updateSchedule();
}

function sceneFingerprint(){
 return JSON.stringify([
  activeMode,song?.id,short&&$('shortSongStart').value,short&&$('shortResolution').value,$('mvSceneStrength').value,
  cuts.map(cut=>[cut.scene,cut.asset.id,cut.from,cut.to,cut.length,cut.focus]),
 ]);
}

function editCameraPoints(config,frames,lastRow){
 const editor=node('fieldset');
 editor.className='mv-camera-point-editor';
 lastRow.append(editor);
 editor.append(node('legend','カメラ点の手動入力'));
 let points;
 try {points=JSON.parse(config.cameraTrack??'');}catch{}
 if(!Array.isArray(points)||points.length<2||!points.every(point=>point&&typeof point==='object'&&Number.isFinite(point.frame))){
  const base={yaw:0,pitch:0,radius:5,fov:42,shiftX:0,shiftY:0};
  points=[{...base,frame:0},{...base,frame:Math.max(1,frames-1)}];
 }
 const advanced=node('details');
 advanced.append(node('summary','カメラ点をJSONで読み込む'));
 const json=node('textarea');
 Object.assign(json,{rows:2,value:config.cameraTrack??''});
 json.setAttribute('aria-label','カメラ点のJSON');
 json.onchange=()=>{config.cameraTrack=json.value;drawSceneRows();updateSchedule()};
 advanced.append(json);
 const save=(redraw=false)=>{
  config.cameraTrack=JSON.stringify(points);
  json.value=config.cameraTrack;
  if(redraw)drawSceneRows();
  updateSchedule();
 };
 const labels=[
  ['frame','フレーム',0,Math.max(1,frames-1),1],['yaw','左右の角度（度）',-135,135,.1],
  ['pitch','上下の角度（度）',-50,55,.1],['radius','人物との距離（m）',2.5,22,.1],
  ['fov','縦画角（度）',10,75,.1],['shiftX','横位置の補正',-.4,.4,.01],['shiftY','縦位置の補正',-.4,.4,.01],
 ];
 points.forEach((point,index)=>{
  const row=node('div');
  row.className='fields mv-camera-point';
  const boundary=index===0||index===points.length-1;
  for(const [key,label,min,max,step] of labels){
   const field=node('label',label);
   const input=node('input');
   Object.assign(input,{type:'number',min:String(min),max:String(max),step:String(step),value:String(point?.[key]??0)});
   input.setAttribute('aria-label','カメラ点 '+(index+1)+' '+label);
   if(key==='frame'&&boundary)input.readOnly=true;
   input.onchange=()=>{
    point[key]=input.valueAsNumber;
    save();
    updateAddButton();
   };
   field.append(input);
   row.append(field);
  }
  if(!boundary){
   const remove=node('button','この点を削除');
   remove.type='button';
   remove.onclick=()=>{points.splice(index,1);save(true)};
   row.append(remove);
  }
  editor.append(row);
 });
 const actions=node('div');
 actions.className='row';
 const add=node('button','途中の点を追加');
 add.type='button';
 const largestGap=()=>points.slice(1).map((point,index)=>({index,gap:point.frame-points[index].frame}))
  .sort((a,b)=>b.gap-a.gap)[0];
 const updateAddButton=()=>{add.disabled=(largestGap()?.gap??0)<2||points.length>=96;};
 updateAddButton();
 add.onclick=()=>{
  const {index}=largestGap();
  const first=points[index],second=points[index+1];
  const middle=Object.fromEntries(labels.map(([key])=>[key,((first[key]??0)+(second[key]??0))/2]));
  middle.frame=Math.floor(middle.frame);
  points.splice(index+1,0,middle);
  save(true);
 };
 const align=node('button','終点を映像の尺に合わせる');
 align.type='button';
 align.onclick=()=>{
  const end=Math.max(1,frames-1);
  points=points.filter((point,index)=>index===points.length-1||point.frame<end);
  points.at(-1).frame=end;
  save(true);
 };
 actions.append(add,align);
 editor.append(actions,advanced);
}

function editSubject(config,cut,row){
 const editor=node('fieldset');
 editor.className='mv-camera-point-editor';
 editor.append(node('legend','追跡する人物'));
 const fields=node('div');
 fields.className='fields';
 const entries=[['フレーム',0,framesFor(cut.length)-1,1,0],
  ['左端（％）',0,100,.1,25],['上端（％）',0,100,.1,10],
  ['右端（％）',0,100,.1,75],['下端（％）',0,100,.1,90]];
 const inputs=entries.map(([title,min,max,step,value])=>{
  const label=node('label',title),input=node('input');
  Object.assign(input,{type:'number',min,max,step,value});
  label.append(input);fields.append(label);
  return input;
 });
 const frameView=node('div');
 frameView.className='mv-subject-frame';
 frameView.hidden=true;
 const picture=node('img');
 picture.alt='素材映像で追跡する人物を囲む';
 const rectangle=node('span');
 rectangle.setAttribute('aria-hidden','true');
 frameView.append(picture,rectangle);
 function paint(){
  const [left,top,right,bottom]=inputs.slice(1).map(input=>input.valueAsNumber);
  rectangle.hidden=![left,top,right,bottom].every(Number.isFinite)||right<=left||bottom<=top;
  Object.assign(rectangle.style,{left:left+'%',top:top+'%',width:(right-left)+'%',height:(bottom-top)+'%'});
 }
 for(const input of inputs.slice(1))input.oninput=paint;
 inputs[0].oninput=()=>{frameView.hidden=true;};
 let firstCorner,previewFrame;
 picture.onclick=event=>{
  if(previewFrame!==inputs[0].valueAsNumber)return;
  const bounds=picture.getBoundingClientRect();
  const point=[(event.clientX-bounds.left)/bounds.width,(event.clientY-bounds.top)/bounds.height];
  if(!firstCorner){firstCorner=point;return;}
  const [x,y]=firstCorner;
  const values=[Math.min(x,point[0]),Math.min(y,point[1]),Math.max(x,point[0]),Math.max(y,point[1])];
  values.forEach((value,index)=>{inputs[index+1].value=Math.round(value*1000)/10;});
  paint();
  firstCorner=undefined;
 };
 const preview=node('button','素材のフレームを表示');
 preview.type='button';
 preview.onclick=()=>void perform(async()=>{
  const frame=inputs[0].valueAsNumber;
  if(!Number.isInteger(frame)||!inputs[0].checkValidity())throw Error('カット内のフレームを指定してください。');
  const image=await request('/scene-subject-frame',JSON.stringify({asset:cut.asset.id,frame:framesFor(cut.from)+frame}));
  picture.src='data:image/jpeg;base64,'+image.jpeg;
  frameView.hidden=false;
  paint();
  previewFrame=frame;
  firstCorner=undefined;
 });
 const save=node('button','このフレームの人物範囲を保存');
 save.type='button';
 save.onclick=()=>void perform(async()=>{
  const frame=inputs[0].valueAsNumber;
  const box=inputs.slice(1).map(input=>input.valueAsNumber/100);
  if(!Number.isInteger(frame)||!inputs.every(input=>input.checkValidity()&&Number.isFinite(input.valueAsNumber))||
     box[2]-box[0]<.025||box[3]-box[1]<.025)throw Error('フレームと人物を囲む範囲を確認してください。');
  if((config.subjectAnchors??[]).length>=12&&!config.subjectAnchors.some(anchor=>anchor.frame===frame)){
   throw Error('人物を指定できるのは1カットにつき12フレームまでです。');
  }
  config.subjectAnchors=[...(config.subjectAnchors??[]).filter(anchor=>anchor.frame!==frame),{frame,box}]
   .sort((a,b)=>a.frame-b.frame);
  drawSceneRows();
  updateSchedule();
 });
 const saved=node('ul');
 for(const {frame,box} of config.subjectAnchors??[]){
  const item=node('li');
  const pick=node('button',frame+'フレームの範囲を編集');
  pick.type='button';
  pick.onclick=()=>{
   inputs[0].value=frame;
   box.forEach((value,index)=>{inputs[index+1].value=Math.round(value*1000)/10;});
   frameView.hidden=true;
  };
  const remove=node('button','削除');
  remove.type='button';
  remove.setAttribute('aria-label',frame+'フレームの人物範囲を削除');
  remove.onclick=()=>{
   config.subjectAnchors=config.subjectAnchors.filter(anchor=>anchor.frame!==frame);
   drawSceneRows();
   updateSchedule();
  };
  item.append(pick,remove);
  saved.append(item);
 }
 editor.append(fields,preview,node('p','画像では人物を囲む対角の2点をクリックします。'),frameView,save,saved);
 row.append(editor);
}

function drawSceneRows(){
 const container=$('mvSceneRows');
 container.replaceChildren();
 cuts.forEach((cut,index)=>{
  cut.scene??={id:crypto.randomUUID(),mode:'keep2d',stage:'platform',engine:'auto'};
  const config=cut.scene;
  const extended=['ruinedCity','customGlb'].includes(config.stage);
  const row=node('div');
  row.className='fields';
  const add=(field,title,choices)=>{
   const label=node('label',title);
   const input=node('select');
   options(input,choices);
   input.value=config[field];
   input.onchange=()=>{
    config[field]=input.value;
    if(field==='stage'&&['ruinedCity','customGlb'].includes(config.stage)){
     config.engine='blender';
     if(config.stage==='customGlb'&&config.sceneTravel>12)config.sceneTravel=12;
     if(config.stage==='customGlb'&&!['hold','truck','dolly','orbit','solve'].includes(config.sceneMove))config.sceneMove='orbit';
    }else if(field==='stage'){
     if(!['hold','truck','dolly','orbit'].includes(config.sceneMove))config.sceneMove='orbit';
     if(config.cameraMode==='solve')config.cameraMode='match';
    }
    if(['mode','stage','sceneMove','matteKind'].includes(field))drawSceneRows();
    updateSchedule();
   };
   label.append(input);
   row.append(label);
  };
  add('mode','カット '+(index+1),[['keep2d','元の映像'],['hybrid','人物＋3D背景'],['scene3d','3D背景のみ']]);
  if(config.mode!=='keep2d'){
   add('stage','舞台',[['platform','駅のホーム'],['nightPlatform','夜の駅ホーム'],['stage','ステージ'],['tunnel','トンネル'],
    ['ruinedCity','街並み'],['customGlb','登録したGLB']]);
   if(extended){
    config.lighting??='sunset';
    config.weather??='clear';
    add('lighting','時間帯',[['sunset','夕暮れ'],['day','昼'],['night','夜']]);
    add('weather','天候',[['clear','晴れ'],['haze','もや'],['rain','雨']]);
   }
   if(config.stage==='ruinedCity'){
    const label=node('label','街の配置番号');
    const seed=node('input');
    Object.assign(seed,{type:'number',min:0,max:4294967295,value:config.sceneSeed??47});
    seed.oninput=()=>{config.sceneSeed=seed.valueAsNumber;updateSchedule()};
    label.append(seed);
    const collapse=node('label','壁の崩落を使う');
    const check=node('input');
    Object.assign(check,{type:'checkbox',checked:config.collapse===true});
    check.onchange=()=>{config.collapse=check.checked;updateSchedule()};
    collapse.prepend(check);
    row.append(label,collapse);
   }
   if(config.stage==='customGlb'){
    const label=node('label',config.stageModel?.name??'背景のGLB');
    const file=node('input');
    Object.assign(file,{type:'file',accept:'.glb,model/gltf-binary'});
    file.onchange=()=>{
     const selected=file.files[0];
     if(selected)void perform(async()=>{
      if(selected.size>96*1024*1024)throw Error('GLBは96 MiB以内で指定してください。');
      const {id}=await request('/scene-upload',selected,{'Content-Type':'application/octet-stream','X-Studio-Media':'glb'});
      config.stageModel={id,name:selected.name};
      drawSceneRows();
      updateSchedule();
     });
    };
    label.append(file);
    row.append(label);
   }
   add('engine','レンダラー',extended?[['blender','Blender']]:config.actor?[['auto','自動（Blender）'],['blender','Blender']]:
    [['auto','自動'],['formframe','FormFrame'],['blender','Blender']]);
  }
  if(config.mode==='hybrid'){
   config.matteKind??='chroma';
   add('matteKind','人物の切り抜き',[['chroma','緑背景'],['tracked','人物を指定して追跡']]);
   const label=node('label','人物映像と背景のカメラ');
   const select=node('select');
   options(select,[['hold','人物の撮影カメラは固定'],['match','人物の撮影に背景を合わせる'],
     ...(extended?[['solve','Blender Anythingで背景のカメラを解析']]:[])]);
   select.value=config.cameraMode??'match';
   select.onchange=()=>{config.cameraMode=select.value;drawSceneRows();updateSchedule()};
   label.append(select);
   row.append(label);
   if(select.value==='match')editCameraPoints(config,framesFor(cut.length),row);
   if(config.matteKind==='tracked')editSubject(config,cut,row);
  }
  if(config.mode==='scene3d'){
   const number=(object,field,title,value,min,max,step,changed)=>{
    const label=node('label',title);
    const input=node('input');
    Object.assign(input,{type:'number',min,max,step,value:object[field]??value});
    input.oninput=()=>{
     object[field]=value===''&&input.value===''?undefined:input.valueAsNumber;
     changed?.();
     updateSchedule();
    };
    label.append(input);
    row.append(label);
    return label;
   };
   config.sceneMove??='orbit';
   const moves=[['hold','固定'],['truck','横移動'],['dolly','前へドリー'],['orbit','回り込み']];
   if(config.stage==='ruinedCity')moves.push(['aerial','上空を移動'],['dive','街へ急降下'],['chase','路地を追走'],
     ['jump','屋上を飛び越える'],['vista','都市を見渡す'],['collapse','崩落を追う']);
   if(extended)moves.push(['solve','Blender Anythingで背景のカメラを解析']);
   add('sceneMove','3Dカメラの動き',moves);
   number(config,'sceneFov','縦画角（度）',42,18,75,.1);
   const travel=['hold','solve'].includes(config.sceneMove)?null:number(config,'sceneTravel','カメラ移動の距離（m）',5,.1,config.stage==='ruinedCity'?120:12,.1);
   const label=node('label',config.actor?.name??'リグ付き3D人物（GLB）');
   const file=node('input');
   Object.assign(file,{type:'file',accept:'.glb,model/gltf-binary'});
   file.onchange=()=>{const asset=file.files[0];if(asset)void perform(async()=>{
    if(asset.size>96*1024*1024)throw Error('GLBは96 MiB以内で指定してください。');
    const glb=await request('/scene-upload',asset,{'Content-Type':'application/octet-stream','X-Studio-Media':'glb'});
    if(!glb.rigged||!glb.clips?.length)throw Error('リグとアニメーションを含むGLBを選んでください。');
    const motion=glb.motions?.find(entry=>entry.lastPose>0);
    if(!motion)throw Error('再生できる長さの3D人物の動きを確認してください。');
    config.actor={id:glb.id,name:asset.name,clips:glb.clips,motions:glb.motions,clip:motion.name,lastPose:motion.lastPose};
    if(config.engine==='formframe')config.engine='auto';
    drawSceneRows();
    updateSchedule();
   })};
   label.append(file);
   row.append(label);
   if(config.actor){
    const moves=node('label','人物の動き');
    const clip=node('select');
    options(clip,config.actor.clips.map(name=>[name,name]));
    clip.value=config.actor.clip;
    clip.onchange=()=>{
     config.actor.clip=clip.value;
     config.actor.firstPose=0;
     config.actor.lastPose=config.actor.motions?.find(entry=>entry.name===clip.value)?.lastPose??12;
     drawSceneRows();
     updateSchedule();
    };
    moves.append(clip);
    row.append(moves);
    number(config.actor,'firstPose','動きの開始フレーム',0,0,7200,1);
    number(config.actor,'lastPose','動きの終了フレーム',1,1,7200,1);
    number(config.actor,'scale','人物の縮尺',1,.1,5,.05);
    number(config.actor,'rootTravelM','人物の移動距離（m）',0,0,12,.1);
    if(config.sceneMove==='orbit'){
     const showTravel=()=>{travel.hidden=Number.isFinite(config.sceneOrbit);};
     number(config,'sceneOrbit','人物の周りを回る角度（度・任意）','',15,360,1,showTravel);
     showTravel();
    }
    const clear=node('button','3D人物を外す');
    clear.type='button';
    clear.onclick=()=>{delete config.actor;drawSceneRows();updateSchedule()};
    row.append(clear);
   }
  }
  const solving=extended&&(config.mode==='hybrid'&&config.cameraMode==='solve'||config.mode==='scene3d'&&config.sceneMove==='solve');
  if(solving){
   const label=node('label',config.solve?.name??'対象動画の解析マーク（JSON）');
   const file=node('input');
   Object.assign(file,{type:'file',accept:'.json,application/json'});
   file.onchange=()=>{
    const selected=file.files[0];
    if(selected)void perform(async()=>{
     if(selected.size>256*1024)throw Error('解析マークは256 KiB以内で指定してください。');
     const result=await request('/scene-upload',selected,{'Content-Type':'application/octet-stream','X-Studio-Media':'camera'});
     if(result.sourceAssetId!==cut.asset.id)throw Error('解析マークの元動画とカット素材を合わせてください。');
     config.solve={id:result.id,name:selected.name,sourceAssetId:result.sourceAssetId};
     drawSceneRows();
     updateSchedule();
    });
   };
   label.append(file);
   row.append(label);
  }
  if(config.mode!=='keep2d'&&(extended||!config.actor)){
   const preview=node('button',extended?'Blenderで軽量試写':'背景を立体試写');preview.type='button';
   preview.onclick=()=>void perform(async()=>{
    const {id,revision,hash}=await saveScene();
    if(!extended){
     document.dispatchEvent(new CustomEvent('studio-three',{detail:{id,revision,hash,cutId:config.id}}));
     return;
    }
    await request('/scene-adopt',JSON.stringify({id,revision,hash,confirmed:true}));
    const run=await request('/scene-render',JSON.stringify({id,revision,hash,resolution:720,cutId:config.id,confirmed:true}));
    previewRun={id:run.id,mode:activeMode};
    $('mvSceneStatus').textContent='Blenderで試写しています。';
   });
   row.append(preview);
  }
  container.append(row);
 });
}

function sceneDraft(){
 let startFrame=0;
 return {schemaVersion:1,fps:mvFps,mode:activeMode,songId:song?.id??null,
  songStart:short&&song?framesFor($('shortSongStart').valueAsNumber):0,
  strength:$('mvSceneStrength').value,budget:{seconds:1800,maxApiCalls:1},
  cuts:cuts.map(cut=>{
   const config=cut.scene;
   const frames=framesFor(cut.length);
   const base={cutId:config.id,mode:config.mode,frames,startFrame,intent:cut.reviewNote?.slice(0,240)||''};
   startFrame+=frames;
   const footage={kind:'video',assetId:cut.asset.id,inFrame:framesFor(cut.from),outFrame:framesFor(cut.to),
    sync:cut.asset.singing?'locked':'free'};
   if(config.mode==='keep2d')return {...base,source:footage};
   const hybrid=config.mode==='hybrid';
   const hold=frames===1||hybrid&&config.cameraMode==='hold';
   let camera;
   const solving=!hold&&(hybrid?config.cameraMode:config.sceneMove)==='solve';
   if(solving){
    if(config.solve?.sourceAssetId!==cut.asset.id)throw Error('元動画と一致する解析マークのJSONを登録してください。');
    camera={move:'solve',travelM:0,verticalFovDeg:config.sceneFov??42,keys:[0,frames-1],
      sourceAssetId:cut.asset.id,solveAssetId:config.solve.id};
   }else if(hybrid&&!hold){
    let points;
    try{points=JSON.parse(config.cameraTrack);}catch{throw Error('カットの実映像を確認し、カメラの照合点を指定してください。');}
    if(!Array.isArray(points))throw Error('カメラの照合点を配列で指定してください。');
    camera={move:'match',travelM:0,verticalFovDeg:42,keys:points.map(point=>point?.frame),track:points};
   }else{
    const move=hold?'hold':config.sceneMove??'orbit';
    const actorOrbit=!hybrid&&config.actor&&move==='orbit'?config.sceneOrbit:undefined;
    camera={move,travelM:move==='hold'?0:actorOrbit===undefined?config.sceneTravel??5:5,verticalFovDeg:config.sceneFov??42,
     keys:frames===1?[0]:[0,frames-1],...(actorOrbit!==undefined?{orbitDegrees:actorOrbit}:{})};
   }
   const extended=['ruinedCity','customGlb'].includes(config.stage);
   return {...base,source:hybrid?footage:{kind:'scene'},sceneId:config.stage,engine:extended?'blender':config.engine,
    camera,
    ...(extended?{environment:{lighting:config.lighting??'sunset',weather:config.weather??'clear'}}:{}),
    ...(config.stage==='ruinedCity'?{city:{seed:config.sceneSeed??47,collapse:config.collapse===true||camera.move==='collapse'}}:{}),
    ...(config.stage==='customGlb'?{stageAssetId:config.stageModel?.id}:{}),
    ...(hybrid?{matte:{kind:config.matteKind??'chroma',...(config.matteKind==='tracked'?
     {anchors:config.subjectAnchors??[]}:{} )},protected:['face','mouth']}:{ }),
    ...(!hybrid&&config.actor?{actor:{actorId:config.actor.name.slice(0,64),rigId:config.actor.id,clipId:config.actor.clip,
     firstPose:config.actor.firstPose??0,lastPose:config.actor.lastPose,scale:config.actor.scale??1,
     rootTravelM:config.actor.rootTravelM??0}}:{})};
  })};
}

function saveScene(){
 return request('/scene-save',JSON.stringify({plan:sceneDraft()}));
}

function direction(confirmed){
 return perform(async()=>{
  const design=await saveScene();
  const proposal=await request('/scene-plan',JSON.stringify({
   scenarioModel:$('scenarioModel').value,id:design.id,revision:design.revision,brief:$('mvSceneBrief').value,confirmed,
  }));
  $('mvSceneSuggestion').replaceChildren(...proposal.rows.map((row,index)=>{
   const candidate=row.candidates.find(choice=>choice.id===row.selection);
   const usable=candidate.mode==='keep2d'||candidate.mode==='scene3d'&&cuts[index].scene.mode==='scene3d';
   const item=node('li','カット '+(index+1)+'　'+row.reason);
   if(usable){
    const apply=node('button','適用');
    apply.type='button';
    apply.onclick=()=>{
     const cut=cuts.find(entry=>entry.scene.id===row.cutId);
     if(!cut)return;
     cut.scene.mode=candidate.mode;
     if(candidate.sceneId)cut.scene.stage=candidate.sceneId;
     drawSceneRows();
     updateSchedule();
    };
    item.append(' ',apply);
   }
   return item;
  }));
 });
}

$('mvSceneSuggest').onclick=()=>void direction(false);
$('mvSceneAi').onclick=()=>void direction(true);
$('mvSceneStrength').onchange=updateSchedule;
$('mvSceneBrief').oninput=saveWorkspace;
$('mvSceneRender').onclick=()=>void perform(async()=>{
 const fingerprint=sceneFingerprint();
 const {id,revision,hash}=await saveScene();
 await request('/scene-adopt',JSON.stringify({id,revision,hash,confirmed:true}));
 const resolution=short?Number($('shortResolution').value):1080;
 const run=await request('/scene-render',JSON.stringify({id,revision,hash,resolution,confirmed:true}));
 sceneRun={id:run.id,fingerprint,status:run.status};
 currentJob=run.id;
 currentJobMode=activeMode;
 studioBusy=run.status==='running';
 $('mvSceneStatus').textContent='3Dカットを描画中です。';
});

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

async function perform(operation,errorField='mvError'){
 if(pending||studioBusy)return;
 pending=true;
 $(errorField).textContent='';
 buttons();
 try{await operation()}catch(error){$(errorField).textContent=error.message}
 finally{pending=false;buttons()}
}

import {voicesAI} from './routing.mjs'
function setSpeaker(keys,namesGemini){
 const provider=keys?.gemini&&!keys?.openai?'gemini':'openai'
 if(mvSpeaker===provider&&$('mvAiVoice').options.length)return
 mvSpeaker=provider;logoConsent=undefined;logoControls()
 $('mvSpeechTitle').textContent='台詞用の声を'+(mvSpeaker==='gemini'?'Gemini TTS':'OpenAI Realtime')+'で作成'
 const names=mvSpeaker==='gemini'?namesGemini:voicesAI
 $('mvAiVoice').replaceChildren(...names.map(x=>new Option(x,x)))
}
setSpeaker({})
$('mvAiSpeak').onclick=()=>perform(async()=>{
 const line=$('mvSingLine').value.trim(),voice=$('mvAiVoice').value,style=$('mvAiStyle').value.trim()
 if(!line||line.length>200)throw Error('台詞は1〜200文字です')
 if(cuts.some(c=>c.asset.singing))throw Error('同期済みカットを外してから変更してください')
 const service=mvSpeaker==='gemini'?'Gemini TTS':'OpenAI Realtime'
 if(!confirm(service+'に台詞と演技指示を送信し、有料で生成しますか？ '+voice+' / '+line))return
 const a=await request('/mv-dialogue',JSON.stringify({confirmed:true,line,voice,style,provider:mvSpeaker}))
 if(song){
  const backing=song.backing??song,guide=a.id,duckDb=$('mvMixDb').valueAsNumber
  const mix=await request('/mv-mix',JSON.stringify({song:backing.id,guide,duckDb}))
  song={id:mix.id,duration:mix.seconds,guide,backing,duckDb,name:backing.name+' ＋ '+service+' / '+voice}
  $('mvMixVoice').value=''
 }else
 song={id:a.id,name:service+' / '+voice,duration:a.seconds}
 $('mvListen').src='/mv-audio/'+song.id;$('mvListen').hidden=false;$('mvAudioInfo').textContent=song.name
 updateSchedule();saveWorkspace()
})
$('mvSong').onchange=()=>{
 const file=$('mvSong').files[0];
 if(!file)return;
 void perform(async()=>{
  song=await load(file,'audio');
  if(audioUrl)URL.revokeObjectURL(audioUrl);
  audioUrl=URL.createObjectURL(file);
  $('mvListen').src=audioUrl;
  $('mvListen').hidden=false;
  $('mvAudioInfo').textContent=song.name+' ／ '+seconds(song.duration*mvFps)+'秒'+(song.checkEnding?'　末尾まで音が続いています。最後のフレーズを試聴し、途中で切れる場合は秒数を延ばしてください。':'');
  updateSchedule();
 });
};

$('mvMixApply').onclick=()=>perform(async()=>{
 const file=$('mvMixVoice').files[0];
 const duckDb=$('mvMixDb').valueAsNumber;
 if(!song)throw Error('先に基準の曲を読み込んでください');
 if(cuts.some(c=>c.asset.singing))throw Error('同期済みカットを外してから曲を変更してください');
 if(!file&&!song.guide)throw Error('声だけの音源を選んでください');
 if(!Number.isFinite(duckDb)||duckDb<0||duckDb>24)throw Error('曲を下げる量は0〜24 dBです');
 const backing=song.backing??song;
 const guide=file?(await load(file,'audio')).id:song.guide;
 const mix=await request('/mv-mix',JSON.stringify({song:backing.id,guide,duckDb}));
 song={id:mix.id,duration:mix.seconds,guide,backing,duckDb,name:backing.name+' ＋ 声（伴奏 −'+duckDb+' dB）'};
 $('mvMixVoice').value='';
 $('mvListen').src='/mv-audio/'+song.id;
 $('mvListen').hidden=false;
 $('mvAudioInfo').textContent=song.name+' ／ '+seconds(song.duration*mvFps)+'秒'+(song.checkEnding?'　末尾まで音が続いています。最後のフレーズを試聴し、途中で切れる場合は秒数を延ばしてください。':'');
 updateSchedule();
 saveWorkspace();
});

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
 const job=await request('/mv-score',JSON.stringify({brief,seconds,bpm,kind,lyrics,musicEngine:$('mvScoreEngine').value}));
 currentJob=job.id;currentJobMode=activeMode;
 studioBusy=true;
});

$('mvAdd').onclick=()=>{
 cuts.push(defaultCut(assets.at(-1)));
 draw();
};

$('mvRender').onclick=()=>void perform(async()=>{
 const useScene=cuts.some(cut=>cut.scene?.mode&&cut.scene.mode!=='keep2d');
 if(useScene&&(!sceneRun||sceneRun.status!=='complete'||sceneRun.fingerprint!==sceneFingerprint())){
  throw Error('3Dカットの描画を先に完了してください。');
 }
 const project=mvProject({
  ...(short?{format:'short',resolution:Number($('shortResolution').value),songStart: song?framesFor($('shortSongStart').valueAsNumber):0}:{}),
  captionRaised:true,
  showAuthor:$('mvShowAuthor').checked,author:$('mvAuthor').value,
  showWatermark:$('mvShowEnding').checked,watermark:$('mvEnding').value,
  ...titleExport(),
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
 const job=await request(useScene?'/scene-export':short?'/short-render':'/mv-render',
  JSON.stringify({...project,...(useScene?{runId:sceneRun.id,confirmed:true}:{}),
   kit:$('kitAuto').checked,kitBrief:$('kitBrief').value.trim()}));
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

let registeredMuse=false,canGenerate=false,watched=false,displayedClip;
function showRoute(){
 const selected=$('videoProvider').value, use=selected==='auto'?(registeredMuse?'muse':'h3'):selected;
 const clip=['mv','short'].includes($('productionMode').value);
 const paid=use==='muse';
 const name=paid?'Muse':use==='review'?'H3 試作':'H3';
 $('videoRoute').textContent=name+(paid&&!registeredMuse?' • Meta 未登録':'');
 $('videoQualityLabel').hidden=use==='h3';
 $('videoAudioLabel').hidden=!clip||use==='h3';
 const native=clip&&use!=='h3'&&$('videoAudio').value==='muse';
 if(!clip&&paid){
   $('quality').value=$('videoUpscale').value==='native'?'preview720':'anime1080';
 }
 const seconds=$('mvNewSeconds').valueAsNumber;
 $('mvNewSeconds').max=paid?'30':'8';
 const cost=clip&&Number.isFinite(seconds)&&seconds>0?' このカットは '+Math.max(4,Math.ceil(seconds))+' 秒分の生成です。':'';
 const hint=use==='h3'?'映像はPCで生成します。':(paid?'直接生成します。':'試作はPCで生成し、再生・承認後に同じ原画と指示で作り直します。')+
 ' Muse は原画・演出指示・指定した音声をMetaに送信します。720p、4〜30秒の整数秒で課金されます。'+cost+
 (native?' 音声付きは4秒以上の整数秒。基準の曲と既存カットがない状態で使います。':' 台詞・曲・字幕はStudioで仕上げます。');
 $('videoHint').textContent=hint;
 $('renderCost').textContent='原画・台本・音声には選択したAIを使用します。'+hint;
 $('mvGenerate').textContent=name+'でクリップを生成'+(paid?'（有料）':'');
}
for(const name of ['videoProvider','videoUpscale','videoAudio','productionMode','mvNewSeconds'])$(name).addEventListener('change',showRoute);
$('quality').addEventListener('change',()=>{
 const method=$('videoProvider').value;
 if(method==='muse'||method==='auto'&&registeredMuse){
   $('videoUpscale').value=$('quality').value==='preview720'?'native':'anime';
 }
});
$('draftPlayer').onended=()=>{
 const v=$('draftPlayer');
 watched=v.played.length===1&&v.played.start(0)<.1&&v.played.end(0)>=v.duration-.1;
 if(reviewId&&!watched)$('draftHint').textContent='先頭から最後まで再生してください。';
 $('draftApprove').disabled=!watched||!registeredMuse||!canGenerate;
};
function chooseDraft(approve){
 return perform(async()=>{
  if(approve&&!watched)throw Error('先に試作を確認してください');
  const job=await request('/muse-review',JSON.stringify({id:reviewId,approve,watched}));
  if(job.draftId){currentJob=job.id;currentJobMode=activeMode;studioBusy=true}
  reviewId=null;
  $('draftPanel').hidden=true;
 },'draftError');
}
$('recoverGet').onclick=()=>void perform(async()=>{
 const id=$('recoverId').value.trim();
 const job=await request('/muse-resume',JSON.stringify({id}));
 currentJob=job.id;currentJobMode=activeMode;studioBusy=true;
 $('recoverMessage').textContent='同じ番号で取得中です。新規生成は行いません。';
},'recoverMessage');
let offeredRecovery;
$('draftApprove').onclick=()=>void chooseDraft(true);
$('draftKeep').onclick=()=>void chooseDraft(false);
$('mvGenerate').onclick=()=>void perform(async()=>{
 const file=$('mvStill').files[0];
 if(!file||file.size>30*1024*1024)throw Error('30MB以内のPNG・JPG・WebP原画を指定してください');
 const motion=$('mvMotion').value.trim();
 const length=$('mvNewSeconds').valueAsNumber;
 const videoProvider=$('videoProvider').value,videoUpscale=$('videoUpscale').value;
 const use=videoProvider==='auto'?(registeredMuse?'muse':'h3'):videoProvider;
 const videoAudio=use==='h3'?'studio':$('videoAudio').value;
 if(!motion||!(length>=1&&length<=(use==='muse'?30:8)))throw Error('動きと生成方式に合う尺を指定してください');
 if(videoAudio==='muse'&&(song||cuts.length))throw Error('曲や既存のカットを保つにはStudioの音声を選んでください');
 const singer=$('mvSinger').value.trim();
 const start=$('mvSingStart').valueAsNumber;
 const guideFile=$('mvVocalGuide').files[0];
 let singing;
 const delivery=$('mvDelivery').value;
 if(delivery==='speech'||(filmingVocal??Boolean(singer||Number.isFinite(start)||guideFile))){
  if(delivery==='speech'&&motion.includes('歌う人物を一人に保ち、口元を見せる。'))throw Error('台詞に合わせるには「動かす内容」から歌唱の指示を外してください');
  if(delivery==='speech'&&!$('mvSingLine').value.trim())throw Error('口パクに使う台詞を入力してください');
  if(!singer||!song||!Number.isFinite(start)||start<0)throw Error('基準の曲、声を出す人物、カット開始時刻を指定してください。');
  const guide=guideFile?(await load(guideFile,'audio')).id:(delivery==='speech'?song.guide??null:null);
  singing={delivery,song:song.id,singer,start:framesFor(start),guide,lyrics:$('mvSingLine').value.trim()};
 }
 if(use==='muse'&&!confirm('映像と指示をMuseへ送信して有料生成しますか？'))return
 const job=await request('/mv-clip',JSON.stringify({...await readImage(file),seconds:length,motion,format:short?'short':'mv',singing,videoProvider,videoAudio,videoUpscale}));
 currentJob=job.id;currentJobMode=activeMode;
 studioBusy=true;
});

document.addEventListener('studio-task',({detail:{task,setup,keys,voices,allowed}})=>{
 setSpeaker(keys,voices);registeredMuse=!!keys?.muse;canGenerate=allowed!==false;
 showRoute();
 const review=task.awaitingMuse&&!task.busy;
 $('recoverClip').hidden=!['mv','short'].includes($('productionMode').value);
 $('recoverGet').disabled=task.busy||review||!registeredMuse||!canGenerate;
 if(task.error&&task.museJob&&task.id!==offeredRecovery&&!$('recoverClip').hidden){
   offeredRecovery=task.id;
   $('recoverClip').open=true;$('recoverId').value=task.id;
   $('recoverMessage').textContent='クリップ番号 '+task.id+' を控えてください。取得の再試行に使います。';
 }
 if(task.id&&task.id===$('recoverId').value&&!task.busy){
   $('recoverMessage').textContent=task.error||'取得しました。映像を確認してください。';
 }
 if(!review)reviewId=null;
 if(review&&task.mvClip&&!currentJob&&!assets.some(a=>a.id===task.id)){
   currentJob=task.id;currentJobMode=activeMode;
 }
 const src=review?task.draftUrl:task.clipUrl;
 if(src&&!task.busy&&!task.error&&displayedClip!==task.id){
   displayedClip=task.id;
   reviewId=review?task.id:null;watched=false;
   $('draftPanel').hidden=false;$('draftActions').hidden=!review;
   $('draftPlayer').src=src;
   $('draftHeading').textContent=review?'H3 試作':task.mvClip?.provider+' 生成クリップ';
   $('draftHint').textContent=review?'最後まで再生後、承認するとMetaに送信します。試作は残ります。'+
     (!registeredMuse?' Muse は未登録です。':!canGenerate?' 検証アプリで生成を有効にしてください。':''):'素材を追加しました。';
   $('draftError').textContent='';
   if(review)$('draftPanel').scrollIntoView({block:'center'});
 }
 if(!src||task.id!==displayedClip)$('draftPanel').hidden=true;
 $('draftApprove').disabled=!review||!watched||!registeredMuse||!canGenerate;
 for(const id of ['videoProvider','videoAudio','videoUpscale'])$(id).disabled=!!(task.busy||review);
 studioBusy=Boolean(task.busy||setup.busy);
 const full=sceneRun&&task.scene?.id===sceneRun.id&&currentJobMode===activeMode;
 const preview=previewRun&&task.scene?.id===previewRun.id&&previewRun.mode===activeMode;
 if(full||preview){
  const ledger=task.scene;
  if(full)sceneRun.status=ledger.status;
  const ready=ledger.cuts.filter(cut=>cut.state==='complete');
  const failure=ledger.cuts.find(cut=>cut.state==='held');
  $('mvSceneStatus').textContent=failure?failure.error:
   (ledger.error||`3Dカット ${ready.length} / ${ledger.cuts.length} 件`);
  const latest=ready.filter(cut=>cut.sha256).at(-1);
  if(latest){
   const player=$('mvScenePreview');
   const url='/scene-cut/'+ledger.id+'/'+latest.cutId;
   if(player.getAttribute('src')!==url)player.src=url;
   player.hidden=false;
  }
 }
 if(task.id===currentJob&&!task.busy&&task.error)$('mvError').textContent=task.error;
 if(task.id===currentJob&&currentJobMode===activeMode&&task.mvScore&&lastScore!==task.mvScore.id){
  lastScore=task.mvScore.id;
  song={id:lastScore,checkEnding:task.mvScore.checkEnding,duration:task.mvScore.seconds,name:task.mvScore.musicEngine==='yue2'?'ACE Music → YuE2（高音質）':'ACE Musicで作った曲',kind:task.mvScore.kind};
  if(audioUrl)URL.revokeObjectURL(audioUrl);
  audioUrl=undefined;
  $('mvListen').src='/mv-audio/'+lastScore;
  $('mvListen').hidden=false;
  $('mvAudioInfo').textContent=song.name+' ／ '+seconds(song.duration*mvFps)+'秒'+(song.checkEnding?'　末尾まで音が続いています。最後のフレーズを試聴し、途中で切れる場合は秒数を延ばしてください。':'');
  updateSchedule();
 }
 if(task.id===currentJob&&currentJobMode===activeMode&&!task.busy&&!task.error&&task.mvClip&&lastClip!==task.mvClip.id){
  lastClip=task.mvClip.id;
  const asset={id:lastClip,duration:task.mvClip.seconds,singing:task.mvClip.singing,name:(task.mvClip.provider||'H3')+'で生成したカット '+(assets.length+1)};
  if(task.mvClip.nativeAudio){
   song={id:lastClip,duration:asset.duration,name:'Muse の音声'};
   $('mvListen').src='/mv-audio/'+lastClip;$('mvListen').hidden=false;
   $('mvAudioInfo').textContent=song.name+' ／ '+asset.duration+'秒';
   $('shortSongStart').value=0;
  }
  assets.push(asset);
  const draft=task.draftId&&cuts.find(c=>c.asset.id===task.draftId);
  if(draft)draft.asset=asset;
  else if(cuts.length<120)cuts.push(defaultCut(asset));
  draw();
  if(task.mvClip.events===null)$('mvError').textContent='生成したカットの全フレーム検査を完了できませんでした。';
  else if(task.mvClip.events?.length){
   const mark=task.mvClip.events[0];
   $('mvError').textContent='生成したカットの '+mark.time+' 秒付近に暗転・急変の候補があります。';
  }
 }
 buttons();
});
document.addEventListener('studio-background-video',({detail})=>{
 if(assets.length>=120||cuts.length>=120){$('mvError').textContent='映像素材とカットは120件までです。';return;}
 const asset={...detail,name:'3D背景'};
 assets.push(asset);
 cuts.push(defaultCut(asset));
 draw();
 $('mvRows').scrollIntoView({block:'nearest'});
});
function saveWorkspace(){
 if(!defaultFields)return;
 const fields=Object.fromEntries(editingFields.map(id=>[id,$(id).value]));
 const checked=Object.fromEntries(editingChecks.map(id=>[id,$(id).checked]));
 const snapshot={assets,graphics,cuts,song,fields,checked,filmingVocal,appliedCamera,filmingPlan,filmingIdeas,titleLogos};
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
 $('mvMixVoice').value='';
 $('mvMixDb').value=song?.duckDb??8;
 filmingVocal=previous?.filmingVocal;
 appliedCamera=previous?.appliedCamera??'';
 for(const id of editingFields)$(id).value=previous?.fields?.[id]??defaultFields[id];
 const priorPlacement=previous?.fields?.mvTitlePlacement;
 if(priorPlacement==='none')$('mvTitlePlacement').value='opening';
 if(!previous?.fields?.mvTitleStyle&&(priorPlacement==='none'||mode==='short'&&!priorPlacement))
  $('mvTitleStyle').value='none';
 titleLogos={};
 for(const style of logoModes){
  const saved=previous?.titleLogos?.[style];
  if(saved&&logoId.test(saved.id)&&saved.title===titleInput().title)titleLogos[style]={id:saved.id,title:saved.title};
 }
 resetLogoPreparation();
 syncCameraControls();
 for(const id of editingChecks)$(id).checked=previous?.checked?.[id]===true;
 filmingPlan=undefined;
 $('mvDirectionChoices').hidden=true;
 $('mvManualReplace').disabled=true;
 if(previous?.filmingPlan?.shots)presentDirections(previous.filmingPlan);
 showIdeas(previous?.filmingIdeas?.context&&Object.hasOwn(previous.filmingIdeas.context,'imageNotes')?
  previous.filmingIdeas:undefined);
 if(audioUrl)URL.revokeObjectURL(audioUrl);
 audioUrl=undefined;
 const listen=$('mvListen');
 if(song){listen.src='/mv-audio/'+song.id;$('mvAudioInfo').textContent=song.name+' ／ '+seconds(song.duration*mvFps)+'秒'+(song.checkEnding?'　末尾まで音が続いています。最後のフレーズを試聴し、途中で切れる場合は秒数を延ばしてください。':'');}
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
  filmingPlan=undefined;
  $('mvDirectionChoices').hidden=true;
  sceneRun=undefined;
  $('mvSceneStatus').textContent='';
  $('mvScenePreview').removeAttribute('src');
  $('mvScenePreview').hidden=true;
  restoreWorkspace(detail);
 }
 short=detail==='short';
 $('shortSettings').hidden=!short;
 $('mvRender').textContent=short?'縦型ショートを書き出す':'OP／MVを書き出す';
 draw();
});
for(const id of ['shortSeconds','shortSongStart','shortResolution','mvLyrics','mvCaptionMode','mvAuthor','mvEnding',...editingChecks]) $(id).oninput=updateSchedule;
$('shortApply').onclick=()=>{
 const input=$('shortSeconds');
 const songSpan=song?Math.max(0,song.duration-($('shortSongStart').valueAsNumber||0)):null;
 const pick=recommendShort(cuts.map(c=>c.to-c.from),songSpan);
 if(cuts.some(c=>c.asset.singing)){
  $('mvError').textContent='音声同期カットの尺は固定です。他のカットを手動で調整してください。';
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
