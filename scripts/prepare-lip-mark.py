"""Build a small geometry projection for NVIDIA Audio2Face-3D v2.3 Mark. Model files are separate."""
from pathlib import Path
import sys,numpy as np,json
d=Path(sys.argv[1])
e=np.load(d/'implicit_emo_db.npz')
idx=e['emo_spec_names'].tolist().index(b'g2a_neutral')
emo=e['emo_db'][int(e['emo_spec_start'][idx])+33].reshape(-1).tolist()
a=np.load(d/'model_data.npz')
b=np.load(d/'bs_skin.npz')
target=['jawOpen','mouthClose','mouthPucker','mouthFunnel','mouthStretchLeft','mouthStretchRight','mouthUpperUpLeft','mouthUpperUpRight','mouthLowerDownLeft','mouthLowerDownRight','mouthPressLeft','mouthPressRight']
x=np.stack([b[k].flatten() for k in target])
print(x.shape, np.linalg.norm(x,axis=1))
pca=a['shapes_matrix_skin'].reshape(272,-1)
y=np.linalg.solve(x@x.T+np.eye(len(x))*2,x@pca.T)
tongue=a['shapes_matrix_tongue'][:,:,1].mean(1)
data=dict(version='mark-2.3',names=target,emotion=emo,coeff=y.tolist(),tongue=tongue.tolist())
(d/'lip-projection.json').write_text(json.dumps(data),'utf8')
