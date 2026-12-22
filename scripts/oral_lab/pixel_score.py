"""Evaluate masked reconstruction on separate speakers, including actual personal renders."""
from .oral_pixels import *
from collections import defaultdict
def run(cache,out,folders):
    torch.set_num_threads(3)
    dev='cuda' if torch.cuda.is_available() else 'cpu'
    nets={}
    for path in folders:
        m=read_json(path/'fit.json')
        net=Generator(m['guided'],m.get('selective',False))
        net.load_state_dict(torch.load(path/'weights.pt',map_location='cpu',weights_only=True))
        nets[path.name]=net.eval().to(dev)
    out.mkdir(parents=True,exist_ok=True)
    report={}
    for mode in ['mild','missing','renderer']:
        rows=[];grids=[]
        for j in CHECK:
            key='raw'+str(j)
            d=load(cache,key,dev)
            if mode=='renderer':
                with np.load(cache/('render-'+key+'.npz')) as r:
                    for k in ['x','surfaces']:
                        d[k]=torch.as_tensor(r[k][None],device=dev)
            # Each centre scored once. Temporal error is measured only
            # on valid consecutive pairs and cannot cross a shot boundary.
            ids=d['ids']+2
            eligible=d['gaps'][ids]>.07
            ids=ids[eligible]
            allout=defaultdict(list)
            for n in ids.split(24):
                level=int(mode=='missing')
                x=d['x'][level,n[:,None]+torch.arange(-1,2,device=dev)].float()/255
                v=d['surfaces'][level,n].float()/255
                allout['original'].append(up(x[:,1,:3]))
                for name,model in nets.items():allout[name].append(model(x,v)[0])
            gt=d['target'][ids].float()/255
            teacher=d['clean'][ids].float()/255
            mask=up(d['x'][0,ids,3:4].float()/255)
            sem=up(masks(teacher))
            tooth=mask*sem[:,:2].sum(1,keepdim=True)
            tongue=mask*sem[:,2:3]
            change=mask*up((teacher[:,12:14]-teacher[:,14:]).abs().sum(1,keepdim=True))
            pairs=(ids[1:]-ids[:-1])==1
            mot=torch.minimum(mask[1:],mask[:-1])*pairs[:,None,None,None]
            def avg(e,w):
                return round(float((e.abs()*w).sum()/(w.sum()*3).clamp_min(1))*255,5)
            metrics={}
            sel=torch.topk(tooth.sum((1,2,3)),2).indices[:1]
            picks=torch.cat([sel,torch.topk(tongue.sum((1,2,3)),1).indices])
            panels=[]
            for name,parts in allout.items():
                pred=torch.cat(parts)
                e=pred-gt
                hi=lap(e)
                def local_energy(img):
                    return F.avg_pool2d(lap(img).abs(),9,1,4)
                density=local_energy(pred)-local_energy(gt)
                metrics[name]=dict(enamelEnergyError=avg(density,tooth),tongueEnergyError=avg(density,tongue),energy=avg(lap(pred),mask),gtEnergy=avg(lap(gt),mask),rgb=avg(e,mask),hf=avg(hi,mask),enamel=avg(hi,tooth),tongue=avg(hi,tongue),
                                   changing=avg(e,change),temporal=avg(e[1:]-e[:-1],mot))
                panels.append(pred[picks])
            panels.append(gt[picks])
            image=torch.cat(panels,3).permute(0,2,3,1).reshape(192,-1,3)
            grids.append(np.uint8(image.cpu().numpy()*255))
            rows.append(dict(key=key,frames=len(ids),pairs=int(pairs.sum()),metrics=metrics))
        avg={name:{k:round(np.mean([s['metrics'][name][k] for s in rows]),5) for k in scores} for name,scores in metrics.items()}
        report[mode]=dict(rows=rows,mean=avg,columns=[*avg,'target'])
        png(out/(mode+'.png'),np.vstack(grids))
        print(mode,sum(r['frames'] for r in rows),flush=True)
        for name,val in avg.items():print(name,val,flush=True)
        del d
    write_json(out/'metrics.json',report)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('cache',type=Path);p.add_argument('out',type=Path);p.add_argument('folders',type=Path,nargs='+')
    with torch.no_grad():run(**vars(p.parse_args()))
