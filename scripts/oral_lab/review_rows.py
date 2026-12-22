"""Sparse human row checks in registered coordinates. These are visual probes, not full masks."""
from .common import *
import onnxruntime as ort
import argparse

# Index among held-out strokes, class, u, v, visibility (previous, following).
# Chosen on RGB triplets without viewing any of the forecast layers.
ANCHORS=[
 (0,2,48,14,0,1),(1,2,48,16,0,1),(2,3,48,31,0,1),(3,2,43,17,1,0),
 (4,2,48,17,1,1),(5,3,48,34,1,0),(5,2,48,16,1,1),(6,3,48,30,0,1),
 (7,2,44,21,1,1),(8,2,42,20,1,1),(12,3,44,27,1,1),
 (13,3,43,24,1,0),(14,3,44,27,1,1),(15,3,44,22,1,1),(16,3,43,22,1,1),
 (2,2,48,16,0,0),(4,3,48,28,0,0),(5,3,48,21,0,0),(12,2,48,21,0,0)]
def run(cache,model,out):
    with np.load(cache/'real_test.npz') as f:
        ids=np.flatnonzero((f['y']!=255).any((1,2)))
        clips=f['x'][ids]
    opt=ort.SessionOptions()
    opt.intra_op_num_threads=2
    sess=ort.InferenceSession(str(model),sess_options=opt,providers=['CPUExecutionProvider'])
    data=[];thumbs=[]
    for i,k,u,v,a,b in ANCHORS:
        frames=clips[i]
        batch=np.stack([frames,frames[[1,1,1]],frames,frames]).astype('f')/255
        pred=sess.run(None,{'sequence':batch})[0]
        record=dict(index=int(ids[i]),label=k,u=u,v=v,gt=[a,b])
        for j,name in enumerate(('triplet','repeat')):
            score=pred[j,[10+k,12+k],v,u]
            record[name]=[round(float(x),4) for x in score]
        data.append(record)
        images=[]
        for h in range(3):
            img=cv2.resize(frames[h,:3].transpose(1,2,0),(192,96),interpolation=cv2.INTER_CUBIC)
            cv2.circle(img,(u*2,v*2),8,(64,243,205),1,cv2.LINE_AA)
            images.append(img)
        text=np.full((96,270,3),(22,35,48),'u1')
        for j,line in enumerate([('Upper' if k==2 else 'Lower')+'   %d -> %d'%(a,b),
                                 '3 frames   %.2f / %.2f'%tuple(record['triplet']),
                                 'Repeated   %.2f / %.2f'%tuple(record['repeat'])]):
            cv2.putText(text,line,(9,21+28*j),0,.54,(218,233,242),1,cv2.LINE_AA)
        thumbs.append(np.hstack([*images,text]))
    report=dict(anchors=data)
    for name in ('triplet','repeat'):
        gt=np.asarray([p['gt'] for p in data])
        pred=np.asarray([p[name] for p in data])>=.5
        moving=gt[:,0]!=gt[:,1]
        match=np.all(gt==pred,axis=1)
        report[name]=dict(moving=int(moving.sum()),bothEndsCorrect=int(match[moving].sum()),
                          stable=int((~moving).sum()),stableCorrect=int(match[~moving].sum()))
        print(name,report[name])
    write_json(out/'真人上下牙变化抽查.json',report)
    png(out/'真人上下牙变化抽查.png',np.vstack(thumbs))

if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('cache','model','out'):p.add_argument(k,type=Path)
    run(**vars(p.parse_args()))
