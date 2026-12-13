import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pageNumber,ordered,layout,readingOrder,validatePages,pagePrompt} from './ui.js'
test('page numbers win over timestamps',()=>{
 assert.equal(pageNumber('本_００２ページ_20261127_150000.png'),2)
 assert.equal(pageNumber('p10.jpg'),10)
 assert.equal(pageNumber('image_20261212.png'),null)
 assert.deepEqual(ordered([{name:'p10.png'},{name:'p2.png'}]).items.map(x=>x.name),['p2.png','p10.png'])
 assert.equal(ordered([{name:'a.png'},{name:'b.png'}]).numeric,false)
})
test('content order, stable dialogue sequence and guard against missing pages',()=>{
 const p=layout(['back','front'].map(name=>({name,width:900,height:1200})))
 const a={page:1,box:[0,0,180,200]},b={page:2,box:[0,1224,900,1500]}
 const s={pageOrder:[2,1],shots:[a,b,{...b,label:'line2'}]}
 assert.deepEqual(readingOrder(s,p).shots.map(x=>x.page),[2,2,1])
 assert.equal(readingOrder(s,p).shots[1].label,'line2')
 assert.match(pagePrompt(p),/author/)
 assert.throws(()=>readingOrder({...s,shots:[a]},p))
 assert.throws(()=>readingOrder({...s,pageOrder:[2,2]},p))
 assert.throws(()=>readingOrder({...s,shots:[a,{...b,page:1}]},p))
 assert.throws(()=>validatePages({...p,pages:[p.pages[0],p.pages[0]]}))
 assert.equal(readingOrder(s,{...p,fixedOrder:true}).shots[0].page,1)
})


import {direct} from './providers.mjs'
test('one cast voice across narration and dialogue, unrelated roles stay separate',async()=>{
 const shots=['青（語り）','青','青（幼少期）','隣人（語り）'].map((actor,i)=>({
  actor,voiceGroup:'female',voice:i?'Kore':'Zephyr',label:'scene',seconds:2,line:'声',action:'nod',subject:'woman',style:'bright',box:[20,40,350,900]
 }))
 let prompt
 const api={send:async(url,r)=>{prompt=r.input[0].content[0].text;return {output:[{content:[{type:'output_text',text:JSON.stringify({music:'koto',shots})}]}]}}}
 const out=await direct(api,{width:900,height:1200})
 assert.match(prompt,/変化後の状態を後続各カットのactionとlocation/)
 assert.equal(out.shots[0].voice,out.shots[1].voice)
 assert.equal(out.shots[0].speechMode,'off')
 assert.equal(out.shots[1].speechMode,undefined)
 assert.equal(out.shots[2].actor,'青（幼少期）')
 assert.equal(out.shots[3].actor,'隣人（語り）')
})
