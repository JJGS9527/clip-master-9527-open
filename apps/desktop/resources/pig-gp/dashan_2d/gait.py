# SPDX-License-Identifier: GPL-3.0-or-later
"""Planar two-link leg solve with foot contacts, recovery and secondary overlap."""
from math import sin,cos,pi,atan2,hypot,acos,radians,degrees
from .views import FRONT3,SIDE,REAR3,BACK,FRONT,PASS_A,PASS_B


def key(rig,bone,prop,axis,f,value):
    b=rig.pose.bones.get(bone)
    if b is not None:
        getattr(b,prop)[axis]=value
        b.keyframe_insert(data_path=prop,index=axis,frame=f,group=bone)


def turn(rig,bone,f,angle):
    key(rig,bone,'rotation_euler',2,f,radians(angle))


def expose(rig,f,index,reverse=False):
    if 'view' not in rig:
        return
    rig['view']=index
    rig.keyframe_insert(data_path='["view"]',frame=f,group='朝向')
    key(rig,'Root','scale',0,f,-1 if reverse else 1)


def step_curves(rig):
    ad=rig.animation_data
    for layer in ad.action.layers:
        for strip in layer.strips:
            bag=strip.channelbag(ad.action_slot)
            if not bag:
                continue
            for fc in bag.fcurves:
                if fc.data_path=='["view"]' or (fc.data_path=='pose.bones["Root"].scale' and fc.array_index==0):
                    for pt in fc.keyframe_points:
                        pt.interpolation='CONSTANT'


def pivot(rig,first,length):
    """Face the adjacent left profile and hold. Never mirror or pass through the back."""
    def f(t):
        return first+round(length*t)
    expose(rig,first,FRONT3)
    if rig.get('dashan_pivot'):
        expose(rig,f(.35),PASS_A)
        expose(rig,f(.47),PASS_B)
    expose(rig,f(.60),SIDE)
    for t,head,lean,drop,cloth in [
        (0,0,0,0,0),(.22,-3,-2,-.055,-2),(.36,4,2,-.09,-5),
        (.47,7,5,-.038,-9),(.6,1,4,0,2),(.8,-3,1,0,7),(1,0,0,0,0)]:
        frame=f(t)
        turn(rig,'Head',frame,head)
        turn(rig,'Spine',frame,lean)
        turn(rig,'Knot',frame,cloth)
        turn(rig,'Ribbon',frame,cloth*1.3)
        key(rig,'Pelvis','location',1,frame,drop)
    for t,arm,elbow in [(0,0,0),(.32,0,0),(.36,5,-31),(.47,6,-18),(.60,4,-9),(.79,-3,-4),(1,0,0)]:
        turn(rig,'Swing.L',f(t),arm)
        turn(rig,'Elbow.L',f(t),elbow)
    for t,value in [(0,1),(.35,1),(.43,.82),(.47,.25),(.56,1),(1,1)]:
        key(rig,'ProfileEye','scale',1,f(t),value)


def spin(rig,first,length,stop_side=False):
    # Compatibility with older projects that requested a side finish.
    if stop_side:
        return pivot(rig,first,length)
    views=[(FRONT3,False),(FRONT,False),(FRONT3,True),(SIDE,True),
           (REAR3,True),(BACK,False),(REAR3,False),(SIDE,False),(FRONT3,False)]
    for i,(idx,rev) in enumerate(views):
        f=first+round(i*length/(len(views)-1))
        expose(rig,f,idx,rev)
        turn(rig,'Head',f,4*sin(i*pi*.5))
        turn(rig,'Knot',f,10*sin(.7*i))
        turn(rig,'Ribbon',f,16*sin(.7*i-.3) if i else 0)
        key(rig,'Pelvis','location',1,f,-.075*(i%2))
        key(rig,'Root','location',1,f,.055*(i%2))


def stride(rig,f,cycle,run=False,amount=1.):
    t=cycle%1.
    q=(2*t)%1.
    # Positive drop means compression. A run has an unsupported flight interval.
    if run:
        drop=15+10*sin(1.5*pi*q) if q<=2/3 else 15-29*sin((q-2/3)*3*pi)
        reach=45
        contact=1/3
    else:
        drop=6+4.5*cos(2*pi*q)+2*sin(2*pi*q)
        reach=39
        contact=.5
    key(rig,'Pelvis','location',1,f,-amount*drop*.01)
    for idx,side in enumerate(['L','R']):
        phase=(t+.5*idx)%1
        if phase<=contact:
            dx=reach*(2*phase/contact-1)
            lift=toe=0
        else:
            u=(phase-contact)/(1-contact)
            dx=reach*cos(pi*u)+(26 if run else 9)*sin(2*pi*u)
            lift=(61 if run else 28)*sin(pi*u)**1.16*(1+.32*cos(pi*u))
            toe=(33 if run else 17)*sin(2*pi*u)+9*sin(pi*u)
        dx*=amount
        dy=105-amount*(lift+drop)
        d=min(105,max(3.01,hypot(dx,dy)))
        theta=atan2(dx,dy)
        a=theta-acos(max(-1,min(1,(d*d+54*54-51*51)/(2*d*54))))
        b=acos(max(-1,min(1,(d*d-54*54-51*51)/(2*54*51))))
        turn(rig,'Thigh.'+side,f,degrees(a))
        turn(rig,'Shin.'+side,f,degrees(b))
        turn(rig,'Shoe.'+side,f,amount*toe-degrees(a+b))
        swing=cos(phase*2*pi+.25)
        arm=(27+62*swing if run else 7+38*swing)
        elbow=(-64-12*sin(phase*2*pi) if run else -13-7*sin(phase*2*pi))
        turn(rig,'Swing.'+side,f,amount*arm)
        turn(rig,'Elbow.'+side,f,amount*elbow)
    bounce=sin(4*pi*t-.9)
    for name,angle in [('Spine',(12 if run else 3)+2*bounce),
                       ('Head',(-9 if run else -2)+2.8*sin(4*pi*t-.2)),
                       ('ProfileEar',(11 if run else 6)*sin(4*pi*t-1.7)),
                       ('ProfileTail',17*cos(4*pi*t-.9)),
                       ('Knot',(-4 if run else 1)+9*sin(4*pi*t-.4)),
                       ('Ribbon',12*sin(4*pi*t-1.5))]:
        turn(rig,name,f,angle*amount)


def animate(scene,rig,preset,speed):
    end=scene.frame_end+1
    if preset=='TURN':
        pivot(rig,1,round((end-1)*.8))
        step_curves(rig)
        return
    if preset=='SPIN':
        spin(rig,round(.1*end),round(.8*end))
        key(rig,'Ribbon','rotation_euler',2,end,0)
        turn(rig,'Knot',end,0)
        step_curves(rig)
        return
    if preset in ('WALK','RUN','SIDE'):
        expose(rig,1,SIDE)
    if preset in ('WALK','RUN'):
        for f in range(1,end+1):
            stride(rig,f,((f-1)/(end-1))*(8 if preset=='RUN' else 4),preset=='RUN')
    else:
        for n in range(17):
            f=1+round((end-1)*n/16)
            t=n*pi/4
            key(rig,'Pelvis','location',1,f,.035*sin(t))
            turn(rig,'Head',f,4*sin(t))
            turn(rig,'Knot',f,6*sin(2*t))
            turn(rig,'Tail',f,10*sin(t))
            turn(rig,'ProfileEar',f,5*sin(t))
            if preset=='TALK':
                turn(rig,'Arm.L',f,14*(1-cos(t)))
                turn(rig,'Fore.L',f,45*(1-cos(t)))
                turn(rig,'Brow.L',f,6*sin(t))
    for b in ['Eye.L','Eye.R','ProfileEye']:
        for n in (0,.23,.235,.25,.29,.78,.80,.82,1.):
            key(rig,b,'scale',1,1+round((end-1)*n),.09 if n in (.25,.80) else 1.)
    step_curves(rig)
