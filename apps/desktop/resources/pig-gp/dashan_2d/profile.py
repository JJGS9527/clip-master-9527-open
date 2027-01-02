# SPDX-License-Identifier: GPL-3.0-or-later
# Native left profile. Design coordinates use a downward Y axis.
import bpy
from mathutils import Vector
from math import pi, sin, cos, atan2, hypot, radians, degrees, acos
from .ink import Pen, oval, path, blend_along, xyz
from .gait import key, turn

CYCLE=30
GROUND=556
REACH=96
START=-2
HIPS={'R':238,'L':209}
SHOULDERS={'R':156,'L':266}
BONES=[('Root',None,(222,556),(222,490)),('Pelvis','Root',(223,431),(223,384)),
       ('Spine','Pelvis',(223,380),(223,270)),('Head','Spine',(228,266),(228,123)),
       ('ProfileEar','Head',(300,129),(343,63)),('Tuft','Head',(227,79),(226,34)),
       ('ProfileEye','Head',(188,128),(188,100)),('ProfileBrow','Head',(189,106),(221,102)),
       ('ProfileJaw','Head',(152,207),(152,170)),('Tail','Pelvis',(339,438),(378,429)),
       ('Knot','Spine',(347,277),(404,267)),('Ribbon','Knot',(404,267),(474,255))]
for side in ('L','R'):
    xx=HIPS[side]
    for part,yy in [('Thigh',430),('Shin',488),('Shoe',536)]:
        BONES.append((part+'.'+side,'Root',(xx,yy),(xx,yy-42)))
    xx=SHOULDERS[side]
    BONES.extend([('Swing.'+side,'Spine',(xx,302),(xx,365)),('Elbow.'+side,'Swing.'+side,(xx,365),(xx,422))])

def rig_object(ctx,col):
    data=bpy.data.armatures.new('侧走 · 骨架')
    r=bpy.data.objects.new('猪大山 · 大步向左',data)
    col.objects.link(r)
    ctx.view_layer.objects.active=r
    r.select_set(True)
    r.show_in_front=True
    data.display_type='STICK'
    bpy.ops.object.mode_set(mode='EDIT')
    for name,parent,a,b in BONES:
        bone=data.edit_bones.new(name)
        bone.head=xyz(*a)
        bone.tail=xyz(*b)
        bone.align_roll(Vector((0,-1,0)))
        if parent:bone.parent=data.edit_bones[parent]
        bone.color.palette='THEME04' if name[-2:] in ('.R','.L') else 'THEME03'
    bpy.ops.object.mode_set(mode='OBJECT')
    for b in r.pose.bones:
        b.rotation_mode='XYZ'
        b.lock_rotation=(True,True,False)
        b.lock_location=(False,False,True)
    return r

def local(x,y=0):
    return lambda s:[(x+i,y+j) for i,j in path(s)]
def union(p,a,b,c,d,w=10):
    p.shape(a,w,c)
    p.shape(b,w,d)
    p.clear(a,c)
    p.clear(b,d)
hoof='M-62 14 C-66 -10 -48 -30 -23 -32 C9 -36 34 -19 34 17 Q-10 23 -62 14'
sole=path(hoof)
def drawleg(p,side):
    x=HIPS[side]
    a,b,c=('Thigh.'+side,'Shin.'+side,'Shoe.'+side)
    p.layer('抬膝与后蹬 · '+side,a)
    t=local(x)
    top=t('M-39 430 C-38 401 29 391 38 427 L32 491 C29 529 -36 525 -34 488')
    bottom=t('M-34 488 C-34 444 31 444 32 488 L18 532 L-28 531')
    union(p,top,bottom,a,b,9.9)
def drawshoe(p,side):
    x=HIPS[side]
    c='Shoe.'+side
    p.layer('分趾与蹄底 · '+side,c)
    shoe=local(x,536)
    p.shape(shoe(hoof),5.2)
    p.line(shoe('M-64 7 Q-15 13 33 10'),2.6)
    p.line(shoe('M-40 10 Q-40 -10 -26 -19'),3.8)
    p.line(shoe('M-22 11 Q-20 -6 -12 -9'),2.8)
    for i in range(-50,22,8):
        y=12+3*(i+50)/72
        p.line([(x+i,536+y),(x+i+4,536+y-3)],1.3,taper=.05)
def drawarm(p,side):
    x=SHOULDERS[side]
    a,b='Swing.'+side,'Elbow.'+side
    p.layer('卷边袖与摆臂 · '+side,a)
    t=local(x)
    top=t('M-32 318 Q-9 284 32 317 L30 367 C30 413 -33 406 -33 366')
    bottom=t('M-33 364 C-32 320 32 325 30 368 L29 418 C29 456 -37 452 -37 416 Q-37 390 -33 364')
    union(p,top,bottom,a,b,9.7)
    p.line(t('M-33 428 Q-14 424 -8 409'),3.4,b)
    p.shape(t('M-47 330 Q-51 284 -21 276 Q14 262 36 295 Q46 314 44 337 Q-4 324 -47 338'),4.9)
    p.shape(t('M-49 328 Q-11 310 46 326 L46 345 Q-9 332 -49 347'),4.4)
def character(col,r):
    p=Pen(col,'猪大山 · 侧身白描',r)
    p.layer('小卷尾','Tail')
    p.shape('M307 433 Q338 443 347 426 C377 387 414 441 384 459 C355 478 332 446 354 433 Q375 420 381 441 C374 434 364 436 364 443 Q368 455 381 446 C392 422 361 413 350 441 Q337 474 303 452',4.2)
    drawarm(p,'R')
    drawleg(p,'R')
    drawshoe(p,'R')
    drawleg(p,'L')
    p.layer('腰腹','Pelvis')
    p.clear('M109 406 L119 430 Q138 474 222 479 Q309 494 342 424 L324 390')
    p.line('M122 422 Q143 463 180 470',4.6)
    p.line('M227 478 Q307 487 339 424',4.9)
    drawshoe(p,'L')
    p.layer('卷边短袖 · 留白',blend_along('Pelvis','Spine',(226,432),(226,320)))
    p.shape('M116 441 C77 401 98 356 128 309 Q139 278 172 267 L280 264 Q322 303 346 417 Q349 435 339 441 Q254 416 116 441',5.1)
    p.line('M105 428 Q217 399 345 428',4.3)
    p.line('M105 393 Q127 379 176 381',3)
    p.line('M119 367 Q138 359 152 360',2.3)
    p.layer('风中领巾','Knot')
    k=blend_along('Knot','Ribbon',(350,276),(446,274))
    p.shape('M335 274 Q381 230 420 231 Q460 233 484 257 Q456 252 423 272 Q393 289 335 280',4.8,k)
    p.shape('M342 280 C382 279 430 254 468 312 Q442 297 407 310 Q368 317 342 280',4.6,k)
    for x,y in [(386,256),(423,248),(400,292),(431,288)]:
        p.shape(oval(x,y,5.8,5.7),2.9,k)
    p.shape(oval(344,274,16,14),4)
    drawarm(p,'L')
    p.layer('领巾 · 波点','Spine')
    p.shape('M131 257 Q252 278 344 252 Q362 266 352 290 Q267 275 152 332 Q136 305 131 257',5.2)
    for x,y in [(146,275),(162,302),(177,279),(198,294),(222,280),(255,276),(290,273),(325,277),(341,273)]:
        p.shape(oval(x,y,5.2,5),2.6)
    p.layer('侧脸与腮帮','Head')
    p.shape('M89 144 C106 83 159 64 217 69 Q307 63 340 149 C369 232 330 268 268 273 Q203 279 139 262 C96 249 74 207 89 144',5.5)
    p.layer('发梢','Tuft')
    mop='M166 79 Q172 65 148 45 Q188 41 204 62 Q188 39 188 27 Q235 36 241 79'
    weights=blend_along('Head','Tuft',(203,89),(210,54))
    p.clear(mop+' L229 94 L167 98',weights)
    p.line(mop,4.9,weights,.18)
    p.layer('尖耳','ProfileEar')
    p.shape('M262 120 Q257 75 320 58 Q363 101 325 169 Q276 163 262 120',5)
    p.line('M321 72 Q309 108 276 128 Q304 128 322 153',3.9)
    p.layer('额纹与眼神','Head')
    p.line('M107 116 L128 94 L136 101 L144 94 L150 100',3.3)
    p.shape(oval(187,128,29,27,-6),3.9,'ProfileEye')
    p.draw(oval(174,121,8,10),1,3,'ProfileEye')
    p.shape('M149 105 L226 98 L226 110 Q195 111 149 116',4.1,'ProfileBrow')
    p.layer('口型 · 牙齿','Head')
    def lip(x):
        q=(x-112)/84
        return 207+12*q-21*q*q
    upper=[(x,lip(x)) for x in range(112,197)]
    lower=[(x,lip(x)+33*sin(pi*(x-112)/84)**1.05) for x in range(195,112,-1)]
    def mouth(x,y):
        pressure=1 if y>lip(x)+.01 else 0
        return {'Head':1-pressure,'ProfileJaw':pressure}
    p.shape(upper+lower,4.2,mouth)
    p.line('M129 232 Q152 219 176 229',3.2,'ProfileJaw')
    p.shape('M171 205 L182 222 L191 200',3.6)
    p.line(upper,4.2,taper=.28)
    p.line('M189 192 Q197 192 201 203',3.5)
    p.layer('圆鼻','Head')
    p.shape('M55 165 C59 128 115 119 132 151 C161 207 50 212 55 165',5)
    p.shape(oval(77,164,5.1,12,-7),3)
    p.shape(oval(105,162,5.8,12.5,-8),3)
    return p.finish()


def loc(r,n,f,x,y):
    key(r,n,'location',0,f,x*.01)
    key(r,n,'location',1,f,-y*.01)
def segment(r,bone,f,start,finish,x,y,length):
    dx,dy=finish[0]-start[0],finish[1]-start[1]
    loc(r,bone,f,start[0]-x,start[1]-y)
    turn(r,bone,f,degrees(atan2(dx,dy)))
    key(r,bone,'scale',1,f,hypot(dx,dy)/length)

def walk(r,f,period=CYCLE):
    t=((f-1)/period+START/CYCLE)%1.
    a=t*2*pi
    beat=a*2
    drop=5+7*cos(beat-.67)
    loc(r,'Pelvis',f,1.8*sin(beat),drop)
    turn(r,'Spine',f,1.3+1.6*cos(a-.61))
    turn(r,'Head',f,-1.9*cos(a-.48)+1.42*cos(beat-1.33)-1.55)
    loc(r,'Head',f,0,1.9*cos(beat-1.54))
    for side,offset in [('L',0),('R',.5)]:
        q=(t+offset)%1
        hx=HIPS[side]
        if q<.5:
            forward=-REACH+4*REACH*q
            lift=0
            pitch=18*max(0,1-q/.11)**1.6-19*max(0,(q-.365)/.135)**1.8
        else:
            u=(q-.5)*2
            forward=REACH*cos(pi*u)+13*sin(2*pi*u)
            lift=34*sin(pi*u)**1.25*(1+.12*cos(pi*u))
            pitch=-19*cos(pi*u)-22*sin(2*pi*u)-u
        ct,st=cos(radians(pitch)),sin(radians(pitch))
        contact=max(x*st+y*ct for x,y in sole)
        toe=33 if pitch>0 else -58
        # The pivot at the toe (or heel) stays on the same moving patch of ground.
        forward+=toe*(1-ct)+16*st
        ankle=hx+forward,GROUND-lift-contact
        hip=hx+1.8*sin(beat),430+drop
        dx,dy=ankle[0]-hip[0],ankle[1]-hip[1]
        size=max(hypot(dx,dy),.01)
        bend=7+10*(1-abs(cos(q*2*pi)))+lift*.26
        knee=hip[0]+dx*.53-bend*dy/size,hip[1]+dy*.53+bend*dx/size
        segment(r,'Thigh.'+side,f,hip,knee,hx,430,58)
        segment(r,'Shin.'+side,f,knee,ankle,hx,488,48)
        loc(r,'Shoe.'+side,f,ankle[0]-hx,ankle[1]-536)
        turn(r,'Shoe.'+side,f,-pitch)
        swing=cos(q*2*pi+.26)
        turn(r,'Swing.'+side,f,10+54*swing)
        turn(r,'Elbow.'+side,f,-25+13*swing-8*sin(q*2*pi))
    for name,angle in [('ProfileEar',5.5*cos(beat-1.47)),('Tuft',5.8*sin(beat-.8)),
        ('Tail',13*cos(beat-1.77)),('Knot',5*sin(beat-1.9)+3*sin(a)),
        ('Ribbon',9.5*cos(beat-2.35)-4*cos(a))]:
        turn(r,name,f,angle)

def dense(r,bone,channel,axis,values):
    # Set a full channel with a single RNA write for long aligned performances.
    key(r,bone,channel,axis,1,float(values[0]))
    ad=r.animation_data
    bag=ad.action.layers[0].strips[0].channelbag(ad.action_slot)
    pathstr='pose.bones["'+bone+'"].'+channel
    fc=next(c for c in bag.fcurves if c.data_path==pathstr and c.array_index==axis)
    p=fc.keyframe_points
    p.add(len(values)-1)
    p.foreach_set('co',[q for j,v in enumerate(values,1) for q in (j,float(v))])
    for item in p:item.interpolation='LINEAR'
    fc.update()
