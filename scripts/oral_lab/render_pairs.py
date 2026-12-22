"""Generate the existing personal renderer's training-domain inputs for transfer checks."""
from .pixel_data import *
def session(file):
    o=ort.SessionOptions();o.intra_op_num_threads=2;o.inter_op_num_threads=1
    return ort.InferenceSession(str(file),sess_options=o,providers=['CPUExecutionProvider'])

def personal(source,models,key):
    import torch,face_sequence as seq,face_parts as parts
    torch.manual_seed(905);torch.set_num_threads(3)
    dev='cuda' if torch.cuda.is_available() else 'cpu'
    with np.load(source/(key+'.npz')) as db:d=seq.dataset(db,dev)
    net=seq.load_model(models/'face-v1.npz',dev)
    bank,_=seq.references(d)
    base=seq.Playback(net,bank,seq.fit(net,bank,d,dev),False)
    parts.prepare(d)
    decoder=parts.PartsNet()
    with np.load(models/'parts-v1.npz') as state:
        assert state['base'].item()==seq.digest(models/'face-v1.npz')
        decoder.load_state_dict({k:torch.from_numpy(state[k]) for k in decoder.state_dict()})
    play=parts.Player(base,decoder.to(dev),d)
    parts.adapt(play,d)
    class Proxy:
        @torch.no_grad()
        def run(self,names,inputs):
            z,g=[torch.from_numpy(inputs[k]).to(dev) for k in ('controls','parts')]
            return [play(z,g).cpu().numpy()]
    return Proxy()

def render(source,teacher,cache,models=None):
    surface=session(teacher)
    for j in (TRAIN if models else CHECK):
        key='raw'+str(j)
        renderer=personal(source,models,key) if models else session(source/('validation-'+key)/'lower-rgb.onnx')
        z=np.load(source/(key+'.npz'))['z']
        ch=np.load(cache/(key+'.npz'))['x'][0,:,3:4]
        parts=np.float32([[.85,.85,.78,.72,.90,.85,.84,.74]])
        seq=[]
        for i in range(0,len(z),4):
            ctrl=z[np.clip(np.arange(i-1,i+5),0,len(z)-1)][None].astype('f')
            rgb=renderer.run(['frames'],{'controls':ctrl,'parts':parts})[0].reshape(4,3,144,192)
            seq.append(np.uint8(np.rint(np.clip(rgb[:,:,26:74,48:144],0,1)*255)))
        x=np.concatenate([np.concatenate(seq)[:len(z)],ch],1)
        surfaces=predict(surface,x.transpose(0,2,3,1))
        np.savez(cache/('render-'+key+'.npz'),x=x,surfaces=surfaces)
        print(key,'renderer',len(x),flush=True)
if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ('source','teacher','cache'):p.add_argument(k,type=Path)
    p.add_argument('--models',type=Path)
    render(**vars(p.parse_args()))
