const el=name=>document.getElementById('three'+name);
const info=s=>el('Info').textContent=s;
let view,plan={frames:96,stage:'nightPlatform',keys:[{frame:0,eye:[-2,1,5],target:[0,2,-7],fov:42},{frame:95,eye:[2,3,0],target:[0,1,-7],fov:42}]};
let proof,loop,draft,drag,source,busy=false,jsonDirty=false;
const value=()=>Number(el('Time').value);
const fields={Stage:'stage',Length:'frames',Vertical:'vertical',Sky:'sky',Water:'water',Fog:'fog',Bloom:'bloom',Stars:'stars'};
const names={rain:'雨',sparks:'火花',fire:'炎',smoke:'煙',magic:'魔法',glow:'発光',shards:'破片',water:'波・屈折',ease:'緩急',genesis:'ドミノ',infinigen:'森林'};
const boxes=Object.entries(names).map(([id,label])=>{
 const input=document.createElement('input'),wrap=document.createElement('label');
 input.type='checkbox';input.value=id;wrap.append(input,label);el('Effects').append(wrap);return input;
});
function showSelection(fx){
 el('VariantRow').hidden=!fx.effects.some(x=>['genesis','infinigen'].includes(x));
 for(const b of boxes)b.checked=fx.effects.includes(b.value);
 el('Selection').textContent=fx.effects.length?'使用する演出　'+fx.effects.map(x=>names[x]).join('・'):'演出なし';
}
function fxInput(){
 return {variant:el('Variant').valueAsNumber,mode:el('FxMode').value,brief:el('Brief').value,effects:boxes.filter(b=>b.checked).map(b=>b.value)};
}
function fxDirty(){resetProof();stop();source=null;info('「立体表示」で演出を確認してください。')}
el('Variant').oninput=fxDirty;
el('FxMode').onchange=()=>{fxDirty();const f=fxInput();if(f.mode==='off')showSelection({effects:[]});if(f.mode==='auto')el('Suggest').click()};
el('Brief').oninput=()=>{fxDirty();if(el('FxMode').value!=='manual')el('FxMode').value='auto';el('Selection').textContent='説明を編集しました。「説明から選ぶ」で候補を確認できます。'};
for(const box of boxes)box.onchange=()=>{el('FxMode').value='manual';fxDirty();showSelection(fxInput())};
el('Suggest').onclick=()=>action(async()=>{
 fxDirty();el('FxMode').value='auto';
 showSelection(await request('fx-plan',fxInput()));
});
async function statusFx(){
 const s=await request('fx-status',{});el('FxTools').replaceChildren();
 if(!s.ready)el('Fx').querySelector('.fx-install').open=true;
 el('FxState').textContent=s.ready?'基本演出を導入済み':'基本演出は未導入';
 for(const [id,name] of Object.entries({pack:'基本演出',genesis:'Genesis（ドミノ）',infinigen:'Infinigen（森林）'})){
  const installed=id==='pack'?s.ready:s.external[id];
  const row=document.createElement('div'),btn=document.createElement('button'),caption=document.createElement('span');
  caption.textContent=name+(installed?'　導入済み':'　未導入');btn.type='button';btn.textContent=installed?'確認・修復':'追加';
  btn.setAttribute('aria-label',name+'を'+btn.textContent);
  btn.onclick=()=>action(async()=>{
   if(id!=='pack'&&!confirm(name+' の専用環境を確認・取得します。初回は数GBの通信が発生します。続けますか？'))return;
   const out=el('SetupInfo');out.textContent=name+' を確認中…';
   try{await request('fx-install',{id,confirmed:true});await statusFx();out.textContent=name+' を確認しました。'}
   catch(e){out.textContent=e.message}
  });
  row.append(caption,btn);el('FxTools').append(row);
 }
}
el('Fx').ontoggle=()=>{if(el('Fx').open)statusFx().catch(e=>el('SetupInfo').textContent=e.message)};
function sync(){
 const fx=plan.fx??{mode:'off',brief:'',effects:[]};
 el('Variant').value=fx.variant??0;el('FxMode').value=fx.mode;el('Brief').value=fx.brief;showSelection(fx);
 jsonDirty=false;
 for(const [id,key] of Object.entries(fields)){
  const input=el(id);
  if(input.type==='checkbox')input.checked=!!plan[key];
  else if(plan[key]!==undefined)input.value=plan[key];
 }
 el('Time').max=plan.frames-1;
 el('Json').value=JSON.stringify(plan,null,2);
}
function resetProof(){
 proof=null;el('Export').disabled=true;el('Gallery').replaceChildren();
}
function stop(){cancelAnimationFrame(loop);loop=null;el('Play').textContent='再生'}
function draw(frame){
 if(!view)return;
 el('Time').value=frame;el('Frame').textContent=frame+' / '+(plan.frames-1);
 view.draw(frame);draft=null;
}
async function request(route,data,kind){
 const r=await fetch('/'+route,{method:'POST',headers:kind?{'X-Studio-Media':kind}:{'Content-Type':'application/json'},body:kind?data:JSON.stringify(data)});
 const result=await r.json();if(!r.ok)throw Error(result.error||'通信エラー');return result;
}
async function action(fn){
 if(busy)return;busy=true;stop();
 const locked=[...el('Lab').querySelectorAll('button,input,select,textarea')].filter(x=>!x.disabled);
 locked.forEach(x=>x.disabled=true);
 try{await fn()}catch(e){info(e.message)}
 finally{
  locked.forEach(x=>x.disabled=false);busy=false;
  el('Play').disabled=!view;el('Record').disabled=!view||!!source;
  el('Export').disabled=!proof||!!source;
 }
}
function bind(canvas,poseAt){
 function start(){
  stop();resetProof();
  draft??=structuredClone(poseAt(plan.keys,value()));
  draft.frame=value();draft.cut=plan.keys.find(k=>k.frame===value())?.cut??false;
 }
 function show(){
  const keys=plan.keys;
  plan.keys=[draft];try{view.draw(value())}finally{plan.keys=keys}
  info('一時的な構図です。「現在の構図を記録」で軌道に反映します。');
 }
 canvas.onpointerdown=e=>{
  if(busy||source||jsonDirty)return;start();canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];
 };
 canvas.onpointermove=e=>{
  if(!drag||busy||!draft)return;
  const [x,y,z]=draft.eye.map((q,i)=>q-draft.target[i]),r=Math.hypot(x,y,z);
  const a=Math.atan2(x,z)-(e.clientX-drag[0])*.007;
  const b=Math.max(-1.47,Math.min(1.47,Math.asin(y/r)+(e.clientY-drag[1])*.007));
  draft.eye=[Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)].map((q,i)=>draft.target[i]+q*r);
  drag=[e.clientX,e.clientY];show();
 };
 canvas.onlostpointercapture=()=>drag=null;
 canvas.onwheel=e=>{
  if(busy||source||jsonDirty)return;
  e.preventDefault();start();draft.fov=Math.max(8,Math.min(110,draft.fov+Math.sign(e.deltaY)*2));show();
 };
}
async function load(input){
 info('3D素材を読み込み中…');
 const r=await request('three-plan',input);
 const {createView,poseAt}=await import(r.aux?'/fx-view.mjs':'/three-view.mjs');
 const canvas=document.createElement('canvas');
 const next=await createView(canvas,r.plan,r.url,960,r.aux);
 try{next.draw(0)}catch(e){next.dispose();throw e}
 view?.dispose();view=next;plan=r.plan;source=input.id?input:null;draft=drag=null;
 el('Use').hidden=true;el('Kit').hidden=true;el('Movie').hidden=true;el('Edit').hidden=true;
 el('Screen').replaceChildren(canvas);el('Screen').style.aspectRatio=plan.vertical?'9 / 16':'16 / 9';
 bind(canvas,poseAt);sync();draw(0);resetProof();
 info(source?'背景とカメラのみ。人物と遮蔽は本番合成で確認してください。':'ドラッグで回り込み、ホイールで画角を調整できます。');
}
function controls(){
 if(jsonDirty)throw Error('編集中のJSONを先に「設計を読み込む」で反映してください');
 const next=structuredClone(plan);
 if(el('FxMode').value==='off')delete next.fx;else next.fx=fxInput();
 for(const [id,key] of Object.entries(fields)){
  const input=el(id);
  next[key]=input.type==='checkbox'?input.checked:input.type==='number'?input.valueAsNumber:input.value;
 }
 if(next.frames!==plan.frames)next.keys.forEach(k=>k.frame=Math.round(k.frame*(next.frames-1)/(plan.frames-1)));
 return next;
}
el('Load').onclick=()=>action(()=>load({plan:controls()}));
el('Read').onclick=()=>action(()=>load({plan:JSON.parse(el('Json').value)}));
el('Save').onclick=()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([el('Json').value],{type:'application/json'}));
 a.download='studio-camera.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
el('Record').onclick=()=>{
 if(jsonDirty)return info('編集中のJSONを先に反映してください');
 if(!draft)return info('先に映像をドラッグするかホイールで調整してください。');
 plan.keys=plan.keys.filter(k=>k.frame!==value()).concat(draft).sort((a,b)=>a.frame-b.frame);
 draft=null;sync();resetProof();draw(value());info('構図を記録しました。');
};
el('Time').oninput=()=>{stop();draw(value())};
el('Play').onclick=()=>{
 if(loop)return stop();
 const start=performance.now(),offset=value()===plan.frames-1?0:value();
 function tick(now){
  const f=Math.min(plan.frames-1,offset+Math.floor(Math.max(0,now-start)*.024));
  if(f!==value())draw(f);
  if(f>=plan.frames-1)stop();else loop=requestAnimationFrame(tick);
 }
 el('Play').textContent='一時停止';loop=requestAnimationFrame(tick);
};
for(const id of [...Object.keys(fields),'Json'])el(id).oninput=()=>{
 if(id==='Json')jsonDirty=true;
 resetProof();source=null;stop();info(id==='Json'?'「設計を読み込む」で変更を反映してください。':'「立体表示」で変更を反映してください。');
};
for(const [id,kind] of [['File','glb'],['Audio','audio']])el(id).onchange=()=>action(async()=>{
 const file=el(id).files[0];if(!file)return;
 const result=await request(kind==='glb'?'scene-upload':'mv-upload',file,kind);
 const next=controls();
 if(kind==='glb'){next.stage='glb';next.assetId=result.id}else next.audioId=result.id;
 await load({plan:next});
});
el('Proof').onclick=()=>action(async()=>{
 if(draft)throw Error('構図を記録してから試写してください');
 resetProof();if(!source)await load({plan:controls()});
 info('実際のフレームを描画中…');
 const r=await request('three-preview',source??{plan});
 el('Gallery').replaceChildren(...r.images.map(({data,frame})=>{
  const img=new Image();img.src='data:image/jpeg;base64,'+data;img.alt=frame+'フレーム目';return img;
 }));
 if(!source)proof=r.hash;
 info(source?'背景のみの試写です。合成は元のカットから描画してください。':'構図と遮りを確認してから書き出してください。');
});
el('Export').onclick=()=>action(async()=>{
 const {id}=await request('three-render',{plan,hash:proof,confirmed:true,
  kit:document.getElementById('kitAuto').checked,kitBrief:document.getElementById('kitBrief').value.trim()});
 for(;;){
  await new Promise(ok=>setTimeout(ok,1000));
  const {task}=await request('status',{});
  if(task.id!==id)throw Error('ジョブが切り替わりました。書き出し履歴を確認してください');
  info(task.stage);if(task.busy)continue;
  if(task.error)throw Error(task.error);
  el('Edit').hidden=false;el('Edit').href='#three='+id;
  kitButton(id);
  if(task.kit)info(task.stage+'　'+(task.kit.failed?'資料の保存を再試行してください':'ダウンロード ／ '+task.kit.name));
  const a=el('Movie');a.href=task.url;a.hidden=false;
  const video=document.createElement('video');video.controls=true;video.src=task.url;video.playsInline=true;
  view?.dispose();view=null;el('Screen').replaceChildren(video);break;
 }
});
document.addEventListener('studio-three',e=>{
 el('Lab').open=true;el('Lab').scrollIntoView({block:'start'});action(()=>load(e.detail));
});
function kitButton(id){
 const use=el('Use');use.hidden=false;
 use.onclick=()=>action(async()=>{
  const detail=await request('three-import',{runId:id,confirmed:true});
  document.dispatchEvent(new CustomEvent('studio-background-video',{detail}));
  use.hidden=true;info('タイムラインの映像素材に追加しました。');
 });
 const b=el('Kit');b.hidden=false;
 b.onclick=()=>action(async()=>{
  const r=await request('prompt-kit',{id,confirmed:true,kitBrief:document.getElementById('kitBrief').value.trim()});
  info('ダウンロード ／ '+r.name+'　動画・TXT '+r.texts+'本・画像 '+r.images+'枚');
 });
}
function reopen(){
 const id=location.hash.match(/^#three=([a-f0-9-]{36})$/)?.[1];
 if(!id)return;
 el('Lab').open=true;el('Lab').scrollIntoView({block:'start'});
 action(async()=>{await load({plan:await request('three-reopen',{id})});kitButton(id)});
}
el('Edit').onclick=e=>{
 if(location.hash===el('Edit').hash){e.preventDefault();reopen()}
};
window.addEventListener('hashchange',reopen);
el('Lab').ontoggle=()=>{if(!el('Lab').open)stop()};
sync();
reopen();
