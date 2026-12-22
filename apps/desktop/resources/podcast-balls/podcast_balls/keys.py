"""关键帧工具（Blender 4.4+ 分层动作 / 槽位 API，5.x 已经没有 action.fcurves）。"""

import bpy

try:
    from bpy_extras import anim_utils
except ImportError:  # pragma: no cover
    anim_utils = None


def channelbag(id_, create=True):
    adt = id_.animation_data
    if adt is None:
        if not create:
            return None
        adt = id_.animation_data_create()
    act = adt.action
    if act is None:
        if not create:
            return None
        act = bpy.data.actions.new(id_.name + ' · 动画')
        adt.action = act
    slot = getattr(adt, 'action_slot', None)
    if slot is None:
        if not create:
            return None
        slot = None
        if anim_utils is not None and hasattr(anim_utils, 'action_get_first_suitable_slot'):
            slot = anim_utils.action_get_first_suitable_slot(act, id_.id_type)
        if slot is None:
            slot = act.slots.new(id_type=id_.id_type, name=id_.name)
        adt.action_slot = slot
    if create:
        return anim_utils.action_ensure_channelbag_for_slot(act, slot)
    return anim_utils.action_get_channelbag_for_slot(act, slot)


def fcurve(id_, path, index=0, create=True):
    cb = channelbag(id_, create=create)
    if cb is None:
        return None
    fc = cb.fcurves.find(path, index=index)
    if fc is None and create:
        fc = cb.fcurves.new(path, index=index)
    return fc


def fcurves(id_):
    cb = channelbag(id_, create=False)
    return list(cb.fcurves) if cb is not None else []


def current(id_, path, index, frame):
    """某帧上的值：有曲线就按曲线算，没有就读属性当前值。"""
    fc = fcurve(id_, path, index, create=False)
    if fc is not None and (len(fc.keyframe_points) or len(fc.modifiers)):
        return fc.evaluate(frame)
    val = id_.path_resolve(path)
    try:
        return float(val[index])
    except TypeError:
        return float(val)


def key(id_, path, index, frame, value, interp='BEZIER', easing='AUTO', handle='AUTO_CLAMPED', **extra):
    fc = fcurve(id_, path, index)
    # 注意：options 里的 'REPLACE' 是「只替换、不新增」，这里不能加
    kp = fc.keyframe_points.insert(frame, float(value), options={'FAST'})
    kp.interpolation = interp
    kp.easing = easing
    kp.handle_left_type = handle
    kp.handle_right_type = handle
    for k, v in extra.items():
        setattr(kp, k, v)
    return kp


def key_vec(id_, path, frame, values, **kw):
    out = []
    for i, v in enumerate(values):
        if v is None:
            continue
        out.append(key(id_, path, i, frame, v, **kw))
    return out


def clear_range(id_, path, index, f0, f1):
    fc = fcurve(id_, path, index, create=False)
    if fc is None:
        return
    pts = fc.keyframe_points
    for i in range(len(pts) - 1, -1, -1):
        if f0 - 1e-4 <= pts[i].co[0] <= f1 + 1e-4:
            pts.remove(pts[i], fast=True)
    fc.update()


def bulk(id_, path, index, frames, values, interp='LINEAR', clear=True):
    """一次写入很多关键帧（对口型用），比逐个 insert 快得多。"""
    if not frames:
        return None
    fc = fcurve(id_, path, index)
    if clear:
        clear_range(id_, path, index, frames[0], frames[-1])
    pts = fc.keyframe_points
    n0 = len(pts)
    pts.add(len(frames))
    co = []
    for f, v in zip(frames, values):
        co += [float(f), float(v)]
    flat = [0.0] * (2 * len(pts))
    pts.foreach_get('co', flat)
    flat[2 * n0:] = co
    pts.foreach_set('co', flat)
    kf_props = bpy.types.Keyframe.bl_rna.properties
    for prop, ident in (('interpolation', interp), ('handle_left_type', 'AUTO_CLAMPED'),
                        ('handle_right_type', 'AUTO_CLAMPED')):
        val = kf_props[prop].enum_items[ident].value
        arr = [0] * len(pts)
        pts.foreach_get(prop, arr)
        for i in range(n0, len(pts)):
            arr[i] = val
        pts.foreach_set(prop, arr)
    fc.update()
    return fc


def update_all(*ids):
    for id_ in ids:
        for fc in fcurves(id_):
            fc.update()
