"""Rig a continuous arrival in a finished model. Native keys only. No drivers or playback handlers."""
import json
import math
import bpy
from . import cameras, lighting, tracking
from .model import aim,setting

def make_landing(g,d,leaf):
    """A short neutral exterior landing. Never included in room schedules, ceiling areas or CAD."""
    g.section('门外平台 · 仅取景')
    angle=math.degrees(math.atan2(d['u'][1],d['u'][0]))
    m=d['mid']
    root=g.group('门外平台',(*tracking.xyz(d,m,0),0),angle)
    w,e=d['widthSide'],d['wallDepth']
    z=min(g.height-.12,2.57)
    depth=2.25-e
    g.box('平台 · 垫层',(0,-e-depth/2,-.039),(w*2,depth,.044),'grout',.0,root)
    for i in range(4):
        for j in range(3):
            g.box('平台 · 大板石材',((i-1.5)*w/2,-e-(j+.5)*depth/3,-.012),
                  (w*.5-.002,depth/3-.002,.010),'stone',.0008,root)
    for s in (-1,1):
        g.box('门外 · 侧墙',(s*(w+.043),-e-depth/2,z/2),( .09,depth,z+.09),'wall',.001,root)
        g.box('门外 · 踢脚',(s*(w-.005),-e-depth/2,.042),(.012,depth,.105),'trim',.001,root)
        x0=d['width']/2+.078
        g.box('门外 · 踢脚',(s*(x0+w)*.5,-e-.005,.042),(w-x0,.012,.105),'trim',.001,root)
        g.box('门外 · 金属分缝',(s*(x0+.365),-e-.002,z/2),(.008,.007,z),'bronze',.001,root)
    g.box('平台 · 背墙',(0,-2.285,z*.5),(2*w+.12,.08,z+.10),'wall',.0,root)
    g.box('平台 · 天花',(0,-1.14,z+.04),(2*w+.12,2.30,.08),'ceiling',.0,root)
    g.box('平台 · 门槛石',(0,-e-.041,-.002),(d['width']+.078,.084,.012),'limestone',.002,root)
    g.box('平台 · 收口条',(0,-e+.002,.0008),(d['width']+.078,.007,.0032),'bronze',.001,root)
    mat=g.group('门前 · 地垫',(0,-e-.435,-.006),parent=root)
    g.box('门垫 · 缝边',(0,0,.003),(.901,.57,.008),'leather',.004,mat)
    g.box('门垫 · 粗纺',(0,0,.007),(.876,.55,.004),'rug',.002,mat)
    for i in (-1,1):
        for n in (.234,.248):g.box('门垫 · 织纹',(0,i*n,.0093),(.866,.004,.001),'velvet',.0004,mat)
    for x in (-.77,.77):
        g.cyl('门外 · 筒灯',(x,-.82,z-.006),.046,.011,'graphite',root)
        g.cyl('门外 · 柔光片',(x,-.82,z-.012),.038,.003,'white',root)
        lighting.light(g,'平台 · 下照',(x,-.82,z-.022),(x*.87,-.25,.415),14.,.073,
            root,'SPOT',lighting.temperature(3700),None,visible='always',beam=76)
    lighting.light(g,'平台 · 顶面漫射',(0,-1.4,z-.025),(0,-.10,1.02),17.,(.9,.18),
            root,'AREA',lighting.temperature(4100),None,visible='always')
    # A second, metal viewer flange on the outside face plus an inset key slot.
    w=d['sign']*d['width']
    for r,depth,y,key in ((.016,.006,-.024,'graphite'),(.011,.002,-.027,'bronze'),(.008,.002,-.029,'enamel')):
        g.cyl('猫眼 · 外环',(w*.5,y,1.51),r,depth,key,leaf,(math.pi/2,0,0))
    g.box('执手 · 锁孔',(w-d['sign']*.082,-.033,.915),(.004,.002,.016),'enamel',.0007,leaf)
    for face in (-1,1):
        for z0 in (.970,1.01):
            g.cyl('执手 · 沉头钉',(w-d['sign']*.082,face*.033,z0),.0025,.002,'metal',leaf,(math.pi/2,0,0),n=16)
    g.box('门锁 · 侧面板',(w,-.001,.965),(.002,.031,.202),'bronze',.001,leaf)
    for zz in (.979,.916):
        g.box('门锁 · 锁舌',(w+d['sign']*.001,-.001,zz),(.002,.014,.029),'graphite',.0009,leaf)

def lever(leaf,d,frame,second):
    sign=d['sign']
    arms=[]
    for rod in tuple(leaf.children):
        if not rod.name.startswith('执手 · 拉杆'):continue
        arms.append((rod,rod.location.copy()))
    # Depress the lever slightly before each opening event. No horizontal sliding of the spindle.
    for (t,a),(end,b) in zip(d['keys'],d['keys'][1:]):
        if a!=0 or b==0:continue
        for time,angle in [(max(0,t-.24),0),(max(0,t-.03),-.354*sign),(t+.08,-.354*sign),(min(second,t+.43),0)]:
            for obj,p in arms:
                obj.location.x=p.x+sign*.055*(1.-math.cos(angle))
                obj.location.z=p.z+sign*.055*math.sin(angle)
                obj.rotation_euler.y=angle
                obj.keyframe_insert('location',frame=frame(time))
                obj.keyframe_insert('rotation_euler',frame=frame(time))

def doors(g,frame,second):
    plan=g.plan
    panels=tracking.portals(g.cad,plan)
    hall=tracking.landing(g.cad,plan,panels)
    leaves=[o for o in g.created if o.name.startswith('可转动门扇 · ')]
    if len(leaves)!=len(panels):raise ValueError('请核对门扇与图纸')
    for leaf,d in zip(leaves,panels.values()):
        leaf['连续巡视门号']=d['number']
        leaf['目标角度帧']=json.dumps(d['keys'])
        if d is hall:make_landing(g,d,leaf)
        # Put the stop on the closing side, not on the opening side.
        if d['side']>0:
            for o in leaf.parent.children:
                if o.name.startswith('门挡条') and abs(o.location.x-d['mid'])<d['width']*.5+.05:
                    o.location.y=-.042
            for o in leaf.children:
                if o.name.startswith('轴承合页'):o.location.y=.023
        lever(leaf,d,frame,second)
        for o in leaf.children:
            if hasattr(o,'use_motion_blur'):o.use_motion_blur=True
            elif o.type=='MESH' and hasattr(o.cycles,'use_motion_blur'):o.cycles.use_motion_blur=True
        for j in key_frames(d['keys'],frame,g.last):
            x,y,a=tracking.pose(d,second*(j-1)/(g.last-1))
            leaf.location.x=x
            leaf.location.y=y
            leaf.rotation_euler.z=a
            if len(d['keys'])>1:
                leaf.keyframe_insert('location',frame=j)
                leaf.keyframe_insert('rotation_euler',frame=j)

def key_frames(keys,frame,last):
    frames={1,*(frame(t) for t,_ in keys)}
    for (t,a),(end,b) in zip(keys,keys[1:]):
        if a!=b:
            # Pin both ends of a hold. A rounded key between frames can leave a sloped
            # Bezier segment all the way to the next command, even on an intended plateau.
            frames.update(range(max(1,frame(t)-1),min(last+1,frame(end)+2)))
    return sorted(frames)

def animate_lights(sc,p,settings):
    """Write the same dimmer envelope to every emitter and its visible diffuser."""
    cues=p.get('continuous',{}).get('lights',{})
    if not cues:return
    tmax=p.get('seconds',30)
    last=round(p.get('fps',24)*tmax)
    frame=lambda t:min(last,1+round(t*(last-1)/tmax))
    ramps={}
    for name,events in cues.items():
        ramps[name]=[(f,tracking.envelope(events,tmax*(f-1)/(last-1))*settings['lamps']*settings[name])
                     for f in key_frames(events,frame,last)]
    mats=set()
    for o in sc.objects:
        if o.type in ('MESH','CURVE'):mats.update(m for m in o.data.materials if m and m.get('回路') in ramps and '初始亮度' in m)
        if o.type!='LIGHT' or o.get('回路') not in ramps or '初始功率' not in o:continue
        for f,v in ramps[o['回路']]:
            o.data.energy=o['初始功率']*v
            o.data.keyframe_insert('energy',frame=f)
    for mat in mats:
        bs=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if not bs:continue
        power=bs.inputs['Emission Strength']
        for f,v in ramps[mat['回路']]:
            power.default_value=mat['初始亮度']*v
            power.keyframe_insert('default_value',frame=f)
    sc.frame_set(sc.frame_current,subframe=sc.frame_subframe)

def assemble(g,design):
    p=g.plan
    spec=p['continuous']
    sc=g.scene
    seconds=p.get('seconds',30)
    frame=lambda t:min(g.last,1+round((g.last-1)*t/seconds))
    doors(g,frame,seconds)
    if spec.get('trees'):
        from . import garden
        garden.build(g)
    if 'skyTint' in spec:
        nt=sc.world.node_tree
        env=next(node for node in nt.nodes if node.type=='TEX_ENVIRONMENT')
        outgoing=env.outputs['Color'].links[0].to_socket
        mul=nt.nodes.new('ShaderNodeMixRGB')
        mul.name='窗外暮色'
        mul.location=(-482,210)
        mul.blend_type='MULTIPLY'
        mul.inputs[0].default_value=1.
        mul.inputs[2].default_value=tuple(spec['skyTint'])+(1.,)
        nt.links.new(env.outputs['Color'],mul.inputs[1])
        nt.links.new(mul.outputs[0],outgoing)
    sc.name='室内设计 · 连续巡视'
    g.section('巡视 · 一个镜头')
    cam=cameras.camera(g,'连续巡视 · 人眼',setting(p,'lens',21.,14.,48.))
    sc.camera=cam
    points=tracking.samples(design,p)
    for f,(x,y,z,yaw,pitch,roll,d) in enumerate(points,1):
        cam.location=(x,y,z)
        cam.rotation_euler=(math.pi/2+pitch,roll,yaw-math.pi/2)
        cameras.pose(cam,f)
    for t,d in spec.get('focus',[]):
        cam.data.dof.focus_distance=d
        cam.data.dof.keyframe_insert('focus_distance',frame=frame(t))
    for key,v in p.get('views',{}).items():
        view=cameras.camera(g,'取景 · '+key,v[-1])
        aim(view,v[:3],v[3:6])
    chapters=spec.get('chapters') or [[0.,'开始'],[seconds*.5,'中段'],[seconds-1./g.fps,'收尾']]
    markers=[]
    for i,(t,name) in enumerate(chapters):
        idx=frame(t)
        item=sc.timeline_markers.new(name,frame=idx)
        if not i:item.camera=cam
        markers.append(dict(name=name,start=idx))
    if chapters[0][0]!=0:sc.timeline_markers.new('巡视开始',frame=1).camera=cam
    sc['连续巡视']=json.dumps(markers,ensure_ascii=False)
    animate_lights(sc,p,g.settings)
    sc.frame_set(1)
