"""Optional Cycles IES optics for the generated downlights. No paths are retained in .blend files.
Only normalized Type C downlight shapes are handled here; absolute photometry is not inferred.
"""
from pathlib import Path
import hashlib
import json
import math
import re
import bpy


MAX_BYTES = 2*1024*1024
TAG = 'KB_IES_1'
DIRECT = '防眩下照'
NUM = re.compile(r'^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$',re.ASCII)
VOLUME = 1000.
# Relative balance only. A 6 x 6 m receiver 2 m below the stock generated downlight
# received a mean of 0.002687 linear red, versus 0.35793 with the 36° normalized curve.
REFERENCE = .00751


def sha(text):
    return hashlib.sha256(text.encode('utf8')).hexdigest()


def encode(v,h,candela):
    """Rebuild a numeric file. Do not carry external references or arbitrary source text."""
    lines = ['IESNA:LM-63-2002','[TEST] SIMULATION-ONLY','[TESTLAB] KB INTERNAL',
             '[MANUFAC] No manufacturer. Relative shape only.','TILT=NONE',
             f'1 -1 1 {len(v)} {len(h)} 1 2 0 0 0','1 1 0']
    for seq in (v,h,candela):
        for i in range(0,len(seq),10):
            lines.append(' '.join(f'{x:.10g}' for x in seq[i:i+10]))
    return '\n'.join(lines)+'\n'


def numeric(text):
    if '\0' in text or len(text)>MAX_BYTES:
        raise ValueError('配光文件过大或含有非文本内容')
    lines=text.lstrip('\ufeff').strip().splitlines()
    if not lines or not re.match(r'^(?:IESNA(?:91|:LM-63-(?:1995|2002))|IES:LM-63-2019)$',lines[0].strip(),re.I):
        raise ValueError('需要可识别的 LM-63 文件头')
    tilt=next((j for j,line in enumerate(lines) if line.strip().upper().startswith('TILT=')),None)
    if tilt is None or lines[tilt].strip().upper()!='TILT=NONE':
        raise ValueError('仅支持 TILT=NONE 的筒灯配光，不读取外部倾斜修正文件')
    data=' '.join(lines[tilt+1:]).replace(',',' ').split()
    if not 16<=len(data)<=260000 or not all(len(v)<=32 and NUM.fullmatch(v) for v in data):
        raise ValueError('配光数值区缺失或格式错误')
    nums=list(map(float,data))
    if not all(math.isfinite(v) and abs(v)<1e12 for v in nums):
        raise ValueError('配光数据包含不可用数值')
    if not nums[3].is_integer() or not nums[4].is_integer():
        raise ValueError('角度个数应为整数')
    nv,nh=int(nums[3]),int(nums[4])
    if not (2<=nv<=4096 and 1<=nh<=2048 and len(data)==13+nv+nh+nv*nh):
        raise ValueError('配光文件的角度个数与光强表长度不一致')
    if nums[5]!=1 or nums[6] not in (1,2):
        raise ValueError('目前支持 Type C，长度单位为米或英尺')
    if nums[0]<1 or not nums[0].is_integer() or nums[2]<=0:
        raise ValueError('灯数或光强乘数不可用')
    v,h,c=nums[13:13+nv],nums[13+nv:13+nv+nh],nums[13+nv+nh:]
    if (v[0]!=0 or v[-1] not in (90,180) or h[0]!=0 or h[-1] not in (0,90,180,360)
            or any(a>=b for a,b in zip(v,v[1:])) or any(a>=b for a,b in zip(h,h[1:]))):
        raise ValueError('要求垂直角从 0 到 90 或 180 度，水平角为 0 或由 0 递增到 90、180、360 度')
    if min(c)<0 or max(c)<=0:
        raise ValueError('光强必须非负且不能全部为零')
    if v[-1]==180 and any(z>90 and c[j*nv+i]>0 for j in range(nh) for i,z in enumerate(v)):
        raise ValueError('上射光无法由当前筒灯表现，请选用只向下出光的曲线')
    if v[-1]==180 and 90 not in v:
        raise ValueError('下半球需包含 90 度采样')
    keep=v.index(90)+1
    c=[c[j*nv+i] for j in range(nh) for i in range(keep)]
    return v[:keep],h,c


def integral(v,h,c):
    # Integrate piecewise-linear vertical intensities against sin(theta).
    # Interpolate horizontal slices with the same simple symmetry as the input.
    def meridian(row):
        result=0.
        for j in range(len(v)-1):
            a,b=map(math.radians,v[j:j+2])
            if b-a<1e-7:
                raise ValueError('角度间隔过小')
            y,z=row[j:j+2]
            result+=y*math.cos(a)-z*math.cos(b)+(z-y)*(math.sin(b)-math.sin(a))/(b-a)
        return result
    m=[meridian(c[i:i+len(v)]) for i in range(0,len(c),len(v))]
    if len(h)==1:return m[0]*2*math.pi
    return sum((m[j]+m[j-1])*.5*(h[j]-h[j-1]) for j in range(1,len(h)))*2*math.pi/h[-1]


def profile(text, name='本地配光'):
    v,h,c=numeric(text)
    amount=integral(v,h,c)
    if amount<=0 or max(c)/amount>100000.:
        raise ValueError('配光有效范围过小')
    curve=encode(v,h,[k*VOLUME/amount for k in c])
    return dict(name=name[:75],curve=curve,sha256=sha(curve),vertical=len(v),horizontal=len(h),
                note='按同一积分归一化，只比较光束分布。未测照度。')


def read(path):
    file=Path(path)
    if not file.is_file() or file.suffix.lower()!='.ies' or not (0<file.stat().st_size<=MAX_BYTES):
        raise ValueError('请选择不超过 2 MiB 的 .ies 文件')
    raw=file.read_bytes()
    try:
        result=profile(raw.decode('utf-8-sig',errors='replace'),file.name)
    except (ValueError,OverflowError) as e:
        raise ValueError(str(e)) from None
    result['sourceSHA256']=hashlib.sha256(raw).hexdigest()
    return result


def simulation(angle):
    if angle not in (24,36,60):
        raise ValueError('预览角度不受支持')
    v=list(range(91))
    exponent=math.log(.5)/math.log(math.cos(math.radians(angle/2)))
    c=[math.cos(math.radians(t))**exponent if t<90 else 0. for t in v]
    return profile(encode(v,[0],c),f'模拟配光 {angle}°')


def lamps(sc):
    return [o for o in sc.objects if o.type=='LIGHT' and o.data.type=='SPOT'
            and o.get('回路')=='fixturePower' and o.name.split('.')[0]==DIRECT]


def inspect_lamp(obj):
    data=obj.data
    if data.library or data.users!=1 or not data.node_tree:
        raise ValueError(obj.name+' 不是独立的本地灯光')
    graph=data.node_tree
    outputs=[v for v in graph.nodes if v.type=='OUTPUT_LIGHT' and v.is_active_output]
    if len(outputs)!=1 or not outputs[0].inputs[0].links:
        raise ValueError(obj.name+' 的输出已改动')
    emit=outputs[0].inputs[0].links[0].from_node
    if emit.type!='EMISSION' or not emit.inputs.get('Strength'):
        raise ValueError(obj.name+' 使用自定义灯光着色器')
    socket=emit.inputs['Strength']
    node=socket.links[0].from_node if socket.links else None
    if node and (node.type!='TEX_IES' or not node.get(TAG) or node.inputs['Vector'].is_linked or
                 node.inputs['Strength'].is_linked or len(node.outputs[0].links)!=1):
        raise ValueError(obj.name+' 已接入自定义光强节点，请先另存并复核')
    if (TAG in data)!=(node is not None):
        raise ValueError(obj.name+' 的配光节点已改动')
    if node and (not node.ies or sha(node.ies.as_string())!=node.get('kb_hash')):
        raise ValueError(obj.name+' 的内部曲线已改动，保留当前状态')
    return graph,emit,socket,node


def apply(sc,lights,spec=None,gain=1.):
    """Only change the focused optical distribution, leaving light energies and their keys intact."""
    targets=list(lights)
    allowed=set(lamps(sc))
    if not targets or any(o not in allowed for o in targets) or len(set(targets))!=len(targets):
        raise ValueError('请选择当前场景里插件生成的防眩下照光源')
    if not math.isfinite(gain) or not .01<=gain<=10:
        raise ValueError('配光相对亮度范围为 0.01 到 10')
    slots=[(o,*inspect_lamp(o)) for o in targets]
    embedded=None
    if spec:
        if sha(spec['curve'])!=spec['sha256']:
            raise ValueError('配光内容不一致')
        embedded=next((t for t in bpy.data.texts if t.get(TAG)==spec['sha256'] and not t.filepath
                       and t.as_string()==spec['curve']),None)
        if embedded is None:
            embedded=bpy.data.texts.new('KB-IES-'+spec['sha256'][:12]+'.ies')
            embedded.use_module=False
            embedded.write(spec['curve'])
            embedded[TAG]=spec['sha256']
    changed=0
    for obj,graph,emit,socket,node in slots:
        data=obj.data
        if not spec:
            if not node:continue
            saved=json.loads(data[TAG])
            data.spot_size=saved['angle']
            data.spot_blend=saved['blend']
            graph.nodes.remove(node)
            del data[TAG]
            del data['光束分布']
        else:
            if not node:
                data[TAG]=json.dumps(dict(angle=data.spot_size,blend=data.spot_blend))
                node=graph.nodes.new('ShaderNodeTexIES')
                node.name='室内设计 · 配光'
                node.location=(emit.location.x-260,emit.location.y-60)
                node[TAG]=True
                graph.links.new(node.outputs[0],socket)
            node.mode='INTERNAL'
            node.ies=embedded
            node['kb_hash']=spec['sha256']
            node.label=spec['name']
            node.inputs['Strength'].default_value=gain*REFERENCE*socket.default_value
            data.spot_size=math.pi
            data.spot_blend=0.
            data['光束分布']=json.dumps({**{k:v for k,v in spec.items() if k!='curve'},'gain':gain,'relativeScale':REFERENCE},ensure_ascii=False)
        changed+=1
    return changed


def selected(sc, objects):
    allowed=lamps(sc)
    targets=set()
    for obj in objects:
        if obj in allowed:
            targets.add(obj)
        elif obj.name.startswith('筒灯 · '):
            p=obj.matrix_world.translation
            candidates=[l for l in allowed if math.dist(l.matrix_world.translation[:2],p[:2])<.025
                        and abs(l.matrix_world.translation.z-p.z)<.17]
            if len(candidates)==1:targets.add(candidates[0])
    if not targets:
        raise ValueError('请选择生成的防眩下照光源或筒灯透镜。也可以切换为全部筒灯')
    return [o for o in allowed if o in targets]


def export(dest,sc):
    records=[]
    for obj in lamps(sc):
        if '光束分布' not in obj.data:continue
        info=json.loads(obj.data['光束分布'])
        node=inspect_lamp(obj)[3]
        if not node or info['sha256']!=sha(node.ies.as_string()):
            raise ValueError(obj.name+' 的配光曲线与记录不一致')
        folder=Path(dest)/'筒灯配光'
        folder.mkdir(exist_ok=True,parents=True)
        file=folder/(info['sha256'][:20]+'.ies')
        file.write_bytes(node.ies.as_string().encode('ascii'))
        records.append(dict(light=obj.name,file=file.name,**info))
    if records:
        (folder/'配光记录.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),'utf8')
    return records

