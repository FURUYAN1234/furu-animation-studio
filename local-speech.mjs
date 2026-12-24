import WebSocket from './vendor/ws/index.js'
import {EventEmitter} from 'node:events'
import {model} from './openai-dialogue.mjs'

// The browser never receives an API key or an upstream event.
export function localChannel(key,channels,Socket=WebSocket){
 if(!key)return null
 const output=new EventEmitter()
 const ws=new Socket('wss://api.openai.com/v1/realtime?model='+model,{
   headers:{Authorization:'Bearer '+key},followRedirects:false,handshakeTimeout:20000,maxPayload:8*1024*1024
 })
 let finished=false,sent=false,total=0
 const close=()=>{
   if(finished)return
   finished=true
   channels.delete(output)
   ws.terminate()
   output.emit('close')
 }
 output.close=close
 channels.add(output)
 ws.on('close',close);ws.on('error',close)
 ws.on('unexpected-response',(_,res)=>{
   res.resume()
   output.emit('message',JSON.stringify({type:'error',status:res.statusCode}))
   close()
 })
 ws.on('message',(b,binary)=>{
   if(finished||binary||(total+=b.length)>16*1024*1024||b.includes(key))return close()
   let e;try{e=JSON.parse(b)}catch{return close()}
   if(['session.created','response.output_audio.delta','response.done','error'].includes(e.type))output.emit('message',b)
 })
 output.send=body=>{
   if(sent||finished||body.includes(key)||ws.readyState!==WebSocket.OPEN)return close()
   sent=true;ws.send(body,e=>{if(e)close()})
 }
 return output
}
