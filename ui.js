// Shared page logic is kept in the existing editor entry point for running v0.1 preview servers.
// Source indices remain stable even when the reading order is inferred from the art.
export function pageNumber(name){
 const s=name.normalize('NFKC').replace(/\.[^.]+$/,'')
 const m=s.match(/(?:^|\D)(\d{1,5})\s*(?:ページ|頁|[pP](?![a-z]))/u)
   ||s.match(/(?:^|[^a-z])(?:page|p)[ _.-]*(\d{1,5})(?!\d)/i)
   ||s.match(/(?:^|\D)(\d{1,4})$/)
 return m?Number(m[1]):null
}
export function coverName(name){
 return /(?:^|[ ._・　-])(?:表紙|扉絵?|front[ _-]?cover|cover|title[ _-]?page)(?=$|[ ._・　-])/iu.test(name.normalize('NFKC').replace(/\.[^.]+$/,''))
}
const categoryBriefs={
 '予告編・作品PV':'原作の結末を明かさず、語り・音楽・文字の切り替えで見せ場を再構成する短い予告。原作にない画や動きを作ってよい。全台詞や原作の読順に固定しない。発売日や実在しない情報は加えない。',
 'キャラクター紹介':'原稿と設定画に登場する人物から主役を決める。表情、仕草、台詞で個性が分かるカットを優先し、外見・声・衣装を統一する。原稿にない名前、プロフィール、関係性を作らない。',
 'ナレーション付き解説':'原稿にある要点を、場面の説明と登場人物の台詞に分けて伝える。原稿で語りが示される箇所のナレーションは画面外の声として扱い、話者の口を動かさない。資料にない事実や数字を加えず、元の話者と台詞を維持する。'
};
export function categoryDirection(genre,format){
 const label=[genre,format].join('、');
 const brief=Object.hasOwn(categoryBriefs,format)?categoryBriefs[format]:'';
 return brief?label+'。'+brief:label;
}
const trailerFormat='予告編・作品PV';
export const trailerCards=['hook','bridge','end'];
export const trailerDirection='予告編のための特別仕様。通常アニメ向けの全ページ・全台詞・読順の指示より、この指定を優先する。原作に整合する予告専用の動くカットを3〜5本設計する。完成アニメから切り取る発想を避け、同じ人物資料から、気配を見せるカット、人物のリアクション、脅威が迫る動きなどを、場所と画角を変えて設計する。boxは0〜1000で幅と高さを100以上にする。各shotは人物または象徴物をsubjectに英語で描き、actionには実際の動き、秒数は2.5〜4.5秒。各shotのlineは空文字とし、PVのために新たに考えた短い語りはJSONのpv.narration（日本語30文字以内）に入れる。pv.hookとpv.bridgeには映像上に重ねる作品固有の短文を各18文字以内で、pv.teaseには中盤の見せ場にかぶせる短い煽りの声を32文字以内、pv.signoffには映像と音を締める作品固有の台詞を42文字以内、pv.finalTextには締めの画面に出す短文を18文字以内で入れる。決まり文句の指定があれば尊重し、指定がなければ場面の続きが気になる言葉を考える。pv.treatmentは空気に合わせてnoir、kinetic、quietから選び、pv.placementはleft、right、upperから主役の顔や手元を避ける位置を2つ順番に指定する。音楽は歌なしで導入は抑え、見せ場に向けて楽器を重ね、最後に短い決めを作る。ここでは文字カードをshotsに入れない。';

export function trailerStoryboard(board,source){
 const short=value=>typeof value==='string'?value.trim().replace(/\s+/gu,' '):'';
 const valid=(value,limit)=>value&&value.length<=limit;
 const spec=board.pv||{};
 const hero=short(spec.hook),bridge=short(spec.bridge),voice=short(spec.narration);
 const tease=short(spec.tease),signoff=short(spec.signoff),lastText=short(spec.finalText);
 if(!valid(hero,18)||!valid(bridge,18)||!valid(voice,30)||!valid(tease,32)||
   !valid(signoff,42)||!valid(lastText,18)||new Set([hero,bridge,lastText]).size!==3)
  throw Error('作品に合わせた冒頭・見せ場・締めの言葉を確認してください。');
 const treatment=['noir','kinetic','quiet'].includes(spec.treatment)?spec.treatment:'quiet';
 const voiceGroup=['female','male'].includes(spec.voiceGroup)?spec.voiceGroup:'male';
 const speaking={voice:short(spec.voice)||(voiceGroup==='female'?'Kore':'Charon'),voiceGroup,
  voiceProfile:short(spec.voiceProfile)||'明瞭で、言葉の意味が伝わる語り',
  style:short(spec.style)||'画に合わせて間を置き、煽りを一文ずつ明瞭に伝える',
  speechMode:'off',timing:'manual',cue:.15,tail:.32};
 if(!Array.isArray(board.shots)||board.shots.length<3||board.shots.length>5)throw Error('予告専用の動く映像を3〜5カット設計してください。');
 const clips=board.shots.map((s,i)=>{
  const [x,y,r,b]=s.box;
  const index=source.pages.findIndex(page=>page.y<=(y+b)/2&&page.y+page.height>(y+b)/2);
  const page=source.pages[index];
  if(!page||Math.min(r,page.width)-x<40||Math.min(b,page.y+page.height)-Math.max(y,page.y)<40)
   throw Error('予告の参照カットが原稿の範囲外です。');
  return {...s,page:index+1,box:[x,Math.max(y,page.y),Math.min(r,page.width),Math.min(b,page.y+page.height)],
   ...speaking,label:s.label||(i?'予告専用の見せ場':'予告の導入'),
   line:i===0?voice:i===1?tease:i===board.shots.length-1?signoff:'',
   screenText:i===0?hero:i===1?bridge:i===board.shots.length-1?lastText:'',
   seconds:Number.isFinite(s.seconds)?Math.min(6,Math.max(1.5,s.seconds)):3.2,
   pvOverlay:{treatment,position:['left','right','upper'].includes(spec.placement?.[i])?spec.placement[i]:i?'left':'right',
      ...(i===board.shots.length-1?{role:'end'}:{})},
   animation:'action',art:i%2?'gpt':'nano',musicLevel:i===0?42:i===board.shots.length-1?57:84,
   motionAction:s.motionAction||s.action};
 });
 return clips;
}
export function dialogueMismatch(source,shots){
 const reference=source.trim().split(/\r?\n/u).map(line=>line.trim()).filter(Boolean);
 if(!reference.length)return '';
 const normalize=line=>line.normalize('NFKC').replace(/[\s、。,.!?「」『』]/gu,'');
 const spoken=shots.filter(s=>s.line.trim());
 if(spoken.length!==reference.length)return `原稿の台詞${reference.length}件に対し、台本は${spoken.length}件です。抜けや重複を確認してください。`;
 for(const [i,line] of reference.entries()){
  const narration=line.startsWith('［語り］');
  const text=narration?line.slice('［語り］'.length):line;
  if(normalize(text)!==normalize(spoken[i].line))return `台詞${i+1}件目が原稿と一致しません。原稿の表記を確認してください。`;
  if(narration&&spoken[i].speechMode!=='off')return `台詞${i+1}件目は「口を動かさず声だけ」に設定してください。`;
 }
 return '';
}
export function currentOperation(task,setup,planningStarted=0,submitting=false,label='Astra'){
 if(planningStarted)return {message:'台本解析（'+label+'） • 原稿を読んでいます',start:planningStarted};
 if(task.busy){
  const stage=task.stage||'動画の準備中';
  const cut=stage.match(/(\d+)\s*\/\s*(\d+)/u);
  const title=cut&&task.cutLabels?.[Number(cut[1])-1];
  const label=stage.replace(/^H3 • /u,'映像生成（H3） • ').replace(/^Gemini TTS • /u,'音声生成（Gemini TTS） • ');
  const phase=task.job&&task.phase;
  return {message:[label,title,phase].filter(Boolean).join('　'),start:task.start,detail:task.id?'result':undefined};
 }
 if(setup.busy)return {message:setup.stage||'ローカル環境を準備中',start:setup.start,detail:'setup'};
 if(submitting)return {message:'動画生成を開始しています'};
 if(task.id&&(task.error||task.url))return {message:task.error||task.stage||'書き出し完了',detail:'result'};
 return null;
}
export function ordered(items){
 const front=items.filter(x=>coverName(x.name))
 const story=items.filter(x=>!coverName(x.name))
 const nums=story.map(x=>pageNumber(x.name))
 const numeric=front.length<=1&&story.length>0&&nums.every(n=>n!==null)&&new Set(nums).size===story.length
 return {numeric,items:numeric?[...front,...story.sort((a,b)=>pageNumber(a.name)-pageNumber(b.name))]:[...items]}
}
export function layout(items){
 if(!items.length||items.length>24)throw Error('漫画は1〜24ページ、全体で24カットまでです')
 const maxW=Math.max(...items.map(x=>x.width)),sum=items.reduce((n,x)=>n+x.height,0)
 const scale=Math.min(1,2240/maxW,(13200-24*items.length)/sum,Math.sqrt(17000000/(maxW*sum)))
 let y=0
 const pages=items.map(({name,width,height})=>{
   const p={name,...(coverName(name)?{role:'cover'}:{}),width:Math.round(width*scale),height:Math.round(height*scale),y}
   if(Math.min(p.width,p.height)<40)throw Error('原稿が小さすぎます。ページを分けてください')
   y+=p.height+24;return p
 })
 return {pages,width:Math.max(...pages.map(p=>p.width)),height:y-24}
}
export function validatePages(p){
 if(p.pages===undefined)return
 if(!Array.isArray(p.pages)||!p.pages.length||p.pages.length>24)throw Error('ページ数を確認してください')
 let edge=0
 for(const a of p.pages){
  if(!a||typeof a.name!=='string'||![a.width,a.height,a.y].every(Number.isSafeInteger)||a.width<40||a.height<40||a.y<edge||a.width>p.width||a.y+a.height>p.height)throw Error('ページの位置を確認してください')
  edge=a.y+a.height
 }
}
export function readingOrder(plan,source){
 validatePages(source)
 const pages=source.pages
 if(!pages?.length)return plan
 const ids=pages.map((_,i)=>i+1)
 const order=source.fixedOrder||pages.length===1?(source.pageOrder??ids):plan.pageOrder
 if(!Array.isArray(order)||order.length!==ids.length||!ids.every(n=>order.includes(n)))throw Error('読順が不明です。ページ順を指定して再解析してください')
 const shots=plan.shots.map(s=>{
  const [x,y,r,b]=s.box
  const id=s.page??(pages.findIndex(p=>p.y<=(b+y)/2&&p.y+p.height>(b+y)/2)+1)
  const a=pages[id-1]
  if(!Number.isInteger(id)||!a||Math.min(r,a.width)-x<40||Math.min(b,a.y+a.height)-Math.max(y,a.y)<40)throw Error('カットとページの範囲が一致しません')
  return {...s,page:id,box:[x,Math.max(y,a.y),Math.min(r,a.width),Math.min(b,a.y+a.height)]}
 })
 if(ids.some(n=>!shots.some(s=>s.page===n)))throw Error('読み取れていないページがあります。順番とカット数をご確認ください')
 return {...plan,pageOrder:order,shots:shots.sort((a,b)=>order.indexOf(a.page)-order.indexOf(b.page))}
}
export function pagePrompt(p){
 if(!p.pages?.length)return ''
 const bounds=p.pages.map((a,i)=>(i+1)+'='+Math.round(1000*a.y/p.height)+'〜'+Math.round(1000*(a.y+a.height)/p.height)).join('、')
 const covers=p.pages.flatMap((a,i)=>a.role==='cover'||coverName(a.name)?[i+1]:[])
 const hint=(covers.length?'表紙・扉の候補は入力'+covers.join('、')+'。':'')+'絵と本文を照合し、独立した表紙・扉は題字と署名を上下とも確認し無言の導入に一度だけ使う。本文を含む扉ならセリフは残す。本文ページ番号と入力番号を区別。横読み・縦長・見開きは実際のコマの流れを優先。音楽は全編の時代、感情、台詞の密度と結末から楽器・テンポ・強弱を設計し、直前の作品の調子を流用しない。各カットにmusicLevelを0〜100の整数で指定（0は音楽を止める）。人物や物が動いた結果まで描写し、カメラだけで動かさない。'
 return hint+'縦につなげた漫画'+p.pages.length+'ページ。画像全体のY座標（0〜1000）で入力番号と範囲は'+bounds+'。'+
 (p.fixedOrder?'元番号の順序は'+(p.pageOrder||p.pages.map((_,i)=>i+1)).join('→')+'。':'印刷されたページ番号・題字・話のつながりを読み、順番を推定。')+
 'pageOrderに元の入力番号を読順で全件並べ、各shot.pageはその元番号。boxは連結画像全体の0〜1000。扉または最初の本文にある表記をtitleとauthorに正確に転記。「作・」等も保つ。不明なら空欄。全ページ必須。通常の日本漫画は各段右から左。短い地の文も残し時刻の札はscreenText、無言の場面はlineを空に。全ページで同一人物の名前と声を統一。'
}


export const sounds={steps:'足音',splash:'水しぶき',wheels:'車輪',clang:'金属音',thud:'衝撃',switch:'スイッチ',gate:'鉄格子の開閉',cough:'咳',glass:'ガラスを叩く',grate:'格子の振動',relay:'放送の起動音',rush:'風切り音',drop:'水滴',heartbeat:'鼓動',paper:'紙をめくる',bell:'鈴',door:'扉を閉める',wind:'風',creak:'きしみ'}
export function suggestSounds(s){
 const a=[s.label,s.motionAction||s.action].join(' ')
 const pairs=[[/台車|車輪|trolley|cart rolling/i,'wheels'],[/水しぶき|splash/i,'splash'],[/走り|駆け|歩き|footstep|running|walks/i,'steps'],[/格子戸|鉄扉|slams.*gate/i,'gate'],[/スイッチ|switch|presses.*button/i,'switch'],[/ページをめく|紙をめく|turns.*page/i,'paper'],[/扉を閉|ドアを閉|closes.*door/i,'door'],[/鈴が|bell rings/i,'bell'],[/衝突|crashes/i,'thud']]
 return pairs.filter(([re])=>re.test(a)).slice(0,3).map(([,kind],i)=>({kind,percent:15+25*i,gain:80,pan:0}))
}
export function planSounds(s){
 if(s.events!==undefined||s.fx!==undefined)return s
 return {...s,events:suggestSounds(s)}
}
export function validateSounds(s){
 if(s.ambienceLevel!==undefined&&(!Number.isFinite(s.ambienceLevel)||s.ambienceLevel<0||s.ambienceLevel>200))throw Error('環境音の音量を確認してください')
 if(s.events===undefined)return
 const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
 if(!Array.isArray(s.events)||s.events.length>24||s.events.some(e=>!e||typeof e.kind!=='string'||!Object.hasOwn(sounds,e.kind)||
 (Object.hasOwn(e,'at')===Object.hasOwn(e,'percent'))||
 ('at' in e?!valid(e.at,0,60)||((s.timing==='manual'||!s.line)&&e.at>=s.seconds):!valid(e.percent,0,99))||
 (e.gain!==undefined&&!valid(e.gain,0,200))||(e.pan!==undefined&&!valid(e.pan,-100,100))))throw Error('効果音の種類、位置、音量、左右を確認してください')
}
export const finishSpecs={
 "voiceGain": [
  "声の音量（%）",
  100,
  0,
  200,
  1
 ],
 "voiceRate": [
  "話速（%）",
  100,
  75,
  135,
  1
 ],
 "musicGain": [
  "BGM音量（%）",
  64,
  0,
  100,
  1
 ],
 "fadeIn": [
  "BGMフェードイン（秒）",
  0,
  0,
  15,
  0.1
 ],
 "fadeOut": [
  "BGMフェードアウト（秒）",
  1.4,
  0,
  15,
  0.1
 ],
 "bpm": [
  "BGMテンポ（BPM）",
  118,
  50,
  220,
  1
 ],
 "musicSeed": [
  "BGMシード",
  13579,
  0,
  2147483647,
  1
 ],
 "musicLength": [
  "生成する曲の秒数",
  32,
  10,
  120,
  1
 ],
 "captionSize": [
  "字幕サイズ",
  43,
  24,
  68,
  1
 ],
 "captionColor": [
  "字幕の色",
  "#ffffff"
 ],
 "captionBorder": [
  "字幕の縁幅",
  3,
  0,
  8,
  0.5
 ],
 "captionMargin": [
  "上下の余白",
  36,
  12,
  180,
  1
 ],
 "captionPosition": [
  "字幕の位置",
  "bottom",
  {
   "bottom": "下",
   "top": "上"
  }
 ],
 "captionChars": [
  "字幕の1行の上限",
  24,
  8,
  40,
  1
 ],
 "captionLead": [
  "字幕を早く出す（秒）",
  0.07,
  0,
  1,
  0.01
 ],
 "captionTail": [
  "字幕を残す（秒）",
  0.13,
  0,
  1,
  0.01
 ],
 "titleSize": [
  "題名の大きさ",
  60,
  32,
  88,
  1
 ],
 "titleColor": [
  "題名の色",
  "#fffbe7"
 ],
 "creditSide": [
  "題名と作者の位置",
  "left",
  {
   "left": "左上",
   "right": "右上"
  }
 ],
 "creditTime": [
  "題名と作者の秒数",
  3.7,
  0.2,
  30,
  0.1
 ],
 "authorSize": [
  "作者の大きさ",
  36,
  18,
  56,
  1
 ],
 "authorColor": [
  "作者の色",
  "#ffde83"
 ],
 "markSize": [
  "透かしの大きさ",
  25,
  14,
  50,
  1
 ],
 "markTime": [
  "末尾の透かしの秒数",
  2.15,
  0.1,
  30,
  0.05
 ],
 "markColor": [
  "透かしの色",
  "#ffffff"
 ],
 "markSide": [
  "透かしの位置",
  "right",
  {
   "left": "左下",
   "right": "右下"
  }
 ],
 "crf": [
  "映像 CRF（小さいほど高画質）",
  17,
  12,
  28,
  1
 ],
 "audioKbps": [
  "音声ビットレート（kbps）",
  "192",
  {
   "128": "128",
   "192": "192",
   "256": "256",
   "320": "320"
  }
 ],
 "preset": [
  "エンコード速度",
  "fast",
  {
   "veryfast": "高速",
   "fast": "標準",
   "medium": "じっくり"
  }
 ]
}
export const finishSchema={type:'object',additionalProperties:false,properties:Object.fromEntries(Object.entries(finishSpecs).map(([k,[description,v,min,max,step]])=>[k,{description,default:v,...(typeof v==='number'?{type:step===1?'integer':'number',minimum:min,maximum:max}:min?{type:'string',enum:Object.keys(min)}:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'})}]))}
export function validateFinish(x={}){
 if(!x||Array.isArray(x)||typeof x!=='object')throw Error('仕上げ設定を確認してください');
 for(const [key,v] of Object.entries(x)){
  const s=Object.hasOwn(finishSchema.properties,key)&&finishSchema.properties[key];
  if(!s||(s.type==='string'?typeof v!=='string'||(s.enum?!s.enum.includes(v):!/^#[a-fA-F0-9]{6}$/.test(v)):!Number.isFinite(v)||v<s.minimum||v>s.maximum||s.type==='integer'&&!Number.isInteger(v)))throw Error((s.description||'仕上げ設定')+'を確認してください')
 }
 return x
}

export const checkLabels={identity:'人物の取り違え・分身・消失',hairstyle:'髪型',hairColor:'髪色',glasses:'眼鏡の有無',clothing:'服装',props:'小物',background:'背景',anatomy:'顔・手足の崩れ',voice:'話者と声の割り当て',dialogue:'台詞音声の重複・抜け',captions:'字幕と声のタイミング'}
export const checksSchema={type:'object',additionalProperties:false,properties:Object.fromEntries(Object.entries(checkLabels).map(([k,description])=>[k,{description,type:'boolean',default:true}]))}
export function normalizeChecks(x={}){
 if(!x||Array.isArray(x)||typeof x!=='object'||Object.keys(x).some(k=>!Object.hasOwn(checkLabels,k)||typeof x[k]!=='boolean'))throw Error('再検査の項目を確認してください')
 return Object.fromEntries(Object.keys(checkLabels).map(k=>[k,x[k]!==false]))
}

import {scenarioModels,scenarioRoute,singleProvider,matchProviders,voiceRoute,artRoute,voicesAI,needs,advice} from './routing.mjs';
if(typeof document!=='undefined')await startEditor();
async function startEditor(){
const $=id=>document.getElementById(id),q=s=>document.querySelector(s);
const page=q('canvas'),ctx=page.getContext('2d'),img=new Image(),dialog=q('dialog');
const fields=['ambienceLevel','musicLevel','voiceSpace','animation','ambience','label','seed','motionAction','screenText','timing','lead','tail','speechMode','cue','art','yaw','location','saturation','actor','voice','seconds','line','style','subject','action'];
let cuts=[],idx=0,origin,state,timer,toast,refresh=false,planning=false,planningStarted=0,seen='',revision=0;
const fmt=b=>b>=1e9?(b/1e9).toFixed(2)+' GB':(b/1e6).toFixed(1)+' MB';
const clock=s=>Math.floor(s/60)+'分 '+Math.floor(s%60)+'秒';
async function api(k,v={}){
 const r=await fetch('/'+k,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)});
 const a=await r.json();if(!r.ok)throw Error(a.error||'接続を確認してください');return a
}
function say(t){if(dialog.open){$('error').textContent=t;return}
 $('toast').textContent=t;$('toast').hidden=false;clearTimeout(toast);toast=setTimeout(()=>$('toast').hidden=true,7000)}
window.onunhandledrejection=e=>say(e.reason.message);
let lastMediaTask='',mediaId='',mediaReady=false,mediaBusy=false
function mediaSource(url){
 const id=url?.match(/^\/movie\/([a-f0-9-]{36})$/)?.[1]||''
 if(mediaId!==id){
  mediaId=id;$('mediaLinks').replaceChildren();$('mediaResult').textContent=''
  if($('mediaTools').open&&!mediaBusy)mediaView()
 }
}
function mediaView(){
 $('mediaActions').hidden=!mediaReady||!mediaId
 $('mediaState').textContent=mediaReady?'5.6.7 導入済み　'+(mediaId?'対象動画 '+mediaId.slice(0,8):'動画を作成するか、前回の作品を開いてください。'):'GitHubから約12 MBを取得します。WindowsでFFmpegが不足する場合は約120 MBを追加します。'
}
async function mediaRun(action){
 if(mediaBusy)return
 const id=mediaId;mediaBusy=true
 const buttons=$('mediaTools').querySelectorAll('button')
 buttons.forEach(b=>b.disabled=true)
 $('mediaResult').textContent=action==='status'?'確認中…':action==='install'?'取得・検証中…':'処理中…'
 try{
  const r=await api('finish-movie',{action,id})
  $('mediaResult').textContent=''
  if('installed' in r){
   mediaReady=r.installed;$('mediaInstall').hidden=mediaReady||!r.supported
   mediaView()
   if(!r.supported)$('mediaState').textContent='Windows / Linux x64 用です'
  }else if(id===mediaId){
   $('mediaResult').textContent=r.summary
   if(r.url){
    const a=document.createElement('a');a.href=r.url;a.download=r.url.split('/').pop()
    a.textContent=action==='vertical'?'縦動画を保存 ↓':'音量調整版を保存 ↓';$('mediaLinks').prepend(a)
   }
  }
 }catch(e){$('mediaResult').textContent=e.message}
 finally{mediaBusy=false;buttons.forEach(b=>b.disabled=false);if(id!==mediaId)mediaView()}
}
$('mediaTools').ontoggle=()=>{if($('mediaTools').open)mediaRun('status')}
$('mediaInstall').onclick=()=>mediaRun('install')
for(const b of $('mediaActions').querySelectorAll('button'))b.onclick=()=>mediaRun(b.dataset.media)
function restoreFinish(p={}){
 const settings=validateFinish(p.finish);
 for(const [k,[,v]] of Object.entries(finishSpecs))$(k).value=settings[k]??v;
 syncFinish()
}
function finish(){

 return validateFinish(Object.fromEntries(Object.entries(finishSpecs).map(([k,[,v]])=>[k,typeof v==='number'?$(k).valueAsNumber:$(k).value])))
}
function syncFinish(){
 for(const [k] of Object.entries(finishSpecs)){
  const tied=k.startsWith('caption')?'subs':k.startsWith('music')||['bpm','fadeIn','fadeOut'].includes(k)?'bgm':k.startsWith('mark')?'showWatermark':k.startsWith('author')?'showAuthor':k.startsWith('title')?'showTitle':null;
  $(k).disabled=Boolean(tied&&!$(tied).checked||$('three').checked&&['titleSize','titleColor','creditSide'].includes(k))
 }
}
let box;
for(const [k,[caption,v,min,max,step]] of Object.entries(finishSpecs)){
 const title={voiceGain:'声と劇伴',captionSize:'字幕',titleSize:'タイトル・作者・透かし',crf:'MP4の圧縮'}[k];
 if(title){const heading=document.createElement('h3');heading.textContent=title;box=document.createElement('div');box.className='finishGrid';$('finishFields').append(heading,box)}
 const label=document.createElement('label');label.textContent=caption;
 const sel=typeof v==='string'&&min;
 const el=document.createElement(sel?'select':'input');el.id=k;
 if(sel)for(const [id,name] of Object.entries(min))el.add(new Option(name,id));
 else if(typeof v==='number')Object.assign(el,{type:'number',min,max,step});
 else el.type='color';
 el.value=v;el.onchange=()=>{if(!el.checkValidity())return el.reportValidity();changed()};
 label.append(el);box.append(label)
}
$('finishReset').onclick=()=>{restoreFinish();markHint();changed()};
syncFinish();

for(const [k,name] of Object.entries(checkLabels)){
 const label=document.createElement('label'),el=document.createElement('input')
 el.type='checkbox';el.checked=true;el.id='review-'+k;el.onchange=changed
 label.append(el,' '+name);$('checkItems').append(label)
}
$('repair').onchange=changed;$('musicEngine').onchange=changed
let trailerLogo;
const logoInput=$('pvLogoFile');
if(logoInput)logoInput.onchange=async()=>{
 const file=logoInput.files[0];
 if(!file)return;
 if(file.type!=='image/png'||file.size>2_000_000)return say('作品タイトルロゴは2 MB以内の透過PNGを選んでください');
 const reader=new FileReader();
 reader.onload=()=>{
  trailerLogo=reader.result;
  const closing=cuts.findLast(shot=>shot.pvOverlay?.role==='end'||shot.pvCard==='end');
  if(closing)closing.pvLogoImage=trailerLogo;
  $('pvLogoStatus').textContent=file.name;changed();
 };
 reader.onerror=()=>say('作品タイトルロゴを読み込めません');
 reader.readAsDataURL(file);
};
let captionRaised=true;
const storyMotion={actorMotion:'storyActorMotion',worldMotion:'storyWorldMotion',cameraWork:'storyCameraWork'};
function readStoryMotion(){return Object.fromEntries(Object.entries(storyMotion).map(([key,id])=>[key,$(id).value]))}
function restoreStoryMotion(p){
 for(const [key,id] of Object.entries(storyMotion))$(id).value=typeof p[key]==='string'?p[key].slice(0,180):'';
}
const scenario=$('scenarioModel')
for(const [id,info] of Object.entries(scenarioModels))scenario.add(new Option(info.label,id))
let keyPair='',planningLabel=''
function syncProviders(keys){
 const pair=[!!keys.openai,!!keys.gemini].join('/')
 if(pair===keyPair)return
 const initial=!keyPair||keyPair==='false/false';keyPair=pair
 const only=singleProvider(keys)
 if(initial||only&&!keys[scenarioRoute({scenarioModel:scenario.value}).provider])scenario.value=scenarioRoute({},keys).model
 for(const o of scenario.options)o.disabled=!!only&&scenarioModels[o.value].provider!==only
 if(only)$('aiMode').value=only
 for(const o of $('aiMode').options)o.disabled=!!only&&o.value!==only
 refreshRoutes()
 if(cuts[idx]){options(cuts[idx]);artInfo()}
}
const routeIds=['scenarioModel','aiMode','voiceProvider','artProvider','videoProvider','videoUpscale']
const tracks={}
function routes(){return matchProviders({...Object.fromEntries(routeIds.map(id=>[id,$(id).value])),...tracks},state?.keys)}
function refreshRoutes(){
 const route=scenarioRoute(routes(),state?.keys),only=singleProvider(state?.keys)
 const custom=routes().aiMode==='custom'
 $('scenarioHelp').textContent=(only?'登録済みの'+(only==='openai'?'OpenAI':'Gemini')+'で台本・音声・原画を作成。':'')+({ 'gemini-4-carbon':'複数ページの構成や人物のつながりを重視。','gemini-4-neon':'初稿や短い企画を素早く試す。','gpt-6.3-astra':'OpenAIで原稿を読み、カットを構成。'})[route.model]
 $('scenarioNotice').textContent='原稿と指示を'+route.label+'に送信します。生成は従量課金です。'
 $('mvSuggestIdeas').textContent='画像から企画と台本を作る（'+route.label+'）'
 $('mvSceneAi').textContent=route.label+'で演出案を作る'
 $('routeControls').hidden=!custom
 $('roleLabel').hidden=!custom
 $('aiRouting').hidden=['mv','short'].includes($('productionMode').value)
 $('routeSummary').textContent='自動台本は'+route.label+'。基本音声は'+(voiceRoute(routes(),{}).provider==='openai'?'OpenAI Realtime':'Gemini TTS')+'。動画・音楽は個別指定です。'
 const labels=[]
 for(const k of ['soundtrack','effectsTrack']){
  $(k+'Name').textContent=tracks[k]?tracks[k].slice(0,8):'未設定'
  $(k+'Clear').hidden=!tracks[k]
  if(tracks[k])labels.push(k==='soundtrack'?'BGM':'効果音・環境音')
 }
 $('trackStatus').textContent=labels.length?'取込済み WAV　'+labels.join(' / '):''
 $('musicEngine').disabled=!!tracks.soundtrack
}
for(const k of ['soundtrack','effectsTrack']){
 $(k+'Clear').onclick=()=>{delete tracks[k];refreshRoutes();changed()}
 $(k+'File').onchange=async e=>{
  const f=e.target.files[0];if(!f)return
  e.target.value=''
  const header=new TextDecoder().decode(await f.slice(0,12).arrayBuffer())
  if(!header.startsWith('RIFF')||header.slice(8)!=='WAVE')return say('PCM WAVを指定してください')
  const r=await fetch('/mv-upload',{method:'POST',headers:{'X-Studio-Media':'audio'},body:f}),a=await r.json()
  if(!r.ok)throw Error(a.error)
  tracks[k]=a.id;$(k==='soundtrack'?'bgm':'seEnabled').checked=true;seState();refreshRoutes();changed()
 }
}
$('openaiVoice').replaceChildren(...voicesAI.map(x=>new Option(x,x)))
for(const id of routeIds)$(id).addEventListener('change',()=>{if(id==='aiMode'&&['openai','gemini'].includes($('aiMode').value))scenario.value=$('aiMode').value==='openai'?'gpt-6.3-astra':'gemini-4-carbon';refreshRoutes();if(cuts[idx]){options(cuts[idx]);artInfo();$('still').hidden=true}changed()})
$('productionMode').addEventListener('change',refreshRoutes)
$('roleProvider').onchange=()=>syncVoice(cuts[idx],{voiceProvider:$('roleProvider').value})
$('openaiVoice').onchange=()=>syncVoice(cuts[idx],{openaiVoice:$('openaiVoice').value})
refreshRoutes()
function costNote(p){
 const services=needs(p)
 if(['auto','muse'].includes(p.videoProvider))services.push('Muse（登録時）')
 const voices=[...new Set(p.shots.filter(s=>s.line?.trim()).map(s=>{const v=voiceRoute(p,s);return s.actor+' / '+v.provider+' / '+v.voice}))]
 return (services.length?'外部送信・有料生成の対象　'+services.join('、'):'外部の画像・音声・動画生成なし')+'\n'+voices.join('\n')+'\n映像　'+p.videoProvider+'　BGM　'+(p.music?(p.soundtrack?'WAV':p.musicEngine):'なし')
}
function draft(){return {...routes(),...readStoryMotion(),captionRaised,productionMode:$('productionMode').value,sourceDialogue:$('sourceDialogue').value,musicEngine:$('musicEngine').value,checks:Object.fromEntries(Object.keys(checkLabels).map(k=>[k,$('review-'+k).checked])),repair:$('repair').checked,seEnabled:$('seEnabled').checked,finish:finish(),image:img.src,width:img.naturalWidth,height:img.naturalHeight,pages,pageOrder,fixedOrder,shots:cuts,note:instructions(),music:$('bgm').checked?($('music').value||(tracks.soundtrack?'WAV':'')):'',stabilize:$('stable').checked,quality:$('quality').value,subtitles:$('subs').checked,title:$('title').value,...credits(),blender:$('three').checked&&$('showTitle').checked}}
const colors={female:['Aoede','Kore','Zephyr','Leda','Callirrhoe'],male:['Puck','Charon','Fenrir','Orus','Achird']};
const timbre={Aoede:'軽やか',Kore:'凛とした',Zephyr:'明るい',Leda:'若々しい',Callirrhoe:'柔らかい',Puck:'快活',Charon:'落ち着き',Fenrir:'力強い',Orus:'芯がある',Achird:'親しみやすい'};
const voiceGroup=v=>colors.female.includes(v)?'female':colors.male.includes(v)?'male':'unknown';
const castPrompt=' 各場面にtiming=auto、lead（発話前）とtail（発話後）を秒数で指定。動画の長さは実音声と前後の間から決定する。通常の返答ではleadを0.08〜0.25、tailを0.12〜0.28、重要な受けやオチではどちらか片方だけ0.35〜0.7程度。前の余韻と次の出だしを足した時間でリズムを考える。明示の間は尊重。無言のカットはsecondsに実際の演技尺。人物はページ内で一貫した話者名。subjectの一人目は必ず発話者、位置と容貌も明示。発話者の目と口を大きく明瞭に見せ、発話前後は閉口。聞き手は喋らない。actionは画面内の具体的な演技を一つに絞る。 配役は、設定・台詞・外見・役柄から人物ごとに決める。各shotにvoiceGroupをfemale（女性声）/male（男性声）/unknown（不明）のいずれか、voiceProfileに年齢感・声の高さ・響き・速さを短い日本語で指定。女性声はAoede,Kore,Zephyr,Leda,Callirrhoe、男性声はPuck,Charon,Fenrir,Orus,Achird限定。役が冷静でも低音を強制しない。styleは場面ごとの感情。異なる人物は極力違う声。複数の人物が映るときは画面位置と髪型、服装を各人別に半角 | で区切ってsubjectに記載。';
const peers=s=>cuts.filter(c=>s.actor.trim()?c.actor.trim()===s.actor.trim():c===s);
let portraits=new Map();
let playingRequest=0, auditionBusy=false, sampleMode=true, loaded=false
const audio=$('previewVoice'),seek=$('scrub'),toggle=$('playSample')
const sampleText='おはよう。今日は、どんな一日になるかな。'
const stamp=t=>{const d=Math.round(t*10);return Math.floor(d/600)+':'+String(Math.floor(d/10)%60).padStart(2,'0')+'.'+d%10}
function updateSampleTime(){
 const t=loaded?audio.currentTime:0,n=loaded&&Number.isFinite(audio.duration)?audio.duration:0
 seek.disabled=!n;seek.max=n||1;seek.value=t
 seek.style.setProperty('--progress',(n?t/n*100:0)+'%')
 $('counter').textContent=stamp(t)+' / '+stamp(n)
 seek.setAttribute('aria-valuetext',stamp(t))
}
function paintPlayer(){
 const s=cuts[idx],active=loaded&&!audio.paused
 const ready=!!s&&!!colors[s.voiceGroup??voiceGroup(s.voice)]&&state.voicePreview
 $('voiceName').textContent='声の試聴　'+(ready?voiceRoute(routes(),s).voice:'')
 $('voiceDemo').disabled=!ready;$('listen').disabled=!ready||!s.line.trim()
 $('voiceDemo').setAttribute('aria-pressed',String(sampleMode));$('listen').setAttribute('aria-pressed',String(!sampleMode))
 toggle.disabled=!ready||auditionBusy||(!sampleMode&&!s.line.trim())
 toggle.setAttribute('aria-label',active?'一時停止':loaded?'再生':sampleMode?'例文で声を試聴':'この台詞を試聴')
 $('playIcon').setAttribute('d',active?'M6 4H10V20H6Z M14 4H18V20H14Z':'M7 4L20 12L7 20Z')
 $('voiceHint').textContent=!state.voicePreview?'試聴には新版のサーバーが必要です。':!ready?'声の区分を選んでください。':auditionBusy?'音声を準備中…':loaded?(sampleMode?sampleText:s.line):'初回生成時に課金。同じ音声は再利用します。'
 updateSampleTime()
}
function resetPlayer(demo){
 ++playingRequest;sampleMode=demo;loaded=false;audio.pause();audio.removeAttribute('src');audio.load();paintPlayer()
}
function options(s){
 const v=voiceRoute(routes(),s)
 $('roleProvider').value=s.voiceProvider||'inherit'
 $('aiVoiceLabel').hidden=v.provider!=='openai'
 $('openaiVoice').value=v.openaiVoice
 $('voice').parentElement.hidden=v.provider==='openai'
 $('roleSummary').textContent='同じ話者の全カットに適用　'+(v.provider==='openai'?'OpenAI Realtime':'Gemini TTS')+' / '+v.voice
 const group=s.voiceGroup??voiceGroup(s.voice)
 $('range').value=group
 $('voice').replaceChildren(...(colors[group]||[]).map(x=>new Option(x+' ・ '+timbre[x],x)))
 if(!colors[group])$('voice').add(new Option('区分を選択',s.voice))
 $('voice').value=s.voice;$('voice').disabled=!colors[group]
 $('profile').value=s.voiceProfile||''
 resetPlayer(sampleMode||!s.line.trim())
}
function syncVoice(s,patch){
 for(const c of peers(s))Object.assign(c,patch)
 options(s);changed()
}
$('range').onchange=()=>{const g=$('range').value;syncVoice(cuts[idx],{voiceGroup:g,voice:colors[g]?.[0]||cuts[idx].voice,voiceProfile:''})}
$('profile').oninput=()=>{for(const c of peers(cuts[idx]))c.voiceProfile=$('profile').value;if(!sampleMode)resetPlayer(false);changed()}
toggle.onclick=async()=>{
 const s=cuts[idx]
 if(!s||auditionBusy)return
 if(!audio.paused)return audio.pause()

 const request=++playingRequest
 try{
  if(!loaded){
   const shot=sampleMode?{...s,actor:'試聴',voiceProfile:'',line:sampleText,style:'自然な日本語で、普段の会話のように読みます。',box:[0,0,100,100],action:'preview',subject:'voice',seconds:4,seed:1}:{...s}
   const v=voiceRoute(routes(),s)
   if(!state.keys[v.provider])return say(v.provider+' 未接続。'+advice(v.provider,'未接続'))
   if(!confirm(v.provider+' / '+v.voice+' に台詞と演技指示を送信します。新規生成は有料です。試聴しますか？'))return
   auditionBusy=true;paintPlayer()
   const a=await api('voice',{...routes(),speechApproved:true,music:'',shots:[shot]})
   if(request!==playingRequest||s!==cuts[idx])return
   audio.src=a.audio;loaded=true
  }
  await audio.play()
 }catch(e){if(request===playingRequest){loaded=false;say(e.message.includes('自動切替')?e.message:e.message+' '+advice(voiceRoute(routes(),s).provider,e))}}
 finally{auditionBusy=false;paintPlayer()}
}
$('voiceDemo').onclick=()=>{if(!sampleMode)resetPlayer(true)}
$('listen').onclick=()=>{if(sampleMode)resetPlayer(false)}
seek.oninput=()=>{if(loaded)audio.currentTime=Number(seek.value)}
for(const k of ['play','pause','ended'])audio.addEventListener(k,paintPlayer)
for(const k of ['loadedmetadata','timeupdate','seeked'])audio.addEventListener(k,updateSampleTime)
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
 if(e.dataTransfer.files.length!==1||$('editor').disabled)return;
 e.preventDefault();e.stopPropagation();return addPortrait(e.dataTransfer.files[0])}
async function addPortrait(f){const s=cuts[idx];if(!s||!f)return;
 if(s.subject.includes('|')||!s.actor.trim())return say('一人の話者を選んでください');
 if(!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>12000000)return say('設定画は12MB以内の画像を指定してください');
 const bmp=await createImageBitmap(f),k=Math.min(1,1280/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
 c.width=Math.round(k*bmp.width);c.height=Math.round(k*bmp.height);
 if(Math.min(c.width,c.height)<40){bmp.close();return say('設定画が小さすぎます')}
 c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);bmp.close();
 portraits.set(s.actor.trim(),c);showSheet(cuts[idx]);changed()
};
function withRefs(p){
 const selected=cuts.filter(s=>s.referenceOnly!==true&&s.art&&s.art!=='raw'&&!s.subject.includes('|'));
 if(!selected.length||!p.shots.some(s=>selected.includes(s)))return p;
 const packed=document.createElement('canvas'),map=new Map();let y=0;
 for(const s of selected){
   const name=s.actor.trim()||s;if(map.has(name))continue;
   const c=sheet(s);if(!c)throw Error('人物資料を1点以上選んでください');
   map.set(name,{c,y});y+=c.height+8
 }
 const w=Math.max(...[...map.values()].map(o=>o.c.width));
 packed.width=p.width+w+8;packed.height=Math.max(p.height,y);
 if(packed.width*packed.height>36000000||packed.height>16000)throw Error('資料が大きすぎます。カットを分けてください');
 const ctx=packed.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,packed.width,packed.height);ctx.drawImage(img,0,0);
 for(const {c,y} of map.values())ctx.drawImage(c,p.width+8,y);
 const image=packed.toDataURL('image/jpeg',.97);if(image.length>31000000)throw Error('原稿と設定画の合計サイズを小さくしてください');
 return {...p,image,width:packed.width,height:packed.height,shots:p.shots.map(s=>{
  if(!selected.includes(s))return s;
  const {c,y}=map.get(s.actor.trim()||s);
  return {...s,panelBox:s.panelBox||s.box,box:[p.width+8,y,packed.width-w+c.width,y+c.height],subject:s.subject+'. The reference views show ONE and the same person. Draw this person once only. Preserve the distinctive eye shape, hair part and fine ink lines. Use a stable animation palette, crisp tapered outlines, solid two-tone cel shading and no printed texture.'}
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
 if(!allowed&&cuts[idx])cuts[idx].detail=false;
 $('timingHint').textContent=!voice?'無言の芝居は秒数で指定します。':$('art').value==='raw'?'漫画の直接参照では声を後から重ねます。口を合わせるにはアニメ原画を選択してください。':auto?'実際の音声に前後の間を足します。':'台詞が入りきらないときはカットを延長します。';
 const a=artRoute(routes(),{art:$('art').value,pvCard:cuts[idx]?.pvCard});$('reason').textContent=['適用 '+a,cuts[idx]?.reason,'画像API 最大 '+(a==='raw'?0:['nano','gpt'].includes(a)?1:2)+' 回'].filter(Boolean).join('　');
 $('paint').disabled=a==='raw';$('yaw').disabled=a!=='panorama';$('saturation').disabled=a==='raw'
}
$('paint').onclick=async()=>{

 const s=cuts[idx],p=draft();p.shots=[s];const rev=revision;
 if(!confirm('原画を送信して有料生成しますか？　'+needs({...p,shots:[{...s,line:''}]}).join('、')))return
 if(artRoute(p,s)==='stage'&&!confirm('前景に人物が含まれていないか確認してください。原画と前景の分離を開始しますか？'))return;
 $('paint').disabled=true;$('paint').textContent='原画を生成中…';
 try{const a=await api('art',withRefs(p));if(rev===revision&&a.image){$('still').src=a.image;$('still').hidden=false}}
 finally{$('paint').textContent='原画を生成・確認';artInfo()}
};
function changed(){
 drawLines();
 $('cost').textContent=cuts.length?cuts.length+' カット　'+(cuts.some(s=>s.line&&s.timing!=='manual')?'音声に合わせて尺を決定':'約 '+cuts.reduce((n,x)=>n+x.seconds,0).toFixed(1)+' 秒')+'　／　台詞 '+cuts.filter(s=>s.line.trim()).length+' 件　／　画像API 最大 '+cuts.map(s=>artRoute(routes(),s)).reduce((n,a)=>n+(a==='raw'?0:['nano','gpt'].includes(a)?1:2),0)+' 回':'';
 revision++;clearTimeout(timer);if(img.naturalWidth)timer=setTimeout(()=>syncDraft().catch(e=>say(e.message)),550)
}
async function syncDraft(){
 const p=draft();
 try{const packed=withRefs(p);if(packed!==p)p.renderRefs={width:packed.width,height:packed.height,image:packed.image,shots:packed.shots.map(x=>({box:x.box,panelBox:x.panelBox,subject:x.subject}))}}catch{p.invalidRefs=true}
 await api('draft',p)
}
function paint(box=cuts[idx]?.box){
 if(!img.naturalWidth)return;
 const a=pages[active];if(!a)return;
 ctx.drawImage(img,0,-a.y);
 if(!box||scenePage({box})!==active)return;
 const [x,y,r,b]=box;ctx.fillStyle='#11192780';ctx.fillRect(0,0,page.width,page.height);
 ctx.drawImage(img,x,y,r-x,b-y,x,y-a.y,r-x,b-y);ctx.lineWidth=Math.max(3,page.width/120);ctx.strokeStyle='#bafa42';ctx.strokeRect(x,y-a.y,r-x,b-y);
}
function edit(){
 thumbCuts($('thumbnailCut').value);
 idx=Math.min(Math.max(idx,0),Math.max(0,cuts.length-1));
 const s=cuts[idx];$('edit').hidden=!!(!s);$('empty').hidden=!!s;$('strip').replaceChildren();
 const overlay=s?.pvOverlay;
 $('pvOverlayControls').hidden=!overlay;
 if(overlay){
  $('pvPosition').value=overlay.position;
  $('pvPosition').disabled=overlay.role==='end';
  $('pvTreatment').value=overlay.treatment;
  $('pvLetteringFile').value='';
  $('pvLetteringInfo').textContent=s.pvLetteringImage?'このカットでは文字画像を使います。':'';
  $('pvLetteringRemove').hidden=!s.pvLetteringImage;
 }
 cuts.forEach((a,i)=>{
  const b=document.createElement('button'),c=document.createElement('canvas');c.width=91;c.height=62;
  const [x,y,r,d]=a.box,scale=Math.min(91/(r-x),62/(d-y)),w=(r-x)*scale,h=(d-y)*scale;
  c.getContext('2d').drawImage(img,x,y,r-x,d-y,(91-w)/2,(62-h)/2,w,h);
  b.append(c,document.createTextNode(String(i+1).padStart(2,'0')));b.onclick=()=>{idx=i;edit()};b.title=a.actor;b.className=i===idx?'active':'';$('strip').append(b)
 });
 if(s){renderSounds(s);options(s);showSheet(s);$('num').textContent='CUT '+String(idx+1).padStart(2,'0')+' / '+cuts.length;for(const k of fields)$(k).value=s[k]??({ambienceLevel:100,musicLevel:100,voiceSpace:'dry',animation:'auto',timing:'auto',lead:.18,tail:.24,speechMode:'drive',cue:.23,art:'raw',yaw:0,saturation:1.06}[k]??'');
 $('still').hidden=true;artInfo();
 const a=$('strip').children[idx];$('strip').scrollLeft=Math.max(0,a.offsetLeft-$('strip').offsetLeft-60)}
 showPage(s?scenePage(s):active);changed()
}
$('pvPosition').onchange=()=>{const overlay=cuts[idx]?.pvOverlay;if(overlay){overlay.position=$('pvPosition').value;changed()}};
$('pvTreatment').onchange=()=>{const overlay=cuts[idx]?.pvOverlay;if(overlay){overlay.treatment=$('pvTreatment').value;changed()}};
$('pvLetteringFile').onchange=()=>{
 const shot=cuts[idx],file=$('pvLetteringFile').files[0];
 if(!shot?.pvOverlay||!file)return;
 if(file.type!=='image/png'||file.size>2_000_000)return say('文字画像は2 MB以内の透過PNGを選んでください');
 const reader=new FileReader();
 reader.onload=()=>{if(cuts.includes(shot)){shot.pvLetteringImage=reader.result;edit()}};
 reader.onerror=()=>say('文字画像を読み込めません');
 reader.readAsDataURL(file);
};
$('pvLetteringRemove').onclick=()=>{if(cuts[idx]){delete cuts[idx].pvLetteringImage;edit()}};
function append(box){
 if(!img.naturalWidth)return say('先に原稿をドロップしてください');
 if(cuts.length>=24)return say('24カットまでです');
 const s=cuts[idx];
 const overlay=s?.pvOverlay;
 cuts.push({...s,pvCard:undefined,pvLogoImage:undefined,pvLetteringImage:undefined,
  pvOverlay:overlay?{position:overlay.position,treatment:overlay.treatment}:undefined,label:'カット',detail:false,screenText:'',motionAction:'',actor:s?.actor||'主人公',voiceProvider:s?.voiceProvider,openaiVoice:s?.openaiVoice,voiceProfile:s?.voiceProfile,voice:s?.voice||'Aoede',voiceGroup:s?(s.voiceGroup??voiceGroup(s.voice)):'unknown',line:'',style:'自然な日本語の会話',seconds:5,subject:s?.subject||'the main character in the picture, matching hair, face and costume',action:'The character turns to the side, speaks softly, then smiles. Hair follows through.',page:active+1,box:box||[0,pages[active].y,page.width,pages[active].y+page.height],seed:Math.floor(Math.random()*1e9)});idx=cuts.length-1;edit()
}
function position(e){const r=page.getBoundingClientRect();return [Math.round(Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))*page.width),pages[active].y+Math.round(Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))*page.height)]}
function rect(e){const [x,y]=origin,[r,b]=position(e);return [Math.min(x,r),Math.min(y,b),Math.max(x,r),Math.max(y,b)]}
page.onpointerdown=e=>{if($('editor').disabled)return;page.setPointerCapture(e.pointerId);origin=position(e)};
page.onpointermove=e=>{if(origin)paint(rect(e))};page.onpointercancel=()=>{origin=null;paint()};
page.onpointerup=e=>{if(!origin)return;const a=rect(e);origin=null;if(a[2]-a[0]<40||a[3]-a[1]<40){paint();return say('一辺40px以上で囲んでください')}
 if(!cuts.length)append(a);else{cuts[idx].box=a;cuts[idx].page=active+1;edit()}};
async function load(p){
 if((cuts.length||img.naturalWidth)&&!confirm('現在の原稿とカット編集を置き換えますか？'))return;
 const tmp=new Image();tmp.src=p.image;await tmp.decode();if(tmp.naturalWidth*tmp.naturalHeight>36000000)throw Error('原稿を縮小してください');
 const width=tmp.naturalWidth,height=tmp.naturalHeight;
 const parts=p.pages||[{name:'原稿',width,height,y:0}],ids=p.pageOrder||parts.map((_,i)=>i+1);
 validatePages({pages:parts,width,height});
 if(!Array.isArray(ids)||ids.length!==parts.length||parts.some((a,i)=>!ids.includes(i+1)))throw Error('読順を確認してください');
 const originalWidth=Math.max(...parts.map(a=>a.width));
 const packed=s=>s.box[0]>=originalWidth&&s.box[2]<=width&&s.box[1]>=0&&s.box[3]<=height
  &&s.box[2]>s.box[0]&&s.box[3]>s.box[1]&&Array.isArray(s.panelBox)&&s.panelBox.length===4&&s.panelBox.every(Number.isInteger);
 const hasPackedShots=(p.shots||[]).some(packed);
 const restoredPortraits=new Map(Object.entries(p.portraits||{}));
 const restoredShots=(p.shots||[]).map(s=>{
  if(!packed(s))return s;
  const {box:[x,y,r,b],panelBox,subject,actor,...shot}=s;
  if(actor&&!restoredPortraits.has(actor)){
   const portrait=document.createElement('canvas'),scale=Math.min(1,Math.sqrt(1800000/((r-x)*(b-y))));
   portrait.width=Math.max(1,Math.floor((r-x)*scale));portrait.height=Math.max(1,Math.floor((b-y)*scale));
   portrait.getContext('2d').drawImage(tmp,x,y,r-x,b-y,0,0,portrait.width,portrait.height);
   restoredPortraits.set(actor,portrait.toDataURL('image/jpeg',.97));
  }
  return {...shot,actor,box:panelBox,subject:String(subject??'').split('. The reference views show ONE and the same person.')[0]};
 });
 if(restoredShots.some(({box:[x,y,r,b]})=>!parts.some(a=>x>=0&&r<=a.width&&y>=a.y&&b<=a.y+a.height&&r-x>=40&&b-y>=40)))throw Error('範囲がページ外です');
 if(hasPackedShots){
  const original=document.createElement('canvas');
  original.width=originalWidth;original.height=Math.max(...parts.map(a=>a.y+a.height));
  original.getContext('2d').drawImage(tmp,0,0);
  img.src=original.toDataURL('image/jpeg',.97);
 }else img.src=p.image;
 await img.decode();captionRaised=p.captionRaised===true;pages=parts;pageOrder=ids;fixedOrder=p.fixedOrder??true;active=ids[0]-1;materials=[];
 restoreStoryMotion(p);
 $('sourceDialogue').value=typeof p.sourceDialogue==='string'?p.sourceDialogue.slice(0,1600):'';
 automaticReady=false;
 trailerLogo=undefined;
 if($('pvLogoStatus'))$('pvLogoStatus').textContent=p.shots?.some(s=>s.pvLogoImage)?'保存済みロゴ':'';
 const trailer=p.productionMode==='trailer'||p.shots?.some(shot=>shot.pvCard||shot.pvOverlay);
 $('productionMode').value=trailer?'trailer':'manga';
 $('productionMode').onchange();refreshRoutes();
 if(!trailer&&(p.shots?.length||p.format==='furu-studio-1'))$('method').value='manual';
 mode()

 $('blank').hidden=true;page.hidden=false;$('tip').textContent='ドラッグで選択中のカット範囲を変更。＋ カットで次の範囲を追加できます。';
 portraits.clear();
 for(const [k,url] of restoredPortraits){
  if(!/^data:image\/(png|jpeg|webp);base64,/.test(url))throw Error('設定画の形式を確認してください');
  const photo=new Image();photo.src=url;await photo.decode();if(photo.width*photo.height>2000000)throw Error('設定画が大きすぎます');portraits.set(k,photo)
 }
 $('seEnabled').checked=p.seEnabled!==false;seState();idx=0;cuts=restoredShots;$('title').value=p.title||'';restoreCredits(p);if(p.music)$('music').value=p.music;edit();return true
}
$('export').onclick=()=>{
 if(!img.naturalWidth)return say('先に原稿を読み込んでください');
 const a=document.createElement('a');const blob=new Blob([JSON.stringify({...draft(),portraits:Object.fromEntries([...portraits].map(([k,c])=>[k,c.src||c.toDataURL()])),note:$('note').value,pace:$('pace').value,format:'furu-studio-1'})],{type:'application/json'});if(blob.size>32*1024*1024)return say('編集データが32MBを超えました。設定画を小さくしてください');a.href=URL.createObjectURL(blob);a.download='storyboard.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
};
$('recent').onclick=async()=>{
 const {project:p,movie}=await api('restore')
 if(await load(p)){
  $('stable').checked=p.stabilize!==false;$('quality').value=p.quality||'preview720';$('subs').checked=p.subtitles!==false
  $('bgm').checked=!!p.music;$('three').checked=!!p.blender;syncCredits();changed()
  mediaSource(movie);if(movie){
   const link=document.createElement('a');link.href=movie;link.textContent='保存済みの動画を見る';link.target='_blank';link.rel='noopener'
   const saveKit=document.createElement('button'),msg=document.createElement('span');
   saveKit.type='button';saveKit.textContent='この動画と資料を保存';
   saveKit.onclick=()=>saveKitFor(movie.split('/').pop(),saveKit,msg);
   $('orderInfo').append('　',link,'　',saveKit,msg)
  }
 }
}
async function read(f){
 if(f?.name.toLowerCase().endsWith('.json')&&f.size<=32*1024*1024){
  let p;try{p=JSON.parse(await f.text())}catch{return say('編集データを読み取れません')}
  if(p.format!=='furu-studio-1'||!/^data:image\/(png|jpeg|webp);base64,/.test(p.image)||!Array.isArray(p.shots)||p.shots.length>24||p.shots.some(s=>!s||!Array.isArray(s.box)||s.box.length!==4||!s.box.every(Number.isInteger)||!Number.isFinite(s.seconds)||typeof s.line!=='string'||!state.voices.includes(s.voice)))return say('このアプリで保存した編集JSONを指定してください');
  validateFinish(p.finish);
  if(await load(p)){ $('note').value=p.note||'';$('pace').value=p.pace==='full'?'full':'fast';$('stable').checked=p.stabilize!==false;$('quality').value=p.quality||'preview720';$('subs').checked=p.subtitles!==false;$('bgm').checked=!!p.music;$('three').checked=!!p.blender;restoreCredits(p);changed() }
  return
 }
 if(!f||!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>22e6)return say('22MB以下のPNG・JPG・WebPを1枚指定してください');
 const r=new FileReader();r.onload=()=>load({...routes(),image:r.result});r.readAsDataURL(f)
}
let automaticReady=false,submitting=false;
let pages=[],pageOrder=[],active=0,fixedOrder=false,materials=[],loading=false;
function mode(){
 const m=$('method').value, auto=m==='auto',lock=(auto&&!automaticReady)||planning;
 $('editor').disabled=lock;$('editor').inert=lock;
 $('direction').disabled=auto||planning||m==='manual';
 const preview=$('productionMode').value==='trailer'||m==='category'&&$('format').value===trailerFormat;
 $('note').disabled=m!=='text'&&!preview; $('format').disabled=$('genre').disabled=m!=='category';
 $('sourceDialogueField').hidden=preview||(m!=='category'&&!$('sourceDialogue').value);
 $('sourceDialogue').disabled=planning;
 $('storyMovement').disabled=planning;
 $('auto').hidden=false;$('method').disabled=planning;
 $('drop').classList.toggle('locked',lock);$('assets').inert=planning;
 if(!planning)$('auto').textContent=auto?(automaticReady?'シナリオを作り直す':'①　シナリオ自動作成'):m==='manual'?'漫画から台本を自動解析':'指示に沿ってシナリオを解析';
 $('reviewHint').textContent=cuts.some(s=>s.pvCard||s.pvOverlay)?'映像に重ねる文字とナレーションを確認できます。締めの一言も作品に合わせて編集できます。':auto?(automaticReady?'設定済みです。このまま動画を作成できます。変更したいときは下のカットや設定を編集してください。':'原稿を入れて「シナリオ自動作成」を押すと、声・動き・BGM・効果音・書き出しをまとめて設定します。'):'行を選んで演技や台詞を編集できます。'
 $('make').textContent=auto?'②　動画作成':'動画作成'
 const place=auto?$('quickRender'):$('normalRender')
 place.append($('renderAction'))
 $('renderAction').hidden=auto&&!automaticReady
 $('quickRender').hidden=!auto||!automaticReady
}
$('method').onchange=()=>{mode();showAssets();changed()};
const productionMode=$('productionMode');
let manuscriptDirection;
productionMode.onchange=event=>{
 const value=productionMode.value,short=value==='short',mv=value==='mv'||short,trailer=value==='trailer';
 $('storyWorkspace').hidden=mv;$('mvWorkspace').hidden=!mv;
 document.dispatchEvent(new CustomEvent('studio-production-mode',{detail:value}));
 if($('pvLogoField'))$('pvLogoField').hidden=!trailer;
 $('productionHeading').textContent=short?'縦型ショートを作る':mv?'曲に映像を合わせる':trailer?'見せ場から予告編を作る':'漫画をアニメに';
 for(const id of ['storyMethod','storyFormat','storyPace'])$(id).hidden=trailer;
 if(trailer&&$('format').value!==trailerFormat){
  manuscriptDirection=[$('method').value,$('format').value];
  $('method').value='category';$('format').value=trailerFormat;
 }else if(!trailer&&!mv&&$('format').value===trailerFormat){
  const [method,format]=manuscriptDirection||['auto',$('format').options[0].value];
  $('method').value=method;$('format').value=format;
 }
 if(!mv){mode();showAssets()}
 if(!event?.fromStudio)void api('production-mode',{value}).catch(error=>say(error.message));
};
for(const k of ['genre','format','pace'])$(k).onchange=()=>{mode();changed()}
$('sourceDialogue').oninput=changed;
for(const id of Object.values(storyMotion))$(id).oninput=changed;
function instructions(){
 const m=$('method').value
 const text=m==='text'?$('note').value:m==='category'?categoryDirection($('genre').value,$('format').value):''
 if($('productionMode').value==='trailer'||m==='category'&&$('format').value===trailerFormat)
  return [trailerDirection,text,$('note').value,'作品名と署名が原稿にある場合は正確に書き、不明なら空欄。'].join(' ');
 const transcript=$('sourceDialogue').value.trim();
 const reference=transcript?'原稿から確認済みの音声台詞です。各行を読順どおり1発話として必ず逐語で採用し、全行の件数を照合してください。［語り］付きは印を発声せず speechMode=off。その他の台詞は追加しないでください。\n'+transcript+'\n':'';
 return [pagePrompt({pages,pageOrder,fixedOrder,height:img.naturalHeight}),text,reference,m==='auto'||m==='manual'?'物語に合わせて尺とカット数を選ぶ。':$('pace').value==='full'?'丁寧に反応も描く。':'短くテンポよく。全台詞は維持。',castPrompt].join(' ')
}
function scenePage(s){
 if(!s)return active
 const y=(s.box[1]+s.box[3])/2
 return pages.findIndex(a=>a.y<=y&&y<a.y+a.height)
}
function drawLines(){
 $('lines').replaceChildren()
 cuts.forEach((s,i)=>{
  const b=document.createElement('button'),pos=pageOrder.indexOf(scenePage(s)+1)
  b.textContent='P'+(pos+1)+'　'+(i+1)+'　'+(s.line?s.actor+'「'+s.line+'」':'［'+(s.screenText||s.label||'無言')+'］')
  b.className=idx===i?'active':'';b.onclick=()=>{idx=i;edit()};$('lines').append(b)
 })
}
function showPage(i){
 const a=pages[i];if(!a)return
 active=i;if(page.width!==a.width)page.width=a.width;if(page.height!==a.height)page.height=a.height
 paint();showAssets()
}
function small(text,fn,disabled=false){
 const b=document.createElement('button');b.textContent=text;b.onclick=fn;b.disabled=disabled;return b
}
function showAssets(){
 const list=$('assets');list.replaceChildren()
 pageOrder.forEach((id,pos)=>{
  const row=document.createElement('div'),span=document.createElement('span')
  span.textContent=pages[id-1].name
  const b=small('P'+(pos+1),()=>showPage(id-1));if(active===id-1)b.className='active'
  const move=d=>{
   const j=pos+d;[pageOrder[j],pageOrder[pos]]=[id,pageOrder[j]];fixedOrder=true
   if(cuts.length){const selected=cuts[idx];cuts.sort((a,b)=>pageOrder.indexOf(scenePage(a)+1)-pageOrder.indexOf(scenePage(b)+1));idx=cuts.indexOf(selected);edit()}
   showPage(id-1);changed()
  }
  row.append(b,span,small('↑',()=>move(-1),pos===0||$('editor').disabled),small('↓',()=>move(1),pos===pages.length-1||$('editor').disabled));list.append(row)
 })
 $('orderInfo').textContent=!pages.length?'':pages.length+'ページ ・ '+(fixedOrder?'指定順またはファイル番号順':cuts.length?'原稿の内容から推定した順':'解析で内容から読順を判定')
 materials.forEach(m=>{
  const row=document.createElement('div'),span=document.createElement('span');span.textContent=m.name+'  ／ '+m.info
  row.append(span)
  if(m.text)row.append(small('自由入力に追加',()=>{$('note').value+=($('note').value?'\n':'')+m.text;changed()},$('method').value!=='text'))
  if(m.file&&m.picture)row.append(small('選択中の人物資料にする',()=>addPortrait(m.file),!cuts[idx]||$('editor').disabled))
  list.append(row)
 })
}
async function loadImage(f){
 const im=new Image();im.src=URL.createObjectURL(f)
 try{await im.decode();if(im.width*im.height>36000000||Math.min(im.width,im.height)<40)throw Error('大きさを確認');return im}finally{URL.revokeObjectURL(im.src)}
}
async function collect(input){
 if(loading||planning||dialog.open)return say('処理後にドロップしてください')
 loading=true
 try{
 const files=Array.from(input),pictures=[],other=[]
 if(files.length===1&&files[0].name.toLowerCase().endsWith('.json')&&files[0].size<=32*1024*1024){
   let saved=false;try{saved=JSON.parse(await files[0].text()).format==='furu-studio-1'}catch{}
   if(saved)return await read(files[0])
 }
 for(const f of files){
  const name=f.name
  if(/^image\/(png|jpeg|webp|avif|bmp|gif)$/.test(f.type)||/\.(png|jpe?g|webp|avif|bmp|gif)$/i.test(name)){
    if(f.size<=32*1024*1024)try{
      if(/設定画|キャラシート|character[_ -]?sheet/i.test(name)){other.push({name,file:f,picture:true,info:'人物資料'});continue}
      const picture=await loadImage(f);pictures.push({picture,name,width:picture.width,height:picture.height});continue
    }catch{}
    other.push({name,info:'保留（画像形式・容量を確認）'});continue
  }
  if(/\.(txt|md|csv|srt)$/i.test(name)&&f.size<=64000)other.push({name,text:await f.text(),info:'メモ・未送信'})
  else other.push({name,info:'保留・未送信'})
 }
 if(!pictures.length){materials.push(...other);showAssets();return}
 const {numeric,items}=ordered(pictures),board=layout(items),c=document.createElement('canvas')
 c.width=board.width;c.height=board.height
 const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height)
 items.forEach(({picture},i)=>{const a=board.pages[i];g.drawImage(picture,0,a.y,a.width,a.height)})
 const image=c.toDataURL('image/jpeg',.97)
 if(!image.startsWith('data:image/jpeg')||image.length>30000000)throw Error('画像が大きすぎます。ページを分けてください')
 if(await load({...routes(),...board,image,fixedOrder:numeric||items.length===1})){
   materials=other;showAssets()
 }
 }finally{loading=false}
}
document.ondragover=e=>e.preventDefault()
document.ondrop=e=>{e.preventDefault();collect(e.dataTransfer.files)}
document.onpaste=e=>{if(e.clipboardData.files.length&&!dialog.open){e.preventDefault();collect(e.clipboardData.files)}}
mode()

$('actor').onchange=()=>{
 const s=cuts[idx],other=peers(s).find(c=>c!==s);
 if(other)syncVoice(s,{voiceProvider:other.voiceProvider,openaiVoice:other.openaiVoice,voice:other.voice,voiceProfile:other.voiceProfile,voiceGroup:other.voiceGroup??voiceGroup(other.voice)});
 else if(automaticReady&&$('method').value==='auto')changed();
 else {s.style=$('style').value='自然な日本語の会話';syncVoice(s,{voiceProfile:'',voiceGroup:'unknown'})}
};
$('sample').onclick=async()=>{
 const p=await api('sample');if(p.image.startsWith('data:image/png;base64,/9j/'))p.image=p.image.replace('image/png','image/jpeg')
 if(await load(p)){
  $('quality').value=p.quality||'anime1080';$('stable').checked=p.stabilize!==false;$('subs').checked=p.subtitles!==false;$('bgm').checked=!!p.music;$('three').checked=!!p.blender;restoreCredits(p);changed()
 }
};
$('add').onclick=()=>append();$('remove').onclick=()=>{cuts.splice(idx,1);edit()};
for(const [id,k]of [['prev',-1],['next',1]])$(id).onclick=()=>{if(cuts[idx+k]){[cuts[idx],cuts[idx+k]]=[cuts[idx+k],cuts[idx]];idx+=k;edit()}};
$('detail').onchange=()=>{cuts[idx].detail=$('detail').checked;$('still').hidden=true;changed()};
for(const k of fields)$(k).oninput=()=>{if(k==='voice')return syncVoice(cuts[idx],{voice:$(k).value,voiceGroup:voiceGroup($(k).value)});cuts[idx][k]=['ambienceLevel','musicLevel','seed','seconds','yaw','saturation','cue','lead','tail'].includes(k)?Number($(k).value):$(k).value;if(['actor','subject'].includes(k))showSheet(cuts[idx]);if(k==='line'||k==='style')options(cuts[idx]);$('still').hidden=true;artInfo();changed()};
function renderSounds(s){
 const list=$('fxList')
 list.replaceChildren()
 const rows=s.events??(s.fx||[]).map(kind=>({kind,percent:30,gain:100,pan:0}))
 $('oldFx').hidden=!s.fx?.length||s.events!==undefined
 const save=(rebuild=false)=>{s.events=rows;delete s.fx;$('oldFx').hidden=true;if(rebuild)renderSounds(s);changed()}
 const add=$('addFx');add.disabled=rows.length>=24
 add.onclick=()=>{if(rows.length>=24)return;rows.push({kind:$('effect').value,percent:35,gain:100,pan:0});save(true)}
 $('guessFx').onclick=()=>{s.events=suggestSounds(s);delete s.fx;renderSounds(s);changed()}
 $('clearFx').onclick=()=>{s.events=[];delete s.fx;renderSounds(s);changed()}
 rows.forEach((e,i)=>{
   const row=document.createElement('div');row.className='seRow'
   const del=document.createElement('button');del.type='button';del.textContent='削除'
   const title=document.createElement('strong');title.textContent=(i+1)+'　'+(sounds[e.kind]||'不明')
   del.setAttribute('aria-label',title.textContent+'を削除')
   del.onclick=()=>{rows.splice(i,1);save(true)}
   row.append(title,del)
   for(const [key,caption,min,max,step,fallback] of [e.at!==undefined?['at','開始秒',0,60,.01,0]:['percent','位置 ％',0,99,1,35],['gain','音量 ％',0,200,1,100],['pan','左右',-100,100,1,0]]){
     const l=document.createElement('label'),el=document.createElement('input')
     l.textContent=caption;Object.assign(el,{type:'number',min,max,step,value:e[key]??fallback})
     el.onchange=()=>{if(!el.value||!el.checkValidity()){el.value=e[key]??fallback;return}e[key]=el.valueAsNumber;save()}
     l.append(el);row.append(l)
   }
   list.append(row)
 })
}
$('effect').replaceChildren(...Object.entries(sounds).map(([k,v])=>new Option(v,k)))
function seState(){$('seTools').disabled=!$('seEnabled').checked;$('seStatus').textContent=$('seEnabled').checked?'カットごとに効果音と環境音を調整できます。':'効果音と環境音は出力しません。設定は残ります。'}
$('seEnabled').oninput=()=>{seState();changed()}
seState()

const creditFields={showTitle:['title','three'],showAuthor:['author'],showWatermark:['watermark'],showFooter:['footer1','footer2']};
const creditText=['author','watermark','footer1','footer2'];
function credits(){
 const p={thumbnailCut:Number($('thumbnailCut').value)||1};
 for(const k of Object.keys(creditFields))p[k]=$(k).checked;
 for(const k of creditText)p[k]=$(k).value;
 return p
}
function markHint(){
 const show=$('showWatermark').checked&&$('watermark').value.trim()
 $('markHint').textContent=show?'MP4の最後の'+$('markTime').value+'秒間、'+($('markSide').value==='left'?'左下':'右下')+'に表示。位置と秒数は「詳細調整」で変更できます。':'動画末尾には表示されません。'
 $('copyMark').disabled=!$('watermark').value.trim()
}
$('copyMark').onclick=()=>{
 $('footer2').value=$('watermark').value;$('showFooter').checked=true;syncCredits();changed()
}
for(const k of ['markTime','markSide'])$(k).addEventListener('input',markHint)
function syncCredits(){
 markHint();
 syncFinish();
 for(const [key,fields] of Object.entries(creditFields))for(const id of fields)$(id).disabled=!$(key).checked;
}
function thumbCuts(value){
 const e=$('thumbnailCut'),n=Math.max(1,cuts.length);
 e.replaceChildren(...Array.from({length:n},(_,i)=>new Option('カット '+(i+1),String(i+1))));
 e.value=String(Math.max(1,Math.min(Number(value)||1,n)))
}
function restoreCredits(p){
 const settings={...matchProviders(p,state?.keys)}
 const selected=scenarioModels[p.scenarioModel]
 settings.scenarioModel=selected&&(!singleProvider(state?.keys)||state.keys[selected.provider])?p.scenarioModel:scenarioRoute({aiMode:settings.aiMode},state?.keys).model
 for(const id of routeIds)$(id).value=settings[id]??({videoProvider:'h3',videoUpscale:'anime',aiMode:'standard',voiceProvider:'gemini',artProvider:'original'})[id]
 for(const k of ['soundtrack','effectsTrack']){delete tracks[k];if(p[k])tracks[k]=p[k]}
 refreshRoutes()
 $('musicEngine').value=p.musicEngine||'step'
 $('repair').checked=p.repair!==false
 for(const [k,v] of Object.entries(normalizeChecks(p.checks)))$('review-'+k).checked=v
 restoreFinish(p);
 for(const k of Object.keys(creditFields))$(k).checked=k==='showTitle'?p[k]!==false:p[k]===true;
 for(const k of creditText)$(k).value=p[k]??$(k).defaultValue;
 thumbCuts(p.thumbnailCut);syncCredits()
}
for(const k of ['note','music','title',...Object.keys(creditFields),...creditText,'thumbnailCut','subs','bgm','three','quality','stable'])$(k).oninput=()=>{syncCredits();changed()};
$('change').onclick=()=>{cuts[idx].seed=Math.floor(Math.random()*1e9);changed();say('次回はこのカットを新しく生成します')};

function kitOptions(){
 return {kit:$('kitAuto').checked,kitBrief:$('kitBrief').value.trim()}
}
$('kitAuto').onchange=()=>{$('kitMode').textContent=$('kitAuto').checked?'自動保存オン':'自動保存オフ'};
function kitLabel(kit){
 return kit?.failed?'動画は完成しました。資料は未保存です。変更希望と空き容量を確認し、保存だけやり直せます。':
 kit?'ダウンロード ／ '+kit.name+'　動画・TXT '+kit.texts+'本・画像 '+kit.images+'枚':'変更希望を入力して、完成済みの動画と資料を保存できます。';
}
async function saveKitFor(id,btn,report){
 btn.disabled=true;report.textContent='資料を準備しています…';
 try{const result=await api('prompt-kit',{id,confirmed:true,kitBrief:kitOptions().kitBrief});report.textContent=kitLabel(result)}
 catch(e){report.textContent=e.message}
 finally{btn.disabled=false}
}
let shownKit='';
function showKit(t){
 const ready=!!t.url&&!t.busy&&!t.error;
 $('kitResult').hidden=!ready;
 if(!ready){shownKit='';return}
 const key=t.id+JSON.stringify(t.kit);
 if(key===shownKit)return;
 shownKit=key;$('kitStatus').textContent=kitLabel(t.kit);
 $('kitSave').textContent=t.kit?.failed?'動画と資料の保存を再試行':'動画と資料を別フォルダーに保存';
 $('kitSave').onclick=()=>saveKitFor(t.id,$('kitSave'),$('kitStatus'));
}
function outputSelection(){
 return [$('outMP4').checked?'movie':null,$('outPNG').checked?'thumbnail':null].filter(Boolean)
}
function updateDownloadHint(){
 const labels=outputSelection().map(k=>k==='movie'?'MP4':'PNG')
 $('outHint').textContent=labels.length?labels.join(' と ')+' を保存します。同名ファイルには連番を付けます。':'自動保存はオフです。完成後に保存ボタンから選べます。'
}
$('outMP4').onchange=$('outPNG').onchange=updateDownloadHint
updateDownloadHint()
let storyBackground;
function syncStoryBackground(){
 const number=storyBackground?cuts.indexOf(storyBackground.target)+1:0;
 if(!number)storyBackground=null;
 $('storyBackgroundStatus').hidden=$('storyBackgroundClear').hidden=!number;
 if(number)$('storyBackgroundStatus').textContent='カット '+number+' の映像を描画済み3D背景に差し替えます';
}
$('storyBackgroundClear').onclick=()=>{storyBackground=null;syncStoryBackground()};
document.addEventListener('studio-background-shot',({detail})=>{
 const target=cuts[idx];
 if(!target||target.pvCard)return say('漫画または予告の台本で背景に置き換えるカットを選択してください');
 if(detail.vertical||Math.ceil(target.seconds*24)!==detail.frames||
    detail.resolution!==($('quality').value==='anime1080'?1080:720))
   return say('選んだカットと同じ長さ・画質の横型背景を描画してください');
 if(!confirm('カット '+(idx+1)+' の映像を3D背景に差し替えますか？ 音声と字幕は台本に従います。'))return;
 storyBackground={detail,target};
 $('storySceneRun').value='';
 syncStoryBackground();
 $('storyBackgroundStatus').scrollIntoView({block:'center'});
});
async function request(single,auto=false){
 syncStoryBackground();
 const sceneRunId=single||auto?'':$('storySceneRun').value.trim();
 const background=!single&&!auto&&storyBackground?
  {runId:storyBackground.detail.runId,cutId:storyBackground.detail.cutId,shot:cuts.indexOf(storyBackground.target)+1}:null;
 if(sceneRunId&&background)return say('描画IDかカットへの背景指定の一方を選んでください');
 if(!img.naturalWidth||loading||planning)return say('原稿の読み込みを確認してください');
 if(state.generationAllowed===false)return say('現在の接続では生成が許可されていません。');
 const route=scenarioRoute(routes(),state.keys);
 if(auto&&!state.keys[route.provider])return say(route.label+' 未接続。'+advice('plan','未接続'));
 if(!auto&&$('finishFields').querySelector(':invalid')){$('fine').open=true;q('#finishFields :invalid').reportValidity();return}
 if(!auto&&$('editor').disabled)return say('シナリオを確認してください');
 if(!auto&&$('showTitle').checked&&$('three').checked&&!$('title').value.trim())return say('立体タイトルを入力してください');
 const p=draft();
 const preview=auto&&($('productionMode').value==='trailer'||$('method').value==='category'&&$('format').value===trailerFormat);
 if(preview){$('method').value='category';$('format').value=trailerFormat}
 const previewDraft=p.shots.some(s=>s.pvCard||s.pvOverlay);
 if(!auto&&previewDraft!==($('productionMode').value==='trailer'))
  return say(previewDraft?'制作モードで「予告編・作品PV」を選んでください':'予告編のシナリオを作成してから書き出してください');
 if(!auto&&!previewDraft){const mismatch=dialogueMismatch(p.sourceDialogue,p.shots);if(mismatch)return say(mismatch)}
 if(single){p.shots=[cuts[idx]];p.thumbnailCut=1}
 if(!auto&&p.shots.some(s=>s.line&&s.voiceGroup==='unknown'))return say('声の区分を選択してください');
 if(!auto&&!single&&!previewDraft&&pages.some((_,i)=>!cuts.some(s=>scenePage(s)===i))&&!confirm('カットがないページがあります。対象外として続けますか？'))return;
 if(!auto&&p.shots.length&&!confirm([costNote(background?{...p,sceneCuts:p.shots.map((s,i)=>i+1===background.shot)}:p),single?'選択カットを生成':'シナリオを確認して生成開始',p.showTitle?p.title:'題名なし',p.showAuthor?p.author:'作者表示なし',p.showWatermark?p.watermark:'透かしなし',...(sceneRunId?['使う3D描画 '+sceneRunId]:[]),...(background?['カット '+background.shot+' の映像を背景に差し替え']:[]),...p.shots.map((s,i)=>(i+1)+'　'+s.actor+'　'+(s.line||s.screenText||'無言')),'使用するAPIに原稿・指示・台詞を送信します。生成を開始しますか？'].join('\n')))return;
 if(!auto&&!p.shots.length)return say('先にカットを作成してください');
 if(auto){
  if(!confirm('台本作成のため原稿と指示を'+route.label+'に送信します。API利用料がかかります。続けますか？'))return;
  if(cuts.length&&!confirm('解析結果で現在のカットを置き換えますか？'))return;
  planningLabel=route.label;planning=true;planningStarted=Date.now();showOperation();mode();$('auto').textContent=route.label+' が原稿を読んでいます…';const rev=revision;
  try{const response=await api('plan',{scenarioModel:route.model,...readStoryMotion(),automatic:$('method').value==='auto',image:p.image,note:p.note,width:p.width,height:p.height,
    ...(preview?{presentation:'trailer'}:{pages,pageOrder,fixedOrder})});
   const a=preview?{...response,shots:trailerStoryboard(response,p)}:readingOrder(response,p);
   if(preview&&trailerLogo)a.shots.at(-1).pvLogoImage=trailerLogo;
   if(rev!==revision&&!confirm('編集中の内容を解析結果に置き換えますか？'))return;
   automaticReady=$('method').value==='auto'
   idx=0;cuts=a.shots;pageOrder=a.pageOrder||pageOrder
   if(automaticReady){
    $('stable').checked=a.stabilize;$('subs').checked=a.subtitles;$('bgm').checked=!!a.music
    $('seEnabled').checked=a.seEnabled;seState();$('quality').value=a.quality;$('three').checked=a.blender
    restoreCredits({...a,...routes(),musicEngine:p.musicEngine,showAuthor:p.showAuthor,author:p.author||a.author||'',showWatermark:p.showWatermark,watermark:p.watermark})
   }else{
    $('method').value='manual';$('author').value=p.author||a.author||''
   }
   $('title').value=(preview&&p.title)||a.title||'';$('music').value=a.music;
   if(preview){$('bgm').checked=true;$('subs').checked=true}
   edit();if(preview){$('thumbnailCut').value='2';changed()}
   $('reviewHint').scrollIntoView({block:'center'})
   const mismatch=preview?'':dialogueMismatch(p.sourceDialogue,cuts);if(mismatch)say(mismatch);
  }finally{planning=false;planningStarted=0;showOperation();mode();showAssets()}
 }else{
  if(submitting||state.task.busy||state.setup.busy)return
  submitting=true;showOperation();$('make').disabled=$('try').disabled=true
  try{await api('render',{...withRefs(p),speechApproved:true,videoProvider:$('videoProvider').value,videoUpscale:$('videoUpscale').value,...(sceneRunId?{sceneRunId}:{}),...(background?{background}:{}),...kitOptions(),downloads:single?[]:outputSelection()});await poll();$('result').scrollIntoView({behavior:'smooth'})}
  finally{submitting=false;showOperation()}
 }
}
$('make').onclick=()=>request(false);$('try').onclick=()=>request(true);$('auto').onclick=()=>request(false,true);
$('connect').onclick=async()=>{const p={openai:$('oa').value,gemini:$('gm').value,muse:$('metaKey').value};$('oa').value=$('gm').value=$('metaKey').value='';await api('keys',p);await poll();say($('keys').textContent)};
$('reset').onclick=async()=>{await api('clear');await poll();say('キーを消去しました')};
$('setup').onclick=settings;$('close').onclick=()=>dialog.close();$('pause').onclick=async()=>{await api('pause');say('通信の区切りで停止します')};
async function installGroup(group){
 const license=group.includes('Flash')||group==='YuE2'
 if(group==='YuE2'&&!confirm('高音質用のACE MusicとYuE2（モデル約18.4 GB）を取得します。ACE Musicの利用条件を確認して同意し、専用環境へ導入しますか？'))return
 if(license&&group!=='YuE2'&&!confirm('ACE Music v1 Flash の利用規約と用途制限を確認し、同意して公式CLIとモデルを取得しますか？\nhttps://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE'))return
 await api('install',{group,confirm:true,license});
 refresh=true;
 await poll();
 if(dialog.open)$('meter').scrollIntoView({block:'center'})
}
function display3dTools(info){
 const box=$('threeTools');
 box.replaceChildren();
 const heading=document.createElement('h3');
 heading.textContent='3D制作ツール（任意）';
 const status=document.createElement('p');
 status.setAttribute('role','status');
 status.textContent=info?.supported?'Blenderと拡張ツールの導入状況':'この環境では3D制作ツールを管理できません';
 box.append(heading,status);
 if(!info?.supported)return;
 const rows=[info.blender,...(info.sources??[])].filter(Boolean);
 const busy=state.setup.busy||state.task.busy;
 const targets=rows.filter(tool=>tool.available!==false);
 const showSize=items=>{
  const bytes=items.reduce((sum,tool)=>sum+(Number.isFinite(tool.size)?tool.size:0),0);
  const unknown=items.some(tool=>!Number.isFinite(tool.size));
  return (bytes?fmt(bytes):'')+(unknown?(bytes?' ＋ サイズ未取得の項目':'サイズ未取得'):'');
 };
 function actions(container,items,target){
  for(const [action,label] of [['install','導入'],['update','更新'],['repair','修復']]){
   const button=document.createElement('button');
   button.type='button';
   button.textContent=target?label:'利用可能なツールを一括'+label;
   button.dataset.blocked=String(!items.length||action==='install'&&items.every(tool=>tool.ready));
   button.disabled=busy||button.dataset.blocked==='true';
   button.onclick=async()=>{
    const names=items.map(tool=>tool.name||tool.id).join('、');
    const estimate=showSize(items);
    if(!confirm(names+' を'+label+'します。'+(estimate?' 配布ファイル '+estimate+'。':'')+' 保存先 '+(info.root??'Studio専用領域')+'。続けますか？'))return;
    button.disabled=true;
    try{
      await api('3d-tools-install',{action,id:target?.id,confirmed:true});
      refresh=true;
      await poll();
      $('meter').scrollIntoView({block:'nearest'});
    }catch(error){say(error.message);button.disabled=false;}
   };
   container.append(button);
  }
 }
 function checkButton(tool){
  const inspect=document.createElement('button');
  inspect.type='button';
  inspect.textContent=tool?'検証':'すべての導入状況を確認';
  inspect.setAttribute('aria-label',tool?tool.name+'の導入を検証':inspect.textContent);
  inspect.dataset.blocked=String(tool?.available===false);
  inspect.disabled=busy||tool?.available===false;
  inspect.onclick=async()=>{
   inspect.disabled=true;
   status.textContent=(tool?.name??'3Dツール')+'の導入ファイルを確認しています…';
   try{display3dTools(await api('3d-tools-status',{id:tool?.id}));}
   catch(error){status.textContent=error.message;inspect.disabled=false;}
  };
  return inspect;
 }
 const group=document.createElement('div');
 group.className='row';
 group.append(checkButton());
 actions(group,targets);
 box.append(group);
 const list=document.createElement('ul');
 list.className='three-tool-list';
 for(const tool of rows){
  const row=document.createElement('li');
  const title=document.createElement('b');
  title.textContent=tool.name||tool.id;
  const detail=document.createElement('p');
  const states={installed:'導入済み',ready:'導入済み',missing:'未導入',unavailable:'取得不可',manual:'提供元で入手'};
  detail.textContent=[states[tool.status]??tool.status??(tool.ready?'導入済み':'未導入'),tool.version??tool.revision?.slice(0,12),
    showSize([tool]),tool.reason].filter(Boolean).join(' ／ ');
  const controls=document.createElement('div');
  controls.className='row';
  controls.append(checkButton(tool));
  if(tool.available!==false)actions(controls,[tool],tool);
  row.append(title,detail,controls);
  list.append(row);
 }
 box.append(list);
}
async function settings(){
 if(!dialog.open)dialog.showModal();$('error').textContent='';$('local').textContent='PCの構成を確認しています…';$('list').replaceChildren();
 let a;
 try{a=await api('inspect');}
 catch(error){
  $('local').textContent='ローカル環境を確認できません。'+error.message;
  try{display3dTools(await api('3d-tools-status'));}
  catch(threeError){$('threeTools').textContent='3Dツールの導入状況を確認できません。'+threeError.message;}
  return;
 }
 display3dTools(a.threeTools);machine(a.hardware);$('local').textContent=(a.online?(a.missing.length?'不足ノード '+a.missing.join(', '):'ComfyUI 接続済み'):'ComfyUI 未接続')+'　'+a.folder+'　空き '+fmt(a.free)+(a.tools.length?'　不足 '+a.tools.join(', '):'');
 const flashBox=document.createElement('div');flashBox.className='model'
 const credit=document.createElement('a');credit.href='https://acemusic.ai';credit.textContent='ACE Music';credit.target='_blank';credit.rel='noopener noreferrer'
 const terms=document.createElement('a');terms.href='/LICENSE-ACE-Music.txt';terms.target='_blank';terms.rel='noopener';terms.textContent='利用規約と用途制限'
 flashBox.append(credit,' v1 Flash　',terms)
 const flashInfo=document.createElement('p');flashInfo.textContent=(a.flash?.ready?'導入済み ':'未導入 ')+(a.flash?.version||'')+'　'+(a.flash?.folder||'')+'　公式CLIと専用環境を使用します。モデルはGPUに応じて取得します。初回は約10 GiBの空きに加え、専用環境の容量が必要です。'
 flashBox.append(flashInfo)
 for(const [name,key] of [['Flash を導入・再開','Flash'],['Flash の更新を確認・適用','FlashUpdate']]){
   if(key==='Flash'&&a.flash?.ready)continue
   const b=document.createElement('button');b.textContent=name;b.disabled=state.setup.busy||state.task.busy;b.onclick=()=>installGroup(key);flashBox.append(b)
 }
 $('list').append(flashBox)
 const hq=document.createElement('div');hq.className='model'
 hq.append('高音質　ACE Music → YuE2　'+(a.yue2?.ready?'導入済み':'未導入'))
 const text=document.createElement('p')
 text.textContent='48 kHz・24 bitステレオ。モデル約18.4 GB。ComfyUI の .venv が必要です。通常のComfyUI本体は変更しません。'
 const button=document.createElement('button')
 button.textContent=a.yue2?.ready?'高音質モデルを再検証':'高音質を導入・再開'
 button.disabled=state.setup.busy||state.task.busy
 button.onclick=()=>installGroup('YuE2')
 hq.append(text,terms.cloneNode(true),' ',button);$('list').append(hq)
 const defaults=a.items.filter(x=>['H3','AnimeSharpV2'].includes(x.group));
 const pending=defaults.filter(x=>x.status==='未導入');
 const r=a.runtime;
 if(r){
   const box=document.createElement('div');box.className='model';
   const info=document.createElement('p');
   info.textContent=(r.blocked?'既存の保存先を確認してください':r.managed?'Studio管理のComfyUI':r.core?'既存のComfyUIを使用':'ComfyUI 未導入')+(r.absent.length?'　追加対象 '+r.absent.join(' / '):'　追加ノード配置済み')+(r.reserve?'　新規環境に約25GBの空き容量が必要です。':'');
   box.append(info);
   const add=(label,key,detail,blocked=false)=>{
     const b=document.createElement('button');b.textContent=label;b.dataset.blocked=String(blocked||r.blocked);
     b.disabled=state.setup.busy||state.task.busy||b.dataset.blocked==='true';
     b.onclick=async()=>{if(confirm(detail+'　保存先 '+a.folder+'。続けますか？'))await installGroup(key)};
     box.append(b)
   };
   const note='本体はGitHubの固定版、ライブラリはPyPIから新規専用環境へ、追加ノードは同梱ソースから配置します。既存の本体・同名ノードは置き換えません。準備済みの本体はPC内で起動します。';
   const bytes=pending.reduce((n,x)=>n+Math.max(0,x.size-x.partial),0);
   if(!r.ready||r.absent.length||pending.length||!a.flash?.ready)add('まとめて導入　ComfyUI・追加ノード・H3・Flash・高画質化','StudioFlash',note+' モデル残り '+fmt(bytes),defaults.some(x=>x.status==='サイズ不一致'));
   if(!r.ready||r.absent.length)add('ComfyUI 本体と追加ノードのみ','Runtime',note);
   if(a.items.some(x=>x.group==='ACE')&&(!r.ready||a.items.some(x=>x.group==='ACE'&&x.status==='未導入')))add('旧作品用　ComfyUI ＋ ACE-Step','Music','ComfyUIとACE-Step 1.5 Turboを準備します。H3は取得しません。モデル '+fmt(a.items.find(x=>x.group==='ACE').size)+'。Studio管理の場合は本体を起動します。',a.items.some(x=>x.group==='ACE'&&x.status==='サイズ不一致'));
   if(r.ready&&!a.online){
     const button=document.createElement('button');
     button.textContent='ComfyUI を起動';
     button.disabled=state.setup.busy||state.task.busy;
     button.onclick=()=>installGroup('Start').catch(e=>say(e.message));
     box.append(button);
   }
   $('list').append(box)
 }
 if(state.installDefaults&&pending.length&&(!r||r.ready&&!r.absent.length)){
   const box=document.createElement('div'),b=document.createElement('button');
   box.className='model';
   const remaining=pending.reduce((n,x)=>n+Math.max(0,x.size-x.partial),0);
   b.textContent='フルHD用の不足分を一括導入　'+fmt(remaining);
   b.dataset.blocked=String(defaults.some(x=>x.status==='サイズ不一致'));
   b.disabled=!!(state.setup.busy||state.task.busy||b.dataset.blocked==='true');
   b.onclick=async()=>{
     if(!confirm([...new Set(pending.map(x=>x.group))].join(' / ')+' の不足分を取得・検証します。保存先 '+a.folder+'　残り '+fmt(remaining)+'。続けますか？'))return;
     await installGroup('Visual')
   };
   const hint=document.createElement('p');
   hint.textContent='既存モデルを残し、中断した分は途中から再開します。Blenderは任意です。';
   box.append(b,hint);$('list').append(box)
 }
 for(const group of new Set(a.items.map(x=>x.group))){
 const items=a.items.filter(x=>x.group===group),need=items.filter(x=>x.status==='未導入').reduce((n,x)=>n+x.size-x.partial,0);
 const d=document.createElement('div');d.className='model';const b=document.createElement('button');b.textContent=group+'　'+(need?'取得・導入 '+fmt(need):'ファイルを検証');b.dataset.blocked=String((r&&!r.core&&group!=='Blender')||items.some(x=>x.status==='サイズ不一致'));b.disabled=!!(state.setup.busy||state.task.busy||b.dataset.blocked==='true');
 if(r&&!r.core&&group!=='Blender')b.textContent=group+'　先に本体を導入';else if(b.dataset.blocked==='true')b.textContent=group+'　サイズ不一致のため保留';
 b.onclick=async()=>{if(need&&!confirm(group+' を取得・検証して配置します。残り '+fmt(need)+'。続けますか？'))return;await installGroup(group)};
 d.append(b);for(const m of items){const t=document.createElement('p');t.textContent=m.status+'　'+m.repo+' / '+m.path.split('/').pop()+'　'+fmt(m.size);d.append(t)}$('list').append(d)
 }}
let shownSave=''
function showDownloads(t){
 const result=t.downloads,el=$('exportStatus')
 const key=t.id+JSON.stringify(result)
 if(shownSave===key)return
 shownSave=key;el.replaceChildren()
 if(!result)return
 if(result.saved.length)el.append('ダウンロードに保存しました　'+result.saved.map(x=>x.name).join('、'))
 if(result.failed.length){
  const b=document.createElement('button');b.type='button';b.textContent='保存だけ再試行'
  const msg=document.createElement('p')
  msg.textContent=result.failed.map(k=>k==='movie'?'MP4':'PNG').join('・')+' を保存できませんでした。フォルダーの権限と空き容量をご確認ください。'
  b.onclick=async()=>{b.disabled=true;try{await api('retry-save',{id:t.id});shownSave='';await poll()}finally{b.disabled=false}}
  el.append(msg,b)
 }
}
let lastReport=''
function frameEventLabel(kind){
 return {black:'全面暗転',flash:'短い急変',localChange:'画面の一部の急変'}[kind]??'映像の急変';
}
function displayReport(t){
 const target=$('checkReport'),report=t.checks,fix=t.retake
 const key=[t.id,!!report,fix?.status].join('/')
 if(!target||key===lastReport)return
 target.replaceChildren();lastReport=key
 if(!report)return
 function add(type,text,box=target){const elem=document.createElement(type);elem.textContent=text;box.append(elem);return elem}
 if(report.disabled||report.failed){add('p',report.disabled?'再検査はオフです。':'再検査を完了できませんでした。元動画は保存済みです。');return}
 function seek(time,box){
  const button=add('button','この時刻を表示',box);button.type='button';
  button.onclick=()=>{const media=q('#result > video');media.pause();media.currentTime=time;media.scrollIntoView({block:'center'})}
 }
 if(report.mv){
  const labels={...checkLabels,voice:'歌い手・話者と声の割り当て',dialogue:'歌唱・台詞の重複・抜け',captions:'歌詞字幕と音声のタイミング',action:'動作のつながり'};
  const states={issue:'不一致の候補',match:'比較した範囲で一致',unknown:'判定保留',na:'対象外'};
  add('h3','OP／MVの再検査');
  add('p',report.frames==='unknown'?'全フレームの検査を完了できませんでした。':report.events.length?'暗転や急変の候補を検出しました。':'全面暗転と短いフレーム急変を全フレームで検査しました。');
  add('p',report.track==='match'?'曲の元音源と完成音声の波形が一致しました。':report.track==='issue'?'曲の元音源と完成音声に差があります。':'曲の波形を照合できませんでした。');
  add('p',report.captionCount?'歌詞字幕 '+report.captionCount+'件。歌と合うかは完成映像で確認してください。':
   report.captionMode==='none'?'字幕なしの設定で出力しました。':'歌詞字幕は入っていません。曲に必要か確認してください。');
  if(report.partial)add('p','人物・見た目・動作・小物に判定保留のカットがあります。');
  for(const row of report.rows){
   const detail=add('details','');
   const items=Object.entries(row.results);
   const events=report.events.filter(event=>event.cut===row.cut);
   const status=items.some(([,v])=>v==='issue')?'issue':items.some(([,v])=>v==='unknown')?'unknown':'match';
   add('summary','カット '+row.cut+'　'+clock(row.start)+'　'+(events.length?'映像の急変・':'')+states[status],detail);
   if(row.note)add('p',row.note,detail);
   if(row.reason)add('p',row.reason,detail);
   for(const [state,label] of Object.entries(states)){
    const fields=items.filter(([,v])=>v===state).map(([key])=>labels[key]);
    if(fields.length)add('p',label+'　'+fields.join('、'),detail);
   }
   seek(row.seek??row.start,detail);
   for(const event of events){
    const item=add('p',frameEventLabel(event.kind)+'の候補　'+event.time.toFixed(2)+'秒',detail);
    seek(event.time,item);
   }
   if(row.times.length){
    const image=add('img','',detail);image.loading='lazy';image.alt='左上から順に再生中の4コマ';image.src='/compare/'+t.id+'/'+row.cut;image.style.width='100%';
   }
  }
  return;
 }
 const count=report.rows.filter(r=>Object.values(r.results).includes('issue')).length
 add('h3','完成後の再検査　'+(count?'要確認 '+count+'カット':'確認できた範囲で大きな不一致なし'))
 if(report.partial)add('p','判定できない映像があります。比較画像と動画でご確認ください。画像判定にはローカルの studio-vision を使います。')
 if(fix){
   add('p','カット '+fix.cut+'　'+({running:'修正候補を作成中',failed:'自動修正を完了できませんでした',improved:'不一致の改善を確認しました',review:'修正候補を確認してください。改善を断定できません'}[fix.status])+'。元動画は保持しています。')
   if(fix.url){
    const a=add('a','修正候補のMP4を保存 ↓');a.href=fix.url;a.download='retake.mp4'
    const player=add('video','');player.controls=true;player.preload='metadata';player.src=fix.url;player.onloadedmetadata=()=>player.currentTime=fix.row?.start||0
   }
 }
 for(const event of report.events??[]){
  const item=add('p','カット '+event.cut+'　'+event.time.toFixed(2)+'秒　'+frameEventLabel(event.kind)+'の候補');
  seek(event.time,item);
 }
 if(report.frames==='unknown')add('p','全フレームの検査を完了できませんでした。');
 for(const row of report.rows){
  const d=add('details',''),labels={issue:'要確認',match:'一致',unknown:'判定保留',na:'対象外'}
  const items=Object.entries(row.results)
  const bad=items.filter(([,v])=>v==='issue').map(([k])=>checkLabels[k])
  add('summary','カット '+row.cut+'　'+clock(row.start)+'　'+(bad.join('・')||(items.some(([,v])=>v==='unknown')?'一部保留':'確認済み')),d)
  const b=add('button','元動画のこの場面へ',d);b.type='button';b.onclick=()=>{const v=q('#result > video');v.currentTime=row.start;v.scrollIntoView({block:'center'})}
  for(const [v,l] of Object.entries(labels)){
    const names=items.filter(([,x])=>x===v).map(([k])=>checkLabels[k])
    if(names.length)add('p',l+'　'+names.join('、'),d)
  }
  if(row.times.length){const i=add('img','',d);i.loading='lazy';i.alt='左上が原稿、ほかは時系列の動画3コマ';i.src='/compare/'+t.id+'/'+row.cut;i.style.width='100%'}
 }
}
function showOperation(){
 if(!state)return;
 const op=currentOperation(state.task,state.setup,planningStarted,submitting,planningLabel);
 $('operation').hidden=!op;
 if(!op)return;
 const message=$('operationStage');
 if(message.textContent!==op.message)message.textContent=op.message;
 $('operationTime').textContent=Number.isFinite(op.start)?'経過 '+clock(Math.max(0,(Date.now()-op.start)/1000)):'';
 const button=$('operationDetails');
 button.hidden=!op.detail;
 button.onclick=op.detail==='setup'?settings:()=>$('result').scrollIntoView({behavior:'smooth'});
}
let mcpControl;
$('mcpToggle').onclick=async()=>{
 if(!mcpControl?.available){
  say('MCPクライアントを起動します。既存の編集画面に接続する引数は --mcp --attach-running です。');
  return;
 }
 try{await api('mcp-access',{on:!mcpControl.connected,code:$('mcpToggle').dataset.code});await poll()}
 catch(error){say(error.message)}
};
async function poll(){
 // Keep the current preview playing without rebuilding controls between frames.
 const player=$('draftPlayer');
 if(!player.paused&&!player.ended&&!$('draftPanel').hidden)return;
 state=await api('status');const {task:t,setup:s,keys:k}=state;syncProviders(k);
 syncStoryBackground();
 mcpControl=state.mcp;
 const toggle=$('mcpToggle');
 toggle.textContent=mcpControl.connected?'MCP 切断':'MCP 接続';
 if(mcpControl.code)toggle.dataset.code=mcpControl.code;
 else if(!mcpControl.connected)delete toggle.dataset.code;
 $('mcpState').textContent=mcpControl.connected?'接続中':mcpControl.code?'照合番号 '+mcpControl.code:'未接続';
 showOperation();
 if(t.awaitingMuse||t.busy&&t.videoProvider){
   if(state.productionMode&&productionMode.value!==state.productionMode){
     productionMode.value=state.productionMode;
     productionMode.onchange({fromStudio:true});
   }
   $('videoProvider').value=t.videoProvider;
   if(t.videoAudio)$('videoAudio').value=t.videoAudio;
   if(t.videoUpscale)$('videoUpscale').value=t.videoUpscale;
 }
 document.dispatchEvent(new CustomEvent('studio-task',{detail:{task:t,setup:s,keys:k,voices:state.voices,allowed:state.generationAllowed}}));
 $('proposal').hidden=!state.review;
 if(state.review){const a=state.review.proposal;$('summary').textContent=Object.entries(a.finish||{}).filter(([k,v])=>finishSpecs[k]&&String(v)!==$(k).value).map(([k,v])=>finishSpecs[k][0]+' '+v+' ／ ').join('')+['SE '+(a.seEnabled===false?'オフ':'オン'),'タイトル '+(a.showTitle===false?'非表示':a.title||'未入力'),'作者 '+(a.showAuthor===false?'非表示':a.author||'未入力'),'透かし '+(a.showWatermark===false?'非表示':a.watermark||'なし'),'サムネイル '+(a.showFooter===false?'説明なし':[a.footer1,a.footer2].filter(Boolean).join(' / '))].join(' ｜ ')+' ／ '+a.shots.map((v,i)=>(i+1)+' '+v.actor+'「'+v.line+'」 '+(v.motionAction||v.action)+(v.screenText?' ［'+v.screenText+'］':'')).join(' ／ ')}
 if(!$('voice').options.length)state.voices.forEach(x=>$('voice').add(new Option(x,x)));
 $('artpanel').hidden=!state.imageModels;$('sample').hidden=!state.sample;$('recent').hidden=!state.recent;
 $('keys').textContent=['openai','gemini','muse'].map((n,i)=>['OpenAI','Gemini','Muse'][i]+(k[n]?' ● 登録済み':' ○ 未登録')).join('　');
 if(state.generationAllowed===false)$('keys').textContent+='　接続確認専用（検証アプリで生成を有効にして開いてください）';
 $('mode').textContent=$('keys').textContent+'　'+(state.linked?'接続元で登録したキーを使用しています。':'台本と原画・音声はOpenAIまたはGemini、Muse映像はMetaを利用します。キーは起動中のメモリだけに保持します。');
 $('form').hidden=state.linked;
 if(s.busy&&!dialog.open)$('mode').textContent+='　導入中';
 for(const i of ['try','make','auto'])$(i).disabled=!!(planning||submitting||t.busy||t.awaitingMuse||s.busy);
 if(t.id){showKit(t);showDownloads(t);displayReport(t);$('result').hidden=false;$('step').textContent=t.error||t.stage+(t.busy?'　'+clock((Date.now()-t.start)/1000):'');$('busy').hidden=!t.busy;
 $('where').textContent=[t.audit,t.busy&&t.job&&t.phase,t.file||t.job].filter(Boolean).join('　');const v=q('#result > video');$('saveThumb').hidden=!t.thumbnail;if(t.thumbnail)$('saveThumb').href=t.thumbnail;
 const mediaTask=t.id+'|'+(t.url||'');if(lastMediaTask!==mediaTask){lastMediaTask=mediaTask;mediaSource(t.url)}v.hidden=$('save').hidden=!t.url;if(t.url&&seen!==t.url){if(t.thumbnail)v.poster=t.thumbnail;else v.removeAttribute('poster');v.src=$('save').href=seen=t.url}}
 if(s.stage||s.error){$('meter').hidden=false;$('stage').textContent=s.error||(s.group==='Required'?'不足分の一括導入':['Start','AutoStart'].includes(s.group)?'ComfyUI':( {ThreeTools:'3Dツールの導入',ThreeToolsUpdate:'3Dツールの更新',ThreeToolsRepair:'3Dツールの修復'}[s.group]??s.group))+'　'+s.stage+(s.busy?'　'+clock((Date.now()-s.start)/1000):'');
 $('pause').hidden=!s.busy||s.group==='AutoStart';$('bar').max=s.size||1;if(s.busy&&!s.size)$('bar').removeAttribute('value');else $('bar').value=s.bytes||0;
 $('stats').textContent=s.size?[s.index+'/'+s.count,Math.floor(100*s.bytes/s.size)+'%',fmt(s.bytes)+' / '+fmt(s.size),s.speed?fmt(s.speed)+'/秒　このファイル 残り約'+clock(s.eta):'',s.busy&&Date.now()-s.updated>10000?'応答待ち':'',s.name].join('　'):'';
 const prev=document.getElementById('overall');if(prev)prev.remove();
 if(s.count>1&&s.total){const info=document.createElement('p');info.id='overall';const cumulative=Math.min(s.total,s.done+(s.bytes||0));info.textContent='全体 '+Math.floor(100*cumulative/s.total)+'%　'+s.index+' / '+s.count+' ファイル　処理済み '+fmt(cumulative)+' / '+fmt(s.total)+'　処理残り '+fmt(Math.max(0,s.total-cumulative));$('bar').before(info)}
 for(const el of document.querySelectorAll('.model button, #threeTools button[data-blocked]'))el.disabled=!!(s.busy||t.busy||el.dataset.blocked==='true');
 if(s.busy)refresh=true;else if(refresh){refresh=false;if(dialog.open)await settings()}}
}
$('accept').onclick=async()=>{const p=state.review.proposal;restoreStoryMotion(p);automaticReady=false;$('method').value='manual';mode();pageOrder=p.pageOrder||pageOrder;$('seEnabled').checked=p.seEnabled!==false;seState();cuts=p.shots;idx=0;$('music').value=p.music;$('bgm').checked=!!p.music;$('stable').checked=p.stabilize!==false;$('quality').value=p.quality||'preview720';$('subs').checked=p.subtitles!==false;$('three').checked=!!p.blender;restoreCredits(p);$('title').value=p.title||'';edit();clearTimeout(timer);await syncDraft();await api('reviewed');await poll()};
$('decline').onclick=()=>api('reviewed');
const suggestions={
 note:{'原作重視':'原稿の台詞と読順を守り、視線や仕草でつなぐ。','予告編風':'発端から危機へテンポを上げ、最後は余韻を残す。','間を大切に':'言葉の前後の呼吸と、相手の表情をじっくり見せる。'},
 label:['導入','リアクション','見せ場','結末'],actor:['主人公','友人','ナレーション','無言'],
 profile:['透明感のある明るい中高音','柔らかく低めの落ち着いた声','張りのある中音で歯切れよく'],
 style:['穏やかに','息を切らして','小声で緊迫した様子で','うれしそうに弾んだ声で','驚いて短く'],
 location:['雨の夜の街。濡れた路面に街灯が反射する。','日差しが差し込む部屋。柔らかい影。','夕暮れの公園。逆光で髪の輪郭が光る。'],
 subject:['主人公を手前に、視線は画面の右へ','左に話者 | 右に聞き手','人物なし。静かな風景'],
 action:{'振り向く':'肩越しに振り向き、視線が止まる。カメラは顔に寄る。','走る':'力強く踏み込み走り出す。横から追う。','会話':'相手の目を見て話す。聞き手は静かにうなずく。','俯瞰':'カメラが上昇し、人物と周囲の位置関係が見えてくる。'},
 motionAction:['視線を移して自然に瞬く','呼吸で肩が上下し、髪が風になびく','素早く振り向いて一歩後ずさる'],
 music:{'軽快':'Playful acoustic comedy, pizzicato strings and flute, no vocals','和風':'Subtle koto, shakuhachi and hand percussion, instrumental','サスペンス':'Sparse low strings, muted pulse and distant metallic resonance, no vocals','叙情的':'Soft felt piano and warm cello, lyrical instrumental','疾走感':'Urgent syncopated strings and driving percussion, instrumental'},
 screenText:['朝','昼','夕方','夜','翌日'],seconds:[1.5,3,5],lead:[0.1,0.25,0.5],tail:[0.15,0.4,0.8],cue:[0,0.25,0.5],
 saturation:[.8,1,1.2],yaw:[-90,0,90],ambienceLevel:[0,35,70,100],musicLevel:[0,35,100],
}
function choices(id,items){
 const input=$(id),label=input.closest('label')
 const sel=document.createElement('select')
 sel.className='preset';sel.setAttribute('aria-label',label.firstChild.textContent.trim()+'の候補')
 sel.add(new Option('候補から選ぶ',''))
 for(const [name,value] of Object.entries(items))sel.add(new Option(Array.isArray(items)?String(value):name,String(value)))
 sel.onchange=()=>{
  if(sel.value==='')return
  if(!input.matches(':disabled')){
   const was=input.value
   input.value=sel.value
   input.dispatchEvent(new Event('input',{bubbles:true}))
   input.dispatchEvent(new Event('change',{bubbles:true}))
   if(was!==input.value)sel.dataset.before=was
  }
  sel.value=''
 }
 const wrap=document.createElement('div');wrap.className='pick'
 label.before(wrap);wrap.append(label,sel)
 const sync=()=>{sel.disabled=input.disabled}
 new MutationObserver(sync).observe(input,{attributes:true,attributeFilter:['disabled']});sync()
}
for(const [id,list] of Object.entries(suggestions))choices(id,list)
function machine(rows){
 const area=$('hwRows');area.replaceChildren()
 const warnings=[]
 for(const row of rows||[]){
  const line=document.createElement('div'),badge=document.createElement('b'),name=document.createElement('strong'),value=document.createElement('span'),guide=document.createElement('small')
  badge.textContent=row.rank;badge.dataset.warn=String(!!row.advice);name.textContent=row.name;value.textContent=row.value;guide.textContent=[row.guide,row.advice].filter(Boolean).join('。')
  line.append(name,badge,value,guide);area.append(line)
  if(row.advice)warnings.push(row.name)
 }
 $('hwSummary').textContent='PC環境の確認　'+(!rows?.length?'診断を取得できません':warnings.length?'要確認　'+warnings.join('・'):'各項目の判定を見る')
 if(warnings.length)$('hardware').open=true
}
async function inspectPC(){
 $('hwRefresh').disabled=true
 try{machine((await api('inspect')).hardware)}catch{machine([])}
 finally{$('hwRefresh').disabled=false}
}
$('hwRefresh').onclick=inspectPC
inspectPC()

await poll();setInterval(()=>poll().catch(()=>{
 if(!$('operation').hidden){$('operationStage').textContent='進捗を再取得しています';$('operationTime').textContent=''}
 say('ローカルサーバーへの再接続を待っています')
}),1500)

}
