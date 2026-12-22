from pathlib import Path
import json
import os
import numpy as np
import cv2

PKG = Path(__file__).resolve().parent
WORK = PKG.parents[2]
OUT = WORK/'测试工程/口腔标注与三维合成'
ORIG = WORK/'临时文件/同开口发音与显隐'
MEDIA = WORK/'测试工程/同开口发音与显隐/媒体'
MESH = PKG.parents[1]/'apps/desktop/resources/mg/models/facemesh/face_landmarks_478.onnx'
if not MESH.is_file():
    MESH = PKG.parents[1]/'mg/models/facemesh/face_landmarks_478.onnx'
NAMES = ['皮肤','嘴唇','上排牙齿','下排牙齿','舌面','舌尖区','口腔暗部','牙龈']
PALETTE = np.zeros((256,3),np.uint8)
PALETTE[:8] = [[23,33,48],[212,77,107],[85,217,223],[247,191,90],[147,117,230],[250,136,71],[6,8,19],[113,195,147]]
PALETTE[8]=[236,241,254]
PALETTE[255] = [104,108,121]
cv2.setNumThreads(1)

def write_json(path,data):
    path = Path(path)
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp = path.with_suffix('.writing')
    tmp.write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,indent=2),'utf8')
    os.replace(tmp,path)

def read_json(path):
    return json.loads(Path(path).read_text('utf-8-sig'))

def png(path,arr):
    path.parent.mkdir(exist_ok=True,parents=True)
    data = arr[...,::-1] if arr.ndim==3 else arr
    cv2.imencode('.png',data)[1].tofile(str(path))

def archive(path,**data):
    path.parent.mkdir(exist_ok=True,parents=True)
    temp = path.with_suffix('.partial')
    with temp.open('wb') as f: np.savez(f,**data)
    os.replace(temp,path)

def catalog(folder):
    write_json(folder/'classes.json',{str(i):dict(name=name,rgb=PALETTE[i].tolist())
                                   for i,name in [*enumerate(NAMES),(8,'牙齿未分排，仅修订'),(255,'不确定或未核对')]})
