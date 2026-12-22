"""Speech spectra, visibility targets and motion from independent clip tracks."""
import argparse
import json
import concurrent.futures as cf
from pathlib import Path

import numpy as np

SAMPLES,LEFT = 3920,2280


def basis():
    # Fixed filter bank shared with exported ONNX. 23 frames of 25 ms with
    # a 10 ms step, from -130 to +90 ms relative to each picture.
    bins = np.arange(1,177)
    phase = 2*np.pi*bins[:,None]*np.arange(400)/400
    kernel = np.vstack([np.cos(phase),np.sin(phase)])*np.hanning(400)
    hz = np.geomspace(700+55,700+7000,34)-700
    filt = np.column_stack([np.maximum(0,np.minimum((40*bins-a)/(b-a),(c-40*bins)/(c-b)))
                            for a,b,c in zip(hz,hz[1:],hz[2:])])
    return kernel.astype('f'),(filt/filt.sum(0)).astype('f')


def windows(raw,frames):
    wave = np.pad(raw,(LEFT,SAMPLES+12000))
    idx = np.round(np.arange(frames)*16000/30).astype(int)[:,None]
    return wave[idx+np.arange(SAMPLES)]


def spectra(wave):
    blocks = np.lib.stride_tricks.sliding_window_view(wave,400,axis=1)[:,::160]
    power = np.abs(np.fft.rfft(blocks*np.hanning(400),axis=2)[:,:,1:177])**2
    return np.log(power@basis()[1]+1e-6).astype('f')


def targets(clip):
    """Area fractions and centroid of the visible tongue surface. Occluded
    points are deliberately missing, not zero-height landmark labels."""
    lip,chip = clip['lip'],clip['chip'].astype(np.float32)/255
    n = len(lip)
    x = np.arange(17,83)
    def curve(p):
        return np.array([np.interp(x,np.maximum.accumulate(a[:,0]),a[:,1]) for a in lip[:,p]])
    top,low = curve(list(range(11))),curve([0]+list(range(19,9,-1)))
    v = (np.arange(18)+.5)/18
    y = top[:,None,:]+v[None,:,None]*(low-top)[:,None,:]
    lower = np.floor(y).astype(int).clip(0,52)
    j = np.arange(n)[:,None,None]
    a = chip[j,lower,x]
    img = a+(y-lower)[:,:,:,None]*(chip[j,lower+1,x]-a)
    r,g,b = img.transpose(3,0,1,2)
    rim = (chip[np.arange(n)[:,None],np.rint(top-3).astype(int).clip(0,53),x]+
           chip[np.arange(n)[:,None],np.rint(low+3).astype(int).clip(0,53),x])*.5
    rim = rim[:,10:-10].mean(1)[:,None,None]
    neutral = g/(r+.03)-rim[...,1]/(rim[...,0]+.03)
    def sig(x):
        return 1/(1+np.exp(-np.clip(x,-30,30)))
    inside = ((low-top).clip(min=0)[:,None,:]*np.clip((30-abs(x-49.5))/5,0,1))
    inside = inside/inside.sum((1,2),keepdims=True).clip(min=1)/18
    tooth = sig(34*(neutral-.058))*sig(38*(g-rim[...,1]*.88-.023))
    # A dark recess is a separate state, not labelled tongue by elimination.
    tongue = (1-tooth)*sig(27*(.024-neutral))*sig(33*(r-rim[...,0]*.57)) * sig(18*(r-g-.054))
    tongue *= sig(25*(v[None,:,None]-.225))*sig(34*(.89-v[None,:,None]))*np.clip((24-abs(x-49.5))/7,0,1)
    area = lambda z:(z*inside).sum((1,2))
    t = area(tongue)
    position = area(tongue*v[None,:,None])/t.clip(min=.001)
    return np.column_stack([area(tooth),t,np.where(t>.045,.61-position,np.nan),clip['muscle']]).astype('f')


def align_audio(raw,ms):
    k = int(round(float(ms)*16))
    if k == 0: return raw
    return np.pad(raw,(max(0,-k),max(0,k)))[max(0,k):][:len(raw)]


def process(src,output,offset=0):
    f = output/src.name
    with np.load(src,allow_pickle=False) as clip:
        g = clip['gap']
        y = targets(clip)
        valid = (np.convolve(clip['valid'],np.ones(7),'same')==7)&(g>.083)&(g<.42)
        wave = windows(align_audio(clip['wave'],offset),len(g))
        times = np.arange(len(g))/30+offset/1000
        valid &= (times>=LEFT/16000)&(times<(len(clip['wave'])-SAMPLES+LEFT)/16000)
        level = np.sqrt((wave[:,1400:3000]**2).mean(1))
        valid &= level>max(.0015,np.percentile(level,90)*.045)
        x = spectra(wave)
        who = clip['actor'].item()
        if who=='raw11':
            valid[315:420] = False
        np.savez(f,gap=g,rms=level,width=clip['width'],target=y,valid=valid,
                 spec=x,actor=who,source=clip['sha256'],syncMs=offset)
        print(src.name,len(g),valid.sum(),round(float(np.median(clip['width'])),1),flush=True)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('--offsets',type=Path,help='JSON maps clip.npz to audio sampling offset in ms')
    p.add_argument('--output',type=Path)
    a = p.parse_args()
    offsets = json.loads(a.offsets.read_text('utf8')) if a.offsets else {}
    folder = (a.output or a.root)/'features'
    folder.mkdir(parents=True,exist_ok=True)
    with cf.ThreadPoolExecutor(2) as pool:
        list(pool.map(lambda src:process(src,folder,int(offsets.get(src.name,0))),sorted((a.root/'clips').glob('*.npz'))))
