"""Furniture front elevations. Read evaluated geometry in a horizontal local frame, in millimetres.
Every labelled value comes from the current file. A separate orthographic camera draws the room.
"""
import base64
import csv
import json
import math
import re
from html import escape
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from . import motion


# For each family: title, camera setback, measured span, marked elevations, height differences and field note.
# z signs are min, mid, max. A repeated name (doors, sides) means the union of all matching pieces.
FAMILIES = {
    'entry': ('玄关收纳', .87, ('侧板外宽', '玄关 · 侧封板'), [
        ('柜体收顶','玄关 · 收顶条',1), ('衣帽区灯底','衣帽区 · 下照 · 扩散罩',-1),
        ('挂钩底座中心','衣钩 · 底座',0), ('壁龛灯底','鞋柜 · 层板灯 · 扩散罩',-1),
        ('置物层板顶','鞋柜 · 石材搁板',1), ('凳面最高点','换鞋凳 · 坐垫',1),
        ('柜下灯底','进门 · 地脚灯 · 扩散罩',-1)],
        [('壁龛灯至搁板','壁龛灯底','置物层板顶'), ('挂钩中心至凳面','挂钩底座中心','凳面最高点')],
        '现场核对门套、踢脚和开关位置。柜体收顶需考虑找平及安装顺序。'),
    'kitchenWall': ('厨房与高柜', .91, ('组合外宽','冰箱 · 侧板','岩板 · 水槽开孔'), [
        ('高柜侧板顶','冰箱 · 侧板',1), ('吊柜底','厨房 · 吊柜箱体',-1),
        ('台面灯底','台面 · 任务照明 · 扩散罩',-1), ('烟机滤网底','油烟机 · 滤网',-1),
        ('插座面板中心','面板 · 外框',0), ('工作台面','岩板 · 水槽开孔',1),
        ('地脚顶','地柜 · 地脚',1)],
        [('台面至吊柜底','吊柜底','工作台面'), ('台面至灯底','台面灯底','工作台面')],
        '按选定冰箱、烟机和灶具资料复核散热、检修及安装间距。'),
    'dining': ('餐桌与吊灯', 1.21, ('桌板宽','餐桌 · 实木面'), [
        ('吸顶座上沿','餐吊 · 天花开关盒',1), ('吊灯玻璃底','餐吊 · 乳白玻璃',-1),
        ('桌面','餐桌 · 实木面',1), ('围板底','餐桌 · 长围板',-1), ('椅面最高点','软包坐垫',1)],
        [('桌面至吊灯底','吊灯玻璃底','桌面'), ('椅面至桌面','桌面','椅面最高点')],
        '复核灯位与桌心是否对正，分别检查拉椅和坐下后的通行空间。'),
    'study': ('窗边书桌', 1.03, ('桌板宽','书桌 · 白橡实芯'), [
        ('台灯罩顶','台灯 · 喷砂罩',1), ('屏幕外框顶','显示屏 · 黑边',1),
        ('桌面','书桌 · 白橡实芯',1), ('桌板底','书桌 · 白橡实芯',-1),
        ('椅面最高点','软包坐垫',1), ('文件柜底','书桌 · 文件柜',-1)],
        [('椅面至桌面','桌面','椅面最高点'), ('桌板厚度','桌面','桌板底')],
        '试坐核对椅面、腿部空间和屏幕反光，预留开窗、合帘与电源走线空间。'),
    'sofa': ('客厅沙发', .66, ('双扶手外宽','沙发 · 扶手'), [
        ('靠垫最高点','沙发 · 羽绒背包',1), ('靠架最高点','沙发 · 后靠架',1),
        ('扶手最高点','沙发 · 扶手',1), ('座包最高点','沙发 · 独立座包',1),
        ('底架下沿','沙发 · 实木底架',-1)],
        [('座包至扶手顶','扶手最高点','座包最高点'), ('座包至靠垫顶','靠垫最高点','座包最高点')],
        '软包按空载外形标注。复核落座压缩量、窗帘离缝与家具进场尺寸。'),
    'vanity': ('洗面与镜柜', .79, ('台板宽','浴室柜 · 台板'), [
        ('镜柜顶','镜柜 · 背板',1), ('镜灯下沿','镜柜 · 照明带',-1),
        ('镜面底','镜柜 · 面镜',-1), ('盆沿','陶瓷 · 面盆',1),
        ('台面','浴室柜 · 台板',1), ('柜体下沿','浴室柜 · 箱体',-1),
        ('柜下灯底','浴室柜 · 氛围灯 · 扩散罩',-1)],
        [('盆沿至镜面底','镜面底','盆沿'), ('面盆高出台面','盆沿','台面')],
        '现场核对墙排、承重固定和镜面照明位置，完成墙地厚度另测。'),
    'showerCorner': ('淋浴与顶喷', 1.12, ('竖框外宽','淋浴 · 竖框'), [
        ('设备板顶','淋浴 · 设备立板',1), ('导轨顶','淋浴 · 导轨',1),
        ('喷头出水面','顶喷 · 出水口',-1), ('混水阀中心','淋浴 · 混水阀',0),
        ('拉手中心','淋浴 · 拉手',0), ('石基上沿','淋浴 · 石基',1)],
        [('石基至顶喷','喷头出水面','石基上沿'), ('石基至阀中心','混水阀中心','石基上沿')],
        '高度零点为全屋完成地面基准，现场另核淋浴区坡度、挡水和排水。'),
    'compactBed': ('卧室床头', 1.44, ('通长背板宽','床头 · 通长背板'), [
        ('画框上沿','装裱 · 橡木框',1), ('壁灯底座中心','壁灯 · 底座',0),
        ('床头搁板上沿','床头 · 开放搁板',1), ('软包上沿','床头 · 软包',1),
        ('插座中心','面板 · 外框',0), ('床垫最高点','床垫 · 1400×1900',1)],
        [('床垫至插座中心','插座中心','床垫最高点'), ('搁板至壁灯中心','壁灯底座中心','床头搁板上沿')],
        '床垫按空载尺寸。复核两侧灯具、插座、枕靠与背板的相互遮挡。'),
    'wardrobe': ('卧室衣柜', .70, ('柜身外宽','衣柜 · 箱体'), [
        ('柜身顶','衣柜 · 箱体',1), ('移门上沿','衣柜 · 移门',1),
        ('拉手上沿','衣柜 · 嵌入拉手',1), ('拉手下沿','衣柜 · 嵌入拉手',-1),
        ('移门下沿','衣柜 · 移门',-1), ('地脚顶','衣柜 · 地脚',1)],
        [('门板全高','移门上沿','移门下沿'), ('拉手全高','拉手上沿','拉手下沿')],
        '现场复核顶面高差、侧边收口、轨道和移门安装所需的操作空间。')
}
# The shorter kitchen has no fridge side panels. Use only elements present in both assemblies.
_, distance, _, marks, gaps, _ = FAMILIES['kitchenWall']
FAMILIES['kitchen'] = ('一字厨房', distance, ('工作台宽','岩板 · 水槽开孔'),
                       [('吊柜顶','厨房 · 吊柜箱体',1)] + marks[1:], gaps,
                       '复核烟道、上下水及电器点位，柜体需按完成面复尺。')


def bare(name):
    return re.sub(r'\.\d{3,}$','',name)


def local_box(objects, inverse):
    """Exact extrema of evaluated vertices. Do not rotate a world-axis bounding box."""
    import numpy as np
    lower = np.full(3, math.inf)
    upper = -lower
    count = 0
    for obj in objects:
        if obj.type != 'MESH' or not obj.data.vertices:
            continue
        coords = np.empty(3*len(obj.data.vertices), dtype=np.float32)
        obj.data.vertices.foreach_get('co', coords)
        transform = np.asarray(inverse @ obj.matrix_world, dtype=np.float64)
        pts = coords.reshape((-1,3)) @ transform[:3,:3].T + transform[:3,3]
        count += len(pts)
        lower = np.minimum(lower, pts.min(axis=0))
        upper = np.maximum(upper, pts.max(axis=0))
    if not count or not np.all(np.isfinite([lower,upper])):
        raise ValueError('找不到可测的网格顶点')
    return [[round(float(v)*1000,3) for v in point] for point in (lower,upper)]


HEADROOM = {
    'entry': [('玄关侧板','玄关 · 侧封板'),('收顶条','玄关 · 收顶条')],
    'wardrobe': [('衣柜箱体','衣柜 · 箱体')],
    'kitchen': [('厨房吊柜','厨房 · 吊柜箱体')],
    'kitchenWall': [('冰箱侧板','冰箱 · 侧板'),('厨房吊柜','厨房 · 吊柜箱体')]
}


def roof_tree(sc, deps):
    """Cast against the generated finish and slab only, so a ray starts below all roof faces."""
    from mathutils.bvhtree import BVHTree
    points, faces, owners = [], [], []
    for raw in sc.objects:
        if bare(raw.name) not in {'顶面 · 结构板底','吊顶 · 底板','吊顶 · Φ72 开孔'}:
            continue
        obj = raw.evaluated_get(deps)
        if obj.type != 'MESH' or obj.hide_render:
            continue
        offset = len(points)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        for poly in obj.data.polygons:
            faces.append([offset+i for i in poly.vertices])
            owners.append(obj.name)
    return (BVHTree.FromPolygons(points,faces),owners) if faces else (None,[])


def clear_above(label, name, objects, frame, roof):
    tree, owners = roof
    if not tree:
        raise ValueError('顶面网格缺失')
    rays = []
    for obj in objects:
        lo,hi = local_box([obj],frame.inverted())
        for u in (.1,.5,.9):
            for v in (.1,.5,.9):
                x,y = ((a+(b-a)*t)*.001 for a,b,t in zip(lo,hi,(u,v)))
                start = frame @ Vector((x,y,0.))
                point,_,index,_ = tree.ray_cast(start,Vector((0.,0.,1.)))
                if point is None:
                    raise ValueError(label+'顶面投影有缺口，请复核')
                height = round(point.z*1000,3)
                rays.append(dict(component=obj.name,xy=[round(a*1000,3) for a in start[:2]],surface=owners[index],
                                 top=hi[2],underside=height,mm=round(height-hi[2],3)))
    test = min(rays,key=lambda r:r['mm'])
    return dict(label=label,part=name,mm=test['mm'],top=test['top'],underside=test['underside'],
                maxMm=max(r['mm'] for r in rays),probes=rays)


def measure_group(src, deps, slab, roof):
    key = src['类型']
    title, setback, span, specs, gaps, note = FAMILIES[key]
    world = src.evaluated_get(deps).matrix_world
    forward = world.to_3x3() @ Vector((0.,1.,0.))
    up = world.to_3x3() @ Vector((0.,0.,1.))
    if up.normalized().z < .999999 or abs(forward.normalized().z) > .0001 or world.determinant() <= 0:
        raise ValueError('家具根节点翻转或倾斜，请复核局部朝向')
    yaw = math.atan2(-forward.x,forward.y)
    # Retain the world height and real length even if the user scales or lifts the assembly.
    frame = Matrix.Translation((world.translation.x,world.translation.y,0.)) @ Matrix.Rotation(yaw,4,'Z')
    inv = frame.inverted()
    names = set(span[1:]) | {item[1] for item in specs}
    headroom = list(HEADROOM.get(key, ()))
    headroom.extend((bare(o.name).split(' · ')[-1],bare(o.name)) for o in src.children_recursive
                    if o.get('收口件') and o.get('正面收口') and bare(o.name) not in {n for _,n in headroom})
    names.update(name for _,name in headroom)
    pieces = {name:[] for name in names}
    for child in src.children_recursive:
        name = bare(child.name)
        if name in pieces:
            obj = child.evaluated_get(deps)
            if not obj.hide_render:
                pieces[name].append(obj)
    absent = sorted(name for name,obs in pieces.items() if not obs)
    if absent:
        raise ValueError('缺少可见构件　'+'、'.join(absent))
    boxes = {name:local_box(obs,inv) for name,obs in pieces.items()}
    left = min(boxes[name][0][0] for name in span[1:])
    right = max(boxes[name][1][0] for name in span[1:])
    if not 100 < right-left < 7000:
        raise ValueError('标注对象跨度异常，请复核单位')
    centre = (left+right)/2
    setback = max(setback, .14-min(b[0][1] for b in boxes.values())/1000)
    eye = frame @ Vector((centre/1000,-setback,slab*.5))
    levels = []
    for label, name, mode in specs:
        z0,z1 = (p[2] for p in boxes[name])
        z = round(z0 if mode<0 else z1 if mode>0 else (z0+z1)*.5,3)
        levels.append(dict(label=label,mm=z,part=name,point=['外包中心','最高点','最低点'][mode]))
    by_name = {v['label']:v['mm'] for v in levels}
    intervals = [dict(label=label,mm=round(by_name[high]-by_name[low],3),high=high,low=low)
                 for label,high,low in gaps]
    checks = [clear_above(label, name, pieces[name], frame, roof) for label, name in headroom]
    return dict(title=title,kind=key,root=src.name,origin=list(world.translation),yaw=yaw,headroom=checks,
                camera=list(eye),slab=round(slab*1000,3),span=dict(label=span[0],mm=round(right-left,3),
                start=left,end=right,parts=list(span[1:])),levels=levels,gaps=intervals,note=note,
                boxes=boxes,objects={k:[o.name for o in obs] for k,obs in pieces.items()})


def inspect(sc, *, only='', frame=None):
    if not all(k in sc for k in ('重建参数','方案核查','CAD核查')):
        raise ValueError('请先生成完整的室内场景')
    cad = json.loads(sc['CAD核查'])
    plan = json.loads(sc['重建参数'])
    if frame is None:
        _,start,end,_ = motion.timing(plan)
        frame = 1 if '补拍路线' in sc else min(end-1,start+6)
    if not sc.frame_start <= frame <= sc.frame_end:
        raise ValueError('请选包含家具的有效帧')
    result = dict(frame=frame,unit='mm',scene=sc.name,views=[],unavailable=[],
                  method='完成地面为零点，按所列可见网格求顶点外包值。多件同名构件合并计量。尺寸仅用于模型复核。')
    prev = (sc.frame_current,sc.frame_subframe,sc.camera)
    try:
        sc.frame_set(frame)
        layer = bpy.context.view_layer if bpy.context.scene == sc else sc.view_layers[0]
        layer.update()
        deps = bpy.context.evaluated_depsgraph_get() if bpy.context.scene == sc else layer.depsgraph
        roots = [o for o in sc.objects if o.get('类型') in FAMILIES and (not only or only==o.name)]
        roof = roof_tree(sc,deps)
        order = list(FAMILIES)
        for obj in sorted(roots,key=lambda o:(order.index(o['类型']),o.name)):
            try:
                item = measure_group(obj,deps,cad['height'],roof)
                item['id'] = 'E'+str(len(result['views'])+1).zfill(2)
                result['views'].append(item)
            except ValueError as e:
                result['unavailable'].append(dict(root=obj.name,error=str(e)))
        return result
    finally:
        sc.frame_set(prev[0],subframe=prev[1])
        sc.camera = prev[2]


def write_table(dest, data):
    dest = Path(dest)
    dest.mkdir(exist_ok=True,parents=True)
    (dest/'立面实测.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),'utf8')
    with (dest/'立面实测.csv').open('w',newline='',encoding='utf-8-sig') as f:
        rows = csv.writer(f)
        rows.writerow(['图号','分区','项目','类别','模型值 mm','取值位置','网格或基准'])
        for view in data['views']:
            def row(m,kind,description,base):
                rows.writerow([view['id'],view['title'],m['label'],kind,m['mm'],description,base])
            span = view['span']
            row(span,'水平跨度','外包左右端','、'.join(span['parts']))
            for mark in view['levels']:
                row(mark,'离完成地面',mark['point'],mark['part'])
            for gap in view['gaps']:
                row(gap,'竖向差值','高点减低点',gap['high']+' 减 '+gap['low'])
            for check in view['headroom']:
                row(check,'构件上方','顶面采样高度减构件顶面',check['part'])
        for miss in data['unavailable']:
            rows.writerow(['','未出图',miss['root'],'需复核','',miss['error'],''])
    return dest/'立面实测.csv'

def render_views(source, dest, data, *, height=1400, samples=48, tile=960, device=None, threads=0,
                 resume=False, numbers=None):
    """Use a temporary scene so the original camera, cuts, render settings and playback position survive."""
    from . import scene
    from bpy_extras.object_utils import world_to_camera_view
    if not data['views']:
        raise ValueError('没有识别到可出图的成套家具')
    if not (256 <= height <= 4096 and 1 <= samples <= 512):
        raise ValueError('立面图高度需为 256 至 4096 像素，最大采样 1 至 512')
    dest = Path(dest)
    dest.mkdir(parents=True,exist_ok=True)
    previous = bpy.context.window.scene if bpy.context.window else None
    keep = (source.frame_current,source.frame_subframe,source.camera)
    cam = obj = None
    tmp = bpy.data.scenes.new('临时 · 室内立面')
    try:
        # The original IDs carry animated visibility. A background render also evaluates
        # the active scene, so keep both scenes on the same occupied frame during the draw.
        source.frame_set(data['frame'])
        scene.configure(tmp, json.loads(source['重建参数']))
        tmp.world = source.world
        for key in ('view_transform','look','exposure','gamma'):
            setattr(tmp.view_settings,key,getattr(source.view_settings,key))
        for group in source.collection.children:
            tmp.collection.children.link(group)
        for item in source.collection.objects:
            tmp.collection.objects.link(item)
        cam = bpy.data.cameras.new('临时 · 立面')
        cam.type = 'ORTHO'
        cam.sensor_fit = 'VERTICAL'
        cam.clip_start = .002
        cam.clip_end = 100.
        cam.dof.use_dof = False
        obj = bpy.data.objects.new('临时 · 立面',cam)
        tmp.collection.objects.link(obj)
        tmp.camera = obj
        tmp.frame_set(data['frame'])
        r = tmp.render
        r.resolution_y = height
        r.resolution_percentage = 100
        r.pixel_aspect_x = r.pixel_aspect_y = 1.
        r.use_motion_blur = False
        r.use_border = False
        r.use_persistent_data = False
        r.image_settings.file_format = 'PNG'
        r.image_settings.color_depth = '8'
        r.image_settings.color_mode = 'RGB'
        if threads:
            r.threads_mode = 'FIXED'
            r.threads = threads
        c = tmp.cycles
        c.device = device or source.cycles.device
        c.samples = samples
        c.adaptive_min_samples = min(24,samples)
        c.adaptive_threshold = .01
        c.use_auto_tile = bool(tile)
        if tile:
            c.tile_size = tile
        c.denoising_use_gpu = False
        for n,view in enumerate(data['views'],1):
            if numbers and n not in numbers:
                continue
            file = dest/(view['id']+'-'+view['title']+'.png')
            obj.location = view['camera']
            obj.rotation_euler = (math.pi*.5,0.,view['yaw'])
            cam.ortho_scale = view['slab']/1000
            width_mm = max(view['span']['mm']+230,view['slab']*.58)
            r.resolution_x = 2*math.ceil(height*width_mm/(2*view['slab']))
            tmp.frame_set(data['frame'])
            tmp.view_layers[0].update()
            # Check the camera matrix, including portrait crops. Keep the drawing at a 1:1 pixel aspect.
            width = r.resolution_x
            width_mm = view['slab']*width/height
            errors = []
            for u,v in ((0.,0.),(.5,.5),(1.,1.)):
                point = obj.matrix_world @ Vector(((u-.5)*width_mm/1000,(v-.5)*view['slab']/1000,-1.))
                xy = world_to_camera_view(tmp,obj,point)
                errors.extend((abs(xy[0]-u)*width,abs(xy[1]-v)*height))
            if max(errors)>.06:
                raise ValueError('正投影比例异常　'+str(max(errors)))
            view['image'] = dict(file=file.name,width=width,height=height,samples=samples,
                                 widthMm=round(width_mm,5),heightMm=view['slab'],
                                 projectionErrorPixels=round(max(errors),5))
            if file.is_file() and resume:
                import struct
                with file.open('rb') as f:
                    f.seek(16)
                    size = f.read(8)
                    f.seek(-8,2)
                    if size == struct.pack('>II',width,height) and f.read(8)==b'IEND\xaeB\x60\x82':
                        print('KEEP',file.name,flush=True)
                        continue
            if file.exists() and not resume:
                raise ValueError('已有同名立面图，请另选位置')
            temp = file.with_name(file.stem+'-partial.png')
            r.filepath = str(temp)
            print('FRONT',n,view['title'],width,height,flush=True)
            if bpy.ops.render.render(write_still=True,scene=tmp.name) != {'FINISHED'} or not temp.is_file():
                raise RuntimeError('立面图未完成')
            temp.replace(file)
    finally:
        if previous and bpy.context.window and bpy.context.window.scene==tmp:
            bpy.context.window.scene = previous
        if obj:
            bpy.data.objects.remove(obj,do_unlink=True)
        if cam and not cam.users:
            bpy.data.cameras.remove(cam)
        bpy.data.scenes.remove(tmp)
        source.frame_set(keep[0],subframe=keep[1])
        source.camera = keep[2]
        if bpy.context.scene == source:
            bpy.context.view_layer.update()



def fmt(value):
    s = f'{value:.1f}'.rstrip('0').rstrip('.')
    return s if s!='-0' else '0'


def elevation_svg(data, view, image, cad):
    """An A3 sheet with a calibrated image area, height callouts and actual probe readings."""
    info = view['image']
    span = view['span']
    den = next(d for d in (15,20,25,30,40,50,60,75,100)
               if info['heightMm']/d<=191 and info['widthMm']/d<=230)
    width = info['widthMm']/den
    height = info['heightMm']/den
    left = 132-width/2
    right = 132+width/2
    top = 155-height/2
    bottom = top+height
    a,b = 132-.5*span['mm']/den,132+.5*span['mm']/den
    ink = '#1c3531'
    copper = '#a04c2d'
    muted = '#566c66'
    rule = '#c9d3ca'
    out = ['<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="420mm" height="297mm" viewBox="0 0 420 297">',
           '<title>'+escape(view['id']+' '+view['title'])+'</title>',
           '<rect width="420" height="297" fill="#fffefb"/>',
           '<g font-family="Microsoft YaHei UI,Microsoft YaHei,Noto Sans CJK SC,PingFang SC,sans-serif">']
    def text(x,y,s,size=3.75,color=ink,align='start',weight=400):
        out.append(f'<text x="{x:.4f}" y="{y:.4f}" font-size="{size}" text-anchor="{align}" font-weight="{weight}" fill="{color}">{escape(str(s))}</text>')
    def line(x,y,u,v,c=rule,width=.26):
        out.append(f'<path d="M{x:.4f} {y:.4f} L{u:.4f} {v:.4f}" stroke="{c}" stroke-width="{width}" fill="none"/>')
    def dot(x,y,r,col):
        out.append(f'<circle cx="{x:.4f}" cy="{y:.4f}" r="{r:.3f}" fill="{col}"/>')
    def tick(x,y):
        line(x-1,y+1,x+1,y-1,ink,.5)
    text(16,24,view['id'],7.7,copper,weight=700)
    text(40,24,view['title'],8,weight=700)
    text(40,33,'室内正立面　 /　完成地面 ±0　 /　单位 mm',3.55,muted)
    text(284,22,'A3　 1∶'+str(den),5.25,weight=600)
    text(284,32,'以原尺寸打印，先核对比例尺',3.3,muted)
    # Plan key and viewpoint are model coordinates. No invented compass orientation.
    sx,sy = cad['size']
    k = min(48/sx,29/sy)
    def xy(x,y):
        return 379+(x-sx*.5)*k,22-(y-sy*.5)*k
    for w in cad['walls']:
        start,end = w['a'],w['b']
        length = w['length']
        p = 0
        def where(at):
            return xy(*(x+(z-x)*at/length for x,z in zip(start,end)))
        for hole in sorted(w.get('openings',()),key=lambda h:h['start']):
            line(*where(p),*where(hole['start']),muted,.7)
            if hole['kind']=='window':
                line(*where(hole['start']),*where(hole['end']),muted,.18)
            p = hole['end']
        line(*where(p),*where(length),muted,.7)
    cx,cy = view['camera'][:2]
    yaw = view['yaw']
    axis = math.cos(yaw),math.sin(yaw)
    reach = (view['origin'][0]-cx)*-axis[1]+(view['origin'][1]-cy)*axis[0]
    mx,my = cx-reach*axis[1],cy+reach*axis[0]
    h = span['mm']/2000
    line(*xy(mx-h*axis[0],my-h*axis[1]),*xy(mx+h*axis[0],my+h*axis[1]),copper,1.4)
    line(*xy(cx,cy),*xy(mx,my),copper,.37)
    dot(*xy(cx,cy),1.05,copper)
    line(16,41,404,41,ink,.35)
    # Do not stretch the rendered geometry, even when a sheet uses a different print scale.
    binary = base64.b64encode(image.read_bytes()).decode('ascii')
    out.append(f'<image x="{left:.5f}" y="{top:.5f}" width="{width:.5f}" height="{height:.5f}" xlink:href="data:image/png;base64,{binary}"/>')
    out.append(f'<rect x="{left:.5f}" y="{top:.5f}" width="{width:.5f}" height="{height:.5f}" fill="none" stroke="{ink}" stroke-width=".22"/>')
    at = top-8
    line(a,at-2,a,top-1,muted,.2)
    line(b,at-2,b,top-1,muted,.2)
    line(a-2,at,b+2,at,muted)
    tick(a,at)
    tick(b,at)
    text(132,at-2,span['label']+'　'+fmt(span['mm']),3.85,ink,'middle',600)
    # Draw one true end mark for each height and separate the labels if two edges are close.
    marks = sorted(view['levels'],key=lambda x:-x['mm'])
    ys = [bottom-m['mm']/den for m in marks]
    labels = []
    for y in ys:
        labels.append(max(y,labels[-1]+7.3 if labels else top+1))
    for j in range(len(labels)-1,-1,-1):
        labels[j] = min(labels[j],labels[j+1]-7.3 if j+1<len(labels) else bottom-4.8)
    for n,(item,y,z) in enumerate(zip(marks,ys,labels),1):
        x = right+10
        if top-.1<=y<=bottom+.1:
            line(right,y,right+1.65,y,copper,.34)
            line(right+1.65,y,x-2.65,z,copper,.22)
        dot(x,z,2.46,ink)
        text(x,z+1.08,n,3.04,'white','middle',600)
        text(x+4.2,z+1.18,fmt(item['mm']),3.55,ink,weight=600)
    line(left-2,bottom,right+3,bottom,ink,.46)
    text(left,bottom+6,'±0',3.6,muted)
    text(right,bottom+6,'完成地面',3.45,muted,'end')
    text(284,53,'构件标高',4.9,ink,weight=700)
    text(404,53,'距地面',3.35,muted,'end')
    def tabrow(y,label,value,number='',col=ink):
        line(284,y-7.3,404,y-7.3)
        if number:
            text(284,y,number,3.65,muted)
        text(294 if number else 284,y,label,3.85,ink)
        text(404,y,fmt(value),4.1,col,'end',600)
    for n,item in enumerate(marks,1):
        tabrow(66+(n-1)*11,item['label'],item['mm'],str(n))
    text(284,149,'构件间高差',4.9,ink,weight=700)
    for n,item in enumerate(view['gaps']):
        tabrow(162+n*11,item['label'],item['mm'],col=copper)
    if view['headroom']:
        text(284,191,'构件到顶面',4.9,ink,weight=700)
        text(404,191,'取采样最小值',3.35,muted,'end')
        for n,item in enumerate(view['headroom']):
            tabrow(204+n*11,item['label']+'上方',item['mm'],col=copper)
        text(284,248,'只计模型面层，不含龙骨、管线和施工偏差。',3.35,muted)
    else:
        text(284,198,'读图方法',4.5,ink,weight=700)
        text(284,210,'圆点标记立面位置，短线标记实际标高。',3.6,muted)
        text(284,220,'表中采用指定构件的最高点、最低点或外包中心。',3.6,muted)
        text(284,230,'软装及曲面按当前形态量取，进场后需复测。',3.6,muted)
    line(16,262,404,262,ink,.35)
    text(16,272,view['note'],3.7,ink,weight=600)
    text(16,282,'模型复核图　 /　未现场复尺　 /　正投影中构件可能互相遮挡，按序号对照网格实测值。',3.45,muted)
    step = 500/den
    for j in range(2):
        x = 404-2*step+j*step
        out.append(f'<rect x="{x}" y="273" width="{step}" height="2.6" fill="{ink if j==0 else "white"}" stroke="{ink}" stroke-width=".24"/>')
    for j in range(3):
        text(404+(j-2)*step,281,['0','500','1000 mm'][j],3.15,muted,'end' if j==2 else 'middle')
    out.append('</g></svg>')
    return '\n'.join(out)



def sheets(dest, data, cad, *, back='', compare=''):
    """Build local SVG sheets plus a keyboard accessible drawing viewer. No remote dependencies."""
    dest = Path(dest)
    nav, pages = [], []
    for n,view in enumerate(data['views']):
        info = view['image']
        file = dest/info['file']
        svg = file.with_suffix('.svg')
        svg.write_text(elevation_svg(data,view,file,cad),'utf8')
        name = escape(view['id']+'　'+view['title'])
        nav.append(f'<button class="pick" data-index="{n}" type="button" aria-pressed="false">{name}</button>')
        v = view['span']
        metrics = [(v['label'],v['mm'])]
        metrics.extend((m['label'],m['mm']) for m in view['levels']+view['gaps'])
        metrics.extend((m['label']+'上方',m['mm']) for m in view['headroom'])
        rows = ''.join('<div><dt>'+escape(k)+'</dt><dd>'+fmt(v)+'</dd></div>' for k,v in metrics)
        pages.append(f'''<section class="sheet" {'hidden' if n else ''} data-key="{view['id']}">
          <div class="links"><strong>{name}</strong>
          <a href="{svg.name}" target="_blank">打开图纸</a><a href="{file.name}" target="_blank">查看原图</a></div>
          <div class="scroller"><img src="{svg.name}" alt="{name} 正立面和构件标高" loading="{'lazy' if n else 'eager'}"></div>
          <div class="measure"><h2>模型读数　 /　毫米</h2><dl>{rows}</dl><p>{escape(view['note'])}</p></div>
        </section>''')
    if not nav:
        raise ValueError('没有可用的立面图')
    extra = ''
    if back:
        extra += '<a href="'+escape(back)+'">返回看房页</a>'
    if compare:
        extra += '<a href="'+escape(compare)+'">对照柜顶收口</a>'
    if data['unavailable']:
        extra += '<a href="立面实测.json">有缺件，查看未出图记录</a>'
    tpl = Path(__file__).with_name('elevations.html').read_text('utf8')
    html = tpl.replace('__NAV__',''.join(nav)).replace('__SHEETS__',''.join(pages)).replace('__EXTRA__',extra)
    target = dest/'空间立面.html'
    target.write_text(html,'utf8')
    return target

