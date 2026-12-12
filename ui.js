const $=id=>document.getElementById(id),q=s=>document.querySelector(s);
const page=q('canvas'),ctx=page.getContext('2d'),img=new Image(),dialog=q('dialog');
const fields=['motionAction','screenText','timing','lead','tail','speechMode','cue','art','yaw','location','saturation','actor','voice','seconds','line','style','subject','action'];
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
function draft(){return {image:img.src,width:page.width,height:page.height,shots:cuts,note:$('note').value+' '+($('pace').value==='fast'?'短くテンポよく。無言の独立カットは控え、同じ話者の連続台詞はまとめ、4〜6カットを目安にする。台詞を保つための超過可。':'表情の変化と相手の反応を独立したカットとして丁寧に描く。'),music:$('bgm').checked?$('music').value:'',stabilize:$('stable').checked,quality:$('quality').value,subtitles:$('subs').checked,title:$('title').value,...credits(),blender:$('three').checked&&$('showTitle').checked}}
const colors={female:['Aoede','Kore','Zephyr','Leda','Callirrhoe'],male:['Puck','Charon','Fenrir','Orus','Achird']};
const timbre={Aoede:'軽やか',Kore:'凛とした',Zephyr:'明るい',Leda:'若々しい',Callirrhoe:'柔らかい',Puck:'快活',Charon:'落ち着き',Fenrir:'力強い',Orus:'芯がある',Achird:'親しみやすい'};
const voiceGroup=v=>colors.female.includes(v)?'female':colors.male.includes(v)?'male':'unknown';
const castPrompt=' 各場面にtiming=auto、lead（発話前）とtail（発話後）を秒数で指定。動画の長さは実音声と前後の間から決定する。通常の返答ではleadを0.08〜0.25、tailを0.12〜0.28、重要な受けやオチではどちらか片方だけ0.35〜0.7程度。前の余韻と次の出だしを足した時間でリズムを考える。明示の間は尊重。無言のカットはsecondsに実際の演技尺。人物はページ内で一貫した話者名。subjectの一人目は必ず発話者、位置と容貌も明示。発話者の目と口を大きく明瞭に見せ、発話前後は閉口。聞き手は喋らない。actionは画面内の具体的な演技を一つに絞る。 配役は、設定・台詞・外見・役柄から人物ごとに決める。各shotにvoiceGroupをfemale（女性声）/male（男性声）/unknown（不明）のいずれか、voiceProfileに年齢感・声の高さ・響き・速さを短い日本語で指定。女性声はAoede,Kore,Zephyr,Leda,Callirrhoe、男性声はPuck,Charon,Fenrir,Orus,Achird限定。役が冷静でも低音を強制しない。styleは場面ごとの感情。異なる人物は極力違う声。複数の人物が映るときは画面位置と髪型、服装を各人別に半角 | で区切ってsubjectに記載。';
const peers=s=>cuts.filter(c=>s.actor.trim()?c.actor.trim()===s.actor.trim():c===s);
let portraits=new Map();
function options(s){
 const group=s.voiceGroup??voiceGroup(s.voice);
 $('range').value=group;
 $('voice').replaceChildren(...(colors[group]||[]).map(x=>new Option(x+' ・ '+timbre[x],x)));
 if(!colors[group])$('voice').add(new Option('区分を選択',s.voice));
 $('voice').value=s.voice;$('voice').disabled=!colors[group];
 $('profile').value=s.voiceProfile||'';$('listen').disabled=!s.line.trim()||!colors[group]||!state.voicePreview;
 $('voiceHint').textContent=!colors[group]?'話者に合わせて女性声か男性声を選んでください。':state.voicePreview?'試聴はGemini TTSを利用します。同じ設定の音声は再利用します。':'試聴には新版のサーバーを起動してください。';
 $('previewVoice').hidden=true;$('previewVoice').pause()
}
function syncVoice(s,patch){
 for(const c of peers(s))Object.assign(c,patch);
 options(s);changed()
}
$('range').onchange=()=>{const g=$('range').value;syncVoice(cuts[idx],{voiceGroup:g,voice:colors[g]?.[0]||cuts[idx].voice,voiceProfile:''})};
$('profile').oninput=()=>{for(const c of peers(cuts[idx]))c.voiceProfile=$('profile').value;changed()};
$('listen').onclick=async()=>{
 const s=cuts[idx];$('listen').disabled=true;
 try{const a=await api('voice',{...draft(),shots:[s]});if(cuts[idx]!==s)return;
 const v=$('previewVoice');v.src=a.audio;v.hidden=false;await v.play().catch(()=>{})}
 finally{$('listen').disabled=false}
};
function refs(s){
 const group=s.subject.includes('|');
 const items=group?[s]:[s,...peers(s).filter(c=>c!==s&&!c.subject.includes('|'))];
 return items.filter((c,i)=>!c.exclude&&items.findIndex(k=>!k.exclude&&k.box.join()===c.box.join())===i).slice(0,4)
}
function sheet(s){
 const external=!s.subject.includes('|')&&portraits.get(s.actor.trim());
 if(external)return external;
 const items=refs(s);if(!items.length)return null;
 const c=document.createElement('canvas'),ctx=c.getContext('2d');
 c.width=items.length===1?480:920;c.height=items.length>2?800:520;ctx.fillStyle='#fffcf3';ctx.fillRect(0,0,c.width,c.height);
 const w=items.length===1?480:460,h=items.length>2?400:520;
 items.forEach(({box:[x,y,r,b]},i)=>{const k=Math.min((w-10)/(r-x),(h-10)/(b-y)),a=(r-x)*k,d=(b-y)*k;ctx.drawImage(img,x,y,r-x,b-y,i%2*w+(w-a)/2,Math.floor(i/2)*h+(h-d)/2,a,d)});
 return c
}
function showSheet(s){
 const c=sheet(s),custom=portraits.has(s.actor.trim())&&!s.subject.includes('|');
 $('reference').replaceChildren();$('exclude').checked=!!s.exclude;$('clearPortrait').hidden=!custom;
 if(c){const preview=document.createElement('canvas');preview.width=c.width;preview.height=c.height;preview.getContext('2d').drawImage(c,0,0);$('reference').append(preview)}
 $('refInfo').textContent=s.subject.includes('|')?'集合カットは構図を優先します。':custom?'指定の設定画を同じ話者で共有します。':s.actor+' ・ 原稿から '+refs(s).length+' 点。別の設定画はここへドロップ。'
}
$('exclude').onchange=()=>{cuts[idx].exclude=$('exclude').checked;showSheet(cuts[idx]);changed()};
$('clearPortrait').onclick=()=>{portraits.delete(cuts[idx].actor.trim());showSheet(cuts[idx]);changed()};
$('refDrop').ondrop=async e=>{
 e.preventDefault();e.stopPropagation();const f=e.dataTransfer.files[0],s=cuts[idx];if(!s||!f)return;
 if(s.subject.includes('|')||!s.actor.trim())return say('一人の話者を選んでください');
 if(!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>12000000)return say('設定画は12MB以内の画像を指定してください');
 const bmp=await createImageBitmap(f),k=Math.min(1,1280/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
 c.width=Math.round(k*bmp.width);c.height=Math.round(k*bmp.height);
 if(Math.min(c.width,c.height)<40){bmp.close();return say('設定画が小さすぎます')}
 c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);bmp.close();
 portraits.set(s.actor.trim(),c);showSheet(cuts[idx]);changed()
};
function withRefs(p){
 const selected=cuts.filter(s=>s.art&&s.art!=='raw'&&!s.subject.includes('|'));
 if(!selected.length||!p.shots.some(s=>selected.includes(s)))return p;
 const packed=document.createElement('canvas'),map=new Map();let y=0;
 for(const s of selected){
   const name=s.actor.trim()||s;if(map.has(name))continue;
   const c=sheet(s);if(!c)throw Error('人物資料を1点以上選んでください');
   map.set(name,{c,y});y+=c.height+8
 }
 const w=Math.max(...[...map.values()].map(o=>o.c.width));
 packed.width=page.width+w+8;packed.height=Math.max(page.height,y);
 if(packed.width*packed.height>36000000||packed.height>16000)throw Error('資料が大きすぎます。カットを分けてください');
 const ctx=packed.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,packed.width,packed.height);ctx.drawImage(img,0,0);
 for(const {c,y} of map.values())ctx.drawImage(c,page.width+8,y);
 const image=packed.toDataURL('image/png');if(image.length>31000000)throw Error('原稿と設定画の合計サイズを小さくしてください');
 return {...p,image,width:packed.width,height:packed.height,shots:p.shots.map(s=>{
  if(!selected.includes(s))return s;
  const {c,y}=map.get(s.actor.trim()||s);
  return {...s,box:[page.width+8,y,packed.width-w+c.width,y+c.height],subject:s.subject+'. The reference views show ONE and the same person. Draw this person once only. Preserve the distinctive eye shape, hair part and fine ink lines. Use a stable animation palette, crisp tapered outlines, solid two-tone cel shading and no printed texture.'}
 })}
}


function artInfo(){
 const voice=!!$('line').value.trim(),auto=voice&&$('timing').value==='auto';
 $('seconds').disabled=auto;$('timing').disabled=!voice;
 $('cueLabel').hidden=!voice||auto;$('lead').parentElement.hidden=!auto;
 $('tail').parentElement.hidden=!voice;$('speechMode').disabled=!voice||$('art').value==='raw';
 const allowed=voice&&$('art').value!=='raw'&&$('speechMode').value==='drive';
 $('detail').disabled=!allowed;
 $('detail').checked=allowed&&!!cuts[idx]?.detail;
 if(!allowed&&cuts[idx])delete cuts[idx].detail;
 $('timingHint').textContent=!voice?'無言の芝居は秒数で指定します。':$('art').value==='raw'?'漫画の直接参照では声を後から重ねます。口を合わせるにはアニメ原画を選択してください。':auto?'実際の音声に前後の間を足します。':'台詞が入りきらないときはカットを延長します。';
 const a=$('art').value;$('reason').textContent=[cuts[idx]?.reason,'画像API 最大 '+(a==='raw'?0:['nano','gpt'].includes(a)?1:2)+' 回'].filter(Boolean).join('　');
 $('paint').disabled=a==='raw';$('yaw').disabled=a!=='panorama';$('saturation').disabled=a==='raw'
}
$('paint').onclick=async()=>{
 if(!connected())return settings();
 const s=cuts[idx],p=draft();p.shots=[s];const rev=revision;
 if(s.art==='stage'&&!confirm('前景に人物が含まれていないか確認してください。原画と前景の分離を開始しますか？'))return;
 $('paint').disabled=true;$('paint').textContent='原画を生成中…';
 try{const a=await api('art',withRefs(p));if(rev===revision&&a.image){$('still').src=a.image;$('still').hidden=false}}
 finally{$('paint').textContent='原画を生成・確認';artInfo()}
};
function changed(){
 $('cost').textContent=cuts.length?cuts.length+' カット　'+(cuts.some(s=>s.line&&s.timing!=='manual')?'音声に合わせて尺を決定':'約 '+cuts.reduce((n,x)=>n+x.seconds,0).toFixed(1)+' 秒')+'　／　台詞 '+cuts.filter(s=>s.line.trim()).length+' 件　／　画像API 最大 '+cuts.reduce((n,x)=>n+(!x.art||x.art==='raw'?0:['nano','gpt'].includes(x.art)?1:2),0)+' 回':'';
 revision++;clearTimeout(timer);if(img.naturalWidth)timer=setTimeout(()=>{
 const p=draft();
 try{const packed=withRefs(p);if(packed!==p)p.renderRefs={width:packed.width,height:packed.height,image:packed.image,shots:packed.shots.map(x=>({box:x.box,subject:x.subject}))}}catch{p.invalidRefs=true}
 api('draft',p)
 },550)}
function paint(box=cuts[idx]?.box){
 if(!img.naturalWidth)return;
 ctx.drawImage(img,0,0);
 if(!box)return;
 const [x,y,r,b]=box;ctx.fillStyle='#11192780';ctx.fillRect(0,0,page.width,page.height);
 ctx.drawImage(img,x,y,r-x,b-y,x,y,r-x,b-y);ctx.lineWidth=Math.max(3,page.width/120);ctx.strokeStyle='#bafa42';ctx.strokeRect(x,y,r-x,b-y);
}
function edit(){
 thumbCuts($('thumbnailCut').value);
 idx=Math.min(Math.max(idx,0),Math.max(0,cuts.length-1));
 const s=cuts[idx];$('edit').hidden=!!(!s);$('empty').hidden=!!s;$('strip').replaceChildren();
 cuts.forEach((a,i)=>{
  const b=document.createElement('button'),c=document.createElement('canvas');c.width=91;c.height=62;
  const [x,y,r,d]=a.box,scale=Math.min(91/(r-x),62/(d-y)),w=(r-x)*scale,h=(d-y)*scale;
  c.getContext('2d').drawImage(img,x,y,r-x,d-y,(91-w)/2,(62-h)/2,w,h);
  b.append(c,document.createTextNode(String(i+1).padStart(2,'0')));b.onclick=()=>{idx=i;edit()};b.title=a.actor;b.className=i===idx?'active':'';$('strip').append(b)
 });
 if(s){options(s);showSheet(s);$('num').textContent='CUT '+String(idx+1).padStart(2,'0')+' / '+cuts.length;for(const k of fields)$(k).value=s[k]??({timing:'auto',lead:.18,tail:.24,speechMode:'drive',cue:.23,art:'raw',yaw:0,saturation:1.06}[k]??'');
 $('still').hidden=true;artInfo();
 const a=$('strip').children[idx];$('strip').scrollLeft=Math.max(0,a.offsetLeft-$('strip').offsetLeft-60)}
 paint();changed()
}
function append(box){
 if(!img.naturalWidth)return say('先に原稿をドロップしてください');
 if(cuts.length>=24)return say('24カットまでです');
 const s=cuts[idx];cuts.push({...s,label:'カット',detail:false,screenText:'',motionAction:'',actor:s?.actor||'主人公',voice:s?.voice||'Aoede',voiceGroup:s?(s.voiceGroup??voiceGroup(s.voice)):'unknown',line:'',style:'自然な日本語の会話',seconds:5,subject:s?.subject||'the main character in the picture, matching hair, face and costume',action:'The character turns to the side, speaks softly, then smiles. Hair follows through.',box:box||s?.box||[0,0,page.width,page.height],seed:Math.floor(Math.random()*1e9)});idx=cuts.length-1;edit()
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
 portraits.clear();
 for(const [k,url] of Object.entries(p.portraits||{})){
  if(!/^data:image\/(png|jpeg|webp);base64,/.test(url))throw Error('設定画の形式を確認してください');
  const photo=new Image();photo.src=url;await photo.decode();if(photo.width*photo.height>2000000)throw Error('設定画が大きすぎます');portraits.set(k,photo)
 }
 idx=0;cuts=p.shots||[];$('title').value=p.title||'';restoreCredits(p);if(p.music)$('music').value=p.music;edit();return true
}
$('export').onclick=()=>{
 if(!img.naturalWidth)return say('先に原稿を読み込んでください');
 const a=document.createElement('a');const blob=new Blob([JSON.stringify({...draft(),portraits:Object.fromEntries([...portraits].map(([k,c])=>[k,c.src||c.toDataURL()])),note:$('note').value,pace:$('pace').value,format:'furu-studio-1'})],{type:'application/json'});if(blob.size>32*1024*1024)return say('編集データが32MBを超えました。設定画を小さくしてください');a.href=URL.createObjectURL(blob);a.download='storyboard.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
};
async function read(f){
 if(f?.name.toLowerCase().endsWith('.json')&&f.size<=32*1024*1024){
  let p;try{p=JSON.parse(await f.text())}catch{return say('編集データを読み取れません')}
  if(p.format!=='furu-studio-1'||!/^data:image\/(png|jpeg|webp);base64,/.test(p.image)||!Array.isArray(p.shots)||p.shots.length>24||p.shots.some(s=>!s||!Array.isArray(s.box)||s.box.length!==4||!s.box.every(Number.isInteger)||!Number.isFinite(s.seconds)||typeof s.line!=='string'||!state.voices.includes(s.voice)))return say('このアプリで保存した編集JSONを指定してください');
  if(await load(p)){ $('note').value=p.note||'';$('pace').value=p.pace==='full'?'full':'fast';$('stable').checked=p.stabilize!==false;$('quality').value=p.quality||'preview720';$('subs').checked=p.subtitles!==false;$('bgm').checked=!!p.music;$('three').checked=!!p.blender;restoreCredits(p);changed() }
  return
 }
 if(!f||!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>22e6)return say('22MB以下のPNG・JPG・WebPを1枚指定してください');
 const r=new FileReader();r.onload=()=>load({image:r.result});r.readAsDataURL(f)
}
document.ondragover=e=>e.preventDefault();document.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length===1)read(e.dataTransfer.files[0]);else say('まず1ページを選んでください')};
document.onpaste=e=>{if(e.clipboardData.files.length&&!dialog.open){e.preventDefault();read(e.clipboardData.files[0])}};
$('actor').onchange=()=>{
 const s=cuts[idx],other=peers(s).find(c=>c!==s);
 if(other)syncVoice(s,{voice:other.voice,voiceProfile:other.voiceProfile,voiceGroup:other.voiceGroup??voiceGroup(other.voice)});
 else {s.style=$('style').value='自然な日本語の会話';syncVoice(s,{voiceProfile:'',voiceGroup:'unknown'})}
};
$('sample').onclick=async()=>load(await api('sample'));
$('add').onclick=()=>append();$('remove').onclick=()=>{cuts.splice(idx,1);edit()};
for(const [id,k]of [['prev',-1],['next',1]])$(id).onclick=()=>{if(cuts[idx+k]){[cuts[idx],cuts[idx+k]]=[cuts[idx+k],cuts[idx]];idx+=k;edit()}};
$('detail').onchange=()=>{cuts[idx].detail=$('detail').checked;$('still').hidden=true;changed()};
for(const k of fields)$(k).oninput=()=>{if(k==='voice')return syncVoice(cuts[idx],{voice:$(k).value,voiceGroup:voiceGroup($(k).value)});cuts[idx][k]=['seconds','yaw','saturation','cue','lead','tail'].includes(k)?Number($(k).value):$(k).value;if(['actor','subject'].includes(k))showSheet(cuts[idx]);if(k==='line')options(cuts[idx]);$('still').hidden=true;artInfo();changed()};
const creditFields={showTitle:['title','three'],showAuthor:['author'],showWatermark:['watermark'],showFooter:['footer1','footer2']};
const creditText=['author','watermark','footer1','footer2'];
function credits(){
 const p={thumbnailCut:Number($('thumbnailCut').value)||1};
 for(const k of Object.keys(creditFields))p[k]=$(k).checked;
 for(const k of creditText)p[k]=$(k).value;
 return p
}
function syncCredits(){
 for(const [key,fields] of Object.entries(creditFields))for(const id of fields)$(id).disabled=!$(key).checked;
}
function thumbCuts(value){
 const e=$('thumbnailCut'),n=Math.max(1,cuts.length);
 e.replaceChildren(...Array.from({length:n},(_,i)=>new Option('カット '+(i+1),String(i+1))));
 e.value=String(Math.max(1,Math.min(Number(value)||1,n)))
}
function restoreCredits(p){
 for(const k of Object.keys(creditFields))$(k).checked=p[k]!==false;
 for(const k of creditText)$(k).value=p[k]??$(k).defaultValue;
 thumbCuts(p.thumbnailCut);syncCredits()
}
for(const k of ['note','music','title',...Object.keys(creditFields),...creditText,'thumbnailCut','subs','bgm','three','quality','stable'])$(k).oninput=()=>{syncCredits();changed()};
$('change').onclick=()=>{cuts[idx].seed=Math.floor(Math.random()*1e9);changed();say('次回はこのカットを新しく生成します')};
function connected(){return state.keys.openai&&state.keys.gemini}
async function request(single,auto=false){
 if(!img.naturalWidth)return say('原稿を1ページ読み込んでください');
 if(!connected())return settings();
 if(!auto&&$('showTitle').checked&&$('three').checked&&!$('title').value.trim())return say('立体タイトルを入力してください');
 const p=draft();if(single){p.shots=[cuts[idx]];p.thumbnailCut=1}
 if(!auto&&p.shots.some(s=>s.line&&s.voiceGroup==='unknown'))return say('声の区分を選択してください');
 if(!auto&&p.shots.some(s=>s.art&&s.art!=='raw')&&!confirm('指定した原画と台詞を生成します。対象カットの原稿・指示を使用する画像APIに送信します。続けますか？'))return;
 if(!auto&&!p.shots.length)return say('先にカットを作成してください');
 if(auto){
  if(cuts.length&&!confirm('おまかせでカットを再構成しますか？'))return;
  planning=true;$('auto').textContent='Astra が原稿を読んでいます…';const rev=revision;
  try{const a=await api('plan',{image:p.image,note:p.note+castPrompt,width:p.width,height:p.height});
   if(rev!==revision&&!confirm('編集中の内容を解析結果に置き換えますか？'))return;
   idx=0;cuts=a.shots;for(const s of cuts){if(s.voiceGroup&&colors[s.voiceGroup]&&!colors[s.voiceGroup].includes(s.voice))s.voice=colors[s.voiceGroup][0];if(!s.art||s.art==='raw')s.art='gpt';if(!s.voiceGroup)s.voiceGroup='unknown';s.timing='auto'}$('title').value=a.title;$('music').value=a.music;edit()
  }finally{planning=false;$('auto').textContent='✦　おまかせで絵コンテを作る'}
 }else{await api('render',withRefs(p));await poll();$('result').scrollIntoView({behavior:'smooth'})}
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
 if(state.review){const a=state.review.proposal;$('summary').textContent=['タイトル '+(a.showTitle===false?'非表示':a.title||'未入力'),'作者 '+(a.showAuthor===false?'非表示':a.author||'未入力'),'透かし '+(a.showWatermark===false?'非表示':a.watermark||'なし'),'サムネイル '+(a.showFooter===false?'説明なし':[a.footer1,a.footer2].filter(Boolean).join(' / '))].join(' ｜ ')+' ／ '+a.shots.map((v,i)=>(i+1)+' '+v.actor+'「'+v.line+'」 '+(v.motionAction||v.action)+(v.screenText?' ［'+v.screenText+'］':'')).join(' ／ ')}
 if(!$('voice').options.length)state.voices.forEach(x=>$('voice').add(new Option(x,x)));
 $('artpanel').hidden=!state.imageModels;$('sample').hidden=!state.sample;
 $('keys').textContent=['openai','gemini'].map((n,i)=>(i?'Gemini':'OpenAI')+(k[n]?' ● 接続済み':' ○ 未接続')).join('　');
 $('mode').textContent=$('keys').textContent+'　'+(state.linked?'ローカルAPI検証画面で登録・解除できます。':'両方のキーが必要です。キーは起動中のメモリだけに保持します。');
 $('form').hidden=state.linked;
 for(const i of ['try','make','auto'])$(i).disabled=!!(planning||t.busy||s.busy);
 if(t.id){$('result').hidden=false;$('step').textContent=t.error||t.stage+(t.busy?'　'+clock((Date.now()-t.start)/1000):'');$('busy').hidden=!t.busy;
 $('where').textContent=[t.audit,t.busy&&t.job&&t.phase,t.file||t.job].filter(Boolean).join('　');const v=q('video');$('saveThumb').hidden=!t.thumbnail;if(t.thumbnail)$('saveThumb').href=t.thumbnail;
 v.hidden=$('save').hidden=!t.url;if(t.url&&seen!==t.url){if(t.thumbnail)v.poster=t.thumbnail;else v.removeAttribute('poster');v.src=$('save').href=seen=t.url}}
 if(s.stage){$('meter').hidden=false;$('stage').textContent=s.error||s.group+'　'+s.stage+(s.busy?'　'+clock((Date.now()-s.start)/1000):'');
 $('pause').hidden=!s.busy;$('bar').max=s.size||1;$('bar').value=s.bytes||0;
 $('stats').textContent=s.size?[s.index+'/'+s.count,Math.floor(100*s.bytes/s.size)+'%',fmt(s.bytes)+' / '+fmt(s.size),s.speed?fmt(s.speed)+'/秒　このファイル 残り約'+clock(s.eta):'',s.busy&&Date.now()-s.updated>10000?'応答待ち':'',s.name].join('　'):'';
 const prev=document.getElementById('overall');if(prev)prev.remove();
 if(s.count>1&&s.total){const info=document.createElement('p');info.id='overall';const cumulative=Math.min(s.total,s.done+(s.bytes||0));info.textContent='全体 '+s.index+' / '+s.count+' ファイル　処理済み '+fmt(s.done)+' / '+fmt(s.total)+'　'+(s.stage==='ダウンロード中'&&s.speed?'取得中のファイルを含めた進捗 '+Math.floor(100*cumulative/s.total)+'%':'');$('bar').before(info)}
 for(const el of document.querySelectorAll('.model button'))el.disabled=!!(s.busy||t.busy);
 if(s.busy)refresh=true;else if(refresh){refresh=false;if(dialog.open)await settings()}}
}
$('accept').onclick=async()=>{const p=state.review.proposal;cuts=p.shots;idx=0;$('music').value=p.music;$('bgm').checked=!!p.music;$('stable').checked=p.stabilize!==false;$('quality').value=p.quality||'preview720';$('subs').checked=p.subtitles!==false;$('three').checked=!!p.blender;restoreCredits(p);$('title').value=p.title||'';edit();await api('reviewed')};
$('decline').onclick=()=>api('reviewed');
await poll();setInterval(()=>poll().catch(()=>say('ローカルサーバーへの再接続を待っています')),1500)
