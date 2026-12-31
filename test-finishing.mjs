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
