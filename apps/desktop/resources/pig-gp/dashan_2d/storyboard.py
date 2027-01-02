# SPDX-License-Identifier: GPL-3.0-or-later
"""JSON data only. No path, expression, or script in a storyboard is executed."""
import json
from pathlib import Path
from .voicecheck import check_file

ROLES = ('hook', 'promise', 'proof', 'question', 'step', 'compare', 'playback', 'outro')
FORMATS = ('orange43', 'orange169', 'alpha')


def text(value, limit=160):
    if not isinstance(value, str) or len(value)>limit or any(ord(c)<32 and c!='\n' for c in value):
        raise ValueError('分镜文字有误，请检查长度和换行')
    return value.strip()


def read(path):
    p = Path(path)
    if p.suffix.lower() != '.json' or not p.is_file() or p.stat().st_size > 2*1024*1024:
        raise ValueError('请选择不超过 2 MB 的分镜 JSON')
    try:
        return validate(json.loads(p.read_text(encoding='utf-8-sig')))
    except (UnicodeError, json.JSONDecodeError, RecursionError) as e:
        raise ValueError('无法读取分镜 JSON，请检查格式') from e


def validate(src):
    if not isinstance(src, dict) or src.get('schema') != 'dashan.storyboard/1' or src.get('fps') != 24:
        raise ValueError('需要 24 帧的猪大山分镜 v1')
    purpose = src.get('purpose','tutorial')
    if purpose not in ('tutorial','showcase'):
        raise ValueError('请选择操作教程或功能介绍')
    rows = src.get('shots')
    if not isinstance(rows,list) or not 1<=len(rows)<=180 or src.get('format') not in FORMATS:
        raise ValueError('需要 1 至 180 镜，请检查画幅')
    n = 0
    shots = []
    for i, row in enumerate(rows, 1):
        if not isinstance(row,dict) or row.get('role') not in ROLES or row.get('view') not in ('front','walk','clear'):
            raise ValueError('请检查第 %d 镜的职责与机位'%i)
        frames = row.get('frames')
        if type(frames) is not int or not 12<=frames<=14400 or n+frames>14400:
            raise ValueError('请检查第 %d 镜帧数，总时长不超过 10 分钟'%i)
        clean = {k:text(row.get(k,''),size) for k,size in
                 [('title',64),('script',1000),('keyword',36),('source',160),('focus',160)]}
        if type(row.get('example',False)) is not bool:
            raise ValueError('请检查第 %d 镜的案例标记'%i)
        clean.update(role=row['role'],view=row['view'],frames=frames,start=n,
                     example=row.get('example',False),feature=text(row.get('feature',''),40))
        if 'walkAt' in row:
            cut=row['walkAt']
            if clean['view']!='front' or type(cut) is not int or not 0<cut<frames:
                raise ValueError('第 %d 镜转向帧须在正面镜头内'%i)
            clean['walkAt']=cut
        cues = row.get('cues',[])
        if not isinstance(cues,list) or len(cues)>8:
            raise ValueError('每镜最多 8 个动作点')
        clean['cues'] = []
        for cue in cues:
            if not isinstance(cue,dict) or type(cue.get('frame')) is not int:
                raise ValueError('请检查第 %d 镜动作点'%i)
            if not n <= cue['frame'] < n+frames:
                raise ValueError('第 %d 镜动作点越界，修改时长后请重新生成分镜'%i)
            clean['cues'].append({'frame':cue['frame'],'text':text(cue.get('text',''),60)})
        shots.append(clean)
        n += frames
    if src.get('frames',n) != n:
        raise ValueError('总帧数与逐镜帧数不符')
    examples = sum(r['frames'] for r in shots if r['example'])
    topics = list(dict.fromkeys(r['feature'] for r in shots if r['feature'] and not r['example']))
    proofs = sum(1 for r in shots if r['role']=='proof' and r['source'] and not r['example'])
    coverage = dict(features=topics,exampleFrames=examples,examplePercent=(2*examples*10000+n)//(2*n)/100,proofShots=proofs)
    return dict(schema=src['schema'],fps=24,frames=n,format=src['format'],title=text(src.get('title','讲解片'),80),
                purpose=purpose,coverage=coverage,shots=shots)


def example():
    rows = [
        ('hook','front',138,'大山挥手','朋友们，我是猪大山。剪辑高手开源啦！','开源啦'),
        ('promise','front',126,'开场承诺','你可以自己剪，也可以请助手搭把手。','一起剪'),
        ('proof','clear',144,'项目主页','这是开源项目，在发行页下载。','项目主页'),
        ('proof','walk',184,'视频效果','我往旁边走，你看这里有多少种效果。','视频效果'),
        ('step','front',164,'原生 AI 剪辑','在对话框说出需求，改动落在时间线上。','AI 剪辑'),
        ('proof','walk',188,'封面预设','再从喜欢的封面预设开始，换图，改标题。','封面预设'),
        ('compare','clear',76,'案例 · 同帧对照','同一帧，字幕提前了。','只改字幕'),
        ('outro','front',108,'结尾提问','下次想先看哪个功能？','下条片见')]
    shots = []
    cursor = 0
    for role,view,frames,title,script,keyword in rows:
        moments = [] if view == 'clear' else [{'frame':cursor+int(frames*(.74 if role=='hook' else .38)), 'text':keyword}]
        shots.append(dict(role=role,view=view,frames=frames,title=title,script=script,keyword=keyword,cues=moments,
                          feature=title if len(shots) in (3,4,5) else '', example=role=='compare'))
        cursor += frames
    return validate(dict(schema='dashan.storyboard/1',fps=24,purpose='showcase',title='猪大山 · 功能介绍练习',format='orange43',shots=shots))


def review(plan, filename=None):
    if not filename:
        return {'voicedShots': 0, 'listen': [], 'rows': [], 'method': '未附干声。静音排演，请在锁定对白后重算口型。'}
    return check_file(filename, plan)


def report(plan, qa):
    lines = [plan['title'], '24 帧/秒　%.2f 秒　%d 镜'%(plan['frames']/24,len(plan['shots'])),
             '分镜首帧从 1 开始。画面留空处放自录窗口。请核对隐私和同一帧的操作前后。', '',
             '对白复核', qa['method'], '需复听的镜头　'+('、'.join(map(str,qa['listen'])) or '未标记'),
             '固定同一条参考声线。异常处先重录，再检查专名、数字和否定词。锁定对白后更新口型。', '']
    if plan.get('purpose')=='showcase':
        m=plan['coverage']
        lines.extend(['功能介绍　'+('、'.join(m['features']) or '未标注功能'),
                      '案例用时 %.2f 秒，占全片 %.2f%%，已标注来源的实机镜头 %d 个'%(m['exampleFrames']/24,m['examplePercent'],m['proofShots'])])
        if m['exampleFrames']*10>plan['frames']:
            lines.append('案例超过全片 10%，建议压缩为一次操作和一次对照。')
        if not m['proofShots']:
            lines.append('请为实机镜头补上来源。功能数量以当前版本目录和界面为准。')
        lines.append('')
    checks = {r['shot']:r for r in qa['rows']}
    for i,shot in enumerate(plan['shots'],1):
        lines.append('%02d　f%d–%d　%s　%s'%(i,shot['start']+1,shot['start']+shot['frames'],shot['view'],shot['title']))
        if shot['example']:
            lines.append('  案例镜头')
        if 'walkAt' in shot:
            lines.append('  f%d　切到朝左行走'%(shot['start']+shot['walkAt']+1))
        for key,label in [('feature','功能'),('script','台词'),('source','素材'),('focus','焦点'),('keyword','关键词')]:
            if shot[key]:
                lines.append('  '+label+'　'+shot[key])
        for cue in shot['cues']:
            lines.append('  f%d　%s'%(cue['frame']+1,cue['text']))
        if i in checks:
            row = checks[i]
            lines.append('  音高 %s Hz　音量 %s dBFS　%s'%(row.get('medianHz','—'),row.get('rmsDb','—'),'，'.join(row['flags'])))
        lines.append('')
    return '\n'.join(lines)
