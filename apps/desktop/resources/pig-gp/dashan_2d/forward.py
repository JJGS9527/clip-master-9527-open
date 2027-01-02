# SPDX-License-Identifier: GPL-3.0-or-later
"""Frontal Dashan. All paths are rest-space ink, skinned to the editable rig."""
from math import sin,cos,pi
from .ink import Pen,path,oval,blend_along,UNIT
from .views import APPROACH
from .gait import key,turn,expose,step_curves
from . import slope

SIDES=[('R',-1),('L',1)]
START_PHASE=-3/24  # Enter with a lifted sole, three frames before touchdown.


def drawing(col,rig):
    p=Pen(col,'猪大山 · 迎面走',rig)
    p.layer('01  蹄下短线')
    for side,d in SIDES:
        x=226+72*d
        contact='MarchContact.'+side
        for y,w,h in [(0,62,3.6),(4,41,1.8),(-3,49,1.6)]:
            p.line([(x+w*(i/12-1),550+y-1.5*sin(i*pi/24)) for i in range(25)],h,contact,.95)

    p.layer('02  卷尾','Tail')
    p.shape('M317 441 C331 469 371 479 381 453 C391 428 357 417 351 439 C347 456 367 454 365 444 Q362 437 358 444 C361 434 375 444 368 454 Q354 465 325 432',4.4)

    p.layer('03  腰胯','Pelvis')
    p.clear('M111 389 Q225 353 341 392 L321 444 L267 447 L245 477 Q221 482 203 477 L179 450 L124 446')
    p.line('M172 465 Q220 491 280 464',5.1,taper=.12)
    for side,d in SIDES:
        # Use symmetric design coordinates measured out from the midline.
        def local(s):
            return [(226+d*x,y) for x,y in path(s)]
        foot='MarchFoot.'+side
        knee='MarchKnee.'+side
        sole='MarchSole.'+side
        hip=blend_along('Pelvis',knee,(226,409),(226,482))
        calf=blend_along(knee,foot,(226,476),(226,527))
        def leg(x,y,hip=hip,calf=calf):
            return hip(x,y) if y<478 else calf(x,y)
        p.layer('04  抬膝与小腿 '+side,leg)
        leg_shape='M11 416 C38 399 102 395 119 417 Q131 448 118 483 L110 525 Q70 548 34 526 L24 489 Q20 454 42 442'
        p.clear(local(leg_shape))
        p.line(local('M119 417 Q131 448 118 483 L110 525'),5.4,taper=.15)
        p.line(local('M42 442 Q20 454 24 489 L34 526'),4.9,taper=.34)
        p.layer('05  分趾蹄 '+side,foot)
        p.shape(local('M30 538 C25 516 39 494 68 491 C100 488 117 510 115 537 C114 550 98 550 71 550 Q35 550 30 538'),5.2)
        p.line(local('M77 550 Q77 535 73 519'),4.1)
        p.line(local('M101 548 Q104 534 96 525'),3.1)
        p.shape(local('M31 539 C37 505 103 505 114 539 Q109 550 72 550 Q38 550 31 539'),3.5,sole)
        p.line(local('M43 546 Q69 537 105 545'),2.5,sole)

    p.layer('06  风中领巾','Knot')
    silk=blend_along('Knot','Ribbon',(357,267),(436,265))
    p.shape('M346 265 C379 220 408 211 436 227 Q458 241 478 232 Q462 262 430 255 Q398 246 355 270',4.4,silk)
    p.shape('M350 271 Q398 244 435 286 Q451 304 463 298 C427 330 413 288 386 285 Q367 277 350 279',4.4,silk)
    for x,y,r in [(382,244,6),(410,236,7),(440,245,5),(393,272,6),(424,291,7)]:
        p.shape(oval(x,y,r,r),2.7,silk)
    p.shape(oval(347,269,15,15),4.4)
    p.line('M347 259 Q354 259 354 267',2.6)

    p.layer('07  短袖上衣','Spine')
    p.shape('M89 272 C107 251 138 252 166 250 L287 247 Q343 249 365 275 L344 338 Q354 361 359 393 C363 405 367 426 356 432 C287 433 178 382 103 423 Q85 437 88 410 L97 381 Q100 356 111 334',5.4)
    p.line('M94 392 Q125 367 174 376',3.2)
    p.line('M99 376 Q119 360 143 360',2.4)
    p.line('M236 391 Q291 396 342 412',2.9)

    for side,d in SIDES:
        def local(s):
            return [(226+d*x,y) for x,y in path(s)]
        cuff='MarchCuff.'+side
        fist='MarchFist.'+side
        p.layer('08  卷袖 '+side,cuff)
        shirt=blend_along('Spine',cuff,(226+d*99,274),(226+d*135,310))
        p.clear(local('M89 259 C133 249 161 284 174 303 L125 343 Q114 318 91 292'),shirt)
        p.line(local('M88 256 Q152 253 167 303'),4.8,shirt)
        p.line(local('M97 289 Q109 300 121 340'),3.9,shirt)
        p.line(local('M121 336 Q110 314 94 310'),2.9,shirt)
        p.shape(local('M114 339 C91 322 118 277 157 280 Q181 282 183 315 L166 333 Q155 353 114 339'),4.5)
        p.line(local('M129 320 Q144 300 172 302'),3.1)
        p.layer('09  摆臂与拳头 '+side,fist)
        sleeve=blend_along(cuff,fist,(226+d*151,330),(226+d*160,385))
        arm=local('M123 340 C124 304 167 291 183 312 C202 337 193 360 193 381 Q177 401 149 386 Q142 371 123 340')
        palm=local('M141 354 Q156 341 178 347 C210 350 215 389 198 404 Q185 421 168 415 Q152 421 143 408 Q129 407 128 393 C110 385 120 357 141 354')
        p.shape(arm,9.3,sleeve)
        p.shape(palm,9.3)
        p.clear(arm,sleeve)
        p.clear(palm)
        p.line(local('M131 358 Q156 335 181 355'),3.3)
        p.line(local('M128 395 Q124 382 142 372'),3.6)
        p.line(local('M144 409 Q142 394 157 387'),3.5)
        p.line(local('M168 415 Q182 408 181 392'),3.7)

    p.layer('10  圆点三角巾','Scarf')
    p.shape('M119 249 C115 273 131 287 153 304 L214 355 Q218 361 226 355 C271 328 315 282 339 273 Q342 257 324 249 Q222 283 119 249',4.8)
    for x,y,r in [(153,284,8),(181,304,8),(217,303,8),(262,307,8),(291,291,7),(205,329,7),(239,326,8)]:
        p.shape(oval(x,y,r,r),2.9)
    p.layer('11  尖耳与折耳','Ear.L')
    p.shape('M282 110 Q305 77 319 62 Q325 53 331 63 Q369 119 341 159',5)
    p.line('M322 76 Q315 96 309 119',3.9)
    p.shape('M183 111 Q176 64 154 78 C114 100 94 73 92 119 Q87 172 125 139 Q165 108 183 111',5,'Ear.R')
    p.line('M164 93 Q158 111 127 137',3.7,'Ear.R')

    p.layer('12  轮廓','Head')
    p.shape('M109 161 C127 116 177 85 219 86 Q297 79 342 162 C383 215 355 260 292 277 Q219 300 144 272 C93 254 74 200 109 161',5.5)
    p.layer('13  三撮毛','Tuft')
    hair=blend_along('Head','Tuft',(226,99),(226,59))
    fringe='M194 88 Q208 85 222 86 Q205 55 181 50 Q217 46 239 73 Q239 45 221 27 Q260 38 262 72 Q270 64 267 53 Q280 69 270 91 L289 99'
    p.clear(fringe+' L248 105 L196 103',hair)
    p.line(fringe,4.7,hair,.25)
    p.line('M184 122 L206 105 L217 116 L234 94 L250 116 L259 107 L277 123',3.1,'Head',.44)

    p.layer('14  目光与浓眉','Head')
    for side,d in SIDES:
        x=226+51*d
        p.shape(oval(x,158,26,25,10*d),3.6,'Eye.'+side)
        p.draw(oval(x-10*d,158,7.9,9.3),1.2,3,'Pupil.'+side)
        p.shape([(226+d*21,145),(226+d*73,121),(226+d*80,130),(226+d*24,152)],3.9,'Brow.'+side)
    p.layer('15  嘴角与小虎牙','Head')
    # Solve weights from the closed smile so a 7.5% resting jaw seals exactly.
    def smile(x):
        t=(x-219)/74
        return 243+5*t-36*t*t
    upper=[(x,smile(x)) for x in range(219,294)]
    lower=[(x,y+24*sin(pi*(x-219)/74)**2) for x,y in reversed(upper[1:-1])]
    def lip(x,y):
        t=max(0.,(y-smile(x))/(.925*(y-209)))
        return {'Head':1-t,'Jaw':t}
    p.shape(upper+lower,3.6,lip)
    p.shape('M276 225 Q289 241 291 215',3.1)
    p.line(upper,3.9,taper=.3)
    p.line('M287 208 Q294 207 301 216',3.7)
    p.layer('16  椭圆鼻尖','Snout')
    p.shape('M172 206 C166 183 195 161 226 164 C259 164 286 182 280 206 C275 238 179 239 172 206',4.4)
    for d in (-1,1):
        p.shape(oval(226+20*d,196,6.6,13.2,-d*8),3.6)
    return p.finish()


def contact(phase):
    """Return depth, lift and toe presentation. No second clock for the planted foot."""
    stance=.545
    if phase<=stance:
        return 2*phase-stance,0.,0.
    t=(phase-stance)/(1-stance)
    # Continue ground velocity on release and at landing. Lift and roll vary independently.
    z=2*phase-stance-2*t*t*(3-2*t)
    lift=sin(pi*t)**1.25*(55+7*cos(pi*t))
    roll=sin(pi*t)**1.4*t*t*3.05
    return z,lift,roll


def animate(scene,rig):
    slope.animate(scene)
    expose(rig,1,APPROACH)
    step_curves(rig)
    for f in range(1,scene.frame_end+2):
        def pose(name,dx,dy,sx=1.,sy=1.):
            key(rig,name,'location',0,f,dx*UNIT)
            key(rig,name,'location',1,f,-dy*UNIT)
            key(rig,name,'scale',0,f,sx)
            key(rig,name,'scale',1,f,sy)
        t=((f-1)/scene.frame_end)%1.
        cycle=6*t+START_PHASE
        a=2*pi*cycle
        beat=2*a
        breeze=sin(4*pi*t)
        sway=-10*sin(a-.22)
        down=7.6*cos(beat-.86)
        pose('Pelvis',sway,down,1+.012*cos(beat-.8),1)
        turn(rig,'Pelvis',f,-2.15*cos(a-.52))
        turn(rig,'Spine',f,3.7*cos(a-.45)+1.05*sin(a))
        turn(rig,'Head',f,-1.95*cos(a-.34)-.6*sin(a)+.7*breeze)
        key(rig,'Head','location',1,f,.023*sin(beat-.7))
        turn(rig,'Tail',f,14*sin(beat-1.35)+7*breeze)
        turn(rig,'Tuft',f,4.4*sin(beat-1.8))
        turn(rig,'Ear.R',f,5.6*sin(beat-1.12))
        turn(rig,'Ear.L',f,-3.7*sin(beat-1.57))
        turn(rig,'Scarf',f,1.4*sin(a-1.75))
        turn(rig,'Knot',f,5.7*cos(beat-1.7)+4*breeze)
        turn(rig,'Ribbon',f,8*sin(beat-1.9)+5*cos(6*pi*t))
        key(rig,'Snout','scale',1,f,1-.025*sin(beat-.6))
        for side,d in SIDES:
            q=(cycle+.5*(d>0))%1.
            z,lift,roll=contact(q)
            scale,y=slope.project(z)
            x=72*d*(scale-1)
            y+=slope.crown(72)*scale
            pose('MarchContact.'+side,x,y-550,scale*(1-.008*lift),1-lift*.011)
            pose('MarchFoot.'+side,x+d*lift*.15,y-550-lift,scale+.14*roll,scale+.21*roll)
            turn(rig,'MarchFoot.'+side,f,d*roll*5)
            key(rig,'MarchSole.'+side,'scale',1,f,.033+roll)
            pose('MarchKnee.'+side,x*.73+sway*.47+d*lift*.18,
                 (y-550)*.48-lift*.63+down*.4,scale+.11*roll,scale*.5+.5)
            # As a leg comes forward the opposite fist passes inward, foreshortened.
            swing=d*cos(a-.04)
            arc=sin(a-.04)**2
            reach=(swing+1)*.5
            cuff=1+.08*swing
            pose('MarchCuff.'+side,sway+d*(7-9*swing+5*arc),down-3+6*swing,cuff,cuff)
            turn(rig,'MarchCuff.'+side,f,d*(-6+10*swing))
            size=.76+.46*reach
            pose('MarchFist.'+side,sway+d*(29-78*reach+19*arc),down-16+47*arc-4*swing,size,size)
            turn(rig,'MarchFist.'+side,f,d*(3+7*swing+7*arc))
            blink=min(1.,min(abs(144*t-mark) for mark in (37,104))/2.65)
            lid=.072+.928*blink*blink*(3-2*blink)
            pivot=126 if d<0 else 139
            key(rig,'Eye.'+side,'location',1,f,-(158-pivot)*(1-lid)*UNIT)
            key(rig,'Eye.'+side,'scale',1,f,lid)
            turn(rig,'Brow.'+side,f,d*(1.4*sin(beat-1.2)+2.4*breeze))
    slope.repeat_motion(rig)
