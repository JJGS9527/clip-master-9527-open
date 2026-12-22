"""表情预设。每个预设只写和「平静」不一样的参数，应用时其余表情参数回到默认值。
左 / 右 都指画面左 / 右。
"""

from .props import DEFAULTS, EXPR_KEYS


def _both(d, key, l, r=None):
    d[key + '_L'] = l
    d[key + '_R'] = l if r is None else r
    return d


def _p(**kw):
    out = {}
    for k, v in kw.items():
        if isinstance(v, tuple):
            _both(out, 'pb_' + k, v[0], v[1])
        else:
            out['pb_' + k] = v
    return out


# id: (中文名, 说明, 参数)
EXPRESSIONS = {
    'neutral': ('平静', '睁眼、嘴角微微上扬', _p(mouth_smile=0.3)),
    'smile': ('微笑', '笑眼、闭嘴笑', _p(
        mouth_smile=0.85, mouth_width=0.15, lower_lid=(0.22, 0.22), lid_curve=(0.6, 0.6),
        brow_raise=(0.02, 0.02))),
    'happy': ('开心', '张嘴笑、露舌头', _p(
        mouth_smile=0.75, mouth_open=0.55, mouth_width=0.17, tongue=0.85,
        lower_lid=(0.18, 0.18), lid_curve=(0.5, 0.5), brow_raise=(0.04, 0.04))),
    'laugh': ('大笑', '眯成两道弯、张大嘴、腮红（参考图蓝球）', _p(
        eye_open=(0.0, 0.0), lid_curve=(1.05, 1.05), eye_close_y=0.15,
        brow=0.0, mouth_open=1.0, mouth_smile=0.55, mouth_width=0.27, tongue=1.0, blush=1.0)),
    'surprised': ('惊讶', '眼睛睁圆、眉毛抬高、O 型嘴（参考图绿球）', _p(
        eye_scale=(1.07, 1.07), pupil_size=0.3, look_in=0.12, look_y=0.05,
        brow_raise=(0.07, 0.09), brow_arch=0.55, brow_angle=(-0.12, -0.12),
        mouth_open=0.55, mouth_round=1.0, mouth_smile=0.0, tongue=0.9)),
    'shocked': ('震惊', '眼睛最大、瞳孔缩小、嘴张到最大', _p(
        eye_scale=(1.15, 1.15), pupil_size=0.2, brow_raise=(0.13, 0.13), brow_arch=0.6,
        mouth_open=1.0, mouth_round=1.0, mouth_smile=0.0, tongue=0.6)),
    'angry': ('生气', '压眼皮、皱眉、撇嘴（参考图紫球）', _p(
        eye_open=(0.8, 0.8), lid_angle=(0.5, 0.5), look_y=-0.45, look_in=0.4,
        brow_angle=(0.55, 0.55), brow_raise=(-0.1, -0.1), brow_arch=0.05,
        mouth_smile=-0.75, mouth_width=0.11, mouth_y=None)),
    'smug': ('得意', '半眯眼、斜眼看、坏笑（参考图红球）', _p(
        eye_open=(0.42, 0.42), eye_close_y=-0.18, look_x=-0.62, look_y=-0.25,
        brow_raise=(0.0, 0.02), brow_arch=0.25, brow_angle=(-0.05, 0.05),
        mouth_smile=0.55, mouth_skew=0.55, mouth_width=0.12, pupil_size=0.42)),
    'wink': ('眨眼', '一只眼闭成弯、张嘴笑（参考图黄球）', _p(
        eye_open=(1.0, 0.0), lid_curve=(0.0, 0.95), eye_close_y=0.12, look_x=0.45, look_y=0.05,
        brow_raise=(0.05, -0.01), brow_angle=(-0.1, 0.12),
        mouth_open=0.62, mouth_smile=0.8, mouth_width=0.17, tongue=1.0, mouth_skew=0.15)),
    'sad': ('难过', '眉尾下垂、眼神往下、嘴角向下', _p(
        eye_open=(0.82, 0.82), lid_angle=(-0.38, -0.38), look_y=-0.5,
        brow_angle=(-0.5, -0.5), brow_raise=(0.02, 0.02), brow_arch=0.15,
        mouth_smile=-0.6, mouth_width=0.1)),
    'sleepy': ('犯困', '眼皮耷拉、小嘴', _p(
        eye_open=(0.22, 0.22), eye_close_y=-0.35, lid_curve=(-0.25, -0.25), look_y=-0.3,
        brow_raise=(-0.02, -0.02), brow_arch=0.1,
        mouth_open=0.18, mouth_round=0.8, mouth_smile=0.0, tongue=0.0)),
    'thinking': ('思考', '眼睛往上看、一边眉毛抬起、嘴歪', _p(
        look_x=0.5, look_y=0.6, brow_raise=(-0.02, 0.09), brow_angle=(0.12, -0.15),
        mouth_smile=0.05, mouth_skew=-0.45, mouth_width=0.1)),
    'skeptical': ('怀疑', '一只眼眯着、一边眉毛挑高', _p(
        eye_open=(0.55, 1.0), lid_angle=(0.25, 0.0), brow_raise=(-0.05, 0.11), brow_angle=(0.3, -0.2),
        look_x=0.25, mouth_smile=-0.2, mouth_skew=0.5, mouth_width=0.1)),
    'excited': ('激动', '睁大眼、张嘴大笑、腮红', _p(
        eye_scale=(1.1, 1.1), pupil_size=0.42, brow_raise=(0.08, 0.08), brow_arch=0.5,
        mouth_open=0.85, mouth_smile=0.8, mouth_width=0.22, tongue=1.0, blush=0.8)),
    'shy': ('害羞', '眼神躲开、抿嘴、腮红晕染', _p(
        look_x=-0.55, look_y=-0.45, lower_lid=(0.2, 0.2), lid_curve=(0.4, 0.4),
        brow_angle=(-0.35, -0.35), brow_raise=(0.03, 0.03),
        mouth_smile=0.45, mouth_width=0.08, blush=1.0, blush_soft=1.0)),
    'cool': ('淡定', '眯眼平视、嘴角一边上扬', _p(
        eye_open=(0.55, 0.55), eye_close_y=0.05, lid_angle=(0.12, 0.12), brow_raise=(-0.02, -0.02),
        brow_arch=0.12, mouth_smile=0.35, mouth_skew=0.3, mouth_width=0.11)),
}

for _k, (_n, _d, _v) in EXPRESSIONS.items():
    for _key in list(_v):
        if _v[_key] is None:
            del _v[_key]


def expression_values(expr_id):
    """表情 id -> 全部表情参数的目标值。"""
    vals = {k: DEFAULTS[k] for k in EXPR_KEYS}
    vals.update(EXPRESSIONS[expr_id][2])
    return vals


def expression_items():
    return [(k, v[0], v[1]) for k, v in EXPRESSIONS.items()]
