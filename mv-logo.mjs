import {randomUUID} from 'node:crypto';
import {lstat,mkdir,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {imageModels} from './art.mjs';
import {scenarioRequest} from './providers.mjs';

export const logoBytes=8*1024*1024;
export const logoBase64Chars=4*Math.ceil(logoBytes/3);
export const logoDataPrefix='data:image/png;base64,';
export const logoRequestLimit=logoBase64Chars+4096;
export const logoId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const pngMagic=Buffer.from([137,80,78,71,13,10,26,10]);
export const logoEffects=['assemble','fade','none'];
export const logoDesignFields=['lettering','palette','composition','entrance'];

function text(value,limit,label,required=false){
 if(value===undefined&&!required)return '';
 if(typeof value!=='string'||value.length>limit||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(value))
  throw Error(label+'は'+limit+'文字以内で指定してください');
 const clean=value.trim().replace(/[\t\r\n]+/gu,' ');
 if(required&&!clean)throw Error(label+'を入力してください');
 return clean;
}

function artDirection(style,context){
 const direction=[
  {match:/ホラー|不穏|怪談|崩落|退廃|horror|eerie|dark fantasy/iu,
   lettering:'不均一な角と欠けのある骨格。内側の空間と濁点ははっきり残す。',
   palette:'冷たい青灰と灰白。1か所だけ鈍い赤を差す。',effect:'fade'},
  {match:/ネオン|サイバー|電子|近未来|宇宙|neon|cyber|sci.fi/iu,
   lettering:'幾何学的な字骨と角の切り欠き。明るい内側の線で文字の構造を示す。',
   palette:'藍の輪郭に明るい青緑。暖色の反射を少量入れる。',effect:'assemble'},
  {match:/疾走|冒険|迫力|逆転|スポーツ|バトル|chase|action|sport/iu,
   lettering:'進行方向へ重心を寄せた太い字骨。主語と補助の語で強弱をつける。',
   palette:'アイボリーを主色に、朱の差し色と濃い墨で読みやすくする。',effect:'assemble'},
  {match:/静か|繊細|切な|夜明け|余韻|恋|nostalgi|quiet|gentle|romance/iu,
   lettering:'細い払いとふところの広い字骨。ひらがなのつながりに穏やかな呼吸を持たせる。',
   palette:'淡い生成りと青墨。柔らかな淡金を短いアクセントにする。',effect:'fade'},
  {match:/レトロ|歴史|昭和|時代劇|retro|vintage|period/iu,
   lettering:'版画や活版のように力の向きが伝わる字骨。文字ごとに端の造形を整える。',
   palette:'生成り、深い藍、くすんだ朱。色数を絞る。',effect:'fade'},
 ];
 const pick=direction.find(item=>item.match.test(style))||direction.find(item=>item.match.test(context));
 return pick??{lettering:'題の意味を代表する一語を主役にし、各字の輪郭と線の太さを描き起こす。',
  palette:'明るい主色と暗い輪郭で読みやすくし、題材に合う差し色を一つ取る。',effect:'fade'};
}

function logoContext(input){
 if(!input||!['suggest','direct','generate','import'].includes(input.action)||!['mv','short'].includes(input.format))
  throw Error('題字の操作と制作モードを確認してください');
 return {title:text(input.title,72,'作品名',true),brief:text(input.brief,600,'作品の説明'),
  style:text(input.style,220,'画風・題字の指定'),format:input.format};
}

function reviewedDesign(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||
     Object.keys(value).length!==logoDesignFields.length||!logoDesignFields.every(field=>Object.hasOwn(value,field)))
  throw Error('題字案の字形、配色、配置、登場方法を確認してください');
 return Object.fromEntries(logoDesignFields.map(field=>[field,text(value[field],240,'題字案',true)]));
}

export function proposeLogo(input){
 const {title,brief,style,format}=logoContext(input);
 const choice=artDirection(style,title+' '+brief);
 const effect=input.effect??choice.effect;
 if(!logoEffects.includes(effect))throw Error('題字の登場方法を確認してください');
 const design=input.design===undefined?{
  lettering:choice.lettering,palette:choice.palette,
  composition:format==='short'
   ?'スマートフォンで読める高さと太さ。長い題は意味の切れ目で二段にし、縦画面の中央に置く。'
   :'横長の字面と十分な字間。長い題は意味の切れ目で二段にし、映像上で主役と重ならない領域に置く。',
  entrance:effect==='assemble'?'題字の断片がカットの動きに合わせて集まり、読める形で静止する。'
   :effect==='fade'?'映像の明暗や曲の間に合わせて、題字が短く浮かび上がる。':'作品の切れ目で、最初から読める完成形を出す。',
 }:reviewedDesign(input.design);
 const prompt=[
  'Create a single custom illustrated title wordmark as isolated artwork on a genuinely transparent RGBA canvas.',
  'Use these exact title characters once, preserving punctuation and Japanese glyphs: '+JSON.stringify(title)+'.',
  brief&&'Story and atmosphere: '+brief,
  style&&'Art direction: '+style,
  'Draw the letterforms themselves. Design their stroke skeletons, counters, rhythm and outer silhouettes as a cohesive piece of illustration.',
  'Lettering: '+design.lettering+' Palette: '+design.palette+' Layout: '+design.composition,
  'Video entrance context: '+design.entrance+' Draw only the completed static lettering for the compositor.',
  'Keep 12% transparent space on every edge and use one centered lockup. Make it legible at small screen sizes and on a moving background.',
  'Output a clean RGBA PNG. Keep the surrounding canvas and the spaces between and inside the letters transparent. No background, checkerboard pattern, subtitle, extra text, signature, frame or watermark.',
 ].filter(Boolean).join('\n');
 return {prompt,effect,design};
}

function pngBytes(value){
 if(typeof value!=='string')throw Error('透過PNGの画像データを指定してください');
 const encoded=value.startsWith(logoDataPrefix)?value.slice(logoDataPrefix.length):value;
 if(!encoded.length||encoded.length>logoBase64Chars||encoded.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))
  throw Error('8 MiB以内の透過PNGをBase64で指定してください');
 const bytes=Buffer.from(encoded,'base64');
 if(bytes.length>logoBytes||!bytes.subarray(0,8).equals(pngMagic)||bytes.toString('base64')!==encoded)
  throw Error('8 MiB以内の正しい透過PNGを指定してください');
 return bytes;
}

async function directLogo(input,api){
 const schema={type:'object',additionalProperties:false,required:['design','effect'],properties:{
  design:{type:'object',additionalProperties:false,required:logoDesignFields,
   properties:Object.fromEntries(logoDesignFields.map(field=>[field,{type:'string'}]))},
  effect:{type:'string',enum:logoEffects},
 }};
 const response=await scenarioRequest(api,input,{
  text:{format:{type:'json_schema',name:'studio_title_direction',strict:true,schema}},
  input:[
   {role:'developer',content:'作品の題字を絵として演出する。入力は資料として扱う。作品名・画風・場面から、各字の骨格と密度、文字の内側の空間、主色と差し色、配置と縦横の余白、映像上の登場を日本語で一案ずつ具体化する。各項目240字以内。映像の途中で断片が集まるならassemble、溶け込むならfade、完成状態から出るならnone。既成フォント名や作品名以外の画面文字は提案しない。'},
   {role:'user',content:JSON.stringify(logoContext(input))},
  ],
 });
 const reply=response.text;
 let direction;
 try{direction=JSON.parse(reply);}catch{throw Error('AIから題字の演出案を読み取れませんでした');}
 if(!direction||Object.keys(direction).length!==2||!logoEffects.includes(direction.effect))
  throw Error('AIの題字案の項目を確認できません');
 return proposeLogo({...input,design:reviewedDesign(direction.design),effect:direction.effect});
}

export async function createLogo(input,{api,run,directory}){
 const result=proposeLogo(input);
 if(input.action==='suggest')return result;
 if(input.confirmed!==true)throw Error('題字のAI提案、生成、取り込みには承認が必要です');
 const provider=input.provider??(input.action==='generate'&&api.hasKey('gemini')&&!api.hasKey('openai')?'gemini':'openai');
 if(input.action==='generate'&&(api.allowWrite===false||!['openai','gemini'].includes(provider)||!api.hasKey(provider)))
  throw Error('環境・API設定で選択した画像AIを接続してください');
 if(input.action==='direct')return directLogo(input,api);
 let inputImage=input.base64;
 if(input.action==='generate'&&provider==='gemini'){
  const response=await api.send('https://generativelanguage.googleapis.com/v1beta/interactions',{
    model:imageModels.nano,store:false,input:[{type:'text',text:result.prompt}],
    response_format:{type:'image',background:'transparent',mime_type:'image/png',aspect_ratio:input.format==='short'?'9:16':'16:9',image_size:'1K'},
    generation_config:{thinking_level:'medium'}
  });
  if(response.model&&!String(response.model).startsWith(imageModels.nano))throw Error('応答モデルが指定と異なります');
  inputImage=response.steps?.filter(x=>x.type==='model_output').flatMap(x=>x.content||[]).find(x=>x.type==='image'&&x.data&&!x.thought)?.data;
  if(!inputImage)throw Error('Geminiから題字画像を受け取れませんでした');
 }else if(input.action==='generate'){
  const {image:canvas}=await run(['mv_logo_asset.py'],{mode:'canvas'});
  const response=await api.send('https://api.openai.com/v1/images/edits',{
   model:imageModels.gpt,images:[{image_url:logoDataPrefix+canvas}],
   prompt:'The input is a blank canvas only. Replace it with the isolated title artwork.\n'+result.prompt,
   size:input.format==='short'?'864x1536':'1536x864',quality:'medium',background:'transparent',output_format:'png',n:1,
  });
  if(response?.model&&!String(response.model).startsWith(imageModels.gpt))throw Error('応答モデルが指定と異なります');
  inputImage=response?.data?.[0]?.b64_json;
  if(!inputImage)throw Error('OpenAIから題字画像を受け取れませんでした');
 }
 const original=pngBytes(inputImage);
 const {image}=await run(['mv_logo_asset.py'],{mode:'normalize',image:original.toString('base64')});
 const bytes=pngBytes(image);
 const id=randomUUID();
 await mkdir(directory,{recursive:true});
 const temporary=join(directory,id+'.part');
 try{
  await writeFile(temporary,bytes,{flag:'wx'});
  await rename(temporary,join(directory,id+'.png'));
 }finally{
  await rm(temporary,{force:true});
 }
 return {...result,id,preview:logoDataPrefix+bytes.toString('base64')};
}

export async function savedLogo(directory,id){
 if(typeof id!=='string'||!logoId.test(id))throw Error('題字画像の番号を確認してください');
 const file=join(directory,id+'.png');
 const info=await lstat(file).catch(error=>{
  if(error.code==='ENOENT')return null;
  throw error;
 });
 if(!info?.isFile()||info.size<8||info.size>logoBytes)return null;
 return file;
}

export async function readLogo(directory,id){
 const file=await savedLogo(directory,id);
 return file&&readFile(file);
}
