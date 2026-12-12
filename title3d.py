"""Run only through Blender background mode, without loading user scenes."""
import bpy,sys,math,json
from pathlib import Path
d=Path(sys.argv[-1]);text=json.loads((d/'project.json').read_text())['title'][:36].strip()
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=4
hd=json.loads((d/'project.json').read_text()).get('quality')=='anime1080'
s.render.resolution_x=1920 if hd else 1280;s.render.resolution_y=360 if hd else 240;s.render.resolution_percentage=100
s.render.film_transparent=True;s.render.image_settings.color_mode='RGBA';s.view_settings.view_transform='Standard'
s.world=bpy.data.worlds.new('Sky');s.world.color=(.36,.4,.5)
bpy.ops.object.camera_add(location=(0,0,9));s.camera=bpy.context.object;s.camera.data.type='ORTHO';s.camera.data.ortho_scale=12
for x,y,energy in [(-4,3,580),(4,-1,200)]:
    bpy.ops.object.light_add(type='AREA',location=(x,y,5));lamp=bpy.context.object;lamp.data.energy=energy;lamp.data.size=4
font=next((Path(f) for f in ['/mnt/c/Windows/Fonts/YuGothB.ttc','/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf'] if Path(f).exists()),None)
if not font:raise RuntimeError('日本語フォントが必要です')
face=bpy.data.fonts.load(str(font))
bpy.ops.object.empty_add();pivot=bpy.context.object
for i,(col,depth,bevel,dx,dy) in enumerate([((.004,.009,.035,1),-.1,.046,.045,-.06),((1,.29,.008,1),0,.018,0,0)]):
    bpy.ops.object.text_add(location=(dx,dy,depth));obj=bpy.context.object;obj.parent=pivot
    data=obj.data;data.font=face;data.body=text;data.align_x='CENTER';data.align_y='CENTER'
    data.extrude=.07;data.bevel_depth=bevel;data.bevel_resolution=2
    mat=bpy.data.materials.new('Ink'+str(i));mat.use_nodes=True
    shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value=col
    shader.inputs['Roughness'].default_value=.33
    data.materials.append(mat)
    bpy.context.view_layer.update()
    if i==0:scale=min(1.47,11/max(.1,obj.dimensions.x),1.72/max(.1,obj.dimensions.y))
    obj.scale=(scale,scale,scale)
for frame,angle,k in [(1,-65,.45),(8,9,1.04),(13,-4,.97),(18,0,1)]:
    pivot.rotation_euler.y=math.radians(angle);pivot.scale=(k,k,k)
    pivot.keyframe_insert(data_path='rotation_euler',frame=frame);pivot.keyframe_insert(data_path='scale',frame=frame)
s.frame_start=1;s.frame_end=18;s.render.filepath=str(d/'title-')
bpy.ops.render.render(animation=True)
