"""剪辑高手9527 × Ice Cube Studio：后台 Blender 里搭场景（blender -b --factory-startup --python ics_scene.py -- job.json）。

不起插件的桥接和窗口：直接启用插件、调它 Studio.api 里的函数 —— 搭场景、写表演时间线、写运镜、设渲染参数、存一份渲染用 .blend。
之后由剪辑软件分段起 blender -b <blend> --python render_worker.py -a 出 PNG 序列帧。
"""

import json
import sys
import traceback

import addon_utils
import bpy


def enable_ice_cube():
    for mod in addon_utils.modules(refresh=True):
        name = mod.__name__
        if name == "ice_cube_rig" or name.endswith(".ice_cube_rig"):
            if name not in bpy.context.preferences.addons:
                bpy.ops.preferences.addon_enable(module=name)
            return name
    return None


def apply_look(look):
    """画面明暗：色彩管理（view_transform / look / exposure）+ 三点光和环境光整体乘一个系数。
    插件默认 Standard + 450W 主光：浅色皮肤（白发、粉肤）直接顶到纯白、没有明暗。在 build_scene 之后改，插件本身不动。"""
    sc = bpy.context.scene
    vs = sc.view_settings
    vt = look.get("view_transform")
    if vt:
        try:
            vs.view_transform = vt
        except TypeError:
            print("ICS_SCENE_LOOK 不认识的 view_transform", vt, flush=True)
    lk = look.get("look")
    if lk:
        try:
            vs.look = lk
        except TypeError:
            print("ICS_SCENE_LOOK 不认识的 look", lk, flush=True)
    if look.get("exposure") is not None:
        vs.exposure = float(look["exposure"])
    k = float(look.get("light", 1.0))
    if abs(k - 1.0) > 1e-6:
        for name in ("ICS_Key", "ICS_Fill", "ICS_Rim"):
            ob = bpy.data.objects.get(name)
            if ob is not None and ob.type == 'LIGHT':
                ob.data.energy *= k
        world = sc.world
        if world and world.node_tree:
            bg = world.node_tree.nodes.get("Background")
            if bg:
                bg.inputs[1].default_value *= k
    print("ICS_SCENE_LOOK", json.dumps({"view_transform": vs.view_transform, "look": vs.look, "exposure": vs.exposure, "light": k}), flush=True)


def main():
    job = json.load(open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8"))
    name = enable_ice_cube()
    if not name:
        print("ICS_SCENE_FAIL 找不到 Ice Cube 插件（Blender 扩展里没有 ice_cube_rig）", flush=True)
        sys.exit(4)
    api = __import__(name + ".Studio.api", fromlist=["api"])
    print("ICS_SCENE_ADDON", name, flush=True)
    res = api.build_scene(job["scene"])
    print("ICS_SCENE_BUILT", json.dumps({"characters": [c["id"] for c in res.get("characters", [])]}), flush=True)
    apply_look(job.get("look") or {})
    t = api.apply_timeline({"path": job["timeline"]})
    print("ICS_SCENE_TIMELINE", t.get("frame_start"), t.get("frame_end"), flush=True)
    c = api.apply_camera({"path": job["camera"]})
    print("ICS_SCENE_CAMERA", json.dumps(c), flush=True)
    r = api.apply_render(job["render"])
    print("ICS_SCENE_RENDER", json.dumps(r), flush=True)
    api.save_copy({"path": job["blend"]})
    print("ICS_SCENE_OK", flush=True)


try:
    main()
except Exception as e:  # noqa: BLE001
    traceback.print_exc()
    print("ICS_SCENE_FAIL " + str(e).replace("\n", " ")[:300], flush=True)
    sys.exit(2)
