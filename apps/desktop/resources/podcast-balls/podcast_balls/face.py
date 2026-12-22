"""表情球的材质：五官全部用 SDF 在着色器里画，贴在球面上。

球面坐标：物体坐标系里球心在原点、半径 1，脸朝 -Y。
    u = atan2(x, -y) * cos(纬度)    （横向，弧长）
    v = atan2(z, sqrt(x² + y²))     （纵向，纬度）
单位是弧度，脸部尺寸参数都按这个量。左 / 右 指画面上的左 / 右。
"""

import bpy

from .sdf import Graph

FACE_GROUP = 'PB 表情脸 v1'
BALL_MAT = 'PB 表情球'
GROUP_VERSION = 5


def _build_face_group():
    ng = bpy.data.node_groups.new(FACE_GROUP, 'ShaderNodeTree')
    ng['pb_version'] = GROUP_VERSION
    ng.interface.new_socket('颜色', in_out='OUTPUT', socket_type='NodeSocketColor')
    ng.interface.new_socket('线稿遮罩', in_out='OUTPUT', socket_type='NodeSocketFloat')
    out = ng.nodes.new('NodeGroupOutput')

    g = Graph(ng, x0=0, y0=0)
    P = g.prop
    x, y, z = g.object_xyz()

    rxy = g.length(x, y)
    lat = g.atan2(z, rxy)
    lon = g.atan2(x, -y)
    rr = g.sqrt(rxy * rxy + z * z)
    coslat = rxy / g.max(rr, 1e-6)
    u0 = lon * coslat

    fs = P('pb_face_scale')
    px = (u0 - P('pb_face_x')) / fs
    py = (lat - P('pb_face_y')) / fs
    W = P('pb_ink_width')
    aa = P('pb_aa') / fs

    sep = P('pb_eye_sep')
    ey0 = P('pb_eye_y')
    esz = P('pb_eye_size')
    asp = P('pb_eye_aspect')
    blink_keep = 1.0 - P('pb_blink')
    look_x = g.clamp(P('pb_look_x') + P('pb_gaze_x'), -1.0, 1.0)
    look_y = g.clamp(P('pb_look_y') + P('pb_gaze_y'), -1.0, 1.0)
    close_y = P('pb_eye_close_y')

    def eye(side):
        # side: 'L' 画面左（x<0），'R' 画面右。sx 指向鼻梁的方向。
        sx = 1.0 if side == 'L' else -1.0
        cx = sep * (-sx)
        r = esz * P('pb_eye_scale_' + side)
        ra = r * asp
        ex = px - cx
        eyy = py - ey0
        d_c = (g.length(ex, eyy / asp) - r) * g.sqrt(asp)

        o = P('pb_eye_open_' + side) * blink_keep
        low = P('pb_lower_lid_' + side)
        top = ra * 1.08
        c = close_y * ra
        hu = c + (top - c) * o
        hl = c - (top + c) * o * (1.0 - low)
        k = P('pb_lid_curve_' + side) / r
        th = P('pb_lid_angle_' + side) * g.min(o * 3.0, 1.0)
        st, ct = g.sin(th), g.cos(th)
        xi = ex * sx
        ry = xi * st + eyy * ct
        rx = xi * ct - eyy * st
        nu = g.sqrt(1.0 + (2.0 * k * rx) * (2.0 * k * rx))
        d_up = (ry - hu + k * rx * rx) / nu
        nl = g.sqrt(1.0 + (2.0 * k * xi) * (2.0 * k * xi))
        d_lo = (hl - k * xi * xi - eyy) / nl
        d_eye = g.rmax(d_c, g.max(d_up, d_lo))

        rp = r * P('pb_pupil_size')
        reach = g.max(r - rp * 0.82, 0.0)
        ox = g.clamp(look_x + P('pb_look_in') * sx, -1.0, 1.0) * reach
        oy = look_y * reach * asp
        d_p = g.length(ex - ox, eyy - oy) - rp
        hr = rp * 0.3
        d_h = g.length(ex - ox - rp * 0.38, eyy - oy - rp * 0.4) - hr
        return dict(cx=cx, r=r, ra=ra, d_eye=d_eye, d_p=d_p, d_h=d_h, ex=ex, eyy=eyy)

    eyes = [eye('L'), eye('R')]

    # ---- 眉毛 ----
    def brow(side, e):
        sx = 1.0 if side == 'L' else -1.0
        bx = e['cx'] - sx * P('pb_brow_x')
        by = ey0 + e['ra'] + P('pb_brow_gap') + P('pb_brow_raise_' + side)
        th = P('pb_brow_angle_' + side)
        st, ct = g.sin(th), g.cos(th)
        xi = (px - bx) * sx
        yy = py - by
        ry = xi * st + yy * ct
        rx = xi * ct - yy * st
        L = P('pb_brow_len')
        arch = P('pb_brow_arch')
        xc = g.clamp(rx, -L, L)
        yc = -arch * xc * xc / L
        nrm = g.sqrt(1.0 + (2.0 * arch * xc / L) * (2.0 * arch * xc / L))
        return g.length(rx - xc, (ry - yc) / nrm) - P('pb_brow_thick')

    d_brows = g.min(brow('L', eyes[0]), brow('R', eyes[1]))

    # ---- 嘴巴 ----
    mo = g.clamp01(P('pb_mouth_open') + P('pb_talk'))
    mr = g.clamp01(P('pb_mouth_round') + P('pb_talk_round'))
    mw = P('pb_mouth_width')
    mh = P('pb_mouth_height')
    sm = P('pb_mouth_smile')
    mx = px - P('pb_mouth_x')
    my0 = py - P('pb_mouth_y')
    my = my0 - P('pb_mouth_skew') * 0.45 * mx
    A = mw * 0.62
    t = mx / mw
    q = 1.0 - t * t
    up_frac = 0.12
    y0 = sm * A * (t * t - 0.35)
    yu = y0 + mo * mh * up_frac * q
    yl = y0 - mo * mh * q
    su = (2.0 * mx / (mw * mw)) * (sm * A - mo * mh * up_frac)
    sl = (2.0 * mx / (mw * mw)) * (sm * A + mo * mh)
    d_up = (my - yu) / g.sqrt(1.0 + su * su)
    d_lo = (yl - my) / g.sqrt(1.0 + sl * sl)
    d_lens = g.rmax(g.max(d_up, d_lo), g.abs(mx) - mw)
    # O 型嘴：竖椭圆
    wo = mw * (0.4 + 0.3 * mo)
    ho = 0.035 + mo * mh * 0.45
    oyc = -mo * mh * 0.3
    d_o = (g.length(mx / wo, (my0 - oyc) / ho) - 1.0) * g.min(wo, ho)
    d_mouth = g.mix(d_lens, d_o, mr)
    bottom = g.mix(-sm * A * 0.35 - mo * mh, oyc - ho, mr)
    tr = g.mix(mw * 0.6, wo * 0.8, mr)
    d_tongue = g.length(mx - mw * 0.1 * (1.0 - mr), my0 - (bottom - tr * 0.12)) - tr
    teeth_line = g.mix(yu, oyc + ho, mr) - 0.045
    d_teeth = teeth_line - my

    # ---- 腮红 ----
    blx = sep + esz + P('pb_blush_x')
    bly = ey0 - esz * asp - P('pb_blush_drop')
    bxa = g.abs(px) - blx
    bya = py - bly
    spc = 0.056
    idx = g.clamp(g.round(bxa / spc), -1.0, 1.0)
    bxr = bxa - idx * spc
    d_blush = g.capsule(bxr, bya, -0.015, -0.03, 0.015, 0.03, 0.015)
    d_blush_soft = g.length(bxa / 1.6, bya) - 0.08

    # ---- 眼镜 ----
    gl = P('pb_glasses')
    gy = ey0 + P('pb_glasses_y')
    ghw = esz * P('pb_glasses_w')
    ghh = esz * asp * P('pb_glasses_h')
    grad = P('pb_glasses_round') * g.min(ghw, ghh)
    gxa = g.abs(px) - sep
    d_box = g.rbox(gxa, py - gy, ghw, ghh, grad)
    gt = W * 1.55
    d_frame = g.abs(d_box) - gt
    inner = sep - ghw
    d_bridge = g.capsule(g.abs(px), py - gy - ghh * 0.35, 0.0, 0.0, inner + gt, 0.0, gt * 0.9)
    d_temple = g.capsule(gxa, py - gy - ghh * 0.35, ghw, 0.0, ghw + 0.9, 0.12, gt * 0.85)
    d_glasses = g.min(g.min(d_frame, d_bridge), d_temple)

    # ---- 合成 ----
    col = g.prop_color('pb_color')
    ink = g.prop_color('pb_ink')
    paint = g.const(0.0)

    def layer(base, cov, colr):
        return g.mix_color(cov, base, colr)

    cov = g.fill(d_blush_soft, 0.05) * P('pb_blush_soft') * 0.55
    col = layer(col, cov, g.prop_color('pb_blush_color'))
    cov = g.fill(d_blush, aa) * P('pb_blush')
    col = layer(col, cov, g.prop_color('pb_blush_color'))
    paint = g.max(paint, cov)

    for e in eyes:
        cw = g.fill(e['d_eye'], aa)
        col = layer(col, cw, g.prop_color('pb_eye_white'))
        cp = g.fill(e['d_p'], aa) * cw
        col = layer(col, cp, g.prop_color('pb_pupil_color'))
        ch = g.fill(e['d_h'], aa) * cp * P('pb_highlight')
        col = layer(col, ch, g.prop_color('pb_eye_white'))
        co = g.fill(e['d_eye'] - W, aa) * (1.0 - g.fill(e['d_eye'] + W, aa))
        col = layer(col, co, ink)
        paint = g.max(paint, g.fill(e['d_eye'] - W, aa))

    tint = g.fill(d_box, aa) * gl * P('pb_glasses_tint') * 0.92
    col = layer(col, tint, g.prop_color('pb_glasses_color'))
    cg = g.fill(d_glasses, aa) * gl
    col = layer(col, cg, g.prop_color('pb_glasses_color'))
    paint = g.max(paint, cg)

    cb = g.fill(d_brows, aa) * P('pb_brow')
    col = layer(col, cb, ink)
    paint = g.max(paint, cb)

    cm = g.fill(d_mouth, aa)
    col = layer(col, cm, g.prop_color('pb_mouth_color'))
    cteeth = g.fill(d_teeth, aa) * cm * P('pb_teeth')
    col = layer(col, cteeth, g.prop_color('pb_teeth_color'))
    ct = g.fill(d_tongue, aa) * cm * P('pb_tongue')
    col = layer(col, ct, g.prop_color('pb_tongue_color'))
    cmo = g.fill(d_mouth - W, aa) * (1.0 - g.fill(d_mouth + W, aa))
    col = layer(col, cmo, ink)
    paint = g.max(paint, g.fill(d_mouth - W, aa))

    out.location = ((g.max_depth() + 2) * g.COL, 0)
    ng.links.new(col, out.inputs[0])
    if paint.is_const:
        out.inputs[1].default_value = paint.c
    else:
        ng.links.new(paint.s, out.inputs[1])
    return ng


def face_group():
    ng = bpy.data.node_groups.get(FACE_GROUP)
    if ng is not None and ng.get('pb_version') == GROUP_VERSION:
        return ng
    if ng is not None:
        ng.name = FACE_GROUP + ' (旧)'
    new = _build_face_group()
    if ng is not None:
        ng.user_remap(new)
        bpy.data.node_groups.remove(ng)
    return new


def _node(nt, kind, loc, **kw):
    n = nt.nodes.new(kind)
    n.location = loc
    for k, v in kw.items():
        setattr(n, k, v)
    return n


def ball_material():
    mat = bpy.data.materials.get(BALL_MAT)
    if mat is not None and mat.get('pb_version') == GROUP_VERSION:
        return mat
    if mat is None:
        mat = bpy.data.materials.new(BALL_MAT)
    mat['pb_version'] = GROUP_VERSION
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    nt.nodes.clear()
    grp = _node(nt, 'ShaderNodeGroup', (-200, 200))
    grp.node_tree = face_group()
    grp.label = '表情（代码绘制）'

    bsdf = _node(nt, 'ShaderNodeBsdfPrincipled', (200, 200))
    outn = _node(nt, 'ShaderNodeOutputMaterial', (520, 200))
    nt.links.new(bsdf.outputs[0], outn.inputs['Surface'])
    nt.links.new(grp.outputs[0], bsdf.inputs['Base Color'])

    gloss = _node(nt, 'ShaderNodeAttribute', (-560, -160), attribute_type='OBJECT', attribute_name='pb_gloss')
    # 粗糙度：球面 0.62-0.45*光泽，线稿处更光一点
    r1 = _node(nt, 'ShaderNodeMath', (-360, -160), operation='MULTIPLY_ADD')
    nt.links.new(gloss.outputs['Fac'], r1.inputs[0])
    r1.inputs[1].default_value = -0.45
    r1.inputs[2].default_value = 0.62
    r2 = _node(nt, 'ShaderNodeMix', (-160, -120))
    r2.data_type = 'FLOAT'
    ins = {s.identifier: s for s in r2.inputs}
    nt.links.new(grp.outputs[1], ins['Factor_Float'])
    nt.links.new(r1.outputs[0], ins['A_Float'])
    ins['B_Float'].default_value = 0.32
    nt.links.new({s.identifier: s for s in r2.outputs}['Result_Float'], bsdf.inputs['Roughness'])
    coat = _node(nt, 'ShaderNodeMath', (-160, -260), operation='MULTIPLY')
    nt.links.new(gloss.outputs['Fac'], coat.inputs[0])
    coat.inputs[1].default_value = 0.6
    nt.links.new(coat.outputs[0], bsdf.inputs['Coat Weight'])
    bsdf.inputs['Coat Roughness'].default_value = 0.28
    bsdf.inputs['Specular IOR Level'].default_value = 0.45

    # 表面颗粒：泡沫球那种细小起伏
    tc = _node(nt, 'ShaderNodeTexCoord', (-1100, -420))
    noise = _node(nt, 'ShaderNodeTexNoise', (-880, -380))
    nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])
    noise.inputs['Scale'].default_value = 26.0
    noise.inputs['Detail'].default_value = 6.0
    noise.inputs['Roughness'].default_value = 0.62
    vor = _node(nt, 'ShaderNodeTexVoronoi', (-880, -620))
    vor.feature = 'SMOOTH_F1' if 'SMOOTH_F1' in [e.identifier for e in vor.bl_rna.properties['feature'].enum_items] else 'F1'
    nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
    vor.inputs['Scale'].default_value = 55.0
    h = _node(nt, 'ShaderNodeMath', (-660, -480), operation='MULTIPLY_ADD')
    nt.links.new(vor.outputs['Distance'], h.inputs[0])
    h.inputs[1].default_value = 0.6
    nt.links.new(noise.outputs['Fac'], h.inputs[2])
    bump_amt = _node(nt, 'ShaderNodeAttribute', (-660, -700), attribute_type='OBJECT', attribute_name='pb_bump')
    bs = _node(nt, 'ShaderNodeMath', (-460, -700), operation='MULTIPLY')
    nt.links.new(bump_amt.outputs['Fac'], bs.inputs[0])
    bs.inputs[1].default_value = 0.22
    bump = _node(nt, 'ShaderNodeBump', (-260, -480))
    nt.links.new(h.outputs[0], bump.inputs['Height'])
    nt.links.new(bs.outputs[0], bump.inputs['Strength'])
    bump.inputs['Distance'].default_value = 0.02
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return mat
