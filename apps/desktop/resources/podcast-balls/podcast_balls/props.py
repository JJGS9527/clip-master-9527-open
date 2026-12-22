"""表情球上的全部参数。

参数都存成球体物体上的自定义属性（名字以 pb_ 开头），着色器用「属性 · 物体」节点直接读，
所以每个参数都能打关键帧，文件在没装插件的电脑上打开也照样能渲染。
"""

from .sdf import hex_to_linear

# (属性名, 默认值, 最小, 最大, 中文标签, 分组, 子类型)
FACE_PROPS = [
    # 五官布局（角色固有，不随表情变）
    ('pb_face_x', 0.0, -1.2, 1.2, '五官整体左右', 'layout', 'NONE'),
    ('pb_face_y', 0.0, -0.8, 0.8, '五官整体上下', 'layout', 'NONE'),
    ('pb_face_scale', 1.2, 0.4, 2.0, '五官整体大小', 'layout', 'NONE'),
    ('pb_ink_width', 0.024, 0.004, 0.07, '描边粗细', 'layout', 'NONE'),
    ('pb_aa', 0.0045, 0.0005, 0.04, '边缘柔化', 'layout', 'NONE'),
    ('pb_eye_sep', 0.35, 0.12, 0.7, '眼距（半）', 'layout', 'NONE'),
    ('pb_eye_y', 0.13, -0.3, 0.5, '眼睛高度', 'layout', 'NONE'),
    ('pb_eye_size', 0.235, 0.06, 0.45, '眼睛大小', 'layout', 'NONE'),
    ('pb_eye_aspect', 1.06, 0.5, 1.7, '眼睛高宽比', 'layout', 'NONE'),
    ('pb_mouth_x', 0.0, -0.5, 0.5, '嘴巴左右位置', 'layout', 'NONE'),
    ('pb_mouth_y', -0.29, -0.8, 0.1, '嘴巴高度', 'layout', 'NONE'),
    ('pb_mouth_height', 0.25, 0.04, 0.55, '嘴巴最大张开高度', 'layout', 'NONE'),
    ('pb_glasses', 0.0, 0.0, 1.0, '戴眼镜', 'deco', 'FACTOR'),
    ('pb_glasses_round', 0.12, 0.0, 1.0, '镜框圆角', 'deco', 'FACTOR'),
    ('pb_glasses_tint', 0.0, 0.0, 1.0, '镜片颜色（墨镜）', 'deco', 'FACTOR'),
    ('pb_glasses_y', 0.0, -0.2, 0.2, '眼镜高度', 'deco', 'NONE'),
    ('pb_glasses_w', 1.32, 0.8, 2.0, '镜框宽（相对眼睛）', 'deco', 'NONE'),
    ('pb_glasses_h', 0.82, 0.4, 1.6, '镜框高（相对眼睛）', 'deco', 'NONE'),
    ('pb_bump', 1.0, 0.0, 3.0, '表面颗粒感', 'deco', 'NONE'),
    ('pb_gloss', 0.35, 0.0, 1.0, '表面光泽', 'deco', 'FACTOR'),

    # 眼睛
    ('pb_eye_open_L', 1.0, 0.0, 1.0, '左眼 上眼皮睁开', 'eye', 'FACTOR'),
    ('pb_eye_open_R', 1.0, 0.0, 1.0, '右眼 上眼皮睁开', 'eye', 'FACTOR'),
    ('pb_lower_lid_L', 0.0, 0.0, 1.0, '左眼 下眼皮上推（笑眼）', 'eye', 'FACTOR'),
    ('pb_lower_lid_R', 0.0, 0.0, 1.0, '右眼 下眼皮上推（笑眼）', 'eye', 'FACTOR'),
    ('pb_lid_angle_L', 0.0, -0.9, 0.9, '左眼 眼皮斜度（正=凶）', 'eye', 'ANGLE'),
    ('pb_lid_angle_R', 0.0, -0.9, 0.9, '右眼 眼皮斜度（正=凶）', 'eye', 'ANGLE'),
    ('pb_lid_curve_L', 0.0, -1.2, 1.4, '左眼 闭眼弧度（正=∩）', 'eye', 'NONE'),
    ('pb_lid_curve_R', 0.0, -1.2, 1.4, '右眼 闭眼弧度（正=∩）', 'eye', 'NONE'),
    ('pb_eye_close_y', 0.0, -0.8, 0.8, '闭眼线高度', 'eye', 'NONE'),
    ('pb_eye_scale_L', 1.0, 0.4, 1.6, '左眼 缩放', 'eye', 'NONE'),
    ('pb_eye_scale_R', 1.0, 0.4, 1.6, '右眼 缩放', 'eye', 'NONE'),
    # 瞳孔
    ('pb_look_x', 0.0, -1.0, 1.0, '看向 左右', 'pupil', 'NONE'),
    ('pb_look_y', 0.0, -1.0, 1.0, '看向 上下', 'pupil', 'NONE'),
    ('pb_look_in', 0.0, -1.0, 1.0, '瞳孔内收（斗鸡眼）', 'pupil', 'NONE'),
    ('pb_pupil_size', 0.36, 0.08, 0.85, '瞳孔大小（相对眼睛）', 'pupil', 'FACTOR'),
    ('pb_highlight', 1.0, 0.0, 1.0, '瞳孔高光', 'pupil', 'FACTOR'),
    # 眉毛
    ('pb_brow', 1.0, 0.0, 1.0, '显示眉毛', 'brow', 'FACTOR'),
    ('pb_brow_gap', 0.085, -0.15, 0.35, '眉眼距离', 'brow', 'NONE'),
    ('pb_brow_raise_L', 0.0, -0.2, 0.3, '左眉 抬高', 'brow', 'NONE'),
    ('pb_brow_raise_R', 0.0, -0.2, 0.3, '右眉 抬高', 'brow', 'NONE'),
    ('pb_brow_angle_L', 0.0, -1.0, 1.0, '左眉 角度（正=皱眉）', 'brow', 'ANGLE'),
    ('pb_brow_angle_R', 0.0, -1.0, 1.0, '右眉 角度（正=皱眉）', 'brow', 'ANGLE'),
    ('pb_brow_arch', 0.32, -1.0, 1.5, '眉毛弯度', 'brow', 'NONE'),
    ('pb_brow_len', 0.12, 0.03, 0.3, '眉毛长度（半）', 'brow', 'NONE'),
    ('pb_brow_thick', 0.024, 0.006, 0.07, '眉毛粗细', 'brow', 'NONE'),
    ('pb_brow_x', 0.0, -0.2, 0.2, '眉毛内外偏移', 'brow', 'NONE'),
    # 嘴巴
    ('pb_mouth_open', 0.0, 0.0, 1.0, '张嘴', 'mouth', 'FACTOR'),
    ('pb_mouth_smile', 0.45, -1.0, 1.0, '嘴角（正=笑 负=撇）', 'mouth', 'NONE'),
    ('pb_mouth_width', 0.14, 0.03, 0.38, '嘴宽（半）', 'mouth', 'NONE'),
    ('pb_mouth_round', 0.0, 0.0, 1.0, 'O 型嘴', 'mouth', 'FACTOR'),
    ('pb_mouth_skew', 0.0, -1.0, 1.0, '歪嘴（坏笑）', 'mouth', 'NONE'),
    ('pb_tongue', 0.75, 0.0, 1.0, '舌头', 'mouth', 'FACTOR'),
    ('pb_teeth', 0.0, 0.0, 1.0, '上牙', 'mouth', 'FACTOR'),
    # 腮红
    ('pb_blush', 0.0, 0.0, 1.0, '腮红线条', 'blush', 'FACTOR'),
    ('pb_blush_soft', 0.0, 0.0, 1.0, '腮红晕染', 'blush', 'FACTOR'),
    ('pb_blush_x', -0.02, -0.4, 0.4, '腮红左右（正=往外）', 'blush', 'NONE'),
    ('pb_blush_drop', 0.05, -0.2, 0.4, '腮红下移', 'blush', 'NONE'),

    # 动态通道：对口型、眨眼、自动看向，和表情叠加
    ('pb_talk', 0.0, 0.0, 1.0, '说话张嘴（对口型）', 'live', 'FACTOR'),
    ('pb_talk_round', 0.0, 0.0, 1.0, '说话圆嘴（对口型）', 'live', 'FACTOR'),
    ('pb_blink', 0.0, 0.0, 1.0, '眨眼', 'live', 'FACTOR'),
    ('pb_gaze_x', 0.0, -1.0, 1.0, '视线叠加 左右', 'live', 'NONE'),
    ('pb_gaze_y', 0.0, -1.0, 1.0, '视线叠加 上下', 'live', 'NONE'),
]

# (属性名, 默认 sRGB 十六进制, 中文标签)
COLOR_PROPS = [
    ('pb_color', '#3DBB1E', '球体颜色'),
    ('pb_ink', '#0B0B0D', '线条颜色'),
    ('pb_eye_white', '#F6F4EE', '眼白颜色'),
    ('pb_pupil_color', '#0B0B0D', '瞳孔颜色'),
    ('pb_mouth_color', '#6B1424', '口腔颜色'),
    ('pb_tongue_color', '#F38A9B', '舌头颜色'),
    ('pb_teeth_color', '#FFFFFF', '牙齿颜色'),
    ('pb_blush_color', '#FF7E95', '腮红颜色'),
    ('pb_glasses_color', '#0B0B0D', '眼镜颜色'),
]

GROUP_LABELS = {
    'eye': '眼睛',
    'pupil': '瞳孔 / 视线',
    'brow': '眉毛',
    'mouth': '嘴巴',
    'blush': '腮红',
    'deco': '眼镜 / 表面',
    'layout': '五官布局',
    'live': '动态通道（对口型 / 眨眼 / 看向）',
}

PROP_INFO = {p[0]: p for p in FACE_PROPS}
DEFAULTS = {p[0]: p[1] for p in FACE_PROPS}
# 属于角色长相、换表情时不动的参数（在面板上和表情参数放在同一组里显示）
STYLE_KEYS = {
    'pb_highlight', 'pb_brow_len', 'pb_brow_thick', 'pb_brow_x', 'pb_brow_gap',
    'pb_blush_x', 'pb_blush_drop',
}
# 表情预设会改动、过渡时会打关键帧的那批参数
EXPR_KEYS = [p[0] for p in FACE_PROPS
             if p[5] in ('eye', 'pupil', 'brow', 'mouth', 'blush') and p[0] not in STYLE_KEYS]


def ensure_face_props(obj, color_hex=None, overwrite=False):
    """在物体上补齐全部 pb_ 参数（已有的值不动）。"""
    for key, default, lo, hi, label, group, subtype in FACE_PROPS:
        if overwrite or key not in obj.keys():
            obj[key] = float(default)
        ui = obj.id_properties_ui(key)
        kw = dict(min=lo, max=hi, soft_min=lo, soft_max=hi, description=label, default=float(default))
        if subtype != 'NONE':
            kw['subtype'] = subtype
        try:
            ui.update(**kw)
        except TypeError:
            kw.pop('subtype', None)
            ui.update(**kw)
    for key, hexv, label in COLOR_PROPS:
        if key == 'pb_color' and color_hex:
            val = hex_to_linear(color_hex)
            obj[key] = list(val)
        elif overwrite or key not in obj.keys():
            obj[key] = list(hex_to_linear(hexv))
        ui = obj.id_properties_ui(key)
        try:
            ui.update(subtype='COLOR', min=0.0, max=1.0, soft_min=0.0, soft_max=1.0, description=label)
        except TypeError:
            ui.update(min=0.0, max=1.0, description=label)
