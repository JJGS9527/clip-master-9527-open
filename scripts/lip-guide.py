"""Measure a time-aligned guide video into manual lip keyframes. No guide pixels in the project."""
import argparse, json, struct
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('guide', type=Path)
parser.add_argument('mesh', type=Path)
parser.add_argument('out', type=Path)
args = parser.parse_args()
data = args.mesh.read_bytes()
size = struct.unpack_from('<I', data, 8)[0]
h = json.loads(data[12:12 + size])
assert h['points'] == 478
dimensions = np.array([h['w'], h['h']])
pts = np.frombuffer(data, '<i2', h['count'] * 956, 12 + ((size + 3) // 4) * 4)
source = pts.reshape(-1, 478, 2) * dimensions / h['scale']
opts = ort.SessionOptions()
opts.intra_op_num_threads = 2
model = root / 'apps/desktop/resources/mg/models/facemesh/face_landmarks_478.onnx'
net = ort.InferenceSession(str(model), sess_options=opts, providers=['CPUExecutionProvider'])
cap = cv2.VideoCapture(str(args.guide))
assert cap.isOpened()
fps = cap.get(cv2.CAP_PROP_FPS)
count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
times = np.array(h['times'])
n = np.searchsorted(times, count / fps - .00001)
if not (0 < n <= len(source) and abs(h['fps'] - 30) < .01):
    raise ValueError('需要已定位的 30 fps 原片')
cuts = np.array(h.get('cuts', []))

def measure(p):
    def dist(i, j):
        return np.linalg.norm(p[i] - p[j])
    width = dist(78, 308)
    return np.array([dist(13, 14) / width, width / dist(234, 454)])

motion = []
idx = []
for k in range(count):
    ok, frame = cap.read()
    if not ok:
        raise ValueError(f'参考片缺少第 {k} 帧')
    i = int(np.argmin(np.abs(times[:n] - k / fps)))
    p = source[i]
    side = np.max(np.ptp(p, axis=0)) * 1.48
    center = (p.min(0) + p.max(0)) / 2
    matrix = np.c_[np.eye(2) * (side / 256), center - side / 2]
    matrix *= (np.array(frame.shape[1::-1]) / dimensions)[:, None]
    chip = cv2.warpAffine(frame, matrix, (256, 256), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
    raw, score, _ = net.run(None, {'input_12': cv2.cvtColor(chip, cv2.COLOR_BGR2RGB).astype('float32')[None] / 255})
    ref = raw.reshape(478, 3)[:, :2] * side / 256 + center - side / 2
    if score.item() < 0 or np.linalg.norm(ref[33] - p[33]) > side * .12:
        raise ValueError(f'第 {k} 帧没有对齐，参考片必须来自同一镜头')
    idx.append(i)
    motion.append(measure(ref))
cap.release()
idx, motion = np.array(idx), np.array(motion)
values = np.zeros((n, 2))
for shot in range(len(cuts) + 1):
    mask = np.searchsorted(cuts, idx, side='right') == shot
    dest = np.where(np.searchsorted(cuts, np.arange(n), side='right') == shot)[0]
    if not dest.size:
        continue
    if not mask.any():
        raise ValueError('参考视频缺少镜头')
    # Interpolate mouth movement within a shot, never the photographed skin.
    for axis in range(2):
        values[dest, axis] = np.interp(times[dest], np.where(mask)[0] / fps, motion[mask, axis])

gap, width = values.T
orig = np.array([measure(p) for p in source[:n]])
opening = np.clip((gap - .017) * 1.08 / .41, 0, 1)
opening[gap < .052] = 0
rounding = np.clip((orig[:, 1] / width - 1) / .165, -1, 1)
def track(items):
    return [dict(frame=i, value=round(float(v), 5), ease='linear') for i, v in enumerate(items)]
args.out.write_text(json.dumps(dict(opening=track(opening), rounding=track(rounding))), 'utf-8')
print(f'{count} guide frames -> {n} editable frames. Aperture p10, p50, p90', np.percentile(gap, [10, 50, 90]))
