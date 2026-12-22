"""Per-person real speech references. No source path is embedded in the binary."""
from .pixel_data import crop,predict,TRAIN,CHECK
from .common import *
from .render_pairs import session
from articulation_features import windows
import struct,subprocess,hashlib

COUNT=24
DIMS=6
SIZE=15*48*96
NAME='mouth-reference.bin'

def sound_keys(ffmpeg,path,first,count,network):
    if network is None:return np.zeros((count,3),'f')
    raw=np.frombuffer(subprocess.check_output([str(ffmpeg),'-v','error','-nostdin','-ss',str(first/30),'-i',str(path),
        '-t',str(count/30+.25),'-vn','-ac','1','-ar','16000','-f','f32le','-']),'<f4')
    level=float(np.std(raw))
    if .0001<level<.012:raw=raw*min(32.,.036/level)
    pcm=windows(raw,(count+3)//4*4)
    return np.concatenate([network.run(None,{'pcm':a})[0] for a in np.split(pcm,len(pcm)//4)])[:count,:3]

def codes(gap,audio):
    speed=np.r_[0,gap[2:]-gap[:-2],0]
    return np.column_stack([gap,np.clip(speed,-.2,.2),audio[:,:3]]).astype('f')

def sequence(rgb,gaps):
    x,y=np.meshgrid(np.arange(96),np.arange(48))
    h=70*gaps[:,None,None]*np.maximum(0,1-((x-47.5)/35)**2)**.65
    gap=np.uint8(255*np.clip(np.minimum(.28*h+y-19.5,.72*h+19.5-y)+.45,0,1))
    return np.concatenate([np.stack([cv2.resize(v,(96,48),interpolation=cv2.INTER_AREA) for v in rgb]),gap[:,:,:,None]],3)

def select(target,maps,code,candidates,preferred=()):
    # Cover aperture, opening/closing velocity, phonation and observed texture.
    # Keep high-confidence tongue protrusions out of the generic enamel bank.
    ids=np.asarray(candidates,dtype=int)
    ids=ids[(code[ids,0]>.045)&(code[ids,0]<.49)]
    if len(ids)<COUNT:return None
    clean=maps[ids].astype('f')/255
    amount=clean[:,2:6].mean((2,3))
    peak=clean[:,11].max((1,2))
    grey=target[ids,:,31:68,37:155].mean(1).astype('f')
    detail=np.abs(np.diff(grey,axis=2)).mean((1,2))
    quality=np.clip(detail/(np.median(detail)+1e-4),.3,1.6)
    features=np.column_stack([code[ids]*[19,5,1.7,1.7,1.3],amount*[14,14,11,9],peak])
    wanted=list(preferred)
    picks=[]
    for k in wanted:
        if k in ids and k not in picks:picks.append(int(k))
    for slot in range(COUNT-len(picks)):
        if not picks:
            index=int(np.argmax(quality))
        else:
            taken=np.where(np.isin(ids,picks))[0]
            dist=((features[:,None]-features[taken])**2).sum(2).min(1)
            near=np.min(abs(ids[:,None]-np.array(picks)[None]),1)
            score=(dist+.012)*(.6+quality*.4)*np.clip(near/4,0,1)
            if any(peak[np.where(ids==k)[0][0]]>.65 for k in picks):score[peak>.65]*=.003
            score[near==0]=-1
            index=int(np.argmax(score))
        picks.append(int(ids[index]))
    assert len(set(picks))==COUNT
    picks=np.array(picks)
    order=np.argsort(code[picks,0])
    picks=picks[order]
    key=np.column_stack([code[picks],maps[picks,11].max((1,2))/255]).astype('<f4')
    rgb=target[picks].reshape(COUNT,3,48,2,96,2).transpose(0,1,3,5,2,4).reshape(COUNT,12,48,96)
    oral=maps[picks][:,[2,3,4]].copy()
    oral[:,2]=np.minimum(255,oral[:,2].astype(int)+maps[picks,5])
    return picks,key,np.concatenate([rgb,oral],1).reshape(COUNT,SIZE)

def save(folder,bank):
    ids,keys,data=bank
    blob=b'KBREF01\x00'+keys.tobytes()+data.tobytes()
    assert len(blob)==8+COUNT*(DIMS*4+SIZE)
    (folder/NAME).write_bytes(blob)
    return hashlib.sha256(blob).hexdigest()

def read(folder):
    raw=(folder/NAME).read_bytes()
    assert raw[:8]==b'KBREF01\x00' and len(raw)==8+COUNT*(DIMS*4+SIZE)
    key=np.frombuffer(raw,'<f4',COUNT*DIMS,8).reshape(COUNT,DIMS)
    tex=np.frombuffer(raw,'u1',COUNT*SIZE,8+COUNT*DIMS*4).reshape(COUNT,SIZE)
    return key.copy(),tex.copy()

def enroll(video,pts,first,folder,ffmpeg,visibility,acoustic,visual_only):
    # Only use the adaptation range. Never reuse the evaluation prefix.
    gap=np.linalg.norm(pts[:,13]-pts[:,14],axis=1)/np.maximum(1,np.linalg.norm(pts[:,308]-pts[:,78],axis=1))
    frames=crop(video,pts,first,gap)
    masks=predict(session(visibility),sequence(frames,gap))
    audio=sound_keys(ffmpeg,video,first,len(pts),None if visual_only else session(acoustic))
    bank=select(frames.transpose(0,3,1,2),masks,codes(gap,audio),np.arange(2,len(pts)-2))
    if bank is not None:
        digest=save(folder,bank)
        return dict(sha256=digest,frames=(bank[0]+first).tolist(),visualOnly=visual_only)
    return None
