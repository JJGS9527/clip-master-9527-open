"""Train a local five-frame UV mouth restorer from a tracked clip.
Training and validation take disjoint frame ranges. Measure the effect of
neighbours by repeating only the centre image in the control condition.
"""
from pathlib import Path
import argparse, cv2, json, numpy as np, time
import torch
from torch import nn
import torch.nn.functional as F

parser=argparse.ArgumentParser()
parser.add_argument("source",type=Path)
parser.add_argument("landmarks",type=Path,help="Nx478x2 landmarks in source pixels")
parser.add_argument("validation",type=Path,help="held-out Nx40x96x3 rectified RGB interiors")
parser.add_argument("out",type=Path)
parser.add_argument("--start",type=int,required=True)
parser.add_argument("--steps",type=int,default=2200)
args=parser.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
torch.manual_seed(12421)
np.random.seed(12421)
cv2.setNumThreads(1)
torch.set_num_threads(3)
device=torch.device("cuda" if torch.cuda.is_available() else "cpu")
torch.backends.cudnn.allow_tf32=True

def extract(frame, pts):
    top=[78,191,80,81,82,13,312,311,310,415,308]
    bottom=[78,95,88,178,87,14,317,402,318,324,308]
    delta=pts[308]-pts[78]
    width=np.linalg.norm(delta)
    dx,dy=delta/max(width,1)
    axes=np.array([[dx,-dy],[dy,dx]])
    coords=(pts-pts[78])@axes
    u=(np.arange(96)+.5)/96*width
    def boundary(ids):
        return np.interp(u,np.maximum.accumulate(coords[ids,0]),coords[ids,1])
    a,b=boundary(top),boundary(bottom)
    v=a+(b-a)*(.055+.89*(np.arange(40)[:,None]+.5)/40)
    uv=np.stack([np.broadcast_to(u,v.shape),v],axis=2)
    grid=(pts[78]+uv@axes.T).astype(np.float32)
    return cv2.remap(frame,grid,None,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)[:,:,::-1]

def build():
    pts=np.load(args.landmarks)
    end=args.start+len(pts)
    cap=cv2.VideoCapture(str(args.source))
    cap.set(cv2.CAP_PROP_POS_FRAMES,args.start)
    bank=[]
    for p in pts:
        ok,frame=cap.read()
        if not ok:raise ValueError('Missing training frame')
        bank.append(extract(frame,p))
    cap.release()
    gap=np.linalg.norm(pts[:,13]-pts[:,14],axis=1)/np.maximum(1,np.linalg.norm(pts[:,78]-pts[:,308],axis=1))
    cuts=np.r_[True,np.linalg.norm(np.diff(pts[:,4],axis=0),axis=1)>24]
    shot=np.cumsum(cuts)
    a=np.arange(len(pts)-5)
    valid=(shot[a]==shot[a+5])&(gap[a+2]>.10)&(gap[a+3]>.10)
    print('Training',args.start,end,len(a[valid]),'device',device,flush=True)
    assert a[valid].size>30
    windows=a[valid,None]+np.arange(6)
    same=(gap[windows]>.035)
    windows=np.where(same,windows,a[valid,None]+2)
    val=np.load(args.validation)[:min(240,args.start)]
    assert len(val)>8
    arr=torch.tensor(np.asarray(bank),device=device,dtype=torch.float32).permute(0,3,1,2)/255
    v=torch.tensor(val,device=device,dtype=torch.float32).permute(0,3,1,2)/255
    return arr,torch.tensor(windows,device=device),v

class Restorer(nn.Module):
    def __init__(self):
        super().__init__()
        self.body=nn.Sequential(nn.Conv2d(15,24,3,1,1),nn.LeakyReLU(.12),
             nn.Conv2d(24,24,3,1,1),nn.LeakyReLU(.12),
             nn.Conv2d(24,24,3,1,1),nn.LeakyReLU(.12),
             nn.Conv2d(24,16,3,1,1),nn.LeakyReLU(.12),
             nn.Conv2d(16,3,3,1,1))
    def forward(self,frames):
        return (frames[:,6:9]+self.body(frames-.38)).clamp(0,1)

def degrade(seq):
    b,t,c,h,w=seq.shape
    shape=(b,t,1,1,1)
    flat=seq.reshape(-1,c,h,w)
    low=F.interpolate(flat,(h//2,w//2),mode='bilinear',align_corners=False)
    low=F.interpolate(low,(h,w),mode='bilinear',align_corners=False).reshape_as(seq)
    kernel=F.avg_pool2d(flat,5,1,2,count_include_pad=False).reshape_as(seq)
    blend=torch.rand(shape,device=device)*.75
    out=low+(kernel-low)*blend
    ratio=torch.rand((b,1,1,1,1),device=device)*.68+.32
    out=seq+ratio*(out-seq)
    out=out*(1+torch.randn(shape,device=device)*.045)
    out+=torch.randn(shape,device=device)*.017
    out+=torch.randn_like(out)*(.004+.016*torch.rand(shape,device=device))
    return out.clamp(0,1)

def gradients(v):
    return v[...,1:]-v[...,:-1],v[...,1:,:]-v[...,:-1,:]

def validate(net,clean,dirty):
    device=clean.device
    scores=[]
    with torch.no_grad():
        for idx in range(0,len(clean)-4,32):
            ids=torch.arange(idx,min(idx+32,len(clean)-4),device=device)
            frames=dirty[ids[:,None]+torch.arange(5,device=device)]
            x=frames.flatten(1,2)
            pred=net(x)
            gold=clean[ids+2]
            centre=frames[:,2]
            ablated=net(centre.repeat(1,5,1,1))
            scores.append(torch.stack([gold,centre,ablated,pred],dim=1))
        v=torch.cat(scores,dim=0)
        diff=v[:,1:]-v[:,:1]
        psnr=(-10*torch.log10(diff.square().mean((0,2,3,4)))).tolist()
        temporal=diff.diff(dim=0).abs().mean((0,2,3,4)).tolist()
        return {'input_centerOnly_fiveFrame_psnr':psnr,'temporalDifferenceError':temporal,
                'neighbourEffect':float((v[:,3]-v[:,2]).abs().mean())}

bank,windows,val=build()
dirty=degrade(val[None])[0]
model=Restorer().to(device,memory_format=torch.channels_last)
optim=torch.optim.AdamW(model.parameters(),lr=.0015,weight_decay=.0002)
schedule=torch.optim.lr_scheduler.CosineAnnealingLR(optim,args.steps,eta_min=.00008)
start=time.time()
for step in range(args.steps):
    sample=windows[torch.randint(len(windows),(12,),device=device)]
    batch=bank[sample]
    if np.random.rand()<.5:batch=batch.flip(4)
    if np.random.rand()<.5:batch=batch.flip(1)
    gain=.84+.30*torch.rand(12,1,3,1,1,device=device)
    batch=(batch*gain).clamp(0,1)
    noisy=degrade(batch)
    stack=torch.cat([noisy[:,:5],noisy[:,1:]],dim=0).flatten(1,2).contiguous(memory_format=torch.channels_last)
    target=torch.cat([batch[:,2],batch[:,3]],dim=0)
    optim.zero_grad(set_to_none=True)
    with torch.autocast(device.type,enabled=device.type=='cuda',dtype=torch.bfloat16):
        result=model(stack)
    err=result-target
    gx,gy=gradients(err)
    loss=err.abs().mean()+.35*(gx.abs().mean()+gy.abs().mean())+.45*(err[:12]-err[12:]).abs().mean()
    loss.backward()
    optim.step()
    schedule.step()
    if (step+1)%250==0 or step+1==args.steps:
        print(step+1,round(float(loss),6),round(time.time()-start,2),validate(model,val,dirty),flush=True)
        torch.save(model.state_dict(),args.out/'weights.pt')
model=model.cpu().eval()
report=validate(model,val.cpu(),dirty.cpu())
report.update({'start':args.start,'trainFrames':len(bank),'validationFrames':len(val),'steps':args.steps})
(args.out/'validation.json').write_text(json.dumps(report,indent=2),'utf8')
sample=dirty[:5].reshape(1,15,40,96).cpu()
torch.onnx.export(model,sample,str(args.out/'temporal-oral.onnx'),opset_version=17,
    input_names=['frames'],output_names=['color'],dynamic_axes={'frames':{0:'batch'},'color':{0:'batch'}},dynamo=False)
import onnxruntime as ort
opts=ort.SessionOptions()
opts.intra_op_num_threads=2
session=ort.InferenceSession(str(args.out/'temporal-oral.onnx'),sess_options=opts,providers=['CPUExecutionProvider'])
error=np.max(np.abs(session.run(None,{'frames':sample.numpy()})[0]-model(sample).detach().numpy()))
print('ONNX max error',error)
assert error<.0001
