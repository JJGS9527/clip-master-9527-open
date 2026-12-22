/**
 * 「多层版式」第三种剪辑风格的身后层元件：画在背景和人之间（人是舞台收着、最后才画的，见 fxEb3s3Kit.ts）。
 *
 * - fx-eb3s3-media    身后素材：一张从头后面飞出 / 弹下 / 侧飞 / 升起 / 展开，或几张拼墙、3D 转盘、扇形，头压住素材下沿
 * - fx-eb3s3-bigword  身后巨字：一两个字撑满头后面（实心 / 描边 / 渐变 / 回声叠字 / 竖排），人挡住一截
 * - fx-eb3s3-number   身后大数字：数字从 0 滚上去，头压住数字下沿，上面一行小字
 * - fx-eb3s3-shape    身后图形：光环 / 扩散圈 / 放射线 / 色块 / 拱门 / 软泡泡，把人「框」出来
 * - fx-eb3s3-marquee  身后跑马灯：一两条斜着的字带从身后滚过去
 *
 * 讲到第几个的时间点走 times（效果条里的秒数），没给就按素材在轨道上的起点、再没有就平均分。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { I, R, Sel, T, clamp, clamp01, faceRect, fitAspect, frameOf, hash, lerp, sec, setFont, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { S1_ACCENTS, accentOf, eBack, eInOut, eOut, eSpring, pictInto, picts, tape, text3d, type Accent } from './fxEb3s1Kit'
import { cueAt, cuesOf } from './fxEb3s2Kit'
import { headOf } from './fxEb3s3Kit'

const TAU = Math.PI * 2
const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)
const P_ACCENT = (): ReturnType<typeof Sel> => Sel('accent', '强调色（一条片子只用一种）', 'look', 'blue', S1_ACCENTS)
const P_IN = (def = 0.55): ReturnType<typeof R> => sec(R('inSec', '入场时长', 'anim', 0, 2, 0.01, def))
const P_OUT = (def = 0.4): ReturnType<typeof R> => sec(R('outSec', '结尾收回（按原路退回去；0 = 硬切）', 'anim', 0, 1.5, 0.01, def))
const IMGS = (n: number): ReturnType<typeof I>[] => ['img', 'img2', 'img3', 'img4', 'img5', 'img6'].slice(0, n).map((key, i) => I(key, `素材 ${i + 1}（素材位：图片 / 视频 / MG 动画）`))

/** 生命周期：k = 入场进度（回弹），q = 结尾收回（1 → 0） */
function life(item: { duration?: number }, v: MotionValues, t: number, inDef = 0.55): { dur: number; inSec: number; q: number } {
  const dur = Math.max(0.3, item.duration ?? 4)
  const inSec = Math.max(0.12, clamp(wnum(v, 'inSec', inDef), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.4), 0, 1.5)
  return { dur, inSec, q: outSec > 0.01 ? clamp01((dur - t) / outSec) : 1 }
}

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S3_LAYER_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s3-media',
    name: '风格3·身后素材（素材 / MG 从人身后出来，停在头的上半部分，头压住素材下沿）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      Sel('layout', '摆法', 'look', 'one', [
        ['one', '一张（讲到下一张就换，默认）'],
        ['wall', '拼墙（2–4 张依次贴上去，歪一点）'],
        ['carousel', '3D 转盘（几张绕着头转，讲到的那张转到正前方）'],
        ['fan', '扇形（几张从头后面依次扇开）']
      ]),
      Sel('enter', '一张时怎么出来', 'anim', 'behind', [
        ['behind', '从头后面放大升起（默认，像从身后飞出来）'],
        ['drop', '从上面弹下来'],
        ['left', '从左边飞进来（换下一张时上一张往右飞走）'],
        ['right', '从右边飞进来'],
        ['rise', '从肩膀后面慢慢升上来'],
        ['unfold', '从中间一条线往上下展开']
      ]),
      Sel('look', '框', 'look', 'white', [
        ['white', '白边圆角（默认）'],
        ['dark', '深色圆角'],
        ['glass', '玻璃描边'],
        ['polaroid', '拍立得（底下手写标题、顶上胶带）'],
        ['bare', '无框（只有圆角和投影）']
      ]),
      T('items', '每张的标题（| 分隔；拍立得底下的字 / 没素材时的占位字）', ''),
      ...IMGS(6),
      T('times', '讲到第几张的秒数（逗号分隔，效果条里第几秒；空 = 按素材在轨道上的起点 / 平均分）', ''),
      sec(R('slideSec', '换一张的时长', 'anim', 0.15, 1.2, 0.01, 0.5)),
      R('size', '宽度（占画面宽）', 'transform', 0.3, 1, 0.01, 0.86),
      R('top', '上沿（占画面高）', 'transform', 0, 0.4, 0.005, 0.04),
      R('tuck', '头压住多少（素材下沿落在头顶往下几个脸高：0 = 正好在头顶，默认 0.18 = 压住一小截）', 'transform', -0.3, 1, 0.01, 0.18),
      R('tilt', '歪一点（度）', 'look', -12, 12, 0.5, 0),
      R('bounce', '入场回弹', 'anim', 0, 1, 0.01, 0.4),
      P_IN(),
      P_OUT()
    ]
  },
  {
    id: 'fx-eb3s3-bigword',
    name: '风格3·身后巨字（一两个字撑满头后面，人挡住一截）',
    category: 'eb3',
    durationFrames: 90,
    params: [
      { ...P_ACCENT(), when: [{ key: 'style', is: ['gradient', 'echo'] }] },
      T('text', '字（1–6 个字最好；| 分两行）', '三步'),
      Sel('style', '写法', 'look', 'solid', [
        ['solid', '实心白字（带投影，默认）'],
        ['outline', '空心描边字'],
        ['gradient', '强调色渐变 3D 字'],
        ['echo', '回声叠字（同一个字往后叠好几层，越远越淡）'],
        ['vertical', '竖排（两边各一列，人站在中间）']
      ]),
      Sel('anim', '出现方式', 'anim', 'rise', [
        ['rise', '从头后面升上来（默认）'],
        ['slam', '从大砸到位'],
        ['slide', '从一侧滑进来'],
        ['type', '一个字一个字出来'],
        ['spread', '字距从挤着慢慢拉开']
      ]),
      R('size', '字号（占短边）', 'look', 0.1, 0.6, 0.005, 0.36),
      R('cover', '头压住字的多少（字高的比例：0 = 字整个在头顶上面，默认 0.18 = 压住底下一小截）', 'transform', -0.5, 0.8, 0.01, 0.18),
      R('drift', '待着的时候慢慢放大（0 = 不动）', 'anim', 0, 1, 0.01, 0.3),
      Sel('font', '字体', 'look', 'sans', [
        ['sans', '粗黑体'],
        ['unbounded', '西文宽粗（英文 / 数字）'],
        ['douyin', '抖音美好体'],
        ['serif', '宋体（文艺）']
      ]),
      P_IN(0.5),
      P_OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3s3-number',
    name: '风格3·身后大数字（数字从 0 滚上去撑在头后面，上面一行小字）',
    category: 'eb3',
    durationFrames: 105,
    params: [
      P_ACCENT(),
      T('value', '数字（可带前后缀：100+ / 9倍 / 80% / ¥199）', '9倍'),
      T('label', '上面一行小字', '剪辑速度'),
      Sel('style', '写法', 'look', 'gradient', [
        ['gradient', '强调色 3D（默认）'],
        ['solid', '实心白字'],
        ['outline', '空心描边']
      ]),
      sec(R('countSec', '滚上去的时长', 'anim', 0, 3, 0.05, 1)),
      R('size', '字号（占短边）', 'look', 0.15, 0.6, 0.005, 0.36),
      R('cover', '头压住数字的多少（字高的比例：0 = 整个在头顶上面，默认 0.15）', 'transform', -0.5, 0.8, 0.01, 0.15),
      P_IN(0.4),
      P_OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3s3-shape',
    name: '风格3·身后图形（光环 / 扩散圈 / 放射线 / 色块 / 拱门 / 软泡泡，把人框出来）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      P_ACCENT(),
      Sel('kind', '图形', 'look', 'halo', [
        ['halo', '光环（头后面一个大圆，慢慢呼吸，默认）'],
        ['rings', '扩散圈（从头往外一圈圈扩出去）'],
        ['rays', '放射线（头后面一圈光芒慢慢转）'],
        ['slab', '色块（一块斜的强调色大色块垫在身后）'],
        ['arch', '拱门（人站在一道强调色拱门里）'],
        ['blobs', '软泡泡（几团柔光圆慢慢飘）']
      ]),
      R('size', '大小（脸宽的几倍）', 'transform', 1, 6, 0.05, 2.6),
      R('opacity', '浓度', 'look', 0.1, 1, 0.01, 0.9),
      P_IN(0.5),
      P_OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3s3-marquee',
    name: '风格3·身后跑马灯（一两条斜着的字带从身后滚过去）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P_ACCENT(),
      T('text', '字带上的字（会一直重复）', '剪辑高手 · 9527 · AI 剪辑'),
      T('text2', '第二条字带的字（空 = 只要一条）', ''),
      Sel('look', '样子', 'look', 'band', [
        ['band', '强调色字带 + 白字（默认）'],
        ['dark', '黑色字带 + 白字'],
        ['outline', '无底，空心大字']
      ]),
      R('angle', '斜度（度）', 'transform', -30, 30, 0.5, -8),
      R('y', '纵向位置（0 = 头顶，1 = 下巴；负数在头顶上面，默认 -0.35 = 头顶上方、被头压住一点）', 'transform', -1.5, 2, 0.01, -0.35),
      R('speed', '滚动速度', 'anim', 0.1, 3, 0.05, 1),
      R('size', '字号（占短边）', 'look', 0.04, 0.2, 0.002, 0.08),
      P_IN(0.45),
      P_OUT(0.3)
    ]
  }
]

// ── 身后素材 ──────────────────────────────────────────────────────────

function framed(ctx: Ctx, look: string, pict: Pict | null, label: string, i: number, x: number, y: number, w: number, h: number, S: number): void {
  if (look === 'polaroid') {
    const pad = w * 0.05
    const foot = h * 0.17
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.4)'
    ctx.shadowBlur = S * 0.035
    ctx.shadowOffsetY = S * 0.012
    ctx.fillStyle = '#fdfdfb'
    ctx.fillRect(x, y, w, h)
    ctx.restore()
    pictInto(ctx, pict, x + pad, y + pad, w - pad * 2, h - pad - foot, 2, label, 'dark')
    if (label && pict) {
      setFont(ctx, Math.min(foot * 0.6, (w * 1.6) / Math.max(3, Array.from(label).length)), { family: 'marker', weight: 700 })
      ctx.fillStyle = '#26262e'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, x + w / 2, y + h - foot * 0.52, w * 0.9)
    }
    tape(ctx, x + w / 2, y + S * 0.004, w * 0.3, S * 0.032, 0.04 - i * 0.03)
    return
  }
  const r = Math.min(w, h) * 0.06
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.42)'
  ctx.shadowBlur = S * 0.045
  ctx.shadowOffsetY = S * 0.014
  ctx.fillStyle = look === 'white' ? '#ffffff' : '#1d2028'
  ctx.fill(rrPath(x, y, w, h, r))
  ctx.restore()
  const inset = look === 'white' ? Math.max(2, S * 0.009) : look === 'dark' ? Math.max(2, S * 0.006) : 0
  pictInto(ctx, pict, x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(0, r - inset), label, look === 'white' ? 'light' : 'dark')
  if (look === 'glass') {
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'
    ctx.lineWidth = Math.max(2, S * 0.005)
    ctx.stroke(rrPath(x, y, w, h, r))
    ctx.restore()
  }
  if (label && pict && look !== 'bare') {
    setFont(ctx, S * 0.032, { family: 'sans', weight: 800 })
    const tw = ctx.measureText(label).width
    const ph = S * 0.054
    ctx.save()
    ctx.fillStyle = 'rgba(20,22,30,0.82)'
    ctx.fill(rrPath(x + S * 0.02, y + S * 0.02, tw + ph * 0.8, ph, ph / 2))
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, x + S * 0.02 + ph * 0.4, y + S * 0.02 + ph * 0.53)
    ctx.restore()
  }
}

const paintMedia: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const L = life(item, v, t)
  const face = faceRect(item, box, null)
  const hd = headOf(face)
  const list = picts(v, tools.image, 6)
  const labels = pipes(wstr(v, 'items', ''))
  const lastPict = list.reduce((a, p, i) => (p ? i : a), -1)
  const n = clamp(Math.max(lastPict + 1, labels.length, 1), 1, 6)
  const layout = wstr(v, 'layout', 'one')
  const look = wstr(v, 'look', 'white')
  const enter = wstr(v, 'enter', 'behind')
  const bounce = clamp01(wnum(v, 'bounce', 0.4))
  const slideSec = clamp(wnum(v, 'slideSec', 0.5), 0.15, 1.5)
  const tilt = (clamp(wnum(v, 'tilt', 0), -15, 15) * Math.PI) / 180
  const cues = cuesOf(v, n, L.dur, layout === 'wall' || layout === 'fan' ? 0.45 : undefined)
  const cur = cueAt(cues, t)
  // 素材区：上沿 top，下沿只落到头顶往下一点（tuck 个脸高）—— 头只压住素材底下一小截，素材大部分露在头顶上面
  const zw = clamp(wnum(v, 'size', 0.86), 0.3, 1) * (land ? W * 0.62 : W)
  const y0 = clamp(wnum(v, 'top', 0.04), 0, 0.5) * H
  const yb = Math.max(y0 + H * 0.12, hd.top + face.h * clamp(wnum(v, 'tuck', 0.18), -0.3, 1))
  const zh = yb - y0
  const zx = clamp(hd.cx - zw / 2, W * 0.02, W * 0.98 - zw)
  const zcx = zx + zw / 2
  const zcy = y0 + zh / 2
  const fit = (i: number, maxW: number, maxH: number): { w: number; h: number } => {
    const f = fitAspect(list[i] ?? null, maxW, maxH, 16 / 10, 0.62, 1.9)
    return look === 'polaroid' ? { w: f.w * 0.92, h: Math.min(maxH, f.h * 0.92 + maxH * 0.12) } : f
  }
  const at = (i: number, cx: number, cy: number, w: number, h: number, rot: number, s: number, a: number, sx = 1): void => {
    if (a <= 0.002 || s <= 0.01) return
    ctx.save()
    ctx.globalAlpha *= a
    ctx.translate(cx, cy)
    if (rot) ctx.rotate(rot)
    ctx.scale(s * sx, s)
    ctx.translate(-cx, -cy)
    framed(ctx, look, list[i] ?? null, labels[i] ?? '', i, cx - w / 2, cy - h / 2, w, h, S)
    ctx.restore()
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const qe = eOut(L.q)
  if (layout === 'wall') {
    // 拼墙：2 列，按讲到的顺序一张张贴上去（落下来一震），整面墙结尾往头后面收
    const cols = n <= 2 ? n : 2
    const rows = Math.ceil(n / cols)
    const cw = (zw - S * 0.03 * (cols - 1)) / cols
    const ch = (zh - S * 0.03 * (rows - 1)) / rows
    for (let i = 0; i < n; i += 1) {
      const k = t < cues[i] ? 0 : eSpring(clamp01((t - cues[i]) / 0.55), 6)
      if (k <= 0.001) continue
      const r = Math.floor(i / cols)
      const c = i % cols
      const f = fit(i, cw, ch)
      const cx = zx + c * (cw + S * 0.03) + cw / 2
      const cy = y0 + r * (ch + S * 0.03) + ch / 2
      const rot = (hash(i * 7.7) - 0.5) * 0.12 + tilt
      at(i, lerp(hd.cx, cx, qe), lerp(hd.face.y, cy, qe), f.w, f.h, rot, lerp(1.25, 1, clamp01(k)) * lerp(0.2, 1, qe), clamp01(k * 3) * clamp01(L.q * 2))
    }
  } else if (layout === 'carousel') {
    // 3D 转盘：卡片绕头转一圈，讲到的那张转到正前上方（最大最亮）
    const k0 = eBack(t / L.inSec, bounce)
    const f0 = fit(0, zw * 0.6, zh * 0.86)
    const target = (cur / n) * TAU
    const prevT = cur > 0 ? ((cur - 1) / n) * TAU : 0
    const sp = cur > 0 ? eInOut(clamp01((t - cues[cur]) / slideSec)) : 1
    const rot0 = lerp(prevT, target, sp)
    const items = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU - rot0
      return { i, a, z: Math.cos(a) }
    }).sort((p, q) => p.z - q.z)
    for (const it of items) {
      const depth = (it.z + 1) / 2
      const cx = zcx + Math.sin(it.a) * zw * 0.38
      const cy = zcy - depth * zh * 0.06
      const s = lerp(0.5, 1, depth) * clamp(k0, 0, 1.1) * lerp(0.2, 1, qe)
      ctx.save()
      ctx.filter = depth < 0.6 ? `brightness(${lerp(0.55, 1, depth / 0.6).toFixed(2)})` : 'none'
      at(it.i, cx, cy, f0.w, f0.h, 0, s, clamp01(k0 * 2) * clamp01(L.q * 2), Math.max(0.35, Math.abs(Math.cos(it.a * 0.5)) ** 0.5))
      ctx.restore()
    }
  } else if (layout === 'fan') {
    // 扇形：从头后面一张张扇开，最新讲到的在最上面、抬高一点
    const f = fit(0, zw * 0.42, zh * 0.86)
    const spread = Math.min(0.28, 1.1 / Math.max(1, n - 1))
    for (let i = 0; i < n; i += 1) {
      const k = t < cues[i] ? 0 : eBack(clamp01((t - cues[i]) / 0.45), 1.3)
      if (k <= 0.001) continue
      const ang = (i - (n - 1) / 2) * spread * clamp(k, 0, 1)
      const active = i === cur
      const px = hd.cx
      const py = yb + f.h * 0.35
      ctx.save()
      ctx.globalAlpha *= clamp01(L.q * 2)
      ctx.translate(px, py)
      ctx.rotate(ang + tilt)
      ctx.translate(-px, -py)
      at(i, px, py - f.h * 0.7 - (active ? zh * 0.04 : 0), f.w, f.h, 0, lerp(0.4, 1, clamp(k, 0, 1.08)) * lerp(0.2, 1, qe) * (active ? 1.05 : 1), clamp01(k * 2))
      ctx.restore()
    }
  } else {
    // 一张：讲到下一张就换
    const fi = (i: number): { w: number; h: number } => fit(i, zw, zh)
    const pose = (e: number, outgoing: boolean, w: number, h: number): { cx: number; cy: number; s: number; a: number; sy: number } => {
      const q = 1 - e
      if (enter === 'drop') return { cx: zcx, cy: zcy - q * (zcy + h), s: 1, a: clamp01(e * 3), sy: 1 }
      if (enter === 'left' || enter === 'right') {
        const dir = (enter === 'left' ? -1 : 1) * (outgoing ? -1 : 1)
        return { cx: zcx + dir * q * (W * 0.5 + w), cy: zcy, s: 1, a: clamp01(e * 3), sy: 1 }
      }
      if (enter === 'rise') return { cx: zcx, cy: zcy + q * h * 0.9, s: lerp(0.85, 1, e), a: clamp01(e * 2), sy: 1 }
      if (enter === 'unfold') return { cx: zcx, cy: zcy, s: 1, a: clamp01(e * 4), sy: Math.max(0.02, e) }
      return { cx: lerp(hd.cx, zcx, e), cy: lerp(hd.face.y + hd.face.h * 0.45, zcy, e), s: 0.15 + 0.85 * e, a: clamp01(e * 2.2), sy: 1 }
    }
    const draw = (i: number, e: number, outgoing: boolean): void => {
      const { w, h } = fi(i)
      const p = pose(e, outgoing, w, h)
      if (p.a <= 0.002) return
      ctx.save()
      ctx.globalAlpha *= p.a
      ctx.translate(p.cx, p.cy)
      if (tilt) ctx.rotate(tilt)
      ctx.scale(p.s, p.s * p.sy)
      ctx.translate(-p.cx, -p.cy)
      framed(ctx, look, list[i] ?? null, labels[i] ?? '', i, p.cx - w / 2, p.cy - h / 2, w, h, S)
      ctx.restore()
    }
    const since = t - cues[cur]
    if (cur > 0 && since < slideSec) {
      draw(cur - 1, 1 - eInOut(since / slideSec), true)
      draw(cur, clamp(eBack(since / slideSec, bounce * 0.6), 0, 1.1), false)
    } else {
      const e = cur === 0 ? clamp(eBack(since / L.inSec, bounce), 0, 1.15) : 1
      draw(cur, L.q < 1 ? qe * Math.min(1, e) : e, false)
    }
  }
  ctx.restore()
}

// ── 身后巨字 ──────────────────────────────────────────────────────────

function bigText(ctx: Ctx, text: string, x: number, y: number, size: number, style: string, acc: Accent, family: string, spacing = 0): number {
  setFont(ctx, size, { family, weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const chars = Array.from(text)
  const ws = chars.map((c) => ctx.measureText(c).width)
  const total = ws.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1)
  let cx = x - total / 2
  chars.forEach((ch, i) => {
    const px = cx + ws[i] / 2
    if (style === 'gradient') text3d(ctx, ch, px, y, size, acc, 'center', family, 1.6)
    else if (style === 'outline') {
      ctx.lineWidth = Math.max(2, size * 0.035)
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'
      ctx.strokeText(ch, px, y)
    } else {
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.4)'
      ctx.shadowBlur = size * 0.08
      ctx.shadowOffsetY = size * 0.03
      ctx.fillStyle = '#ffffff'
      ctx.fillText(ch, px, y)
      ctx.restore()
    }
    cx += ws[i] + spacing
  })
  return total
}

const paintBigword: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const L = life(item, v, t, 0.5)
  const face = faceRect(item, box, null)
  const hd = headOf(face)
  const acc = accentOf(v)
  const raw = wstr(v, 'text', '').trim()
  if (!raw) return
  const style = wstr(v, 'style', 'solid')
  const anim = wstr(v, 'anim', 'rise')
  const family = wstr(v, 'font', 'sans')
  const lines = raw.replace(/\*\*/g, '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 2)
  let size = clamp(wnum(v, 'size', 0.32), 0.05, 0.8) * S
  setFont(ctx, size, { family, weight: 900 })
  if (style !== 'vertical') {
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width))
    if (widest > W * 0.96) size *= (W * 0.96) / widest
  }
  // 字的下沿落在头顶往下 cover 个字高处：头只压住底下一小截。两行时整块算，头顶上面放不下就整体缩小
  const cover = clamp(wnum(v, 'cover', 0.18), -0.5, 0.8)
  const nLines = style === 'vertical' ? 1 : lines.length
  const room = hd.top - S * 0.04
  if (style !== 'vertical') size = Math.max(S * 0.1, Math.min(size, room / Math.max(0.3, nLines * 1.02 - cover)))
  const cy = hd.top + size * cover - (nLines * size * 1.02) / 2
  const k = clamp01(t / L.inSec)
  const qe = eOut(L.q)
  const grow = 1 + clamp01(wnum(v, 'drift', 0.3)) * 0.06 * clamp01(t / Math.max(1, L.dur))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha *= clamp01(L.q * 1.5)
  if (style === 'vertical') {
    // 竖排：人两边各一列（字多就拆两半）
    const chars = Array.from(lines.join(''))
    const half = Math.ceil(chars.length / 2)
    const cols = [chars.slice(0, half), chars.slice(half)]
    const vs = Math.min(size, (H * 0.8) / Math.max(1, half) / 1.05)
    cols.forEach((col, ci) => {
      const x = ci === 0 ? clamp(face.x - face.w * 0.75, vs * 0.6, W / 2) : clamp(face.x + face.w * 1.75, W / 2, W - vs * 0.6)
      col.forEach((ch, i) => {
        const kk = clamp01((t - i * 0.06 - ci * 0.15) / L.inSec)
        if (kk <= 0) return
        ctx.save()
        ctx.globalAlpha *= clamp01(kk * 2)
        const y = H * 0.12 + i * vs * 1.05 + (1 - eOut(kk)) * vs * 0.6
        bigText(ctx, ch, x, y + vs / 2, vs, 'solid', acc, family)
        ctx.restore()
      })
    })
    ctx.restore()
    return
  }
  const lh = size * 1.02
  lines.forEach((line, li) => {
    const ly = cy + (li - (lines.length - 1) / 2) * lh
    let dy = 0
    let s = grow
    let a = 1
    let spacing = 0
    let shown = line
    const kk = clamp01(k - li * 0.15)
    if (anim === 'rise') {
      dy = (1 - eOut(kk)) * size * 0.9
      a = clamp01(kk * 2)
    } else if (anim === 'slam') {
      s *= lerp(1.9, 1, eOut(kk))
      a = clamp01(kk * 3)
    } else if (anim === 'slide') {
      a = clamp01(kk * 2)
    } else if (anim === 'type') {
      const n = Array.from(line).length
      shown = Array.from(line).slice(0, Math.ceil(clamp01((t - li * 0.2) / (L.inSec + n * 0.05)) * n)).join('')
    } else if (anim === 'spread') {
      spacing = lerp(-size * 0.15, size * 0.05, eOut(clamp01(t / Math.max(1, L.dur * 0.6))))
      a = clamp01(kk * 2)
    }
    const dx = anim === 'slide' ? (1 - eOut(kk)) * (li % 2 ? W : -W) * 0.6 : 0
    // 收回：往头后面缩下去
    dy += (1 - qe) * size * 0.6
    if (!shown) return
    ctx.save()
    ctx.globalAlpha *= a
    ctx.translate(W / 2 + dx, ly + dy)
    ctx.scale(s, s)
    ctx.translate(-W / 2, -ly)
    if (style === 'echo') {
      for (let e = 4; e >= 1; e -= 1) {
        ctx.save()
        ctx.globalAlpha *= 0.14 * (5 - e)
        bigText(ctx, shown, W / 2, ly - e * size * 0.12, size, 'outline', acc, family, spacing)
        ctx.restore()
      }
      bigText(ctx, shown, W / 2, ly, size, 'gradient', acc, family, spacing)
    } else bigText(ctx, shown, W / 2, ly, size, style, acc, family, spacing)
    ctx.restore()
  })
  ctx.restore()
}

// ── 身后大数字 ────────────────────────────────────────────────────────

const paintNumber: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, S } = frameOf(work)
  const t = timeOf(item)
  const L = life(item, v, t, 0.4)
  const face = faceRect(item, box, null)
  const hd = headOf(face)
  const acc = accentOf(v)
  const raw = wstr(v, 'value', '').trim()
  if (!raw) return
  const m = raw.match(/^(\D*?)(\d+(?:\.\d+)?)(.*)$/)
  const countSec = clamp(wnum(v, 'countSec', 1), 0, 4)
  const ck = countSec > 0.01 ? eOut((t - L.inSec * 0.3) / countSec) : 1
  const numText = m ? `${m[1]}${(parseFloat(m[2]) * ck).toFixed((m[2].split('.')[1] ?? '').length)}` : raw
  const post = m ? m[3] : ''
  const style = wstr(v, 'style', 'gradient')
  let size = clamp(wnum(v, 'size', 0.36), 0.08, 0.8) * S
  setFont(ctx, size, { family: 'unbounded', weight: 900 })
  const full = `${m ? `${m[1]}${m[2]}` : raw}`
  const nw = ctx.measureText(full).width
  setFont(ctx, size * 0.32, { family: 'sans', weight: 900 })
  const pw = ctx.measureText(post).width
  if (nw + pw > W * 0.94) size *= (W * 0.94) / (nw + pw)
  // 数字下沿落在头顶往下 cover 个字高处；头顶上面放不下（连上面那行小字）就缩小
  const cover = clamp(wnum(v, 'cover', 0.15), -0.5, 0.8)
  const hasLabel = Boolean(wstr(v, 'label', '').trim())
  const room = hd.top - S * 0.04
  size = Math.max(S * 0.1, Math.min(size, room / Math.max(0.3, 1 - cover + (hasLabel ? 0.4 : 0))))
  const cy = hd.top + size * cover - size * 0.5
  const k = eBack(t / L.inSec, 1.2)
  const qe = eOut(L.q)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha *= clamp01(k * 2) * clamp01(L.q * 1.5)
  ctx.translate(W / 2, cy + (1 - clamp01(k)) * size * 0.5 + (1 - qe) * size * 0.5)
  const s = clamp(k, 0, 1.1)
  ctx.scale(s, s)
  ctx.translate(-W / 2, -cy)
  setFont(ctx, size, { family: 'unbounded', weight: 900 })
  const shownW = ctx.measureText(numText).width
  setFont(ctx, size * 0.32, { family: 'sans', weight: 900 })
  const postW = ctx.measureText(post).width
  const x0 = W / 2 - (shownW + postW) / 2
  if (style === 'gradient') text3d(ctx, numText, x0 + shownW / 2, cy, size, acc, 'center', 'unbounded', 1.8)
  else {
    setFont(ctx, size, { family: 'unbounded', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (style === 'outline') {
      ctx.lineWidth = Math.max(2, size * 0.03)
      ctx.strokeStyle = '#ffffff'
      ctx.strokeText(numText, x0 + shownW / 2, cy)
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.4)'
      ctx.shadowBlur = size * 0.08
      ctx.fillStyle = '#ffffff'
      ctx.fillText(numText, x0 + shownW / 2, cy)
      ctx.shadowColor = 'transparent'
    }
  }
  if (post) {
    setFont(ctx, size * 0.32, { family: 'sans', weight: 900 })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = size * 0.05
    ctx.fillText(post, x0 + shownW + size * 0.04, cy - size * 0.18)
    ctx.shadowColor = 'transparent'
  }
  const label = wstr(v, 'label', '').trim()
  if (label) {
    const ls = Math.min(size * 0.17, S * 0.06)
    setFont(ctx, ls, { family: 'sans', weight: 800 })
    const lw = ctx.measureText(label).width + ls * 1.4
    const ly = cy - size * 0.68
    ctx.fillStyle = 'rgba(14,16,24,0.78)'
    ctx.fill(rrPath(W / 2 - lw / 2, ly - ls * 0.85, lw, ls * 1.7, ls * 0.85))
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.fillText(label, W / 2, ly + ls * 0.04)
  }
  ctx.restore()
}

// ── 身后图形 ──────────────────────────────────────────────────────────

const paintShape: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const L = life(item, v, t, 0.5)
  const face = faceRect(item, box, null)
  const hd = headOf(face)
  const acc = accentOf(v)
  const kind = wstr(v, 'kind', 'halo')
  const R0 = clamp(wnum(v, 'size', 2.6), 0.5, 8) * face.w * 0.5
  const op = clamp(wnum(v, 'opacity', 0.9), 0.05, 1)
  const cx = hd.cx
  // 圆心在头顶往下一点：光环 / 扩散圈大部分露在头上面，头只挡住下半圈（拱门 / 色块不受影响）
  const cy = kind === 'arch' || kind === 'slab' ? face.y + face.h * 0.45 : hd.top + face.h * 0.25
  const k = eBack(t / L.inSec, 1.1)
  const qe = eOut(L.q)
  const sc = clamp(k, 0, 1.1) * lerp(0.3, 1, qe)
  if (sc <= 0.01) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha *= op * clamp01(L.q * 1.5) * clamp01(k * 2)
  if (kind === 'halo') {
    const r = R0 * sc * (1 + Math.sin(t * 1.8) * 0.025)
    const g = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r)
    g.addColorStop(0, acc.hi)
    g.addColorStop(0.75, acc.solid)
    g.addColorStop(1, acc.lo)
    ctx.shadowColor = acc.hi
    ctx.shadowBlur = S * 0.08
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, TAU)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'
    ctx.lineWidth = Math.max(2, S * 0.005)
    ctx.beginPath()
    ctx.arc(cx, cy, r * 1.08, 0, TAU)
    ctx.stroke()
  } else if (kind === 'rings') {
    for (let i = 0; i < 5; i += 1) {
      const p = ((t * 0.5 + i / 5) % 1)
      ctx.save()
      ctx.globalAlpha *= (1 - p) * 0.9
      ctx.strokeStyle = i % 2 ? '#ffffff' : acc.hi
      ctx.lineWidth = S * 0.012 * (1 - p * 0.6)
      ctx.beginPath()
      ctx.arc(cx, cy, R0 * sc * (0.4 + p * 1.2), 0, TAU)
      ctx.stroke()
      ctx.restore()
    }
  } else if (kind === 'rays') {
    const n = 22
    const rot = t * 0.25
    const far = Math.hypot(W, H)
    for (let i = 0; i < n; i += 1) {
      const a0 = rot + (i / n) * TAU
      const a1 = a0 + (TAU / n) * 0.5
      ctx.fillStyle = i % 2 ? acc.solid : acc.hi
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + Math.cos(a0) * far * sc, cy + Math.sin(a0) * far * sc)
      ctx.lineTo(cx + Math.cos(a1) * far * sc, cy + Math.sin(a1) * far * sc)
      ctx.closePath()
      ctx.fill()
    }
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R0 * 1.4)
    g.addColorStop(0, 'rgba(255,255,255,0.7)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  } else if (kind === 'slab') {
    const w = R0 * 2.4
    const h = H * 1.4
    ctx.translate(cx, cy)
    ctx.rotate(-0.22)
    ctx.scale(1, sc)
    const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0)
    g.addColorStop(0, acc.lo)
    g.addColorStop(1, acc.hi)
    ctx.fillStyle = g
    ctx.fillRect(-w / 2, -h / 2, w, h)
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.fillRect(w / 2 + S * 0.02, -h / 2, S * 0.012, h)
  } else if (kind === 'arch') {
    const w = R0 * 2
    const top = cy - R0 * 0.8
    const h = (H - top) * sc
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.3)'
    ctx.shadowBlur = S * 0.04
    const g = ctx.createLinearGradient(0, top, 0, H)
    g.addColorStop(0, acc.hi)
    g.addColorStop(1, acc.solid)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(cx - w / 2, H + 2)
    ctx.lineTo(cx - w / 2, H - h + w / 2)
    ctx.arc(cx, H - h + w / 2, w / 2, Math.PI, 0)
    ctx.lineTo(cx + w / 2, H + 2)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'
    ctx.lineWidth = Math.max(2, S * 0.006)
    ctx.beginPath()
    ctx.moveTo(cx - w / 2 - S * 0.02, H + 2)
    ctx.lineTo(cx - w / 2 - S * 0.02, H - h + w / 2)
    ctx.arc(cx, H - h + w / 2, w / 2 + S * 0.02, Math.PI, 0)
    ctx.lineTo(cx + w / 2 + S * 0.02, H + 2)
    ctx.stroke()
  } else {
    for (let i = 0; i < 5; i += 1) {
      const bx = cx + Math.sin(t * 0.5 + i * 2.1) * R0 * 1.2 + (hash(i) - 0.5) * W * 0.5
      const by = cy + Math.cos(t * 0.4 + i * 1.3) * R0 * 0.8 + (hash(i * 3.3) - 0.5) * H * 0.3
      const r = R0 * (0.5 + hash(i * 5.1) * 0.6) * sc
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, r)
      g.addColorStop(0, i % 2 ? `${acc.hi}cc` : 'rgba(255,255,255,0.7)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(bx - r, by - r, r * 2, r * 2)
    }
  }
  ctx.restore()
}

// ── 身后跑马灯 ────────────────────────────────────────────────────────

const paintMarquee: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, S } = frameOf(work)
  const t = timeOf(item)
  const L = life(item, v, t, 0.45)
  const face = faceRect(item, box, null)
  const hd = headOf(face)
  const acc = accentOf(v)
  const look = wstr(v, 'look', 'band')
  const size = clamp(wnum(v, 'size', 0.08), 0.02, 0.3) * S
  const ang = (clamp(wnum(v, 'angle', -8), -45, 45) * Math.PI) / 180
  const yRel = clamp(wnum(v, 'y', -0.35), -2, 3)
  const baseY = hd.top + (face.y + face.h - hd.top) * yRel
  const speed = clamp(wnum(v, 'speed', 1), 0.05, 5)
  const bands = [wstr(v, 'text', '').trim(), wstr(v, 'text2', '').trim()].filter(Boolean)
  const k = eOut(t / L.inSec) * eOut(L.q)
  if (k <= 0.001) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  bands.forEach((txt, bi) => {
    const unit = `${txt}   ·   `
    const family = 'sans'
    setFont(ctx, size, { family, weight: 900 })
    const uw = ctx.measureText(unit).width
    const bh = size * 1.7
    const y = baseY + bi * bh * 1.6
    const a = bi ? -ang * 0.8 : ang
    const dir = bi ? 1 : -1
    const off = ((t * speed * S * 0.25 * dir) % uw + uw) % uw
    ctx.save()
    ctx.translate(W / 2, y)
    ctx.rotate(a)
    ctx.scale(1, k)
    const span = Math.hypot(W, W) * 1.2
    if (look !== 'outline') {
      ctx.fillStyle = look === 'dark' ? '#101218' : acc.solid
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = size * 0.4
      ctx.fillRect(-span / 2, -bh / 2, span, bh)
      ctx.shadowColor = 'transparent'
    }
    setFont(ctx, look === 'outline' ? size * 1.6 : size, { family, weight: 900 })
    const uw2 = look === 'outline' ? ctx.measureText(unit).width : uw
    const off2 = look === 'outline' ? (off * uw2) / uw : off
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    for (let x = -span / 2 - off2; x < span / 2; x += uw2) {
      if (look === 'outline') {
        ctx.lineWidth = Math.max(2, size * 0.05)
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'
        ctx.strokeText(unit, x, size * 0.05)
      } else {
        ctx.fillStyle = '#ffffff'
        ctx.fillText(unit, x, size * 0.06)
      }
    }
    ctx.restore()
  })
  ctx.restore()
}

export const EB3S3_LAYER_IDS: ReadonlySet<string> = new Set(EB3S3_LAYER_ASSETS.map((d) => d.id))

export const EB3S3_LAYER_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s3-media': paintMedia,
  'fx-eb3s3-bigword': paintBigword,
  'fx-eb3s3-number': paintNumber,
  'fx-eb3s3-shape': paintShape,
  'fx-eb3s3-marquee': paintMarquee
}

export type { Box }
