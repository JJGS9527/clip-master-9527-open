# SPDX-License-Identifier: GPL-3.0-or-later
"""Fit a new editable planar rig to Grease Pencil, flat mesh or a PNG cutout."""
import re
from math import pi,sin,cos
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector,Matrix
from .gait import turn,key

KINDS=[('AUTO','自动识别','按画幅及图层判断双足或四足'),
       ('BIPED','双足','站立的人形或拟人角色'),
       ('QUAD','四足 · 向左','头在左、尾在右的动物'),
       ('QUAD_R','四足 · 向右','头在右、尾在左的动物'),
       ('LAYERS','逐层建骨','每个蜡笔图层独立控制，适合非标准造型'),
       ('CHAIN','柔性链','按长轴弯曲鱼、蛇和长条形角色')]
CYCLES=[('REST','原姿','静止，适合手动调整'),('IDLE','呼吸','躯干起伏'),
        ('WALK','迈步','交替摆臂、抬腿'),('RUN','奔跑','快速抬腿与身体起伏')]


def pieces(ob):
    if ob.type=='MESH':
        a=np.empty(len(ob.data.vertices)*3,dtype=np.float32)
        ob.data.vertices.foreach_get('co',a)
        if len(a):
            yield '',None,a.reshape(-1,3)
        return
    for layer in ob.data.layers:
        for frame in layer.frames:
            drawing=frame.drawing
            attr=drawing.attributes.get('position')
            if not attr or not len(attr.data):
                continue
            pts=np.empty(len(attr.data)*3,dtype=np.float32)
            attr.data.foreach_get('vector',pts)
            matrix=np.asarray(layer.matrix_local)
            yield layer.name,drawing,pts.reshape(-1,3)@matrix[:3,:3].T+matrix[:3,3]


def semantic(label,center):
    name=label.lower().strip()
    side='.L' if '左' in name or re.search(r'left|[._ -]l$',name) else '.R' if '右' in name or re.search(r'right|[._ -]r$',name) else '.L' if center[0]>.5 else '.R'
    for pattern,bone in [('嘴|口型|嘴唇|mouth|lip|jaw','Mouth'),('尾|tail','Tail'),
                         ('头|脸|眉|眼|鼻|耳|发|face|head|ear|nose|eye|brow|hair','Head'),
                         ('躯干|衣|肚|胸|torso|chest|body|shirt','Body'),
                         ('前臂|小臂|forearm|elbow','Forearm.'),('手掌|手指|拳|hand|手$','Hand.'),
                         ('大臂|上臂|胳膊|手臂|袖|arm','Arm.'),
                         ('脚|蹄|鞋|foot|shoe|hoof','Foot.'),('小腿|shin|calf','Shin.'),
                         ('大腿|腿|thigh|leg','Thigh.')]:
        if re.search(pattern,name):
            return bone+side[1:] if bone.endswith('.') else bone
    return ''


def fit(kind,aspect,items,neck,mouth_y):
    # Normalized image space, Y down. Labels take priority over proximity.
    bounds={}
    for label,_,points in items:
        if not label:
            continue
        lo,hi=points.min(axis=0),points.max(axis=0)
        if label in bounds:
            a,b=bounds[label]
            lo,hi=np.minimum(a,lo),np.maximum(b,hi)
        bounds[label]=(lo,hi)
    if kind=='AUTO':
        kind='QUAD' if aspect>1.38 and not any(re.search('手臂|arm',l.lower()) for l in bounds) else 'BIPED'
    if kind=='LAYERS' and len(bounds)<2:
        raise ValueError('逐层建骨需要两个以上的蜡笔图层，单层请选其他结构')
    result=[]
    def add(name,parent,start,end,deform=True):
        a,b=np.array(start,dtype=float),np.array(end,dtype=float)
        if np.linalg.norm(a-b)<.003:
            b=a+[0,-.025]
        result.append((name,parent,a,b,deform))
    add('Root',None,(.5,1),(.5,.88),False)
    assignments={}
    centers={l:(a+b)/2 for l,(a,b) in bounds.items()}
    tags={l:semantic(l,c) for l,c in centers.items()}
    if kind=='LAYERS':
        trunk=next((l for l in bounds if tags[l]=='Body'),max(bounds,key=lambda k:np.prod(bounds[k][1]-bounds[k][0])))
        c=centers[trunk]
        add('Body','Root',c,c-[0,.16])
        assignments[trunk]='Body'
        for i,(l,(lo,hi)) in enumerate(bounds.items()):
            if l==trunk:
                continue
            mid=centers[l]
            name='Mouth' if tags[l]=='Mouth' and 'Mouth' not in assignments.values() else 'Part%02d.'%i+l[:12]
            pivot=np.clip(c,lo,hi)
            add(name,'Body',mid if name=='Mouth' else pivot,mid-[0,.06] if name=='Mouth' else mid)
            assignments[l]=name
    elif kind=='CHAIN':
        def along(t):
            return (t,.5) if aspect>=1 else (.5,t)
        for n in range(7):
            add('Link'+str(n),'Root' if not n else 'Link'+str(n-1),along(n/7),along((n+1)/7))
    elif kind in ('QUAD','QUAD_R'):
        add('Body','Root',(.74,.47),(.30,.42))
        add('Head','Body',(.3,.4),(.13,.14))
        add('Mouth','Head',(.105,.39),(.105,.29))
        add('Tail','Body',(.78,.43),(.96,.21))
        for j,x in enumerate([.22,.36,.66,.79]):
            suf=str(j)
            add('Thigh'+suf,'Body',(x,.51),(x+.013,.735))
            add('Shin'+suf,'Thigh'+suf,(x+.013,.735),(x,.94))
            add('Foot'+suf,'Shin'+suf,(x,.94),(x-.068,.98))
        if kind=='QUAD_R':
            for _,_,a,b,_ in result:
                a[0],b[0]=1-a[0],1-b[0]
    else:
        add('Body','Root',(.5,.63),(.5,neck))
        add('Head','Body',(.5,neck),(.5,.06))
        add('Mouth','Head',(.5,mouth_y),(.5,mouth_y-.06))
        for side,sign in [('L',1),('R',-1)]:
            def pair(x,y):
                return (.5+sign*x,y)
            add('Arm.'+side,'Body',pair(.18,neck+.03),pair(.34,.46))
            add('Forearm.'+side,'Arm.'+side,pair(.34,.46),pair(.40,.60))
            add('Hand.'+side,'Forearm.'+side,pair(.4,.60),pair(.425,.69))
            add('Thigh.'+side,'Body',pair(.118,.61),pair(.14,.775))
            add('Shin.'+side,'Thigh.'+side,pair(.14,.775),pair(.148,.946))
            add('Foot.'+side,'Shin.'+side,pair(.148,.946),pair(.23,.986))
    lookup={row[0]:row for row in result}
    if kind not in ('LAYERS','CHAIN'):
        for l,bone in tags.items():
            if bone not in lookup:
                continue
            lo,hi=bounds[l]
            if bone.endswith(('.L','.R')) and hi[0]-lo[0]>.56:
                continue
            assignments[l]=bone
            if bone=='Mouth':
                mid=centers[l]
                lookup[bone][2][:]=mid
                lookup[bone][3][:]=mid-[0,.06]
            elif bone.startswith(('Arm.','Thigh.','Forearm.','Shin.','Hand.','Foot.')):
                row=lookup[bone]
                parent=lookup[row[1]]
                row[2][:]=np.clip(parent[3],lo,hi)
                row[3][:]=centers[l]*2-row[2]
                if np.linalg.norm(row[3]-row[2])<.01:
                    row[3][1]+=.04
    return kind,result,assignments


def skin(points,aspect,bones,override):
    count=len(points)
    if override:
        return {override:(np.arange(count),np.ones(count))}
    scale=np.array([max(.25,min(2.5,aspect)),1.])
    distances=[]
    names=[]
    for name,_,a,b,deform in bones:
        if not deform:
            continue
        ab=(b-a)*scale
        delta=(points-a)*scale
        t=np.clip(np.sum(delta*ab,axis=1)/max(1e-8,ab@ab),0,1)
        residual=delta-t[:,None]*ab
        d=np.sum(residual*residual,axis=1)
        if name=='Mouth':
            d=np.sum(((points-a)*[.55,1.])**2,axis=1)*1.7
        if name=='Head':
            d*=.66
        distances.append(d)
        names.append(name)
    dist=np.array(distances)
    weights=np.exp(-np.maximum(0,dist-dist.min(axis=0))/.0016)
    if 'Mouth' in names:
        i=names.index('Mouth')
        weights[i]=np.exp(-dist[i]/.003)*6.
    weights[weights<.04]=0
    weights/=np.maximum(1e-12,weights.sum(axis=0))
    return {n:(np.flatnonzero(w),w[w>0]) for n,w in zip(names,weights) if w.any()}


def stroke_regions(kind,drawing,pts,override,neck,mouth_y):
    # A closed shape (a paw, an eye, the torso) should not be torn between
    # adjacent limbs just because two contours overlap in a flat projection.
    if override or drawing is None or kind not in ('QUAD','QUAD_R','BIPED'):
        yield 0,pts,override
        return
    start=0
    for stroke in drawing.strokes:
        n=len(stroke.points)
        part=pts[start:start+n]
        if n:
            low,high=part.min(axis=0),part.max(axis=0)
            x,y=(low+high)*.5
            w,h=high-low
            bone=None
            if kind.startswith('QUAD'):
                x=1-x if kind=='QUAD_R' else x
                if w<.24 and y>.69 and low[1]>.44:
                    leg=min(range(4),key=lambda i:abs(x-(.22,.36,.66,.79)[i]))
                    bone=('Foot' if y>.93 else 'Shin' if low[1]>.71 else 'Thigh')+str(leg)
                elif x<.31 and high[1]<.69 and w<.51:
                    bone='Mouth' if .35<y<.6 and w<.17 and h<.13 else 'Head'
                elif x>.81 and w<.32 and y<.64:
                    bone='Tail'
                elif w>.45 and h<.63:
                    bone='Body'
            elif y<neck and w<.92:
                bone='Mouth' if abs(y-mouth_y)<.046 and abs(x-.5)<.13 and w<.28 and h<.13 else 'Head'
            elif w<.28 and low[1]>.55 and h<.49:
                bone=('Foot.' if y>.925 else 'Shin.' if low[1]>.745 else 'Thigh.')+('L' if x>.5 else 'R')
            elif y<.67 and min(x,1-x)<.18 and w<.32 and h<.47:
                bone='Arm.'+('L' if x>.5 else 'R')
            yield start,part,bone
        start+=n


def bind(ctx,src,kind='AUTO',neck=.32,mouth_y=.25,duplicate=True):
    if not src or src.type not in ('GREASEPENCIL','MESH') or ctx.mode!='OBJECT':
        raise ValueError('请在物体模式选择一个蜡笔对象或平面网格')
    if any(m.type in ('GREASE_PENCIL_ARMATURE','ARMATURE') for m in src.modifiers):
        raise ValueError('该物体已有骨架。请使用未绑定的原稿')
    if src.type=='GREASEPENCIL' and any(l.parent for l in src.data.layers):
        raise ValueError('请先解除图层父级，保留变换后再试')
    ob=src
    if duplicate:
        ob=src.copy()
        ob.data=src.data.copy()
        ob.name=src.name+' · 自动绑定'
        ob.animation_data_clear()
        ob.parent=None
        ob.matrix_world=src.matrix_world.copy()
    chunks=list(pieces(ob))
    if not chunks:
        raise ValueError('当前对象没有可绑定的点')
    low=np.min([pts.min(axis=0) for _,_,pts in chunks],axis=0)
    high=np.max([pts.max(axis=0) for _,_,pts in chunks],axis=0)
    size=high-low
    v=2 if size[2]>size[1] else 1
    depth=3-v
    if min(size[0],size[v])<1e-6 or size[depth]>.26*max(size[0],size[v]):
        raise ValueError('请选择位于局部 XY 或 XZ 平面的二维角色')
    if any(g.name.startswith('Auto.') for g in ob.vertex_groups):
        raise ValueError('已有 Auto. 顶点组，请换用原始素材')
    aspect=size[0]/size[v]
    items=[(l,d,np.column_stack([(pts[:,0]-low[0])/size[0],(high[v]-pts[:,v])/size[v]])) for l,d,pts in chunks]
    kind,bones,assignments=fit(kind,aspect,items,neck,mouth_y)
    def pos(a):
        xyz=(low+high)*.5
        xyz[0]=low[0]+a[0]*size[0]
        xyz[v]=high[v]-a[1]*size[v]
        return Vector(xyz)
    collection=ctx.collection
    if duplicate:
        collection.objects.link(ob)
        ob.matrix_world.translation+=ob.matrix_world.to_3x3()@Vector((size[0]*1.16,0,0))
    arm=bpy.data.armatures.new('自动绑定 · '+kind)
    rig=bpy.data.objects.new('动作控制 · '+src.name,arm)
    collection.objects.link(rig)
    rig.matrix_world=ob.matrix_world.copy()
    rig.show_in_front=True
    rig['auto2d_kind']=kind
    rig['auto2d_size']=float(size[v])
    arm.display_type='STICK'
    bpy.ops.object.select_all(action='DESELECT')
    ctx.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    try:
        for name,parent,a,b,deform in bones:
            bone=arm.edit_bones.new('Auto.'+name)
            bone.head=pos(a)
            bone.tail=pos(b)
            bone.use_deform=deform
            bone.align_roll(Vector((0,-1,0) if v==2 else (0,0,1)))
            if parent:
                bone.parent=arm.edit_bones['Auto.'+parent]
            bone.color.palette='THEME03' if name.startswith(('Arm','Fore','Hand','Thigh','Foot','Shin')) else 'THEME04'
    finally:
        bpy.ops.object.mode_set(mode='OBJECT')
    for pb in rig.pose.bones:
        pb.rotation_mode='XYZ'
        pb.lock_rotation=(True,True,False)
        pb.lock_location=(False,False,True)
    groups={name:ob.vertex_groups.new(name='Auto.'+name) for name,_,_,_,d in bones if d}
    for label,drawing,pts in items:
        for offset,part,override in stroke_regions(kind,drawing,pts,assignments.get(label),neck,mouth_y):
            for start in range(0,len(part),12000):
                for name,(indices,values) in skin(part[start:start+12000],aspect,bones,override).items():
                    ids=(indices+start+offset).tolist()
                    if drawing is not None:
                        drawing.set_vertex_weights(groups[name].name,ids,values.tolist())
                    else:
                        for i,w in zip(ids,values):
                            groups[name].add([i],float(w),'REPLACE')
        if drawing is not None:
            drawing.tag_positions_changed()
    mod=ob.modifiers.new('自动骨骼权重','GREASE_PENCIL_ARMATURE' if ob.type=='GREASEPENCIL' else 'ARMATURE')
    mod.object=rig
    mod.use_vertex_groups=True
    mod.use_bone_envelopes=False
    ob.parent=rig
    ob.matrix_parent_inverse=Matrix.Identity(4)
    ob.matrix_basis=Matrix.Identity(4)
    ob.data.update_tag()
    for a in ctx.screen.areas if ctx.screen else []:
        if a.type=='VIEW_3D':
            a.spaces.active.overlay.show_overlays=True
            a.spaces.active.overlay.show_bones=True
    return rig,ob


def from_image(ctx,filename,density=72):
    src=Path(bpy.path.abspath(filename))
    if not src.is_file() or src.suffix.lower()!='.png':
        raise ValueError('请选择透明背景 PNG 文件')
    im=bpy.data.images.load(str(src),check_existing=False)
    w,h=im.size
    if not w or not h or w*h>25000000:
        raise ValueError('请使用 2500 万像素以内的有效 PNG')
    px=np.empty(w*h*4,dtype=np.float32)
    im.pixels.foreach_get(px)
    mask=px.reshape(h,w,4)[:,:,3]>.08
    if not mask.any() or mask.all():
        raise ValueError('图片缺少可区分的透明区域，请提供已抠好的角色')
    cols=max(4,round(density*w/max(w,h)))
    rows=max(4,round(density*h/max(w,h)))
    points=[]; faces=[]; lut={}; coords=[]
    def vertex(x,y):
        if (x,y) not in lut:
            u,v=x/cols,y/rows
            lut[(x,y)]=len(points)
            points.append(((u-.5)*5*w/h,0,v*5))
            coords.append((u,v))
        return lut[(x,y)]
    for y in range(rows):
        for x in range(cols):
            if mask[max(0,int(y*h/rows)-1):int((y+1)*h/rows)+1,
                    max(0,int(x*w/cols)-1):int((x+1)*w/cols)+1].any():
                a,b,c,d=vertex(x,y),vertex(x+1,y),vertex(x+1,y+1),vertex(x,y+1)
                faces.extend([(a,b,c),(a,c,d)])
    mesh=bpy.data.meshes.new(src.stem)
    mesh.from_pydata(points,[],faces)
    mesh.update()
    uv=mesh.uv_layers.new()
    for loop in mesh.loops:
        uv.data[loop.index].uv=coords[loop.vertex_index]
    im.pack()
    mat=bpy.data.materials.new(src.stem+' · 透明纸偶')
    mat.use_nodes=True
    nt=mat.node_tree
    nt.nodes.clear()
    tex=nt.nodes.new('ShaderNodeTexImage')
    tex.image=im
    tex.extension='CLIP'
    nt.nodes.active=tex
    em=nt.nodes.new('ShaderNodeEmission')
    mix=nt.nodes.new('ShaderNodeMixShader')
    trans=nt.nodes.new('ShaderNodeBsdfTransparent')
    out=nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(tex.outputs['Color'],em.inputs[0])
    nt.links.new(tex.outputs['Alpha'],mix.inputs[0])
    nt.links.new(trans.outputs[0],mix.inputs[1])
    nt.links.new(em.outputs[0],mix.inputs[2])
    nt.links.new(mix.outputs[0],out.inputs['Surface'])
    mesh.materials.append(mat)
    ob=bpy.data.objects.new(src.stem,mesh)
    ctx.collection.objects.link(ob)
    ob.location=ctx.scene.cursor.location
    return ob


def cycle(scene,rig,mode,speed):
    data=rig.animation_data_create()
    if data.action:
        data.action.use_fake_user=True
    data.action=bpy.data.actions.new('自动绑定 · '+mode)
    data.action.use_fake_user=True
    count=max(8,round(scene.render.fps/scene.render.fps_base*4/speed))
    start=scene.frame_start
    scene.frame_end=max(scene.frame_end,start+count-1)
    for b in rig.pose.bones:
        b.matrix_basis=Matrix.Identity(4)
    loops={'IDLE':2,'WALK':4,'RUN':8,'REST':0}[mode]
    stride=mode in ('WALK','RUN')
    for i in range(loops*8+1):
        f=start+round(i*count/max(1,loops*8))
        t=i*pi/4
        swing=(27 if mode=='RUN' else 16)*sin(t) if stride else 0
        turn(rig,'Auto.Body',f,2.4*sin(t))
        turn(rig,'Auto.Head',f,-4*sin(t))
        turn(rig,'Auto.Tail',f,12*sin(t))
        key(rig,'Auto.Root','location',1,f,rig['auto2d_size']*(.028 if stride else .009)*(1-cos(2*t if stride else t)))
        for j in range(7):
            turn(rig,'Auto.Link'+str(j),f,8*sin(t-.55*j) if loops else 0)
        for s,sign in zip(['.L','.R','0','1','2','3'],[1,-1,1,-1,-1,1]):
            turn(rig,'Auto.Arm'+s,f,-swing*sign)
            turn(rig,'Auto.Forearm'+s,f,-abs(swing)*.61)
            turn(rig,'Auto.Thigh'+s,f,swing*sign)
            turn(rig,'Auto.Shin'+s,f,max(0,-sign*swing)*1.36)
        for b in rig.pose.bones:
            if b.name.startswith('Auto.Part'):
                turn(rig,b.name,f,6*sin(t))
    scene.frame_set(start)
    return data.action
