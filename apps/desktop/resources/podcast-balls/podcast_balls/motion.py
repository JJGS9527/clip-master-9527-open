"""MG 动作、表情过渡、自动眨眼、待机呼吸。

通道分工（互不打架）：
    身体 location / rotation / scale      MG 动作（弹跳、挤压、摇晃、登场退场）
    身体 delta_scale                       说话时的弹动（对口型写入）+ 待机呼吸（曲线修改器叠加）
    身体 delta_rotation_euler              待机摇摆（噪波修改器）
    球 rotation_euler                      点头、摇头、转头看人、转圈
    球 delta_rotation_euler                待机东张西望（噪波）+ 说话时的点头
    球 pb_*                                表情、对口型、眨眼、视线
"""

import math
import random

from . import keys
from .characters import parts
from .expressions import expression_values
from .props import EXPR_KEYS

D2R = math.pi / 180.0


def _sq(s):
    """体积不变的挤压拉伸：z = s，x、y = 1/sqrt(s)。"""
    w = 1.0 / math.sqrt(max(s, 1e-3))
    return (w, w, s)


# ---------------------------------------------------------------- 表情

def apply_expression(ball, expr_id, frame=None, transition=6, keyframe=True, only_changed=False):
    vals = expression_values(expr_id)
    if not keyframe or frame is None:
        for k, v in vals.items():
            ball[k] = float(v)
        ball['pb_expr'] = expr_id
        return
    f1 = frame + max(transition, 0)
    for k in EXPR_KEYS:
        path = '["%s"]' % k
        cur = keys.current(ball, path, 0, frame)
        tgt = float(vals[k])
        if only_changed and abs(cur - tgt) < 1e-6 and keys.fcurve(ball, path, 0, create=False) is None:
            continue
        if transition > 0:
            keys.key(ball, path, 0, frame, cur, interp='BEZIER')
            keys.clear_range(ball, path, 0, frame + 0.5, f1 - 0.5)
        keys.key(ball, path, 0, f1, tgt, interp='BEZIER')
        ball[k] = tgt
    ball['pb_expr'] = expr_id
    keys.update_all(ball)


def key_face(ball, frame):
    for k in EXPR_KEYS:
        keys.key(ball, '["%s"]' % k, 0, frame, float(ball[k]))
    keys.update_all(ball)


# ---------------------------------------------------------------- MG 动作

def _rest(body, f):
    keys.key_vec(body, 'location', f, (0, 0, 0))
    keys.key_vec(body, 'scale', f, (1, 1, 1))


def act_pop_in(root, body, ball, f, n=14, s=1.0):
    keys.key_vec(body, 'scale', f, (0, 0, 0), interp='BACK', easing='EASE_OUT', back=1.9 * s)
    keys.key_vec(body, 'scale', f + n, (1, 1, 1))
    keys.key(ball, 'rotation_euler', 2, f, -50 * D2R * s, interp='BACK', easing='EASE_OUT', back=1.6)
    keys.key(ball, 'rotation_euler', 2, f + n + 4, 0.0)
    return f + n + 4


def act_pop_out(root, body, ball, f, n=10, s=1.0):
    keys.key_vec(body, 'scale', f, (1, 1, 1), interp='BACK', easing='EASE_IN', back=2.0 * s)
    keys.key_vec(body, 'scale', f + n, (0, 0, 0))
    return f + n


def _hop(body, f, height, s, air):
    """一次完整的跳：蓄力挤压 → 起跳拉伸 → 空中 → 落地挤压 → 回弹。返回结束帧。"""
    keys.key_vec(body, 'scale', f, (1, 1, 1))
    keys.key(body, 'location', 2, f, 0.0)
    keys.key_vec(body, 'scale', f + 4, _sq(1 - 0.2 * s))
    keys.key(body, 'location', 2, f + 4, 0.0, interp='QUAD', easing='EASE_OUT')
    keys.key_vec(body, 'scale', f + 7, _sq(1 + 0.16 * s))
    top = f + 4 + air / 2.0
    keys.key(body, 'location', 2, top, height, interp='QUAD', easing='EASE_IN')
    keys.key_vec(body, 'scale', top, (1, 1, 1))
    land = f + 4 + air
    keys.key_vec(body, 'scale', land - 1, _sq(1 + 0.12 * s))
    keys.key(body, 'location', 2, land, 0.0)
    keys.key_vec(body, 'scale', land + 2, _sq(1 - 0.24 * s))
    keys.key_vec(body, 'scale', land + 6, _sq(1 + 0.06 * s))
    keys.key_vec(body, 'scale', land + 10, (1, 1, 1))
    return land + 10


def act_hop(root, body, ball, f, n=18, s=1.0):
    return _hop(body, f, 0.9 * s, s, max(n - 4, 8))


def act_bounce(root, body, ball, f, n=48, s=1.0, count=3):
    air = 12
    per = 4 + air
    count = max(1, int(count))
    for i in range(count):
        _hop(body, f + i * per, 0.55 * s, s * 0.85, air)
    return f + count * per + 10


def act_shake(root, body, ball, f, n=20, s=1.0):
    amp = 0.07 * s
    keys.key(body, 'location', 0, f, 0.0, interp='LINEAR')
    i = 1
    while 2 * i < n:
        decay = 1.0 - (2.0 * i / n) * 0.6
        keys.key(body, 'location', 0, f + 2 * i, amp * decay * (1 if i % 2 else -1), interp='LINEAR')
        i += 1
    keys.key(body, 'location', 0, f + n, 0.0)
    keys.key_vec(body, 'scale', f, (1, 1, 1))
    keys.key_vec(body, 'scale', f + 3, _sq(0.94))
    keys.key_vec(body, 'scale', f + n - 3, _sq(0.94))
    keys.key_vec(body, 'scale', f + n, (1, 1, 1))
    return f + n


def act_nod(root, body, ball, f, n=20, s=1.0, count=2):
    count = max(1, int(count))
    per = max(n // count, 6)
    keys.key(ball, 'rotation_euler', 0, f, 0.0)
    for i in range(count):
        keys.key(ball, 'rotation_euler', 0, f + i * per + per * 0.45, 16 * D2R * s)
        keys.key(ball, 'rotation_euler', 0, f + (i + 1) * per, -3 * D2R * s if i < count - 1 else 0.0)
    keys.key(ball, 'rotation_euler', 0, f + count * per + 4, 0.0)
    return f + count * per + 4


def act_no(root, body, ball, f, n=24, s=1.0, count=2):
    count = max(1, int(count))
    per = max(n // count, 6)
    keys.key(ball, 'rotation_euler', 2, f, 0.0)
    for i in range(count):
        keys.key(ball, 'rotation_euler', 2, f + i * per + per * 0.25, 22 * D2R * s)
        keys.key(ball, 'rotation_euler', 2, f + i * per + per * 0.75, -22 * D2R * s)
    keys.key(ball, 'rotation_euler', 2, f + count * per, 0.0)
    return f + count * per


def act_wobble(root, body, ball, f, n=36, s=1.0):
    """不倒翁摇摆：以球底为轴左右晃，越晃越小。"""
    keys.key(body, 'rotation_euler', 1, f, 0.0)
    steps = 6
    for i in range(1, steps + 1):
        a = 14 * D2R * s * (1 - (i - 1) / steps) * (1 if i % 2 else -1)
        keys.key(body, 'rotation_euler', 1, f + n * i / (steps + 1), a)
    keys.key(body, 'rotation_euler', 1, f + n, 0.0)
    return f + n


def act_jolt(root, body, ball, f, n=24, s=1.0):
    """吓一跳：猛地拉长弹起，再弹性落回。"""
    keys.key_vec(body, 'scale', f, (1, 1, 1), interp='EXPO', easing='EASE_OUT')
    keys.key(body, 'location', 2, f, 0.0, interp='EXPO', easing='EASE_OUT')
    keys.key_vec(body, 'scale', f + 3, _sq(1 + 0.32 * s), interp='ELASTIC', easing='EASE_OUT', amplitude=0.0, period=5.0)
    keys.key(body, 'location', 2, f + 3, 0.35 * s, interp='BOUNCE', easing='EASE_OUT')
    keys.key_vec(body, 'scale', f + n, (1, 1, 1))
    keys.key(body, 'location', 2, f + n * 0.7, 0.0)
    return f + n


def act_laugh(root, body, ball, f, n=36, s=1.0):
    """笑得发抖：快速小幅挤压 + 往后仰。"""
    keys.key_vec(body, 'scale', f, (1, 1, 1))
    i, t = 0, f + 2
    while t < f + n - 3:
        keys.key_vec(body, 'scale', t, _sq(1 + (0.06 if i % 2 else -0.05) * s))
        t += 3
        i += 1
    keys.key_vec(body, 'scale', f + n, (1, 1, 1))
    keys.key(ball, 'rotation_euler', 0, f, 0.0)
    keys.key(ball, 'rotation_euler', 0, f + 6, -14 * D2R * s)
    keys.key(ball, 'rotation_euler', 0, f + n - 6, -10 * D2R * s)
    keys.key(ball, 'rotation_euler', 0, f + n, 0.0)
    return f + n


def act_spin(root, body, ball, f, n=24, s=1.0):
    cur = keys.current(ball, 'rotation_euler', 2, f)
    keys.key(ball, 'rotation_euler', 2, f, cur, interp='BACK', easing='EASE_IN_OUT', back=1.2)
    keys.key(ball, 'rotation_euler', 2, f + n, cur + 2 * math.pi * (1 if s >= 0 else -1))
    _hop(body, f, 0.35 * abs(s), 0.6, max(n - 8, 8))
    return f + n


def act_lean(root, body, ball, f, n=30, s=1.0):
    """往前凑近（对着镜头）停一会再回来。"""
    keys.key(body, 'rotation_euler', 0, f, 0.0)
    keys.key(body, 'rotation_euler', 0, f + 8, 13 * D2R * s, interp='BACK', easing='EASE_OUT')
    keys.key(body, 'rotation_euler', 0, f + n - 8, 11 * D2R * s)
    keys.key(body, 'rotation_euler', 0, f + n, 0.0)
    return f + n


def act_tilt(root, body, ball, f, n=30, s=1.0):
    """歪头：球自己往一边歪。"""
    keys.key(ball, 'rotation_euler', 1, f, 0.0)
    keys.key(ball, 'rotation_euler', 1, f + 7, 18 * D2R * s, interp='BACK', easing='EASE_OUT')
    keys.key(ball, 'rotation_euler', 1, f + n - 7, 16 * D2R * s)
    keys.key(ball, 'rotation_euler', 1, f + n, 0.0)
    return f + n


def act_slide_in(root, body, ball, f, n=20, s=1.0):
    """从画面左边滑进来（强度取负从右边进），刹车时身体往前甩。"""
    off = -4.0 * s
    keys.key(body, 'location', 0, f, off, interp='EXPO', easing='EASE_OUT')
    keys.key(body, 'location', 0, f + n, 0.0)
    keys.key(body, 'rotation_euler', 1, f, -14 * D2R * math.copysign(1, s))
    keys.key(body, 'rotation_euler', 1, f + n - 4, -8 * D2R * math.copysign(1, s))
    keys.key(body, 'rotation_euler', 1, f + n + 2, 12 * D2R * math.copysign(1, s))
    keys.key(body, 'rotation_euler', 1, f + n + 9, -4 * D2R * math.copysign(1, s))
    keys.key(body, 'rotation_euler', 1, f + n + 15, 0.0)
    return f + n + 15


def act_squash(root, body, ball, f, n=20, s=1.0):
    """被拍扁再弹回。"""
    keys.key_vec(body, 'scale', f, (1, 1, 1), interp='EXPO', easing='EASE_OUT')
    keys.key_vec(body, 'scale', f + 3, _sq(1 - 0.38 * s), interp='ELASTIC', easing='EASE_OUT', amplitude=0.0, period=5.5)
    keys.key_vec(body, 'scale', f + n, (1, 1, 1))
    return f + n


def act_hop_turn(root, body, ball, f, n=26, s=1.0):
    """原地跳起转身半圈回来（兴奋）。"""
    _hop(body, f, 0.7 * s, s, max(n - 10, 10))
    keys.key(ball, 'rotation_euler', 2, f + 4, 0.0, interp='BACK', easing='EASE_OUT')
    keys.key(ball, 'rotation_euler', 2, f + n - 6, 2 * math.pi)
    return f + n


ACTIONS = {
    # id: (中文名, 说明, 函数, 默认时长帧, 是否用次数)
    'pop_in': ('弹出登场', '从 0 放大弹出，带回弹和一点转身', act_pop_in, 14, False),
    'pop_out': ('缩小退场', '先鼓一下再缩没', act_pop_out, 10, False),
    'hop': ('跳一下', '蓄力 → 起跳拉伸 → 落地挤压回弹', act_hop, 18, False),
    'bounce': ('连续弹跳', '原地连跳几下（次数可调）', act_bounce, 48, True),
    'hop_turn': ('跳起转圈', '兴奋地跳起来转一圈', act_hop_turn, 26, False),
    'jolt': ('吓一跳', '猛地拉长弹起，再弹性落回', act_jolt, 24, False),
    'squash': ('被拍扁', '压扁后弹性恢复', act_squash, 20, False),
    'shake': ('气得发抖', '左右快速抖动', act_shake, 20, False),
    'laugh': ('笑得打颤', '快速小幅挤压，头往后仰', act_laugh, 36, False),
    'nod': ('点头', '点头（次数可调）', act_nod, 20, True),
    'no': ('摇头', '摇头（次数可调）', act_no, 24, True),
    'wobble': ('不倒翁摇摆', '以底部为轴左右晃，越晃越小', act_wobble, 36, False),
    'tilt': ('歪头', '往一边歪头停一会', act_tilt, 30, False),
    'lean': ('凑近镜头', '身体往前倾停一会', act_lean, 30, False),
    'spin': ('转一圈', '原地转一圈（强度取负反着转）', act_spin, 24, False),
    'slide_in': ('滑入登场', '从左边滑进来刹车（强度取负从右边）', act_slide_in, 20, False),
}


def run_action(root, action_id, frame, length=None, strength=1.0, count=2):
    root, body, ball = parts(root)
    if root is None:
        return None
    name, desc, fn, default_len, uses_count = ACTIONS[action_id]
    n = int(length or default_len)
    if uses_count:
        end = fn(root, body, ball, frame, n=n, s=strength, count=count)
    else:
        end = fn(root, body, ball, frame, n=n, s=strength)
    keys.update_all(body, ball)
    return end


def clear_motion(root):
    root, body, ball = parts(root)
    for ob, paths in ((body, ('location', 'rotation_euler', 'scale')), (ball, ('rotation_euler',))):
        cb = keys.channelbag(ob, create=False)
        if cb is None:
            continue
        for fc in list(cb.fcurves):
            if fc.data_path in paths:
                cb.fcurves.remove(fc)
    body.location = (0, 0, 0)
    body.rotation_euler = (0, 0, 0)
    body.scale = (1, 1, 1)
    ball.rotation_euler = (0, 0, 0)


# ---------------------------------------------------------------- 自动眨眼

def auto_blink(ball, f0, f1, fps=30, gap=(2.2, 5.0), seed=0, double_chance=0.2, close_frames=2, hold=1):
    path = '["pb_blink"]'
    keys.clear_range(ball, path, 0, f0, f1)
    rnd = random.Random(seed or hash(ball.name) & 0xffff)
    t = f0 + rnd.uniform(0.3, 1.5) * fps
    keys.key(ball, path, 0, f0, 0.0)
    count = 0
    while t < f1 - 8:
        reps = 2 if rnd.random() < double_chance else 1
        for r in range(reps):
            keys.key(ball, path, 0, t, 0.0, interp='QUAD', easing='EASE_IN')
            keys.key(ball, path, 0, t + close_frames, 1.0)
            keys.key(ball, path, 0, t + close_frames + hold, 1.0, interp='QUAD', easing='EASE_OUT')
            keys.key(ball, path, 0, t + close_frames * 2 + hold + 1, 0.0)
            t += close_frames * 2 + hold + 3
            count += 1
        t += rnd.uniform(gap[0], gap[1]) * fps
    keys.update_all(ball)
    return count


# ---------------------------------------------------------------- 待机（曲线修改器，不占关键帧）

def _strip_idle(fc):
    for m in list(fc.modifiers):
        if m.type in ('FNGENERATOR', 'NOISE'):
            fc.modifiers.remove(m)


def set_idle(root, enable=True, strength=1.0, breath_sec=3.2, fps=30, seed=None):
    root, body, ball = parts(root)
    rnd = random.Random(seed if seed is not None else (hash(root.name) & 0xffff))
    chans = [
        (body, 'delta_scale', 0, 1.0), (body, 'delta_scale', 1, 1.0), (body, 'delta_scale', 2, 1.0),
        (body, 'delta_rotation_euler', 1, 0.0), (body, 'delta_rotation_euler', 0, 0.0),
        (ball, 'delta_rotation_euler', 2, 0.0), (ball, 'delta_rotation_euler', 0, 0.0),
    ]
    for ob, path, idx, base in chans:
        fc = keys.fcurve(ob, path, idx)
        if not len(fc.keyframe_points):
            keys.key(ob, path, idx, 1, base)
        _strip_idle(fc)
        if not enable:
            continue
        if path == 'delta_scale':
            m = fc.modifiers.new('FNGENERATOR')
            m.function_type = 'SIN'
            m.use_additive = True
            m.phase_multiplier = 2 * math.pi / (breath_sec * fps)
            m.phase_offset = rnd.uniform(0, 6.28)
            m.amplitude = (0.022 if idx == 2 else -0.011) * strength
        else:
            m = fc.modifiers.new('NOISE')
            m.blend_type = 'ADD'
            m.scale = rnd.uniform(40, 70)
            m.phase = rnd.uniform(0, 100)
            m.depth = 1
            amp = {('delta_rotation_euler', 1, 'body'): 3.0, ('delta_rotation_euler', 0, 'body'): 1.6,
                   ('delta_rotation_euler', 2, 'ball'): 7.0, ('delta_rotation_euler', 0, 'ball'): 3.0}
            role = 'body' if ob is body else 'ball'
            m.strength = amp.get((path, idx, role), 2.0) * D2R * 2 * strength
    # 用 FNGENERATOR 的相位把三个缩放轴对齐，保证体积不变
    if enable:
        ph = None
        for idx in range(3):
            fc = keys.fcurve(body, 'delta_scale', idx)
            for m in fc.modifiers:
                if m.type == 'FNGENERATOR':
                    if ph is None:
                        ph = m.phase_offset
                    m.phase_offset = ph
    root['pb_idle'] = 1 if enable else 0
