"""Assemble all furnished areas. Chairs/sofa are centred on their true occupied footprints."""
from . import rooms, upholstery, joinery, bath, details, architecture, lighting
from .model import animate

NAMES = {'entry':'玄关 · 封闭鞋柜与换鞋凳','dining':'四人餐桌','study':'临窗书桌','sofa':'双人沙发',
         'coffee':'茶几与地毯','kitchen':'开放厨房','kitchenWall':'厨房与冰箱高柜','bed':'卧室','compactBed':'卧室 · 1400 双人床',
         'showerCorner':'靠墙淋浴间','wardrobe':'衣柜','vanity':'浴室柜','shower':'淋浴区','toilet':'坐便器','plant':'阔叶盆栽','fern':'矮株盆栽','shelf':'餐边柜'}

def furnish(g, item, when):
    kind,x,y,angle=item
    g.section('家具 · '+NAMES[kind])
    root=g.group(NAMES[kind],(x,y,0),angle,when)
    root['类型']=kind
    first=len(g.created)
    if kind=='dining':
        rooms.dining(g,root,x,y)
    elif kind in ('entry','wardrobe'):
        getattr(joinery,kind)(g,root,g.soffit)
    elif kind in ('kitchen','kitchenWall'):
        joinery.kitchen(g,root,g.soffit,kind=='kitchenWall')
    elif kind=='showerCorner':
        bath.shower(g,root,True)
    elif kind in ('vanity','shower','toilet'):
        getattr(bath,kind)(g,root)
    elif kind=='sofa':
        upholstery.sofa(g,root)
    elif kind=='compactBed':
        rooms.compact_bed(g,root)
    elif kind=='fern':
        g.prop('potted_plant_02','矮株盆栽',(0,0,0),root)
    elif kind=='plant':
        g.prop('potted_plant_01','落地盆栽',(0,0,0),root,.94,32)
    elif kind in ('coffee','study','bed','shelf'):
        getattr(rooms,kind)(g,root)
    else:
        raise ValueError('未知家具 '+kind)
    if g.cut and kind in ('entry','kitchen','kitchenWall','wardrobe'):
        for obj in g.created[first:]:
            if obj.type!='MESH' or obj.animation_data:
                continue
            p=obj.parent
            height=obj.location.z
            while p and p!=root:
                height+=p.location.z
                p=p.parent
            if height>1.18:
                g.tour(obj,both=True)
    g.stats['furniture'].append(dict(kind=kind, location=[x,y], angle=angle, start=when))
    return root

def mounts(g):
    g.section("墙面 · 装饰与电气")
    parent=g.group('墙面安装',(0,0,0),when=(g.finish-1)/g.fps)
    if len(g.plan.get('mounts',[]))>100:
        raise ValueError('壁挂物数量过多')
    first=len(g.created)
    for kind,x,y,z,a in g.plan.get("mounts",[]):
        if not .1<=z<=g.soffit:
            raise ValueError('壁挂物超出安装范围')
        if kind=='art':
            details.picture(g,parent,(x,y,z),a,.823,1.035)
        elif kind=='sconce':
            rooms.sconce(g,parent,(x,y,z),a)
        elif kind in ('switch','socket'):
            architecture.socket(g,parent,(x,y,z),a,kind=='switch')
        elif kind=='thermostat':
            root=g.group("温控器",(x,y,z),a,parent=parent)
            g.box('温控器 · 底板',(0,0,0),(.1,.02,.12),'cream',.006,root)
            g.box('温控器 · 屏幕',(0,-.012,.008),(.08,.009,.065),'enamel',.003,root)
            for i in range(3):
                g.box('温控器 · 指示灯',((i-1)*.019,-.017,-.008),(.01,.002,.002),'display',.0004,root)
        elif kind=='towels':
            root=g.group('浴巾架',(x,y,z),a,parent=parent)
            for s in (-1,1):
                g.rod('安装座',(s*.25,0,0),(s*.25,-.116,0),.012,'chrome',root)
            g.rod('毛巾杆',(-.265,-.116,0),(.265,-.116,0),.01,'chrome',root)
            for s in (-1,1):
                upholstery.cushion(g,'浴巾',(s*.109,-.113,-.184),(.192,.048,.415),
                                    'towel',root,radius=.012,fullness=.004)
        else:
            raise ValueError('未知壁挂物 '+str(kind))
    g.detail(first)
