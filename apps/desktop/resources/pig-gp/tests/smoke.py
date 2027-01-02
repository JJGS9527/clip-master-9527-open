# SPDX-License-Identifier: GPL-3.0-or-later
"""Run with blender --background --factory-startup --python-exit-code 1 --python tests/smoke.py."""
import sys
from pathlib import Path
import bpy

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError('Tests require a fresh background session')
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import dashan_2d

dashan_2d.register()
c=bpy.context
assert hasattr(bpy.types.Scene,'dashan')
s=c.scene
original=set(s.objects)
assert bpy.ops.dashan.create()=={'FINISHED'}
assert s!=c.scene and set(s.objects)==original
s=c.scene
r=c.active_object
print('control',len(r.pose.bones),len(s.objects))
assert len(r.pose.bones)==55
for motion,dur in [('WAVE',72),('JUMP',64),('SHOW',120),('IDLE',96),('TURN',24),('SPIN',72),('SIDE',72),('WALK',96),('RUN',96),('TALK',120),('UPHILL',144),('STILL',48)]:
    s.dashan.motion=motion
    for speed in (.5,1.,2.):
        s.dashan.speed=speed
        prev=r.animation_data.action
        assert bpy.ops.dashan.motion()=={'FINISHED'}
        assert prev.use_fake_user and prev!=r.animation_data.action
        assert s.frame_end==int(dur/speed)
        if motion=='UPHILL':
            from dashan_2d.slope import project,crown
            from dashan_2d.forward import START_PHASE
            assert all(o.hide_render for o in s.objects if o.get('dashan_stage'))
            rows=[o for o in s.objects if 'depth_steps' in o]
            assert len(rows)==36
            assert all(not o.hide_render for o in rows)
            for frame in range(1,s.frame_end+2):
                s.frame_set(frame)
                shown=[o['dashan_view'] for o in s.objects if 'dashan_view' in o and not o.hide_render]
                assert shown==[7]
                for side,d in [('R',-1),('L',1)]:
                    phase=(6*(frame-1)/s.frame_end+START_PHASE+.5*(d>0))%1
                    if phase<=.545:
                        scale,y=project(2*phase-.545)
                        foot=r.pose.bones['MarchFoot.'+side].head
                        assert abs(foot.x*100-(226+72*d*scale))<.001
                        assert abs(-foot.z*100-(y+crown(72)*scale))<.001
            def snapshot(f):
                s.frame_set(f)
                return [ob.matrix_world.copy() for ob in rows]+[b.matrix_basis.copy() for b in r.pose.bones]
            inside=snapshot(8)
            extension=snapshot(s.frame_end*2+8)
            assert max(abs(v) for a,b in zip(inside,extension) for row in (a-b) for v in row)<1e-4
            for bg in ['VERTICAL','ALPHA','PAPER','MOUNTAIN']:
                s.dashan.background=bg
                bpy.ops.dashan.frame()
                assert (s.render.resolution_y==1920)==(bg=='VERTICAL')
                assert all(o.hide_render==(bg in ('PAPER','ALPHA')) for o in rows)
        if motion=='STILL':
            assert all(o.hide_render for o in s.objects if o.get('dashan_road'))
            assert all(not o.hide_render for o in s.objects if o.get('dashan_stage'))
        if motion in ('TURN','SPIN'):
            exposures=[]
            for frame in range(1,s.frame_end+1):
                s.frame_set(frame)
                shown=[o['dashan_view'] for o in s.objects if 'dashan_view' in o and not o.hide_render]
                assert len(shown)==1
                pose=(shown[0],r.pose.bones['Root'].scale.x<0)
                if not exposures or pose!=exposures[-1]:
                    exposures.append(pose)
            if motion=='TURN':
                assert exposures==[(0,False),(5,False),(6,False),(1,False)],exposures
            else:
                assert len(set(exposures))==8 and exposures[0]==exposures[-1]
        s.frame_set(1)
        start=[b.matrix_basis.copy() for b in r.pose.bones]
        s.frame_set(s.frame_end+1)
        assert max(abs(v) for a,b in zip(start,r.pose.bones) for row in (a-b.matrix_basis) for v in row)<1e-4,motion
for bg in ['PAPER','MOUNTAIN','ALPHA']:
    s.dashan.background=bg
    assert bpy.ops.dashan.frame()=={'FINISHED'}
    assert s.render.film_transparent==(bg=='ALPHA')
assert bpy.ops.dashan.pose()=={'FINISHED'} and c.mode=='POSE'
bpy.ops.pose.select_all(action='DESELECT')
b=r.pose.bones['Head']
b.select=True
s.frame_set(10)
b.rotation_euler.z=.18
assert bpy.ops.dashan.key()=={'FINISHED'}
assert bpy.ops.dashan.reset()=={'FINISHED'} and b.rotation_euler.z==0
s.frame_set(1)
s.frame_set(10)
assert abs(b.rotation_euler.z-.18)<1e-4
assert bpy.ops.dashan.pose()=={'FINISHED'} and c.mode=='OBJECT'
gp=next(o for o in s.objects if o.type=='GREASEPENCIL' and o.get('dashan_view')==0)
assert len(gp.data.layers)==20 and len(gp.vertex_groups)==len(r.pose.bones)
assert gp.modifiers[0].type=='GREASE_PENCIL_ARMATURE' and gp.modifiers[0].object==r
assert all(v>.99 for v in gp.data.materials[1].grease_pencil.fill_color)
s.dashan.motion='SHOW'
s.dashan.speed=1.
bpy.ops.dashan.motion()
def drawing_points(frame):
    s.frame_set(frame)
    evaluated=gp.evaluated_get(c.evaluated_depsgraph_get())
    return [p.position.copy() for layer in evaluated.data.layers
            for stroke in layer.current_frame().drawing.strokes for p in stroke.points]
rest=drawing_points(1)
for index in (26,77):
    current=drawing_points(index)
    assert max((p-q).length for p,q in zip(rest,current))>.8
assert max((p-q).length for p,q in zip(rest,drawing_points(121)))<.0002
dashan_2d.unregister()
assert not hasattr(bpy.types.Scene,'dashan')
print('DASHAN_TEST_OK')
