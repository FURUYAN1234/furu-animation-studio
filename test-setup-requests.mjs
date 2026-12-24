import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cp,copyFile,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout} from 'node:timers/promises';
import {invoke} from './mcp.mjs';

test('installer receives only its own approved fields and exposes child errors',async t=>{
 const fixture=await mkdtemp(join(tmpdir(),'studio-install-requests-'));
 t.after(()=>rm(fixture,{recursive:true,force:true}));
 const here=new URL('.',import.meta.url);
 await cp(new URL('vendor/',here),join(fixture,'vendor'),{recursive:true});
 for(const file of await readdir(here,{withFileTypes:true})){
  if(file.isFile()&&/\.(mjs|js|json|html)$/.test(file.name)&&!file.name.startsWith('test')){
   await copyFile(new URL(file.name,here),join(fixture,file.name));
  }
 }
 const capture=join(fixture,'requests.jsonl');
 // Exercise the production Node-to-WSL stdin path with a recorder in an isolated app.
 await writeFile(join(fixture,'installer.py'),[
  'import json,sys',
  'raw=sys.stdin.read()',
  'group=sys.argv[1]',
  'with open("requests.jsonl","a",encoding="utf-8") as output:',
  '    print(json.dumps({"group":group,"raw":raw}),file=output)',
  'fields=json.loads(raw)',
  'if group.startswith("ThreeTools") and set(fields)-{"id"}:',
  '    print(json.dumps({"error":"unexpected 3D installer fields"}))',
  '    sys.exit(1)',
  'if group=="ThreeToolsRepair" and fields.get("id")=="physika":',
  '    print(json.dumps({"error":"injected repair failure"}))',
  '    sys.exit(1)',
  'print(json.dumps({"stage":"recorded"}))',
 ].join('\n'));
 const {start}=await import(pathToFileURL(join(fixture,'server.mjs')).href);
 const app=await start(undefined,{port:0});
 t.after(()=>app.close());
 const expected=[];
 const read=async()=>JSON.parse('['+(await readFile(capture,'utf8')).trim().split('\n').join(',')+']');
 const submit=async(startJob,group,raw,error)=>{
  assert.equal((await startJob()).group,group);
  expected.push({group,raw});
  for(let retry=0;retry<100;retry++){
   const {setup}=await app.op('status');
   if(!setup.busy){
    assert.equal(setup.error,error);
    if(!error)assert.equal(setup.stage,'recorded');
    assert.deepEqual(await read(),expected);
    return;
   }
   await setTimeout(100);
  }
  assert.fail(group+' did not finish');
 };
 const cookie=(await fetch(app.origin)).headers.get('set-cookie').split(';')[0];
 async function fromUi(route,body,expectedStatus=200){
  const response=await fetch(app.origin+'/'+route,{method:'POST',
   headers:{cookie,origin:app.origin,'content-type':'application/json'},body:JSON.stringify(body)});
  const record=await response.json();
  assert.equal(response.status,expectedStatus,record.error);
  return record;
 }
 await assert.rejects(invoke(app,'studio_3d_tools_setup',{action:'install',id:'blender'}),/許可/);
 await assert.rejects(invoke(app,'studio_3d_tools_setup',{action:'invalid',confirmed:true}),/対象/);
 await assert.rejects(invoke(app,'studio_3d_tools_setup',{action:'update',id:'../bad',confirmed:true}),/対象/);
 await fromUi('install',{group:'Flash',confirm:true},400);
 await assert.rejects(read(),{code:'ENOENT'});
 for(const [action,group] of [['install','ThreeTools'],['update','ThreeToolsUpdate'],['repair','ThreeToolsRepair']]){
  await submit(()=>fromUi('3d-tools-install',{action,id:'blender',confirmed:true}),group,'{"id":"blender"}');
  await submit(()=>invoke(app,'studio_3d_tools_setup',{action,confirmed:true}),group,'{}');
 }
 await submit(()=>fromUi('3d-tools-install',{action:'repair',id:'physika',confirmed:true}),
  'ThreeToolsRepair','{"id":"physika"}','injected repair failure');
 await submit(()=>fromUi('install',{group:'Flash',confirm:true,license:true}),'Flash','{"license":true}');
 await submit(()=>fromUi('install',{group:'Blender',confirm:true}),'Blender','{"license":false}');
});
