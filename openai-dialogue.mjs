import {voicesAI} from './routing.mjs'
import {randomUUID} from 'node:crypto'
import {writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
export const model='gpt-realtime-2.1-mini'
export async function record(api,folder,p){
 if(p?.confirmed!==true||api.allowWrite===false||!api.hasKey('openai')||typeof api.speechChannel!=='function')throw Error('OpenAI音声生成の許可が必要です')
 const {voice,line,style}=p
 if(!voicesAI.includes(voice)||typeof line!=='string'||!line.trim()||line.length>200||typeof style!=='string'||style.length>1800)throw Error('台詞・声・演技を確認してください')
 const response={conversation:'none',output_modalities:['audio'],audio:{output:{voice,format:{type:'audio/pcm',rate:24000}}},
 instructions:'You are a Japanese voice actor for an original animated film. Say only the exact supplied Japanese text once, verbatim. Do not explain, add, translate or repeat anything. Natural conversational Japanese in one short breath. No music. '+style,
 input:[{type:'message',role:'user',content:[{type:'input_text',text:line}]}]}
 await mkdir(folder,{recursive:true})
 const ch=api.speechChannel()
 if(!ch)throw Error('OpenAI Realtimeに接続できません')
 const frames=[]
 let receipt={}
 const pcm=await new Promise((resolve,reject)=>{
  let sent=false,finished=false
  const done=(e)=>{if(finished)return;finished=true;clearTimeout(timer);ch.close();e?reject(Error(e)):resolve(Buffer.concat(frames))}
  const timer=setTimeout(()=>done('Realtime制限時間超過'),115000)
  ch.on('close',()=>done('Realtime接続終了'))
  ch.on('message',b=>{
   let msg;try{msg=JSON.parse(b)}catch{return done('Realtime応答不正')}
   if(msg.type==='session.created'&&!sent){sent=true;ch.send(JSON.stringify({type:'response.create',response}))}
   if(msg.type==='response.output_audio.delta'){
    if(!sent||typeof msg.delta!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(msg.delta))return done('Realtime音声データ不正')
    frames.push(Buffer.from(msg.delta,'base64'))
   }
   if(msg.type==='error')return done('Realtime API エラー'+(Number.isInteger(msg.status)?' HTTP '+msg.status:''))
   if(msg.type==='response.done'){receipt={status:msg.response?.status==='completed'?'completed':'incomplete'};done(receipt.status==='completed'?null:'Realtime生成未完了')}
  })
 })
 if(pcm.length<4800||pcm.length%2||pcm.length>48000*30||!pcm.some(v=>v))throw Error('音声の長さが不正です')
 const h=Buffer.alloc(44)
 h.write('RIFF');h.writeUInt32LE(36+pcm.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(24000,24);h.writeUInt32LE(48000,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40)
 const id=randomUUID()
 await writeFile(join(folder,id+'.audio'),Buffer.concat([h,pcm]),{flag:'wx'})
 return {id,model,voice,seconds:pcm.length/48000,receipt}
}