import assert from 'node:assert/strict'
import {test} from 'node:test'
import {direct,validate,completeAutomatic} from './providers.mjs'
import {categoryDirection,finishSpecs} from './ui.js'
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
test('category formats send distinct direction without replacing the manga dialogue',async()=>{
 assert.equal(categoryDirection('日常コメディ','音楽を軸にした映像'),'日常コメディ、音楽を軸にした映像')
 const formats=[
  ['予告編・作品PV','結末やオチを先に説明するカットは加えない'],
  ['キャラクター紹介','原稿にない名前、プロフィール、関係性を作らない'],
  ['ナレーション付き解説','ナレーションは画面外の声として扱い']
 ]
 for(const [format,brief] of formats){
  let prompt;
  const api={send:async(_url,request)=>{
   prompt=request.input[0].content[0].text;
   const plan={music:'',shots:[{...shot,style:'普通',seconds:3,label:'屋外'}]};
   return {output:[{content:[{type:'output_text',text:JSON.stringify(plan)}]}]};
  }};
  const p=await direct(api,{width:640,height:640,note:categoryDirection('ドラマ',format),automatic:false});
  assert.ok(prompt.includes('ドラマ、'+format));
  assert.ok(prompt.includes(brief));
  assert.ok(prompt.includes('日本漫画の読順と話者、全台詞を保つ'));
  assert.equal(p.shots[0].line,shot.line);
 }
})
