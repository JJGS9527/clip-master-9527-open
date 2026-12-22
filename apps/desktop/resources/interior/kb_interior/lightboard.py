"""One camera, identical exposure, real path-traced captures for every enabled group.
No geometry, render preferences, keyframes, selection or time markers are edited.
"""
import json
import hashlib
from pathlib import Path
import bpy

GROUPS = [
    ('fixturePower', '筒灯与卫浴顶灯', '观察顶灯落在地面与墙边的光斑。'),
    ('covePower', '周边灯槽', '观察挡光边后方的反射光，以及转角与窗帘盒旁的明暗。'),
    ('pendantPower', '餐桌吊灯', '观察吊灯下方、餐具与桌面的亮度。'),
    ('accentPower', '壁灯与局部灯', '观察壁灯上下的光晕、柜下灯和桌边照明。')
]


def groups(source):
    """Find the actual visible lights and matching luminous finishes used by this view."""
    if '重建参数' not in source or source.render.engine != 'CYCLES':
        raise ValueError('请切到已生成的 Cycles 室内设计场景')
    if not source.camera or source.camera.data.type != 'PERSP':
        raise ValueError('请选择巡视或室内透视机位')
    objects = [o for o in source.objects if not o.hide_render]
    mats = {m for o in objects if o.type in ('MESH','CURVE') for m in o.data.materials
            if m and m.get('回路') and '初始亮度' in m}
    channels = []
    for key, name, hint in GROUPS:
        lamps = {o.data for o in objects if o.type=='LIGHT' and o.get('回路')==key and o.data.energy > .000001}
        if not lamps:
            continue
        sockets = []
        for mat in mats:
            if mat['回路']!=key or not mat.node_tree:
                continue
            bs = next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'), None)
            if not bs or bs.inputs['Emission Strength'].is_linked:
                raise ValueError('请先检查手动更改的发光材质 '+mat.name)
            sockets.append(bs.inputs['Emission Strength'])
        channels.append(dict(key=key, name=name, hint=hint, lights=[(lamp, lamp.energy) for lamp in lamps],
                             emitters=[(s, s.default_value) for s in sockets]))
    if not channels:
        raise ValueError('当前没有开启的室内光源，请先选择室内机位并打开灯组')
    return channels


def switch(channels, mask):
    for i,ch in enumerate(channels):
        enabled = mask & (1<<i)
        for lamp, value in ch['lights']:
            lamp.energy = value if enabled else 0.
        for socket, value in ch['emitters']:
            socket.default_value = value if enabled else 0.


def verify(channels, mask):
    for i,ch in enumerate(channels):
        enabled = mask & (1<<i)
        if any(abs(l.energy - (v if enabled else 0.)) > .0001 for l,v in ch['lights']):
            raise ValueError('请检查关键帧或驱动对灯组的影响 '+ch['name'])
        if any(abs(s.default_value - (v if enabled else 0.)) > .0001 for s,v in ch['emitters']):
            raise ValueError('请检查关键帧或驱动对灯罩的影响 '+ch['name'])


def render(sc, folder, width=1280, samples=48, *, tile=960, threads=0, resume=False,
           back='', note='', force_cpu=False, noise=.015):
    """Render all combinations at the current camera and frame. Restore settings even if cancelled."""
    if width % 2 or not 320<=width<=3840 or not 1<=samples<=512:
        raise ValueError('宽度须为 320 至 3840 的偶数，采样为 1 至 512')
    channels = groups(sc)
    count = 1<<len(channels)
    path = Path(folder)
    path.mkdir(parents=True, exist_ok=True)
    r = sc.render
    c = sc.cycles
    im = r.image_settings
    frame, cam = sc.frame_current, sc.camera
    def view():
        return dict(frame=frame, camera=cam.name, pose=[list(row) for row in cam.matrix_world],
                    focal=cam.data.lens, ev=sc.view_settings.exposure, look=sc.view_settings.look,
                    width=width, height=round(width*9/32)*2, samples=samples, threshold=noise,
                    colorspace=sc.view_settings.view_transform, note=note,
                    groups=[dict(key=ch['key'],name=ch['name'],hint=ch['hint'],lamps=len(ch['lights']),
                                 emitters=len(ch['emitters'])) for ch in channels])
    params = view()
    identity = json.dumps([params,sc['重建参数'],sc.get('CAD核查','')],sort_keys=True,ensure_ascii=False)
    signature = hashlib.sha256(identity.encode('utf8')).hexdigest()
    progress = path/'灯组与机位.json'
    if resume and progress.exists():
        manifest = json.loads(progress.read_text('utf8'))
        if manifest['signature']!=signature:
            raise ValueError('续渲目录的取景、设计或参数已变更')
    else:
        if any(path.iterdir()):
            raise ValueError('请选择空文件夹')
        manifest = dict(signature=signature, view=params, states={}, back=back)
        progress.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),'utf8')
    def snapshot(target, attrs):
        return [(target, attr, getattr(target, attr)) for attr in attrs.split()]
    props = (snapshot(r,'filepath resolution_x resolution_y resolution_percentage pixel_aspect_x pixel_aspect_y use_motion_blur use_file_extension use_border use_overwrite use_persistent_data threads_mode threads')+
             snapshot(c,'device samples use_adaptive_sampling adaptive_min_samples adaptive_threshold use_animated_seed use_auto_tile tile_size denoising_use_gpu')+
             snapshot(im,'file_format color_mode color_depth quality'))
    paused = []
    try:
        # Pause only lamp/material actions while rendering this fixed instantaneous state.
        for ch in channels:
            ids={lamp for lamp,_ in ch['lights']} | {s.id_data for s,_ in ch['emitters']}
            for owner in ids:
                data=owner.animation_data
                if data and data.action:
                    paused.append((data,data.action,getattr(data,'action_slot',None)))
                    data.action=None
        r.resolution_x = width
        r.resolution_y = params['height']
        r.resolution_percentage = 100
        r.pixel_aspect_x = r.pixel_aspect_y = 1.
        r.use_motion_blur = False
        r.use_border = False
        r.use_file_extension = True
        r.use_overwrite = True
        r.use_persistent_data = True
        if threads:
            r.threads_mode = 'FIXED'
            r.threads = threads
        if force_cpu:
            c.device = 'CPU'
        c.samples = samples
        c.use_animated_seed = False
        c.use_adaptive_sampling = True
        c.adaptive_min_samples = min(24,samples)
        c.adaptive_threshold = noise
        c.use_auto_tile = bool(tile)
        if tile:
            c.tile_size = tile
        c.denoising_use_gpu = False
        im.file_format = 'JPEG'
        im.color_mode = 'RGB'
        im.color_depth = '8'
        im.quality = 97
        # Start with the original room and the view with all local lights off.
        for mask in [count-1,*range(count-1)]:
            file = path/f'light-{mask:02d}.jpg'
            state = manifest['states'].get(str(mask))
            if state and file.exists() and hashlib.sha256(file.read_bytes()).hexdigest()==state['sha256']:
                continue
            partial = path/'rendering.jpg'
            switch(channels, mask)
            bpy.context.view_layer.update()
            verify(channels, mask)
            r.filepath = str(partial)
            print('LIGHTS',mask,'/',count,flush=True)
            if bpy.ops.render.render(write_still=True,scene=sc.name) != {'FINISHED'}:
                raise RuntimeError('配光对照渲染已停止')
            verify(channels, mask)
            if sc.camera!=cam or sc.frame_current!=frame or abs(sc.view_settings.exposure-params['ev'])>1e-5:
                raise RuntimeError('机位、帧或曝光发生了变化')
            raw = partial.read_bytes()
            if not raw.startswith(b'\xff\xd8') or not raw.endswith(b'\xff\xd9'):
                raise RuntimeError('全帧照片写入失败')
            partial.replace(file)
            manifest['states'][str(mask)] = dict(image=file.name,sha256=hashlib.sha256(raw).hexdigest(),
                      enabled=[g['key'] for i,g in enumerate(channels) if mask&(1<<i)])
            tmp = path/'progress.tmp'
            tmp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),'utf8')
            tmp.replace(progress)
    finally:
        switch(channels,count-1)
        for data,action,slot in reversed(paused):
            data.action=action
            if slot:data.action_slot=slot
        for target,attr,value in props:
            if getattr(target,attr)!=value:
                setattr(target,attr,value)
        bpy.context.view_layer.update()
        verify(channels,count-1)
    return viewer(path)


def viewer(folder):
    folder = Path(folder)
    content=json.loads((folder/'灯组与机位.json').read_text('utf8'))
    count=1<<len(content['view']['groups'])
    if len(content['states']) != count:
        raise ValueError('请先渲染所有组合')
    for i in range(count):
        state=content['states'][str(i)]
        if state['image']!=f'light-{i:02d}.jpg' or hashlib.sha256((folder/state['image']).read_bytes()).hexdigest()!=state['sha256']:
            raise ValueError('配光图片缺失或有变动')
    template=Path(__file__).with_name('lightboard.html').read_text('utf8')
    output=folder/'灯光对照.html'
    payload=json.dumps(content,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
    output.write_text(template.replace('__KB_LIGHT_MANIFEST__',payload),'utf8')
    return output
