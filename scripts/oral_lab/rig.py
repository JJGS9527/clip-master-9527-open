"""Parametric dental rig, x right, y down, z facing camera. Dimensions in nominal mm."""
from dataclasses import dataclass, asdict
from functools import lru_cache
from pathlib import Path
import numpy as np

def sat(v):
    return np.clip(v,0.,1.)

def blend(x):
    x = sat(x)
    return x*x*(3-2*x)

def power(x,n):
    return np.sign(x)*abs(x)**n

@dataclass
class Pose:
    gap: float=12.
    expose: float=.75
    raise_tip: float=.25
    front: float=.65
    round: float=.1
    yaw: float=0.
    pitch: float=0.
    smile: float=.45
    jaw: float=.6

# Distinct articulators can move without changing lip aperture.
STATES = [
  (0,0,0,.08,.25,.15,.05,.14),
  (6,5,.83,.10,.35,.12,.59,.06),
  (12,12,.82,.10,.65,.08,.54,.38),
  (18,12,.82,.95,.96,.08,.54,.38),
  (23,12,.11,.56,.42,.08,.54,.48),
  (30,17,.67,.1,.60,.18,.22,.9),
  (36,10,.32,.58,.60,.96,.05,.69),
  (42,2,.66,.74,.90,.05,.74,.04),
  (46,0,.25,.25,.5,0,.40,.12),
  (51,8,.92,.20,.56,.01,.81,.05),
  (56,12,.68,.84,.93,.02,.44,.55),
  (63,0,.15,.24,.35,.17,.2,.12),
]
def pose_at(index,count,seed):
    t = 63*index/max(1,count-1)
    hi = min(len(STATES)-1,np.searchsorted([r[0] for r in STATES],t,side='right'))
    a,b = [np.array(r,float) for r in STATES[hi-1:hi+1]]
    _,gap,show,lift,forward,rounding,smile,jaw = a+(b-a)*blend((t-a[0])/(b[0]-a[0]))
    r = np.random.default_rng(seed+771)
    gap *= r.uniform(.82,1.08)
    offset = r.uniform(-.13,.13)
    yaw = r.uniform(-11,11)+6*np.sin(.102*t+seed)
    pitch = r.uniform(-5,5)+2*np.sin(.14*t)
    if seed==0:yaw=0.;pitch=0.;offset=0.
    return Pose(gap,sat(show+offset),lift,forward,rounding,yaw,pitch,smile,jaw)

@lru_cache(None)
def grid(n,m):
    return np.meshgrid(np.linspace(-1,1,m,dtype='f'),np.linspace(0,1,n,dtype='f'))

@lru_cache(None)
def faces(n,m):
    a = np.arange(n*m,dtype=np.int32).reshape(n,m)[:-1,:-1].ravel()
    return np.stack([a,a+1,a+m,a+1,a+m+1,a+m],1).reshape(-1,3)

def unit(a):
    return a/np.maximum(1e-7,np.sqrt((a*a).sum(-1,keepdims=True)))

def trajectory(count,seed,mode='standard',aperture=12.):
    if mode=='standard':
        return [pose_at(i,count,seed) for i in range(count)]
    if mode=='paired':
        # Two motions on the exact same lip geometry. Only tongue and jaw move.
        return [Pose(gap=aperture,expose=.68,raise_tip=.51-.48*np.cos(2*np.pi*i/count),
                     front=.74-.21*np.cos(2*np.pi*i/count),jaw=.32+.22*np.sin(2*np.pi*i/count))
                for i in range(count)]
    if mode!='mixed':raise ValueError(mode)
    r=np.random.default_rng(seed+32899)
    anchors=[]
    t=0
    while t<count or len(anchors)<2:
        anchors.append([t,0. if t==0 or r.random()<.17 else r.uniform(2.,19.),r.uniform(),r.uniform(),
                        r.uniform(.22,1),r.uniform(),r.uniform(-20,20),r.uniform(-8,8),r.uniform(),r.uniform(.04,.93)])
        t+=int(r.integers(5,15))
    if anchors[-1][0]<count-1:anchors.append([count-1]+anchors[0][1:])
    m=np.array(anchors)
    times=np.arange(count)
    def smooth_channel(x,k):
        j=np.clip(np.searchsorted(m[:,0],x),1,len(m)-1)
        a,b=m[j-1],m[j]
        u=blend((x-a[:,0])/(b[:,0]-a[:,0]))
        return (1-u)*a[:,k]+u*b[:,k]
    seq=np.stack([smooth_channel(times+r.choice([-1,0,1]) if k in (3,4) else times,k)
                  for k in range(1,10)],axis=1)
    # Slow head movement is independent of the articulators.
    seq[:,5]=r.uniform(-12,12)+7*np.sin(.048*times+seed)
    seq[:,6]=r.uniform(-5,5)+3*np.sin(.075*times)
    return [Pose(*values) for values in seq]


def rotate(yaw,pitch):
    a,b = np.radians([yaw,pitch])
    c,s = np.cos(a),np.sin(a)
    co,si = np.cos(b),np.sin(b)
    return np.array([[c,0,s],[0,1,0],[-s,0,c]],'f')@np.array([[1,0,0],[0,co,-si],[0,si,co]],'f')

class Rig:
    def __init__(self,seed):
        self.seed = seed
        r=np.random.default_rng(seed)
        self.width = r.uniform(19.8,22.8)
        self.fullness = r.uniform(.79,1.18)
        self.overbite = r.uniform(.05,.6)
        self.tone = r.uniform(.72,1.14)
        self.key = r.uniform(-.55,.55)
        self.tooth = r.uniform(.80,1.08)
        self.seams = r.uniform(.02,.19)
        self.bottom = r.uniform(.66,1.10)
        self.teeth = r.normal(0,1,(2,6,2,4)).clip(-1.8,1.8)
        self.matrix = np.eye(3)
        self.indices = None
        self.names = []

    def add(self,name,xyz,mat,uid,uv=None):
        p=np.stack(np.broadcast_arrays(*xyz),axis=2).astype('f')
        n,m=p.shape[:2]
        normal=unit(np.cross(np.gradient(p,axis=1),np.gradient(p,axis=0)))
        if uv is None:uv=grid(n,m)
        attr=np.stack(np.broadcast_arrays(*uv,np.full((n,m),mat),np.full((n,m),uid)),axis=2)
        if self.indices is None:
            self.names.append((name,self.offset,n*m,self.face_offset,2*(n-1)*(m-1)))
            self.topology.append(faces(n,m)+self.offset)
            self.face_offset+=2*(n-1)*(m-1)
            self.offset+=n*m
        self.chunks.append(np.concatenate([p,normal,attr],axis=-1).reshape(-1,10).astype('f'))

    def build(self,p):
        self.offset=0
        self.face_offset=0
        self.chunks,self.topology=[],[]
        self.matrix=rotate(p.yaw,p.pitch)
        x,t=grid(5,9)
        self.add('cavity',(x*60,(t-.5)*80,-36+8*x*x),6,1)
        radius = self.width*(1-.25*p.round+.055*p.smile)
        half = p.gap*.5
        center = 1.8+.19*p.gap-3.7*p.expose
        contact = .4+1.05*(1-p.expose)
        # A single continuous rolling vermilion border on each side of the gap.
        for sign in (-1,1):
            u,t = grid(26,137)
            x = u*48
            q = x/radius
            h = np.maximum(0,1-q*q)
            taper = h**.66
            arch = 1.1*np.exp(-((abs(q)-.24)/.19)**2)-.25*np.exp(-(q/.09)**2)
            mid = center*taper + (contact-2.6*p.smile)*np.minimum(q*q,1)+.24*np.exp(-(q/.13)**2)
            line = mid+sign*half*taper*(1- .066*np.cos(q*6.28)*(sign==-1))
            thick = (.91+(.29 if sign>0 else 0))*self.fullness*(5.8+1.4*p.round)
            thick = np.maximum(.01,(thick+arch*(sign<0))*np.maximum(0,1-(q/1.065)**2)**.58)
            # u,v cover the wet rim, outer lip, and adjoining skin with shared topology.
            v = np.minimum(1,t/.52)
            skin = np.maximum(0,(t-.52)/.48)
            y = line+sign*(v*thick+skin**1.6*33)
            base = -.009*x*x-.003*y*y
            z = base + (1.65+2.8*np.maximum(0,np.sin(np.pi*(v**.82)))**.78+4*p.round)*h**.44
            z -= (1-blend(v/.14))*1.9*taper
            z -= 1.3*blend((abs(q)-.78)/.24)*np.exp(-((abs(q)-1)/.18)**2)*(1-skin)
            z += .55*np.exp(-((abs(x)-3)/1.7)**2)*(sign<0)*blend(v)*np.maximum(0,1-skin*2)
            z -= (1.65+4*p.round)*h**.44*blend(skin/.36)
            self.add('upper_lip' if sign<0 else 'lower_lip',(x,y,z),1,2 if sign<0 else 3,(q,sign*t/.52))
        # A hinge near the condyles moves all mandibular objects together.
        jaw_angle = .003+.128*p.jaw*self.bottom
        def hinge(y,z):
            ca,sa=np.cos(jaw_angle),np.sin(jaw_angle)
            return (y+29)*ca+(z+58)*sa-29, -(y+29)*sa+(z+58)*ca-58
        for side in range(2):
            sign=1 if side else -1
            edge=1.3+(self.overbite if side else 0)
            sizes = [5.35,5.85,6.4,6.5,6.1,6] if side else [8.25,6.4,7,6.7,6.2,6]
            base_z=-3.5-side*1.25
            x,v=grid(8,43)
            xx=x*25
            yy=edge+sign*(5.5+v*13-.55*np.cos(6.28*xx/6.85))
            zz=base_z-2.1-.018*xx*xx
            if side:yy,zz=hinge(yy,zz)
            self.add(('lower' if side else 'upper')+'_gum',(xx,yy,zz),7,5+side)
            for j,w in enumerate(sizes):
                for k,lr in enumerate([-1,1]):
                    pos=(sum(sizes[:j])+.5*w)*lr
                    ang=pos/(25.5-side)
                    dx,dz,dy,tilt = self.teeth[side,j,k]
                    cx=np.sin(ang)*(25.5-side)
                    cz=base_z+(np.cos(ang)-1)*(25.5-side)+.22*dz
                    u,t=grid(15,17)
                    a,b=u*np.pi,(t-.5)*np.pi
                    r=power(np.cos(b).clip(0),.34)
                    horiz=power(np.sin(a),.61)*r
                    fac=power(np.cos(a),.78)*r
                    height=(9.8 if not side else 8.1)*(.96+.024*dy)
                    tx=horiz*(w-self.seams)*.50*(1-.04*t)+.16*tilt*(t-.5)
                    tz=fac*2.15-2.15+.16*dx
                    notch=(1.5 if j==2 else .37)*abs(horiz)**2
                    ty=edge+.18*dy+sign*(height*(1+power(np.sin(b),.38))*.5+notch*(1-t))
                    xx=cx+tx*np.cos(ang)+tz*np.sin(ang)
                    zz=cz+tz*np.cos(ang)-tx*np.sin(ang)
                    if side:ty,zz=hinge(ty,zz)
                    uid=10+side*12+j*2+k
                    self.add(('lower' if side else 'upper')+f'_tooth_{j+1}_{k}',(xx,ty,zz),2+side,uid,(horiz,t))
        # Dorsum and apex are parts of one deforming surface. The material
        # transition is in local coordinates, independent of visibility.
        u,v=grid(42,63)
        x=u*17*(1-.36*v**3)
        arch=np.sqrt(np.maximum(0,1-u*u))
        z=-34+(21.4+5.0*p.front)*v-(2.7+3.1*v)*u*u
        base=5.25+4.6*p.jaw
        apex=base-(base-.35)*p.raise_tip
        y=base+3.8*(1-arch)-2.7*np.sin(v*np.pi)+.48*np.exp(-(x/2.5)**2)
        y+=(apex-base)*blend((v-.43)/.54)*(1-.27*u*u)+.5*blend((v-.93)/.07)
        self.tip=np.array([0,y[-2,31],z[-2,31]],'f')@self.matrix.T
        self.add('tongue_surface',(x,y,z),4,7,(u,v))
        u,v=grid(16,63)
        roll=v*np.pi
        self.add('tongue_apex',(x[-1:]+u*1.6*v,y[-1:]+4.2*(1-np.cos(roll)),z[-1:]+1.4*np.sin(roll)-2*v),
                 4,8,(u,1+v*.4))
        an=np.concatenate(self.chunks)
        an[:,:3]=an[:,:3]@self.matrix.T
        an[:,3:6]=an[:,3:6]@self.matrix.T
        if self.indices is None:self.indices=np.vstack(self.topology).astype('i4')
        return an

    def obj(self,path,p):
        a=self.build(p)
        with path.open('w',encoding='utf8') as f:
            f.write('# mouth rig mm, +Y up +Z towards viewer\n')
            f.write('mtllib '+path.with_suffix('.mtl').name+'\n')
            np.savetxt(f,a[:,:3]*[1,-1,1],fmt='v %.4f %.4f %.4f')
            for name,k,n,off,size in self.names:
                f.write(f'o {name}\nusemtl mat{int(a[k,8])}\n')
                np.savetxt(f,self.indices[off:off+size,::-1]+1,fmt='f %d %d %d')
        with path.with_suffix('.mtl').open('w') as f:
            for i,color in enumerate(['.75 .54 .42','.63 .27 .26','.93 .85 .71','.90 .82 .68','.70 .31 .31','.72 .36 .36','.12 .03 .04','.69 .29 .33']):
                f.write(f'newmtl mat{i}\nKd {color}\n')
