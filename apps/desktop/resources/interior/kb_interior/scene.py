"""Non-destructive construction of the Cycles apartment in a new Blender scene."""
import json
import bpy
from . import architecture, cameras, furniture, lighting, motion, inspection
from .model import Builder, setting

def shell(g,cad):
    architecture.shell(g,cad,raw=True)

def configure(sc, plan):
    fps,start,end,finish = motion.timing(plan)
    sc.unit_settings.system='METRIC'
    sc.unit_settings.length_unit='METERS'
    sc.render.engine='CYCLES'
    c=sc.cycles
    c.samples=int(setting(plan,'samples',32,1,512))
    c.max_bounces=10
    c.diffuse_bounces=5
    c.glossy_bounces=4
    c.transmission_bounces=8
    c.transparent_max_bounces=18
    c.use_denoising=True
    c.denoiser='OPENIMAGEDENOISE'
    c.denoising_input_passes='RGB_ALBEDO_NORMAL'
    c.use_adaptive_sampling=True
    c.adaptive_threshold=setting(plan,'noiseThreshold',.016,.0,.2)
    c.adaptive_min_samples=min(16,c.samples)
    c.sample_clamp_indirect=6.
    c.blur_glossy=.55
    c.use_animated_seed=False
    c.seed=1529
    sc.render.use_persistent_data=True
    c.use_auto_tile=True
    c.tile_size=int(setting(plan,'tileSize',1080,128,4096))
    sc['GPU降噪']=bool(plan.get('gpuDenoise',False))
    # A short physical exposure lends continuity to pans. Keep the plan and cuts crisp.
    shutter=setting(plan,'walkShutter',.0,0.,.75)
    if shutter:
        sc.render.motion_blur_shutter=shutter
        sc.render.use_motion_blur=True
    width=int(setting(plan,'width',1280,480,3840))
    if width%2:
        raise ValueError('分辨率的宽度需为偶数')
    sc.render.resolution_x=width
    sc.render.resolution_y=round(width*9/32)*2
    sc.render.resolution_percentage=100
    sc.render.fps=fps
    sc.render.image_settings.file_format='PNG'
    sc.render.image_settings.color_mode='RGB'
    sc.render.image_settings.compression=14
    sc.view_settings.view_transform='AgX'
    sc.view_settings.look=plan.get('look','AgX - Medium High Contrast')
    sc.view_settings.exposure=setting(plan,'exposure',.0,-4.,4.)
    sc.frame_start=1
    sc.frame_end=round(plan.get('seconds',30)*fps)

def build(cad,design,plan):
    inspection.check(cad,design,plan)
    sc=bpy.data.scenes.new('室内设计 · 刁钻的业主 · 写实')
    configure(sc,plan)
    single='continuous' in plan
    fitted={k:v for k,v in plan.items() if k not in ('intro','pull','curtain')} if single else plan
    g=Builder(sc,cad,fitted)
    if single:
        g.cut=False
    g.zones=design['ceiling']['zones']
    g.surface_lights=design['ceiling'].get('surface',[])
    if not g.zones:
        g.soffit=g.height
    architecture.shell(g,cad)
    lighting.ceiling(g)
    furniture.mounts(g)
    reveal=plan.get('reveal',{})
    for i,item in enumerate(design['furniture']):
        k=item[0]
        start=(g.finish-1)/g.fps
        span=(g.walk-g.finish)/g.fps
        when=reveal.get(k,reveal.get('other',start+span*(.11+.77*i/len(design['furniture']))))
        furniture.furnish(g,item,when)
        if not single and k in ('entry','study','dining'):
            sc.timeline_markers.new('落位 · '+furniture.NAMES[k],frame=g.at(when))
    if not single:cameras.compose(g,design)
    if sc.render.use_motion_blur:
        # Furnishings switch at the matched cut, never smear between floors.
        for ob in sc.objects:
            if ob.type=='MESH':
                if hasattr(ob,'use_motion_blur'):
                    ob.use_motion_blur=False
                elif hasattr(ob.cycles,'use_motion_blur'):
                    ob.cycles.use_motion_blur=False
    if single:
        from . import continuous
        continuous.assemble(g,design)
    from . import materials
    fixed=materials.separate_parts(sc,building=True)
    g.stats.update(textures=sorted(g.images),materials=len(g.materials)+fixed,auxiliaryFinishes=fixed)
    sc['业主需求']=str(plan.get('brief',''))
    for key,obj in [('重建参数',plan),('CAD核查',cad),('方案核查',design),('配套清单',g.stats)]:
        sc[key]=json.dumps(obj,ensure_ascii=False)
    sc.frame_set(1)
    return sc

def gpu(sc):
    try:
        prefs=bpy.context.preferences.addons['cycles'].preferences
        for backend in ['OPTIX','CUDA','HIP','METAL','ONEAPI']:
            try:
                prefs.compute_device_type=backend
                prefs.refresh_devices()
                if any(d.type==backend for d in prefs.devices):
                    for d in prefs.devices:
                        d.use=d.type==backend
                    sc.cycles.device='GPU'
                    if hasattr(sc.cycles,'denoising_use_gpu') and backend in ('OPTIX','CUDA'):
                        sc.cycles.denoising_use_gpu=bool(sc.get('GPU降噪',False))
                    return backend
            except (TypeError,RuntimeError):
                continue
    except Exception as error:
        print('GPU unavailable:',error)
    sc.cycles.device='CPU'
    return 'CPU'
