"""Prepare a calibrated reference for one 30 Hz effect segment (max 12 s).
The reference is a measured, time-aligned 478-point sequence. Only rectified
inner-mouth samples, not a face crop, are sent to the editor.
"""
from pathlib import Path
import sys, json, struct, wave, hashlib
import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.linalg import solve

def measure(source):
    width = np.linalg.norm(source[:,308]-source[:,78], axis=1)
    axis = (source[:,308]-source[:,78])/width[:,None]
    center = (source[:,308]+source[:,78])*.5
    normal = axis[:,::-1]*[-1,1]
    tangent = np.stack([axis,normal],axis=2)
    local = (source-center[:,None,:]) @ tangent/width[:,None,None]
    grid = np.linspace(-.5,.5,33)
    top = [78,191,80,81,82,13,312,311,310,415,308]
    bottom = [78,95,88,178,87,14,317,402,318,324,308]
    def edge(p, ids):
        return np.interp(grid,np.maximum.accumulate(p[ids,0]),p[ids,1])
    line = np.array([[edge(p,top),edge(p,bottom)] for p in local])
    return width,center,tangent,line

def smoothfit(target, weights, rigidity):
    # Penalise second differences, preserving a constant velocity arc.
    d = np.diff(np.eye(len(target)), n=2, axis=0)
    return solve(np.diag(weights) + rigidity*d.T@d, target*weights, assume_a='pos')

def run(folder, cache, lexicon):
    b = (folder/'媒体/中文口型.kbface').read_bytes()
    size = struct.unpack_from('<I',b,8)[0]
    h = json.loads(b[12:12+size])
    x = np.frombuffer(b,'<i2',h['count']*956,12+((size+3)//4)*4)
    x = x.reshape(-1,478,2)*np.array([h['w'],h['h']])/h['scale']
    p = np.load(cache/'modelpts.npy')
    frames = np.load(cache/'raw.npy', mmap_mode='r')
    n = len(p)
    assert 0 < n <= min(len(x),360) and len(frames)==n and abs(h['fps']-30)<.01
    x = x[:n]
    audit = folder/'验收'
    with wave.open(str(folder/'中文配音.wav')) as w:
        assert w.getsampwidth()==2 and w.getnchannels()==1
        signal = np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(float)
        hop = w.getframerate()//30
    rms = np.sqrt((np.pad(signal,(0,max(0,n*hop-len(signal))))[:n*hop].reshape(n,hop)**2).mean(1))
    voice = np.clip((20*np.log10(.00001+rms/32768)+47)/27,0,1)
    onset = gaussian_filter1d(voice,.86)
    words = json.loads((audit/'对齐字时.json').read_text('utf8'))
    phonemes = {}
    for line in lexicon.read_text('utf8').splitlines():
        parts=line.split()
        if len(parts)>1:
            phonemes.setdefault(parts[0],parts[1])
    contacts = []
    for w in words:
        for j,ch in enumerate(w['word']):
            sound = phonemes.get(ch)
            if sound not in ('p','b','m'):
                continue
            t = (w['startMs']+j*(w['endMs']-w['startMs'])/len(w['word']))*.03
            contacts.append(int(np.clip(round(t-.65),0,n-1)))
    w0,c0,r0,orig = measure(x)
    w1,c1,r1,edge = measure(p)
    gap = np.clip(edge[:,1,16]-edge[:,0,16],0,.72)
    srcGap = np.clip(orig[:,1,16]-orig[:,0,16],0,.72)
    dst = np.zeros(n)
    aspect = np.zeros(n)
    travel = np.zeros((n,3))
    contour = np.zeros((n,33,2))
    textures = np.zeros((n,40,96,4),np.uint8)
    # Match stable facial landmarks. Exclude jaw, mouth and expression-dependent brows.
    stable = [33,133,362,263,168,6,197,195,5,4,98,327,122,351]
    reg = []
    for left,right in zip(p,x):
        a,bb = left[stable], right[stable]
        u,s,vt = np.linalg.svd((a-a.mean(0)).T@(bb-bb.mean(0)))
        reg.append((left-a.mean(0))@(u@vt)*s.sum()/((a-a.mean(0))**2).sum()+bb.mean(0))
    reg = np.array(reg)
    wr,cr,rr,_ = measure(reg)
    dxy = np.einsum('ni,nij->nj',cr-c0,r0)/w0[:,None]
    turn = (rr[:,:,0]*r0[:,:,1]).sum(1)
    profile = np.maximum(0,1-4*np.linspace(-.5,.5,33)**2)
    cuts = [0]+[i for i in h.get('cuts',[]) if i<n]+[n]
    for lo,hi in zip(cuts,cuts[1:]):
        sl = slice(lo,hi)
        def smooth(v,s):return gaussian_filter1d(v[sl],s,axis=0,mode='nearest')
        # Conservative normalisation of the model's over-wide vowel openings.
        k = np.arange(lo,hi)
        v = onset[sl]
        measured = gap[sl]
        target = (.67*measured+.078*v+.02)*np.clip((v-.025)/.25,0,1)
        target = np.clip(target,0,.388)
        weights = np.ones_like(v)
        for i in contacts:
            if not lo<=i<hi:continue
            target[k==i]=0
            weights[k==i]=120
            # Do not let two adjacent stop consonants swallow the intervening vowel.
            release = (k>=i+2)&(k<=i+3)
            target[release]=np.maximum(target[release],.195*v[release])
            weights[release]=2
        # Let the lips decelerate before contact. A single closed frame between
        # two high apertures looks like a dropped frame at normal speed.
        for i in contacts:
            if not lo<=i<hi:continue
            for j,limit in ((i-1,.029),(i+1,.056)):
                use = (k==j)&(weights<90)
                target[use]=np.minimum(target[use],limit)
                weights[use]=12
        fitted = smoothfit(target, weights, 1.52)
        fitted[fitted<.022]=0
        dst[sl]=np.clip(fitted,0,.419)
        relative = wr[sl]/w0[sl]
        ratio = relative/np.clip(np.median(relative),.85,1.13)
        width = .68*ratio + .32*(np.median(w0[sl])/w0[sl])
        aspect[sl] = np.clip((1/gaussian_filter1d(width,.76,mode='nearest')-1)/.165,-.94,.94)
        # Keep the smile and pitch. Follow a portion of the matched corner translation.
        shift = smooth(dxy,1.03)
        shift -= np.median(shift,axis=0)*.42
        travel[sl,:2]=shift*[.49,.69]
        travel[sl,2]=smooth(turn,1.16)*.45
        refCenter=edge.mean(1)
        # On closing, preserve the visible seam instead of flattening the lips to a line.
        mid = .46*smooth(refCenter,.87) + .36*smooth(orig.mean(1),1.4) + .18*orig[sl].mean(1)
        mid += (.15*(dst[sl]-smooth(gap,.85))[:,None])*profile
        rawShape = (edge[:,1]-edge[:,0])/np.maximum(.08,gap[:,None])
        rawShape[gap<.075] = profile
        shape = .76*smooth(rawShape,.9) + .24*profile
        shape = np.clip(shape/np.maximum(.85,shape[:,16:17]),0,1.1)
        contour[sl,:,0] = mid-.5*dst[sl,None]*shape
        contour[sl,:,1] = mid+.5*dst[sl,None]*shape
        # Unwrap a single coherent tooth row, then filter lightly in its own coordinates.
        for i in k:
            u = (np.arange(96)+.5)/96-.5
            top,bot = [np.interp(u,np.linspace(-.5,.5,33),e) for e in edge[i]]
            y = top[None,:]+(bot-top)[None,:]*(.062+.876*(np.arange(40)[:,None]+.5)/40)
            uv = np.stack([np.broadcast_to(u,y.shape),y],axis=2)
            sample = (c1[i]+w1[i]*uv@r1[i].T).astype('float32')
            textures[i,:,:,:3] = cv2.remap(frames[i],sample,None,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
            textures[i,:,:,3] = 255
        steady = textures[sl,:,:,:3].astype('float32')
        for i in k:
            # When a measured interval is occluded choose the nearest usable time, never a different shot.
            cost=np.abs(k-i)*.062+np.abs(gap[sl]-dst[i]*1.06)*.57+np.maximum(.12-gap[sl],0)*4
            j = int(np.argmin(cost))
            rgb = steady[j]
            near = [z for z in (j-1,j+1) if 0<=z<len(k) and abs(measured[j]-measured[z])<.073]
            if near:rgb=.72*rgb+.28*steady[near].mean(0)
            detail = rgb-cv2.GaussianBlur(rgb,(0,0),1.8)
            textures[i,:,:,:3]=np.clip(rgb+detail*.67,0,255).astype('uint8')
    # Optional high-frequency tooth detail from the same speaker. Only use an
    # uninterrupted row with a clearly separated darker region below it.
    donor = cache/'dent.npy'
    if donor.exists():
        library = np.load(donor)
        assert len(library)>=n
        def score(j):
            if not .22<srcGap[j]<.39:return -1
            g=library[j,:,:,1].astype(float)
            continuity=(g[5:12,26:70].mean(0)>85).mean()
            return g[5:12,24:72].mean()-g[25:33,24:72].mean()+60*continuity
        j=max(range(n),key=score)
        if score(j)>125:
            y,xgrid=np.mgrid[:40,:96].astype('float32')
            top=library[j].astype('float32')
            light=textures[:,4:13,22:74,1].mean((1,2))
            for lo,hi in zip(cuts,cuts[1:]):
                exposure=gaussian_filter1d(light[lo:hi],1.25)
                for i in range(lo,hi):
                    if dst[i]<.055:continue
                    show=np.clip((exposure[i-lo]-36)/68,0,1)
                    tooth=.044+.055*show
                    edgeY=(y+.5)*dst[i]/40
                    sy=np.clip(16+(edgeY-tooth)*(33/srcGap[j]),1,32)
                    sx=np.clip((xgrid-47.5)*(1+.092*aspect[i])+47.5,0,95)
                    sample=cv2.remap(top,sx.astype(np.float32),sy.astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
                    mask=np.clip((tooth+.026-edgeY)/.043,0,1)
                    mask*=np.clip((39-np.abs(xgrid-47.5))/10,0,1)
                    mask*=np.clip((dst[i]-.055)/.102,0,1)*(.46+.33*show)
                    rgb=textures[i,:,:,:3].astype(float)
                    rgb+=mask[:,:,None]*(sample*(.76+.21*show)-rgb)
                    textures[i,:,:,:3]=np.clip(rgb,0,255).astype('uint8')
            print('Tooth reference',j,'score',round(score(j),2))
    def track(values):
        return [dict(frame=i,value=round(float(v),6),ease='linear') for i,v in enumerate(values)]
    (audit/'连续动作.json').write_text(json.dumps(dict(opening=track(dst/.425),rounding=track(aspect))),'utf8')
    (audit/'动作约束.json').write_text(json.dumps(dict(contacts=contacts,cuts=cuts,reference=gap.tolist(),original=srcGap.tolist(),fitted=dst.tolist()),indent=2),'utf8')
    with (folder/'媒体/口腔参考.kblipref').open('wb') as out:
        out.write(struct.pack('<4sII',b'KBMR',1,n)+hashlib.sha256(b).digest())
        for i in range(n):
            row=np.r_[h['times'][i],dst[i],travel[i],contour[i].flatten()]
            assert len(row)==71 and np.isfinite(row).all()
            out.write(row.astype('<f4').tobytes())
            out.write(textures[i].tobytes())
    print('contacts',contacts,'gap',np.percentile(dst,[10,50,90]),'acceleration',abs(np.diff(dst,2)).mean(),'travel',np.percentile(travel,[5,95],axis=0))

if __name__=='__main__':
    run(*map(Path,sys.argv[1:]))
