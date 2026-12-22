"""Build paired high-resolution targets directly from real frames and frozen visibility maps."""
from .common import *
import argparse, hashlib, onnxruntime as ort

TRAIN=(2,3,6,11)
CHECK=(9,17,19,24)
UP=[78,191,80,81,82,13,312,311,310,415,308]
LO=[78,95,88,178,87,14,317,402,318,324,308]

def crop(video,pts,first,gap):
    u=(np.arange(192)+.5-96)/140
    v=(np.arange(96)[:,None]+.5-40)/140
    profile=np.maximum(0.,1-4*u*u)**.65
    fade=np.clip((.62-abs(u))/.18,0,1)
    cap=cv2.VideoCapture(str(video),cv2.CAP_FFMPEG,[cv2.CAP_PROP_N_THREADS,3])
    cap.set(1,first)
    frames=[]
    try:
        for p,g in zip(pts,gap):
            ok,im=cap.read()
            assert ok
            axis=p[308]-p[78]
            mat=np.stack([axis,axis[::-1]*[-1,1]],1)
            center=(p[78]+p[308])*.5
            xy=(p-center)@mat/max(1,axis@axis)
            def edge(ix):
                return np.interp(u,np.maximum.accumulate(xy[ix,0]),xy[ix,1])
            a,b=edge(UP),edge(LO)
            top,bot=-.28*g*profile,.72*g*profile
            alpha=np.clip((v-top)/np.maximum(.002,bot-top),0,1)
            dist=np.maximum(0,np.maximum(top-v,v-bot))
            y=v+fade*np.clip((1-alpha)*(a-top)+alpha*(b-bot),-.18,.18)*np.clip(1-dist/.38,0,1)**2
            grid=np.stack([np.broadcast_to(u,y.shape),y],2)@mat.T+center
            chip=cv2.remap(im,grid.astype('f'),None,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT_101)
            frames.append(chip[:,:,::-1])
    finally:cap.release()
    return np.stack(frames)

def predict(sess,seq):
    seq=seq.transpose(0,3,1,2)
    scores=[]
    for i in range(0,len(seq),4):
        ids=np.arange(i,i+4)[:,None]+np.array([-1,0,1])
        inp=seq[np.clip(ids,0,len(seq)-1)].astype('f')/255
        val=sess.run(['surfaces'],{'sequence':inp})[0]
        assert val.shape==(4,16,48,96) and np.isfinite(val).all()
        scores.append(np.uint8(np.rint(255*val)))
    return np.concatenate(scores)[:len(seq)]

def degrade(clean,rng,strong):
    # Smoothly varying camera blur and lowered local contrast. Some teeth and
    # tongue pixels are masked by a narrow low-pass region, not copied from GT.
    rgb=clean[:,:,:,:3].astype('f')
    out=clean.copy()
    phi=rng.uniform(0,6.28)
    for i,f in enumerate(rgb):
        s=(np.sin(phi+i*.092)+1)*.5
        sigma=(.58+.47*s) if not strong else (1.12+.61*s)
        avg=cv2.GaussianBlur(f,(11,11),sigma)
        if strong:
            avg=.80*avg+.20*cv2.GaussianBlur(f,(21,21),4.)
            x=round(46+19*np.sin(phi+i*.13))
            avg[15:33,x-4:x+4]=cv2.GaussianBlur(f,(21,21),4.)[15:33,x-4:x+4]
        out[i,:,:,:3]=np.clip(avg+rng.normal(0,.65,avg.shape),0,255).round()
    return out

def run(source,teacher,cache):
    cache.mkdir(parents=True,exist_ok=True)
    opt=ort.SessionOptions();opt.intra_op_num_threads=2;opt.inter_op_num_threads=1
    sess=ort.InferenceSession(str(teacher),sess_options=opt,providers=['CPUExecutionProvider'])
    rows=[]
    for j in TRAIN+CHECK:
        key='raw'+str(j)
        src=source/key
        with np.load(source/(key+'.npz')) as db:
            pts=np.load(src/'points.npy')
            gaps=db['z'][:,0]; ids=db['windows'].astype('i8')
            width=float(db['width'])
            low=db['raw'][:,26:74,48:144]
        mesh=(src/'speaker.kbface').read_bytes()
        first=json.loads(mesh[12:12+int.from_bytes(mesh[8:12],'little')])['count']+18
        assert len(pts)==len(gaps)
        target=crop(src/'sample.mp4',pts,first,gaps)
        rgb=np.stack([cv2.resize(v,(96,48),interpolation=cv2.INTER_AREA) for v in target])
        diff=float(np.abs(rgb.astype('f')-low).mean())
        assert diff<4.,(key,diff)
        x,y=np.meshgrid(np.arange(96),np.arange(48))
        h=70*gaps[:,None,None]*np.maximum(0,1-((x-47.5)/35)**2)**.65
        prior=np.uint8(255*np.clip(np.minimum(.28*h+y-19.5,.72*h+19.5-y)+.45,0,1))
        inp=np.concatenate([rgb,prior[:,:,:,None]],3)
        rng=np.random.default_rng(792+j)
        clean=predict(sess,inp)
        weak=degrade(inp,rng,False)
        strong=degrade(inp,rng,True)
        packs=np.stack([weak,strong])
        surfaces=np.stack([predict(sess,s) for s in packs])
        np.savez(cache/(key+'.npz'),ids=ids,gaps=gaps,target=target.transpose(0,3,1,2),
                 clean=clean,x=packs.transpose(0,1,4,2,3),surfaces=surfaces)
        row=dict(key=key,width=round(width,2),windows=len(ids),frames=len(gaps),
                 train=j in TRAIN,registrationMAE=round(diff,3),first=first)
        rows.append(row);print(row,flush=True)
    write_json(cache/'sources.json',dict(teacher=hashlib.sha256(teacher.read_bytes()).hexdigest(),rows=rows))

if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('source','teacher','cache'):p.add_argument(k,type=Path)
    run(**vars(p.parse_args()))
