"""Audio queried reference bank and bounded optical resampling for the mouth interior."""
from .reference_bank import *
from .oral_pixels import torch,nn,F,up,conv,lap,diff,masks
import time,argparse

class Reference(nn.Module):
    def __init__(self,personal=False):
        super().__init__()
        self.register_buffer('scale',torch.tensor([23.,3.,1.05,.85,.65]))
        if personal:
            self.scale[:] = torch.tensor([23.,3.,.68,.46,.35])
        self.personal=personal
        self.encode=nn.Sequential(conv(12+16+6+5,20),conv(20,20))
        self.context=nn.Sequential(conv(20,24,2),conv(24,24),conv(24,12))
        self.head=nn.Sequential(conv(32,20),nn.Conv2d(20,16,3,padding=1))
        y,x=torch.meshgrid(torch.arange(96),torch.arange(192),indexing='ij')
        self.register_buffer('grid',torch.stack([(x+.5)/96-1,(y+.5)/48-1],2).float()[None])
        self.register_buffer('pixel',torch.tensor([1./96,1./48])[None,None,None])
    def forward(self,sequence,surfaces,query,keys,bank):
        # Match continuously in registered geometry and acoustic residuals.
        # An isolated protruding tongue must never substitute for an open vowel.
        if self.personal:
            query=torch.cat([query[:,:2],query[:,2:]*.50],1)
        gap=query[:,:1]
        dist=((query[:,None,:]-keys[None,:,:5])*self.scale).square().sum(2)
        tip=surfaces[:,11].flatten(1).amax(1,keepdim=True)
        tongue=torch.clamp(.65*tip+.35*query[:,3:4],0,1)
        block=(keys[None,:,5]-.52).clamp(0,1)*(1-tongue)
        weights=(-dist*.65-18.*block).softmax(1)
        ref=(weights@bank).reshape(-1,15,48,96)
        texture=F.pixel_shuffle(ref[:,:12],2)
        hint=torch.cat([F.avg_pool2d(texture,2),ref[:,12:]],1)
        state=query[:,:,None,None].expand(-1,-1,48,96)
        feat=self.encode(torch.cat([sequence.flatten(1,2),surfaces,hint,state],1))
        head=self.head(torch.cat([feat,up(self.context(feat))],1))
        field=up(head[:,:2]).tanh().permute(0,2,3,1)
        warped=F.grid_sample(texture,self.grid+field*self.pixel*5.,padding_mode='border',align_corners=False)
        # The learned motion field can displace a tooth edge by at most five
        # high-resolution pixels, and alpha vanishes outside the open cavity.
        base=up(sequence[:,1,:3])
        aperture=up(sequence[:,1,3:4])
        gate=((gap-.033)*17).clamp(0,1)[:,:,None,None]
        visible=(1.-up(surfaces[:,1:2])*.65)*aperture*gate
        blend=up(head[:,2:3]).sigmoid()
        tint=.095*F.pixel_shuffle(head[:,4:],2).tanh()
        trust=.2+.8*up(head[:,3:4]).sigmoid()
        change=(blend*(warped-base)+tint)*trust
        return (base+visible*change.clamp(-.38,.38)).clamp(0,1),field,weights

class Playback(nn.Module):
    def __init__(self,net):
        super().__init__()
        self.net=net
    def forward(self,sequence,surfaces,query,keys,bank):
        return self.net(sequence,surfaces,query,keys,bank)[0]

def tensors(row,dev):
    return {k:torch.as_tensor(a,device=dev) for k,a in row.items()}

def load_set(src,work,key,dev):
    with np.load(src/(key+'.npz')) as real,np.load(src/('render-'+key+'.npz')) as ren:
        y,clean=real['target'],real['clean']
        cond=np.load(work/(key+'-condition.npy'))
        starts=real['ids'].astype('i8')
        possible=np.unique(starts+2)
        # Disjoint reference interval. The personal base is kept unchanged.
        limit=int(np.quantile(possible,.37))
        anchors=possible[possible<=limit]
        chosen=select(y,clean,cond,anchors)
        if chosen is None:raise ValueError(key+' has too few clean open frames')
        picks,keys,bank=chosen
        ids=starts[starts>limit+4]
        assert len(ids)>8 and max(picks)<min(ids)-4
        print(key,len(ids),limit,flush=True)
        return tensors(dict(x=ren['x'],surfaces=ren['surfaces'],target=y,clean=clean,code=cond,keys=keys,
                            bank=bank.astype('f')/255,ids=ids,picks=picks),dev)

def examples(d,idx):
    ix=idx[:,None]+torch.arange(-1,2,device=idx.device)
    x=d['x'][ix].float()/255
    v=d['surfaces'][idx].float()/255
    query=d['code'][idx]
    return (x,v,query,d['keys'],d['bank']),d['target'][idx].float()/255,d['clean'][idx].float()/255

def weighted(error,w):
    return (error.abs()*w).sum()/(w.sum()*error.shape[1]).clamp_min(1.)

def objective(pred,gt,teacher,x,flow,personal=False):
    m=masks(teacher)
    enamel=m[:,:2].sum(1,keepdim=True)
    tongue=m[:,2:3]
    # Supervise local appearance and the position of soft tissue boundaries.
    edge=F.max_pool2d(m,3,1,1)+F.max_pool2d(-m,3,1,1)
    w=up(x[:,1,3:4]*(1+.45*enamel+.65*tongue+.34*edge.sum(1,keepdim=True)))
    err=pred-gt
    rgb=weighted(err,w)
    region=weighted(F.avg_pool2d(err,7,1,3),w)
    texture=weighted(lap(err),w)
    outline=weighted(F.avg_pool2d(lap(pred).abs()-lap(gt).abs(),7,1,3),w)
    tw=w.reshape(-1,3,1,96,192)
    tw=torch.minimum(tw[:,1:],tw[:,:-1]).flatten(0,1)
    motion=weighted(diff(err),tw)
    tv=(flow[:,1:]-flow[:,:-1]).abs().mean()+(flow[:,:,1:]-flow[:,:,:-1]).abs().mean()
    if personal:
        # Keep the vertical position and contrast of the incisors in the
        # speaker's coordinate system. Do not sharpen the tongue with enamel.
        rows=up(x[:,1,3:4]*(m[:,0:1]*2+m[:,1:2]))
        a=F.avg_pool2d(err,5,1,2)
        contour=weighted(a[:,:,3:]-a[:,:,:-3],rows[:,:,1:-2])
        texture_map=lambda z:F.avg_pool2d((z-F.avg_pool2d(z,7,1,3)).abs(),9,1,4)
        contrast=weighted(texture_map(pred)-texture_map(gt),rows)
        # Encourage an anatomically stable bright/diffuse enamel band. Use
        # only the central, registered crop and skip no-evidence targets.
        y,z=torch.meshgrid(torch.arange(34,56,device=gt.device),torch.arange(56,124,device=gt.device),indexing='ij')
        def landmarks(img):
            r,g,b=img[:,:,34:56,56:124].unbind(1)
            ink=((g-.75*F.relu(r-g)-.137)/.255).clamp(0,1).pow(1.5)
            mass=ink.sum((1,2))
            probs=ink/(mass[:,None,None]+1.e-4)
            cx=(probs*(z-90)).sum((1,2))
            cy=(probs*(y-44)).sum((1,2))
            return cx,cy,mass,ink
        px,py,pm,pa=landmarks(pred)
        gx,gy,gm,ga=landmarks(gt)
        confidence=(gm/18).clamp(0,1)
        location=(((px-gx).abs()/22+(py-gy).abs()/5)*confidence*(pm/2).clamp(0,1).detach()).mean()
        light=(torch.log1p(pm)-torch.log1p(gm)).abs().mean()
        profile=(pa.mean(1)-ga.mean(1)).abs().mean()
        penalty=(F.relu(pm-7)*((4-gm)/4).clamp(0,1)).mean()
        upper=weighted(err,up(x[:,1,3:4]*m[:,:1]))
        # Measure tissue independently of the enamel. An incisor becoming
        # visible between frames must not count as tongue texture motion.
        tissue=up(x[:,1,3:4]*(m[:,2:3]*(1.-teacher[:,9:10])).clamp(0,1))
        common=tissue.reshape(-1,3,1,96,192)
        overlap=torch.minimum(common[:,1:],common[:,:-1]).flatten(0,1)
        chroma=err[:,:1]-.5*(err[:,1:2]+err[:,2:3])
        soft=weighted(err,tissue)+.4*weighted(chroma,tissue)+.46*weighted(diff(err),overlap)
        return 1.5*soft+.052*location+.010*light+.15*profile+rgb+.18*weighted(err,rows)+.36*region+.62*texture+.35*outline+.98*motion+.014*tv+.002*flow.square().mean()+.36*contour+.37*contrast+.004*penalty+.5*upper
    return rgb+.4*region+.40*texture+.42*outline+.39*motion+.012*tv+.002*flow.square().mean()

def train(src,work,out,steps,adapt):
    torch.manual_seed(5284);torch.set_num_threads(3)
    dev='cuda' if torch.cuda.is_available() else 'cpu'
    out.mkdir(exist_ok=True,parents=True)
    sets=[] if adapt else [load_set(src,work,'raw'+str(j),dev) for j in TRAIN]
    model=Reference(bool(adapt)).to(dev)
    if adapt:
        with np.load(work/'my-train.npz') as pack:
            sets=[tensors(dict(pack),dev)]
        saved=torch.load(adapt/'weights.pt',map_location=dev,weights_only=True)
        saved['scale']=model.scale
        model.load_state_dict(saved)
    opt=torch.optim.AdamW(model.parameters(),lr=.00055 if adapt else .0016,weight_decay=.01)
    schedule=torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.00008)
    logs=[];start=time.monotonic()
    for i in range(steps):
        d=sets[i%len(sets)]
        ids=d['ids']
        ix=ids[torch.randint(len(ids),(6,),device=dev)]
        idx=(ix[:,None]+torch.arange(1,4,device=dev)).flatten()
        (x,v,q,keys,bank),gt,teacher=examples(d,idx)
        # Randomly suppress acoustic cues so silent reference videos can be used.
        if i%11==1:
            keys=keys.clone();keys[:,2:5]=0
        if i%13==3:q=q.clone();q[:,2:]=0
        opt.zero_grad(set_to_none=True)
        pred,flow,weights=model(x,v,q,keys,bank)
        loss=objective(pred,gt,teacher,x,flow,adapt is not None)
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(),2.)
        opt.step();schedule.step()
        if i%150==0 or i==steps-1:
            logs.append([i+1,round(loss.item(),6),round(time.monotonic()-start,2)])
            print(logs[-1],flush=True)
    model=model.eval().cpu()
    torch.save(model.state_dict(),out/'weights.pt')
    with torch.no_grad():
        play=Playback(model).eval()
        inputs=[a[:4].cpu() if j<3 else a.cpu() for j,a in enumerate([x,v,q,keys,bank])]
        names=['sequence','surfaces','query','keys','bank']
        result=out/'reference.onnx'
        torch.onnx.export(play,tuple(inputs),str(result),input_names=names,output_names=['pixels'],opset_version=17,dynamo=False)
        onnx=session(result)
        feed={n:a.numpy() for n,a in zip(names,inputs)}
        durations=[]
        for i in range(45):
            tic=time.perf_counter()
            y=onnx.run(None,feed)[0]
            durations.append(1000*(time.perf_counter()-tic))
        err=float(np.abs(y-play(*inputs).numpy()).max())
        baseline=up(inputs[0][:,1,:3]).numpy()
        blank=feed['query'].copy();blank[:,0]=0
        leak=float(np.abs(onnx.run(None,dict(feed,query=blank))[0]-baseline).max())
        assert err<.0001 and leak<.00001 and y.shape==(4,3,96,192)
        record=dict(steps=steps,logs=logs,maxError=err,closedLeak=leak,device=dev,params=sum(a.numel() for a in model.parameters()),
           sha256=hashlib.sha256(result.read_bytes()).hexdigest(),cpuMs=np.percentile(durations[5:],[50,95]).tolist(),
           sources={'personalWindows':len(sets[0]['ids']),'base':read_json(adapt/'fit.json')['sha256']} if adapt else {str(j):dict(windows=len(d['ids']),picks=d['picks'].tolist()) for j,d in zip(TRAIN,sets)})
        write_json(out/'fit.json',record)
        print('passed',record['params'],err,leak,record['cpuMs'])

if __name__=='__main__':
    p=argparse.ArgumentParser()
    for name in ('src','work','out'):p.add_argument(name,type=Path)
    p.add_argument('--steps',type=int,default=1800)
    p.add_argument('--adapt',type=Path)
    train(**vars(p.parse_args()))
