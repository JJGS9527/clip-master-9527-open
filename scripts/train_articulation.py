"""Train spare oral motion at matched aperture. No identity or pixels at inference."""
import argparse
import hashlib
import json
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from torch import nn
import torch.nn.functional as F

from articulation_features import basis,SAMPLES,windows

NAMES = ['enamel','visibleTongue','tongueElevation','cheekSpread','cheekHeight']
SCALE = np.array([.17,.085,.075,.015,.022],np.float32)


def split(actor):
    if actor.startswith('eval'):return 'chinese'
    if actor in ('raw9','raw17','raw19','raw24'):return 'near'
    if actor in ('crema1012','crema1013','grids2'):return 'test'
    if actor.startswith(('crema','grids1')) or actor in ('raw2','raw3','raw6','raw11','Ying','Chengxi','Tao'):
        return 'train'
    raise ValueError('unknown source '+actor)


class Spectrum(nn.Module):
    def __init__(self):
        super().__init__()
        self.conv = nn.Sequential(
            nn.Conv1d(32,56,3,padding=1),nn.BatchNorm1d(56),nn.SiLU(),
            nn.Conv1d(56,64,5,padding=2,stride=2),nn.BatchNorm1d(64),nn.SiLU(),
            nn.Conv1d(64,64,3,padding=1),nn.BatchNorm1d(64),nn.SiLU(),
            nn.Conv1d(64,48,5,padding=2,stride=2),nn.BatchNorm1d(48),nn.SiLU())
        self.decode = nn.Sequential(nn.Flatten(),nn.Dropout(.22),nn.Linear(288,64),nn.SiLU(),nn.Linear(64,5))

    def forward(self,x):
        # Relative spectrum preserves fricatives and removes recording gain.
        log = x-x.mean((1,2),keepdim=True)
        return self.decode(self.conv((log*.24).transpose(1,2)))


class Playback(nn.Module):
    def __init__(self,net):
        super().__init__()
        k,m = basis()
        self.register_buffer('kernel',torch.tensor(k[:,None,:]))
        self.register_buffer('mel',torch.tensor(m))
        self.net = net

    def forward(self,pcm):
        # Windowed DFT as a fixed convolution. No external signal-processing
        # dependency and no running normalization state in the editor.
        a,b = F.conv1d(pcm[:,None],self.kernel,stride=160).chunk(2,1)
        x = torch.log((a.square()+b.square()).transpose(1,2)@self.mel+1e-6)
        energy = pcm[:,1400:3000].square().mean(1,keepdim=True)
        gate = (energy.sqrt()*145).clamp(0,1)
        return torch.tanh(self.net(x)*1.45)*gate


def load(root,review,phase):
    grouped={}
    records=[]
    for path in sorted((root/'features').glob('*.npz')):
        with np.load(path,allow_pickle=False) as data:
            name = data['actor'].item()
            if split(name)!=phase:continue
            valid = np.flatnonzero(data['valid'])
            if len(valid)<6:continue
            grouped.setdefault(name,[]).append((path.name,valid,data['gap'][valid],data['spec'][valid],
                                                 data['target'][valid],data['width'][valid]))
            records.append(dict(source=path.stem,sha256=data['source'].item(),frames=len(data['valid']),
                                valid=len(valid),medianWidth=round(float(np.median(data['width'])),1)))
    rng = np.random.default_rng(1800)
    all_x,all_y,all_g,all_w,reviewed,files=[],[],[],[],[],[]
    idx={}
    cursor=0
    for actor,clips in grouped.items():
        y = np.concatenate([clip[4] for clip in clips])
        g = np.concatenate([clip[2] for clip in clips])
        raw = y.copy()
        marks = np.full_like(y,np.nan)
        pos = 0
        for file,frames,_,x,_,width in clips:
            all_x.append(x)
            all_w.append(width)
            for j,frame in enumerate(frames):
                files.append((file,int(frame)))
                if (file,int(frame)) not in review:continue
                row = review[file,int(frame)]
                marks[pos+j,:2] = row
                if phase=='train':
                    if np.isfinite(row[0]):
                        y[pos+j,0] = .25*y[pos+j,0]+.75*[0,.19,.59][int(row[0])]
                    if np.isfinite(row[1]):
                        y[pos+j,1] = .20*y[pos+j,1]+.80*[0,.105,.28][int(row[1])]
            pos += len(frames)
        # The baseline for each articulation is local in aperture and
        # speaker. Evaluation does not feed back into the learned mapping.
        order = np.argsort(g)
        near = order[np.clip(np.arange(len(g))[:,None]+np.arange(-35,36),0,len(g)-1)]
        reference = np.empty_like(y)
        counts = np.isfinite(y[near]).sum(1)
        reference[order] = np.nansum(y[near],1)/np.maximum(counts,1)
        norm = ((y-reference)/SCALE).clip(-2.3,2.3)
        reviewed.append(marks)
        all_y.append(np.column_stack([norm,raw]))
        all_g.append(g)
        idx[actor]=np.arange(cursor,cursor+len(g))
        cursor+=len(g)
    x,y,g,width,marks=map(np.concatenate,(all_x,all_y,all_g,all_w,reviewed))
    pairs=[]
    # Only pairs from the same person's same clip, or from separate takes
    # of that person. A minimum separation rejects near-duplicate frames.
    for actor,ids in idx.items():
        cand = ids[np.argsort(g[ids])]
        first = np.repeat(cand,8)
        second = cand[np.clip(np.repeat(np.arange(len(cand)),8)+rng.integers(-42,43,len(first)),0,len(cand)-1)]
        match = (np.abs(g[first]-g[second])<=.01)&(abs(first-second)>9)
        pairs.append(np.column_stack([first[match],second[match]]))
    pairs = np.unique(np.sort(np.concatenate(pairs),axis=1),axis=0)
    return dict(records=records,x=x,norm=y[:,:5],label=y[:,5:],gap=g,width=width,pairs=pairs,
                marks=marks,files=files,actors=idx)


def add_review_pairs(data,rows):
    """Oversample explicit same-speaker, near-equal-gap contrasts from training only."""
    index = {f:i for i,f in enumerate(data['files'])}
    pairs = []
    if len(rows)%2: raise ValueError('expected frame pairs')
    for a,b in zip(rows[::2],rows[1::2]):
        if a['split']!=b['split']: raise ValueError('mismatched split')
        if a['split']!='train': continue
        actors = [v['file'].split('-')[0] for v in (a,b)]
        if actors[0]!=actors[1] or split(actors[0])!='train':
            raise ValueError('wrong speaker or partition')
        i,j = (index.get((r['file'],r['frame'])) for r in (a,b))
        if i is None or j is None: continue
        if abs(data['gap'][i]-data['gap'][j])>.01: continue
        diff = data['marks'][i]-data['marks'][j]
        if np.any(np.abs(diff)>.5):pairs.append((i,j))
    if pairs:
        data['pairs'] = np.unique(np.sort(np.vstack([data['pairs'],pairs]),axis=1),axis=0)
    return len(pairs)


def fit(d,device,steps,rank):
    torch.manual_seed(402)
    net = Spectrum().to(device)
    optim = torch.optim.AdamW(net.parameters(),lr=.0024,weight_decay=.018)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(optim,steps,eta_min=.00018)
    def to(x):
        return torch.as_tensor(x,device=device,dtype=torch.float32)
    x,y = to(d['x']),to(d['norm'])
    seen = torch.isfinite(y)
    manual = to(np.isfinite(d['marks']))
    mass = .5+.5*to(np.clip(d['width']/105,0,1))
    pairs = torch.as_tensor(d['pairs'],device=device,dtype=torch.long)
    # Give graded frame labels explicit weight without treating ambiguous
    # tongue positions as observed.
    confidence = seen*mass[:,None]*(1+4*manual)
    confidence[:,2]*=.6
    prob = (1+3*manual.sum(1)).index_select(0,pairs[:,0])+(1+3*manual.sum(1)).index_select(0,pairs[:,1])
    draws = torch.multinomial(prob,steps*80,replacement=True).view(steps,80)
    log = []
    for i in range(steps):
        a,b = pairs[draws[i]].T
        inputs=x[torch.cat([a,b])]
        inputs=inputs+.28*torch.randn_like(inputs[:,:1,:])
        predicted = net(inputs)
        est,other = predicted.chunk(2)
        truth = torch.nan_to_num(y[torch.cat([a,b])])
        weights = confidence[torch.cat([a,b])]
        base = (F.smooth_l1_loss(predicted,truth,beta=.55,reduction='none')*weights).mean()
        delta = truth[:len(a)]-truth[len(a):]
        sure = (delta.abs()>.31)*torch.minimum(confidence[a],confidence[b])
        loss = base
        if rank:
            loss = loss+.43*(F.softplus(-2.1*delta.sign()*(est-other))*sure).mean()
        optim.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(),1.)
        optim.step()
        sched.step()
        if i%120==0 or i==steps-1:
            log.append([i+1,round(float(loss.detach()),6)])
            print(rank,log[-1],flush=True)
    return net.eval(),log

def scores(d,x):
    # Rank only pairs with observable differences. Ties count as 0.5.
    i,j=d['pairs'].T
    def compare(label,eps):
        diff=label[i]-label[j]
        keep=np.isfinite(diff)&(np.abs(diff)>eps)
        direction=np.sign((x[i]-x[j])*diff)*.5+.5
        return [dict(count=int(k.sum()),accuracy=round(float(a[k].mean()),5) if k.any() else None)
                for k,a in zip(keep.T,direction.T)]
    return dict(weak=compare(d['label'],SCALE*.58),review=compare(d['marks'],.5),
                meanAbs=np.abs(x).mean(0).round(5).tolist())


def train(args):
    torch.set_num_threads(2)
    torch.manual_seed(42)
    dev=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    rows=json.loads(args.review.read_text('utf8'))
    annotations={(a['file'],a['frame']):[v if v is not None else np.nan for v in [a['enamel'],a['tongue']]] for a in rows}
    if any((split(a['file'].split('-')[0])=='train')!=(a['split']=='train') for a in rows):
        raise ValueError('review split does not match source')
    data={k:load(args.root,annotations,k) for k in ('train','test','near','chinese')}
    paired = add_review_pairs(data['train'],rows) if args.paired_review else 0
    print('direct reviewed contrasts',paired,flush=True)
    train_ids={f['sha256'] for f in data['train']['records']}
    seen=set()
    for phase,d in data.items():
        if phase!='train' and any(f['sha256'] in train_ids for f in d['records']):
            raise ValueError('overlapping evaluation video')
        if seen.intersection(d['actors']):raise ValueError('actor or clip ID leakage')
        seen.update(d['actors'])
    report=dict(order=NAMES,steps=args.steps,splits={},reviewPairs=paired,reviewHash=hashlib.sha256(args.review.read_bytes()).hexdigest())
    for name,d in data.items():
        row=dict(sources=d['records'],frames=len(d['gap']),pairs=len(d['pairs']),actors=list(d['actors']))
        report['splits'][name]=row
        print(name,len(row['sources']),row['frames'],row['pairs'],flush=True)
    models=[]
    for rank in [False,True]:
        model,log=fit(data['train'],dev,args.steps,rank)
        key='ranked' if rank else 'point'
        report[key]=log
        for phase,d in data.items():
            with torch.no_grad():
                x=torch.as_tensor(d['x'],device=dev)
                pred=torch.cat([model(a) for a in x.split(256)]).cpu().numpy()
            report['splits'][phase][key]=scores(d,pred)
            print(phase,key,[a['accuracy'] for a in report['splits'][phase][key]['weak']],flush=True)
            np.save(args.root/(phase+'-'+key+'.npy'),pred)
        models.append(model)
    # Keep the no-ranking control as a separate checkpoint for comparison.
    for name,net in zip(('point','ranked'),models):
        model=Playback(net.cpu().eval()).eval()
        wave=windows(np.random.default_rng(630).normal(0,.08,12000).astype('f'),10)
        example=torch.tensor(wave[3:7].copy())
        path=args.root/(name+'.onnx')
        torch.onnx.export(model,example,str(path),input_names=['pcm'],output_names=['residual'],opset_version=17,dynamo=False)
        opt=ort.SessionOptions()
        opt.intra_op_num_threads=2
        opt.inter_op_num_threads=1
        sess=ort.InferenceSession(str(path),sess_options=opt,providers=['CPUExecutionProvider'])
        run=lambda a:sess.run(None,{'pcm':a})[0]
        out=run(example.numpy())
        with torch.no_grad():
            err=float(abs(out-model(example).numpy()).max())
        seam=float(abs(run(wave[:4])[-1]-out[0]).max())
        silent=float(abs(run(wave[:4]*0)).max())
        if not np.isfinite(out).all() or err>.0001 or seam>.00001 or silent!=0:
            raise ValueError((err,seam,silent))
        report[name+'Export']=dict(path=path.name,sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
             params=sum(q.numel() for q in net.parameters()),seam=seam,silence=silent,maxError=err)
        print(report[name+'Export'],flush=True)
    (args.root/'train.json').write_text(json.dumps(report,indent=2,allow_nan=False),'utf8')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('review',type=Path)
    parser.add_argument('--paired-review',action='store_true')
    parser.add_argument('--steps',type=int,default=880)
    train(parser.parse_args())
