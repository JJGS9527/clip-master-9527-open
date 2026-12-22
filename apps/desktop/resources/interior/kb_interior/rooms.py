"""Public-space furniture assemblies, in metres. Positive Y is the back face."""
from math import pi,cos,sin,radians,exp
from . import architecture, lighting
from . import upholstery as soft, details

def dining(g,root,x,y):
    g.rounded('餐桌 · 实木面',(0,0,.737),(1.556,.84,.036),.138,'walnut',root,edge=.007)
    g.rounded('餐桌 · 内收斜底',(0,0,.710),(1.499,.782,.022),.122,'smoke',root,edge=.008)
    for s in (-1,1):
        g.box('餐桌 · 长围板',(0,s*.253,.672),(1.22,.035,.067),'smoke',.003,root)
        g.box('餐桌 · 短围板',(s*.607,0,.672),(.035,.506,.067),'walnut',.003,root)
        for t in (-1,1):
            g.rod('餐桌 · 落地脚',(s*.653,t*.306,.014),(s*.603,t*.248,.71),.024,'walnut',root,.042)
            g.cyl('脚端 · 拉丝铜',(s*.653,t*.306,.015),.0248,.030,'bronze',root)
    for i,(s,t,deg) in enumerate([(-1,-1,178),(1,-1,182),(-1,1,-2),(1,1,3)]):
        chair=soft.chair(g,root,(s*.373,t*(.616+.009*(i%3)),0),deg,False,i)
        if g.plan.get("pull"):
            cfg=g.plan["pull"]
            a=cfg["start"]
            b=a+cfg["duration"]
            c=b+cfg["hold"]
            d=c+cfg["duration"]
            if not a<b<=c<d or g.at(d)>=g.walk:
                raise ValueError('餐椅后撤演示需要在俯视阶段完成')
            origin=chair.location.copy()
            for sec,ratio in ((a,0),(b,1),(c,1),(d,0)):
                chair.location.y=origin.y+t*cfg["distance"]*ratio
                chair.keyframe_insert('location',frame=g.at(sec))
        details.setting(g,root,s*.371,t*.221,0 if t<0 else 180,i)
    details.vase(g,root,(0,.005,.755),.88,'porcelain')
    lighting.pendant(g,x,y,root)

def study(g,root):
    # Forward setback allows a full-height curtain to travel behind the desk.
    g.rounded("书桌 · 白橡实芯",(0,.281,.735),(1.633,.623,.036),.026,"oak",root,edge=.004)
    g.box('书桌 · 后枨',(0,.50,.651),(1.526,.047,.139),'walnut',.004,root)
    for s in (-1,1):
        g.rod("书桌 · 左腿",(-.753,.28+s*.264,.005),(-.734,.28+s*.223,.725),.019,'smoke',root,.031)
    g.box("书桌 · 左拉条",(-.739,.282,.676),(.043,.453,.088),'smoke',.005,root)
    g.box("书桌 · 文件柜底座",(.594,.283,.043),(.344,.477,.086),'smoke',.005,root)
    g.box("书桌 · 文件柜",(.594,.279,.397),(.390,.537,.638),'oak',.004,root)
    for i,(z,h) in enumerate(((.227,.283),(.455,.162),(.625,.164))):
        g.box("书桌 · 抽屉前板",(.594,.004,z),(.377,.022,h),'oak',.002,root)
        g.box("书桌 · 铜拉手",(.594,-.012,z+h*.25),(.145,.025,.007),'bronze',.002,root)
    g.rounded("桌面 · 皮垫",(-.117,.243,.7545),(.72,.418,.003),.019,'velvet',root,edge=.001)
    details.laptop(g,root,(-.125,.273,.756))
    details.desk_lamp(g,root,(-.676,.411,.753))
    details.books(g,root,(.595,.342,.753),-5,n=2,sc=.81)
    details.mug(g,root,(.365,.128,.754),27)
    g.prop('potted_plant_04','多肉植物',(-.54,.445,.753),root,.63,47)
    g.box('书写 · 便签本',(-.564,.098,.762),(.148,.193,.018),'paper',.003,root,(0,0,.07))
    g.rod("书写 · 笔",(-.59,.035,.776),(-.548,.17,.776),.005,'graphite',root)
    g.rod("书写 · 笔尖",(-.593,.025,.776),(-.59,.035,.776),.001,'gold',root,.005)
    g.cyl('走线孔',(.227,.494,.754),.028,.005,'ink',root)
    g.tube("台灯 · 电源线",[(-.674,.47,.758),(-.55,.57,.758),(.121,.565,.76),(.227,.494,.752)],
           .0024,'graphite',root,curved=True)
    soft.chair(g,root,(-.149,-.30,0),175,True)

def coffee(g,root):
    soft.rug(g,root,(0,.407,.0003),(2.29,1.92))
    for i in range(24):
        a=2*pi*i/24
        g.rod('茶几 · 圆角格栅',(cos(a)*.216,sin(a)*.182,.03),
              (cos(a)*.15,sin(a)*.126,.335),.025,'smoke',root,.019)
    plinth=g.cyl("茶几 · 底托",(0,0,.027),.244,.031,"brown",root,n=72,r=.004)
    plinth.scale.y=.828
    core=g.lathe("茶几 · 木芯",(0,0,0),[(0,.027),(.215,.027),(.15,.331),(0,.331)],'smoke',root,n=64)
    core.scale.y=.835
    for idx,(z,r,m,h) in enumerate([(.333,.38,'bronze',.019),(.360,.421,'counter',.037)]):
        p=g.cyl("茶几 · 台面" if idx else "茶几 · 收边",(0,0,z),r,h,m,root,n=96,r=.006)
        p.scale.y=.739
    details.books(g,root,(-.133,-.044,.3785),-9,2,.89)
    details.mug(g,root,(.148,-.106,.379),32,'porcelain')
    details.vase(g,root,(.115,.112,.379),.61,'cup',True,88)

def shelf(g,root):
    g.box('餐边柜 · 内收地脚',(0,0,.043),(1.508,.263,.086),'brown',.003,root)
    g.box("餐边柜 · 柜体",(0,.002,.428),(1.633,.312,.691),"smoke",.004,root)
    for i in range(4):
        x=(i-1.5)*.398
        g.box('餐边柜 · 门板',(x,-.159,.419),(.395,.018,.651),'walnut',.003,root)
        g.cyl("柜扣",(x+(.161 if i%2==0 else -.161),-.178,.643),.010,.019,'gold',root,(pi/2,0,0))
    details.books(g,root,(-.371,0,.774),3)
    details.vase(g,root,(.493,.027,.774),.87,'cup')


def quilt(g,parent):
    """Fitted bedclothes with a graduated turnover at the edge and a folded foot throw."""
    for top in (False,True):
        vs,fs,uv=[],[],[]
        n,m = 130,106 if not top else 56
        for j in range(m+1):
            v=j/m
            for i in range(n+1):
                u=i/n
                t=abs(2*u-1)
                # Arc around the mattress corner, then a free fall under gravity.
                d=(t-.676)*1.148
                side=max(0.,d)
                turn=min(1.,side/.126)
                x0=min(.776,t*1.148)+.083*sin(turn*pi/2)+.013*(side*.8)
                x=x0*(1 if u>=.5 else -1)
                y=(-1.016+1.582*v) if not top else (-.927+.481*v)
                fold=.009*sin(46*u+7*v)+.012*sin(15*u-10*v)+.004*cos(80*u-5*v)
                x += fold*turn+.019*(v-.46)
                y += .022*sin(8*u+.54)+.007*sin(17*u+1.5*v)
                z=.567-.083*(1-cos(turn*pi/2))-max(0.,side-.126)
                z += (.016*cos(10*u+sin(4*v))+.012*sin(22*v+8*u)+.003*sin(44*v-23*u))*(1-turn)
                z += .025*sin(pi*u)*sin(v*pi)
                # Compression ridges where the fabric is tucked at the mattress sides.
                if not top:
                    z += (.0058*sin(73*v+22*u+sin(37*u+v))+.0036*sin(110*v-20*u+1.6*sin(11*u))+
                          .003*sin(114*u+34*v+sin(49*u)))*(.28+.72*t)
                    z -= .012*exp(-((v-.78-.034*sin(12*u))/.025)**2)
                    z += .006*sin(74*u+v*9)*exp(-((v-.8)/.14)**2)
                if v>.84 and not top:
                    z+=.042*sin((v-.84)*pi/.16)
                if top:
                    # The folded runner rides above the duvet, with short ridges across the width.
                    z=.647-.083*(1-cos(turn*pi/2))-max(0.,side-.126)
                    z+=(.014*sin(39*v+7*u)+.018*sin(14*v+sin(20*u))+fold)*(.96-.45*turn)
                    x+=.037*turn*(1 if x>.0 else -1)
                vs.append((x,y,z))
                uv.append((u*2.3,v*(.50 if top else 1.56)))
                k=j*(n+1)+i
                if i and j:
                    fs.append((k-n-2,k-n-1,k,k-1))
        q=g.mesh('羊毛床尾毯' if top else '被芯 · 垂褶',vs,fs,'throws' if top else 'whiteCotton',parent,smooth=True,uv=uv)
        mod=q.modifiers.new('织物厚度','SOLIDIFY')
        mod.thickness=.046 if top else .071
        mod.offset=-.84
        for row in [0,m]:
            g.tube('被面 · 缉线',vs[row*(n+1):(row+1)*(n+1)],.0037,'flax' if top else 'whiteCotton',parent,detail=2)

def sconce(g, parent, p, a=0, shade='task'):
    q=g.group("壁灯 · 磨砂筒",p,a,parent=parent)
    g.cyl('壁灯 · 底座',(0,-.019,0),.069,.038,'bronze',q,(pi/2,0,0),r=.002)
    g.rod('壁灯 · 支撑',(0,-.033,0),(0,-.116,0),.012,'gold',q)
    g.cyl('壁灯 · 灯室',(0,-.120,0),.046,.088,'bronze',q,r=.0025,n=64)
    for sign in (-1,1):
        g.cyl('壁灯 · 柔光筒',(0,-.12,sign*.134),.039,.183,shade,q,r=.006,n=56)
        g.cyl('壁灯 · 端圈',(0,-.12,sign*.223),.0398,.006,"gold",q,n=56)
        lighting.light(g,'壁灯 · 洗墙',(0,-.12,sign*.230),(0,.014,sign*.48),
                       2.14,.068,q,spread=132)
    return q

def bed(g,root):
    g.box("床头 · 木饰面",(0,.992,.624),(2.139,.052,1.248),'walnut',.005,root)
    g.box('床头 · 压条',(0,.95,1.24),(2.132,.048,.016),'bronze',.002,root)
    soft.cushion(g,"床头 · 软包",(0,.904,.711),(1.646,.116,.846),
                 "upholstery",root,radius=.05,fullness=.007)
    g.rounded("床箱 · 底座",(0,-.062,.15),(1.52,1.85,.281),.08,'walnut',root,edge=.008)
    soft.cushion(g,'床架 · 围布',(0,-.077,.24),(1.642,1.881,.189),'linenGrey',root,radius=.055,fullness=.004)
    soft.cushion(g,"床垫",(0,-.063,.414),(1.597,1.903,.19),'whiteCotton',root,radius=.051,fullness=.008)
    for side in (-1,1):
        soft.cushion(g,"双层睡枕",(side*.384,.62,.61),(.714,.448,.125),'whiteCotton',root,
                     (.21,-.049*side,.035*side),radius=.086,fullness=.049,seed=5+side)
        soft.cushion(g,"靠枕",(side*.368,.535,.768),(.668,.442,.148),'linen',root,
                     (1.06,.035*side,.06*side),radius=.073,fullness=.061,seed=2+side)
        x=.94*side
        g.box('床头 · 悬浮抽屉',(x,.727,.477),(.262,.43,.16),'walnut',.007,root)
        g.box('床头 · 抽屉前板',(x,.51,.472),(.247,.017,.139),'smoke',.002,root)
        g.box('床头 · 石面',(x,.719,.568),(.269,.452,.023),'counter',.003,root)
        architecture.socket(g,root,(x,.957,.826),dark=True)
        sconce(g,root,(x,1.059,1.576))
    details.books(g,root,(-.939,.718,.5795),3,n=2,sc=.65)
    details.vase(g,root,(.938,.696,.5795),.515,'cup')
    quilt(g,root)
    details.picture(g,root,(0,1.045,1.816),0,1.306,.642,'arch')


def compact_bed(g,root):
    """1400 x 1900 mattress, storage ledge over the pillow line, no bedside blocks in the aisle."""
    g.box("床头 · 通长背板",(0,.996,.59),(1.826,.054,1.18),'walnut',.005,root)
    g.box("床头 · 开放搁板",(0,.936,1.162),(1.831,.175,.033),'walnut',.003,root)
    g.box("搁板 · 挡边",(0,.851,1.180),(1.828,.008,.014),'bronze',.0015,root)
    soft.cushion(g,"床头 · 软包",(0,.913,.703),(1.43,.113,.808),
                 "upholstery",root,radius=.043,fullness=.008)
    g.rounded("床箱 · 内缩底座",(0,-.062,.15),(1.35,1.85,.281),.08,'walnut',root,edge=.008)
    soft.cushion(g,'床架 · 围布',(0,-.077,.24),(1.434,1.88,.189),'linenGrey',root,radius=.055,fullness=.004)
    soft.cushion(g,"床垫 · 1400×1900",(0,-.064,.414),(1.4,1.9,.19),'whiteCotton',root,radius=.051,fullness=.008)
    for s in (-1,1):
        soft.cushion(g,"睡枕",(s*.338,.607,.607),(.645,.437,.125),'whiteCotton',root,
                     (.21,-.022*s,.055*s),radius=.076,fullness=.041,seed=4+s)
        g.prop('throw_pillows_01','亚麻枕套',(s*.333,.457,.571),root,(1.26,.77,.916),
               4*s,'pillow02','linen' if s==1 else 'whiteCotton',(-.135,.032*s))
        x=.805*s
        architecture.socket(g,root,(x,.962,.805),dark=True)
        sconce(g,root,(x,1.064,1.606))
    g.prop('throw_pillows_01','靠垫 · 橄榄绿',(.063,.296,.566),root,(.881,.57,.625),-6,
           'pillow01','moss',(-.16,-.024))
    details.vase(g,root,(.604,.939,1.1785),.51,'cup')
    details.books(g,root,(-.655,.939,1.1785),-87,n=2,sc=.552)
    sheet=g.group('床品 · 1400',parent=root)
    sheet.scale.x=.877
    quilt(g,sheet)
    details.picture(g,root,(0,1.052,1.82),0,1.22,.618,'arch')

