# SPDX-License-Identifier: GPL-3.0-or-later
"""A travelling camera on a ridge. One depth unit equals one planted step."""
from math import sin,cos
from random import Random
import bpy
from .ink import Pen,path,oval,xyz
from .stage import mountain

PERIOD=12
EDGE=333


def height(scale):
    # Convex crest, with more visible slope near the camera.
    return 295+130*scale+125*scale*scale


def project(z):
    scale=1/(1+.149*max(-3.42,z))
    return scale,height(scale)


def crown(x):
    return 21*(x/EDGE)**2


def ridge(collection):
    p=Pen(collection,'山路 · 坡顶与路肩',depth=.88)
    p.layer('坡顶')
    line='M-526 479 C-451 407 -395 421 -350 409 Q-318 398 -285 405 C-263 401 -220 383 -171 385 Q-63 350 11 359 Q104 324 224 328 Q372 326 477 357 C552 359 631 379 708 390 Q751 401 779 398 Q892 416 937 467'
    p.clear(line+' L946 972 L-526 972')
    p.line(line,2.8)
    p.layer('路肩')
    for d in (-1,1):
        for j in range(2):
            pts=[]
            for i in range(202):
                s=.239+i*.01
                x=EDGE*s+sin(i*.24)*2.8*s+sin(i*.71)*1.1*s+sin(i*.105)*4*s
                if j:
                    x+=12*s+3*sin(i*.13)
                pts.append((226+d*x,height(s)+crown(EDGE)*s))
            p.line(pts,3.1 if not j else 1.3,taper=.78)
        for i in range(8):
            x=226+d*(169+65*i)
            y=347+12*i+2*i*i
            p.line([(x+d*j,y+sin(j/32+i)*4+j*.16) for j in range(0,101,3)],1.5,taper=.98)
    return p.finish()


def strip(col,n):
    """Draw a modular strip near the origin, in ground-space coordinates."""
    p=Pen(col,'山路 · 草石 %02d'%(n+1))
    rng=Random(3827+n)
    def place(x,k,mirror=1):
        return lambda s:[(x+u*mirror*k,crown(x)+v*k) for u,v in path(s)]
    def rock(x,k,d):
        t=place(x,k,d)
        w=k**.42
        if (n+int(d<0))%2:
            p.shape(t('M-42 -2 L-34 -13 Q-24 -22 -11 -23 L13 -26 Q23 -25 26 -19 L35 -14 L41 -3 Q24 2 15 -1 L0 3 L-36 2'),2.55*w)
            p.line(t('M-32 -12 Q-10 -11 17 -23'),1.7*w)
            p.line(t('M4 1 Q8 -6 25 -14'),1.6*w)
            p.shape(t('M45 3 Q49 -6 56 -4 Q61 -4 63 2 Q54 4 45 3'),2*w)
        else:
            p.shape(t('M-36 0 Q-26 -32 -17 -35 Q-2 -43 12 -40 L31 -25 L43 -3 Q8 5 -36 0'),2.5*w)
            p.line(t('M-20 -30 Q-11 -32 9 -39'),1.7*w)
            p.line(t('M-1 0 L8 -18 L16 -21 L20 -32'),1.55*w)
        p.line(t('M-58 4 Q-21 1 65 3'),1.6*w)
    def grass(x,k,d):
        t=place(x,k,d)
        s='M-29 -3 Q-16 -5 -9 -1 Q-10 -12 -24 -20 Q-8 -16 -4 -10 Q-6 -24 -11 -32 Q3 -19 3 -10 Q7 -32 19 -38 Q10 -24 9 -9 Q20 -22 32 -20 Q20 -17 15 -3 Q20 -6 34 -4'
        p.clear(t(s))
        p.line(t(s),2.6*k)
        p.line(t('M-17 0 Q-8 -3 15 1 Q24 -1 31 0'),2.5*k)
    p.layer('土坡 · 车辙与细纹')
    for d in (-1,1):
        for j in range(3):
            x=d*rng.uniform(18,315)
            y=crown(x)+rng.uniform(-16,12)
            w=rng.uniform(12,40)
            p.line([(x+w*(i/8-1),y-.9*sin(i*.22)+(i-8)*d*.075) for i in range(17)],
                   1.42 if j else 2.2,taper=.96)
        x=d*rng.uniform(222,303)
        if (n+(d==1))%3==0:
            rock(x,rng.uniform(.42,.88),d)
        elif (n+(d==1))%2==0:
            p.shape(oval(x,crown(x),9,2.6),1.8)
        if (n+(d==1))%4==0:
            rock(d*151,.4,-d)
        elif (n+3*(d==1))%6==0:
            p.line([(d*(40+i*4),7+.026*(i-8)**2) for i in range(18)],1.95,taper=.97)
            p.line([(d*(67+i*3),12+.07*(i-4)**2) for i in range(11)],1.55,taper=.95)
    p.layer('石堆与野草')
    for d in (-1,1):
        # Outer bank, stones and fine tufts alternate on the two verges.
        base=n+int(d>0)*5
        if base%6==0:
            rock(d*rng.uniform(530,600),rng.uniform(2,2.8),d)
        elif base%4==1:
            grass(d*510,1.45,-d)
        if base%6==2:
            rock(d*402,1.28,d)
        if base%3!=1:
            grass(d*rng.uniform(338,369),rng.uniform(.65,1.23),d if base%2 else -d)
        if base%3==1:
            grass(d*438,rng.uniform(.6,1.13),-d)
    return p.finish()


def setup(scene):
    if scene.get('dashan_road_built') and any(o.get('dashan_road') for o in scene.objects):
        return
    col=bpy.data.collections.new('坡路 · 循环布景')
    scene.collection.children.link(col)
    mountain(col,True)
    ridge(col)
    for index in range(PERIOD):
        original=strip(col,index)
        for cycle in (-1,0,1):
            obj=original if cycle==0 else original.copy()
            if cycle:
                col.objects.link(obj)
            obj['depth_steps']=index+cycle*PERIOD-4
    for ob in col.objects:
        ob['dashan_road']=True
    scene['dashan_road_built']=True


def repeat_motion(ob):
    """Keep walking and tracking if a voice strip or an editor extends the range."""
    ad=ob.animation_data
    for layer in ad.action.layers:
        for strip in layer.strips:
            bag=strip.channelbag(ad.action_slot)
            if not bag:
                continue
            for curve in bag.fcurves:
                if len(curve.keyframe_points)>1:
                    curve.modifiers.new('CYCLES')


def animate(scene):
    setup(scene)
    length=scene.frame_end
    for ob in scene.objects:
        if 'depth_steps' not in ob or not ob.get('dashan_road'):
            continue
        if ob.animation_data and ob.animation_data.action:
            # Replace only our modular object's active motion, never other user actions.
            ob.animation_data.action=None
        z0=ob['depth_steps']
        for frame in range(1,length+2):
            z=z0+PERIOD*(frame-1)/length
            s,y=project(z)
            # Let distant detail vanish under the silhouette, well before wrap.
            weight=min(1.,max(.00001,(19-z)/5))
            ob.location=xyz(226,y,.4+.016*z)
            ob.scale=(s*weight,1.,s*weight)
            for axis in (1,2):
                ob.keyframe_insert(data_path='location',index=axis,frame=frame)
            for axis in (0,2):
                ob.keyframe_insert(data_path='scale',index=axis,frame=frame)
        repeat_motion(ob)
