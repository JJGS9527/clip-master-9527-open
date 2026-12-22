"""Invoked only by the editor's isolated Blender child. All output is relative to its job folder."""
import bpy,json,sys,os,time,importlib
from pathlib import Path
root=Path(__file__).resolve().parent
sys.dont_write_bytecode=True
sys.path.insert(0,str(root.parent))
cad=importlib.import_module(root.name+'.cad')
layout=importlib.import_module(root.name+'.layout')
scene=importlib.import_module(root.name+'.scene')
folder=Path.cwd()
def dump(name,obj):
    (folder/name).write_text(json.dumps(obj,indent=2,ensure_ascii=False),encoding='utf8')
def run():
    job=json.loads((folder/'job.json').read_text('utf8'))
    p=job['plan'];c=cad.parse(folder/'plan.dxf',p)
    result=dict(cad=c)
    if job['mode']=='inspect':
        dump('result.json',result);return
    d=layout.design(c,p);result['layout']=d
    if job['mode']=='check':
        scene.inspection.check(c,d,p)
        dump('result.json',result);return
    sc=scene.build(c,d,p)
    bpy.context.window.scene=sc
    for other in list(bpy.data.scenes):
        if other!=sc:bpy.data.scenes.remove(other)
    bpy.data.orphans_purge(do_recursive=True)
    importlib.import_module(root.name+'.drawings').export(folder,c,d,p,prefix='ceiling')
    measured=importlib.import_module(root.name+'.verification').inspect_built(sc)
    dump('模型核查.json',measured)
    fronts=importlib.import_module(root.name+'.elevations')
    fronts.write_table(folder,fronts.inspect(sc))
    importlib.import_module(root.name+'.materials').write_swatches(folder,p)
    fields=importlib.import_module(root.name+'.survey').export(folder,c,d,p,measured)
    result['modelChecks']=dict(passed=measured['passed'],total=measured['total'],siteFields=fields)
    sc.render.filepath='//frames/'
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.shading.color_type='MATERIAL'
            area.spaces.active.overlay.show_overlays=False
    result.update(objects=len(sc.objects),frames=sc.frame_end,fps=sc.render.fps,
                  fixtures=json.loads(sc['配套清单']),width=sc.render.resolution_x,height=sc.render.resolution_y)
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/'interior.blend'),compress=True)
    dump('result.json',result)
    if job['mode']!='render':return
    print('DEVICE',scene.gpu(sc),flush=True)
    (folder/'frames').mkdir(exist_ok=True)
    # Each shot reuses the geometry and kernels until the camera or shutter changes.
    sc.render.filepath=str(folder/'frames'/'frame_')
    sc.render.use_overwrite=False
    if 'testFrames' in job:
        for f in job['testFrames']:
            sc.frame_set(f)
            print('FRAME',f,sc.camera.name,flush=True)
            sc.render.filepath=str(folder/'frames'/('test_%04d.png'%f))
            bpy.ops.render.render(write_still=True,scene=sc.name)
    else:
        # Only expose the walk over a fraction of a frame. Keep drawing marks and inserts sharp.
        _,start,stop,_=scene.motion.timing(p)
        spans=[(1,sc.frame_end,False)]
        if sc.render.use_motion_blur:
            spans=[(1,start-1,False),(start,stop-1,True),(stop,sc.frame_end,False)]
        if 'continuous' in p:
            spans=[(1,sc.frame_end,sc.render.use_motion_blur)]
        for a,b,blur in spans:
            sc.frame_start=a
            sc.frame_end=b
            sc.frame_set(a)
            sc.render.use_motion_blur=blur
            print('RANGE',a,b,'shutter',sc.render.motion_blur_shutter if blur else 0,flush=True)
            bpy.ops.render.render(animation=True,scene=sc.name)
try:run()
except Exception as error:
    dump('error.json',{'message':str(error)})
    raise
