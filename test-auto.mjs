import assert from 'node:assert/strict'
import {test} from 'node:test'
import {direct,validate,completeAutomatic} from './providers.mjs'
import {finishSpecs} from './ui.js'
const shot={actor:'弟',voice:'Puck',voiceGroup:'unknown',action:'running',subject:'young man',box:[10,20,920,900],line:'姉ちゃん、上！'}
function ask(plan,automatic=true){
 return direct({send:async()=>({output:[{content:[{type:'output_text',text:JSON.stringify(plan)}]}]})},{width:640,height:640,automatic})
}
test('Auto can render without confirming a missing voice, retains roles, defaults and time cues',async()=>{
 const p=await ask({title:'雨',bpm:86,shots:[shot,{...shot,voice:'Kore',musicLevel:0,lead:0,events:[],speechMode:'off'}]})
 assert.deepEqual(p.shots.map(s=>s.voiceGroup),['male','male'])
 assert.equal(p.shots[0].events[0].kind,'steps')
 assert.equal(p.shots[1].musicLevel,0)
 assert.equal(p.shots[1].lead,0)
 assert.deepEqual(p.shots[1].events,[])
 assert.equal(p.shots[1].speechMode,'off')
 assert.equal(p.finish.bpm,86)
 assert.equal(p.showAuthor,false)
 assert.equal(p.seEnabled,true)
 assert.equal(p.quality,'anime1080')
 assert.deepEqual(Object.keys(p.finish),Object.keys(finishSpecs))
 assert.doesNotThrow(()=>validate(p))
})
test('Cover and silent story never invent speech, title or credit',async()=>{
 const p=await ask({shots:[{...shot,line:'',actor:'',action:'horror'}]})
 assert.equal(p.shots[0].line,'')
 assert.equal(p.showTitle,false)
 assert.equal(p.subtitles,false)
 assert.match(p.music,/Tense/)
})
test('Auto validation still rejects broken action or SE, manual keeps unknown voices',async()=>{
 await assert.rejects(ask({shots:[{...shot,action:''}]}),/カット/)
 await assert.rejects(ask({shots:[{...shot,events:[{kind:'clang',percent:140}]}]}),/効果音/)
 assert.throws(()=>completeAutomatic({shots:[]}))
 assert.equal((await ask({music:'',shots:[{...shot,style:'普通',seconds:3,label:'屋外'}]},false)).shots[0].voiceGroup,'unknown')
})
