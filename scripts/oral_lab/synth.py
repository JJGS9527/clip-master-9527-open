"""Create independent contiguous 3D sequences and per-frame supervision."""
from dataclasses import asdict
import argparse
import shutil
import time
from .common import OUT, write_json, archive, PALETTE, png, catalog, Path, cv2, np
from .rig import Rig, Pose, trajectory
from .render import Renderer

def export_frame(folder,d):
    for k in ['rgb','mask','instance','hidden']:
        png(folder/(k+'.png'),d[k])
    png(folder/'semantic.png',PALETTE[d['mask']])
    png(folder/'depth_001mm.png',np.rint(100*d['depth_mm']).astype('u2'))
    archive(folder/'motion.npz',flow=d['flow'],valid=d['flow_valid'],tip=d['tip'])

def make(folder,sequences=16,frames=64,width=200,seed=0,cb=print,motion='standard',aperture=12.):
    folder=Path(folder)
    if not 1<=sequences<=10000 or not 4<=frames<=240 or not 96<=width<=960:
        raise ValueError('序列 1–10000，每段 4–240 帧，宽度 96–960')
    if frames*width**2*.54>19e6: raise ValueError('请降低单段帧数或尺寸')
    if folder.exists() and any(folder.iterdir()): raise ValueError('请选用空的输出目录')
    catalog(folder)
    required=width*round(width*.54)*sequences*frames*16
    if shutil.disk_usage(folder).free<required+2_000_000_000:
        raise OSError('本盘可用空间不足')
    r=Renderer(width)
    log=[]
    counts=np.zeros(8,dtype=np.int64)
    start=time.monotonic()
    try:
        for s in range(sequences):
            rig=Rig(seed+s)
            poses=trajectory(frames,seed+s,motion,aperture)
            split='val' if sequences>1 and (sequences-s-1)%6==0 else 'train'
            path=folder/split/f'rig_{seed+s:05}.npz'
            packets=[]
            for i,d in enumerate(r.render(rig,poses)):
                if not np.isfinite(d['depth_mm']).all() or not np.isfinite(d['flow']).all():raise ValueError('nonfinite surface')
                if poses[i].gap==0 and (d['mask']>1).any():
                    raise ValueError(f'closed lips leak geometry {s} {i}')
                for k in [2,3,4,5]:
                    assert not ((d['mask']==k)&((d['hidden'] & (1<<min(2,k-2)))!=0)).any()
                counts+=np.bincount(d['mask'].ravel(),minlength=8)
                if s==0 and i==round((frames-1)*18/63):export_frame(folder/'example',d)
                packets.append(d)
            block={k:np.stack([d[k] for d in packets]) for k in packets[0]}
            tracking=np.array([list(asdict(p).values()) for p in poses],'f')
            archive(path,**block,pose=tracking)
            if s==0:rig.obj(folder/'dentition.obj',poses[round((frames-1)*18/63)])
            log.append(dict(file=path.relative_to(folder).as_posix(),seed=rig.seed,split=split,
                            tipVisibleFrames=int(block['tip'][:,2].sum()),triangles=len(rig.indices)))
            cb(f'{s+1} / {sequences}   {path.name}   {split}   {len(poses)} 帧')
        write_json(folder/'manifest.json',dict(format=1,motion=motion,aperture=aperture,renderer=r.ctx.info['GL_RENDERER'],
            width=r.w,height=r.h,frames=frames,fps=30,poseKeys=list(asdict(Pose())),rows=log,
            classPixels=counts.tolist(),elapsed=round(time.monotonic()-start,2)))
    finally:r.close()

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('folder',type=Path)
    for k,v in dict(sequences=16,frames=64,width=200,seed=0).items():p.add_argument('--'+k,type=int,default=v)
    p.add_argument('--motion',choices=('standard','paired','mixed'),default='standard')
    p.add_argument('--aperture',type=float,default=12.)
    make(**vars(p.parse_args()))
