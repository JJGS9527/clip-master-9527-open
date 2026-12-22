"""Bathroom tiles follow wall openings. All dimensions are metres."""
from math import pi,sin,cos
from . import lighting, details, joinery, upholstery

def tiled_wall(g,root,mid,dx,dy,a,b,e,lo,hi,outside):
    """Intersect each existing wall fragment with the selected wet area, keeping all holes."""
    if abs(dx*dy)>.0001:
        return
    for x0,y0,x1,y1 in g.plan.get("wetAreas",[]):
        x,y=mid
        for side in ((1,) if outside else (1,-1)):
            tx,ty=x-dy*side*(e+.012),y+dx*side*(e+.012)
            if abs(dx)>.99:
                if not y0<=ty<=y1:
                    continue
                start,end=sorted(((x0-tx)/dx,(x1-tx)/dx))
            else:
                if not x0<=tx<=x1:
                    continue
                start,end=sorted(((y0-ty)/dy,(y1-ty)/dy))
            l,r=max(a,start),min(b,end)
            if r-l<.009:
                continue
            bot=max(.0,lo)
            cap=min(g.soffit,hi)
            if cap-bot<=.004:
                continue
            g.box("湿区 · 铺贴基层",((l+r)/2,side*(e+.006),(bot+cap)/2),
                  (r-l,.012,cap-bot),"grout",.0,root)
            for i in range(int((l-start)/.60),int((r-start)/.60)+1):
                u=max(l,start+i*.6)
                v=min(r,start+(i+1)*.60)
                if v-u<.006:
                    continue
                for j in range(int(bot/1.2),int(cap/1.20)+1):
                    low,high=max(bot,j*1.20),min(cap,(j+1)*1.20)
                    if high-low<.006:
                        continue
                    g.box("湿区 · 600 × 1200 墙砖",((u+v)/2,side*(e+.013),(low+high)/2),
                          (v-u-.0017,.004,high-low-.0017),'stone',.0007,root)

def vanity(g,root):
    g.box("浴室柜 · 箱体",(0,0,.533),(1.132,.479,.421),"walnut",.004,root)
    for z in (.425,.634):
        g.box("浴室柜 · 抽屉",(0,-.244,z),(1.122,.024,.201),"oak",.003,root)
        g.box("浴室柜 · 把手",(0,-.262,z+.052),(.296,.024,.01),"bronze",.002,root)
    g.rounded("浴室柜 · 台板",(0,0,.752),(1.151,.519,.035),.03,"counter",root,edge=.003)
    basin=g.lathe("陶瓷 · 面盆",(0,-.045,.768),[(0,.002),(.104,.0),(.129,.006),(.171,.023),
        (.198,.053),(.223,.096),(.224,.111),(.218,.113),(.211,.107),(.193,.067),
        (.162,.043),(.113,.019),(.053,.016),(0,.016)],"porcelain",root,n=80)
    basin.scale.y=.735
    g.cyl("去水盖",(0,-.045,.788),.029,.008,'chrome',root)
    joinery.tap(g,root,(0,.174,.769),.86)
    g.box("镜柜 · 背板",(0,.207,1.552),(1.048,.095,.88),"walnut",.006,root)
    g.box("镜柜 · 面镜",(0,.156,1.552),(1.032,.012,.864),'mirror',.004,root)
    for s in (-1,1):
        g.box("镜柜 · 照明带",(s*.478,.148,1.552),(.016,.003,.798),"led",.001,root)
        lighting.light(g,"镜前灯",(s*.477,.137,1.553),(s*.338,-.51,1.45),2.2,(.023,.771),root,spread=136)
    joinery.strip(g,root,'浴室柜 · 氛围灯',0,-.12,.314,1.03,2.2)
    for i in range(2):
        upholstery.cushion(g,'毛巾',(-.414,-.003,.801+i*.056),(.193,.299,.057),
                           'towel',root,radius=.023,fullness=.003,seam=False)
    details.vase(g,root,(.392,.083,.77),.569,"cup")
    g.cyl('洗手液',(.335,-.101,.843),.039,.15,'porcelain',root,r=.008)
    g.cyl('泵头',(.335,-.101,.943),.017,.061,'bronze',root)
    g.box('泵嘴',(.335,-.125,.978),(.012,.07,.014),'bronze',.004,root)

def shower(g,root,corner=False):
    # Corner enclosure has its left local edge on the tiled wall. The front rail
    # runs beyond the return of the existing window without trapping the handle.
    extension=.147 if corner else 0.
    z=min(g.soffit-.054,2.154)
    g.box("淋浴 · 石基",(0,0,.017),(1.112,1.114+2*extension,.026),'stone',.004,root)
    g.box("线性地漏",(0,.289,.031),(.581,.065,.003),'graphite',.001,root)
    for j in range(6):
        g.box("地漏 · 格栅",(0,.269+j*.008,.034),(.568,.003,.004),'metal',.0006,root)
    for x in (-.548,.548):
        if not corner or x>0:
            g.box('淋浴 · 侧玻璃',(x,0,z*.5),(.011,1.09+extension*2,z-.043),'glass',.0008,root)
        for d in (-.536-extension,.533+extension):
            g.box("淋浴 · 竖框",(x,d,z*.5),(.024,.021,z),'graphite',.002,root)
        if not corner or x>0:
            g.box("淋浴 · 侧夹",(x,0,z),(.029,1.102+extension*2,.031),'graphite',.002,root)
    shell=root
    root=g.group("推拉门组",(0,-extension,0),parent=shell)
    for s in (-1,1):
        g.box('淋浴 · 移门',(s*.252,-.521+s*.014,z*.5),(.568,.010,z-.045),'glass',.0008,root)
        for h in (.832,1.126):
            g.rod('拉手 · 底托',(.466,-.53,h),(.466,-.60,h),.008,'graphite',root)
    g.rod("淋浴 · 拉手",(.466,-.60,.801),(.466,-.60,1.161),.011,"graphite",root)
    for h in (.041,z):
        g.box("淋浴 · 导轨",(0,-.523,h),(1.119,.065,.032),'graphite',.0025,root)
    root=g.group('设备面',(0,extension,0),parent=shell)
    g.box("淋浴 · 设备立板",(0,.536,1.126),(.636,.043,2.20),"stone",.005,root)
    g.rod("淋浴 · 混水阀",(-.173,.444,1.04),(.173,.444,1.04),.028,'chrome',root)
    for x in (-.131,.131):
        g.rod("墙座",(x,.522,1.04),(x,.436,1.04),.022,'metal',root)
    g.rod("淋浴 · 立柱",(0,.445,1.05),(0,.445,2.117),.012,"chrome",root)
    g.rod('顶喷 · 横杆',(0,.445,2.111),(0,.069,2.111),.013,'chrome',root)
    g.cyl('顶喷 · 圆盘',(0,.069,2.075),.118,.021,'chrome',root)
    g.cyl('顶喷 · 出水口',(0,.069,2.063),.105,.006,'graphite',root)
    g.tube("手持喷头 · 软管",[(.115,.432,1.02),(.127,.383,.764),(.234,.368,.629),
             (.314,.376,.806),(.219,.392,1.46)],.007,'metal',root,curved=True)
    g.rod("手持喷头 · 手柄",(.219,.392,1.46),(.219,.351,1.609),.014,'chrome',root)
    g.cyl("手持喷头",(.219,.354,1.63),.052,.022,'chrome',root,(1.17,0,0))

def toilet(g,root):
    # Elliptical profile pulled forward near the rim.
    vs,faces=[],[]
    n=72
    for j,(a,b,y,z) in enumerate([(.148,.225,.047,.003),(.158,.226,.053,.012),(.155,.218,.061,.138),
                    (.157,.229,.056,.209),(.178,.281,-.014,.289),(.185,.293,-.025,.341),
                    (.186,.298,-.025,.387),(.179,.291,-.025,.399),(.133,.221,-.064,.395),
                    (.118,.206,-.046,.326),(.063,.103,-.052,.222)]):
        for i in range(n):
            t=i*2*pi/n
            vs.append((a*cos(t),y+b*sin(t),z))
            if j:
                k=j*n+i
                m=j*n+(i+1)%n
                faces.append((k-n,m-n,m,k))
    g.mesh("坐便器 · 釉面陶瓷",vs,faces,"porcelain",root,smooth=True)
    g.rounded("水箱",(0,.241,.526),(.38,.188,.466),.053,"porcelain",root,edge=.023)
    g.rounded("水箱盖",(0,.241,.768),(.385,.196,.027),.054,"porcelain",root,edge=.007)
    g.cyl('双档冲水',(0,.242,.785),.031,.009,"silver",root)
    for z,m in ((.407,'cream'),(.434,'porcelain')):
        g.rounded("盖板",(0,-.091,z),(.377,.454,.025),.181,m,root,edge=.008)
