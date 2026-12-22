"""Train a 2x local RGB generator from triplets and frozen temporal visibility.
Supervision on the clean video is never supplied to the model at inference.
"""
from .common import *
from .pixel_data import TRAIN,CHECK
import torch, hashlib, time, argparse
from torch import nn
import torch.nn.functional as F
import onnxruntime as ort

def up(x):
    return F.interpolate(x,scale_factor=2,mode='bilinear',align_corners=False)

def conv(a,b,stride=1):
    return nn.Sequential(nn.Conv2d(a,b,3,stride,1),nn.LeakyReLU(.12))

class Generator(nn.Module):
    def __init__(self,teacher=True,selective=False):
        super().__init__()
        self.teacher=teacher
        self.selective=selective
        self.stem=conv(12,20)
        self.anatomy=nn.Sequential(nn.Conv2d(16,10,1),nn.LeakyReLU(.12))
        self.down=nn.Sequential(conv(30,24,2),conv(24,24),conv(24,20))
        self.local=nn.Sequential(conv(50,28),conv(28,24))
        self.router=nn.Conv2d(24,4,1)
        self.paint=nn.Conv2d(24,4*3*4,3,padding=1)
    def forward(self,sequence,surfaces):
        rgb=sequence[:,1,:3]
        gap=sequence[:,1,3:4]
        base=up(rgb)
        f=self.stem(2*sequence.flatten(1,2)-1)
        v=surfaces if self.teacher else surfaces*0
        h=torch.cat([f,self.anatomy(v)],1)
        feat=self.local(torch.cat([h,up(self.down(h))],1))
        # Four per-pixel branches predict upper enamel, lower enamel, tongue
        # and recess. A learned router corrects uncertain frozen masks.
        logits=self.router(feat)
        weights=logits.softmax(1)
        if self.teacher:
            tooth=v[:,2:4]*(1-v[:,7:9])
            tongue=(v[:,4:5]+v[:,5:6])*(1-v[:,9:10])
            shade=v[:,6:7]+v[:,1:2]
            guide=torch.cat([tooth,tongue,shade],1)
            weights=.65*weights+.35*guide
        paint=self.paint(feat).reshape(-1,4,12,48,96)
        detail=F.pixel_shuffle((paint*weights[:,:,None]).sum(1),2)
        # A hard aperture constraint also holds on untrained all-closed input.
        delta=.32*torch.tanh(detail)
        if self.selective:
            # Restore texture where both neighbours agree with a visible row.
            # Suppress ringing in shadows, uncertain tongue and fast transitions.
            visible=v[:,2:4]*(1-v[:,7:9])
            support=.5*(v[:,12:14]+v[:,14:16])
            enamel=(visible*(.56+.44*support)).sum(1,keepdim=True)
            lingual=(v[:,4:5]+v[:,5:6])*(1-v[:,9:10])
            gate=.12+.88*enamel+(.24+.35*v[:,11:12])*lingual
            gate=F.avg_pool2d(gate,3,1,1).clamp(0,1)
            delta=delta*up(gate)
        return (base+delta*up(gap)).clamp(0,1),logits

class Playback(nn.Module):
    def __init__(self,net):
        super().__init__()
        self.net=net
    def forward(self,sequence,surfaces):
        return self.net(sequence,surfaces)[0]

def load(cache,key,dev):
    with np.load(cache/(key+'.npz')) as d:
        return {k:torch.as_tensor(d[k],device=dev) for k in ('ids','x','target','surfaces','clean','gaps')}

def batch(data,ids,level):
    # Each example contains three adjacent supervision frames, each one
    # conditioned on its own two neighbours. All five come from the same shot.
    i=ids[:,None]+torch.arange(1,4,device=ids.device)
    j=i[:,:,None]+torch.arange(-1,2,device=i.device)
    x=data['x'][level[:,None,None],j].flatten(0,1).float()/255
    v=data['surfaces'][level[:,None],i].flatten(0,1).float()/255
    gt=data['target'][i].flatten(0,1).float()/255
    teacher=data['clean'][i].flatten(0,1).float()/255
    return x,v,gt,teacher

def masks(clean):
    upper=clean[:,2:3]*(1-clean[:,7:8])
    lower=clean[:,3:4]*(1-clean[:,8:9])
    tongue=clean[:,4:5]+clean[:,5:6]
    shade=clean[:,6:7]+clean[:,1:2]
    return torch.cat([upper,lower,tongue,shade],1)

def grad(z):return z[:,:,:,1:]-z[:,:,:,:-1],z[:,:,1:]-z[:,:,:-1]
def lap(z):return z-F.avg_pool2d(z,5,1,2)
def diff(z):
    q=z.reshape(-1,3,*z.shape[1:])
    return (q[:,1:]-q[:,:-1]).flatten(0,1)

def loss(pred,logits,x,gt,clean,guided):
    prior=x[:,1,3:4]
    weight=up(prior)
    anchor=0.
    if guided:
        m=masks(clean)
        tooth=m[:,:2].sum(1,keepdim=True)
        tongue=m[:,2:3]
        boundary=F.max_pool2d(m,3,1,1)+F.max_pool2d(-m,3,1,1)
        dynamic=(clean[:,12:14]-clean[:,14:16]).abs().sum(1,keepdim=True)
        band=.9+.65*tooth+1.1*tongue+1.4*clean[:,5:6]+.48*boundary.sum(1,keepdim=True)+.7*dynamic
        weight=weight*up(band)
        anchor=-(m*logits.log_softmax(1)*prior).sum()/prior.sum().clamp_min(1.)
    den=weight.sum().clamp_min(1)*3
    err=pred-gt
    pixel=(err.abs()*weight).sum()/den
    gx,gy=grad(err)
    border=((gx.abs()*weight[:,:,:,1:]).sum()+(gy.abs()*weight[:,:,1:]).sum())/den
    hf=(lap(err).abs()*weight).sum()/den
    # Match changes in the actual video. Never penalise motion itself.
    tw=weight.reshape(-1,3,1,96,192)
    tw=torch.minimum(tw[:,1:],tw[:,:-1]).flatten(0,1)
    temporal=(diff(err).abs()*tw).sum()/(tw.sum().clamp_min(1)*3)
    cost=pixel+.39*border+.65*hf+.33*temporal+.011*anchor
    return cost,(pixel,border,hf,temporal)

def fit(cache,out,steps,guided,paired,transfer,selective=False):
    torch.set_num_threads(3)
    dev='cuda' if torch.cuda.is_available() else 'cpu'
    torch.manual_seed(7243)
    if transfer:paired=True
    out.mkdir(parents=True,exist_ok=True)
    data=[load(cache,'raw'+str(j),dev) for j in TRAIN]
    if paired:
        for d,key in zip(data,TRAIN):
            with np.load(cache/('render-raw'+str(key)+'.npz')) as pair:
                for name in ('x','surfaces'):
                    d[name]=torch.cat([d[name],torch.as_tensor(pair[name],device=dev)[None]],0)
    net=Generator(guided).to(dev,memory_format=torch.channels_last)
    opt=torch.optim.AdamW(net.parameters(),lr=.0017,weight_decay=.005)
    sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.000055)
    start=time.monotonic();logs=[]
    for i in range(steps):
        d=data[i%len(data)]
        n=7
        ids=d['ids'][torch.randint(len(d['ids']),(n,),device=dev)]
        level=torch.randint(2,(n,),device=dev)
        if paired:
            # Match the renderer's actual errors, including mismatched teeth and lip
            # boundaries. All pairs share a measured, registered aperture.
            level[:(n if transfer else 3)]=2
        x,v,gt,teacher=batch(d,ids,level)
        if i//4%2:x,v,gt,teacher=(a.flip(-1) for a in (x,v,gt,teacher))
        # Expose the generator to dark enamel without changing its hue or
        # presenting a target with a different illumination than the input.
        gain=.54+.65*torch.rand(n,1,1,1,device=dev)
        gain=gain.repeat_interleave(3,0)
        x[:,:,:3]=(x[:,:,:3]*gain[:,None]).clamp(0,1)
        gt=(gt*gain).clamp(0,1)
        with torch.autocast('cuda',enabled=dev=='cuda',dtype=torch.bfloat16):
            rgb,logits=net(x,v)
        objective,metrics=loss(rgb.float(),logits.float(),x,gt,teacher,guided)
        if transfer:
            # A matched gap does not determine the true articulation. Do not
            # supervise high frequencies by forcing a tooth onto a tongue.
            # Compare local detail energy on matching visible surfaces.
            pred=rgb.float()
            seg=masks(teacher)
            inp=up(x[:,1,:3])
            confidence=(seg*masks(v)).sum(1,keepdim=True) if guided else torch.ones_like(x[:,1,3:4])
            valid=up(x[:,1,3:4]*confidence)
            def energy(z):
                return F.avg_pool2d(lap(z).abs(),9,3,4)
            w=F.avg_pool2d(valid,9,3,4)
            density=((energy(pred)-energy(gt)).abs()*w).sum()/(w.sum().clamp_min(1)*3)
            stable=diff(pred-inp).abs().mean()
            preserve=((pred-inp).abs()*(1-valid)).mean()
            objective=objective+.45*density+1.35*stable+1.6*preserve
        opt.zero_grad(set_to_none=True)
        objective.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),2.)
        opt.step();sched.step()
        if i%150==0 or i==steps-1:
            row=[i+1,*[round(float(a.detach()),6) for a in (objective,*metrics)],round(time.monotonic()-start,1)]
            logs.append(row);print(row,flush=True)
    net.selective=selective
    model=Playback(net.cpu()).eval()
    torch.save(net.state_dict(),out/'weights.pt')
    with torch.no_grad():
        a,b=x[:4].cpu(),v[:4].cpu()
        path=out/'pixels.onnx'
        torch.onnx.export(model,(a,b),str(path),opset_version=17,dynamo=False,
                          input_names=['sequence','surfaces'],output_names=['pixels'])
        session=ort.SessionOptions();session.intra_op_num_threads=2;session.inter_op_num_threads=1
        ortnet=ort.InferenceSession(str(path),sess_options=session,providers=['CPUExecutionProvider'])
        durations=[]
        for i in range(35):
            tic=time.monotonic()
            pred=ortnet.run(None,{'sequence':a.numpy(),'surfaces':b.numpy()})[0]
            durations.append((time.monotonic()-tic)*1000)
        err=float(np.abs(pred-model(a,b).numpy()).max())
        assert err<.0001 and pred.shape==(4,3,96,192)
        a[:,:,3]=0
        closed=ortnet.run(None,{'sequence':a.numpy(),'surfaces':b.numpy()})[0]
        leak=float(np.abs(closed-up(a[:,1,:3]).numpy()).max())
        assert leak<.00001
    report=dict(device=dev,paired=paired,transfer=transfer,selective=selective,params=sum(p.numel() for p in net.parameters()),guided=guided,
        steps=steps,logs=logs,cpuMs=np.percentile(durations[5:],[50,95]).tolist(),maxError=err,closedLeak=leak,
        sha256=hashlib.sha256(path.read_bytes()).hexdigest(),sources=read_json(cache/'sources.json'))
    write_json(out/'fit.json',report)
    print('finished',report['params'],err,leak,report['cpuMs'],flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('cache',type=Path);p.add_argument('out',type=Path)
    p.add_argument('--steps',type=int,default=1800)
    p.add_argument('--selective',action='store_true')
    p.add_argument('--transfer',action='store_true')
    p.add_argument('--paired',action='store_true')
    p.add_argument('--unguided',action='store_true')
    args=p.parse_args()
    fit(args.cache,args.out,args.steps,not args.unguided,args.paired,args.transfer,args.selective)
