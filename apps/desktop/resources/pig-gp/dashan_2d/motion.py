# SPDX-License-Identifier: GPL-3.0-or-later
"""Editable performance takes. No handlers, caches, baked bitmaps or auto-run scripts."""
from math import radians
import bpy
from .ink import UNIT
from .rig import BONES

PRESETS = [('STILL','站姿 · 练习绑定','留出空白时间线'),('IDLE','呼吸与眨眼','四秒循环'),
           ('WAVE','挥手打招呼','三次不同幅度的挥手'),('JUMP','蓄力起跳','蹲下、腾空与落地缓冲'),
           ('SHOW','山巅亮相','挥手、起跳和得意收势')]
PRESETS += [('TURN','转向左侧','从左前方就近转到左侧并停住'),('SIDE','侧身站立','侧身呼吸'),
            ('WALK','侧身走路','四个步行周期'),('RUN','侧身跑步','八个跑步周期'),
            ('TALK','说话与手势','配音前的表演底稿'),
            ('SPIN','原地转一圈','完整展示八个方向后回到起始姿态'),
            ('UPHILL','正面走坡路','正对镜头迈步，山景下坡路随落脚移动，六秒循环')]
LENGTH = {'STILL':48,'IDLE':96,'WAVE':72,'JUMP':64,'SHOW':120,
          'TURN':24,'SPIN':72,'SIDE':72,'WALK':96,'RUN':96,'TALK':120,'UPHILL':144}


def reset(rig):
    for b in rig.pose.bones:
        b.location=(0,0,0)
        b.rotation_euler=(0,0,0)
        b.scale=(1,.075 if b.name in ('Jaw','ProfileJaw') else 1,1)


def pose_key(rig,frame,selected_only=False):
    for b in rig.pose.bones:
        name=b.name
        if selected_only and not b.select:
            continue
        for k in ('location','rotation_euler','scale'):
            b.keyframe_insert(data_path=k,frame=frame,group=name)


def take(scene,rig,preset='SHOW',speed=1.0):
    if preset not in LENGTH or not .5<=speed<=2:
        raise ValueError('请检查动作与速度')
    dur=LENGTH[preset]
    if preset=='UPHILL' and not rig.get('dashan_front'):
        raise ValueError('旧工程缺少迎面步态图层，请点新建猪大山场景')
    if preset in ('TURN','SPIN','SIDE','WALK','RUN') and 'view' not in rig:
        raise ValueError('旧工程缺少侧身图层，请点新建猪大山场景')
    def frame(f):
        return 1+round(f/speed)
    data=rig.animation_data_create()
    if data.action:
        data.action.use_fake_user=True
    act=bpy.data.actions.new('猪大山 · '+dict((a,b) for a,b,c in PRESETS)[preset])
    data.action=act
    act.use_fake_user=True
    reset(rig)
    if 'view' in rig:
        rig['view']=0
    scene.frame_start=1
    scene.frame_end=frame(dur)-1
    scene.render.fps=24
    scene.render.fps_base=1.
    if preset=='UPHILL' or scene.get('dashan_hill'):
        from .scene import framing
        scene['dashan_hill']=preset=='UPHILL'
        if preset=='UPHILL':
            from .forward import animate
            animate(scene,rig)
        framing(scene,scene.get('dashan_bg','MOUNTAIN'))
        if preset=='UPHILL':
            scene.frame_set(1)
            return act
    # Store only animated channels. The ordinary Blender action remains editable.
    def keys(name,prop,axis,values,default=0.):
        bone=rig.pose.bones[name]
        for f,value in [(0,default),*values,(dur,default)]:
            getattr(bone,prop)[axis]=value
            bone.keyframe_insert(data_path=prop,index=axis,frame=frame(f),group=name)
    def turn(name,pairs):
        keys(name,'rotation_euler',2,[(t,radians(a)) for t,a in pairs])
    def move(name,pairs,axis=1):
        keys(name,'location',axis,[(t,y*UNIT) for t,y in pairs])
    def size(name,pairs,axis=1):
        keys(name,'scale',axis,pairs,1.)
    if preset in ('TURN','SPIN','SIDE','WALK','RUN','TALK'):
        from .gait import animate
        animate(scene,rig,preset,speed)
        scene.frame_set(1)
        return act
    if preset=='STILL':
        pose_key(rig,1)
        scene.frame_set(1)
        return act
    wave=preset in {'WAVE','SHOW'}
    jump=preset in {'JUMP','SHOW'}
    base=54 if wave else 0
    def j(*pairs):
        return [(base+t,v) for t,v in pairs] if jump else []
    def w(*pairs):
        return list(pairs) if wave else []
    # Root takes the flight arc. On contact both hooves stay planted while the
    # pelvis travels and ankle-pivoted shins absorb the compression.
    if jump:
        move('Root',j((12,0),(13,0),(15,34),(18,69),(21,85),(22,86),(23,85),
                       (26,69),(29,34),(31,0),(32,0),(36,0)))
        for side,sign in [('R',1),('L',-1)]:
            move('Leg.'+side,j((13,0),(17,4),(22,10 if side=='R' else 5),(28,3),(31,0)))
            turn('Foot.'+side,j((13,0),(19,sign*13),(24,sign*10),(31,0)))
    lift=w((8,3),(13,-6),(20,3),(27,1),(35,4),(42,2),(48,-3),(54,0))
    lift+=j((4,3),(9,-18),(10,-18),(13,5),(17,4),(24,-3),(30,4),
             (31,0),(34,-19),(36,-15),(41,4),(47,-1),(53,0))
    if not wave and not jump:
        lift=[(t,4 if t%48==12 else -1.6) for t in range(12,dur,24)]
    move('Pelvis',lift)
    for side in ['R','L']:
        size('Leg.'+side,[(f,1+y/95) for f,y in lift])
    turn('Spine',w((8,-1),(13,-4),(21,4),(29,2),(36,4),(45,1),(50,-2),(54,0))+
         j((9,4),(14,-3),(23,-1),(30,2),(35,4),(43,-2),(52,0)))
    turn('Head',w((5,-4),(12,6),(20,1),(26,-6),(34,2),(42,-4),(49,5),(54,1))+
         j((7,4),(11,9),(16,-7),(24,-5),(30,-3),(35,8),(42,-7),(51,2),(57,-2))+
         ([(18,-4),(38,3),(64,-3),(82,1)] if preset=='IDLE' else []))
    turn('Arm.L',w((8,0),(13,-8),(17,12),(21,48),(24,55),(29,46),(34,56),
                    (39,45),(44,54),(49,40),(54,8))+
         j((3,0),(9,-7),(16,26),(23,36),(29,19),(34,-5),(41,2),(48,0)))
    turn('Fore.L',w((9,0),(13,14),(17,74),(22,156),(25,168),(30,123),(35,168),
                     (40,124),(45,161),(49,110),(54,18))+
         j((4,0),(10,24),(16,83),(23,101),(29,61),(34,9),(42,0)))
    turn('Hand.L',w((14,0),(21,-8),(26,15),(31,-13),(36,13),(41,-14),(46,9),(54,-4))+
         j((4,0),(15,-12),(23,11),(33,-5),(41,0)))
    turn('Arm.R',w((12,3),(21,-7),(36,-4),(51,0))+
         j((9,3),(15,-19),(24,-28),(32,-8),(37,2),(46,0)))
    # Small lagging arcs on both ears and the loose ends of the bandana.
    for name,factor,lag in [('Ear.L',1,1),('Ear.R',-.85,2),('Tuft',.76,3)]:
        beats=w((8,4),(15,-7),(22,6),(31,-4),(39,5),(48,-5),(54,0)) + \
            j((8,7),(13,-12),(20,6),(26,-3),(32,11),(37,-8),(44,5),(51,-2))
        turn(name,[(f+lag,a*factor) for f,a in beats] or [(14,4),(28,-4),(49,6),(71,-3)])
    turn('Tail',[(k,12 if (k//8)%2 else -10) for k in range(8,dur,8)])
    for part,factor,lag in [('Knot',1,0),('Ribbon',1.6,2)]:
        arcs=w((7,6),(14,-4),(20,9),(28,0),(36,10),(43,-2),(52,4)) + \
            j((5,8),(10,12),(15,-18),(21,-8),(27,16),(33,25),(39,-10),(46,8),(55,1))
        turn(part,[(f+lag,a*factor) for f,a in arcs] or [(8,5),(22,-6),(41,7),(54,-2),(71,9),(86,-4)])
    for side,sign in [('L',1),('R',-1)]:
        blink_frames={'IDLE':[22,72],'WAVE':[10,52],'JUMP':[9,34],'SHOW':[10,49,64,88,111]}[preset]
        size('Eye.'+side,[(t+dt,v) for t in blink_frames for dt,v in [(-2,1),(0,.074),(1,.074),(3,1)]])
        turn('Brow.'+side,[(t,sign*a) for t,a in (w((8,2),(16,10),(24,12),(44,9),(54,1))+
             j((10,-5),(18,10),(26,7),(35,-4),(43,3),(55,-2)) or [(20,6),(39,-3),(68,5)])])
        gaze=w((6,0),(9,4),(17,6),(45,4),(52,0))+j((10,1),(15,5),(26,5),(32,0),(42,2),(50,0))
        move('Pupil.'+side,[(t,v*sign*-1) for t,v in gaze] or [(12,0),(17,-4*sign),(58,-4*sign),(62,0)])
    size('Smile',w((9,.95),(18,1.4),(40,1.32),(51,.91))+j((10,.83),(15,1.25),(25,1.45),(32,1),(42,1.16)))
    size('Snout',[(t,1.05 if (t//12)%2 else .98) for t in range(12,dur,12)])
    scene.frame_set(1)
    return act
