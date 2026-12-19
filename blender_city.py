"""Create an original, modular post-collapse city for Studio's Blender renderer.

The stage uses procedural façade bays, rooftop silhouettes, layered skylines and
look development passes, following the construction approach of Cinematic City.
"""
import math
import random

import bpy
from mathutils import Vector

PALETTE = {
    "Asphalt": ((.046,.049,.052), .71, .21),
    "Pavement": ((.245,.218,.20), .76, .19),
    "Basalt": ((.065,.078,.095), .84, .19),
    "Concrete": ((.31,.267,.211), .81, .24),
    "Limestone": ((.48,.372,.269), .77, .27),
    "Maroon brick": ((.255,.105,.063), .88, .27),
    "Grey brick": ((.20,.205,.20), .82, .22),
    "Granite": ((.196,.156,.127), .72, .21),
    "Plaster": ((.34,.316,.268), .78, .24),
    "Dark interiors": ((.025,.031,.034), .69, .17),
    "Slate glass": ((.084,.148,.186), .29, .12),
    "Smoke glass": ((.14,.114,.092), .36, .18),
    "Dark metal": ((.041,.052,.06), .43, .25),
    "Rust": ((.218,.076,.036), .64, .28),
    "Lane paint": ((.52,.39,.19), .73, .25),
    "White paint": ((.64,.58,.48), .79, .24),
    "Leaves": ((.105,.158,.057), .85, .33),
    "Ash": ((.088,.073,.063), .89, .26),
    "Amber glass": ((.88,.3,.065), .30, .20),
    "Signal cyan": ((.012,.68,.78), .38, .12),
    "Signal vermilion": ((.95,.039,.018), .32, .13),
    "Signal gold": ((1,.50,.095), .32, .12),
}
WALLS = ("Concrete", "Limestone", "Maroon brick", "Grey brick", "Granite", "Plaster")
FACES = ((0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7))


def material(name, tone, roughness, variance, *, rain=False):
    value = bpy.data.materials.new(name)
    value.diffuse_color = (*tone, 1)
    value.use_nodes = True
    tree = value.node_tree
    nodes, links = tree.nodes, tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    if name == "Asphalt" and rain:
        bsdf.inputs["Roughness"].default_value = .28
        bsdf.inputs["Coat Weight"].default_value = .31
    if name == "Amber glass":
        bsdf.inputs["Emission Color"].default_value = (1,.23,.045,1)
        bsdf.inputs["Emission Strength"].default_value = 1.3
    if name.startswith("Signal"):
        bsdf.inputs["Emission Color"].default_value=(*tone,1)
        bsdf.inputs["Emission Strength"].default_value=3.6
    uv = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.8 if name == "Asphalt" else 1.65
    noise.inputs["Detail"].default_value = 3
    links.new(uv.outputs["Object"], noise.inputs["Vector"])
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = .22
    ramp.color_ramp.elements[1].position = .78
    ramp.color_ramp.elements[0].color = (*(n*(1-variance) for n in tone),1)
    ramp.color_ramp.elements[1].color = (*(n*(1+variance) for n in tone),1)
    links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    if variance >= .19:
        detail = nodes.new("ShaderNodeTexNoise")
        detail.inputs["Scale"].default_value = 65 if name == "Asphalt" else 19
        detail.inputs["Detail"].default_value = 2
        links.new(uv.outputs["Object"], detail.inputs["Vector"])
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = .28
        bump.inputs["Distance"].default_value = .065 if name == "Asphalt" else .04
        links.new(detail.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return value


def collection(name, parent):
    result = bpy.data.collections.new(name)
    parent.children.link(result)
    return result


class Batch:
    """Batch one district of static solids into a mesh with shared materials."""
    def __init__(self):
        self.vertices=[]
        self.faces=[]
        self.colors=[]

    def mesh(self, vertices, faces, color):
        first = len(self.vertices)
        self.vertices.extend(vertices)
        self.faces.extend(tuple(first+i for i in face) for face in faces)
        self.colors.extend([color]*len(faces))

    def box(self, x, y, z, w, d, h, color, *, angle=0):
        a, b = w/2, d/2
        corners = [(-a,-b),(a,-b),(a,b),(-a,b)]
        c, s = math.cos(angle), math.sin(angle)
        points = [(x+u*c-v*s, y+u*s+v*c, zz) for zz in (z,z+h) for u,v in corners]
        self.mesh(points,FACES,color)

    def rock(self, x, y, z, size, height, color, rng):
        ring = [(math.cos(a)*rng.uniform(.7,1.2)*size, math.sin(a)*rng.uniform(.7,1.2)*size)
                for i in range(5) for a in (i*2*math.pi/5+rng.uniform(-.2,.2),)]
        points = [(x+u,y+v,z) for u,v in ring]
        points += [(x+u*.63+.13*size,y+v*.78,z+height*rng.uniform(.75,1.2)) for u,v in ring]
        faces = [tuple(reversed(range(5))),tuple(range(5,10))]
        faces.extend((i,(i+1)%5,(i+1)%5+5,i+5) for i in range(5))
        self.mesh(points,faces,color)

    def ribbon(self, points, width, color):
        for (x,y,z),(u,v,w) in zip(points,points[1:]):
            length = math.hypot(u-x,v-y)
            ox,oy = -(v-y)/length*width/2,(u-x)/length*width/2
            self.mesh([(x-ox,y-oy,z),(u-ox,v-oy,w),(u+ox,v+oy,w),(x+ox,y+oy,z)],[(0,1,2,3)],color)

    def build(self, name, parent, palette):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices,[],self.faces)
        data.update()
        shared = list(dict.fromkeys(self.colors))
        indices = {key:i for i,key in enumerate(shared)}
        for color in shared:
            data.materials.append(palette[color])
        data.polygons.foreach_set("material_index",[indices[color] for color in self.colors])
        obj = bpy.data.objects.new(name,data)
        parent.objects.link(obj)
        return obj


def tower(mesh, rng, x, y, w, d, levels, color, *, damage=False, coarse=False, night=False):
    storey = rng.uniform(2.8,3.65)
    height = levels*storey
    broken = damage and levels >= 5
    mesh.box(x,y,0,w,d,height-(.6 if broken else 0),color)
    if not coarse:
        trim = "Limestone" if color in {"Concrete","Maroon brick","Granite"} else "Concrete"
        # Exposed concrete at setback lines and repetitive inset façade bays.
        for j in range(1,levels+1):
            z = (j-1)*storey
            if j%2==0 or j in (2,levels):
                mesh.box(x,y,z,w+.12,d+.12,.080 if j%2 else .15,trim)
            for side in range(4):
                count = max(2,round((w if side<2 else d)/rng.choice((2.0,2.2))))
                for i in range(count):
                    if broken and j==levels and rng.random()<.45:
                        continue
                    span = w if side<2 else d
                    p = span*((i+.5)/count-.5)
                    a,b = (x+p, y+(-1 if side==0 else 1)*(d/2+.058)) if side<2 else (x+(-1 if side==2 else 1)*(w/2+.058),y+p)
                    division = span/count
                    glazing = rng.choices(("Dark interiors","Slate glass","Smoke glass","Amber glass"),
                                          (.42,.34,.24,.003 if not night else .24))[0]
                    if j==1 and side>=2:
                        division *= 1.32
                    sill = z+storey*.24
                    pane_height = storey*(.58 if j>1 else .71)
                    rim_width = division*.68
                    if side<2:
                        mesh.box(a,b,sill,rim_width,.115,pane_height,glazing)
                        mesh.box(a,b,sill-.07,rim_width+.19,.25,.09,trim)
                        if j>1:
                            mesh.box(a,b+(-1 if side==0 else 1)*.04,sill,.07,.09,pane_height,"Dark metal")
                    else:
                        mesh.box(a,b,sill,.115,rim_width,pane_height,glazing)
                        mesh.box(a,b,sill-.07,.25,rim_width+.19,.09,trim)
                        if j>1:
                            mesh.box(a+(-1 if side==2 else 1)*.04,b,sill,.09,.07,pane_height,"Dark metal")
    else:
        for j in range(1,levels,3):
            mesh.box(x,y,j*storey,w+.02,d+.02,.21,"Basalt")
    if broken:
        for i in range(12):
            on_y = i < 6
            a = x + (rng.uniform(-.43,.43)*w if on_y else w*rng.choice((-.47,.47)))
            b = y + (d*rng.choice((-.48,.48)) if on_y else rng.uniform(-.43,.43)*d)
            mesh.rock(a,b,height-.7,rng.uniform(.25,.9),rng.uniform(.5,2.3),color,rng)
        for side in (-1,1):
            mesh.box(x,y+side*d*.47,height-.65,w*.57,.33,.28,"Ash")
        mesh.box(x,y,height-.52,w*.76,d*.72,.11,"Ash")
    else:
        for side in (-1,1):
            mesh.box(x,y+side*(d/2-.12),height,w,.25,.52,color)
            mesh.box(x+side*(w/2-.12),y,height,.25,d,.52,color)
    for _ in range(rng.randint(2,5) if not coarse else 2):
        a,b = x+rng.uniform(-.36,.36)*w,y+rng.uniform(-.36,.36)*d
        aw,ad,ah = rng.uniform(1.2,3.3),rng.uniform(1.3,3.5),rng.uniform(.4,2.1)
        mesh.box(a,b,height-.05,aw,ad,ah,"Basalt")
        mesh.box(a,b,height+ah-.05,aw+.13,ad+.11,.13,"Dark metal")
    if levels>=12 and rng.random()<.45:
        mesh.box(x-.2,y,height,.11,.11,5.7,"Dark metal")
        mesh.box(x-.2,y,height+5.6,.28,.28,.16,"Rust")


def block_geometry(seed, root, palette, *, night):
    rng = random.Random(seed)
    district = collection("Street and blocks",root)
    far = collection("Skyline",root)
    for side in (-1,1):
        for row in range(-3,9):
            batch = Batch()
            y = 16+row*20
            w,d = rng.uniform(9.5,15),rng.uniform(12.5,17)
            levels = rng.randint(4,12)
            if row==1 and side==1:
                levels=4
                y-=3.0
            tower(batch,rng,side*(10+w/2),y,w,d,levels,rng.choice(WALLS),damage=row%3!=0,night=night)
            for depth in (1,2):
                a = side*(23+depth*17+rng.uniform(-2,2))
                b = y+rng.uniform(-1,1)
                tower(batch,rng,a,b,rng.uniform(10,15),rng.uniform(12,17),rng.randint(5,15),
                      rng.choice(WALLS),damage=depth==1 and row%2==1,coarse=depth==2,night=night)
            batch.build(f"Block {side:+} / {row:+}",district,palette)
    batch=Batch()
    for row in range(3):
        for col in range(-13,14):
            w,d = rng.uniform(10,20),rng.uniform(14,20)
            x,y = col*19+rng.uniform(-5,5),190+row*38+rng.uniform(-6,6)
            levels=rng.randint(7,22) if abs(col)>1 else rng.randint(7,14)
            tower(batch,rng,x,y,w,d,levels,rng.choice(WALLS),coarse=True)
    for side in (-1,1):
        for col in range(6):
            for row in range(-5,12):
                x,y = side*(69+col*22+rng.uniform(-4,4)),row*26+rng.uniform(-6,6)
                tower(batch,rng,x,y,rng.uniform(10,18),rng.uniform(12,18),rng.randint(6,20),rng.choice(WALLS),coarse=True)
    batch.build("Distant city silhouettes",far,palette)


def street_geometry(seed, root, palette, *, foreground, collapse):
    rng=random.Random(seed ^ 0x792ac)
    road, rubble, props = Batch(), Batch(), Batch()
    road.box(0,71,-.30,480,410,.30,"Asphalt")
    for side in (-1,1):
        road.box(side*8.2,67,.005,2.72,270,.19,"Pavement")
        road.box(side*6.78,67,0,.2,270,.20,"Concrete")
        road.box(side*5.78,65,.002,.10,265,.008,"White paint")
        road.box(side*.19,65,.003,.075,267,.008,"Lane paint")
        for y in range(-66,187,2):
            road.box(side*8.2,y,.196,2.7,.026,.006,"Ash")
            if y%8:
                continue
            road.box(side*3.15,y,.005,.075,1.9,.008,"White paint")
        for y in range(-39,164,19):
            props.box(side*7.38,y,.2,.105,.105,5.6,"Dark metal")
            props.box(side*6.65,y,5.65,1.5,.095,.10,"Dark metal")
            props.box(side*5.95,y,5.56,.30,.16,.10,"Amber glass")
            if y%2:
                props.box(side*8.7,y+.8,.2,.6,.45,1.68,"Rust")
    for side in (-1,1):
        for y in (7,22,48,71,91,114,134,155):
            panel_y=y+rng.uniform(-2,2)
            z=rng.uniform(2.55,4.1)
            w=rng.uniform(1.5,3.3)
            panel_x=side*9.69
            color=rng.choice(("Signal cyan","Signal vermilion","Signal gold"))
            props.box(panel_x,panel_y,z,.17,w,.54,"Basalt")
            props.box(panel_x-side*.095,panel_y,z+.36,.04,w*.92,.04,color)
            for index in range(4):
                props.box(panel_x-side*.099,panel_y+(index-1.5)*w*.20,z+.16,.045,w*.13,.041,color)
            props.box(panel_x-side*.104,panel_y,z+.025,.042,w*.82,.025,"Signal gold")
    for y in (-7,14,66,112):
        for x in range(-6,7):
            road.box(x*.69,y,.006,.39,2.05,.007,"White paint")
    for _ in range(185):
        y,x=rng.uniform(-42,150),rng.uniform(-6.5,6.5)
        points=[(x,y,.002)]
        for _ in range(rng.randint(2,6)):
            x+=rng.uniform(-1,1)
            y+=rng.uniform(.09,.46)
            points.append((x,y,.002))
        road.ribbon(points,rng.uniform(.022,.075),"Basalt")
    for side in (-1,1):
        for _ in range(275):
            y,x=rng.uniform(-44,162),side*rng.uniform(5.85,10.2)
            size=rng.uniform(.045,.35)
            rubble.rock(x,y,.19 if 6.85<abs(x)<9.55 else .01,size,size*rng.uniform(.43,.82),
                        rng.choice(("Ash","Rust","Concrete","Granite","Pavement")),rng)
    for _ in range(105):
        x,y=rng.uniform(-4.6,-1.25),rng.gauss(63,1.9)
        size=rng.uniform(.075,.54)
        rubble.rock(x,y,0,size,size*rng.uniform(.48,.95),rng.choice(("Concrete","Granite","Ash")),rng)
    rubble.box(-2.4,62,.1,2.4,1.65,.44,"Concrete",angle=.38)
    for _ in range(25):
        x,y=rng.uniform(4.45,6.45),rng.gauss(46,2.4)
        size=rng.uniform(.045,.38)
        rubble.rock(x,y,0,size,size*.5,rng.choice(WALLS),rng)
    for x,y,angle in ((-5.55,15,.24),(5.8,57,-.18),(-5.6,82,.1),(6,105,.2)):
        props.box(x,y,.27,1.78,4,.52,"Rust",angle=angle)
        props.box(x,y+.19,.78,1.56,2.16,.48,"Slate glass",angle=angle)
        props.box(x,y+.22,1.26,1.58,2.14,.085,"Rust",angle=angle)
        for ax in (-.86,.86):
            for ay in (-1.29,1.36):
                props.rock(x+ax,y+ay,.08,.31,.44,"Basalt",rng)
    for i in range(9):
        x,y=-5.9+i*.56,67.9+i*.19
        rubble.box(x,y,.04,.08,1.35,.22,"Rust",angle=.45)
    if foreground!="only":
        road.build("Fractured avenue and road markings",root,palette)
        rubble.build("Concrete and ash on the street",root,palette)
        props.build("Abandoned cars and street fixtures",root,palette)
        if not collapse:
            slab = Batch()
            slab.box(5.8,45.3,.02,.72,6.3,4.5,"Concrete")
            slab.box(5.8,45.3,4.51,.94,6.4,.24,"Limestone")
            slab.build("Broken perimeter wall",root,palette)
    if foreground!="separate":
        pillar=Batch()
        pillar.box(-5.57,47,.06,.62,.72,4.3,"Granite")
        pillar.box(-5.57,47,4.35,.83,.85,.21,"Limestone")
        pillar.build("Street-side foreground column",root,palette)


def traffic(seed, root, scene, palette):
    """Small, moving hazard lights on the distant evacuation lanes."""
    rng=random.Random(seed ^ 0x831612)
    vehicles=collection("Distant traffic",root)
    for lane,direction in ((-2.9,1),(-.9,1),(1.8,-1),(3.8,-1)):
        for j in range(5):
            mesh=Batch()
            mesh.box(0,0,.19,1.44,3.28,.47,"Dark metal")
            mesh.box(0,-.14,.64,1.29,1.58,.33,"Slate glass")
            for x in (-.50,.5):
                mesh.box(x,direction*1.63,.47,.23,.15,.13,"Signal gold")
                mesh.box(x,direction*-1.63,.43,.22,.10,.10,"Signal vermilion")
                mesh.box(x,direction*-2.22,.44,.055,1.16,.043,"Signal vermilion")
            result=mesh.build(f"Distant vehicle {lane:+} {j+1}",vehicles,palette)
            initial=64+j*18+rng.uniform(-4,4)
            travel=(scene.frame_end-1)/scene.render.fps*rng.uniform(4.4,6.5)*direction
            if direction<0:
                initial+=27
            result.location=(lane,initial,0)
            result.keyframe_insert("location",frame=1)
            result.location.y=initial+travel
            result.keyframe_insert("location",frame=scene.frame_end)
            for layer in result.animation_data.action.layers:
                for strip in layer.strips:
                    for curve in strip.channelbag(result.animation_data.action_slot).fcurves:
                        for key in curve.keyframe_points:
                            key.interpolation="LINEAR"


def lighting(scene, environment, *, atmospheric=True):
    day = environment["lighting"]
    rain = environment["weather"]=="rain"
    styles = {
        "sunset": ((-.412,.842,.25), (1,.53,.235), 5.4,
                   (.102,.175,.43),(.93,.305,.116),(.055,.08,.13),1.82),
        "day": ((-.46,.48,.74), (1,.82,.62), 3.2,
                (.20,.39,.68),(.58,.68,.73),(.12,.17,.21),.73),
        "night": ((.16,.61,.78), (.36,.55,1), .50,
                  (.019,.034,.085),(.10,.126,.19),(.01,.013,.034),.40),
    }
    direction, tint, energy, high, low, below, ambient = styles[day]
    if rain:
        energy*=.57
        low=tuple(x*.58 for x in low)
        high=tuple(x*.70 for x in high)
    ray=Vector(direction).normalized()
    lamp = bpy.data.lights.new("Sun and directional shadows","SUN")
    lamp.energy, lamp.color, lamp.angle = energy,tint,math.radians(1.8 if not rain else 6)
    sunlight = bpy.data.objects.new(lamp.name,lamp)
    sunlight.rotation_euler = (-ray).to_track_quat("-Z","Y").to_euler()
    scene.collection.objects.link(sunlight)

    world=bpy.data.worlds.new("Procedural skyline and sky")
    world.use_nodes=True
    scene.world=world
    tree=world.node_tree
    nodes,links=tree.nodes,tree.links
    original=nodes.get("Background")
    original.inputs["Color"].default_value=(*high,1)
    original.inputs["Strength"].default_value=ambient
    coords=nodes.new("ShaderNodeTexCoord")
    axis=nodes.new("ShaderNodeSeparateXYZ")
    direction_node=nodes.new("ShaderNodeVectorMath")
    direction_node.operation="SCALE"
    direction_node.inputs["Scale"].default_value=-1
    links.new(coords.outputs["Normal"],direction_node.inputs[0])
    ray_direction=direction_node.outputs[0]
    links.new(ray_direction,axis.inputs[0])
    ramp=nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position=0
    ramp.color_ramp.elements[0].color=(*low,1)
    ramp.color_ramp.elements[1].position=.25
    ramp.color_ramp.elements[1].color=(*high,1)
    links.new(axis.outputs["Z"],ramp.inputs["Fac"])
    # Thin high clouds, lit by the sunset along the horizon.
    cloud=nodes.new("ShaderNodeTexNoise")
    stretch=nodes.new("ShaderNodeVectorMath")
    stretch.operation="MULTIPLY"
    stretch.inputs[1].default_value=(2.9,3.4,15.5)
    cloud.inputs["Scale"].default_value=3.2
    cloud.inputs["Detail"].default_value=3.3
    cloud.inputs["Roughness"].default_value=.62
    links.new(ray_direction,stretch.inputs[0])
    links.new(stretch.outputs[0],cloud.inputs["Vector"])
    clouds=nodes.new("ShaderNodeValToRGB")
    clouds.color_ramp.elements[0].position=.52
    clouds.color_ramp.elements[0].color=(0,0,0,1)
    clouds.color_ramp.elements[1].position=.74
    clouds.color_ramp.elements[1].color=(.49,.16,.092,1) if day=="sunset" else (*below,1)
    links.new(cloud.outputs["Fac"],clouds.inputs[0])
    sky=nodes.new("ShaderNodeMixRGB")
    sky.blend_type="ADD"
    sky.inputs[0].default_value=.77
    links.new(ramp.outputs["Color"],sky.inputs[1])
    links.new(clouds.outputs["Color"],sky.inputs[2])
    if day!="night" and not rain:
        dot=nodes.new("ShaderNodeVectorMath")
        dot.operation="DOT_PRODUCT"
        dot.inputs[1].default_value=Vector((.065,.993,.113)).normalized() if day=="sunset" else ray
        links.new(ray_direction,dot.inputs[0])
        disc=nodes.new("ShaderNodeMath")
        disc.operation="GREATER_THAN"
        disc.inputs[1].default_value=.99975
        links.new(dot.outputs["Value"],disc.inputs[0])
        nonnegative=nodes.new("ShaderNodeMath")
        nonnegative.operation="MAXIMUM"
        nonnegative.inputs[1].default_value=0
        links.new(dot.outputs["Value"],nonnegative.inputs[0])
        glow=nodes.new("ShaderNodeMath")
        glow.operation="POWER"
        glow.inputs[1].default_value=170
        links.new(nonnegative.outputs[0],glow.inputs[0])
        sky_glow=nodes.new("ShaderNodeMixRGB")
        sky_glow.blend_type="ADD"
        links.new(glow.outputs[0],sky_glow.inputs[0])
        links.new(sky.outputs[0],sky_glow.inputs[1])
        sky_glow.inputs[2].default_value=(1.75,.59,.16,1)
        sun=nodes.new("ShaderNodeMixRGB")
        sun.blend_type="ADD"
        links.new(disc.outputs[0],sun.inputs[0])
        links.new(sky_glow.outputs[0],sun.inputs[1])
        sun.inputs[2].default_value=(11,5,1.8,1)
        sky=sun
    direct=nodes.new("ShaderNodeBackground")
    links.new(sky.outputs[0],direct.inputs["Color"])
    visibility=nodes.new("ShaderNodeLightPath")
    mix=nodes.new("ShaderNodeMixShader")
    links.new(visibility.outputs["Is Camera Ray"],mix.inputs[0])
    links.new(original.outputs[0],mix.inputs[1])
    links.new(direct.outputs[0],mix.inputs[2])
    links.new(mix.outputs[0],nodes.get("World Output").inputs["Surface"])

    if not atmospheric:
        return
    # Feather atmospheric perspective from the linear Mist pass. A global
    # volume forces every camera ray to march across the entire city.
    world.mist_settings.start=4
    world.mist_settings.depth={"clear":272,"haze":171,"rain":109}[environment["weather"]]
    world.mist_settings.falloff="LINEAR"
    scene.view_layers[0].use_pass_mist=True
    tree=bpy.data.node_groups.new("Atmospheric perspective","CompositorNodeTree")
    scene.compositing_node_group=tree
    tree.interface.new_socket(name="Image",in_out="OUTPUT",socket_type="NodeSocketColor")
    nodes,links=tree.nodes,tree.links
    layers=nodes.new("CompositorNodeRLayers")
    output=nodes.new("NodeGroupOutput")
    strength=nodes.new("ShaderNodeMath")
    strength.operation="MULTIPLY"
    strength.inputs[1].default_value={"clear":.21,"haze":.39,"rain":.62}[environment["weather"]]
    links.new(layers.outputs["Mist"],strength.inputs[0])
    composite=nodes.new("ShaderNodeMixRGB")
    links.new(strength.outputs[0],composite.inputs["Factor"])
    links.new(layers.outputs["Image"],composite.inputs["Color1"])
    haze={"sunset":(.31,.14,.09),"day":(.34,.46,.56),"night":(.034,.055,.104)}[day]
    composite.inputs["Color2"].default_value=(*haze,1)
    links.new(composite.outputs[0],output.inputs["Image"])


def architectural_light(scene, environment, *, collapse):
    """Motivated warm side light and lower-intensity blue sky bounce in the canyon."""
    day=environment["lighting"]
    factor={"sunset":1,"day":.66,"night":.43}[day]
    lamps=collection("Avenue architectural lighting",scene.collection)

    def area(name, position, target, energy, color, width, depth):
        data=bpy.data.lights.new(name,"AREA")
        data.shape="RECTANGLE"
        data.size,data.size_y=width,depth
        data.energy,data.color=energy*factor,color
        body=bpy.data.objects.new(name,data)
        body.location=position
        body.rotation_euler=(Vector(target)-body.location).to_track_quat("-Z","Y").to_euler()
        lamps.objects.link(body)

    for y in range(-22,180,24):
        area(f"Warm light across the avenue {y:+}",(-6.6,y,7.6),(4.8,y+3,1.2),
             1080,(1,.65,.43),8,12)
        area(f"Cool reflected sky {y:+}",(5.2,y+7,8.4),(-3.4,y+7,1.0),
             720,(.57,.73,1),10,13)
    if collapse:
        area("Warm light on the collapsing wall",(-.45,39.3,6.4),(5.45,45.8,2),
             1120,(1,.61,.36),6.8,4.8)
        area("Soft rubble and dust fill",(2.2,50.2,5.3),(4.3,44.8,.5),
             470,(.73,.79,1),7,5)


def world(scene, city, environment, foreground):
    root=collection("Ruined City",scene.collection)
    rain=environment["weather"]=="rain"
    palette={name:material(name,*values,rain=rain) for name,values in PALETTE.items()}
    if foreground!="only":
        block_geometry(city["seed"],root,palette,night=environment["lighting"]=="night")
        traffic(city["seed"],root,scene,palette)
    street_geometry(city["seed"],root,palette,foreground=foreground,collapse=city["collapse"])
    lighting(scene,environment,atmospheric=foreground!="only")
    architectural_light(scene,environment,collapse=city["collapse"])
    return palette
