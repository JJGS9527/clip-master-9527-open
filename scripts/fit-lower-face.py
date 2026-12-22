"""Calibrate one speaker from the editor mesh and a matching monocular video."""
import cv2,numpy as np,json,sys,struct,hashlib,argparse
import onnxruntime as ort
from pathlib import Path
from scipy.spatial import Delaunay
from scipy.ndimage import gaussian_filter1d
parser=argparse.ArgumentParser()
for name in ('video','mesh','tracker','out','work'):parser.add_argument(name,type=Path)
args=parser.parse_args()
work=args.work
dst=args.out
dst.mkdir(parents=True,exist_ok=True)
work.mkdir(parents=True,exist_ok=True)
cv2.setNumThreads(2)
cap=cv2.VideoCapture(str(args.video))
sz=np.array([cap.get(3),cap.get(4)])
b=args.mesh.read_bytes()
n=struct.unpack_from('<I',b,8)[0]
h=json.loads(b[12:12+n])
pts=np.frombuffer(b,'<i2',h['count']*956,12+((n+3)//4)*4).reshape(-1,478,2)*sz/h['scale']
assert len(pts)<=360 and min(sz)>0
opt=ort.SessionOptions()
opt.intra_op_num_threads=3
net=ort.InferenceSession(str(args.tracker),sess_options=opt,providers=['CPUExecutionProvider'])
def track(p,fr):
    side=np.max(np.ptp(p,axis=0))*1.48
    center=(p.max(0)+p.min(0))*.5
    chip=cv2.warpAffine(fr,np.c_[np.eye(2)*(side/256),center-side*.5],(256,256),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP)
    raw=net.run(None,{net.get_inputs()[0].name:chip[None,:,:,::-1].astype('float32')/255})[0]
    z=raw.reshape(478,3)[:,2]*side/256
    return np.c_[p,z]
upper=[78,191,80,81,82,13,312,311,310,415,308]
lower=[78,95,88,178,87,14,317,402,318,324,308]
def local(p):
    d=p[308]-p[78]
    base=np.stack([d,[-d[1],d[0]]],axis=1)
    origin=(p[78]+p[308])/2
    return (p-origin)@base/(d@d),origin,base
def oral(p,f):
    a,o,m=local(p)
    x=(np.arange(192)+.5)/192-.5
    top,bot=[np.interp(x,np.maximum.accumulate(a[ix,0]),a[ix,1]) for ix in (upper,lower)]
    y=top+(bot-top)*((np.arange(80)+.5)[:,None]/80*.92+.04)
    xy=np.stack([np.broadcast_to(x,y.shape),y],2)@m.T+o
    return cv2.remap(f,xy.astype('float32'),None,cv2.INTER_CUBIC)
sig=hashlib.sha256(b).hexdigest()
cache=work/(sig+'-'+str(args.video.stat().st_mtime_ns)+'.npz')
if cache.exists():
    with np.load(cache) as data:clouds,teeth,colors=data['points'],data['oral'],data['colors']
else:
    xyz=[]; atlas=[]; rgb=[]
    last=-1
    for i,sec in enumerate(h['times']):
        index=round(sec*cap.get(5))
        if last+1!=index:cap.set(1,index)
        ok,fr=cap.read()
        assert ok
        last=index
        p=pts[i]
        xyz.append(track(p,fr))
        atlas.append(oral(p,fr))
        ids=np.clip(np.rint(p).astype(int),0,sz.astype(int)-1)
        rgb.append(fr[ids[:,1],ids[:,0],::-1])
    clouds=np.stack(xyz)
    teeth=np.stack(atlas)
    colors=np.stack(rgb)
    np.savez(cache,points=clouds,oral=teeth,colors=colors)
cap.release()
gap=np.linalg.norm(pts[:,14]-pts[:,13],axis=1)/np.linalg.norm(pts[:,308]-pts[:,78],axis=1)
def candidates(bottom):
    src=teeth[:,::-1] if bottom else teeth
    light=src[:,:,:,1].astype(float)
    l=light[:,6:21,48:144].mean((1,2))
    dark=light[:,31:51,48:144].mean((1,2))
    texture=np.abs(np.diff(light[:,6:20,38:154],axis=2)).mean((1,2))
    score=.44*l+.76*(l-dark)+1.9*texture-80*abs(gap-.29)
    valid=np.flatnonzero((gap>.18)&(gap<.48))
    ids=[]
    for i in valid[np.argsort(-score[valid])]:
        if all(abs(k-i)>2 for k in ids):ids.append(int(i))
        if len(ids)>=12:break
    return ids
for side in [0,1]:
    ids=candidates(side)
    print(side,ids)
    if len(ids)<3:raise ValueError('清晰露齿帧不足，请选择有多次清晰开口发音的片段。')
    views=np.resize(ids,12)
    v=np.vstack([np.hstack(teeth[views[i:i+3]]) for i in range(0,12,3)])
    cv2.imencode('.png',cv2.resize(v,None,fx=1.6,fy=1.6))[1].tofile(str(work/f'dental{side}.png'))
print('xyz',clouds.shape,clouds[0,[4,33,234,152,13,14,308]].round(2))

# Rigid generalized Procrustes on the upper face. The tracker z is relative
# depth, not calibrated millimetres. The neutral fit uses inner-mouth units.
anchors=[10,151,8,6,168,197,195,5,4,33,133,263,362,127,356,234,454,93,323,50,280]
width=np.linalg.norm(pts[:,308]-pts[:,78],axis=1)
unit=np.median(width)
initial=(clouds-clouds[:,[168]])/unit
neutral=np.median(initial,0)
def pose(src,ref):
    a=src[anchors];b=ref[anchors]
    aa=a-a.mean(0);bb=b-b.mean(0)
    u,s,v=np.linalg.svd(aa.T@bb)
    rot=u@np.diag([1,1,np.linalg.det(u@v)])@v
    scale=s.sum()/np.sum(aa**2)
    return (src-a.mean(0))@rot*scale+b.mean(0),rot.T,1/scale
for _ in range(5):
    aligned,rotation,scales=map(np.stack,zip(*[pose(x,neutral) for x in initial]))
    neutral=np.median(aligned,0)
neutral-=np.mean(neutral[[78,308]],0)
aligned-=np.mean(np.median(aligned,0)[[78,308]],0)
unit2=np.linalg.norm(neutral[308,:2]-neutral[78,:2])
aligned/=unit2; neutral/=unit2
# Separate aperture and smile from rigid yaw. Robust reweighting limits
# outliers due to bad tracking. Include a non-linear opening term.
op=aligned[:,14,1]-aligned[:,13,1]
wide=aligned[:,308,0]-aligned[:,78,0]-1
features=np.c_[np.ones(len(op)),op,wide,op**2]
y=aligned.reshape(len(op),-1)
weights=np.ones(len(op))
for _ in range(4):
    basis=np.linalg.solve(features.T@(features*weights[:,None])+np.diag([0,.08,.17,.22]),features.T@(y*weights[:,None]))
    err=np.sqrt(np.mean((features@basis-y)**2,1))
    weights=np.minimum(1,np.median(err)*1.15/(err+1e-6))
basis=basis.reshape(4,-1,3)
# Triangulate on a partially open pose, omit triangles inside the aperture.
sample=basis[0]+basis[1]*.20+basis[3]*.04
indices=np.flatnonzero((sample[:468,1]>-.75)&(np.abs(sample[:468,0])<1.65))
pol=sample[upper+lower[-2:0:-1],:2].astype('float32')
tri=[]
for f in Delaunay(sample[indices,:2]).simplices:
    pts3=sample[indices[f]]
    if cv2.pointPolygonTest(pol,tuple(pts3[:,:2].mean(0)),False)>=0:continue
    if np.max(np.linalg.norm(pts3[:,:2]-np.roll(pts3[:,:2],1,0),axis=1))>.74:continue
    tri.append(f.tolist())
def rnd(q):return np.round(q,6).tolist()
rig={'version':1,'mesh':sig,'triangles':tri,'indices':indices.tolist(),'basis':rnd(basis[:,indices]),'frames':[]}
for i,p in enumerate(pts):
    a,o,m=local(p)
    rot=rotation[i]@np.array([[m[0,0],m[0,1],0],[m[1,0],m[1,1],0],[0,0,width[i]]])/width[i]
    rig['frames'].append(dict(time=h['times'][i],rot=rnd(rot),scale=round(scales[i]*unit*unit2/width[i],6),open=round(op[i],6),wide=round(wide[i],6)))
def ply(path,vertices,faces,colors):
    with path.open('w',encoding='ascii') as f:
        print('ply','format ascii 1.0',f'element vertex {len(vertices)}','property float x','property float y','property float z',
          'property uchar red','property uchar green','property uchar blue',f'element face {len(faces)}',
          'property list uchar int vertex_indices','end_header',sep='\n',file=f)
        for pt,col in zip(vertices,colors):
            print(*np.round(pt*[1,-1,-1],6),*np.uint8(np.clip(col,0,255)),file=f)
        for face in faces:print(3,*face[::-1],file=f)
ply(dst/'本人下半脸.ply',sample[indices],tri,np.median(colors[:,indices],axis=0))
dentVertices=[];dentColors=[];dentFaces=[]
report={'tracked':len(pts),'vertices':len(indices),'triangles':len(tri),'unitPixels':float(unit),
    'jawResponse':rnd(basis[1,152]),'mouthResponse':rnd(basis[1,14]),
    'portraitRmsWidth':round(float(np.median(err)),5),'upper':{},'lower':{}}
def dental(side):
    # Register bright exposures to the centre incisors. Infer weak boundaries
    # from the width prior, never from dark pixels on a single frame.
    ids=candidates(side)
    raw=teeth[ids].astype(float)
    if side:raw=raw[:,::-1]
    def incisal(img):
        light=gaussian_filter1d(img[:52,:,1],1.4,axis=0)
        return gaussian_filter1d((light[:-5]-light[5:])[5:43],1,axis=1).argmax(0)+8
    offsets=[]
    for img in raw:
        edge=incisal(img)
        loc=np.arange(84,107)
        offsets.append(int(loc[np.argmin(edge[loc]+abs(loc-96)*.4)]-96))
    bank=np.stack([np.roll(f,-k,axis=1) for f,k in zip(raw,offsets)])
    edge=np.median(np.stack([incisal(f) for f in bank]),0)
    median=np.median(edge[56:136])
    profile=gaussian_filter1d(edge,1.1)
    color=np.median(bank[:,:32],axis=0)
    light=color[8:18,:,1].mean(0)
    priors=np.array([29,50,72,95,116,137,156] if side else [20,36,59,96,128,149,166])
    bounds=[];confidence=[]
    for k,x in enumerate(priors):
        xs=np.arange(x-6,x+7)
        energy=(gaussian_filter1d(profile,6)-profile)*1.4+(gaussian_filter1d(light,6)-light)*.42
        pos=int(xs[np.argmax(energy[xs]-.39*abs(xs-x))])
        conf=np.clip(energy[pos]/(11 if side else 8),.08,1)
        if side:conf*=.72
        bounds.append(int(round(x+conf*(pos-x))))
        confidence.append(round(conf,3))
    tones=[]
    for i,img in enumerate(bank):
        grid=np.linspace(.18,.74,5)[:,None]*np.clip(incisal(img),8,38)[None,:]
        tones.append(img[grid.astype(int),np.arange(192)[None,:],::-1])
    enamel=np.percentile(tones,62,axis=0)
    kind='lower' if side else 'upper'
    report[kind]=dict(frames=ids,borders=bounds,confidence=confidence)
    print(kind,report[kind])
    for j,(lo,hi) in enumerate(zip(bounds,bounds[1:])):
        # Crown surface with individual edge relief and an inferred arch depth.
        # Same geometry is exported for inspection and rasterized in the editor.
        vertices=[];faces=[];cols=[]
        for k in range(11):
            f=k/10
            x=(lo+.42+(hi-lo-.84)*f)/192-.5
            ix=int(round((x+.5)*192))
            bevel=(abs(2*f-1)**5)
            end=np.clip((profile[ix]-median)*(.002 if side else .0029),-.017,.016)-.007*bevel
            height=(.10 if side else .135)*(1-.43*abs(x))
            for row in range(6):
                t=row/5
                y=(end*t+(-height+.035*abs(2*f-1)**3)*(1-t))*(-1 if side else 1)
                centre=(lo+hi)/384-.5
                px=centre+(x-centre)*(1-.19*(1-t)**4-.04*t**6)
                z=(.034 if side else .012)+.57*x*x+.012*bevel+.013*(t-.5)**2
                vertices.append([px,y,z])
                col=np.clip(enamel[min(row,4),ix], [95,64,61],[210,187,178])*(1-.14*bevel)
                cols.append(np.round(col).astype(int).tolist())
                if k and row:
                    a=k*6+row
                    faces.extend([[a-7,a-6,a],[a-7,a,a-1]])
        rig.setdefault('crowns',[]).append(dict(lower=bool(side),xyz=rnd(np.asarray(vertices)),rgb=cols))
        dentFaces.extend((np.asarray(faces)+len(dentVertices)).tolist())
        dentVertices.extend((np.asarray(vertices)+[0,.087 if side else -.028,0]).tolist())
        dentColors.extend(cols)
for side in (False,True):dental(side)
ply(dst/'本人可见齿列.ply',np.array(dentVertices),dentFaces,dentColors)
report.update(crownVertices=len(dentVertices),crownTriangles=len(dentFaces))
# The streaming path retains a single rectified inner-mouth material. Never
# transfer lower-face skin or decode the original clip again on a new dub.
import base64
ref=min(candidates(0),key=lambda i:abs(gap[i]-.27)+abs((pts[i,4,0]-pts[i,234,0])/(pts[i,454,0]-pts[i,234,0])-.5))
rgb=cv2.cvtColor(cv2.resize(teeth[ref],(96,40),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGBA)
rig['innerMouth']=dict(time=h['times'][ref],gap=float(gap[ref]),rgba=base64.b64encode(rgb.tobytes()).decode('ascii'))
(dst/'本人下半脸.kb3d').write_text(json.dumps(rig,separators=(',',':'),allow_nan=False),'utf8')
(work/'calibration.json').write_text(json.dumps(report,indent=2),'utf8')
print('shape',len(indices),len(tri),'jaw',report['jawResponse'],report['portraitRmsWidth'])
