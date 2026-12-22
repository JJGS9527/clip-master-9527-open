"""Estimate how much visible enamel / tongue information is left in audio
controls after accounting for measured aperture, on blocked time splits."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch

from face_parts import crop, labels, geometry, H, W
from face_sequence import grid


def measure(path):
    with np.load(path,allow_pickle=False) as data:
        ids = data['windows']+2
        z = data['z']
        # Do not use closed or barely visible interiors as evidence.
        ids = ids[z[ids,0]>.09]
        x = torch.from_numpy(data['raw'][ids]).permute(0,3,1,2)
    if len(ids)<48:
        raise ValueError(f'{path.name}: too few exposed frames')
    g = torch.from_numpy(z[ids,:1,None,None])
    area = geometry(grid(H,W),g)[0].sum((2,3)).clamp(min=1)
    target = labels(crop(x).float()/255,g)[:,:2].sum((2,3))/area
    target = target.numpy()
    # Test on an unseen continuous chunk. Each example uses one frame of
    # context on either side, plus a guard interval of ten frames.
    controls = z[ids[:,None]+np.arange(-1,2)]
    result = {}
    for name,n in [('gap',1),('gapAndRound',2),('all',4)]:
        ctl = controls[:,:,:n].astype(np.float64)
        mid = ctl[:,1]
        features = np.column_stack([mid,mid**2,mid[:,1:]*mid[:,:1],
                                    ctl[:,2]-ctl[:,0],ctl[:,2]+ctl[:,0]-2*mid])
        prediction = np.empty_like(target)
        for test in np.array_split(np.arange(len(ids)),4):
            train = (ids<ids[test[0]]-12)|(ids>ids[test[-1]]+12)
            if train.sum()<12:
                raise ValueError('not enough independent training frames')
            scaled = (features-features[train].mean(0))/features[train].std(0).clip(.001)
            x = scaled[train]
            mean = target[train].mean(0)
            coef = np.linalg.solve(x.T@x+np.eye(x.shape[1])*10,x.T@(target[train]-mean))
            prediction[test] = (mean+scaled[test]@coef).clip(0,1)
        result[name] = np.abs(prediction-target).mean(0).tolist()
    return dict(frames=len(ids),std=target.std(0).tolist(),mae=result)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('samples',nargs='+',type=Path)
    opts = parser.parse_args()
    torch.set_num_threads(2)
    records = {p.stem:measure(p) for p in opts.samples}
    scores = {mode:np.mean([r['mae'][mode] for r in records.values()],0).tolist()
              for mode in ['gap','gapAndRound','all']}
    result = dict(order=['enamel','tongue'],mean=scores,speakers=records)
    print(json.dumps(result,indent=2))
    opts.output.write_text(json.dumps(result,indent=2),'utf8')
