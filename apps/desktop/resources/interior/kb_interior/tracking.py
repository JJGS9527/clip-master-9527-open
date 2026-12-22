"""Continuous eye-height walk. Pure metre/second model shared by the rig and validation."""
import math
from bisect import bisect_right
if __package__:
    from . import layout, motion
else:
    import layout, motion

CIRCUITS=('accentPower','fixturePower','covePower','pendantPower')

def require(condition, message):
    if not condition:raise ValueError(message)

def envelope(keys,t):
    """Monotone cubic for actuators, going to rest at each commanded position."""
    if t<=keys[0][0]:return keys[0][1]
    if t>=keys[-1][0]:return keys[-1][1]
    k=bisect_right([pair[0] for pair in keys],t)
    a,x=keys[k-1]
    b,y=keys[k]
    s=(t-a)/(b-a)
    return x+(y-x)*s*s*(3-2*s)

def check_keys(pairs,label,seconds,low,high,max_keys=80):
    require(isinstance(pairs,list) and 1<=len(pairs)<=max_keys,label+' 需给出时间和数值')
    prev=-1.
    for row in pairs:
        require(isinstance(row,list) and len(row)==2 and all(isinstance(x,(int,float)) and math.isfinite(x) for x in row)
                and 0<=row[0]<=seconds and row[0]>prev and low<=row[1]<=high,
                f'{label} 时间必须递增且在片长内，数值应在 {low} 至 {high}')
        prev=row[0]

def portals(cad,plan):
    track=plan['continuous']
    mapped=track.get('doors',{})
    seconds=plan.get('seconds',30)
    require(isinstance(mapped,dict),'doors 需按门洞编号给出关键帧')
    result={}
    for i,(x,y,dx,dy,cut,outside) in enumerate(layout.cut_segments(cad,plan)):
        specs=plan.get('doors',[])
        spec=specs[i] if i<len(specs) else {}
        kind=spec.get('style','entry' if outside else 'passage')
        if kind=='passage':continue
        key=str(i+1)
        angle=spec.get('angle',0)
        pairs=mapped.get(key,[[0.,angle]])
        check_keys(pairs,'门 '+key,seconds,-100,100)
        sign=spec.get('hinge',1)
        require(sign in (-1,1),'门轴方向只能为 1 或 -1')
        side=next((math.copysign(1.,sign*a) for _,a in pairs if a),1. if outside else -1.)
        require(all(sign*a*side>=0 for _,a in pairs),'门扇不能向门挡两侧同时开启')
        require(all(abs(b[1]-a[1])<=(b[0]-a[0])*145 for a,b in zip(pairs,pairs[1:])),'开门时间太短')
        mid=(cut['start']+cut['end'])/2
        width=cut['end']-cut['start']-.082
        require(.48<width<2.2,'连续巡视需核对门扇宽度')
        # Pivot on the opening face of the slab. Rotating about its centre clips the jamb.
        pin=.023*side
        ax=mid-sign*width/2
        result[key]=dict(origin=[x,y],u=[dx,dy],width=width,sign=sign,side=side,mid=mid,axis=ax,pin=pin,
                         outside=outside,style=kind,keys=pairs,number=i+1)
    require(all(k in result for k in mapped),'开门动作引用了不存在的门扇')
    return result

def xyz(portal,x,y):
    u,v=portal['u']
    return (portal['origin'][0]+u*x-v*y,portal['origin'][1]+v*x+u*y)

def pose(d,t):
    a=math.radians(envelope(d['keys'],t))
    return d['axis']+d['pin']*math.sin(a),-.005+d['pin']*(1.-math.cos(a)),a

def panel(d,t):
    x,y,a=pose(d,t)
    s=d['sign']
    w=d['width']
    ca,sa=math.cos(a),math.sin(a)
    def world(u,v):return xyz(d,x+u*s*ca-v*sa,y+u*s*sa+v*ca)
    # Separate horizontal capsules for the slab and hardware on each face.
    yield (*world(0,0),*world(w,0),.024)
    for face in (-.078,.078):
        yield (*world(w-.205,face),*world(w-.07,face),.014)

def landing(cad,plan,doors):
    number=plan['continuous'].get('landing')
    if number is None:return None
    d=doors.get(str(number))
    require(d and d['outside'] and d['style']=='entry','门外平台需要指定外墙上的入户门')
    # It is a virtual set beyond the door. It never changes the CAD floor polygon or area.
    w=max(1.42,d['width']/2+.68)
    m=d['mid']
    for u in [m-w,m,m+w]:
        for v in (-.24,-1.1,-2.20):
            point=xyz(d,u,v)
            require(not layout.inside(point,cad['floor']),'门外取景平台与户型重叠')
    wall=next((w0 for w0 in cad['walls'] if d['origin'] in (w0['a'],w0['b']) and
        abs((w0['b'][0]-w0['a'][0])*d['u'][1]-(w0['b'][1]-w0['a'][1])*d['u'][0])<1e-5 and
        m+w<=w0['length']+.001),None)
    require(m>w and wall,'门外取景平台需有足够宽的墙面')
    for op in wall['openings']:
        a,b=op['start'],op['end']
        if wall['a']!=d['origin']:a,b=wall['length']-b,wall['length']-a
        if op['kind']=='door' and abs((a+b)*.5-m)<.001:continue
        require(a>=m+w or b<=m-w,'门外取景平台覆盖了其他门窗')
    d['wallDepth']=wall['thickness']/2.
    d['widthSide']=w
    return d

def route(design,plan):
    take=plan['continuous']
    require(isinstance(take,dict),'continuous 必须是单镜头参数对象')
    require(not set(take).difference(('doors','lights','landing','points','focus','chapters','skyTint','trees','adaptiveStride')),
            '连续巡视存在未知参数')
    require(isinstance(take.get('adaptiveStride',False),bool),'adaptiveStride 应为是否随速度缩短步长')
    cfg=dict(plan)
    seconds=plan.get('seconds',30)
    if 'points' not in take:return design['route'],cfg
    pts=take['points']
    require(isinstance(pts,list) and 2<=len(pts)<=120,'连续巡视须有 2 至 120 个路径点')
    for row in pts:
        require(isinstance(row,list) and len(row)==6 and all(isinstance(v,(float,int)) and math.isfinite(v) and abs(v)<=10000 for v in row)
                and math.dist(row[1:3],row[3:5])>=.05,'每个现场点为 [时间, x, y, 看向 x, 看向 y, 看向高度]')
    cfg['pace']=[row[0] for row in pts]
    require(pts[0][0]==0 and abs(pts[-1][0]-seconds)<.0001,'连续巡视起点为 0 秒，终点为片长')
    return [row[1:] for row in pts],cfg

def samples(design,plan):
    pts,p=route(design,plan)
    return motion.path(pts,p,full=True)

def validate(cad,design,plan):
    path=samples(design,plan)
    take=plan['continuous']
    seconds=plan.get('seconds',30)
    fps=plan.get('fps',24)
    doors=portals(cad,plan)
    hall=landing(cad,plan,doors)
    lights=take.get('lights',{})
    require(isinstance(lights,dict) and set(lights)<=set(CIRCUITS),'调光需使用四个室内灯组的名称')
    for name,keys in lights.items():check_keys(keys,name,seconds,0,1)
    if 'focus' in take:check_keys(take['focus'],'焦点',seconds,.28,24.)
    if 'skyTint' in take:
        tint=take['skyTint']
        require(isinstance(tint,list) and len(tint)==3 and all(isinstance(x,(int,float)) and .02<=x<=1. for x in tint),
                '窗景色调需为三个 0.02 到 1 的倍率')
    trees=take.get('trees',[])
    require(isinstance(trees,list) and len(trees)<=8,'取景树最多 8 棵')
    edges=[(*a,*b,0.) for a,b in zip(cad['floor'],cad['floor'][1:]+cad['floor'][:1])]
    for tree in trees:
        require(isinstance(tree,list) and len(tree)==3 and all(isinstance(x,(int,float)) and math.isfinite(x) for x in tree),
                '每棵取景树为 [x, y, 高度]')
        x,y,height=tree
        gap=min(layout.distance((x,y),a) for a in edges)
        require(1.5<=height<=6. and not layout.inside((x,y),cad['floor']) and max(1.24,.59*height)<gap<=20.,
                '取景树应留在户型外并预留树冠距离')
        if hall:
            dx,dy=hall['u']
            a,b=x-hall['origin'][0],y-hall['origin'][1]
            u,v=a*dx+b*dy-hall['mid'],-a*dy+b*dx
            require(abs(u)>hall['widthSide']+.59*height or v < -2.4-.59*height or v>.59*height,
                    '取景树与入户平台重叠')
    last=-1.
    chapters=take.get('chapters',[])
    require(isinstance(chapters,list) and len(chapters)<=64,'最多 64 个位置标记')
    for t,label in chapters:
        require(isinstance(label,str) and 0<len(label)<=30 and 0<=t<seconds and last<t,'巡视位置标记需在片长内并按时间递增')
        last=t
    boxes=[layout.box(item) for item in design['furniture']]
    walls=list(layout.wall_parts(cad))
    best=(float('inf'),0,'')
    worst=[0.,0.,0.]
    nearest={}
    duration=seconds/(len(path)-1)
    for j,(x,y,z,yaw,pitch,roll,meters) in enumerate(path):
        p=x,y
        if j:
            prior=path[j-1]
            for k,val in enumerate([math.dist(p,prior[:2]),math.degrees(abs(yaw-prior[3])),math.degrees(abs(pitch-prior[4]))]):
                worst[k]=max(worst[k],val*fps)
        if not layout.inside(p,cad['floor']):
            require(hall,f'第 {j+1} 帧离开户型，若从门外出发请先设置 landing')
            dx,dy=hall['u']
            a,b=x-hall['origin'][0],y-hall['origin'][1]
            u,v=a*dx+b*dy-hall['mid'],-a*dy+b*dx
            require(abs(u)<hall['widthSide']-.26 and -1.94<v<.001,'镜头越出门外取景平台')
        gap=min(layout.distance(p,w) for w in walls)
        for l,b,r,t in boxes:gap=min(gap,math.hypot(max(l-x,0,x-r),max(b-y,0,y-t)))
        best=min(best,(gap,j+1,'家具或墙体'))
        for key,d in doors.items():
            segments=list(panel(d,j*duration))
            gap=min(layout.distance(p,w) for w in segments)
            nearest[key]=min(gap,nearest.get(key,math.inf))
            best=min(best,(gap,j+1,'门 '+key+' 及把手'))
            # The sweep is checked on the actual played frames, not just the final angle.
            if len(d['keys'])>1:
                for rect,item in zip(boxes,design['furniture']):
                    if not layout.valid(cad,segments,[],rect):
                        raise ValueError(f'第 {j+1} 帧门 {key} 扫到了 {item[0]}，请核对开启角度')
        require(best[0]>=.22-1.e-7,f'第 {j+1} 帧 {j*duration:.2f} 秒靠近{best[2]}，仅余 {best[0]*1000:.0f} mm，位置 {x:.2f} / {y:.2f}')
    require(.5<=path[-1][-1]<=120,'连续巡视的路程需在 0.5 至 120 米之间')
    return dict(first=1,last=len(path),frames=len(path),measuredMeters=round(path[-1][-1],4),closest=round(best[0],4),
                nearestFrame=best[1],nearestType=best[2],doorGaps={k:round(v,4) for k,v in nearest.items()},
                eyeMin=round(min(p[2] for p in path),4),eyeMax=round(max(p[2] for p in path),4),
                pitchRange=[round(math.degrees(fn(p[4] for p in path)),2) for fn in (min,max)],
                peakSpeed=round(worst[0],3),peakTurn=round(worst[1],2),peakTilt=round(worst[2],2))
