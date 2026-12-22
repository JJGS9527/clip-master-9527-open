"""Learn speaker-specific motion and temporal oral texture on a separate range of real video.
Usage: python scripts/train-speaker-lips.py VIDEO MESH TRAIN_POINTS PCM_MODEL FFMPEG OUT WORK
The mesh binds the output to a project. TRAIN_POINTS are source pixels, N x 478 x 2.
"""
import argparse, hashlib, json, struct, subprocess, time
from pathlib import Path
import cv2
import numpy as np
import onnxruntime as ort
import torch
from torch import nn
import torch.nn.functional as F

parser=argparse.ArgumentParser()
for key in ['video','mesh','train_points','pcm_model','ffmpeg','out','work']:
    parser.add_argument(key,type=Path)
parser.add_argument('--visual-only',action='store_true',help='Fit visible articulation without relying on sync sound')
parser.add_argument('--detail',action='store_true',help='Fit a five-step UV detail network')
parser.add_argument('--detail-steps',type=int,default=0)
parser.add_argument('--start',type=int,default=360)
parser.add_argument('--test',type=int,default=240)
parser.add_argument('--verify',action='store_true',help='Freeze the fitted model and evaluate only the unused frames after --test')
parser.add_argument('--steps',type=int,default=380)
parser.add_argument('--shared-base',type=Path,help='Adapt a frozen local oral network')
parser.add_argument('--face-source',type=Path,help='Save registered training windows for multi-speaker pretraining')
parser.add_argument('--compare-face',type=Path,help='Optional matched no-discriminator validation checkpoint')
parser.add_argument('--face-only',action='store_true',help='Evaluate only the continuous generator on prepared data')
parser.add_argument('--parts-base',type=Path,help='Adapt the four visible surfaces')
parser.add_argument('--face-base',type=Path,help='Adapt a frozen RGB video generator')
parser.add_argument('--oral-source',type=Path,help='Export the training partition for joint pretraining')
args=parser.parse_args()
args.out.mkdir(exist_ok=True,parents=True)
args.work.mkdir(exist_ok=True,parents=True)
cv2.setNumThreads(2)
torch.set_num_threads(3)
torch.manual_seed(4327)
np.random.seed(4327)
device='cuda' if torch.cuda.is_available() else 'cpu'
clock=time.monotonic()
mesh=args.mesh.read_bytes()
sig=hashlib.sha256(mesh).digest()
size=struct.unpack_from('<I',mesh,8)[0]
hdr=json.loads(mesh[12:12+size])
cap=cv2.VideoCapture(str(args.video))
fps=cap.get(cv2.CAP_PROP_FPS)
sz=np.array([cap.get(3),cap.get(4)])
assert abs(fps-30)<.05 and min(sz)>1 and args.start>=args.test+16
test_pts=np.frombuffer(mesh,'<i2',hdr['count']*956,12+((size+3)//4)*4).reshape(-1,478,2)*sz/hdr['scale']
assert np.max(abs(np.array(hdr['times'][:args.test])*fps-np.arange(args.test)))<.08
train_pts=np.load(args.train_points)
assert train_pts.shape[1:]==(478,2) and len(train_pts)>160 and np.isfinite(train_pts).all()
opt=ort.SessionOptions()
opt.intra_op_num_threads=1
opt.inter_op_num_threads=1
rt=ort.InferenceSession(str(args.pcm_model),sess_options=opt,providers=['CPUExecutionProvider'])
W,H=96,40
upper=[78,191,80,81,82,13,312,311,310,415,308]
lower=[78,95,88,178,87,14,317,402,318,324,308]

def oral(fr,p):
    axis=p[308]-p[78]
    matrix=np.stack([axis,axis[::-1]*[-1,1]],1)
    xy=(p-p[78])@matrix/max(1,axis@axis)
    u=(np.arange(W)+.5)/W
    top,bot=[np.interp(u,np.maximum.accumulate(xy[ix,0]),xy[ix,1]) for ix in (upper,lower)]
    v=top+(bot-top)*(.045+.91*(np.arange(H)[:,None]+.5)/H)
    grid=np.stack([np.broadcast_to(u,v.shape),v],2)@matrix.T+p[78]
    return cv2.remap(fr,grid.astype('float32'),None,cv2.INTER_CUBIC)[:,:,::-1]

def audio(start,n):
    raw=subprocess.check_output([str(args.ffmpeg),'-nostdin','-v','error','-ss',str(start/fps),'-i',str(args.video),
        '-t',str(n/fps),'-vn','-ac','1','-ar','16000','-f','f32le','-'])
    wave=np.pad(np.frombuffer(raw,'<f4'),(3440,6400))
    t=np.arange(int(np.ceil(n*50/fps))+6)*320
    seq=[]
    for off in t:
        x=wave[off:off+4720]
        if len(x)!=4720:raise ValueError('Source audio shorter than training video')
        seq.append(rt.run(None,{'pcm':x[None,None]})[0].ravel())
    a=np.array(seq)
    b=np.vstack([a[0],a[:-1]])
    c=np.vstack([b[0],b[:-1]])
    y=.56*a+.31*b+.13*c
    y[:,2]=np.maximum.reduce([a[:,2],.82*b[:,2],.31*c[:,2]])
    # Same 7 x 20 ms history in editor and training.
    pos=np.arange(n)[:,None]*50/fps+np.arange(-3,4)
    pos=np.maximum(0,pos)
    i=pos.astype(int)
    return y[i]+(y[i+1]-y[i])*(pos-i)[:,:,None]

def extract(p,start,cutlist):
    n=len(p)
    idx=np.arange(n)
    tag=hashlib.sha256(p.tobytes()+args.pcm_model.read_bytes()+str((args.video.stat().st_mtime_ns,start,args.visual_only)).encode()).hexdigest()
    cache=args.work/(tag+'.npz')
    if cache.exists():
        with np.load(cache) as data:images,context=data['images'],data['context']
    else:
        images=[]
        cap.set(1,start)
        for a in p:
            ok,im=cap.read()
            if not ok:raise ValueError('Video and tracks do not match')
            images.append(oral(im,a))
        images=np.stack(images)
        context=np.zeros((n,7,5)) if args.visual_only else audio(start,n)
        np.savez(cache,images=images,context=context)
    norm=lambda x:np.linalg.norm(x,axis=-1).clip(min=1)
    axis=p[:,263]-p[:,33]
    # Remove head roll, translation and scale before measuring the jaw and cheeks.
    eyes=norm(axis)
    axes=np.stack([axis,axis[:,::-1]*[-1,1]],2)/eyes[:,None,None]
    pts=(p-p[:,[168]])@axes/eyes[:,None,None]
    mouth=norm(p[:,308]-p[:,78])
    gap=norm(p[:,14]-p[:,13])/mouth
    units=np.median(mouth/eyes)
    l,r=pts[:,78],pts[:,308]
    left,right=pts[:,[205,206,216,36]].mean(1),pts[:,[425,426,436,266]].mean(1)
    y=np.stack([mouth/eyes,(l[:,1]+r[:,1])*.5,r[:,1]-l[:,1],
        pts[:,[152,175,199]].mean(1)[:,1],(left[:,1]+right[:,1])*.5,(right[:,0]-left[:,0])*.5],1)/units
    shot=np.cumsum(np.r_[1,norm(np.diff(p[:,4],axis=0))>24])
    for c in cutlist:shot[c:]+=1
    ok=(idx>=4)&(idx+4<n)&(shot[np.maximum(idx-4,0)]==shot[np.minimum(idx+4,n-1)])&(gap<.58)&(mouth>28)
    if args.visual_only:
        # The silent route only observes aperture. No audio, target colours or
        # test-set tongue labels are used as speech conditions. Shared PCM
        # predictions still drive the mouth at playback.
        pos=np.clip(idx[:,None]+np.arange(-3,4)*.6,0,n-1)
        g=np.interp(pos,idx,gap)
        cue=np.clip((g-.04)/.20,0,1)
        context=np.stack([np.clip(g/.413,0,1),np.zeros_like(g),
            np.clip((.08-g)/.06,0,1),.13+.08*cue,.28+.32*cue],2)
    x=np.concatenate([gap[:,None],context.reshape(n,-1)],axis=1)
    conv=lambda a:torch.as_tensor(a,device=device,dtype=torch.float32)
    print('frames',start,n,'valid',ok.sum(),'visible',sum(ok&(gap>.083)),'gap',np.round(np.quantile(gap,[.1,.5,.9]),3),'elapsed',round(time.monotonic()-clock,1))
    return conv(x),conv(y),conv(images)/255,shot,ok




def pairs(data,offsets):
    _,_,_,shot,ok=data
    groups=[]
    for k in offsets:
        i=np.flatnonzero(ok[:-k]&ok[k:]&(shot[:-k]==shot[k:]))
        groups.append(np.stack([i,i+k],1))
    return torch.as_tensor(np.vstack(groups),device=device)
def visible(data):
    x,_,_,_,ok=data
    return torch.where(torch.as_tensor(ok,device=device)&(x[:,0]>.083)&(x[:,0]<.48))[0]
def model(dims):
    seq=[]
    for i,(a,b) in enumerate(zip(dims,dims[1:])):
        seq.append(nn.Linear(a,b))
        if i<len(dims)-2:seq.append(nn.Tanh())
    return nn.Sequential(*seq).to(device)
def encode(x):
    a=((x-mu)/scale).clamp(-2.5,2.5)
    return torch.cat([a[:,:1],.26*a[:,1:]],1)
def as_list(t):return np.round(t.detach().cpu().numpy().astype(float),6).tolist()
def stats(err):
    return dict(mae=float(err.abs().mean()),psnr=float(-10*torch.log10(err.square().mean().clamp(min=1e-10))))
def evaluate(data):
    q,truth,images,_,_=data
    a,b=pairs(data,[1,2,4,7,11,14]).T
    out=motion(encode(q))*yscale
    target=truth[b]-truth[a]
    delta=out[b]-out[a]
    # A centre-only ablation uses the identical weights and the same aperture.
    repeated=q.clone()
    repeated[:,1:]=q[:,16:21].repeat(1,7)
    same=motion(encode(repeated))*yscale
    ids=visible(data)
    raw=generate(encode(q)).clamp(0,1)
    one=generate(encode(repeated)).clamp(0,1)
    err=raw-images
    ad=pairs(data,[1])
    k,j=ad[torch.isin(ad,ids).all(1)].T
    def m(diff):return dict(meanAbsolute=float(diff.abs().mean()),perAxis=as_list(diff.abs().mean(0)))
    return dict(pairs=len(a),axes=['width','cornerHeight','tilt','chin','cheekHeight','cheekSpread'],
        frozen=m(target),predicted=m(delta-target),repeatCentre=m(same[b]-same[a]-target),
        visibleFrames=len(ids),adjacentPairs=len(k),meanTexture=stats(mean.reshape(H,W,3)-images[ids]),
        temporalRGB=stats(err[ids]),repeatCentreRGB=stats(one[ids]-images[ids]),
        velocityMAE=float((err[k]-err[j]).abs().mean()),frozenVelocityMAE=float((images[k]-images[j]).abs().mean()))
if args.verify:
    blob=(args.out/(args.mesh.stem+'.kbactor')).read_bytes()
    assert blob[:36]==b'KBA1'+sig
    assert len(test_pts)>args.test+32 and len(test_pts)+16<=args.start
    assert np.max(abs(np.array(hdr['times'])*fps-np.arange(len(test_pts))))<.08
    unused=extract(test_pts[args.test:],args.test,[i-args.test for i in hdr.get('cuts',[]) if i>=args.test])
    cap.release()
    with torch.no_grad():
        r=torch.tensor(np.frombuffer(blob,'<f4',offset=36).copy(),device=device)
        mu,scale,yscale=r[:36],r[36:72],r[72:78]
        motion=model([36,32,24,6])
        decoder=model([36,48,32,12])
        rgb=nn.Linear(12,W*H*3).to(device)
        def generate(z):return rgb(decoder(z)).reshape(-1,H,W,3)
        at=78
        for m in (motion,decoder,rgb):
            for w in m.parameters():
                x=r[at:at+w.numel()]
                w.copy_(x.reshape(12,-1).T if w is rgb.weight else x.reshape(w.shape))
                at+=w.numel()
        assert at==len(r)
        mean=rgb.bias
        info=dict(start=args.test,end=len(test_pts)-1,sha256=hashlib.sha256(blob).hexdigest(),
            result=evaluate(unused),baseline='trained constant RGB intercept with all latent codes set to zero')
        print(info)
        (args.work/'unseen.json').write_text(json.dumps(info,indent=2),'utf8')
    raise SystemExit()
train=extract(train_pts,args.start,[])
test=extract(test_pts[:args.test],0,hdr.get('cuts',[]))
cap.release()
x,y,img,_,ok=train
pairs_tr=pairs(train,[1,2,4,7,11,14])
visible_tr=visible(train)
if len(visible_tr)<70:raise ValueError('Too few clear open mouth frames')
# Scale inputs with training statistics only. Aperture is a target control,
# never a prediction of the measured jaw/corner/cheek motion.
mu=x[ok].mean(0)
scale=x[ok].std(0).clamp(min=.12)
scale[0]=.10
X=encode(x)
motion=model([36,32,24,6])
yscale=torch.tensor([.07,.053,.032,.11,.035,.028],device=device)
if args.face_only:
    if not args.face_base:parser.error('--face-only requires --face-base')
    from face_sequence import fit_sequence
    fit_sequence(args,train,test,train_pts,test_pts[:args.test])
    raise SystemExit()
if args.face_source:
    from face_sequence import save_source
    save_source(args.face_source,args.video,train_pts,args.start,train)
    raise SystemExit()
if args.oral_source:
    from speaker_detail import unwrap,sequence
    z,ix,pair=sequence(train)
    rgb=unwrap(args.video,train_pts,args.start,2)
    def cpu(t):return t.detach().cpu().numpy()
    np.savez(args.oral_source,raw=rgb,z=cpu(z),ix=cpu(ix),pair=cpu(pair),X=cpu(X),y=cpu(y/yscale),
        pairs=cpu(pairs_tr),width=float(np.median(np.linalg.norm(train_pts[:,78]-train_pts[:,308],axis=1))))
    raise SystemExit()
fast=bool(args.shared_base)
if fast:
    from oral_hd import load_base, train_fast, fit_rgb
    shared=load_base(args.shared_base,device)
    motion.load_state_dict(shared[2].state_dict())
    motion.requires_grad_(False)
    motion[-1].requires_grad_(True)
    args.steps=0
    print('KB_PROGRESS 48 适配个人下巴、嘴角和脸颊运动',flush=True)
motion_steps=55 if fast else 170
ma,mb=pairs_tr.T
optm=torch.optim.AdamW(motion.parameters(),lr=.003,weight_decay=.04)
for step in range(motion_steps):
    r=torch.randint(len(pairs_tr),(256,),device=device)
    a,b=ma[r],mb[r]
    pred=motion(X+torch.randn_like(X)*.093)
    e=pred[a]-pred[b]-(y[a]-y[b])/yscale
    loss=F.smooth_l1_loss(e,torch.zeros_like(e),beta=.36)+.26*pred.square().mean()+.009*motion[0].weight[:,1:].square().sum()
    optm.zero_grad(set_to_none=True)
    loss.backward()
    optm.step()
    if step==105:optm.param_groups[0]['lr']=.0005
motion.eval()
# A learned RGB decoder initialised from principal components of real oral
# textures. Both the colour bases and the temporal conditioner are optimised.
decoder=model([36,48,32,12])
rgb=nn.Linear(12,W*H*3).to(device)
flat=img.flatten(1)
mean=flat[visible_tr].mean(0)
with torch.no_grad():
    if fast:
        fit_rgb(decoder,rgb,X,flat,visible_tr)
    else:
        _,s,v=torch.pca_lowrank(flat[visible_tr]-mean,q=16,center=False,niter=4)
        rgb.bias.copy_(mean)
        rgb.weight.copy_(v[:,:12]*(1.8*s[:12]/len(visible_tr)**.5))
def generate(z):
    return rgb(decoder(z)).reshape(-1,H,W,3)
# Loss on adjacent real frames, without windows spanning a cut.
adj=pairs(train,[1])
adj=adj[torch.isin(adj,visible_tr).all(1)]
assert len(adj)>30
optg=torch.optim.AdamW([dict(params=decoder.parameters(),lr=.0027),dict(params=rgb.parameters(),lr=.00027)],weight_decay=.025)
mask=torch.linspace(-1,1,W,device=device)
mask=(.25+.75*((1-mask.abs())*4).clamp(0,1))[None,None,:,None]
def robust(x):return (x.square()+.0001).sqrt()
for step in range(args.steps):
    a,b=adj[torch.randint(len(adj),(24,),device=device)].T
    ids=torch.cat([a,b,visible_tr[torch.randint(len(visible_tr),(16,),device=device)]])
    z=X[ids]+ .082*torch.randn((len(ids),36),device=device)
    pr=generate(z)
    err=pr-img[ids]
    photo=(robust(err)*mask).mean()
    edge=robust(err.diff(dim=1)).mean()+robust(err.diff(dim=2)).mean()
    velocity=robust(err[:24]-err[24:48]).mean()
    loss=.36*photo+.17*edge+.34*velocity+2.65*err.square().mean()+.009*decoder(z).square().mean()+.0018*decoder[0].weight[:,1:].square().sum()+1.75*(pr.flatten(1)-mean).square().mean()
    optg.zero_grad(set_to_none=True)
    loss.backward()
    optg.step()
    if step==int(args.steps*.65):
        for g in optg.param_groups:g['lr']*=.25
    if step%250==0:print('train',step,round(float(loss),5),round(time.monotonic()-clock,2),flush=True)
decoder.eval()
rgb.eval()
with torch.no_grad():
    info=dict(visualOnly=args.visual_only,seed=4327,device=device,elapsedSeconds=round(time.monotonic()-clock,3),training=[args.start,args.start+len(x)-1],
        evaluation=[0,len(test_pts)-1],validTrainingFrames=int(ok.sum()),visibleTrainingFrames=len(visible_tr),
        motionParameters=sum(p.numel() for p in motion.parameters()),rendererParameters=sum(p.numel() for layer in (decoder,rgb) for p in layer.parameters()),
        steps=[motion_steps,args.steps],trainedMotionParameters=sum(p.numel() for p in motion.parameters() if p.requires_grad),
        appearanceFit='ridge' if fast else 'full',heldout=evaluate(test),train=evaluate(train))
    print('eval',info['heldout'],flush=True)
    # Compact, fixed-length little-endian weights. No executable objects or
    # absolute media paths. The desktop checks the hash of the bound mesh.
    chunks=[mu,scale,yscale]
    for layers in (motion,decoder):
        for layer in layers:
            if isinstance(layer,nn.Linear):chunks.extend([layer.weight,layer.bias])
    chunks.extend([rgb.weight.T.contiguous(),rgb.bias])
    raw=b''.join(t.cpu().numpy().astype('<f4').tobytes() for t in chunks)
    blob=b'KBA1'+sig+raw
    out=args.out/(args.mesh.stem+'.kbactor')
    out.write_bytes(blob)
    info.update(bytes=len(blob),sha256=hashlib.sha256(blob).hexdigest(),mesh=sig.hex())
    # Numerical parity vectors include the most open and closed examples.
    val=test[0]
    ref=val[torch.cat([val[:,0].argsort()[::11],val[:,0].argsort()[-1:]])]
    expect=dict(inputs=ref.cpu().tolist(),motion=(motion(encode(ref))*yscale).cpu().tolist(),
        pixels=generate(encode(ref)).flatten(1)[:,::83].cpu().tolist())
    (args.work/'parity.json').write_text(json.dumps(expect),'utf8')
    (args.out/'speaker-training.json').write_text(json.dumps(info,indent=2),'utf8')
    print(out.name,len(blob),'bytes',info['elapsedSeconds'],'seconds',flush=True)

if fast:
    train_fast(args,train,test,train_pts,test_pts[:args.test],shared)
    if args.face_base:
        from face_sequence import fit_sequence
        fit_sequence(args,train,test,train_pts,test_pts[:args.test])
elif args.detail:
    from speaker_detail import train_detail
    train_detail(args,train,test,train_pts,test_pts[:args.test])
