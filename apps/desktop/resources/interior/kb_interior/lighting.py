"""Window lighting, recessed ceilings, fitted luminaires and task lights."""
from math import pi, radians, sin, cos, atan2, log, ceil
from mathutils import Vector
import bpy
from . import materials
from .model import animate, aim
from .layout import inside, distance

def temperature(k):
    # Blackbody approximation, converted from 8-bit sRGB to linear RGB.
    k = k / 100.
    def clamp(x):
        return (max(.0, min(255., x))/255.)**2.2
    return (1., clamp(99.4708*log(k)-161.1196), clamp(138.5177*log(k-10.)-305.0448))

def light(g, name, pos, look, watts, size, parent=None, kind='AREA', color=None, channel='accentPower',
          visible='tour', beam=56, spread=125):
    data = bpy.data.lights.new(name, kind)
    data.color = color or temperature(g.settings['warmth'])
    data.energy = watts*(g.settings['lamps']*g.settings[channel] if channel else 1.)
    if kind == 'AREA':
        if isinstance(size, tuple):
            data.shape = 'RECTANGLE'
            data.size, data.size_y = size
        else:
            data.shape = 'DISK'
            data.size = size
        data.spread = radians(spread)
    elif kind == 'SPOT':
        data.shadow_soft_size = size
        data.spot_size = radians(beam)
        data.spot_blend = .78
    elif kind == 'SUN':
        data.angle = radians(size)
    obj = g.obj(name, data, pos, parent)
    aim(obj, pos, look)
    if visible in ('tour','interior'):
        g.tour(obj,both=visible=='interior')
    elif visible == 'studio':
        g.tour(obj, False)
    if channel:
        obj['回路'] = channel
        obj['初始功率'] = watts
        obj['跟随色温'] = color is None
        g.stats['lights'].append({'type': name, 'channel': channel, 'wattsCycles': round(data.energy, 3)})
    return obj

def world(g):
    sc, cfg = g.scene, g.settings
    sc.world = bpy.data.worlds.new('庭院日光 · 环境与反射')
    sc.world.use_nodes = True
    nt = sc.world.node_tree
    link = nt.links.new
    def node(t, x, y):
        n = nt.nodes.new('ShaderNode'+t)
        n.location = (x,y)
        return n
    coord = node('TexCoord', -1280, 100)
    mapping = node('Mapping', -1030, 100)
    mapping.inputs['Rotation'].default_value.z = radians(cfg['outdoorRotation'])
    env = node('TexEnvironment', -730, 100)
    env.image = materials.image(g, 'courtyard.hdr')
    link(coord.outputs['Generated'], mapping.inputs['Vector'])
    link(mapping.outputs[0], env.inputs[0])
    bg = nt.nodes.get('Background')
    bg.location = (260, 90)
    nt.nodes.get("World Output").location = (510, 90)
    # The HDR panorama is used for sightlines and reflections. A desaturated sky of equal
    # scale plus the explicit sun avoids duplicating the photographed solar disc in shadows.
    sky = node('MixRGB', -126, 110)
    sky.inputs[1].default_value = (.69, .80, .97, 1)
    sky.inputs[0].default_value = 0
    link(env.outputs[0], sky.inputs[2])
    path = node('LightPath', -920, -280)
    cam = node('Math', -591, -210)
    cam.operation = 'MAXIMUM'
    link(path.outputs['Is Camera Ray'], cam.inputs[0])
    link(path.outputs['Is Glossy Ray'], cam.inputs[1])
    link(cam.outputs[0], sky.inputs[0])
    link(sky.outputs[0], bg.inputs['Color'])
    strength = node("MixRGB", -124, -183)
    strength.name = '分离环境亮度'
    mapping.name = '室外方向'
    level = cfg['daylight']
    strength.inputs[1].default_value = (level,)*3+(1.,)
    strength.inputs[2].default_value = (cfg['outdoorLight']*3.3,)*3+(1.,)
    link(cam.outputs[0], strength.inputs[0])
    link(strength.outputs[0], bg.inputs['Strength'])
    g.section('02 · 窗外与漫射光')
    a,b = radians(cfg['sunAzimuth']), radians(cfg['sunAngle'])
    sun = (8*cos(a)*cos(b), 8*sin(a)*cos(b), 8*sin(b))
    light(g, '斜入日光', sun, (0,0,0), cfg['sun'], cfg['sunSize'], kind='SUN', color=(1.,.81,.596),
          channel=None, visible='interior')
    w,h = g.cad['size']
    light(g, '俯视柔光', (w*.25,h*.62,g.height+4.5), (w/2,h/2,0), 620., 4.3,
          color=(1.,.967,.914), visible='studio', channel=None)
    g.tour(g.box('俯视底板', (w/2,h/2,-.257), (w*12,h*15,.08),'platform',0),False)

def window_light(g, x, y, z, length, height, dx, dy):
    """Place a large sky light outside the glazing, never a floating fill in the room."""
    p = (x-dx*.18, y-dy*.18, z)
    o = light(g, '窗外天空漫射', p, (x+dx*2., y+dy*2., z-.61),
              37*length*height*g.settings['daylight'], (length*.9,height*.89),
              color=(.81,.889,1.), channel=None, spread=146,visible='interior')
    o['天光系数'] = 37*length*height
    if hasattr(o.data,'specular_factor'):
        o.data.specular_factor = 0.
    if hasattr(o, 'visible_glossy'):
        o.visible_glossy = False

def recessed(g, x, y, z):
    """A real cut-out, trim ring, deep anti-glare housing and recessed lens."""
    p = (x,y,z)
    g.tour(g.lathe('筒灯 · 抹灰收边', p, [(.043,.002),(.043,-.0008),(.041,-.0022),
            (.035,-.0022),(.033,-.001),(.033,.006)], 'ceiling', closed=True))
    g.tour(g.lathe('筒灯 · 黑色防眩杯', p, [(.035,.0),(.033,-.0015),(.031,.0005),
            (.019,.032),(.019,.042),(.031,.042),(.035,.015)], 'graphite', closed=True))
    g.tour(g.cyl('筒灯 · COB 透镜', (x,y,z+.035), .020, .008, 'filament', n=48))
    light(g, '防眩下照', (x,y,z-.006), (x,y,0), 9., .023, kind='SPOT', beam=61, channel='fixturePower')

def panel(g, rect, z, holes):
    """Tessellate an actual circular opening in each cell of the ceiling board."""
    x0,y0,x1,y1 = rect
    if min(x1-x0,y1-y0) <= .001:
        return
    if not holes:
        if g is None:
            return
        return g.tour(g.box('吊顶 · 底板', ((x0+x1)*.5,(y0+y1)*.5,z+.009),
                            (x1-x0,y1-y0,.018), 'ceiling', 0))
    if len(holes)>1:
        # Split on the longest gap between fixture centres. No overlapping boards.
        choices = []
        for axis in (0,1):
            ordered = sorted(holes, key=lambda p:p[axis])
            for j in range(1,len(ordered)):
                a, b = ordered[j-1][axis], ordered[j][axis]
                choices.append((b-a, axis, (a+b)/2, j, ordered))
        gap, i, mid, j, ordered = max(choices, key=lambda k:k[0])
        if gap < .105:
            raise ValueError('相邻筒灯开孔过近')
        a,b = list(rect), list(rect)
        a[i+2] = b[i] = mid
        panel(g, a, z, ordered[:j])
        panel(g, b, z, ordered[j:])
        return
    x,y = holes[0]
    if min(x-x0,y-y0,x1-x,y1-y)<.047:
        raise ValueError(f"筒灯 ({x},{y}) 离吊顶或灯槽边缘太近")
    if g is None:
        return
    angles = {round(i*pi/24,8) for i in range(48)}
    angles.update(round(atan2(b-y,a-x)%(2*pi),8) for a in (x0,x1) for b in (y0,y1))
    verts, faces = [], []
    for t in sorted(angles):
        dx,dy = cos(t),sin(t)
        d = min(((x1 if dx>0 else x0)-x)/dx if abs(dx)>.00001 else 1e4,
                ((y1 if dy>0 else y0)-y)/dy if abs(dy)>.00001 else 1e4)
        verts.extend([(x+.036*dx,y+.036*dy,z), (x+d*dx,y+d*dy,z), (x+.036*dx,y+.036*dy,z+.018)])
    for i in range(0,len(verts),3):
        j = (i+3)%len(verts)
        faces.extend([(i,j,j+1,i+1), (i,i+2,j+2,j)])
    g.tour(g.mesh("吊顶 · Φ72 开孔", verts, faces, "ceiling"))
    recessed(g,x,y,z)


def cove(g, a, b):
    """Local +Y faces the tray. The strip is shielded by a 48 mm upstand."""
    x,y = a
    u,v = b
    length = ((x-u)**2+(y-v)**2)**.5
    root = g.group('反光槽', ((x+u)/2,(y+v)/2,g.soffit), atan2(v-y,u-x)*180/pi)
    h = g.height-g.soffit
    g.tour(g.box("灯槽 · 内折边", (0,-.009,.024), (length,.018,.048), 'ceiling', .0006,root))
    g.tour(g.box("灯槽 · 侧封板", (0,-.135,h/2), (length+.271,.018,h-.006), 'ceiling', .001,root))
    g.tour(g.box("灯槽 · 铝托", (0,-.069,.024), (length,.026,.012), 'metal', .001,root))
    g.tour(g.box("灯槽 · 线性扩散罩", (0,-.069,.031), (length,.018,.003), 'coveLed', .001,root))
    light(g, '间接灯带', (0,-.069,.035), (0,-.052,.15), 3.2*length,
          (length-.02,.024), root, channel='covePower',spread=156)

def grille(g, x,y,length,z,angle):
    if not .25 <= length <= 6:
        raise ValueError('风口长度应在 0.25 至 6 米之间')
    root = g.group('空调 · 线性出风口', (x,y,z), angle)
    g.tour(g.box("风口 · 收边", (0,0,-.0025), (length+.014,.106,.005), "plinth", .001,root))
    g.tour(g.box("风口 · 凹腔", (0,0,-.0051), (length,.085,.003), 'full', .001,root))
    for i in range(-2,3):
        g.tour(g.box("风口 · 铝合金导流片", (0,i*.016,-.008), (length-.008,.004,.009),
                     "graphite", .0008,root,(.32,0,0)))
    for i in range(1,4):
        g.tour(g.box("风口 · 支撑", ((i/4-.5)*length,0,-.009), (.003,.082,.004),'graphite',.0004,root))

def fits_floor(rect, floor):
    """All four corners and the space between them must fit, including concave returns."""
    x0,y0,x1,y1=rect
    eps=.0001
    if not all(inside((x,y),floor) for x in (x0+eps,x1-eps) for y in (y0+eps,y1-eps)):
        return False
    for (x,y),(u,v) in zip(floor,floor[1:]+floor[:1]):
        # Reject any floor boundary crossing the interior of a board.
        lo,hi=0.,1.
        for origin,d,low,high in [(x,u-x,x0+eps,x1-eps),(y,v-y,y0+eps,y1-eps)]:
            if abs(d)<1e-9:
                if not low<=origin<=high:
                    hi=-1
            else:
                a,b=(low-origin)/d,(high-origin)/d
                lo=max(lo,min(a,b));hi=min(hi,max(a,b))
        if lo<hi:
            return False
    return True

def floor_strips(cad):
    """Partition an orthogonal perimeter by scanline. Outer slab overhangs stop at wall axes."""
    w,h=cad['size']
    poly=cad['floor']
    segments=list(zip(poly,poly[1:]+poly[:1]))
    if any(abs(x-u)>.00001 and abs(y-v)>.00001 for (x,y),(u,v) in segments):
        return []
    levels=sorted({0.,h}|{y for _,y in poly if 0.<y<h})
    panels=[]
    prev={}
    for bottom,top in zip(levels,levels[1:]):
        at=(bottom+top)*.5
        xs=sorted(x for (x,y),(_,v) in segments if (y>at)!=(v>at))
        current={}
        for x,u in zip(xs[::2],xs[1::2]):
            key=(max(x,0.),min(w,u))
            if key[1]-key[0]<.35:
                continue
            if key in prev:
                rect=prev[key]
                rect[3]=top
            else:
                rect=[key[0],bottom,key[1],top]
                panels.append(rect)
                if len(panels)>60:
                    return []
            current[key]=rect
        prev=current
    return [r for r in panels if r[3]-r[1]>=.35 and fits_floor(r,poly)]

def automatic_zones(cad):
    """Separate rectangular rooms at continuous axes, including lintels over doors."""
    queue=floor_strips(cad)
    axes=[(*w['a'],*w['b'],w['thickness']/2) for w in cad['walls']]
    zones=[]
    n=0
    while queue:
        a,b,u,v=rect=queue.pop(0)
        for x,y,p,q,r in axes:
            if abs(x-p)<.0001 and a+.7<x<u-.7 and min(y,q)<=b+r and max(y,q)>=v-r:
                queue.extend([[a,b,x,v],[x,b,u,v]])
                break
            if abs(y-q)<.0001 and b+.7<y<v-.7 and min(x,p)<=a+r and max(x,p)>=u-r:
                queue.extend([[a,b,u,y],[a,y,u,v]])
                break
        else:
            spots=[]
            nx,ny=ceil((u-a)/1.95),ceil((v-b)/1.95)
            if nx*ny>320:
                return []
            for j in range(ny):
                for i in range(nx):
                    x,y=a+(i+.5)*(u-a)/nx,b+(j+.5)*(v-b)/ny
                    if all(distance((x,y),line)>.30 for line in axes):
                        spots.append((round(x,5),round(y,5)))
                        n+=1
                        if n>160:return []
            zones.append({'bounds':rect,'spots':spots})
            continue
        if len(queue)+len(zones)>60:
            # Beyond the subdivision limit require explicit ceiling plans.
            return []
    return zones


def zones(cad, plan):
    style=plan.get('ceilingStyle','auto')
    if style not in ('auto','flat','surface','cove'):
        raise ValueError('ceilingStyle 应为 auto / flat / cove / surface')
    zones = plan.get('ceilings') if style=='auto' else ([] if style=='surface' else None)
    if zones is None:
        zones = automatic_zones(cad)
    if not isinstance(zones,list) or len(zones)>60:
        raise ValueError("ceilings 应为房间列表，最多 60 个")
    total = 0
    prior = []
    for zone in zones:
        x0,y0,x1,y1 = zone['bounds']
        if not all(v==v and abs(v)<10000 for v in zone['bounds']) or min(x1-x0,y1-y0)<.35 or not fits_floor(zone['bounds'],cad['floor']):
            raise ValueError("请检查吊顶的竖向投影范围")
        if any(x0<u and x1>a and y0<v and y1>b for a,b,u,v in prior):
            raise ValueError("吊顶分区重叠")
        prior.append((x0,y0,x1,y1))
        tray = zone.get('tray')
        if tray:
            a,b,c,d = tray
            if min(a-x0, b-y0, x1-c, y1-d, (c-a)/2, (d-b)/2)<.17 or plan.get('ceilingDrop',.135)<.088:
                raise ValueError("灯槽两侧空间不足，检查 tray 或 ceilingDrop")
        total += len(zone.get("spots",[]))
        if total>160 or len(zone.get('vents',[]))>12:
            raise ValueError("灯位或风口过多")
    return zones

def ceiling_z(g, x, y):
    for zone in g.zones:
        x0,y0,x1,y1 = zone['bounds']
        if x0<=x<=x1 and y0<=y<=y1:
            if zone.get('tray'):
                a,b,c,d = zone['tray']
                if a<x<c and b<y<d:
                    return g.height
            return g.soffit
    return g.height

def panels(zone):
    x0,y0,x1,y1=zone['bounds']
    if not zone.get('tray'):
        return [zone['bounds']]
    a,b,c,d=zone['tray']
    return [(x0,y0,x1,b), (x0,b,a,d), (c,b,x1,d), (x0,d,x1,y1)]

def ceiling(g):
    g.section("06 · 吊顶、风口与灯光")
    g.tour(g.slab('顶面 · 结构板底', g.cad['floor'],g.height+.115,.115,'ceiling'))
    if g.intro:
        g.show(g.slab('毛坯 · 结构板底',g.cad['floor'],g.height+.115,.115,'cement'),
               [(1,True),(g.swap,False)])
    z = g.soffit
    for zone in g.zones:
        rects = panels(zone)
        if zone.get('tray'):
            a,b,c,d = zone['tray']
            for s,t in [((a,b),(c,b)), ((c,b),(c,d)), ((c,d),(a,d)), ((a,d),(a,b))]:
                cove(g,s,t)
        taken = 0
        for x,y,u,v in rects:
            holes = [(a,b) for a,b in zone.get('spots',[]) if x<=a<u and y<=b<v]
            panel(g, (x,y,u,v), z, holes)
            taken += len(holes)
        if taken != len(zone.get('spots',[])):
            raise ValueError('筒灯落在空槽或吊顶范围外')
        for x,y,az in zone.get("service",[]):
            if ceiling_z(g,x,y) != z:
                raise ValueError("换气灯需位于吊顶内")
            service_light(g,x,y,z,az)
        for x,y,length,az in zone.get("vents",[]):
            if ceiling_z(g,x,y) != z:
                raise ValueError('风口需位于吊顶内')
            grille(g,x,y,length,z,az)
    if not g.zones:
        for x,y in g.surface_lights:
            # Open housing, leave the recessed lens visible from below.
            g.tour(g.lathe("明装筒灯", (x,y,g.height-.085),
                [(.047,0),(.047,.085),(.038,.085),(.038,.003),(.043,0)], 'ceiling', closed=True))
            recessed(g,x,y,g.height-.085)
    g.stats['ceilings'] = g.zones

def pendant(g, x,y, root):
    """Spun brass, a double-curved shade and opal diffuser centred on the table."""
    top = ceiling_z(g,x,y)
    z = g.settings['pendantBottom']
    def cyl(n,zc,r,h,m):
        return g.tour(g.cyl(n,(0,0,zc),r,h,m,root,n=64))
    cyl('餐吊 · 天花开关盒', top-.021, .074, .042, 'graphite')
    cyl('餐吊 · 压线套', top-.054, .012,.024, 'gold')
    cyl('餐吊 · 编织吊线', (z+.298+top-.058)/2,.004,top-.058-z-.298,'black')
    cyl('餐吊 · 灯头', z+.268,.028,.095,'bronze')
    cyl('餐吊 · 黄铜套筒', z+.316,.011,.03,'gold')
    g.tour(g.lathe("餐吊 · 旋压罩", (0,0,z), [
        (.023,.242),(.048,.238),(.098,.221),(.154,.191),(.203,.165),(.258,.143),
        (.292,.132),(.303,.126),(.305,.121),(.304,.115),(.302,.112),(.296,.116),
        (.258,.128),(.190,.153),(.117,.194),(.044,.226),(.023,.228)], "bronze",root,n=104,closed=True))
    g.tour(g.lathe("餐吊 · 内反光碗", (0,0,z), [
        (.024,.227),(.047,.220),(.117,.192),(.190,.151),(.258,.127),(.299,.114),
        (.297,.110),(.253,.123),(.190,.147),(.112,.188),(.024,.218)],'ivory',root,n=104,closed=True))
    g.tour(g.lathe('餐吊 · 乳白玻璃', (0,0,z), [
        (0,0),(.046,.003),(.082,.012),(.11,.03),(.13,.049),(.138,.072),(.138,.099),
        (.133,.12),(.112,.147),(.085,.163),(.045,.172),(0,.172)], 'bulb',root,n=96))
    cyl('餐吊 · 玻璃束圈', z+.086,.140,.006,'gold')
    light(g,'餐桌面光', (0,0,z-.012), (0,0,.70), 12., .222, root,channel='pendantPower',spread=119)



def service_light(g,x,y,z,angle):
    root=g.group("卫浴 · 暖风照明一体机",(x,y,z),angle)
    g.tour(g.box("暖风机 · 边框",(0,0,-.013),(.604,.304,.026),'cream',.004,root))
    for i in range(10):
        g.tour(g.box("换气格栅",(-.192,(i-4.5)*.024,-.0263),
                     (.142,.011,.003),'graphite',.0008,root))
    g.tour(g.box("风机 · 显示条",(-.081,0,-.0263),(.024,.259,.003),'black',.0009,root))
    g.tour(g.box("暖风机 · 柔光板",(.103,0,-.028),(.325,.267,.006),'ventLed',.001,root))
    light(g,'浴室顶灯',(.103,0,-.037),(.103,0,-1.6),63.,(.312,.252),root,
          color=temperature(4170.),channel='fixturePower',spread=152)



DIALS=('daylight','outdoorLight','outdoorRotation','sun','sunAngle','sunAzimuth','sunSize',
       'warmth','lamps','covePower','pendantPower','fixturePower','accentPower','exposure')

def retune(scene, dials):
    """Local edit in the active generated scene. No model or camera rebuild."""
    import json
    from .model import parameters
    if '重建参数' not in scene or 'CAD核查' not in scene or not scene.world:
        raise ValueError("请先生成带灯光的设计场景")
    plan=json.loads(scene['重建参数'])
    plan.update({k:dials[k] for k in DIALS if k in dials})
    cfg=parameters(plan,json.loads(scene['CAD核查'])['height'])
    nt=scene.world.node_tree
    if '分离环境亮度' not in nt.nodes:
        raise ValueError("当前工程没有第 2 版的环境节点，请先用新版生成")
    scene.view_settings.exposure=cfg['exposure']
    n=nt.nodes['分离环境亮度']
    n.inputs[1].default_value=(cfg['daylight'],)*3+(1.,)
    n.inputs[2].default_value=(cfg['outdoorLight']*3.3,)*3+(1.,)
    nt.nodes['室外方向'].inputs['Rotation'].default_value.z=radians(cfg['outdoorRotation'])
    changed=0
    mats=set()
    for ob in scene.objects:
        if ob.type in ('MESH','CURVE'):
            mats.update(m for m in ob.data.materials if m and '初始亮度' in m)
        if ob.type!='LIGHT':
            continue
        if '回路' in ob and '初始功率' in ob:
            ob.data.energy=ob['初始功率']*cfg['lamps']*cfg[ob['回路']]
            if ob.get('跟随色温',False):
                ob.data.color=temperature(cfg['warmth'])
            changed+=1
        elif '天光系数' in ob:
            ob.data.energy=ob['天光系数']*cfg['daylight']
        elif ob.data.type=='SUN' and ob.name.startswith('斜入日光'):
            a,b=radians(cfg['sunAzimuth']),radians(cfg['sunAngle'])
            aim(ob,(8*cos(a)*cos(b),8*sin(a)*cos(b),8*sin(b)),(0,0,0))
            ob.data.energy=cfg['sun']
            ob.data.angle=radians(cfg['sunSize'])
    for mat in mats:
        if mat.node_tree:
            bs=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
            if bs:
                bs.inputs['Emission Strength'].default_value=mat['初始亮度']*cfg['lamps']*cfg.get(mat['回路'],1.)
    if 'continuous' in plan:
        from .continuous import animate_lights
        animate_lights(scene,plan,cfg)
    scene['重建参数']=json.dumps(plan,ensure_ascii=False)
    if '配套清单' in scene:
        stats=json.loads(scene['配套清单'])
        stats['lights']=[dict(type=o.name,channel=o['回路'],wattsCycles=round(o.data.energy,3))
                         for o in scene.objects if o.type=='LIGHT' and '回路' in o]
        scene['配套清单']=json.dumps(stats,ensure_ascii=False)
    return changed

