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

export const motionFields={actorMotion:180,worldMotion:180,cameraWork:180};
export const stagingRule=[
  '原画と作品の指定を守り、普段の初案から人物と背景が大きく動く見せ場を作る。人物がいない作品は主役の物や現象を追う。',
  '動き出す前の間から、体重移動や向き・位置の変化、その結果として手前と奥で起きる反応へつなぐ。動作の勢いか結果を次のカットへ渡す。',
  '動作を追う視点、距離や高さの変化、前景の横切りと奥の視差を場面に合わせる。静止画のパン、背景だけの回転、口や髪だけの動きに頼らない。',
  '指定した静けさや固定カメラを優先し、台詞、表情、歌唱の口元が読める間を残す。人物・周囲・カメラの希望は該当する場面に振り分け、空欄は作品に合わせて考える。',
].join('\n');

export function motionNotes(input){
  const result={};
  for(const [key,limit] of Object.entries(motionFields)){
    const value=input[key];
    if(value===undefined)continue;
    if(typeof value!=='string'||value.length>limit)throw Error('動きの演出は各180文字以内で指定してください');
    if(value.trim())result[key]=value.trim();
  }
  return result;
}

export function mvIdeaContext({brief='',keep='',imageNotes='',seconds,bpm,firstBeat,...input}){
  const timing=planMvDirection({brief,seconds,bpm,firstBeat});
  return {...motionNotes(input),...boundedFields({brief,keep,imageNotes},{brief:500,keep:500,imageNotes:800},false),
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

export function cameraPrompt({framing,motion,angle,fov,endFov,direction,orbitDegrees=60,subject,action,setting,light,vocal,worldMotion='',cameraWork=''}){
  const controls=[['framing',framing],['motion',motion],['angle',angle]].map(([group,value])=>{
    if(!Object.hasOwn(visualSettings[group],value))throw Error('撮影条件を確認してください');
    return visualSettings[group][value];
  });
  if(![fov,endFov].every(value=>Number.isFinite(value)&&value>=10&&value<=75))throw Error('画角は10〜75度で指定してください');
  if(!['left','right','center'].includes(direction))throw Error('カメラの動く方向を確認してください');
  if(typeof vocal!=='boolean')throw Error('歌唱カットの指定を確認してください');
  const descriptions=[subject,action,setting,light,worldMotion,cameraWork];
  if(descriptions.some(value=>typeof value!=='string'||value.length>180))throw Error('人物、動き、舞台、照明、撮影指示の各入力は180文字以内です');
  const lens=fov===endFov?'縦画角は'+fov+'度。':'縦画角を'+fov+'度から'+endFov+'度へ変える。';
  const movingSide=direction==='center'?'':direction==='left'?'カメラは画面右側から左側へ動く。':'カメラは画面左側から右側へ動く。';
  if(motion==='orbit'&&(!Number.isFinite(orbitDegrees)||orbitDegrees<10||orbitDegrees>180))throw Error('回り込み角度は10〜180度で指定してください');
  const arc=motion==='orbit'?'人物の周囲を約'+orbitDegrees+'度動く。':'';
  return [subject&&'人物・被写体 '+subject,action&&'動き '+action,setting&&'舞台 '+setting,light&&'絵と照明 '+light,
    worldMotion.trim()&&'背景・周囲の動き '+worldMotion.trim(),
    ...(cameraWork.trim()?['カメラの追い方 '+cameraWork.trim()]:[...controls,lens,movingSide,arc]),vocal?'歌う人物を一人に保ち、口元を見せる。':''].filter(Boolean).join('\n');
}

// Local, editable shot studies. Only picture instructions enter the H3 prompt.
// The insert belongs to the edit, never to an extra sub-second H3 request.
const performances={
  chase:[
    ['並走から追い越しへ','強く蹴り出す。左右の脚が入れ替わり、逆の腕を振る。Racing forward with long powerful strides, arms pumping, torso swinging side to side. Lean hard into the bend then charge at us.','手前の柱が近くをかすめ、遠景が横に流れる。Foreground shapes whip past, scenery swings behind the moving figure.','一歩目と低音を合わせる'],
    ['地面から跳躍','腰を沈めて跳ぶ。両膝を胸へ引き寄せ、空中で体をひねり、脚を伸ばして着地する。','足元の粒が舞い上がり、着地点から扇状に飛び散る。','頂点で一瞬音を引き、着地に打音を置く'],
    ['軌道を反転','片足を支点に腰と肩を大きく回し、両腕を広げて向きを変え、カメラを追い越す。','足元の反射が弧を描き、前景が画面を横切る。','回転の頂点でリズムを切り替える'],
    ['一気に距離を詰める','低く伏せた姿勢から跳ね起き、正面へ加速する。こちらを捉え、片目を閉じて笑う。','風で髪と上着が後方へなびき、背景の灯りが線になって流れる。','目が合った瞬間に最後の音を置く'],
  ],
  glance:[
    ['目が合う直前','横を向いたまま、瞳だけが先にこちらを捉える。口元はまだ動かさない。','髪の隙間に細い反射が走り、片目で止まる。','視線を拾うまで音の余白を残す'],
    ['誘いの間','肩を逃がしながら顎を引く。去りかけて、片方の口角だけ上げる。','肩の動きに遅れて毛先が頬の線を横切る。','裏拍で肩を返す'],
    ['視線を奪う','一歩踏み込み、レンズのすぐ脇を指でなぞる。目は逸らさない。','指の軌跡に沿って背景の色面が斜めに割れる。','強拍で指先が画面の縁を抜ける'],
    ['余裕の一瞬','指を下ろし、まばたきのあと、笑みを見せて静止する。','背景の色面が止まり、最後に髪だけが落ち着く。','最後の音が消えても表情を少し残す'],
  ],
  rush:[
    ['発進前','奥で腰を沈め、踵を浮かせる。視線は進路の先へ。','足元の細かな粒が外へ押し出される。','踏み切りの直前に間を取る'],
    ['踏み切り','後ろ足で蹴り、肩から手前へ飛び込む。両腕を前後に大きく開く。','蹴った地面から奥へ波が走り、輪郭が一瞬伸びる。','蹴った瞬間に低音を合わせる'],
    ['すれ違い','体をひねって手前すれすれを抜ける。先行する手と顔の間に空間を残す。','手前の細片がレンズをかすめ、遠景は一拍遅れて揺らぐ。','最も近づいた瞬間に音を切る'],
    ['着地の残響','踏ん張った足から肩へ衝撃が抜ける。静まってから顔を上げる。','手前の粒が跳ね返り、奥の粒から静まる。','着地音を言い切り、残響で閉じる'],
  ],
  faceoff:[
    ['距離を測る','手前の人物が背を向け、奥の気配へ顔をわずかに振る。','逆光の薄い霞が流れ、遠くの輪郭だけが現れる。','遠い物音の後に間を取る'],
    ['予兆','視線を外さず前足に重心を移す。肩の力を抜く。','光と影の境が足元をゆっくり越える。','小さな衣擦れを拾う'],
    ['均衡が崩れる','一歩だけ横に踏み出す。奥の相手が同時に身を起こす。','二つの輪郭の間を風が抜け、舞った粒に光が当たる。','一歩に重い音を合わせる'],
    ['対峙の余韻','横顔を止め、目だけで相手を追う。','風が凪ぎ、逆光が頬の稜線に細く残る。','音が引いた後の静けさを保つ'],
  ],
};
const pursuit=[
  '真横から追い越し90度回り込む。横顔から正面顔へ。Tracking at the side, the camera SPEEDS PAST then arcs 90 degrees to FACE THE RUNNER HEAD ON, flying backwards. Profile to frontal. Huge parallax.',
  '跳び上がる足の下へ潜って見上げ、着地と同時に振り向いて背を追う。',
  '正面から側面を抜けて背後へ回り込み、高く引いて進路全体を見せる。',
  '地面すれすれの足元から一気に顔の高さまで上昇し、目元の大写しで止まる。',
];
const lenses={
  round:['真上からの近接魚眼。円い画縁で周辺を曲げ、両目と口元を中央に置く。','斜め上の広角。肩を手前に大きく、目元には歪みを寄せない。','動作の頂点でだけ魚眼の縁を傾け、顔の比率を保つ。','水平の中望遠に戻し、目に焦点を置いたまま止める。'],
  floor:['床すれすれの広角で消失点を奥の人物に重ねる。','低い位置で後退し、近景と遠景の速度差を出す。','広角の画面端を前景が横切った瞬間だけ、動く方向へ振り抜く。','低い視点で止まり、横顔に焦点を戻す。'],
  depth:['肩越しの引き。手前の輪郭と奥の主役を左右に離す。','横へ滑り、前景の隙間から奥を見せる。','奥から手前へ焦点を送り、二つの距離を入れ替える。','目の高さから望遠で余白ごと静かに捉える。'],
  locked:Array(4).fill('固定カメラ。画角も水平も変えず、画面内の動きで距離を見せる。'),
};
const treatments={
  ink:'原画の差し色を背景の一面と細い縁光に反復。影は鋭く、網点は背景だけに置く。',
  glow:'逆光で輪郭を薄く透かす。手前の濃い影と遠くの淡い空気を分け、目に光を残す。',
  clean:'線の強弱と影の形で立体を出す。輪郭を澄ませ、動く先に余白を取る。',
};
export const studyOptions={performance:Object.keys(performances),lens:['auto',...Object.keys(lenses)],finish:Object.keys(treatments)};
function readStudy(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||
     Object.keys(value).some(k=>!['performance','lens','finish','motif','insert'].includes(k)))throw Error('演出案の項目を確認してください');
  const {performance,lens='auto',finish='clean',motif='',insert=false}=value;
  if(!Object.hasOwn(performances,performance)||!studyOptions.lens.includes(lens)||!Object.hasOwn(treatments,finish)||
     typeof motif!=='string'||motif.length>60||typeof insert!=='boolean')throw Error('演出案の演技・レンズ・光・モチーフを確認してください');
  return {performance,lens,finish,motif:motif.trim(),insert};
}

function stageStudy(study,index,count,settings,notes){
  const {performance,lens,finish,motif,insert}=study;
  const stage=index%4;
  const phrase=Math.floor(index/4);
  const optics=lens==='auto'?{chase:['floor','depth','floor'],glance:['round','depth','locked'],rush:['floor','locked','depth'],faceoff:['depth','locked','floor']}[performance][phrase%3]:lens;
  const [label,action,world,soundCue]=performances[performance][stage];
  const focus=motif||'原画の特徴的な形';
  const match=['輪郭を次の画に重ねる','動く方向をつなぐ','動きが抜けた後に切り返す','鮮明な通常色を保って閉じる'][stage];
  const echoes=[
    ['目線を画面の外へ移し、前の動作の続きを予感させる。','先ほどと逆の肩から身を返し、動線を反転する。','重心を切り返す一瞬だけ、輪郭が重ならない大きなポーズを取る。','動きを解き、視線だけを元の位置に戻す。'],
    ['手を止め、息を吸うにつれて肩がわずかに上がる。','手が先に画面を横切り、体がその軌跡を追う。','手前を勢いよく横切って背を向け、振り返る。','呼吸が整い、瞳の動きだけが残る。'],
  ];
  const reprise=performance!=='chase'&&phrase>0&&index<count-4;
  settings.action=notes.actorMotion??(reprise?echoes[(phrase-1)%2][stage]:action);
  settings.worldMotion=notes.worldMotion??(reprise?['前の動きの名残が画面端に残る。','動いた側から順に影の形が変わる。','手前の影と奥の光が交差する。','動きが止まり、奥の光だけが残る。'][stage]:world);
  settings.cameraWork=notes.cameraWork??(performance==='chase'&&lens==='auto'?pursuit[stage]:lenses[optics][stage]);
  settings.light='劇場アニメの手描き作画。原画の顔立ち・髪・衣装・線と配色を保ち、設定表やグリッドを映さず最初から演じる。'+treatments[finish]+
    (motif?['画面の端に','動線の先に','一瞬だけ大きく','余白に小さく'][stage]+motif+'を見せる。':'');
  const transition=insert&&index===count-2?'編集時に一度だけ、'+focus+'を2〜4フレーム差し込み、通常色の画に戻す。連続点滅なし。':stage===3&&index<count-1?'余韻から次の動き出しへつなぐ。':match;
  const keyframe=notes.actorMotion||reprise?'主動作の起点と進む先が見える構図。':{
    chase:['進路を空けた横向きの全身。両足と地面を入れる。','膝を曲げた全身と、飛び上がる余白を取る。','片足を手前に大きく、肩と腰の向きをずらす。','低い正面から足と目線を同時に入れる。'],
    glance:['両目と口角が読める斜め顔。','振り返る肩まで入れ、顔の横に余白を取る。','レンズへ向けた人差し指を手前に、両目を奥に。手首まで入れる。','指を下ろす前の手と、遮られていない顔。'],
    rush:['足元と奥の消失点を入れる。','蹴り足と肩のラインを分ける。','手前の腕と進行方向に抜けを作る。','踏ん張る足と着地点を一緒に見せる。'],
    faceoff:['手前の背と奥の相手の位置を決める。','重心の移る足を入れる。','二者の間に風の通り道を空ける。','相手を見る横顔と視線の先を入れる。'],
  }[performance][stage];
  const closing=index===count-1;
  const title=reprise?['予感','反転','交差','呼吸'][stage]:label;
  return {label:count>4?(phrase+1)+'　'+title:title,
    notes:{visualBeat:'開始画　'+keyframe,soundCue:reprise||notes.actorMotion?['余白を生かす','拍の手前から動く','強拍に動きの頂点を置く',closing?'最後の音を聴かせる':'次のフレーズのために間を空ける'][stage]:!closing&&stage===3?'次のフレーズのために間を空ける':soundCue,transition}};
}

export function planMvDirection({brief='',seconds,bpm,firstBeat=0,shots:authored,idea,...input}){
  const notes=motionNotes(input);
  const study=input.study===undefined?undefined:readStudy(input.study);
  if(typeof brief!=='string'||brief.length>500)throw Error('作品の内容は500文字までです');
  if(!Number.isFinite(seconds)||seconds<6||seconds>300)throw Error('撮影案の全体尺は6秒〜5分で指定してください');
  if(bpm!==undefined&&(!Number.isFinite(bpm)||bpm<30||bpm>300))throw Error('曲のテンポは30〜300 BPMです');
  if(!Number.isFinite(firstBeat)||firstBeat<0||firstBeat>=seconds||(firstBeat>0&&bpm===undefined)){
    throw Error('最初の拍は曲の尺より前の時刻をBPMと一緒に指定してください');
  }
  const total=Math.round(seconds*mvFps);
  const defaults={framing:'wide',motion:'hold',angle:'eye',fov:42,endFov:42,direction:'center',
    orbitDegrees:60,subject:'',action:'',setting:'',light:'',vocal:false,worldMotion:'',cameraWork:''};
  const finish=shots=>({...notes,...(study?{study}:{}),brief:brief.trim(),fps:mvFps,frames:total,bpm:bpm??null,firstBeat,shots,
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
  // Each phrase has a pause, a build, a short accent and a held reaction.
  const count=study?4*Math.ceil(total/(24*mvFps)):Math.max(4,Math.ceil(total/(7*mvFps)));
  const beat=bpm?60/bpm*mvFps:null;
  const beatStart=firstBeat*mvFps;
  let startFrame=0;
  const shots=Array.from({length:count},(_,index)=>{
    const remaining=count-index-1;
    const even=study?total*(Math.floor(index/4)+[.24,.57,.73,1][index%4])/(count/4):total*(index+1)/count;
    const intended=beat&&even>=beatStart?beatStart+Math.round((even-beatStart)/beat)*beat:even;
    const earliest=Math.max(startFrame+mvFps,total-remaining*8*mvFps);
    const latest=Math.min(startFrame+8*mvFps,total-remaining*mvFps);
    const end=remaining?Math.max(earliest,Math.min(latest,Math.round(intended))):total;
    const settings={...defaults,setting:brief.trim().slice(0,180),
      action:notes.actorMotion??'',worldMotion:notes.worldMotion??'',cameraWork:notes.cameraWork??''};
    const direction=study?stageStudy(study,index,count,settings,notes):{label:'カット '+(index+1)};
    const shot={startFrame,frames:end-startFrame,...direction,settings,prompt:cameraPrompt(settings)};
    startFrame=end;
    return shot;
  });
  return finish(shots);
}
