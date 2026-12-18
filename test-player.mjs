import {createHash} from 'node:crypto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openPlayer,selectedClips} from './player.mjs';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
test('only explicit render IDs are accepted',()=>{
 assert.throws(()=>selectedClips([]));assert.throws(()=>selectedClips(['../demo']));
 assert.match(selectedClips(['00000000-1111-2222-3333-444455556666'])[0].file,/anime\.mp4$/)
});
test('isolated player accepts a clean browser, supports seeking, blocks other routes',async t=>{
 const file=fileURLToPath(import.meta.url),b=await readFile(file);
 const p=await openPlayer([1,2].map(i=>({title:'test <test>',label:'clip '+i,file})));
 t.after(p.close);
 const page=await fetch(p.url);assert.equal(page.status,200);assert.equal(page.headers.get('set-cookie'),null);
 const html=await page.text();assert(html.includes('&lt;test&gt;'));assert(html.includes(new URL(p.urls[1]).pathname));
 assert.match(html,/音声オンで再生/);
 const script=html.match(/<script>([^]*?)<\/script>/)[1];
 const hash=createHash('sha256').update(script).digest('base64');
 assert.ok(page.headers.get('content-security-policy').includes("script-src 'sha256-"+hash+"'"));
 const movie=p.url+'.mp4';
 assert.equal((await fetch(movie,{method:'HEAD'})).headers.get('content-length'),String(b.length));
 for(const [range,expected] of [['0-15',b.subarray(0,16)],['-8',b.subarray(-8)],['3-',b.subarray(3)]]){
  const res=await fetch(movie,{headers:{range:'bytes='+range}});assert.equal(res.status,206);
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),expected)
 }
 assert.equal((await fetch(movie,{headers:{range:'bytes=20-1'}})).status,416);
 for(const path of ['/','/status','/keys','/render','/watch/bad/1',new URL(p.url).pathname+'.json']){
  assert.equal((await fetch(new URL(path,p.url))).status,404)
 }
 assert.equal((await fetch(movie,{method:'POST'})).status,404)
});
