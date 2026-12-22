"""Extract aligned motion and same-speaker teeth from one tracked single-person shot sequence.
Use --raw-dir for lossless pre-composite 30 fps face crops, or --reference for a
time-aligned render of the same clip. No project references to the guide video.
"""
from pathlib import Path
import argparse, json, struct
import cv2
import numpy as np
import onnxruntime as ort

root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('mesh',type=Path)
parser.add_argument('source',type=Path)
parser.add_argument('cache',type=Path)
ref=parser.add_mutually_exclusive_group(required=True)
ref.add_argument('--raw-dir',type=Path)
ref.add_argument('--reference',type=Path)
parser.add_argument('--count',type=int,required=True)
args=parser.parse_args()
args.cache.mkdir(parents=True,exist_ok=True)
buf=args.mesh.read_bytes()
length=struct.unpack_from('<I',buf,8)[0]
hdr=json.loads(buf[12:12+length])
assert hdr['points']==478 and abs(hdr['fps']-30)<.01 and 0<args.count<=min(hdr['count'],360)
source=np.frombuffer(buf,'<i2',hdr['count']*956,12+((length+3)//4)*4)
size=np.array([hdr['w'],hdr['h']])
source=source.reshape(-1,478,2)*size/hdr['scale']
opts=ort.SessionOptions()
opts.intra_op_num_threads=2
net=ort.InferenceSession(str(root/'apps/desktop/resources/mg/models/facemesh/face_landmarks_478.onnx'),
                         sess_options=opts,providers=['CPUExecutionProvider'])

def rectified(frame,pts):
    top=[78,191,80,81,82,13,312,311,310,415,308]
    lower=[78,95,88,178,87,14,317,402,318,324,308]
    center=(pts[78]+pts[308])*.5
    width=np.linalg.norm(pts[78]-pts[308])
    if width<3:
        raise ValueError('无法测量参考片口角')
    dx,dy=(pts[308]-pts[78])/width
    axis=np.array([[dx,-dy],[dy,dx]])
    local=(pts-center)@axis/width
    grid=np.linspace(-.5,.5,33)
    u=(np.arange(96)+.5)/96-.5
    def edge(idx):
        coords=np.interp(grid,np.maximum.accumulate(local[idx,0]),local[idx,1])
        return np.interp(u,grid,coords)
    y=edge(top)+(edge(lower)-edge(top))*(.04+.92*(np.arange(40)[:,None]+.5)/40)
    uv=np.stack([np.broadcast_to(u,y.shape),y],axis=2)
    sample=(center+width*uv@axis.T).astype('float32')
    return cv2.remap(frame,sample,None,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)[:,:,::-1]

def crop(points,side=256):
    span=np.ptp(points,axis=0).max()*1.46
    center=(points.max(0)+points.min(0))*.5
    return np.c_[np.eye(2)*(span/side),center-span*.5]

cap=cv2.VideoCapture(str(args.source))
guide=cv2.VideoCapture(str(args.reference)) if args.reference else None
if guide:
    assert abs(guide.get(cv2.CAP_PROP_FPS)-30)<.01, '参考文件需要 30 fps'
cap.set(cv2.CAP_PROP_POS_MSEC,hdr['times'][0]*1000)
frames=np.lib.format.open_memmap(args.cache/'raw.npy',mode='w+',dtype='uint8',shape=(args.count,512,512,3))
bank=[]
points=[]
for i in range(args.count):
    ok,img=cap.read()
    if not ok:raise ValueError(f'原视频缺少第 {i} 帧')
    bank.append(rectified(img,source[i]*np.array(img.shape[1::-1])/size))
    if args.raw_dir:
        with np.load(args.raw_dir/f'{i:04d}.npz') as record:
            image=np.clip(record['rgb'],0,255).astype('uint8')
            j=min(len(source)-1,round(int(record['source'])*30/25))
            m=record['m'][:2]*np.array([img.shape[1]/960,img.shape[0]/540],dtype=record['m'].dtype)[:,None]
        mat=cv2.invertAffineTransform(m)@np.vstack([crop(source[j]*np.array(img.shape[1::-1])/size),[0,0,1]])
    else:
        ok,g=guide.read()
        if not ok:raise ValueError(f'缺少参考帧 {i}')
        mat=crop(source[i]*np.array(g.shape[1::-1])/size,512)
        image=cv2.cvtColor(cv2.warpAffine(g,mat,(512,512),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP),cv2.COLOR_BGR2RGB)
        mat=np.array([[2.,0.,0.],[0.,2.,0.]])
    chip=cv2.warpAffine(image,mat,(256,256),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP)
    y,conf,_=net.run(None,{'input_12':chip.astype('float32')[None]/255})
    if conf.item()<0:raise ValueError(f'参考脸部定位失败 {i}')
    points.append(y.reshape(478,3)[:,:2]@mat[:,:2].T+mat[:,2])
    frames[i]=image
cap.release()
if guide:guide.release()
frames.flush()
np.save(args.cache/'modelpts.npy',np.stack(points))
np.save(args.cache/'dent.npy',np.stack(bank))
print(len(points),'paired frames')
