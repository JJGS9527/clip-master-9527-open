"""Compose a localisation specialist with the frozen row model, preserving the editor ABI."""
from .temporal_tip import Apex,Peak
from .temporal_occlusion import *
import onnx
from onnx import compose

class Combine(nn.Module):
    def __init__(self,net):
        super().__init__()
        self.pred=Peak(net)
    def forward(self,x,base):
        # The specialist estimates location, the row model can veto low presence.
        loc=self.pred(x)
        conf=base[:,11].flatten(1).amax(1)
        peak=loc*(.5+.5*conf[:,None,None])
        # Refine existing tongue pixels only. Do not relabel lips, teeth or background.
        move=base[:,4]*torch.clamp((peak-.65)/.25,0,1)*(1-base[:,10])
        return torch.cat([base[:,:4],(base[:,4]-move)[:,None],(base[:,5]+move)[:,None],
                          base[:,6:11],peak[:,None],base[:,12:]],1)

def main(cache,base,specialist,out):
    torch.set_num_threads(3)
    out.mkdir(exist_ok=True,parents=True)
    opt=ort.SessionOptions();opt.intra_op_num_threads=2;opt.inter_op_num_threads=1
    def session(path):return ort.InferenceSession(str(path),sess_options=opt,providers=['CPUExecutionProvider'])
    row=session(base/'occlusion.onnx')
    net=Apex()
    net.load_state_dict(torch.load(specialist/'tip.pt',map_location='cpu',weights_only=True))
    fused=Combine(net.eval()).eval()
    x=torch.zeros(4,3,4,48,96)
    y=torch.zeros(4,16,48,96)
    torch.onnx.export(fused,(x,y),str(specialist/'head.onnx'),input_names=['sequence','base'],
                      output_names=['joined'],opset_version=17,dynamo=False)
    frozen=onnx.load(base/'occlusion.onnx')
    new=compose.add_prefix(onnx.load(specialist/'head.onnx'),'apex_')
    for node in frozen.graph.node:
        for i,n in enumerate(node.output):
            if n=='surfaces':node.output[i]='frozen_output'
    for node in new.graph.node:
        for i,n in enumerate(node.input):
            if n=='apex_sequence':node.input[i]='sequence'
            if n=='apex_base':node.input[i]='frozen_output'
        for i,n in enumerate(node.output):
            if n=='apex_joined':node.output[i]='surfaces'
    frozen.graph.node.extend(new.graph.node)
    frozen.graph.initializer.extend(new.graph.initializer)
    onnx.checker.check_model(frozen)
    dst=out/'occlusion.onnx'
    onnx.save(frozen,dst)
    sess=session(dst)
    report=read_json(base/'report.json')
    report['specialist']=read_json(specialist/'report.json')
    report['params']+=sum(p.numel() for p in net.parameters())
    report['sha256']=hashlib.sha256(dst.read_bytes()).hexdigest()
    errors=[];times=[]
    class Eval:
        def __call__(self,x):
            res=[]
            for a in x.split(4):
                v=a if len(a)==4 else torch.cat([a,a[:1].expand(4-len(a),-1,-1,-1,-1)])
                inp={'sequence':v.contiguous().numpy()}
                tic=time.perf_counter()
                b=sess.run(None,inp)[0]
                times.append((time.perf_counter()-tic)*1000)
                assert np.isfinite(b).all() and b.min()>=0 and b.max()<=1.00001
                assert np.abs(b[:,:7].sum(1)-1).max()<1e-5
                if len(errors)<12:
                    old=row.run(None,inp)[0]
                    assert np.array_equal(old[:,2:4],b[:,2:4])
                    errors.append(float(np.max(np.abs(fused(v,torch.from_numpy(old)).numpy()-b))))
                    if len(errors)==1:print('ONNX max delta',errors[0],flush=True)
                res.append(torch.from_numpy(b[:len(a)]))
            return torch.cat(res)
    for key in ['real_test','challenge','fixed','val']:
        data=get(cache,key,'cpu')
        for repeat in (False,True):
            label=key+('_repeat' if repeat else '')
            report[label]=metrics(Eval(),data,key=='real_test',repeat)
            print(label,report[label]['tip']['0.65'],flush=True)
    report['cpuMs']=np.percentile(times[5:],[50,95]).tolist()
    report['mergeMaxError']=max(errors)
    assert max(errors)<.001,max(errors)
    write_json(out/'report.json',report)
    print(report['cpuMs'],report['params'],max(errors))

if __name__=='__main__':
    p=argparse.ArgumentParser()
    for k in ['cache','base','specialist','out']:p.add_argument(k,type=Path)
    main(**vars(p.parse_args()))
