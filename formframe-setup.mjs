import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {constants,createReadStream} from 'node:fs';
import {access,copyFile,lstat,mkdir,mkdtemp,open,readFile,readdir,rename,rm,statfs,writeFile} from 'node:fs/promises';
import {dirname,isAbsolute,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import registry from './scene-tools.json' with {type:'json'};

const execute = promisify(execFile);
const root = fileURLToPath(new URL('.', import.meta.url));
const managed = registry.formframe;
const hosts = new Set(['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com']);
const platform = process.platform === 'win32' && process.arch === 'x64' && isAbsolute(process.env.LOCALAPPDATA ?? '');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

export function formFrameRoot() {
  return platform ? join(process.env.LOCALAPPDATA, 'FURUAnimationStudio', 'tools', 'formframe', 'windows-x64') : null;
}

async function digest(path) {
  const hash = createHash('sha256');
  for await (const piece of createReadStream(path)) hash.update(piece);
  return hash.digest('hex');
}

async function verifiedBinary(path, asset) {
  try {
    const info = await lstat(path);
    return info.isFile() && info.size === asset.bytes && await digest(path) === asset.sha256;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
    throw error;
  }
}

async function readMarker(base) {
  try {
    return JSON.parse(await readFile(join(base, 'current.json'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    if (error instanceof SyntaxError) return {};
    throw error;
  }
}

const versionParts = value => typeof value === 'string' && /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(value) ? value.split('.').map(Number) : null;

function newer(left, right) {
  const a = versionParts(left);
  const b = versionParts(right);
  if (!a || !b) return false;
  const first = a.findIndex((part, i) => part !== b[i]);
  return first !== -1 && a[first] > b[first];
}

function localStatus(state, info = {}) {
  return {state, version: info.version ?? null, targetVersion: managed.version,
    source: 'FormFrame公式配布バイナリ', cpu: state === 'ready', gpu: '未測定', reason: info.reason ?? ''};
}

export async function formFrameStatus(base = formFrameRoot()) {
  if (!base) return localStatus('unsupported', {reason:'この候補にLinux用の検証済み自動導入はありません'});
  const marker = await readMarker(base);
  if (!marker) return localStatus('missing', {reason:'未導入。起動またはセットアップから準備できます'});
  if (newer(marker.version, managed.version)) {
    return localStatus('incompatible', {version:marker.version,reason:'このStudioより新しい管理版です。自動で巻き戻しません'});
  }
  if (marker.version !== managed.version || marker.sha256 !== managed.windowsX64.sha256) {
    return localStatus('incompatible', {version:marker.version,reason:'このStudioと一致する配布版を確認してください'});
  }
  const path = join(base, managed.version, 'formframe.exe');
  if (!await verifiedBinary(path, managed.windowsX64)) return localStatus('corrupt', {version:marker.version,reason:'実行ファイルの指紋が一致しません'});
  return localStatus('ready', marker);
}

export async function formFrameExecutable() {
  const base = formFrameRoot();
  const state = await formFrameStatus(base);
  if (state.state !== 'ready') throw new Error(state.reason);
  return join(base, state.version, 'formframe.exe');
}

export function formFrameResponse(stdout) {
  for (const line of stdout.trim().split(/\r?\n/)) {
    let msg;
    try {msg = JSON.parse(line);} catch {continue;}
    if (msg.error) throw new Error('FormFrameが描画に失敗しました');
    if (msg.result) return msg.result;
  }
  throw new Error('FormFrameの描画結果を確認できません');
}

async function fetchBinary(asset) {
  let url = new URL(asset.url);
  let response;
  for (let i = 0; i < 5; i++) {
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !hosts.has(url.hostname)) {
      throw new Error('FormFrameの配布先を確認できません');
    }
    try {
      response = await fetch(url, {redirect:'manual',signal:AbortSignal.timeout(120_000)});
    } catch {
      throw new Error('FormFrame公式配布先に接続できません');
    }
    if (![301,302,303,307,308].includes(response.status)) break;
    const location = response.headers.get('location');
    await response.body?.cancel();
    if (!location) throw new Error('FormFrame公式配布先を確認できません');
    url = new URL(location, url);
  }
  if (!response.ok || !response.body) throw new Error('FormFrame公式配布ファイルを取得できません');
  let bytes = 0;
  const chunks = [];
  const hash = createHash('sha256');
  for await (const piece of response.body) {
    bytes += piece.length;
    if (bytes > asset.bytes) throw new Error('FormFrameの配布サイズが一致しません');
    chunks.push(piece);
    hash.update(piece);
  }
  if (bytes !== asset.bytes || hash.digest('hex') !== asset.sha256) {
    throw new Error('FormFrameの配布ファイルの指紋が一致しません');
  }
  return Buffer.concat(chunks, bytes);
}

async function smoke(binary, directory) {
  await copyFile(join(root, 'assets', 'formframe-probe.glb'), join(directory, 'stage.glb'), constants.COPYFILE_EXCL);
  await writeFile(join(directory, 'probe.json'), JSON.stringify({
    op:'shot',model:'stage.glb',output:'frames',format:'png_seq',renderer:'cpu',start_frame:0,end_frame:1,
    fps:24,width:160,height:90,camera:{pos:[0,1.9,6.3],target:[0,1.3,-6],fov_deg:40,up:[0,1,0]},
  }), {flag:'wx'});
  let result;
  try {
    const {stdout} = await execute(binary, ['shot','--standalone','--threads','2','--json','probe.json'], {
      cwd:directory,windowsHide:true,timeout:30_000,maxBuffer:128*1024,
    });
    result = formFrameResponse(stdout);
  } catch (error) {
    const code = typeof error.code === 'number' || /^[A-Z0-9_]+$/.test(error.code ?? '') ? error.code : 'result';
    throw new Error('FormFrameの導入後の試し描きに失敗しました (' + code + ')');
  }
  const names = await readdir(join(directory,'frames')).catch(() => []);
  if (result.frames !== 2 || result.width !== 160 || result.height !== 90 || result.renderer !== 'cpu' ||
      names.sort().join(',') !== 'rgb_0000.png,rgb_0001.png') {
    throw new Error('FormFrameの試し描きの枚数または実行方式が一致しません');
  }
  for (const name of names) {
    const png = await readFile(join(directory,'frames',name));
    if (png.length < 100 || !png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ||
        png.readUInt32BE(16) !== 160 || png.readUInt32BE(20) !== 90) {
      throw new Error('FormFrameの試し描きが有効なPNGではありません');
    }
  }
}

async function installLock(base) {
  const path = join(base, 'install.lock');
  for (let attempt = 0; attempt < 240; attempt++) {
    try {
      const handle = await open(path, 'wx');
      try { await handle.writeFile(String(process.pid)); } finally { await handle.close(); }
      return async () => {
        if (await readFile(path,'utf8').catch(() => null) === String(process.pid)) await rm(path, {force:true});
      };
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const owner = Number(await readFile(path,'utf8').catch(() => '0'));
      if (Number.isSafeInteger(owner) && owner > 0) {
        try { process.kill(owner,0); }
        catch (signalError) {
          if (signalError.code === 'ESRCH' && await readFile(path,'utf8').catch(() => '') === String(owner)) {
            const quarantine = await mkdtemp(join(base,'stale-'));
            await rename(path,join(quarantine,'install.lock')).catch(() => {});
          }
        }
      }
      await delay(500);
    }
  }
  throw new Error('他のStudioでFormFrameの準備中です');
}

export async function ensureFormFrame(base = formFrameRoot()) {
  const first = await formFrameStatus(base);
  if (!base || first.state === 'ready' || newer(first.version,managed.version)) return first;
  await mkdir(base, {recursive:true});
  const release = await installLock(base);
  try {
    const state = await formFrameStatus(base);
    if (state.state === 'ready' || newer(state.version,managed.version)) return state;
    const fs = await statfs(base,{bigint:true});
    if (fs.bavail * fs.bsize < 64n*1024n*1024n) throw new Error('FormFrameの展開先に64 MiB以上の空きを確保してください');
    const stage = await mkdtemp(join(base,'prepare-'));
    try {
      const asset = managed.windowsX64;
      const versionRoot = join(base,managed.version);
      const managedBinary = join(versionRoot,'formframe.exe');
      const reusable = await verifiedBinary(managedBinary,asset);
      const binary = reusable ? managedBinary : join(stage,'formframe.exe');
      if (!reusable) await writeFile(binary,await fetchBinary(asset),{flag:'wx'});
      await smoke(binary,stage);
      if (!reusable) {
        const old = await lstat(versionRoot).catch(error => {
          if (error.code !== 'ENOENT') throw error;
          return null;
        });
        if (old) {
          const quarantine = await mkdtemp(join(base,'quarantine-'));
          await rename(versionRoot,join(quarantine,'previous'));
        }
        await mkdir(versionRoot);
        await rename(binary,managedBinary);
      }
      const marker = join(stage,'current.json');
      await writeFile(marker,JSON.stringify({version:managed.version,sha256:asset.sha256})+'\n',{flag:'wx'});
      await rename(marker,join(base,'current.json'));
      return await formFrameStatus(base);
    } finally {
      await rm(stage,{recursive:true,force:true});
    }
  } finally {
    await release();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] ?? '--check';
  try {
    if (!['--check','--ensure','--update'].includes(mode)) throw new Error('FormFrameの起動引数を確認してください');
    const result = mode === '--check' ? await formFrameStatus() : await ensureFormFrame();
    console.log(JSON.stringify(result));
    if (result.state !== 'ready') process.exitCode = 2;
  } catch (error) {
    console.error(JSON.stringify({state:'failed',targetVersion:managed.version,reason:error.message}));
    process.exitCode = 1;
  }
}
