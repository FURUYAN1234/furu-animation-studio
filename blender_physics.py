"""Bake the stage's optional fracture and rubble with the isolated Physika add-on."""
import json
import sys

import bpy
from blender_city import Batch


def rigid(obj, role, *, shape="BOX"):
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.rigidbody.object_add(type=role)
    obj.select_set(False)
    body=obj.rigid_body
    body.collision_shape=shape
    body.friction=.72
    body.restitution=.08
    return body


def solid(name, position, dimensions, collection, palette, material):
    # Keep the mesh centred on its own rigid transform.
    x,y,z=dimensions
    batch=Batch()
    batch.box(0,0,-z/2,x,y,z,material)
    result=batch.build(name,collection,palette)
    result.location=position
    return result


def bake(scene, directory, job, palette):
    if not job.get("physika"):
        raise ValueError("Physika is required for the requested wall collapse")
    sys.path.insert(0,job["physika"])
    sys.dont_write_bytecode=True
    import physika

    stage=scene.collection
    ground=solid("Physics floor", (0,42,-.55),(85,110,1.10),stage,palette,"Asphalt")
    ground.hide_render=True
    rigid(ground,"PASSIVE")
    wall=solid("Fractured concrete wall",(5.8,45.3,2.22),(.72,6.2,4.44),stage,palette,"Concrete")
    wall.rotation_euler.z=.035
    bpy.context.view_layer.update()
    hit=solid("Concealed impact body",(10.4,46.3,1.8),(1.15,1.6,1.7),stage,palette,"Dark metal")
    hit.hide_render=True
    driver=rigid(hit,"ACTIVE")
    driver.mass=9500
    driver.kinematic=True
    hit_start=max(2,round(scene.frame_end*.16))
    hit_end=max(hit_start+3,round(scene.frame_end*.35))
    for frame,x in ((1,10.4),(hit_start,9.1),(hit_end,4.55),(scene.frame_end,4.52)):
        hit.location.x=x
        hit.keyframe_insert("location",frame=frame)
    scene.frame_set(1)
    bodies=scene.rigidbody_world
    bodies.point_cache.frame_start,bodies.point_cache.frame_end=1,scene.frame_end
    bodies.substeps_per_frame=6
    bodies.solver_iterations=18
    # Immediate Voronoi fracture is held by Physika's bonded constraints. The
    # concealed driver transfers the impulse; the chip trajectories are baked.
    physika.fracture(wall,material="concrete",count=56,seed=1+job["city"]["seed"]%65535)
    physika.debris(wall,material="concrete")
    physika.smoke(wall,material="concrete_dust",amount=.45,voxel=.25)
    bpy.ops.wm.save_as_mainfile(filepath=str(directory/"stage.blend"))
    report=physika.bake()
    if not report or report.get("ok") is not True:
        raise ValueError("Physika did not complete the fracture bake")
    surfaces=[obj for obj in bodies.collection.objects if obj not in (hit,ground)
              and obj.type=="MESH" and obj.rigid_body and obj.rigid_body.type=="ACTIVE"]
    if len(surfaces)<12:
        raise ValueError("Physika bake did not produce the expected wall pieces")
    scene.frame_set(1)
    initial={obj.name:obj.matrix_world.translation.copy() for obj in surfaces}
    scene.frame_set(scene.frame_end)
    moved=sorted((obj.matrix_world.translation-initial[obj.name]).length for obj in surfaces)
    if moved[-1]<1 or moved[len(moved)//2]<.15:
        raise ValueError("Physika bake completed but the concrete wall did not fall")
    evidence={"engine":"Physika", "fracturePieces":len(surfaces),
              "medianTravelM":round(moved[len(moved)//2],3),"maxTravelM":round(moved[-1],3),
              "firstFrame":1,"lastFrame":scene.frame_end,"thirdPartyReport":report}
    (directory/"physics.json").write_text(json.dumps(evidence,default=str),encoding="utf-8")
    scene.frame_set(1)
    return evidence
