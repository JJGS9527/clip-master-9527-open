# SPDX-License-Identifier: GPL-3.0-or-later
"""Small pen for editable Grease Pencil drawings, in the character's design coordinates."""
from math import cos, sin, pi, radians, hypot
import re
import bpy

UNIT = 0.01


def xyz(x, y, depth=0):
    return (x * UNIT, depth, -y * UNIT)


def path(s):
    # A single open subpath. Smooth curves are sampled before skinning, so every
    # point remains directly editable with the normal Grease Pencil tools.
    tokens = iter(re.findall(r'[MLCQ]|-?(?:\d+(?:\.\d*)?|\.\d+)', s))
    def pair():
        return (float(next(tokens)), float(next(tokens)))
    out = []
    for op in tokens:
        if op in ('M','L'):
            out.append(pair())
            continue
        if op not in ('Q','C'):
            raise ValueError('Invalid pen command: '+op)
        a = out[-1]
        b, c = pair(), pair()
        d = pair() if op == 'C' else None
        length = hypot(b[0]-a[0],b[1]-a[1]) + hypot(c[0]-b[0],c[1]-b[1])
        if d:
            length += hypot(d[0]-c[0],d[1]-c[1])
        n = max(7, min(72, int(length/3.0)))
        for i in range(1,n+1):
            t = i/n
            u = 1-t
            if d:
                p = tuple(a[k]*u**3 + 3*b[k]*u*u*t + 3*c[k]*u*t*t + d[k]*t**3 for k in (0,1))
            else:
                p = tuple(a[k]*u*u + 2*b[k]*u*t + c[k]*t*t for k in (0,1))
            out.append(p)
    return out


def oval(x,y,rx,ry,angle=0):
    a = radians(angle)
    ca, sa = cos(a), sin(a)
    return [(x+rx*cos(t)*ca-ry*sin(t)*sa,y+rx*cos(t)*sa+ry*sin(t)*ca)
            for t in [i*pi/24 for i in range(48)]]


def ink_material(label,stroke,fill,level):
    m=bpy.data.materials.new(label)
    bpy.data.materials.create_gpencil_data(m)
    ink=m.grease_pencil
    ink.show_stroke=stroke
    ink.show_fill=fill
    ink.color=(level,level,level,1)
    # Solid viewport uses the material fill while Workbench can use the stroke's
    # own fill. Keep them identical so editing and final renders match.
    ink.fill_color=(1,1,1,1) if label=='白描 · 遮挡' else (level,level,level,1)
    return m


def blend_along(first,second,a,b):
    # Interpolate two real deformation weights along the rest-space segment.
    x,y=a
    dx,dy=b[0]-x,b[1]-y
    def weights(px,py):
        t=min(1.,max(0.,((px-x)*dx+(py-y)*dy)/(dx*dx+dy*dy)))
        t=t*t*(3.-2.*t)
        return {first:1-t,second:t}
    return weights


class Pen:
    def __init__(self,collection,label,rig=None,depth=0):
        gp=bpy.data.grease_pencils.new(label)
        gp.stroke_depth_order='2D'
        self.obj=bpy.data.objects.new(label,gp)
        collection.objects.link(self.obj)
        self.obj.location.y=depth
        self.gp=gp
        self.rig=rig
        self.layers=[]
        for mat in [ink_material('墨线',True,False,.003),
                    ink_material('白描 · 遮挡',True,True,.003),
                    ink_material('留白',False,True,1.),
                    ink_material('瞳仁',True,True,.003),
                    ink_material('远山',True,False,.085),
                    ink_material('云气',True,False,.22)]:
            gp.materials.append(mat)
        if rig:
            for b in rig.data.bones:
                if b.use_deform:
                    self.obj.vertex_groups.new(name=b.name)
            modifier=self.obj.modifiers.new('猪大山 · 骨骼权重','GREASE_PENCIL_ARMATURE')
            modifier.object=rig
            modifier.use_vertex_groups=True
            modifier.use_bone_envelopes=False
            # Parent as well, so that object-mode rig transforms also move the drawings.
            self.obj.parent=rig

    def layer(self,name,bone=None):
        self.batch=[]
        self.layers.append((name,self.batch))
        self.bone=bone

    def draw(self,points,width=4,style=0,bone=None,taper=0):
        pts=path(points) if isinstance(points,str) else points
        if len(pts)<2:
            raise ValueError('Empty stroke')
        closed=style in (1,2,3)
        if closed and hypot(pts[0][0]-pts[-1][0],pts[0][1]-pts[-1][1])<.02:
            pts=pts[:-1]
        self.batch.append((pts,width,style,bone or self.bone,taper,closed))

    def shape(self,s,w=5.0,bone=None):
        self.draw(s,w,1,bone)

    def clear(self,s,bone=None):
        self.draw(s,1,2,bone)

    def line(self,s,w=3.6,bone=None,taper=.65):
        self.draw(s,w,0,bone,taper)

    def finish(self):
        for name,batch in self.layers:
            if not batch:
                continue
            layer=self.gp.layers.new(name,set_active=True)
            layer.use_lights=False
            layer.use_onion_skinning=False
            drawing=layer.frames.new(1).drawing
            drawing.add_strokes([len(row[0]) for row in batch])
            groups={}
            offset=0
            for s,(pts,width,style,bone,taper,closed) in zip(drawing.strokes,batch):
                s.cyclic=closed
                s.material_index=style
                s.fill_id=offset+1 if closed else 0
                s.hide_stroke=style == 2
                if closed:
                    s.fill_color=(.003,.003,.003,1) if style==3 else (1,1,1,1)
                s.fill_opacity=1.0
                for i,((x,y),p) in enumerate(zip(pts,s.points)):
                    p.position=xyz(x,y)
                    p.opacity=1.
                    thickness=1.-taper*(abs(2*i/(len(pts)-1)-1)**3)
                    p.radius=.5*width*UNIT*thickness
                    if self.rig:
                        weights=bone(x,y) if callable(bone) else {bone:1.}
                        for k,v in weights.items():
                            if v <= 0:
                                continue
                            ids,values=groups.setdefault(k,([],[]))
                            ids.append(offset+i)
                            values.append(v)
                offset+=len(pts)
            for k,(ids,values) in groups.items():
                drawing.set_vertex_weights(k,ids,values)
            drawing.tag_positions_changed()
        self.gp.update_tag()
        return self.obj
