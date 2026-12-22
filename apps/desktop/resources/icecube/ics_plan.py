"""剪辑高手9527 × Ice Cube Studio：表演规划（默认用 Blender 自带的 Python 跑，PYTHONPATH 带上随包的 pypinyin；
复用插件 studio_gui 里的表演 / 运镜代码）。

输入（job.json，UTF-8）：
  addon_dir   插件目录（ice_cube-master，里面有 Studio/ 和 studio_gui/）
  work_dir    工作目录（写 project.json / timeline.json / camera.json）
  audio_wav   配音（48k 16bit PCM 单声道 WAV，剪辑软件的 TTS 产物转好的）
  text        配音文案（整段）
  words       [{word, startMs, endMs}]  剪辑软件转写出来的词级时间（音频内时间）
  fps, orientation(landscape/portrait/square), resolution [w,h]
  gender(male/female), posture(stand/sit), camera(fixed/calm/dynamic/vlog), shot(medium/close/...)
  mouth_scale 口型幅度（默认 1 = 插件原样；剪辑软件默认传 0.55），mouth_narrow 小于 1 时嘴再往里收（默认 true）
输出：timeline.json、camera.json，stdout 打一行 ICS_PLAN_OK <json>。
不用插件里的 TTS / 转写 / 大模型：配音和时间戳都来自剪辑软件，表演和运镜用插件的规则版。
"""

import json
import os
import sys
import wave


def stub_httpx():
    """插件的 llm.py 顶上 import httpx（大模型规划才用）。规则版规划用不上：没装就塞个空模块，
    这样 Blender 自带的 Python（有 numpy、没有 httpx）也能直接跑规划。"""
    try:
        import httpx  # noqa: F401
    except ImportError:
        import types

        mod = types.ModuleType("httpx")

        def _off(*_a, **_k):
            raise RuntimeError("httpx 没装：剪辑软件只用规则版表演规划")

        mod.Client = mod.Timeout = _off
        sys.modules["httpx"] = mod


def main():
    job = json.load(open(sys.argv[1], encoding="utf-8"))
    stub_httpx()
    gui = os.path.join(job["addon_dir"], "studio_gui")
    sys.path.insert(0, gui)
    from app.project import Project, new_character  # noqa: E402
    from app.performance import planner, timeline  # noqa: E402
    from app.camera import planner as CP  # noqa: E402
    from app.services.asr import PUNCT, spread_chars  # noqa: E402

    work = job["work_dir"]
    os.makedirs(work, exist_ok=True)
    with wave.open(job["audio_wav"], "rb") as w:
        duration = w.getnframes() / float(w.getframerate())
    fps = int(job.get("fps", 30))
    gender = job.get("gender", "female")
    proj = Project(work, __import__("app.project", fromlist=["default_data"]).default_data("ics"))
    proj.ensure_dirs()
    m = proj.mode
    m["type"] = "single"
    m["orientation"] = job.get("orientation", "landscape")
    m["posture"] = job.get("posture", "stand")
    proj.data["characters"] = [new_character("A", job.get("name") or "主播", gender=gender)]
    text = (job.get("text") or "").strip() or "".join(w["word"] for w in job["words"])
    line = {"id": "L0001", "speaker": "A", "text": text, "emotion": job.get("emotion") or "auto",
            "action": "auto", "pause": 0.35, "note": ""}
    proj.data["script"] = [line]
    proj.data["audio"].update({"master": job["audio_wav"], "duration": duration, "offsets": {"L0001": 0.0},
                               "lines": {"L0001": {"duration": duration, "file": job["audio_wav"]}}})
    proj.data["render"]["fps"] = fps
    proj.data["render"]["resolution"] = list(job.get("resolution") or [1920, 1080])
    proj.save()

    # 剪辑软件的词级时间 → 插件要的逐字时间（秒）
    words = []
    for w in job["words"]:
        t = str(w.get("word", "")).strip()
        if not t or all(c in PUNCT for c in t):
            continue
        s = max(0.0, float(w["startMs"]) / 1000.0)
        e = max(s + 0.02, float(w["endMs"]) / 1000.0)
        pieces = [{"text": t, "start": s, "end": e}] if t.isascii() else spread_chars(t, s, e)
        for p in pieces:
            words.append({"line": "L0001", "speaker": "A", "text": p["text"], "start": round(p["start"], 3),
                          "end": round(p["end"], 3)})
    words_doc = {"engine": "kb", "language": "Chinese", "words": words,
                 "lines": {"L0001": {"offset": 0.0, "duration": duration, "count": len(words)}}}
    json.dump(words_doc, open(os.path.join(work, "align", "words.json"), "w", encoding="utf-8"), ensure_ascii=False)

    # 口型幅度：插件默认 1.0 是照着夸张卡通调的（「a」几乎张满、嘴角拉到脸边），口播正常说话偏大。
    # mouth_scale 同时缩开口（插件的 lip_strength）和口型带来的嘴宽（直接缩视位表里的 mouth_wide，只影响本进程）。
    mouth = float(job.get("mouth_scale", 1.0))
    mouth = max(0.2, min(1.5, mouth))
    if abs(mouth - 1.0) > 1e-3:
        from app.performance import library as LIB, phonemes  # noqa: E402
        wide = max(0.3, min(1.2, mouth))
        # 小于 1 时说话的嘴再往里收一点（嘴角别拉到脸边）：0.5 → -0.15
        narrow = -0.3 * max(0.0, 1.0 - mouth) if job.get("mouth_narrow", True) else 0.0
        for v in phonemes.VISEMES.values():
            v["mouth_wide"] = v["mouth_wide"] * wide + narrow
        # 表情（开心、微笑…）叠到嘴宽上的那一份也一起缩
        LIB.EXPR_WIDE_GAIN = LIB.EXPR_WIDE_GAIN * wide
    settings = {"seed": int(job.get("seed", 7)), "lip_strength": mouth}
    plan = planner.rule_plan(proj, words, settings)
    tl = timeline.build(proj, words_doc, plan, settings, fps)
    timeline.save(tl, os.path.join(work, "timeline.json"))

    style = job.get("camera", "fixed")
    shot = job.get("shot") or None
    cam = CP.rule_plan(proj, plan, style, fixed_type=shot) if style != "fixed" else CP.fixed_plan(proj, shot)
    follow = CP.default_follow(style)
    fr = job.get("framing") or {}
    framing = {k2: fr[k1] for k1, k2 in (("zoom", "zoom"), ("offsetX", "offset_x"), ("offsetY", "offset_y"), ("tilt", "height"))
               if isinstance(fr.get(k1), (int, float))}
    try:
        data = CP.to_blender(cam, fps, duration, 0.0, follow, CP.tracks_from_timeline(tl), framing)
    except TypeError:  # 旧版插件没有构图参数
        data = CP.to_blender(cam, fps, duration, 0.0, follow, CP.tracks_from_timeline(tl))
        if framing:
            data["framing"] = framing
    json.dump(data, open(os.path.join(work, "camera.json"), "w", encoding="utf-8"), ensure_ascii=False)
    out = {"duration": duration, "frames": tl["frame_end"], "words": len(words), "shots": len(cam["shots"]),
           "emotion": plan[0]["emotion"] if plan else "", "gestures": [g["name"] for g in (plan[0]["gestures"] if plan else [])]}
    print("ICS_PLAN_OK " + json.dumps(out, ensure_ascii=False), flush=True)


try:
    main()
except Exception as e:  # noqa: BLE001
    import traceback
    traceback.print_exc()
    print("ICS_PLAN_FAIL " + str(e), flush=True)
    sys.exit(2)
