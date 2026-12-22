"""用代码搭着色器节点的小工具。

把 Python 表达式（加减乘除、min/max、sqrt…）翻译成 Shader 节点树里的 Math 节点，
常量在 Python 里直接算掉，不生成节点。表情、贴纸的线条都用有向距离场（SDF）画：
距离 < 0 在形状里面，> 0 在外面，|d| 小于半个线宽就是描边。
"""

import math

import bpy

_PY_OPS = {
    'ADD': lambda a, b, c: a + b,
    'SUBTRACT': lambda a, b, c: a - b,
    'MULTIPLY': lambda a, b, c: a * b,
    'DIVIDE': lambda a, b, c: a / b if b != 0 else 0.0,
    'MULTIPLY_ADD': lambda a, b, c: a * b + c,
    'POWER': lambda a, b, c: math.pow(a, b) if a >= 0 else 0.0,
    'SQRT': lambda a, b, c: math.sqrt(a) if a > 0 else 0.0,
    'ABSOLUTE': lambda a, b, c: abs(a),
    'MINIMUM': lambda a, b, c: min(a, b),
    'MAXIMUM': lambda a, b, c: max(a, b),
    'LESS_THAN': lambda a, b, c: 1.0 if a < b else 0.0,
    'GREATER_THAN': lambda a, b, c: 1.0 if a > b else 0.0,
    'SIGN': lambda a, b, c: (a > 0) - (a < 0),
    'ROUND': lambda a, b, c: math.floor(a + 0.5),
    'FLOOR': lambda a, b, c: math.floor(a),
    'FRACT': lambda a, b, c: a - math.floor(a),
    'SINE': lambda a, b, c: math.sin(a),
    'COSINE': lambda a, b, c: math.cos(a),
    'ARCTAN2': lambda a, b, c: math.atan2(a, b),
}


class V:
    """一个标量：要么是节点输出口，要么是 Python 常量。"""

    __slots__ = ('g', 's', 'c', 'd')

    def __init__(self, g, s=None, c=None, d=0):
        self.g, self.s, self.c, self.d = g, s, c, d

    @property
    def is_const(self):
        return self.s is None

    def __add__(self, o): return self.g.op('ADD', self, o)
    def __radd__(self, o): return self.g.op('ADD', o, self)
    def __sub__(self, o): return self.g.op('SUBTRACT', self, o)
    def __rsub__(self, o): return self.g.op('SUBTRACT', o, self)
    def __mul__(self, o): return self.g.op('MULTIPLY', self, o)
    def __rmul__(self, o): return self.g.op('MULTIPLY', o, self)
    def __truediv__(self, o): return self.g.op('DIVIDE', self, o)
    def __rtruediv__(self, o): return self.g.op('DIVIDE', o, self)
    def __neg__(self): return self.g.op('MULTIPLY', self, -1.0)
    def __abs__(self): return self.g.op('ABSOLUTE', self)
    def __pow__(self, o): return self.g.op('POWER', self, o)


class Graph:
    """在一棵节点树里生成数学节点，按依赖深度排成列，方便在节点编辑器里看。"""

    ROW = 34
    COL = 190

    def __init__(self, tree, x0=0, y0=0):
        self.t = tree
        self.x0, self.y0 = x0, y0
        self.rows = {}
        self.attrs = {}
        self.coord = None

    # ---- 基础 ----
    def wrap(self, x):
        if isinstance(x, V):
            return x
        return V(self, c=float(x))

    def const(self, x):
        return V(self, c=float(x))

    def place(self, node, depth, hide=True):
        r = self.rows.get(depth, 0)
        self.rows[depth] = r + 1
        node.location = (self.x0 + depth * self.COL, self.y0 - r * self.ROW)
        node.hide = hide
        return node

    def link(self, out, inp):
        self.t.links.new(out, inp)

    def op(self, name, a, b=0.0, c=0.0, clamp=False):
        a, b, c = self.wrap(a), self.wrap(b), self.wrap(c)
        if a.is_const and b.is_const and c.is_const:
            v = _PY_OPS[name](a.c, b.c, c.c)
            if clamp:
                v = min(max(v, 0.0), 1.0)
            return self.const(v)
        if not clamp:
            if name == 'ADD':
                if a.is_const and a.c == 0: return b
                if b.is_const and b.c == 0: return a
            elif name == 'SUBTRACT':
                if b.is_const and b.c == 0: return a
            elif name == 'MULTIPLY':
                if (a.is_const and a.c == 0) or (b.is_const and b.c == 0): return self.const(0)
                if a.is_const and a.c == 1: return b
                if b.is_const and b.c == 1: return a
            elif name == 'DIVIDE':
                if b.is_const and b.c == 1: return a
        n = self.t.nodes.new('ShaderNodeMath')
        n.operation = name
        n.use_clamp = clamp
        depth = 0
        for i, v in enumerate((a, b, c)):
            if v.is_const:
                n.inputs[i].default_value = v.c
            else:
                self.link(v.s, n.inputs[i])
                depth = max(depth, v.d)
        self.place(n, depth + 1)
        return V(self, n.outputs[0], d=depth + 1)

    # ---- 常用函数 ----
    def min(self, a, b): return self.op('MINIMUM', a, b)
    def max(self, a, b): return self.op('MAXIMUM', a, b)
    def sqrt(self, a): return self.op('SQRT', a)
    def abs(self, a): return self.op('ABSOLUTE', a)
    def atan2(self, a, b): return self.op('ARCTAN2', a, b)
    def sin(self, a): return self.op('SINE', a)
    def cos(self, a): return self.op('COSINE', a)
    def round(self, a): return self.op('ROUND', a)
    def floor(self, a): return self.op('FLOOR', a)
    def fract(self, a): return self.op('FRACT', a)
    def lt(self, a, b): return self.op('LESS_THAN', a, b)
    def gt(self, a, b): return self.op('GREATER_THAN', a, b)
    def madd(self, a, b, c): return self.op('MULTIPLY_ADD', a, b, c)

    def clamp01(self, a):
        return self.op('ADD', a, 0.0, clamp=True)

    def clamp(self, a, lo, hi):
        return self.min(self.max(a, lo), hi)

    def mix(self, a, b, t):
        a, b, t = self.wrap(a), self.wrap(b), self.wrap(t)
        if t.is_const:
            if t.c == 0: return a
            if t.c == 1: return b
        return a + (b - a) * t

    def length(self, x, y):
        return self.sqrt(x * x + y * y)

    def rmax(self, a, b):
        """带圆角的求交：两个 SDF 相交，外角是圆的。"""
        pa, pb = self.max(a, 0.0), self.max(b, 0.0)
        return self.sqrt(pa * pa + pb * pb) + self.min(self.max(a, b), 0.0)

    def fill(self, d, aa):
        """SDF -> 覆盖率（0..1），aa 是抗锯齿过渡宽度。"""
        return self.op('MULTIPLY_ADD', d, -1.0 / aa, 0.5, clamp=True)

    def stroke(self, d, half, aa):
        return self.fill(self.abs(d) - half, aa)

    def smooth01(self, x):
        x = self.clamp01(x)
        return x * x * (3.0 - 2.0 * x)

    def capsule(self, px, py, ax, ay, bx, by, r):
        """线段 (ax,ay)-(bx,by) 加半径 r 的胶囊。端点可以是常量或节点。"""
        bax, bay = self.wrap(bx) - ax, self.wrap(by) - ay
        pax, pay = px - ax, py - ay
        if bax.is_const and bay.is_const:
            inv = 1.0 / max(bax.c * bax.c + bay.c * bay.c, 1e-9)
            h = self.clamp01((pax * bax.c + pay * bay.c) * inv)
        else:
            h = self.clamp01((pax * bax + pay * bay) / self.max(bax * bax + bay * bay, 1e-9))
        return self.length(pax - bax * h, pay - bay * h) - r

    def rbox(self, px, py, bx, by, r):
        """圆角矩形，(px,py) 已经以中心为原点，bx/by 是半宽半高。"""
        qx = self.abs(px) - bx + r
        qy = self.abs(py) - by + r
        return self.length(self.max(qx, 0.0), self.max(qy, 0.0)) + self.min(self.max(qx, qy), 0.0) - r

    def smin(self, a, b, k):
        return self.op('SMOOTH_MIN', a, b, k)

    # ---- 输入 ----
    def prop(self, name, depth=0):
        """读取物体上的自定义属性（Attribute 节点 · 物体），返回标量。"""
        key = ('f', name)
        if key not in self.attrs:
            n = self.t.nodes.new('ShaderNodeAttribute')
            n.attribute_type = 'OBJECT'
            n.attribute_name = name
            n.label = name
            self.place(n, -2, hide=True)
            self.attrs[key] = n
        return V(self, self.attrs[key].outputs['Fac'], d=0)

    def prop_color(self, name):
        key = ('c', name)
        if key not in self.attrs:
            n = self.t.nodes.new('ShaderNodeAttribute')
            n.attribute_type = 'OBJECT'
            n.attribute_name = name
            n.label = name
            self.place(n, -2, hide=True)
            self.attrs[key] = n
        return self.attrs[key].outputs['Color']

    def object_xyz(self):
        if self.coord is None:
            tc = self.t.nodes.new('ShaderNodeTexCoord')
            self.place(tc, -3, hide=False)
            sep = self.t.nodes.new('ShaderNodeSeparateXYZ')
            self.link(tc.outputs['Object'], sep.inputs[0])
            self.place(sep, -2, hide=False)
            self.coord = (tc, sep)
        sep = self.coord[1]
        return tuple(V(self, sep.outputs[i], d=0) for i in range(3))

    # ---- 颜色 ----
    def mix_color(self, fac, a, b):
        """按覆盖率 fac 把颜色 b 叠到 a 上。a/b 可以是颜色口或 (r,g,b) 元组。"""
        fac = self.wrap(fac)
        if fac.is_const and fac.c <= 0:
            return a
        n = self.t.nodes.new('ShaderNodeMix')
        n.data_type = 'RGBA'
        n.blend_type = 'MIX'
        n.clamp_factor = True
        ins = {s.identifier: s for s in n.inputs}
        if fac.is_const:
            ins['Factor_Float'].default_value = fac.c
        else:
            self.link(fac.s, ins['Factor_Float'])
        for key, val in (('A_Color', a), ('B_Color', b)):
            if isinstance(val, bpy.types.NodeSocket):
                self.link(val, ins[key])
            else:
                v = tuple(val) + (1.0,) * (4 - len(val))
                ins[key].default_value = v[:4]
        depth = (fac.d if not fac.is_const else 0) + 1
        self.place(n, max(depth, self.max_depth()) + 1, hide=False)
        outs = {s.identifier: s for s in n.outputs}
        return outs['Result_Color']

    def max_depth(self):
        return max(self.rows.keys()) if self.rows else 0


def srgb_to_linear(c):
    c = float(c)
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear(h):
    h = h.lstrip('#')
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4))
