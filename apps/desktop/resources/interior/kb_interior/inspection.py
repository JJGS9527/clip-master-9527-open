"""Shared preflight for the add-on, dry-run and the unattended renderer. Coordinates are metres."""
import math
from . import layout, lighting, materials, model, motion

def rectangle(item,x1,y1,x2,y2):
    a,b=layout.local(item,x1,y1),layout.local(item,x2,y2)
    return (min(a[0],b[0]), min(a[1],b[1]),max(a[0],b[0]),max(a[1],b[1]))

def overhead(items):
    for item in items:
        if item[0] in ('entry','wardrobe'):
            yield layout.box(item)
        if item[0] in ('kitchen','kitchenWall'):
            s=.33 if item[0]=='kitchenWall' else 0.
            yield rectangle(item,s-1.325,-.063,s+1.325,.3)
            if s:
                yield rectangle(item,-1.664,-.319,-.994,.307)

def envelope(x,y,w,h,angle):
    theta=math.radians(angle)
    c,s=abs(math.cos(theta)),abs(math.sin(theta))
    u,v=(w*c+h*s)/2,(w*s+h*c)/2
    return (x-u,y-v,x+u,y+v)

def touches(a,b,gap=.001):
    return a[0]<b[2]+gap and b[0]<a[2]+gap and a[1]<b[3]+gap and b[1]<a[3]+gap

def curtain_boxes(cad,plan):
    """Return the projections of curtain pockets, in the same direction as architecture.shell."""
    index=0
    for wall in cad['walls']:
        x,y=wall['a'];u,v=wall['b']
        length,t=wall['length'],wall['thickness']
        dx,dy=(u-x)/length,(v-y)/length
        e=t/2+.012
        plus=layout.inside(((x+u)/2-dy*e,(y+v)/2+dx*e),cad['floor'])
        minus=layout.inside(((x+u)/2+dy*e,(y+v)/2-dx*e),cad['floor'])
        cuts=wall['openings']
        if not plus and minus:
            x,y,dx,dy=u,v,-dx,-dy
            cuts=[dict(o,start=length-o['end'],end=length-o['start']) for o in reversed(cuts)]
        for cut in cuts:
            if cut['kind']!='window':
                continue
            modes=plan.get('windows',[])
            mode=modes[index] if index<len(modes) else 'sheer'
            index+=1
            if mode in ('sheer','drape','curtain'):
                mid=(cut['start']+cut['end'])/2
                depth=t/2+.099
                yield envelope(x+mid*dx-depth*dy,y+mid*dy+depth*dx,
                               cut['end']-cut['start']+.148,.20,math.degrees(math.atan2(dy,dx)))

def keepouts(plan):
    """User-specified projections reserved for existing equipment or access."""
    areas=plan.get('ceilingKeepouts',[])
    if not isinstance(areas,list) or len(areas)>128:
        raise ValueError('天花预留区最多 128 个矩形')
    for r in areas:
        if len(r)!=4 or not all(math.isfinite(x) for x in r) or not (r[0]<r[2] and r[1]<r[3]):
            raise ValueError('天花预留区应为 [左,下,右,上] 米制矩形')
        yield r

def add_auto_coves(zones,cad,plan,items,cfg,solids):
    """Choose an inset per room, avoiding pendants, overhead cabinets and wet areas."""
    if cfg['ceilingDrop']<.088:
        raise ValueError('灯槽方案要求至少 88 mm 建模空间，请加大下吊或改平顶')
    if not zones:
        raise ValueError('此户型不能自动配置灯槽，请设置分区或改用原顶')
    walls=[(*w['a'],*w['b'],w['thickness']/2) for w in cad['walls']]
    anchors=[envelope(x,y,.148,.148,0) for k,x,y,_ in items if k=='dining']
    for zone in zones:
        a,b,u,v=zone['bounds']
        if min(u-a,v-b)<2.56 or any(touches(r,(a,b,u,v),-.14) for r in plan.get('wetAreas',[])):
            continue
        # Inset is chosen for a continuous straight run with the 144 mm upstand assembly.
        for margin in (.71,.83,.94,1.05,.63,.55):
            if min(u-a,v-b)-2*margin<1.18:
                continue
            x,y,p,q=(round(t,5) for t in (a+margin,b+margin,u-margin,v-margin))
            outer=x-.144,y-.144,p+.144,q+.144
            if not layout.valid(cad,walls,[],outer) or any(touches(outer,r,.01) for r in solids):
                continue
            if any(touches(outer,r) and not (x<r[0] and y<r[1] and p>r[2] and q>r[3]) for r in anchors):
                continue
            zone['tray']=[x,y,p,q]
            def along(lo,hi):
                n=max(1,math.ceil((hi-lo)/1.62))
                return [round(lo+(j+.5)*(hi-lo)/n,5) for j in range(n)]
            offset=round(max(.38,margin*.47),5)
            zone['spots']=[(t,round(h,5)) for h in (b+offset,v-offset) for t in along(a,u)]
            zone['spots']+=[(round(h,5),t) for h in (a+offset,u-offset) for t in along(y,q)]
            break
    if not any(z.get('tray') for z in zones):
        raise ValueError('未找到能避开墙、吊柜和预留区的连续灯槽，请明确分区或改平顶')
    if sum(len(z.get('spots',[])) for z in zones)>160:
        raise ValueError('自动灯位超过 160 只，请明确天花分区')

def audit_ceiling(cad,plan,items,cfg):
    z=cad['height']-cfg['ceilingDrop']
    zones=lighting.zones(cad,plan)
    pockets=list(curtain_boxes(cad,plan))
    reserved=list(keepouts(plan))
    solids=list(overhead(items))+pockets+reserved
    style=plan.get('ceilingStyle','auto')
    if style=='cove':
        add_auto_coves(zones,cad,plan,items,cfg,solids)
    walls=list(layout.wall_parts(cad))
    ceiling_units=[]
    cove=0.
    pendants=[]
    for k,x,y,angle in items:
        if k!='dining':
            continue
        top=z if any(a<=x<=u and b<=y<=v and not (r and r[0]<x<r[2] and r[1]<y<r[3])
                     for zone in zones for a,b,u,v in [zone['bounds']] for r in [zone.get('tray')]) else cad['height']
        if cfg['pendantBottom']+.364>=top:
            raise ValueError("吊灯离顶面太近，无法安装吊线")
        pendants.append(dict(x=x,y=y,ceiling=round(top,3),bottom=cfg['pendantBottom'],
                             aboveTable=round(cfg['pendantBottom']-.755,3)))
        anchor=envelope(x,y,.148,.148,0)
        if any(touches(anchor,r) for r in solids):
            raise ValueError("餐吊顶座与已有柜体、窗帘盒或预留区冲突")
        ceiling_units.append(('餐吊吸顶座',anchor))
    counts={'spots':0,'vents':0,'service':0,'trays':0}
    reserve_m=model.setting(plan,'spotReserve',0.,0.,.15)
    hole_margins=[]
    auto=plan.get('ceilings') is None or style!='auto'
    for zone in zones:
        left,bottom,right,upper=zone['bounds']
        tray=zone.get('tray')
        blocked=None
        if tray:
            x,y,u,v=tray
            cove+=2*(u-x+v-y)
            counts['trays']+=1
            # Back of the upstand is 144 mm behind the lip.
            blocked=(x-.144,y-.144,u+.144,v+.144)
            if any(touches(blocked,r) and not (x<r[0] and y<r[1] and u>r[2] and v>r[3]) for r in reserved+pockets):
                raise ValueError("灯槽与预留区或窗帘盒冲突")
            for label,footprint in ceiling_units:
                if label=='餐吊吸顶座' and touches(footprint,blocked):
                    if not (x<footprint[0] and y<footprint[1] and u>footprint[2] and v>footprint[3]):
                        raise ValueError("餐吊顶座跨在灯槽边，请调整桌位或槽口")
        if len(zone.get('service',[]))>12:
            raise ValueError("单个吊顶最多放置 12 个换气灯")
        def reserve(label,x,y,w,h,angle=0):
            if not all(math.isfinite(n) for n in (x,y,w,h,angle)):
                raise ValueError("灯位、开孔和风口需为有限数值")
            b=envelope(x,y,w,h,angle)
            if (left>b[0] or bottom>b[1] or right<b[2] or upper<b[3] or
                    (blocked and touches(b,blocked)) or any(touches(b,r) for r in solids)
                    or any(touches(b,r,.006) for _,r in ceiling_units)
                    or not layout.valid(cad,walls,[],b)):
                if auto:
                    return False
                raise ValueError(f"{label} ({x:g}, {y:g}) 与灯槽、柜体、墙、窗帘盒、预留区或相邻设备冲突，或超出吊顶")
            ceiling_units.append((label,b))
            return True
        for x,y,length,angle in zone.get('vents',[]):
            if not .25<=length<=6.:
                raise ValueError("风口长度需在 0.25 至 6 米")
            reserve("风口",x,y,length+.014,.106,angle)
            counts['vents']+=1
        for x,y,angle in zone.get('service',[]):
            reserve("换气灯",x,y,.604,.304,angle)
            counts['service']+=1
        spots=[]
        for x,y in zone.get('spots',[]):
            if not reserve("筒灯",x,y,.08,.08):
                continue
            def separation(rect):
                a,b,u,v=rect
                return math.hypot(max(0,a-x,x-u),max(0,b-y,y-v))-.036
            edge=min(x-left,right-x,y-bottom,upper-y)-.036
            values=[('板边',edge)]
            values.extend(('窗帘盒',separation(rect)) for rect in pockets)
            values.extend(('预留区',separation(rect)) for rect in reserved)
            values.extend(('高柜投影',separation(rect)) for rect in overhead(items))
            values.extend((label,separation(rect)) for label,rect in ceiling_units[:-1])
            if blocked:
                values.append(('灯槽背板',separation(blocked)))
            name,gap=min(values,key=lambda v:v[1])
            if gap+1e-6<reserve_m:
                if auto:
                    ceiling_units.pop()
                    continue
                raise ValueError(f"筒灯 ({x:g}, {y:g}) 孔边至{name}仅余 {gap*1000:.1f} mm，小于方案预留 {reserve_m*1000:.1f} mm")
            hole_margins.append(dict(id=f'D{len(hole_margins)+1:02d}',x=x,y=y,nearest=name,gapMm=round(gap*1000,2),
                coveGapMm=round(separation(blocked)*1000,2) if blocked else None))
            spots.append((x,y))
        if auto:
            zone['spots']=spots
        count=0
        for x,y,u,v in lighting.panels(zone):
            holes=[(a,b) for a,b in spots if x<=a<u and y<=b<v]
            lighting.panel(None,(x,y,u,v),z,holes)
            count+=len(holes)
        if count!=len(spots):
            raise ValueError("筒灯不在实心吊顶内")
        counts['spots']+=count
    # Non-orthogonal floor plans keep the exact slab. Surface mounts share the
    # same high-cabinet, pendant, lintel and wall checks and are listed on the drawing.
    surface=[]
    if not zones:
        w,h=cad['size']
        nx,ny=min(12,math.ceil(w/2.2)),min(12,math.ceil(h/2.2))
        axes=[(*wall['a'],*wall['b'],wall['thickness']/2) for wall in cad['walls']]
        for j in range(ny):
            for i in range(nx):
                x,y=(i+.5)*w/nx,(j+.5)*h/ny
                b=envelope(x,y,.10,.10,0)
                if (all(layout.distance((x,y),s)>.44 for s in axes)
                        and lighting.fits_floor(b,cad['floor'])
                        and not any(touches(b,v,.10) for v in solids)
                        and not any(touches(b,v,.36) for _,v in ceiling_units)):
                    surface.append((x,y))
        counts['surface']=len(surface)
        z=cad['height']
    return dict(zones=zones, counts=counts,holeMargins=hole_margins,spotReserve=reserve_m,surface=surface,keepouts=reserved,curtainBoxes=pockets, drop=cfg['ceilingDrop'] if zones else 0,soffit=round(z,3),
                slab=cad['height'],trayPerimeter=round(cove,3),pendants=pendants)

def check(cad,design,plan):
    fps,start,stop,finish=motion.timing(plan)
    at=lambda t:round(t*fps)+1
    cfg=model.parameters(plan,cad['height'])
    materials.options(plan)
    if cfg['windowHead']<cfg['sill']+.23:
        raise ValueError("窗洞高度过小")
    if cfg['doorHead']>cad['height']-cfg['ceilingDrop']-.03:
        raise ValueError("门头与吊顶冲突，请调整 doorHead 或 ceilingDrop")
    if cfg['windowHead']>cad['height']-cfg['ceilingDrop'] and any(layout.window_parts(cad)):
        raise ValueError("窗头与吊顶冲突，请调整 windowHead 或 ceilingDrop")
    for key,default,lo,hi in [('width',1280,480,3840),('samples',32,1,512),('noiseThreshold',.016,0,.2),
                              ('lens',21,14,48),('focus',2.12,.28,12),('aperture',5.6,1.8,32),
                              ('walkShutter',0,0,.75),('tileSize',1080,128,4096)]:
        value=model.setting(plan,key,default,lo,hi)
        if key in ('width','tileSize','samples') and not value.is_integer():
            raise ValueError(key+' 必须为整数')
    if int(plan.get('width',1280))%2:
        raise ValueError('输出宽度需为偶数')
    windows=plan.get('windows',[])
    nwin=len(list(layout.window_parts(cad)))
    if len(windows)>nwin or any(k not in ('sheer','curtain','drape','blind','frost','plain') for k in windows):
        raise ValueError('窗饰类型或窗的数量与图纸不符')
    doors=plan.get('doors',[])
    if len(doors)>len(list(layout.cut_segments(cad,plan))):
        raise ValueError('门扇数量超过图纸中的门洞')
    for d in doors:
        if (d.get('style','passage') not in ('entry','ivory','walnut','passage')
                or d.get('hinge',1) not in (-1,1) or not -120<=d.get('angle',0)<=120):
            raise ValueError('门扇样式、铰链方向或开启角度无效')
    intro=plan.get('intro')
    over=1
    if intro:
        swap,over=at(intro['reveal']),at(intro['end'])
        if not 1<swap<over<finish:
            raise ValueError("应满足 0 < intro.reveal < intro.end < finish")
        model.setting(intro,'lens',21,14,48)
        a,b=[intro.get(k,design['route'][0]) for k in ('from','to')]
        if any(len(p)!=5 or math.dist(p[:2],p[2:4])<.05 or not all(math.isfinite(v) for v in p) for p in (a,b)):
            raise ValueError('开场镜头采用与 route 相同的五项坐标')
        segs=list(layout.wall_parts(cad))+list(layout.leaves(cad,plan))
        boxes=[layout.box(item) for item in design['furniture']]
        n=max(1,math.ceil(math.dist(a[:2],b[:2])/.03))
        if n>6000 or min(layout.clear((a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n),cad['floor'],segs,boxes)
                         for j in range(n+1))<.18:
            raise ValueError("开场机位过于靠近墙面、门或家具")
    for k,t in plan.get('reveal',{}).items():
        if not over<=at(t)<start:
            raise ValueError(f"{k} 的落位时间需在俯视阶段")
    if plan.get('pull'):
        p=plan['pull']
        a=p['start'];b=a+p['duration'];c=b+p['hold'];d=c+p['duration']
        if not (over<=at(a)<at(b)<=at(c)<at(d)<start):
            raise ValueError("餐椅后撤、停留和归位需在俯视阶段完成")
        placement=plan.get('reveal',{})
        if at(placement.get('dining',placement.get('other',0)))>at(a):
            raise ValueError("需要先摆放餐椅，再演示后撤")
    if plan.get('curtain'):
        q=plan['curtain']
        i=q['index']
        if (not isinstance(i,int) or not 0<=i<nwin or (i<len(windows) and windows[i] not in ('sheer','drape'))
                or not start<=at(q['start'])<at(q['start']+q['duration'])<stop or not 0.<q['fraction']<=1.):
            raise ValueError('需要指定巡视期间的可移动窗帘，index 从 0 起算')
    if len(plan.get('views',{}))>40:
        raise ValueError('附加取景最多 40 个')
    for view in plan.get('views',{}).values():
        if len(view)!=7 or not all(math.isfinite(t) for t in view) or not 12<=view[-1]<=95 or math.dist(view[:3],view[3:6])<.01:
            raise ValueError('取景参数应为 [x,y,z,目标x,目标y,目标z,镜头毫米]')
    last=-1
    for f,d in plan.get('focusKeys',[]):
        if not last<f<=1 or f<0 or not .28<=d<=24:
            raise ValueError('focusKeys 应按比例递增，距离在 0.28–24 米')
        last=f
    if len(plan.get('mounts',[]))>100:
        raise ValueError('壁挂物数量过多')
    for k,x,y,z,a in plan.get('mounts',[]):
        if k not in ('art','sconce','socket','switch','thermostat','towels') or not .1<=z<=cad['height']-cfg['ceilingDrop']:
            raise ValueError('壁挂物种类或高度有误')
    for x,y,u,v in plan.get('wetAreas',[]):
        if not x<u or not y<v or not all(layout.inside((a,b),cad['floor']) for a in (x,u) for b in (y,v)):
            raise ValueError('请核对卫浴防滑砖区域')
    design['ceiling']=audit_ceiling(cad,plan,design['furniture'],cfg)
    extra = cfg['cabinetReserve']
    if extra:
        if extra+1e-7 < max(.022,cfg['cabinetReveal']+.014):
            raise ValueError('本模型的柜身顶预留需为零，或至少 22 mm 且比收口上缝大 14 mm')
        ceiling = design['ceiling']['soffit']
        limit = ceiling-extra
        if limit < 2.16-1e-7 and any(v[0] in ('entry','kitchenWall','wardrobe') for v in design['furniture']):
            raise ValueError('柜身顶过低，当前模型无法容纳柜内构件，请核对层高、下吊与柜身预留')
        design['cabinetFit']=dict(limit=round(limit,5),soffit=ceiling,allowance=round(extra,5),
            fasciaHeight=round(extra-cfg['cabinetReveal'],5),reveal=round(cfg['cabinetReveal'],5))
    else:
        design.pop('cabinetFit',None)
    if 'continuous' in plan:
        from . import tracking
        result=tracking.validate(cad,design,plan)
        design['continuous']=result
    return design
