# SPDX-License-Identifier: GPL-3.0-or-later
"""Dashan 2D · native Grease Pencil, editable actions. Blender 5.3+."""
import bpy
from bpy.props import EnumProperty,FloatProperty,PointerProperty,IntProperty,StringProperty
from .autorig import KINDS,CYCLES
from .controls import EXTRA
from .storypanel import STORY_CLASSES
from .motion import PRESETS,take,pose_key,reset
from .scene import BACKGROUNDS,build,get_rig,framing,view


class DASHAN_PG_settings(bpy.types.PropertyGroup):
    motion: EnumProperty(name='动作',items=PRESETS,default='SHOW')
    speed: FloatProperty(name='速度',min=.5,max=2.,default=1.,precision=2)
    background: EnumProperty(name='画面',items=BACKGROUNDS,default='MOUNTAIN')
    kind: EnumProperty(name='骨架',items=KINDS,default='AUTO')
    cycle: EnumProperty(name='动作',items=CYCLES,default='IDLE')
    neck: FloatProperty(name='颈部高度',description='从头顶向下的比例',min=.12,max=.58,default=.32)
    mouth_y: FloatProperty(name='嘴部高度',description='从头顶向下的比例，嘴部图层优先',min=.05,max=.65,default=.25)
    png: StringProperty(name='透明 PNG',subtype='FILE_PATH',options={'PATH_SUPPORTS_BLEND_RELATIVE'})
    density: IntProperty(name='网格分段',min=24,max=160,default=80)
    board: StringProperty(name='分镜 JSON',subtype='FILE_PATH',options={'PATH_SUPPORTS_BLEND_RELATIVE'})
    voice: StringProperty(name='独立人声',subtype='FILE_PATH',options={'PATH_SUPPORTS_BLEND_RELATIVE'})
    start: IntProperty(name='起始帧',min=1,max=1000000,default=1)
    strength: FloatProperty(name='开口幅度',min=.15,max=2.,default=1.)


class DASHAN_OT_create(bpy.types.Operator):
    bl_idname='dashan.create'
    bl_label='新建猪大山场景'
    bl_description='单独创建一个场景，保留原场景和所有物件'
    bl_options={'REGISTER','UNDO'}

    @classmethod
    def poll(cls,ctx):
        return ctx.mode=='OBJECT'

    def execute(self,ctx):
        props=ctx.scene.dashan
        build(ctx,props.motion,props.speed,props.background)
        return {'FINISHED'}


class RigOperator:
    @classmethod
    def poll(cls,ctx):
        return get_rig(ctx.scene) is not None and ctx.mode in {'OBJECT','POSE'}


class DASHAN_OT_motion(RigOperator,bpy.types.Operator):
    bl_idname='dashan.motion'
    bl_label='新建动作并应用'
    bl_description='生成独立动作，原动作保存在动作编辑器内。时间范围跟随新动作'
    bl_options={'REGISTER','UNDO'}

    def execute(self,ctx):
        s=ctx.scene
        try:
            act=take(s,get_rig(s),s.dashan.motion,s.dashan.speed)
        except ValueError as error:
            self.report({'ERROR'},str(error))
            return {'CANCELLED'}
        self.report({'INFO'},act.name+' · '+str(s.frame_end)+' 帧')
        return {'FINISHED'}


class DASHAN_OT_frame(RigOperator,bpy.types.Operator):
    bl_idname='dashan.frame'
    bl_label='切换画面'
    bl_description='切换背景、相机和输出尺寸，透明模式使用 RGBA 序列'
    bl_options={'REGISTER','UNDO'}

    def execute(self,ctx):
        try:
            framing(ctx.scene,ctx.scene.dashan.background)
        except ValueError as e:
            self.report({'ERROR'},str(e))
            return {'CANCELLED'}
        view(ctx,ctx.mode=='POSE')
        return {'FINISHED'}


class DASHAN_OT_pose(RigOperator,bpy.types.Operator):
    bl_idname='dashan.pose'
    bl_label='切换骨骼编辑与预览'
    bl_description='进入姿态模式或返回干净的镜头预览'

    def execute(self,ctx):
        rig=get_rig(ctx.scene)
        if ctx.mode=='POSE':
            if ctx.active_object!=rig:
                self.report({'WARNING'},'请先退出其他骨架的姿态模式')
                return {'CANCELLED'}
            bpy.ops.object.mode_set(mode='OBJECT')
            view(ctx)
        else:
            if rig.name not in ctx.view_layer.objects or not rig.visible_get():
                self.report({'WARNING'},'请在大纲视图中显示猪大山的动作控制骨架')
                return {'CANCELLED'}
            bpy.ops.object.select_all(action='DESELECT')
            ctx.view_layer.objects.active=rig
            rig.select_set(True)
            bpy.ops.object.mode_set(mode='POSE')
            view(ctx,True)
        return {'FINISHED'}


class DASHAN_OT_key(bpy.types.Operator):
    bl_idname='dashan.key'
    bl_label='记录姿势'
    bl_description='在当前帧为选中骨骼打关键帧，未选择时记录整套姿势'
    bl_options={'REGISTER','UNDO'}

    @classmethod
    def poll(cls,ctx):
        return ctx.mode=='POSE' and get_rig(ctx.scene)==ctx.active_object

    def execute(self,ctx):
        rig=ctx.active_object
        pose_key(rig,ctx.scene.frame_current,any(b.select for b in rig.pose.bones))
        return {'FINISHED'}


class DASHAN_OT_reset(bpy.types.Operator):
    bl_idname='dashan.reset'
    bl_label='恢复站姿'
    bl_description='临时复原整套姿势，不删除动作，不插入关键帧'
    bl_options={'REGISTER','UNDO'}

    @classmethod
    def poll(cls,ctx):
        return ctx.mode=='POSE' and get_rig(ctx.scene)==ctx.active_object

    def execute(self,ctx):
        reset(ctx.active_object)
        return {'FINISHED'}


class DASHAN_PT_tools(bpy.types.Panel):
    bl_idname='DASHAN_PT_tools'
    bl_label='猪大山  ·  骨骼动画'
    bl_space_type='VIEW_3D'
    bl_region_type='UI'
    bl_category='猪大山 2D'

    def draw(self,ctx):
        ui=self.layout
        props=ctx.scene.dashan
        rig=get_rig(ctx.scene)
        ui.use_property_split=True
        ui.use_property_decorate=False
        ui.prop(props,'motion')
        ui.prop(props,'speed',slider=True)
        if rig:
            ui.operator('dashan.motion',icon='ACTION')
            ui.separator()
        ui.prop(props,'background')
        if rig:
            ui.operator('dashan.frame',icon='CAMERA_DATA')
            ui.separator()
            pose=ctx.mode=='POSE' and ctx.active_object==rig
            ui.operator('dashan.pose',text='返回镜头预览' if pose else '编辑骨骼姿态',icon='ARMATURE_DATA')
            if pose:
                ui.label(text='选中骨骼，用 R 旋转、G 移动')
                ui.operator('dashan.key',icon='KEY_HLT')
                ui.operator('dashan.reset',icon='LOOP_BACK')
            row=ui.row(align=True)
            row.operator('screen.frame_jump',text='',icon='REW').end=False
            row.operator('screen.animation_play',text='播放 / 暂停',icon='PLAY')
            ui.separator()
        ui.operator('dashan.create',icon='ADD')
        if ctx.mode!='OBJECT':
            ui.label(text='新建场景需要物体模式')


CLASSES=(DASHAN_PG_settings,DASHAN_OT_create,DASHAN_OT_motion,DASHAN_OT_frame,
         DASHAN_OT_pose,DASHAN_OT_key,DASHAN_OT_reset,DASHAN_PT_tools)+STORY_CLASSES+EXTRA


def register():
    for cls in CLASSES:
        bpy.utils.register_class(cls)
    bpy.types.Scene.dashan=PointerProperty(type=DASHAN_PG_settings)


def unregister():
    del bpy.types.Scene.dashan
    for cls in reversed(CLASSES):
        bpy.utils.unregister_class(cls)
