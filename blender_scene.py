"""Run with Blender in background mode on a Studio-created stage request."""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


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


def main():
    request_path = Path(sys.argv[sys.argv.index("--")+1]).resolve(strict=True)
    job = json.loads(request_path.read_text(encoding="utf-8"))
    directory = request_path.parent
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(directory/"stage.glb"))
    scene = bpy.context.scene
    scene.render.fps, scene.render.fps_base = job["fps"], 1
    actor = actor_clip(directory,job["actor"],scene,job["frames"]) if "actor" in job else None
    scene.world = bpy.data.worlds.new("Platform ambience")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (.25, .37, .55, 1)
    bg.inputs["Strength"].default_value = .42
    light("AREA", "Platform lamps", (0, 1, 5), 980, (.74, .87, 1), 7)
    sun = light("SUN", "Moonlit side", (3, 2, 5), 1.4, (.69, .82, 1))
    sun.rotation_euler = (math.radians(31), math.radians(-24), math.radians(20))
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
        rotation = (aim-camera.location).to_track_quat("-Z", "Y")
        if previous_rotation is not None and previous_rotation.dot(rotation)<0:
            rotation.negate()
        camera.rotation_quaternion = rotation
        previous_rotation=rotation
        camera_data.angle_y = math.radians(row["verticalFovDeg"])
        camera.keyframe_insert("location", frame=frame)
        camera.keyframe_insert("rotation_quaternion", frame=frame)
        camera_data.keyframe_insert("lens", frame=frame)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 8
    scene.render.resolution_percentage = 100
    scene.render.resolution_x, scene.render.resolution_y = job["width"], job["height"]
    scene.render.fps, scene.render.fps_base = job["fps"], 1
    scene.frame_start, scene.frame_end = 1, job["frames"]
    scene.render.film_transparent = job["transparent"]
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if job["transparent"] else "RGB"
    scene.view_settings.view_transform = "Standard"
    output = directory/"blender"
    output.mkdir(exist_ok=True)
    scene.render.filepath = str(output/"frame_")
    bpy.ops.render.render(animation=True)


if __name__ == "__main__":
    main()
