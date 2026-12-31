import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {runSkill,skillStatus} from './ffmpeg-skill.mjs'

test('Reject unexpected actions or relative file paths before any conversion',async()=>{
 await assert.rejects(runSkill('a.mp4','normalize'))
 await assert.rejects(runSkill(fileURLToPath(import.meta.url),'other'))
})
test('A negative check is a report, not an execution error',{skip:!process.env.FURU_MEDIA_FIXTURES},async()=>{
 assert.equal((await skillStatus()).installed,true)
 for(const [fixture,id] of [['black','black'],['freeze','frozen'],['silent','silence']]){
  const {report,summary}=await runSkill(join(process.env.FURU_MEDIA_FIXTURES,fixture+'.mp4'),'check')
  assert.ok(report.failed)
  assert.ok(report.rows.some(r=>r.id===id&&r.status==='FAIL'))
  assert.match(summary,/要確認/)
  console.log(summary)
 }
})
test('Cancel a long encode while its temporary file is growing',{skip:!process.env.FURU_MEDIA_FIXTURES,timeout:90000},async()=>{
 const {readdir,stat,mkdtemp,copyFile,rm}=await import('node:fs/promises')
 const {setTimeout:delay}=await import('node:timers/promises')
 const root=await mkdtemp(join(process.env.FURU_MEDIA_FIXTURES,'abort-'))
 const input=join(root,'clip.mp4'),controller=new AbortController()
 try{
  await copyFile(join(process.env.FURU_MEDIA_FIXTURES,'long.mp4'),input)
  const job=assert.rejects(runSkill(input,'vertical',{signal:controller.signal}))
  let started=false
  for(let i=0;i<100&&!started;i++){
   await delay(200)
   for(const file of await readdir(root,{recursive:true})){
    if(file.startsWith('.finish-')&&file.endsWith('.mp4')&&(await stat(join(root,file))).size>100000)started=true
   }
  }
  controller.abort()
  await job
  assert.ok(started)
  assert.deepEqual(await readdir(root),['clip.mp4'])
 }finally{controller.abort();await rm(root,{force:true,recursive:true})}
})
