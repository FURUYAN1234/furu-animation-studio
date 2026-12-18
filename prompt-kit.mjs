import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {mkdir,rm,copyFile,lstat,cp} from 'node:fs/promises';
import {constants,createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {readdir} from 'node:fs/promises';

async function digest(file){
 const hash=createHash('sha256');
 for await(const chunk of createReadStream(file))hash.update(chunk);
 return hash.digest('hex');
}

async function verify(source,target){
 const stat=await lstat(target);
 if(!stat.isFile()||!stat.size||await digest(source)!==await digest(target))throw Error('保存内容が一致しません');
}
import {baseName,downloadsFolder} from './downloads.mjs';

export async function saveKit({data,run,folder},id,brief=''){
 if(typeof id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)||
    typeof brief!=='string'||brief.length>480)throw Error('作品番号と変更希望を確認してください');
 const job=join(data,id),movie=join(job,'anime.mp4'),nonce=randomUUID(),tmp=join(job,'kit-'+nonce);
 if(!(await lstat(job)).isDirectory()||!(await lstat(movie)).isFile())throw Error('完成動画がありません');
 try{
  const result=await run(['prompt_kit.py',id,nonce],{brief});
  const base=baseName(result.title)+' - Studio';
  folder??=await downloadsFolder();
  await mkdir(folder,{recursive:true});
  for(let i=0;i<1000;i++){
   const name=base+(i?' ('+i+')':''),to=join(folder,name);
   try{await mkdir(to)}catch(e){if(e.code==='EEXIST')continue;throw e}
   try{
    await cp(tmp,to,{recursive:true,force:false,errorOnExist:true,filter:async path=>{
     const file=await lstat(path);
     if(!file.isFile()&&!file.isDirectory())throw Error('Invalid output');
     return true;
    }});
    const dir=join(to,'01_動画');
    await mkdir(dir);
    await copyFile(movie,join(dir,'anime.mp4'),constants.COPYFILE_EXCL);
    await verify(movie,join(dir,'anime.mp4'));
    await verify(join(tmp,'00_使い方.txt'),join(to,'00_使い方.txt'));
    for(const [key,count] of [['02_プロンプト',result.texts],['03_参照画像',result.images]]){
     const files=await readdir(join(tmp,key));
     const guide=key==='02_プロンプト'?'最初に読む_貼り付け方.txt':null;
     if(guide&&!files.includes(guide))throw Error('貼り付け方の案内がありません');
     if(files.length!==count+(guide?1:0)||count<1)throw Error('保存数が一致しません');
     for(const file of files)await verify(join(tmp,key,file),join(to,key,file));
    }
    return {name,texts:result.texts,images:result.images};
   }catch(e){await rm(to,{recursive:true,force:true});throw e}
  }
  throw Error('保存名を確認してください');
 }finally{await rm(tmp,{recursive:true,force:true})}
}
