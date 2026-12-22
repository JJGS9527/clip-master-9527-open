"""Factorized oral appearance and motion for the 30 Hz lower-face model.

Canonical texture maps are fitted per person. The four deformation heads
receive only three consecutive speech controls, never the reference pixels.
Real flow and soft visibility targets are for supervision, not inference.
"""
import argparse
import json
import time
from pathlib import Path

import cv2
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F

import face_sequence as seq

H,W = 64,160
NAMES = ['enamel','tongue','lip','cheek']
DEFAULT = [.85,.85,.78,.72,.90,.85,.84,.74]


def crop(rgb):
    return rgb[:,:,16:80,16:176]


def blur(x,k=5):
    return F.avg_pool2d(x,k,1,k//2,count_include_pad=False)


def geometry(grid,gap):
    # Measured in registered pixels, with inner lip corners at x = +/-35.
    x,y = grid.permute(0,3,1,2).split(1,1)
    x,y = x*80,y*32+2
    a = (1-(x/35).square()).clamp(min=0)**.65
    height = 70*gap*a
    top,bot = -.28*height,.72*height
    outside = torch.maximum(top-y,y-bot)
    inside = (.5-outside).clamp(0,1)*((height-.75)*.58).clamp(0,1)
    seal = ((gap-.029)*35).clamp(0,1)
    inside = inside*seal
    lip = ((40-x.abs())/7).clamp(0,1)*((12-outside)/6).clamp(0,1)
    skin = ((75-x.abs())/14).clamp(0,1)*((29-(y-3).abs())/11).clamp(0,1)
    skin = skin*((x.abs()-22)/20).clamp(0,1)
    # The canonical reference has a 0.19 aperture. Keep incisors relatively
    # rigid, move tongue with the floor and transport vermilion with each lip.
    diff = 70*(gap-.19)*a
    dy = torch.cat([.12*diff,-.48*diff,
                    (.28-((y-top)/height.clamp(min=1)).clamp(0,1))*diff,0*diff],1)
    return inside,lip*(1-inside),skin*(1-lip),dy


def labels(rgb,g):
    """Weak targets from local chroma and brightness. Dark recesses are
    allowed to remain unassigned, e.g. in the gap behind the incisors."""
    grid = seq.grid(H,W).to(rgb.device)
    inner,lip,skin,_ = geometry(grid,g)
    r,green,_ = rgb.split(1,1)
    ref = (rgb*lip).sum((2,3),keepdim=True)/lip.sum((2,3),keepdim=True).clamp(min=1)
    neutral = green/(r+.025)-ref[:,1:2]/(ref[:,:1]+.025)
    tooth = torch.sigmoid((green-.77*ref[:,1:2]-.019)*34)*torch.sigmoid((neutral-.053)*33)
    x,y = grid.permute(0,3,1,2).split(1,1)
    depth = (y*32+2)/(70*g).clamp(min=1)+.28
    tongue = torch.sigmoid((depth-.36)*15)*torch.sigmoid((.89-depth)*20)
    tongue = tongue*torch.sigmoid((.04-neutral)*30)*torch.sigmoid((r-.54*ref[:,:1])*26)
    tongue = tongue*((.35-x.abs())*10).clamp(0,1)
    red = torch.sigmoid((.066-neutral)*20)
    return torch.cat([inner*tooth,inner*(1-tooth)*tongue,lip*(.38+.62*red),skin],1)


def prepare(d):
    with torch.no_grad():
        valid = d['valid']
        rgb = crop(d['raw']).float()/255
        g = d['z'][:,0,None,None,None]
        masks = torch.cat([labels(x,c) for x,c in zip(rgb.split(48),g.split(48))])
        d['target'] = (masks*255).round().byte()
        xy = seq.grid(H,W).to(rgb.device)
        detail = rgb-blur(rgb,7)
        sharp = (detail.abs().mean(1,keepdim=True)*masks).sum((2,3))
        mass = masks.sum((2,3))
        # Use different real frames for each surface. Limit the contribution
        # of very small, blurry or overexposed patches and extreme apertures.
        quality = sharp/(12+mass)+.022*mass/(40+mass)-.085*(g.flatten()[:,None]-.19).abs()
        quality[:,:2] += .022*(mass[:,:2]/75).clamp(0,1)
        refs,tex = [],[]
        for k in range(4):
            indices = valid[quality[valid,k].topk(min(10,len(valid))).indices]
            refs.append(indices.cpu().tolist())
            dy = geometry(xy,g[indices])[3][:,k:k+1]
            delta = torch.cat([0*dy,-dy/32],1)
            # Transport each component to canonical coordinates before pooling.
            a = seq.sample(masks[indices,k:k+1],xy,delta)
            a[0] *= 5
            value = seq.sample(detail[indices],xy,delta)
            tex.append(((value*a).sum(0)/(a.sum(0)+.26)).clamp(-.19,.19))
        d['atlas'] = torch.stack(tex)
        d['refs'] = refs
        d['coverage'] = (mass[valid]>12).sum(0).cpu().tolist()


class Motion(nn.Module):
    def __init__(self):
        super().__init__()
        self.shared = nn.Sequential(nn.Linear(12,48),nn.SiLU(),nn.Linear(48,40),nn.SiLU())
        self.heads = nn.ModuleList([nn.Sequential(nn.Linear(40,12),nn.Tanh(),
            nn.Linear(12,3*8*20)) for _ in NAMES])
        self.register_buffer('grid',seq.grid(H,W))
        self.register_buffer('unit',torch.tensor([1/80,1/32])[None,None,:,None,None])

    def forward(self,z,strength,bias):
        prev,mid,nxt = [z[:,j:j+z.shape[1]-2].reshape(-1,4) for j in range(3)]
        code = self.shared(torch.cat([mid*3,(mid-prev)*8,(nxt-mid)*8],1))
        fields = torch.cat([head(code).reshape(-1,3,8,20) for head in self.heads],1)
        fields = seq.up(fields+bias,8.).reshape(-1,4,3,H,W)
        g = mid[:,:1,None,None]
        inner,lip,skin,dy = geometry(self.grid,g)
        # Front-to-back visibility. Teeth consume a fraction of the available
        # space before the tongue, and both disappear at the bilabial seal.
        tooth,tongue,rim,fold = torch.sigmoid(fields[:,:,0]).split(1,1)
        weights = torch.cat([inner*tooth,inner*(1-tooth)*tongue,
                             lip*(.45+.55*rim),skin*(.5+.5*fold)],1)
        analytic = torch.stack([0*dy,dy],2)
        offset = 2.8*torch.tanh(fields[:,:,1:3])
        flow = analytic+offset*strength.reshape(1,4,1,1,1)
        return weights,flow


class PartsNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.motion = Motion()
        # One neural compositor sees competing visibility, four independent
        # texture maps, speech motion and low-frequency skin colour together.
        self.render = nn.Sequential(seq.conv(27,24),seq.conv(24,20),nn.Conv2d(20,7,1))

    def forward(self,z,base,atlas,bias,gains):
        m,t = gains.reshape(2,4).unbind(0)
        w,f = self.motion(z,m,bias)
        n = w.shape[0]
        field = (f*self.motion.unit).reshape(-1,2,H,W)
        bank = atlas.unsqueeze(0).expand(n,-1,-1,-1,-1).reshape(-1,3,H,W)
        detail = seq.sample(bank,self.motion.grid,field).reshape(-1,4,3,H,W)
        face = crop(base)
        def small(a):
            return F.avg_pool2d(a,4)
        # Neither gains nor texture signals feed back into pose prediction.
        signals = torch.cat([small(face)-.4,small(w),small(f.flatten(1,2))*.13,
                             small((detail*w[:,:,None]).flatten(1,2))*12],1)
        tone = seq.up(self.render(signals),4.).tanh()
        a = w*t.reshape(1,4,1,1)
        b = w*m.reshape(1,4,1,1)
        texture = (detail*(a*(1+.68*tone[:,:4]))[:,:,None]).sum(1)
        # Spatially varying corrections shared at region boundaries. Preserve
        # the rest of the image, including the nose and the jaw silhouette.
        # Remove slow colour drift from the personal residual. In particular,
        # a bright incisor template should not fill a dark interdental gap.
        raw = texture+.075*tone[:,4:]*b.sum(1,keepdim=True)
        # Pretrain on the complete residual. Apply the frequency constraint
        # only with frozen shared weights during personal fitting and export.
        if self.training:
            return (base+F.pad(raw.clamp(-.16,.16),(16,16,16,64))).clamp(0,1),w,f
        detail = raw-.98*blur(raw,5)
        # Fade out new edges when they oppose a strong measured boundary.
        anchor = face-blur(face,5)
        trust = (1+28*(anchor*detail).sum(1,keepdim=True)).clamp(.2,1)
        support = (w.sum(1,keepdim=True)*4).clamp(0,1)
        delta = (.88*detail*support*trust).clamp(-.095,.095)
        x = (base+F.pad(delta,(16,16,16,64))).clamp(0,1)
        return x,w,f

def objective(model,z,base,atlas,bias,target,true,flow,gains):
    pred,w,f = model(z,base,atlas,bias,gains)
    err = crop(pred-target)
    surface = (true[:,:2].sum(1,keepdim=True)*6+3*true[:,2:3]+true[:,3:4]+.15)
    # Emphasise spatial gradients and local contrast without rewarding
    # oversharpening. All pixel terms compare against real registered frames.
    edge = err-blur(err)
    pixels = (surface*(err.abs()+1.7*edge.abs()+3*err.square())).mean()
    vis = (w-true).square().sum((0,2,3))/(true.sum((0,2,3))+10)
    # Compare the *change* of inverse warp to measured optical flow. Reject
    # disocclusions and contradictory flow with a forward/backward test.
    prev = torch.arange(len(err),device=z.device).reshape(-1,3)[:,:2].flatten()
    back = seq.up(flow[prev+1,:2])[:,:,16:80,16:176]*2
    norm = back*model.motion.unit[:,0]
    def align(a):
        return seq.sample(a,model.motion.grid,norm)
    inv = align(seq.up(flow[prev,2:])[:,:,16:80,16:176]*2)
    trust = torch.exp(-.36*(inv+back).square().sum(1,keepdim=True))
    dw = align(true[prev])*true[prev+1]*trust
    motion_err = f[prev+1]-align(f[prev].flatten(1,2)).reshape_as(f[prev])-back[:,None]
    energy = F.smooth_l1_loss(motion_err,torch.zeros_like(motion_err),reduction='none',beta=.36)
    disp = (energy*dw[:,:,None]).sum((0,2,3,4))/(dw.sum((0,2,3))+20)
    time_loss = (trust*(align(err[prev])-err[prev+1]).abs()*surface[prev+1]).mean()
    return pixels+.076*vis.sum()+.008*disp.sum()+.36*time_loss


def train():
    p = argparse.ArgumentParser()
    p.add_argument('output',type=Path)
    p.add_argument('base',type=Path)
    p.add_argument('sources',type=Path,nargs='+')
    p.add_argument('--steps',type=int,default=900)
    args = p.parse_args()
    torch.set_num_threads(3)
    torch.manual_seed(467)
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    tic = time.monotonic()
    net = seq.load_model(args.base,dev)
    records,banks = [],[]
    for path in args.sources:
        with np.load(path,allow_pickle=False) as src:
            d = seq.dataset(src,dev)
        d['bank'],_ = seq.references(d)
        prepare(d)
        record = dict(name=path.name,sha256=seq.digest(path),width=d['width'],frames=len(d['z']),
                      windows=len(d['windows']),coverage=d['coverage'],references=d['refs'])
        print(record,flush=True)
        banks.append(d)
        records.append(record)
    if len(set(r['sha256'] for r in records))!=len(records) or len(records)<2:
        raise ValueError('请用不同讲述人的独立素材')
    model = PartsNet().to(dev)
    optim = torch.optim.AdamW(model.parameters(),lr=.0038)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(optim,args.steps,eta_min=.00021)
    bias = torch.zeros((1,12,8,20),device=dev)
    gains = torch.ones(8,device=dev)
    log = []
    for step in range(args.steps):
        d = banks[step%len(banks)]
        wins = d['windows']
        starts = wins[torch.randint(len(wins),(4,),device=dev)]
        z,target,flow = seq.gather(d,starts)
        ids = (starts[:,None]+torch.arange(1,4,device=dev)).flatten()
        if (step//len(banks))%4==2:
            cue = ((z[:,:,0]-.04)/.2).clamp(0,1)
            z[:,:,1],z[:,:,2],z[:,:,3] = 0,.13+.08*cue,.28+.32*cue
        with torch.no_grad():
            x = net(z,d['bank'])[0].clamp(0,1)
        loss = objective(model,z,x,d['atlas'],bias,target,d['target'][ids].float()/255,flow,gains)
        optim.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(),1.5)
        optim.step()
        sched.step()
        if step%100==0 or step==args.steps-1:
            log.append(dict(step=step+1,loss=loss.item(),seconds=round(time.monotonic()-tic,2)))
            print(log[-1],flush=True)
    if not torch.isfinite(loss):
        raise ValueError('分区模型训练数值异常')
    args.output.parent.mkdir(parents=True,exist_ok=True)
    np.savez(args.output,version=1,base=seq.digest(args.base),
             **{k:v.cpu().numpy() for k,v in model.state_dict().items()})
    report = dict(sha256=seq.digest(args.output),base=seq.digest(args.base),sources=records,
                  parameters=sum(x.numel() for x in model.parameters()),steps=args.steps,log=log)
    args.output.with_suffix('.json').write_text(json.dumps(report,indent=2),'utf8')

class Player(nn.Module):
    def __init__(self,base,net,d):
        super().__init__()
        self.base = base.eval().requires_grad_(False)
        self.net = net.eval().requires_grad_(False)
        self.atlas = nn.Parameter(d['atlas'].clone())
        self.bias = nn.Parameter(d['atlas'].new_zeros(1,12,8,20))

    def forward(self,z,gains):
        return self.net(z,self.base(z),self.atlas,self.bias,gains)[0]


def adapt(play,d):
    torch.manual_seed(905)
    dev = d['raw'].device
    wins = d['windows']
    order = wins[torch.randperm(len(wins),device=dev)[:84]]
    index = (order[:,None]+torch.arange(1,4,device=dev)).flatten()
    z,target,flow = seq.gather(d,order)
    with torch.no_grad():
        frozen = torch.cat([play.base(b) for b in z.split(6)])
    optim = torch.optim.AdamW([dict(params=[play.atlas],lr=.009),dict(params=[play.bias],lr=.053)])
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(optim,54,eta_min=.0015)
    gains = z.new_tensor(DEFAULT)
    for _ in range(54):
        ids = torch.randint(len(order),(3,),device=dev)
        k = (ids[:,None]*3+torch.arange(3,device=dev)).flatten()
        # Separate priors prevent the texture from becoming a second colour
        # image, or the motion bias from memorising individual video frames.
        obj = objective(play.net,z[ids],frozen[k],play.atlas,play.bias,target[k],
                        d['target'][index[k]].float()/255,flow[k],gains)
        drift = play.atlas-d['atlas']
        obj = obj+.28*drift.abs().mean()+.8*blur(drift,9).abs().mean()+.001*play.bias.square().mean()
        optim.zero_grad(set_to_none=True)
        obj.backward()
        optim.step()
        sched.step()
    with torch.no_grad():
        play.atlas.clamp_(-.18,.18)
    if not torch.isfinite(obj):
        raise ValueError('分区适配失败，请检查训练画面')


@torch.no_grad()
def validate(play,d,work):
    z,target,flow = seq.gather(d,d['windows'][:80])
    gains = z.new_tensor(DEFAULT)
    loss = seq.Loss(z.device)
    base = torch.cat([play.base(b) for b in z.split(5)])
    def render(g):
        return torch.cat([play.net(b,x,play.atlas,play.bias,g)[0]
                          for b,x in zip(z.split(5),base.split(15))])
    pred = render(gains)
    # Force zero visibility of teeth and tongue even with strong cues.
    demo = z[:5].clone()
    demo[:,:,0] = .01
    demo[:,:,2:] = 1
    mask = play.net.motion(demo,gains[:4],play.bias)[0]
    seal = float(mask[:,:2].abs().max())
    rgba = crop(target)
    ref = labels(rgba,z[:,1:-1,0].reshape(-1,1,1,1))
    def score(rgb):
        err = rgb-target
        edge = crop(err)-blur(crop(err))
        e = edge.abs().mean(1,keepdim=True)
        per = (e*ref).sum((0,2,3))/ref.sum((0,2,3)).clamp(min=1)
        region = err[:,:,31:72,58:134]
        return dict(edgeMAE=per.tolist(),lipsPSNR=-10*float(region.square().mean().clamp(min=1e-9).log10()),
                    warpMAE=float(loss.compensation(err,flow)),mouthMAE=float(region.abs().mean()))
    record = dict(order=NAMES,windows=len(z),base=score(base),parts=score(pred),
                  noTexture=score(render(torch.cat([gains[:4],gains[4:]*0]))),
                  noMotionResidual=score(render(torch.cat([gains[:4]*0,gains[4:]]))),
                  closedLeak=seal,disabledMax=float((render(gains*0)-base).abs().max()))
    # A texture intervention must not change either visibility or deformation.
    a,w,f = play.net(z[:3],base[:9],play.atlas,play.bias,gains)
    b,u,h = play.net(z[:3],base[:9],-play.atlas,play.bias,gains)
    record['textureIntervention'] = dict(rgbMax=float((a-b).abs().max()),
        poseMax=float((h-f).abs().max()),maskMax=float((u-w).abs().max()))
    speech = z[:3].clone()
    saved = play.atlas.clone()
    speech[:,:,0] = .24
    speech[:,:,2],speech[:,:,3] = .08,.84
    _,w1,f1 = play.net(speech,base[:9],play.atlas,play.bias,gains)
    speech[:,:,2],speech[:,:,3] = .86,.07
    _,w2,f2 = play.net(speech,base[:9],play.atlas,play.bias,gains)
    record['speechIntervention'] = dict(atlasMax=float((play.atlas-saved).abs().max()),
        visibilityMax=(w1-w2).abs().amax((0,2,3)).tolist(),
        displacementMax=(f1-f2).abs().amax((0,2,3,4)).tolist())
    if seal or record['disabledMax']>1e-6 or record['textureIntervention']['poseMax']:
        raise ValueError('口腔分区隔离校验失败')
    picks = torch.arange(1,len(z)*3,max(1,len(z)//6)*3,device=z.device)[:6]
    mattes = torch.cat([play.net.motion(b,gains[:4],play.bias)[0] for b in z.split(5)])[picks]
    colors = z.new_tensor([[.4,.84,1],[1,.22,.42],[.96,.6,.23],[.31,.84,.52]])
    panel = torch.cat([crop(target[picks]),crop(base[picks]),crop(pred[picks]),
                       torch.einsum('bchw,cd->bdhw',mattes,colors)],3)
    img = panel.permute(0,2,3,1).reshape(-1,4*W,3).cpu().numpy()
    cv2.imencode('.png',np.uint8(img.clip(0,1)[:,:,::-1]*255))[1].tofile(str(work/'parts.png'))
    return record


def personalize(base,tr,va,args):
    dev = tr['z'].device
    model = PartsNet()
    path = args.parts_base
    if not path.is_file() or path.stat().st_size>2000000:
        raise ValueError('请检查下半脸分区模型')
    with np.load(path,allow_pickle=False) as src:
        if src['version'].item()!=1 or src['base'].item()!=seq.digest(args.face_base):
            raise ValueError('下半脸分区模型与基础模型不匹配')
        values = {k:torch.from_numpy(src[k]) for k in model.state_dict()}
        if not all(torch.isfinite(v).all() for v in values.values()):
            raise ValueError('分区模型数值无效')
        model.load_state_dict(values)
    seq.progress(95,'分别适配牙齿、舌面、唇纹与脸颊运动')
    prepare(tr)
    play = Player(base,model.to(dev),tr)
    adapt(play,tr)
    info = dict(baseSHA256=seq.digest(path),gains=DEFAULT,coverage=tr['coverage'],
                references=[[i+args.start for i in group] for group in tr['refs']],
                validation=validate(play,va,args.work))
    return play,info


if __name__=='__main__':
    train()
