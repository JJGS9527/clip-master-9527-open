# SPDX-License-Identifier: GPL-3.0-or-later
"""Offline voice analysis. Bake to editable bone channels, no playback callbacks."""
from pathlib import Path
import math
import aud
import bpy
import numpy as np
from .gait import key


def analyse(filename,fps,strength=1.,cues=()):
    sound=aud.Sound.file(str(filename))
    if sound.length<=0 or sound.length>600*sound.specs[0]:
        raise ValueError('请选择 10 分钟内的独立人声')
    rate=16000
    samples=sound.rechannel(1).resample(rate,1).data().ravel()
    if not len(samples) or not np.all(np.isfinite(samples)):
        raise ValueError('没有可分析的人声')
    count=max(1,math.ceil(len(samples)*fps/rate))
    width=960
    data=np.pad(samples,(width//2,width//2+2))
    window=np.hanning(width)
    energy=[]
    freqs=np.fft.rfftfreq(width,1/rate)
    # Energy, voiced formant bands and high frequency frication. No network,
    # recognizer or language-specific dependency for arbitrary recordings.
    for i in range(count):
        start=round(i*rate/fps)
        span=data[start:start+width]
        spectrum=np.abs(np.fft.rfft(span*window))**2
        bands=[spectrum[(freqs>=a)&(freqs<b)].sum() for a,b in [(80,400),(400,1000),(1000,1900),(1900,3300),(3300,7600)]]
        energy.append([np.sqrt(np.mean(span**2)),*bands])
    arr=np.asarray(energy)
    envelope=arr[:,0]
    top=np.percentile(envelope,96)
    if top<.0001:
        top=float(envelope.max())
    if top<.0001:
        raise ValueError('录音是静音，请更换音频')
    floor=min(.13*top,max(.023*top,np.percentile(envelope,10)*1.45))
    amount=np.clip((envelope-floor)/(top-floor),0,1)**.48
    bands=arr[:,1:]/(arr[:,1:].sum(axis=1,keepdims=True)+1e-10)
    mouth=np.clip(.76+bands[:,1]*.6-bands[:,4]*.6,.25,1.1)*amount
    spread=np.clip(.91+.64*bands[:,3]-.36*bands[:,0]+.3*bands[:,4],.52,1.17)
    # Optional timed pronunciation cues refine rounded vowels and lip closures.
    for cue in cues:
        start=max(0,round(cue['start']*fps))
        end=min(count,round(cue['end']*fps))
        if end<=start:
            continue
        kind=cue['shape']
        x,y={'round':(.56,.84),'wide':(1.12,.61),'open':(1.,1.13),
             'neutral':(.91,.88),'closed':(.89,0.)}[kind]
        spread[start:end]=x
        mouth[start:end]=np.minimum(1.18,amount[start:end]*y*1.14)
        if cue.get('seal'):
            mouth[start:min(end,start+1)]=0
    def smooth(v):
        return np.convolve(np.pad(v,1,mode='edge'),[.22,.61,.17],mode='valid')
    opening=np.maximum(.065,np.minimum(1.22,smooth(mouth)*strength+.05))
    opening[amount<.012]=.065
    for cue in cues:
        if cue.get('seal'):
            i=round(cue['start']*fps)
            if 0<=i<count:
                opening[i]=.065
    width_curve=smooth(.96+(spread-.96)*np.clip(amount*3,0,1))
    return list(zip(width_curve,opening))


def drive(scene,rig,filename,first=1,strength=1.,cues=(),add_sound=True):
    absolute=str(Path(bpy.path.abspath(filename)).resolve())
    if not Path(absolute).is_file():
        raise ValueError('请先选择本机人声文件')
    fps=scene.render.fps/scene.render.fps_base
    if not 1<=fps<=120:
        raise ValueError('适用帧率范围为 1 到 120')
    bones=[b for b in ('Jaw','ProfileJaw','Auto.Mouth') if rig.pose.bones.get(b)]
    if not bones:
        raise ValueError('未找到嘴部控制。旧版猪大山请先新建新版场景')
    values=analyse(absolute,fps,strength,cues)
    if add_sound:
        seq=scene.sequence_editor_create()
        old=[s for s in seq.strips if s.type=='SOUND' and s.get('dashan_actor')==rig.name]
        busy={s.channel for s in seq.strips if s not in old}
        ch=next((n for n in range(1,129) if n not in busy),None)
        if not ch:
            raise ValueError('没有空闲声音轨道')
        strip=seq.strips.new_sound('猪大山 2D · 人声',absolute,ch,first)
        try:
            strip.sound.pack()
            strip['dashan_actor']=rig.name
        except Exception:
            seq.strips.remove(strip)
            raise
        for s in old:
            seq.strips.remove(s)
    ad=rig.animation_data_create()
    if ad.action:
        old_action=ad.action
        old_action.use_fake_user=True
        ad.action=old_action.copy()
        ad.action.name='口型 · '+rig.name
        for layer in ad.action.layers:
            for strip in layer.strips:
                bag=strip.channelbag(ad.action_slot)
                if bag:
                    for curve in list(bag.fcurves):
                        if curve.data_path in {'pose.bones["'+b+'"].scale' for b in bones} and curve.array_index in (0,1):
                            bag.fcurves.remove(curve)
    for bone in bones:
        for index,(x,y) in enumerate([(.96,.065),*values,(.96,.065)]):
            f=first+index-1
            key(rig,bone,'scale',0,f,float(x))
            key(rig,bone,'scale',1,f,float(y if bone!='Auto.Mouth' else .82+.98*y))
    scene.frame_end=max(scene.frame_end,first+len(values)-1)
    scene.frame_set(first)
    return len(values)
