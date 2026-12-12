const $=id=>document.getElementById(id),q=s=>document.querySelector(s);
const page=q('canvas'),ctx=page.getContext('2d'),img=new Image(),dialog=q('dialog');
const fields=['art','yaw','location','saturation','actor','voice','seconds','line','style','subject','action'];
let cuts=[],idx=0,origin,state,timer,toast,refresh=false,planning=false,seen='',revision=0;
const fmt=b=>b>=1e9?(b/1e9).toFixed(2)+' GB':(b/1e6).toFixed(1)+' MB';
const clock=s=>Math.floor(s/60)+'分 '+Math.floor(s%60)+'秒';
async function api(k,v={}){
 const r=await fetch('/'+k,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)});
 const a=await r.json();if(!r.ok)throw Error(a.error||'接続を確認してください');return a
}
function say(t){if(dialog.open){$('error').textContent=t;return}
 $('toast').textContent=t;$('toast').hidden=false;clearTimeout(toast);toast=setTimeout(()=>$('toast').hidden=true,7000)}
window.onunhandledrejection=e=>say(e.reason.message);
function draft(){return {image:img.src,width:page.width,height:page.height,shots:cuts,note:$('note').value+' '+($('pace').value==='fast'?'短くテンポよく。無言の独立カットは控え、同じ話者の連続台詞はまとめ、4〜6カットを目安にする。台詞を保つための超過可。':'表情の変化と相手の反応を独立したカットとして丁寧に描く。'),music:$('bgm').checked?$('music').value:'',subtitles:$('subs').checked,title:$('title').value,blender:$('three').checked}}
function artInfo(){
 const a=$('art').value;$('reason').textContent=[cuts[idx]?.reason,'画像API 最大 '+(a==='raw'?0:['nano','gpt'].includes(a)?1:2)+' 回'].filter(Boolean).join('　');
 $('paint').disabled=a==='raw';$('yaw').disabled=a!=='panorama';$('saturation').disabled=a==='raw'
}
$('paint').onclick=async()=>{
 if(!connected())return settings();
 const s=cuts[idx],p=draft();p.shots=[s];const rev=revision;
 if(s.art==='stage'&&!confirm('前景に人物が含まれていないか確認してください。原画と前景の分離を開始しますか？'))return;
 $('paint').disabled=true;$('paint').textContent='原画を生成中…';
 try{const a=await api('art',p);if(rev===revision&&a.image){$('still').src=a.image;$('still').hidden=false}}
 finally{$('paint').textContent='原画を生成・確認';artInfo()}
};
function changed(){
 $('cost').textContent=cuts.length?cuts.length+' カット　約 '+cuts.reduce((n,x)=>n+x.seconds,0)+' 秒　／　台詞 '+cuts.filter(s=>s.line.trim()).length+' 件　／　画像API 最大 '+cuts.reduce((n,x)=>n+(!x.art||x.art==='raw'?0:['nano','gpt'].includes(x.art)?1:2),0)+' 回':'';
 revision++;clearTimeout(timer);if(img.naturalWidth)timer=setTimeout(()=>api('draft',draft()),550)}
function paint(box=cuts[idx]?.box){
 if(!img.naturalWidth)return;
 ctx.drawImage(img,0,0);
 if(!box)return;
 const [x,y,r,b]=box;ctx.fillStyle='#11192780';ctx.fillRect(0,0,page.width,page.height);
 ctx.drawImage(img,x,y,r-x,b-y,x,y,r-x,b-y);ctx.lineWidth=Math.max(3,page.width/120);ctx.strokeStyle='#bafa42';ctx.strokeRect(x,y,r-x,b-y);
}
function edit(){
 idx=Math.min(Math.max(idx,0),Math.max(0,cuts.length-1));
 const s=cuts[idx];$('edit').hidden=!!(!s);$('empty').hidden=!!s;$('strip').replaceChildren();
 cuts.forEach((a,i)=>{
  const b=document.createElement('button'),c=document.createElement('canvas');c.width=91;c.height=62;
  const [x,y,r,d]=a.box,scale=Math.min(91/(r-x),62/(d-y)),w=(r-x)*scale,h=(d-y)*scale;
  c.getContext('2d').drawImage(img,x,y,r-x,d-y,(91-w)/2,(62-h)/2,w,h);
  b.append(c,document.createTextNode(String(i+1).padStart(2,'0')));b.onclick=()=>{idx=i;edit()};b.title=a.actor;b.className=i===idx?'active':'';$('strip').append(b)
 });
 if(s){$('num').textContent='CUT '+String(idx+1).padStart(2,'0')+' / '+cuts.length;for(const k of fields)$(k).value=s[k]??({art:'raw',yaw:0,saturation:1.06}[k]??'');
 $('still').hidden=true;artInfo();
 const a=$('strip').children[idx];$('strip').scrollLeft=Math.max(0,a.offsetLeft-$('strip').offsetLeft-60)}
 paint();changed()
}
function append(box){
 if(!img.naturalWidth)return say('先に原稿をドロップしてください');
 if(cuts.length>=24)return say('24カットまでです');
 const s=cuts[idx];cuts.push({...s,label:'カット',actor:s?.actor||'主人公',voice:s?.voice||'Aoede',line:'',style:s?.style||'自然な日本語の会話',seconds:5,subject:s?.subject||'the main character in the picture, matching hair, face and costume',action:'The character turns to the side, speaks softly, then smiles. Hair follows through.',box:box||s?.box||[0,0,page.width,page.height],seed:Math.floor(Math.random()*1e9)});idx=cuts.length-1;edit()
}
function position(e){const r=page.getBoundingClientRect();return [Math.round(Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))*page.width),Math.round(Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))*page.height)]}
function rect(e){const [x,y]=origin,[r,b]=position(e);return [Math.min(x,r),Math.min(y,b),Math.max(x,r),Math.max(y,b)]}
page.onpointerdown=e=>{page.setPointerCapture(e.pointerId);origin=position(e)};
page.onpointermove=e=>{if(origin)paint(rect(e))};page.onpointercancel=()=>{origin=null;paint()};
page.onpointerup=e=>{if(!origin)return;const a=rect(e);origin=null;if(a[2]-a[0]<40||a[3]-a[1]<40){paint();return say('一辺40px以上で囲んでください')}
 if(!cuts.length)append(a);else{cuts[idx].box=a;edit()}};
async function load(p){
 if(cuts.length&&!confirm('現在のカット編集を置き換えますか？'))return;
 const tmp=new Image();tmp.src=p.image;await tmp.decode();if(tmp.naturalWidth*tmp.naturalHeight>36000000)throw Error('原稿を縮小してください');
 img.src=p.image;await img.decode();page.width=img.naturalWidth;page.height=img.naturalHeight;
 $('blank').hidden=true;page.hidden=false;$('tip').textContent='ドラッグで選択中のカット範囲を変更。＋ カットで次の範囲を追加できます。';
 idx=0;cuts=p.shots||[];$('title').value=p.title||'';if(p.music)$('music').value=p.music;edit();return true
}
$('export').onclick=()=>{
 if(!img.naturalWidth)return say('先に原稿を読み込んでください');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({...draft(),note:$('note').value,pace:$('pace').value,format:'furu-studio-1'})],{type:'application/json'}));a.download='storyboard.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
};
async function read(f){
 if(f?.name.toLowerCase().endsWith('.json')&&f.size<=32*1024*1024){
  let p;try{p=JSON.parse(await f.text())}catch{return say('編集データを読み取れません')}
  if(p.format!=='furu-studio-1'||!/^data:image\/(png|jpeg|webp);base64,/.test(p.image)||!Array.isArray(p.shots)||p.shots.length>24||p.shots.some(s=>!s||!Array.isArray(s.box)||s.box.length!==4||!s.box.every(Number.isInteger)||!Number.isFinite(s.seconds)||typeof s.line!=='string'||!state.voices.includes(s.voice)))return say('このアプリで保存した編集JSONを指定してください');
  if(await load(p)){ $('note').value=p.note||'';$('pace').value=p.pace==='full'?'full':'fast';$('subs').checked=p.subtitles!==false;$('bgm').checked=!!p.music;$('three').checked=!!p.blender;$('title').hidden=!p.blender;changed() }
  return
 }
 if(!f||!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>22e6)return say('22MB以下のPNG・JPG・WebPを1枚指定してください');
 const r=new FileReader();r.onload=()=>load({image:r.result});r.readAsDataURL(f)
}
document.ondragover=e=>e.preventDefault();document.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length===1)read(e.dataTransfer.files[0]);else say('まず1ページを選んでください')};
document.onpaste=e=>{if(e.clipboardData.files.length&&!dialog.open){e.preventDefault();read(e.clipboardData.files[0])}};
$('sample').onclick=async()=>load(await api('sample'));
$('add').onclick=()=>append();$('remove').onclick=()=>{cuts.splice(idx,1);edit()};
for(const [id,k]of [['prev',-1],['next',1]])$(id).onclick=()=>{if(cuts[idx+k]){[cuts[idx],cuts[idx+k]]=[cuts[idx+k],cuts[idx]];idx+=k;edit()}};
for(const k of fields)$(k).oninput=()=>{cuts[idx][k]=['seconds','yaw','saturation'].includes(k)?Number($(k).value):$(k).value;$('still').hidden=true;artInfo();changed()};
for(const k of ['note','music','title','subs','bgm','three'])$(k).oninput=()=>{$('title').hidden=!$('three').checked;changed()};
$('change').onclick=()=>{cuts[idx].seed=Math.floor(Math.random()*1e9);changed();say('次回はこのカットを新しく生成します')};
function connected(){return state.keys.openai&&state.keys.gemini}
async function request(single,auto=false){
 if(!img.naturalWidth)return say('原稿を1ページ読み込んでください');
 if(!connected())return settings();
 if(!auto&&$('three').checked&&!$('title').value.trim())return say('立体タイトルを入力してください');
 const p=draft();if(single)p.shots=[cuts[idx]];
 if(!auto&&p.shots.some(s=>s.art&&s.art!=='raw')&&!confirm('指定した原画と台詞を生成します。対象カットの原稿・指示を使用する画像APIに送信します。続けますか？'))return;
 if(!auto&&!p.shots.length)return say('先にカットを作成してください');
 if(auto){
  if(cuts.length&&!confirm('おまかせでカットを再構成しますか？'))return;
  planning=true;$('auto').textContent='Astra が原稿を読んでいます…';const rev=revision;
  try{const a=await api('plan',{image:p.image,note:p.note,width:p.width,height:p.height});
   if(rev!==revision&&!confirm('編集中の内容を解析結果に置き換えますか？'))return;
   idx=0;cuts=a.shots;$('title').value=a.title;$('music').value=a.music;edit()
  }finally{planning=false;$('auto').textContent='✦　おまかせで絵コンテを作る'}
 }else{await api('render',p);await poll();$('result').scrollIntoView({behavior:'smooth'})}
}
$('make').onclick=()=>request(false);$('try').onclick=()=>request(true);$('auto').onclick=()=>request(false,true);
$('connect').onclick=async()=>{const p={openai:$('oa').value,gemini:$('gm').value};$('oa').value=$('gm').value='';await api('keys',p);await poll();say(connected()?'両APIを登録しました':'未登録のキーを入力してください')};
$('reset').onclick=async()=>{await api('clear');await poll();say('キーを消去しました')};
$('setup').onclick=settings;$('close').onclick=()=>dialog.close();$('pause').onclick=async()=>{await api('pause');say('通信の区切りで停止します')};
async function settings(){
 if(!dialog.open)dialog.showModal();$('error').textContent='';$('local').textContent='PCの構成を確認しています…';$('list').replaceChildren();
 const a=await api('inspect');$('local').textContent=(a.online?(a.missing.length?'不足ノード '+a.missing.join(', '):'ComfyUI 接続済み'):'ComfyUI 未接続')+'　'+a.folder+'　空き '+fmt(a.free)+(a.tools.length?'　不足 '+a.tools.join(', '):'');
 for(const group of new Set(a.items.map(x=>x.group))){
 const items=a.items.filter(x=>x.group===group),need=items.filter(x=>x.status==='未導入').reduce((n,x)=>n+x.size-x.partial,0);
 const d=document.createElement('div');d.className='model';const b=document.createElement('button');b.textContent=group+'　'+(need?'取得・導入 '+fmt(need):'ファイルを検証');b.disabled=state.setup.busy||state.task.busy;
 b.onclick=async()=>{if(need&&!confirm(group+' を取得・検証して配置します。残り '+fmt(need)+'。続けますか？'))return;await api('install',{group,confirm:true});refresh=true;await poll()};
 d.append(b);for(const m of items){const t=document.createElement('p');t.textContent=m.status+'　'+m.repo+' / '+m.path.split('/').pop()+'　'+fmt(m.size);d.append(t)}$('list').append(d)
 }}
async function poll(){
 state=await api('status');const {task:t,setup:s,keys:k}=state;
 $('proposal').hidden=!state.review;
 if(state.review){const a=state.review.proposal;$('summary').textContent=a.shots.map((v,i)=>(i+1)+' '+v.actor+'「'+v.line+'」 '+v.action).join(' ／ ')}
 if(!$('voice').options.length)state.voices.forEach(x=>$('voice').add(new Option(x,x)));
 $('artpanel').hidden=!state.imageModels;$('sample').hidden=!state.sample;
 $('keys').textContent=['openai','gemini'].map((n,i)=>(i?'Gemini':'OpenAI')+(k[n]?' ● 接続済み':' ○ 未接続')).join('　');
 $('mode').textContent=$('keys').textContent+'　'+(state.linked?'ローカルAPI検証画面で登録・解除できます。':'両方のキーが必要です。キーは起動中のメモリだけに保持します。');
 $('form').hidden=state.linked;
 for(const i of ['try','make','auto'])$(i).disabled=!!(planning||t.busy||s.busy);
 if(t.id){$('result').hidden=false;$('step').textContent=t.error||t.stage+(t.busy?'　'+clock((Date.now()-t.start)/1000):'');$('busy').hidden=!t.busy;
 $('where').textContent=[t.audit,t.busy&&t.job&&t.phase,t.file||t.job].filter(Boolean).join('　');const v=q('video');v.hidden=$('save').hidden=!t.url;if(t.url&&seen!==t.url){v.src=$('save').href=seen=t.url}}
 if(s.stage){$('meter').hidden=false;$('stage').textContent=s.error||s.group+'　'+s.stage+(s.busy?'　'+clock((Date.now()-s.start)/1000):'');
 $('pause').hidden=!s.busy;$('bar').max=s.size||1;$('bar').value=s.bytes||0;
 $('stats').textContent=s.size?[s.index+'/'+s.count,Math.floor(100*s.bytes/s.size)+'%',fmt(s.bytes)+' / '+fmt(s.size),s.speed?fmt(s.speed)+'/秒　このファイル 残り約'+clock(s.eta):'',s.busy&&Date.now()-s.updated>10000?'応答待ち':'',s.name].join('　'):'';
 const prev=document.getElementById('overall');if(prev)prev.remove();
 if(s.count>1&&s.total){const info=document.createElement('p');info.id='overall';const cumulative=Math.min(s.total,s.done+(s.bytes||0));info.textContent='全体 '+s.index+' / '+s.count+' ファイル　処理済み '+fmt(s.done)+' / '+fmt(s.total)+'　'+(s.stage==='ダウンロード中'&&s.speed?'取得中のファイルを含めた進捗 '+Math.floor(100*cumulative/s.total)+'%':'');$('bar').before(info)}
 for(const el of document.querySelectorAll('.model button'))el.disabled=!!(s.busy||t.busy);
 if(s.busy)refresh=true;else if(refresh){refresh=false;if(dialog.open)await settings()}}
}
$('accept').onclick=async()=>{const p=state.review.proposal;cuts=p.shots;idx=0;$('music').value=p.music;$('bgm').checked=!!p.music;$('subs').checked=p.subtitles!==false;$('three').checked=!!p.blender;$('title').hidden=!p.blender;$('title').value=p.title||'';edit();await api('reviewed')};
$('decline').onclick=()=>api('reviewed');
await poll();setInterval(()=>poll().catch(()=>say('ローカルサーバーへの再接続を待っています')),1500)
