"""Headless, local preview worker for the two bundled Blender ball workflows.
Read only the scene opened by Blender. No paths or Python arrive in requests.
"""
import bpy
import sys
import json
from pathlib import Path
from math import radians
from mathutils import Matrix,Vector

target = Path(sys.argv[-1])/'frame.png'
scene = bpy.context.scene
scene.render.use_sequencer = False
scene.render.use_persistent_data = True
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.compression = 16
scene.render.filepath = str(target)
scene.eevee.taa_render_samples = 12
scene.render.use_file_extension = True
objects = sorted((o for o in scene.objects if o.type in ('LIGHT','CAMERA','MESH','EMPTY')),key=lambda o:o.name)
indices = {o:i for i,o in enumerate(objects)}
default_camera = scene.camera
cameras = [default_camera]+[o for o in objects if o.type=='CAMERA' and o!=default_camera]
info = dict(first=scene.frame_start,last=scene.frame_end,camera=indices[default_camera],
    nodes=[dict(id=i,name=o.name,type=o.type,parent=indices.get(o.parent,-1)) for i,o in enumerate(objects)])
props = dict(blink=('pb_blink',0,1),talk=('pb_talk',0,1),look=('pb_gaze_x',-1,1),gaze=('pb_gaze_y',-1,1),
             shock=('pb_mouth_open',0,1),slide=('pb_glasses_y',-1,1))
visible = {o:not o.hide_render for o in objects}
saved = {o:(o.matrix_basis.copy(), {k:o[k] for k in o.keys() if k.startswith('pb_') and isinstance(o[k],(int,float))})
         for o in objects}
changed={}
base_light={o:(o.data.energy,o.data.color[:],o.data.shape if o.data.type=='AREA' else None,
               getattr(o.data,'size',None),getattr(o.data,'shadow_soft_size',None)) for o in objects if o.type=='LIGHT'}
base_camera={o:(o.data.lens,o.data.ortho_scale) for o in cameras}


def restore():
    scene.camera=default_camera
    for o,(loc,euler,quat,scale,attrs) in changed.items():
        o.location=loc
        o.scale=scale
        if o.rotation_mode=='QUATERNION':o.rotation_quaternion=quat
        else:o.rotation_euler=euler
        for key,value in attrs.items():
            if o[key]!=value:o[key]=value
    changed.clear()
    for o in objects:o.hide_render=not visible[o]
    for o,(energy,color,_,size,radius) in base_light.items():
        o.data.energy=energy
        o.data.color=color
        if size is not None:o.data.size=size
        if radius is not None:o.data.shadow_soft_size=radius
    for o,(lens,scale) in base_camera.items():
        o.data.lens=lens
        o.data.ortho_scale=scale


def tint(value):
    return tuple((int(value[i:i+2],16)/255.)**2.2 for i in (1,3,5))


def paint_object(o, edit, new_mats, old_slots):
    alpha=edit.get('alpha',1)
    if o.type=='LIGHT':
        o.data.energy*=alpha
        if edit.get('tint'):o.data.color=tint(edit['tint'])
        if hasattr(o.data,'size'):o.data.size*=edit.get('size',1)
        if hasattr(o.data,'shadow_soft_size'):o.data.shadow_soft_size*=edit.get('size',1)
        return
    if o.type=='CAMERA':
        if o.data.type=='ORTHO':o.data.ortho_scale/=edit.get('size',1)
        else:o.data.lens*=edit.get('size',1)
        return
    if o.type!='MESH':return
    for param,(key,lo,hi) in props.items():
        if param in edit and key in o:
            o[key]=min(hi,max(lo,o[key]+edit[param]))
    if alpha==1 and not any(p in edit for p in ('tint','metalness','roughness')):return
    for slot in o.material_slots:
        if not slot.material:continue
        source=slot.material
        material=source.copy()
        new_mats.append(material)
        old_slots.append((slot,slot.link,source))
        slot.link='OBJECT'
        slot.material=material
        tree=material.node_tree
        if not tree:continue
        # Keep face masks, geometry and normals. Material edits are local
        # to the object, even if several parts share the source material.
        for n in list(tree.nodes):
            if n.type!='BSDF_PRINCIPLED':continue
            if edit.get('tint'):
                color=(*tint(edit['tint']),1)
                pin=n.inputs['Base Color']
                if pin.is_linked:
                    src=pin.links[0].from_socket
                    mix=tree.nodes.new('ShaderNodeMixRGB')
                    mix.blend_type='MIX'
                    mix.inputs[0].default_value=.64
                    mix.inputs[2].default_value=color
                    tree.links.new(src,mix.inputs[1])
                    tree.links.new(mix.outputs[0],pin)
                else:pin.default_value=color
            for param,key in [('roughness','Roughness'),('metalness','Metallic')]:
                if param in edit:
                    for link in list(n.inputs[key].links):tree.links.remove(link)
                    n.inputs[key].default_value=edit[param]
        if alpha<1:
            out=next((n for n in tree.nodes if n.type=='OUTPUT_MATERIAL' and n.is_active_output),None)
            if out and out.inputs[0].links:
                before=out.inputs[0].links[0].from_socket
                gate=tree.nodes.new('ShaderNodeMixShader')
                gate.inputs[0].default_value=alpha
                tree.links.new(tree.nodes.new('ShaderNodeBsdfTransparent').outputs[0],gate.inputs[1])
                tree.links.new(before,gate.inputs[2])
                tree.links.new(gate.outputs[0],out.inputs[0])


def apply_transform(items,edit):
    roots=[o for o in items if o.parent not in items]
    if not roots:return
    if not any(k in edit for k in ('x','y','z','size','turn','angle','tilt')):return
    centre=sum((o.matrix_world.translation for o in roots),Vector())/len(roots)
    scale=edit.get('size',1.) if roots[0].type not in ('LIGHT','CAMERA') else 1.
    delta=Vector((edit.get('x',0),-edit.get('z',0),edit.get('y',0)))
    mod=(Matrix.Translation(centre+delta) @ Matrix.Rotation(radians(edit.get('angle',0)),4,'Y') @
         Matrix.Rotation(radians(edit.get('tilt',0)),4,'X') @ Matrix.Rotation(radians(edit.get('turn',0)),4,'Z') @
         Matrix.Scale(scale,4) @ Matrix.Translation(-centre))
    for o in roots:o.matrix_world=mod @ o.matrix_world


def render(msg):
    # Force dependency updates when two edits target the same timeline
    # frame. Skipping the intermediate step leaves keyed camera scale stale.
    restore()
    scene.frame_set(scene.frame_start if msg['frame']!=scene.frame_start else scene.frame_end)
    scene.render.resolution_x=msg['width']
    scene.render.resolution_y=msg['height']
    items=msg['items']
    keys=set(idx for row in items for idx in row['ids'])
    frame=msg['frame']
    samples={}
    for f in {item['frame'] for item in items if item['frame']!=frame}:
        scene.frame_set(f)
        for item in items:
            if item['frame']==f:
                for i in item['ids']:
                    o=objects[i]
                    samples[(f,i)]=(o.matrix_basis.copy(),{k:o[k] for k in saved[o][1]})
    scene.frame_set(frame)
    for camera in cameras:
        base_camera[camera]=camera.data.lens,camera.data.ortho_scale
    for i,o in enumerate(objects):
        if o.type in ('MESH','LIGHT'):o.hide_render=i not in keys or not visible[o]
    if indices[default_camera] not in keys:
        if len(cameras)>1:scene.camera=cameras[1]
        else:scene.camera.data.ortho_scale*=1.32
    old_slots,new_mats,extras=[],[],[]
    cameras_to_remove=[]
    actions=[]
    # A render triggers another animation evaluation. Hold the explicitly
    # edited properties at their sampled values, while keeping drivers alive.
    def hold(o):
        data=o.animation_data
        if data and data.action and not any(pair[0]==data for pair in actions):
            actions.append((data,data.action,getattr(data,'action_slot',None)))
            data.action=None
    seen=set()
    try:
        for row in items:
            ids=row['ids']
            if not ids:continue
            edit=row['edit']
            f=row['frame']
            tree={i:objects[i] for i in ids}
            if seen.intersection(ids):
                for i in ids:
                    original=objects[i]
                    obj=original.copy()
                    obj.animation_data_clear()
                    scene.collection.objects.link(obj)
                    extras.append(obj)
                    tree[i]=obj
                for i,obj in tree.items():
                    parent=tree.get(indices.get(objects[i].parent))
                    if parent:obj.parent=parent
            seen.update(ids)
            for i,o in tree.items():
                if (edit or f!=frame) and o.type!='CAMERA':hold(o)
                if (edit or f!=frame) and o in saved and o not in changed:
                    changed[o]=(o.location.copy(),o.rotation_euler.copy(),o.rotation_quaternion.copy(),o.scale.copy(),
                                {k:o[k] for k in saved[o][1]})
                if f!=frame:
                    basis,attrs=samples[(f,i)]
                    o.matrix_basis=basis
                    for k,v in attrs.items():o[k]=v
            if edit.get('alpha')==0:
                for o in tree.values():o.hide_render=True
                continue
            if not edit:continue
            if any(o.type=='CAMERA' for o in tree.values()):
                # An animated lens is evaluated again inside render(). Use a
                # temporary camera with the current shot's evaluated pose.
                src=cameras[min(len(cameras)-1,max(0,round(edit.get('view',0))))]
                data=src.data.copy()
                data.animation_data_clear()
                cameras_to_remove.append(data)
                cam=bpy.data.objects.new('KB camera',data)
                scene.collection.objects.link(cam)
                cam.matrix_world=src.matrix_world.copy()
                extras.append(cam)
                scene.camera=cam
                tree={indices[src]:cam}
            bpy.context.view_layer.update()
            apply_transform(list(tree.values()),edit)
            for o in tree.values():paint_object(o,edit,new_mats,old_slots)
        bpy.context.view_layer.update()
        bpy.ops.render.render(write_still=True)
        return {'done':True}
    finally:
        for slot,link,mat in old_slots:
            slot.material=mat
            slot.link=link
        scene.camera=default_camera
        for action,source,slot in actions:
            action.action=source
            if slot:action.action_slot=slot
        for obj in extras:bpy.data.objects.remove(obj,do_unlink=True)
        for data in cameras_to_remove:bpy.data.cameras.remove(data)
        for mat in new_mats:bpy.data.materials.remove(mat)


def reply(data):
    print('KB_BALL '+json.dumps(data,ensure_ascii=True,separators=(',',':')),flush=True)


reply(info)
for line in sys.stdin:
    try:
        message=json.loads(line)
        if message.get('action')=='stop':break
        reply(render(message))
    except Exception as exc:
        reply({'error':str(exc)[:280]})
