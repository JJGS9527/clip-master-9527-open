"""Train an individual voice-driven effect from the original, uncut media of a marked project."""
import sys,os,subprocess,shutil,tempfile,math,json,struct
from pathlib import Path
from datetime import datetime
repo=Path(__file__).resolve().parents[1]
ws=repo.parent
scratch=ws/'临时文件/真人时序口型/训练'
scratch.mkdir(parents=True,exist_ok=True)
for name in ('TEMP','TMP','TMPDIR'):os.environ[name]=str(scratch)
for name in ('TORCH_HOME','CUDA_CACHE_PATH','XDG_CACHE_HOME'):os.environ[name]=str(scratch/name)
os.environ['PYTHONDONTWRITEBYTECODE']='1'
os.environ['OMP_NUM_THREADS']=os.environ['OPENBLAS_NUM_THREADS']='2'
import numpy as np
import cv2,onnxruntime as ort
cv2.setNumThreads(2)
tracker=repo/'apps/desktop/resources/mg/models/facemesh/face_landmarks_478.onnx'

def local(p):
    path=Path(p).resolve(strict=True)
    if not path.is_relative_to(ws):raise ValueError('请使用工作区中的工程和原片')
    return path
def choose():
    if len(sys.argv)>1:return sys.argv[1]
    from tkinter import Tk,filedialog
    window=Tk()
    window.withdraw()
    return filedialog.askopenfilename(title='选择原片已从头识别五官的口型工程',initialdir=str(ws/'测试工程'),filetypes=[('剪辑高手9527 工程',('*.jjgs9527','*.kbproj.json'))])
def roi(p):
    d=p[263]-p[33]
    c,s=d/max(1,np.linalg.norm(d))
    r=np.array([[c,-s],[s,c]])
    pts=p@r
    return ((pts.max(0)+pts.min(0))*.5)@r.T,1.5*np.ptp(pts,axis=0).max(),math.atan2(s,c)
def track(video,mesh,work):
    b=mesh.read_bytes()
    n=struct.unpack_from('<I',b,8)[0]
    h=json.loads(b[12:12+n])
    t=np.array(h['times'])
    if not 120<=len(t)<=360 or np.max(abs(t*30-np.arange(len(t))))>.08:
        raise ValueError('当前训练器需要从原片首帧开始、4 至 12 秒的连续五官定位')
    cap=cv2.VideoCapture(str(video))
    sz=np.array([cap.get(3),cap.get(4)])
    start=max(360,len(t)+16)
    count=min(900,int(cap.get(7))-start)
    if abs(cap.get(5)-30)>.05 or count<180:raise ValueError('请使用至少 19 秒的单人 30 fps 同期有声原片')
    initial=np.frombuffer(b,'<i2',956,12+((n+3)//4)*4).reshape(478,2)*sz/h['scale']
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=2
    opts.inter_op_num_threads=1
    session=ort.InferenceSession(str(tracker),sess_options=opts,providers=['CPUExecutionProvider'])
    def infer(frame,reg):
        center,size,angle=reg
        c,s=np.cos(angle),np.sin(angle)
        m=np.array([[c,-s],[s,c]])*(size/256)
        off=center-m@np.array([127.5,127.5])-.5
        chip=cv2.warpAffine(frame,np.column_stack([m,off]),(256,256),flags=cv2.WARP_INVERSE_MAP|cv2.INTER_LINEAR)
        rgb=cv2.cvtColor(chip,cv2.COLOR_BGR2RGB).astype(np.float32)/255
        raw,conf,_=session.run(None,{session.get_inputs()[0].name:rgb[None]})
        return raw[0].reshape(478,3)[:,:2]@m.T+center-m@np.array([128,128]),float(conf.ravel()[0])
    cap.set(1,start)
    current=roi(initial)
    result=[]
    for i in range(count):
        ok,frame=cap.read()
        if not ok:break
        p,c=infer(frame,current)
        if not result or c<0 or np.linalg.norm(p[4]-result[-1][4])>24:
            if c<0:p,c=infer(frame,roi(initial))
            for _ in range(2):p,c=infer(frame,roi(p))
        if c<0 or not np.isfinite(p).all() or np.linalg.norm(p[78]-p[308])<20:
            raise ValueError('第 %d 帧人物不清晰或已离开画面，请使用同一人连续近景'%(start+i))
        result.append(p)
        current=roi(p)
    cap.release()
    if len(result)<180:raise ValueError('可用帧不足')
    np.save(work/'train-points.npy',np.array(result))
    return start,min(240,len(t))
def main():
    raw=choose()
    if not raw:return
    source=local(raw)
    if not source.name.lower().endswith(('.jjgs9527', '.kbproj.json')):raise ValueError('请选择剪辑高手9527 工程（.jjgs9527 或旧版 .kbproj.json）。')
    data=json.loads(source.read_text('utf-8-sig'))
    assets={a['id']:a for a in data['assets']}
    effects=[c['effect'] for t in data['timelines'] for c in t['clips'] if (c.get('effect') or {}).get('id')=='fx-face-live-lips']
    if len(effects)!=1:raise ValueError('请使用一条实时口型效果的工程')
    v=effects[0]['params']
    refs=json.loads(v.get('mesh') or '[]')
    if len(refs)!=1:raise ValueError('请先完成一段单人原片的五官定位')
    ref=refs[0]
    video=local(assets[ref['a']]['path'])
    mesh=local(ref['f'])
    work=Path(tempfile.mkdtemp(dir=scratch))
    print('正在提取原片后段的本人轨迹',work,flush=True)
    start,n=track(video,mesh,work)
    if '--points-only' in sys.argv:return
    model=local(ws/'库/lipsync-models/stream-mouth/stream-mouth.onnx')
    ffmpeg=next((ws/'库').glob('ffmpeg-*/bin/ffmpeg.exe'))
    folder=source.parent/(source.name[:-12]+'-本人网络-'+datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
    folder.mkdir()
    new=folder/'本人下半脸.kbface'
    shutil.copyfile(mesh,new)
    def run(script,*args):
        subprocess.run([sys.executable,'-B','-u',str(repo/'scripts'/script),*map(str,args)],check=True)
    run('fit-lower-face.py',video,new,tracker,folder,work)
    run('train-speaker-lips.py',video,new,work/'train-points.npy',model,ffmpeg,folder,work,'--start',start,'--test',n)
    ref['f']=str(new)
    v.pop('lowerModel',None)
    v.update(mesh=json.dumps(refs,ensure_ascii=False,separators=(',',':')),lipMode='stream',drive='audio',
        actorMotion=.84,actorTexture=.61,portrait3D=.82,dentition3D=.9,occlusion=.8,
        jawMotion=.78,cheekMotion=.65,temporalMouth=0,lowerRender=0)
    data['name']=data.get('name','')+' · 本人网络'
    project=folder/'本人网络.jjgs9527'
    project.write_text(json.dumps(data,ensure_ascii=False,indent=2),'utf8')
    print('已生成新工程',project)
if __name__=='__main__':main()
