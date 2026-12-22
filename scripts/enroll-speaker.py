"""Train a reusable local speaker profile from one short, uncut, synchronised video."""
import os,sys,subprocess,json,struct,math,runpy,hashlib
from pathlib import Path
import cv2, numpy as np
import onnxruntime as ort

video,tracker,pcm,ffmpeg,work,out=map(Path,sys.argv[1:7])
visual='--visual-only' in sys.argv[7:]
parts_base=Path(sys.argv[sys.argv.index('--parts-base')+1]) if '--parts-base' in sys.argv[7:] else None
face_base=Path(sys.argv[sys.argv.index('--face-base')+1]) if '--face-base' in sys.argv[7:] else None
base=Path(sys.argv[sys.argv.index('--shared-base')+1]) if '--shared-base' in sys.argv[7:] else None
work.mkdir(parents=True,exist_ok=True)
out.mkdir(parents=True,exist_ok=True)
cv2.setNumThreads(2)
def progress(n,msg):print('KB_PROGRESS',n,msg,flush=True)

def roi(p):
    d=p[263]-p[33]
    c,s=d/max(1,np.linalg.norm(d))
    r=np.array([[c,-s],[s,c]])
    pts=p@r
    return ((pts.max(0)+pts.min(0))*.5)@r.T,1.5*np.ptp(pts,axis=0).max(),math.atan2(s,c)

def main():
    progress(4,'读取无声画面和唇部动作' if visual else '转换训练片段并检查同期原声')
    clip=work/'sample.mp4'
    # Fixed 30 Hz training time base, independently of the edit time base.
    cf=subprocess.run([str(ffmpeg),'-v','error','-nostdin','-y','-i',str(video),'-t','12' if base else '42','-map','0:v:0',*(['-an'] if visual else ['-map','0:a:0']),
        '-vf',"fps=30,scale=w='min(1600,iw)':h='min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        '-c:v','mpeg4','-threads','3','-q:v','2','-pix_fmt','yuv420p',* ([] if visual else ['-ar','16000','-ac','1','-c:a','aac','-b:a','96k','-shortest']),str(clip)],capture_output=True)
    if cf.returncode:raise ValueError('无法提取画面或声音。无原声时请选择「只学画面」')
    wav=None if visual else np.frombuffer(subprocess.check_output([str(ffmpeg),'-v','error','-i',str(clip),'-vn','-f','f32le','-']),'<f4')
    if not visual and len(wav)<159900:raise ValueError('训练素材不足 10 秒，请录制 20 至 40 秒连续说话')
    if not visual and (np.abs(wav)>.012).mean()<.012:raise ValueError('人声音量过低。若画面有口型变化，可勾选「只学画面」')
    cap=cv2.VideoCapture(str(clip))
    sz=np.array([cap.get(3),cap.get(4)])
    count=int(cap.get(7)) if visual else min(int(cap.get(7)),round(len(wav)/16000*30))
    if count<300:raise ValueError('需要至少 10 秒连续口播')
    start=360 if count>=720 else max(90,min(180,count//4))
    n=min(240,start-18)
    progress(10,'定位人脸并检查嘴部可见度')
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=2
    opts.inter_op_num_threads=1
    session=ort.InferenceSession(str(tracker),sess_options=opts,providers=['CPUExecutionProvider'])
    # OpenCV on Windows can fail to open XML by path under a non-ASCII profile.
    xml=(Path(cv2.data.haarcascades)/'haarcascade_frontalface_default.xml').read_text('utf8')
    storage=cv2.FileStorage(xml,cv2.FILE_STORAGE_READ | cv2.FILE_STORAGE_MEMORY)
    detector=cv2.CascadeClassifier()
    if not detector.read(storage.getFirstTopLevelNode()):raise ValueError('无法加载人脸检测器，请重新准备训练环境')
    storage.release()
    def detect(frame):
        small=cv2.resize(cv2.cvtColor(frame,cv2.COLOR_BGR2GRAY),None,fx=.5,fy=.5)
        found=detector.detectMultiScale(small,1.1,6,minSize=(65,65))
        if not len(found):return None
        boxes=sorted(found,key=lambda b:b[2],reverse=True)
        def region(box):
            x,y,w,h=box
            return np.array([2*x+w,2*y+h]),max(w,h)*3.1,0.
        if len(boxes)>1 and boxes[1][2]>.70*boxes[0][2]:
            # A close-up can get two overlapping Haar detections. Require
            # distinct landmark centres before rejecting a single subject.
            candidates=[]
            for box in boxes:
                if box[2]<=.70*boxes[0][2]:break
                face,confidence=infer(frame,region(box))
                if confidence<0 or not np.isfinite(face).all():continue
                eye=np.linalg.norm(face[33]-face[263])
                if eye<12:continue
                if any(np.linalg.norm(face[4]-p)>.65*min(eye,d) for p,d,_,_ in candidates):
                    raise ValueError('检测到多个明显人脸，请换用单人视频')
                candidates.append((face[4],eye,confidence,box))
            if candidates:return region(max(candidates,key=lambda c:c[2])[3])
        return region(boxes[0])
    def infer(frame,reg):
        center,size,angle=reg
        c,s=np.cos(angle),np.sin(angle)
        m=np.array([[c,-s],[s,c]])*(size/256)
        off=center-m@np.array([127.5,127.5])-.5
        chip=cv2.warpAffine(frame,np.column_stack([m,off]),(256,256),flags=cv2.WARP_INVERSE_MAP|cv2.INTER_LINEAR)
        rgb=cv2.cvtColor(chip,cv2.COLOR_BGR2RGB).astype(np.float32)/255
        raw,conf,_=session.run(None,{session.get_inputs()[0].name:rgb[None]})
        return raw[0].reshape(478,3)[:,:2]@m.T+center-m@np.array([128,128]),float(conf.ravel()[0])

    result=[]
    reg=None
    for i in range(count):
        ok,frame=cap.read()
        if not ok:break
        if i%90==0:progress(10+int(28*i/count),'提取五官和唇纹 %d / %d'%(i,count))
        if reg is None or i%120==0:reg=detect(frame) or reg
        if reg is None:raise ValueError('首帧未找到清晰人脸，请去掉片头或使用正面近景')
        p,c=infer(frame,reg)
        if c<0 or not np.isfinite(p).all():p,c=infer(frame,detect(frame) or reg)
        if i==0 or np.linalg.norm(p[4]-result[-1][4])>18 or c<0:
            for _ in range(2):p,c=infer(frame,roi(p))
        if c<0 or not np.isfinite(p).all() or np.linalg.norm(p[78]-p[308])<26:
            raise ValueError('第 %.1f 秒的嘴部过小或被挡住，请使用清楚的单人近景'%(i/30))
        result.append(p)
        reg=roi(p)
    cap.release()
    pts=np.array(result)
    train=pts[start:]
    if len(train)<178:raise ValueError('连续训练画面不足，请录制更长的近景')
    gap=np.linalg.norm(train[:,13]-train[:,14],axis=1)/np.linalg.norm(train[:,308]-train[:,78],axis=1)
    if (gap>.125).sum()<45 or np.percentile(gap,95)-np.percentile(gap,5)<.085:
        raise ValueError('未找到足够的张嘴动作。闭嘴视频可以当底片，请另选本人说话视频来训练，或不选个人模型直接配音')
    progress(40,'训练本人动作与口腔底色')
    # Private temporary input for the existing trainer. No project binding.
    header=json.dumps(dict(count=n,times=(np.arange(n)/30).tolist(),cuts=[],scale=16384)).encode()
    mesh=work/'speaker.kbface'
    with mesh.open('wb') as f:
        f.write(b'KBTRAIN1'+struct.pack('<I',len(header))+header+bytes((-len(header))%4))
        f.write(np.rint(pts[:n]/sz*16384).clip(-32768,32767).astype('<i2').tobytes())
    track=work/'points.npy'
    np.save(track,train)
    trainer=Path(__file__).with_name('train-speaker-lips.py')
    if '--capture-only' in sys.argv[7:]:return
    sys.argv=[str(trainer),*map(str,[clip,mesh,track,pcm,ffmpeg,out,work]),'--start',str(start),'--test',str(n),'--detail']+(['--visual-only'] if visual else [])
    if base:sys.argv.extend(['--shared-base',str(base)])
    if base and face_base:
        sys.argv.extend(['--face-base',str(face_base)])
        if parts_base:sys.argv.extend(['--parts-base',str(parts_base)])
    runpy.run_path(str(trainer),run_name='__main__')
    ref=None
    visibility=Path(os.environ.get('KB_LIP_OCCLUSION',''))
    acoustic=Path(os.environ.get('KB_LIP_ARTICULATION',''))
    if base and face_base and parts_base and visibility.is_file() and (visual or acoustic.is_file()):
        progress(98,'从本人发音中选择口腔参考图')
        try:
            from oral_lab.reference_bank import enroll
            ref=enroll(clip,train,start,out,ffmpeg,visibility,acoustic,visual)
        except Exception as exc:
            # Reference extraction is optional on machines with older models.
            (out/'mouth-reference.bin').unlink(missing_ok=True)
            print('KB_WARNING: 未生成参考库',str(exc)[:180],flush=True)
    (out/'capture.json').write_text(json.dumps(dict(reference=ref,visualOnly=visual,seconds=len(pts)/30,validationFrames=n,start=start,
        trainFrames=len(train),visibleOpen=int((gap>.125).sum()),closed=int((gap<.06).sum()))),'utf8')
    progress(99,'已完成训练和导出校验')
if __name__=='__main__':
    try:main()
    except Exception as exc:
        import traceback
        traceback.print_exc()
        print('KB_ERROR',str(exc).splitlines()[0][:260] if str(exc) else '有效训练样本不足，请换用单人清晰近景',flush=True)
        sys.exit(1)
