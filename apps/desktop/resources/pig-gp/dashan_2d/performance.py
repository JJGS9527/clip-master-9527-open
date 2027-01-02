# SPDX-License-Identifier: GPL-3.0-or-later
"""Two editable rigs and a hard-cut camera. No callbacks are needed on playback."""
import bpy
import json
import random
from math import pi, cos, sin, radians
from . import profile, rig, forward
from .profile import dense
from .ink import Pen
from .speech import analyse
from .slope import repeat_motion
from .storyboard import report


def generate(ctx, plan, qa, voice=None, strength=1., speed=1., new=True):
    if ctx.mode != 'OBJECT':
        raise ValueError('请先切换到物体模式')
    if not .15 <= strength <= 2 or not .5 <= speed <= 2:
        raise ValueError('速度或开口幅度超出范围')
    if qa.get('overrun'):
        raise ValueError('配音长于分镜，请按实际语音调整帧数，避免截断句尾')
    previous = ctx.scene
    scene = bpy.data.scenes.new(plan['title']) if new else previous
    if new:
        ctx.window.scene = scene
    try:
        return _build(ctx, scene, plan, qa, voice, strength, speed)
    except Exception:
        if new:
            ctx.window.scene = previous
            bpy.data.scenes.remove(scene)
        raise


def _build(ctx, s, plan, qa, voice, strength, speed):
    N=plan['frames']
    walking = bpy.data.collections.new('前景 · 朝左步行')
    s.collection.children.link(walking)
    r=profile.rig_object(ctx, walking)
    r['dashan_presenter']='walk'
    profile.character(walking, r)
    period = round(profile.CYCLE/speed)
    for f in range(1, period+2):
        profile.walk(r, f, period)
    repeat_motion(r)
    r.select_set(False)
    col=bpy.data.collections.new('前景 · 正面表演')
    s.collection.children.link(col)
    a=rig.armature(ctx,col)
    forward.drawing(col,a)
    if 'dashan_version' in a:
        del a['dashan_version']
    a['dashan_presenter']='front'
    a.location.x=16.
    a.location.z=-.06
    a.name='正面 · 口型、视线与手势'
    r.name='左行 · 口型与步态'
    alpha=plan['format']=='alpha'
    wide=plan['format']=='orange169'
    s.render.engine='BLENDER_WORKBENCH'
    s.display.shading.light='FLAT'
    s.display.shading.color_type='MATERIAL'
    s.display.shading.background_type='WORLD'
    s.display.render_aa='16'
    s.world=bpy.data.worlds.new('橙色纸')
    s.world.color=(1.,.36,.035)
    s.view_settings.view_transform='Standard'
    camdata=bpy.data.cameras.new('正交镜头')
    camdata.type='ORTHO'
    aspect=1. if alpha else 16/9 if wide else 4/3
    camdata.ortho_scale=6.4*aspect
    camdata.passepartout_alpha=1.
    cam=bpy.data.objects.new('分镜 · 机位切换',camdata)
    s.collection.objects.link(cam)
    cam.rotation_euler=(pi/2,0,0)
    cam.location=(2.60,-15.,-2.85)
    s.camera=cam
    s.render.resolution_x=1080 if alpha else 1920 if wide else 1600
    s.render.resolution_y=1080 if wide or alpha else 1200
    s.render.resolution_percentage=100
    s.render.fps=24
    s.render.fps_base=1.
    s.render.image_settings.file_format='PNG'
    s.render.image_settings.color_mode='RGBA'
    s.render.film_transparent=alpha
    s.render.use_sequencer=False
    s.render.filepath='//渲染/猪大山-'
    s.frame_start=1
    s.frame_end=N
    if not alpha:
        ground=Pen(col,'中景 · 脚下地面',depth=.35)
        ground.layer('地面')
        ground.line('M-1000 557 Q0 555 1000 557 Q1700 558 2320 554 L4400 557',2.6,taper=0.)
        ground.finish()
    if voice:
        data=analyse(voice,24,strength)
        data=(data+[(.98,.065)]*N)[:N]
        strip=s.sequence_editor_create().strips.new_sound('人声 · 口型驱动',str(voice),1,1)
        strip.sound.pack()
        strip.show_waveform=True
        strip.frame_final_end=min(strip.frame_final_end,N+1)
    else:
        data=[(.98,.065)]*N
    rand=random.Random(270102)
    swing=[0.]*N;lean=[0.]*N;em=[0.]*N;squint=[1.]*N;glance=[0.]*N;arm=[0.]*N;arm2=[0.]*N
    def motion(target,x,width,strength):
        for off in range(-width,width+1):
            if 0<=x+off<N:target[x+off]+=strength*(.5+.5*cos(pi*off/width))
    b=rand.randint(28,46)
    while b<N-6:
        for j,z in enumerate([.72,.29,.063,.13,.56,.91]):
            squint[b+j]=z
        b+=rand.randint(55,104)
    for i,sc in enumerate(plan['shots'],1):
        start=sc['start']
        end=start+sc['frames']
        role=sc['role']
        s.timeline_markers.new('%02d  %s'%(i,sc['title'][:16]),frame=start+1)
        if i in qa['listen']:
            s.timeline_markers.new('复听 %02d'%i,frame=start+min(5,sc['frames']))
        # Give live interface footage at least half of the composition.
        detail=not alpha and role in ('proof','step','compare')
        height=(8.75 if wide else 10.95) if detail else 6.4
        margin=0. if alpha or role in ('hook','outro') else (
            height*aspect*.282 if detail else (2.6 if wide else 1.34))
        cam.location.x={'walk':2.6-margin,'front':18.26+margin,'clear':34.}[sc['view']]
        cam.location.z=-5.56+.423*height
        camdata.ortho_scale=height*aspect
        cam.keyframe_insert(data_path='location',index=0,frame=start+1)
        cam.keyframe_insert(data_path='location',index=2,frame=start+1)
        camdata.keyframe_insert(data_path='ortho_scale',frame=start+1)
        if 'walkAt' in sc:
            cut=start+sc['walkAt']
            cam.location.x=2.6-margin
            cam.keyframe_insert(data_path='location',index=0,frame=cut+1)
            s.timeline_markers.new('切到左行 %02d'%i,frame=cut+1)
            for j,z in enumerate((.72,.29,.063,.13,.56,.91)):
                if start<=cut-3+j<end:
                    squint[cut-3+j]=z
        motion(lean,start+11,17,2.1*(-1)**i)
        motion(em,start+10,15,1.12)
        ask=role=='question' or '？' in sc['script']
        motion(em,end-9,12,1.3 if ask else -.56)
        motion(lean,end-13,19,3 if ask else -1.7)
        if role=='hook':
            motion(arm,start+15,14,1.05)
            motion(arm2,start+14,17,.45)
            motion(lean,start+14,12,-2.5)
            motion(arm2,end-17,15,1.)
            motion(arm,end-16,17,1.)
        elif role=='outro':
            motion(arm,end-17,23,.93)
            motion(arm2,end-17,23,.76)
            motion(em,end-16,16,1.12)
        elif role in ('proof','promise','step','compare','question'):
            motion(arm2 if i%2 else arm,start+21,19,.86)
            motion(arm if i%2 else arm2,end-26,22,.85)
        for cue in sc['cues']:
            at=cue['frame']
            if at>start:
                s.timeline_markers.new('· '+cue['text'][:17],frame=at+1)
                motion(em,at,9,.65)
                motion(lean,at,9,(-1)**i*1.75)
        for j in range(start+21,end,65):
            motion(glance,j,16,(1 if role in ('proof','question','compare') else -1)*3.2)
    for j,(_,opening) in enumerate(data):
        if j and opening>.72 and data[j-1][1]<=.72:
            motion(swing,j+1,6,.65)
    for ad in (cam.animation_data,camdata.animation_data):
        for fc in ad.action.layers[0].strips[0].channelbag(ad.action_slot).fcurves:
            for k in fc.keyframe_points:k.interpolation='CONSTANT'
    dense(r,'ProfileEye','scale',1,squint)
    dense(r,'ProfileBrow','rotation_euler',2,[radians(-8*em[i]+1.7*sin(i/25)) for i in range(N)])
    dense(r,'ProfileBrow','location',1,[.045*x for x in em])
    for target,prefix in [(a,'Jaw'),(r,'ProfileJaw')]:
        dense(target,prefix,'scale',0,[max(.84,min(1.08,.30+.70*x)) for x,y in data])
        dense(target,prefix,'scale',1,[.075 if y<.08 else min(1.10,y) for x,y in data])
    def channel(name,p,axis,f):
        dense(a,name,p,axis,[f(k) for k in range(N)])
    def rot(name,f):channel(name,'rotation_euler',2,lambda i:radians(f(i)))
    rot('Spine',lambda i:1.08*sin(i/20)-.30*lean[i])
    rot('Head',lambda i:lean[i]-1.3*sin(i/20)+.65*cos(i/9))
    channel('Head','location',1,lambda i:.020*sin(i/8)-.024*swing[i]+.035*em[i])
    channel('Pelvis','location',1,lambda i:.035*sin(i/11)+.019*swing[i])
    rot('Tail',lambda i:11*cos(i/8)+4*sin(i/16))
    rot('Tuft',lambda i:2.9*sin(i/9)+2.1*swing[i])
    rot('Ribbon',lambda i:5.2*sin(i/7)-3.4*sin(i/19))
    rot('Knot',lambda i:1.7*sin(i/12))
    for side,d in forward.SIDES:
        gestures=arm if d==-1 else arm2
        sign=d;eye='Eye.'+side
        rot('Ear.'+side,lambda i:d*(-4.5*em[i]+2*sin(i/13)))
        channel(eye,'scale',1,lambda i:squint[i])
        channel(eye,'location',1,lambda i:-(158-(126 if d<0 else 139))*(1-squint[i])*.01)
        channel('Pupil.'+side,'location',0,lambda i:glance[i]*.01)
        channel('Brow.'+side,'location',1,lambda i:.051*em[i])
        rot('Brow.'+side,lambda i:d*(1.3*sin(i/15)+em[i]*(4.4 if d<0 else 2.8)))
        cuff='MarchCuff.'+side;fist='MarchFist.'+side
        a.pose.bones['MarchSole.'+side].scale.y=.033
        channel(cuff,'location',0,lambda i:.028*sin(i/18)+d*(.052+.24*gestures[i]))
        channel(cuff,'location',1,lambda i:.033*sin(i/10)+.23*gestures[i])
        rot(cuff,lambda i:d*(4.2+13*gestures[i]))
        channel(fist,'location',0,lambda i:d*(-.15+.65*gestures[i])+.05*sin(i/19))
        channel(fist,'location',1,lambda i:.11+.044*cos(i/10)+.96*gestures[i]+.034*swing[i])
        rot(fist,lambda i:d*(1+20*gestures[i]+2*sin(i/12)))
        for k in [0,1]:channel(fist,'scale',k,lambda i:1+.055*gestures[i])
    s.frame_set(1)
    for label,body,prop in [('分镜与复听',report(plan,qa),'dashan_report'),
                            ('分镜.json',json.dumps(plan,ensure_ascii=False,indent=2),'dashan_plan')]:
        doc=bpy.data.texts.new(label)
        doc.write(body)
        doc.use_fake_user=True
        s[prop]=doc.name
    s['dashan_review_count']=len(qa['listen'])
    s['dashan_shots']=len(plan['shots'])
    ctx.view_layer.objects.active=a
    for area in ctx.screen.areas if ctx.screen else []:
        if area.type=='VIEW_3D':
            v=area.spaces.active
            v.region_3d.view_perspective='CAMERA'
            v.shading.type='SOLID'
            v.shading.light='FLAT'
            v.shading.color_type='MATERIAL'
            v.shading.background_type='WORLD'
            v.overlay.show_overlays=False
    return s
