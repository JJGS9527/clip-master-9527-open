"""Reference-conditioned direct lower-face video synthesis.

Input controls are sampled at 30 Hz. Six control rows produce four adjacent
RGB frames (the last frame overlaps the next 100 ms packet). Every output has
one control on either side. Neither original speech nor recurrent state is
required in the editor.
"""
import argparse
import hashlib
import json
import time
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
import torch
from torch import nn
import torch.nn.functional as F

from speaker_detail import UP, LO

W, H = 192, 144


def registered(video, pts, start, gap):
    """Remove rigid motion and register inner lip contours without changing
    aperture. Outside the lips the displacement decays to zero."""
    u = (np.arange(W)+.5-96)/70
    v = (np.arange(H)[:, None]+.5-46)/70
    shape = np.maximum(0., 1-4*u*u)**.65
    fade = np.clip((.62-abs(u))/.18, 0, 1)
    cap = cv2.VideoCapture(str(video))
    cap.set(1, start)
    frames = []
    try:
        for p,g in zip(pts,gap):
            ok,im = cap.read()
            if not ok:
                raise ValueError('读不到连续的下半脸画面')
            axis = p[308]-p[78]
            mat = np.stack([axis,axis[::-1]*[-1,1]],1)
            center = (p[78]+p[308])*.5
            xy = (p-center)@mat/max(1,axis@axis)
            def edge(ids):
                return np.interp(u,np.maximum.accumulate(xy[ids,0]),xy[ids,1])
            a,b = edge(UP),edge(LO)
            top,bot = -.28*g*shape,.72*g*shape
            t = np.clip((v-top)/np.maximum(.002,bot-top),0,1)
            dist = np.maximum(0,np.maximum(top-v,v-bot))
            y = v+fade*np.clip((1-t)*(a-top)+t*(b-bot),-.18,.18)*np.clip(1-dist/.38,0,1)**2
            grid = np.stack([np.broadcast_to(u,y.shape),y],2)@mat.T+center
            frames.append(cv2.remap(im,grid.astype(np.float32),None,cv2.INTER_CUBIC,
                                    borderMode=cv2.BORDER_REFLECT_101)[:,:,::-1])
    finally:
        cap.release()
    return np.stack(frames)


def pack(video, pts, offset, data):
    x,_,_,shots,ok = data
    x = x.detach().cpu().numpy()
    sound = x[:,1:].reshape(-1,7,5)[:,3]
    z = np.column_stack([x[:,0],sound[:,[1,3,4]]]).astype(np.float32)
    good = np.asarray(ok)&(z[:,0]<.49)
    # Do not construct sequences across a cut or a tracker dropout.
    ids = np.where((np.convolve(good.astype(int),np.ones(5),'valid')==5)&(shots[4:]==shots[:-4]))[0]
    if len(ids)<5:
        raise ValueError('没有足够的连续五帧，请使用稳定的单人近景')
    raw = registered(video,pts,offset,z[:,0])
    axis = pts[:,308]-pts[:,78]
    width = np.linalg.norm(axis,axis=1)
    gray = [cv2.resize(cv2.cvtColor(im,cv2.COLOR_RGB2GRAY),(96,72),interpolation=cv2.INTER_AREA) for im in raw]
    flow = np.zeros((len(raw),72,96,4),np.float32)
    def solve(a,b):
        return cv2.calcOpticalFlowFarneback(a,b,None,.5,2,11,3,5,1.1,0)
    for i in range(1,len(raw)):
        if good[i] and good[i-1] and shots[i]==shots[i-1]:
            flow[i,:,:,:2] = solve(gray[i],gray[i-1])
            flow[i-1,:,:,2:] = solve(gray[i-1],gray[i])
    return dict(raw=raw,z=z,windows=ids,flow=flow.clip(-5,5).astype(np.float16),
                valid=np.flatnonzero(good),width=np.float32(np.median(width)))


def save_source(path, video, pts, offset, data):
    d = pack(video,pts,offset,data)
    print('registered',len(d['windows']),'windows, mouth width',d['width'],flush=True)
    np.savez(path,**d)

def progress(n, msg):
    print('KB_PROGRESS',n,msg,flush=True)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def grid(h,w):
    y,x = torch.meshgrid(torch.arange(h),torch.arange(w),indexing='ij')
    return torch.stack([(x+.5)*(2/w)-1,(y+.5)*(2/h)-1],2)[None]


def sample(x, base, f):
    return F.grid_sample(x,base+f.permute(0,2,3,1),align_corners=False,padding_mode='border')


def up(x,k=2.):
    return F.interpolate(x,scale_factor=k,mode='bilinear',align_corners=False)


def conv(a,b,s=1):
    return nn.Sequential(nn.Conv2d(a,b,3,s,1),nn.LeakyReLU(.12))


class Synth(nn.Module):
    """Each output receives flow-aligned features from both neighbours."""
    def __init__(self):
        super().__init__()
        self.register_buffer('coords',grid(36,48))
        self.register_buffer('sizes',torch.tensor([[.03,.125,.225,.34]]))
        self.register_buffer('units',torch.tensor([2/96,2/72])[None,:,None,None])
        self.encode = nn.Sequential(conv(9,16),conv(16,16))
        self.align = nn.Sequential(conv(48,16),nn.Conv2d(16,4,3,1,1))
        self.merge = conv(48,20)
        self.context = nn.Sequential(conv(20,28,2),conv(28,32),conv(32,24))
        self.decoder = nn.Sequential(conv(44,28),conv(28,24),nn.Conv2d(24,3*16,1),nn.PixelShuffle(4))

    def forward(self,z,bank):
        b,t,_ = z.shape
        # Build an aperture-matched reference for each instant, then align
        # adjacent features into the coordinate system of the target frame.
        ctl = z.reshape(-1,4)
        w = torch.softmax(-((ctl[:,:1]-self.sizes)*14)**2,1)
        rgb = (w@bank).reshape(-1,3,H,W)
        features = self.encode(torch.cat([F.avg_pool2d(rgb,4)-.4,
            ctl[:,:,None,None].expand(-1,-1,36,48),self.coords.permute(0,3,1,2).expand(b*t,-1,-1,-1)],1))
        def steps(x,i):
            return x.reshape(b,t,*x.shape[1:])[:,i:i+t-2].flatten(0,1)
        a,c,d = (steps(features,i) for i in (0,1,2))
        motion = self.align(torch.cat([a,c,d],1)).tanh()*4
        left = sample(a,self.coords,motion[:,:2]*self.units)
        right = sample(d,self.coords,motion[:,2:]*self.units)
        h = self.merge(torch.cat([left,c,right],1))
        delta = self.decoder(torch.cat([h,up(self.context(h))],1))
        return steps(rgb,1)+delta*.19,motion


class Adapter(nn.Module):
    """Fit spatial colour, shadow and fine contrast, leaving motion frozen."""
    def __init__(self):
        super().__init__()
        self.rgb = nn.Parameter(torch.zeros(3,3*18*24))
        self.contrast = nn.Parameter(torch.zeros(1,1,18,24))

    def forward(self,z,x):
        g = z[:,1:-1,0].reshape(-1,1)
        v = (z[:,2:,0]-z[:,:-2,0]).reshape(-1,1)
        basis = torch.cat([torch.ones_like(g),((g-.19)*6).clamp(-1,1),(v*7).clamp(-1,1)],1)
        corr = up((basis@self.rgb).reshape(-1,3,18,24),8.)
        freq = x-F.avg_pool2d(x,5,1,2,count_include_pad=False)
        return (x+.105*corr+freq*up(self.contrast.tanh(),8.)*.55).clamp(0,1)


class Playback(nn.Module):
    def __init__(self, net, bank, adapter, visual):
        super().__init__()
        self.net = net
        self.register_buffer('bank',bank)
        self.adapter = adapter
        self.visual = visual

    def forward(self,z):
        if self.visual:
            g = z[:,:,:1]
            cue = ((g-.04)/.2).clamp(0,1)
            z = torch.cat([g,g*0,.13+.08*cue,.28+.32*cue],2)
        x,_ = self.net(z,self.bank)
        return self.adapter(z,x)


class TemporalJudge(nn.Module):
    """Training only. The first 3D convolution spans all three RGB images."""
    def __init__(self):
        super().__init__()
        sn = nn.utils.spectral_norm
        self.motion = nn.Sequential(sn(nn.Conv3d(6,20,(3,5,5),(1,2,2),(0,2,2))),nn.LeakyReLU(.2))
        self.local = nn.Sequential(sn(nn.Conv2d(20,32,4,2,1)),nn.LeakyReLU(.2),
                                   sn(nn.Conv2d(32,48,4,2,1)),nn.LeakyReLU(.2))
        self.score = sn(nn.Conv2d(48,1,3,padding=1))

    def forward(self,x):
        seq = x.reshape(-1,3,3,H,W).transpose(1,2)[:,:,:,16:120,24:168]
        centered = seq-seq.mean(2,keepdim=True)
        a = self.motion(torch.cat([seq-.4,centered*2],1)).squeeze(2)
        b = self.local(a)
        return self.score(b),a,b


def dataset(source,dev):
    d = {k:torch.from_numpy(source[k]).to(dev) for k in ('z','raw','flow','windows','valid')}
    d['raw'] = d['raw'].permute(0,3,1,2)
    d['flow'] = d['flow'].permute(0,3,1,2).float()
    d['width'] = float(source['width'])
    return d


def references(d):
    idx = d['valid']
    rgb = d['raw'][idx].float()/255
    crop = rgb[:,:,27:74,56:136]
    sharp = (crop-F.avg_pool2d(crop,5,1,2,count_include_pad=False)).abs().mean((1,2,3))
    light = rgb[:,:,:100,:].mean((1,2,3))
    bank,refs = [],[]
    for gap in (.03,.125,.225,.34):
        score = 1.7*sharp-(d['z'][idx,0]-gap).abs()- .2*(light-light.median()).abs()
        picks = score.topk(min(6,len(idx))).indices
        refs.append(idx[picks].cpu().tolist())
        bank.append(.55*rgb[picks[0]]+.45*rgb[picks].mean(0))
    return torch.stack(bank).flatten(1),refs


def gather(d,starts):
    ids = starts[:,None]+torch.arange(5,device=starts.device)
    center = ids[:,1:-1].flatten()
    return d['z'][ids],d['raw'][center].float()/255,d['flow'][center]


def batch(d,n):
    wins = d['windows']
    return gather(d,wins[torch.randint(len(wins),(n,),device=wins.device)])


class Loss:
    def __init__(self,dev):
        self.xy = grid(72,96).to(dev)
        self.units = torch.tensor([2/96,2/72],device=dev)[None,:,None,None]
        x,y = grid(H,W).to(dev).unbind(3)
        self.lip = torch.exp(-((x/.4)**4+((y+.29)/.27)**4))[:,None]
        self.skin = .3+torch.exp(-((x/.72)**4+((y+.11)/.85)**4))[:,None]
        self.weight = self.skin+2.4*self.lip

    def compensation(self,err,flows):
        e = F.avg_pool2d(err,2)
        prev = torch.arange(len(e),device=e.device).reshape(-1,3)[:,:2].flatten()
        back = flows[prev+1,:2]*self.units
        inv = sample(flows[prev,2:],self.xy,back)
        trust = torch.exp(-.85*(flows[prev+1,:2]+inv).square().sum(1,keepdim=True))
        return (trust*(sample(e[prev],self.xy,back)-e[prev+1]).abs()).mean()

    def __call__(self,pred,target,flows,motion=None):
        err = pred-target
        photo = (self.weight*(err.abs()+.72*err.square())).mean()
        lip = (err*self.weight)
        edge = lip.diff(dim=2).abs().mean()+lip.diff(dim=3).abs().mean()
        temporal = self.compensation(err,flows)
        accel = (err[::3]+err[2::3]-2*err[1::3]).abs().mean()
        # Dark recesses and high-contrast enamel boundaries carry extra weight.
        shadow = (self.lip*(torch.log(pred+.08)-torch.log(target+.08)).abs()).mean()
        loss = photo+.51*edge+.52*temporal+.09*accel+.24*shadow
        if motion is not None:
            label = F.avg_pool2d(flows,2)
            loss = loss+.028*F.smooth_l1_loss(motion,label,beta=.32)
        return loss


def train():
    p = argparse.ArgumentParser()
    p.add_argument('output',type=Path)
    p.add_argument('sources',nargs='+',type=Path)
    p.add_argument('--steps',type=int,default=760)
    p.add_argument('--no-judge',action='store_true')
    a = p.parse_args()
    if len(set(map(digest,a.sources)))<2:
        raise ValueError('请使用至少两名不同讲述人')
    torch.set_num_threads(3)
    torch.manual_seed(9007)
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    tic = time.monotonic()
    ds,records = [],[]
    for path in a.sources:
        with np.load(path,allow_pickle=False) as src:
            d = dataset(src,dev)
        d['bank'],refs = references(d)
        ds.append(d)
        records.append(dict(name=path.name,sha256=digest(path),refIndices=refs,
                            frames=len(d['z']),windows=len(d['windows']),width=d['width']))
    model = Synth().to(dev)
    judge = TemporalJudge().to(dev)
    loss = Loss(dev)
    optim = torch.optim.AdamW(model.parameters(),lr=.0023)
    critic = torch.optim.AdamW(judge.parameters(),lr=.00033,betas=(.5,.95))
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(optim,a.steps,eta_min=.00016)
    history = []
    adversarial = 0
    if dev.type=='cuda':
        torch.backends.cudnn.allow_tf32 = True
    for step in range(a.steps):
        bank = ds[step%len(ds)]
        z,y,flow = batch(bank,4)
        if (step//len(ds))%3==1:
            cue = ((z[:,:,0]-.04)/.2).clamp(0,1)
            z[:,:,1] = 0
            z[:,:,2] = .13+.08*cue
            z[:,:,3] = .28+.32*cue
        z = z+.004*torch.randn_like(z[:,:1])
        x,motion = model(z,bank['bank'])
        x = x.clamp(0,1)
        obj = loss(x,y,flow,motion)
        if step>=100 and not a.no_judge:
            # Hinge objective and paired feature matching. A low adversarial
            # weight keeps the discriminator from hallucinating extra teeth.
            judge.train().requires_grad_(True)
            critic.zero_grad(set_to_none=True)
            real,fake = judge(torch.cat([y,x.detach()]))[0].chunk(2)
            disc = F.relu(1-real).mean()+F.relu(1+fake).mean()
            disc.backward()
            critic.step()
            judge.eval().requires_grad_(False)
            score,f1,f2 = judge(torch.cat([y,x]))
            adv = -score.chunk(2)[1].mean()
            match = sum((a-b).abs().mean() for a,b in [f1.chunk(2),f2.chunk(2)])
            obj = obj+.0028*adv+.04*match
            adversarial += 1
        optim.zero_grad(set_to_none=True)
        obj.backward()
        nn.utils.clip_grad_norm_(model.parameters(),2.)
        optim.step()
        sched.step()
        if step%80==0 or step==a.steps-1:
            row=dict(step=step+1,loss=float(obj.detach()),discriminator=float(disc.detach()) if adversarial else None,
                     seconds=round(time.monotonic()-tic,2))
            history.append(row)
            print(row,flush=True)
    if not torch.isfinite(obj):
        raise ValueError('训练数值异常')
    a.output.parent.mkdir(exist_ok=True,parents=True)
    np.savez(a.output,version=1,**{k:v.cpu().numpy() for k,v in model.state_dict().items()})
    report = dict(sha256=digest(a.output),sources=records,steps=a.steps,judgeSteps=adversarial,log=history,
                  parameters=sum(p.numel() for p in model.parameters()),
                  judgeParams=sum(p.numel() for p in judge.parameters()),device=str(dev))
    a.output.with_suffix('.json').write_text(json.dumps(report,indent=2),'utf8')



def load_model(path,dev):
    if not path.is_file() or path.stat().st_size>2000000:
        raise ValueError('请检查下半脸连续生成基础模型')
    net = Synth()
    with np.load(path,allow_pickle=False) as state:
        if state['version'].item()!=1:
            raise ValueError('下半脸基础模型版本不匹配')
        tensors = {k:torch.from_numpy(state[k]) for k in net.state_dict()}
        if not all(torch.isfinite(x).all() for x in tensors.values()):
            raise ValueError('下半脸模型数值无效')
        net.load_state_dict(tensors)
    return net.eval().requires_grad_(False).to(dev)


def fit(net,bank,d,dev):
    adapter = Adapter().to(dev)
    criterion = Loss(dev)
    optim = torch.optim.AdamW(adapter.parameters(),lr=.037)
    torch.manual_seed(41260)
    # Sample a fixed set of real trajectories, then reuse frozen features.
    wins = d['windows']
    order = wins[torch.randperm(len(wins),device=dev)[:112]]
    z,raw,flow = gather(d,order)
    with torch.no_grad():
        frozen = torch.cat([net(piece,bank)[0] for piece in z.split(5)])
    for step in range(60):
        idx = torch.randint(len(order),(4,),device=dev)
        sel = (idx[:,None]*3+torch.arange(3,device=dev)).flatten()
        predicted = adapter(z[idx],frozen[sel])
        obj = criterion(predicted,raw[sel],flow[sel])+.004*adapter.rgb.square().mean()
        optim.zero_grad(set_to_none=True)
        obj.backward()
        optim.step()
        if step==40:
            optim.param_groups[0]['lr'] = .009
    return adapter.eval()


@torch.no_grad()
def evaluate(play,d):
    dev = d['z'].device
    loss = Loss(dev)
    z,target,flow = gather(d,d['windows'][:80])
    # Compare on the exact same target pixels. No evaluation frame in bank.
    def infer(seq):
        return torch.cat([play(b) for b in seq.split(5)])
    x = infer(z)
    solo = z[:,2:3,:].expand(-1,5,-1)
    repeat = infer(solo)[1::3]
    gap = z[:,1:-1,0].reshape(-1,1)
    w = torch.softmax(-((gap-play.net.sizes)*14)**2,1)
    ref = (w@play.bank).reshape(-1,3,H,W)
    def region_score(err):
        mouth = err[:,:,28:75,55:137]
        chin = err[:,:,80:117,56:136]
        return dict(rgbPSNR=-10*float(torch.log10(err.square().mean().clamp(min=1e-9))),
                    lipsPSNR=-10*float(torch.log10(mouth.square().mean().clamp(min=1e-9))),
                    lipEdgeMAE=float(mouth.diff(dim=2).abs().mean()+mouth.diff(dim=3).abs().mean()),
                    chinMAE=float(chin.abs().mean()))
    def score(err):
        return dict(**region_score(err[1::3]),warpMAE=float(loss.compensation(err,flow)),
                    deltaMAE=float((err[1::3]-err[::3]).abs().mean()))
    return dict(windows=len(z),atlas=score(ref-target),generated=score(x-target),
                repeated=region_score(repeat-target[1::3]),
                neighbourEffect=float((repeat-x[1::3]).abs().mean()))


def export(play,demo,path,gains=None):
    play = play.cpu().eval()
    z = demo.cpu().contiguous()
    extra = () if gains is None else (torch.tensor(gains).reshape(1,8),)
    names = ['controls','parts'] if extra else ['controls']
    torch.onnx.export(play,(z,*extra),str(path),opset_version=17,input_names=names,
                      output_names=['frames'],dynamo=False)
    opt = ort.SessionOptions()
    opt.intra_op_num_threads = 2
    opt.inter_op_num_threads = 1
    sess = ort.InferenceSession(str(path),sess_options=opt,providers=['CPUExecutionProvider'])
    def run(x):
        feed = {k:v.numpy() for k,v in zip(names,(x,*extra))}
        return sess.run(None,feed)[0]
    with torch.no_grad():
        a = run(z)
        diff = float(np.abs(a-play(z,*extra).numpy()).max())
        # Shared boundary controls must give identical endpoint images even
        # if the rest of the next packet is entirely different.
        b = run(torch.cat([z[:,3:],z[:,:3]],1))
        seam = float(np.abs(a[-1]-b[0]).max())
    if not np.isfinite(a).all() or a.shape!=(4,3,H,W) or diff>.0001 or seam>.0001:
        raise ValueError('下半脸推理与连续帧校验失败')
    times = []
    for _ in range(25):
        now = time.perf_counter()
        run(z)
        times.append(1000*(time.perf_counter()-now))
    return dict(sha256=digest(path),bytes=path.stat().st_size,onnxMaxError=diff,seamMaxError=seam,
                cpuBatch4MsP50P95=np.percentile(times[5:],[50,95]).tolist())


def fit_sequence(args,train,test,train_pts,test_pts):
    tic = time.monotonic()
    dev = train[0].device
    progress(91,'提取本人下半脸高清参考图和双向光流')
    tr = dataset(pack(args.video,train_pts,args.start,train),dev)
    va = dataset(pack(args.video,test_pts,0,test),dev)
    if len(tr['windows'])<20:
        raise ValueError('下半脸连续画面太少，需连续稳定的单人口播')
    net = load_model(args.face_base,dev)
    bank,refs = references(tr)
    progress(94,'拟合口腔阴影、唇缘和下半脸连续像素')
    adapter = fit(net,bank,tr,dev)
    play = Playback(net,bank,adapter,args.visual_only)
    report = dict(version=1,shape=[4,3,H,W],baseSHA256=digest(args.face_base),
                  trainingWindows=len(tr['windows']),width=tr['width'],visualOnly=args.visual_only,
                  references=[[i+args.start for i in group] for group in refs],
                  adapterParams=sum(p.numel() for p in adapter.parameters()),validation=evaluate(play,va))
    with torch.no_grad():
        z,real,_ = gather(va,va['windows'][::max(1,len(va['windows'])//6)][:6])
        pixels = play(z).reshape(-1,3,H,W)
        panel = torch.cat([real[1::3],pixels[::3],pixels[1::3],pixels[2::3]],3)
        img = panel.permute(0,2,3,1).reshape(-1,W*4,3).cpu().numpy()
        cv2.imencode('.png',np.uint8(img[:,:,::-1]*255))[1].tofile(str(args.work/'lower-rgb.png'))
        demo = tr['z'][:6].unsqueeze(0)
    if args.compare_face:
        other = load_model(args.compare_face,dev)
        ref = Playback(other,bank,fit(other,bank,tr,dev),args.visual_only)
        report['noJudge'] = evaluate(ref,va)
    gains = None
    if args.parts_base:
        from face_parts import personalize
        play,report['parts'] = personalize(play,tr,va,args)
        gains = report['parts']['gains']
    progress(97,'验证连续输出、跳转和推理精度')
    report.update(export(play,demo,args.out/'lower-rgb.onnx',gains))
    report.update(seconds=round(time.monotonic()-tic,3))
    (args.out/'lower-rgb.json').write_text(json.dumps(report,indent=2,allow_nan=False),'utf8')
    print('sequence',report['seconds'],report['cpuBatch4MsP50P95'],report['bytes'],flush=True)


if __name__=='__main__':
    train()
