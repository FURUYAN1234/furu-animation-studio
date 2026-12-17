import {mvFps} from './mv-plan.mjs';

export const ideaFields={title:80, premise:260, opening:220, turn:220, ending:220, sound:200, technique:240};
export const shotNoteFields={visualBeat:180, soundCue:180, transition:180};

function boundedFields(input,limits,required=true){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!Object.hasOwn(limits,key))){
    throw Error('企画・カットの説明欄を確認してください');
  }
  return Object.fromEntries(Object.entries(limits).map(([key,max])=>{
    const value=input[key]??'';
    if(typeof value!=='string'||value.length>max||required&&!value.trim())throw Error('企画・カットの説明を確認してください');
    return [key,value.trim()];
  }));
}

export function validateMvIdeas(ideas){
  if(!Array.isArray(ideas)||ideas.length<2||ideas.length>4)throw Error('比較する企画は2〜4案にしてください');
  const result=ideas.map(idea=>boundedFields(idea,ideaFields));
  for(const key of ['title','premise','opening','turn','ending']){
    if(new Set(result.map(idea=>idea[key])).size!==result.length)throw Error('導入・見せ場・終わり方の異なる企画を提示してください');
  }
  return result;
}

export function mvIdeaContext({brief='',keep='',imageNotes='',seconds,bpm,firstBeat}){
  const timing=planMvDirection({brief,seconds,bpm,firstBeat});
  return {...boundedFields({brief,keep,imageNotes},{brief:500,keep:500,imageNotes:800},false),
    seconds:timing.frames/mvFps,bpm:timing.bpm,firstBeat:timing.firstBeat};
}

export function adoptMvIdeas(context,{ideas,selectedIndex,selectionReason,shots}){
  ideas=validateMvIdeas(ideas);
  if(selectedIndex===undefined&&selectionReason===undefined&&shots===undefined)return {context,ideas};
  if(!Number.isInteger(selectedIndex)||!ideas[selectedIndex]||typeof selectionReason!=='string'||
     !selectionReason.trim()||selectionReason.length>240||!Array.isArray(shots)){
    throw Error('選んだ企画、採用理由と撮影案を確認してください');
  }
  const plan=planMvDirection({...context,bpm:context.bpm??undefined,idea:ideas[selectedIndex],shots});
  return {context,ideas,selectedIndex,selectionReason:selectionReason.trim(),plan};
}

const visualSettings={
  framing:{wide:'広い画で地理と距離を伝える。',medium:'胸から腰の画で顔と手の動きを見せる。',close:'顔の寄りで反応を見せる。'},
  motion:{hold:'カメラは固定する。',dolly:'カメラごと前進し、近景と遠景に視差を出す。',
    pullback:'カメラを後退させ、周囲の空間を明かす。',orbit:'被写体の周囲を移動し、顔と肩の見え方を変える。',
    truck:'左右に移動し、近景と遠景に視差を出す。',crane:'低い位置から高い位置までカメラを移動させる。',
    craneDown:'高い位置から低い位置までカメラを移動させる。',
    zoom:'カメラの位置を保ち、レンズの画角を変える。'},
  angle:{eye:'目の高さから撮る。',low:'低い位置から見上げる。',high:'高い位置から見下ろす。'},
};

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

export function planMvDirection({brief='',seconds,bpm,firstBeat=0,shots:authored,idea}){
  if(typeof brief!=='string'||brief.length>500)throw Error('作品の内容は500文字までです');
  if(!Number.isFinite(seconds)||seconds<6||seconds>300)throw Error('撮影案の全体尺は6秒〜5分で指定してください');
  if(bpm!==undefined&&(!Number.isFinite(bpm)||bpm<30||bpm>300))throw Error('曲のテンポは30〜300 BPMです');
  if(!Number.isFinite(firstBeat)||firstBeat<0||firstBeat>=seconds||(firstBeat>0&&bpm===undefined)){
    throw Error('最初の拍は曲の尺より前の時刻をBPMと一緒に指定してください');
  }
  const total=Math.round(seconds*mvFps);
  const defaults={framing:'wide',motion:'hold',angle:'eye',fov:42,endFov:42,direction:'center',
    orbitDegrees:60,subject:'',action:'',setting:'',light:'',vocal:false};
  const finish=shots=>({brief:brief.trim(),fps:mvFps,frames:total,bpm:bpm??null,firstBeat,shots,
    ...(idea!==undefined?{idea:boundedFields(idea,ideaFields)}:{})});
  if(authored!==undefined){
    if(!Array.isArray(authored)||!authored.length||authored.length>120)throw Error('撮影案は1〜120カットで指定してください');
    let startFrame=0;
    const shots=authored.map((shot,index)=>{
      if(!shot||typeof shot!=='object'||Array.isArray(shot)||
         Object.keys(shot).some(key=>!['frames','label','settings','notes'].includes(key))||
         !Number.isInteger(shot.frames)||shot.frames<24||shot.frames>192||
         typeof shot.label!=='string'||!shot.label.trim()||shot.label.length>80||
         !shot.settings||typeof shot.settings!=='object'||Array.isArray(shot.settings)||
         Object.keys(shot.settings).some(key=>!Object.hasOwn(defaults,key))){
        throw Error('カット'+(index+1)+'の尺・名称・撮影設定を確認してください');
      }
      const settings={...defaults,...shot.settings};
      if(settings.motion==='zoom'&&settings.fov===settings.endFov)throw Error('ズームでは開始と終了の画角を変えてください');
      const result={startFrame,frames:shot.frames,label:shot.label.trim(),settings,prompt:cameraPrompt(settings),
        ...(shot.notes!==undefined?{notes:boundedFields(shot.notes,shotNoteFields,false)}:{})};
      startFrame+=shot.frames;
      return result;
    });
    if(startFrame!==total)throw Error('カットのフレーム数の合計を作品全体の尺に合わせてください');
    return finish(shots);
  }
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
    const settings={...defaults,setting:brief.trim().slice(0,180)};
    const shot={startFrame,frames:end-startFrame,label:'カット '+(index+1),settings,prompt:cameraPrompt(settings)};
    startFrame=end;
    return shot;
  });
  return finish(shots);
}
