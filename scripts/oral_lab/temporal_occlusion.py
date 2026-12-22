"""Train and validate tri-frame visible/occluded segment prediction with tip localisation."""
from .common import *
from .learn import conv,torch,nn,F
import time,hashlib,argparse
import onnxruntime as ort

class Temporal(nn.Module):
    def __init__(self):
        super().__init__()
        self.spatial=nn.Sequential(nn.Conv2d(4,8,3,padding=1,bias=False),nn.BatchNorm2d(8),nn.SiLU())
        self.time=nn.Sequential(nn.Conv2d(24,12,1,bias=False),nn.BatchNorm2d(12),nn.SiLU())
        self.down=conv(12,20)
        self.mid=conv(20,32)
        self.context=conv(32,40)
        self.up=conv(72,24)
        self.merge=conv(44,16)
        self.final=nn.Sequential(nn.Conv2d(28,16,3,1,1),nn.SiLU(),nn.Conv2d(16,16,1))
    def forward(self,x):
        h=self.spatial(x.reshape(-1,4,48,96)*2-1).reshape(-1,24,48,96)
        t=self.time(h)
        a=self.down(F.avg_pool2d(t,2))
        b=self.mid(F.avg_pool2d(a,2))
        c=self.context(F.avg_pool2d(b,2))
        def cat(s,m):
            return torch.cat([s,F.interpolate(m,scale_factor=2,mode='bilinear',align_corners=False)],1)
        return self.final(cat(t,self.merge(cat(a,self.up(cat(b,c))))))

class Playback(nn.Module):
    def __init__(self,net):
        super().__init__()
        self.net=net
    def forward(self,x):
        y=self.net(x)
        # Visible classes are mutually exclusive. Hidden geometry overlaps in projection.
        return torch.cat([y[:,:7].softmax(1),y[:,7:].sigmoid()],1)

def get(folder,split,dev):
    with np.load(folder/(split+'.npz')) as f:
        return [torch.as_tensor(f[k],device=dev) for k in ('x','y','occ','tip','seen')]

def sample(a,n):
    ix=torch.randint(len(a[0]),(n,),device=a[0].device)
    return [x[ix] for x in a]

def augment(x,y,occ,tip):
    n=len(x)
    def u(c=1):return torch.rand(n,1,c,1,1,device=x.device)
    rgb=x[:,:,:3]/255.
    # Shared colour, resolution and exposure across all three instants.
    blur=F.avg_pool2d(rgb.flatten(0,1),5,1,2).reshape_as(rgb)
    rgb=rgb+(blur-rgb)*u()*.97
    rgb=rgb.clamp(.001,1.).pow(.6+1.13*u())*(.63+.62*u())*(.87+.26*u(3))
    rgb=(rgb+torch.randn_like(rgb)*.012).clamp(0,1)
    prior=x[:,:,3:]/255.
    rgb=torch.cat([rgb,prior*(u()>.04)],2)
    # Spatial flip, temporal reversal, and partial adjacent frame dropout.
    mirror=(u()<.5)
    x=torch.where(mirror,rgb.flip(4),rgb)
    reverse=u()<.42
    x=torch.where(reverse,x.flip(1),x)
    occ=torch.where(reverse[:,0,0],(occ&15)|((occ&48)<<2)|((occ&192)>>2),occ)
    x=torch.where(u()<.02,x[:,1:2],x)
    return x,*[torch.where(mirror[:,0,0],v.flip(-1),v) for v in (y,occ,tip)]

def fit(data,dev,steps):
    net=Temporal().to(dev,memory_format=torch.channels_last)
    opt=torch.optim.AdamW(net.parameters(),lr=.003,weight_decay=.014)
    sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.00012)
    weights=torch.tensor([.2,.46,1.4,1.9,1.9,2.4,.9],device=dev)
    bits=torch.tensor([1,2,4,8],device=dev).view(1,4,1,1)
    rows=torch.tensor([2,3,2,3],device=dev).view(1,4,1,1)
    start=time.time();k=22;logs=[]
    for i in range(steps):
        x,y,o,pt,seen=[torch.cat(p) for p in zip(sample(data['train'],k),sample(data['real_train'],12))]
        x,y,o,pt=augment(x,y,o,pt)
        y=y.long()
        opt.zero_grad(set_to_none=True)
        with torch.autocast('cuda',enabled=dev=='cuda',dtype=torch.bfloat16):
            output=net(x)
        v=output.float()
        seg=v[:,:7]
        dense=F.cross_entropy(seg[:k],y[:k],weight=weights,ignore_index=255)
        kinds=y[k:]
        sparse=F.cross_entropy(seg[k:],kinds.masked_fill(kinds==8,255),weight=weights,ignore_index=255,reduction='sum')
        both=seg[k:].logsumexp(1)-seg[k:,2:4].logsumexp(1)
        sparse=(sparse+1.65*(both*(kinds==8)).sum())/(kinds!=255).sum().clamp(min=1)
        # Interior occlusions and lip intersections get the highest weights.
        hidden=((o[:k,None]&bits)>0).float()
        region=((y[:k,None]>=2)&(y[:k,None]<7)).float()
        hidloss=F.binary_cross_entropy_with_logits(v[:k,7:11],hidden,reduction='none')
        hidloss=(hidloss*(.23+region*3.5+1.8*(y[:k,None]==1))*(1+.68*hidden)).mean()
        near=((o[:k,None] & (bits*16))>0).float()
        center=(y[:k,None]==rows).float()
        change=F.binary_cross_entropy_with_logits(v[:k,12:],near,reduction='none')
        transition=(change*(1+9*(near!=center))).mean()
        targ=pt.float()/255
        known=(seen>=0).float()
        tip_error=F.binary_cross_entropy_with_logits(v[:,11],targ,reduction='none')
        tip=((tip_error*(1+95*targ)).mean((1,2))*known).sum()/known.sum().clamp(min=1)
        # Real candidate points are weak labels. Learn presence separately
        # from spatial accuracy, without assigning an anatomical mask.
        posloss=F.softplus(-v[k:,11]).flatten(1).gather(1,targ[k:].flatten(1).argmax(1,keepdim=True))
        posloss=(posloss[:,0]*(seen[k:]==1)).sum()/(seen[k:]==1).sum().clamp(min=1)
        # Do not assign the same visible and occluded class to a pixel.
        probs=seg[:k].softmax(1)
        visible=torch.stack([probs[:,2],probs[:,3],probs[:,4]+probs[:,5],probs[:,5]],1)
        conflict=(visible*v[:k,7:11].sigmoid()*(.25+region)).mean()
        neg=F.softplus(v[:,11].flatten(1).topk(12).values).mean(1)
        missed=(neg*(seen==0)).sum()/(seen==0).sum().clamp(min=1)
        loss=1.45*transition+.052*missed+.06*posloss+dense+.46*sparse+.96*hidloss+1.8*tip+1.8*conflict
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(),4.)
        opt.step();sched.step()
        if i%120==0 or i==steps-1:
            row=[i+1,*[round(float(a.detach()),5) for a in (loss,dense,sparse,hidloss,tip)],round(time.time()-start,2)]
            logs.append(row);print(row,flush=True)
    return net.eval(),logs

@torch.no_grad()
def metrics(play,data,real=False,repeat=False):
    x,y,o,t,seen=data
    pred=[]
    for sample in x.split(32):
        a=sample.float()/255.
        pred.append(play(a[:,1:2].expand_as(a) if repeat else a).cpu())
    pred=torch.cat(pred)
    labels=y.cpu().long()
    chosen=pred[:,:7].argmax(1)
    valid=labels<7
    matrix=torch.bincount(7*labels[valid]+chosen[valid],minlength=49).view(7,7)
    counts=matrix.sum(1);den=matrix.sum(0)+counts-matrix.diag()
    def q(n,d):return round(float(n)/float(d),5) if d else None
    scores=dict(iou=[q(v,d) if n else None for v,n,d in zip(matrix.diag(),counts,den)],pixels=counts.tolist(),frames=len(x))
    if not real:
        inside=(labels!=0)&valid
        scores['changeIoU']=[]
        for j in range(2):
            gt=((o.cpu()&(16<<j))>0)^((o.cpu()&(64<<j))>0)
            change=(pred[:,12+j]>.5)^(pred[:,14+j]>.5)
            scores['changeIoU'].append(q((gt&change).sum(),(gt|change).sum()))
        scores['hiddenIoU']=[]
        for j in range(4):
            gt=(o.cpu()&(1<<j))>0
            estimated=pred[:,7+j]>.5
            scores['hiddenIoU'].append(q((inside & gt & estimated).sum(),(inside&(gt|estimated)).sum()))
    gt=t.cpu().flatten(1).argmax(1)
    peaks,where=pred[:,11].flatten(1).max(1)
    dist=((where//96-gt//96).float().square()+(where%96-gt%96).float().square()).sqrt()
    positive=seen.cpu()==1; negative=seen.cpu()==0
    scores['tip']=dict(positive=int(positive.sum()),negative=int(negative.sum()),
                       meanPeakOn=round(float(peaks[positive].mean()),3) if positive.any() else None,
                       meanPeakOff=round(float(peaks[negative].mean()),3) if negative.any() else None)
    for threshold in (.3,.45,.65,.8,.9):
        active=peaks>=threshold
        scores['tip'][str(threshold)]=dict(near5=int((active&positive&(dist<=5)).sum()),
             falsePositive=int((active&negative).sum()),positiveDetections=int((active&positive).sum()))
    return scores

def main(cache,out,steps):
    out.mkdir(exist_ok=True,parents=True)
    torch.manual_seed(8419);torch.set_num_threads(3)
    dev='cuda' if torch.cuda.is_available() else 'cpu'
    datasets={key:get(cache,key,dev) for key in ('train','val','challenge','fixed','real_train','real_test')}
    calibration=cache/'render_train.npz'
    ncal=0
    if calibration.exists():
        extra=get(cache,'render_train',dev)
        ncal=len(extra[0])
        datasets['real_train']=[torch.cat(pair) for pair in zip(datasets['real_train'],extra)]
    net,logs=fit(datasets,dev,steps)
    play=Playback(net)
    result=dict(renderCalibration=ncal,steps=steps,device=dev,params=sum(p.numel() for p in net.parameters()),logs=logs,
        order=['skin','lip','upper','lower','tongue','apex','dark','upperBehind','lowerBehind','tongueBehind','apexBehind','tipPeak','prevUpper','prevLower','nextUpper','nextLower'],
        sizes={key:len(a[0]) for key,a in datasets.items()})
    for key in ['val','challenge','fixed','real_test']:
        for repeat in [False,True]:
            label=key+('_repeat' if repeat else '')
            v=metrics(play,datasets[key],key=='real_test',repeat)
            result[label]=v
            print(label,v['iou'][2:6],v.get('hiddenIoU'),v['tip']['0.65'],flush=True)
    path=out/'occlusion.onnx'
    example=datasets['val'][0][:4].float().cpu()/255.
    play=play.cpu().eval()
    torch.onnx.export(play,example,str(path),input_names=['sequence'],output_names=['surfaces'],opset_version=17,dynamo=False)
    opt=ort.SessionOptions();opt.intra_op_num_threads=2;opt.inter_op_num_threads=1
    sess=ort.InferenceSession(str(path),sess_options=opt,providers=['CPUExecutionProvider'])
    times=[]
    for _ in range(45):
        tic=time.perf_counter()
        arr=sess.run(None,{'sequence':example.numpy()})[0]
        times.append(1000*(time.perf_counter()-tic))
    err=float(np.abs(arr-play(example).detach().numpy()).max())
    assert np.isfinite(err) and err<.001 and arr.shape==(4,16,48,96)
    result.update(maxError=err,sha256=hashlib.sha256(path.read_bytes()).hexdigest(),cpuMs=np.percentile(times[5:],[50,95]).tolist())
    write_json(out/'report.json',result)
    print(result['params'],err,result['cpuMs'])

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('cache',type=Path);p.add_argument('out',type=Path)
    p.add_argument('--steps',type=int,default=1900)
    main(**vars(p.parse_args()))
