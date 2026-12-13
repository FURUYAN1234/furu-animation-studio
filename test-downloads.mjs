import test from 'node:test'
import assert from 'node:assert/strict'
import {saveOutputs,baseName,selection} from './downloads.mjs'
import {mkdtemp,readFile,writeFile,rm,readdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
test('only selected output formats, no paths or reserved devices',()=>{
 assert.equal(baseName('NUL.txt'),'FURU Animation')
 assert.equal(baseName('作 / 品. '),'作 _ 品')
 assert.throws(()=>selection(['../a']))
 assert.throws(()=>selection({movie:true}))
 assert.deepEqual(selection(undefined),[])
})
test('coexisting files, retry only the missing thumbnail',async t=>{
 const d=await mkdtemp(join(tmpdir(),'studio-dl-')),out=join(d,'out')
 t.after(()=>rm(d,{recursive:true,force:true}))
 await writeFile(join(d,'anime.mp4'),'original')
 assert.deepEqual(await saveOutputs(d,'作品',[],out),{saved:[],failed:[]})
 const a=await saveOutputs(d,'作品',['movie','thumbnail'],out)
 assert.deepEqual(a.failed,['thumbnail'])
 await writeFile(join(d,'thumbnail.png'),'picture')
 const b=await saveOutputs(d,'作品',a.failed,out)
 assert.deepEqual(b.saved,[{kind:'thumbnail',name:'作品.png'}])
 await writeFile(join(d,'anime.mp4'),'another')
 const c=await saveOutputs(d,'作品',['movie'],out)
 assert.equal(c.saved[0].name,'作品 (1).mp4')
 assert.equal(await readFile(join(out,'作品.mp4'),'utf8'),'original')
 assert.equal((await readdir(out)).length,3)
})
