"""Train a small independent semantic head. Synthetic pixels, sparse real strokes and reviewed masks."""
from .common import *
import torch
from torch import nn
from torch.nn import functional as F
import argparse
import time
import hashlib

W,H=160,88

def stroke_mask(rec):
    mask=np.full((54,100),255,'u1')
    for field in rec['strokes'].split(';'):
        cls,paths=field.split(':')
        for stroke in paths.split('|'):
            points=np.array([s.split(',') for s in stroke.split()],'i4')
            cv2.polylines(mask,[points],False,int(cls),1)
            if len(points)==1:mask[points[0,1],points[0,0]]=int(cls)
    return mask

def load_real(file):
    entries=read_json(file)
    train,val=[],[]
    keys=[set(),set()]
    for rec in entries:
        if Path(rec['file']).name!=rec['file']:raise ValueError('invalid path')
        with np.load(ORIG/'clips'/rec['file']) as clip:
            at=rec['frame']
            frame=clip['chip'][at]
            prior=np.zeros(frame.shape[:2],'u1')
            cv2.fillPoly(prior,[np.rint(clip['lip'][at]).astype('i4')],1)
        split=int(rec['split']=='validation')
        keys[split].add(rec['file'].split('-')[0])
        (val if split else train).append((frame,stroke_mask(rec),prior))
    if keys[0]&keys[1]:raise ValueError('source leakage')
    return train,val

def dataset(root,split,limit=2048):
    records=read_json(root/'manifest.json')
    arrays=[]
    pool=[r for r in records['rows'] if r['split']==split]
    total=len(pool)*records['frames']
    if not total:return []
    ids=np.linspace(0,total-1,min(total,limit),dtype=int)
    for i,row in enumerate(pool):
        take=ids[(ids//records['frames'])==i]%records['frames']
        if len(take)==0:continue
        with np.load(root/row['file']) as d:
            rgb,labels=d['rgb'],d['mask']
            for j in take:
                x,m=rgb[j],labels[j]
                if x.shape[1]>264:
                    x=cv2.resize(x,(W,H),interpolation=cv2.INTER_AREA)
                    m=cv2.resize(m,(W,H),interpolation=cv2.INTER_NEAREST)
                arrays.append((x.copy(),m.copy(),(m>=2).astype('u1')))
    return arrays

def tensors(rows,device):
    x=[];y=[]
    for frame,m,prior in rows:
        rgb=cv2.resize(frame,(W,H),interpolation=cv2.INTER_AREA)
        pri=cv2.resize(prior.astype('f'),(W,H))
        x.append(np.dstack([rgb.astype('f')/255,pri]))
        y.append(cv2.resize(m,(W,H),interpolation=cv2.INTER_NEAREST))
    a=torch.as_tensor(np.stack(x),device=device).permute(0,3,1,2)
    b=torch.as_tensor(np.stack(y),device=device,dtype=torch.long)
    b[b==7]=255
    return a,b

def conv(i,o):
    return nn.Sequential(nn.Conv2d(i,o,3,1,1,bias=False),nn.BatchNorm2d(o),nn.SiLU(),
                         nn.Conv2d(o,o,3,1,1,bias=False),nn.BatchNorm2d(o),nn.SiLU())

class Seg(nn.Module):
    def __init__(self):
        super().__init__()
        self.c1=conv(4,12)
        self.c2=conv(12,24)
        self.c3=conv(24,40)
        self.c4=conv(40,56)
        self.d1=conv(96,40)
        self.d2=conv(64,24)
        self.d3=conv(36,16)
        self.head=nn.Conv2d(16,7,1)
    def forward(self,x):
        down=lambda x:F.avg_pool2d(x,2)
        cat=lambda hi,lo:torch.cat([hi,F.interpolate(lo,scale_factor=2,mode='bilinear',align_corners=False)],1)
        a=self.c1(x*2-1)
        b=self.c2(down(a))
        c=self.c3(down(b))
        d=self.c4(down(c))
        u=self.d1(cat(c,d))
        v=self.d2(cat(b,u))
        return self.head(self.d3(cat(a,v)))

def sample(data,n):
    x,y=data
    ids=torch.randint(len(x),(n,),device=x.device)
    return x[ids],y[ids]

def augment(x,y):
    device=x.device
    n=len(x)
    u=lambda *size:torch.rand(*size,device=device)
    affine=torch.eye(2,3,device=device).repeat(n,1,1)
    affine[:,0,0]=torch.sign(u(n)-.5)*(.90+.30*u(n))
    affine[:,1,1]=.90+.24*u(n)
    affine[:,0,1]=.08*u(n)-.04
    affine[:,:,2]=.16*u(n,2)-.08
    grid=F.affine_grid(affine,x.shape,align_corners=False)
    x=F.grid_sample(x,grid,align_corners=False,padding_mode='border')
    y=F.grid_sample(y.float()[:,None]+1,grid,mode='nearest',align_corners=False)[:,0].long()-1
    y[y<0]=255
    rgb=x[:,:3]
    alt=F.avg_pool2d(rgb,5,1,2)
    rgb=rgb+(alt-rgb)*u(n,1,1,1)*.8
    rgb=(rgb+.0001).pow(.66+.8*u(n,1,1,1))*(.7+.65*u(n,1,1,1))*(.89+.22*u(n,3,1,1))
    rgb=rgb+.027*torch.randn_like(rgb)
    p=x[:,3:]
    # Approximate uncertain measured lip edges without using target class IDs as input.
    d=F.max_pool2d(p,5,1,2);e=-F.max_pool2d(-p,5,1,2)
    a=u(n,1,1,1)
    p=F.avg_pool2d(e+a*(d-e),3,1,1)
    p=p*(u(n,1,1,1)>.08)
    return torch.cat([rgb.clamp(0,1),p],1),y

@torch.no_grad()
def evaluate(net,data):
    matrix=np.zeros((7,7),'int64')
    for xx,yy in zip(data[0].split(24),data[1].split(24)):
        labels=net(xx).argmax(1)
        keep=yy!=255
        ids=(yy[keep]*7+labels[keep]).cpu().numpy()
        matrix+=np.bincount(ids,minlength=49).reshape(7,7)
    hit=matrix.diagonal()
    den=matrix.sum(1)+matrix.sum(0)-hit
    return dict(confusion=matrix.tolist(),accuracy=float(hit.sum()/matrix.sum()),iou=[
          None if not matrix[i].sum() else round(float(hit[i]/den[i]),4) for i in range(7)])

def train(synth,labels,output,steps=680,edits=None,extra=None,augment_set=None):
    import onnxruntime as ort
    if output.exists() and any(output.iterdir()):raise ValueError('请选用空的输出目录')
    if steps<1:raise ValueError('steps')
    output.mkdir(exist_ok=True,parents=True)
    torch.manual_seed(84)
    torch.set_num_threads(2)
    dev='cuda' if torch.cuda.is_available() else 'cpu'
    real,holdout=load_real(labels)
    if extra:
        with np.load(extra,allow_pickle=False) as r:
            real+=list(zip(r['rgb'],r['strokes'],r['prior']))
    if edits:
        from .annotate import reviewed
        real+=reviewed(edits)
    train_rows=dataset(synth,'train')
    if augment_set:
        if augment_set.resolve()==synth.resolve():raise ValueError('已包含基础训练集')
        used={r['seed'] for r in read_json(synth/'manifest.json')['rows'] if r['split']=='val'}
        if any(r['seed'] in used for r in read_json(augment_set/'manifest.json')['rows'] if r['split']=='train'):
            raise ValueError('附加训练数据和基础验证集包含相同种子，请换种子生成')
        train_rows+=dataset(augment_set,'train',limit=1024)
    tr=tensors(train_rows,dev)
    va=tensors(dataset(synth,'val'),dev)
    real_train=tensors(real,dev)
    real_val=tensors(holdout,dev)
    print('frames',dev,len(tr[0]),len(va[0]),len(real),len(holdout),flush=True)
    model=Seg().to(dev,memory_format=torch.channels_last)
    opt=torch.optim.AdamW(model.parameters(),lr=.0025,weight_decay=.013)
    sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.00009)
    weights=torch.tensor([.22,.6,1,1.65,2.1,2.8,1.],device=dev)
    start=time.time()
    report={'params':sum(q.numel() for q in model.parameters()),'steps':steps,'device':dev,'train':len(tr[0]),
            'val':len(va[0]),'realTrain':len(real),'realVal':len(holdout),'labels':NAMES[:7]}
    for i in range(steps):
        a,b=sample(tr,12)
        c,d=sample(real_train,6)
        x,y=augment(torch.cat([a,c]),torch.cat([b,d]))
        opt.zero_grad(set_to_none=True)
        with torch.autocast('cuda',enabled=dev=='cuda',dtype=torch.bfloat16):
            pred=model(x.contiguous(memory_format=torch.channels_last))
            dense=F.cross_entropy(pred[:12],y[:12],weight=weights,ignore_index=255)
            # 8 denotes enamel on either row, without a jaw assignment.
            y2=y[12:]
            unsure=y2==8
            sparse=F.cross_entropy(pred[12:],y2.masked_fill(unsure,255),weight=weights,ignore_index=255,reduction='sum')
            enamel=(torch.logsumexp(pred[12:].float(),1)-torch.logsumexp(pred[12:,2:4].float(),1))
            sparse=sparse+1.6*(enamel*unsure).sum()
            partial=sparse/(y[12:]!=255).sum().clamp(min=1)
            loss=dense+.52*partial
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(),3.)
        opt.step()
        sched.step()
        if i%60==0 or i+1==steps:print(i+1,round(loss.item(),5),round(time.time()-start,1),flush=True)
    model.eval()
    report['synthetic']=evaluate(model,va)
    report['sparse']=evaluate(model,real_val)
    model=model.cpu()
    inp=real_val[0][:1].cpu()
    path=output/'oral-seg.onnx'
    torch.onnx.export(model,inp,str(path),input_names=['image'],output_names=['logits'],opset_version=17,dynamo=False)
    options=ort.SessionOptions();options.intra_op_num_threads=2
    sess=ort.InferenceSession(str(path),sess_options=options,providers=['CPUExecutionProvider'])
    out=sess.run(None,{'image':inp.numpy()})[0]
    err=float(np.max(abs(out-model(inp).detach().numpy())))
    assert np.isfinite(err) and err<.003
    report.update(onnxMaxDiff=err,elapsed=time.time()-start,sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    print(report['synthetic']['iou'],report['sparse']['iou'],flush=True)
    write_json(output/'report.json',report)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    for name in ('synth','labels','output'):p.add_argument(name,type=Path)
    p.add_argument('--steps',type=int,default=680)
    p.add_argument('--edits',type=Path)
    p.add_argument('--extra',type=Path)
    p.add_argument('--augment-set',type=Path)
    train(**vars(p.parse_args()))
