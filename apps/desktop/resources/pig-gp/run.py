# SPDX-License-Identifier: GPL-3.0-or-later
"""Private background worker for the editor. Writes an editable file first."""
import argparse
import json
from pathlib import Path
import sys
import bpy

if not bpy.app.background or '--' not in sys.argv:
    raise RuntimeError('Only for background generation')
if bpy.app.version<(5,3,0):
    raise RuntimeError('BLENDER_53_REQUIRED')
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import dashan_2d
from dashan_2d.scene import build,BACKGROUNDS
from dashan_2d.motion import LENGTH


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--motion',choices=LENGTH,default='SHOW')
    parser.add_argument('--speed',type=float,default=1.)
    parser.add_argument('--background',choices=[x[0] for x in BACKGROUNDS],default='MOUNTAIN')
    parser.add_argument('--render',action='store_true')
    parser.add_argument('--story',type=Path)
    parser.add_argument('--review',action='store_true')
    parser.add_argument('--voice',type=Path)
    parser.add_argument('--strength',type=float,default=1.)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    dest=args.out.resolve()
    dest.mkdir(exist_ok=True,parents=True)
    project=dest/'猪大山.blend'
    if project.exists() or (args.render and (dest/'frames').exists()):
        raise FileExistsError('请选择新的生成目录')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    dashan_2d.register()
    ctx=bpy.context
    if args.story:
        from dashan_2d import storyboard, performance
        plan=storyboard.read(args.story)
        qa=storyboard.review(plan,args.voice)
        (dest/'review.json').write_text(json.dumps(qa,ensure_ascii=False,indent=2),encoding='utf8')
        (dest/'分镜与复听.txt').write_text(storyboard.report(plan,qa),encoding='utf8')
        if args.review:
            print('DASHAN_REVIEW',len(qa['listen']),flush=True)
            return
        if qa.get('overrun'):
            raise ValueError('VOICE_EXCEEDS_STORY')
        s=performance.generate(ctx,plan,qa,args.voice,args.strength,args.speed,new=False)
        s.name=plan['title']
        if args.story.resolve().parent==dest:
            s.dashan.board='//'+args.story.name
        if args.voice and args.voice.resolve().parent==dest:
            s.dashan.voice='//'+args.voice.name
            s.sequence_editor.strips[0].sound.filepath=s.dashan.voice
    else:
        s,rig=build(ctx,args.motion,args.speed,args.background,new_scene=False)
        s.name='猪大山 · 线稿动画'
    if args.voice and not args.story:
        from dashan_2d.speech import drive
        if not .15<=args.strength<=2:
            raise ValueError('开口幅度超出范围')
        frames=drive(s,rig,str(args.voice.resolve()),1,args.strength)
        if args.motion=='TALK':
            s.frame_end=frames
        s.render.use_sequencer=False
        if args.voice.resolve().parent==dest:
            s.dashan.voice='//'+args.voice.name
            s.sequence_editor.strips[0].sound.filepath=s.dashan.voice
    ctx.preferences.filepaths.save_version=0
    if 'FINISHED' not in bpy.ops.wm.save_as_mainfile(filepath=str(project),compress=True):
        raise RuntimeError('写入猪大山工程失败')
    if args.render:
        (dest/'frames').mkdir()
        s.render.filepath=str(dest/'frames'/'####')
        s.render.image_settings.compression=12
        if 'FINISHED' not in bpy.ops.render.render(animation=True):
            raise RuntimeError('猪大山动画渲染中断')
    print('DASHAN_READY',s.frame_end,flush=True)


main()
