// Shared by the editor and server. Resolving a route must never submit work.
export const voicesAI=['marin','cedar','coral','sage','ash','alloy','echo','shimmer','verse']
const defaults={Aoede:'marin',Kore:'coral',Zephyr:'shimmer',Leda:'sage',Callirrhoe:'alloy',Puck:'cedar',Charon:'echo',Fenrir:'ash',Orus:'verse',Achird:'cedar'}
const one=(v,values)=>{if(!values.includes(v))throw Error('使用するAIの設定を確認してください');return v}
export function voiceRoute(p,s){
 const mode=one(p.aiMode??'standard',['standard','openai','gemini','custom'])
 const role=one(s.voiceProvider??'inherit',['inherit','openai','gemini'])
 const base=one(p.voiceProvider??'gemini',['gemini','openai'])
 const voice=one(s.openaiVoice??defaults[s.voice]??(s.voiceGroup==='male'?'cedar':'marin'),voicesAI)
 const provider=mode==='custom'?(role==='inherit'?base:role):mode==='openai'?'openai':'gemini'
 return {provider,voice:provider==='openai'?voice:s.voice,openaiVoice:voice}
}
export function artRoute(p,s){
 const source=s.art||'raw'
 const preferred=one(p.artProvider??'original',['original','gpt','nano'])
 if(source==='raw'||s.pvCard)return 'raw'
 if(p.aiMode==='openai')return 'gpt'
 if(p.aiMode==='gemini')return ['duo','gpt','panorama'].includes(source)?'nano':source
 if(p.aiMode==='custom'&&preferred!=='original')return preferred
 return source
}
export function needs(p){
 const required=new Set()
 for(const [i,s] of p.shots.entries()){
   if(s.line?.trim())required.add(voiceRoute(p,s).provider)
   const a=artRoute(p,s)
   if(a==='raw'||p.sceneCuts?.[i])continue
   if(a!=='gpt')required.add('gemini')
   if(['gpt','duo','panorama'].includes(a))required.add('openai')
 }
 return [...required]
}
export function advice(stage,error){
 const t=String(error?.message??error)
 const reason=/401|403|認証/.test(t)?'接続・権限':/429|quota|rate.limit|上限|残高不足|balance|credit/i.test(t)?'利用上限・残高':
 /out of memory|cuda|vram|メモリ不足/i.test(t)?'GPUメモリ':
 /timeout|timed out|fetch failed|ECONN|5\d\d\b|通信|接続終了/i.test(t)?'通信・サービス':
 /未接続|登録|権限|401|403|認証/.test(t)?'接続・権限':'生成結果・実行環境'
 const steps={gemini:'同じ話者の全カットをOpenAI音声に変更',openai:'同じ話者の全カットをGemini音声に変更',art:'原画をGPT Image、Nano Bananaまたは漫画の直接参照に変更',music:'Soundで用意したBGMを取り込む',effects:'効果音・環境音を音声ファイルで差し替える',h3:'尺と送信条件を確認してからMuseを選択',muse:'送信済みの結果を確認してからH3を選択',plan:'Codexで台本を作成しMCPの提案から反映'}
 return reason+'。対処案　'+(steps[stage]||'設定と出力を確認')+'。自動再送・自動切替はしません。'
}
export function requireProviders(api,p){
 for(const provider of needs(p))if(!api.hasKey(provider)){
  const voice=p.shots.some(s=>s.line?.trim()&&voiceRoute(p,s).provider===provider)
  throw Error((provider==='openai'?'OpenAI':'Gemini')+' 未接続。'+advice(voice?provider:'art','未接続'))
 }
}
export function validateRoutes(p){
 scenarioRoute(p);voiceRoute(p,{});artRoute(p,{})
 const voices=new Map()
 for(const s of p.shots){
   const v=voiceRoute(p,s)
   if(!s.line?.trim())continue
   const k=s.actor.trim(),id=v.provider+'/'+v.voice+'/'+(s.voiceProfile||'')
   if(voices.has(k)&&voices.get(k)!==id)throw Error(k+'の音声AIと声を全カットで統一してください')
   voices.set(k,id)
 }
}

export const scenarioModels={
 'gemini-4-carbon':{provider:'gemini',label:'Gemini 4 Carbon'},
 'gemini-4-neon':{provider:'gemini',label:'Gemini 4 Neon'},
 'gpt-6.3-astra':{provider:'openai',label:'GPT-6.3 Astra'}
}
export function scenarioRoute({scenarioModel,aiMode}={},keys={}){
 const model=scenarioModel??(keys.gemini&&(!keys.openai||aiMode!=='openai')?'gemini-4-carbon':'gpt-6.3-astra')
 if(typeof model!=='string'||!Object.hasOwn(scenarioModels,model))throw Error('シナリオのAIを選び直してください')
 return {model,...scenarioModels[model]}
}
export function singleProvider(keys={}){
 return Boolean(keys.gemini)===Boolean(keys.openai)?null:keys.gemini?'gemini':'openai'
}
export function matchProviders(p,keys){
 const only=singleProvider(keys)
 if(!only)return p
 return {...p,aiMode:only,voiceProvider:only,artProvider:only==='gemini'?'nano':'gpt'}
}
