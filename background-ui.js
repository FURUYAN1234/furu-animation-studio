const $=id=>document.getElementById(id);
let asset, run, spec, locked=false, pending=false;
const lastBackground='studio.background.last';
const common=[['hold','固定'],['truck','横移動'],['dolly','前へドリー'],['orbit','回り込み']];
const city=[['aerial','上空を移動'],['dive','街へ急降下'],['chase','路地を追走'],['jump','屋上を飛び越える'],
 ['vista','都市を見渡す'],['collapse','崩落を追う']];

async function request(path,data,headers={'Content-Type':'application/json'}){
 const response=await fetch('/'+path,{method:'POST',headers,body:headers['Content-Type']==='application/json'?JSON.stringify(data):data});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Studioとの通信を確認してください');
 return result;
}

function update(){
 const isCity=$('backgroundStage').value==='ruinedCity';
 const move=$('backgroundMove').value;
 const options=(isCity?[...city,...common]:common);
 if(options.map(([key])=>key).join()!==[...$('backgroundMove').options].map(item=>item.value).join()){
  $('backgroundMove').replaceChildren(...options.map(([key,label])=>new Option(label,key)));
  if(options.some(([key])=>key===move))$('backgroundMove').value=move;
 }
 $('backgroundCity').hidden=!isCity;
 $('backgroundModelRow').hidden=isCity;
 $('backgroundTravel').max=isCity?120:12;
 if($('backgroundTravel').valueAsNumber>Number($('backgroundTravel').max))$('backgroundTravel').value=$('backgroundTravel').max;
 $('backgroundTravel').disabled=$('backgroundMove').value==='hold';
 $('backgroundSeconds').min=$('backgroundVertical').checked?6:1;
 const blocked=pending||locked||(!isCity&&!asset);
 $('backgroundPreview').disabled=$('backgroundRender').disabled=blocked;
 $('backgroundReuse').disabled=pending||locked;
}

async function action(fn){
 if(pending||locked)return;
 pending=true;
 update();
 try{await fn();}
 catch(error){$('backgroundStatus').textContent=error.message;}
 finally{pending=false;update();}
}

function makeSpec(preview){
 const fields=['backgroundSeconds','backgroundFov','backgroundTravel'];
 if($('backgroundStage').value==='ruinedCity')fields.push('backgroundSeed');
 if(fields.some(id=>!$(id).value||!$(id).validity.valid))throw Error('長さ、カメラ、街の配置番号を入力範囲内で指定してください');
 const sceneId=$('backgroundStage').value;
 const frames=Math.round($('backgroundSeconds').valueAsNumber*24);
 const move=$('backgroundMove').value;
 if(sceneId==='customGlb'&&!asset)throw Error('背景に使うGLBを登録してください');
 return {confirmed:true,preview,vertical:$('backgroundVertical').checked,resolution:Number($('backgroundResolution').value),
  cut:{sceneId,frames, camera:{move,travelM:move==='hold'?0:$('backgroundTravel').valueAsNumber,
    verticalFovDeg:$('backgroundFov').valueAsNumber,keys:[0,frames-1]},
   environment:{lighting:$('backgroundLighting').value,weather:$('backgroundWeather').value},
   ...(sceneId==='customGlb'?{stageAssetId:asset}:{city:{seed:$('backgroundSeed').valueAsNumber,
     collapse:$('backgroundCollapse').checked||move==='collapse',quality:preview?'preview':'production'}}),
  }};
}

function show(ledger){
 run=ledger;
 const cut=ledger.cuts[0];
 const complete=ledger.status==='complete'&&cut.state==='complete';
 const player=$('backgroundPlayer');
 $('backgroundStatus').textContent=cut.error||ledger.error||
   (complete?(ledger.preview?'軽量試写が完了しました。構図と光を確認できます。':'背景の描画が完了しました。'):
    ledger.status==='running'?'Blenderで描画しています…':'描画を完了できませんでした。');
 if(complete){
  const url='/scene-cut/'+ledger.id+'/'+cut.cutId;
  if(player.getAttribute('src')!==url)player.src=url;
  $('backgroundSave').href=url;
 }
 player.hidden=!complete;
 $('backgroundSave').hidden=$('backgroundReuse').hidden=!complete||ledger.preview;
}

function start(preview){
 return action(async()=>{
  const settings=makeSpec(preview);
  if(!preview&&!confirm('設定した構図と環境で3D背景を描画しますか？'))return;
  $('backgroundStatus').textContent='3D背景を準備しています…';
  const next=await request('background-create',settings);
  spec=settings;
  if(!preview){
   try{sessionStorage.setItem(lastBackground,JSON.stringify({id:next.id,spec}));}catch{}
  }
  show(next);
 });
}

$('backgroundStudio').addEventListener('change',update);
$('backgroundModel').onchange=()=>{
 const model=$('backgroundModel').files[0];
 $('backgroundModel').value='';
 if(!model)return;
 void action(async()=>{
  if(model.size>96*1024*1024)throw Error('GLBは96 MiB以内で指定してください');
  const result=await request('scene-upload',model,{'Content-Type':'application/octet-stream','X-Studio-Media':'glb'});
  asset=result.id;
  $('backgroundModelName').textContent=model.name;
  $('backgroundStatus').textContent='GLBを登録しました。光とカメラを調整して試写できます。';
 });
};
$('backgroundPreview').onclick=()=>void start(true);
$('backgroundRender').onclick=()=>void start(false);
$('backgroundSetup').onclick=()=>$('setup').click();
$('backgroundReuse').onclick=()=>void action(async()=>{
 const target=$('productionMode').value;
 const detail={runId:run.id,cutId:run.cuts[0].cutId,frames:spec.cut.frames,
   resolution:run.resolution,vertical:spec.vertical};
 if(target==='mv'||target==='short'){
  const media=await request('background-import',{runId:detail.runId,cutId:detail.cutId,confirmed:true});
  document.dispatchEvent(new CustomEvent('studio-background-video',{detail:media}));
 }else{
  document.dispatchEvent(new CustomEvent('studio-background-shot',{detail}));
 }
});
document.addEventListener('studio-task',({detail:{task,setup}})=>{
 locked=Boolean(task.busy||setup.busy);
 if(run&&task.scene?.id===run.id)show(task.scene);
 update();
});
update();
async function reopen(){
 let saved;
 try{saved=JSON.parse(sessionStorage.getItem(lastBackground));}catch{return;}
 if(!saved?.id||!saved.spec)return;
 try{
  const ledger=await request('scene-status',{runId:saved.id});
  if(!run){spec=saved.spec;show(ledger);}
 }catch{
  // A different editor may have its own local render store.
 }
}
void reopen();
