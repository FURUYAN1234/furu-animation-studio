import {test} from 'node:test'
import assert from 'node:assert/strict'
import {start} from './server.mjs'
import {invoke} from './mcp.mjs'
import {scenarioRequest} from './providers.mjs'
import {scenarioRoute,matchProviders,needs,artRoute,voiceRoute} from './routing.mjs'
const image='data:image/png;base64,iVBORw0KGgo='
const req={image,width:1000,height:1000,shots:[],music:'',automatic:true}
const sample={title:'春',music:'',shots:[{actor:'花',line:'春だね',subject:'woman',action:'turn to the left',voice:'Kore',seconds:3,box:[0,0,780,940],art:'duo'}]}
for(const provider of ['openai','gemini'])test('single provider manga, storyboard and MCP '+provider,async t=>{
 const keys={[provider]:true},calls=[]
 const app=await start({hasKey:k=>!!keys[k],send:async(url,body)=>{
  calls.push({url,body});const text=JSON.stringify(sample)
  return {model:body.model,...(provider==='openai'?{output:[{content:[{type:'output_text',text}]}]}:{steps:[{type:'model_output',content:[{type:'text',text:'noise',thought:true},{type:'text',text}]}]})}
 }},{port:0})
 t.after(()=>app.close())
 const m=provider==='gemini'?'gemini-4-carbon':'gpt-6.3-astra'
 assert.equal(scenarioRoute({},keys).model,m)
 const resolved=matchProviders({...sample,aiMode:'custom'},keys)
 assert.deepEqual(needs(resolved),[provider])
 assert.equal(voiceRoute(resolved,{voiceProvider:provider==='openai'?'gemini':'openai'}).provider,provider)
 assert.equal(artRoute(resolved,{art:'raw'}),'raw')
 for(const art of ['nano','gpt','depth','stage','panorama','duo','layers'])assert.deepEqual(needs({...resolved,shots:[{art}]}),[provider])
 await app.op('draft',{...req})
 const result=await invoke(app,'studio_plan',{confirmed:true,...(provider==='gemini'?{scenarioModel:'gemini-4-neon'}:{})})
 assert.equal(result.scenario.scenarioModel,provider==='gemini'?'gemini-4-neon':m)
 assert.equal(result.scenario.shots[0].line,'春だね')
 assert.equal(calls[0].body.store,false)
 assert.equal(calls[0].url,provider==='gemini'?'https://generativelanguage.googleapis.com/v1beta/interactions':'https://api.openai.com/v1/responses')
 assert.equal((await app.op('plan',req)).model,m)
 await assert.rejects(app.op('plan',{...req,scenarioModel:provider==='openai'?'gemini-4-carbon':'gpt-6.3-astra'}),/未接続/)
 await assert.rejects(app.op('plan',{...req,scenarioModel:'not-allowed'}),/シナリオ/)
 assert.equal(calls.length,2)
})
test('both: Carbon default, no implicit retry or model mismatch',async()=>{
 const hasKey=()=>true
 assert.equal(scenarioRoute({},{openai:true,gemini:true}).model,'gemini-4-carbon')
 let calls=0
 await assert.rejects(scenarioRequest({hasKey,send:async()=>{calls++;return {model:'gemini-4-neon'}}},{},{input:[]}),/異なります/)
 await assert.rejects(scenarioRequest({hasKey,send:async()=>{calls++;throw Error('HTTP 429')}},{},{input:[]}),/429/)
 assert.equal(calls,2)
})
test('music skill selects YuE2 by default, respects standard, refuses unsupported modes',async t=>{
 const calls=[]
 const mock={op:async(route,p)=>route==='status'?{productionMode:'mv'}:calls.push([route,p])}
 await invoke(mock,'studio_mv_score',{confirmed:true})
 await invoke(mock,'studio_mv_score',{confirmed:true,musicEngine:'flash'})
 assert.deepEqual(calls.map(([name,p])=>[name,p.musicEngine]),[['mv-score','yue2'],['mv-score','flash']])
 const app=await start({hasKey:()=>false},{port:0})
 t.after(()=>app.close())
 await assert.rejects(app.op('mv-score',{musicEngine:'step'}),/音質/)
 await assert.rejects(app.op('install',{group:'YuE2',confirm:true}),/規約/)
})
