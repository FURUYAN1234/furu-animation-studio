import {run} from './server.mjs';
const engines=process.argv.slice(2);
for(const name of engines.length?engines:['genesis','infinigen']){
 if(!['genesis','infinigen'].includes(name))throw Error('Unknown FX engine');
 console.log('Checking',name);
 console.log(await run(['fx_worker.py','install',name],{}));
}