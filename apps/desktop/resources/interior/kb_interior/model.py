"""Metre-based mesh helpers, native editable parenting, and self-contained CC0 asset import."""
import gzip
import json
import math
import bpy
import bmesh
from math import pi, sin, cos, radians
from mathutils import Vector
from . import materials

def animate(obj, prop, keys):
    for frame, value in keys:
        setattr(obj, prop, value)
        obj.keyframe_insert(data_path=prop, frame=frame)

def aim(obj, eye, target):
    obj.location = eye
    obj.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    return obj

def uv_project(me, rotated=False):
    """Planar UVs in local metres. Timber fronts run along Z and tops along X."""
    me.update()
    uv = me.uv_layers.new(name="板面米制坐标", do_init=False)
    values = [0.] * (len(me.loops) * 2)
    pts = [v.co[:] for v in me.vertices]
    for face in me.polygons:
        a, b, c = (abs(t) for t in face.normal)
        ij = (1, 0) if c >= max(b, a) else ((1, 2) if a >= b else (0, 2))
        if rotated:
            ij = ij[::-1]
        i, j = ij
        for loop, v in zip(face.loop_indices, face.vertices):
            values[2*loop], values[2*loop+1] = pts[v][i], pts[v][j]
    uv.data.foreach_set('uv', values)

def bevel(bm, amount, segments):
    if amount <= 0:
        return
    bmesh.ops.bevel(bm, geom=list(bm.verts)+list(bm.edges), offset=amount,
                    segments=segments, affect='EDGES', profile=.5, clamp_overlap=True)
    bm.normal_update()
    for face in bm.faces:
        face.smooth = max(abs(i) for i in face.normal) < .999995

def setting(p, key, default, lo, hi):
    val = float(p.get(key, default))
    if not lo <= val <= hi:
        raise ValueError(f'请检查 {key}，范围 {lo} 至 {hi}')
    return val

def parameters(plan, height):
    return {k: setting(plan, k, d, a, b) for k, d, a, b in [
        ('daylight', 1., 0., 8.), ('lamps', 1., 0., 5.), ('sun', 2.6, 0., 18.),
        ('sunAngle', 27., 3., 88.), ('sunAzimuth', 121., -360., 360.),
        ('outdoorRotation', -190., -360., 360.), ('outdoorLight', 1., .05, 9.),
        ('warmth', 3200., 2300., 6500.), ('sheer', .48, .0, 1.),
        ('cabinetReserve', 0., 0., .10), ('cabinetReveal', .006, .002, .016),
        ('ceilingDrop', .135, .055, min(.40, height-2.16)), ('exposure', .0, -4., 4.),
        ('walkBob', .007, 0., .026), ('walkSway', .009, .0, .032), ('stride', .58, .30, 1.2),
        ('sill', .82, .12, 1.45), ('windowHead', min(height-.22, 2.49), 1.65, height-.055),
        ('doorHead', min(2.22, height-.18), 2., height-.065),
        ('pendantBottom', 1.63, 1.38, min(height-.55, 2.12)),
        ('sunSize', 4., .3, 24.), ('fixturePower', 1., 0., 3.),
        ('pendantPower', 1., 0., 3.), ('accentPower', 1., 0., 3.), ('covePower', 1., 0., 3.)
    ]}

class Builder:
    def __init__(self, scene, cad, plan):
        self.scene, self.cad, self.plan = scene, cad, plan
        self.height = cad['height']
        self.settings = parameters(plan, self.height)
        self.soffit = self.height - self.settings['ceilingDrop']
        self.meshes, self.materials, self.images, self.assets = {}, {}, {}, {}
        self.fps = plan.get('fps', 24)
        self.duration = plan.get('seconds', 30)
        self.last = round(self.duration * self.fps)
        self.walk = self.at(plan.get('walk', self.duration*.48))
        self.back = self.at(plan.get('return', self.duration*.91))
        self.finish = self.at(plan.get('finish', (self.walk-1)/self.fps*.38))
        if not 1 < self.finish < self.walk < self.back <= self.last:
            raise ValueError("时间须满足 0 < finish < walk < return < seconds")
        self.raw = False
        self.cut = bool(plan.get('sectionPlan',True))
        self.created = []
        self.intro = plan.get('intro')
        if self.intro:
            self.swap = self.at(self.intro['reveal'])
            self.over = self.at(self.intro['end'])
            if not 1 < self.swap < self.over < self.finish:
                raise ValueError("开场时间应满足 0 < intro.reveal < intro.end < finish")
        else:
            self.swap = self.over = 1
        self.color = materials.options(plan)
        self.section('01 · 图纸与墙体')
        self.stats = {'lights': [], 'windows': [], 'doors': [], 'furniture': []}

    def at(self, t):
        return round(t * self.fps) + 1

    def section(self, name):
        self.col = bpy.data.collections.new(name)
        self.scene.collection.children.link(self.col)

    def mat(self, key):
        if key not in self.materials:
            self.materials[key] = materials.make(self, key)
        return self.materials[key]

    def obj(self, name, data, xyz, parent=None, rot=(0, 0, 0)):
        obj = bpy.data.objects.new(name, data)
        self.col.objects.link(obj)
        self.created.append(obj)
        obj.parent = parent
        obj.location = xyz
        obj.rotation_euler = rot
        return obj

    def group(self, name, xyz=(0, 0, 0), a=0., when=None, parent=None):
        o = self.obj(name, None, xyz, parent, (0, 0, radians(a)))
        o.empty_display_size = .09
        if when is not None and not self.raw and 'continuous' not in self.plan:
            t = self.at(when)
            if t < 1 or t >= self.walk:
                raise ValueError("家具落位时间必须在入户之前，请检查 reveal")
            # Reveal a full-size object from below. Never shrink the actual model.
            end = min(self.walk-1, t+max(1, round(self.fps * min(.34, self.duration*.026))))
            below = (xyz[0], xyz[1], xyz[2]-self.height-.4)
            keys = []
            if self.intro:
                if t < self.over:
                    raise ValueError("俯视落位时间需排在开场之后")
                keys = [(self.swap-1,below),(self.swap,xyz),(self.over-1,xyz),(self.over,below)]
            animate(o,"location",keys+[(t,below),(end,xyz)])
        return o

    def show(self, obj, keys):
        if not self.raw and 'continuous' in self.plan:
            on=next((visible for frame,visible in reversed(keys) if frame<=self.walk),True)
            obj.hide_viewport=obj.hide_render=not on
            return obj
        if not self.raw:
            for prop in ('hide_render', 'hide_viewport'):
                animate(obj, prop, [(f, not show) for f, show in keys])
        return obj

    def tour(self, obj, show=True, both=False):
        start = [(1, not show)]
        if self.intro:
            start = [(1, show if both or not show else False), (self.swap, show), (self.over, not show)]
        return self.show(obj, start+[(self.walk, show), (self.back, not show)])

    def detail(self, first):
        """Full opening assemblies are cut away only on the plan camera."""
        if self.cut and not self.raw:
            for obj in self.created[first:]:
                if obj.type in ('MESH','CURVE') and (not obj.animation_data or obj.name.startswith('挂钩')):
                    self.tour(obj,both=True)

    def done(self, obj, show=True):
        keys = [(1,not show)]
        if self.intro:
            keys += [(self.swap,show),(self.over,not show)]
        return self.show(obj, keys+[(self.finish, show)])

    def surface(self, me, mat, uv=None):
        me.materials.append(self.mat(mat))
        if uv:
            layer = me.uv_layers.new(name='UVMap', do_init=False)
            if len(uv) == len(me.vertices):
                uv = [uv[l.vertex_index] for l in me.loops]
            layer.data.foreach_set('uv', [t for pair in uv for t in pair])
        elif mat in materials.MAPS:
            uv_project(me, mat == 'wood')
        return me

    def mesh(self, name, verts, faces, mat, parent=None, xyz=(0,0,0), rot=(0,0,0),
             smooth=False, uv=None, solid=False):
        me = bpy.data.meshes.new(name)
        me.from_pydata(verts, [], faces)
        if solid:
            bm = bmesh.new()
            bm.from_mesh(me)
            bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
            bm.to_mesh(me)
            bm.free()
        if smooth:
            me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        me.update()
        self.surface(me, mat, uv)
        return self.obj(name, me, xyz, parent, rot)

    def box(self, name, p, d, mat, r=.002, parent=None, rot=(0,0,0)):
        if min(d) <= 0:
            raise ValueError(f"{name} 尺寸无效 {d}")
        r = min(r, min(d)*.488)
        key = ('box', tuple(d), mat, r)
        if key not in self.meshes:
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1.)
            bmesh.ops.scale(bm, vec=d, verts=list(bm.verts))
            bevel(bm, r, 6 if r > .022 else (4 if r > .004 else 3))
            me = bpy.data.meshes.new(name)
            bm.to_mesh(me)
            bm.free()
            self.meshes[key] = self.surface(me, mat)
        return self.obj(name, self.meshes[key], p, parent, rot)

    def slab(self, name, pts, z, depth, mat, parent=None):
        count = len(pts)
        faces = [list(range(count-1, -1, -1)), list(range(count, 2*count))]
        faces.extend((i, (i+1)%count, count+(i+1)%count, count+i) for i in range(count))
        return self.mesh(name, [(x,y,k) for k in (-depth,0) for x,y in pts],
                         faces, mat, parent, (0,0,z), solid=True)

    def ball(self, name, p, d, mat, parent=None, rot=(0,0,0)):
        key = ('ellipsoid', tuple(d), mat)
        if key not in self.meshes:
            bm = bmesh.new()
            bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=20, radius=.5)
            bmesh.ops.scale(bm, vec=d, verts=list(bm.verts))
            for f in bm.faces:
                f.smooth = True
            me = bpy.data.meshes.new(name)
            bm.to_mesh(me)
            bm.free()
            self.meshes[key] = self.surface(me, mat)
        return self.obj(name, self.meshes[key], p, parent, rot)

    def lathe(self, name, pos, profile, mat, parent=None, rot=(0,0,0), n=64, closed=False):
        """Revolve (radius, z) knots. Both the base and top accept an axis pole."""
        key = ("lathe", tuple(profile), mat, n, closed)
        if key not in self.meshes:
            verts, faces, rows = [], [], []
            for radius, z in profile:
                row = []
                for j in range(n if radius else 1):
                    t = j*2*pi/n
                    row.append(len(verts))
                    verts.append((radius*cos(t), radius*sin(t), z))
                rows.append(row if radius else row*n)
            if closed:
                rows.append(rows[0])
            for bot, top in zip(rows, rows[1:]):
                for j in range(n):
                    faces.append(tuple(dict.fromkeys([bot[j-1], bot[j], top[j], top[j-1]])))
            o = self.mesh(name, verts, faces, mat, parent, pos, rot, smooth=True)
            self.meshes[key] = o.data
            return o
        return self.obj(name, self.meshes[key], pos, parent, rot)

    def cyl(self, name, pos, radius, depth, mat, parent=None, rot=(0,0,0), r=.0008, n=40):
        z = depth*.5
        e = min(radius*.26, z*.66, max(r, .00001))
        path = [(0,-z), (radius-e,-z), (radius-e*.27,-z+e*.27), (radius,-z+e),
                (radius,z-e), (radius-e*.27,z-e*.27), (radius-e,z), (0,z)]
        return self.lathe(name, pos, path, mat, parent, rot, n)

    def rod(self, name, a, b, radius, mat, parent=None, top=None, n=24):
        v = Vector(b)-Vector(a)
        angle = v.to_track_quat('Z','Y').to_euler()
        end = radius if top is None else top
        d = v.length
        e = min(radius, end, d)*.16
        return self.lathe(name, a, [(0,0), (radius-e,0), (radius,e), (end,d-e), (end-e,d), (0,d)],
                          mat, parent, angle, n)

    def tube(self, name, pts, r, mat, parent=None, closed=False, curved=False, detail=3):
        curve = bpy.data.curves.new(name, 'CURVE')
        curve.dimensions = '3D'
        curve.resolution_u = 8
        curve.bevel_depth = r
        curve.bevel_resolution = detail
        curve.use_fill_caps = True
        s = curve.splines.new('BEZIER' if curved else 'POLY')
        points = s.bezier_points if curved else s.points
        points.add(len(pts)-1)
        for dst, p in zip(points, pts):
            if curved:
                dst.co = p
                dst.handle_left_type = dst.handle_right_type = 'AUTO'
            else:
                dst.co = (*p, 1.)
        s.use_cyclic_u = closed
        curve.materials.append(self.mat(mat))
        return self.obj(name, curve, (0,0,0), parent)

    def rounded(self, name, p, dims, radius, mat, parent=None, rot=(0,0,0), edge=.003):
        """Solid rectangular panel with an independent plan radius and small eased edge."""
        w,d,h = dims
        key = ('rounded', tuple(dims), radius, mat, edge)
        if key not in self.meshes:
            r = min(radius, w*.499, d*.499)
            edge = min(r*.8, edge, h*.46)
            verts, faces = [], []
            steps = 12
            for z, inset in [(-h/2,edge),(-h/2+edge*.29,edge*.29),(-h/2+edge,0),
                             (h/2-edge,0),(h/2-edge*.29,edge*.29),(h/2,edge)]:
                for j,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
                    for i in range(steps+1):
                        t = (j+i/steps)*pi*.5
                        verts.append(((w/2-r)*sx+(r-inset)*cos(t),(d/2-r)*sy+(r-inset)*sin(t),z))
            n = 4*(steps+1)
            for i in range(5):
                for j in range(n):
                    k,l = n*i+j,n*i+(j+1)%n
                    faces.append((k,l,l+n,k+n))
            faces += [tuple(reversed(range(n))), tuple(range(5*n,6*n))]
            obj = self.mesh(name, verts, faces, mat, parent, p, rot, smooth=True)
            obj.data.polygons[-1].use_smooth = obj.data.polygons[-2].use_smooth = False
            self.meshes[key] = obj.data
            return obj
        return self.obj(name, self.meshes[key], p, parent, rot)

    def prop(self, asset, name, pos, parent=None, scale=1., angle=0, part=None, mat=None, tilt=(0,0)):
        """Load inert polygon data only. Never append executable node groups or external libraries."""
        if asset not in self.assets:
            with gzip.open(materials.ASSETS / (asset+'.json.gz'), 'rt', encoding='utf8') as f:
                self.assets[asset] = json.load(f)
        root = self.group(name, pos, angle, parent=parent)
        root.rotation_euler.x, root.rotation_euler.y = tilt
        root.scale = (scale,)*3 if isinstance(scale, (float,int)) else scale
        for data in self.assets[asset]:
            if part and part not in data['name']:
                continue
            material = mat or 'asset/'+data['mat']
            k = ('asset', data['name'], material)
            if k not in self.meshes:
                o = self.mesh(name+' · '+data['name'], data['verts'], data['faces'], material,
                              root, smooth=True, uv=None if mat else data['uv'])
                self.meshes[k] = o.data
            else:
                self.obj(name+' · '+data['name'], self.meshes[k], (0,0,0), root)
        root['素材'] = 'https://polyhaven.com/a/'+asset
        return root
