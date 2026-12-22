"""Layout coordinates and camera clearance are in metres, relative to the CAD wall bounds."""
import math
import heapq
if __package__:
    from . import motion
else:
    import motion

# Width and depth include the chair or seat in its normal position.
SIZE={'entry':(1.50,.40),'dining':(1.62,1.94),'study':(1.68,1.22),'sofa':(2.22,.92),
      'coffee':(.85,.63),'kitchen':(2.68,.62),'kitchenWall':(3.34,.65),
      'bed':(2.17,2.05),'compactBed':(1.84,2.08),'wardrobe':(1.78,.57),'vanity':(1.16,.52),
      'shower':(1.12,1.12),'showerCorner':(1.12,1.414),'toilet':(.52,.73),'plant':(.46,.46),'fern':(.81,.85),'shelf':(1.64,.34)}
NEEDS={'entry':'玄关藏鞋','dining':'四人用餐','study':'窗边办公','sofa':'客厅休息',
       'kitchenWall':'带冰箱厨房','compactBed':'1.4 米床','wardrobe':'移门衣柜'}
def inside(p,poly):
    x,y=p
    return sum((a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0] for a,b in zip(poly,poly[1:]+poly[:1]))%2==1

def wall_parts(cad):
    for w in cad['walls']:
        x,y=w['a']; u,v=w['b']; l=w['length']
        dx,dy=(u-x)/l,(v-y)/l
        last=0
        for cut in w['openings']+[{'start':l,'end':l,'kind':'end'}]:
            if cut['kind']=='window':continue
            if cut['start']>last:
                yield (x+dx*last,y+dy*last,x+dx*cut['start'],y+dy*cut['start'],w['thickness']/2)
            last=cut['end']

def distance(p,seg):
    x,y=p;x1,y1,x2,y2,r=seg
    dx=x2-x1;dy=y2-y1
    t=max(0,min(1,((x-x1)*dx+(y-y1)*dy)/max(.0000001,dx*dx+dy*dy)))
    return math.hypot(x-x1-t*dx,y-y1-t*dy)-r

def box(item):
    k,x,y,a=item
    if k not in SIZE or a%90 or not all(math.isfinite(v) for v in [x,y,a]):raise ValueError('家具类型、坐标或角度错误 '+str(item))
    w,d=SIZE[k]
    if a%180:w,d=d,w
    return x-w/2,y-d/2,x+w/2,y+d/2

def valid(cad,segs,boxes,b):
    l,t,r,s=b
    if any(l<x2+.018 and r>x1-.018 and t<y2+.018 and s>y1-.018 for x1,y1,x2,y2 in boxes):return False
    for x in (l,r):
        for y in (t,s):
            if not inside((x,y),cad['floor']):return False
    # Segment against expanded box, including internal partitions crossing an entire piece.
    for x,y,u,v,pad in segs:
        lo,hi=0.,1.
        for o,d,a,z in ((x,u-x,l-pad,r+pad),(y,v-y,t-pad,s+pad)):
            if abs(d)<1e-7:
                if not a<=o<=z:hi=-1
            else:
                f,g=sorted(((a-o)/d,(z-o)/d));lo=max(f,lo);hi=min(g,hi)
        if lo<=hi:return False
    return True

def clear(p,poly,segs,boxes):
    if not inside(p,poly):return -1
    x,y=p
    return min([distance(p,s) for s in segs]+[math.hypot(max(l-x,0,x-r),max(t-y,0,y-b)) for l,t,r,b in boxes])

def auto_route(cad,segs,boxes,start,goal):
    # Find a connected path through actual door gaps on a 20 cm grid.
    w,h=cad['size']
    if max(w,h)>25 or len(segs)>200:raise ValueError('较大或复杂户型请明确提供 route')
    points={(i,j):(i*.2,j*.2) for i in range(1,int(w*5)+1) for j in range(1,int(h*5)+1)
            if clear((i*.2,j*.2),cad['floor'],segs,boxes)>.33}
    if not points:raise ValueError('找不到巡视通道')
    src=min(points,key=lambda k:math.dist(start,points[k]))
    q=[src];prev={src:None}
    for i,j in q:
        for k in [(i+1,j),(i-1,j),(i,j+1),(i,j-1)]:
            if k not in points or k in prev:continue
            prev[k]=(i,j);q.append(k)
    end=min(prev,key=lambda k:math.dist(goal,points[k]))
    if math.dist(points[end],points[src])<1.2:raise ValueError('巡视路线过短或不通，请调整布局或手工设置 route')
    path=[]
    while end is not None:path.append(points[end]);end=prev[end]
    path.reverse()
    route=[]
    i=0
    while i<len(path)-1:
        p=path[i]
        for j in range(len(path)-1,i,-1):
            t=path[j];steps=max(1,math.ceil(math.dist(p,t)/.06))
            if all(clear(tuple(a+(b-a)*n/steps for a,b in zip(p,t)),cad['floor'],segs,boxes)>.25 for n in range(steps+1)):break
        route.append([*p,*path[j],1.18]);i=j
    return route+[[*path[-1],*goal,1.24]]

def local(item,u,v):
    _,x,y,a=item
    c,s=round(math.cos(math.radians(a))),round(math.sin(math.radians(a)))
    return x+u*c-v*s,y+u*s+v*c

def cut_segments(cad,plan):
    """Door leaves and their actual hinge points, in the same order as the drawing."""
    specs=plan.get('doors',[])
    for wall in cad["walls"]:
        x,y=wall["a"]
        u,v=wall["b"]
        l=wall["length"]
        dx,dy=(u-x)/l,(v-y)/l
        e=wall['thickness']/2+.012
        plus=inside(((x+u)/2-dy*e,(y+v)/2+dx*e),cad['floor'])
        minus=inside(((x+u)/2+dy*e,(y+v)/2-dx*e),cad['floor'])
        cuts=wall['openings']
        if not plus and minus:
            x,y,dx,dy=u,v,-dx,-dy
            cuts=[dict(o,start=l-o['end'],end=l-o['start']) for o in reversed(cuts)]
        for cut in cuts:
            if cut['kind']=='door':
                yield x,y,dx,dy,cut,not (plus and minus)

def leaves(cad,plan):
    for i,(x,y,dx,dy,cut,outside) in enumerate(cut_segments(cad,plan)):
        specs=plan.get('doors',[])
        spec=specs[i] if i<len(specs) else {}
        kind=spec.get('style','entry' if outside else 'passage')
        if kind=='passage':
            continue
        sign=spec.get('hinge',1)
        width=cut['end']-cut['start']-.082
        a=(cut['end']+cut['start']-sign*width)/2
        x0,y0=x+a*dx+.005*dy,y+a*dy-.005*dx
        theta=math.atan2(dy,dx)+math.radians(spec.get('angle',0))
        yield (x0,y0,x0+sign*width*math.cos(theta),y0+sign*width*math.sin(theta),.024)

def door_swings(cad,plan):
    """Swept panel projection, sampled every 3 degrees. Does not include hardware or human bodies."""
    for i,(x,y,dx,dy,cut,outside) in enumerate(cut_segments(cad,plan)):
        specs=plan.get('doors',[])
        spec=specs[i] if i<len(specs) else {}
        if spec.get('style','entry' if outside else 'passage')=='passage':
            continue
        sign=spec.get('hinge',1)
        width=cut['end']-cut['start']-.082
        ax=(cut['end']+cut['start']-sign*width)/2
        u,v=x+ax*dx+.005*dy,y+ax*dy-.005*dx
        swing=spec.get('swing',spec.get('angle') or (90 if outside else -90)*sign)
        if sign not in (-1,1) or not 1<=abs(swing)<=120:
            raise ValueError('请检查门扇铰链方向和 swing 开合角度')
        n=math.ceil(abs(swing)/3.)
        arcs=[]
        for j in range(n+1):
            ang=math.atan2(dy,dx)+math.radians(swing)*j/n
            arcs.append((u,v,u+sign*width*math.cos(ang),v+sign*width*math.sin(ang),.024))
        yield i+1,swing,arcs

def usage(cad,plan,furn,boxes,segs):
    review={'notes':[], 'chairClearance':[], 'doorSweep':[]}
    for number,degrees,arcs in door_swings(cad,plan):
        hits=[item[0] for item,b in zip(furn,boxes) if not valid(cad,arcs,[],b)]
        review['doorSweep'].append(dict(door=number,angle=degrees,conflicts=hits))
        if hits:
            review['notes'].append(f"门 {number} 的开启范围与 {','.join(hits)} 重叠，请复核")
    if plan.get('strictSwings') and any(row['conflicts'] for row in review['doorSweep']):
        raise ValueError("门扇开启会碰家具，请调整开启方向或家具")
    for i,item in enumerate(furn):
        kind=item[0]
        rest=boxes[:i]+boxes[i+1:]
        if kind=='dining':
            for x in (-.373,.373):
                for d in (-1,1):
                    # From the occupied seat back, sweep a 510 mm chair width in 10 mm steps.
                    gap=0
                    for j in range(1,201):
                        a=local(item,x-.255,d*(.91+j*.01))
                        b=local(item,x+.255,d*(.91+j*.01))
                        if not valid(cad,segs,rest,tuple(min(v) for v in zip(a,b))+tuple(max(v) for v in zip(a,b))):
                            break
                        gap=j
                    review['chairClearance'].append(gap/100)
            if min(review['chairClearance'])<.30:
                review['notes'].append("有餐椅的后撤空间不足 30 厘米，请复核")
        if kind=='study':
            back=local(item,0.,.61)
            nearest=min((distance(back,seg) for seg in window_parts(cad)),default=1e4)
            review['deskToWindow']=round(nearest,3) if nearest<1e4 else None
            if nearest>.95:
                review['notes'].append("书桌背沿与窗洞距离较远，请确认采光")
    return review

def window_parts(cad):
    for w in cad['walls']:
        x,y=w['a']
        u,v=w['b']
        dx,dy=(u-x)/w['length'],(v-y)/w['length']
        for o in w['openings']:
            if o['kind']=='window':
                a,b=o['start'],o['end']
                yield (x+a*dx,y+a*dy,x+b*dx,y+b*dy,w['thickness']/2)

def trial(cad,plan,segs,start,doors,needs):
    """Generate wall-aligned alternatives then check footprint and working space. No service inference."""
    width,depth=cad['size']
    approaches=[]
    for x,y,dx,dy,cut,outside in cut_segments(cad,plan):
        m=.5*(cut['start']+cut['end'])
        x+=dx*m
        y+=dy*m
        approaches.append((x-dy*.53,y+dx*.53,x+dy*.53,y-dx*.53,min(.33,.39*(cut['end']-cut['start']))))
    windows=list(window_parts(cad))
    swings=[line for _,_,angles in door_swings(cad,plan) for line in angles]
    room=plan.get('areas',{})
    if not isinstance(room,dict) or any(key not in NEEDS for key in room):
        raise ValueError('areas 应按需求名称指定 [x0,y0,x1,y1]')
    for bounds in room.values():
        if len(bounds)!=4 or not all(math.isfinite(n) for n in bounds) or bounds[0]>=bounds[2] or bounds[1]>=bounds[3]:
            raise ValueError('请核对 areas 中的布置范围')
    def permitted(kind,b):
        if kind not in room:
            return True
        x,y,u,v=room[kind]
        return x<=b[0] and y<=b[1] and u>=b[2] and v>=b[3]
    def near_wall(kind):
        w,d=SIZE[kind]
        for wall in cad['walls']:
            (x,y),(u,v)=wall['a'],wall['b']
            length=wall['length']
            if length<w or min(abs(x-u),abs(y-v))>.0001:
                continue
            dx,dy=(u-x)/length,(v-y)/length
            for sign in (-1,1):
                nx,ny=-dy*sign,dx*sign
                angle=90*round(math.degrees(math.atan2(-nx,ny))/90)
                # A full curtain can travel behind a worktop.
                gap=.236 if kind=='study' else .027
                offset=wall['thickness']/2+d/2+gap
                ss=[length/2]
                for cut in wall['openings']:
                    ss.extend(((cut['start']+cut['end'])*.5,cut['start']-w/2-.115,cut['end']+w/2+.115))
                n=max(1,math.ceil((length-w)/.11))
                ss.extend(w/2+(length-w)*j/n for j in range(n+1))
                for s in ss:
                    if not w/2<=s<=length-w/2:continue
                    spans=[c for c in wall['openings'] if s+w/2>c['start']-.037 and s-w/2<c['end']+.037]
                    if any(c['kind']=='door' for c in spans):continue
                    if spans and kind not in ('study','sofa'):continue
                    if kind=='study' and not any(c['start']<s<c['end'] for c in spans):continue
                    off=offset+(.19 if spans and kind=='sofa' else 0)
                    yield [kind,round(x+dx*s-nx*off,5),round(y+dy*s-ny*off,5),angle]
    def table():
        for i in range(1,int(width*5)):
            for j in range(1,int(depth*5)):
                for angle in (0,90):
                    yield ['dining',round(i*.2,4),round(j*.2,4),angle]
    placed=[]
    boxes=[]
    reserved=[]
    for kind in ('kitchenWall','compactBed','wardrobe','entry','study','dining','sofa'):
        if kind not in needs:continue
        w,d=SIZE[kind]
        left,bottom,right,top=room.get(kind,(0,0,width,depth))
        centre=((left+right)/2,(bottom+top)/2)
        candidates=[]
        for item in table() if kind=='dining' else near_wall(kind):
            _,x,y,angle=item
            b=box(item)
            if not permitted(kind,b):continue
            if any(math.dist((x,y),t)<(.94 if kind=='entry' else 1.13) for t in doors):continue
            if kind=='study':
                back=local(item,0,d/2)
                score=min((math.dist(back,((s[0]+s[2])/2,(s[1]+s[3])/2)) for s in windows),default=999)
            elif kind=='entry':
                score=math.dist((x,y),start)
            elif kind=='dining':
                score=math.dist((x,y),centre)
                kitchen=next((o for o in placed if o[0]=='kitchenWall'),None)
                if kitchen:score+=.47*math.dist((x,y),kitchen[1:3])
            elif kind=='sofa':
                score=math.dist((x,y),(left+.67*(right-left),bottom+.76*(top-bottom)))
            elif kind=='kitchenWall':
                score=abs(x-centre[0])+.55*math.dist((x,y),start)
            elif kind=='compactBed':
                # Reserve space for optical screening beside a window.
                if any(distance(local(item,s*.79,.0),seg)<.16 for s in (-1,1) for seg in windows):
                    continue
                score=.12*math.dist((x,y),centre)-math.dist((x,y),start)
            else:
                score=.44*math.dist((x,y),centre)-math.dist((x,y),start)
            heapq.heappush(candidates,(score,item))
        while candidates:
            _,item=heapq.heappop(candidates)
            b=box(item)
            if not valid(cad,segs,boxes+reserved,b) or not valid(cad,approaches,[],b) or not valid(cad,swings,[],b):continue
            front=[]
            if kind=='dining':
                for sign in (-1,1):
                    a=local(item,-.65,sign*d*.5)
                    t=local(item,.65,sign*(d*.5+.44))
                    front.append(tuple(min(z) for z in zip(a,t))+tuple(max(z) for z in zip(a,t)))
            elif kind in ('entry','kitchenWall','wardrobe','compactBed'):
                extra={'wardrobe':.55,'compactBed':.38}.get(kind,.63)
                a=local(item,-w*.41,-d*.5)
                t=local(item,w*.41,-d*.5-extra)
                front.append(tuple(min(z) for z in zip(a,t))+tuple(max(z) for z in zip(a,t)))
            work_boxes=[]
            for ob,q in zip(placed,boxes):
                if ob[0]=='compactBed':
                    # The slim headboard is wider than the frame. Check standing space against the frame.
                    lo=local(ob,-.722,-1.014)
                    hi=local(ob,.722,.82)
                    q=tuple(min(z) for z in zip(lo,hi))+tuple(max(z) for z in zip(lo,hi))
                work_boxes.append(q)
            if any(not valid(cad,segs,work_boxes,r) for r in front):continue
            placed.append(item)
            boxes.append(b)
            reserved.extend(front)
            break
        else:
            raise ValueError('未找到「'+NEEDS[kind]+'」的可用位置，请调整 areas 或明确 furniture')
    return placed,boxes

def design(cad,plan):
    segs=list(wall_parts(cad));furn=[];boxes=[]
    w,h=cad['size'];windows=[];doors=[]
    for wall in cad['walls']:
        a,b=wall['a'],wall['b']
        for o in wall['openings']:
            t=(o['start']+o['end'])/2/wall['length']
            p=[u+t*(v-u) for u,v in zip(a,b)]
            (windows if o['kind']=='window' else doors).append(p)
    start=doors[0] if doors else [w*.5,.4]
    for x,y,dx,dy,cut,outside in cut_segments(cad,plan):
        if outside:
            a=(cut['start']+cut['end'])/2
            start=[x+a*dx,y+a*dy]
            break
    segs.extend(leaves(cad,plan))
    needs=plan.get('needs',['entry','dining','study'])
    if not isinstance(needs,list) or any(k not in NEEDS for k in needs):raise ValueError('needs 支持 '+','.join(NEEDS))
    if 'furniture' in plan:
        if len(plan['furniture'])>120:raise ValueError('家具组最多120组')
        for item in plan['furniture']:
            b=box(item)
            if not valid(cad,segs,boxes,b):raise ValueError('家具越界、碰墙或相交，请检查 '+str(item))
            furn.append(item);boxes.append(b)
    else:
        if max(w,h)>25 or len(segs)>200:raise ValueError('较大或复杂户型请手动填写 furniture')
        furn,boxes=trial(cad,plan,segs,start,doors,needs)
    for k in needs:
        if not any(item[0]==k for item in furn):raise ValueError('未落实需求「'+NEEDS[k]+'」，请调整 furniture 或图纸')
    goal=next((o[1:3] for o in furn if o[0]=='study'),windows[0] if windows else [w*.6,h-.3])
    route=plan.get('route') or auto_route(cad,segs,boxes,start,goal)
    if not 2<=len(route)<=100:raise ValueError('route 需要 2 到 100 个点')
    for p in route:
        if len(p)!=5 or not all(math.isfinite(v) for v in p) or math.dist(p[:2],p[2:4])<.05:raise ValueError('巡视点应为 [x,y,观察x,观察y,观察高度]，视线不可垂直')
    total=sum(math.dist(a[:2],b[:2]) for a,b in zip(route,route[1:]))
    if total<.5 or total>120:raise ValueError('巡视距离应为 0.5 到 120 米')
    margin=1e6
    for a,b in zip(route,route[1:]):
        n=max(1,math.ceil(math.dist(a[:2],b[:2])/.04))
        for j in range(n+1):
            p=tuple(a[i]+(b[i]-a[i])*j/n for i in (0,1))
            d=clear(p,cad['floor'],segs,boxes)
            if d<.22:raise ValueError(f'巡视路径接近障碍物或越界，位置 {p[0]:.2f}, {p[1]:.2f}')
            margin=min(margin,d)
    tour=motion.inspect(route,plan,lambda p:clear(p,cad['floor'],segs,boxes))
    review=usage(cad,plan,furn,boxes,segs)
    if plan.get('pull'):
        amount=plan['pull']['distance']
        if not review['chairClearance'] or not 0.<amount<=min(review['chairClearance']):
            raise ValueError('餐椅后撤会碰到障碍或方案未放餐桌')
        review['afterPull']=[round(v-amount,3) for v in review['chairClearance']]
    return dict(furniture=furn,route=route,needs=needs,walkMeters=round(total,3),
                clearance=round(min(margin,tour['closest']),3), motion=tour,usage=review)
