"""Render one new performance from the supplied audio. No installed add-on needed."""
import bpy as b, math, mathutils, json, sys
from pathlib import Path
base = Path(__file__).resolve().parent
sys.path.insert(0, str(base))
from podcast_balls import characters, motion, podcast, keys
config = Path(sys.argv[sys.argv.index('--') + 1])
folder = config.parent
spec = json.loads(config.read_text(encoding='utf-8'))
b.ops.wm.read_factory_settings(use_empty=True)
s = b.context.scene
b.context.preferences.filepaths.temporary_directory = str(folder)
b.context.preferences.filepaths.save_version = 0
s.render.engine = 'BLENDER_EEVEE'
s.eevee.taa_render_samples = 12
s.eevee.shadow_ray_count = 3
s.render.fps = 30
s.render.resolution_x, s.render.resolution_y = ((1280,720) if spec['wide'] else (1080,1920))
s.render.resolution_percentage = 100
s.render.image_settings.file_format = 'JPEG'
s.render.image_settings.quality = 97
s.view_settings.view_transform = 'AgX'
s.view_settings.look = 'AgX - Medium High Contrast'
world = b.data.worlds.new('夜蓝'); s.world = world; world.color = (.045,.084,.171)
def camera_light(obj,pos):
    s.collection.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = (mathutils.Vector((0,0,1))-obj.location).to_track_quat('-Z','Y').to_euler()
    return obj
for label,position,power,color,dim in [
    ('暖主光',(-3,-5,6),650,(1,.85,.74),4),('补光',(3,-4,2.5),330,(.57,.8,1),4),
    ('底反射',(0,-4,-1),96,(1,.76,.61),5),('轮廓光',(2.8,2,4),850,(.36,.72,1),2.5)]:
    l=b.data.lights.new(label,'AREA');l.energy=power;l.size=dim;l.shape='DISK';l.color=color
    camera_light(b.data.objects.new(label,l),position)
cam=b.data.cameras.new('镜头');cam.type='ORTHO';cam.ortho_scale=4.78
s.camera=camera_light(b.data.objects.new('主持机位',cam),(0,-9,1.19))
root=characters.create_character(b.context,spec['role'])
ball=root['pb_ball']
expr=spec['emotion']
motion.apply_expression(ball,expr,keyframe=False)
ball['pb_mouth_open']=0.
ball['pb_mouth_round']=0.
audio=folder/'口播.wav'
o,_=podcast.lipsync(root,str(audio),1,30)
if len(o)<3: raise ValueError('配音过短')
import wave
with wave.open(str(audio), 'rb') as stream:
    s.frame_start=1;s.frame_end=math.ceil(30*stream.getnframes()/stream.getframerate())
motion.auto_blink(ball,1,len(o),fps=30,gap=(1.86,3.72),seed=12)
for i,z in enumerate(range(1,len(o)+45,42)):
    keys.key(ball,'rotation_euler',2,z,math.radians([-24,8,0,17,-11,8][i%6]))
    keys.key(ball,'rotation_euler',1,z,math.radians([5,-4,0,-6,3][i%5]))
    keys.key(ball,'["pb_gaze_x"]',0,z,[.32,-.24,.05,-.29,.21][i%5])
    keys.key(ball,'["pb_brow_raise_R"]',0,z,[.085,.02,.105,.042][i%4])
    keys.key(cam,'ortho_scale',0,z,[4.78,4.36,4.85,4.52][i%4])
st=podcast.add_sound_strip(s,root,str(audio),1,1)
st.sound.filepath='//口播.wav';root['pb_audio']='//口播.wav';s.render.use_sequencer=False
s.render.filepath='//渲染输出/主播_'
for area in b.context.screen.areas:
    if area.type=='VIEW_3D':
        v=area.spaces.active;v.shading.type='MATERIAL';v.shading.use_scene_world=True;v.shading.use_scene_lights=True
        v.region_3d.view_perspective='CAMERA';v.overlay.show_overlays=False
s.frame_set(1)
b.ops.wm.save_as_mainfile(filepath=str(folder/'表情球口播.blend'),compress=True,relative_remap=False)
# Discard append history for embedded meshes. No source library is needed.
for block in b.data.user_map():
    ref=block.library_weak_reference
    if ref and Path(ref.filepath).name=='cast.blend':
        ref.filepath=''
# Blender also stores a private strip path distinct from Sound.filepath.
b.ops.file.make_paths_relative()
b.ops.wm.save_as_mainfile(filepath=str(folder/'表情球口播.blend'),compress=True,relative_remap=False)
# Start rendering from saved data, with a solid viewport in the background process.
# Keep material preview when the user opens the saved .blend interactively.
b.ops.wm.open_mainfile(filepath=str(folder/'表情球口播.blend'))
s=b.context.scene
for area in b.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.shading.type='SOLID'
if hasattr(s.world,'probe_resolution'):
    s.world.probe_resolution='128'
s.render.use_overwrite=True
s.render.filepath=str(folder/'frames'/'host_')
# Restart one frame before an interrupted JPEG. Earlier completed frames remain local.
finished=sorted((folder/'frames').glob('host_*.jpg'))
if finished:
    s.frame_start=max(1,min(s.frame_end,len(finished)))
s.render.use_persistent_data=False
b.ops.render.render(animation=True)
