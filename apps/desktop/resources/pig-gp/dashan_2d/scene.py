# SPDX-License-Identifier: GPL-3.0-or-later
from math import pi
import bpy
from .rig import armature, BONES, BASE_COUNT
from .views import add_views
from .character import character
from .stage import mountain
from .motion import take

BACKGROUNDS=[('MOUNTAIN','山景 · 横屏','1920 × 1080 无字云海'),
             ('PAPER','白底 · 方形','1080 × 1080 白底线稿'),
             ('ALPHA','透明 · 方形','1080 × 1080 保留角色内部留白'),
             ('VERTICAL','山景 · 竖屏','1080 × 1920 无字山景')]


def get_rig(scene):
    for ob in scene.objects:
        if ob.type=='ARMATURE' and ob.get('dashan_version')==1 and all(ob.pose.bones.get(b[0]) for b in BONES[:BASE_COUNT]):
            return ob
    return None


def framing(scene,background):
    if background not in {k for k,_,_ in BACKGROUNDS}:
        raise ValueError('未知背景')
    cam=next((o for o in scene.objects if o.type=='CAMERA' and o.get('dashan_cam')),None)
    if not cam:
        raise ValueError('缺少猪大山正交相机，请新建场景')
    stage=next((o for o in scene.objects if o.get('dashan_stage')),None)
    tall=background=='VERTICAL'
    landscape=background in {'MOUNTAIN','VERTICAL'}
    if landscape and not stage:
        raise ValueError('缺少山巅线稿，请新建场景')
    scene['dashan_bg']=background
    hill=scene.get('dashan_hill',False)
    if stage:
        stage.hide_render=stage.hide_viewport=not landscape or hill
    for obj in scene.objects:
        if obj.get('dashan_road'):
            obj.hide_render=obj.hide_viewport=not (hill and landscape)
    scene.camera=cam
    wide=background=='MOUNTAIN'
    cam.location=(.30,-16,-2.54) if wide else (2.65,-16,-2.38)
    cam.data.ortho_scale=13.9 if wide else 7.45
    if hill:
        cam.location=(2.26,-16,-2.95)
        cam.data.ortho_scale=12.35 if wide else 6.96
    if tall:
        cam.location=(2.39,-16,-2.94) if hill else (2.60,-16,-2.68)
        cam.data.ortho_scale=9.78
    r=scene.render
    r.resolution_x=1920 if wide else 1080
    r.resolution_y=1920 if tall else 1080
    r.resolution_percentage=100
    r.film_transparent=background=='ALPHA'
    r.image_settings.file_format='PNG'
    r.image_settings.color_mode='RGBA' if r.film_transparent else 'RGB'


def view(ctx,editing=False):
    if not ctx.screen:
        return
    for area in ctx.screen.areas:
        if area.type!='VIEW_3D':
            continue
        space=area.spaces.active
        space.camera=ctx.scene.camera
        space.region_3d.view_perspective='CAMERA'
        space.region_3d.view_camera_zoom=10 if ctx.scene.render.resolution_x>1080 else 8
        space.region_3d.view_camera_offset=(.10,0)
        space.shading.type='SOLID'
        space.shading.light='FLAT'
        space.shading.color_type='MATERIAL'
        space.shading.background_type='WORLD'
        space.overlay.show_overlays=editing
        space.overlay.show_floor=False
        space.overlay.show_axis_x=False
        space.overlay.show_axis_y=False
        space.overlay.show_cursor=False
        space.overlay.show_relationship_lines=False
        space.overlay.show_bones=True
        space.show_region_ui=True


def build(ctx,preset='SHOW',speed=1.,background='MOUNTAIN',new_scene=True):
    if ctx.mode!='OBJECT':
        raise ValueError('请先切换到物体模式')
    previous=ctx.scene
    scene=bpy.data.scenes.new('猪大山 · 线稿动画') if new_scene else previous
    if new_scene:
        ctx.window.scene=scene
    try:
        col=bpy.data.collections.new('猪大山 · 角色与布景')
        scene.collection.children.link(col)
        rig=armature(ctx,col)
        add_views(col,rig,character(col,rig))
        stage=mountain(col)
        stage['dashan_stage']=True
        c=bpy.data.cameras.new('正交取景')
        c.type='ORTHO'
        c.passepartout_alpha=1
        cam=bpy.data.objects.new('猪大山 · 镜头',c)
        cam['dashan_cam']=True
        col.objects.link(cam)
        cam.rotation_euler=(pi/2,0,0)
        scene.render.engine='BLENDER_WORKBENCH'
        scene.display.shading.light='FLAT'
        scene.display.shading.color_type='MATERIAL'
        scene.display.shading.background_type='WORLD'
        scene.display.render_aa='16'
        scene.world=bpy.data.worlds.new('白纸')
        scene.world.color=(1,1,1)
        scene.view_settings.view_transform='Standard'
        scene.render.filepath='//渲染/猪大山-'
        framing(scene,background)
        take(scene,rig,preset,speed)
        if hasattr(scene,'dashan'):
            scene.dashan.motion=preset
            scene.dashan.speed=speed
            scene.dashan.background=background
        view(ctx)
        return scene,rig
    except Exception:
        if new_scene:
            ctx.window.scene=previous
            bpy.data.scenes.remove(scene)
        raise
