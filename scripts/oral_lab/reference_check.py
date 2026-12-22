"""Paired reference checks. Labels are proxy masks from real frames, not human ground truth."""
from .reference_model import *
from .oral_pixels import Generator

def bright_center(chips):
    # Fixed central strip of a registered mouth, restricted to neutral highlights.
    # This is a proxy for visible enamel, not a segmentation ground truth.
    y,x=np.mgrid[34:56,56:124]
    r,g,b=chips[:,:,34:56,56:124].astype(float).transpose(1,0,2,3)
    w=np.clip((g-.75*np.maximum(0,r-g)-35)/65,0,1)**1.5
    mass=w.sum((1,2))
    xy=np.stack([(w*v).sum((1,2))/np.maximum(mass,.01) for v in (x,y)],1)
    return xy,mass

def position(work,qa,clips):
    rows=[]
    for sec in clips:
        with np.load(work/('held%d.npz'%sec)) as data:
            truth=data['gt']
            imgs=data['imgs']
            rows.append([bright_center(im) for im in [truth,*imgs]])
            ids=np.argsort(-rows[-1][0][1])[:10]
            chips=np.concatenate([*imgs,truth],3).transpose(0,2,3,1)
            png(qa/('%d秒露齿复核.png'%sec),chips[ids,18:75].reshape(-1,576,3))
    (gt,a),(before,b),(after,c)=[(np.concatenate(coords),np.concatenate(masses))
                                 for parts in zip(*rows) for coords,masses in [zip(*parts)]]
    # Count non-detections separately. A missing centroid cannot be scored as (0,0).
    bright=a>15
    found=bright&(b>=1)&(c>=1)
    out=dict(total=len(a),bright=int(bright.sum()),joint=int(found.sum()))
    for name,xy,mass in [('previous',before,b),('reference',after,c)]:
        delta=xy[found]-gt[found]
        dist=np.linalg.norm(delta,axis=1)
        out[name]=dict(miss=int((mass[bright]<1).sum()),falseBright=int((mass[a<1]>15).sum()),dark=int((a<1).sum()),
                       mae=np.abs(delta).mean(0).round(4).tolist() if len(dist) else None,
                       mean=float(dist.mean()) if len(dist) else None,median=float(np.median(dist)) if len(dist) else None)
    write_json(qa/'齿列位置复核.json',out)
    print('positions',out,flush=True)

def check(src,work,old,out,clips=None):
    qa=out/'验收'
    dev='cuda' if torch.cuda.is_available() else 'cpu'
    torch.set_num_threads(3)
    oldnet=Generator(True,True)
    oldnet.load_state_dict(torch.load(old/'weights.pt',map_location='cpu',weights_only=True))
    oldnet=oldnet.to(dev).eval()
    personal='personalWindows' in read_json(out/'参考生成模型/fit.json')['sources']
    net=Reference(personal)
    net.load_state_dict(torch.load(out/'参考生成模型/weights.pt',map_location='cpu',weights_only=True))
    net=net.to(dev).eval()
    r={};panels=[]
    tests=clips or [*CHECK,'me']
    for j in tests:
        key='raw'+str(j)
        if not clips and j!='me':d=load_set(src,work,key,dev)
        else:
            person=read_json(qa/'我1-训练.mp4.json')['id']
            keys,bank=read(out/'个人模型'/person)
            with np.load(work/('blind%d.npz'%j if clips else 'my-test.npz')) as data:
                d=tensors(dict(**dict(data),keys=keys,bank=bank.astype('f')/255,ids=np.arange(len(data['x'])-4)),dev)
        centers=d['ids']+2
        idx=centers[d['code'][centers,0]>.07]
        seq=[];outputs=[];vis=[];targets=[];weights=[]
        for ix in idx.split(24):
            args,gt,m=examples(d,ix)
            x,v,q,k,b=args
            y,_,w=net(*args)
            prev=oldnet(x,v)[0]
            silent=q.clone();silent[:,2:]=0
            alt=net(x,v,silent,k,b)[0]
            shuffle=net(x,v,q,k,b.roll(9,0))[0]
            seq.append(up(x[:,1,3:4]))
            outputs.append(torch.stack([prev,y,alt,shuffle]))
            targets.append(gt);weights.append(w);vis.append(m)
        ap=torch.cat(seq)
        images=torch.cat(outputs,1)
        truth=torch.cat(targets)
        mask=masks(torch.cat(vis))
        top,low,tongue=[up(mask[:,i:i+1])*ap for i in range(3)]
        both=top+low
        adj=idx[1:]-idx[:-1]==1
        similar=torch.minimum(ap[:-1],ap[1:])*adj[:,None,None,None]
        def score(e,w):return round(float(weighted(e,w)*255),4)
        def edges(x):
            y=F.avg_pool2d(x,5,1,2)
            return F.pad(y[:,:,2:]-y[:,:,:-2],(0,0,1,1))
        def stats(img):
            e=img-truth
            return dict(rgb=score(e,ap),upper=score(e,top),lower=score(e,low),tongue=score(e,tongue),
                       rowGradient=score(edges(e),both),toothHF=score(lap(e),both),tongueHF=score(lap(e),tongue),
                       temporal=score(e[1:]-e[:-1],similar),detail=score(lap(img),ap))
        names=['previous','reference','noAcousticQuery','mismatchedBank']
        record={n:stats(img) for n,img in zip(names,images)}
        record.update(frames=len(idx),adjacent=int(adj.sum()),audioDelta=score(images[2]-images[1],ap),
                      refDelta=score(images[3]-images[1],ap),truthDetail=score(lap(truth),ap))
        r[key]=record
        print(key,len(idx),record['previous'],record['reference'],record['audioDelta'],record['refDelta'],flush=True)
        ids=torch.unique(torch.cat([torch.topk(w.sum((1,2,3)),2).indices for w in [top,low,tongue]]))
        def frames(sel):
            return np.uint8((torch.cat([images[0,sel],images[1,sel],truth[sel]],3)
                             .permute(0,2,3,1).cpu().numpy().reshape(-1,576,3))*255)
        png(qa/(key+'-同期.png'),frames(ids))
        panels.append(frames(ids[:2]))
        if clips or j=='me':
            np.savez(work/('held%d.npz'%j if clips else 'held.npz'),indices=idx.cpu().numpy(),imgs=np.uint8(images[:2].cpu().numpy()*255),
                     gt=np.uint8(truth.cpu().numpy()*255),weights=torch.cat(weights).cpu().numpy())
            sparse=np.linspace(0,len(idx)-1,30).astype(int)
            pieces=[]
            for z in sparse:
                chip=np.uint8(truth[z].permute(1,2,0).cpu().numpy()*255).copy()
                cv2.putText(chip,str(z),(1,14),0,.44,(45,243,245),1,16)
                pieces.append(chip)
            png(work/('held%d.png'%j if clips else 'held.png'),np.vstack([np.hstack(pieces[i:i+5]) for i in range(0,30,5)]))
    avg={n:{k:round(np.mean([r['raw'+str(j)][n][k] for j in (clips or CHECK)]),4) for k in record[n]} for n in names}
    r['mean']=avg
    print('mean',avg['previous'],avg['reference'],flush=True)
    png(qa/('盲测三段复核.png' if clips else '真人同期复核.png'),np.vstack(panels))
    write_json(qa/('未调参三段对照.json' if clips else '同期对照.json'),r)
    if clips:position(work,qa,clips)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('src','work','old','out'):p.add_argument(k,type=Path)
    p.add_argument('--clips',type=int,nargs='+',help='Starts of the reserved personal clips in seconds')
    with torch.no_grad():check(**vars(p.parse_args()))
