"""Measure same-aperture rankings on held-out frame grades and timed GRID words.

Run after train_articulation.py. Uses fixed timing and the editor's 3-frame
speech lag for the baseline. Predicted visibility is not tongue-tip position.
"""
import argparse
import json
from pathlib import Path
import numpy as np
import onnxruntime as ort
from articulation_features import align_audio
from train_articulation import load, SCALE


def baseline(session, raw, n):
    pcm = np.pad(raw,(3440,12000))
    x = np.array([session.run(None,{'pcm':pcm[off:off+4720][None,None]})[0].ravel()
                  for off in range(0,round(n*16000/30)+3200,320)])
    b = np.vstack([x[0],x[:-1]])
    c = np.vstack([b[0],b[:-1]])
    sm = .56*x+.31*b+.13*c
    clock = (np.arange(n)+3)*50/30
    i = clock.astype(int)
    return (sm[i]+(sm[i+1]-sm[i])*(clock-i)[:,None])[:,[4,3]]


def word(segments, frame, ms):
    tick = (frame/30+ms/1000)*25000
    return next((w for a,b,w in segments if int(a)<=tick<int(b) and w not in ('sil','sp')),None)


def evaluate(args):
    rows = json.loads(args.review.read_text('utf8'))
    lookup = {(r['file'],r['frame']):[v if v is not None else np.nan for v in (r['enamel'],r['tongue'])] for r in rows}
    opts = ort.SessionOptions()
    opts.inter_op_num_threads = opts.intra_op_num_threads = 1
    sess = ort.InferenceSession(str(args.old),sess_options=opts,providers=['CPUExecutionProvider'])
    report = {}
    for phase in ('chinese','near','test'):
        d = load(args.run,lookup,phase)
        words,original = {},{}
        for file in sorted({n for n,i in d['files']}):
            with np.load(args.run/'features'/file) as f, np.load(args.clips/file) as c:
                ms = int(f.get('syncMs',0))
                original[file] = baseline(sess,align_audio(c['wave'],ms),len(c['gap']))
                if file.startswith('grids2-'):
                    alignment = args.grid/'s2'/(Path(file).stem.split('-')[1]+'.align')
                    segs = [line.split() for line in alignment.read_text().splitlines() if line.strip()]
                    words[file] = [word(segs,i,ms) for i in range(len(c['gap']))]
        values = {'baseline':np.stack([original[file][i] for file,i in d['files']])}
        for key in ('point','ranked'):
            values[key] = np.load(args.run/(phase+'-'+key+'.npy'))[:,:2]
        refs = {k:i for i,k in enumerate(d['files'])}
        reviewed = []
        for a,b in zip(rows[::2],rows[1::2]):
            if a['split']!='validation': continue
            i,j = [refs.get((v['file'],v['frame'])) for v in (a,b)]
            if i is None or j is None:continue
            assert a['file'].split('-')[0]==b['file'].split('-')[0] and abs(d['gap'][i]-d['gap'][j])<=.01
            reviewed.append((i,j))

        def assess(pairs,labels,eps):
            if not len(pairs):return None
            a,b = np.array(pairs).T
            diff = labels[a,:2]-labels[b,:2]
            result = {}
            for k,name in enumerate(('enamel','tongue')):
                valid = np.isfinite(diff[:,k])&(abs(diff[:,k])>eps[k])
                item = {'pairs':int(valid.sum())}
                for tag,pred in values.items():
                    correct = .5+.5*np.sign((pred[a,k]-pred[b,k])*diff[:,k])
                    item[tag] = round(float(correct[valid].mean()),5) if valid.any() else None
                result[name] = item
            return result
        w = [words[f][k] if f in words else None for f,k in d['files']]
        cross = [(i,j) for i,j in d['pairs'] if w[i] and w[j] and w[i]!=w[j]]
        res = dict(automatic=assess(d['pairs'],d['label'],SCALE*.58),
                   pairedGrades=assess(reviewed,d['marks'],[.5,.5]),
                   differentWord=assess(cross,d['label'],SCALE*.58))
        report[phase] = res
        print(phase,res,flush=True)
    args.output.write_text(json.dumps(report,indent=2),'utf8')


if __name__=='__main__':
    p = argparse.ArgumentParser()
    for arg in ('run','clips','review','grid','old','output'):
        p.add_argument(arg,type=Path)
    evaluate(p.parse_args())
