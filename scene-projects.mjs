import {execFile} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {link,lstat,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {promisify} from 'node:util';
import {sceneAssetId, validateScenePlan} from './scene-plan.mjs';

const mediaKinds = ['audio','video','mask','glb','camera'];
const revisionFile = /^rev-(\d{8})\.json$/;
const execute = promisify(execFile);

function wslFile(path) {
  const match=process.platform==='win32'&&/^\\\\wsl(?:\.localhost|\$)\\([^\\]+)\\(.+)$/i.exec(path);
  return match?{distro:match[1],path:'/'+match[2].replaceAll('\\','/')}:null;
}

async function installRevision(temporary,path) {
  try {await link(temporary,path);return true;}
  catch(error){
    if(error.code==='EEXIST')return false;
    const source=wslFile(temporary),target=wslFile(path);
    if(!source||!target||source.distro!==target.distro||!['ENOTSUP','EOPNOTSUPP','EXDEV','EPERM'].includes(error.code))throw error;
    // The Windows WSL share does not export hard links. Create the same exclusive link inside the distro.
    const binary=join(process.env.SystemRoot??'C:\\Windows','System32','wsl.exe');
    try {
      await execute(binary,['-d',source.distro,'--exec','/usr/bin/ln','-T','--',source.path,target.path],
        {windowsHide:true,timeout:30_000,maxBuffer:64*1024});
      return true;
    } catch {
      if((await lstat(path).catch(()=>null))?.isFile())return false;
      throw Error('Ubuntu側で設計の保存を確定できません');
    }
  }
}

function projectId(id) {
  if (!sceneAssetId(id)) throw Error('作品の識別子を確認してください');
  return id;
}

async function digest(value) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(value)) hash.update(chunk);
  return hash.digest('hex');
}

async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path,'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}

async function immutableJson(path, value) {
  await mkdir(dirname(path),{recursive:true});
  const temporary = join(dirname(path),'.pending-'+randomUUID());
  await writeFile(temporary,JSON.stringify(value)+'\n',{flag:'wx'});
  try {return await installRevision(temporary,path);}
  finally {
    await rm(temporary,{force:true});
  }
}

const keysFor = cut => [[cut?.source?.assetId,'video'],[cut?.matte?.assetId,'mask'],[cut?.actor?.rigId,'glb'],
  [cut?.stageAssetId,'glb'],[cut?.camera?.sourceAssetId,'video'],[cut?.camera?.solveAssetId,'camera']];

export function sceneAssetsOf(plan) {
  const entries = new Map();
  for (const [id,kind] of [[plan.songId,'audio'],...plan.cuts.flatMap(keysFor)]) {
    if (id == null) continue;
    if (!sceneAssetId(id) || entries.has(id) && entries.get(id)!==kind) throw Error('素材の識別子と種類を確認してください');
    entries.set(id,kind);
  }
  return entries;
}

export function createSceneProjects({directory, mediaDirectory, sceneMediaDirectory}) {
  function media(id,kind) {
    if (!sceneAssetId(id) || !mediaKinds.includes(kind)) throw Error('登録素材を確認してください');
    return join(kind==='audio'||kind==='video'?mediaDirectory:sceneMediaDirectory,id+'.'+kind);
  }

  async function identify(plan) {
    const data = {};
    for (const [id,kind] of sceneAssetsOf(plan)) {
      const path = media(id,kind);
      const info = await lstat(path).catch(error => {
        if (error.code==='ENOENT') return null;
        throw error;
      });
      if (!info?.isFile() || info.size===0) throw Error('必要な'+kind+'素材がまだ登録されていません');
      data[id] = {kind,bytes:info.size,sha256:await digest(path)};
    }
    for(const cut of plan.cuts){
      if(cut.source?.sync!=='locked')continue;
      const id=cut.source.assetId;
      const file=join(mediaDirectory,id+'.singing.json');
      const value=await readJson(file,null);
      if(!value||cut.source.inFrame!==0||value.song!==plan.songId||
         value.start!==plan.songStart+cut.startFrame||value.frames!==cut.frames){
        throw Error('歌唱素材と曲の開始フレームまたは尺が一致しません');
      }
      data[id].singingSha256=await digest(file);
    }
    return data;
  }

  async function current(id) {
    const folder = join(directory,projectId(id));
    const names = await readdir(folder).catch(error => {
      if (error.code==='ENOENT') return [];
      throw error;
    });
    const file = names.filter(name => revisionFile.test(name)).sort().at(-1);
    if (!file) throw Error('3D作品の設計がまだありません');
    return readJson(join(folder,file));
  }

  async function write({id, previous, plan}) {
    if (!plan || !Array.isArray(plan.cuts)) throw Error('作品の設計を確認してください');
    const project = id == null ? randomUUID() : projectId(id);
    const old = id == null ? null : await current(project);
    if (old && previous !== old.revision) throw Error('設計が更新されています。最新の内容を読み直してください');
    if (!old && previous != null) throw Error('新規設計に既存の版が指定されています');
    const declared = sceneAssetsOf(plan);
    const design = validateScenePlan(plan,declared);
    const fingerprint = await identify(design);
    const revision = (old?.revision ?? 0) + 1;
    const hash = createHash('sha256').update(JSON.stringify({design,fingerprint})).digest('hex');
    const value = {id:project,revision,hash,design,assets:fingerprint};
    const path = join(directory,project,'rev-'+String(revision).padStart(8,'0')+'.json');
    if (!await immutableJson(path,value)) throw Error('別の操作で設計が保存されました。最新の内容を読み直してください');
    return value;
  }

  async function exact({id,revision,hash}) {
    const saved = await current(id);
    if (saved.revision!==revision || saved.hash!==hash) throw Error('採用対象の版や設定が変わっています');
    const fresh=await identify(saved.design);
    // Earlier designs bound the media bytes; revalidate their song timing on every read.
    for(const [asset,entry] of Object.entries(fresh)){
      if(saved.assets[asset]?.singingSha256===undefined)delete entry.singingSha256;
    }
    if (JSON.stringify(fresh)!==JSON.stringify(saved.assets)) {
      throw Error('素材の内容が変わっています。再読後に採用してください');
    }
    return saved;
  }

  const adoptedFile = (id,revision) => join(directory,projectId(id),'adopted-'+revision+'.json');

  async function adopt(input) {
    if (input.confirmed !== true) throw Error('演出案を確認してから採用してください');
    const saved = await exact(input);
    await immutableJson(adoptedFile(saved.id,saved.revision),{hash:saved.hash,adoptedAt:new Date().toISOString()});
    return {id:saved.id,revision:saved.revision,hash:saved.hash,adopted:true};
  }

  async function status(id) {
    const project = await current(id);
    const adoption = await readJson(adoptedFile(id,project.revision),null);
    return {...project,adopted:adoption?.hash === project.hash};
  }

  async function accepted(input) {
    const saved = await exact(input);
    const approval = await readJson(adoptedFile(saved.id,saved.revision),null);
    if (approval?.hash!==saved.hash) throw Error('この版の演出案を先に採用してください');
    return saved;
  }

  async function reserveDirection({id,revision,design}){
    const folder=join(directory,projectId(id),'direction-'+revision);
    for(let call=1;call<=design.budget.maxApiCalls;call++){
      if(await immutableJson(join(folder,'call-'+call+'.json'),{startedAt:new Date().toISOString()}))return;
    }
    throw Error('この作品の版で承認されたAPI利用回数に達しました');
  }

  return {write,status,adopt,accepted,media,reserveDirection};
}
