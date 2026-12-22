"""Cross-check the current Blender geometry against design coordinates. No file or object mutation."""
import json
import bpy
from math import dist, hypot
from mathutils import Vector
from . import motion

def mm(n):
    return round(n*1000,3)

def xyz(o):
    return tuple(o.matrix_world.translation)

def bounds(o):
    corners=[tuple(o.matrix_world @ Vector(p)) for p in o.bound_box]
    return tuple(min(v) for v in zip(*corners)),tuple(max(v) for v in zip(*corners))

def vertices(o):
    matrix=o.matrix_world.copy()
    return [tuple(matrix @ v.co) for v in o.data.vertices]

def inspect_built(sc):
    """Evaluate an occupied frame and restore time and camera, including an unbound custom view."""
    if not all(k in sc for k in ('重建参数','方案核查','CAD核查')):
        raise ValueError('请选择已生成的写实场景')
    p,d,cad=(json.loads(sc[k]) for k in ('重建参数','方案核查','CAD核查'))
    if 'ceiling' not in d:
        raise ValueError('请先用新版生成设计场景')
    initial=(sc.frame_current,sc.frame_subframe,sc.camera)
    try:
        _,start,end,_=motion.timing(p)
        sc.frame_set(1 if '补拍路线' in sc else min(end-1,start+6))
        if bpy.context.scene==sc:
            bpy.context.view_layer.update()
            deps=bpy.context.evaluated_depsgraph_get()
        else:
            sc.view_layers[0].update()
            deps=sc.view_layers[0].depsgraph
        return measure(sc,p,d,cad,deps)
    finally:
        sc.frame_set(initial[0],subframe=initial[1])
        sc.camera=initial[2]

def measure(sc,p,d,cad,deps):
    rows=[]
    def add(name,observed,planned,delta,tol=.001):
        rows.append(dict(item=name,actual=observed,planned=planned,deltaMm=mm(delta),
                         toleranceMm=mm(tol),passed=bool(abs(delta)<=tol)))
    def height(name,obs,expected,tol=.001):
        add(name,mm(obs),mm(expected),abs(obs-expected),tol)
    evaluated=[o.evaluated_get(deps) for o in sc.objects]
    visible=[o for o in evaluated if not o.hide_render]
    def targets(prefix):
        return [o for o in visible if o.name==prefix or o.name.startswith(prefix+'.')]
    def compare(name,targets_,expected_,tol=.001,point=xyz):
        objs=list(targets_)
        for n,v in enumerate(expected_,1):
            label=f'{name} {n:02d}'
            o=min(objs,key=lambda a:dist(point(a),v),default=None)
            if o is None:
                rows.append(dict(item=label,planned=[mm(x) for x in v],actual=None,passed=False))
                continue
            actual=point(o)
            error=dist(actual,v)
            add(label,[mm(x) for x in actual],[mm(x) for x in v],error,tol)
            objs.remove(o)
        if objs:
            rows.append(dict(item=name+'额外物件',actual=[a.name for a in objs],planned=0,passed=False))
    def surface(name,objs,idx,expected):
        if not objs:
            rows.append(dict(item=name,planned=mm(expected),actual=None,passed=False))
        for n,o in enumerate(objs,1):
            height(name+(f' {n:02d}' if len(objs)>1 else ''),bounds(o)[idx][2],expected)
    c=d['ceiling']
    surface('结构板底',targets('顶面 · 结构板底'),0,cad['height'])
    surface('木地板上沿',targets('锁扣橡木 · 完成地坪'),1,0.)
    panels=targets('吊顶 · Φ72 开孔')
    if c['zones']:
        surface('吊顶板底',panels+targets('吊顶 · 底板'),0,c['soffit'])
    spots=[(x,y,c['soffit']) for zone in c['zones'] for x,y in zone.get('spots',[])]
    downlights=spots+[(x,y,cad['height']-.085) for x,y in c.get('surface',[])]
    compare('筒灯透镜',targets('筒灯 · COB 透镜'),[(x,y,z+.035) for x,y,z in downlights])
    compare('筒灯光心',targets('防眩下照'),[(x,y,z-.006) for x,y,z in downlights])
    # Aperture vertices at the underside must form a 72 mm circle around the actual centre.
    available=[(o,vertices(o)) for o in panels]
    for i,(x,y,z) in enumerate(spots,1):
        key=f'筒灯实际开孔 {i:02d}'
        if not available:
            rows.append(dict(item=key,planned=72,actual=None,passed=False))
            continue
        def circle(data):
            return [hypot(u-x,v-y) for u,v,h in data[1] if abs(h-z)<.001 and hypot(u-x,v-y)<.043]
        match=max(available,key=lambda data:len(circle(data)))
        radius=circle(match)
        if len(radius)<45:
            rows.append(dict(item=key,planned=72,actual=None,passed=False))
        else:
            add(key,mm(2*sum(radius)/len(radius)),72,max(abs(.036-r) for r in radius),.0005)
            available.remove(match)
    if available:
        rows.append(dict(item='未匹配开孔',actual=len(available),planned=0,passed=False))
    compare('出风口中心',targets('风口 · 收边'),[(x,y,c['soffit']-.0025)
            for zone in c['zones'] for x,y,l,a in zone.get('vents',[])])
    compare('暖风设备边框',targets('暖风机 · 边框'),[(x,y,c['soffit']-.013)
            for zone in c['zones'] for x,y,a in zone.get('service',[])])
    lengths=[o.dimensions.x for o in targets('灯槽 · 线性扩散罩')]
    height('灯带扩散罩合计长度',sum(lengths),c['trayPerimeter'])
    compare('餐吊灯底',targets('餐吊 · 乳白玻璃'),[(v['x'],v['y'],v['bottom']) for v in c['pendants']],
            point=lambda o:(*xyz(o)[:2],bounds(o)[0][2]))
    compare('餐吊吸顶座',targets('餐吊 · 天花开关盒'),[(v['x'],v['y'],v['ceiling']-.021) for v in c['pendants']])
    compare('餐桌板面中心',targets('餐桌 · 实木面'),[(v['x'],v['y'],.755) for v in c['pendants']],
            point=lambda o:(*xyz(o)[:2],bounds(o)[1][2]))
    for kind in sorted({item[0] for item in d['furniture']}):
        compare('家具定位 '+kind,[o for o in evaluated if o.get('类型')==kind],
                [(x,y,0) for k,x,y,a in d['furniture'] if k==kind])
    if any(obj[0]=='study' for obj in d['furniture']):
        surface('书桌高度',targets('书桌 · 白橡实芯'),1,.753)
    if any(obj[0]=='entry' for obj in d['furniture']):
        surface('鞋柜收顶',targets('玄关 · 收顶条'),1,c['soffit']-d.get('cabinetFit',{}).get('reveal',.008))
    if d.get('cabinetFit'):
        fit=d['cabinetFit']
        kinds={o[0] for o in d['furniture']}
        for owners, body, fascia in [
                ({'entry'},'玄关 · 侧封板','玄关 · 收顶条'),
                ({'wardrobe'},'衣柜 · 箱体','衣柜 · 移门收口'),
                ({'kitchen','kitchenWall'},'厨房 · 吊柜箱体','厨房 · 吊柜收口'),
                ({'kitchenWall'},'冰箱 · 侧板','冰箱 · 高柜收口')]:
            if kinds & owners:
                surface(body+'上沿',targets(body),1,fit['limit'])
                surface(fascia+'下沿',targets(fascia),0,fit['limit'])
                surface(fascia+'上沿',targets(fascia),1,fit['soffit']-fit['reveal'])
    if any(obj[0] in ('kitchen','kitchenWall') for obj in d['furniture']):
        surface('厨房备菜台面高度',targets('岩板 · 水槽开孔'),1,.888)
    opening={'window':[],'door':[]}
    for wall in cad['walls']:
        x,y=wall['a'];u,v=wall['b']
        for cut in wall['openings']:
            t=(cut['start']+cut['end'])/(2*wall['length'])
            opening[cut['kind']].append((x+(u-x)*t,y+(v-y)*t))
    # The windowsill extends 38 mm to the room side. Move back to its axis for comparison.
    def sill(o):
        pt=o.matrix_world @ Vector((0,-.038,0))
        return (pt[0],pt[1])
    compare('CAD 窗洞中心',targets('人造石 · 窗台'),opening['window'],point=sill)
    compare('CAD 门洞中心',targets('门框 · 上口'),opening['door'],point=lambda o:xyz(o)[:2])
    problems=[r for r in rows if not r['passed']]
    return dict(scene=sc.name,frame=sc.frame_current,total=len(rows),passed=len(rows)-len(problems),
        units='mm',issues=problems,checks=rows,
        note='仅检查列出的生成物件与设计基准。手改网格、重命名或删除物件后请复核。结果不代表现场测量或施工验收。')
