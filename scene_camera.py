"""Solve a registered video's marked cameras with Blender Anything."""
import bisect
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys

from city_camera import y_up


SCENE_FIELDS={"image_size","extract_fps","focal_guess","scale_hint","room","surfaces",
              "points","grids","relations","cameras"}
FRAME_ID=re.compile(r"^[1-9][0-9]{0,4}$")


def is_number(value):
    return type(value) in (float,int) and math.isfinite(value) and abs(value)<=100000


def dimensions(value):
    return (isinstance(value,list) and len(value)==2 and all(type(n) is int and 64<=n<=8192 for n in value))


def check_tree(value, depth=0):
    if depth>10:
        raise ValueError("撮影点JSONの階層が深すぎます")
    if isinstance(value,dict):
        if len(value)>256:
            raise ValueError("撮影点JSONの項目が多すぎます")
        for key,item in value.items():
            if len(key)>100:
                raise ValueError("撮影点JSONの項目名が長すぎます")
            check_tree(item,depth+1)
    elif isinstance(value,list):
        if len(value)>512:
            raise ValueError("撮影点JSONの配列が長すぎます")
        for item in value:
            check_tree(item,depth+1)
    elif not (value is None or isinstance(value,(str,bool)) or is_number(value)):
        raise ValueError("撮影点JSONの値が不正です")


def load_bundle(path, asset_id, video_size, video_frames, start, frames):
    if path.stat().st_size>256*1024:
        raise ValueError("撮影点JSONは256 KiBまでです")
    document=json.loads(path.read_text(encoding="utf-8"))
    if (not isinstance(document,dict) or set(document)!={"schemaVersion","sourceAssetId","fps","frameMap","scene"}
            or type(document["schemaVersion"]) is not int or document["schemaVersion"]!=1
            or document["fps"]!=24 or document["sourceAssetId"]!=asset_id):
        raise ValueError("撮影点JSONと登録した元動画を照合してください")
    check_tree(document)
    scene,map_=document["scene"],document["frameMap"]
    if (not isinstance(scene,dict) or scene.keys()-SCENE_FIELDS
            or not isinstance(map_,dict) or not 2<=len(map_)<=40
            or not all(FRAME_ID.fullmatch(key) and type(index) is int and 0<=index<video_frames for key,index in map_.items())):
        raise ValueError("撮影点JSONの形式またはフレーム番号を確認してください")
    indices=[map_[key] for key in sorted(map_,key=int)]
    if (any(b<=a or b-a>48 for a,b in zip(indices,indices[1:])) or indices[0]>start or indices[-1]<start+frames-1):
        raise ValueError("撮影点は48フレーム以内の間隔でカット全体を覆う必要があります")
    image_size=scene.get("image_size")
    if not dimensions(image_size) or abs(image_size[0]/image_size[1]-video_size[0]/video_size[1])>.008:
        raise ValueError("撮影点と元動画の縦横比が一致しません")
    if not 6<=len(scene.get("points",{}))<=160 or not isinstance(scene.get("points"),dict):
        raise ValueError("6〜160個の動かない撮影点を指定してください")
    marks={key:0 for key in map_}
    for point in scene["points"].values():
        if not isinstance(point,dict) or not isinstance(point.get("obs"),dict):
            raise ValueError("撮影点の画像座標を指定してください")
        for key,pixel in point["obs"].items():
            if (key not in marks or not isinstance(pixel,list) or len(pixel)!=2
                    or not all(is_number(v) and 0<=v<n for v,n in zip(pixel,image_size))):
                raise ValueError("撮影点の時刻または画像座標が元動画と一致しません")
            marks[key]+=1
    if min(marks.values())<6:
        raise ValueError("各撮影フレームに6点以上の画像座標が必要です")
    if not scene.get("grids") and not any(
        isinstance(row,dict) and (row.get("type") in {"distance","z"} or
                                 row.get("type")=="from_surface" and is_number(row.get("value")) and abs(row["value"])>.25)
        for row in scene.get("relations",[])
    ):
        raise ValueError("3D舞台と縮尺を合わせるため既知の寸法を指定してください")
    return document


def vector(values):
    if not isinstance(values,list) or len(values)!=3 or not all(is_number(v) for v in values):
        raise ValueError("カメラの位置または姿勢が不正です")
    return values


def normal(values):
    length=math.sqrt(sum(v*v for v in values))
    if length<.01:
        raise ValueError("解いたカメラの向きが不正です")
    return [v/length for v in values]


def camera_rows(result, bundle, start, frames):
    map_=bundle["frameMap"]
    cams=result.get("cameras",{})
    if not isinstance(cams,dict) or cams.keys()!=map_.keys():
        raise ValueError("Blender Anythingが全指定フレームのカメラ姿勢を解けませんでした")
    width,height=bundle["scene"]["image_size"]
    focal,k1=result.get("f"),result.get("k1")
    median,p90=result.get("median_px"),result.get("p90_px")
    if (not all(is_number(n) for n in (focal,k1,median,p90)) or focal<=0 or not 0<=median<=3 or not median<=p90<=7):
        raise ValueError("カメラの再投影誤差が大きいため、同じ静止点を付け直してください")
    radius=math.hypot(width,height)/(2*focal)
    if abs(k1)*radius**3*focal>7:
        raise ValueError("広角歪みが大きい素材です。補正後の動画で再測定してください")
    fov=math.degrees(2*math.atan(height/(2*focal)))
    if not 14<=fov<=90:
        raise ValueError("解いたカメラの画角が範囲外です")
    timeline=sorted((source_frame,key) for key,source_frame in map_.items())
    samples=[]
    for index,key in timeline:
        row=cams[key]
        matrix=row.get("R",[])
        if (len(matrix)!=3 or row.get("n_marks",0)<6 or not is_number(row.get("median_px"))
                or not 0<=row["median_px"]<=4):
            raise ValueError("撮影点が一致しないカメラ姿勢があります")
        down,forward=vector(matrix[1]),vector(matrix[2])
        samples.append((index,vector(row.get("pos")),normal(forward),normal([-n for n in down])))
    positions=[row[0] for row in samples]
    for frame in range(frames):
        source=frame+start
        slot=min(bisect.bisect_left(positions,source),len(samples)-1)
        a,b=samples[max(0,slot-1)],samples[slot]
        phase=0 if a[0]==b[0] else (source-a[0])/(b[0]-a[0])
        eye,heading,up=([u+phase*(v-u) for u,v in zip(a[k],b[k])] for k in (1,2,3))
        view=[v+h for v,h in zip(eye,normal(heading))]
        yield {"frame":frame,"eye":y_up(eye),"target":y_up(view),"up":y_up(normal(up)),"verticalFovDeg":fov}


def solve(path, asset_id, video_size, source_frames, start, frames, location, tool, budget):
    if not tool:
        raise ValueError("環境・API設定でBlender Anythingを導入してください")
    upstream=Path(tool)/"skills"/"blender-anything"/"scripts"/"solve_scene.py"
    if not upstream.is_file():
        raise ValueError("Blender Anythingのカメラソルバーが見つかりません")
    location.mkdir(parents=True,exist_ok=True)
    bundle=load_bundle(path,asset_id,video_size,source_frames,start,frames)
    config,solution,log=(location/name for name in ("camera-marks.json","camera-solution.json","camera-solve.log"))
    config.write_text(json.dumps(bundle["scene"],allow_nan=False),encoding="utf-8")
    env={**os.environ,"OPENBLAS_NUM_THREADS":"1","MKL_NUM_THREADS":"1","OMP_NUM_THREADS":"1"}
    with log.open("xb") as output:
        process=subprocess.run([sys.executable,str(upstream),str(config),str(solution)],
                               stdout=output,stderr=subprocess.STDOUT,timeout=budget,env=env,cwd=location)
    if process.returncode!=0 or not solution.is_file():
        raise ValueError("Blender Anythingで実測カメラの解算に失敗しました")
    result=json.loads(solution.read_text(encoding="utf-8"))
    track=list(camera_rows(result,bundle,start,frames))
    evidence={"engine":"Blender Anything","medianPx":result["median_px"],"p90Px":result["p90_px"],
              "solvedCameras":len(result["cameras"]),"sourceAssetId":asset_id}
    (location/"camera-evidence.json").write_text(json.dumps(evidence),encoding="utf-8")
    return track
