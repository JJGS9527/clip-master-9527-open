"""播客表情球：参考图里那种彩色表情球角色，表情用代码画在球上，带 MG 动作、情绪贴纸和播客对口型。

入口：三维视图侧栏（N）→「播客球」。
"""

if 'ui' in locals():
    import importlib
    from . import sdf, props, face, expressions, characters, studio, keys, motion, emotes, podcast, demo
    for _m in (sdf, props, face, expressions, characters, studio, keys, motion, emotes, podcast, demo, ui):
        importlib.reload(_m)

from . import ui  # noqa: E402


def register():
    ui.register()


def unregister():
    ui.unregister()
