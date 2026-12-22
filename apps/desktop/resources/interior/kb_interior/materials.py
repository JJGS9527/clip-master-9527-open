"""Metric finishes for the apartment. Map coordinates are authored in metres by model.py."""
from pathlib import Path
import math
import re
import bpy

ASSETS = Path(__file__).resolve().parent / "assets"

# sRGB reference chips (also used by Workbench), roughness, metalness.
FINISHES = {
    "wall": ("EDEAE4", .78), "ceiling": ("F2F1EC", .84), "cream": ("EBE8DE", .37),
    "ivory": ("E7DED1", .47), "plinth": ("D2C9BB", .49), "oak": ("B6916B", .36),
    "wood": ("A98969", .37), "walnut": ("68452F", .36), "smoke": ("674733", .44),
    "brown": ("432D24", .4), "cut": ("545450", .58), "full": ("242322", .53),
    "trim": ("544638", .5), "rust": ("974E35", .65), "sage": ("747E71", .59),
    "clay": ("A05942", .6), "herb": ("546236", .56), "leaf": ("37462F", .48),
    "ink": ("26282A", .34), "graphite": ("383633", .32, .42), "gold": ("D6B786", .28, .94),
    "bronze": ("93795D", .34, .90), "silver": ("CBCDCE", .24, .99), "metal": ("9DA1A2", .32, .86),
    "coffee": ("301709", .12), "chrome": ("E1E5E9", .135, 1), "mirror": ("F7F9FA", .035, 1),
    "black": ("141517", .26, .4), "enamel": ("181818", .105, .22), "glass": ("D7E7EF", .07),
    "crystal": ("F8F8F5", .035), "frost": ("EFF2ED", .38), "darkglass": ("3D3B36", .085, .26),
    "cement": ("8F8D87", .85), "platform": ("B7B4AE", .76), "paper": ("E4DED1", .72),
    "white": ("FBF9F1", .47), "honey": ("B98651", .32), "paperBlack": ("222327", .71),
    "limestone": ("CBC1AC", .32), "porcelain": ("EEEAE4", .19), "cup": ("8E978E", .28),
    "counter": ("E1D7C6", .22), "stone": ("B6AA99", .44), "grout": ("76726B", .67),
    "leather": ("573623",.41), "towel": ("D4D2C8", .81), "velvet": ("625C4F", .55), "linen": ("D5CEBD", .78), "wool": ("CDC5B5", .77),
    "rug": ("B0A998", .88), "throws": ("948979", .78), "moss": ("626C52", .73),
    "linenGrey": ("858481", .76), "upholstery": ("A47B57", .44), "whiteCotton": ("EAE7DF", .78),
    "gauze": ("F2EDE3", .81), "blackout": ("BDB4A5", .74), "flax": ("C0A684", .72),
    "light": ("FFE6BD", .27), "bulb": ("FFE2AD", .28), "led": ("FFF1DA", .24),
    "task": ("FFE7BD", .28), "filament": ("FFF1DC", .33), "display": ("BCDAD7", .3),
    "sky": ("8DAFB7", .45), "cloud": ("FFD49A", .65), "sunset": ("FFDC75", .43),
    "haze": ("ECA575", .48), "hill": ("987480", .56), "far": ("C18E83", .56),
    "city": ("776A76", .5), "forest": ("464F53", .53)
}

# Texture set, horizontal and vertical repeat in metres, reference sRGB, colour contrast, normal scale.
MAPS = {
    "wood": ("laminate_floor_02", 1.61, 1.61, "AD9279", .94, .49),
    "oak": ("oak_veneer_01", 1.60, 1.85, "AE8662", .92, .42),
    "walnut": ("oak_veneer_01", 1.18, 1.68, "AE8662", 1.14, .49),
    "smoke": ("oak_veneer_01", 1.74, 2.09, "AE8662", .88, .42),
    "brown": ("dark_wood", 1.45, 1.45, "723920", .84, .18),
    "cement": ("concrete_layers_02", 3.33, 3.33, "888984", 1.0, .34),
    "stone": ("plastered_wall_03", 1.70, 1.70, "9C8F83", .36, .16),
    "limestone": ("plastered_wall_03", 1.90, 1.90, "9C8F83", .27, .10),
    "counter": ("white_marble", 2.2, 2.2, "D6CEC9", 1.2, .09),
    "leather": ("leather_white", .34, .34, "969380", 1., 1.14),
    "wool": ("rough_linen", .376, .377, "91ABCD", .72, 1.12),
    "rug": ("wool_boucle", .313, .389, "756C60", .157, .74),
    "upholstery": ("leather_white", .29, .29, "969380", .73, .84),
    "towel": ("terry_cloth", .36, .36, "084896", .24, .9),
    "throws": ("poly_wool_herringbone", .48, .49, "797571", .78, .8),
}
MAPS['whiteCotton'] = ('cotton_jersey', .264,.264,'C2AB9D',.64,.78)
for _k in ("linen", "moss", "linenGrey", "flax", "blackout", "rust", "velvet"):
    MAPS[_k] = ("poly_wool_herringbone", .252, .257, "797571", .58, .6)

def rgb(value):
    def chan(s):
        k = int(s, 16) / 255.
        return k / 12.92 if k <= .04045 else ((k + .055) / 1.055)**2.4
    return [chan(value[i:i+2]) for i in (0, 2, 4)] + [1.0]

FINISHES.update(coveLed=FINISHES['led'],ventLed=FINISHES['led'])
CIRCUITS = {'light':'accentPower','task':'accentPower','led':'accentPower','filament':'fixturePower',
            'bulb':'pendantPower','coveLed':'covePower','ventLed':'fixturePower'}
def options(plan):
    chips = {k: v[0] for k, v in FINISHES.items()}
    for k, v in plan.get("colors", {}).items():
        if k not in chips or not isinstance(v, str) or not re.fullmatch(r"#?[0-9a-fA-F]{6}", v):
            raise ValueError("未知材质或颜色值 " + str(k))
        chips[k] = v.lstrip("#")
    return chips

def image(g, name, data=False):
    if name not in g.images:
        im = bpy.data.images.load(str(ASSETS / name), check_existing=False)
        if data:
            im.colorspace_settings.name = 'Non-Color'
        im.pack()
        # Every file is embedded. Relocating the .blend never requires the source machine.
        im.filepath_raw = "//assets/" + name
        for pf in im.packed_files:
            if not pf.is_property_readonly('filepath'):
                pf.filepath = im.filepath_raw
        g.images[name] = im
    return g.images[name]

def make(g, key):
    prop = key.startswith("asset/")
    swatch = key.lstrip("#") if key.startswith("#") else g.color.get(key, "888880")
    if key not in FINISHES and not prop and not key.startswith("#") and not key.startswith("print/"):
        raise ValueError("材质不存在 " + key)
    color = rgb(swatch)
    _, rough, *metal = FINISHES.get(key, ("888880", .56))
    m = bpy.data.materials.new("栖居 · " + key)
    m.use_nodes = True
    m.diffuse_color = color
    nt = m.node_tree
    link = nt.links.new
    bs = nt.nodes.get("Principled BSDF")
    out = nt.nodes.get("Material Output")
    bs.location = (430, 210)
    out.location = (760, 210)
    def new(kind, pos):
        node = nt.nodes.new('ShaderNode' + kind)
        node.location = pos
        return node
    def texture(file, y, vec=None, data=False):
        node = new('TexImage', (-800, y))
        node.label = file
        node.image = image(g, file, data)
        if vec is not None:
            link(vec, node.inputs[0])
        return node.outputs[0]
    def bump(h, strength, dist):
        n = new('Bump', (140, -445))
        n.inputs['Strength'].default_value = strength
        n.inputs['Distance'].default_value = dist
        link(h, n.inputs['Height'])
        link(n.outputs[0], bs.inputs['Normal'])
    def scale(src, factor, pos):
        vec = new('VectorMath', pos)
        vec.operation = 'MULTIPLY'
        vec.inputs[1].default_value = factor
        link(src, vec.inputs[0])
        return vec.outputs[0]
    def normal(tex, amount):
        node = new('NormalMap', (-86, -490))
        node.inputs['Strength'].default_value = amount
        link(tex, node.inputs['Color'])
        link(node.outputs[0], bs.inputs['Normal'])

    bs.inputs['Base Color'].default_value = color
    bs.inputs['Roughness'].default_value = rough
    if metal:
        bs.inputs['Metallic'].default_value = metal[0]
    if key in ("silver", "metal", "bronze", "gold"):
        for label in ("Anisotropic", "Anisotropic IOR Level"):
            if label in bs.inputs:
                bs.inputs[label].default_value = .31
                break
    if key in ('porcelain', 'enamel', 'cup', 'counter', 'cream', 'graphite'):
        bs.inputs['Coat Weight'].default_value = .15
        bs.inputs['Coat Roughness'].default_value = .17
    if key in ('wool', 'velvet', 'moss', 'linen', 'linenGrey', 'rug', 'blackout', 'upholstery', 'flax', 'throws', 'rust', 'whiteCotton'):
        bs.inputs['Sheen Weight'].default_value = .24 if key != 'velvet' else .47
        bs.inputs['Sheen Roughness'].default_value = .57
    if key in MAPS:
        name, u, v, ref, strength, power = MAPS[key]
        uv = new('TexCoord', (-1650, 335)).outputs['UV']
        vec = scale(uv, (1. / u, 1. / v, 1.), (-1440, 360))
        # Different boards share the finish but not the exact same knots.
        if key not in ("wood", "cement"):
            add = new('VectorMath', (-1080, 211))
            add.operation = 'ADD'
            info = new('ObjectInfo', (-1420, 3))
            link(vec, add.inputs[0])
            link(info.outputs['Random'], add.inputs[1])
            vec = add.outputs[0]
        tex = texture(name + "_diff.jpg", 466, vec)
        base = scale(tex, tuple(c / v for c, v in zip(color[:3], rgb(ref)[:3])), (-430, 425))
        mix = new('MixRGB', (-149, 444))
        mix.inputs[1].default_value = color
        mix.inputs[0].default_value = min(1., strength)
        link(base, mix.inputs[2])
        link(mix.outputs[0], bs.inputs['Base Color'])
        if (ASSETS / (name + '_nor_gl.jpg')).is_file():
            normal(texture(name + '_nor_gl.jpg', -232, vec, True), power)
        else:
            bump(tex, power, .0015 if key == 'cement' else .00055)
        if (ASSETS / (name + '_rough.jpg')).is_file():
            mix = new('MixRGB', (29, 225))
            mix.inputs[0].default_value = .46
            mix.inputs[1].default_value = (rough, rough, rough, 1)
            link(texture(name + '_rough.jpg', 120, vec, True), mix.inputs[2])
            link(mix.outputs[0], bs.inputs['Roughness'])
    elif prop:
        stem = key.split('/')[1]
        link(texture(stem + '_diff.jpg', 400), bs.inputs['Base Color'])
        if (ASSETS / (stem + '_alpha.png')).is_file():
            link(texture(stem + '_alpha.png', 16, data=True), bs.inputs['Alpha'])
            bs.inputs['Roughness'].default_value = .39
            bs.inputs['Subsurface Weight'].default_value = 0.
            translucency = new('BsdfTranslucent', (410, -670))
            leaf = new('MixShader', (735, 112))
            leaf.inputs[0].default_value = .20
            link(bs.inputs['Base Color'].links[0].from_socket, translucency.inputs[0])
            # Keep the alpha cutout identical on both sides of a leaf.
            mask = new('Math', (118, -212))
            mask.operation = 'MULTIPLY'
            mask.inputs[1].default_value = .21
            link(bs.inputs['Alpha'].links[0].from_socket, mask.inputs[0])
            link(mask.outputs[0], leaf.inputs[0])
            link(bs.outputs[0], leaf.inputs[1])
            link(translucency.outputs[0], leaf.inputs[2])
            link(leaf.outputs[0], out.inputs[0])
        if (ASSETS / (stem + '_nor_gl.jpg')).is_file():
            normal(texture(stem + '_nor_gl.jpg', -355, data=True), .46)
    elif key.startswith('print/'):
        pic = texture(key.split('/')[1] + '.jpg', 440)
        link(pic, bs.inputs['Base Color'])
        if key == 'print/screen':
            link(pic, bs.inputs['Emission Color'])
            bs.inputs['Emission Strength'].default_value = 1.32
            bs.inputs['Roughness'].default_value = .2
    elif key in ("wall", "ceiling", "cup", "ivory", "plinth", "paper", "gauze"):
        noise = new('TexNoise', (-640, 100))
        noise.inputs['Scale'].default_value = 440 if key in ('gauze', 'paper') else 175
        noise.inputs['Detail'].default_value = 2.
        link(new('TexCoord', (-920, 30)).outputs['Object'], noise.inputs['Vector'])
        bump(noise.outputs['Fac'], .34, .00033)
    if key == 'glass':
        # Architectural thin pane, no refraction offset, Fresnel highlights at grazing incidence.
        glass = new('BsdfTransparent', (-50, -50))
        glass.inputs['Color'].default_value = (.971, .987, .98, 1.)
        spec = new('BsdfAnisotropic', (40, -180))
        spec.inputs['Roughness'].default_value = .032
        # A transparent ray does not refract. Evaluating Fresnel on the back face of
        # an unrefracted box would otherwise turn a thin partition into a black mirror.
        geom = new('NewGeometry', (-1160, 400))
        dot = new('VectorMath', (-915,400))
        dot.operation = 'DOT_PRODUCT'
        link(geom.outputs['Normal'], dot.inputs[0])
        link(geom.outputs['Incoming'], dot.inputs[1])
        prev = dot.outputs['Value']
        for index,(op,value) in enumerate([('ABSOLUTE',0.),('SUBTRACT',1.),('POWER',5.),
                                           ('MULTIPLY',.928),('ADD',.032)]):
            f = new('Math',(-720+index*184,400))
            f.operation = op
            f.inputs[0 if op=='SUBTRACT' else 1].default_value = value
            link(prev, f.inputs[1 if op=='SUBTRACT' else 0])
            prev=f.outputs[0]
        fresnel=f
        mix = new('MixShader', (406, 233))
        link(fresnel.outputs[0], mix.inputs[0])
        link(glass.outputs[0], mix.inputs[1])
        link(spec.outputs[0], mix.inputs[2])
        link(mix.outputs[0], out.inputs[0])
        nt.nodes.remove(bs)
    if key == 'frost':
        mix = new('MixShader',(682,10))
        milk = new('BsdfTranslucent',(386,-260))
        milk.inputs[0].default_value=(.85,.90,.94,1.)
        mix.inputs[0].default_value=.78
        link(bs.outputs[0],mix.inputs[1])
        link(milk.outputs[0],mix.inputs[2])
        link(mix.outputs[0],out.inputs[0])
    if key == 'crystal':
        bs.inputs['Transmission Weight'].default_value = .98
        bs.inputs['IOR'].default_value = 1.49
    if key == 'gauze':
        scatter = new('BsdfTranslucent', (233, -775))
        scatter.inputs[0].default_value = color
        fabric = new('MixShader', (733, -311))
        fabric.inputs[0].default_value = .49
        link(bs.outputs[0], fabric.inputs[1])
        link(scatter.outputs[0], fabric.inputs[2])
        clear = new('BsdfTransparent', (626, 413))
        final = new('MixShader', (983, 54))
        final.inputs[0].default_value = g.settings['sheer']
        link(clear.outputs[0], final.inputs[1])
        link(fabric.outputs[0], final.inputs[2])
        out.location = (1210, 113)
        link(final.outputs[0], out.inputs[0])
    if key in CIRCUITS or key=='display':
        bs.inputs['Emission Color'].default_value = color
        levels = {'light': 8., 'bulb': 2.65, 'led': 7., 'task': 5., 'filament': 23., 'display': .6}
        power = levels.get(key,7.)
        m['初始亮度']=power
        m['回路']=CIRCUITS.get(key,'')
        bs.inputs['Emission Strength'].default_value = power * g.settings['lamps'] * g.settings.get(m['回路'],1.)
        # Physical light proxies at the diffusers handle importance sampling.
        if hasattr(m.cycles, 'emission_sampling'):
            m.cycles.emission_sampling = 'NONE'
    return m


# Only finishes with a plain base or our own calibrated albedo graph are editable.
# Shared keys intentionally repaint all surfaces cut from the same board or cloth.
EDITABLE = {
    'wall': '墙漆', 'ceiling': '顶面', 'wood': '地板', 'cream': '浅色柜板',
    'oak': '浅木饰面', 'walnut': '深木饰面', 'counter': '台面石材', 'stone': '卫浴砖',
    'wool': '沙发布', 'moss': '抱枕与座垫', 'rug': '地毯', 'throws': '人字纹毯',
}


def hex_color(linear):
    def byte(x):
        x = min(max(x, 0.), 1.)
        return round(255 * (12.92*x if x <= .0031308 else 1.055*x**(1/2.4)-.055))
    return ''.join(f'{byte(x):02X}' for x in linear[:3])


def _surface_materials(scene):
    return {m for ob in scene.objects if ob.type in ('MESH', 'CURVE')
            for m in ob.data.materials if m is not None}


def _sockets(mat, key, color):
    """Recognize both the original packed scene and newly generated finishes.
    Validate every changed graph before writing to any of them.
    """
    error = f'{mat.name} 的材质节点已手改，请先核对'
    if mat.library or not mat.node_tree:
        raise ValueError(error)
    bs = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bs:
        raise ValueError(error)
    base = bs.inputs['Base Color']
    values = [(base, color)]
    if key in MAPS:
        if not base.is_linked or base.links[0].from_node.type != 'MIX_RGB':
            raise ValueError(error)
        mix = base.links[0].from_node
        if mix.inputs[1].is_linked or not mix.inputs[2].is_linked:
            raise ValueError(error)
        scale = mix.inputs[2].links[0].from_node
        if scale.type != 'VECT_MATH' or scale.operation != 'MULTIPLY' or scale.inputs[1].is_linked:
            raise ValueError(error)
        ref = rgb(MAPS[key][3])
        values.extend([(mix.inputs[1], color), (scale.inputs[1], tuple(color[i]/ref[i] for i in range(3)))])
    elif base.is_linked:
        raise ValueError(error)
    return values


def protected_part(name, key):
    """Shared stock colours used on fixed equipment do not belong to finish orders."""
    if key=='cream':return not name.startswith(('鞋柜 · ', '玄关 · ', '厨房 · ', '冰箱 · '))
    if key=='oak':return name.startswith('软木塞')
    if key=='walnut':return name.startswith('砧板')
    if key=='throws':return name.startswith(('地毯 · ', '百叶 · '))
    return False


def separate_parts(scene, changed=None, building=False):
    """Split legacy shared materials before tinting, without changing links on the design finish."""
    protected,eligible={},set()
    for obj in scene.objects:
        if obj.type not in ('MESH','CURVE'):continue
        for i,mat in enumerate(obj.data.materials):
            if mat is None or (changed is not None and mat not in changed):continue
            m=re.fullmatch(r'栖居 · (cream|oak|walnut|throws)(?:\.\d+)?',mat.name)
            if not m:continue
            addr=(obj.data,i)
            if protected_part(obj.name,m[1]):
                if obj.data.library or not obj.data.is_editable or obj.material_slots[i].link!='DATA':
                    raise ValueError('请先恢复设备或辅件的物件材质　'+obj.name)
                protected[addr]=(mat,m[1])
            else:eligible.add(addr)
    if set(protected)&eligible:
        raise ValueError('设备与饰面共用同一网格，请先将网格转为单用户')
    copies={}
    undo=[]
    try:
        for (data,index),(mat,key) in protected.items():
            if mat not in copies:
                clone=mat.copy()
                copies[mat]=clone
                clone.name='固定件 · '+key
                if building:
                    color=rgb(FINISHES[key][0])
                    for socket,value in _sockets(clone,key,color):socket.default_value=value
                    clone.diffuse_color=color
            undo.append((data,index,mat))
            data.materials[index]=copies[mat]
    except Exception:
        for data,index,previous in undo:data.materials[index]=previous
        for clone in copies.values():
            if clone.users==0:bpy.data.materials.remove(clone)
        raise
    return len(copies)


def recolor(scene, swatches):
    """Change tints in place while preserving UVs, albedo variation, normals and roughness."""
    import json
    if '重建参数' not in scene:
        raise ValueError('请先生成设计场景')
    if not swatches or not set(swatches) <= EDITABLE.keys():
        raise ValueError('请选择可编辑的饰面')
    plan = json.loads(scene['重建参数'])
    old = options(plan)
    plan.setdefault('colors', {}).update(swatches)
    desired = options(plan)
    todo = []
    for mat in _surface_materials(scene):
        match = re.fullmatch(r'栖居 · (\w+)(?:\.\d+)?', mat.name)
        if not match or match[1] not in swatches:
            continue
        key = match[1]
        if desired[key].upper() == old[key].upper() and hex_color(mat.diffuse_color) == old[key].upper():
            continue
        color = rgb(desired[key])
        todo.append((mat, color, _sockets(mat, key, color)))
    changed = {m for m, _, _ in todo}
    if changed and any(changed.intersection(_surface_materials(other))
                       for other in bpy.data.scenes if other != scene):
        raise ValueError('有饰面与别的场景共用，请先把材质转为单用户')
    if changed:separate_parts(scene,changed)
    for mat, color, writes in todo:
        for socket, val in writes:
            socket.default_value = val
        mat.diffuse_color = color
    scene['重建参数'] = json.dumps(plan, ensure_ascii=False)
    return len(todo)


def write_swatches(folder, plan):
    import csv
    colors = options(plan)
    with (folder/'饰面色卡.csv').open('w', encoding='utf-8-sig', newline='') as dst:
        rows = csv.writer(dst)
        rows.writerow(['饰面', '参数名', 'sRGB 基准色', '纹理组', '横向重复 m', '纵向重复 m', '基础粗糙度'])
        for k, name in EDITABLE.items():
            texture, u, v = MAPS[k][:3] if k in MAPS else ('程序或纯色', '', '')
            rows.writerow([name, k, '#'+colors[k].upper(), texture, u, v, FINISHES[k][1]])

