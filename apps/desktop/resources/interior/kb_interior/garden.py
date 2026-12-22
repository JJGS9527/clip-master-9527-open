"""Optional nearby planting for window parallax. Original mesh geometry, deterministic per tree."""
import math
from random import Random
from mathutils import Vector
from . import lighting

def build(g):
    data=g.plan.get('continuous',{}).get('trees',[])
    if not data:return
    g.section('窗外 · 模拟近景树木')
    for index,(x,y,h) in enumerate(data):
        plant(g,index,x,y,h)

def plant(g,index,x,y,h):
    rng=Random(371+index*713)
    rand=rng.uniform
    tau=2.*math.pi
    root=g.group('取景树 · %02d'%(index+1),(x,y,-.32))
    # Species-independent branching habit. Build a handful of shared-material meshes.
    stems=([],[])
    leaves=[([],[]) for _ in range(4)]
    up=Vector((0.,0.,1.))
    def direction(a,z):
        return Vector((math.cos(a),math.sin(a),z)).normalized()
    def stem(p,q,r,s,n):
        u=(q-p).normalized()
        v=u.orthogonal().normalized()
        w=u.cross(v)
        verts,faces=stems
        k=len(verts)
        for i in range(n):
            a=i*tau/n
            f=math.cos(a)*v+math.sin(a)*w
            verts.extend([tuple(p+r*f),tuple(q+s*f)])
            j0=k+2*i;j1=k+2*((i+1)%n)
            faces.append((j0,j1,j1+1,j0+1))
    def leaf(p,a,size):
        verts,faces=rng.choices(leaves,weights=(.24,.37,.26,.13))[0]
        u=direction(a,rand(-.5,1.05))
        v=Vector((-math.sin(a),math.cos(a),rand(-.64,.64))).normalized()
        w=u.cross(v).normalized()
        depth=rand(.16,.26)
        sag=rand(.088,.29)
        k=len(verts)
        for i in range(5):
            t=.25*i
            t1=math.sin(math.pi*t)
            half=depth*(.016+.984*t1**.80)
            mid=p+size*(t*u+(t1*.105-t*t*sag)*w)
            for j in (-1,0,1):
                verts.append(tuple(mid+size*half*(j*v+.19*abs(j)*w)))
            if i:
                for j in (0,1):
                    start=k+(i-1)*3+j
                    faces.append((start,start+3,start+4,start+1))
    def spray(p,angle,scale):
        direction0=direction(angle,rand(.15,1.2))
        for i in range(5):
            a=angle+i*2.39996+rand(-.2,.2)
            q=p+direction0*scale*.22+direction(a,rand(-.1,.8))*scale*.078
            stem(p,q,scale*(.011-.0016*i),scale*(.0095-.0016*i),5)
            for k in range(2):
                side=a+math.pi*k
                leaf(p.lerp(q,rand(.35,1.)),side,rand(.19,.41)*scale)
            p=q
    def branch(p,angle,l,depth):
        q=p.copy()
        slant=rand(.19,.85)+(.32 if depth>1 else 0.)
        for j in range(3):
            direction0=direction(angle+rand(-.39,.39),slant+.13*j)
            nxt=q+direction0*(l/3)
            r=l*(.024 if depth==2 else .014)
            stem(q-direction0*r*.4,nxt+direction0*r*.45,r*(1.-j*.18),r*(.87-j*.18),6 if depth else 5)
            q=nxt
            if j>=1 and depth:
                branch(q,angle+(-1 if j==1 else 1)*rand(.47,1.42),l*rand(.48,.68),depth-1)
            if depth==0:spray(q,angle+rand(-2.,2.),h*rand(.046,.096))
        if depth==1:
            for j in range(3):spray(q,angle+j*2.1,h*rand(.068,.112))
    p=Vector((0.,0.,0.))
    tilt=rand(0,tau)
    for level in range(11):
        axis=direction(tilt+rand(-.96,.96),rand(3.6,10.))
        end=p+axis*(h*.074)
        radius=h*(.0154-.00121*level)
        stem(p-axis*.008,end+axis*.008,radius,.91*radius,10)
        if level>=2:
            a=level*2.4+tilt
            branch(p,a,h*rand(.136,.214)*(1.-max(level-7,0)*.107),2)
            if level%2==0:branch(p,a+2.56,h*rand(.117,.189),2)
        p=end
    g.mesh('窗外 · 乔木枝干',*stems,'brown',parent=root,smooth=True)
    for i,pair in enumerate(leaves):
        tree=g.mesh('窗外 · 叶簇',*pair,('leaf','herb','leaf','sage')[i],parent=root,smooth=True)
        tree['仅供取景']=True
    # Low, shielded garden wash. Its illuminance is not an indoor circuit.
    light=lighting.light(g,'窗外 · 树下洗光',(.24,-.26,.07),(0.,0.,h*.64),
                 8.1*h,.085,root,'SPOT',lighting.temperature(3580),None,visible='always',beam=49)
    light.data.spot_blend=.85
    g.box('庭院 · 地面',(0,0,-.096),(2.37,2.37,.17),'stone',.004,root)
