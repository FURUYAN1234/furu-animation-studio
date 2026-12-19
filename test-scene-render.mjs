import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,readFile,readdir,rename,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSceneRenderer,replaceJson} from './scene-render.mjs';

function blocked(code){
 return Object.assign(new Error('file operation blocked'),{code});
}

test('a transient Windows reader lock preserves the previous atomic snapshot during retry',async t=>{
 const folder=await mkdtemp(join(tmpdir(),'studio-state-'));
 t.after(()=>rm(folder,{recursive:true,force:true}));
 const state=join(folder,'progress.json');
 await replaceJson(state,{phase:'before'});
 let attempts=0;
 await replaceJson(state,{phase:'after'},{
  platform:'win32',
  async renameFile(draft,path){
   assert.equal(path,state);
   assert.equal(JSON.parse(await readFile(path,'utf8')).phase,'before');
   assert.equal(JSON.parse(await readFile(draft,'utf8')).phase,'after');
   attempts++;
   if(attempts===1)throw blocked('EPERM');
   if(attempts===2)throw blocked('EBUSY');
   return rename(draft,path);
  },
 });
 assert.equal(attempts,3);
 assert.equal(JSON.parse(await readFile(state,'utf8')).phase,'after');
 assert.deepEqual(await readdir(folder),['progress.json']);
});

test('a persistent Windows lock leaves valid original state after a bounded failure',async t=>{
 const folder=await mkdtemp(join(tmpdir(),'studio-state-'));
 t.after(()=>rm(folder,{recursive:true,force:true}));
 const state=join(folder,'progress.json');
 await replaceJson(state,{phase:'before'});
 let attempts=0;
 await assert.rejects(replaceJson(state,{phase:'after'},{
  platform:'win32',renameFile(){attempts++;throw blocked('EACCES')},
 }),{code:'EACCES'});
 assert.equal(attempts,7);
 assert.equal(JSON.parse(await readFile(state,'utf8')).phase,'before');
 assert.deepEqual(await readdir(folder),['progress.json']);
});

test('duplicate scene submissions share one run and polling retrieves committed snapshots',async t=>{
 const data=await mkdtemp(join(tmpdir(),'studio-render-'));
 t.after(()=>rm(data,{recursive:true,force:true}));
 const cutId='00000000-0000-4000-8000-000000000001';
 const project={id:'00000000-0000-4000-8000-000000000002',revision:1,hash:'a'.repeat(64),assets:{},
  design:{mode:'manga',budget:{seconds:60},cuts:[{cutId,mode:'scene3d',sceneId:'ruinedCity',source:{kind:'scene'},foregroundIds:[]}]}};
 const {promise:working,resolve:begin}=Promise.withResolvers();
 const {promise:resume,resolve:finish}=Promise.withResolvers();
 const {promise:finished,resolve:complete}=Promise.withResolvers();
 let calls=0;
 const renderer=createSceneRenderer({data,projects:{accepted:async()=>project},
  async run([,stage]){
   if(stage==='stage'){calls++;begin();await resume;}
   return {renderer:'cycles-cpu',frames:4,sha256:'b'.repeat(64)};
  }});
 const request={id:project.id,revision:project.revision,hash:project.hash,confirmed:true};
 const [a,b]=await Promise.all([renderer.begin(request,{onComplete:complete}),renderer.begin(request,{onComplete:complete})]);
 assert.equal(a.id,b.id);
 await working;
 const snapshots=await Promise.all(Array.from({length:15},()=>renderer.status(a.id)));
 assert.ok(snapshots.every(record=>record.status==='running'&&record.cuts[0].state==='running'));
 snapshots[0].cuts[0].state='tampered';
 assert.equal((await renderer.status(a.id)).cuts[0].state,'running');
 finish();
 assert.equal((await finished).status,'complete');
 assert.equal((await renderer.status(a.id)).status,'complete');
 assert.equal((await renderer.begin(request)).id,a.id);
 assert.equal(calls,1);
});
