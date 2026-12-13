import {test} from 'node:test'
import assert from 'node:assert/strict'
import {findings,retake,improved} from './review.mjs'
import {normalizeChecks} from './ui.js'
test('all 11 items default on and setting is typed',()=>{
 assert.equal(Object.values(normalizeChecks()).filter(Boolean).length,11)
 assert.throws(()=>normalizeChecks({voice:'false'}))
 assert.equal(normalizeChecks({hairColor:false}).hairstyle,true)
})
test('do not regenerate for one ambiguous frame',()=>{
 for(const frames of [[1],[1,1],[0,3]])assert.equal(findings({glasses:'issue',major:'glasses',frames},['glasses']).glasses,'unknown')
 assert.equal(findings({glasses:'issue',major:'glasses',frames:[1,3]},['glasses']).glasses,'issue')
})
test('keep original, retake only first visible issue and require no regression',()=>{
 const p={shots:[{seed:12,action:'walk'},{seed:13,action:'sit'}]},row={cut:2,results:{glasses:'issue',voice:'match'}}
 const report={rows:[{cut:1,results:{voice:'issue',props:'unknown'}},row]}
 assert.equal(retake({...p,repair:false},report),undefined)
 const r=retake(p,report)
 assert.equal(r.cut,2);assert.deepEqual(p.shots[0],r.script.shots[0]);assert.equal(p.shots[1].seed,13)
 assert.match(r.script.shots[1].motionAction,/eyewear.*sit/)
 assert.equal(improved(row,{cut:2,results:{glasses:'match',voice:'unknown'}}),false)
 assert.equal(improved(row,{cut:2,results:{glasses:'match',voice:'match'}}),true)
})
