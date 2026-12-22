"""A thrown ceramic vessel and cut stems in local metres.

Keep the lower shafts within the bore, irrespective of the scale or orientation of the parent.
Each branch is real geometry from the inside of the foot to the tip, not a plant billboard.
"""
from math import cos, sin, tau
from random import Random
from mathutils import Vector

RIM = .242
FOOT = .014
BORE = .026
# The inside floor is level. The rest of the inside follows the rounded outer shoulder.
PROFILE = (
    (0,.004),(.045,.004),(.047,.0036),(.0485,.001),(.0495,0),(.055,0),
    (.058,.001),(.062,.004),(.068,.012),(.072,.022),(.075,.036),
    (.077,.055),(.078,.079),(.0776,.095),(.0763,.109),(.073,.125),
    (.068,.138),(.061,.149),(.051,.160),(.042,.167),(.0367,.173),
    (.034,.180),(.033,.191),(.0328,.204),(.033,.222),(.0336,.235),
    (.0341,.2385),(.034,.240),(.0335,.241),(.0322,.2418),(.0311,RIM),
    (.0294,RIM),(.028,.2418),(.027,.241),(.02645,.2397),(BORE,.237),
    (BORE,.190),(.027,.180),(.029,.172),(.034,.165),(.041,.159),
    (.047,.154),(.056,.144),(.062,.134),(.0665,.121),(.069,.104),
    (.070,.08),(.069,.057),(.067,.039),(.063,.027),(.058,.019),
    (.051,.015),(.045,FOOT),(0,FOOT)
)

class Branch:
    def __init__(self, direction, across):
        self.d, self.t = direction, across
        self.verts, self.faces, self.slots = [], [], []
        self.up = Vector((0,0,1))

    def vertex(self, p):
        # Separate azimuth sectors keep neighbouring stems apart even on small bedside vases.
        # Buds and leaves are only generated in the air above the lip.
        self.verts.append(tuple(p))
        return len(self.verts)-1

    def face(self, indices, material):
        self.faces.append(indices)
        self.slots.append(material)

    def stem(self, points, radii, tone=0, sides=8, foot=False):
        previous = None
        for i, (p,r) in enumerate(zip(points,radii)):
            if foot and i==0:
                normal = self.up
            else:
                normal = (points[min(i+1,len(points)-1)]-points[max(i-1,0)]).normalized()
            u = normal.cross(self.t).normalized()
            v = normal.cross(u).normalized()
            ring = [self.vertex(p+r*(cos(j*tau/sides)*u+sin(j*tau/sides)*v)) for j in range(sides)]
            if previous is None:
                self.face(tuple(reversed(ring)),tone)
            else:
                for j in range(sides):
                    self.face((previous[j-1],previous[j],ring[j],ring[j-1]),tone)
            previous = ring
        self.face(tuple(previous),tone)

    def leaf(self, origin, direction, rng, tone):
        # Rolled, tapered blades, with a raised midrib and a very slight twist.
        width=direction.length*rng.uniform(.087,.163)
        axis=direction.normalized()
        cross=axis.cross(self.d+.31*self.t)
        if cross.length<.01:cross=axis.cross(self.up)
        cross.normalize()
        normal=cross.cross(axis).normalized()
        bend=rng.uniform(-.14,.31)*direction.length
        phi=rng.uniform(-.8,.8)
        twist=rng.uniform(-.5,.5)
        last=None
        for t,w in ((0.,.04),(.24,.71),(.46,1.),(.69,.76),(.87,.37),(1.,.012)):
            p=origin+t*direction+normal*bend*t*t+self.up*(.0025*sin(t*3.141593))
            rot=phi+twist*t
            span=cross*cos(rot)+normal*sin(rot)
            lift=normal*cos(rot)-cross*sin(rot)
            row=[self.vertex(p+span*(j*w*width)-lift*(abs(j)*w*width*.37))
                 for j in (-.95,0.,1.)]
            if last:
                for i in range(2):
                    self.face((last[i],last[i+1],row[i+1],row[i]),tone)
            last=row

    def husk(self, base, direction, r, tone):
        # Spindle-shaped capsules rather than repeated circular beads.
        self.stem([base+direction*t for t in (0.,.22,.52,.78,1.)],
                  [r*.19,r*.78,r,r*.67,r*.11],tone,7)

def arrange(g, parent, scale):
    rng=Random(17329+int(round(scale*1000)))
    up=Vector((0,0,1))
    start=rng.uniform(0,tau)
    # Broad low spray, tall leader, shorter broken branch and two intermediate stems.
    for i,(height,outward) in enumerate(((.428,.110),(.521,.055),(.397,.096),(.472,.081),(.452,.092))):
        a=start+i*tau/5+rng.uniform(-.043,.043)
        d=Vector((cos(a),sin(a),0))
        t=Vector((-sin(a),cos(a),0))
        branch=Branch(d,t)
        h=height+rng.uniform(-.014,.014)
        reach=outward+rng.uniform(-.007,.007)
        r=rng.uniform(.00191,.00247)
        bearing=rng.uniform(.0146,.0174)
        points=[d*.007+up*FOOT,d*.0072+up*.021,d*.010+up*.136,
                d*(bearing-.003)+up*.193,d*(bearing-.0006)+up*.231,
                d*bearing+up*(RIM+.005)]
        sizes=[r,r,.96*r,.94*r,.93*r,.91*r]
        twist=rng.uniform(-.10,.10)
        for k in range(1,11):
            f=k/10
            offset=bearing+(reach-bearing)*(.34*f+.66*f**1.45)+rng.uniform(-.0018,.0018)*f
            side=offset*(.066*sin(6*f+i)+twist*f+rng.uniform(-.021,.021)*f)
            points.append(d*offset+t*side+up*(.247+(h-.247)*f))
            sizes.append(r*(.90-.67*f))
        branch.stem(points,sizes,0,10,True)
        for j,k in enumerate((7,9,11,12,14)):
            o=points[k]
            sign=1 if (j+i)%2 else -1
            dist=d.dot(o)
            spread=min(.021,dist*.22)
            vec=d*rng.uniform(.007,.023)+t*(sign*spread)+up*rng.uniform(.019,.053)
            mid=o+vec*.46+d*rng.uniform(-.003,.003)
            tip=o+vec
            branch.stem([o,mid,tip],[sizes[k]*.61,.00065,.00032],1,7)
            if j<4 or i%2:
                blade=d*rng.uniform(.009,.026)+t*sign*min(.014,dist*.16)+up*rng.uniform(-.008,.027)
                branch.leaf(mid,blade,rng,rng.choice([2,2,3,4,5]))
            if j>0 or i in (0,3):
                for u in range(rng.randint(2,4)):
                    sign2=1 if u%2==0 else -1
                    edge=mid.lerp(tip,.19+.27*u)
                    pedicel=t*(sign2*.0046)+up*rng.uniform(.005,.01)+d*rng.uniform(-.001,.005)
                    branch.stem([edge,edge+pedicel],[.0004,.00023],1,6)
                    branch.husk(edge+pedicel,pedicel.normalized()*rng.uniform(.004,.009),
                                rng.uniform(.0012,.0021),rng.choice([3,5,6]))
            if j in (0,2,4):
                branch.leaf(o,d*.012-t*sign*min(.013,dist*.23)+up*rng.uniform(.012,.027),rng,4 if j==0 else 3)
        branch.husk(points[-1],(points[-1]-points[-2]).normalized()*.012,.00165,5)
        mesh=g.mesh('干花 · 连枝 %02d'%(i+1),branch.verts,branch.faces,'smoke',parent,smooth=True)
        for key in ('#937044','#9A784C','#C2A06A','#837449','#D6BD8E','#AE844F'):
            mesh.data.materials.append(g.mat(key))
        mesh.data.polygons.foreach_set('material_index',branch.slots)
        mesh['枝序']=i+1
        mesh['瓶口高度']=RIM
        mesh['插入深度']=RIM-FOOT
        mesh['内底落点']=tuple(points[0])
        if max((x*x+y*y)**.5 for x,y,z in branch.verts if z<=RIM+.005)>BORE-.004:
            raise ValueError('瓶颈内的枝梗超出预留范围')
        mesh.data.update()

def vase(g,parent,p,sc,mat='stone',foliage=True,angle=0.):
    root=g.group('手拉坯 · 插花',p,angle,parent=parent)
    root.scale=(sc,)*3
    root['插花构造']='平内底 · 收束颈 · 瓶口以上分枝'
    g.lathe('陶瓶',(0,0,0),PROFILE,mat,root,n=96)
    if foliage:arrange(g,root,sc)
    return root
