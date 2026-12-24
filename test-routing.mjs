import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {mkdtemp,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {voiceRoute,artRoute,needs,requireProviders,validateRoutes,advice} from './routing.mjs'
import {speechKey,speech} from './providers.mjs'
import {localChannel} from './local-speech.mjs'
import {start} from './server.mjs'
import {invoke} from './mcp.mjs'
const s={label:'星',actor:'ロボ',voice:'Aoede',voiceGroup:'female',line:'見つけた。',style:'喜んで',subject:'robot',action:'nod',box:[0,0,160,100],seed:18,seconds:2,art:'raw'}
const board={music:'',shots:[s]},ai={...board,aiMode:'openai'},custom={...board,aiMode:'custom'}
test('modes resolve only necessary providers and keep unmodified input',()=>{
 assert.equal(voiceRoute(board,s).provider,'gemini')
 assert.equal(voiceRoute(ai,s).voice,'marin')
 assert.equal(voiceRoute(custom,{...s,voiceProvider:'openai',openaiVoice:'ash'}).voice,'ash')
 assert.deepEqual(needs({...ai,shots:[{...s,art:'duo'}]}),['openai'])
 assert.deepEqual(needs({...custom,shots:[s,{...s,actor:'B',voiceProvider:'openai'}]}),['gemini','openai'])
 assert.equal(artRoute(ai,s),'raw')
 assert.equal(artRoute({...custom,artProvider:'nano'},{art:'gpt'}),'nano')
 assert.deepEqual(needs({shots:[{...s,line:''}]}),[])
 assert.throws(()=>requireProviders({hasKey:k=>k==='openai'},board),/Gemini/)
 assert.throws(()=>validateRoutes({...custom,shots:[s,{...s,voiceProvider:'openai'}]}),/全カット/)
 assert.throws(()=>validateRoutes({...ai,shots:[{...s,openaiVoice:'bad'}]}))
 assert.notEqual(speechKey(s),speechKey(s,ai))
 assert.notEqual(speechKey(s,ai),speechKey({...s,style:'ささやく'},ai))
 assert.match(advice('h3','CUDA out of memory'),/GPU.*Muse/)
 assert.match(advice('gemini','HTTP 429'),/上限.*OpenAI/)
})
test('voice requires approval, isolated cache, upstream rejection never switches provider',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'studio-routing-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 let calls=0
 const api={hasKey:()=>true,send(){throw Error('unexpected provider')},speechChannel(){
  calls++
  const ch=new EventEmitter(),emit=e=>ch.emit('message',JSON.stringify(e))
  ch.close=()=>{}
  ch.send=b=>{
   assert.equal(JSON.parse(b).response.audio.output.voice,'marin')
   emit({type:'response.output_audio.delta',delta:Buffer.alloc(5000,1).toString('base64')})
   emit({type:'response.done',response:{status:'completed'}})
  }
  queueMicrotask(()=>emit({type:'session.created'}))
  return ch
 }}
 await assert.rejects(speech(api,s,dir,ai),/料金/)
 assert.equal(calls,0)
 const p={...ai,speechApproved:true}
 const id=await speech(api,s,dir,p)
 assert.equal((await readFile(join(dir,id+'.wav'))).length,5044)
 assert.equal(await speech(api,s,dir,p),id)
 assert.equal(calls,1)
 await assert.rejects(speech({...api,speechChannel:()=>null},{...s,line:'別の台詞'},dir,p),/Realtime/)
})
test('server and MCP stop before billing when denied',async t=>{
 const app=await start({hasKey:k=>k==='openai',allowWrite:false},{port:0})
 t.after(()=>app.close())
 await assert.rejects(app.op('voice',board),/gemini/)
 await assert.rejects(app.op('voice',ai),/料金/)
 await assert.rejects(invoke(app,'studio_mv_dialogue',{...s}),/承認/)
 await assert.rejects(invoke(app,'studio_mv_dialogue',{...s,confirmed:true}),/ショート/)
 await app.op('production-mode',{value:'mv'})
 await assert.rejects(invoke(app,'studio_mv_dialogue',{...s,confirmed:true}),/許可/)
})
test('local transport allows only one outbound event and suppresses credential echo',()=>{
 const token='test-secret',channels=new Set()
 let socket,count=0
 class Fake extends EventEmitter{
  constructor(url,opt){super();socket=this;this.readyState=1;assert.equal(new URL(url).host,'api.openai.com');assert.equal(opt.followRedirects,false);assert.equal(opt.headers.Authorization,'Bearer '+token)}
  send(){count++}terminate(){}
 }
 const ch=localChannel(token,channels,Fake)
 ch.on('message',()=>assert.fail('echo'))
 ch.send('{}');ch.send('{}')
 assert.equal(count,1);assert.equal(channels.size,0)
 const ch2=localChannel(token,channels,Fake)
 ch2.on('message',()=>assert.fail('echo'))
 socket.emit('message',Buffer.from(JSON.stringify({type:'error',token})),false)
 assert.equal(channels.size,0)
})

test('replacement PCM WAV preflight rejects non-WAV or truncated audio before generation',async t=>{
 const {writeFile}=await import('node:fs/promises')
 const {checkPcm}=await import('./server.mjs')
 const dir=await mkdtemp(join(tmpdir(),'studio-pcm-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const f=join(dir,'sample.audio')
 const b=Buffer.from('524946462600000057415645666d74201000000001000100803e0000007d00000200100064617461020000000000','hex')
 await writeFile(f,b)
 await checkPcm(f)
 await writeFile(f,b.subarray(0,44))
 await assert.rejects(checkPcm(f),/WAV/)
 await writeFile(f,'invalid')
 await assert.rejects(checkPcm(f),/WAV/)
})

test('review uses the active cast and rejects an unrelated recording for the same line',async t=>{
 const {inspect}=await import('./review.mjs')
 const {normalizeChecks}=await import('./ui.js')
 const dir=await mkdtemp(join(tmpdir(),'studio-voice-review-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const checks=Object.fromEntries(Object.keys(normalizeChecks()).map(k=>[k,k==='voice']))
 const input=async()=>({frames:120,events:[],rows:[{cut:1,times:[],results:{voice:'match'}}]})
 for(const p of [board,ai,{...custom,voiceProvider:'openai'}]){
  const correct=speechKey(s,p)
  const wrong=speechKey(s,p===board?ai:board)
  const verify=async audio=>(await inspect(input,dir,'test',{...p,checks,shots:[{...s,audio}]})).rows[0]
  const row=await verify(correct)
  assert.equal(row.voice,p===board?'Aoede':'marin')
  assert.equal(row.results.voice,'match')
  assert.equal((await verify(wrong)).results.voice,'issue')
 }
})
