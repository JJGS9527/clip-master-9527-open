# SPDX-License-Identifier: GPL-3.0-or-later
"""Eight main directions plus two passing drawings from three-quarter to profile."""
from .ink import Pen,oval,path,blend_along

FRONT3,SIDE,REAR3,BACK,FRONT=range(5)
PASS_A,PASS_B=5,6
APPROACH=7


def local(x,y,s=1):
    return lambda d:[(x+u*s,y+v*s) for u,v in path(d)]


def curl(p,x,y,bone):
    t=local(x,y)
    p.shape(t('M0 1 C25 -30 63 -8 46 20 C33 41 5 30 10 11 C14 -4 33 0 29 12 Q27 18 22 15 C24 25 39 18 38 8 Q27 -12 2 14'),4.7,bone)


def tuft(p,x,y):
    t=local(x,y)
    p.clear(t('M-41 22 L-35 4 L-54 -18 Q-34 -18 -9 -4 L-17 -29 Q10 -22 20 9 L29 0 L26 27'))
    p.line(t('M-27 20 Q-32 2 -54 -18 Q-34 -18 -9 -4 L-17 -29 Q10 -22 20 9 L29 0 Q31 11 22 27'),5.3,taper=.23)


def cloth(p,back=False):
    p.layer('领巾 · 结与长带','Knot')
    for s in ['M351 273 Q418 214 489 247 Q469 250 450 267 Q425 282 351 279',
              'M350 274 Q427 265 474 307 Q452 293 433 307 Q410 326 350 284']:
        p.shape(s,4.8,blend_along('Knot','Ribbon',(370,276),(464,276)))
    for x,y in [(407,258),(442,248),(404,289),(431,296)]:
        p.shape(oval(x,y,5.5,5),2.7,blend_along('Knot','Ribbon',(370,276),(464,276)))
    p.shape(oval(355,279,17,13),4.6)


def leg(p,side,x):
    thigh,shin,foot=[part+'.'+side for part in ('Thigh','Shin','Shoe')]
    p.layer('腿与蹄 · '+side,thigh)
    t=local(x,0)
    a=t('M-38 419 Q-15 394 32 418 L31 482 C31 521 -35 524 -34 482')
    b=t('M-33 486 C-33 447 32 446 31 482 L27 532 L-29 536')
    p.shape(a,10)
    p.shape(b,10,shin)
    p.clear(a)
    p.clear(b,shin)
    p.shape(t('M-63 551 C-62 525 -33 506 1 510 Q38 513 34 553 Q-4 560 -63 551'),5.1,foot)
    for u in [-42,-24]:
        p.line(local(x+u,0)('M0 551 Q-1 531 13 520'),3.5,foot,.36)


def arm(p,side,x):
    p.layer('摆臂 · '+side,'Swing.'+side)
    t=local(x,0)
    fore='Elbow.'+side
    a=t('M-29 323 Q-5 294 26 325 L27 375 C27 411 -31 412 -30 375')
    b=t('M-30 372 C-29 337 26 337 27 372 L29 417 C29 456 -34 453 -34 418')
    p.shape(a,10)
    p.shape(b,10,fore)
    p.clear(a)
    p.clear(b,fore)
    p.line(t('M-12 442 Q-9 427 -21 420'),3.7,fore)
    p.shape(t('M-47 330 C-45 278 25 264 39 316 L44 351 Q1 330 -47 350'),5)
    p.shape(t('M-49 342 Q-13 323 44 341 L43 359 Q1 341 -48 360'),4.3)
    p.line(t('M-38 325 Q-38 306 -19 299'),3.0)


def passing_head(p,phase):
    # The muzzle leads. The far eye and folded ear disappear behind the nose
    # before the shoulders and feet finish pivoting.
    p.layer('转头 · 中间画','Head')
    far=phase==PASS_A
    if far:
        p.shape('M134 114 Q87 147 97 78 Q121 73 145 59 Q178 49 195 93',4.7)
    p.shape('M100 158 C109 94 166 56 258 71 C324 78 363 118 374 176 C398 266 293 290 179 272 C93 260 64 197 100 158',5.2)
    tuft(p,248 if far else 232,57)
    t=local(27 if far else 12,0)
    p.shape(t('M275 105 Q306 67 336 46 Q372 97 349 150 L338 160 Q322 137 296 125'),5,'ProfileEar')
    p.line(t('M334 62 Q329 90 317 119 Q339 132 344 149'),3.7,'ProfileEar')
    eye=244 if far else 209
    p.line(local(155 if far else 122,0)('M0 108 L21 89 L28 99 L41 87 L56 104'),3.4,taper=.14)
    if far:
        p.shape(oval(135,127,14,24,16),3.6)
        p.draw(oval(130,121,5,9),1.2,3)
        p.line('M123 99 Q138 105 157 120',4.3)
    p.shape(oval(eye,135,28,26,-9),3.9,'ProfileEye')
    p.draw(oval(eye-12,129,7,10),1.5,3,'ProfileEye')
    p.shape(local(eye,0)('M-35 120 Q-15 108 31 103 L30 112 Q-6 115 -35 124'),3.5,'ProfileBrow')
    t=local(51 if far else 22,0)
    p.shape(t('M120 211 Q157 214 195 192 Q175 247 149 243 Q131 242 120 211'),4.6,'ProfileJaw')
    p.line(t('M122 211 Q168 217 195 192'),4.6)
    p.shape(t('M177 203 L185 215 L192 195'),3.4)
    p.line(t('M185 185 Q199 190 200 200'),3.6)
    nose=155 if far else 121
    p.shape(oval(nose,171,50 if far else 46,34,-3),4.9)
    for x in (-19,15):
        p.shape(oval(nose+x,171,5,12,11),3.4)


def profile(col,rig,phase=SIDE):
    label,x1,x2,shoulder,far_arm={
        PASS_A:('转侧 · 收肩',156,302,330,109),
        PASS_B:('转侧 · 移步',190,264,279,128),
        SIDE:('纯侧身',215,237,237,145)
    }[phase]
    p=Pen(col,'猪大山 · '+label,rig)
    p.layer('卷尾','ProfileTail')
    curl(p,337,438,'ProfileTail')
    arm(p,'R',far_arm)
    leg(p,'R',x1)
    leg(p,'L',x2)
    p.layer('束腰','Pelvis')
    p.clear('M123 402 Q102 441 207 470 Q327 485 347 424 L336 392')
    p.line('M122 403 Q120 446 198 468',5)
    p.line('M260 470 Q330 468 346 416',5)
    if phase==PASS_A:
        p.line('M188 466 Q221 475 272 469',4.8,taper=.25)
    p.layer('汗衫',blend_along('Pelvis','Spine',(226,432),(226,347)))
    p.shape('M119 441 Q83 384 140 315 Q173 262 221 263 Q332 250 354 428 L346 442 Q265 417 119 441',5.3)
    p.line('M116 431 Q193 397 350 432',3.9)
    p.line('M112 408 Q129 388 156 389',3.4)
    p.line('M140 384 Q154 377 172 376',2.7)
    cloth(p)
    if phase!=SIDE:
        passing_head(p,phase)
        p.layer('领巾','Scarf')
        p.shape('M137 253 Q225 291 347 251 L353 280 Q249 272 170 334 Q148 298 137 253',5)
        for x,y in [(156,274),(173,303),(195,284),(225,286),(257,278),(299,271)]:
            p.shape(oval(x,y,6,5.6),2.8)
        arm(p,'L',shoulder)
        return p.finish()
    p.layer('头部','Head')
    p.shape('M91 167 C91 78 209 52 270 78 Q328 88 345 151 C393 253 311 278 199 274 C114 268 71 222 91 167',5.4)
    tuft(p,224,59)
    p.shape('M271 113 Q287 68 331 48 Q361 76 355 132 Q346 163 324 175 Q310 145 282 136',5,'ProfileEar')
    p.line('M329 65 Q327 117 305 136 Q329 142 337 158',3.8,'ProfileEar',.2)
    p.line('M110 123 L142 95 L147 103 L156 99 L162 106',3.7,taper=.12)
    p.shape(oval(182,127,27,26,-9),4,'ProfileEye')
    p.draw(oval(170,124,7,11),1.6,3,'ProfileEye')
    p.shape('M143 108 Q169 100 218 99 Q215 110 211 111 Q182 109 145 115',3.7,'ProfileBrow')
    p.shape('M120 211 Q157 214 195 192 Q175 247 149 243 Q131 242 120 211',4.6,'ProfileJaw')
    p.line('M136 236 Q150 219 173 229',3,'ProfileJaw')
    p.line('M122 211 Q168 217 195 192',4.6)
    p.shape('M177 203 L185 215 L192 195',3.4)
    p.line('M185 185 Q199 190 200 200',3.6)
    p.shape('M56 175 C57 131 128 132 141 165 C157 211 60 214 56 175',4.7)
    p.shape(oval(78,170,4.7,12,7),3.2)
    p.shape(oval(106,173,5.5,13,4),3.4)
    p.layer('领巾','Scarf')
    p.shape('M132 251 Q240 294 347 250 L356 281 Q225 282 147 328 Q133 295 132 251',5)
    for x,y in [(147,272),(155,304),(176,283),(206,287),(240,278),(278,274),(322,269)]:
        p.shape(oval(x,y,6,5.6),2.8)
    arm(p,'L',237)
    return p.finish()


def angle(col,rig,which):
    back=which!=FRONT
    partial=which==REAR3
    p=Pen(col,'猪大山 · '+('斜后方' if partial else '背影' if back else '正面'),rig)
    p.layer('双蹄','Pelvis')
    for x in [145,311]:
        p.shape(local(x,0)('M-55 416 Q-71 480 -41 530 L34 536 Q62 486 53 411'),5)
        p.shape(local(x,0)('M-56 551 C-57 492 53 494 56 552 Q2 558 -56 551'),5)
        if not back:
            p.line(local(x,0)('M-12 516 Q-20 529 -19 551'),3.9)
            p.line(local(x,0)('M10 516 Q18 532 17 551'),3.9)
    p.clear('M105 410 L353 407 L310 473 Q211 493 156 457')
    p.line('M155 455 Q199 492 256 481',4.5)
    if back:
        curl(p,269 if partial else 211,449,'Pelvis')
    p.layer('两臂','Spine')
    for x in ([128,305] if partial else [104,348]):
        p.shape(oval(x,360,46,66),5)
        p.shape(oval(x,321,55,41),5)
        p.line(local(x,0)('M-54 316 Q0 298 54 319'),3.6)
    p.shape('M85 434 Q113 265 194 252 L267 246 Q355 273 370 438 L352 446 Q243 409 96 447',5)
    p.line('M94 430 Q205 397 365 437',4.3)
    p.line('M104 404 Q125 391 156 396',3.4)
    if partial:
        cloth(p)
    p.layer('后脑' if back else '正脸','Head')
    p.shape('M82 157 C102 36 346 35 374 153 C429 272 292 287 185 273 C69 273 52 212 82 157',5.4)
    for x,sign in [(124,-1),(328,1)]:
        def ear(s):
            return [(x+sign*u,v) for u,v in path(s)]
        p.shape(ear('M-22 102 Q4 55 47 46 Q72 94 44 158 Q10 143 -18 132'),5)
        p.line(ear('M38 57 Q40 113 19 132'),3.6)
    tuft(p,208 if partial else 232,58)
    if partial:
        p.shape(oval(84,180,31,29),4.6)
        p.line('M64 172 L64 185',3.5)
        p.line('M110 124 Q135 142 127 167',4)
    if not back:
        for x,sign in [(167,-1),(285,1)]:
            p.shape(oval(x,130,29,25),4)
            p.draw(oval(x-sign*9,126,7,10),1.5,3)
            p.shape([(x+sign*36,92),(x-sign*34,119),(x-sign*34,125),(x+sign*37,103)],3.8)
        p.shape(oval(226,174,55,37),5)
        for x in [206,246]:
            p.shape(oval(x,174,6,13),3.6)
        p.line('M178 211 Q221 240 279 210',4.9)
        p.shape('M259 220 L269 231 L276 213',3.4)
    else:
        p.line('M291 234 Q318 227 331 205',3.5)
    p.layer('领巾','Scarf')
    if back:
        p.shape('M107 249 Q216 283 347 245 L337 278 Q218 303 109 274',4.8)
        if not partial:
            p.shape('M228 271 Q298 272 317 321 Q257 323 228 271',4.5)
            p.shape('M224 271 Q167 261 132 312 Q190 320 224 271',4.5)
            p.shape(oval(224,276,20,17),4.2)
    else:
        p.shape('M106 251 Q222 282 344 248 Q260 300 225 338 Q199 306 106 251',4.8)
    for x in [138,170,202,242,280,313]:
        p.shape(oval(x,267 if x<150 or x>300 else 279,5,4.5),2.7)
    return p.finish()


def add_views(col,rig,base):
    rig['view']=0
    rig.id_properties_ui('view').update(min=0,max=APPROACH,description='斜正、侧、斜后、背、正、转侧一、转侧二、迎面')
    rig['dashan_pivot']=1
    rig['dashan_front']=1
    # Only handles that influence the exposed drawing should be selectable.
    for pb in rig.pose.bones:
        if pb.name in ('Root','Pelvis','Spine','Head','Scarf'):
            continue
        if pb.name.startswith('March'):
            expression='facing != 7'
        elif pb.name.startswith(('Swing.','Elbow.','Thigh.','Shin.','Shoe.','Profile')):
            expression='facing != 1 and facing != 5 and facing != 6'
        elif pb.name.startswith(('Eye.','Pupil.','Brow.','Ear.')) or pb.name in ('Tuft','Snout','Jaw','Tail'):
            expression='facing != 0 and facing != 7'
        elif pb.name in ('Knot','Ribbon'):
            expression='2 < facing < 5'
        else:
            expression='facing != 0'
        visibility=pb.driver_add('hide').driver
        control=visibility.variables.new()
        control.name='facing'
        control.type='SINGLE_PROP'
        control.targets[0].id=rig
        control.targets[0].data_path='["view"]'
        visibility.expression=expression
    objects=[base,profile(col,rig),angle(col,rig,REAR3),angle(col,rig,BACK),angle(col,rig,FRONT)]
    objects.extend(profile(col,rig,i) for i in (PASS_A,PASS_B))
    from .forward import drawing
    objects.append(drawing(col,rig))
    for i,ob in enumerate(objects):
        ob['dashan_view']=i
        for attr in ['hide_render','hide_viewport']:
            d=ob.driver_add(attr).driver
            v=d.variables.new()
            v.name='facing'
            v.type='SINGLE_PROP'
            v.targets[0].id=rig
            v.targets[0].data_path='["view"]'
            d.expression='facing != '+str(i)
