"""角色：一个表情球 = 根（摆位置）→ 身体（底部为轴心，做弹跳、挤压、摇摆）→ 球（球心为轴心，做点头、转头）。

    PB 小绿              空物体，放在地面上，用户移动 / 缩放它来摆角色
      └ 小绿 · 身体       空物体，轴心在球底，MG 动作的位移 / 旋转 / 挤压拉伸都打在这里
          └ 小绿 · 球     网格，球心离地 1，表情参数（pb_*）都在它身上
"""

import math

import bmesh
import bpy

from . import face
from .expressions import expression_values
from .props import ensure_face_props

COLLECTION = 'PB 播客角色'

# 参考图里的五个角色
CHARACTERS = {
    'green': dict(name='小绿', color='#43C01E', expr='surprised', layout={}),
    'purple': dict(name='小紫', color='#7B2BC6', expr='angry', layout=dict(pb_eye_y=0.1, pb_mouth_y=-0.36)),
    'yellow': dict(name='小黄', color='#F6C30E', expr='wink', layout=dict(pb_eye_sep=0.37)),
    'red': dict(name='小红', color='#E2201E', expr='smug', layout=dict(
        pb_glasses=1.0, pb_eye_sep=0.45, pb_eye_size=0.215, pb_eye_y=0.1,
        pb_glasses_w=1.5, pb_glasses_h=0.92, pb_glasses_y=-0.015, pb_brow_gap=0.13, pb_mouth_y=-0.32)),
    'blue': dict(name='小蓝', color='#1D7FE3', expr='laugh', layout=dict(pb_eye_sep=0.4, pb_mouth_y=-0.24)),
    'orange': dict(name='小橙', color='#FF7A1A', expr='happy', layout={}),
    'pink': dict(name='小粉', color='#FF6FB5', expr='shy', layout={}),
    'cyan': dict(name='小青', color='#16C6C0', expr='cool', layout={}),
    'white': dict(name='小白', color='#EDEDED', expr='thinking', layout={}),
    'black': dict(name='小黑', color='#2A2A30', expr='skeptical', layout=dict()),
}
for _c in CHARACTERS.values():
    if _c['color'] in ('#2A2A30',):
        _c['ink'] = '#F4F4F4'

REFERENCE_FIVE = ['yellow', 'green', 'red', 'purple', 'blue']


def collection(context):
    coll = bpy.data.collections.get(COLLECTION)
    if coll is None:
        coll = bpy.data.collections.new(COLLECTION)
    if coll.name not in context.scene.collection.children:
        try:
            context.scene.collection.children.link(coll)
        except RuntimeError:
            pass
    return coll


def _sphere_mesh(name, segments=96, rings=48):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=1.0, calc_uvs=True)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return me


def find_root(obj):
    while obj is not None:
        if obj.get('pb_role') == 'root':
            return obj
        obj = obj.parent
    return None


def parts(obj):
    """任意一个角色部件 -> (根, 身体, 球)。不是角色返回 (None, None, None)。"""
    root = find_root(obj)
    if root is None:
        return None, None, None
    body = root.get('pb_body')
    ball = root.get('pb_ball')
    return root, body, ball


def all_roots(scene):
    return [o for o in scene.objects if o.get('pb_role') == 'root']


def audio_path(root):
    """配音路径。插件注册了 Object.pb_audio（Blender 5 起和自定义属性分开存），没注册时退回自定义属性。"""
    return getattr(root, 'pb_audio', '') or root.get('pb_audio', '') or ''


def create_character(context, preset='green', location=(0.0, 0.0, 0.0), name=None, size=1.0, color=None):
    if preset in REFERENCE_FIVE:
        # Append into this file, with independent meshes, drivers and custom properties.
        from pathlib import Path
        from .sdf import hex_to_linear
        with bpy.data.libraries.load(str(Path(__file__).with_name('cast.blend')), link=False, assets_only=True) as (source, target):
            number = ('red','yellow','purple','green','blue').index(preset) + 1
            target.collections = [next(s for s in source.collections if s.startswith('%02d ' % number))]
        group = target.collections[0]
        root = next(o for o in group.objects if o.get('pb_role') == 'root')
        ball = root['pb_ball']
        dest = collection(context)
        for ob in list(group.objects):
            dest.objects.link(ob)
        bpy.data.collections.remove(group)
        root.location = location
        root.scale = (size,)*3
        ball.rotation_euler = (0,0,0)
        if name:
            root.name = 'PB ' + name
            root['pb_name'] = name
        if color:
            ball['pb_color'] = list(hex_to_linear(color))
        ball['pb_mesh_face'] = True
        return root
    info = CHARACTERS.get(preset, CHARACTERS['green'])
    name = name or info['name']
    coll = collection(context)

    root = bpy.data.objects.new('PB ' + name, None)
    root.empty_display_type = 'CIRCLE'
    root.empty_display_size = 1.25
    root.location = location
    root.scale = (size, size, size)
    root['pb_role'] = 'root'
    root['pb_name'] = name
    root['pb_preset'] = preset
    coll.objects.link(root)

    body = bpy.data.objects.new(name + ' · 身体', None)
    body.empty_display_type = 'SINGLE_ARROW'
    body.empty_display_size = 0.4
    body['pb_role'] = 'body'
    body.parent = root
    coll.objects.link(body)

    ball = bpy.data.objects.new(name + ' · 球', _sphere_mesh(name + ' · 球'))
    ball.location = (0.0, 0.0, 1.0)
    ball.parent = body
    ball['pb_role'] = 'ball'
    ball.rotation_mode = 'XYZ'
    coll.objects.link(ball)
    ball.data.materials.append(face.ball_material())

    ensure_face_props(ball, color_hex=color or info['color'])
    if info.get('ink'):
        from .sdf import hex_to_linear
        ball['pb_ink'] = list(hex_to_linear(info['ink']))
        ball['pb_glasses_color'] = list(hex_to_linear(info['ink']))
    for k, v in info['layout'].items():
        ball[k] = float(v)
    for k, v in expression_values(info['expr']).items():
        ball[k] = float(v)
    ball['pb_expr'] = info['expr']

    root['pb_body'] = body
    root['pb_ball'] = ball
    return root


def create_reference_lineup(context, spacing=2.05):
    """按参考图的站位摆五个角色：前排 黄 红 蓝，后排 绿 紫叠在后面高一层。"""
    spots = {
        'yellow': (-spacing, 0.05, 0.0),
        'red': (0.0, -0.3, 0.0),
        'blue': (spacing, 0.05, 0.0),
        'green': (-spacing * 0.5, 1.25, 0.95),
        'purple': (spacing * 0.5, 1.25, 0.95),
    }
    sizes = {'red': 1.06, 'blue': 1.02, 'yellow': 0.98, 'green': 0.96, 'purple': 0.97}
    turns = {'yellow': 18.0, 'green': 10.0, 'red': 0.0, 'purple': -8.0, 'blue': -14.0}
    roots = []
    for key in REFERENCE_FIVE:
        r = create_character(context, key, location=spots[key], size=sizes[key])
        r.rotation_euler[2] = math.radians(turns[key])
        roots.append(r)
    return roots
