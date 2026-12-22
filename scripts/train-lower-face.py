"""Train a motion-window residual renderer on aligned, full lower-face crops."""
import argparse,cv2,numpy as np,torch,time,json,struct
from pathlib import Path
from torch import nn
import torch.nn.functional as F
parser=argparse.ArgumentParser()
for name in ('video','mesh','extra','out'):parser.add_argument(name,type=Path)
parser.add_argument('--start',type=int,default=360)
parser.add_argument('--steps',type=int,default=1650)
opt=parser.parse_args()
cv2.setNumThreads(2)
torch.set_num_threads(3)
np.random.seed(412)
torch.manual_seed(412)
dev=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
opt.out.mkdir(parents=True,exist_ok=True)
b=opt.mesh.read_bytes()
n=struct.unpack_from('<I',b,8)[0]
h=json.loads(b[12:12+n])
cap=cv2.VideoCapture(str(opt.video))
sz=np.array([cap.get(3),cap.get(4)])
a=np.frombuffer(b,'<i2',h['count']*956,12+((n+3)//4)*4).reshape(-1,478,2)*sz/h['scale']
extra=np.load(opt.extra)
W,H=192,144
def read(pts,start):
    cap.set(1,start)
    out=[]
    for p in pts:
        ok,f=cap.read()
        assert ok
        axis=(p[308]-p[78])/70
        mat=np.stack([axis,axis[::-1]*[-1,1]],1)
        org=(p[308]+p[78])*.5-mat@np.array([95.5,45.5])
        out.append(cv2.warpAffine(f,np.c_[mat,org],(W,H),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP)[:,:,::-1])
    return np.asarray(out)
def windows(pts,cuts):
    shot=np.cumsum(np.r_[1,np.linalg.norm(np.diff(pts[:,4],axis=0),axis=1)>24])
    for c in cuts:shot[c:]+=1
    start=np.arange(len(pts)-5)
    ids=start[shot[:-5]==shot[5:]]
    return torch.tensor(ids[:,None]+np.arange(6),device=dev)
val=a[:min(240,opt.start)]
for name,p,start in [('validation',val,0),('bank',extra,opt.start)]:
    file=opt.out/(name+'.npy')
    arr=read(p,start)
    np.save(file,arr)
    print(name,arr.shape,flush=True)
cap.release()
def data(name):
    return torch.as_tensor(np.load(opt.out/(name+'.npy')),device=dev).permute(0,3,1,2).float()/255
bank=data('bank')
ids=windows(extra,[])
vid=windows(val,h['cuts'])
print('windows',len(ids),len(vid))
class Renderer(nn.Module):
    def __init__(self):
        super().__init__()
        self.layers=nn.Sequential(nn.PixelUnshuffle(2),
            nn.Conv2d(60,40,3,padding=1),nn.LeakyReLU(.12),
            nn.Conv2d(40,40,3,padding=2,dilation=2),nn.LeakyReLU(.12),
            nn.Conv2d(40,32,3,padding=1),nn.LeakyReLU(.12),
            nn.Conv2d(32,32,3,padding=1),nn.LeakyReLU(.12),
            nn.Conv2d(32,12,3,padding=1),nn.PixelShuffle(2))
    def forward(self,x):
        return (x[:,6:9]+self.layers(x-.45)).clamp(0,1)
def random(b,n=1):return torch.rand((b,n,1,1),device=dev)
def corrupt(batch):
    b,c,h,w=batch.shape
    u=torch.linspace(-1,1,w,device=dev)[None,None,None,:]
    v=torch.linspace(-1,1,h,device=dev)[None,None,:,None]
    r=(((u-.38*(random(b)-.5))/.45)**2+((v+.31-.36*(random(b)-.5))/.39)**2).sqrt()
    edge=torch.exp(-((r-.92)*7)**2)
    soft=F.avg_pool2d(batch,3,1,1,count_include_pad=False)
    down=F.interpolate(F.interpolate(batch,scale_factor=.5,mode='bilinear',align_corners=False),(h,w),mode='bilinear',align_corners=False)
    y=batch+((down+soft)*.5-batch)*(.35+.6*random(b))*(.43+.56*(1.55-r).clamp(0,1))
    y=y+edge*(random(b,3)-.5)*.082+(random(b,3)-.5)*.018
    y+=F.interpolate(torch.randn((b,1,8,10),device=dev),size=(h,w),mode='bilinear',align_corners=False)*.012
    return (y+torch.randn_like(y)*(.004+.011*random(b))).clamp(0,1)
model=Renderer().to(dev,memory_format=torch.channels_last)
clean=data('validation')
dirty=corrupt(clean)
def test():
    with torch.no_grad():
        all=[]
        for k in range(0,len(vid),8):
            f=vid[k:k+8]
            gold=clean[f[:,2]]
            x=dirty[f[:,:5]]
            y=model(x.flatten(1,2))
            z=model(x[:,2].repeat(1,5,1,1))
            all.append(torch.stack([gold,x[:,2],z,y],1))
        result=torch.cat(all)
        err=result[:,1:]-result[:,:1]
        keep=vid[:,0].diff()==1
        def calc(q):
            return {'psnr':(-10*torch.log10(q.square().mean((0,2,3,4)))).tolist(),
                    'temporalError':q.diff(dim=0)[keep].abs().mean((0,2,3,4)).tolist()}
        return {'whole':calc(err),'chin':calc(err[:,:,:,90:125,64:128]),'lips':calc(err[:,:,:,28:74,51:141]),
          'realNeighboursVsRepeat':float((result[:,3]-result[:,2]).abs().mean()),'heldOutWindows':len(vid),'trainWindows':len(ids)}
optim=torch.optim.AdamW(model.parameters(),lr=.0013)
sched=torch.optim.lr_scheduler.CosineAnnealingLR(optim,opt.steps,eta_min=.00006)
start=time.time()
for i in range(opt.steps):
    inds=ids[torch.randint(len(ids),(6,),device=dev)]
    frame=bank[inds]
    if np.random.rand()<.5:frame=frame.flip(4)
    if np.random.rand()<.5:frame=frame.flip(1)
    frame=frame[:,:,:,np.random.randint(0,33):,:][:,:,:,:112,:]
    col=np.random.randint(0,49)
    frame=frame[:,:,:,:,col:col+144]
    frame=(frame*(.82+.33*random(6,3)[:,None])).clamp(0,1)
    seq=corrupt(frame.flatten(0,1)).view_as(frame)
    x=torch.cat([seq[:,:5],seq[:,1:]],0).flatten(1,2).contiguous(memory_format=torch.channels_last)
    optim.zero_grad(set_to_none=True)
    with torch.autocast(dev.type,enabled=dev.type=='cuda',dtype=torch.bfloat16):
        out=model(x)
    err=out-torch.cat([frame[:,2],frame[:,3]],0)
    loss=err.abs().mean()+.52*(err[:6]-err[6:]).abs().mean()+.39*(err.diff(dim=-1).abs().mean()+err.diff(dim=-2).abs().mean())
    loss.backward()
    optim.step()
    sched.step()
    if (i+1)%250==0 or i+1==opt.steps:
        report=test()
        print(i+1,round(time.time()-start,1),float(loss),report['whole'],flush=True)
        torch.save(model.state_dict(),opt.out/'face.pt')
report.update(steps=opt.steps,trainStart=opt.start,trainFrames=len(extra),order=['input','repeatCenter','fiveFrames'])
sample=dirty[:5].reshape(1,15,H,W).cpu()
model=model.cpu().eval()
file=opt.out/'lower-face.onnx'
torch.onnx.export(model,sample,str(file),opset_version=17,input_names=['frames'],output_names=['color'],
 dynamic_axes={'frames':{0:'batch'},'color':{0:'batch'}},dynamo=False)
import onnxruntime as ort
options=ort.SessionOptions()
options.intra_op_num_threads=3
session=ort.InferenceSession(str(file),sess_options=options,providers=['CPUExecutionProvider'])
report['onnxMaxError']=float(np.max(np.abs(session.run(None,{'frames':sample.numpy()})[0]-model(sample).detach().numpy())))
assert report['onnxMaxError']<.0001
(opt.out/'validation.json').write_text(json.dumps(report,indent=2),'utf8')
print(report)
