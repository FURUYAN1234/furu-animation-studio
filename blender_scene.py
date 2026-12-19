"""Run with Blender in background mode on a Studio-created stage request."""
import json
import math
import os
import subprocess
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))


def world_point(value):
    # glTF import changes Y-up to Z-up. Apply the same basis to the camera.
    x, y, z = value
    return Vector((x, -z, y))


def light(kind, name, location, energy, color, size=None):
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = energy, color
    if size is not None:
        data.shape, data.size = "DISK", size
    lamp = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(lamp)
    lamp.location = location
    return lamp


def actor_clip(directory, spec, scene, frames):
    old = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(directory/"actor.glb"))
    objects = set(bpy.data.objects) - old
    if not any(obj.type=="ARMATURE" for obj in objects):
        raise ValueError("The actor asset does not contain an armature")
    root = bpy.data.objects.new("Actor placement", None)
    scene.collection.objects.link(root)
    for obj in objects:
        if obj.type in {"LIGHT","CAMERA"}:
            bpy.data.objects.remove(obj,do_unlink=True)
        elif obj.parent not in objects:
            obj.parent=root
    objects = {obj for obj in bpy.data.objects if obj not in old and obj!=root}
    matched = 0
    for obj in objects:
        animation = obj.animation_data
        if not animation:
            continue
        selected = None
        slot = None
        active = animation.action
        if active and active.name==spec["clipId"]:
            selected,slot=active,animation.action_slot
        for track in list(animation.nla_tracks):
            for strip in track.strips:
                if strip.action and spec["clipId"] in {track.name,strip.name,strip.action.name}:
                    selected,slot=strip.action,strip.action_slot
            animation.nla_tracks.remove(track)
        animation.action=None
        if not selected:
            continue
        lo,hi=selected.frame_range
        first=lo+spec["firstPose"]
        last=lo+spec["lastPose"]
        if last>hi+0.01:
            raise ValueError("Actor motion range exceeds the imported clip")
        track=animation.nla_tracks.new()
        strip=track.strips.new(selected.name,1,selected)
        if slot:
            strip.action_slot=slot
        strip.action_frame_start=first
        strip.action_frame_end=max(first+.001,last)
        strip.frame_start=1
        strip.frame_end=max(2,frames)
        strip.extrapolation="HOLD"
        matched+=obj.type=="ARMATURE"
    if not matched:
        raise ValueError("The chosen motion does not animate an armature")
    root.scale=(spec["scale"],)*3
    scene.frame_set(1)
    mesh_z=[(obj.matrix_world @ Vector(corner)).z for obj in objects if obj.type=="MESH" for corner in obj.bound_box]
    if not mesh_z:
        raise ValueError("The actor asset has no visible mesh")
    floor=-min(mesh_z)
    root.location=Vector((-1.0,0,floor))
    root.keyframe_insert("location",frame=1)
    root.location.x+=spec["rootTravelM"]
    root.keyframe_insert("location",frame=frames)
    return root, max(mesh_z)-min(mesh_z)


def orbit_actor(frame, frames, degrees, root, height):
    phase = (frame-1)/max(1,frames-1)
    angle = math.radians(degrees) * (.5-phase)
    # A single world-space camera tracks the actor and renders the set in one pass.
    radius = height * (1.32 + .22*math.cos(2*math.pi*phase))
    center = Vector((root.location.x,root.location.y,height*(.65+.04*math.sin(2*math.pi*phase))))
    offset = Vector((radius*math.sin(angle),-radius*math.cos(angle),height*(.08+.13*phase)))
    return center+offset,center


def camera_rotation(forward, up, roll):
    view=forward.normalized()
    sky=world_point(up) if up else Vector((0,0,1))
    right=view.cross(sky)
    if right.length<.001:
        right=view.cross(Vector((0,1,0)))
    right.normalize()
    sky=right.cross(view)
    orientation=Matrix((right,sky,-view)).transposed().to_quaternion()
    if roll:
        orientation @= Quaternion((0,0,1),math.radians(roll))
    return orientation


def custom_stage(scene, preserve_origin):
    for obj in list(scene.objects):
        if obj.type in {"LIGHT","CAMERA","SPEAKER"}:
            bpy.data.objects.remove(obj,do_unlink=True)
    renderable=[obj for obj in scene.objects if obj.type=="MESH" and obj.data.polygons]
    bounds=[obj.matrix_world @ Vector(corner) for obj in renderable for corner in obj.bound_box]
    if not bounds or any(not math.isfinite(n) or abs(n)>100000 for v in bounds for n in v):
        raise ValueError("The imported stage does not have valid renderable bounds")
    lo=[min(v[i] for v in bounds) for i in range(3)]
    hi=[max(v[i] for v in bounds) for i in range(3)]
    if not .03<max(b-a for a,b in zip(lo,hi))<=5000:
        raise ValueError("The imported stage size is outside the supported metre scale")
    if not preserve_origin:
        offset=Vector((-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-lo[2]))
        roots=[obj for obj in scene.objects if obj.parent is None]
        stage=bpy.data.objects.new("Studio stage placement",None)
        scene.collection.objects.link(stage)
        for obj in roots:
            obj.parent=stage
        stage.location=offset


def cuda_memory_available():
    try:
        probe=subprocess.run(["nvidia-smi","--query-gpu=memory.free,utilization.gpu","--format=csv,noheader,nounits"],
                             capture_output=True, text=True, check=True, timeout=4)
        devices=[]
        for line in probe.stdout.splitlines():
            values=[value.strip() for value in line.split(",")]
            if len(values)==2 and all(value.isdigit() for value in values):
                devices.append(tuple(map(int,values)))
    except (OSError,subprocess.SubprocessError):
        return True
    return not devices or any(memory>=3000 and utilization<85 for memory,utilization in devices)


def cycles_gpu(kind):
    addon=bpy.context.preferences.addons.get("cycles")
    if addon is None:
        return False
    preferences=addon.preferences
    try:
        preferences.compute_device_type=kind.upper()
        preferences.refresh_devices()
    except (RuntimeError,TypeError,ValueError):
        return False
    candidates=[candidate for candidate in preferences.devices if candidate.type==kind.upper()]
    if not candidates:
        return False
    selected=max(candidates,key=lambda candidate:"NVIDIA" in candidate.name.upper())
    for candidate in preferences.devices:
        candidate.use=candidate==selected
    return True


def render_settings(scene, modern, city, preview):
    preference=os.environ.get("FURU_3D_RENDER_DEVICE","auto").lower() if modern else "cpu"
    if preference not in {"auto","cpu","cuda","optix","eevee"}:
        raise ValueError("Unsupported Blender render device")
    if preference=="eevee":
        scene.render.engine="BLENDER_EEVEE"
        scene.eevee.taa_render_samples=24 if city and city["quality"]=="preview" else 64
        return "eevee"
    scene.render.engine="CYCLES"
    scene.cycles.device="CPU"
    scene.cycles.samples=8
    scene.cycles.use_denoising=True
    scene.render.threads_mode="FIXED"
    scene.render.threads=min(16,max(1,int(os.environ.get("FURU_3D_RENDER_THREADS","8")))) if modern else 8
    if modern:
        if preview:
            scene.cycles.samples=1
        elif city and city["quality"]=="preview":
            scene.cycles.samples=4
        else:
            scene.cycles.samples=16 if city and city["collapse"] else 6
        scene.cycles.adaptive_threshold=.085
        scene.cycles.diffuse_bounces=1
        scene.cycles.glossy_bounces=2
        scene.cycles.max_bounces=4
        scene.cycles.volume_step_rate=3
        scene.cycles.volume_max_steps=128
        scene.render.use_persistent_data=True
    automatic=preference=="auto"
    if automatic:
        preference="cuda" if cuda_memory_available() else "cpu"
    if preference in {"cuda","optix"}:
        if cycles_gpu(preference):
            scene.cycles.device="GPU"
            scene.cycles.denoising_use_gpu=True
        elif automatic:
            preference="cpu"
        else:
            raise ValueError("The selected Cycles GPU is unavailable")
    return f"cycles-{preference}"


def representative_stills(scene,directory):
    preview=directory/"look"
    preview.mkdir(exist_ok=True)
    for index in sorted({1,max(1,scene.frame_end//2),scene.frame_end}):
        scene.frame_set(index)
        scene.render.filepath=str(preview/f"frame_{index:04}.png")
        bpy.ops.render.render(write_still=True)


def render_layout(scene,directory):
    engine,scale,output=scene.render.engine,scene.render.resolution_percentage,scene.render.filepath
    motion,transparent=scene.render.use_motion_blur,scene.render.film_transparent
    scene.render.engine="BLENDER_WORKBENCH"
    scene.render.use_motion_blur=False
    scene.render.film_transparent=False
    scene.render.resolution_percentage=27
    scene.display.shading.color_type="MATERIAL"
    scene.display.shading.show_shadows=True
    scene.display.shading.show_cavity=True
    compositing=scene.render.use_compositing
    scene.render.use_compositing=False
    layout=directory/"layout"
    layout.mkdir(exist_ok=True)
    try:
        for index in sorted({1,max(1,scene.frame_end//2),scene.frame_end}):
            scene.frame_set(index)
            scene.render.filepath=str(layout/f"frame_{index:04}.png")
            bpy.ops.render.render(write_still=True)
    finally:
        scene.render.use_compositing=compositing
        scene.render.engine=engine
        scene.render.resolution_percentage=scale
        scene.render.filepath=output
        scene.render.use_motion_blur=motion
        scene.render.film_transparent=transparent


def main():
    request_path = Path(sys.argv[sys.argv.index("--")+1]).resolve(strict=True)
    job = json.loads(request_path.read_text(encoding="utf-8"))
    directory = request_path.parent
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps, scene.render.fps_base = job["fps"], 1
    scene.frame_start, scene.frame_end = 1, job["frames"]
    city=job["stage"]=="ruinedCity"
    custom=job["stage"]=="customGlb"
    if city:
        from blender_city import world
        palette=world(scene,job["city"],job["environment"],job["foreground"])
    else:
        bpy.ops.import_scene.gltf(filepath=str(directory/"stage.glb"))
        if custom:
            from blender_city import lighting
            custom_stage(scene,job["solved"])
            lighting(scene,job["environment"])
        else:
            scene.world = bpy.data.worlds.new("Platform ambience")
            scene.world.use_nodes = True
            bg = scene.world.node_tree.nodes["Background"]
            bg.inputs["Color"].default_value = (.25, .37, .55, 1)
            bg.inputs["Strength"].default_value = .42
            light("AREA", "Platform lamps", (0, 1, 5), 980, (.74, .87, 1), 7)
            sun = light("SUN", "Moonlit side", (3, 2, 5), 1.4, (.69, .82, 1))
            sun.rotation_euler = (math.radians(31), math.radians(-24), math.radians(20))
    actor = actor_clip(directory,job["actor"],scene,job["frames"]) if "actor" in job else None
    camera_data = bpy.data.cameras.new("Studio camera")
    camera_data.sensor_fit = "VERTICAL"
    camera = bpy.data.objects.new("Studio camera", camera_data)
    camera.rotation_mode = "QUATERNION"
    scene.collection.objects.link(camera)
    scene.camera = camera
    previous_rotation=None
    for row in job["camera"]:
        frame = row["frame"] + 1
        if actor and "actorOrbitDegrees" in job:
            scene.frame_set(frame)
            eye,aim = orbit_actor(frame,job["frames"],job["actorOrbitDegrees"],*actor)
        else:
            eye,aim = world_point(row["eye"]),world_point(row["target"])
        camera.location = eye
        rotation = camera_rotation(aim-camera.location,row.get("up"),row.get("rollDeg",0))
        if previous_rotation is not None and previous_rotation.dot(rotation)<0:
            rotation.negate()
        camera.rotation_quaternion = rotation
        previous_rotation=rotation
        camera_data.angle_y = math.radians(row["verticalFovDeg"])
        camera.keyframe_insert("location", frame=frame)
        camera.keyframe_insert("rotation_quaternion", frame=frame)
        camera_data.keyframe_insert("lens", frame=frame)
    preview=job.get("preview",False)
    device=render_settings(scene,city or custom,job.get("city"),preview)
    if preview:
        scene.frame_step=min(12,max(1,job["frames"]//3))
    scene.render.resolution_percentage = 100
    scene.render.resolution_x, scene.render.resolution_y = job["width"], job["height"]
    scene.render.fps, scene.render.fps_base = job["fps"], 1
    scene.frame_start, scene.frame_end = 1, job["frames"]
    scene.render.film_transparent = job["transparent"]
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.compression = 12
    scene.render.image_settings.color_mode = "RGBA" if job["transparent"] else "RGB"
    scene.view_settings.view_transform = "AgX" if city or custom else "Standard"
    if city or custom:
        scene.view_settings.look="AgX - Medium High Contrast"
        scene.view_settings.exposure=.42
    scene.render.use_file_extension=True
    if city or custom:
        scene.render.use_motion_blur=not preview
        scene.render.motion_blur_shutter=.27
        bpy.context.preferences.filepaths.save_version=0
        if city and job["foreground"]!="only" and job["city"]["collapse"]:
            from blender_physics import bake
            bake(scene,directory,job,palette)
        bpy.ops.wm.save_as_mainfile(filepath=str(directory/"stage.blend"))
        if not preview and job["foreground"]!="only" and os.environ.get("FURU_3D_LAYOUT_PREVIEW","1")=="1":
            render_layout(scene,directory)

    output = directory/"blender"
    output.mkdir(exist_ok=True)
    scene.render.filepath = str(output/"frame_")
    diagnostics=sys.argv[sys.argv.index("--")+2:]
    stills=diagnostics==["stills"]
    if len(diagnostics)==3 and diagnostics[0]=="frames":
        first,last=map(int,diagnostics[1:])
        if not 1<=first<=last<=job["frames"]:
            raise ValueError("Invalid scene frame range")
        scene.frame_start,scene.frame_end=first,last
    elif diagnostics and not stills:
        raise ValueError("Unknown scene rendering option")
    def draw():
        if stills:
            representative_stills(scene,directory)
        elif "FINISHED" not in bpy.ops.render.render(animation=True):
            raise RuntimeError("Blender cancelled the animation render")
    fallback=False
    try:
        draw()
    except RuntimeError as error:
        reason=str(error).lower()
        failure=any(word in reason for word in ("cuda","out of memory","denois"))
        auto=os.environ.get("FURU_3D_RENDER_DEVICE","auto").lower()=="auto"
        if device!="cycles-cuda" or not auto or not failure:
            raise
        print(f"Studio CUDA unavailable during rendering; retrying on CPU: {error}",flush=True)
        scene.cycles.device="CPU"
        scene.cycles.denoising_use_gpu=False
        device,fallback="cycles-cpu",True
        draw()
        bpy.ops.wm.save_as_mainfile(filepath=str(directory/"stage.blend"))
    report={"renderer":device,"blenderVersion":bpy.app.version_string,"fallback":fallback}
    (directory/"renderer.json").write_text(json.dumps(report),encoding="utf-8")


if __name__ == "__main__":
    main()
