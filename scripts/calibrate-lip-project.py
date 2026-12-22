"""Create a new project with locally fitted sidecars, retaining the original paths."""
from pathlib import Path
import os,sys,subprocess,json,shutil,tempfile
from datetime import datetime

repo=Path(__file__).resolve().parents[1]
ws=repo.parent
scratch=ws/'临时文件/本人三维下半脸/标定'
scratch.mkdir(parents=True,exist_ok=True)
for key in ('TEMP','TMP','TMPDIR'):os.environ[key]=str(scratch)
os.environ['PYTHONDONTWRITEBYTECODE']='1'
os.environ['OPENBLAS_NUM_THREADS']='2'
os.environ['OMP_NUM_THREADS']='2'
def local(path):
    p=Path(path).resolve(strict=True)
    if not p.is_relative_to(ws):raise ValueError('素材、工程和定位文件须位于本工作区。')
    return p
def choose():
    if len(sys.argv)>1:return sys.argv[1]
    from tkinter import Tk,filedialog
    top=Tk()
    top.withdraw()
    path=filedialog.askopenfilename(title='选择已完成嘴唇定位的工程',initialdir=str(ws/'测试工程'),filetypes=[('剪辑高手9527 工程',('*.jjgs9527','*.kbproj.json'))])
    top.destroy()
    return path
def main():
    path=choose()
    if not path:return
    source=local(path)
    if not source.name.lower().endswith(('.jjgs9527', '.kbproj.json')):raise ValueError('请选择剪辑高手9527 工程（.jjgs9527 或旧版 .kbproj.json）。')
    data=json.loads(source.read_text('utf-8-sig'))
    linked={a['id']:a for a in data['assets']}
    todo=[]
    for timeline in data['timelines']:
        for clip in timeline['clips']:
            effect=clip.get('effect') or {}
            if effect.get('id')!='fx-face-live-lips':continue
            values=effect['params']
            refs=json.loads(values.get('mesh') or '[]')
            if not refs:raise ValueError('请先完成嘴唇定位并保存工程。')
            todo.append((values,refs))
    if not todo:raise ValueError('工程里没有实时口型效果。')
    tracker=repo/'apps/desktop/resources/mg/models/facemesh/face_landmarks_478.onnx'
    target=source.parent/(source.name[:-12]+'-三维口型-'+datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
    target.mkdir()
    fitted={}
    for values,refs in todo:
        for ref in refs:
            video=local(linked[ref['a']]['path'])
            mesh=local(ref['f'])
            if not mesh.name.endswith('.kbface'):raise ValueError('定位文件格式错误。')
            key=(video,mesh)
            if key not in fitted:
                stage=target/('模型-%02d'%(len(fitted)+1))
                stage.mkdir()
                work=Path(tempfile.mkdtemp(dir=scratch))
                new=stage/'本人下半脸.kbface'
                shutil.copy2(mesh,new)
                print('标定',video.name,mesh.name,flush=True)
                subprocess.run([sys.executable,'-B',str(repo/'scripts/fit-lower-face.py'),str(video),str(new),str(tracker),str(stage),str(work)],check=True)
                shutil.copy2(work/'calibration.json',stage/'标定记录.json')
                fitted[key]=new
            ref['f']=str(fitted[key])
        values['mesh']=json.dumps(refs,ensure_ascii=False,separators=(',',':'))
        values.pop('lowerModel',None)
        if values.get('lipMode','fast')=='fast':values['lipMode']='real'
        values.update(portrait3D=.82,dentition3D=.90,lowerRender=0 if values.get('lipMode')=='stream' else .93)
        if not values.get('occlusion'):values['occlusion']=.68
    data['name']=data.get('name',source.stem)+' · 本人三维'
    out=target/'本人三维口型.jjgs9527'
    with out.open('x',encoding='utf8') as f:json.dump(data,f,ensure_ascii=False,indent=2)
    print('已生成',out)
if __name__=='__main__':main()
