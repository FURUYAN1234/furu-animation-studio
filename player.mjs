import {createServer} from 'node:http';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';

const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
// Playback starts only on a user gesture. No file or project data enters the script.
const soundControl=`const video=document.querySelector('video'),sound=document.querySelector('#sound');
sound.addEventListener('click',async()=>{
  video.muted=false;
  if(video.volume===0)video.volume=0.8;
  try{await video.play()}catch{document.querySelector('#hint').textContent='再生できません。MP4を保存してお試しください。'}
});`;
const soundHash=createHash('sha256').update(soundControl).digest('base64');
export function playerPage(clips,index){
 const clip=clips[index];
 return '<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(clip.title)+'｜FURU Animation Studio</title>'+
 '<style>*{box-sizing:border-box}body{margin:0;background:#101317;color:#fff;font:16px system-ui}main{max-width:1160px;margin:auto;padding:20px}header,nav{display:flex;align-items:center;gap:10px;flex-wrap:wrap}header{justify-content:space-between;margin-bottom:14px}h1{font-size:clamp(16px,2.5vw,23px);margin:0}a,button{display:inline-block;text-decoration:none;background:#262d35;padding:10px 14px;border-radius:9px;color:#fff;font-size:14px}button{font-family:inherit;border:none;cursor:pointer;background:#ffb875;color:#101317;font-weight:bold}button:hover,a[aria-current],a:hover{background:#c7fa61;color:#131812}video{display:block;width:100%;max-height:70vh;aspect-ratio:16/9;background:#050607;border-radius:12px}nav{margin-top:14px}p{color:#bec5cd;font-size:14px}</style>'+
 '<main><header><h1>'+escape(clip.title)+'</h1><a href="https://acemusic.ai" target="_blank" rel="noopener noreferrer">ACE Music</a><a download="FURU-'+(index+1)+'.mp4" href="'+escape(clip.src)+'">MP4を保存</a></header>'+
 (clip.poster?'<a style="display:inline-block;margin-bottom:10px" download="thumbnail.png" href="'+escape(clip.poster)+'">サムネイルを保存</a>':'')+
 '<video controls playsinline preload="auto" '+(clip.poster?'poster="'+escape(clip.poster)+'" ':'')+'src="'+escape(clip.src)+'"></video>'+
 (clips.length>1?'<nav>'+clips.map((c,i)=>'<a '+(index===i?'aria-current="page" ':'')+'href="'+escape(c.page)+'">'+escape(c.label)+'</a>').join('')+'</nav>':'')+
 '<nav><button id="sound" type="button">音声オンで再生</button><p id="hint" role="status">動画の音量はプレーヤーで調整できます。</p></nav></main><script>'+soundControl+'</script></html>'
}
// An isolated, read-only loopback player. No app session, directory listing or provider access.
export async function openPlayer(items,port=0){
 if(!items.length)throw Error('動画を選んでください');
 const base='/watch/'+randomUUID()+'/',routes=new Map();
 const clips=await Promise.all(items.map(async(item,i)=>{
   const info=await stat(item.file);
   if(!info.isFile()||info.size<1)throw Error('動画を確認できません');
   const posterFile=join(item.file,'..','thumbnail.png');
  const thumb=item.file.endsWith('anime.mp4')?await stat(posterFile).catch(()=>null):null;
  const poster=thumb?.isFile()?base+(i+1)+'.png':null;
  if(poster)routes.set(poster,{file:posterFile,size:thumb.size,type:'image/png'});
  return {...item,poster,size:info.size,page:base+(i+1),src:base+(i+1)+'.mp4'}
 }));
 for(const [i,c] of clips.entries()){
   routes.set(c.page,{html:Buffer.from(playerPage(clips,i))});
   routes.set(c.src,c)
 }
 const host='127.0.0.1';
 const server=createServer((req,res)=>{
  const entry=routes.get(req.url);
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'sha256-"+soundHash+"'; media-src 'self'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
  if(req.headers.host!==host+':'+server.address().port||!entry||!['GET','HEAD'].includes(req.method)){res.writeHead(404);return res.end()}
  if(entry.html){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':entry.html.length});return res.end(entry.html)}
  const {size,file}=entry,range=req.headers.range;
  const m=/^bytes=(\d*)-(\d*)$/.exec(range||'');
  const start=m?(m[1]?Number(m[1]):Math.max(0,size-Number(m[2]))):0;
  const end=m&&m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
  if(range&&(!m||start>end)){res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end()}
  res.writeHead(m?206:200,{'Content-Type':entry.type||'video/mp4','Accept-Ranges':'bytes','Content-Length':end-start+1,...(m?{'Content-Range':'bytes '+start+'-'+end+'/'+size}:{})});
  if(req.method==='HEAD')return res.end();
  const stream=createReadStream(file,{start,end});
  stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res)
 });
 await new Promise((ok,bad)=>server.once('error',bad).listen(port,host,ok));
 const origin='http://'+host+':'+server.address().port;
 return {url:origin+clips[0].page,urls:clips.map(c=>origin+c.page),close:()=>server.close()}
}

import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';

export function selectedClips(ids){
 if(!ids.length||ids.some(id=>!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)))
  throw Error('node player.mjs に再生したい完成動画の実行IDを指定してください');
 const root=fileURLToPath(new URL('./data/',import.meta.url));
 return ids.map((id,i)=>({file:join(root,id,'anime.mp4'),title:'FURU Animation Studio　動画 '+(i+1),label:'動画 '+(i+1)}))
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const player=await openPlayer(selectedClips(process.argv.slice(2)));
 console.log(player.url);
}
