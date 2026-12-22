"""Experimental separate tip localisation and presence head. Evaluate on held-out crops."""
from .temporal_occlusion import *

class Apex(nn.Module):
    def __init__(self):
        super().__init__()
        self.stem=conv(14,16)
        self.local=conv(16,24)
        self.deep=conv(24,32)
        self.merge=conv(56,20)
        self.heat=nn.Conv2d(20,1,1)
        self.score=nn.Sequential(nn.AdaptiveAvgPool2d((2,3)),nn.Flatten(),nn.Dropout(.25),nn.Linear(32*6,1))
        y,x=torch.meshgrid(torch.arange(48),torch.arange(96),indexing='ij')
        self.register_buffer('coord',torch.stack([(x-47.5)/35,(y-19.5)/18],0).float()[None])
    def forward(self,x):
        im=x.reshape(-1,12,48,96)
        a=F.avg_pool2d(torch.cat([2*im-1,self.coord.expand(len(x),-1,-1,-1)],1),2)
        a=self.stem(a)
        b=self.local(F.avg_pool2d(a,2))
        c=self.deep(F.avg_pool2d(b,2))
        raw=self.merge(torch.cat([b,F.interpolate(c,scale_factor=2,mode='bilinear',align_corners=False)],1))
        logits=F.interpolate(self.heat(raw),scale_factor=4,mode='bilinear',align_corners=False)[:,0]
        return logits,self.score(c).flatten()

class Peak(nn.Module):
    def __init__(self,net):
        super().__init__()
        self.net=net
    def forward(self,x):
        logits,score=self.net(x)
        # Separate the location from confidence. The first moment limits peak jumps.
        xy=logits.flatten(1).softmax(1)@self.net.coord[0].flatten(1).T
        dist=(self.net.coord-xy[:,:,None,None])*torch.tensor([35.,18.],device=x.device).view(1,2,1,1)
        return torch.exp(-dist.square().sum(1)/22)*score[:,None,None].sigmoid()

def run(cache,out,steps):
    torch.manual_seed(3107); torch.set_num_threads(3)
    out.mkdir(parents=True,exist_ok=True)
    dev='cuda' if torch.cuda.is_available() else 'cpu'
    synth=get(cache,'train',dev)
    real=[torch.cat(t) for t in zip(*(get(cache,k,dev) for k in ['real_train','tip_train','render_train']))]
    real=[x[real[-1]>=0] for x in real]
    net=Apex().to(dev,memory_format=torch.channels_last)
    opt=torch.optim.AdamW(net.parameters(),lr=.0027,weight_decay=.025)
    sched=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.00009)
    for i in range(steps):
        a,b,c,t,s=[torch.cat(q) for q in zip(sample(synth,28),sample(real,20))]
        a,_,_,t=augment(a,b,c,t)
        n=len(a)
        affine=torch.eye(2,3,device=dev)[None].repeat(n,1,1)
        affine[:,0,0]=torch.rand(n,device=dev)*.34+.83
        affine[:,1,1]=torch.rand(n,device=dev)*.34+.83
        affine[:,:,2]=torch.rand(n,2,device=dev)*.21-.105
        grid=F.affine_grid(affine,(n,13,48,96),align_corners=False)
        mix=F.grid_sample(torch.cat([a.flatten(1,2),t[:,None]/255],1),grid,padding_mode='border',align_corners=False)
        a=mix[:,:12].reshape(-1,3,4,48,96)
        target=mix[:,12].flatten(1)
        target=target/target.sum(1,keepdim=True).clamp(min=1.)
        opt.zero_grad(set_to_none=True)
        pred,logit=net(a)
        pred=pred.flatten(1)
        ce=-(pred.log_softmax(1)*target).sum(1)
        loss=(ce*s).sum()/s.sum().clamp(min=1)+1.3*F.binary_cross_entropy_with_logits(logit,s.float())
        loss.backward();nn.utils.clip_grad_norm_(net.parameters(),3.);opt.step();sched.step()
        if not i%200:print(i,float(loss.detach()),flush=True)
    module=Peak(net.eval())
    results=dict(steps=steps,realFrames=len(real[0]),realPositive=int(real[-1].sum()))
    @torch.no_grad()
    def check(data):
        x,y,o,t,seen=data
        pred=torch.cat([module(a.float()/255.) for a in x.split(32)])
        pp,loc=pred.flatten(1).max(1);gt=t.flatten(1).argmax(1)
        d=((loc//96-gt//96).square()+(loc%96-gt%96).square()).float().sqrt()
        result={}
        for th in (.45,.65,.8,.9):
            flag=pp>=th
            result[str(th)]=dict(near5=int((flag&(seen==1)&(d<=5)).sum()),on=int((flag&(seen==1)).sum()),
                                 falsePositive=int((flag&(seen==0)).sum()),positive=int((seen==1).sum()),negative=int((seen==0).sum()))
        return result
    for k in ['real_test','render_train','challenge','fixed','val']:
        results[k]=check(get(cache,k,dev));print(k,results[k]['0.65'])
    write_json(out/'report.json',results)
    torch.save(net.state_dict(),out/'tip.pt')

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('cache',type=Path);p.add_argument('out',type=Path)
    p.add_argument('--steps',type=int,default=1200)
    run(**vars(p.parse_args()))
