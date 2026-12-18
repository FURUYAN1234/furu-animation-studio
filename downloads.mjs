import {homedir} from 'node:os'
import {join,isAbsolute} from 'node:path'
import {constants} from 'node:fs'
import {mkdir,copyFile,stat,unlink} from 'node:fs/promises'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'

const formats={movie:['anime.mp4','.mp4'],thumbnail:['thumbnail.png','.png']}
export function selection(value){
 if(value===undefined)return []
 if(!Array.isArray(value)||value.some(k=>typeof k!=='string'||!Object.hasOwn(formats,k))||value.length>2)throw Error('保存対象を確認してください')
 return [...new Set(value)]
}
export async function downloadsFolder(){
 if(process.platform==='win32'){
  const system=process.env.SystemRoot||'C:\\Windows'
  const exe=join(system,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const cmd="[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); $shell=New-Object -ComObject Shell.Application; $shell.Namespace('shell:Downloads').Self.Path"
  for(const timeout of [60_000,180_000])try {
   const {stdout}=await promisify(execFile)(exe,['-NoProfile','-NonInteractive','-Command',cmd],{windowsHide:true,timeout})
   const path=stdout.trim()
   if(isAbsolute(path)&&!path.includes('\n'))return path
  }catch(e){if(!e.killed)break}
  throw Error("Windowsのダウンロード先を確認できません。保存先を確認して再試行してください")
 }
 return join(homedir(),'Downloads')
}
export function baseName(title){
 const name=Array.from(String(title||'').normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'_').trim()).slice(0,56).join('').replace(/[. ]+$/g,'')
 return !name||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)?'FURU Animation':name
}
export async function saveOutputs(source,title,items,folder){
 const pending=selection(items)
 if(!pending.length)return {saved:[],failed:[]}
 const saved=[],failed=[]
 try{folder??=await downloadsFolder();await mkdir(folder,{recursive:true})}catch{return {saved,failed:pending}}
 const stem=baseName(title)
 for(const k of pending){
  const [file,ext]=formats[k],input=join(source,file)
  try{
   const prev=await stat(input)
   if(!prev.isFile()||!prev.size)throw Error('empty')
   for(let i=0;i<1000;i++){
    const name=stem+(i?' ('+i+')':'')+ext
    const target=join(folder,name)
    try{await copyFile(input,target,constants.COPYFILE_EXCL)}
    catch(e){if(e.code==='EEXIST'&&i<999)continue;throw e}
    if((await stat(target)).size!==prev.size){await unlink(target).catch(()=>{});throw Error('short')}
    saved.push({kind:k,name});break
   }
  }catch{failed.push(k)}
 }
 return {saved,failed}
}
