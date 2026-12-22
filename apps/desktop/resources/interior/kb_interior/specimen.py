"""Object-level finish samples. The authored material always remains in the underlying mesh."""
from pathlib import Path
from hashlib import sha256
import json
import math
import re

import bpy

from . import materials

TAG='kb_interior_sample_v1'
FILE_TAG='kb_interior_map_sha256'
METRIC='板面米制坐标'
ORIENTATIONS=('GL','DX')


def _key(mat):
    if not mat:return None
    m=re.fullmatch(r'栖居 · (\w+)(?:\.\d+)?',mat.name)
    if m and m[1] in materials.EDITABLE:return m[1]
    return None


def candidates(sc,selection,key=None,restore=False):
    """key=None uses just the selection. A category uses every matching mesh in this scene."""
    if '重建参数' not in sc:raise ValueError('请在室内设计场景中操作')
    if key is not None and key not in materials.EDITABLE:raise ValueError('未知饰面')
    objects=list(sc.objects if key else selection)
    if any(o.name not in sc.objects or sc.objects[o.name]!=o for o in objects):
        raise ValueError('请只选择当前场景的物件')
    out=[]
    for obj in objects:
        if obj.type!='MESH':continue
        for slot,source in enumerate(obj.data.materials):
            family=_key(source)
            if not family or (key and key!=family):continue
            current=obj.material_slots[slot]
            owned=current.material and TAG in current.material
            if restore and not owned:continue
            if not restore and materials.protected_part(obj.name,family):continue
            if obj.library or obj.data.library or not obj.is_editable or not obj.data.is_editable:
                raise ValueError(obj.name+' 是链接数据，请先创建可编辑的本地副本')
            if obj.mode!='OBJECT' or obj.data.is_editmode:raise ValueError('请先返回物体模式')
            if any(s!=sc for s in obj.users_scene):raise ValueError(obj.name+' 与其他场景共用，请先创建独立物件')
            if current.link=='OBJECT' and not owned:
                raise ValueError(obj.name+' 已手设物件材质，保留现状，请单独处理')
            if owned and (current.link!='OBJECT' or json.loads(current.material[TAG])['family']!=family):
                raise ValueError(obj.name+' 的原材质或关联方式已变化，请先人工检查')
            out.append((obj,slot,family))
    if not out:
        raise ValueError('未找到已试样的网格' if restore else '请选择地板、板件、墙顶、台面、卫浴砖、沙发布或地毯等网格')
    if not key and not restore and len({e[2] for e in out})>1:
        raise ValueError('选择了多种饰面，请按类别分别试样')
    return out


def _image(path,data,created):
    file=Path(bpy.path.abspath(str(path))).expanduser()
    extension=file.suffix.lower()
    if extension not in {'.jpg','.jpeg','.png'} or not file.is_file():
        raise ValueError('请选择 PNG 或 JPEG 文件　'+file.name)
    if file.stat().st_size>128*1024**2:raise ValueError('单张贴图不能超过 128 MiB')
    raw=file.read_bytes()
    if not (raw.startswith(b'\x89PNG\r\n\x1a\n') if extension=='.png' else raw.startswith(b'\xff\xd8\xff')):
        raise ValueError('后缀与图片格式不符　'+file.name)
    digest=sha256(raw).hexdigest()
    cs='Non-Color' if data else 'sRGB'
    im=next((im for im in bpy.data.images if im.get(FILE_TAG)==digest and not im.library and
        im.colorspace_settings.name==cs and im.packed_file and not im.is_dirty and
        sha256(im.packed_file.data).hexdigest()==digest),None)
    if im is None:
        im=bpy.data.images.load(str(file),check_existing=False)
        created.append(im)
        if min(im.size)<1 or max(im.size)>8192:raise ValueError('贴图无法解码或单边超过 8192 像素　'+file.name)
        im.colorspace_settings.name=cs
        im.pack(data=raw,data_len=len(raw))
        if not im.packed_file or sha256(im.packed_file.data).hexdigest()!=digest:raise ValueError('贴图打包失败')
        im.filepath_raw='//样板/'+digest[:20]+extension
        for pf in im.packed_files:
            if not pf.is_property_readonly('filepath'):pf.filepath=im.filepath_raw
        im[FILE_TAG]=digest
    return im,dict(file=file.name,sha256=digest,space=cs,pixels=list(im.size))


def _uv_request(obj,key,quarter):
    axes=[obj.matrix_world.to_3x3().col[i].copy() for i in range(3)]
    if any(a.length<1e-7 for a in axes):
        raise ValueError('物件缩放为零　'+obj.name)
    if any(abs(a.normalized().dot(b.normalized()))>1e-4 for i,a in enumerate(axes) for b in axes[i+1:]):
        raise ValueError('物件存在切变，请先处理变换　'+obj.name)
    scale=tuple(round(a.length,6) for a in axes)
    me=obj.data
    if not quarter and scale==(1.,1.,1.) and METRIC in me.uv_layers:
        return METRIC,None
    uid=sha256(str((scale,key=='wood',bool(quarter))).encode()).hexdigest()[:12]
    name='样板米制_'+uid
    if name in me.uv_layers:return name,None
    if len(me.uv_layers)>=8:raise ValueError('UV 层已满　'+obj.name)
    return name,(scale,key=='wood',bool(quarter))


def _project(me,name,spec):
    """Metric planar mapping. Rotating the UVs also rotates the actual tangent basis."""
    scale,floor,quarter=spec
    coords=[tuple(v.co[i]*scale[i] for i in range(3)) for v in me.vertices]
    values=[0.]*(2*len(me.loops))
    for poly in me.polygons:
        a,b,c=tuple(abs(poly.normal[k]/scale[k]) for k in range(3))
        i,j=(1,0) if c>=max(a,b) else ((1,2) if a>=b else (0,2))
        if floor:i,j=j,i
        for loop,vid in zip(poly.loop_indices,poly.vertices):
            x,y=coords[vid][i],coords[vid][j]
            values[2*loop],values[2*loop+1]=(-y,x) if quarter else (x,y)
    active=me.uv_layers.active_index
    render=next((layer.name for layer in me.uv_layers if layer.active_render),None)
    layer=me.uv_layers.new(name=name,do_init=False)
    if not layer:raise ValueError('无法建立真实尺度 UV')
    try:
        layer.data.foreach_set('uv',values)
        if len(me.uv_layers)>1:me.uv_layers.active_index=active
        if render:me.uv_layers[render].active_render=True
    except Exception:
        me.uv_layers.remove(layer)
        raise


def _shader(source,record,images,created):
    key=record['family']
    mat=bpy.data.materials.new('实物样板 · '+materials.EDITABLE[key])
    created.append(mat)
    mat.use_nodes=True
    mat.diffuse_color=source.diffuse_color
    nt=mat.node_tree
    bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    bs.location=(360,200)
    next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL').location=(685,200)
    bs.inputs['Roughness'].default_value=record['roughness']
    if source.node_tree:
        old=next((n for n in source.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if old:
            for inp in ('Coat Weight','Coat Roughness','Sheen Weight','Sheen Roughness','IOR','Metallic'):
                if inp in old.inputs and not old.inputs[inp].is_linked:
                    bs.inputs[inp].default_value=old.inputs[inp].default_value
    link=nt.links.new
    def new(kind,x,y,label):
        n=nt.nodes.new('ShaderNode'+kind)
        n.location=(x,y)
        n.label=label
        return n
    uv=new('UVMap',-1200,20,'米制坐标')
    uv.uv_map=record['uv']
    sc=new('VectorMath',-990,20,'整图重复尺寸')
    sc.operation='MULTIPLY'
    sc.inputs[1].default_value=(1/record['widthM'],1/record['heightM'],1.)
    link(uv.outputs[0],sc.inputs[0])
    vector=sc.outputs[0]
    if record.get('variation'):
        shift=new('VectorMath',-811,-328,'按物件错开纹理起点')
        shift.operation='ADD'
        rand=new('ObjectInfo',-1106,-324,'稳定的物件采样')
        link(vector,shift.inputs[0])
        link(rand.outputs['Random'],shift.inputs[1])
        vector=shift.outputs[0]
    def texture(slot,y,label):
        n=new('TexImage',-730,y,label)
        n.image=images[slot]
        n.extension='REPEAT'
        link(vector,n.inputs['Vector'])
        return n.outputs['Color']
    link(texture('color',536,'底色 · sRGB'),bs.inputs['Base Color'])
    if 'rough' in images:
        tex=texture('rough',184,'表面粗糙度')
        if record['gloss']:
            invert=new('Math',-360,184,'光泽转粗糙度')
            invert.operation='SUBTRACT'
            invert.inputs[0].default_value=1
            link(tex,invert.inputs[1]);tex=invert.outputs[0]
        link(tex,bs.inputs['Roughness'])
    if 'normal' in images:
        tex=texture('normal',-168,'切线空间法线')
        if record['normalConvention']=='DX':
            flip=new('VectorMath',-380,-168,'DirectX 转 OpenGL · 翻转绿通道')
            flip.operation='MULTIPLY_ADD'
            flip.inputs[1].default_value=(1,-1,1)
            flip.inputs[2].default_value=(0,1,0)
            link(tex,flip.inputs[0]);tex=flip.outputs[0]
        normal=new('NormalMap',-95,-177,'切线与纹理同向')
        normal.space='TANGENT'
        normal.uv_map=record['uv']
        normal.inputs['Strength'].default_value=record['strength']
        link(tex,normal.inputs['Color']);link(normal.outputs[0],bs.inputs['Normal'])
    mat[TAG]=json.dumps(record,ensure_ascii=False,sort_keys=True)
    return mat


def apply(sc,selection,*,key=None,color,rough='',normal='',width=1.,height=1.,quarter=False,
          roughness=.45,gloss=False,convention='GL',strength=.6,variation=False):
    targets=candidates(sc,selection,key)
    if convention not in ORIENTATIONS:raise ValueError('请选择 OpenGL 或 DirectX 切线法线')
    if not (.005<=width<=40 and .005<=height<=40 and 0<=roughness<=1 and 0<=strength<=2):
        raise ValueError('请核对重复尺寸、粗糙度和法线强度')
    requests={}
    todo=[]
    for obj,index,family in targets:
        name,spec=_uv_request(obj,family,quarter)
        if spec:requests[obj.data,name]=spec
        todo.append((obj,index,family,name))
    if requests:
        protected={me for me,_ in requests}
        if any(o.data in protected for s in bpy.data.scenes if s!=sc for o in s.objects if o.type=='MESH'):
            raise ValueError('待补 UV 的网格与其他场景共用，请先转为单用户')
    created=[];made=[];layers=[];rollback=[]
    images={};files={};mats={};updates=[]
    try:
        for role,path in [('color',color),('rough',rough),('normal',normal)]:
            if not path and role!='color':continue
            images[role],files[role]=_image(path,role!='color',created)
        w,h=images['color'].size
        if any(abs(im.size[0]*h-im.size[1]*w)>.002*w*im.size[1] for im in images.values()):
            raise ValueError('同一样板的贴图宽高比应一致，请先核对对应范围')
        for obj,index,family,uv in todo:
            source=obj.data.materials[index]
            group=source,family,uv
            if group not in mats:
                info=dict(family=family,maps=files,widthM=round(float(width),7),heightM=round(float(height),7),
                    quarterTurn=bool(quarter),variation=bool(variation),uv=uv,roughness=round(float(roughness),5),gloss=bool(gloss and rough),
                    normalConvention=convention,strength=round(float(strength),5))
                mats[group]=_shader(source,info,images,made)
            updates.append((obj,index,mats[group]))
        for (me,name),spec in requests.items():
            _project(me,name,spec)
            layers.append((me,name))
        for obj,index,mat in updates:
            slot=obj.material_slots[index]
            rollback.append((obj,index,slot.link,slot.material))
            slot.link='OBJECT'
            slot.material=mat
            if slot.material!=mat:raise ValueError('样板未能应用到 '+obj.name)
    except Exception:
        for obj,index,link,prev in reversed(rollback):
            slot=obj.material_slots[index]
            slot.material=prev if link=='OBJECT' else None
            slot.link=link
        for me,name in reversed(layers):me.uv_layers.remove(me.uv_layers[name])
        for mat in made:
            if mat.users==0:bpy.data.materials.remove(mat)
        for im in created:
            if im.users==0:bpy.data.images.remove(im)
        raise
    return len(updates)


def restore(sc,selection,key=None):
    targets=candidates(sc,selection,key,restore=True)
    undo=[]
    try:
        for obj,idx,_ in targets:
            slot=obj.material_slots[idx]
            undo.append((obj,idx,slot.material))
            slot.material=None
            slot.link='DATA'
            if slot.material!=obj.data.materials[idx]:raise ValueError('未能恢复 '+obj.name)
    except Exception:
        for obj,index,material in undo:
            slot=obj.material_slots[index]
            slot.link='OBJECT';slot.material=material
        raise
    return len(undo)


def export(folder,sc):
    """Inventory only. Never extract image bytes or absolute source paths."""
    groups={}
    for obj in sc.objects:
        if obj.type!='MESH':continue
        for index,slot in enumerate(obj.material_slots):
            mat=slot.material
            if not mat or TAG not in mat:continue
            if mat.name not in groups:
                record=json.loads(mat[TAG])
                groups[mat.name]=dict(material=mat.name,title=materials.EDITABLE[record['family']],settings=record,targets=[])
            groups[mat.name]['targets'].append([obj.name,index])
    info=dict(note='记录上次应用样板时的设置。贴图内嵌在另存的 Blender 场景中，导出只含文件名和校验值。原色卡为底层材质。',samples=list(groups.values()))
    if groups or (folder/'实物样板.json').exists():
        (folder/'实物样板.json').write_text(json.dumps(info,ensure_ascii=False,indent=2),'utf8')
    return info
