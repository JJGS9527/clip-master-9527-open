"""Offline single-speaker proposals. Never silently replace human pixels with generated labels."""
from .common import *
import argparse
import hashlib
import time
import onnxruntime as ort
from articulation_data import initialize,points

INNER=[78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95]
OUTER=[61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146]
W,H=256,140
MODEL=OUT/'口腔分割模型/oral-seg.onnx'

def crop(bgr,p):
    d=p[308]-p[78]
    width=float(np.linalg.norm(d))
    if width<24:return None
    r=d/width
    rot=np.stack([r,[-r[1],r[0]]])*W*.736/width
    a=np.column_stack([rot,np.array([W*.5,H*.385])-rot@((p[78]+p[308])*.5)])
    frame=cv2.warpAffine(bgr,a,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT_101)
    def polygon(ids):
        v=np.rint(p[ids]@rot.T+a[:,2]).astype('i4')
        mask=np.zeros((H,W),np.uint8)
        cv2.fillPoly(mask,[v],1)
        return mask
    gap=float(np.linalg.norm(p[13]-p[14])/width)
    return frame[:,:,::-1].copy(),polygon(INNER),polygon(OUTER),a,gap,width

def grey(rgb):return cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY)

def transport(a,b):
    """Inverse warp to b and reject inconsistent, out-of-bounds or cut pixels."""
    def calc(x,y):
        return cv2.calcOpticalFlowFarneback(x,y,None,.5,3,17,3,5,1.1,0)
    u,v=calc(a,b),calc(b,a)
    xy=np.moveaxis(np.indices(a.shape,dtype='f')[::-1],0,-1)+v
    err=np.linalg.norm(v+cv2.remap(u,xy,None,cv2.INTER_LINEAR),axis=-1)
    diff=cv2.absdiff(cv2.remap(a,xy,None,cv2.INTER_LINEAR),b)
    good=(err<1.4)&(diff<27)&(xy[:,:,0]>=0)&(xy[:,:,1]>=0)&(xy[:,:,0]<a.shape[1]-1)&(xy[:,:,1]<a.shape[0]-1)
    return xy,good

def load_image(path):
    arr=cv2.imdecode(np.fromfile(str(path),np.uint8),cv2.IMREAD_UNCHANGED)
    if arr is None:raise ValueError(str(path))
    return arr

class Segment:
    def __init__(self,path):
        opts=ort.SessionOptions()
        opts.intra_op_num_threads=3
        opts.inter_op_num_threads=1
        self.ort=ort.InferenceSession(str(path),sess_options=opts,providers=['CPUExecutionProvider'])
        self.prev=None
    def run(self,rgb,inner,outer,gap,threshold):
        img=grey(rgb)
        x=cv2.resize(rgb,(160,88),interpolation=cv2.INTER_AREA).astype('f')/255
        prior=cv2.blur(cv2.resize(inner.astype('f'),(160,88)),(3,3))
        x=np.dstack([x,prior]).transpose(2,0,1)[None].copy()
        logits=self.ort.run(None,{'image':x})[0][0].transpose(1,2,0)
        logits=cv2.resize(logits,(W,H))
        prob=np.exp((logits-logits.max(2,keepdims=True))/1.25)
        prob/=prob.sum(2,keepdims=True)
        raw=prob.argmax(2).astype('u1')
        cut=True
        if self.prev is not None and gap>.035:
            last,old,prev_gap=self.prev
            if prev_gap>.035 and abs(gap-prev_gap)<.096 and cv2.absdiff(last,img).mean()<21:
                xy,good=transport(last,img)
                cut=good.mean()<.61
                if not cut:
                    projected=cv2.remap(old,xy,None,cv2.INTER_LINEAR)
                    weight=good[...,None]*(.34-.18*prob.max(2,keepdims=True))
                    prob=prob*(1-weight)+projected*weight
        self.prev=img,prob,gap
        conf=prob.max(2)
        best=prob.argmax(2).astype('u1')
        inside=cv2.dilate(inner,np.ones((7,7),'u1'))>0
        inside&=gap>.034
        # No guessing of teeth through a closed mouth. Never count uncertain pixels as negatives.
        bad=((best>=2)&~inside)|((best==1)&(cv2.dilate(outer,np.ones((13,13),'u1'))==0))
        bad|=((best==0)&(cv2.erode(inner,np.ones((5,5),'u1'))>0))
        bad|=(best==5)&(conf<max(.90,threshold))
        best[(conf<threshold)|bad]=255
        # Tiny disconnected positive islands stay unlabelled.
        for v in [2,3,4,5,6]:
            n,ids,stats,_=cv2.connectedComponentsWithStats((best==v).astype('u1'))
            if n>1:
                small=np.flatnonzero(stats[1:,4]<26)+1
                if len(small):best[np.isin(ids,small)]=255
        return raw,best,np.rint(255*conf).astype('u1'),cut

def auto(video,folder,model=MODEL,start=0,count=240,threshold=.75,cb=print):
    if folder.exists() and any(folder.iterdir()):raise ValueError('请选用空的输出目录')
    if not 0<=start or not 1<=count<=36000 or not .1<=threshold<=1:raise ValueError('invalid range')
    cap=cv2.VideoCapture(str(video),cv2.CAP_FFMPEG,[cv2.CAP_PROP_N_THREADS,2])
    if not cap.isOpened():raise ValueError('视频读取失败')
    fps=float(cap.get(cv2.CAP_PROP_FPS))
    if not np.isfinite(fps) or fps<=0:raise ValueError('无效帧率')
    if start:cap.set(cv2.CAP_PROP_POS_FRAMES,start)
    seg=Segment(model)
    initialize(MESH)
    catalog(folder)
    records=[]
    region=None
    hist=np.zeros(256,np.int64)
    tic=time.monotonic()
    prev_frame=None
    try:
        for n in range(count):
            ok,bgr=cap.read()
            if not ok:break
            thumb=cv2.resize(bgr,(48,32),interpolation=cv2.INTER_AREA)
            cut=prev_frame is None or cv2.absdiff(thumb,prev_frame).mean()>32
            prev_frame=thumb
            if cut:region=seg.prev=None
            p,region=points(bgr,region)
            if p is None and not cut:
                p,region=points(bgr,None)
                seg.prev=None
            packet=crop(bgr,p) if p is not None else None
            row=dict(frame=n+start,seconds=round((n+start)/fps,5),valid=False,cut=True)
            if packet is None:
                region=seg.prev=None
            else:
                rgb,inside,outline,a,gap,width=packet
                raw,mask,conf,reset=seg.run(rgb,inside,outline,gap,threshold)
                hist+=np.bincount(mask.ravel(),minlength=256)
                roi=outline>0
                uncertain=float((mask[roi]==255).mean()) if roi.any() else 1.
                name=f'{n+start:07}.png'
                for k,arr in [('rgb',rgb),('raw',raw),('auto',mask),('confidence',conf),('prior',inside*255)]:
                    png(folder/k/name,arr)
                row.update(name=name,valid=True,cut=bool(cut or reset),matrix=a.tolist(),gap=round(gap,5),
                           mouthWidth=round(width,1),unknown=round(uncertain,4))
            records.append(row)
            if len(records)%30==0:cb(f'自动标注 {len(records)} / {count} 帧')
    finally:cap.release()
    if not any(r['valid'] for r in records):raise ValueError('未识别到可用嘴部，请选择正面单人口播片段')
    write_json(folder/'index.json',dict(source=str(video.resolve()),fps=fps,start=start,threshold=threshold,
          frames=records,accepted=sum(r['valid'] for r in records),classPixels=hist.tolist()[:8],
          unknownPixels=int(hist[255]),meanSeconds=(time.monotonic()-tic)/len(records),
          weights=hashlib.sha256(model.read_bytes()).hexdigest()))
    cb('完成 '+str(folder))

def changes(folder,name):
    path=folder/'edits'/name
    return load_image(path) if path.exists() else np.full((H,W),254,np.uint8)

def save_changes(folder,name,manual):
    if not np.isin(manual,[0,1,2,3,4,5,6,7,8,254,255]).all():raise ValueError('invalid class')
    auto_mask=load_image(folder/'auto'/name)
    for sub,arr in [('edits',manual),('merged',np.where(manual==254,auto_mask,np.where(manual==8,255,manual)).astype('u1'))]:
        target=folder/sub/name
        temp=target.with_name(target.stem+'.part.png')
        png(temp,arr)
        os.replace(temp,target)

def reviewed(folder):
    rows=[]
    index=read_json(folder/'index.json')
    source=Path(index['source'])
    if 'VividHead' in source.parts:raise ValueError('留出研究素材不可进入复训')
    for a in index['frames']:
        if not a['valid']:continue
        name=a['name']
        if not (folder/'edits'/name).exists():continue
        mask=changes(folder,name)
        mask[mask==254]=255
        if ((mask<7)|(mask==8)).sum()<25:continue
        rows.append((load_image(folder/'rgb'/name)[:,:,::-1],mask,load_image(folder/'prior'/name)//255))
    if not rows:raise ValueError('没有可用的人工修订像素')
    return rows

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('video',type=Path);p.add_argument('folder',type=Path)
    p.add_argument('--model',type=Path,default=MODEL)
    p.add_argument('--start',type=int,default=0)
    p.add_argument('--count',type=int,default=240)
    p.add_argument('--threshold',type=float,default=.75)
    auto(**vars(p.parse_args()))
