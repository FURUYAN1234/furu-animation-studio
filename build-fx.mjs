// Development only. npm ci --ignore-scripts in a separate build directory.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {brotliCompressSync} from 'node:zlib';
import path from 'node:path';
const libs=path.resolve(process.argv[2]||'node_modules');
const {buildSync}=createRequire(import.meta.url)(path.join(libs,'esbuild'));
const meta={};
for(const [name,entry,platform] of [['view','three-view.js','browser'],['physics','fx-physics.js','node']]){
 const {outputFiles:[{contents}]}=buildSync({entryPoints:[entry],bundle:true,platform,nodePaths:[libs],format:'esm',minify:true,write:false,target:'es2022',legalComments:'inline'});
 const sum=createHash('sha256').update(contents).digest('hex');
 fs.writeFileSync('assets/fx-'+name+'.br',brotliCompressSync(contents,{params:{1:6}}));
 meta[name]={sum,size:contents.length};
}
fs.writeFileSync('fx-manifest.json',JSON.stringify(meta,null,2)+'\n');
let licenses='';
for(const name of ['three','three.quarks','quarks.core','postprocessing','@dimforge/rapier3d-compat']){
 const p=path.join(libs,name),v=JSON.parse(fs.readFileSync(path.join(p,'package.json')));
 const license=fs.readdirSync(p).find(s=>/^license(\.md|\.txt)?$/i.test(s));
 licenses+=name+' '+v.version+'  '+v.license+'\n'+fs.readFileSync(path.join(p,license),'utf8')+'\n\n';
}
fs.writeFileSync('assets/LICENSE-fx.txt',licenses.replace(/\r\n/g,'\n').trimEnd()+'\n');
console.log(meta);