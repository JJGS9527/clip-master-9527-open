# SPDX-License-Identifier: GPL-3.0-or-later
"""Zhu Dashan. All ink is geometry, including the face, limb seams and scarf dots."""
from .ink import Pen, oval, blend_along


def character(collection,rig):
    p=Pen(collection,'猪大山 · 角色线稿',rig)
    shape,line,clear=p.shape,p.line,p.clear
    p.layer('01   卷尾','Tail')
    shape('M337 445 C359 404 407 427 389 458 C375 482 345 463 357 443 C363 430 380 439 374 448 C373 452 367 453 366 449 C361 456 375 464 381 451 C388 430 354 429 345 461',4.8)

    p.layer('02   后臂','Arm.R')
    shape('M103 311 Q77 315 60 345 C43 372 52 406 82 413 C96 417 111 399 103 384 L135 341',5)
    line('M80 406 Q77 395 86 390',3.4)
    shape('M172 264 Q120 266 71 313 Q94 308 113 353 Q151 343 185 326',5.2)
    shape('M70 337 C55 318 76 291 101 313 Q115 322 123 343 L108 360 C102 342 81 317 70 337',4.6)
    line('M117 328 Q127 321 135 303',3.6)

    p.layer('03   双腿','Pelvis')
    # Legs are separate from the torso, with open seams inside the shorts.
    for bone,body,contour in [
        ('Leg.R','M95 420 Q83 468 98 524 L158 539 Q176 509 199 477 L190 412',
        'M95 420 Q83 468 98 524 M158 539 Q176 509 199 477'),
        ('Leg.L','M340 429 Q356 460 358 524 L298 542 Q265 506 236 483 L244 416',
        'M340 429 Q356 460 358 524 M298 542 Q265 506 236 483')]:
        foot='Foot.'+bone[-1]
        def leg_weight(x,y,leg=bone,toe=foot):
            if y>504:
                return blend_along(leg,toe,(0,504),(0,535))(x,y)
            return blend_along('Pelvis',leg,(0,483),(0,506))(x,y)
        clear(body,leg_weight)
        for part in contour.split(' M'):
            line(part if part[0]=='M' else 'M'+part,5.2,leg_weight,.1)
    clear('M95 420 Q210 395 337 421 L344 458 L238 483 Q190 484 163 461 L93 456')
    line('M163 461 Q190 484 238 483',4.7,taper=.3)
    p.layer('04   蹄尖','Foot.R')
    shape('M69 547 C70 499 146 495 168 546 Q124 549 69 547',5.3)
    line('M98 517 Q87 527 85 546',3.8)
    line('M117 519 Q107 530 106 547',4)
    shape('M280 550 C293 495 380 500 377 552 Q332 556 280 550',5.3,'Foot.L')
    line('M329 522 Q341 533 341 553',3.9,'Foot.L')
    line('M351 522 Q363 530 364 553',3.7,'Foot.L')

    p.layer('05   汗衫',blend_along('Pelvis','Spine',(229,420),(229,336)))
    shape('M93 446 Q72 443 85 410 Q102 339 132 304 Q154 261 202 254 L306 255 Q373 286 345 384 Q334 390 352 432 Q361 448 348 451 L338 434 Q223 399 100 434',5)
    line('M89 438 C158 403 277 405 351 444',4.8,taper=.24)
    line('M85 424 C106 408 136 401 166 399',2.9)
    line('M213 393 Q278 396 329 414',3.0)
    line('M105 363 Q118 330 141 304',3.2)
    line('M126 323 Q119 309 123 299',2.6)
    line('M267 356 Q292 363 310 377',3.1)
    line('M307 344 Q293 332 289 314',3.6)

    p.layer('06   远侧巾角','Scarf')
    shape('M157 269 Q114 245 79 247 Q109 289 156 283',4.2)
    shape(oval(112,261,5,4,20),2.9)
    shape(oval(130,269,4,4),2.6)

    p.layer('07   左右耳','Ear.R')
    shape('M215 108 C197 45 180 57 163 66 C151 74 139 67 132 75 C119 88 128 129 149 119 Q174 107 190 86 L200 110',5.2)
    line('M141 120 Q173 104 184 72',3.4)
    def face_weights(x,y):
        if x>=325 and y<164:
            return blend_along('Head','Ear.L',(361,134),(370,68))(x,y)
        if 205<x<307 and y<78:
            return blend_along('Head','Tuft',(270,78),(270,41))(x,y)
        return {'Head':1.}
    p.layer('08   脸与发梢',face_weights)
    shape('M153 133 Q165 91 244 71 Q235 50 214 37 Q236 35 263 53 L248 24 Q282 27 290 68 Q299 64 297 52 Q305 70 298 82 Q312 86 324 96 Q340 75 368 46 C381 52 422 132 392 156 C418 211 390 259 340 273 C269 297 163 283 124 247 C88 208 107 159 153 133',5.25)
    line('M370 61 L357 117 Q381 132 392 156',4.1,taper=.2)
    line('M324 96 L321 107',4.4,'Head',.22)
    line('M244 71 L250 82',4.4,'Head',.23)
    line('M208 100 L229 82 L239 96 L257 83 L275 104 L259 102',3.5,'Head',.12)
    line('M208 100 L218 99',2.8,'Head',.1)

    p.layer('09   眼白','Eye.R')
    shape(oval(180,126,19,28,21),3.8)
    shape(oval(272,139,29,26,-14),3.9,'Eye.L')
    p.layer('10   眼神','Pupil.R')
    p.draw(oval(178,119,6.5,10,12),1.4,3)
    p.draw(oval(260,135,8,10,9),1.6,3,'Pupil.L')
    p.layer('11   眉毛','Brow.R')
    shape('M166 98 Q167 93 172 92 L211 124 Q202 125 166 98',3.3)
    shape('M239 128 Q257 115 303 107 Q311 111 308 116 Q273 119 239 131',3.9,'Brow.L')
    p.layer('12   嘴角与小牙','Smile')
    # A separate viseme control lets speech coexist with a smile and head motion.
    shape('M198 214 Q235 221 265 197 Q252 249 223 245 Q204 241 198 214',4.2,'Jaw')
    line('M211 238 Q228 223 246 234',3.3,'Jaw',.2)
    line('M249 207 Q265 200 269 190',3.7,'Head',.25)
    shape('M249 204 L261 213 Q265 212 269 191',3.4)
    line('M261 184 Q272 186 278 195',3.7,taper=.59)
    p.layer('13   猪鼻','Snout')
    shape('M145 162 C163 116 233 127 243 168 C252 211 187 214 158 199 C144 192 140 179 145 162',4.9)
    shape(oval(169,168,5.8,13.8,17),3.4)
    shape(oval(207,172,6.2,14.4,8),3.6)

    p.layer('14   飘带',blend_along('Knot','Ribbon',(373,279),(467,277)))
    shape('M370 277 C399 247 440 220 482 245 C459 250 453 281 382 286',4.6)
    shape('M370 280 C422 257 475 289 480 307 C432 291 438 333 370 280',4.5)
    for x,y,r in [(416,260,6),(442,251,6.4),(409,291,6),(437,293,6)]:
        shape(oval(x,y,r,r*.85,-18),3)
    shape(oval(366,279,18,13,17),4,'Knot')
    line('M365 272 Q370 278 368 288',3.2,'Knot')

    # Use a union of the two silhouettes. The white second pass clears only
    # the interior line, so rotating the elbow never exposes a cut between cels.
    p.layer('15   袖子','Arm.L')
    sleeve='M277 293 C288 257 358 249 392 296 Q369 303 322 348 Q300 345 289 315'
    clear(sleeve)
    line('M282 281 C322 252 361 265 393 296',5.1,taper=.24)
    line('M289 312 Q302 347 322 348',4.4)
    line('M298 305 Q299 327 310 336',3.4)
    p.layer('16   手臂','Arm.L')
    upper='M324 336 L346 375 C371 411 431 368 396 330 L372 303'
    fore='M389 382 C424 355 385 303 351 335 Q316 358 306 369 C280 402 321 436 355 407 L389 382'
    fore_w=blend_along('Fore.L','Hand.L',(343,378),(305,399))
    shape(upper,10)
    shape(fore,10,fore_w)
    p.layer('17   肘部遮挡','Arm.L')
    clear(upper)
    clear(fore,fore_w)
    p.layer('18   袖口','Arm.L')
    shape('M308 340 C312 310 366 278 390 290 Q408 302 395 320 Q380 288 328 345 Q324 351 330 356 Q313 357 308 340',4.4)
    p.layer('19   蹄缝','Hand.L')
    line('M305 407 Q303 393 323 385',4.1)
    line('M347 411 Q351 405 358 400',2.6,fore_w)
    p.layer('20   领巾','Scarf')
    shape('M145 261 Q170 260 206 275 C250 260 311 239 354 269 Q304 252 191 336 Q155 302 145 261',5)
    line('M198 278 Q218 272 235 266',3.3)
    for x,y,r in [(162,271,5.5),(178,286,6.5),(196,305,8),(227,289,8),(259,276,7),(291,265,4)]:
        shape(oval(x,y,r,r*.94),3.1)
    return p.finish()
