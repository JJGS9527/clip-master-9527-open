"""摄影棚：白底、白地面、柔和投影、正面机位（参考图的那种棚拍效果）。"""

import math

import bpy
from mathutils import Vector

STUDIO = 'PB 摄影棚'


def _studio_collection(scene):
    coll = bpy.data.collections.get(STUDIO)
    if coll is None:
        coll = bpy.data.collections.new(STUDIO)
    if coll.name not in scene.collection.children:
        try:
            scene.collection.children.link(coll)
        except RuntimeError:
            pass
    return coll


def _new_nodes(idblock):
    try:
        idblock.use_nodes = True
    except Exception:
        pass
    return idblock.node_tree


def look_at(obj, target, roll_up='Y'):
    d = Vector(target) - Vector(obj.location)
    obj.rotation_euler = d.to_track_quat('-Z', roll_up).to_euler()


def setup_world(scene, bg=1.0, ambient=0.42):
    w = bpy.data.worlds.get(STUDIO) or bpy.data.worlds.new(STUDIO)
    nt = _new_nodes(w)
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld'); out.location = (500, 0)
    lp = nt.nodes.new('ShaderNodeLightPath'); lp.location = (-300, 200)
    cam = nt.nodes.new('ShaderNodeBackground'); cam.location = (0, 120)
    cam.inputs['Color'].default_value = (bg, bg, bg, 1)
    cam.inputs['Strength'].default_value = 1.0
    amb = nt.nodes.new('ShaderNodeBackground'); amb.location = (0, -60)
    amb.inputs['Color'].default_value = (1, 1, 1, 1)
    amb.inputs['Strength'].default_value = ambient
    mix = nt.nodes.new('ShaderNodeMixShader'); mix.location = (260, 0)
    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs[0])
    nt.links.new(amb.outputs[0], mix.inputs[1])
    nt.links.new(cam.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    scene.world = w
    return w


def floor_material(shadow=0.62, gain=1.15):
    """白地面：受光处是纯白、和白背景接成一片，只留下柔和的投影（EEVEE 的 Shader to RGB）。
    Cycles 不支持 Shader to RGB，会退回普通白色漫反射。"""
    mat = bpy.data.materials.get('PB 白地面') or bpy.data.materials.new('PB 白地面')
    nt = _new_nodes(mat)
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); out.location = (900, 0)
    out.target = 'EEVEE'
    b = nt.nodes.new('ShaderNodeBsdfDiffuse'); b.location = (0, 0)
    b.inputs['Color'].default_value = (1, 1, 1, 1)
    s2r = nt.nodes.new('ShaderNodeShaderToRGB'); s2r.location = (180, 0)
    nt.links.new(b.outputs[0], s2r.inputs[0])
    bw = nt.nodes.new('ShaderNodeRGBToBW'); bw.location = (360, 0)
    nt.links.new(s2r.outputs['Color'], bw.inputs[0])
    lit = nt.nodes.new('ShaderNodeMath'); lit.location = (520, 0)
    lit.operation = 'MULTIPLY'; lit.use_clamp = True
    nt.links.new(bw.outputs[0], lit.inputs[0]); lit.inputs[1].default_value = gain
    # v = 1 - shadow * (1 - lit)
    inv = nt.nodes.new('ShaderNodeMath'); inv.location = (680, 0)
    inv.operation = 'MULTIPLY_ADD'
    nt.links.new(lit.outputs[0], inv.inputs[0])
    inv.inputs[1].default_value = shadow
    inv.inputs[2].default_value = 1.0 - shadow
    em = nt.nodes.new('ShaderNodeEmission'); em.location = (760, -160)
    nt.links.new(inv.outputs[0], em.inputs['Strength'])
    em.inputs['Color'].default_value = (1, 1, 1, 1)
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    out2 = nt.nodes.new('ShaderNodeOutputMaterial'); out2.location = (900, -300)
    out2.target = 'CYCLES'
    d2 = nt.nodes.new('ShaderNodeBsdfDiffuse'); d2.location = (600, -300)
    d2.inputs['Color'].default_value = (0.95, 0.95, 0.95, 1)
    nt.links.new(d2.outputs[0], out2.inputs['Surface'])
    return mat


def setup_render(scene, width=1920, height=1080, fps=30):
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.fps = fps
    scene.render.fps_base = 1.0
    try:
        scene.view_settings.view_transform = 'Standard'
        scene.view_settings.look = 'None'
    except TypeError:
        pass
    ee = scene.eevee
    for attr, val in (('taa_render_samples', 64), ('use_raytracing', True), ('use_shadows', True),
                      ('shadow_ray_count', 2), ('shadow_step_count', 8), ('use_fast_gi', True)):
        if hasattr(ee, attr):
            try:
                setattr(ee, attr, val)
            except Exception:
                pass


def build_studio(context, focus=(0.0, 0.6, 1.0), distance=15.0, height=4.0, lens=50.0):
    scene = context.scene
    coll = _studio_collection(scene)
    setup_render(scene)
    setup_world(scene)

    floor = bpy.data.objects.get('PB 地面')
    if floor is None:
        me = bpy.data.meshes.new('PB 地面')
        s = 60.0
        me.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
        floor = bpy.data.objects.new('PB 地面', me)
        coll.objects.link(floor)
        floor.data.materials.append(floor_material())
    floor['pb_role'] = 'studio'

    sun = bpy.data.objects.get('PB 主光')
    if sun is None:
        ld = bpy.data.lights.new('PB 主光', 'SUN')
        sun = bpy.data.objects.new('PB 主光', ld)
        coll.objects.link(sun)
    sun.data.energy = 2.2
    sun.data.angle = math.radians(14)
    sun.rotation_euler = (math.radians(38), math.radians(-22), math.radians(-28))
    sun['pb_role'] = 'studio'

    fill = bpy.data.objects.get('PB 补光')
    if fill is None:
        ld = bpy.data.lights.new('PB 补光', 'AREA')
        fill = bpy.data.objects.new('PB 补光', ld)
        coll.objects.link(fill)
    fill.data.energy = 600.0
    fill.data.size = 8.0
    fill.location = (6.0, -9.0, 6.5)
    look_at(fill, (0, 0, 1))
    fill['pb_role'] = 'studio'

    cam = bpy.data.objects.get('PB 全景机位')
    if cam is None:
        cd = bpy.data.cameras.new('PB 全景机位')
        cam = bpy.data.objects.new('PB 全景机位', cd)
        coll.objects.link(cam)
    cam.data.lens = lens
    cam.data.sensor_width = 36
    cam.location = (focus[0], focus[1] - distance, height)
    look_at(cam, focus)
    cam['pb_role'] = 'camera_wide'
    scene.camera = cam
    return cam
