from oral_lab.annotate import *
def count_seg(pred,k):
 ok=k<7
 return np.bincount((k[ok].astype(int)*7+pred[ok]).ravel(),minlength=49).reshape(7,7)
def score(m):
 den=m.sum(0)+m.sum(1)-m.diagonal()
 return dict(iou=[round(float(v),4) for v in m.diagonal()/den.clip(1)],present=m.sum(1).tolist(),confusion=m.tolist())
def validate():
 total={}
 for folder in ('三维训练集','随机动作留出集','固定开口样例'):
    root=OUT/folder
    catalog(root)
    index=read_json(root/'manifest.json')
    models=[Segment(x) for x in [MODEL,OUT/'本人适配模型/oral-seg.onnx']]
    cm=np.zeros((2,7,7),'int64')
    pixels=valid=frames=vis=closed=consistent=hidden=0
    seq=[]
    for row in index['rows']:
        with np.load(root/row['file']) as d:
            mask=d['mask'];z=d['depth_mm'];uv=d['flow'].astype('f');ok=d['flow_valid'].astype(bool);p=d['pose'];ids=d['instance'];bits=d['hidden']
            b,h,w=mask.shape
            assert np.isfinite(z).all() and z.min()>0 and np.isfinite(uv).all()
            assert np.all(mask[p[:,0]==0]<2)
            assert not ok[-1].any()
            assert (ids[mask==2]>=10).all() and (ids[mask==2]<22).all() and (ids[mask==3]>=22).all()
            assert (bits<=15).all() and (mask<=7).all()
            hidden+=int((bits>0).sum())
            vis+=int(d['tip'][:,2].sum())
            closed+=int((p[:,0]==0).sum())
            frames+=b;pixels+=(b-1)*w*h;valid+=ok.sum()
            xy=np.moveaxis(np.indices((h,w),dtype='f')[::-1],0,-1)
            for i in range(b-1):
                back=cv2.remap(ids[i+1],xy+uv[i],None,cv2.INTER_NEAREST)
                consistent+=int(((back==ids[i])&ok[i]).sum())
            if folder=='固定开口样例':
                assert np.ptp(p[:,0])<.0001
                assert np.all((mask>=2)==(mask[0]>=2))
                for i in [0,22,45,67,89]:
                    seq.append(dict(frame=i,controls=p[i].tolist(),hist=np.bincount(mask[i].ravel(),minlength=8).tolist(),tip=d['tip'][i].tolist()))
            if folder=='随机动作留出集':
                for rgb,m in zip(d['rgb'],mask):
                    x=cv2.resize(rgb,(160,88),interpolation=cv2.INTER_AREA).astype('f')/255
                    prior=cv2.blur(cv2.resize((m>=2).astype('f'),(160,88)),(3,3))
                    inp=np.dstack([x,prior]).transpose(2,0,1)[None].copy()
                    gt=cv2.resize(m,(160,88),interpolation=cv2.INTER_NEAREST)
                    for j,net in enumerate(models):
                        pred=net.ort.run(None,{'image':inp})[0][0].argmax(0)
                        cm[j]+=count_seg(pred,gt)
    r=total[folder]=dict(frames=frames,closed=closed,tipVisible=vis,flowFraction=round(float(valid/pixels),6),instanceMatch=round(float(consistent/valid),7),hiddenFraction=round(hidden/(h*w*frames),6))
    print(folder,r,flush=True)
    if seq:r['fixedExamples']=seq
    if cm.sum():r.update(standard=score(cm[0]),adapted=score(cm[1]));print(r['standard']['iou'],r['adapted']['iou'],flush=True)
 for key in ['近景-自动标注','我1-自动标注','我1-适配标注']:
    folder=OUT/key
    catalog(folder)
    index=read_json(folder/'index.json')
    rows=[r for r in index['frames'] if r['valid']]
    shut=leaks=0
    for row in rows:
        m=load_image(folder/'auto'/row['name'])
        assert np.isin(m,[0,1,2,3,4,5,6,255]).all()
        if row['gap']<.033:
            shut+=1;leaks+=int(((m>1)&(m<255)).any())
        assert np.isfinite(row['matrix']).all()
    r=total[key]=dict(valid=len(rows),medianWidth=float(np.median([a['mouthWidth'] for a in rows])),closed=shut,leaks=leaks,
          medianUnknown=float(np.median([a['unknown'] for a in rows])),classPixels=index['classPixels'])
    assert not leaks
    print(key,r,flush=True)
 write_json(OUT/'验收/独立核验.json',total)
if __name__=='__main__':validate()
