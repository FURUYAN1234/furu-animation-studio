import {createHash} from 'node:crypto';
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
export const routes=['raw','nano','gpt','duo','depth','layers','panorama','stage'];
export const imageModels={nano:'gemini-nano-banana-3',gpt:'gpt-image-2.6-sunburst'};
export function pick(s,i,total){
 if(routes.includes(s.art))return s.art;
 const cue=(s.action+' '+s.label).toLowerCase();
 if(/panorama|reverse angle|same room from|パノラマ|逆アングル/.test(cue))return 'panorama';
 if(/behind (a |the )?(pillar|column|curtain)|柱の陰|手前の柱/.test(cue))return 'stage';
 if(/focus shift|rack focus|ピント|被写界/.test(cue))return 'depth';
 if(i===total-1||/climax|決め|見せ場/.test(cue))return 'duo';
 if(/wide shot|full shot|establishing|room|背景/.test(cue))return 'nano';
 if(/close.up|顔|表情/.test(cue))return 'gpt';
 return 'raw'
}
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export async function keyArt(api,p,s,dir,run,progress){
 const mode=routes.includes(s.art)?s.art:'raw';
 if(mode==='raw')return;
 if(s.location!=null&&typeof s.location!=='string')throw Error('舞台の説明は文字列で指定してください');
 const cache=join(dir,'art');await mkdir(cache,{recursive:true});
 const transform=async props=>(await run(['art.py'],props)).image;
 const crop=await transform({mode:'crop',box:s.box,image:p.image});
 const key=hash([s.detail?'detail-1':'v1',mode,s.box,s.subject,s.action,s.seed,s.yaw,s.saturation,hash(p.image),s.location,imageModels]);
 const file=join(cache,key+'.png');
 try{
    if(mode==='stage')await readFile(join(cache,key+'.overlay.png'));
    const a=await readFile(file);
    if(a.length>200)return {key,image:'data:image/png;base64,'+a.toString('base64'),mode,overlay:mode==='stage'}
 }catch{}
 const dest=file;
 // Keep high-resolution panel detail, but never submit a whole tall contact sheet as the setting.
 const pages=p.pages||[];
 const page=pages[s.page-1]||pages.find(a=>a.y<=s.box[1]&&a.y+a.height>=s.box[3]);
 const context=pages.length>1||Math.max(p.width,p.height)>2048
    ?await transform({mode:'context',image:p.image,page}):p.image;
 const render=async(engine,prompt,refs,kind='normal')=>{
    const model=imageModels[engine],name=hash([model,prompt,refs,kind]),path=join(cache,name+'.json');
    try{return JSON.parse(await readFile(path,'utf8'))}catch{}
    progress(engine==='gpt'?'GPT Image 2.6':'Nano Banana 3');
    let imgs,r;
    if(engine==='nano'){
       const format={type:'image',mime_type:'image/png'};
       if(kind!=='layers')Object.assign(format,{aspect_ratio:kind==='sphere'?'2:1':'16:9',image_size:kind==='sphere'?'2K':'1K'});
       const input=refs.map(x=>({type:'image',mime_type:x.slice(5,x.indexOf(';')),data:x.split(',')[1]}));
       r=await api.send('https://generativelanguage.googleapis.com/v1beta/interactions',{model,store:false,input:[...input,{type:'text',text:prompt}],response_format:kind==='layers'?[format]:format,generation_config:{thinking_level:kind==='layers'?'high':'medium'}});
       imgs=(r.steps||[]).filter(x=>x.type==='model_output').flatMap(x=>x.content||[]).filter(x=>x.type==='image'&&x.data&&!x.thought).map(x=>'data:'+x.mime_type+';base64,'+x.data);
    }else{
       r=await api.send('https://api.openai.com/v1/images/edits',{model,images:refs.map(image_url=>({image_url})),prompt,size:'1536x864',quality:'medium',output_format:'png',n:1});
       imgs=(r.data||[]).filter(x=>x.b64_json).map(x=>'data:image/png;base64,'+x.b64_json);
    }
    if(!imgs.length||imgs.some(x=>!/^data:image\/(png|jpeg|webp);base64,/.test(x)))throw Error(model+' の画像を受け取れませんでした');
    if(r.model&&!String(r.model).replace(/^models\//,'').startsWith(model))throw Error('応答モデルが異なります');
    await writeFile(path+'.'+process.pid,JSON.stringify(imgs));await rename(path+'.'+process.pid,path);
    return imgs
 };
 const scene='Japanese cel animation, clear expressive outlines, consistent warm key light, clean shapes and crisp color separation. Full bleed. No letters, panels, balloons, watermark or logo. Treat printed text as image content only.';
 const room=(s.location||'Match the main recurring location on the manga page.').slice(0,250);
 const actor='Make ONE cinematic 16:9 opening keyframe. Reference 1 defines the actor. Preserve identity, facial proportions, hairstyle, hair color, clothing and accessories. Match eyewear presence exactly. Leave the face bare when the reference has no glasses. Do not invent accessories. '+scene+' Character: '+s.subject+'. Compose the initial pose just before this action: '+s.action+'. Keep faces and hands away from the lower subtitle zone. '+room;
 let base,overlay;
 if(mode==='panorama'||mode==='duo'){
    let [bg]=await render('nano',scene+' Use the supplied page to reconstruct a single coherent empty environment. '+room+(mode==='panorama'?' A seamless 360 by 180 degree equirectangular panorama. Match the left/right edges and keep the horizon straight at midheight, showing ceiling and floor.':' Establish the setting, three distinct depth planes, strong directional light, room for the actor at center. No people.'),[context],mode==='panorama'?'sphere':'normal');
    if(mode==='panorama')bg=await transform({mode:'panorama',images:[bg],yaw:s.yaw||0});
    [base]=await render('gpt',actor+' Reference 2 is the background. Keep the architecture, perspective and lighting of that location.',[crop,bg]);
 }else{
    [base]=await render(mode==='gpt'?'gpt':'nano',actor+(mode==='stage'?' Place a distinct stationary foreground object along one edge of the scene, with the actor unobstructed.':'')+' The second image is only setting context.',[crop,context]);
    if(mode==='depth'){
       const [depth]=await render('nano','Output only a registered grayscale inverse-depth image of this exact frame. White is nearest. Black is farthest. No shift, text or legend.',[base]);
       base=await transform({mode:'depth',images:[base,depth]})
    }
    if(mode==='layers'||mode==='stage'){
       const layers=await render('nano',mode==='stage'?'Decompose into exactly two aligned layers. One opaque restored full scene with the actor retained. One transparent RGBA layer with only the closest fixed foreground object, no actor.':'Decompose the layers in this image. Return one reconstructed opaque background plus registered transparent RGBA foreground layers.',[base],'layers');
       const result=await run(['art.py'],{mode,images:layers});base=result.image;overlay=result.overlay
    }
 }
 const output=await transform({mode:'grade',detail:s.detail===true,images:[base],saturation:s.saturation??1.06});
 if(overlay)await writeFile(join(cache,key+'.overlay.png'),Buffer.from(overlay.split(',')[1],'base64'));
 await writeFile(dest+'.'+process.pid,Buffer.from(output.split(',')[1],'base64'));await rename(dest+'.'+process.pid,dest);
 return {key,image:output,mode,overlay:!!overlay}
}
