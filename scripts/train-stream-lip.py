"""Train an audio-only Mandarin motion predictor and export its complete PCM frontend.
Usage: python scripts/train-stream-lip.py PAIRS MODEL_DIR REPORT_DIR [epochs]
"""
from pathlib import Path
import json,sys,time,random
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.io import wavfile
import torch
from torch import nn
import torch.nn.functional as F

# 28 analysis windows, centered on the requested video timestamp with 80 ms lookahead.
LEFT,RIGHT,HOP=3440,1280,160
def labels(row,n):
    phone=row['tokens'].tolist()
    psa=np.searchsorted(np.cumsum(row['duration'])*400,np.arange(n)*HOP,side='right')
    values=[];last='#'
    for p in phone+['#']:
        if p in '→↘↗↓↑':p=last
        last=p
        # aperture, protrusion (negative = spread), bilabial contact, tongue, incisor exposure
        if p in '#,.!?':v=[0,0,0,0,0]
        elif p in 'mpb':v=[0,0,1,0,0]
        elif p in 'fv':v=[.135,-.17,0,0,.85]
        elif p in 'aɑæ':v=[.91,.03,0,.27,.42]
        elif p in 'əɤɛeɚ':v=[.59,-.17,0,.14,.52]
        elif p in 'ouywɔɥ':v=[.46 if p in 'oɔ' else .31,.89,0,.07,.08]
        elif p in 'ijɨ':v=[.34,-.68,0,.06,.73]
        elif p in 'lnɻ':v=[.32,-.19,0,.65,.42]
        elif p in 'ʦʂɕʨꭧsz':v=[.19,-.30,0,.12,.86]
        elif p in 'td':v=[.23,-.16,0,.42,.62]
        else:v=[.31,0,0,.09,.35]
        values.append(v)
    y=np.array(values,dtype=np.float32)[psa]
    b=y[:,2].copy()
    y=gaussian_filter1d(y,2.45,axis=0)
    y[:,2]=gaussian_filter1d(b,.95)
    y[:,0]*=1-.91*y[:,2]
    return y

class FilterBank(nn.Module):
    def __init__(self):
        super().__init__()
        a=2*torch.pi*torch.arange(201)[:,None]*torch.arange(400)[None,:]/400
        self.register_buffer('dft',(torch.cat([a.cos(),a.sin()])*torch.hann_window(400))[:,None])
        mel=lambda f:2595*np.log10(1+f/700)
        m=torch.linspace(float(mel(50)),float(mel(7800)),42)
        f=2595*torch.log10(1+torch.arange(201)*40/700)
        h=(1-(m[1:-1,None]-f[None,:]).abs()/(m[1]-m[0])).clamp(min=0)
        self.register_buffer('mel',(h/h.sum(1,keepdim=True))[:,:,None])
    def forward(self,x):
        a=F.conv1d(x,self.dft,stride=HOP)
        return F.conv1d(a[:,:201].square()+a[:,201:].square(),self.mel)

class Motion(nn.Module):
    def __init__(self):
        super().__init__()
        layers=[]
        c=41
        for k,d in [(3,1),(3,2),(3,4),(3,6),(2,1)]:
            layers.extend([nn.Conv1d(c,48,k,dilation=d,bias=False),nn.BatchNorm1d(48),nn.SiLU()])
            c=48
        self.layers=nn.Sequential(*layers,nn.Conv1d(c,5,1))
    def forward(self,x):
        x=(x+1.e-7).log()
        e=x.mean(1,keepdim=True)
        a=self.layers(torch.cat([(x-e)*.28,(e+7)*.3],1))
        return torch.cat([a[:,:1].sigmoid(),a[:,1:2].tanh(),a[:,2:].sigmoid()],1)

def data(folder,prefix,bank,device):
    items=[]; speakers=set();seconds=0
    with torch.no_grad():
        for f in sorted(folder.glob(prefix+'*.npz')):
            with np.load(f) as row:
                x=torch.tensor(row['wave'],device=device)
                speakers.add(str(row['speaker']));seconds+=len(x)/16000
                p=bank(F.pad(x[None,None],(LEFT,RIGHT)))[0]
                y=labels(row,p.shape[1]-27)
                items.append((p,torch.tensor(y.T,device=device)))
    return items,dict(utterances=len(items),voices=sorted(speakers),seconds=round(seconds,3))
def report(p,y,baseline):
    a,b=p[:,2]>.5,y[:,2]>.5
    t=int((a&b).sum())
    return dict(frames=len(a),mae=np.abs(p-y).mean(0).round(4).tolist(),
        apertureCorr=float(np.corrcoef(p[:,0],y[:,0])[0,1]),roundCorr=float(np.corrcoef(p[:,1],y[:,1])[0,1]),
        contactPrecision=t/max(1,int(a.sum())),contactRecall=t/max(1,int(b.sum())),
        rmsApertureMAE=float(np.abs(y[:,0]-baseline).mean()),rmsApertureCorr=float(np.corrcoef(baseline,y[:,0])[0,1]))
def energy(p):
    return (p[:,19:-8].mean(0)+1.e-7).log()
def main():
    folder,out,logs=map(Path,sys.argv[1:4])
    out.mkdir(exist_ok=True,parents=True);logs.mkdir(exist_ok=True,parents=True)
    seed=6731;torch.manual_seed(seed);random.seed(seed);np.random.seed(seed)
    torch.set_num_threads(3)
    device='cuda' if torch.cuda.is_available() else 'cpu'
    bank=FilterBank().to(device);net=Motion().to(device)
    epochs=int(sys.argv[4]) if len(sys.argv)>4 else 18
    train,tr=data(folder,'train',bank,device)
    test,te=data(folder,'check',bank,device)
    assert not set(tr['voices']) & set(te['voices'])
    print(device,tr,te)
    # Baseline is the best linear predictor on log mel energy fit on training examples only.
    fit=np.polyfit(torch.cat([energy(p) for p,y in train]).cpu(),torch.cat([y[0] for p,y in train]).cpu(),1)
    base=np.polyval(fit,torch.cat([energy(p) for p,y in test]).cpu().numpy()).clip(0,1)
    labelsTest=torch.cat([y.T for p,y in test]).cpu().numpy()
    seq=32;batch=32
    xs=[];ys=[];offset=0;idx=[]
    for p,y in train:
        xs.append(p.T);ys.append(F.pad(y,(0,27)).T)
        idx.extend(range(offset,offset+y.shape[1]-seq+1))
        offset+=p.shape[1]
    x=torch.cat(xs).contiguous(); y=torch.cat(ys).contiguous()
    starts=torch.tensor(idx,device=device)
    steps=max(32,len(idx)//(batch*seq))
    opt=torch.optim.AdamW(net.parameters(),lr=.002,weight_decay=.008)
    sc=torch.optim.lr_scheduler.OneCycleLR(opt,max_lr=.003,epochs=epochs,steps_per_epoch=steps,pct_start=.14)
    start=time.time()
    for epoch in range(epochs):
        net.train()
        for step in range(steps):
            st=starts[torch.randint(len(starts),(batch,1),device=device)]
            xb=x[st+torch.arange(seq+27,device=device)].transpose(1,2)
            target=y[st+torch.arange(seq,device=device)].transpose(1,2)
            rand=lambda *shape:torch.rand(*shape,device=device)
            eq=F.interpolate(rand(batch,1,6),size=40,mode='linear',align_corners=True).transpose(1,2)
            noise=torch.exp(-17+rand(batch,1,1)*10)
            xb=xb*((eq-.5)*2.3+rand(batch,1,1)*4-2).exp()+noise*rand(batch,40,seq+27)
            pred=net(xb)
            err=(pred-target).abs()
            close=F.binary_cross_entropy(pred[:,2],target[:,2],reduction='none')
            loss=(err[:,0]+.64*err[:,1]+.25*err[:,3]+.38*err[:,4]+.55*close*(1+2*target[:,2])).mean()
            loss+=.6*(pred.diff(dim=2)-target.diff(dim=2)).abs().mean()
            opt.zero_grad(set_to_none=True);loss.backward();opt.step();sc.step()
        net.eval()
        if epoch%4==0 or epoch==epochs-1:
            with torch.no_grad():
                p=torch.cat([net(f[None])[0].T for f,y0 in test]).cpu().numpy()
                result=report(p,labelsTest,base)
                print(epoch,round(time.time()-start,2),result,flush=True)
    info=dict(train=tr,test=te,seed=seed,epochs=epochs,stepsPerEpoch=steps,device=device,
        trainSeconds=time.time()-start,parameters=sum(v.numel() for v in net.parameters()),
        input='PCM mono 16000 float [-1,1]',leftSamples=LEFT,rightSamples=RIGHT,
        output=['aperture','protrusion','bilabial','tongue','incisors'],metrics=result,
        supervision='Kokoro durations + hand-designed coarticulation curves, not measured video')
    model=nn.Sequential(bank,net).eval().cpu()
    target=out/'stream-mouth.onnx'
    example=torch.randn(1,1,LEFT+RIGHT)*.04
    torch.onnx.export(model,example,str(target),opset_version=17,input_names=['pcm'],output_names=['motion'],dynamo=False)
    import onnxruntime as ort
    o=ort.SessionOptions();o.intra_op_num_threads=1;o.inter_op_num_threads=1
    rt=ort.InferenceSession(str(target),o,providers=['CPUExecutionProvider'])
    errors=[]; ms=[]
    for i in range(400):
        x0=example*(i/400)
        with torch.no_grad():p=model(x0).numpy()
        inp={'pcm':x0.numpy()}
        t=time.perf_counter()
        q=rt.run(None,inp)[0]
        if i>=20:ms.append((time.perf_counter()-t)*1000)
        errors.append(float(np.abs(q-p).max()))
    info.update(bytes=target.stat().st_size,onnxMaxError=max(errors),cpuMsP50P95P99=np.percentile(ms,[50,95,99]).tolist())
    assert max(errors)<1e-4
    print(info)
    (logs/'training.json').write_text(json.dumps(info,ensure_ascii=False,indent=2),'utf8')
    torch.save(net.state_dict(),out/'motion.pt')
if __name__=='__main__':main()
