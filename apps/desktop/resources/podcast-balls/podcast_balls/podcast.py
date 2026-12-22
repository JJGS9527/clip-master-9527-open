"""播客：按配音自动对口型、说话时身体跟着弹、谁说话大家看谁、按说话人自动切机位。

音频用 Blender 自带的 aud 读（wav / mp3 / flac / ogg / m4a / mp4 里的音轨都行），numpy 分析：
    每帧响度（RMS）→ 张嘴幅度；低频能量占比 → 圆嘴（o / u）还是扁嘴（i / e）。
"""

import math
import os
import random

import bpy
from mathutils import Vector

from . import keys, motion
from .characters import all_roots, audio_path, collection, parts
from .studio import look_at

SR = 16000


# ---------------------------------------------------------------- 音频

def load_audio(path):
    import aud
    import numpy as np

    snd = aud.Sound(bpy.path.abspath(path))
    try:
        snd = snd.rechannel(1)
    except Exception:
        pass
    try:
        snd = snd.resample(SR, 2)
    except TypeError:
        snd = snd.resample(SR, True)
    data = np.asarray(snd.data(), dtype=np.float32)
    if data.ndim == 2:
        data = data.mean(axis=1)
    return data, SR


def analyse(path, fps, gain=1.0, gate=0.1, attack=0.8, release=0.5):
    """返回 (张嘴[帧], 圆嘴[帧], 重音[帧])，都在 0..1。"""
    import numpy as np

    x, sr = load_audio(path)
    spf = sr / float(fps)
    n = int(len(x) / spf)
    if n < 2:
        return np.zeros(0), np.zeros(0), np.zeros(0)
    cs = np.concatenate([[0.0], np.cumsum(x.astype(np.float64) ** 2)])
    centers = (np.arange(n) + 0.5) * spf
    half = spf * 0.8
    a = np.clip((centers - half).astype(np.int64), 0, len(x))
    b = np.clip((centers + half).astype(np.int64), 0, len(x))
    rms = np.sqrt(np.maximum(cs[b] - cs[a], 0) / np.maximum(b - a, 1))

    loud = rms[rms > rms.max() * 0.05] if rms.max() > 0 else rms
    ref = np.percentile(loud, 90) if len(loud) else 1.0
    env = rms / max(ref, 1e-6)
    env = np.where(env < gate, 0.0, (env - gate) / (1 - gate))
    env = np.clip(env ** 0.75 * gain, 0, 1)

    # 圆嘴：150-1000Hz 能量占 150-4000Hz 的比例
    win = 512
    idx = np.clip(centers.astype(np.int64) - win // 2, 0, max(len(x) - win, 0))
    frames = np.stack([x[i:i + win] if i + win <= len(x) else np.pad(x[i:], (0, win - len(x[i:]))) for i in idx])
    spec = np.abs(np.fft.rfft(frames * np.hanning(win), axis=1)) ** 2
    freqs = np.fft.rfftfreq(win, 1.0 / sr)
    lo = spec[:, (freqs >= 150) & (freqs < 1000)].sum(axis=1)
    tot = spec[:, (freqs >= 150) & (freqs < 4000)].sum(axis=1) + 1e-9
    rnd = np.clip(((lo / tot) - 0.62) / 0.3, 0, 1)

    o = np.zeros(n)
    r = np.zeros(n)
    for i in range(n):
        prev = o[i - 1] if i else 0.0
        k = attack if env[i] > prev else release
        o[i] = prev + (env[i] - prev) * k
        pr = r[i - 1] if i else 0.0
        r[i] = pr + (rnd[i] - pr) * 0.5
    slow = np.convolve(o, np.ones(9) / 9.0, mode='same')
    accent = np.clip((o - slow) * 3.0, 0, 1)
    return o, r * (o > 0.05), accent


def segments(openness, fps, thresh=0.08, gap=0.35, min_len=0.25):
    on = openness > thresh
    segs = []
    i, n = 0, len(on)
    while i < n:
        if on[i]:
            j = i
            while j < n and on[j]:
                j += 1
            segs.append([i, j])
            i = j
        else:
            i += 1
    merged = []
    for s in segs:
        if merged and s[0] - merged[-1][1] < gap * fps:
            merged[-1][1] = s[1]
        else:
            merged.append(s)
    return [(a, b) for a, b in merged if b - a >= min_len * fps]


# ---------------------------------------------------------------- 对口型

def lipsync(root, path, start, fps, gain=1.0, talk_max=0.9, bounce=1.0, nod=1.0):
    root, body, ball = parts(root)
    o, r, acc = analyse(path, fps, gain=gain)
    n = len(o)
    if not n:
        return o, []
    frames = [start + i for i in range(n)]
    keys.bulk(ball, '["pb_talk"]', 0, frames, [float(v) * talk_max for v in o])
    keys.bulk(ball, '["pb_talk_round"]', 0, frames, [float(v) for v in r])
    if 'pb_breath' in ball:
        # Puff slightly ahead of consonants, relax on open vowels.
        keys.bulk(ball, '["pb_breath"]', 0, frames,
                  [min(1., .65*float(acc[min(i+2,n-1)]) + .28*float(v)) for i,v in enumerate(o)])
    step = 2
    fr2 = frames[::step]
    if bounce > 0:
        sz = [1.0 + 0.045 * bounce * float(v) for v in acc[::step]]
        sx = [1.0 - 0.022 * bounce * float(v) for v in acc[::step]]
        keys.bulk(body, 'delta_scale', 2, fr2, sz, interp='BEZIER')
        keys.bulk(body, 'delta_scale', 0, fr2, sx, interp='BEZIER')
        keys.bulk(body, 'delta_scale', 1, fr2, sx, interp='BEZIER')
    if nod > 0:
        import numpy as np
        sm = np.convolve(acc, np.ones(5) / 5.0, mode='same')
        keys.bulk(ball, 'delta_rotation_euler', 0, fr2, [0.09 * nod * float(v) for v in sm[::step]], interp='BEZIER')
    for f in (start - 1, start + n):
        keys.key(ball, '["pb_talk"]', 0, f, 0.0)
    root['pb_audio_frames'] = n
    return o, segments(o, fps)


def add_sound_strip(scene, root, path, start, channel):
    se = scene.sequence_editor or scene.sequence_editor_create()
    name = '配音 · ' + root.get('pb_name', root.name)
    old = se.strips.get(name) if hasattr(se.strips, 'get') else None
    if old is not None:
        se.strips.remove(old)
    st = se.strips.new_sound(name, bpy.path.abspath(path), channel, int(start))
    return st


# ---------------------------------------------------------------- 看向说话人

def _head(root):
    _r, body, ball = parts(root)
    return root.matrix_world @ Vector((0.0, 0.0, 1.0))


def _yaw_to(root, target):
    m = root.matrix_world.to_3x3().normalized().inverted()
    d = m @ (Vector(target) - _head(root))
    return math.atan2(d.x, -d.y)


def turns_from(envs, fps, hold=0.6, thresh=0.1):
    """几路说话人的张嘴曲线 -> [(起帧, 止帧, 说话人序号或 -1)]，带防抖。"""
    import numpy as np
    if not envs:
        return []
    n = max(len(e) for e in envs)
    E = np.zeros((len(envs), n))
    for i, e in enumerate(envs):
        E[i, :len(e)] = np.convolve(e, np.ones(7) / 7.0, mode='same')
    cur, since, out = -1, 0, []
    quiet = 0
    hold_f = int(hold * fps)
    for f in range(n):
        col = E[:, f]
        best = int(col.argmax())
        loud = col[best] > thresh
        if cur >= 0 and col[cur] > thresh:
            quiet = 0
            if best != cur and col[best] > col[cur] * 1.6 and f - since > hold_f:
                out.append((since, f, cur)); cur, since = best, f
        elif loud:
            quiet = 0
            if best != cur and (f - since > hold_f or cur < 0):
                out.append((since, f, cur)); cur, since = best, f
        else:
            quiet += 1
            if cur >= 0 and quiet > hold_f:
                out.append((since, f - quiet, cur)); cur, since = -1, f - quiet
    out.append((since, n, cur))
    return [(a, b, s) for a, b, s in out if b > a]


def apply_look(context, roots, turns, start, ease=8, amount=0.45, max_turn=0.38):
    """听的人头转向说话人（最多 max_turn 弧度，脸还要对着镜头），剩下的角度交给眼睛；说话人看镜头。"""
    context.view_layer.update()
    cam = context.scene.camera
    cam_pos = cam.matrix_world.translation.copy() if cam else Vector((0, -12, 2))
    end = start + (turns[-1][1] if turns else 0)
    rnd = random.Random(7)
    for i, root in enumerate(roots):
        _r, body, ball = parts(root)
        keys.clear_range(ball, 'rotation_euler', 2, start, end)
        keys.clear_range(ball, '["pb_gaze_x"]', 0, start, end)
        prev = 0.0
        prev_g = 0.0
        keys.key(ball, 'rotation_euler', 2, start, 0.0)
        keys.key(ball, '["pb_gaze_x"]', 0, start, 0.0)
        for a, b, spk in turns:
            if spk == i or spk < 0:
                yaw = _yaw_to(root, cam_pos)
                yaw = max(min(yaw, max_turn), -max_turn)
                head, gaze = yaw, 0.0
            else:
                tgt = _head(roots[spk])
                yaw = _yaw_to(root, tgt)
                head = max(min(yaw * amount, max_turn), -max_turn)
                gaze = max(min((yaw - head) / 0.6, 0.85), -0.85)
            f = start + a + rnd.randint(1, 5)
            if abs(head - prev) > 0.02:
                keys.key(ball, 'rotation_euler', 2, f, prev, interp='BACK', easing='EASE_OUT', back=1.2)
                keys.key(ball, 'rotation_euler', 2, f + ease, head)
                keys.key(ball, '["pb_gaze_x"]', 0, f - 2, prev_g)
                keys.key(ball, '["pb_gaze_x"]', 0, f + 2, gaze)
            prev, prev_g = head, gaze
        keys.update_all(ball)


# ---------------------------------------------------------------- 机位

def closeup_camera(context, root, distance=7.0, lens=50.0, side=0.0, wide=None):
    coll = collection(context)
    name = 'PB 机位 · ' + root.get('pb_name', root.name)
    cam = bpy.data.objects.get(name)
    if cam is None:
        cd = bpy.data.cameras.new(name)
        cam = bpy.data.objects.new(name, cd)
        coll.objects.link(cam)
    cam['pb_role'] = 'camera_close'
    cam.data.lens = lens
    context.view_layer.update()
    head = _head(root)
    if wide is not None:
        d = (wide.matrix_world.translation - head)
    else:
        d = root.matrix_world.to_3x3() @ Vector((0, -1, 0.2))
    d.z = 0.0
    d.normalize()
    perp = Vector((-d.y, d.x, 0.0))
    s = root.matrix_world.to_scale().x
    pos = head + d * distance * s + perp * side * s + Vector((0, 0, 0.45 * s))
    cam.location = pos
    look_at(cam, head + Vector((0, 0, 0.28 * s)))  # 头顶留点空，头顶贴纸才进得了画
    root['pb_cam'] = cam
    return cam


def apply_cuts(context, roots, turns, start, min_shot=1.5, wide_after=3, max_close=8.0):
    scene = context.scene
    fps = scene.render.fps / scene.render.fps_base
    wide = None
    for o in scene.objects:
        if o.get('pb_role') == 'camera_wide':
            wide = o
            break
    if wide is None:
        wide = scene.camera
    for m in list(scene.timeline_markers):
        if m.name.startswith('PB 镜头'):
            scene.timeline_markers.remove(m)
    cams = []
    for i, r in enumerate(roots):
        cams.append(closeup_camera(context, r, side=(0.6 if i % 2 else -0.6), wide=wide))
    shots = [(start, wide)]
    closes = 0
    for a, b, spk in turns:
        f = start + a + 2
        length = (b - a) / fps
        if spk >= 0 and length >= min_shot:
            want = cams[spk]
            closes += 1
            if closes % (wide_after + 1) == 0:
                want = wide
        elif spk < 0 and length > 1.0:
            want = wide
        else:
            continue
        if shots[-1][1] != want and f - shots[-1][0] >= min_shot * fps * 0.6:
            shots.append((f, want))
        if want != wide and length > max_close:
            mid = f + int(length * fps * 0.55)
            shots.append((mid, wide))
    for f, cam in shots:
        mk = scene.timeline_markers.new('PB 镜头 · ' + cam.name.replace('PB ', ''), frame=int(f))
        mk.camera = cam
    scene.camera = wide
    return shots


# ---------------------------------------------------------------- 一键对话

def build_conversation(context, roots=None, start=1, look=True, cuts=True, blink=True, idle=True,
                       strips=True, gain=1.0, bounce=1.0, min_shot=1.5):
    scene = context.scene
    fps = scene.render.fps / scene.render.fps_base
    roots = roots or all_roots(scene)
    context.view_layer.update()  # 刚建的物体 matrix_world 还没算，不更新的话所有人都在原点
    roots = sorted(roots, key=lambda r: r.matrix_world.translation.x)
    envs, report, end = [], [], start
    for ch, r in enumerate(roots):
        path = audio_path(r)
        if path and os.path.exists(bpy.path.abspath(path)):
            o, segs = lipsync(r, path, start, fps, gain=gain, bounce=bounce)
            envs.append(o)
            if strips:
                add_sound_strip(scene, r, path, start, ch + 1)
            end = max(end, start + len(o))
            report.append((r.get('pb_name', r.name), len(o), len(segs)))
        else:
            import numpy as np
            envs.append(np.zeros(1))
    if end <= start:
        return None
    scene.frame_start = start
    scene.frame_end = end + int(fps * 0.5)
    turns = turns_from(envs, fps)
    if look and len(roots) > 1:
        apply_look(context, roots, turns, start)
    if cuts:
        apply_cuts(context, roots, turns, start, min_shot=min_shot)
    for r in roots:
        _r, body, ball = parts(r)
        if blink:
            motion.auto_blink(ball, start, scene.frame_end, fps=fps)
        if idle:
            motion.set_idle(r, True, fps=fps)
    return dict(turns=turns, report=report, end=scene.frame_end)
