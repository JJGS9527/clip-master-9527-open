"""情绪贴纸：冲击线、生气冒烟、怒筋、爱心、汗滴、闪光、感叹号、问号、省略号、音符、晕圈、灯泡。

每种贴纸是一张朝向镜头的平面，图案用 SDF 在着色器里画（和球上的表情同一套代码），
颜色、描边粗细存在贴纸物体的 pb_* 属性上，可以单独改、也能打关键帧。
"""

import math

import bpy

from . import keys
from .characters import collection, parts
from .sdf import Graph, hex_to_linear

EMOTE_VERSION = 3
S2 = math.sqrt(2.0)


def _uneven_capsule(g, x, y, r1, r2, h):
    """iq 的不等半径胶囊：下圆 r1 在原点，上圆 r2 在 (0,h)。"""
    x = g.abs(x)
    b = (r1 - r2) / h
    a = math.sqrt(max(1.0 - b * b, 1e-6))
    k = x * (-b) + y * a
    d1 = g.length(x, y) - r1
    d2 = g.length(x, y - h) - r2
    d3 = x * a + y * b - r1
    lo = g.lt(k, 0.0)
    hi = g.gt(k, a * h)
    mid = g.mix(d3, d2, hi)
    return g.mix(mid, d1, lo)


def _circle(g, x, y, cx, cy, r):
    return g.length(x - cx, y - cy) - r


def shape_impact(g, x, y):
    fx, fy = 0.72, -0.72
    ds = []
    for ang, r0, r1, w in ((104, 0.78, 1.42, 0.115), (140, 0.74, 1.5, 0.125), (176, 0.78, 1.42, 0.115)):
        c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        ds.append(g.capsule(x, y, fx + r0 * c, fy + r0 * s, fx + r1 * c, fy + r1 * s, w))
    return g.min(g.min(ds[0], ds[1]), ds[2])


def shape_steam(g, x, y):
    cs = [(-0.22, 0.12, 0.34), (0.2, 0.26, 0.38), (0.52, -0.06, 0.28), (0.14, -0.24, 0.3), (-0.42, -0.18, 0.24)]
    d = None
    for cx, cy, r in cs:
        di = _circle(g, x, y, cx, cy, r)
        d = di if d is None else g.min(d, di)
    d = g.min(d, _circle(g, x, y, -0.64, -0.6, 0.13))
    d = g.min(d, _circle(g, x, y, -0.84, -0.83, 0.075))
    return d


def shape_anger(g, x, y):
    qx, qy = g.abs(x) / 0.82, g.abs(y) / 0.82
    cx = cy = 0.9
    ring = g.abs(g.length(qx - cx, qy - cy) - 0.62) - 0.13
    return g.rmax(g.rmax(ring, qx - cx), qy - cy) * 0.82


def shape_heart(g, x, y):
    S = 1.45
    px = g.abs(x) / S
    py = (y + 0.76) / S
    cond = g.gt(px + py, 1.0)
    da = g.length(px - 0.25, py - 0.75) - S2 / 4.0
    m = g.max(px + py, 0.0) * 0.5
    d1 = px * px + (py - 1.0) * (py - 1.0)
    d2 = (px - m) * (px - m) + (py - m) * (py - m)
    sgn = g.op('SIGN', px - py)
    db = g.sqrt(g.min(d1, d2)) * sgn
    return g.mix(db, da, cond) * S


def shape_sweat(g, x, y):
    return _uneven_capsule(g, x, y + 0.42, 0.44, 0.035, 1.02)


def shape_sparkle(g, x, y):
    big = (g.sqrt(g.abs(x * 1.05)) + g.sqrt(g.abs(y * 0.95)) - math.sqrt(0.92)) * 0.85
    sx, sy = (x - 0.62) / 0.32, (y - 0.6) / 0.32
    small = (g.sqrt(g.abs(sx)) + g.sqrt(g.abs(sy)) - 1.0) * 0.85 * 0.32
    return g.min(big, small)


def shape_exclaim(g, x, y):
    stem = _uneven_capsule(g, x, y + 0.18, 0.1, 0.2, 0.9)
    dot = _circle(g, x, y, 0.0, -0.66, 0.16)
    return g.min(stem, dot)


def shape_question(g, x, y):
    cx, cy, R, t = 0.0, 0.36, 0.36, 0.13
    ang = g.atan2(y - cy, x - cx)
    a1, a2 = -math.pi / 2, 2.85
    mask = g.gt(ang, a1) * g.lt(ang, a2)
    ring = g.abs(g.length(x - cx, y - cy) - R) - t
    e1 = g.length(x - (cx + R * math.cos(a2)), y - (cy + R * math.sin(a2))) - t
    e2 = g.length(x - cx, y - (cy - R)) - t
    arc = g.mix(g.min(e1, e2), ring, mask)
    stem = g.capsule(x, y, cx, cy - R, cx, cy - R - 0.2, t)
    dot = _circle(g, x, y, 0.0, -0.72, 0.15)
    return g.min(g.min(arc, stem), dot)


def shape_dots(g, x, y):
    ph = g.prop('pb_phase')
    d = None
    for i, cx in enumerate((-0.62, 0.0, 0.62)):
        k = g.max(g.sin(ph - i * 1.1), 0.0)
        di = _circle(g, x, y - k * 0.12, cx, 0.0, 0.15 + 0.06 * k)
        d = di if d is None else g.min(d, di)
    return d


def shape_music(g, x, y):
    c, s = math.cos(math.radians(-22)), math.sin(math.radians(-22))
    hx, hy = x + 0.3, y + 0.52
    rx, ry = hx * c - hy * s, hx * s + hy * c
    head = (g.length(rx / 0.27, ry / 0.19) - 1.0) * 0.19
    stem = g.capsule(x, y, -0.06, -0.48, -0.06, 0.74, 0.065)
    flag = g.capsule(x, y, -0.06, 0.74, 0.42, 0.36, 0.075)
    flag2 = g.capsule(x, y, 0.42, 0.36, 0.36, 0.06, 0.07)
    return g.min(g.min(head, stem), g.min(flag, flag2))


def shape_dizzy(g, x, y):
    r = g.length(x, y)
    th = g.atan2(y, x)
    b = 0.27
    tt = r / b - th / (2 * math.pi)
    d = g.abs(g.fract(tt) - 0.5) * b - 0.055
    return g.rmax(d, r - 0.92)


def shape_idea(g, x, y):
    bulb = g.smin(_circle(g, x, y, 0.0, 0.2, 0.42), g.rbox(x, y + 0.3, 0.19, 0.18, 0.05), 0.15)
    base = g.rbox(x, y + 0.6, 0.17, 0.09, 0.06)
    d = g.min(bulb, base)
    for ang in (90, 35, 145, -5, 185):
        c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        d = g.min(d, g.capsule(x, y, 0.62 * c, 0.2 + 0.62 * s, 0.85 * c, 0.2 + 0.85 * s, 0.065))
    return d


# id: (中文名, 说明, 画法, 填充色, 线色, 线宽, 默认位置)
EMOTES = {
    'impact': ('冲击线', '三道黄色强调线（参考图绿球左上）', shape_impact, '#FFC21A', '#0B0B0D', 0.0, 'left'),
    'steam': ('生气冒烟', '一团带小尾巴的烟（参考图紫球右上）', shape_steam, '#FFFFFF', '#0B0B0D', 0.055, 'right'),
    'anger': ('怒筋', '红色十字青筋 💢', shape_anger, '#E8262E', '#0B0B0D', 0.0, 'right'),
    'heart': ('爱心', '红色爱心', shape_heart, '#FF4C6A', '#0B0B0D', 0.0, 'right'),
    'sweat': ('汗滴', '浅蓝色汗滴', shape_sweat, '#86D6FF', '#1E6FB8', 0.05, 'right'),
    'sparkle': ('闪光', '一大一小两颗四角星', shape_sparkle, '#FFD21A', '#0B0B0D', 0.0, 'left'),
    'exclaim': ('感叹号', '红色感叹号', shape_exclaim, '#FF3B30', '#0B0B0D', 0.05, 'top'),
    'question': ('问号', '蓝色问号', shape_question, '#2F8CFF', '#0B0B0D', 0.05, 'right'),
    'dots': ('省略号', '三个会跳的小点（思考 / 无语）', shape_dots, '#2B2B30', '#0B0B0D', 0.0, 'top'),
    'music': ('音符', '音符 ♪', shape_music, '#8B4DFF', '#0B0B0D', 0.0, 'right'),
    'dizzy': ('晕圈', '螺旋晕圈', shape_dizzy, '#B14DFF', '#0B0B0D', 0.0, 'top'),
    'idea': ('灵光一闪', '亮起来的灯泡', shape_idea, '#FFE04D', '#0B0B0D', 0.05, 'top'),
}

SPOTS = {
    'left': (-1.0, -0.2, 1.95),
    'right': (1.0, -0.2, 1.95),
    'top': (0.0, -0.2, 2.32),
}


def emote_items():
    return [(k, v[0], v[1]) for k, v in EMOTES.items()]


def emote_material(kind):
    name = 'PB 贴纸 · ' + EMOTES[kind][0]
    mat = bpy.data.materials.get(name)
    if mat is not None and mat.get('pb_version') == EMOTE_VERSION:
        return mat
    if mat is None:
        mat = bpy.data.materials.new(name)
    mat['pb_version'] = EMOTE_VERSION
    try:
        mat.use_nodes = True
    except Exception:
        pass
    if hasattr(mat, 'surface_render_method'):
        mat.surface_render_method = 'BLENDED'
    else:  # pragma: no cover
        mat.blend_method = 'BLEND'
    nt = mat.node_tree
    nt.nodes.clear()
    g = Graph(nt, x0=-1600, y0=400)
    x, y, _z = g.object_xyz()
    d = EMOTES[kind][2](g, x, y)
    aa = 0.012
    lw = g.prop('pb_line_w')
    fill = g.fill(d, aa)
    line = g.fill(g.abs(d) - lw, aa) * g.gt(lw, 0.001)
    alpha = g.max(fill, line)
    col = g.mix_color(fill, (0, 0, 0, 1), g.prop_color('pb_fill'))
    col = g.mix_color(line, col, g.prop_color('pb_line'))
    em = nt.nodes.new('ShaderNodeEmission'); em.location = (400, 200)
    nt.links.new(col, em.inputs['Color'])
    tr = nt.nodes.new('ShaderNodeBsdfTransparent'); tr.location = (400, 0)
    mix = nt.nodes.new('ShaderNodeMixShader'); mix.location = (600, 100)
    if alpha.is_const:
        mix.inputs[0].default_value = alpha.c
    else:
        nt.links.new(alpha.s, mix.inputs[0])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    out = nt.nodes.new('ShaderNodeOutputMaterial'); out.location = (800, 100)
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    return mat


def _plane_mesh():
    me = bpy.data.meshes.get('PB 贴纸平面')
    if me is None:
        me = bpy.data.meshes.new('PB 贴纸平面')
        me.from_pydata([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [], [(0, 1, 2, 3)])
    return me


def get_emote(context, root, kind, spot=None):
    """取（没有就建）这个角色身上的某种贴纸。同一种贴纸反复出现时用同一个物体、往上加关键帧。"""
    root, body, ball = parts(root)
    for ch in body.children:
        if ch.get('pb_role') == 'emote' and ch.get('pb_kind') == kind:
            return ch
    label, desc, fn, fill, line, lw, default_spot = EMOTES[kind]
    me = _plane_mesh().copy()
    me.name = 'PB 贴纸 · ' + label
    me.materials.clear()
    me.materials.append(emote_material(kind))
    ob = bpy.data.objects.new('%s · %s' % (root.get('pb_name', root.name), label), me)
    collection(context).objects.link(ob)
    ob.parent = body
    ob.location = SPOTS[spot or default_spot]
    ob.rotation_euler = (math.pi / 2, 0.0, 0.0)
    ob.scale = (0.0, 0.0, 0.0)
    ob['pb_role'] = 'emote'
    ob['pb_kind'] = kind
    ob['pb_fill'] = list(hex_to_linear(fill))
    ob['pb_line'] = list(hex_to_linear(line))
    ob['pb_line_w'] = float(lw)
    ob['pb_phase'] = 0.0
    for k, lab in (('pb_fill', '填充颜色'), ('pb_line', '描边颜色')):
        try:
            ob.id_properties_ui(k).update(subtype='COLOR', min=0.0, max=1.0, description=lab)
        except TypeError:
            pass
    ob.id_properties_ui('pb_line_w').update(min=0.0, max=0.2, description='描边粗细（0 = 不描边）')
    if 'visible_shadow' in ob.bl_rna.properties:
        ob.visible_shadow = False
    if kind == 'dots':
        dr = ob.driver_add('["pb_phase"]').driver
        dr.type = 'SCRIPTED'
        dr.expression = 'frame * 0.35'
    cam = context.scene.camera
    if cam is not None:
        c = ob.constraints.new('COPY_ROTATION')
        c.target = cam
        c.name = '朝向镜头'
    return ob


def pop_emote(context, root, kind, frame, length=36, size=0.42, spot=None):
    ob = get_emote(context, root, kind, spot)
    f0, f1 = frame, frame + max(length, 14)
    keys.clear_range(ob, 'scale', 0, f0, f1)
    keys.clear_range(ob, 'scale', 1, f0, f1)
    keys.clear_range(ob, 'scale', 2, f0, f1)
    z = (0.0, 0.0, 0.0)
    s = (size, size, size)
    keys.key_vec(ob, 'scale', f0 - 1, z, interp='CONSTANT')
    keys.key_vec(ob, 'scale', f0, z, interp='BACK', easing='EASE_OUT', back=2.6)
    keys.key_vec(ob, 'scale', f0 + 7, s)
    if kind in ('anger', 'heart', 'impact', 'sparkle', 'idea'):
        t = f0 + 12
        while t + 10 < f1 - 7:
            keys.key_vec(ob, 'scale', t, tuple(v * 1.16 for v in s))
            keys.key_vec(ob, 'scale', t + 5, s)
            t += 10
    keys.key_vec(ob, 'scale', f1 - 7, s, interp='BACK', easing='EASE_IN', back=1.8)
    keys.key_vec(ob, 'scale', f1, z, interp='CONSTANT')
    base = SPOTS[spot or EMOTES[kind][6]]
    loc_moves = {'steam': (0.0, 0.0, 0.35), 'sweat': (0.0, 0.0, -0.3), 'music': (0.15, 0.0, 0.3)}
    if kind in loc_moves:
        dx, dy, dz = loc_moves[kind]
        keys.key_vec(ob, 'location', f0, base, interp='SINE', easing='EASE_OUT')
        keys.key_vec(ob, 'location', f1, (base[0] + dx, base[1] + dy, base[2] + dz))
    keys.update_all(ob)
    return ob
