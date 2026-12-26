import {test} from 'node:test';
import assert from 'node:assert/strict';
import {finishSpecs,validateFinish} from './ui.js';
import {invoke} from './mcp.mjs';
import {start} from './server.mjs';
process.env.STUDIO_PORT='0';
test('MCP short brief, review, partial tuning and bounds',async()=>{
 const board={image:'data:image/png;base64,AAAA',width:1200,height:1600,finish:{musicGain:8},music:'pop',title:'四季',shots:[{box:[0,0,500,500],label:'test',actor:'A',voice:'Kore',seconds:5,seed:1,line:'こんにちは',style:'明るく',subject:'woman',action:'turn'}]};
 let brief='';
 const app=await start({hasKey:()=>true,send:async(url,p)=>{brief=p.input[0].content[0].text;return {output:[{content:[{type:'output_text',text:JSON.stringify(board)}]}]}}});
 try{
 await app.op('draft',{...board,actorMotion:'走り出す',worldMotion:'旧指定の旗',cameraWork:'旧指定の移動'});
 const {scenario}=await invoke(app,'studio_plan',{confirmed:true,scenarioModel:'gpt-6.3-astra',brief:'四季を駆け足で',worldMotion:'落ち葉が舞う',cameraWork:''});
 assert.equal(scenario.shots[0].line,'こんにちは')
 assert.equal(scenario.shots[0].action,'turn')
 assert.equal(scenario.music,'pop')
 assert.ok(!JSON.stringify(scenario).includes('base64'))
 assert.match(brief,/四季を駆け足で/);
 assert.match(brief,/接触は一度/);
 assert.match(brief,/events.percent/);
 assert.match(brief,/走り出す/);
 assert.match(brief,/落ち葉が舞う/);
 assert.doesNotMatch(brief,/旧指定/);
 const pending=(await app.op('status')).review.proposal;
 assert.equal(pending.actorMotion,'走り出す');
 assert.equal(pending.worldMotion,'落ち葉が舞う');
 assert.equal(pending.cameraWork,'');
 await assert.rejects(invoke(app,'studio_render',{confirmed:true}),/提案/);
 await app.op('reviewed');
 await invoke(app,'studio_propose',{finish:{captionSize:55}});
 assert.deepEqual((await app.op('status')).review.proposal.finish,{musicGain:8,captionSize:55});
 for(const v of [{markTime:-1},{captionColor:'#fff'},{voiceRate:900},{preset:'invalid'},{musicGain:Infinity},{arbitrary:'yes'}])assert.throws(()=>validateFinish(v));
 assert.equal(Object.keys(validateFinish(Object.fromEntries(Object.entries(finishSpecs).map(([k,a])=>[k,a[1]])))).length,29)
 }finally{app.close()}
});
import {validateSounds,planSounds,sounds} from './ui.js';
test('sound effects follow scene action, retain opt-outs and reject invalid timing',()=>{
 const a=planSounds({action:'cart rolling through a splash'})
 assert.deepEqual(a.events.map(x=>x.kind),['wheels','splash'])
 assert.deepEqual(planSounds({...a,events:[]}).events,[])
 for(const kind of Object.keys(sounds))validateSounds({events:[{kind,percent:20,pan:50,gain:180}]})
 for(const e of [{percent:100},{at:-1},{at:2},{percent:3,at:1},{percent:1,gain:-1},{at:1,pan:101},{at:0,kind:'constructor'}])assert.throws(()=>validateSounds({seconds:2,events:[{kind:'glass',...e}]}))
})
