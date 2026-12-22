"""Fitted cushions, curved bentwood seating, sewn piping, bedding and woven rugs."""
from math import sin, cos, pi, radians, exp, sqrt
from random import Random

def cushion(g, name, p, dims, mat, parent, rot=(0,0,0), radius=.079, fullness=.011,
            seam=True, seed=1., square=False):
    """A loft between eased profiles. Crown and local creasing vary independently of corner radius."""
    w,d,h = dims
    edge = min(.41*h, .20*min(w,d), .05)
    r = min(min(w,d)*.465, max(edge+.002, radius))
    # z and inset are local. Warp near the edge where the boxing meets the top panel.
    sections = [(-h*.5,0.,.034),(-h*.497,.0,.43),(-h*.492,.0,.78),(-h*.485,.0,.94),
                (-h*.47,.0,1.),(-h*.45, .27,1.),(-h*.397,.57,1.),(-h*.32,.79,1.),
                (-h*.24,.93,1.),(-h*.15,.988,1.),(0.,1.,1.)]
    sections += [(-z,k,v) for z,k,v in reversed(sections[:-1])]
    # Sample the straight portions too so the edge can deform without an over-smoothed central panel.
    ring = []
    for side,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for j in range(11):
            a = (side+j/10)*pi/2
            ring.append((sx*(w/2-r),sy*(d/2-r),cos(a),sin(a)))
        ns = max(6,round((w if side%2==0 else d)/.018))
        for j in range(1,ns):
            x0,y0 = sx*(w/2-r),sy*(d/2-r)
            if side%2==0:
                ring.append((x0*(1-2*j/ns),y0,0,sy))
            else:
                ring.append((x0,y0*(1-2*j/ns),sx,0))
    vs,fs,seams = [],[],[]
    n = len(ring)
    for j,(z,k,f) in enumerate(sections):
        pts = []
        for i,(x0,y0,nx,ny) in enumerate(ring):
            a = i*2*pi/n
            crease = (.48*sin(15*a+.9*seed)+.32*sin(31*a+2.6*seed)+.2*sin(41*a+.32*seed))
            crease *= exp(-2.3*(1-k)**2)
            pad = r-edge*(1-k) + crease*(.0006 if square else .0034)
            x,y = (x0+nx*pad)*f,(y0+ny*pad)*f
            crown = fullness*max(0., (1.-(2*x/w)**2)*(1.-(2*y/d)**2))**.55
            zz = z + (2*z/h)*(crown + (0 if square else .0018)*sin(11*a+seed)*f**5)
            pts.append((x,y,zz))
            if j:
                l = j*n+i
                m = j*n+(i+1)%n
                fs.append((l-n,m-n,m,l))
        if seam and j in (7,len(sections)-8):
            seams.append(pts)
        vs.extend(pts)
    fs.extend([tuple(reversed(range(n))), tuple(range(len(vs)-n,len(vs)))])
    obj = g.mesh(name,vs,fs,mat,parent,p,rot,smooth=True)
    for pts in seams:
        g.tube("同色嵌条",pts,min(.0021,h*.019),mat,obj,closed=True,detail=2)
    return obj

def curved_back(g, root, wood, desk):
    """Curved, tapered panel with real front and back skins."""
    n = 56
    vs,fs = [],[]
    # Tangential profile goes up the inside face, rounds over, and returns along the outside.
    h = .188 if desk else .154
    steps = [(-.011,.008),(-.011,.017),(-.011,h-.01),(-.009,h-.004),(-.004,h),(.004,h),
             (.009,h-.004),(.011,h-.01),(.011,.01),(.008,.003),(0,0),(-.008,.003)]
    for i in range(n+1):
        v = 2*i/n-1
        angle = v*1.01
        for dd,z in steps:
            f = z/h
            rr = .284 + dd + .021*f
            a = angle*(.89+.11*f)
            x = rr*sin(a)
            y = -.045+rr*cos(a)
            z += .644+.012*(1-v*v)-.010*v**4
            vs.append((x,y,z))
    count = len(steps)
    for i in range(n):
        for j in range(count):
            a,b = i*count+j, i*count+(j+1)%count
            fs.append((a,b,b+count,a+count))
    fs += [tuple(reversed(range(count))),tuple(range(count*n,count*(n+1)))]
    obj = g.mesh('弧形靠背 · 压弯层板', vs, fs, wood, root, smooth=True, solid=True)
    obj.data.polygons[-1].use_smooth = obj.data.polygons[-2].use_smooth = False
    if desk:
        for a in (-1,1):
            g.rod('书椅 · 扶手连接',(a*.214,-.106,.392),(a*.245,-.116,.64),.014,wood,root,.019)
            g.tube('书椅 · 扶手',[(a*.245,-.151,.641),(a*.248,-.12,.639),
                   (a*.233,.04,.639),(a*.200,.134,.682)],.018,wood,root,curved=True)

def chair(g, parent, p, angle, desk=False, index=0):
    root = g.group('书椅' if desk else f'餐椅 {index+1}',p,angle,parent=parent)
    wood = 'walnut' if not desk else 'smoke'
    for a in (-1,1):
        for b in (-1,1):
            tip = (a*.203,b*.194,.008)
            shaft = (a*.160,b*.149,.388)
            g.cyl('木足 · 防滑垫',(tip[0],tip[1],.004),.013,.008,'ink',root,n=18)
            g.rod('木足 · 锥形榫',tip,shaft,.014,wood,root,.024)
            if b>0:
                g.rod('后腿 · 背板支撑',shaft,(a*.168,.182,.712),.021,wood,root,.016)
                g.rod('背板 · 固定销',(a*.168,.166,.69),(a*.168,.209,.69),.005,'bronze',root,n=14)
        g.box('椅枨',(a*.155,0,.365),(.032,.314,.047),wood,.007,root)
        g.box('椅枨',(0,a*.149,.365),(.302,.031,.047),wood,.007,root)
    g.rounded('弯木 · 座圈',(0,0,.398),(.450,.424,.036),.081,wood,root,edge=.008)
    cushion(g,"软包坐垫",(0,-.022,.438),(.445,.378,.062),
            'moss' if desk else 'upholstery',root,radius=.078,fullness=.007,seam=True,seed=index+4)
    curved_back(g,root,wood,desk)
    return root

def rug(g, parent, p, dims):
    w,d = dims
    root = g.group('短绒 · 包边地毯',p,parent=parent)
    g.rounded("短绒编织底", (0,0,.0055), (w,d,.011),.044,'rug',root,edge=.002)
    # A flat woven border and two fine stitching lines, kept off the floor to avoid z-fighting.
    for i in (.024,.034):
        for s in (-1,1):
            g.box('地毯 · 经线', (0,s*(d/2-i),.0113),(w-.063,.0018,.0009),'throws',.0003,root)
            g.box('地毯 · 纬线', (s*(w/2-i),0,.0113),(.0018,d-.063,.0009),'throws',.0003,root)
    return root

def throw(g, root):
    """A folded woven throw follows the arm and seat, then hangs freely over the front rail."""
    vs,faces,uv = [],[],[]
    # Monotone part of the path is over the seat and the curved turn wraps over its front.
    route = [(0.15,.462),(.06,.462),(-.13,.462),(-.29,.459),(-.374,.452),(-.41,.434),
             (-.448,.389),(-.456,.284),(-.463,.159),(-.469,.099)]
    rows = []
    for j in range(len(route)-1):
        p0,p1,p2,p3 = [route[max(0,min(k,len(route)-1))] for k in (j-1,j,j+1,j+2)]
        for i in range(9):
            t = i/9
            rows.append([.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3)
                         for a,b,c,d in zip(p0,p1,p2,p3)])
    n = 65
    for j,(y,z) in enumerate(rows):
        t=j/(len(rows)-1)
        for i in range(n):
            u=i/(n-1)
            x = .338+u*.526+.04*sin(4.73*t)+.017*sin(7*t+4*u)
            f = .025+.013*sin(32*u+4*t)+.007*sin(52*u+10*t)+.005*cos(17*u+7*t)
            f += .034*exp(-((u-.70-.08*sin(5*t))/.072)**2)
            a = 1./(1+exp(-(t-.616)*32))
            zz = z+f*(1-a)+a*t**3*(.013*sin(10*u+3*t)+.048*(u-.12))
            yy = y-f*a+.022*cos(u*5)*max(1-6*t,0)
            vs.append((x,yy,zz))
            uv.append((u*.67,t*.986))
            k = j*n+i
            if i and j:
                faces.append((k-n-1,k-1,k,k-n))
    cloth = g.mesh('人字纹毯 · 自然垂褶',vs,faces,'throws',root,smooth=True,uv=uv)
    mod = cloth.modifiers.new('毛毯厚度','SOLIDIFY')
    mod.thickness = .004
    for i,(x,y,z) in enumerate(vs[-n:]):
        g.tube('毯穗',[(x,y,z),(x+.001,y-.003,z-.019),(x+.002*sin(i),y-.005,z-.033-.006*cos(i))],
               .0016,'flax',root,detail=1)

def sofa(g,root):
    for s in (-1,1):
        for t in (-1,1):
            g.rod('沙发 · 内收支腿',(s*.914,t*.333,0),(s*.899,t*.304,.124),.023,'brown',root,.036)
    g.rounded('沙发 · 实木底架',(0,0,.117),(2.077,.804,.052),.07,'smoke',root,edge=.005)
    cushion(g,"沙发 · 座框",(0,.007,.197),(2.17,.866,.145),'linen',root,radius=.071,
            fullness=.005,seam=False,square=True)
    cushion(g,"沙发 · 后靠架",(0,.370,.451),(2.174,.154,.589),'wool',root,
            (-.035,0,0),radius=.054,fullness=.005,seam=False)
    for s in (-1,1):
        cushion(g,"沙发 · 扶手",(s*.998,-.063,.411),(.184,.747,.466),
                "wool",root,radius=.072,fullness=.004,seed=13+s)
        cushion(g,"沙发 · 独立座包",(s*.454,-.058,.353),(.902,.735,.17),
                "wool",root,radius=.054,fullness=.017,seed=2+s)
        cushion(g,"沙发 · 羽绒背包",(s*.45,.229,.611),(.897,.486,.185),
                "wool",root,(pi/2-.186,.012*s,.006*s),radius=.084,
                fullness=.031,seed=7+s)
    g.prop("throw_pillows_01","抱枕 · 橄榄",(-.644,-.048,.428),root, .98, 17, 'pillow01','moss',(-.075,.09))
    g.prop("throw_pillows_01","抱枕 · 驼色",(.649,-.043,.467),root, .86, -22, 'pillow02','flax',(-.19,-.09))
    g.prop("throw_pillows_01","抱枕 · 亚麻",(-.329,-.14,.443),root,(.70,.72,.70), 13,'pillow02','whiteCotton',(-.15,.1))
    throw(g,root)
