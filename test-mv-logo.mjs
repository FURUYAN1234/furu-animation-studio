import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mvProject} from './mv-plan.mjs';
import {invoke} from './mcp.mjs';
import {start} from './server.mjs';
import {imageModels} from './art.mjs';
import {models} from './providers.mjs';

const transparent='iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAYAAADPRbkKAAAASklEQVR4nO3PMRGAMAAEwRALmIhEJEQiJtBADDADTfgiu/UXf6UAAKxr+zq8zuOeeeTJ3vrrv/rHkZkEpAlIE5AmIE1AmgAAYGUD294EHKfheHEAAAAASUVORK5CYII=';
const opaque='iVBORw0KGgoAAAANSUhEUgAAADAAAAAkCAIAAABAJy5dAAAARUlEQVR4nO3OMRHAIAAEQRILmEBiJEQiJvCAAvJFhoKZ3faLv1IA4GzX9zz6s+O1tnc13Tv+/hCUCEoEJYISQYkgAE43AUR4AxzfsLavAAAAAElFTkSuQmCC';
const id='01234567-89ab-cdef-0123-456789abcdef';

test('MV and short projects preserve old font fade and keep new title settings',()=>{
 const input={title:'潮騒',titlePlacement:'both',song:id,cuts:[{asset:id,from:0,to:8,frames:192}]};
 const old=mvProject(input);
 assert.equal(old.titleStyle,'font');
 assert.equal(old.titleEffect,'fade');
 assert.deepEqual(old.titleCues,[{start:0,end:64},{start:128,end:192}]);
 for(const format of ['mv','short']){
  const project=mvProject({...input,format,titleStyle:'ai',titleLogo:id,titleEffect:'assemble'});
  assert.equal(project.titleStyle,'ai');
  assert.equal(project.titleLogo,id);
  assert.equal(project.titleEffect,'assemble');
  assert.deepEqual(project.titleCues,old.titleCues);
 }
 assert.deepEqual(mvProject({...input,titleStyle:'none'}).titleCues,[]);
 assert.throws(()=>mvProject({...input,titleStyle:'upload'}),/題字を指定/);
 assert.throws(()=>mvProject({...input,titleStyle:'upload',titleLogo:'invalid'}),/画像の番号/);
});

test('MCP scene export forwards the three title fields intact', async()=>{
 const args={runId:id,confirmed:true,title:'潮騒',titlePlacement:'ending',titleLogo:id,titleStyle:'upload',titleEffect:'none'};
 const app={op:async (method,input)=>method==='status'?{productionMode:'mv'}:{method,input}};
 assert.deepEqual(await invoke(app,'studio_scene_export',args),{method:'scene-export',input:args});
});

test('local route and MCP suggest, authorize, import, generate and safely serve transparent title PNG', async t=>{
 const calls=[];
 const direction={design:{lettering:'地図の等高線から描く。',palette:'琥珀色と真鍮色。',
  composition:'中心を空けた二段。',entrance:'強拍で完成した字形を出す。'},effect:'none'};
 const app=await start({hasKey:key=>key==='openai',send:async (url,input)=>{
  calls.push({url,input});
  if(url.endsWith('/responses'))return {model:models.openai,output:[{content:[{type:'output_text',text:JSON.stringify(direction)}]}]};
  return {model:imageModels.gpt,data:[{b64_json:transparent}]};
 }},{port:0,stdio:true});
 t.after(()=>app.close());
 const home=await fetch(app.origin);
 const cookie=home.headers.get('set-cookie').split(';')[0];
 const post=async (route,input)=>{
  const response=await fetch(app.origin+'/'+route,{method:'POST',headers:{'content-type':'application/json',origin:app.origin,cookie},body:JSON.stringify(input)});
  return [response.status,await response.json()];
 };
 await post('production-mode',{value:'mv'});
 const input={format:'mv',title:'大空の都市',brief:'街路を疾走する。\n朱の差し色。',style:'冒険'};
 const proposed=await invoke(app,'studio_mv_logo',{...input,action:'suggest'});
 assert.equal(proposed.effect,'assemble');
 assert.match(proposed.prompt,/大空の都市/);
 assert.match(proposed.prompt,/街路を疾走する。 朱の差し色。/);
 assert.equal(calls.length,0);
 assert.equal((await post('mv-logo',{...input,action:'generate'}))[0],400);
 assert.equal((await post('mv-logo',{...input,action:'direct'}))[0],400);
 assert.equal((await post('mv-logo',{...input,action:'import',base64:transparent}))[0],400);
 assert.equal((await post('mv-logo',{...input,action:'import',base64:opaque,confirmed:true}))[0],400);
 assert.equal((await post('mv-logo',{...input,action:'import',base64:transparent.slice(0,-24),confirmed:true}))[0],400);
 assert.equal((await post('mv-logo',{...input,action:'suggest',format:'short'}))[0],400);
 const [importStatus,imported]=await post('mv-logo',{...input,action:'import',base64:'data:image/png;base64,'+transparent,confirmed:true});
 assert.equal(importStatus,200,imported.error);
 assert.equal(calls.length,0);
 assert.match(imported.preview,/^data:image\/png;base64,/);
 const asset=app.origin+'/mv-logo/'+imported.id;
 assert.equal((await fetch(asset)).status,403);
 const file=await fetch(asset,{headers:{cookie}});
 assert.equal(file.headers.get('content-type'),'image/png');
 assert.equal(Buffer.from(await file.arrayBuffer()).toString('base64'),imported.preview.split(',')[1]);
 assert.equal((await fetch(app.origin+'/mv-logo/'+id,{headers:{cookie}})).status,404);
 const directed=await invoke(app,'studio_mv_logo',{...input,action:'direct',confirmed:true});
 assert.deepEqual(directed.design,direction.design);
 assert.equal(directed.effect,'none');
 assert.equal(calls[0].url,'https://api.openai.com/v1/responses');
 assert.equal(calls[0].input.model,models.openai);
 assert.equal(calls[0].input.store,false);
 assert.equal(calls[0].input.text.format.type,'json_schema');
 assert.equal((await post('mv-logo',{...input,action:'generate',design:{palette:'琥珀'},confirmed:true}))[0],400);
 const generated=await invoke(app,'studio_mv_logo',
  {...input,action:'generate',design:directed.design,effect:directed.effect,confirmed:true});
 assert.notEqual(generated.id,imported.id);
 assert.equal(calls.length,2);
 assert.equal(calls[1].url,'https://api.openai.com/v1/images/edits');
 assert.equal(calls[1].input.background,'transparent');
 assert.equal(calls[1].input.size,'1536x864');
 assert.equal(calls[1].input.output_format,'png');
 assert.equal(calls[1].input.n,1);
 assert.equal(calls[1].input.model,imageModels.gpt);
 assert.match(calls[1].input.prompt,/地図の等高線/);
 assert.equal(calls[1].input.images.length,1);
 const canvas=Buffer.from(calls[1].input.images[0].image_url.split(',')[1],'base64');
 assert.equal(canvas.readUInt32BE(16),512);
 assert.equal(canvas.readUInt32BE(20),512);
 await post('production-mode',{value:'short'});
 await invoke(app,'studio_mv_logo',{...input,format:'short',action:'generate',confirmed:true});
 assert.equal(calls[2].input.size,'864x1536');
});
