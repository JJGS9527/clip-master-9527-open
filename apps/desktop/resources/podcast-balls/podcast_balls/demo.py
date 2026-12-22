"""一键演示：搭棚、按参考图摆五个角色，排一段 10 秒的表情 + MG 动作 + 贴纸。"""

from . import characters, emotes, motion, studio
from .characters import parts


def build_demo(context, fps=30):
    scene = context.scene
    studio.build_studio(context, focus=(0.0, 0.45, 1.4), distance=13.0, height=2.9, lens=55)
    roots = characters.create_reference_lineup(context)
    by = {r['pb_preset']: r for r in roots}
    scene.render.fps = fps
    scene.frame_start, scene.frame_end = 1, 300
    sig = {r['pb_preset']: characters.CHARACTERS[r['pb_preset']]['expr'] for r in roots}

    order = ['red', 'yellow', 'blue', 'green', 'purple']
    for i, key in enumerate(order):
        r = by[key]
        _r, body, ball = parts(r)
        motion.apply_expression(ball, 'neutral', keyframe=False)
        motion.apply_expression(ball, 'neutral', frame=1, transition=0)
        motion.run_action(r, 'pop_in', 2 + i * 5)
        motion.auto_blink(ball, 1, 300, fps=fps, seed=11 + i)
        motion.set_idle(r, True, fps=fps, seed=3 + i)

    def beat(key, f, expr, action=None, emote=None, n=None, s=1.0, elen=40, count=2):
        r = by[key]
        _r, _b, ball = parts(r)
        motion.apply_expression(ball, expr, frame=f, transition=5)
        if action:
            motion.run_action(r, action, f, length=n, strength=s, count=count)
        if emote:
            emotes.pop_emote(context, r, emote, f + 2, length=elen)

    beat('green', 40, 'surprised', 'jolt', 'impact')
    beat('purple', 66, 'angry', 'shake', 'steam', n=26, elen=50)
    beat('yellow', 96, 'wink', 'hop', 'sparkle')
    beat('blue', 120, 'laugh', 'laugh', 'music', n=40, elen=46)
    beat('red', 150, 'smug', 'nod', 'dots', n=24, elen=50)
    beat('green', 175, sig['green'])
    beat('purple', 190, 'skeptical', 'tilt', 'question', elen=40)
    beat('yellow', 205, 'excited', 'hop_turn', 'heart', elen=40)
    for i, key in enumerate(order):
        beat(key, 245 + i * 2, 'happy', 'bounce', n=None, s=0.7, count=2)
    beat('purple', 262, 'angry', None, 'anger', elen=34)
    beat('blue', 262, 'laugh')
    beat('red', 262, 'smug')
    scene.frame_set(1)
    return roots
