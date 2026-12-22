"""Per-speaker temporal U-Net. All the reference maps are learned or sampled
from the training interval. No reference images are read at playback time."""
import time, json, hashlib
import oral_motion as om
import numpy as np
import cv2
import torch
from torch import nn
import torch.nn.functional as F
import onnxruntime as ort

UP=[78,191,80,81,82,13,312,311,310,415,308]
LO=[78,95,88,178,87,14,317,402,318,324,308]
OUTUP=[61,185,40,39,37,0,267,269,270,409,291]
OUTLO=[61,146,91,181,84,17,314,405,321,375,291]

def unwrap(video,pts,start,scale=1):
    cap=cv2.VideoCapture(str(video))
    cap.set(1,start)
    u=(np.arange(96*scale)+.5)/(96*scale)
    def strip(a,b,n,margin):
        n*=scale
        return a+(b-a)*(margin+(1-2*margin)*(np.arange(n)[:,None]+.5)/n)
    frames=[]
    for p in pts:
        ok,im=cap.read()
        if not ok:raise ValueError('无法读取训练视频')
        axis=p[308]-p[78]
        mat=np.stack([axis,axis[::-1]*[-1,1]],1)
        xy=(p-p[78])@mat/max(1,axis@axis)
        def edge(ix):return np.interp(u,np.maximum.accumulate(xy[ix,0]),xy[ix,1])
        a,b,c,d=map(edge,[OUTUP,UP,LO,OUTLO])
        y=np.vstack([strip(a,b,12,.07),strip(b,c,40,.045),strip(c,d,12,.07)])
        grid=np.stack([np.broadcast_to(u,y.shape),y],2)@mat.T+p[78]
        frames.append(cv2.remap(im,grid.astype('float32'),None,cv2.INTER_CUBIC)[:,:,::-1])
    cap.release()
    return np.stack(frames)

def high(x):
    return x-F.avg_pool2d(x,5,1,2,count_include_pad=False)
def sequence(data):
    x,_,_,shots,ok=data
    n=len(x)
    # Condition on five 20 ms samples around the target time, expressed in
    # the same aperture, rounding, tongue and incisor units as streamControls.
    ti=torch.arange(n,device=x.device)[:,None]+torch.arange(-2,3,device=x.device)[None,:]*.6
    ti=ti.clamp(0,n-1)
    a=ti.long()
    gap=x[a,0]+(x[(a+1).clamp(max=n-1),0]-x[a,0])*(ti-a)
    speech=x[:,1:].reshape(n,7,5)[:,1:6,:]
    cond=torch.stack([gap,speech[:,:,1],speech[:,:,3],speech[:,:,4]],2)
    valid=torch.as_tensor(ok,device=x.device)&(x[:,0]<.46)&(x[:,0]>.06)
    pairs=torch.where(valid[:-1]&valid[1:]&torch.as_tensor(shots[1:]==shots[:-1],device=x.device))[0]
    return cond,torch.where(valid)[0],pairs

def references(rgb,cues,gap):
    # Pick sharp, central exposures distributed across aperture and visibility.
    tooth=cues[:,0,13:30,22:74].mean((1,2))
    tongue=cues[:,1,31:50,23:73].mean((1,2))
    sharp=cues[:,2,14:49,16:80].abs().mean((1,2))
    refs=[]
    for size in (.115,.23,.33):
        for exposure in (-1,1):
            score=sharp*.7+(tooth-tongue*.64)*exposure*.38-(gap-size).abs()*3.4
            best=torch.topk(score,min(len(score),25)).indices
            # Anchor contrast on a sharp frame, but regularise colour and
            # position against other exposures to avoid isolated highlights.
            avg=rgb[best].mean(0)
            refs.append(.2*rgb[best[0]]+.8*avg)
    return .72*torch.stack(refs)+.28*rgb.mean(0)

def conv(a,b):return nn.Sequential(nn.Conv2d(a,b,3,1,1),nn.LeakyReLU(.12))
class TemporalUV(nn.Module):
    def __init__(self,ref,visual):
        super().__init__()
        self.visual=visual
        self.register_buffer('bank',ref.flatten(1))
        self.register_buffer('sizes',torch.tensor([[.115,.115,.23,.23,.33,.33]]))
        self.register_buffer('side',torch.tensor([[-1.,1.,-1.,1.,-1.,1.]]))
        self.register_buffer('xy',torch.stack(torch.meshgrid(torch.linspace(-1,1,16),torch.linspace(-1,1,24),indexing='ij'))[None])
        self.temporal=nn.Sequential(nn.Conv1d(4,12,3),nn.SiLU(),nn.Conv1d(12,10,3),nn.Tanh())
        self.e0=conv(17,16)
        self.e1=nn.Sequential(nn.AvgPool2d(2),conv(16,24))
        self.mid=nn.Sequential(nn.AvgPool2d(2),conv(24,32),conv(32,24))
        self.d1=conv(48,16)
        self.d0=nn.Sequential(conv(32,24),nn.Conv2d(24,10*16,1),nn.PixelShuffle(4))
    def forward(self,z):
        if self.visual:
            g=z[:,:,:1]
            cue=((g-.04)/.2).clamp(0,1)
            z=torch.cat([g,0*g,.13+.08*cue,.28+.32*cue],2)
        a=z[:,2,:]
        phase=(z[:,4,0:1]-z[:,0,0:1]).clamp(-.18,.18)
        gate=2.1*(a[:,3:4]-.42)-2.3*(a[:,2:3]-.16)-.42*a[:,1:2]+.7*phase
        weights=torch.softmax(-((a[:,0:1]-self.sizes)*10)**2+self.side*gate,dim=1)
        base=(weights@self.bank).reshape(-1,3,64,96)
        low=F.avg_pool2d(base,4)
        c=self.temporal(z.transpose(1,2))[:,:,:,None].expand(-1,-1,16,24)
        velocity=torch.cat([phase*8,(z[:,3,0:1]-z[:,1,0:1])*12],1)
        velocity=velocity[:,:,None,None].expand(-1,-1,16,24)
        x=self.e0(torch.cat([low,c,velocity,self.xy.expand(z.shape[0],-1,-1,-1)],1))
        y=self.e1(x)
        up=lambda q:F.interpolate(q,scale_factor=2.,mode='bilinear',align_corners=False)
        h=self.d1(torch.cat([y,up(self.mid(y))],1))
        raw=self.d0(torch.cat([x,up(h)],1))
        color=(base+.18*raw[:,:3]).clamp(0,1)
        return torch.cat([color,raw[:,3:5].sigmoid(),(.6*raw[:,5:6]+high(.28*color[:,:1]+.59*color[:,1:2]+.13*color[:,2:3])*3.25).tanh(),
            raw[:,6:8].sigmoid(),raw[:,8:10].tanh()],1)

def train_detail(args,train,test,train_pts,test_pts):
    start=time.monotonic()
    dev=train[0].device
    torch.manual_seed(161117)
    prepare=lambda a:torch.tensor(a.copy(),device=dev,dtype=torch.float32).permute(0,3,1,2)/255
    print('KB_PROGRESS 58 正在对齐牙齿、舌面和唇红边界',flush=True)
    source=unwrap(args.video,train_pts,args.start)
    held=unwrap(args.video,test_pts,0)
    tr,va=prepare(source),prepare(held)
    z,ix,pair=sequence(train)
    v,iv,adj=sequence(test)
    if len(pair)<32 or len(iv)<8:raise ValueError('清晰张嘴画面不足，请多录几段连续露齿发音')
    print('KB_PROGRESS 59 分离上牙、下牙与可见舌面',flush=True)
    parser=om.teach(tr,ix)
    print('KB_PROGRESS 60 测量相邻帧唇部光流与遮挡',flush=True)
    flow,conf=om.optical(source,pair,dev)
    vflow,vconf=om.optical(held,adj,dev)
    target=om.targets(parser,tr,flow,conf,high)
    teacher=om.targets(parser,va,vflow,vconf,high)
    # Each triple is consecutive, visible and from the same shot.
    triples=pair[torch.isin(pair+1,pair)]
    if len(triples)<16:raise ValueError('连续张嘴样本过少，请保持镜头稳定并延长口播')
    torch.manual_seed(1729)
    ref=references(tr[ix],target[ix],z[ix,2,0])
    net=TemporalUV(ref,args.visual_only).to(dev)
    optim=torch.optim.AdamW(net.parameters(),lr=.003,weight_decay=.01)
    steps=480 if dev.type=='cuda' else 220
    if args.detail_steps:steps=args.detail_steps
    mask=torch.ones([1,1,64,96],device=dev)
    mask[:,:,:12]=.36
    mask[:,:,52:]=.36
    mask*=torch.linspace(-1,1,96,device=dev).abs().mul(-3).add(3).clamp(.15,1)
    def robust(x):return (x.square()+.0001).sqrt()
    amp=dev.type=='cuda'
    if amp:
        torch.backends.cudnn.allow_tf32=True
        torch.set_float32_matmul_precision('high')
    for i in range(steps):
        idx=triples[torch.randint(len(triples),(7,),device=dev)]
        ids=torch.cat([idx,idx+1,idx+2])
        # One perturbation per trajectory preserves fine frame differences.
        noise=.009*torch.randn_like(z[idx,:1,:])
        inputs=z[ids]+noise.repeat(3,1,1)+torch.randn_like(z[ids])*.002
        out=net(inputs)
        err=out[:,:3]-tr[ids]
        photo=(mask*robust(err)).mean()+.56*(mask*err.square()).mean()
        edge=(mask*high(err).abs()).mean()
        n=len(idx)
        prior=om.warp(err[:-n],flow[ids[n:]])
        delta=(mask*conf[ids[n:]]*robust(err[n:]-prior)).mean()
        accel=robust(err[:n]+err[-n:]-2*err[n:2*n]).mean()
        seg=robust(out[:,[3,4,6,7]]-target[ids][:,[0,1,3,4]])+.24*F.binary_cross_entropy(
            out[:,[3,4,6,7]].clamp(1.e-6,.999999),target[ids][:,[0,1,3,4]],reduction='none')
        ridge=robust(out[:,5:6]-target[ids,2:3]).mean()
        movement=out[:,8:]*4-flow[ids]
        epe=(conf[ids]*robust(movement)).mean()
        tip=om.trajectory(out[:,7:8])-om.trajectory(target[ids,4:5])
        reliable=(target[ids,4:5].sum((1,2,3))>18).float()[:,None]
        tip_loss=(reliable*robust(tip)).mean()+(reliable[n:]*reliable[:-n]*robust(tip[n:]-tip[:-n])).mean()
        consistency=robust(movement[n:]-movement[:-n]).mean()
        loss=photo+.48*edge+.44*delta+.095*accel+.185*(mask*seg).mean()+.18*ridge+.09*epe+.034*consistency+.036*tip_loss
        optim.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),2.)
        optim.step()
        if i==int(.75*steps):optim.param_groups[0]['lr']=.00065
        if i%90==0:print('KB_PROGRESS',62+int(32*i/steps),'训练时序 U-Net',i,'/',steps,round(float(loss),4),flush=True)
    net.eval()
    torch.set_float32_matmul_precision('highest')
    def summary(pred):
        err=(pred[:,:3]-va)
        mouth=err[iv,:,12:52,12:84]
        masks=(pred[iv,3:5]-teacher[iv,:2]).abs()
        epe=torch.linalg.norm(pred[iv,8:]*4-vflow[iv],dim=1,keepdim=True)
        lip=vconf[iv].clone()
        lip[:,:,12:52]=0
        tip_error=om.trajectory(pred[iv,7:8])-om.trajectory(teacher[iv,4:5])
        reliable=teacher[iv,4:5].sum((1,2,3))>18
        return dict(flowEPE=float((lip*epe).sum()/lip.sum().clamp(min=1)),
            tipProxyMAE=float(tip_error[reliable].abs().mean()) if reliable.any() else None,
            lowerToothMAE=float((pred[iv,6,12:52]-teacher[iv,3,12:52]).abs().mean()),
            warpMAE=float((vconf[adj+1]*(err[adj+1]-om.warp(err[adj],vflow[adj+1])).abs()).mean()) if len(adj) else None,
            psnr=-10*float(torch.log10(mouth.square().mean())),mae=float(mouth.abs().mean()),
            teethSoftMAE=float(masks[:,0,12:52].mean()),tongueSoftMAE=float(masks[:,1,12:52].mean()),
            uvHighPassMAE=float((pred[iv,5]-teacher[iv,2]).abs()[:,[1,2,3,4,5,6,7,8,9,10,53,54,55,56,57,58,59,60,61,62]].mean()),
            changeMAE=float((err[adj]-err[adj+1]).abs().mean()) if len(adj) else None)
    with torch.no_grad():
        render=lambda x:torch.cat([net(b) for b in x.split(24)])
        dynamic=render(v)
        repeated=render(v[:,[2]*5])
        constant=tr[ix].mean(0,keepdim=True)
        baseline=torch.cat([constant,target[ix].mean(0,keepdim=True),torch.zeros_like(flow[:1])],1).expand_as(dynamic)
        np.savez_compressed(args.work/'validation.npz',observed=teacher.cpu().half().numpy(),pred=dynamic[:,3:].cpu().half().numpy(),
            uv=held,valid=iv.cpu().numpy(),steps=adj.cpu().numpy())
        stats=dict(channels=10,visualOnly=args.visual_only,triples=len(triples),parserParams=sum(p.numel() for p in parser.parameters()),training=len(ix),validation=len(iv),adjacent=len(adj),steps=steps,
            params=sum(p.numel() for p in net.parameters()),seconds=round(time.monotonic()-start,3),
            device=str(dev),temporal=summary(dynamic),repeated=summary(repeated),staticMean=summary(baseline))
    file=args.out/'oral-unet.onnx'
    demo=v[iv[:6]].cpu().contiguous()
    net=net.cpu()
    torch.onnx.export(net,demo,str(file),opset_version=17,input_names=['motion'],output_names=['uv'],dynamo=False)
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=1
    opts.inter_op_num_threads=1
    session=ort.InferenceSession(str(file),sess_options=opts,providers=['CPUExecutionProvider'])
    def run():return session.run(None,{'motion':demo.numpy()})[0]
    a=run()
    assert a.shape==(6,10,64,96) and np.isfinite(a).all()
    with torch.no_grad():diff=np.abs(net(demo).numpy()-a)
    stats.update(bytes=file.stat().st_size,sha256=hashlib.sha256(file.read_bytes()).hexdigest(),onnxMaxError=float(diff.max()))
    assert stats['onnxMaxError']<.0001
    times=[]
    for _ in range(45):
        now=time.perf_counter()
        run()
        times.append(1000*(time.perf_counter()-now))
    stats['cpuBatch6MsP50P95']=np.percentile(times[5:],[50,95]).tolist()
    print('KB_PROGRESS 97 核对模型',stats,flush=True)
    (args.out/'detail-training.json').write_text(json.dumps(stats,indent=2),'utf8')
    grid=[]
    for i in iv[::max(1,len(iv)//8)][:8]:
        p=dynamic[i]
        grid.append(torch.cat([va[i],baseline[i,:3],p[:3],p[3:4].expand(3,-1,-1),p[4:5].expand(3,-1,-1),p[5:6].expand(3,-1,-1)*.5+.5],2))
    img=torch.cat(grid,1).permute(1,2,0).cpu().numpy()
    cv2.imencode('.png',np.uint8(img[:,:,::-1]*255))[1].tofile(str(args.work/'supervision.png'))
