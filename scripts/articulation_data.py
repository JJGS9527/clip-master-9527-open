"""Decode independent synchronized speech clips. Never splice consecutive shots."""
import argparse
import concurrent.futures as cf
import hashlib
import json
import os
from pathlib import Path
import subprocess
import threading

import cv2
import numpy as np
import onnxruntime as ort

local = threading.local()


def initialize(model):
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    local.mesh = ort.InferenceSession(str(model),sess_options=opts,providers=['CPUExecutionProvider'])
    local.face = cv2.CascadeClassifier(cv2.data.haarcascades+'haarcascade_frontalface_default.xml')


def points(frame,region):
    if region is None:
        boxes = local.face.detectMultiScale(cv2.cvtColor(frame,cv2.COLOR_BGR2GRAY),1.12,5,minSize=(65,65))
        if not len(boxes):
            return None,None
        x,y,w,h = max(boxes,key=lambda a:a[2])
        region = np.array([x+w*.5,y+h*.5]),1.58*max(w,h),0.
    center,size,angle = region
    co,si = np.cos(angle),np.sin(angle)
    m = np.array([[co,-si],[si,co]])*(size/256)
    chip = cv2.warpAffine(frame,np.column_stack([m,center-m@np.array([127.5,127.5])-.5]),
                          (256,256),flags=cv2.WARP_INVERSE_MAP|cv2.INTER_LINEAR)
    image = cv2.cvtColor(chip,cv2.COLOR_BGR2RGB).astype(np.float32)/255
    session = local.mesh
    raw,conf,_ = session.run(None,{session.get_inputs()[0].name:image[None]})
    p = raw[0].reshape(478,3)[:,:2]@m.T+center-m@np.array([128,128])
    if conf.ravel()[0]<0 or not np.isfinite(p).all() or np.linalg.norm(p[78]-p[308])<19:
        return None,None
    axis = p[263]-p[33]
    co,si = axis/max(1,np.linalg.norm(axis))
    rot = np.array([[co,-si],[si,co]])
    q = p@rot
    return p,((q.min(0)+q.max(0))*.5@rot.T,1.5*np.ptp(q,axis=0).max(),np.arctan2(si,co))


def measure(track):
    # Coordinates relative to the eye line and interocular distance.
    axis = track[:,263]-track[:,33]
    scale = np.linalg.norm(axis,axis=1)
    mat = np.stack([axis,axis[:,::-1]*[-1,1]],2)
    p = (track-track[:,[168]])@mat/scale[:,None,None]**2
    width = np.linalg.norm(track[:,78]-track[:,308],axis=1)
    gap = np.linalg.norm(track[:,13]-track[:,14],axis=1)/width
    l,r = (p[:,ids].mean(1) for ids in ([205,206,216,36],[425,426,436,266]))
    spread = (r[:,0]-l[:,0])*.5
    height = (l[:,1]+r[:,1])*.5
    muscle = np.column_stack([spread,height])
    return gap,width,muscle-np.median(muscle,axis=0)


def clip(source,folder,ffmpeg,actor):
    # Muxed inputs can have a non-zero stream origin. Use one decoder and
    # retain the relative offsets. Pad late audio with silence.
    dest = folder/(actor+'-'+source.stem+'.npz')
    if dest.exists():
        return
    ff = [str(ffmpeg),'-nostdin','-loglevel','error','-threads','2','-i',str(source)]
    probe = cv2.VideoCapture(str(source),cv2.CAP_FFMPEG,[cv2.CAP_PROP_N_THREADS,1])
    w,h = (int(probe.get(k)) for k in [3,4])
    probe.release()
    if min(w,h)<72 or max(w,h)>2200:
        raise ValueError('unsupported dimensions')
    wav = folder/(dest.stem+'.f32')
    cmd = ff+['-map','0:v:0','-vf','fps=30:start_time=0','-t','20','-pix_fmt','bgr24','-threads','1','-f','rawvideo','-',
              '-map','0:a:0','-vn','-af','aresample=16000:async=1:first_pts=0','-ac','1','-ar','16000','-t','20','-f','f32le','-y',str(wav)]
    raw = subprocess.check_output(cmd)
    frames = np.frombuffer(raw,np.uint8).reshape(-1,h,w,3)
    sound = np.fromfile(wav,dtype='<f4')
    if not len(sound) or np.max(abs(sound))<.01 or abs(len(frames)/30-len(sound)/16000)>.24:
        raise ValueError('missing audio or duration mismatch')
    track,valid,region = [],[],None
    chips = []
    grid = np.mgrid[0:54,0:100][::-1].transpose(1,2,0).astype(np.float32)
    grid = (grid-[49.5,20.5])/76
    for i,frame in enumerate(frames):
        p,region = points(frame,region)
        if p is None:
            p,region = points(frame,None)
        valid.append(p is not None)
        if p is None:
            if not track:raise ValueError('tracking failed at start')
            p = track[-1]
        d = p[308]-p[78]
        mat = np.stack([d,[-d[1],d[0]]],1)
        coords = grid@mat.T+(p[308]+p[78])*.5
        chip = cv2.remap(frame,coords.astype(np.float32),None,cv2.INTER_CUBIC)
        chips.append(chip[:,:,::-1])
        track.append(p)
    if len(track)<30 or np.mean(valid)<.95:
        raise ValueError('invalid face track')
    track = np.array(track)
    gap,width,cheeks = measure(track)
    inner = [78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95]
    axis = track[:,308]-track[:,78]
    mat = np.stack([axis,axis[:,::-1]*[-1,1]],2)
    centered = track[:,inner]-(track[:,[78]]+track[:,[308]])*.5
    lip = centered@mat/width[:,None,None]**2*76+[49.5,20.5]
    ok = np.array(valid)&(gap<.55)&(np.linalg.norm(np.diff(track[:,4],axis=0,prepend=track[:1,4]),axis=1)<.45*width)
    np.savez(dest,chip=np.array(chips),lip=lip.astype('f'),valid=ok,gap=gap.astype('f'),width=width.astype('f'),
             muscle=cheeks.astype('f'),wave=sound,actor=actor,sha256=hashlib.sha256(source.read_bytes()).hexdigest())
    print(actor,source.stem,len(track),round(float(np.median(width)),1),flush=True)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    for name in ['data','output','mesh','ffmpeg']:
        parser.add_argument(name,type=Path)
    parser.add_argument('--extra',type=Path,help='JSON list of {actor, path} relative to the manifest')
    parser.add_argument('--workers',type=int,default=2)
    opts = parser.parse_args()
    opts.output.mkdir(exist_ok=True,parents=True)
    cv2.setNumThreads(1)
    sources = [(f,'crema'+f.stem[:4]) for f in sorted((opts.data/'CREMA-D').glob('*.flv'))]
    sources += [(f,'grid'+f.parent.name) for f in sorted((opts.data/'GRID').glob('s*/*.mpg'))]
    sources += [(f,'eval'+f.stem) for f in sorted((opts.data/'VividHead'/'中文评测').glob('*.mp4'))]
    sources += [(f,'eval'+f.stem) for f in sorted((opts.data/'VividHead').glob('*.mp4')) if f.stem in ('40390','87511')]
    if opts.extra:
        import json
        for row in json.loads(opts.extra.read_text('utf8')):
            who = row['actor']
            if not who.isalnum(): raise ValueError('invalid speaker name')
            sources.append(((opts.extra.parent/row['path']).resolve(),who))
    if len({(a,v.stem) for v,a in sources})!=len(sources):
        raise ValueError('duplicate clip identifier')
    def process(pair):
        try:
            clip(pair[0],opts.output,opts.ffmpeg,pair[1])
        except Exception as exc:
            print('SKIP',pair[0].name,str(exc)[:140],flush=True)
    with cf.ThreadPoolExecutor(opts.workers,initializer=initialize,initargs=(opts.mesh,)) as pool:
        list(pool.map(process,sources))
