# SPDX-License-Identifier: GPL-3.0-or-later
import bpy
from mathutils import Vector
from .ink import xyz

# Horizontal screen is +X, up is +Z. Local Z always points toward the camera.
BONES = [
    ('Root',None,(226,554),(226,485),'身体'),
    ('Pelvis','Root',(226,444),(226,385),'身体'),
    ('Spine','Pelvis',(226,385),(226,276),'身体'),
    ('Head','Spine',(222,268),(222,110),'身体'),
    ('Leg.R','Root',(133,530),(133,435),'四肢'),
    ('Foot.R','Root',(133,530),(85,539),'四肢'),
    ('Leg.L','Root',(326,530),(326,436),'四肢'),
    ('Foot.L','Root',(326,530),(368,540),'四肢'),
    ('Arm.R','Spine',(155,295),(80,351),'四肢'),
    ('Arm.L','Spine',(318,297),(372,357),'四肢'),
    ('Fore.L','Arm.L',(372,357),(330,381),'四肢'),
    ('Hand.L','Fore.L',(330,381),(306,406),'四肢'),
    ('Ear.R','Head',(181,85),(137,97),'表情'),
    ('Ear.L','Head',(358,127),(369,56),'表情'),
    ('Tuft','Head',(271,74),(251,33),'表情'),
    ('Eye.R','Head',(180,126),(180,104),'表情'),
    ('Eye.L','Head',(272,139),(272,114),'表情'),
    ('Pupil.R','Eye.R',(178,119),(170,119),'表情'),
    ('Pupil.L','Eye.L',(260,135),(250,135),'表情'),
    ('Brow.R','Head',(186,109),(207,123),'表情'),
    ('Brow.L','Head',(269,120),(298,112),'表情'),
    ('Smile','Head',(236,203),(236,183),'表情'),
    ('Snout','Head',(192,169),(192,140),'表情'),
    ('Scarf','Spine',(241,272),(211,320),'随动'),
    ('Knot','Scarf',(360,279),(411,270),'随动'),
    ('Ribbon','Knot',(411,270),(471,250),'随动'),
    ('Tail','Pelvis',(342,453),(385,437),'随动')
]


BASE_COUNT=len(BONES)
BONES.extend([
    ('Jaw','Head',(231,209),(231,174),'表情'),
    ('ProfileJaw','Head',(155,211),(155,182),'表情'),
    ('ProfileEye','Head',(182,124),(182,95),'表情'),
    ('ProfileBrow','Head',(174,107),(204,108),'表情'),
    ('ProfileEar','Head',(301,123),(318,60),'随动'),
    ('ProfileTail','Pelvis',(339,438),(379,432),'随动'),
])
for side,x in [('L',237),('R',215)]:
    shoulder=237 if side=='L' else 145
    BONES.extend([
        ('Thigh.'+side,'Pelvis',(x,431),(x,485),'步态'),
        ('Shin.'+side,'Thigh.'+side,(x,485),(x,536),'步态'),
        ('Shoe.'+side,'Shin.'+side,(x,536),(x-47,536),'步态'),
        ('Swing.'+side,'Spine',(shoulder,310),(shoulder,374),'步态'),
        ('Elbow.'+side,'Swing.'+side,(shoulder,374),(shoulder,431),'步态')
    ])


for side,d in [('R',-1),('L',1)]:
    # Vertical local axes allow independent depth cues without scaling the torso.
    for name,offset,y,parent,length in [
        ('Knee',72,477,'Root',44),('Foot',72,550,'Root',52),
        ('Sole',72,550,'MarchFoot.'+side,18),('Contact',72,550,'Root',12),
        ('Cuff',139,308,'Root',39),('Fist',173,382,'Root',47)
    ]:
        x=226+d*offset
        BONES.append(('March'+name+'.'+side,parent,(x,y),(x,y-length),'步态'))


def armature(ctx,collection):
    arm=bpy.data.armatures.new('猪大山 · 骨骼')
    ob=bpy.data.objects.new('猪大山 · 动作控制',arm)
    collection.objects.link(ob)
    ob['dashan_version']=1
    ob.show_in_front=True
    arm.display_type='STICK'
    groups={k:arm.collections.new(k) for k in ['身体','四肢','表情','随动','步态']}
    ctx.view_layer.objects.active=ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    try:
        for name,parent,a,b,group in BONES:
            bone=arm.edit_bones.new(name)
            bone.head=xyz(*a)
            bone.tail=xyz(*b)
            bone.align_roll(Vector((0,-1,0)))
            if parent:
                bone.parent=arm.edit_bones[parent]
            groups[group].assign(bone)
            bone.color.palette={'身体':'THEME04','四肢':'THEME03','表情':'THEME09','随动':'THEME02','步态':'THEME06'}[group]
    finally:
        bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones:
        pb.rotation_mode='XYZ'
        pb.lock_rotation=(True,True,False)
        pb.lock_location=(False,False,True)
        pb.lock_scale=(False,False,True)
    return ob
