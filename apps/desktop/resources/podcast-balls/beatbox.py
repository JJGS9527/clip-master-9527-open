"""可选离线重编。剪辑高手直接用随包分轨，无需 Python。
独立重编可在安装 numpy、scipy、soundfile 和 FFmpeg 后运行 python beatbox.py。
修改副本内声部拍点.json 的帧、声部、口技或力度，再运行会生成新的分轨目录。
只重做声音。调整起音时间后，需同步修改 Blender 舞台关键帧。
"""
from pathlib import Path
import json, tempfile
import numpy as np, soundfile as sf, scipy.signal as sig, subprocess as sp
base=Path(__file__).resolve().parent
names=['小讲师','小黄','小紫','小绿','小蓝']
roles=['底鼓','踩镲','军鼓','人声贝斯','弹舌旋律']
events=json.loads((base/'声部拍点.json').read_text(encoding='utf-8-sig'))
hits=[(v['帧'],names.index(v['声部']),v['口技'],v['力度']) for v in events]
dur=1024
if not hits or any(not isinstance(f,int) or not 0<=f<dur or not 0<=g<=2 for f,k,ph,g in hits):
 raise ValueError("帧为 0 到 1023 的整数，力度为 0 到 2")
sound=here=Path(tempfile.mkdtemp(prefix='分轨-',dir=base))
bank={39: 'VPFX - Click 3.wav', 41: 'VPFX - Click 5.wav', 58: 'VPFX - High Hat 11.wav', 62: 'VPFX - High Hat 2.wav', 65: 'VPFX - High Hat 3.wav', 67: 'VPFX - High Hat 7.wav', 68: 'VPFX - High Hat 8.wav', 76: 'VPFX - Huh 1.wav', 87: 'VPFX - Kick 12.wav', 89: 'VPFX - Kick 14.wav', 91: 'VPFX - Kick 2.wav', 93: 'VPFX - Kick 26.wav', 94: 'VPFX - Kick 5.wav', 96: 'VPFX - Pop 1.wav', 100: 'VPFX - Pop 6.wav', 125: 'VPFX - Snare 1.wav', 128: 'VPFX - Snare 12.wav', 130: 'VPFX - Snare 14.wav', 132: 'VPFX - Snare 16.wav', 133: 'VPFX - Snare 2.wav', 135: 'VPFX - Snare 4.wav', 137: 'VPFX - Snare 6.wav', 139: 'VPFX - Tom 1.wav'}
def sample(i):
 a,r=sf.read(base/bank[i])
 if a.ndim>1:a=a.mean(1)
 a=a/(np.abs(a).max()+1.e-7)
 pos=np.where(np.abs(a)>.048)[0]
 if not len(pos):raise ValueError(bank[i]+' 没有可用信号')
 a=a[max(pos[0]-round(.003*r),0):min(pos[-1]+round(.14*r),len(a))]
 return sig.resample_poly(a,160,147) if r==44100 else sig.resample_poly(a,48000,r)
from functools import lru_cache
sr=48000
N=dur*1600
parts=np.zeros((5,N,2),'float32')
def norm(x):return x/(max(abs(x).max(),.000001))
def filt(x,f,b='lowpass'):return sig.sosfilt(sig.butter(2,f,fs=sr,btype=b,output='sos'),x)
def hz(x,ratio):return sig.resample_poly(x,1000,round(1000*ratio))
def up(x):return 1.-np.exp(-x*71)
@lru_cache(128)
def note(j,rate=1):return hz(sample(j),rate)
def add(x,y,dt=0):
 w=int(dt*sr);out=np.zeros(max(len(x),len(y)+w));out[:len(x)]=x;out[w:w+len(y)]+=y
 return out
def fit(x,d=.55):
 x=x[:int(sr*d)].copy();k=min(len(x),int(.032*sr));x[-k:]*=np.linspace(1,0,k)**1.26
 x[:22]*=np.linspace(0,1,22)
 return norm(x)
def shifted(x,stretch):
 return np.interp(np.cumsum(stretch),np.arange(len(x)),x,right=0)
def voice(f,k,ph,i):
 if ph=='B':
  x=note([87,94,91][i%3],.886)
  y=note(93,.512)
  x=add(.91*x,.78*filt(y,210))
  return fit(x,.282),.87
 if ph=='b':return fit(note(91,1.077)),.603
 if ph=='hm':return fit(note(76,.816)),.79
 if ph=='t':return fit(note([62,67,58,65][i%4],.92+(i%3)*.055),.087),.395
 if ph=='s':return fit(note(68,.875),.29),.38
 if ph=='K':return fit(add(note([133,135,125][i%3],.922),.48*note(100,1.04)),.197),.796
 if ph=='k':return fit(note([132,128,130][i%3],1.05),.104),.54
 if ph=='PF':return fit(add(note(100,.814),.95*note(137,.838),.016),.218),.846
 if ph=='wow' or ph[0]=='m':
  semi=0 if ph=='wow' else int(ph[1:])
  t=np.arange(int(sr*(.57 if ph=='wow' else .377)))/sr
  vel=2**(semi/12)*(.404+.067*np.exp(-38*t)+.004*np.sin(44*t))
  if ph=='wow':vel=.356+.432*np.sin(6.32*t+.185)**2
  x=shifted(sample(89),vel)
  x=norm(filt(x,780))
  y=shifted(sample(139),vel*.573+.008*np.cos(13*t))
  bass=np.tanh(x*1.6+1.44*norm(filt(y,180)))*.84
  return fit(bass*up(t)*np.exp(-t*1.47),.56),.598
 if ph.startswith('p'):
  a=.918*2**((12 if ph=='pip' else int(ph[1:]))/12)
  x=note(96 if ph!='pip' else 41,a*.858)
  if ph=='pip':return fit(x,.17),.549
  return fit(add(x*.916,note(39,a*.466)*.55),.146),.494
def share(k,f,x,g):
 a=f*1600;z=min(N-a,len(x));p=[0,-.45,.31,-.284,.395][k]
 parts[k,a:a+z]+=x[:z,None]*np.sqrt([1-p,1+p])*g
for i,(f,k,ph,g) in enumerate(hits):
 x,gain=voice(f,k,ph,i);share(k,f,x,g*gain)
for k in range(5):
 tr=parts[k]
 tr[:]=np.tanh(1.36*tr)
 for t,vol in [(.022,.055),(.047,.034),(.086,.051),(.152,.023),(.216,.018)]:
  s=int(sr*t)
  tr[s:]+=tr[:-s,::-1]*vol
 if k==4:
  tr[12000:]+=tr[:-12000,::-1]*.118
 for i in [0,1]:tr[:,i]=filt(tr[:,i],31,'highpass')
 tr[-1800:]*=np.linspace(1,0,1800)[:,None]
mix0=parts.sum(0)
z=np.maximum(1.,np.abs(mix0).max(axis=1)/1.07)
import scipy.ndimage as nd
lim=nd.gaussian_filter1d(nd.maximum_filter1d(z,size=1675)[::15],19)
parts/=np.repeat(lim,15)[:N][None,:,None]
def master(tr):
 sf.write(here/'dry.wav',tr*.45,sr)
 buf=sp.run(['ffmpeg','-nostdin','-hide_banner','-i',str(here/'dry.wav'),'-af','loudnorm=I=-14:TP=-1:LRA=10:print_format=json','-f','null','-'],capture_output=True,encoding='utf8',errors='replace').stderr
 q=json.loads(buf[buf.rfind('{'):buf.rfind('}')+1]);print(q['input_i'],q['input_tp'])
 (here/'dry.wav').unlink(missing_ok=True)
 return min(.45*10**((-13.8-float(q['input_i']))/20),.45*10**((-1.39-float(q['input_tp']))/20),.91/abs(parts).max())
parts*=master(parts.sum(0))
for i in range(5):sf.write(sound/(names[i]+'-'+roles[i]+'.wav'),parts[i],sr,subtype='PCM_24')
sf.write(sound/'五球混音.wav',parts.sum(0),sr,subtype='PCM_24')

print(sound)
