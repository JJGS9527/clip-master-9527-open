"""Plan-based interiors for Blender. All operators create independent scenes or explicitly edit the active one."""
import json
from pathlib import Path

import bpy
from bpy.props import BoolProperty,EnumProperty,FloatProperty,FloatVectorProperty,IntProperty,StringProperty
from . import cad,layout,scene,lighting,inspection,drawings,motion,verification,materials

HERE=Path(__file__).resolve().parent
UNIT_ITEMS=[('auto','读取 DXF',''),('mm','毫米',''),('cm','厘米',''),('m','米',''),('in','英寸',''),('ft','英尺','')]
INPUTS=('unit','wallMode','height','thickness','brief')
CINEMA=('eye','lens','aperture','depthOfField','stride','walkBob','walkSway','walkShutter','sectionPlan')
QUALITY=('width','fps','samples','noiseThreshold','tileSize','gpuDenoise')
BUILDING=('ceilingStyle','ceilingDrop','spotReserve','pendantBottom','sheer','cabinetReserve','cabinetReveal')
DIALS=lighting.DIALS
SETTINGS=BUILDING+CINEMA+QUALITY+DIALS
PRESETS={
    'DAY':dict(daylight=.56,outdoorLight=.76,sun=6.35,sunAngle=24.,sunAzimuth=112.,sunSize=2.1,exposure=-.09,
               lamps=.885,warmth=3250,fixturePower=1.,pendantPower=1.,covePower=1.,accentPower=1.),
    'CLOUD':dict(daylight=.74,outdoorLight=.58,sun=.25,sunAngle=40.,sunAzimuth=122.,sunSize=16.,exposure=.02,
                 lamps=.64,warmth=3700,fixturePower=.95,pendantPower=.76,covePower=.62,accentPower=1.),
    'DUSK':dict(daylight=.12,outdoorLight=.09,sun=.65,sunAngle=10.,sunAzimuth=105.,sunSize=5.,exposure=.65,
                lamps=1.1,warmth=2900,fixturePower=.54,pendantPower=1.35,covePower=1.24,accentPower=1.23)
}

def file_changed(p,ctx):
    p.override=False
    p.useAuto=False
    p.continuous=False

class KBInteriorProps(bpy.types.PropertyGroup):
    drawing:StringProperty(name='平面图',subtype='FILE_PATH',description='分层 ASCII DXF，门窗线须覆盖连续墙线')
    layout_file:StringProperty(name='方案',subtype='FILE_PATH',update=file_changed,description='JSON 格式，留空按勾选的需求试排')
    unit:EnumProperty(name='图纸单位',items=UNIT_ITEMS)
    wallMode:EnumProperty(name='墙线模式',items=[('axis','轴线或矩形墙',''),('pairs','规则双线配对','平行成对的墙边线，接头必须齐整')])
    ceilingStyle:EnumProperty(name='天花形式',default='auto',items=[
        ('auto','按方案或自动平顶','从方案读取灯位，无方案时试排基础灯位'),
        ('flat','平顶嵌灯','按墙轴分区，重新安排下照筒灯'),
        ('cove','周边灯槽','尝试在非湿区安排灯槽和环形灯位'),
        ('surface','原顶明装','不下吊，在原板底布置明装筒灯')])
    wall:StringProperty(name='墙',description='多个图层用逗号分开，留空自动识别')
    door:StringProperty(name='门洞')
    window:StringProperty(name='窗洞')
    floor:StringProperty(name='楼板')
    brief:StringProperty(name='业主原话',description='记录在场景内。请勾选实际需求或在方案中指定布局')
    override:BoolProperty(name='使用面板中的图纸、天花、灯光与镜头参数',default=False)
    continuous:BoolProperty(name='一镜到底',default=False,description='只生成走动镜头。按整段时长重排巡视路线，使用连续方案时会带入门扇、焦点和调光关键帧')
    useAuto:BoolProperty(name='用勾选需求重新试排并规划巡视',default=False,description='保留功能分区和门窗，重新计算家具、动线和吊顶灯位')
    info:StringProperty(name='检查结果')
    height:FloatProperty(name='层高 / m',default=2.8,min=2.3,max=5.5)
    thickness:FloatProperty(name='墙厚 / m',min=.05,max=.6,default=.16)
    seconds:FloatProperty(name='总时长 / 秒',default=30,min=5,max=120,description='同比调整开场、落位、拉椅、合帘和巡视时间')
    width:IntProperty(name='横屏宽度 / px',default=1280,min=480,max=3840,step=2)
    fps:EnumProperty(name='帧率',items=[(str(n),str(n)+' fps','') for n in (12,15,20,24,25,30)],default='24')
    samples:IntProperty(name='最大采样',default=32,min=1,max=512)
    tileSize:IntProperty(name='分块边长 / px',default=1080,min=128,max=4096)
    gpuDenoise:BoolProperty(name='批量导出时使用 GPU 降噪',description='只在兼容的显卡上启用，显存紧张时请关闭')
    depthOfField:BoolProperty(name='镜头景深',default=True)
    sectionPlan:BoolProperty(name='俯视剖开上部墙体',default=True)
    showCad:BoolProperty(default=False)
    showBuild:BoolProperty(default=False)
    showLook:BoolProperty(default=True)
    showPalette:BoolProperty(default=False)
    showSamples:BoolProperty(default=False)
    sampleScope:EnumProperty(name='试样范围',items=[('PICK','所选网格','限同类饰面，曲线收边仍使用底色'),
        ('KEY','同类网格','给当前场景同类材质的网格试样')])
    sampleKey:EnumProperty(name='饰面',items=[(k,v,'') for k,v in materials.EDITABLE.items()],default='oak')
    sampleBase:StringProperty(name='底色 sRGB',subtype='FILE_PATH')
    sampleRough:StringProperty(name='粗糙或光泽',subtype='FILE_PATH')
    sampleNormal:StringProperty(name='切线法线',subtype='FILE_PATH')
    sampleGloss:BoolProperty(name='输入为光泽度图',description='用 1 减去灰度得到粗糙度',default=False)
    sampleConvention:EnumProperty(name='法线格式',items=[('GL','OpenGL  +Y',''),('DX','DirectX  −Y','翻转绿色通道')])
    sampleStrength:FloatProperty(name='法线强度',default=.6,min=0.,max=2.,precision=2)
    sampleRoughness:FloatProperty(name='粗糙度',default=.45,min=0.,max=1.,precision=3)
    sampleWidth:FloatProperty(name='整图宽度 m',default=1.,min=.005,max=40.,precision=3)
    sampleHeight:FloatProperty(name='整图高度 m',default=1.,min=.005,max=40.,precision=3)
    sampleQuarter:BoolProperty(name='纹理转向 90°',default=False)
    sampleVariation:BoolProperty(name='分件错开纹理',description='减少不同柜板上重复的木结，贴图实际重复尺寸保持不变',default=False)
    showCamera:BoolProperty(default=False)
    showRender:BoolProperty(default=False)
    showCuts:BoolProperty(default=True)
    showBeams:BoolProperty(default=False)
    beamMode:EnumProperty(name='光束',default='36',items=[
        ('24','模拟 24° 聚光',''),('36','模拟 36° 中光束',''),('60','模拟 60° 泛光',''),
        ('FILE','本地 IES 文件','Type C 下射型，TILT=NONE'),('CLEAR','恢复默认光束','')])
    beamScope:EnumProperty(name='灯具范围',items=[('SELECT','选中灯或透镜',''),('ALL','全部筒灯','')])
    beamFile:StringProperty(name='IES 文件',subtype='FILE_PATH')
    beamGain:FloatProperty(name='相对亮度',default=1.,min=.01,max=10,step=5,precision=2)

for key,title in materials.EDITABLE.items():
    KBInteriorProps.__annotations__['tint_'+key]=FloatVectorProperty(name=title,subtype='COLOR',size=3,
        min=0.,max=1.,default=materials.rgb(materials.FINISHES[key][0])[:3])

def sync_palette(p,plan):
    colors=materials.options(plan)
    for key in materials.EDITABLE:
        setattr(p,'tint_'+key,materials.rgb(colors[key])[:3])

def palette(p):
    return {k:materials.hex_color(getattr(p,'tint_'+k)) for k in materials.EDITABLE}

FLOATS=[
    ('daylight','天空漫射',1.,0.,8.),('lamps','室内灯总强度',1.,0.,5.),('sun','日照强度',2.6,0.,18.),
    ('sunAngle','太阳高度 / 度',27.,3.,88.),('sunAzimuth','太阳方位 / 度',121.,-360.,360.),
    ('outdoorRotation','窗景方向 / 度',-190.,-360.,360.),('outdoorLight','窗景亮度',1.,.05,9.),
    ('warmth','主要灯光色温 / K',3200.,2300.,6500.),('sheer','窗纱遮蔽',.48,0.,1.),
    ('spotReserve','筒灯孔边预留 / m',.0,0.,.15),
    ('cabinetReserve','柜身顶预留 / m',0.,0.,.10),('cabinetReveal','收口上缝 / m',.006,.002,.016),
    ('ceilingDrop','吊顶下吊 / m',.135,.055,.4),('exposure','曝光 / EV',0.,-4.,4.),
    ('stride','步长 / m',.58,.3,1.2),('walkBob','步行起伏 / m',.007,0.,.026),
    ('walkSway','左右摆幅 / m',.009,0.,.032),('walkShutter','快门 / 帧',.0,0.,.75),
    ('pendantBottom','餐灯下沿 / m',1.63,1.38,2.12),('sunSize','太阳直径 / 度',4.,.3,24.),
    ('fixturePower','筒灯与卫浴顶灯',1.,0.,3.),('pendantPower','餐桌吊灯',1.,0.,3.),
    ('accentPower','壁灯、柜灯和台灯',1.,0.,3.),('covePower','灯槽反光',1.,0.,3.),
    ('eye','视高 / m',1.565,1.2,1.95),('lens','巡视焦距 / mm',21.,14.,48.),
    ('aperture','光圈 / f',5.6,1.8,32.),('noiseThreshold','噪点阈值',.016,0.,.2)]
for key,title,default,low,high in FLOATS:
    KBInteriorProps.__annotations__[key]=FloatProperty(name=title,default=default,min=low,max=high,
        precision=3 if high<2 else 2,step=1 if high<2 else 10)
for key,title in layout.NEEDS.items():
    KBInteriorProps.__annotations__[key]=BoolProperty(name=title,default=key in ('entry','study','dining'))

def read_json(path):
    file=Path(bpy.path.abspath(path))
    if not file.is_file() or file.suffix.lower()!='.json' or file.stat().st_size>1024**2:
        raise ValueError('请选择小于 1 MB 的 JSON 方案')
    plan=json.loads(file.read_text('utf-8-sig'))
    if not isinstance(plan,dict):
        raise ValueError('方案需为 JSON 对象')
    return plan

def values(p,names):
    return {k:(int(p.fps) if k=='fps' else getattr(p,k)) for k in names}

def sync(p,plan,only_lights=False):
    names=DIALS if only_lights else INPUTS+SETTINGS+('seconds',)
    for k in names:
        if k in plan:
            setattr(p,k,str(plan[k]) if k=='fps' else plan[k])
        elif not only_lights:
            p.property_unset(k)
    if not only_lights:
        p.continuous=('continuous' in plan)
        sync_palette(p,plan)
        for k in cad.LABELS:
            setattr(p,k,str(plan.get('layers',{}).get(k,'')))
        for k in layout.NEEDS:
            setattr(p,k,k in plan.get('needs',['entry','study','dining']))
        p.override=True

def read_input(p):
    if not p.drawing:
        raise ValueError('请选择 DXF，或载入示例')
    plan=values(p,INPUTS+SETTINGS+('seconds',))
    plan['needs']=[k for k in layout.NEEDS if getattr(p,k)]
    plan['layers']={k:getattr(p,k) for k in cad.LABELS if getattr(p,k).strip()}
    if p.layout_file:
        file=read_json(p.layout_file)
        if p.override:
            file=motion.retime(file,p.seconds)
            file.update(values(p,INPUTS+SETTINGS))
            file['layers']=plan['layers']
        if p.useAuto:
            for k in ('furniture','route','pace','intro','pull','curtain','focusKeys','views','mounts','reveal','ceilings','continuous'):
                file.pop(k,None)
            file['needs']=plan['needs']
        plan.update(file)
    elif Path(bpy.path.abspath(p.drawing)).resolve()==(HERE/'example.dxf').resolve():
        plan['areas']=read_json(str(HERE/'example.json')).get('areas',{})
    if not p.layout_file or p.override:
        plan.setdefault('colors',{}).update(palette(p))
    if not p.layout_file or p.override or p.useAuto:
        if p.continuous:
            plan.setdefault('continuous',{})
        else:
            plan.pop('continuous',None)
    return cad.parse(bpy.path.abspath(p.drawing),plan),plan

class KBINTERIOR_OT_example(bpy.types.Operator):
    bl_idname='kb_interior.example'
    bl_label='载入原创一居室'
    bl_description='载入同图毛坯与写实方案，不删除已有场景'
    evening:BoolProperty(name='傍晚回家',default=False)
    def execute(self,ctx):
        p=ctx.window_manager.kb_interior
        p.drawing=str(HERE/'example.dxf')
        p.layout_file=str(HERE/('example_walk.json' if self.evening else 'example.json'))
        sync(p,read_json(p.layout_file))
        p.info='已读取连续回家方案。含门外取景平台' if self.evening else '已读取示例。清空方案可试自动布置'
        return {'FINISHED'}

class KBINTERIOR_OT_settings(bpy.types.Operator):
    bl_idname='kb_interior.settings'
    bl_label='室内设置'
    bl_options={'REGISTER','UNDO'}
    action:EnumProperty(items=[(n,t,'') for n,t in [
        ('READ','读取方案到面板'),('FROM','读取当前配光'),('APPLY','仅更新当前场景的灯光'),
        ('DAY','晴日'),('CLOUD','柔光'),('DUSK','傍晚')]])
    def execute(self,ctx):
        p=ctx.window_manager.kb_interior
        try:
            if self.action=='READ':
                sync(p,read_json(p.layout_file))
                p.info='方案参数已读入面板'
            elif self.action=='FROM':
                data=json.loads(ctx.scene['重建参数'])
                from .model import parameters
                sync(p,parameters(data,json.loads(ctx.scene['CAD核查'])['height']),True)
                p.override=True
                p.info='已读入当前场景的配光'
            elif self.action=='APPLY':
                n=lighting.retune(ctx.scene,values(p,DIALS))
                p.info=f'已更新日光与 {n} 个室内光源'
            else:
                sync(p,PRESETS[self.action],True)
                p.override=True
                p.info='已选择光线。点应用或重新生成场景'
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'},str(e)[:400])
            return {'CANCELLED'}

def view(ctx,sc):
    for area in ctx.screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.shading.color_type='MATERIAL'
            if sc.camera:
                space.camera=sc.camera
                space.region_3d.view_perspective='CAMERA'
                space.overlay.show_overlays=False
            else:
                w,h=json.loads(sc['CAD核查'])['size']
                space.region_3d.view_location=(w/2,h/2,0)
                space.region_3d.view_distance=max(w,h)*1.35
                space.region_3d.view_perspective='PERSP'

class KBINTERIOR_OT_build(bpy.types.Operator):
    bl_idname='kb_interior.build'
    bl_label='室内设计'
    bl_options={'REGISTER','UNDO'}
    stage:EnumProperty(items=[('CHECK','检查图纸',''),('REVIEW','方案核查',''),('RAW','毛坯房',''),('DESIGN','设计及巡视','')])
    def execute(self,ctx):
        p=ctx.window_manager.kb_interior
        original=ctx.window.scene
        before=set(bpy.data.scenes)
        try:
            c,plan=read_input(p)
            holes=[o['kind'] for w in c['walls'] for o in w['openings']]
            p.info=f"{len(c['walls'])} 段墙 · {holes.count('door')} 门 · {holes.count('window')} 窗 | 楼板轮廓 {c['area']} ㎡"
            for warning in c['warnings']:self.report({'WARNING'},warning)
            if self.stage=='CHECK':
                self.report({'INFO'},p.info+' 图层 '+', '.join(c['layers']))
                return {'FINISHED'}
            if self.stage=='RAW':
                sc=bpy.data.scenes.new('室内设计 · 原始毛坯')
                sc.unit_settings.system='METRIC'
                g=scene.Builder(sc,c,plan)
                scene.shell(g,c)
                sc.frame_end=1
                sc.frame_set(1)
                sc['CAD核查']=json.dumps(c,ensure_ascii=False)
            else:
                design=layout.design(c,plan)
                if self.stage=='REVIEW':
                    inspection.check(c,design,plan)
                else:
                    sc=scene.build(c,design,plan)
                z=design['ceiling']
                walk=design.get('continuous',design['motion'])
                desc='一镜到底' if 'continuous' in design else '行程'
                p.info+=f" | {desc} {walk['measuredMeters']:.2f} m · 最小间距 {walk['closest']:.2f} m"
                group='筒灯' if z['zones'] else '明装筒灯'
                count=z['counts'].get('surface',z['counts']['spots'])
                p.info+=f" | 顶面 {z['soffit']:.3f} m · {group} {count} 只"
                for note in design['usage']['notes']:
                    self.report({'WARNING'},note)
                if self.stage=='REVIEW':
                    self.report({'INFO'},p.info)
                    return {'FINISHED'}
            ctx.window.scene=sc
            # Complete the first evaluation after switching to the new scene. Background
            # operators may measure before the viewport has had a chance to refresh.
            ctx.view_layer.update()
            view(ctx,sc)
            self.report({'INFO'},p.info)
            return {'FINISHED'}
        except Exception as e:
            ctx.window.scene=original
            for sc in set(bpy.data.scenes)-before:
                bpy.data.scenes.remove(sc)
            p.info='请检查输入'
            self.report({'ERROR'},str(e)[:500])
            return {'CANCELLED'}

class KBINTERIOR_OT_palette(bpy.types.Operator):
    bl_idname='kb_interior.palette'
    bl_label='饰面配色'
    bl_options={'REGISTER','UNDO'}
    action:EnumProperty(items=[('FROM','读取当前场景的配色',''),('DEFAULT','恢复样板色',''),
                               ('APPLY','应用到当前场景','')])
    def execute(self,ctx):
        p=ctx.window_manager.kb_interior
        try:
            if self.action=='DEFAULT':
                sync_palette(p,{})
                p.info='已选样板色，点应用或重新生成场景'
            elif self.action=='FROM':
                sync_palette(p,json.loads(ctx.scene['重建参数']))
                p.info='已读入场景配色'
            else:
                n=materials.recolor(ctx.scene,palette(p))
                p.info=f'已调整 {n} 种饰面，保留原纹理与凹凸'
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'},str(e)[:300])
            return {'CANCELLED'}


class KBINTERIOR_OT_shading(bpy.types.Operator):
    bl_idname='kb_interior.shading'
    bl_label='切换室内视图'
    bl_description='切换当前视口，不改变出片采样、镜头或显卡设置'
    mode:EnumProperty(items=[('RENDERED','写实预览','按当前场景的灯光与环境预览'),
                             ('SOLID','快速布置','用饰面基色查看与移动物件')])
    def execute(self,ctx):
        sc=ctx.scene
        if '重建参数' not in sc:
            self.report({'WARNING'},'请切换至已生成的室内设计场景')
            return {'CANCELLED'}
        area=ctx.area if ctx.area and ctx.area.type=='VIEW_3D' else next(
            (a for a in ctx.screen.areas if a.type=='VIEW_3D'),None)
        if not area:
            self.report({'WARNING'},'请打开 3D 视图')
            return {'CANCELLED'}
        space=area.spaces.active
        if self.mode=='RENDERED' and sc.render.engine=='CYCLES':
            sc.cycles.preview_samples=24
            sc.cycles.use_preview_denoising=True
            sc.cycles.preview_denoising_start_sample=3
            space.shading.use_scene_lights_render=True
            space.shading.use_scene_world_render=True
        space.shading.type=self.mode
        if self.mode=='SOLID':
            space.shading.color_type='MATERIAL'
        area.tag_redraw()
        return {'FINISHED'}


class KBINTERIOR_OT_view(bpy.types.Operator):
    bl_idname='kb_interior.view'
    bl_label='跳至取景'
    which:StringProperty()
    def execute(self,ctx):
        sc=ctx.scene
        try:
            p=json.loads(sc['重建参数'])
            fps,start,end,_=motion.timing(p)
            if self.which.startswith('TAKE/'):
                shots=json.loads(sc['连续巡视'])
                index=int(self.which.split('/')[1])
                if index<0 or index>=len(shots):
                    raise ValueError("找不到连续巡视标记")
                sc.frame_set(shots[index]['start'])
                cam=next((m.camera for m in sc.timeline_markers if m.camera),None)
                if cam:sc.camera=cam
            elif self.which.startswith('EXTRA/'):
                shots=json.loads(sc['补拍路线'])
                index=int(self.which.split('/')[1])
                if index<0 or index>=len(shots):
                    raise ValueError("找不到补拍镜头")
                sc.frame_set(shots[index]['start'])
            elif self.which=='START':
                sc.frame_set(sc.frame_start)
            elif self.which=='WALK':
                sc.frame_set(start)
            elif self.which=='PLAN':
                sc.frame_set(start-1)
            else:
                cam=sc.objects.get(self.which)
                if not cam or cam.type!='CAMERA':
                    raise ValueError("找不到该取景机位")
                if '补拍路线' not in sc and '连续巡视' not in sc:
                    sc.frame_set(start+round(.36*(end-start-1)))
                sc.camera=cam
            view(ctx,sc)
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'},str(e)[:300])
            return {'CANCELLED'}

class KBINTERIOR_OT_panorama(bpy.types.Operator):
    bl_idname='kb_interior.panorama'
    bl_label='导出当前机位的全景'
    bl_description='由当前透视相机向四周渲染 2:1 等距柱状全景和独立的离线看房页，保持原镜头不变'
    directory:StringProperty(name='保存位置',subtype='DIR_PATH')
    width:EnumProperty(name='全景图宽度',default='4096',items=[(str(n),f'{n} × {n//2}','') for n in (1024,2048,4096,6144,8192)])
    samples:IntProperty(name='全景最大采样',default=64,min=1,max=512)
    def invoke(self,ctx,event):
        try:
            from . import panorama
            panorama.current(ctx.scene)
        except Exception as e:
            self.report({'WARNING'},str(e)[:300])
            return {'CANCELLED'}
        ctx.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}
    def draw(self,ctx):
        self.layout.prop(self,'width')
        self.layout.prop(self,'samples')
        self.layout.label(text='将渲染图片和离线看房页')
    def execute(self,ctx):
        try:
            from . import panorama
            if not self.directory:
                raise ValueError('请选择保存位置')
            sc=ctx.scene
            origin,yaw=panorama.current(sc)
            folder=Path(bpy.path.abspath(self.directory))
            dest=folder/'室内全景'
            n=1
            while dest.exists():
                n+=1
                dest=folder/f'室内全景-{n}'
            jpg=dest/'全景图.jpg'
            info=panorama.render(sc,jpg,origin,yaw,width=int(self.width),samples=self.samples)
            (dest/'全景取景.json').write_text(json.dumps(info,ensure_ascii=False,indent=2),'utf8')
            html=panorama.viewer(dest/'全景看房.html',[dict(name=sc.camera.name.split(' · ')[-1],height=origin[2],
                           path=jpg,pitch=-5,note=f'第 {sc.frame_current} 帧　·　拖动环顾，点看天花抬头，双击复位')])
            self.report({'INFO'},'已导出 '+str(html))
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'},str(e)[:400])
            return {'CANCELLED'}


class KBINTERIOR_OT_lightboard(bpy.types.Operator):
    bl_idname='kb_interior.lightboard'
    bl_label='渲染同机位配光对照'
    bl_description='以当前已开启的室内灯组逐个组合渲染，最多 16 张。输出可切灯和分屏对照的本地网页'
    directory:StringProperty(name='保存位置',subtype='DIR_PATH')
    width:EnumProperty(name='画面宽度',default='1280',items=[(str(n),f'{n} × {round(n*9/16)}','') for n in (320,640,960,1280,1920,2560,3840)])
    samples:IntProperty(name='最大采样',default=48,min=1,max=512)
    quantity:IntProperty(name='图像数',default=0)
    def invoke(self,ctx,event):
        try:
            from . import lightboard
            self.quantity=1<<len(lightboard.groups(ctx.scene))
        except Exception as e:
            self.report({'WARNING'},str(e)[:300])
            return {'CANCELLED'}
        ctx.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}
    def draw(self,ctx):
        self.layout.prop(self,'width')
        self.layout.prop(self,'samples')
        self.layout.label(text=f'需渲染 {self.quantity} 张，保持当前窗光和曝光')
        self.layout.label(text='建议先低分辨率试算')
    def execute(self,ctx):
        try:
            from . import lightboard
            if not self.directory:
                raise ValueError('请选择保存位置')
            folder=Path(bpy.path.abspath(self.directory))
            dest=folder/'灯光对照'
            n=1
            while dest.exists():
                n+=1
                dest=folder/f'灯光对照-{n}'
            page=lightboard.render(ctx.scene,dest,int(self.width),self.samples)
            self.report({'INFO'},'已导出 '+str(page))
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'},str(e)[:400])
            return {'CANCELLED'}


class KBINTERIOR_OT_sample(bpy.types.Operator):
    bl_idname='kb_interior.sample'
    bl_label='试用实物样板'
    bl_description='按样板实物尺寸铺贴原色与细节，保留原材质。请另存 Blender 工程'
    bl_options={'REGISTER','UNDO'}
    action:EnumProperty(items=[('CHECK','查看范围',''),('APPLY','嵌入并试样',''),('RESTORE','切回底层材质','')])

    def execute(self,ctx):
        from . import specimen as sp
        p=ctx.window_manager.kb_interior
        key=p.sampleKey if p.sampleScope=='KEY' else None
        selected=list(ctx.selected_objects)
        try:
            if self.action=='RESTORE':
                n=sp.restore(ctx.scene,selected,key)
                p.info=f'已切回原材质，共 {n} 个材质槽'
            elif self.action=='CHECK':
                targets=sp.candidates(ctx.scene,selected,key)
                names='、'.join(sorted({materials.EDITABLE[k] for _,_,k in targets}))
                p.info=f'{names}　{len(targets)} 个网格材质槽'
            else:
                n=sp.apply(ctx.scene,selected,key=key,color=p.sampleBase,rough=p.sampleRough,
                    normal=p.sampleNormal,width=p.sampleWidth,height=p.sampleHeight,quarter=p.sampleQuarter,
                    roughness=p.sampleRoughness,gloss=p.sampleGloss,convention=p.sampleConvention,strength=p.sampleStrength,variation=p.sampleVariation)
                p.info=f'已嵌入样板并试用 {n} 个材质槽，请另存工程'
            self.report({'INFO'},p.info)
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'},str(e)[:260])
            return {'CANCELLED'}


class KBINTERIOR_OT_ies(bpy.types.Operator):
    bl_idname='kb_interior.ies'
    bl_label='应用筒灯配光'
    bl_options={'REGISTER','UNDO'}
    bl_description='将配光分布嵌入当前场景，保留分组能量与调光关键帧。请另存工程'
    def execute(self,ctx):
        try:
            from . import photometry as phot
            p=ctx.window_manager.kb_interior
            sc=ctx.scene
            lights=phot.lamps(sc) if p.beamScope=='ALL' else phot.selected(sc,ctx.selected_objects)
            if p.beamMode=='FILE':
                profile=phot.read(bpy.path.abspath(p.beamFile))
            elif p.beamMode=='CLEAR':
                profile=None
            else:
                profile=phot.simulation(int(p.beamMode))
            count=phot.apply(sc,lights,profile,p.beamGain)
            self.report({'INFO'},('已嵌入配光 ' if profile else '已恢复默认光束 ')+str(count)+' 只')
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'},str(e)[:260])
            return {'CANCELLED'}


class KBINTERIOR_OT_elevations(bpy.types.Operator):
    bl_idname='kb_interior.elevations'
    bl_label='导出立面与构件标高'
    bl_description='从完工帧的实际网格测量标高与柜顶间距。可单独渲染所选家具的 A3 正立面'
    directory:StringProperty(name='保存位置',subtype='DIR_PATH')
    scope:EnumProperty(name='内容',items=[('TABLE','只测量并导出表格','无需渲染'),
        ('ONE','所选家具的立面','选择一个成套家具的部件或根节点'),('ALL','全部支持的立面','正投影逐一渲染')])
    height:EnumProperty(name='图像高度',items=[(str(v),str(v)+' px','') for v in (448,840,1400,1960,2800)],default='1400')
    samples:IntProperty(name='最大采样',default=48,min=1,max=512)
    def invoke(self,ctx,event):
        ctx.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}
    def draw(self,ctx):
        self.layout.prop(self,'scope')
        if self.scope!='TABLE':
            self.layout.prop(self,'height')
            self.layout.prop(self,'samples')
        self.layout.label(text='外包标高和柜顶采样值需现场复核')
    def execute(self,ctx):
        try:
            from . import elevations
            if not self.directory:
                raise ValueError('请选择保存位置')
            only=''
            if self.scope=='ONE':
                obj=ctx.active_object
                while obj and obj.get('类型') not in elevations.FAMILIES:
                    obj=obj.parent
                if not obj:
                    raise ValueError('请先在场景中选中支持的柜体、桌椅、沙发、床或卫浴部件')
                only=obj.name
            sc=ctx.scene
            data=elevations.inspect(sc,only=only)
            if not data['views']:
                raise ValueError(data['unavailable'][0]['error'] if data['unavailable'] else '没有支持的家具')
            folder=Path(bpy.path.abspath(self.directory))
            dest=folder/'空间立面'
            n=1
            while dest.exists():
                n+=1
                dest=folder/f'空间立面-{n}'
            path=elevations.write_table(dest,data)
            if self.scope!='TABLE':
                elevations.render_views(sc,dest,data,height=int(self.height),samples=self.samples)
                elevations.write_table(dest,data)
                path=elevations.sheets(dest,data,json.loads(sc['CAD核查']))
            if data['unavailable']:
                self.report({'WARNING'},'部分成套家具缺件，详见立面实测.json')
            else:
                self.report({'INFO'},'已导出 '+str(path))
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'},str(e)[:400])
            return {'CANCELLED'}


class KBINTERIOR_OT_measure(bpy.types.Operator):
    bl_idname='kb_interior.measure'
    bl_label='核对当前模型与方案'
    bl_description='检查巡视帧中生成物件的位置、高度与实际灯孔。检查后恢复当前机位'
    def execute(self,ctx):
        try:
            report=verification.inspect_built(ctx.scene)
            p=ctx.window_manager.kb_interior
            p.info=f"模型核对通过 {report['passed']} / {report['total']} 项"
            if report['issues']:
                p.info+=' | '+ '、'.join(r['item'] for r in report['issues'][:2])+' 需复核'
                self.report({'WARNING'},p.info)
            else:
                self.report({'INFO'},p.info)
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'},str(e)[:300])
            return {'CANCELLED'}

class KBINTERIOR_OT_export(bpy.types.Operator):
    bl_idname='kb_interior.export'
    bl_label='导出当前方案'
    directory:StringProperty(subtype='DIR_PATH')
    def invoke(self,ctx,event):
        ctx.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}
    def execute(self,ctx):
        try:
            if not self.directory:
                raise ValueError('请选择保存位置')
            folder=Path(bpy.path.abspath(self.directory))
            sc=ctx.scene
            cad_data=json.loads(sc['CAD核查'])
            plan=json.loads(sc['重建参数'])
            design=json.loads(sc['方案核查'])
            if 'ceiling' not in design:
                inspection.check(cad_data,design,plan)
            dest=folder/'室内设计'
            n=1
            while dest.exists():
                n+=1
                dest=folder/f'室内设计-{n}'
            measured=verification.inspect_built(sc)
            path=drawings.export(dest,cad_data,design,plan)
            materials.write_swatches(dest,plan)
            from . import survey
            survey.export(dest,cad_data,design,plan,measured)
            from . import elevations
            elevations.write_table(dest,elevations.inspect(sc))
            from . import photometry
            photometry.export(dest,sc)
            from . import specimen
            specimen.export(dest,sc)
            (dest/'模型核查.json').write_text(json.dumps(measured,ensure_ascii=False,indent=2),'utf8')
            (dest/'方案.json').write_text(json.dumps(plan,ensure_ascii=False,indent=2),'utf8')
            if measured['issues']:
                self.report({'WARNING'},'模型与参数有差异，已按原始参数导出图纸，详见模型核查.json')
            else:
                self.report({'INFO'},'已导出 '+str(path))
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'},str(e)[:300])
            return {'CANCELLED'}


def fold(ui,p,key,title):
    box=ui.box()
    opened=getattr(p,key)
    box.prop(p,key,text=title,emboss=False,icon='TRIA_DOWN' if opened else 'TRIA_RIGHT')
    if opened:
        return box.column(align=True)

class KBINTERIOR_PT_main(bpy.types.Panel):
    bl_label='室内设计 · 刁钻的业主'
    bl_idname='KBINTERIOR_PT_main'
    bl_space_type='VIEW_3D'
    bl_region_type='UI'
    bl_category='室内设计'
    def draw(self,ctx):
        ui=self.layout
        p=ctx.window_manager.kb_interior
        active='重建参数' in ctx.scene
        if active:
            r=ui.row(align=True)
            r.operator('kb_interior.shading',text='写实预览',icon='SHADING_RENDERED').mode='RENDERED'
            r.operator('kb_interior.shading',text='快速布置',icon='SHADING_SOLID').mode='SOLID'
        r=ui.row(align=True)
        r.operator('kb_interior.example',text='原创一居室',icon='FILE_FOLDER').evening=False
        r.operator('kb_interior.example',text='傍晚回家',icon='CAMERA_DATA').evening=True
        ui.prop(p,'drawing')
        ui.prop(p,'layout_file')
        if p.layout_file:
            ui.operator('kb_interior.settings',text='读取方案到面板').action='READ'
            ui.prop(p,'override')
            if not p.override:
                ui.label(text='默认读取文件中的设置')
            ui.prop(p,'useAuto')
        block=fold(ui,p,'showCad','CAD 图层与原始尺寸')
        if block:
            block.enabled=not p.layout_file or p.override
            for k in ('unit','wallMode','wall','door','window','floor','height','thickness'):
                block.prop(p,k)
            block.label(text='图层留空自动识别')
        row=ui.row(align=True)
        row.operator('kb_interior.build',text='检查图纸').stage='CHECK'
        row.operator('kb_interior.build',text='独立毛坯').stage='RAW'
        block=fold(ui,p,'showBuild','业主需求与硬装')
        manual=not p.layout_file or p.override
        if block:
            name=block.row()
            name.enabled=manual
            name.prop(p,'brief')
            grid=block.grid_flow(columns=2,align=True)
            grid.enabled=not p.layout_file or p.useAuto
            for k in layout.NEEDS:
                grid.prop(p,k)
            col=block.column(align=True)
            col.enabled=manual
            for k in BUILDING:
                if k!='cabinetReveal' or p.cabinetReserve:
                    col.prop(p,k)
            if manual:
                col.label(text='0 沿用原柜，预留后生成独立收口板')
                if p.cabinetReserve:
                    col.label(text='按实际顶面和安装方式复核预留量')
            if p.ceilingStyle!='auto' and manual:
                block.label(text='重排顶面，原方案风口等需重核',icon='INFO')
            else:
                block.label(text='试排时自动安排基础灯位' if p.useAuto else '分区、灯位、风口详见方案')
        block=fold(ui,p,'showPalette','墙顶、柜板与软装配色')
        if block:
            block.enabled=manual or active
            grid=block.grid_flow(columns=2,align=True)
            for k,title in materials.EDITABLE.items():
                col=grid.column(align=True)
                col.label(text=title)
                col.prop(p,'tint_'+k,text='')
            row=block.row(align=True)
            if active:
                row.operator('kb_interior.palette',text='读取场景').action='FROM'
            row.operator('kb_interior.palette',text='样板色').action='DEFAULT'
            if active:
                row.operator('kb_interior.palette',text='应用到场景').action='APPLY'
            block.label(text='同种饰面一起改色，保留纹理')
        if active:
            block=fold(ui,p,'showSamples','实物样板与纹理尺度')
            if block:
                block.prop(p,'sampleScope')
                if p.sampleScope=='KEY':block.prop(p,'sampleKey')
                block.operator('kb_interior.sample',text='查看试样范围',icon='VIEWZOOM').action='CHECK'
                block.label(text='底色必选，另两张可选')
                for field in ('sampleBase','sampleRough','sampleNormal'):block.prop(p,field)
                block.label(text='整张图片的实际覆盖尺寸')
                block.prop(p,'sampleWidth')
                block.prop(p,'sampleHeight')
                block.prop(p,'sampleQuarter')
                block.prop(p,'sampleVariation')
                if p.sampleRough:block.prop(p,'sampleGloss')
                else:block.prop(p,'sampleRoughness')
                if p.sampleNormal:
                    block.prop(p,'sampleConvention')
                    block.prop(p,'sampleStrength')
                block.operator('kb_interior.sample',text='嵌入样板并试用',icon='MATERIAL').action='APPLY'
                block.operator('kb_interior.sample',text='切回原材质',icon='LOOP_BACK').action='RESTORE'
                block.label(text='在渲染视图中看样板')
                block.label(text='色卡调整底层，曲线保留原色')
        block=fold(ui,p,'showLook','日光与室内灯组')
        if block:
            r=block.row(align=True)
            for key,title in [('DAY','晴日'),('CLOUD','柔光'),('DUSK','傍晚')]:
                r.operator('kb_interior.settings',text=title).action=key
            col=block.column(align=True)
            col.enabled=manual or active
            for k in ('exposure','warmth','lamps','fixturePower','pendantPower','covePower','accentPower',
                      'daylight','sun','sunAngle','sunAzimuth','sunSize','outdoorLight','outdoorRotation'):
                col.prop(p,k)
            if active:
                r=block.row(align=True)
                r.operator('kb_interior.settings',text='取当前值').action='FROM'
                r.operator('kb_interior.settings',text='应用到当前场景',icon='LIGHT').action='APPLY'
        if active:
            block=fold(ui,p,'showBeams','筒灯配光与 IES')
            if block:
                block.prop(p,'beamScope')
                block.prop(p,'beamMode')
                if p.beamMode=='FILE':
                    block.prop(p,'beamFile')
                    block.label(text='Type C 下射型 · TILT=NONE')
                if p.beamMode!='CLEAR':
                    block.prop(p,'beamGain')
                block.operator('kb_interior.ies',icon='LIGHT_SPOT')
                block.label(text='仅比较配光形状，现场照度需另测')
                block.label(text='仅改当前模型，请另存工程')
        for title,key,names in [('帧率、镜头与步态','showCamera',('seconds','fps')+CINEMA),
                                ('Cycles 出片设置','showRender',('width','samples','noiseThreshold','tileSize','gpuDenoise'))]:
            block=fold(ui,p,key,title)
            if block:
                block.enabled=manual
                for k in names:
                    block.prop(p,k)
        r=ui.row()
        r.enabled=manual or p.useAuto
        r.prop(p,'continuous')
        if p.continuous:ui.label(text='全程人眼视角，不含俯视落位')
        ui.operator('kb_interior.build',text='核查家具、净距、灯位与动线',icon='CHECKMARK').stage='REVIEW'
        ui.operator('kb_interior.build',text='新建设计与巡视',icon='CAMERA_DATA').stage='DESIGN'
        for line in p.info.split('|'):
            if line.strip():ui.label(text=line.strip())
        if active:
            block=fold(ui,p,'showCuts','当前场景取景与交付')
            if block:
                r=block.row(align=True)
                if '连续巡视' in ctx.scene:
                    shots=json.loads(ctx.scene['连续巡视'])
                    grid=block.grid_flow(columns=3,align=True)
                    for i,shot in enumerate(shots):
                        grid.operator('kb_interior.view',text=shot['name']).which=f'TAKE/{i}'
                elif '补拍路线' in ctx.scene:
                    shots=json.loads(ctx.scene['补拍路线'])
                    for i,shot in enumerate(shots):
                        r.operator('kb_interior.view',text=shot['name']).which=f'EXTRA/{i}'
                else:
                    for key,title in [('START','开场'),('PLAN','俯视'),('WALK','巡视')]:
                        r.operator('kb_interior.view',text=title).which=key
                grid=block.grid_flow(columns=3,align=True)
                for o in ctx.scene.objects:
                    if o.type=='CAMERA' and o.name.startswith('取景 · '):
                        grid.operator('kb_interior.view',text=o.name[5:]).which=o.name
                block.label(text='静态取景后拖动时间线恢复动画')
                block.operator('kb_interior.lightboard',text='渲染分组开关灯对照',icon='LIGHT')
                block.operator('kb_interior.panorama',text='渲染 360° 全景和看房页',icon='WORLD')
                block.operator('kb_interior.elevations',icon='ORIENTATION_LOCAL')
                block.operator('kb_interior.measure',icon='DRIVER_DISTANCE')
                block.operator('kb_interior.export',text='导出图纸、配色、方案与复核表',icon='EXPORT')
                block.label(text='依据生成参数，手移物件需另核')
        ui.label(text='概念方案，尺寸以现场复核为准')

classes=(KBInteriorProps,KBINTERIOR_OT_example,KBINTERIOR_OT_settings,KBINTERIOR_OT_build,
         KBINTERIOR_OT_shading,KBINTERIOR_OT_palette,KBINTERIOR_OT_panorama,KBINTERIOR_OT_lightboard,
         KBINTERIOR_OT_view,KBINTERIOR_OT_sample,KBINTERIOR_OT_ies,KBINTERIOR_OT_elevations,KBINTERIOR_OT_measure,KBINTERIOR_OT_export,KBINTERIOR_PT_main)

def register():
    for cls in classes:
        bpy.utils.register_class(cls)
    bpy.types.WindowManager.kb_interior=bpy.props.PointerProperty(type=KBInteriorProps)

def unregister():
    del bpy.types.WindowManager.kb_interior
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)

