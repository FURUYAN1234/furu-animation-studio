import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync,statfsSync} from 'node:fs';
import {availableParallelism,freemem,totalmem,release} from 'node:os';
import {join,parse} from 'node:path';
import {fileURLToPath} from 'node:url';
import requirements from './studio-hardware.json' with {type:'json'};

const root=fileURLToPath(new URL('.',import.meta.url));
const windows=process.env.SystemRoot??'C:\\Windows';
const local=join(process.env.LOCALAPPDATA??'', 'FURUAnimationStudio');
const powershell=join(windows,'System32','WindowsPowerShell','v1.0','powershell.exe');
const wsl=join(windows,'System32','wsl.exe');
const distributionName=/^[\p{L}\p{N}_. -]{1,72}$/u;

function readInventory(executable,args,label){
  for(const timeout of [60_000,180_000]){
    const result=spawnSync(executable,args,{encoding:'utf8',windowsHide:true,timeout});
    if(result.error?.code!=='ETIMEDOUT')return result;
  }
  throw Error(label+'の確認が時間切れになりました。構成は変更していません。もう一度起動してください');
}
function inventory(){
  // The signed system shell only reads Windows inventory. Provisioning remains in WindowsSetup.ps1.
  const command=String.raw`[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);
    @((Get-ChildItem -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Lxss' -ErrorAction SilentlyContinue) |
      Get-ItemProperty | Where-Object { $_.DistributionName -and
        ($_.DistributionName -match '^Ubuntu(?:[- .].*)?$' -or $_.PackageFamilyName -match 'Canonical.*Ubuntu') } |
      Select-Object DistributionName,Version) | ConvertTo-Json -Compress`;
  const result=readInventory(powershell,['-NoProfile','-NonInteractive','-Command',command],'Ubuntu登録');
  if(result.status!==0)throw Error('既存のUbuntu登録を読み取れません');
  const raw=result.stdout.trim();
  return (raw?[JSON.parse(raw)].flat():[]).filter(Boolean)
    .map(row=>({name:row.DistributionName,version:row.Version}))
    .filter(row=>distributionName.test(row.name));
}

function selected(distributions) {
  let choice=process.env.STUDIO_WSL_DISTRO;
  const settings=join(local,'windows-setup.json');
  if(!choice&&existsSync(settings))choice=JSON.parse(readFileSync(settings,'utf8')).distribution;
  const candidates=distributions.filter(row=>row.version===2);
  return choice?candidates.find(row=>row.name===choice):candidates.length===1?candidates[0]:null;
}

function gpu(){
  const info=readInventory('nvidia-smi.exe',
    ['--query-gpu=name,memory.total,driver_version','--format=csv,noheader,nounits'],
    'GPU情報');
  if(info.status!==0)return [];
  return info.stdout.trim().split(/\r?\n/).filter(Boolean).map(line=>{
    const [name,ram,driver]=line.split(',').map(value=>value.trim());
    return {name,dedicatedMiB:Number(ram),driver};
  }).filter(row=>Number.isFinite(row.dedicatedMiB));
}

function guest(distribution, mode, extras){
  const remote=root.match(/^\\\\wsl(?:\.localhost|\$)\\([^\\]+)\\(.*)$/i);
  if(remote&&remote[1].toLowerCase()!==distribution.name.toLowerCase()){
    throw Error('Studioの保存先と制作に使うUbuntuが一致しません');
  }
  const location=remote?'/'+remote[2].replaceAll('\\','/'):root;
  const flag={check:'--check',update:'--update',setup:null,'3d-only':'--3d-only','3d-update':'--3d-update','3d-check':'--3d-check','3d-repair':'--3d-repair'}[mode];
  if(flag===undefined||(extras&&extras!=='--with-3d'))throw Error('Ubuntuの準備方法を確認してください');
  const result=spawnSync(wsl,['-d',distribution.name,'--cd',location,'--exec','bash','setup.sh','--from-windows',
    ...(flag?[flag]:[]),...(extras?[extras]:[])],{stdio:'inherit',windowsHide:true});
  if(result.error)throw result.error;
  return result.status??1;
}

function main(mode,target,extras){
  const supported=process.platform==='win32'&&process.arch==='x64'&&Number(release().split('.').at(-1))>=22000;
  if(!supported)throw Error('Windows 11 x64が必要です');
  const distributions=inventory();
  const current=selected(distributions);
  if(mode==='inspect'){
    const location=parse(root).root.startsWith('\\\\')?parse(local).root:parse(root).root;
    const storage=statfsSync(location,{bigint:true});
    console.log(JSON.stringify({windows:release(),logicalCpu:availableParallelism(),ramBytes:totalmem(),
      freeRamBytes:freemem(),freeBytes:Number(storage.bavail*storage.bsize),ubuntu:distributions,
      selected:current?.name??null,gpu:gpu()}));
    return current?0:2;
  }
  if(!current)return 2;
  if(mode==='select'){console.log(current.name);return 0;}
  if(mode==='ready')return gpu().some(row=>row.dedicatedMiB>=requirements.minimumVramGiB*1024)?0:2;
  if(mode==='guest')return guest(current,target,extras);
  if(mode==='server'&&['open','reuse-running'].includes(target)){
    const result=spawnSync(process.execPath,[join(root,'server.mjs'),'--'+target,'--start-comfy'],{
      stdio:'inherit',windowsHide:true,env:{...process.env,STUDIO_WSL_DISTRO:current.name},
    });
    if(result.error)throw result.error;
    return result.status??1;
  }
  throw Error('起動オプションを確認してください');
}

try {process.exitCode=main(process.argv[2],process.argv[3],process.argv[4]);}
catch(error){console.error('[Studio] '+error.message);process.exitCode=1;}
