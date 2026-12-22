"""Report held-out human candidate localisation errors; includes all positives and negatives."""
from .common import *
import onnxruntime as ort
import argparse

def review(cache, model, output):
    opt=ort.SessionOptions()
    opt.intra_op_num_threads=2
    sess=ort.InferenceSession(str(model),sess_options=opt,providers=['CPUExecutionProvider'])
    with np.load(cache/'real_test.npz') as a:
        idx=np.flatnonzero(a['seen']>=0)
        x,t,seen=[a[k][idx] for k in ['x','tip','seen']]
    tiles=[]; rows=[]
    for i,(sample,mark,flag) in enumerate(zip(x,t,seen)):
        sequence=np.repeat(sample[None].astype('f')/255,4,0)
        p=sess.run(None,{'sequence':sequence})[0][0]
        y,x0=np.unravel_index(p[11].argmax(),p[11].shape)
        peak=float(p[11,y,x0])
        y1,x1=np.unravel_index(mark.argmax(),mark.shape)
        thumb=np.ascontiguousarray(sample[1,:3].transpose(1,2,0))
        tile=cv2.resize(thumb,(288,144),interpolation=cv2.INTER_CUBIC)
        if flag:cv2.circle(tile,(3*x1+1,3*y1+1),15,(60,230,210),2,cv2.LINE_AA)
        if peak>=.65:cv2.drawMarker(tile,(3*x0+1,3*y+1),(255,178,64),cv2.MARKER_CROSS,15,2,cv2.LINE_AA)
        tile[:21]=[24,36,48]
        cv2.putText(tile,('%02d   '%(i+1))+('candidate' if flag else 'not seen')+'   %.2f'%peak,(9,15),0,.46,(224,233,243),1,cv2.LINE_AA)
        tiles.append(tile)
        rows.append(dict(index=int(idx[i]),point=[int(x1),int(y1)] if flag else None,
                         peak=round(peak,4),predicted=[int(x0),int(y)],
                         within5=bool(peak>=.65 and np.hypot(x0-x1,y-y1)<=5) if flag else None))
    while len(tiles)%3:tiles.append(np.zeros_like(tiles[0]))
    png(output/'真人舌尖留出复核.png',np.vstack([np.hstack(tiles[i:i+3]) for i in range(0,len(tiles),3)]))
    write_json(output/'真人舌尖留出复核.json',rows)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('cache','model','output'):p.add_argument(k,type=Path)
    review(**vars(p.parse_args()))
