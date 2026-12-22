"""Restricted, unit-aware ASCII DXF reader. Pure Python, no user scripts or external references."""
import math
import re
from pathlib import Path

UNITS = {1:.0254, 2:.3048, 4:.001, 5:.01, 6:1., 7:1000.}
LABELS = {'wall':('WALL','墙','墙体','墙线','外墙','内墙'),
          'door':('DOOR','门','门洞'), 'window':('WINDOW','WIN','窗','窗洞'),
          'floor':('FLOOR','SLAB','楼板','地板','轮廓')}
def val(row,k,default=None):
    return next((v for c,v in row if c==k),default)

def num(row,k,default=0):
    n=float(val(row,k,default))
    if not math.isfinite(n): raise ValueError('图纸含非有限坐标')
    return n

def point(row,k=10):
    return num(row,k),num(row,k+10)

def records(text):
    lines=text.splitlines()
    if len(lines)%2: raise ValueError('DXF 组码和数值不成对，请检查导出格式')
    row=[]
    for i in range(0,len(lines),2):
        code=int(lines[i])
        if code==0 and row:
            yield row
            row=[]
        row.append((code,lines[i+1].strip()))
    if row: yield row

def entities(rows):
    """Join legacy POLYLINE / VERTEX / SEQEND."""
    it=iter(rows)
    for row in it:
        typ=val(row,0)
        if typ=='POLYLINE':
            row=[(k,v) for k,v in row if k not in (10,20,42)]
            for v in it:
                if val(v,0)=='SEQEND':break
                if val(v,0)=='VERTEX': row += [(c,t) for c,t in v if c in (10,20,42)]
        yield row

def match(layer,mapping):
    s=layer.strip().upper()
    if mapping:
        for key in LABELS:
            if key in mapping:
                if s in [x.strip().upper() for x in str(mapping[key]).split(',')]: return key
    parts=re.split('[-_ |.]+',s)
    for key,words in LABELS.items():
        if mapping and key in mapping:continue
        if any(t in words for t in parts):return key
    return None

def paired_axes(walls):
    """Pair unambiguous straight edge segments. Also allow rectangle corners with miter offsets."""
    choices=[[] for _ in walls]
    tol=.002
    for i,(a,b,thickness) in enumerate(walls):
        if thickness is not None:
            continue
        length=math.dist(a,b)
        ux,uy=(b[0]-a[0])/length,(b[1]-a[1])/length
        for j in range(i+1,len(walls)):
            c,d,t=walls[j]
            if t is not None:
                continue
            if (d[0]-c[0])*ux+(d[1]-c[1])*uy<0:
                c,d=d,c
            v0=(c[0]-a[0])*uy-(c[1]-a[1])*ux
            v1=(d[0]-b[0])*uy-(d[1]-b[1])*ux
            width=abs((v0+v1)/2)
            if abs(v0-v1)>tol or not .05<=width<=.6 or min(length,math.dist(c,d))<=width:
                continue
            start=(c[0]-a[0])*ux+(c[1]-a[1])*uy
            end=(d[0]-b[0])*ux+(d[1]-b[1])*uy
            aligned=max(abs(start),abs(end))<=tol
            mitered=abs(start+end)<=tol and abs(abs(start)-width)<=tol
            if not aligned and not mitered:
                continue
            edge=(((a[0]+c[0])/2,(a[1]+c[1])/2),
                  ((b[0]+d[0])/2,(b[1]+d[1])/2),round(width,6))
            choices[i].append((j,edge))
            choices[j].append((i,edge))
    for i,links in enumerate(choices):
        if walls[i][2] is None and len(links)>1:
            raise ValueError(f'墙边线 {i+1} 的配对不唯一，请先拆分或改用墙轴线')
    result=[]
    pairs=0
    for i,links in enumerate(choices):
        if walls[i][2] is not None:
            result.append(walls[i])
        elif not links:
            raise ValueError(f'墙边线 {i+1} 未找到平行配对，请对齐端点、连续补线或改用墙轴线')
        elif links[0][0]>i:
            result.append(links[0][1])
            pairs+=1
    return result,pairs

def parse(path,plan):
    path=Path(path)
    if path.suffix.lower()!='.dxf': raise ValueError('请从 CAD 另存为 ASCII DXF，不能直接读取 DWG')
    if path.stat().st_size>32*1024**2:raise ValueError('图纸超过 32 MB，请单独导出目标户型')
    data=path.read_bytes()
    if data.startswith(b'AutoCAD Binary DXF'):raise ValueError('检测到二进制 DXF，请另存为 ASCII DXF')
    try:text=data.decode('utf-8-sig')
    except UnicodeDecodeError:text=data.decode('gb18030',errors='replace')
    section=None; block=None; blocks={}; raw=[]; unit=0
    for row in records(text):
        typ=val(row,0)
        if typ=='SECTION':
            section=val(row,2)
            for i,(c,v) in enumerate(row):
                if c==9 and v=='$INSUNITS' and i+1<len(row):unit=int(row[i+1][1])
        elif typ=='ENDSEC':section=None
        elif section=='ENTITIES' and val(row,67,'0')!='1':raw.append(row)
        elif section=='BLOCKS':
            if typ=='BLOCK':
                block=val(row,2);blocks[block]=(point(row),[])
            elif typ=='ENDBLK':block=None
            elif block is not None:blocks[block][1].append(row)
    scale={'mm':.001,'cm':.01,'m':1.,'in':.0254,'ft':.3048,'auto':UNITS.get(unit)}.get(plan.get('unit','auto'))
    if not scale:raise ValueError('图纸未标明可用单位，请指定 unit，例如 mm、cm 或 m')
    geom={k:[] for k in LABELS}; layers={}; warnings=set(); count=0
    def visit(rows,transform,inherit='0',ancestors=()):
        nonlocal count
        for row in entities(rows):
            count+=1
            if count>60000:raise ValueError('实体过多，请只保留一户的墙、门窗和楼板')
            layer=val(row,8,'0')
            if layer=='0':layer=inherit
            layers[layer]=layers.get(layer,0)+1
            typ=val(row,0)
            if typ=='INSERT':
                name=val(row,2)
                if name not in blocks or name in ancestors or len(ancestors)>7:
                    warnings.add('未展开块 '+str(name));continue
                if num(row,70,1)>1 or num(row,71,1)>1:raise ValueError('阵列块请先在 CAD 分解')
                (bx,by),sub=blocks[name]
                x,y=point(row);a=math.radians(num(row,50));sx=num(row,41,1);sy=num(row,42,1)
                def local(p):
                    u,v=(p[0]-bx)*sx,(p[1]-by)*sy
                    return transform((x+u*math.cos(a)-v*math.sin(a), y+u*math.sin(a)+v*math.cos(a)))
                visit(sub,local,layer,ancestors+(name,));continue
            k=match(layer,plan.get('layers',{}))
            if not k:continue
            if num(row,230,1)!=1 or num(row,210) or num(row,220):raise ValueError('请先把 '+layer+' 图层投影到世界 XY 平面')
            closed=False
            if typ=='LINE':pts=[point(row),point(row,11)]
            elif typ in ('POLYLINE','LWPOLYLINE'):
                if any(c==42 and abs(float(v))>1e-7 for c,v in row):raise ValueError('弧形多段线请先离散成直线段，图层 '+layer)
                xs=[float(v) for c,v in row if c==10]; ys=[float(v) for c,v in row if c==20]
                if len(xs)!=len(ys):raise ValueError('多段线顶点缺失')
                pts=list(zip(xs,ys));closed=bool(int(num(row,70))&1)
            else:
                warnings.add(f'{layer} 层跳过 {typ}，仅使用直线与直线多段线');continue
            pts=[transform(p) for p in pts]
            if not all(math.isfinite(x) and math.isfinite(y) for x,y in pts):raise ValueError('坐标无效')
            if len(pts)>2 and math.dist(pts[0],pts[-1])<.0001:closed=True;pts.pop()
            if k=='floor':
                if not closed or len(pts)<3:raise ValueError('楼板轮廓需是一条闭合多段线')
                geom[k].append(pts);continue
            # Thin closed wall or opening rectangles carry an actual thickness.
            thickness=None
            if len(pts)==4 and closed:
                a,b,c,d=pts
                if math.dist(a,b)<math.dist(b,c):a,b,c,d=b,c,d,a
                if math.dist(b,c)<.65 and math.dist(a,b)>.65 and abs(math.dist(a,b)-math.dist(c,d))<.002 and abs(math.dist(a,c)-math.dist(b,d))<.002:
                    thickness=math.dist(b,c)
                    pts=[((a[0]+d[0])/2,(a[1]+d[1])/2),((b[0]+c[0])/2,(b[1]+c[1])/2)];closed=False
            if closed:pts.append(pts[0])
            for p,q in zip(pts,pts[1:]):
                if math.dist(p,q)>.005:geom[k].append((p,q,thickness))
    visit(raw,lambda p:(p[0]*scale,p[1]*scale))
    if not geom['wall']:raise ValueError('未找到墙轴线。请设置 layers.wall。现有图层 '+', '.join(list(layers)[:40]))
    if len(geom['wall'])>1500 or len(geom['window'])+len(geom['door'])>500:raise ValueError('墙或洞口过多，请只导出一户并清理重复线')
    mode=plan.get('wallMode','axis')
    pairs=0
    if mode=='pairs':
        geom['wall'],pairs=paired_axes(geom['wall'])
        if pairs:
            warnings.add(f'已按平行双线合并 {pairs} 段墙，务必复核各墙厚、端点和门窗')
    elif mode!='axis':
        raise ValueError('wallMode 可选 axis 墙轴线或 pairs 配对墙边线')
    vertices=[p for a,b,_ in geom['wall'] for p in (a,b)]
    x0,y0=map(min,zip(*vertices));x1,y1=map(max,zip(*vertices))
    w,h=x1-x0,y1-y0
    if min(w,h)<1.5 or max(w,h)>120:raise ValueError(f'户型跨度 {w:.2f} × {h:.2f} m，请核实单位和图层')
    def shift(p):return [round(p[0]-x0,5),round(p[1]-y0,5)]
    if len(geom['floor'])>1:raise ValueError('仅支持单一外围楼板多段线')
    floor=[shift(p) for p in geom['floor'][0]] if geom['floor'] else [[0,0],[w,0],[w,h],[0,h]]
    if not geom['floor']:warnings.add('未提供 FLOOR 闭合轮廓，楼板按墙线矩形包围盒生成，请核实')
    th=float(plan.get('thickness',.16));height=float(plan.get('height',2.8))
    if not (.05<=th<=.6 and 2.3<=height<=5.5):raise ValueError('墙厚应为 0.05~0.6 m，层高 2.3~5.5 m')
    walls=[]
    for p,q,t in geom['wall']:
        a,b=shift(p),shift(q)
        walls.append(dict(a=a,b=b,length=math.dist(a,b),thickness=t or th,openings=[]))
    for k in ('door','window'):
        for p,q,_ in geom[k]:
            a,b=shift(p),shift(q)
            candidates=[]
            for i,wall in enumerate(walls):
                (x,y),(u,v),l=wall['a'],wall['b'],wall['length']
                dx,dy=(u-x)/l,(v-y)/l
                offset=max(abs((z[0]-x)*dy-(z[1]-y)*dx) for z in (a,b))
                lo,hi=sorted((z[0]-x)*dx+(z[1]-y)*dy for z in (a,b))
                if offset<=wall['thickness']*.55+.01 and lo>=-.025 and hi<=l+.025 and hi-lo>.20:
                    candidates.append((offset,i,max(lo,0.),min(hi,l)))
            if not candidates:raise ValueError(f'{k} 洞口 {a} 至 {b} 未对齐连续墙轴线，检查门窗层或将断墙补为连续线')
            _,i,lo,hi=min(candidates)
            if any(hi>o['start']+.001 and lo<o['end']-.001 for o in walls[i]['openings']):raise ValueError('洞口重叠，请检查重复线')
            walls[i]['openings'].append(dict(kind=k,start=lo,end=hi))
    for wall in walls:wall['openings'].sort(key=lambda o:o['start'])
    area=abs(sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(floor,floor[1:]+floor[:1])))/2
    if area<.25 or len(floor)>3000 or any(math.dist(a,b)<.001 for a,b in zip(floor,floor[1:]+floor[:1])):
        raise ValueError('楼板面积、轮廓或相邻端点异常，请核实图纸')
    if any(not .05<=wall['thickness']<=.60 for wall in walls):
        raise ValueError('墙厚应为 0.05 至 0.60 米，请复核墙体矩形或墙边线')
    return dict(scale=scale,origin=[x0,y0],size=[w,h],area=round(area,3),height=height,floor=floor,
                walls=walls,layers=layers,warnings=sorted(warnings),wallMode=mode,pairedWalls=pairs)
