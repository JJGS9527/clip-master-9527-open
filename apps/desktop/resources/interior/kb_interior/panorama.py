"""Render an eye-level equirectangular view without changing the film's camera or its timeline."""
import base64
import json
from math import atan2, pi
from pathlib import Path
import bpy
from mathutils import Vector
from . import scene


def current(sc):
    cam = sc.camera
    if '重建参数' not in sc or not cam or cam.data.type != 'PERSP':
        raise ValueError('请先切到巡视或室内透视机位，俯视图不能拍全景')
    pos = cam.matrix_world.translation
    front = cam.matrix_world.to_quaternion() @ Vector((0, 0, -1))
    height = json.loads(sc['CAD核查'])['height']
    if not .6 < pos.z < height-.22:
        raise ValueError('请切回室内人眼高度的机位')
    return tuple(pos), atan2(-front.x, front.y)


def render(source, dest, position=None, yaw=None, *, width=4096, samples=64, threads=0,
           device=None, threshold=.012, use_png=False, tile=1024):
    """The temporary scene shares the original objects and world. It has its own camera and no cuts."""
    if not position or yaw is None:
        position, yaw = current(source)
    dest = Path(dest)
    if width%2 or not 512 <= width <= 12288:
        raise ValueError('全景图宽度需为 512 至 12288 范围内的偶数')
    if not 1 <= samples <= 512:
        raise ValueError('全景采样须在 1 至 512 之间')
    ext = '.png' if use_png else '.jpg'
    if dest.suffix.lower() != ext or dest.exists():
        raise ValueError('请使用未占用的 '+ext+' 文件名')
    dest.parent.mkdir(exist_ok=True, parents=True)
    previous = bpy.context.window.scene if bpy.context.window else None
    cam = obj = None
    tmp = bpy.data.scenes.new('临时 · 全景取景')
    try:
        scene.configure(tmp, json.loads(source['重建参数']))
        tmp.world = source.world
        tmp.view_settings.view_transform = source.view_settings.view_transform
        tmp.view_settings.look = source.view_settings.look
        tmp.view_settings.exposure = source.view_settings.exposure
        tmp.view_settings.gamma = source.view_settings.gamma
        for group in source.collection.children:
            tmp.collection.children.link(group)
        for item in source.collection.objects:
            tmp.collection.objects.link(item)
        cam = bpy.data.cameras.new('临时 · 360°')
        cam.type = 'PANO'
        cam.panorama_type = 'EQUIRECTANGULAR'
        cam.clip_start = .018
        cam.clip_end = 100.
        cam.dof.use_dof = False
        obj = bpy.data.objects.new('临时 · 360°', cam)
        obj.location = position
        obj.rotation_euler = (pi/2, 0., yaw)
        tmp.collection.objects.link(obj)
        tmp.camera = obj
        tmp.frame_set(source.frame_current, subframe=source.frame_subframe)
        tmp.render.filepath = str(dest)
        tmp.render.resolution_x = width
        tmp.render.resolution_y = width//2
        tmp.render.resolution_percentage = 100
        tmp.render.pixel_aspect_x = tmp.render.pixel_aspect_y = 1.
        tmp.render.use_motion_blur = False
        tmp.render.use_persistent_data = False
        tmp.render.image_settings.file_format = 'PNG' if use_png else 'JPEG'
        tmp.render.image_settings.color_depth = '8'
        tmp.render.image_settings.quality = 96
        if threads:
            tmp.render.threads_mode = 'FIXED'
            tmp.render.threads = threads
        tmp.cycles.device = device or source.cycles.device
        tmp.cycles.samples = samples
        tmp.cycles.adaptive_threshold = threshold
        tmp.cycles.adaptive_min_samples = min(24, samples)
        tmp.cycles.use_auto_tile = bool(tile)
        if tile:
            tmp.cycles.tile_size = tile
        tmp.cycles.denoising_use_gpu = False
        if bpy.ops.render.render(write_still=True, scene=tmp.name) != {'FINISHED'} or not dest.is_file():
            raise RuntimeError('全景图未完成')
        return {'eye': list(position), 'yaw': yaw, 'frame': tmp.frame_current,
                'width': width, 'samples': samples, 'file': dest.name}
    finally:
        if previous and bpy.context.window and bpy.context.window.scene == tmp:
            bpy.context.window.scene = previous
        if obj:
            bpy.data.objects.remove(obj, do_unlink=True)
        if cam and not cam.users:
            bpy.data.cameras.remove(cam)
        bpy.data.scenes.remove(tmp)


def viewer(path, views, *, title='室内设计', back='', map_image=None):
    """Embed the JPEG data so opening the local HTML needs no server or network permissions."""
    output = Path(path)
    if output.exists():
        raise ValueError('全景看房页已存在')
    data = []
    for view in views:
        row = dict(view)
        source = Path(row.pop('path'))
        if source.suffix.lower() not in ('.jpeg', '.jpg'):
            raise ValueError('查看器需要 JPEG 全景图')
        row['src'] = 'data:image/jpeg;base64,' + base64.b64encode(source.read_bytes()).decode('ascii')
        data.append(row)
    plan = None
    if map_image:
        plan = 'data:image/jpeg;base64,' + base64.b64encode(Path(map_image).read_bytes()).decode('ascii')
    payload = json.dumps(dict(title=title, data=data, back=back, map=plan), ensure_ascii=False, separators=(',', ':'))
    template = Path(__file__).with_name('panorama.html').read_text('utf8')
    output.write_text(template.replace('__INTERIOR_VIEWS__', payload.replace('<', '\\u003c')), 'utf8')
    return output
