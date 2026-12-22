"""Run with python scripts/review-visual-projects.py <QA folder>. ffprobe must be on PATH."""
from pathlib import Path
import hashlib
import json
import subprocess
import sys
import cv2
import numpy as np


def inspect_project(project):
    data = json.loads(project.read_text(encoding='utf-8-sig'))
    suffix = '.jjgs9527' if project.name.lower().endswith('.jjgs9527') else '.kbproj.json'
    movie = project.with_name(project.name[:-len(suffix)] + '.mp4')
    streams = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams', '-of', 'json', movie]))['streams']
    sound = any(s['codec_type'] == 'audio' for s in streams)
    vid = next(s for s in streams if s['codec_type'] == 'video')
    capture = cv2.VideoCapture(str(movie))
    total, still, black, last = 0, 0, 0, None
    deltas = []
    while True:
        ok, frame = capture.read()
        if not ok:
            break
        shot = cv2.resize(frame, (160, 160), interpolation=cv2.INTER_AREA)
        if total % 60 == 0:
            deltas.append(0.)
        if last is not None:
            delta = float(cv2.absdiff(last, shot).mean())
            if total % 60:
                deltas[-1] += delta
            still += int(delta == 0.)
        black += int(shot.mean() < 4)
        last = shot
        total += 1
    capture.release()
    clips = next(t for t in data['timelines'] if t['id'] == data['activeTimelineId'])['clips']
    media = [a['path'] for a in data['assets'] if a['kind'] in ('audio', 'image', 'video')]
    errors = [p for p in media if not Path(p).is_file()]
    assert not errors, errors
    assert total and total == int(vid['nb_frames']) and not black, (movie, total, black)
    assert total == max(c['startFrame'] + c['outFrame'] - c['inFrame'] for c in clips), movie
    result = dict(file=movie.name, width=vid['width'], height=vid['height'], frames=total,
                  seconds=round(float(vid['duration']), 3), audio=sound, black=black,
                  identicalNeighborFrames=still, media=media, missing=errors,
                  sha256=hashlib.sha256(movie.read_bytes()).hexdigest())
    if movie.stem.startswith('十引擎'):
        result['changePer60Frames'] = [round(d, 4) for d in deltas]
        assert len(deltas) == 10 and min(deltas) > 0
    else:
        result['measured'] = [span for c in clips for span in c.get('faceSpans', []) if span.get('headMeasured')]
        assert sound and result['measured'], movie
    print(movie.name, total, result['seconds'], 'audio', sound, 'black', black, 'media', len(media))
    return result


if __name__ == '__main__':
    cv2.setNumThreads(1)
    folder = Path(sys.argv[1]).resolve()
    # 同目录若同时保留两种后缀，优先核对最新格式的工程。
    projects = {}
    for suffix in ('.kbproj.json', '.jjgs9527'):
        for project in folder.glob('*' + suffix):
            projects[project.name[:-len(suffix)]] = project
    results = [inspect_project(project) for project in sorted(projects.values())]
    if not results:
        raise SystemExit('No projects in this folder')
    (folder/'成片解码与工程引用.json').write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding='utf8')
