import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mvProject,recommendShort} from './mv-plan.mjs';

const asset='95eafc12-0acd-4a11-8a9c-27e91de60844';
const song='86e53125-b887-4333-a09e-17b7c9733953';
const cut={asset,from:0,to:6,frames:144,focus:.3};
test('portrait with a source audio window survives validation twice',()=>{
 const spec=mvProject({format:'short',song,songStart:192,resolution:720,cuts:[cut]});
 assert.deepEqual(mvProject(spec),spec);
 assert.equal(spec.durationFrames,144);
 assert.equal(spec.songStart,192);
 assert.equal(spec.cuts[0].focus,.3);
});
test('silent short works while directions, duration and incompatible layers are validated',()=>{
 assert.equal(mvProject({format:'short',song:null,cuts:[cut]}).song,null);
 assert.throws(()=>mvProject({song:null,cuts:[cut]}));
 assert.throws(()=>mvProject({format:'short',song:null,songStart:24,cuts:[cut]}));
 assert.throws(()=>mvProject({format:'short',song,cuts:[{...cut,focus:-1}]}));
 assert.throws(()=>mvProject({format:'short',song,cuts:[{...cut,layout:'duet',layers:[{asset,from:0}]}]}));
 assert.throws(()=>mvProject({format:'short',song,cuts:[{...cut,frames:143}]}));
});
test('duration suggestion responds to visible clip lengths and usable music',()=>{
 assert.equal(recommendShort([],20),null);
 assert.equal(recommendShort([2,3,7],20).seconds,12);
 assert.equal(recommendShort([7,7],9).seconds,9);
 assert.equal(recommendShort([4,6],5),null);
});

test('credit labels remain independent and round-trip without adding defaults',()=>{
 const spec={format:'short',song,cuts:[cut]};
 const initial=mvProject(spec);
 assert.equal(initial.showAuthor,undefined);
 assert.equal(initial.showWatermark,undefined);
 const selected=mvProject({...spec,showAuthor:true,author:'Example author',
  showWatermark:false,watermark:'Optional closing'});
 assert.equal(selected.author,'Example author');
 assert.equal(selected.showWatermark,false);
 assert.deepEqual(mvProject(selected),selected);
 assert.throws(()=>mvProject({...spec,showWatermark:true,watermark:' '}),/文言/);
});
