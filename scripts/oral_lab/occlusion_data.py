"""Registered, consecutive 30 Hz mouth crops for the temporal overlap head.
Supervision is kept separate for mesh-derived, sparse and uncertain targets.
"""
from .common import *
from .learn import stroke_mask
import argparse
from collections import defaultdict

W,H=96,48
X,Y=np.meshgrid(np.arange(W,dtype='f'),np.arange(H,dtype='f'))
PROFILE=np.maximum(0,1-((X-47.5)/35.)**2)**.65

def prior(gap):
    h=70*gap*PROFILE
    return np.uint8(255*np.clip(np.minimum(h*.28+(Y-19.5),h*.72-(Y-19.5))+.45,0,1))

def heat(pt):
    if pt is None:return np.zeros((H,W),'u1')
    return np.uint8(255*np.exp(-((X-pt[0])**2+(Y-pt[1])**2)/14.))

def scale(a,interp=cv2.INTER_NEAREST):
    return cv2.resize(a,(W,H),interpolation=interp)

def synth_frames(root,split):
    manifest=read_json(root/'manifest.json')
    for rec in manifest['rows']:
        if split!='all' and rec['split']!=split:continue
        with np.load(root/rec['file']) as source:
            frames,labels,tip,hidden=map(source.get,['rgb','mask','tip','hidden'])
            n,h,w=labels.shape
            pack=[]
            for rgb,m in zip(frames,labels):
                interior=(m>=2).astype('u1')
                area=np.flatnonzero(interior.any(0))
                if area.size>6:
                    # Register scale, leave natural lip asymmetry and perspective in each frame.
                    span=max(.52*w,min(.80*w,area[-1]-area[0]+1))
                    cx=(area[-1]+area[0])*.5
                    center=interior[:,max(0,int(cx)-4):int(cx)+5].sum(0).mean()
                    ys=np.flatnonzero(interior[:,int(cx)])
                    cy=ys[0]+.28*center if ys.size else .4*h
                    gap=min(.52,center/span)
                else:span=.71*w;cx=w/2;cy=h*.4;gap=0.
                gain=70/span
                a=np.float32([[gain,0,47.5-gain*cx],[0,gain,19.5-gain*cy]])
                col=cv2.warpAffine(rgb,a,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
                pack.append((np.dstack([col,prior(gap)]),a))
            for k in range(1,n-1):
                a=pack[k][1]
                def warp(x):
                    return cv2.warpAffine(x,a,(W,H),flags=cv2.INTER_NEAREST,borderMode=cv2.BORDER_REPLICATE)
                mask=warp(labels[k])
                mask[mask==7]=255
                hits=warp(hidden[k]) & 15
                # High bits store the two visible rows in each neighbouring frame.
                for delta,shift in [(-1,4),(1,6)]:
                    neigh=cv2.warpAffine(labels[k+delta],pack[k+delta][1],(W,H),
                                         flags=cv2.INTER_NEAREST,borderMode=cv2.BORDER_REPLICATE)
                    hits|=(((neigh==2).astype('u1')+2*(neigh==3).astype('u1'))<<shift)
                v=tip[k]
                pt=a@np.r_[v[:2],1] if v[2] else None
                yield np.stack([p[0] for p in pack[k-1:k+2]]),mask,hits,heat(pt),int(bool(v[2]))

def real_frames(entries,review,part):
    by=defaultdict(dict)
    for r in entries:
        if (r['split']=='train')==(part=='train'):
            by[r['file']].setdefault(r['frame'],{})['strokes']=r['strokes']
    for r in review:
        if r['split']==part:by[r['file']].setdefault(r['frame'],{})['point']=r['point']
    for file,marks in by.items():
        with np.load(ORIG/'clips'/file) as src:
            chips,lip,gap=src['chip'],src['lip'],src['gap']
        for k,labels in sorted(marks.items()):
            if k<1 or k>=len(gap)-1:continue
            # Landmarks locate the aperture. Its actual class mask is never an input.
            def center(j):
                shift=19.5-.92*(lip[j,5,1]+.28*(lip[j,15,1]-lip[j,5,1]))
                return np.float32([[.92,0,1.96],[0,.92,shift]])
            def frame(j):
                rgb=cv2.warpAffine(chips[j],center(j),(W,H),borderMode=cv2.BORDER_REPLICATE)
                return np.dstack([rgb,prior(gap[j])])
            x=np.stack([frame(i) for i in range(k-1,k+2)])
            mark=stroke_mask(labels) if 'strokes' in labels else np.full((54,100),255,'u1')
            target=cv2.warpAffine(mark,center(k),(W,H),flags=cv2.INTER_NEAREST,borderValue=255)
            # Weak anterior-tongue point labels supervise only the separate heat map.
            pt,flag=None,-1
            if 'point' in labels:
                flag=int(labels['point'] is not None)
                if flag:pt=center(k)@np.float32([*labels['point'],1])
            yield x,target,np.zeros((H,W),'u1'),heat(pt),flag

def own_frames():
    # 18 partial-enamel strokes on the separate training take. No row guesses.
    d=np.load(OUT/'我1-辅助笔迹.npz')
    from .annotate import initialize,points,crop,MESH,MEDIA
    initialize(MESH)
    cap=cv2.VideoCapture(str(MEDIA/'我1-训练.mp4'))
    for k,m in zip(d['frames'],d['strokes']):
        if k==0:continue
        frames=[]
        cap.set(cv2.CAP_PROP_POS_FRAMES,int(k-1))
        for j in range(3):
            ok,b=cap.read()
            if not ok:break
            p,_=points(b,None)
            if p is None:break
            data=crop(b,p)
            if not data:break
            rgb,inner,outer,a,gap,width=data
            frames.append(np.dstack([scale(rgb,cv2.INTER_AREA),prior(gap)]))
        if len(frames)==3:yield np.stack(frames),scale(m),np.zeros((H,W),'u1'),heat(None),-1
    cap.release()

def save(path,groups):
    rows=list(groups)
    x,y,occ,tip,seen=map(np.stack,zip(*rows))
    archive(path,x=x.transpose(0,1,4,2,3),y=y,occ=occ,tip=tip,seen=seen)
    print(path.stem,len(x),int((seen>0).sum()),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('dest',type=Path)
    p.add_argument('cache',type=Path)
    args=p.parse_args()
    folder=args.cache
    from itertools import chain
    roots=[OUT/'三维训练集',args.dest/'训练补充',args.dest/'等开口训练']
    identities=[{r['seed'] for root in roots for r in read_json(root/'manifest.json')['rows'] if r['split']==split}
                for split in ('train','val')]
    assert not identities[0].intersection(identities[1])
    for split in ('train','val'):
        save(folder/(split+'.npz'),chain(*(synth_frames(src,split) for src in roots)))
    save(folder/'challenge.npz',synth_frames(OUT/'随机动作留出集','all'))
    save(folder/'fixed.npz',synth_frames(OUT/'固定开口样例','all'))
    calibration=args.dest/'验收/渲染校准.npz'
    if calibration.exists():
        with np.load(calibration) as samples:archive(folder/'render_train.npz',**dict(samples))
    rows=read_json(OUT/'真人种子笔迹.json')
    review=read_json(args.dest/'验收/舌尖候选复核.json')
    tr={r['file'].split('-')[0] for r in rows+review if r['split']=='train'}
    assert not any(r['file'].split('-')[0] in tr for r in rows+review if r['split']!='train')
    extra=args.dest/'验收/舌尖补充训练点.json'
    if extra.exists():
        points=read_json(extra)
        held={r['file'].split('-')[0] for r in rows+review if r['split']!='train'}
        assert not any(r['file'].split('-')[0] in held for r in points)
        save(folder/'tip_train.npz',real_frames([],points,'train'))
    save(folder/'real_train.npz',chain(real_frames(rows,review,'train'),own_frames()))
    save(folder/'real_test.npz',real_frames(rows,review,'test'))
