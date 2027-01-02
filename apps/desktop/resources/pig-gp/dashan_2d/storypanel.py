# SPDX-License-Identifier: GPL-3.0-or-later
import bpy
from bpy.props import BoolProperty
from . import storyboard
from .performance import generate


class DASHAN_OT_story(bpy.types.Operator):
    bl_idname='dashan.story'
    bl_label='生成分镜排演'
    bl_description='创建一个独立双机位场景，嵌入台词、动作点和复听报告'
    bl_options={'REGISTER','UNDO'}
    example: BoolProperty(default=False,options={'SKIP_SAVE'})

    @classmethod
    def poll(cls,ctx):
        return ctx.mode=='OBJECT'

    def execute(self,ctx):
        p=ctx.scene.dashan
        try:
            plan=storyboard.example() if self.example else storyboard.read(bpy.path.abspath(p.board))
            wav=None if self.example or not p.voice else bpy.path.abspath(p.voice)
            qa=storyboard.review(plan,wav)
            path=p.board
            voice=p.voice
            scene=generate(ctx,plan,qa,wav,p.strength,p.speed)
            if not self.example:
                scene.dashan.board=path
                scene.dashan.voice=voice
        except Exception as err:
            self.report({'ERROR'},str(err)[:256])
            return {'CANCELLED'}
        self.report({'INFO'},'%d 镜，%d 处建议复听。详见文本编辑器中的「分镜与复听」。'%(len(plan['shots']),len(qa['listen'])))
        return {'FINISHED'}


class DASHAN_PT_story(bpy.types.Panel):
    bl_label='讲解片 · 双机位分镜'
    bl_category='猪大山 2D'
    bl_idname='DASHAN_PT_story'
    bl_space_type='VIEW_3D'
    bl_region_type='UI'

    def draw(self,ctx):
        ui=self.layout
        p=ctx.scene.dashan
        ui.operator('dashan.story',text='试做 8 镜开场',icon='PLAY').example=True
        ui.prop(p,'board')
        ui.prop(p,'voice')
        row=ui.row()
        row.enabled=bool(p.board)
        row.operator('dashan.story',text='导入分镜并检查人声',icon='ACTION').example=False
        if 'dashan_report' in ctx.scene:
            ui.label(text='%d 镜，复听 %d 处'%(ctx.scene['dashan_shots'],ctx.scene['dashan_review_count']))
            ui.label(text='文本编辑器 → '+ctx.scene['dashan_report'])
        ui.label(text='实录画面在剪辑器内独立叠加。')


STORY_CLASSES=(DASHAN_OT_story,DASHAN_PT_story)
