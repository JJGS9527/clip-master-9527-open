"""Frame samples for a handheld walk. This module is independent of Blender."""
from bisect import bisect_right
from math import atan2, sin, cos, pi, dist, remainder, isfinite, degrees

def slope(knots, values):
    """Monotone cubic interpolation, bounded in each interval; a pause has zero tangent."""
    dt = [b-a for a,b in zip(knots,knots[1:])]
    rate = [(b-a)/h for a,b,h in zip(values,values[1:],dt)]
    deriv=[0.]
    for i,(a,b) in enumerate(zip(rate,rate[1:])):
        u = 2*dt[i+1]+dt[i]
        v = 2*dt[i]+dt[i+1]
        deriv.append((u+v)/(u/a+v/b) if a*b>0 else 0.)
    return deriv+[0.]

def timing(plan):
    fps=plan.get('fps',24)
    seconds=plan.get('seconds',30)
    if fps not in (12,15,20,24,25,30) or not 5<=seconds<=120:
        raise ValueError('时长为 5 至 120 秒，帧率可选 12、15、20、24、25、30')
    start=round(fps*plan.get('walk',seconds*.48))+1
    end=round(fps*plan.get('return',seconds*.91))+1
    finish=round(fps*plan.get('finish',(start-1)/fps*.38))+1
    if not 1<finish<start<end<=round(seconds*fps) or end-start<3:
        raise ValueError('时间须满足 0 < finish < walk < return < seconds，请为巡视留足帧数')
    return fps,start,end,finish

def step_cycles(distances,fps,stride,adaptive=False):
    """Integrate cadence using distance actually travelled, shortening steps near a pause."""
    if not adaptive:return [d/stride for d in distances]
    phase=[0.]
    radius=max(2,round(.16*fps))
    for n,meters in enumerate(distances[1:],1):
        a=max(0,n-1-radius)
        b=min(len(distances)-1,n+radius)
        speed=(distances[b]-distances[a])*fps/(b-a)
        effective=stride*max(.47,min(.995,.425+.605*speed))
        phase.append(phase[-1]+(meters-distances[n-1])/effective)
    return phase

def path(route,plan,blend=1.,*,full=False):
    fps,start,end,_=timing(plan)
    eye=float(plan.get('eye',1.565))
    bob=float(plan.get('walkBob',.007))
    sway=float(plan.get('walkSway',.009))
    stride=float(plan.get('stride',.58))
    if not (1.2<=eye<=1.95 and .3<=stride<=1.2 and 0.<=bob<=.026 and 0.<=sway<=.032):
        raise ValueError('请检查步长、水平摆幅、起伏和视高')
    count=round(plan.get("seconds",30)*fps) if full else end-start
    pts=[]
    duration=[0.]
    for x,y,a,b,z in route:
        yaw=atan2(b-y,a-x)
        pitch=atan2(z-eye,dist((x,y),(a,b)))
        if pts:
            yaw=pts[-1][2]+remainder(yaw-pts[-1][2],2*pi)
            # Allocate time to the look itself, including turns made while standing still.
            step=dist((x,y),pts[-1][:2])
            pan=dist((yaw,pitch),pts[-1][2:])
            duration.append(duration[-1]+max(.08,step/.78,pan/.76))
        pts.append([x,y,yaw,pitch])
    pace=plan.get('pace')
    if pace is not None:
        if not (isinstance(pace,list) and len(pace)==len(pts) and pace[0]==0
                and all(isfinite(x) for x in pace) and all(b>a for a,b in zip(pace,pace[1:]))):
            raise ValueError('pace 需与 route 等长，从 0 开始并严格递增')
        duration=pace
    knots=[a/duration[-1] for a in duration]
    slopes=[slope(knots,values) for values in zip(*pts)]
    smooth=[]
    for j in range(count):
        t=j/(count-1)
        i=max(0,min(len(pts)-2,bisect_right(knots,t)-1))
        length=knots[i+1]-knots[i]
        u=(t-knots[i])/length
        pos=[]
        for channel,(a,b) in enumerate(zip(pts[i],pts[i+1])):
            m=slopes[channel]
            cubic=a+(b-a)*u*u*(3-2*u) + length*u*(1-u)*((1-u)*m[i]-u*m[i+1])
            # If a rounded corner fails clearance, stay closer to the checked straight line.
            if channel<2:
                cubic=(1-blend)*(a+(b-a)*u)+blend*cubic
            pos.append(cubic)
        smooth.append(pos)
    lengths=[dist(a[:2],b[:2]) for a,b in zip(smooth,smooth[1:])]
    meters=0.
    cycle=None
    if full and plan.get('continuous',{}).get('adaptiveStride',False):
        cumulative=[0.]
        for value in lengths:cumulative.append(cumulative[-1]+value)
        cycle=step_cycles(cumulative,fps,stride,True)
    result=[]
    for j,(x,y,yaw,pitch) in enumerate(smooth):
        if j:
            meters+=lengths[j-1]
        # Attenuate with real speed. Looking at a detail while standing never bobs in place.
        f=min(len(lengths),j+3)
        a=max(0,j-3)
        speed=sum(lengths[a:f])*fps/(f-a)
        amp=min(1.,speed/.47)
        amp=amp*amp*(3-2*amp)*min(1.,j/6,(count-j-1)/6)
        phase=pi*meters/stride if cycle is None else pi*cycle[j]
        offset=amp*sway*sin(phase)
        result.append((x-sin(yaw)*offset, y+cos(yaw)*offset,eye+amp*bob*sin(2*phase-.45),
                       yaw,pitch+.0009*amp*sin(phase),sway*.202*amp*sin(phase+.35),meters))
    return result

def inspect(route,plan,clearance):
    fps,start,end,_=timing(plan)
    for blend in (1.,.5,0.):
        samples=path(route,plan,blend)
        nearest=min(clearance(p[:2]) for p in samples)
        if nearest>=.22-1e-7:
            break
    else:
        raise ValueError("实际行走或摆动距离障碍不足 22 厘米，请调整路线或减小 walkSway")
    speeds=[dist(a[:2],b[:2])*fps for a,b in zip(samples,samples[1:])]
    turns=[degrees(abs(a[3]-b[3]))*fps for a,b in zip(samples,samples[1:])]
    tilts=[degrees(abs(a[4]-b[4]))*fps for a,b in zip(samples,samples[1:])]
    return dict(first=start,last=end-1,frames=end-start,rounding=blend,
                peakTilt=round(max(tilts),2),pitchRange=[round(degrees(fn(p[4] for p in samples)),2) for fn in (min,max)],
                measuredMeters=round(samples[-1][-1],4), closest=round(nearest,4),
                eyeMin=round(min(p[2] for p in samples),4), eyeMax=round(max(p[2] for p in samples),4),
                peakSpeed=round(max(speeds),3),peakTurn=round(max(turns),2))


def retime(plan, seconds):
    """Retime only seconds, keeping metre values, normalised focus and path weights intact."""
    from copy import deepcopy
    p=deepcopy(plan)
    factor=float(seconds)/float(p.get('seconds',30))
    for key in ('walk','return','finish'):
        if key in p:
            p[key]=float(p[key])*factor
    for name,keys in [('intro',('reveal','end')),('pull',('start','duration','hold')),
                      ('curtain',('start','duration')),('reveal',tuple(p.get('reveal',{})))]:
        if p.get(name):
            for k in keys:
                if k in p[name]:
                    p[name][k]=float(p[name][k])*factor
    if isinstance(p.get('continuous'),dict):
        take=p['continuous']
        for pairs in [take.get('points',[]),take.get('focus',[]),take.get('chapters',[])]+[
                values for section in ('doors','lights') for values in take.get(section,{}).values()]:
            for pair in pairs:
                pair[0]=round(float(pair[0])*factor,7)
    p['seconds']=seconds
    return p

