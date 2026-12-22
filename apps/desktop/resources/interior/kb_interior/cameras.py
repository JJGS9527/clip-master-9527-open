"""Cameras for a matched before/after reveal, true overhead plan and perspective walkthrough."""
from math import radians, sin, cos, pi
from mathutils import Vector
import bpy
from .model import aim, setting
from . import motion

def camera(g,name,lens=None):
    data=bpy.data.cameras.new(name)
    data.sensor_width=36
    data.clip_start=.026
    data.clip_end=500.
    if lens is None:
        data.type='ORTHO'
    else:
        data.lens=lens
        data.dof.use_dof=g.plan.get('depthOfField',True)
        data.dof.aperture_fstop=setting(g.plan,'aperture',5.6,1.8,32.)
        data.dof.aperture_blades=9
        data.dof.focus_distance=setting(g.plan,'focus',2.12,.28,12.)
    return g.obj(name,data,(0,0,0))

def pose(obj,frame):
    for prop in ('location','rotation_euler'):
        obj.keyframe_insert(prop,frame=frame)

def compose(g,design):
    g.section('镜头 · 改造与实景巡视')
    w,h=g.cad['size']
    plan=g.plan
    sc=g.scene
    eye=setting(plan,'eye',1.565,1.20,1.95)
    def mark(f,cam,name):
        sc.timeline_markers.new(name,frame=f).camera=cam
    over=camera(g,'俯视 · 轴测与平面')
    walk=camera(g,'巡视 · 人眼',setting(plan,'lens',21.,14.,48.))
    route=design['route']
    if g.intro:
        intro=camera(g,'交房 · 同机对比',setting(g.intro,'lens',walk.data.lens,14.,48.))
        for j,v in [(1,g.intro.get('from',route[0])),(g.over-1,g.intro.get('to',route[0]))]:
            aim(intro,(*v[:2],eye),v[2:])
            pose(intro,j)
        mark(1,intro,'交房 · 空房')
        sc.timeline_markers.new('同机位 · 完工',frame=g.swap)
        sc.camera=intro
    else:
        sc.camera=over
    mark(g.over,over,'原图与需求')
    sc.timeline_markers.new('落地 · 完成面',frame=g.finish)
    span=max(w*1.223,(h+.45*g.height)*1.96)
    # The screen plane coincides with XY for the CAD registration frame.
    for f,turn,tilt,mag in [(g.over,-4.,10.,1.01),(g.finish-1,0.,.025,.871),
                             (g.walk-1,4.,11.,.984),(g.back,-5.,14.,1.022),(g.last,0.,4.,.905)]:
        az,el=radians(turn),radians(tilt)
        target=Vector((w/2,h/2,g.height*.53))
        eye_pos=target+(max(w,h)*2+6)*Vector((sin(az)*sin(el),-cos(az)*sin(el),cos(el)))
        aim(over,eye_pos,target)
        over.data.ortho_scale=span*mag
        pose(over,f)
        over.data.keyframe_insert('ortho_scale',frame=f)
    samples=motion.path(route,plan,design['motion']['rounding'])
    for f,(x,y,z,yaw,pitch,roll,meters) in enumerate(samples,g.walk):
        walk.location=(x,y,z)
        walk.rotation_euler=(pi/2+pitch,roll,yaw-pi/2)
        pose(walk,f)
    mark(g.walk,walk,'入户 · 实景巡视')
    mark(g.back,over,'回看 · 完工')
    if 'focusKeys' in plan:
        for time,distance in plan['focusKeys']:
            if not .28<=distance<=24 or not 0<=time<=1:
                raise ValueError("focusKeys 为 [巡视进度 0 到 1, 对焦距离 米]")
            walk.data.dof.focus_distance=distance
            walk.data.dof.keyframe_insert('focus_distance',frame=g.walk+round((g.back-g.walk-1)*time))
    for name,v in plan.get('views',{}).items():
        if len(v)!=7 or not 12<=v[-1]<=95:
            raise ValueError("附加取景应为 [x,y,z,目标x,目标y,目标z,镜头毫米]")
        cam=camera(g,'取景 · '+name,v[-1])
        aim(cam,v[:3],v[3:6])
    return walk
