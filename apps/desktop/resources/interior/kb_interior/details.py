"""Objects at hand scale. Local XY is the tabletop, positive Y is the far side."""
from math import sin,cos,radians,pi
from random import Random
from . import lighting
from .botanicals import vase

def graphic(g,name,parent,pos,width,height,key,face='front'):
    x,y,z=pos
    if face == 'top':
        vertices=[(x+a*width/2,y+b*height/2,z) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    else:
        vertices=[(x+a*width/2,y,z+b*height/2) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    return g.mesh(name,vertices,[(0,1,2,3)],'print/'+key,parent,uv=[(0,0),(1,0),(1,1),(0,1)])

def picture(g, parent, p, angle, width, height, key='coast'):
    root = g.group('装裱 · '+key,p,angle,parent=parent)
    g.box('装裱 · 橡木框',(0,0,0),(width,.038,height),'smoke',.002,root)
    g.box('装裱 · 卡纸',(0,-.0196,0),(width-.026,.002,height-.026),'paper',.001,root)
    graphic(g,'棉布画芯',root,(0,-.0212,0),width-.104,height-.104,key)
    for s in (-1,1):
        g.box("装裱 · 框边",(s*(width/2-.006),-.026,0),(.012,.017,height),'smoke',.0015,root)
        g.box("装裱 · 框边",(0,-.026,s*(height/2-.006)),(width-.024,.017,.012),'smoke',.0015,root)
    return root

def books(g,parent,pos,angle=0,n=2,sc=1.):
    root = g.group("随手读物",pos,angle,parent=parent)
    root.scale = (sc,)*3
    ht = 0
    for i in range(n):
        h = (.028,.018,.032)[i%3]
        w,d = .242-i*.019,.303-i*.021
        book = g.group("硬壳书封",(0,0,ht),(-5,1,-2)[i%3],parent=root)
        mat = ('ink','ivory','rust')[i%3]
        g.box("书芯",(.002,0,h/2),(w-.007,d-.007,h-.004),'paper',.001,book)
        for a in (.001,h-.001):
            g.box("棉麻封面",(0,0,a),(w,d,.002),mat,.0006,book)
        g.box("精装书脊",(-w*.5+.001,0,h/2),(.004,d-.001,h-.003),mat,.0017,book)
        if i==n-1:
            graphic(g,'设计年刊',book,(0,0,h+.0002),w-.001,d-.001,'book','top')
        ht += h
    return root

def mug(g, parent, p, angle=0, mat="cup", filled=True):
    root = g.group("手工釉 · 杯",p,angle,parent=parent)
    g.lathe('咖啡杯',(0,0,0),[(0,.003),(.021,.003),(.023,0),(.029,0),(.032,.006),
        (.035,.010),(.038,.018),(.039,.034),(.040,.081),(.0395,.085),(.038,.086),
        (.0365,.085),(.036,.082),(.035,.023),(.033,.015),(.026,.010),(0,.010)],mat,root,n=64)
    g.tube('杯把',[(.038,0,.068),(.055,0,.068),(.067,0,.056),(.064,0,.039),
                   (.052,0,.026),(.035,0,.023)],.0048,mat,root,curved=True)
    if filled:
        g.cyl('咖啡液面',(0,0,.067),.0359,.004,'coffee',root,n=64)
        g.lathe('咖啡 · 油脂',(0,0,.069),[(.032,.0002),(.035,.0002),(.036,.001)],'honey',root,n=64)
    return root

def bowl(g, parent, p, scale=1, mat='porcelain'):
    o = g.lathe('陶碗 · 足圈与沿口',p,[(0,.004),(.038,.004),(.039,0),(.046,0),(.047,.005),
        (.057,.009),(.081,.016),(.106,.028),(.124,.045),(.136,.067),(.139,.077),(.138,.079),
        (.135,.079),(.132,.076),(.123,.055),(.104,.036),(.086,.026),(.064,.019),(.035,.014),(0,.014)],mat,parent)
    o.scale=(scale,)*3
    return o

def fruit(g,parent,p):
    root = g.group('水果碗',p,parent=parent)
    bowl(g,root,(0,0,0),1.03,'limestone')
    for i,(x,y,z,a) in enumerate([(-.058,.029,.026,.8),(.029,.054,.028,.89),(.056,-.041,.026,.75)]):
        g.prop('food_apple_01','苹果',(x,y,z),root,a,72*i)
    for i,(x,y,z,a) in enumerate([(-.031,-.050,.069,93),(-.056,.003,.131,55),(.027,.014,.136,134)]):
        g.prop('lemon','柠檬',(x,y,z),root,1.0,a,tilt=(.84+i*.36,0))
    return root

def setting(g, parent, x,y,angle,i):
    root = g.group(f"餐位 {i+1}",(x,y,.755),angle,parent=parent)
    g.rounded('餐垫 · 水洗亚麻',(0,0,.0015),(.482,.322,.003),.021,'linen',root,edge=.00065)
    g.lathe('骨瓷 · 主盘',(0,0,.003),[(0,.004),(.06,.004),(.062,0),(.068,0),(.069,.005),
            (.086,.007),(.112,.018),(.123,.021),(.126,.023),(.126,.025),(.122,.026),(.107,.022),
            (.087,.014),(.060,.011),(0,.011)],'porcelain',root,n=80)
    g.lathe('陶盘 · 细釉边',(0,0,.003),[(.122,.0261),(.1233,.0261),(.124,.0257)],"bronze",root,n=80)
    g.lathe('骨瓷 · 小盘',(0,0,.014),[(0,.002),(.048,0),(.061,.002),(.079,.009),
            (.088,.013),(.089,.016),(.087,.018),(.081,.016),(.065,.010),(.043,.007),(0,.007)],'ivory',root)
    # Two place settings are served, the others are ready to use.
    if i in (0,3):
        g.prop('croissant','烘焙面包',(-.002,.003,.022),root,.78,18+16*i)
    else:
        g.rounded("折叠餐巾",(0,.001,.032),(.074,.181,.01),.007,"flax",root,(0,0,.09),.003)
        g.box("餐巾 · 铜束环",(0,.001,.038),(.081,.018,.004),"bronze",.0019,root,(0,0,.09))
    for k in range(2):
        g.rod('木筷',(.161+k*.012,-.116,.007),(.161+k*.009,.106,.019),.0037,'brown',root,.0023,n=12)
    g.box("筷架",(.166,.062,.009),(.039,.013,.011),'porcelain',.004,root)
    g.lathe('水杯',(-.176,.105,.004),[(0,.001),(.028,.001),(.030,.003),(.035,.091),
            (.034,.094),(.0325,.093),(.028,.012),(.023,.009),(0,.009)],'glass',root,n=56)
    g.lathe("薄壁杯 · 杯沿",(-.176,.105,.004),[(.033,.093),(.0336,.0946),(.0348,.094),(.035,.0925)],
            "crystal",root,n=64)
    return root

def laptop(g,parent,p):
    root=g.group('窗边工作台 · 笔记本',p,-4,parent=parent)
    g.rounded('铝合金 · 下壳',(0,0,.0078),(.359,.239,.014),.012,'metal',root,edge=.0027)
    g.rounded('键盘区',(0,.036,.0149),(.307,.104,.0018),.005,'graphite',root,edge=.0004)
    for s in (-1,1):
        g.box("音孔网",(s*.164,.037,.015),(.009,.099,.001),'graphite',.0003,root)
        g.cyl('转轴',(s*.126,.106,.019),.0069,.076,'black',root,(0,pi/2,0))
    for j in range(6):
        num = 15 if j else 9
        unit = .297/(num if j else 14)
        x = -.1485
        for i in range(num):
            w = unit*(6 if not j and i==4 else 1)
            g.box('键帽',(x+w/2,-.006+j*.017,.0161),(w-.0022,.0149,.0021),'black',.00065,root)
            if j:
                g.box('键标',(x+w*.38,-.005+j*.017,.01722),(.0024,.0017,.0002),'plinth',.00005,root)
            x+=w
    g.rounded('触控板 · 切边',(0,-.067,.01493),(.133,.078,.0008),.005,'graphite',root,edge=.0002)
    g.rounded('触控板',(0,-.067,.01504),(.131,.076,.0008),.005,'metal',root,edge=.0002)
    lid=g.group('屏幕 · 阻尼铰链',(0,.107,.017),parent=root)
    lid.rotation_euler.x=-radians(15.)
    g.rounded('显示屏 · 背板',(0,.0017,.115),(.36,.232,.0055),.01,'metal',lid,(pi/2,0,0),.0016)
    g.rounded('显示屏 · 黑边',(0,-.0017,.115),(.358,.23,.002),.009,'enamel',lid,(pi/2,0,0),.0005)
    graphic(g,"屏幕 · 户型编辑",lid,(0,-.0028,.117),.343,.207,'screen')
    g.cyl("摄像头",(0,-.0029,.226),.0019,.0009,'ink',lid,(pi/2,0,0))
    return root

def desk_lamp(g,parent,p):
    q=g.group('阅读灯',p,-28,parent=parent)
    g.cyl("台灯 · 大理石配重",(0,0,.014),.085,.028,'limestone',q,r=.003)
    g.cyl("脚套",(0,0,.047),.017,.049,'bronze',q)
    g.rod("台灯 · 第一节",(0,0,.048),(-.053,0,.32),.0065,'graphite',q)
    g.rod("台灯 · 平衡杆",(-.1,0,.307),(.172,0,.434),.0063,'bronze',q)
    g.cyl("调节铰链",(-.053,0,.327),.014,.029,"gold",q,(pi/2,0,0))
    g.cyl("调节铰链",(.165,0,.432),.013,.029,"gold",q,(pi/2,0,0))
    g.rod("灯头支架",(.165,0,.432),(.165,0,.407),.009,"metal",q)
    g.lathe("台灯 · 喷砂罩",(.165,0,.34),[(.093,0),(.093,.005),(.081,.03),(.054,.053),
        (.023,.069),(0,.072)],"graphite",q)
    g.cyl("台灯 · 下沿",(.165,0,.343),.095,.005,"gold",q)
    g.cyl("台灯 · 柔光片",(.165,0,.339),.09,.005,"task",q)
    lighting.light(g,"工作灯",(.165,0,.332),(.238,0,.0),2.14,.116,q,spread=112)
