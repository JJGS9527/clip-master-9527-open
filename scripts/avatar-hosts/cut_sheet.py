"""
头像小窗主播（角色主播技能）的素材切图：把「卡通角色」目录里一张序列图切成对齐好的透明帧，并自动量出嘴型 / 眨眼 / 朝向 / 配色。

1. 量：前景（透明底用 alpha；带半透明底色的按底色的 alpha 往上抬）的连通块，按行聚类；去掉序号标签和行标题；
2. 抠：每格只留和角色连着的那一块，身子被切平的地方（切口）以下全透明；
3. 对齐：先按「头顶到切口」统一大小，再和第一帧做相位相关平移，切口贴格子底边；
4. 分析（不用手填）：
   - 眼睛 / 嘴的位置：所有帧逐像素的亮度方差，头部里变化最大的几块 —— 最下面那块是嘴，它上面的是眼睛；
   - 嘴张多大：和「嘴里暗色最少的那一帧」（闭嘴）比，嘴那块变了多少像素；
   - 眼睛睁多大：眼睛那块里的暗像素（瞳孔）有多少；眨眼帧 = 明显变少的那些；
   - 姿势一致：头部除去眼睛和嘴之外和参考帧差多少，差得多的（头歪了、换了表情）不用，免得一换帧整个人跳；
   - 朝向：眼睛 / 嘴在头的哪一侧（侧脸的角色五官挤在朝向那边）；
   - 配色：衣服的主色调 → 小窗底色，声音符号用橙色（衣服本身是橙黄色的就用蓝色）。
5. 输出：apps/desktop/src/renderer/src/assets/avatar-hosts/<id>/atlas.png + meta.json（渲染直接读，不用改代码），
   tmp-audit/avatar-hosts/<id>-check.png（每帧标了分类和分数，肉眼核对）。

用法：
  python scripts/avatar-hosts/cut_sheet.py <序列图.png> <id> --label 名字 --desc 一句话
  python scripts/avatar-hosts/cut_sheet.py --all          # 按 scripts/avatar-hosts/characters.json 全部重切
"""
import argparse
import colorsys
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ASSET_DIR = os.path.join(ROOT, 'apps', 'desktop', 'src', 'renderer', 'src', 'assets', 'avatar-hosts')
CHECK_DIR = os.path.join(ROOT, 'tmp-audit', 'avatar-hosts')


def i(v):
    return int(v)


# ── 1. 量 + 2. 抠 ────────────────────────────────────────────────────────

def load_foreground(path):
    """返回 rgb(int16), 前景 alpha(0..1 float)。半透明底色（alpha≈100 的淡紫底）按底色 alpha 往上抬，角色本身是不透明的。"""
    rgba = np.asarray(Image.open(path).convert('RGBA'))
    rgb = rgba[..., :3].astype(np.int16)
    al = rgba[..., 3].astype(np.float32)
    H, W = al.shape
    border = np.concatenate([al[:4].ravel(), al[-4:].ravel(), al[:, :4].ravel(), al[:, -4:].ravel()])
    bg_a = float(np.percentile(border, 95))
    if bg_a > 250:
        # 不透明白底：按白色灌
        white = (rgb >= 236).all(axis=2)
        seed = np.zeros_like(white)
        seed[0, :] = seed[-1, :] = seed[:, 0] = seed[:, -1] = True
        bg = ndimage.binary_propagation(seed & white, mask=white)
        return rgb, np.where(bg, 0.0, 1.0).astype(np.float32), 'white'
    lift = min(200.0, bg_a + 25) if bg_a > 8 else 0.0
    a = np.clip((al - lift) / max(1.0, 255 - lift), 0, 1)
    return rgb, a, 'alpha' if lift == 0 else f'tinted(bgA={bg_a:.0f})'


def is_label(px):
    """一块像素是不是标签 / 标题框：几乎只有两种颜色（底色 + 白字或深字）"""
    if len(px) < 20:
        return True
    # 粗量化后，盖住九成像素要几种颜色：标签 / 标题框是底色 + 字（几种），角色有皮肤、头发、衣服、阴影（几十种）
    q = (px.astype(np.int32) >> 4)
    keys = q[:, 0] * 256 + q[:, 1] * 16 + q[:, 2]
    _, counts = np.unique(keys, return_counts=True)
    counts = np.sort(counts)[::-1]
    need = int(np.searchsorted(np.cumsum(counts), 0.9 * len(keys))) + 1
    return need <= 10


def strip_labels(a, rgb):
    """序号胶囊、行标题框单独成块的，整块抹掉（它们每帧都不一样，留着会被当成会动的五官）"""
    fg = a > 0.3
    lab, n = ndimage.label(fg)
    out = a.copy()
    removed = 0
    for k, sl in enumerate(ndimage.find_objects(lab), start=1):
        if sl is None:
            continue
        m = lab[sl] == k
        h, w = m.shape
        if h > a.shape[0] * 0.3:
            continue
        if is_label(rgb[sl][m].astype(np.int16)):
            out[sl][m] = 0
            removed += 1
    return out, removed


def find_sprites(a, W, H, rgb=None):
    solid = ndimage.binary_dilation(a > 0.3, iterations=3)
    lab, n = ndimage.label(solid)
    raw = []
    for k, sl in enumerate(ndimage.find_objects(lab), start=1):
        if sl is None:
            continue
        y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        h, w = y1 - y0, x1 - x0
        area = int((lab[sl] == k).sum())
        if h < H * 0.14 or area < (W * H) // 600:
            continue
        region = (lab[sl] == k) & (a[sl] > 0.5)
        if rgb is not None and region.sum() and is_label(rgb[sl][region].astype(np.int16)):
            continue
        raw.append((k, sl, region, h, w))
    # 一格多宽：单个角色的宽高比取中位数（并排连在一起的那几块宽高比会大一倍，不影响中位数）
    ratios = sorted(w / h for _, _, _, h, w in raw)
    unit = ratios[len(ratios) // 2] if ratios else 0.82
    if unit > 1.4:
        # 每一行都连成一整条（没有单独的角色可以量）：按常见的头肩像比例估
        unit = 0.82
    sprites = []
    for k, sl, region, h, w in raw:
        y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        # 并排挨着的角色连成了一块：按列投影的低谷切开
        parts = max(1, int(round(w / (h * unit))))
        if parts == 1:
            sprites.append({'x0': x0, 'y0': y0, 'x1': x1, 'y1': y1, 'label': k, 'split': False})
            continue
        prof = region.sum(axis=0).astype(np.float32)
        prof = ndimage.uniform_filter1d(prof, 5)
        cuts = [0]
        for j in range(1, parts):
            c = int(w * j / parts)
            r = int(w / parts * 0.25)
            lo, hi = max(1, c - r), min(w - 1, c + r)
            cuts.append(lo + int(np.argmin(prof[lo:hi])))
        cuts.append(w)
        for a0, a1 in zip(cuts[:-1], cuts[1:]):
            sprites.append({'x0': x0 + a0, 'y0': y0, 'x1': x0 + a1, 'y1': y1, 'label': k, 'split': True})
    sprites.sort(key=lambda c: (c['y0'] + c['y1']) / 2)
    rows = []
    for c in sprites:
        cy = (c['y0'] + c['y1']) / 2
        if rows and abs(cy - rows[-1]['cy']) < (c['y1'] - c['y0']) * 0.5:
            rows[-1]['items'].append(c)
            rows[-1]['cy'] = float(np.mean([(t['y0'] + t['y1']) / 2 for t in rows[-1]['items']]))
        else:
            rows.append({'cy': cy, 'items': [c]})
    for r in rows:
        r['items'].sort(key=lambda c: c['x0'])
    return rows


def cut_frame(rgb, a, c, W, H, trim_bottom=0.0):
    pad = 6
    # 切开的格子左右不留边（留了就会带上隔壁那一格的肩膀）
    px = 0 if c.get('split') else pad
    x0, y0 = max(0, c['x0'] - px), max(0, c['y0'] - pad)
    x1, y1 = min(W, c['x1'] + px), min(H, c['y1'] + pad)
    al = a[y0:y1, x0:x1].copy()
    fg = al > 0.08
    flab, fn = ndimage.label(ndimage.binary_dilation(fg, iterations=2))
    if fn > 1:
        sizes = ndimage.sum(fg, flab, range(1, fn + 1))
        fg &= flab == 1 + int(np.argmax(sizes))
    # 切口：从下往上找第一行「够宽、而且大半是衣服的颜色」的 —— 贴在身子底下的序号胶囊（浅色底 + 字）不算
    sub = rgb[y0:y1, x0:x1]
    # 序号胶囊是偏蓝 / 偏紫的浅色（蓝比红高一截）；白 T 恤、白衬衫是中性的白，不能当成胶囊
    light = (sub.min(axis=2) > 150) & ((sub[..., 2] - sub[..., 0]) > 12)
    cut = fg.shape[0]
    for r in range(fg.shape[0] - 1, -1, -1):
        row = fg[r]
        cnt = int(row.sum())
        if cnt <= (x1 - x0) * 0.25:
            continue
        if (light[r][row]).mean() < 0.5:
            cut = r + 1
            break
    # 序号标签直接压在身子上的（白底白字分不开）：按配置再从底下切掉一截
    if trim_bottom > 0:
        cut = int(cut - (y1 - y0) * trim_bottom)
    fg[cut:, :] = False
    flab, fn = ndimage.label(fg)
    if fn > 1:
        sizes = ndimage.sum(fg, flab, range(1, fn + 1))
        fg &= flab == 1 + int(np.argmax(sizes))
    al = np.where(fg, al, 0)
    al[cut:, :] = 0
    rgba = np.dstack([rgb[y0:y1, x0:x1].astype(np.uint8), (al * 255).astype(np.uint8)])
    return {'rgba': rgba, 'cut': cut}

# ── 3. 统一大小 + 对齐 ───────────────────────────────────────────────────

def normalize_and_align(frames):
    def top_of(f):
        ys = np.where((f['rgba'][..., 3] > 40).any(axis=1))[0]
        return int(ys.min()) if len(ys) else 0
    # 统一到所有帧「头顶到切口」高度的中位数（第一帧可能恰好是画歪 / 画大的那张）
    ref_h = float(np.median([f['cut'] - top_of(f) for f in frames]))
    for f in frames:
        h = f['cut'] - top_of(f)
        k = ref_h / max(1, h)
        f['scale'] = round(float(k), 4)
        if abs(k - 1) > 0.01:
            im = Image.fromarray(f['rgba'], 'RGBA')
            f['rgba'] = np.asarray(im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS))
            f['cut'] = int(round(f['cut'] * k))
    cellW = max(f['rgba'].shape[1] for f in frames) + 40
    cellH = max(f['cut'] for f in frames) + 20

    def place(f, dx, dy):
        out = np.zeros((cellH, cellW, 4), np.uint8)
        h, w = f['cut'], f['rgba'].shape[1]
        ox, oy = (cellW - w) // 2 + dx, cellH - h + dy
        sx0, sy0, tx0, ty0 = max(0, -ox), max(0, -oy), max(0, ox), max(0, oy)
        tw, th = min(w - sx0, cellW - tx0), min(h - sy0, cellH - ty0)
        out[ty0:ty0 + th, tx0:tx0 + tw] = f['rgba'][sy0:sy0 + th, sx0:sx0 + tw]
        return out

    lim = int(cellH * 0.75)
    # 对齐的参考帧：和其它帧轮廓最像的那一帧
    sil = np.stack([place(f, 0, 0)[:lim, :, 3] > 128 for f in frames]).reshape(len(frames), -1)
    inter = sil.astype(np.float32) @ sil.T.astype(np.float32)
    area = sil.sum(axis=1).astype(np.float32)
    iou = inter / np.maximum(1, area[:, None] + area[None, :] - inter)
    medoid = int(np.argmax(iou.mean(axis=1)))
    A = place(frames[medoid], 0, 0)[..., 3].astype(np.float32) / 255
    Fa = np.fft.fft2(A[:lim])
    placed = []
    for f in frames:
        B = place(f, 0, 0)[..., 3].astype(np.float32) / 255
        R = Fa * np.conj(np.fft.fft2(B[:lim]))
        R /= np.abs(R) + 1e-9
        py, px = np.unravel_index(np.argmax(np.fft.ifft2(R).real), R.shape)
        py = py - lim if py > lim // 2 else py
        px = px - cellW if px > cellW // 2 else px
        py, px = int(np.clip(py, -6, 6)), int(np.clip(px, -40, 40))
        out = place(f, px, py)
        if py < 0:
            out[cellH + py:] = out[cellH + py - 1:cellH + py]
        placed.append({'img': out, 'shift': [px, py], 'scale': f['scale']})
    al = np.max(np.stack([p['img'][..., 3] for p in placed]), axis=0)
    ys, xs = np.where(al > 8)
    bx0, bx1, by0 = max(0, xs.min() - 4), min(cellW, xs.max() + 5), max(0, ys.min() - 4)
    for p in placed:
        p['img'] = p['img'][by0:cellH, bx0:bx1].copy()
    return placed


# ── 4. 分析 ──────────────────────────────────────────────────────────────

def bbox(mask, pad, shape):
    ys, xs = np.where(mask)
    if not len(ys):
        return None
    return [i(max(0, xs.min() - pad)), i(max(0, ys.min() - pad)), i(min(shape[1], xs.max() + 1 + pad)), i(min(shape[0], ys.max() + 1 + pad))]


def box_mask(b, shape):
    m = np.zeros(shape, bool)
    if b:
        m[b[1]:b[3], b[0]:b[2]] = True
    return m


def analyze(imgs):
    """
    嘴 / 眼的打分都用「数像素」而不是「和某一帧逐像素比」：序列图里各帧的头常常差一两个像素、歪一点，
    逐像素比会把这些错位当成嘴在动；数暗像素（嘴里、瞳孔）不怕错位。
    """
    n = len(imgs)
    ch, cw = imgs[0].shape[:2]
    rgb = np.stack([im[..., :3].astype(np.int16) for im in imgs])
    alphas = np.stack([im[..., 3] > 128 for im in imgs])
    lum = rgb.astype(np.float32).mean(axis=3)
    union = alphas.mean(axis=0) >= 0.5
    inside = ndimage.binary_erosion(alphas.mean(axis=0) >= 0.8, iterations=4)
    widths = union.sum(axis=1)
    rows_on = np.where(widths > 0)[0]
    if not len(rows_on):
        return None, '帧是空的'
    top = int(rows_on.min())
    lo, hi = int(ch * 0.35), int(ch * 0.82)
    neck = lo + int(np.argmin(widths[lo:hi]))
    cols = np.where(union[top:neck].any(axis=0))[0]
    head = [i(cols.min()), top, i(cols.max() + 1), neck]
    head_m = box_mask(head, (ch, cw)) & inside
    if head_m.sum() < 200:
        return None, '头部太小 / 各帧对不齐'
    # 姿势：每帧头部轮廓和「最典型的那一帧」的重合度（IoU）
    hm = box_mask(head, (ch, cw))
    sil = alphas[:, hm]
    inter = (sil[:, None, :] & sil[None, :, :]).sum(axis=2)
    uni = (sil[:, None, :] | sil[None, :, :]).sum(axis=2)
    iou = inter / np.maximum(1, uni)
    medoid = int(np.argmax(iou.mean(axis=1)))
    pose_iou = iou[medoid]
    # 会动的地方：头里面亮度方差最大的 4%，最下面那一大块是嘴
    var = lum.var(axis=0)
    var[~head_m] = 0
    thr = np.percentile(var[head_m], 96)
    hot = ndimage.binary_dilation(ndimage.binary_opening(var > max(thr, 60), iterations=1), iterations=3)
    lab, _ = ndimage.label(hot)
    comps = []
    for j, sl in enumerate(ndimage.find_objects(lab), start=1):
        size = int((lab[sl] == j).sum())
        if size >= 30:
            ys, xs = np.where(lab == j)
            comps.append({'j': j, 'size': size, 'cy': float(ys.mean()), 'cx': float(xs.mean()), 'y0': int(ys.min())})
    if not comps:
        return None, '头部里找不到会动的地方（眼睛 / 嘴）'
    hh = head[3] - head[1]
    lower = [c for c in comps if c['cy'] > head[1] + hh * 0.5]
    mouth_c = max(lower or comps, key=lambda c: c['size'] * (0.5 + (c['cy'] - head[1]) / hh))
    mouth_box = bbox(lab == mouth_c['j'], 6, (ch, cw))
    mm = box_mask(mouth_box, (ch, cw))
    # 嘴张多大：嘴那块里「嘴里的颜色」（暗色 / 舌头的红）有多少
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    inner = (lum < 110) | ((r > g + 45) & (r > b + 25) & (lum < 200))
    mouth_cnt = np.array([float((inner[f] & mm).sum()) for f in range(n)])
    # 眼睛：嘴上方那一带的暗像素（瞳孔）有多少；头发每帧都暗，只抬高底数、不影响高低
    band = head_m.copy()
    band[mouth_box[1]:, :] = False
    band[:head[1] + int(hh * 0.1), :] = False
    dark = lum < 80
    eye_cnt = np.array([float((dark[f] & band).sum()) for f in range(n)])
    good_pose = pose_iou >= 0.9
    # 眨眼：暗像素明显少的帧（量级按「睁眼时的瞳孔面积」估：最多和中位数之差）
    ref_open = float(np.percentile(eye_cnt[good_pose] if good_pose.any() else eye_cnt, 80))
    floor = float(eye_cnt.min())
    pupil_area = ref_open - floor
    has_blink = pupil_area > max(40.0, ref_open * 0.03)
    e_norm = np.clip((eye_cnt - floor) / pupil_area, 0, 1) if has_blink else np.ones(n)
    # 瞳孔在哪：睁眼最典型的那帧是暗的、闭眼那帧不暗的像素
    eye_box, eye_cx, eye_cy = None, None, None
    if has_blink:
        fo = int(np.argmax(np.where(good_pose, eye_cnt, -1)))
        fc = int(np.argmin(eye_cnt))
        pupil = ndimage.binary_opening(dark[fo] & ~dark[fc] & band, iterations=1)
        if pupil.sum() >= 15:
            ys, xs = np.where(pupil)
            eye_cx, eye_cy = float(xs.mean()), float(ys.mean())
            eye_box = bbox(pupil, 3, (ch, cw))
    o_min = float(np.percentile(mouth_cnt, 5))
    o_max = float(np.percentile(mouth_cnt, 98))
    o_norm = np.clip((mouth_cnt - o_min) / max(1.0, o_max - o_min), 0, 1)
    open_eye = e_norm > 0.7
    cand = [f for f in range(n) if open_eye[f] and good_pose[f]] or list(range(n))
    ref = min(cand, key=lambda f: (o_norm[f], -pose_iou[f]))
    pose = (1 - pose_iou) * 100
    pose_ok = pose_iou >= 0.9
    sil0 = alphas[medoid]

    def offset_at(x, y):
        row = np.where(sil0[int(round(y))])[0]
        if len(row) < 4:
            return None
        L, R = row.min(), row.max()
        return float((x - (L + R) / 2) / max(1, R - L))
    offs = [v for v in (offset_at(eye_cx, eye_cy) if eye_cx is not None else None, offset_at(mouth_c['cx'], mouth_c['cy'])) if v is not None]
    return {
        'head': head, 'mouthBox': mouth_box, 'eyeBox': eye_box, 'ref': ref,
        'open': o_norm, 'eye': e_norm, 'pose': pose, 'poseOk': pose_ok, 'hasBlink': has_blink,
        'faceOffset': float(np.mean(offs)) if offs else 0.0
    }, None


def analyze_old(imgs):
    n = len(imgs)
    ch, cw = imgs[0].shape[:2]
    alphas = np.stack([im[..., 3] > 128 for im in imgs])
    lum = np.stack([im[..., :3].astype(np.float32).mean(axis=2) for im in imgs])
    union = alphas.any(axis=0)
    # 八成以上的帧都是角色的地方（有几帧头歪得厉害也不至于一块都不剩）
    inside = ndimage.binary_erosion(alphas.mean(axis=0) >= 0.8, iterations=4)
    # 头：顶到「头和肩之间轮廓最窄的那一行」
    widths = union.sum(axis=1)
    top = int(np.where(widths > 0)[0].min())
    lo, hi = int(ch * 0.35), int(ch * 0.82)
    neck = lo + int(np.argmin(widths[lo:hi]))
    cols = np.where(union[top:neck].any(axis=0))[0]
    head = [i(cols.min()), top, i(cols.max() + 1), neck]
    head_m = box_mask(head, (ch, cw)) & inside
    # 变化最大的地方：方差的前 3%
    var = lum.var(axis=0)
    var[~head_m] = 0
    thr = np.percentile(var[head_m], 97) if head_m.any() else 0
    hot = ndimage.binary_opening(var > max(thr, 60), iterations=1)
    hot = ndimage.binary_dilation(hot, iterations=3)
    lab, k = ndimage.label(hot)
    comps = []
    for j, sl in enumerate(ndimage.find_objects(lab), start=1):
        size = int((lab[sl] == j).sum())
        if size < 30:
            continue
        ys, xs = np.where(lab == j)
        comps.append({'j': j, 'size': size, 'cy': float(ys.mean()), 'cx': float(xs.mean()), 'y0': int(ys.min())})
    notes = []
    if not comps:
        return None, '头部里找不到会动的地方（眼睛 / 嘴）'
    # 嘴：头部下半段里最大的那块；眼睛：在嘴上方的那些块
    head_mid = head[1] + (head[3] - head[1]) * 0.45
    lower = [c for c in comps if c['cy'] > head_mid]
    mouth_c = max(lower or comps, key=lambda c: c['size'] * (1 + c['cy'] / ch))
    eye_cs = [c for c in comps if c is not mouth_c and c['cy'] < mouth_c['y0'] and c['size'] > mouth_c['size'] * 0.08]
    mouth_box = bbox(lab == mouth_c['j'], 3, (ch, cw))
    mm = box_mask(mouth_box, (ch, cw))
    # 眼睛：嘴上方、头里面，「大多数帧是暗的、有的帧不暗了」的像素 —— 睁眼时的瞳孔，眨眼时就没了。
    # 头发也是暗的，但它每一帧都暗，不算进来
    band = head_m & ~ndimage.binary_dilation(mm, iterations=10)
    band[mouth_box[1]:, :] = False
    band[:head[1] + int((head[3] - head[1]) * 0.12), :] = False
    dark = lum < 85
    dark_cnt = np.array([float((dark[f] & band).sum()) for f in range(n)])
    eye_ref = int(np.argmax(dark_cnt))
    dark_frac = dark[:, band].mean(axis=0) if band.any() else np.zeros(0)
    pupil = np.zeros((ch, cw), bool)
    if band.any():
        flicker = dark[eye_ref][band] & (dark_frac >= 0.45) & (dark_frac <= 0.97)
        pupil[band] = flicker
        pupil = ndimage.binary_opening(pupil, iterations=1)
    has_blink = False
    e_norm = np.ones(n)
    eye_box = None
    eye_cx = None
    eye_cy = None
    if pupil.sum() >= 25:
        keep = np.array([float((dark[f] & pupil).sum()) / pupil.sum() for f in range(n)])
        rng = keep.max() - keep.min()
        if rng > 0.45:
            has_blink = True
            e_norm = (keep - keep.min()) / rng
            eye_box = bbox(pupil, 3, (ch, cw))
            eye_cx = float(np.where(pupil)[1].mean())
            eye_cy = float(np.where(pupil)[0].mean())
    if eye_cx is None and eye_cs:
        eye_cx = float(np.mean([c['cx'] for c in eye_cs]))
        eye_cy = float(np.mean([c['cy'] for c in eye_cs]))
    em = box_mask(eye_box, (ch, cw)) if eye_box else pupil
    open_eye = e_norm > 0.7
    # 嘴张多大：和嘴里暗色最少的那一帧（闭嘴）比
    dark_m = np.array([float(((lum[f] < 135) & mm).sum()) for f in range(n)])
    cand = [f for f in range(n) if open_eye[f]] or list(range(n))
    ref = min(cand, key=lambda f: dark_m[f])
    diff_m = np.array([float(((np.abs(imgs[f][..., :3].astype(np.int16) - imgs[ref][..., :3].astype(np.int16)).max(axis=2) > 45) & mm).sum()) for f in range(n)])
    o_norm = diff_m / max(1.0, diff_m.max())
    # 姿势：头部除去眼睛 / 嘴（多让一点）之外，和参考帧差多少
    still = head_m & ~ndimage.binary_dilation(mm | em, iterations=8)
    pose = np.array([float(np.abs(lum[f][still] - lum[ref][still]).mean()) if still.any() else 0.0 for f in range(n)])
    pose_ok = pose <= max(4.0, float(np.median(pose)) * 1.6)
    # 朝向：五官在「这一行轮廓」里偏哪边（侧脸的角色后脑勺 / 耳朵那边宽，五官挤在朝向那边）
    sil = alphas[ref]

    def offset_at(x, y):
        row = np.where(sil[int(round(y))])[0]
        if len(row) < 4:
            return None
        L, R = row.min(), row.max()
        return float((x - (L + R) / 2) / max(1, R - L))
    offs = [v for v in (offset_at(eye_cx, eye_cy) if eye_cx is not None else None, offset_at(mouth_c['cx'], mouth_c['cy'])) if v is not None]
    return {
        'head': head, 'mouthBox': mouth_box, 'eyeBox': eye_box, 'ref': ref,
        'open': o_norm, 'eye': e_norm, 'pose': pose, 'poseOk': pose_ok, 'hasBlink': has_blink,
        'faceOffset': float(np.mean(offs)) if offs else 0.0
    }, None


def classify(an, n):
    good = [f for f in range(n) if an['poseOk'][f] and an['eye'][f] > 0.7]
    if not good:
        good = [f for f in range(n) if an['eye'][f] > 0.7] or list(range(n))
    o = an['open']
    best = lambda fs: sorted(fs, key=lambda f: an['pose'][f])[:3]
    bins = {
        'closed': best([f for f in good if o[f] < 0.12] or [an['ref']]),
        'slight': best([f for f in good if 0.12 <= o[f] < 0.42]),
        'small': best([f for f in good if 0.42 <= o[f] < 0.72]),
        'big': best([f for f in good if o[f] >= 0.72])
    }
    order = ['closed', 'slight', 'small', 'big']
    for k, name in enumerate(order):
        if not bins[name]:
            # 这一档没有帧：用最近的那一档（往大的方向优先）
            for d in (1, -1, 2, -2, 3, -3):
                m = k + d
                if 0 <= m < 4 and bins[order[m]]:
                    bins[name] = bins[order[m]][:1]
                    break
    blink = []
    if an['hasBlink']:
        e = an['eye']
        # 先挑姿势对得上的、再挑嘴闭着的
        quiet = lambda f: (not an['poseOk'][f], o[f] >= 0.3, an['pose'][f])
        closed = sorted([f for f in range(n) if e[f] < 0.3], key=quiet)
        half = sorted([f for f in range(n) if 0.3 <= e[f] <= 0.7], key=quiet)
        if closed:
            c = closed[0]
            h = half[0] if half else None
            blink = [h, c, c, h] if h is not None else [c, c]
    return {k: [i(f) for f in v] for k, v in bins.items()}, [i(f) for f in blink]

def hsl(h, s, l):
    r, g, b = colorsys.hls_to_rgb((h % 360) / 360, l, s)
    return '#%02x%02x%02x' % (round(r * 255), round(g * 255), round(b * 255))


def palette(img, head):
    """衣服（脖子以下）的主色调 → 小窗底色；衣服是橙黄色系的话声音符号改用蓝色，否则橙色"""
    body = img[head[3]:]
    rgb = body[..., :3].reshape(-1, 3).astype(np.float32) / 255
    al = body[..., 3].reshape(-1) > 200
    mx, mn = rgb.max(axis=1), rgb.min(axis=1)
    sat = (mx - mn) / np.maximum(mx, 1e-6)
    m = al & (sat > 0.35) & (mx > 0.3)
    if m.sum() < 50:
        hue = 215.0
    else:
        hs = np.array([colorsys.rgb_to_hsv(*p)[0] * 360 for p in rgb[m][:: max(1, int(m.sum() // 4000))]])
        hist, edges = np.histogram(hs, bins=36, range=(0, 360))
        hue = float(edges[int(np.argmax(hist))] + 5)
    warm = 15 <= hue <= 60
    return {
        'bg1': hsl(hue, 0.75, 0.93), 'bg2': hsl(hue, 0.78, 0.8), 'ring': '#ffffff',
        'wave': '#3b82f6' if warm else '#fb923c',
        'backdrop1': hsl(hue, 0.6, 0.965), 'backdrop2': hsl(hue, 0.6, 0.88), 'hue': round(hue)
    }


def cut_one(sheet, cid, label, desc, facing_override=None, picks=None, trim_bottom=0.0):
    rgb, a, mode = load_foreground(sheet)
    a, n_labels = strip_labels(a, rgb)
    H, W = a.shape
    rows = find_sprites(a, W, H, rgb)
    frames = [cut_frame(rgb, a, c, W, H, trim_bottom) for r in rows for c in r['items']]
    # 切坏的格子（只剩一只耳朵、连着半个标题框）：高 / 宽离中位数太远的扔掉
    hs = np.median([f['cut'] for f in frames]) if frames else 0
    ws = np.median([f['rgba'].shape[1] for f in frames]) if frames else 0
    frames = [f for f in frames if 0.75 * hs <= f['cut'] <= 1.3 * hs and 0.6 * ws <= f['rgba'].shape[1] <= 1.5 * ws]
    if len(frames) < 4:
        raise SystemExit(f'{cid}：只找到 {len(frames)} 帧')
    placed = normalize_and_align(frames)
    if picks:
        # 人工挑过的：atlas 里只放挑中的帧（按出现顺序重新编号），分类照挑的来
        used = sorted({f for k in ('closed', 'slight', 'small', 'big', 'blink') for f in picks.get(k, [])})
        bad = [f for f in used if f >= len(placed)]
        if bad:
            raise SystemExit(f'{cid}：挑的帧号 {bad} 超出了（一共 {len(placed)} 帧）')
        remap = {f: k for k, f in enumerate(used)}
        placed = [placed[f] for f in used]
        # 只按挑中的帧重新裁四周空白
        al = np.max(np.stack([p['img'][..., 3] for p in placed]), axis=0)
        ys, xs = np.where(al > 8)
        x0, x1, y0 = max(0, xs.min() - 4), min(al.shape[1], xs.max() + 5), max(0, ys.min() - 4)
        for p in placed:
            p['img'] = p['img'][y0:, x0:x1].copy()
    imgs = [p['img'] for p in placed]
    n = len(imgs)
    ch, cw = imgs[0].shape[:2]
    an, err = analyze(imgs)
    if err:
        raise SystemExit(f'{cid}：{err}')
    if picks:
        mouth = {k: [remap[f] for f in picks[k]] for k in ('closed', 'slight', 'small', 'big')}
        blink = [remap[f] for f in picks.get('blink', [])]
    else:
        mouth, blink = classify(an, n)
    head = an['head']
    off = an['faceOffset']
    facing = facing_override or ('right' if off > 0.06 else 'left' if off < -0.06 else 'front')
    colors = palette(imgs[an['ref']], head)
    os.makedirs(os.path.join(ASSET_DIR, cid), exist_ok=True)
    atlas = Image.new('RGBA', (cw * n, ch), (0, 0, 0, 0))
    for k, im in enumerate(imgs):
        atlas.paste(Image.fromarray(im, 'RGBA'), (k * cw, 0))
    atlas.save(os.path.join(ASSET_DIR, cid, 'atlas.png'), optimize=True)
    meta = {
        'id': cid, 'label': label, 'desc': desc, 'source': os.path.basename(sheet),
        'cellW': i(cw), 'cellH': i(ch), 'count': n, 'head': head, 'facing': facing, 'faceOffset': round(off, 3),
        'mouth': mouth, 'blink': blink, 'colors': {k: v for k, v in colors.items() if k != 'hue'},
        'analysis': {
            'background': mode, 'rows': [len(r['items']) for r in rows], 'ref': i(an['ref']), 'clothingHue': colors['hue'],
            'mouthBox': an['mouthBox'], 'eyeBox': an['eyeBox'],
            'open': [round(float(v), 2) for v in an['open']], 'eye': [round(float(v), 2) for v in an['eye']],
            'pose': [round(float(v), 1) for v in an['pose']], 'poseOk': [bool(v) for v in an['poseOk']],
            'shifts': [p['shift'] for p in placed], 'scales': [p['scale'] for p in placed]
        }
    }
    with open(os.path.join(ASSET_DIR, cid, 'meta.json'), 'w', encoding='utf-8') as fp:
        json.dump(meta, fp, ensure_ascii=False, indent=1)
    # 核对图：棋盘格底，每帧标 序号 / 分类 / 嘴 / 眼 / 姿势
    os.makedirs(CHECK_DIR, exist_ok=True)
    role = {}
    for name, fs in mouth.items():
        for f in fs:
            role.setdefault(f, []).append(name)
    for f in set(blink):
        role.setdefault(f, []).append('blink')
    tile = 16
    yy, xx = np.mgrid[0:ch + 40, 0:atlas.width]
    board = np.where(((yy // tile) + (xx // tile)) % 2 == 0, 205, 160).astype(np.uint8)
    bg = Image.fromarray(np.dstack([board, board, board + 25, np.full_like(board, 255)]), 'RGBA')
    bg.alpha_composite(atlas, (0, 40))
    d = ImageDraw.Draw(bg)
    for k in range(n):
        x = k * cw
        used = role.get(k)
        d.rectangle([x, 0, x + cw - 1, 39], fill=(40, 160, 70, 255) if used else ((200, 60, 60, 255) if not an['poseOk'][k] else (90, 90, 90, 255)))
        d.text((x + 4, 2), f"#{k} {','.join(used) if used else ('pose' if not an['poseOk'][k] else '-')}", fill=(255, 255, 255, 255))
        d.text((x + 4, 20), f"o{an['open'][k]:.2f} e{an['eye'][k]:.2f} p{an['pose'][k]:.0f}", fill=(255, 255, 255, 255))
        for b, col in ((an['mouthBox'], (255, 0, 0, 255)), (an['eyeBox'], (0, 120, 255, 255))):
            if b:
                d.rectangle([x + b[0], 40 + b[1], x + b[2], 40 + b[3]], outline=col, width=2)
    bg.convert('RGB').save(os.path.join(CHECK_DIR, f'{cid}-check.png'))
    print(json.dumps({'id': cid, 'frames': n, 'rows': meta['analysis']['rows'], 'facing': facing, 'off': round(off, 3), 'mouth': mouth, 'blink': blink, 'bg': mode, 'hue': colors['hue']}, ensure_ascii=False))
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('sheet', nargs='?')
    ap.add_argument('id', nargs='?')
    ap.add_argument('--label', default='')
    ap.add_argument('--desc', default='')
    ap.add_argument('--facing', choices=['left', 'right', 'front'])
    ap.add_argument('--all', action='store_true', help='按 characters.json 全部重切')
    ap.add_argument('--only', default='', help='--all 时只切这些 id（逗号分隔）')
    ap.add_argument('--raw', action='store_true', help='不管 characters.json 里挑的帧，全部帧都放进 atlas（挑帧之前看帧号用）')
    args = ap.parse_args()
    if args.all:
        with open(os.path.join(os.path.dirname(__file__), 'characters.json'), encoding='utf-8') as fp:
            cfg = json.load(fp)
        only = set(filter(None, args.only.split(',')))
        for c in cfg['characters']:
            if only and c['id'] not in only:
                continue
            try:
                cut_one(os.path.join(cfg['dir'], c['file']), c['id'], c['label'], c['desc'], c.get('facing'), None if args.raw else c.get('picks'), float(c.get('trimBottom', 0)))
            except SystemExit as e:
                print(f'✗ {c["id"]}: {e}', file=sys.stderr)
        return
    if not args.sheet or not args.id:
        ap.error('给 <序列图> <id>，或者 --all')
    cut_one(args.sheet, args.id, args.label or args.id, args.desc, args.facing)


if __name__ == '__main__':
    main()
