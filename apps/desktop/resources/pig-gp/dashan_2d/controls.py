# SPDX-License-Identifier: GPL-3.0-or-later
import bpy
from bpy.props import BoolProperty
from .autorig import bind,cycle,from_image
from .speech import drive
from .scene import get_rig


def target(ctx):
    active=ctx.active_object
    if active and active.type!='ARMATURE':
        active=active.parent
    if active and active.type=='ARMATURE' and (active.get('auto2d_kind') or active.get('dashan_version')):
        return active
    return get_rig(ctx.scene)


class DASHAN_OT_auto(bpy.types.Operator):
    bl_idname='dashan.autorig'
    bl_label='自动骨骼绑定'
    bl_description='保留原稿，在右侧生成带骨架的角色副本。PNG 会生成新的透明网格'
    bl_options={'REGISTER','UNDO'}
    image: BoolProperty(default=False,options={'HIDDEN'})

    @classmethod
    def poll(cls,ctx):
        return ctx.mode=='OBJECT'

    def execute(self,ctx):
        opt=ctx.scene.dashan
        if self.image and opt.kind=='LAYERS':
            self.report({'ERROR'},'PNG 是单层图片，请换用其他骨架类型')
            return {'CANCELLED'}
        try:
            src=from_image(ctx,opt.png,opt.density) if self.image else ctx.active_object
            rig,ob=bind(ctx,src,opt.kind,opt.neck,opt.mouth_y,not self.image)
            if self.image:
                for area in ctx.screen.areas:
                    if area.type=='VIEW_3D':
                        area.spaces.active.shading.type='MATERIAL'
            self.report({'INFO'},'已绑定 '+str(len(rig.pose.bones))+' 根骨骼，按 Ctrl + Tab 编辑姿态')
            return {'FINISHED'}
        except (ValueError,RuntimeError,OSError) as error:
            self.report({'ERROR'},str(error))
            return {'CANCELLED'}


class DASHAN_OT_loop(bpy.types.Operator):
    bl_idname='dashan.cycle'
    bl_label='为所选角色生成动作'
    bl_options={'REGISTER','UNDO'}

    @classmethod
    def poll(cls,ctx):
        rig=target(ctx)
        return ctx.mode in {'OBJECT','POSE'} and rig is not None and bool(rig.get('auto2d_kind'))

    def execute(self,ctx):
        cfg=ctx.scene.dashan
        cycle(ctx.scene,target(ctx),cfg.cycle,cfg.speed)
        return {'FINISHED'}


class DASHAN_OT_speech(bpy.types.Operator):
    bl_idname='dashan.speech'
    bl_label='分析语音并生成口型'
    bl_description='将独立人声打包进工程，替换本角色旧配音并保留旧动作副本'
    bl_options={'REGISTER','UNDO'}

    def execute(self,ctx):
        rig=target(ctx)
        if not rig:
            self.report({'ERROR'},'请先选择带嘴部骨骼的角色')
            return {'CANCELLED'}
        opt=ctx.scene.dashan
        try:
            count=drive(ctx.scene,rig,opt.voice,opt.start,opt.strength)
        except Exception as error:
            self.report({'ERROR'},'语音分析失败。'+str(error))
            return {'CANCELLED'}
        self.report({'INFO'},'已写入口型，共 '+str(count)+' 帧')
        return {'FINISHED'}


class DASHAN_PT_bind(bpy.types.Panel):
    bl_idname='DASHAN_PT_bind'
    bl_label='其他角色 · 自动绑定'
    bl_category='猪大山 2D'
    bl_space_type='VIEW_3D'
    bl_region_type='UI'

    def draw(self,ctx):
        ui=self.layout
        cfg=ctx.scene.dashan
        ui.use_property_split=True
        ui.use_property_decorate=False
        ui.prop(cfg,'kind')
        if cfg.kind in ('AUTO','BIPED'):
            ui.prop(cfg,'neck',slider=True)
            ui.prop(cfg,'mouth_y',slider=True)
        ui.operator('dashan.autorig',text='绑定所选蜡笔或平面网格',icon='ARMATURE_DATA').image=False
        ui.prop(cfg,'png')
        if cfg.png:
            ui.prop(cfg,'density')
        ui.operator('dashan.autorig',text='导入透明 PNG 并绑定',icon='IMAGE_DATA').image=True
        rig=target(ctx)
        if rig and rig.get('auto2d_kind'):
            ui.label(text=rig.name,icon='BONE_DATA')
            ui.prop(cfg,'cycle')
            ui.prop(cfg,'speed')
            ui.operator('dashan.cycle')


class DASHAN_PT_voice(bpy.types.Panel):
    bl_idname='DASHAN_PT_voice'
    bl_label='语音驱动口型'
    bl_category='猪大山 2D'
    bl_space_type='VIEW_3D'
    bl_region_type='UI'

    def draw(self,ctx):
        ui=self.layout
        cfg=ctx.scene.dashan
        ui.use_property_split=True
        ui.use_property_decorate=False
        rig=target(ctx)
        ui.label(text=rig.name if rig else '请先选择角色',icon='ARMATURE_DATA')
        ui.prop(cfg,'voice')
        ui.prop(cfg,'start')
        ui.prop(cfg,'strength',slider=True)
        ui.operator('dashan.speech',icon='SOUND')
        ui.label(text='先套动作，再生成口型')


EXTRA=(DASHAN_OT_auto,DASHAN_OT_loop,DASHAN_OT_speech,DASHAN_PT_voice,DASHAN_PT_bind)
