"""面板和操作。三维视图侧栏（N）→「播客球」。"""

import os

import bpy
from bpy.props import BoolProperty, EnumProperty, FloatProperty, IntProperty, StringProperty
from bpy.types import Operator, Panel, PropertyGroup

from . import characters, demo, emotes, face, motion, podcast, studio
from .characters import all_roots, audio_path, find_root, parts
from .expressions import EXPRESSIONS, expression_items
from .props import COLOR_PROPS, FACE_PROPS, GROUP_LABELS, STYLE_KEYS, ensure_face_props

CAT = '播客球'


_PRESET_ITEMS = [(k, v['name'], '颜色 %s，默认表情：%s' % (v['color'], EXPRESSIONS[v['expr']][0]))
                 for k, v in characters.CHARACTERS.items()]


def _action_items():
    return [(k, v[0], v[1]) for k, v in motion.ACTIONS.items()]


def selected_roots(context):
    seen = []
    for o in (context.selected_objects or []):
        r = find_root(o)
        if r is not None and r not in seen:
            seen.append(r)
    if not seen and context.active_object is not None:
        r = find_root(context.active_object)
        if r is not None:
            seen.append(r)
    return seen


def _fps(scene):
    return scene.render.fps / scene.render.fps_base


class PBSettings(PropertyGroup):
    preset: EnumProperty(name='角色', items=_PRESET_ITEMS)
    size: FloatProperty(name='大小', default=1.0, min=0.2, max=5.0)
    keyframe: BoolProperty(name='打关键帧', default=True, description='换表情时在当前帧打关键帧（关掉就只改当前样子）')
    transition: IntProperty(name='过渡帧数', default=6, min=0, max=60, description='从上一个表情变过来用几帧')
    action_len: IntProperty(name='时长（帧）', default=0, min=0, max=600, description='0 = 用这个动作的默认时长')
    action_strength: FloatProperty(name='强度', default=1.0, min=-3.0, max=3.0, description='幅度倍数；滑入、转圈取负数换方向')
    action_count: IntProperty(name='次数', default=2, min=1, max=12, description='点头 / 摇头 / 连跳的次数')
    advance: BoolProperty(name='做完跳到动作结尾', default=True, description='加完动作把时间线移到动作结束，方便接着加下一个')
    emote_len: IntProperty(name='停留帧数', default=40, min=14, max=600)
    emote_size: FloatProperty(name='贴纸大小', default=0.42, min=0.1, max=2.0)
    emote_spot: EnumProperty(name='位置', items=[('AUTO', '自动', '按贴纸默认位置'), ('left', '左上', ''),
                                                ('right', '右上', ''), ('top', '头顶', '')], default='AUTO')
    blink_min: FloatProperty(name='眨眼间隔 最短（秒）', default=2.2, min=0.5, max=20)
    blink_max: FloatProperty(name='最长（秒）', default=5.0, min=0.5, max=30)
    idle_strength: FloatProperty(name='待机幅度', default=1.0, min=0.0, max=4.0)
    idle_breath: FloatProperty(name='呼吸周期（秒）', default=3.2, min=0.5, max=10.0)
    audio_start: IntProperty(name='配音起始帧', default=1)
    lip_gain: FloatProperty(name='张嘴灵敏度', default=1.0, min=0.2, max=3.0)
    lip_bounce: FloatProperty(name='说话弹动', default=1.0, min=0.0, max=3.0)
    look: BoolProperty(name='大家看向说话人', default=True)
    cuts: BoolProperty(name='按说话人自动切机位', default=True)
    min_shot: FloatProperty(name='最短镜头（秒）', default=1.5, min=0.3, max=10.0)
    auto_blink: BoolProperty(name='自动眨眼', default=True)
    auto_idle: BoolProperty(name='待机呼吸摆动', default=True)
    show_layout: BoolProperty(name='五官布局', default=False)
    show_eye: BoolProperty(name='眼睛', default=False)
    show_pupil: BoolProperty(name='瞳孔', default=False)
    show_brow: BoolProperty(name='眉毛', default=False)
    show_mouth: BoolProperty(name='嘴巴', default=False)
    show_blush: BoolProperty(name='腮红', default=False)
    show_deco: BoolProperty(name='眼镜 / 表面', default=False)
    show_live: BoolProperty(name='动态通道', default=False)
    show_color: BoolProperty(name='颜色', default=False)


# ---------------------------------------------------------------- 操作

class PB_OT_build_studio(Operator):
    bl_idname = 'pb.build_studio'
    bl_label = '搭建白色摄影棚'
    bl_description = '白底白地面、柔光投影、正面全景机位，渲染设为 EEVEE 1920×1080'
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        studio.build_studio(context, focus=(0.0, 0.45, 1.4), distance=13.0, height=2.9, lens=55)
        return {'FINISHED'}


class PB_OT_add_character(Operator):
    bl_idname = 'pb.add_character'
    bl_label = '添加角色'
    bl_description = '在 3D 游标处添加一个表情球角色'
    bl_options = {'REGISTER', 'UNDO'}

    preset: EnumProperty(name='角色', items=_PRESET_ITEMS)
    size: FloatProperty(name='大小', default=1.0, min=0.2, max=5.0)

    def invoke(self, context, event):
        st = context.scene.pb
        self.preset = st.preset
        self.size = st.size
        return self.execute(context)

    def execute(self, context):
        loc = tuple(context.scene.cursor.location)
        root = characters.create_character(context, self.preset, location=loc, size=self.size)
        for o in context.selected_objects:
            o.select_set(False)
        root.select_set(True)
        context.view_layer.objects.active = root
        return {'FINISHED'}


class PB_OT_add_reference(Operator):
    bl_idname = 'pb.add_reference'
    bl_label = '添加参考图五个角色'
    bl_description = '黄 红 蓝 在前排，绿 紫 叠在后排，各自带参考图里的表情；没有摄影棚会一起搭好'
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        if bpy.data.objects.get('PB 全景机位') is None:
            studio.build_studio(context, focus=(0.0, 0.45, 1.4), distance=13.0, height=2.9, lens=55)
        characters.create_reference_lineup(context)
        return {'FINISHED'}


class PB_OT_demo(Operator):
    bl_idname = 'pb.demo'
    bl_label = '一键演示（10 秒）'
    bl_description = '新建一段演示：五个角色依次弹出，换表情、做动作、冒情绪贴纸'
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        demo.build_demo(context, fps=int(_fps(context.scene)) or 30)
        self.report({'INFO'}, '演示已生成：按空格播放，F12 渲染当前帧')
        return {'FINISHED'}


class PB_OT_set_expression(Operator):
    bl_idname = 'pb.set_expression'
    bl_label = '换表情'
    bl_description = '给选中的角色换表情'
    bl_options = {'REGISTER', 'UNDO'}

    expr: EnumProperty(name='表情', items=expression_items())

    @classmethod
    def description(cls, context, props):
        e = EXPRESSIONS.get(props.expr)
        return '%s：%s' % (e[0], e[1]) if e else cls.bl_description

    def execute(self, context):
        st = context.scene.pb
        roots = selected_roots(context)
        if not roots:
            self.report({'WARNING'}, '先选中一个角色')
            return {'CANCELLED'}
        f = context.scene.frame_current
        for r in roots:
            _r, _b, ball = parts(r)
            motion.apply_expression(ball, self.expr, frame=f if st.keyframe else None,
                                    transition=st.transition, keyframe=st.keyframe)
            ball.update_tag()
        return {'FINISHED'}


class PB_OT_key_face(Operator):
    bl_idname = 'pb.key_face'
    bl_label = '给当前表情打关键帧'
    bl_description = '把选中角色现在的全部表情参数在当前帧记下来（手动调完滑条后用）'
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        for r in selected_roots(context):
            motion.key_face(parts(r)[2], context.scene.frame_current)
        return {'FINISHED'}


class PB_OT_reset_props(Operator):
    bl_idname = 'pb.reset_props'
    bl_label = '恢复这组默认值'
    bl_options = {'REGISTER', 'UNDO'}

    group: StringProperty()

    def execute(self, context):
        for r in selected_roots(context):
            ball = parts(r)[2]
            for p in FACE_PROPS:
                if p[5] == self.group:
                    ball[p[0]] = float(p[1])
            ball.update_tag()
        return {'FINISHED'}


class PB_OT_action(Operator):
    bl_idname = 'pb.action'
    bl_label = 'MG 动作'
    bl_description = '在当前帧给选中的角色加一个动作'
    bl_options = {'REGISTER', 'UNDO'}

    action: EnumProperty(name='动作', items=_action_items())

    @classmethod
    def description(cls, context, props):
        a = motion.ACTIONS.get(props.action)
        return '%s：%s' % (a[0], a[1]) if a else cls.bl_description

    def execute(self, context):
        st = context.scene.pb
        roots = selected_roots(context)
        if not roots:
            self.report({'WARNING'}, '先选中一个角色')
            return {'CANCELLED'}
        f = context.scene.frame_current
        end = f
        for r in roots:
            e = motion.run_action(r, self.action, f, length=st.action_len or None,
                                  strength=st.action_strength, count=st.action_count)
            end = max(end, e or f)
        if st.advance:
            context.scene.frame_set(int(end))
        return {'FINISHED'}


class PB_OT_clear_motion(Operator):
    bl_idname = 'pb.clear_motion'
    bl_label = '清除 MG 动作'
    bl_description = '删掉选中角色身体和球的位移 / 旋转 / 缩放关键帧（表情、对口型、待机保留）'
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        for r in selected_roots(context):
            motion.clear_motion(r)
        return {'FINISHED'}


class PB_OT_blink(Operator):
    bl_idname = 'pb.auto_blink'
    bl_label = '自动眨眼'
    bl_description = '在场景帧范围内给选中角色随机排眨眼（会替换这段里原来的眨眼）'
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        sc = context.scene
        st = sc.pb
        n = 0
        for i, r in enumerate(selected_roots(context)):
            n += motion.auto_blink(parts(r)[2], sc.frame_start, sc.frame_end, fps=_fps(sc),
                                   gap=(st.blink_min, max(st.blink_max, st.blink_min)), seed=i + 1)
        self.report({'INFO'}, '共排了 %d 次眨眼' % n)
        return {'FINISHED'}


class PB_OT_idle(Operator):
    bl_idname = 'pb.idle'
    bl_label = '待机呼吸摆动'
    bl_options = {'REGISTER', 'UNDO'}

    enable: BoolProperty(default=True)

    def execute(self, context):
        st = context.scene.pb
        for r in selected_roots(context):
            motion.set_idle(r, self.enable, strength=st.idle_strength, breath_sec=st.idle_breath, fps=_fps(context.scene))
        return {'FINISHED'}


class PB_OT_emote(Operator):
    bl_idname = 'pb.emote'
    bl_label = '弹出情绪贴纸'
    bl_description = '在当前帧让选中角色头边弹出一个情绪贴纸'
    bl_options = {'REGISTER', 'UNDO'}

    kind: EnumProperty(name='贴纸', items=emotes.emote_items())

    @classmethod
    def description(cls, context, props):
        e = emotes.EMOTES.get(props.kind)
        return '%s：%s' % (e[0], e[1]) if e else cls.bl_description

    def execute(self, context):
        st = context.scene.pb
        roots = selected_roots(context)
        if not roots:
            self.report({'WARNING'}, '先选中一个角色')
            return {'CANCELLED'}
        spot = None if st.emote_spot == 'AUTO' else st.emote_spot
        for r in roots:
            emotes.pop_emote(context, r, self.kind, context.scene.frame_current, length=st.emote_len,
                             size=st.emote_size, spot=spot)
        return {'FINISHED'}


class PB_OT_lipsync(Operator):
    bl_idname = 'pb.lipsync'
    bl_label = '按配音对口型'
    bl_description = '读取选中角色的配音文件，逐帧生成张嘴 / 圆嘴和说话弹动，并把配音放进视频序列'
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        sc = context.scene
        st = sc.pb
        done = 0
        for i, r in enumerate(selected_roots(context)):
            path = audio_path(r)
            if not path or not os.path.exists(bpy.path.abspath(path)):
                self.report({'WARNING'}, '%s 没有配音文件' % r.get('pb_name', r.name))
                continue
            try:
                o, segs = podcast.lipsync(r, path, st.audio_start, _fps(sc), gain=st.lip_gain, bounce=st.lip_bounce)
            except Exception as ex:  # 读不了的格式
                self.report({'ERROR'}, '读取配音失败：%s' % ex)
                continue
            podcast.add_sound_strip(sc, r, path, st.audio_start, i + 1)
            sc.frame_end = max(sc.frame_end, st.audio_start + len(o))
            done += 1
        if done:
            self.report({'INFO'}, '已对 %d 个角色生成口型' % done)
        return {'FINISHED'} if done else {'CANCELLED'}


class PB_OT_conversation(Operator):
    bl_idname = 'pb.conversation'
    bl_label = '一键生成播客对话'
    bl_description = '场景里所有填了配音的角色：对口型、谁说话大家看谁、按说话人切近景 / 全景，并排好眨眼和待机'
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        sc = context.scene
        st = sc.pb
        roots = all_roots(sc)
        if not any(audio_path(r) for r in roots):
            self.report({'WARNING'}, '先在下面给角色填配音文件')
            return {'CANCELLED'}
        try:
            res = podcast.build_conversation(context, roots, start=st.audio_start, look=st.look, cuts=st.cuts,
                                             blink=st.auto_blink, idle=st.auto_idle, gain=st.lip_gain,
                                             bounce=st.lip_bounce, min_shot=st.min_shot)
        except Exception as ex:
            self.report({'ERROR'}, '生成失败：%s' % ex)
            return {'CANCELLED'}
        if not res:
            self.report({'WARNING'}, '配音文件读不出声音')
            return {'CANCELLED'}
        self.report({'INFO'}, '对话已生成：%d 段发言，到第 %d 帧' % (len(res['turns']), res['end']))
        return {'FINISHED'}


class PB_OT_rebuild_material(Operator):
    bl_idname = 'pb.rebuild_material'
    bl_label = '重建表情材质'
    bl_description = '材质被改坏时用：重新生成表情节点组和球材质（参数都在物体上，不会丢）'
    bl_options = {'REGISTER', 'UNDO'}

    def execute(self, context):
        for name in (face.FACE_GROUP,):
            ng = bpy.data.node_groups.get(name)
            if ng is not None:
                ng['pb_version'] = -1
        mat = bpy.data.materials.get(face.BALL_MAT)
        if mat is not None:
            mat['pb_version'] = -1
        face.ball_material()
        for r in all_roots(context.scene):
            ensure_face_props(parts(r)[2])
        return {'FINISHED'}


# ---------------------------------------------------------------- 面板

class _Base:
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = CAT


def _active(context):
    ob = context.active_object
    r = find_root(ob) if ob else None
    return parts(r) if r else (None, None, None)


class PB_PT_main(_Base, Panel):
    bl_label = '播客表情球'

    def draw(self, context):
        st = context.scene.pb
        col = self.layout.column(align=True)
        col.operator('pb.demo', icon='PLAY')
        col.operator('pb.add_reference', icon='COMMUNITY')
        col.operator('pb.build_studio', icon='LIGHT_AREA')
        box = self.layout.box()
        row = box.row(align=True)
        row.prop(st, 'preset', text='')
        row.prop(st, 'size', text='大小')
        box.operator('pb.add_character', icon='ADD')
        root, body, ball = _active(context)
        if root is None:
            box.label(text='选中一个角色后可以调表情和动作', icon='INFO')
            return
        box.label(text='当前角色：%s' % root.get('pb_name', root.name), icon='OBJECT_DATA')
        box.prop(ball, '["pb_color"]', text='球体颜色')
        if 'pb_breath' in ball:
            box.prop(ball, '["pb_breath"]', text='鼓腮', slider=True)
            rig = next((o for o in ball.children if '眼镜总控' in o.name), None)
            if rig:
                box.label(text='立体眼镜 · 独立网格')
                box.prop(rig, 'location', text='位置')
                box.prop(rig, 'rotation_euler', text='角度')
                box.prop(rig, 'scale', text='尺寸')


class PB_PT_expression(_Base, Panel):
    bl_label = '表情'
    bl_parent_id = 'PB_PT_main'

    def draw(self, context):
        st = context.scene.pb
        lay = self.layout
        row = lay.row(align=True)
        row.prop(st, 'keyframe')
        sub = row.row(align=True)
        sub.active = st.keyframe
        sub.prop(st, 'transition')
        grid = lay.grid_flow(row_major=True, columns=3, even_columns=True, align=True)
        for k, (name, desc, _v) in EXPRESSIONS.items():
            grid.operator('pb.set_expression', text=name).expr = k
        lay.operator('pb.key_face', icon='KEY_HLT')


def _draw_group(lay, st, ball, group, flag):
    box = lay.box()
    row = box.row()
    open_ = getattr(st, flag)
    row.prop(st, flag, icon='TRIA_DOWN' if open_ else 'TRIA_RIGHT', emboss=False)
    if not open_:
        return
    row.operator('pb.reset_props', text='', icon='LOOP_BACK').group = group
    col = box.column(align=True)
    for key, default, lo, hi, label, g, sub in FACE_PROPS:
        if 'pb_breath' in ball and (key.startswith('pb_glasses') or key in ('pb_brow_arch','pb_brow_len','pb_brow_thick')):
            continue
        if g != group or key not in ball.keys():
            continue
        text = label + ('（长相）' if key in STYLE_KEYS else '')
        col.prop(ball, '["%s"]' % key, text=text, slider=True)


class PB_PT_face_params(_Base, Panel):
    bl_label = '五官参数（每项都能打关键帧）'
    bl_parent_id = 'PB_PT_main'
    bl_options = {'DEFAULT_CLOSED'}

    @classmethod
    def poll(cls, context):
        return _active(context)[2] is not None

    def draw(self, context):
        st = context.scene.pb
        ball = _active(context)[2]
        lay = self.layout
        lay.label(text='鼠标停在滑条上按 I 打关键帧；左右指画面左右', icon='INFO')
        for group, flag in (('eye', 'show_eye'), ('pupil', 'show_pupil'), ('brow', 'show_brow'),
                            ('mouth', 'show_mouth'), ('blush', 'show_blush'), ('deco', 'show_deco'),
                            ('layout', 'show_layout'), ('live', 'show_live')):
            _draw_group(lay, st, ball, group, flag)
        box = lay.box()
        row = box.row()
        row.prop(st, 'show_color', icon='TRIA_DOWN' if st.show_color else 'TRIA_RIGHT', emboss=False)
        if st.show_color:
            col = box.column(align=True)
            for key, hexv, label in COLOR_PROPS:
                if key in ball.keys():
                    col.prop(ball, '["%s"]' % key, text=label)
        lay.operator('pb.rebuild_material', icon='FILE_REFRESH')


class PB_PT_motion(_Base, Panel):
    bl_label = 'MG 动作'
    bl_parent_id = 'PB_PT_main'

    def draw(self, context):
        st = context.scene.pb
        lay = self.layout
        col = lay.column(align=True)
        row = col.row(align=True)
        row.prop(st, 'action_len')
        row.prop(st, 'action_strength')
        row = col.row(align=True)
        row.prop(st, 'action_count')
        row.prop(st, 'advance', text='跳到结尾')
        grid = lay.grid_flow(row_major=True, columns=3, even_columns=True, align=True)
        for k, v in motion.ACTIONS.items():
            grid.operator('pb.action', text=v[0]).action = k
        lay.operator('pb.clear_motion', icon='TRASH')
        box = lay.box()
        box.label(text='自动')
        row = box.row(align=True)
        row.prop(st, 'blink_min', text='眨眼间隔')
        row.prop(st, 'blink_max', text='到')
        box.operator('pb.auto_blink', icon='HIDE_OFF')
        row = box.row(align=True)
        row.prop(st, 'idle_strength')
        row.prop(st, 'idle_breath')
        row = box.row(align=True)
        row.operator('pb.idle', text='打开待机', icon='PLAY').enable = True
        row.operator('pb.idle', text='关掉待机', icon='PAUSE').enable = False


class PB_PT_emote(_Base, Panel):
    bl_label = '情绪贴纸'
    bl_parent_id = 'PB_PT_main'

    def draw(self, context):
        st = context.scene.pb
        lay = self.layout
        row = lay.row(align=True)
        row.prop(st, 'emote_len')
        row.prop(st, 'emote_size')
        lay.prop(st, 'emote_spot', expand=True)
        grid = lay.grid_flow(row_major=True, columns=3, even_columns=True, align=True)
        for k, v in emotes.EMOTES.items():
            grid.operator('pb.emote', text=v[0]).kind = k
        ob = context.active_object
        if ob is not None and ob.get('pb_role') == 'emote':
            box = lay.box()
            box.label(text='选中的贴纸：' + ob.name)
            box.prop(ob, '["pb_fill"]', text='填充颜色')
            box.prop(ob, '["pb_line"]', text='描边颜色')
            box.prop(ob, '["pb_line_w"]', text='描边粗细')


class PB_PT_podcast(_Base, Panel):
    bl_label = '播客 / 对口型'
    bl_parent_id = 'PB_PT_main'

    def draw(self, context):
        sc = context.scene
        st = sc.pb
        lay = self.layout
        roots = sorted(all_roots(sc), key=lambda r: r.matrix_world.translation.x)
        if not roots:
            lay.label(text='场景里还没有角色', icon='INFO')
        col = lay.column(align=True)
        for r in roots:
            row = col.row(align=True)
            row.label(text=r.get('pb_name', r.name))
            row.prop(r, 'pb_audio', text='')
        col = lay.column(align=True)
        col.prop(st, 'audio_start')
        col.prop(st, 'lip_gain')
        col.prop(st, 'lip_bounce')
        lay.operator('pb.lipsync', icon='SPEAKER')
        box = lay.box()
        box.prop(st, 'look')
        row = box.row(align=True)
        row.prop(st, 'cuts')
        sub = row.row()
        sub.active = st.cuts
        sub.prop(st, 'min_shot', text='最短')
        row = box.row(align=True)
        row.prop(st, 'auto_blink')
        row.prop(st, 'auto_idle')
        box.operator('pb.conversation', icon='OUTLINER_OB_SPEAKER')


CLASSES = (
    PBSettings,
    PB_OT_build_studio, PB_OT_add_character, PB_OT_add_reference, PB_OT_demo,
    PB_OT_set_expression, PB_OT_key_face, PB_OT_reset_props,
    PB_OT_action, PB_OT_clear_motion, PB_OT_blink, PB_OT_idle,
    PB_OT_emote, PB_OT_lipsync, PB_OT_conversation, PB_OT_rebuild_material,
    PB_PT_main, PB_PT_expression, PB_PT_face_params, PB_PT_motion, PB_PT_emote, PB_PT_podcast,
)


def _add_menu(self, context):
    self.layout.operator('pb.add_character', text='表情球角色', icon='MESH_UVSPHERE')


def register():
    for c in CLASSES:
        bpy.utils.register_class(c)
    bpy.types.Scene.pb = bpy.props.PointerProperty(type=PBSettings)
    bpy.types.Object.pb_audio = StringProperty(name='配音', subtype='FILE_PATH',
                                               description='这个角色的配音文件（wav / mp3 / m4a …）')
    bpy.types.VIEW3D_MT_add.append(_add_menu)


def unregister():
    bpy.types.VIEW3D_MT_add.remove(_add_menu)
    del bpy.types.Object.pb_audio
    del bpy.types.Scene.pb
    for c in reversed(CLASSES):
        bpy.utils.unregister_class(c)
