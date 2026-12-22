"""Make a registered 30 Hz training sequence and a disjoint held-out suffix from one tracked clip.
Run from scripts with python -m oral_lab.adapt_recording. The original bank is read-only.
"""
from .reference_bank import crop, sequence, predict, session, codes, sound_keys, read
from pathlib import Path
import argparse, struct, json, cv2, numpy as np

def prepare(video, mesh, person, models, ffmpeg, work, seconds):
    work.mkdir(exist_ok=True,parents=True)
    raw=mesh.read_bytes()
    n=struct.unpack_from('<I',raw,8)[0]
    meta=json.loads(raw[12:12+n])
    if meta['points']!=478 or meta['cuts'] or abs(meta['times'][0])>.001:
        raise ValueError('Expected a single shot tracked from frame zero')
    cap=cv2.VideoCapture(str(video))
    w,h,rate=[cap.get(key) for key in (3,4,5)]
    cap.release()
    if abs(rate-meta['fps'])>.01 or not 3<=seconds<=30:
        raise ValueError('Use a native frame rate mesh and 3–30 seconds')
    count=min(meta['count'],int(rate*seconds))
    if count != meta['count']: raise ValueError('The track must cover only the requested shot')
    p=np.frombuffer(raw,'<i2',count*956,12+((n+3)//4)*4).reshape(-1,478,2)*np.array([w,h])/meta['scale']
    gap=np.linalg.norm(p[:,13]-p[:,14],axis=1)/np.maximum(1,np.linalg.norm(p[:,78]-p[:,308],axis=1))
    duration=int(count*30/rate)//4*4
    idx=np.minimum(count-1,np.rint(np.arange(duration)*rate/30).astype(int))
    target=crop(video,p,0,gap)[idx]
    gap=gap[idx]
    x=sequence(target,gap)
    occlusion=session(models/'occlusion-v1.onnx')
    labels=predict(occlusion,x)
    guide=codes(gap,sound_keys(ffmpeg,video,0,duration,session(models/'articulation-v1.onnx')))
    ctrl=np.zeros((duration,4),'f')
    ctrl[:,0]=gap
    player=session(person/'lower-rgb.onnx')
    for i in range(0,duration,4):
        controls=ctrl[np.clip(np.arange(i-1,i+5),0,duration-1)][None]
        y=player.run(None,{'controls':controls,'parts':np.float32([[.85,.85,.78,.72,.9,.85,.84,.74]])})[0]
        colors=y.reshape(4,3,144,192)[:,:,26:74,48:144]
        x[i:i+4,:,:,:3]=np.uint8(np.rint(np.clip(colors,0,1)*255)).transpose(0,2,3,1)
    surfaces=predict(occlusion,x)
    keys,bank=read(person)
    enrollment=json.loads((person/'capture.json').read_text('utf8'))
    boundary=int(round(enrollment['seconds']*30))
    used=np.array(enrollment['reference']['frames'])
    if used.max()>=boundary or duration-boundary<36:
        raise ValueError('Need at least 1.2 seconds outside enrollment')
    # Never supervise on the exact frames of the reference bank.
    ids=np.arange(2,boundary-5)
    ids=ids[(np.abs(ids[:,None]+2-used[None,:]).min(axis=1)>2)]
    test=np.arange(boundary+6,duration-4,4)
    if len(ids)<20: raise ValueError('Too few independent training windows')
    np.savez(work/'my-train.npz',x=x.transpose(0,3,1,2),surfaces=surfaces,code=guide,clean=labels,
        target=target.transpose(0,3,1,2),keys=keys,bank=bank.astype('f')/255,ids=ids,test=test)
    print('train',len(ids),'validation',len(test)*4,'frames',duration)

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    for name in ['video','mesh','person','models','ffmpeg','work']:ap.add_argument(name,type=Path)
    ap.add_argument('--seconds',type=float,default=16)
    prepare(**vars(ap.parse_args()))
