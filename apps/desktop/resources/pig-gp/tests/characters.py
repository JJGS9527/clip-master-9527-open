# SPDX-License-Identifier: GPL-3.0-or-later
"""Check named GP parts, flat drawings, mesh, actor selection and optional audio.
Run Blender in a fresh background session. Optional environment variables
DASHAN_TEST_SOUND and DASHAN_TEST_PNG select local test assets."""
import sys,os,bpy
from pathlib import Path
if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError('Tests require a fresh background session')
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import dashan_2d
from dashan_2d.ink import Pen,oval
from dashan_2d.autorig import bind,cycle,from_image
from dashan_2d.speech import drive
C=bpy.context
bpy.ops.wm.read_factory_settings(use_empty=True)
dashan_2d.register()
s=C.scene
col=s.collection
p=Pen(col,'长耳兔 · 原稿')
p.layer('耳朵')
p.shape(oval(124,56,18,66,-10))
p.shape(oval(182,56,18,66,10))
p.layer('腿.R')
p.shape(oval(111,362,29,78))
p.layer('腿.L')
p.shape(oval(191,362,29,78))
p.layer('身体 body')
p.shape(oval(150,277,73,74))
p.layer('手臂.L')
p.shape(oval(234,258,29,53,-43))
p.layer('手臂.R')
p.shape(oval(66,258,29,53,43))
p.layer('脑袋 head')
p.shape(oval(150,154,97,83))
p.draw(oval(115,146,7,11),1,3)
p.draw(oval(185,146,7,11),1,3)
p.shape(oval(150,163,8,5))
p.layer('嘴 mouth')
p.shape(oval(150,191,16,10))
rabbit=p.finish()
p=Pen(col,'小狗 · 未分层')
p.layer('dog')
for x in (112,154,285,324):
    p.shape(oval(x,227,17,55))
p.shape('M300 131 Q419 59 352 151 L313 174')
p.shape(oval(213,157,134,62))
p.shape(oval(95,118,73,67))
p.draw(oval(67,118,6,8),1,3)
p.shape(oval(140,85,24,53,-15))
p.draw(oval(22,128,15,10),2,3)
p.line('M43 147 Q56 163 77 144')
dog=p.finish()
dog.location.z=-5.2
def points(ob):
    C.view_layer.update()
    eo=ob.evaluated_get(C.evaluated_depsgraph_get())
    if ob.type=='MESH':
        return [v.co.copy() for v in eo.data.vertices]
    return [p.position.copy() for l in eo.data.layers for st in l.current_frame().drawing.strokes for p in st.points]
for i,(source,kind) in enumerate([(rabbit,'AUTO'),(dog,'AUTO'),(rabbit,'LAYERS'),(dog,'CHAIN'),(dog,'QUAD_R')]):
    orig=points(source)
    rig,ob=bind(C,source,kind,.51,.43)
    print('bound',kind,rig['auto2d_kind'],len(ob.vertex_groups),len(rig.pose.bones),flush=True)
    cycle(s,rig,'WALK',1.)
    a=points(ob)
    s.frame_set(7)
    b=points(ob)
    delta=max((p-q).length for p,q in zip(a,b))
    assert delta>.001 and max((p-q).length for p,q in zip(orig,points(source)))<1e-6,delta
    if i==0:
        assert rig['auto2d_kind']=='BIPED'
        if os.environ.get('DASHAN_TEST_SOUND'):
            s.dashan.voice=os.environ['DASHAN_TEST_SOUND']
            assert bpy.ops.dashan.speech()=={'FINISHED'}
            assert s.sequence_editor.strips[0].sound.packed_file
    if i==1:
        assert rig['auto2d_kind']=='QUAD'
if os.environ.get('DASHAN_TEST_PNG'):
    im=from_image(C,os.environ['DASHAN_TEST_PNG'])
    rig,ob=bind(C,im,'BIPED',.48,.39,False)
    cycle(s,rig,'RUN',1.)
    a=points(ob)
    s.frame_set(5)
    assert all(abs(sum(g.weight for g in v.groups)-1)<.0001 for v in ob.data.vertices)
    assert max((p-q).length for p,q in zip(a,points(ob)))>.001
bpy.ops.mesh.primitive_grid_add(x_subdivisions=20,y_subdivisions=30)
rig,ob=bind(C,C.active_object,'BIPED')
assert len(ob.vertex_groups)>=14
print('ALL_AUTO_OK')
