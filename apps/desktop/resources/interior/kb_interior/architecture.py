"""Opening-aware wall assemblies, door leaves, glazing, trim and window treatments."""
from math import atan2, pi, sin, cos, radians, ceil
from . import lighting, bath
from .layout import inside

def socket(g, parent, pos, angle=0, switch=False, dark=False):
    root = g.group("双联开关" if switch else "五孔插座",pos,angle,parent=parent)
    finish = 'graphite' if dark else 'cream'
    g.box('面板 · 外框',(0,0,0),(.086,.009,.086),finish,.004,root)
    if switch:
        for s in (-1,1):
            g.box('开关 · 大跷板',(.019*s,-.006,0),(.037,.005,.074),finish,.0013,root, (s*.035,0,0))
            g.box('开关 · 指示窗',(.019*s,-.009,.026),(.008,.001,.0012),'bronze',.0002,root)
    else:
        for a in (-1,1):
            g.box('二孔',(.008*a,-.0049,.019),(.002,.001,.007),'ink',.0004,root)
            g.box('三孔',(.014*a,-.0049,-.020),(.002,.001,.008),'ink',.0004,root,(0,-a*.53,0))
        g.box('接地', (0,-.0049,-.005), (.002,.001,.008), 'ink',.0004,root)
    return root

def leaf(g, root, a,b,t,style,sign,angle):
    top = g.settings['doorHead']
    mid = (a+b)/2
    width = b-a
    mat = 'walnut' if style in ('entry','walnut') else 'ivory'
    finish = 'smoke' if style in ('entry','walnut') else 'plinth'
    # Door jamb, stop, reveals and perimeter gap are separate parts.
    for s in (-1,1):
        x = mid+s*(width/2-.018)
        g.box('门框 · 实木衬', (x,0,top/2), (.036,t+.014,top),mat,.0018,root)
        g.box('门挡条',(x-s*.021,.032,top/2),(.012,.023,top),finish,.001,root)
        for d in (-1,1):
            g.box('门套 · 侧面', (mid+s*width/2,d*(t/2+.0095),top/2), (.065,.015,top),mat,.0012,root)
    g.box("门框 · 上口", (mid,0,top-.022), (width-.067,t+.016,.043),mat,.001,root)
    for d in (-1,1):
        g.box("门套 · 上口", (mid,d*(t/2+.0095),top+.002), (width+.065,.015,.065),mat,.0015,root)
    if style == 'passage':
        return
    w = width-.082
    h = top-.055
    hinge = g.group('可转动门扇 · '+style, (mid-sign*w/2, -.005, .009),angle,parent=root)
    hinge['开启角度'] = angle
    g.box('门扇 · 基材', (sign*w/2,0,h/2),(w,.044,h),mat,.0025,hinge)
    for z in (.22,h*.51,h-.22):
        g.cyl('轴承合页',(0,-.023,z),.007,.114,'bronze',hinge)
    for d in (-1,1):
        x = sign*(w-.082)
        g.box('门扇 · 调缝', (sign*(w-.151), d*.0221, h*.5),(.003,.001,h-.004),'trim',.0003,hinge)
        g.cyl('执手 · 圆座',(x,d*.027,.99),.029,.011,'graphite',hinge,(pi/2,0,0))
        g.cyl('执手 · 锁芯',(x,d*.027,.915),.019,.011,'bronze',hinge,(pi/2,0,0))
        g.rod('执手 · 轴', (x,d*.031,.99),(x,d*.074,.99),.01,'graphite',hinge)
        g.box('执手 · 拉杆',(x-sign*.055,d*.078,.99),(.132,.018,.019),'graphite',.007,hinge)
    if style == 'entry':
        g.cyl('猫眼',(sign*w*.5,.021,1.51),.014,.016,'bronze',hinge,(pi/2,0,0))
        g.cyl('猫眼镜片',(sign*w*.5,.03,1.51),.009,.006,'enamel',hinge,(pi/2,0,0))

def sheer(g, root, x0, x1, depth, length, full=False, phase=.0, draw=None):
    """Fabric has a sewn hem, a real track and varying, gravity-aligned pleats."""
    width = x1-x0
    folds = max(4,round(width/.087))
    if draw:
        cfg,anchor,target = draw
        folds=max(folds,round(abs(target-anchor)/.136))
        f0=g.at(cfg['start'])
        f1=g.at(cfg['start']+cfg['duration'])
        if not g.walk<=f0<f1<g.back or not .0<cfg['fraction']<=1.:
            raise ValueError("纱帘开合应安排在巡视期间，fraction 取 0 到 1")
        def offset(x):
            return (x-anchor) * (abs(target-anchor)/width-1) * cfg['fraction']
        def pull(obj):
            obj.shape_key_add(name='收拢')
            extended=obj.shape_key_add(name='展开')
            for point in extended.data:
                px,py,pz=point.co[:3]
                point.co.x=px+offset(px)
                point.co.y=depth+(py-depth)*.635
            extended.value=0.
            extended.keyframe_insert('value',frame=f0)
            extended.value=1.
            extended.keyframe_insert('value',frame=f1)
    n = folds*12
    verts, faces, uv = [], [], []
    steps = 30
    for j in range(steps+1):
        t = j/steps
        for i in range(n+1):
            u = i/n
            a = 2*pi*folds*u
            twist = .35*sin(u*14+phase+1.6*t)+.37*sin(12*u+2*phase-2*t)
            x = x0+width*u + (1-t)*(.012*sin(6*u+phase+2*t)+.012*sin(2*t+1))
            y = depth+(.027+.010*(1-t))*sin(a+twist)+.007*sin(2*a+2*phase+.18*t)
            y += .008*sin(11*u+phase+2.6*t)
            z = .025+length*t+.007*(1-t)**6*(sin(9*u+phase)+.42*sin(a))
            verts.append((x,y,z))
            uv.append((u*width*1.75, t*length))
            if i and j:
                k = j*(n+1)+i
                faces.append((k-n-2,k-n-1,k,k-1))
    cloth=g.mesh('遮光帘' if full else '亚麻薄纱',verts,faces,'blackout' if full else 'gauze',root,smooth=True,uv=uv)
    if draw:
        pull(cloth)
    for j in (0,-1):
        line=g.tube('帘布 · 卷边', [verts[i+(0 if j==0 else steps*(n+1))] for i in range(n+1)],
               .002,'linen',root,detail=1)
        if draw:
            pull(line)
    for i in range(folds+1):
        hook=g.rod("挂钩", (x0+i*width/folds,depth,length+.013),
              (x0+i*width/folds,depth,length+.056),.003,'plinth',root,n=10)
        if draw:
            hook.keyframe_insert('location',frame=f0)
            hook.location.x+=offset(hook.location.x)
            hook.keyframe_insert('location',frame=f1)

def treatment(g, root, a, b,t,mode):
    s = g.settings
    top = s['windowHead']
    base = s['sill']
    mid = (a+b)*.5
    width = b-a
    if mode in ('sheer','drape','curtain'):
        z = g.soffit
        y = t/2+.096
        g.box('窗帘盒 · 顶轨',(mid,y,z-.014),(width+.126,.037,.025),'plinth',.002,root)
        g.box('窗帘盒 · 遮板',(mid,y+.093,z-.048),(width+.148,.019,.10),'ceiling',.001,root)
        g.box('窗帘盒 · 轨槽',(mid,y,z-.028),(width+.125,.011,.004),'ink',.001,root)
        for i in (-1,1):
            x = mid+i*width*.5
            g.box('帘盒 · 端盖',(x+i*.066,y,z-.048),(.015,.193,.10),'ceiling',.001,root)
        if mode == 'curtain':
            sheer(g,root,a-.053,mid-.007,y,z-.077,False,1.1)
            sheer(g,root,mid+.007,b+.053,y,z-.077,False,3.8)
        else:
            left = .16 if mode=='sheer' else .28
            right = .23 if mode=='sheer' else .39
            cfg=g.plan.get("curtain",{})
            close=cfg.get('index')==len(g.stats['windows'])
            if close:
                g.stats['movingCurtain']=cfg
            sheer(g,root,a-.047,a+width*left,y,z-.077,False,1.1,
                  (cfg,a-.047,mid-.001) if close else None)
            sheer(g,root,b-width*right,b+.047,y,z-.077,False,3.8,
                  (cfg,b+.047,mid+.001) if close else None)
    if mode == 'blind':
        y = t*.5+.039
        g.box("百叶 · 头轨", (mid,y,top+.007), (width+.048,.056,.058),'smoke',.003,root)
        count = round((top-base)*.42/.046)
        for j in range(count):
            g.box('百叶 · 木叶片', (mid,y,top-.04-.046*j), (width+.023,.053,.002),
                  'oak',.0007,root,(-.26,0,0))
        g.box('百叶 · 下梁', (mid,y,top-.036-count*.046), (width+.031,.047,.019),'walnut',.0015,root)
        for x in [a+.125, mid, b-.125]:
            g.box('百叶 · 编织梯带',(x,y+.027,top-.025-count*.023),(.012,.0018,.046*count+.031),
                  'throws',.0006,root)
        g.tube('百叶 · 拉绳',[(b-.028,y+.01,top),(b-.028,y+.015,base+.23),(b-.018,y+.024,base+.23),
                              (b-.018,y+.024,top)],.0017,'linen',root,detail=1)

def window(g, root,a,b,t,mode):
    base = g.settings['sill']
    top = g.settings['windowHead']
    width = b-a
    mid = (a+b)/2
    height = top-base
    z = (top+base)/2
    n = max(1,ceil(width/1.43))
    for i in range(n+1):
        x = a+width*i/n
        g.box("窗 · 隔热主框", (x,0,z), (.05,.079,height),'graphite',.002,root)
        g.box("窗 · 压条", (x,.041,z), (.038,.009,height),'ink',.001,root)
    for edge in (base+.027,top-.027):
        g.box("窗 · 横框", (mid,0,edge), (width,.081,.055),'graphite',.002,root)
    for i in range(n):
        x = a+(i+.5)*width/n
        w = width/n-.05
        if w<=.035:
            raise ValueError("窗洞过窄，请检查图纸")
        for side in (-1,1):
            g.box("窗 · 密封胶", (x+side*(w/2-.005),.018,z), (.009,.012,height-.095),'black',.001,root)
            g.box("窗 · 密封胶", (x,.018,z+side*(height/2-.060)), (w,.014,.011),'black',.001,root)
        g.mesh("窗 · 玻璃", [(x+dx*w*.5,.009,z+dz*(height*.5-.051)) for dx,dz in
                    ((-1,-1),(1,-1),(1,1),(-1,1))],[(0,1,2,3)],'frost' if mode=='frost' else 'glass',root)
        if i==0:
            x0 = x+w/2-.019
            g.box('平开 · 执手座',(x0,.043,base+.45),(.026,.015,.059),'ink',.004,root)
            g.rod("平开 · 把手颈",(x0,.045,base+.45),(x0,.086,base+.45),.008,'graphite',root)
            g.box("平开 · 把手",(x0,.088,base+.412),(.017,.021,.104),'graphite',.007,root)
    if not g.raw:
        sill = g.group("石材窗台",parent=root,when=(g.finish-1)/g.fps)
        g.box("人造石 · 窗台",(mid,.038,base+.011),(width+.045,t+.088,.021),'counter',.002, sill)
        treatment(g,sill,a,b,t,mode)


def shell(g,cad,raw=False):
    g.raw = raw
    g.section("01 · 毛坯与完成面")
    g.slab('混凝土 · 基层',cad['floor'],-.023,.176,'cement')
    if not raw:
        g.done(g.slab('锁扣橡木 · 完成地坪',cad['floor'],0,.023,'wood'))
        for x0,y0,x1,y1 in g.plan.get('wetAreas',[]):
            if not x1>x0 or not y1>y0 or not all(inside((x,y),cad['floor']) for x in [x0,x1] for y in [y0,y1]):
                raise ValueError("请核对卫浴防滑砖区域")
            parent = g.group("湿区 · 防滑砖",when=(g.finish-1)/g.fps)
            g.box("湿区 · 灰缝",((x0+x1)/2,(y0+y1)/2,.0006),(x1-x0,y1-y0,.0012),'grout',0,parent)
            nx,ny = ceil((x1-x0)/.77),ceil((y1-y0)/.77)
            w,d = (x1-x0)/nx,(y1-y0)/ny
            for i in range(nx):
                for j in range(ny):
                    g.box("湿区 · 防滑砖", (x0+(i+.5)*w,y0+(j+.5)*d,.002),
                          (w-.002,d-.002,.003),'stone',.0006,parent)
    if not raw:
        lighting.world(g)
    g.section("03 · 实测轴线 · 墙、门、窗")
    s = g.settings
    windows, doors = g.plan.get("windows",[]),g.plan.get("doors",[])
    for j,wall in enumerate(cad['walls']):
        x,y = wall['a']
        u,v = wall['b']
        length,t = wall['length'],wall['thickness']
        dx,dy = (u-x)/length,(v-y)/length
        e = t*.5
        # Positive local Y is always the treated interior face on a perimeter.
        middle = ((x+u)/2,(y+v)/2)
        def is_inside(sign):
            return inside((middle[0]-sign*dy*(e+.012),middle[1]+sign*dx*(e+.012)),cad['floor'])
        reverse = not is_inside(1) and is_inside(-1)
        outside = not (is_inside(1) and is_inside(-1))
        cuts = wall['openings']
        if reverse:
            x,y,dx,dy = u,v,-dx,-dy
            cuts = [dict(o,start=length-o['end'],end=length-o['start']) for o in reversed(cuts)]
        root = g.group(f"墙线 {j+1:02d}", (x,y,0), atan2(dy,dx)*180/pi)
        finish = None if raw else g.group('硬装', parent=root, when=(g.finish-1)/g.fps)
        def wall_part(a,b,lo,hi):
            if b-a<.001 or hi-lo<.001:
                return
            if abs(dy)<.00001 and outside:
                if a<.0001:
                    a-=e
                if b>length-.0001:
                    b+=e
            p = ((a+b)/2,0,(lo+hi)/2)
            dim = (b-a,t,hi-lo)
            box = g.box("混凝土墙",p,dim,'cement',0,root)
            if raw:
                return
            if not g.cut:
                g.done(box,False)
                g.done(g.box("哑光乳胶漆",p,dim,"wall",0,root))
            else:
                # One set of full-height walls for the eye camera, one 1.15 m section for the plan.
                g.show(box,[(1,True),(g.swap,False)] if g.intro else [(1,False)])
                g.tour(g.box("哑光乳胶漆",p,dim,"wall",0,root))
                z1=min(1.15,hi)
                if z1>lo:
                    g.tour(g.box("剖切 · 墙",(p[0],0,(z1+lo)*.5),(b-a,t,z1-lo),"wall",0,root),False)
                    if z1>=1.15:
                        g.tour(g.box("剖切 · 墙芯",(p[0],0,z1+.004),(b-a+.001,t+.0004,.008),
                                     "cut",0,root),False)
            first=len(g.created)
            bath.tiled_wall(g,finish,(x,y),dx,dy,a,b,e,lo,hi,outside)
            g.detail(first)
            if lo<.012:
                for sign in ([1] if outside else [1,-1]):
                    g.box("踢脚 · 阴影缝", (p[0],sign*(e+.003),.042), (b-a,.007,.084),'trim',.0004,finish)
                    g.box("踢脚 · 同色烤漆", (p[0],sign*(e+.006),.039), (b-a,.012,.078),'plinth',.0012,finish)
        last=0
        for cut in cuts:
            a,b = cut['start'],cut['end']
            mx,my = x+(a+b)*.5*dx,y+(a+b)*.5*dy
            wall_part(last,a,-.04,g.height)
            if cut['kind']=='window':
                i = len(g.stats['windows'])
                mode = windows[i] if i<len(windows) else 'sheer'
                if mode not in ('sheer','drape','curtain','blind','frost','plain'):
                    raise ValueError("未知窗饰 "+str(mode))
                wall_part(a,b,-.04,s['sill'])
                wall_part(a,b,s['windowHead'],g.height)
                first=len(g.created)
                window(g,root,a,b,t,mode)
                g.detail(first)
                if g.cut and not raw:
                    for dz in (-.029,.029):
                        g.tour(g.box("俯视 · 玻璃线",((a+b)/2,dz,s['sill']+.038),
                                     (b-a,.011,.034),'graphite',.0008,root),False)
                    for u0 in (a,(a+b)/2,b):
                        g.tour(g.box("俯视 · 窗框",(u0,0,s['sill']+.039),
                                     (.039,.089,.04),'ink',.0008,root),False)
                if not raw and outside:
                    lighting.window_light(g,mx,my,(s['windowHead']+s['sill'])/2,
                                          b-a,s['windowHead']-s['sill'],-dy,dx)
                g.stats['windows'].append({'x':mx,'y':my,'mode':mode, 'width':round(b-a,3)})
            else:
                i = len(g.stats['doors'])
                config = doors[i] if i<len(doors) else {}
                style = config.get('style', 'entry' if outside else 'passage')
                sign = config.get('hinge',1)
                angle = config.get('angle',0)
                if sign not in (-1,1) or not -120 <= angle <= 120 or style not in ('entry','passage','ivory','walnut'):
                    raise ValueError("请检查门扇参数")
                wall_part(a,b,s['doorHead'],g.height)
                if not raw:
                    first=len(g.created)
                    leaf(g,finish,a,b,t,style,sign,angle)
                    g.detail(first)
                    if g.cut and style!='passage':
                        w=b-a-.078
                        travel=config.get('swing',(90 if outside or angle>0 else -90)*sign)*pi/180
                        xh=(a+b-sign*w)/2
                        curve=[(xh+sign*w*cos(k*travel/32),sign*w*sin(k*travel/32),.014)
                               for k in range(33)]
                        g.tour(g.tube('门扇 · 开启范围',curve,.004,'trim',root,detail=1),False)
                        g.tour(g.box('门扇 · 剖面',(xh+sign*w*cos(travel)/2,sign*w*sin(travel)/2,.104),
                                     (w,.042,.208),'walnut',.002,root,(0,0,travel)),False)
                        for j0 in (a+.018,b-.018):
                            g.tour(g.box('门套 · 断面',(j0,0,.579),(.039,t+.021,1.16),
                                         'smoke',.001,root),False)
                g.stats['doors'].append(dict(x=mx,y=my,width=round(b-a,3),style=style,angle=angle,
                                             hinge=sign,outer=outside))
            last=b
        wall_part(last,length,-.04,g.height)
    if raw:
        return
    if g.plan.get("landscape",True):
        g.section("04 · 窗外 · 近景绿化")
        # Include real parallax without letting leaves enter the building or the open plan view.
        for i,window_data in enumerate(g.stats['windows']):
            x,y = window_data["x"],window_data["y"]
            w,h = cad['size']
            if y>h-.05:
                positions = [(x-2.1,h+3.32,-1.96,2.45),(x+.26,h+4.85,-2.35,2.61)]
            elif x<.05:
                positions = [(-3.55,y-.3,-1.38,2.42),(-4.86,y+1.45,-2.1,2.48)]
            elif x>w-.05:
                positions = [(w+3.63,y-1.50,-1.5,2.67)]
            else:
                continue
            for n,(u,v,z,q) in enumerate(positions):
                # All plant meshes are children of this group. Keep them below the studio for the plan.
                o = g.prop("shrub_02","庭院灌木",(u,v,z),None,q,37*i-61*n,
                           part="_a_" if n else "_b_")
                from .model import animate
                intro = [(1,(u,v,z)),(g.over-1,(u,v,z)),(g.over,(u,v,-14))] if g.intro else []
                animate(o,"location",intro+[(g.over,(u,v,-14)), (g.walk-1,(u,v,-14)),
                        (g.walk,(u,v,z)),(g.back-1,(u,v,z)),(g.back,(u,v,-14))])

