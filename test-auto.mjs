import assert from 'node:assert/strict'
import {test} from 'node:test'
import {direct,validate,completeAutomatic} from './providers.mjs'
import {categoryDirection,currentOperation,dialogueMismatch,finishSpecs} from './ui.js'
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
test('the progress row identifies the active stage and does not reuse old cut names',()=>{
 const task={id:'test',busy:true,stage:'H3 • カット 2 / 3',start:1000,cutLabels:['導入','反応','余韻'],job:'job',phase:'演算中'};
 assert.deepEqual(currentOperation(task,{}),{message:'映像生成（H3） • カット 2 / 3　反応　演算中',start:1000,detail:'result'});
 assert.equal(currentOperation({...task,cutLabels:undefined},{}).message,'映像生成（H3） • カット 2 / 3　演算中');
 assert.equal(currentOperation(task,{},2000).start,2000);
 assert.equal(currentOperation({},{busy:true,stage:'ComfyUI 起動確認中',start:3000}).detail,'setup');
 assert.deepEqual(currentOperation({id:'test',error:'生成エラー'},{}),{message:'生成エラー',detail:'result'});
 assert.equal(currentOperation({},{}),null);
});
test('a supplied transcript catches omitted and rewritten lines, and ensures narration stays off screen',()=>{
 const source='この小説、AIレビューまで付いてるね。\nその感想もAIが書いたの？\n［語り］五人は原稿を見つめる。';
 const shots=[{line:'この小説、AIレビューまで付いてるね。'},{line:'その感想もAIが書いたの?'},{line:'五人は原稿を見つめる。',speechMode:'off'}];
 assert.equal(dialogueMismatch('',shots),'');
 assert.equal(dialogueMismatch(source,shots),'');
 assert.match(dialogueMismatch(source,[shots[0],shots[2]]),/3件に対し、台本は2件/);
 assert.match(dialogueMismatch(source,[{line:'この小説、AIで書いたって。'},...shots.slice(1)]),/1件目/);
 assert.match(dialogueMismatch(source,[...shots.slice(0,2),{...shots[2],speechMode:'drive'}]),/3件目/);
});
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
