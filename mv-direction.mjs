import {mvFps} from './mv-plan.mjs';

export const filmProfiles = {
  seasonal:{label:'実写調・季節の情景', look:'自然な肌と布の質感。時間帯に合う光。人物と手前の小物で奥行きを見せる。',
    shots:['場所を一目で伝える広い画','人物の行動と目線を追う','象徴的な小物や手の動き','人物がいる風景に戻り余韻を残す']},
  fantasy:{label:'イラスト・幻想',look:'原画の線、色数、明暗を保つ。場面を象徴する形や色を繰り返す。',
    shots:['世界観が伝わる一枚絵','手前の物と奥の景色を別々に動かす','楽曲の変化に合わせて構図を大きく変える','象徴的な形へ戻して閉じる']},
  performance:{label:'実写調・歌唱MV',look:'照明と色をそろえ、目と口元の見え方を優先する。カメラの動機を歌手の視線や身振りにつなげる。',
    shots:['歌手と舞台が見える画','歌手の表情と手振り','楽曲が盛り上がる箇所で寄る','音の終わりに歌手の動きを収める']},
  mecha:{label:'ロボット・メカアニメ',look:'機体のシルエット、色、スケールと空間の関係を維持する。速い場面でも動く方向が読めるようにする。',
    shots:['機体と周囲の距離が読める全景','機体の動きが分かる横位置','力点や表情が読める寄り','結果と人物・機体の位置を一枚に収める']},
  anime:{label:'キャラクター・アニメOP',look:'原画の人物、髪型、衣装を保つ。寄りと引きで表情と舞台の両方を見せ、曲の区切りを使う。',
    shots:['主人公と舞台の関係を伝える','顔と肩の向きが変わる回り込み','高低差で見せ場を強調する','人物の決めと曲の終わりを合わせる']},
  space:{label:'宇宙・SFドラマ',look:'遠景でスケールを伝え、人物の反応を挟む。乗り物と光源の位置関係をカットをまたいで維持する。',
    shots:['軌道や宇宙船のスケールを示す','人物の反応に寄る','望遠と広角を切り替えて展開を見せる','画面を広く使って物語を閉じる']},
};

const shotSettings=[
  {framing:'wide',motion:'dolly',angle:'eye',fov:45,endFov:42,vocal:false},
  {framing:'medium',motion:'orbit',angle:'eye',fov:32,endFov:32,vocal:true},
  {framing:'close',motion:'crane',angle:'low',fov:30,endFov:23,vocal:true},
  {framing:'wide',motion:'pullback',angle:'high',fov:30,endFov:43,vocal:false},
];
const profileCameras={
  seasonal:[{motion:'hold',fov:50,endFov:50},{motion:'truck',fov:34,endFov:34},
    {motion:'dolly',angle:'high',fov:24,endFov:24},{motion:'crane',angle:'low',fov:53,endFov:53}],
  fantasy:[{motion:'craneDown',angle:'high',fov:51,endFov:51},{motion:'truck',fov:38,endFov:38},
    {motion:'zoom',angle:'eye',fov:25,endFov:48},{motion:'hold',angle:'eye',fov:36,endFov:36}],
  performance:[{}, {}, {motion:'zoom',angle:'eye',fov:26,endFov:15}, {}],
  mecha:[{motion:'pullback',angle:'low',fov:48,endFov:48},{motion:'truck',angle:'low',fov:40,endFov:40},
    {motion:'dolly',angle:'eye',fov:22,endFov:22},{motion:'crane',fov:46,endFov:46}],
  anime:[{}, {angle:'low',orbitDegrees:85}, {}, {}],
  space:[{motion:'truck',fov:51,endFov:51},{},{motion:'zoom',angle:'eye',fov:20,endFov:53},{}],
};
const visualSettings={
  framing:{wide:'広い画で地理と距離を伝える。',medium:'胸から腰の画で顔と手の動きを見せる。',close:'顔の寄りで反応を見せる。'},
  motion:{hold:'カメラは固定する。',dolly:'カメラごと前進し、近景と遠景に視差を出す。',
    pullback:'カメラを後退させ、周囲の空間を明かす。',orbit:'被写体の周囲を移動し、顔と肩の見え方を変える。',
    truck:'左右に移動し、近景と遠景に視差を出す。',crane:'低い位置から高い位置までカメラを移動させる。',
    craneDown:'高い位置から低い位置までカメラを移動させる。',
    zoom:'カメラの位置を保ち、レンズの画角を変える。'},
  angle:{eye:'目の高さから撮る。',low:'低い位置から見上げる。',high:'高い位置から見下ろす。'},
};

function suggestedProfile(brief){
  if(/宇宙|惑星|軌道|space/i.test(brief))return 'space';
  if(/ロボット|メカ|機体|mecha/i.test(brief))return 'mecha';
  if(/幻想|幻影|異世界|和風|fantasy/i.test(brief))return 'fantasy';
  if(/祭り|季節|情景/.test(brief))return 'seasonal';
  if(/実写|歌唱|演奏/.test(brief))return 'performance';
  return 'anime';
}

export function cameraPrompt({framing,motion,angle,fov,endFov,direction,orbitDegrees=60,subject,action,setting,light,vocal}){
  const controls=[['framing',framing],['motion',motion],['angle',angle]].map(([group,value])=>{
    if(!Object.hasOwn(visualSettings[group],value))throw Error('撮影条件を確認してください');
    return visualSettings[group][value];
  });
  if(![fov,endFov].every(value=>Number.isFinite(value)&&value>=10&&value<=75))throw Error('画角は10〜75度で指定してください');
  if(!['left','right','center'].includes(direction))throw Error('カメラの動く方向を確認してください');
  if(typeof vocal!=='boolean')throw Error('歌唱カットの指定を確認してください');
  const descriptions=[subject,action,setting,light];
  if(descriptions.some(value=>typeof value!=='string'||value.length>180))throw Error('人物、動き、舞台、照明の各入力は180文字以内です');
  const lens=fov===endFov?'縦画角は'+fov+'度。':'縦画角を'+fov+'度から'+endFov+'度へ変える。';
  const movingSide=direction==='center'?'':direction==='left'?'カメラは画面右側から左側へ動く。':'カメラは画面左側から右側へ動く。';
  if(motion==='orbit'&&(!Number.isFinite(orbitDegrees)||orbitDegrees<10||orbitDegrees>180))throw Error('回り込み角度は10〜180度で指定してください');
  const arc=motion==='orbit'?'人物の周囲を約'+orbitDegrees+'度動く。':'';
  return [subject&&'人物・被写体 '+subject,action&&'動き '+action,setting&&'舞台 '+setting,light&&'絵と照明 '+light,
    ...controls,lens,movingSide,arc,vocal?'歌う人物を一人に保ち、口元を見せる。':''].filter(Boolean).join('\n');
}

export function planMvDirection({profile,brief='',seconds,bpm,firstBeat=0}){
  if(typeof brief!=='string'||brief.length>500)throw Error('作品の内容は500文字までです');
  const chosen=profile==='auto'||profile==null?suggestedProfile(brief):profile;
  if(!Object.hasOwn(filmProfiles,chosen))throw Error('作品のタイプを確認してください');
  if(!Number.isFinite(seconds)||seconds<6||seconds>300)throw Error('撮影案の全体尺は6秒〜5分で指定してください');
  if(bpm!==undefined&&(!Number.isFinite(bpm)||bpm<30||bpm>300))throw Error('曲のテンポは30〜300 BPMです');
  if(!Number.isFinite(firstBeat)||firstBeat<0||firstBeat>=seconds||(firstBeat>0&&bpm===undefined)){
    throw Error('最初の拍は曲の尺より前の時刻をBPMと一緒に指定してください');
  }
  const spec=filmProfiles[chosen];
  const total=Math.round(seconds*mvFps);
  const count=Math.max(4,Math.ceil(total/(7*mvFps)));
  const beat=bpm?60/bpm*mvFps:null;
  const beatStart=firstBeat*mvFps;
  let startFrame=0;
  const shots=Array.from({length:count},(_,index)=>{
    const remaining=count-index-1;
    const even=total*(index+1)/count;
    const intended=beat&&even>=beatStart?beatStart+Math.round((even-beatStart)/beat)*beat:even;
    const earliest=Math.max(startFrame+mvFps,total-remaining*8*mvFps);
    const latest=Math.min(startFrame+8*mvFps,total-remaining*mvFps);
    const end=remaining?Math.max(earliest,Math.min(latest,Math.round(intended))):total;
    const role=!index?0:!remaining?3:1+(index-1)%2;
    const action=spec.shots[role];
    const settings={...shotSettings[role],direction:role===1?'left':'center',orbitDegrees:60,
      ...profileCameras[chosen][role],subject:'',action,setting:brief.trim().slice(0,180),light:spec.look};
    if(['mecha','fantasy','space','seasonal'].includes(chosen))settings.vocal=false;
    const shot={startFrame,frames:end-startFrame,label:action,settings,prompt:cameraPrompt(settings)};
    startFrame=end;
    return shot;
  });
  return {profile:chosen,label:spec.label,brief:brief.trim(),fps:mvFps,frames:total,bpm:bpm??null,firstBeat,shots};
}
