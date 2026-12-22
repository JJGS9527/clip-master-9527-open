/**
 * 「多层版式」第七种剪辑风格（绿野光带）元件车间 · 第二批：草地版式和更多场合。和第一批同一套语言
 * （规整白边圆角卡 + 细绿内线、圆体渐变粗字、发光光带、白云、光点、叶子）。
 *
 * - fx-eb3s7-layout   草地版式：主画面从草地窗框连续变形成别的排法，讲完变回去 ——
 *                     side 人在右边一张卡、左边字标 + 圆体大标题 / top 人在下半、上面一朵云托着大标题 /
 *                     circle 人缩成圆窗、外面一圈同心弧线和转着的光带 / pip 素材铺成大卡、人缩成右下角小卡 /
 *                     duo 人和素材两张卡并排、中间一笔光带连起来 / polaroid 人和两张素材做成拍立得散在草地上
 * - fx-eb3s7-tag      标注：从画面里一个点拉出一条发光光带，末端一张白色圆角小牌（叶子 + 字）
 * - fx-eb3s7-steps    叶子时间轴：叶子节点排成一排，光带一段段连过去，讲到哪步哪步亮起来
 * - fx-eb3s7-marquee  云朵字带：一条白云带横穿画面，上面的圆体字一直往一边飘
 * - fx-eb3s7-bubble   云朵气泡：一朵云形气泡从人旁边飘出来，字一个个打出来（评论 / 提问 / 心里话）
 * - fx-eb3s7-rating   发光评分：几片叶子 / 星光一个个亮起来（半个也有），旁边圆体大分数
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { numParam as wnum, strParam as wstr, type MotionParamDef } from './motionParams'
import { rrPath } from './fxZen'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { card, cloud, cloudBand, glowStroke, grass, lifeOf, logoBlock, rgbOf, rings, roundLine, shade, sparkles, sunGreen, zoneOf, type RGB } from './fxEb3e'
import { leaf, plate, roundBlock } from './fxEb3s7'
import { C, I, R, Sel, T, clamp, clamp01, faceRect, frameOf, lerp, sec, setFont, timeOf, type Box, type Ctx } from './fxWgKit'
import { picts } from './fxEb3s1Kit'
import { S_ANIMS, TAU, contentOf, cuesOfTimes, curAt, enter, inRect, lerpL, mainCover, morphOf, nearFace, typed, wrapLines, type LRect } from './fxEb3Lay'

const GREEN = (): MotionParamDef => C('color', '主绿色（一条片子只用一种，和草地窗框一致）', '#38a84a')
const IN = (def: number, label = '入场用时'): MotionParamDef => sec(R('inSec', label, 'anim', 0.1, 3, 0.01, def))
const OUT = (def: number, label = '结尾收走（0 = 直接消失）'): MotionParamDef => sec(R('outSec', label, 'anim', 0, 1.5, 0.01, def))
const ANIM = (): MotionParamDef => Sel('anim', '内容怎么出来', 'anim', 'pop', S_ANIMS)
const POS = (): MotionParamDef =>
  Sel('pos', '放哪', 'transform', 'auto', [
    ['auto', '自动（脸上下哪边空放哪边，不压脸）'],
    ['top', '上方'],
    ['middle', '中间'],
    ['bottom', '下方']
  ])
const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)
const GLOW = '#f4ffe6'

export const S7_LAYOUTS: Array<[string, string]> = [
  ['side', '人在右边一张卡，左边字标 + 圆体大标题（默认）'],
  ['top', '人在下半，上面一朵云托着大标题'],
  ['circle', '人缩成圆窗，外面一圈同心弧线和转着的光带，下面标题'],
  ['pip', '素材铺成一张大卡，人缩成右下角的小卡'],
  ['duo', '人和素材两张卡并排，中间一笔光带连起来（各带小标题）'],
  ['polaroid', '人和两张素材做成拍立得，歪着散在草地上']
]

// ── 元件表 ────────────────────────────────────────────────────────────

export const EB3S7B_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s7-layout',
    name: '风格7·草地版式（主画面从草地窗框变形成 侧栏标题 / 云上标题 / 圆窗 / 画中画 / 并排卡 / 拍立得，讲完变回去）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      GREEN(),
      Sel('layout', '版式', 'look', 'side', S7_LAYOUTS),
      T('title', '标题（| 分行，**词** 深绿）', '早睡|三十天'),
      T('logo', '方块字标（side 用，2–4 个字母 / 字；空 = 不要）', ''),
      T('sub', '标题下面一行小字（空 = 不要）', ''),
      I('img', '素材 1（素材位：pip / duo / polaroid 用）'),
      I('img2', '素材 2（polaroid 用）'),
      { ...T('items', '卡片的小标题 / 拍立得上的字（| 分隔；duo 是 人 | 素材）', ''), when: [{ key: 'layout', is: ['pip', 'duo', 'polaroid'] }] },
      { ...T('times', 'polaroid：第几张素材落下来的秒数（逗号分隔；空 = 依次）', ''), when: [{ key: 'layout', is: ['polaroid'] }] },
      ANIM(),
      R('margin', '草地窗框的边宽（和窗框一致）', 'look', 0.02, 0.12, 0.001, 0.05),
      IN(0.7, '从窗框变过来的用时'),
      OUT(0.5, '变回窗框的用时（0 = 不变回去）')
    ]
  },
  {
    id: 'fx-eb3s7-tag',
    name: '风格7·标注（从画面里一个点拉出一条发光光带，末端白色圆角小牌）',
    category: 'eb3',
    durationFrames: 75,
    params: [
      GREEN(),
      T('text', '小牌上的字', '早睡'),
      T('sub', '小牌下面一行小字（空 = 不要）', ''),
      R('x', '指向的点·横（0 = 自动：人脸旁边）', 'transform', 0, 1, 0.005, 0),
      R('y', '指向的点·纵（0 = 自动）', 'transform', 0, 1, 0.005, 0),
      Sel('side', '小牌在点的哪边', 'transform', 'auto', [
        ['auto', '自动（往画面空的一边）'],
        ['left', '左边'],
        ['right', '右边']
      ]),
      IN(0.6),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3s7-steps',
    name: '风格7·叶子时间轴（叶子节点排一排，光带一段段连过去，讲到哪步哪步亮）',
    category: 'eb3',
    durationFrames: 150,
    params: [GREEN(), T('items', '每一步（| 分隔，2–5 步）', '起床|运动|早餐'), T('times', '讲到第几步的秒数（逗号分隔；空 = 平均分）', ''), T('title', '上面的小标题（空 = 不要）', ''), POS(), IN(0.5), OUT(0.3)]
  },
  {
    id: 'fx-eb3s7-marquee',
    name: '风格7·云朵字带（一条白云带横穿画面，圆体字一直往一边飘）',
    category: 'eb3',
    durationFrames: 120,
    params: [
      GREEN(),
      T('text', '带子上的字（会重复，* 隔开）', '早睡 * 早起 * 好心情'),
      Sel('pos', '放哪', 'transform', 'auto', [
        ['auto', '自动（避开脸）'],
        ['top', '上方'],
        ['middle', '中间'],
        ['bottom', '下方']
      ]),
      R('speed', '飘多快（每秒走几个字）', 'anim', 0, 6, 0.1, 1.6),
      IN(0.5),
      OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3s7-bubble',
    name: '风格7·云朵气泡（云形气泡从人旁边飘出来，字一个个打出来：评论 / 提问 / 心里话）',
    category: 'eb3',
    durationFrames: 105,
    params: [
      GREEN(),
      T('text', '气泡里的话', '每天几点睡比较好？'),
      T('name', '评论人名字（comment 用）', '阿树'),
      Sel('variant', '样式', 'look', 'comment', [
        ['comment', '评论（叶子头像 + 名字 + 一段话，默认）'],
        ['question', '提问（大问号 + 一句话）'],
        ['think', '心里话（云朵气泡 + 三个小云点）']
      ]),
      Sel('side', '在人的哪边', 'transform', 'auto', [
        ['auto', '自动（空的一边）'],
        ['left', '左边'],
        ['right', '右边']
      ]),
      R('cps', '每秒打几个字', 'anim', 4, 40, 1, 14),
      IN(0.5),
      OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3s7-rating',
    name: '风格7·发光评分（叶子一个个亮起来，半个也有，旁边圆体大分数）',
    category: 'eb3',
    durationFrames: 105,
    params: [GREEN(), T('score', '分数', '4.5'), R('max', '满分（几片叶子）', 'look', 3, 10, 1, 5), T('label', '下面一行说明', '睡眠质量'), POS(), IN(0.5), OUT(0.3)]
  }
]

export const EB3S7B_IDS: ReadonlySet<string> = new Set(EB3S7B_EFFECT_ASSETS.map((d) => d.id))
/** 版式重画整层 1（和草地窗框同档）→ 时间轴 / 气泡 / 评分 5 → 标注 / 字带 7 */
export const EB3S7B_ORDER: Readonly<Record<string, number>> = {
  'fx-eb3s7-layout': 1,
  'fx-eb3s7-steps': 5,
  'fx-eb3s7-bubble': 5,
  'fx-eb3s7-rating': 5,
  'fx-eb3s7-tag': 7,
  'fx-eb3s7-marquee': 7
}

// ── 草地版式 ──────────────────────────────────────────────────────────

type Plan = { main: LRect; circle: boolean; polaroid: boolean; title: Box | null; mats: LRect[] }

function planOf(layout: string, W: number, H: number, S: number, land: boolean): Plan {
  const R0 = (x: number, y: number, w: number, h: number, r: number, rot = 0): LRect => ({ x, y, w, h, r, rot })
  const base = { circle: false, polaroid: false }
  if (land) {
    switch (layout) {
      case 'top':
        return { ...base, main: R0(W * 0.28, H * 0.36, W * 0.44, H * 0.5, S * 0.04), title: { x: W * 0.12, y: H * 0.05, w: W * 0.76, h: H * 0.26 }, mats: [] }
      case 'circle':
        return { ...base, circle: true, main: R0(W * 0.1, H * 0.14, H * 0.64, H * 0.64, H * 0.32), title: { x: W * 0.52, y: H * 0.24, w: W * 0.42, h: H * 0.44 }, mats: [] }
      case 'pip':
        return { ...base, main: R0(W * 0.74, H * 0.52, W * 0.2, H * 0.32, S * 0.03), title: { x: W * 0.06, y: H * 0.74, w: W * 0.62, h: H * 0.16 }, mats: [R0(W * 0.06, H * 0.08, W * 0.74, H * 0.62, S * 0.04)] }
      case 'duo':
        return { ...base, main: R0(W * 0.06, H * 0.2, W * 0.4, H * 0.56, S * 0.04, -0.02), title: { x: W * 0.1, y: H * 0.03, w: W * 0.8, h: H * 0.15 }, mats: [R0(W * 0.54, H * 0.2, W * 0.4, H * 0.56, S * 0.04, 0.02)] }
      case 'polaroid':
        return { ...base, polaroid: true, main: R0(W * 0.34, H * 0.12, W * 0.32, H * 0.62, S * 0.01, -0.03), title: null, mats: [R0(W * 0.06, H * 0.2, W * 0.26, H * 0.46, S * 0.01, -0.12), R0(W * 0.68, H * 0.22, W * 0.26, H * 0.46, S * 0.01, 0.1)] }
      default:
        return { ...base, main: R0(W * 0.5, H * 0.1, W * 0.44, H * 0.72, S * 0.04, 0.02), title: { x: W * 0.05, y: H * 0.16, w: W * 0.42, h: H * 0.6 }, mats: [] }
    }
  }
  switch (layout) {
    case 'top':
      return { ...base, main: R0(W * 0.07, H * 0.37, W * 0.86, H * 0.42, S * 0.04), title: { x: W * 0.08, y: H * 0.08, w: W * 0.84, h: H * 0.24 }, mats: [] }
    case 'circle':
      return { ...base, circle: true, main: R0(W * 0.17, H * 0.17, W * 0.66, W * 0.66, W * 0.33), title: { x: W * 0.08, y: H * 0.58, w: W * 0.84, h: H * 0.17 }, mats: [] }
    case 'pip':
      return { ...base, main: R0(W * 0.58, H * 0.54, W * 0.36, H * 0.24, S * 0.03), title: { x: W * 0.07, y: H * 0.07, w: W * 0.86, h: H * 0.12 }, mats: [R0(W * 0.06, H * 0.21, W * 0.88, H * 0.42, S * 0.04)] }
    case 'duo':
      return { ...base, main: R0(W * 0.05, H * 0.27, W * 0.43, H * 0.38, S * 0.04, -0.03), title: { x: W * 0.07, y: H * 0.07, w: W * 0.86, h: H * 0.15 }, mats: [R0(W * 0.52, H * 0.29, W * 0.43, H * 0.38, S * 0.04, 0.03)] }
    case 'polaroid':
      // 两张素材拍立得歪在上面，人那张大的压在下半，彼此只叠一个角
      return { ...base, polaroid: true, main: R0(W * 0.14, H * 0.32, W * 0.72, H * 0.44, S * 0.01, -0.03), title: null, mats: [R0(W * 0.04, H * 0.07, W * 0.46, H * 0.24, S * 0.01, -0.09), R0(W * 0.5, H * 0.09, W * 0.46, H * 0.24, S * 0.01, 0.07)] }
    default:
      return { ...base, main: R0(W * 0.42, H * 0.2, W * 0.53, H * 0.52, S * 0.04, 0.025), title: { x: W * 0.05, y: H * 0.22, w: W * 0.36, h: H * 0.46 }, mats: [] }
  }
}

/** 拍立得：白色厚边（底下更厚）+ 投影，底边写一行字 */
function polaroid(ctx: Ctx, rgb: RGB, r: LRect, S: number, paint: (x: number, y: number, w: number, h: number) => void, caption: string): void {
  const pad = Math.min(r.w, r.h) * 0.06
  const bottom = pad * 3.2
  inRect(ctx, r, () => {
    ctx.save()
    ctx.shadowColor = 'rgba(20,60,10,0.35)'
    ctx.shadowBlur = S * 0.035
    ctx.shadowOffsetY = S * 0.012
    ctx.fillStyle = '#fdfdf6'
    ctx.fillRect(r.x, r.y, r.w, r.h)
    ctx.restore()
    const ix = r.x + pad
    const iy = r.y + pad
    const iw = r.w - pad * 2
    const ih = r.h - pad - bottom
    ctx.save()
    ctx.beginPath()
    ctx.rect(ix, iy, iw, ih)
    ctx.clip()
    paint(ix, iy, iw, ih)
    ctx.restore()
    if (caption) {
      let fs = Math.max(bottom * 0.55, S * 0.03)
      setFont(ctx, fs, { family: 'round', weight: 900 })
      const tw = ctx.measureText(caption).width
      if (tw > iw * 0.9) fs *= (iw * 0.9) / tw
      setFont(ctx, fs, { family: 'round', weight: 900 })
      ctx.fillStyle = shade(rgb, 0.4)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(caption, r.x + r.w / 2, r.y + r.h - bottom / 2)
    }
    // 一小条胶带
    ctx.save()
    ctx.translate(r.x + r.w / 2, r.y)
    ctx.rotate(-0.06)
    ctx.fillStyle = shade(rgb, -0.55, 0.8)
    ctx.fillRect(-r.w * 0.12, -pad * 0.7, r.w * 0.24, pad * 1.4)
    ctx.restore()
  })
}

const paintLayout: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3s7-layout', work)
  if (!snap) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const layout = wstr(v, 'layout', 'side')
  const anim = wstr(v, 'anim', 'pop')
  const inSec = clamp(wnum(v, 'inSec', 0.7), 0, 3)
  const outSec = clamp(wnum(v, 'outSec', 0.5), 0, 2)
  const e = morphOf(t, dur, inSec, outSec)
  const cK = contentOf(t, dur, inSec, outSec)
  const m = clamp(wnum(v, 'margin', 0.05), 0, 0.15) * S
  const from: LRect = { x: m, y: m * 1.3, w: W - m * 2, h: H - m * 3.2, r: S * 0.04, rot: 0 }
  const plan = planOf(layout, W, H, S, land)
  const mainR = lerpL(from, plan.main, e)
  const mats = picts(v, tools.image, 2)
  const labels = pipes(wstr(v, 'items', ''))
  const ck = cK()
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  const g = grass(W, H, rgb)
  if (g) {
    const s = 1.03 + 0.01 * Math.sin(t * 0.3)
    ctx.drawImage(g, (W - W * s) / 2 + Math.sin(t * 0.21) * S * 0.004, (H - H * s) / 2, W * s, H * s)
  } else {
    ctx.fillStyle = shade(rgb, 0)
    ctx.fillRect(0, 0, W, H)
  }
  rings(ctx, -S * 0.12, H * 0.48, S * 0.38, S, 1, t, -1.2, 1.2)
  rings(ctx, W + S * 0.12, H * 0.78, S * 0.32, S, 1, t, Math.PI - 1.1, Math.PI + 1.1)
  // 圆窗：外面一圈同心弧线 + 转着的光带
  if (plan.circle && ck > 0.01) {
    const cx = mainR.x + mainR.w / 2
    const cy = mainR.y + mainR.h / 2
    const rr = Math.min(mainR.w, mainR.h) / 2
    rings(ctx, cx, cy, rr * 1.12, S, ck, t, -Math.PI, Math.PI)
    const p = new Path2D()
    const a0 = t * 0.9
    p.arc(cx, cy, rr * 1.28, a0, a0 + TAU * 0.62 * easeOut(ck))
    glowStroke(ctx, p, Math.max(2, S * 0.008), GLOW, 0.9)
  }
  // 云上标题：一朵大云垫在标题后面
  if (layout === 'top' && plan.title && ck > 0.01) {
    const tb = plan.title
    ctx.save()
    ctx.globalAlpha *= ck
    cloud(ctx, tb.x + tb.w * 0.5, tb.y + tb.h * 0.92 + (1 - ck) * S * 0.08, tb.w * 1.05, 13, rgb)
    ctx.restore()
  }
  // 素材（主画面后面先画）
  const cues = cuesOfTimes(wstr(v, 'times', ''), plan.mats.length, dur, 0)
  plan.mats.forEach((mr, i) => {
    const k = plan.polaroid ? clamp01(Math.min(cK(i, 0.12), (t - cues[i] + 0.6) / 0.5)) : cK(i)
    const lab = labels[layout === 'duo' ? 1 : plan.polaroid ? i + 1 : i] ?? ''
    enter(ctx, plan.polaroid ? 'drop' : anim, k, mr.x + mr.w / 2, mr.y + mr.h / 2, S, i % 2 ? 1 : -1, () => {
      if (plan.polaroid)
        polaroid(ctx, rgb, mr, S, (x, y, w, h) => {
          const p = mats[i]
          if (p) {
            const s = Math.max(w / p.iw, h / p.ih)
            ctx.drawImage(p.img, x + (w - p.iw * s) / 2, y + (h - p.ih * s) / 2, p.iw * s, p.ih * s)
          } else {
            ctx.fillStyle = sunGreen(rgb)
            ctx.fillRect(x, y, w, h)
          }
        }, lab)
      else inRect(ctx, mr, () => card(ctx, rgb, mats[i] ?? null, mr.x, mr.y, mr.w, mr.h, S, lab))
    })
  })
  // duo：中间一笔光带把两张卡连起来
  if (layout === 'duo' && ck > 0.01) {
    const a = plan.main
    const b = plan.mats[0]
    const x0 = a.x + a.w * 0.82
    const x1 = b.x + b.w * 0.18
    const y = a.y + a.h + S * 0.05
    const p = new Path2D()
    const N = 24
    for (let i = 0; i <= N * easeInOut(ck); i += 1) {
      const u = i / N
      const x = lerp(x0, x1, u)
      const yy = y + Math.sin(u * Math.PI) * S * 0.05
      if (i === 0) p.moveTo(x, yy)
      else p.lineTo(x, yy)
    }
    glowStroke(ctx, p, Math.max(2, S * 0.008), GLOW, 0.9)
  }
  // 主画面
  if (plan.polaroid) {
    const pr = mainR
    const lab = labels[0] ?? ''
    if (e < 0.5) {
      // 前半段先按窗框的样子变过去，后半段换成拍立得
      inRect(ctx, pr, () => {
        ctx.save()
        ctx.clip(rrPath(pr.x, pr.y, pr.w, pr.h, pr.r))
        mainCover(ctx, snap, W, H, box, face, pr)
        ctx.restore()
      })
    } else polaroid(ctx, rgb, pr, S, (x, y, w, h) => mainCover(ctx, snap, W, H, box, face, { x, y, w, h }), lab)
  } else {
    const rad = plan.circle ? lerp(from.r, Math.min(mainR.w, mainR.h) / 2, e) : mainR.r
    inRect(ctx, mainR, () => {
      const bw = Math.max(2, S * 0.008)
      ctx.save()
      ctx.shadowColor = 'rgba(20,60,10,0.35)'
      ctx.shadowBlur = S * 0.04
      ctx.shadowOffsetY = S * 0.012
      ctx.fillStyle = '#ffffff'
      ctx.fill(rrPath(mainR.x - bw, mainR.y - bw, mainR.w + bw * 2, mainR.h + bw * 2, rad + bw))
      ctx.restore()
      ctx.save()
      ctx.clip(rrPath(mainR.x, mainR.y, mainR.w, mainR.h, rad))
      mainCover(ctx, snap, W, H, box, face, mainR)
      ctx.restore()
      ctx.strokeStyle = shade(rgb, -0.3, 0.9)
      ctx.lineWidth = Math.max(1, S * 0.0025)
      ctx.stroke(rrPath(mainR.x + S * 0.01, mainR.y + S * 0.01, mainR.w - S * 0.02, mainR.h - S * 0.02, Math.max(0, rad - S * 0.01)))
    })
    if (layout === 'duo' && labels[0]) {
      const lab = labels[0]
      const ts = S * 0.034
      setFont(ctx, ts, { family: 'round', weight: 900 })
      const tw = ctx.measureText(lab).width + ts * 1.4
      const lx = mainR.x + mainR.w / 2 - tw / 2
      const ly = mainR.y + mainR.h - ts * 0.85
      ctx.save()
      ctx.globalAlpha *= ck
      ctx.fillStyle = shade(rgb, 0.15)
      ctx.fill(rrPath(lx, ly, tw, ts * 1.7, ts * 0.85))
      ctx.lineWidth = Math.max(2, S * 0.005)
      ctx.strokeStyle = '#ffffff'
      ctx.stroke(rrPath(lx, ly, tw, ts * 1.7, ts * 0.85))
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(lab, lx + tw / 2, ly + ts * 0.9)
      ctx.restore()
    }
  }
  // 标题（side：字标 + 标题 + 小字；其余：圆体大字）
  const lines = pipes(wstr(v, 'title', ''))
  const sub = wstr(v, 'sub', '').trim()
  if (plan.title && (lines.length || sub)) {
    const tb = plan.title
    const tk = cK(1)
    enter(ctx, anim, tk, tb.x + tb.w / 2, tb.y + tb.h / 2, S, -1, () => {
      const logo = wstr(v, 'logo', '').trim()
      let top = tb.y
      if (layout === 'side' && logo) {
        const ls = Math.min(tb.w * 0.36, S * 0.11)
        const hgt = logoBlock(ctx, rgb, logo, tb.x + tb.w / 2 - ls * 0.82, top, ls, 1)
        top += hgt + S * 0.03
      }
      const subH = sub ? S * 0.05 : 0
      const h = tb.y + tb.h - top - subH
      if (lines.length) roundBlock(ctx, rgb, lines, tb.x + tb.w / 2, top + h / 2, S * (land ? 0.1 : 0.12), tb.w * 0.95, h, 1)
      if (sub) {
        setFont(ctx, S * 0.03, { family: 'round', weight: 800 })
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.shadowColor = 'rgba(20,60,10,0.5)'
        ctx.shadowBlur = S * 0.01
        ctx.fillText(sub, tb.x + tb.w / 2, tb.y + tb.h - subH / 2, tb.w)
      }
    })
  }
  sparkles(ctx, W, H, S, t, Math.round(20 * ck), 5, { x: face.x - face.w * 0.4, y: face.y - face.h * 0.4, w: face.w * 1.8, h: face.h * 1.8 })
  cloudBand(ctx, W, H - m * 0.4, S, rgb, t, 1)
  ctx.restore()
}

// ── 标注 ──────────────────────────────────────────────────────────────

const paintTag: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S } = frameOf(work)
  const { tin: t, kOut } = lifeOf(v, item, 0.6, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const sideArg = wstr(v, 'side', 'auto')
  const side = sideArg === 'left' ? -1 : sideArg === 'right' ? 1 : face.x + face.w / 2 < W / 2 ? 1 : -1
  const x0 = wnum(v, 'x', 0)
  const y0 = wnum(v, 'y', 0)
  const [px, py] = x0 > 0.001 || y0 > 0.001 ? [x0 * W, y0 * H] : nearFace(face, W, side)
  const text = wstr(v, 'text', '').trim()
  const sub = wstr(v, 'sub', '').trim()
  const lx = clamp(px + side * S * 0.28, W * 0.2, W * 0.8)
  // 小牌落在脸上就挪到头顶上方（不压脸）
  const onFace = lx > face.x - S * 0.12 && lx < face.x + face.w + S * 0.12 && py - S * 0.14 > face.y - S * 0.06 && py - S * 0.14 < face.y + face.h
  const ly = clamp(onFace ? face.y - S * 0.09 : py - S * 0.14, H * 0.1, H * 0.76)
  const draw = easeInOut(clamp01(t / 0.55))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  // 起点一颗光点
  const glowR = S * 0.03 * (0.8 + 0.2 * Math.sin(t * 5))
  const gg = ctx.createRadialGradient(px, py, 0, px, py, glowR)
  gg.addColorStop(0, 'rgba(255,255,240,1)')
  gg.addColorStop(1, 'rgba(255,255,240,0)')
  ctx.fillStyle = gg
  ctx.fillRect(px - glowR, py - glowR, glowR * 2, glowR * 2)
  const p = new Path2D()
  const N = 24
  const mx = (px + lx) / 2
  const my = Math.min(py, ly) - S * 0.07
  for (let i = 0; i <= N * draw; i += 1) {
    const u = i / N
    const x = (1 - u) * (1 - u) * px + 2 * (1 - u) * u * mx + u * u * lx
    const y = (1 - u) * (1 - u) * py + 2 * (1 - u) * u * my + u * u * ly
    if (i === 0) p.moveTo(x, y)
    else p.lineTo(x, y)
  }
  glowStroke(ctx, p, Math.max(2, S * 0.006), GLOW, 0.95)
  if (text) {
    const k = clamp(easeBack((t - 0.4) / 0.4, 1.6), 0, 1.15)
    const fs = S * 0.055
    setFont(ctx, fs, { family: 'round', weight: 900 })
    const tw = ctx.measureText(text).width + fs * 2.4
    const th = fs * 1.9
    ctx.save()
    ctx.translate(lx, ly)
    ctx.scale(k, k)
    plate(ctx, rgb, -tw / 2, -th / 2, tw, th, S, 'rgba(255,255,255,0.97)', 0)
    leaf(ctx, rgb, -tw / 2 + fs * 0.85, 0, fs * 0.5, '', true)
    setFont(ctx, fs, { family: 'round', weight: 900 })
    ctx.fillStyle = shade(rgb, 0.4)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, -tw / 2 + fs * 1.6, fs * 0.04)
    ctx.restore()
    if (sub) {
      ctx.save()
      ctx.globalAlpha *= clamp01((t - 0.6) / 0.3)
      // 小字垫一条深绿圆角底，亮背景上也看得清
      const ss = fs * 0.62
      setFont(ctx, ss, { family: 'round', weight: 800 })
      const sw = ctx.measureText(sub).width + ss * 1.2
      ctx.fillStyle = shade(rgb, 0.35, 0.92)
      ctx.fill(rrPath(lx - sw / 2, ly + th * 0.62, sw, ss * 1.6, ss * 0.8))
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(sub, lx, ly + th * 0.62 + ss * 0.82)
      ctx.restore()
    }
  }
  ctx.restore()
}

// ── 叶子时间轴 ────────────────────────────────────────────────────────

const paintSteps: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  // 入场（白牌展开、底线铺开、叶子一个个弹出）走按「入场用时」伸缩的时钟 tin；讲到第几步照常按 t
  const { t, tin, dur, kOut } = lifeOf(v, item, 0.5, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const items = pipes(wstr(v, 'items', '')).slice(0, 5)
  const n = Math.max(1, items.length)
  const title = wstr(v, 'title', '').trim()
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.24)
  const cues = cuesOfTimes(wstr(v, 'times', ''), n, dur, 0.2)
  const cur = curAt(cues, t)
  const titleH = title ? Math.min(zone.h * 0.28, S * 0.07) : 0
  const r = Math.min((zone.w / n) * 0.3, (zone.h - titleH) * 0.3)
  const cy = zone.y + titleH + (zone.h - titleH) * 0.38
  const xs = items.map((_, i) => zone.x + (zone.w * (i + 0.5)) / n)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 一张半透明白牌垫底（亮背景上字也看得清），从中间横向展开
  {
    const pk = easeOut(clamp01(tin / 0.35))
    const py0 = zone.y - S * 0.01
    const ph = Math.min(zone.h + S * 0.02, cy + r * 2.4 - py0)
    if (pk > 0.01) plate(ctx, rgb, zone.x + (zone.w * (1 - pk)) / 2, py0, zone.w * pk, ph, S, 'rgba(255,255,255,0.86)', 0)
  }
  ctx.globalAlpha = kOut
  if (title) roundLine(ctx, rgb, title, zone.x + zone.w / 2, zone.y + titleH * 0.5, titleH * 0.72, clamp01(tin / 0.5))
  // 一条淡白底线 + 讲到的地方一笔发光光带（弯弯的）
  const wave = (u: number): number => cy + Math.sin(u * Math.PI * (n - 1)) * r * 0.25
  if (n > 1) {
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'
    ctx.lineWidth = Math.max(2, S * 0.004)
    ctx.beginPath()
    for (let i = 0; i <= 40; i += 1) {
      const u = i / 40
      const x = lerp(xs[0], xs[n - 1], u * easeOut(clamp01(tin / 0.6)))
      if (i === 0) ctx.moveTo(x, wave(u))
      else ctx.lineTo(x, wave(u))
    }
    ctx.stroke()
    ctx.restore()
    if (cur >= 0) {
      const at = cur === 0 ? 0 : cur - 1 + easeInOut(clamp01((t - cues[cur]) / 0.45))
      const u1 = clamp01(at / (n - 1))
      if (u1 > 0.001) {
        const p = new Path2D()
        for (let i = 0; i <= 40; i += 1) {
          const u = (i / 40) * u1
          const x = lerp(xs[0], xs[n - 1], u)
          if (i === 0) p.moveTo(x, wave(u))
          else p.lineTo(x, wave(u))
        }
        glowStroke(ctx, p, Math.max(2, S * 0.007), GLOW, 0.95)
      }
    }
  }
  items.forEach((label, i) => {
    const k = clamp(easeBack((tin - i * 0.1) / 0.45, 1.5), 0, 1.15)
    if (k <= 0.001) return
    const reached = i <= cur
    const active = i === cur
    ctx.save()
    ctx.translate(xs[i], cy)
    const s = k * (active ? 1.15 + 0.05 * Math.sin(t * 5) : 1)
    ctx.scale(s, s)
    leaf(ctx, rgb, 0, 0, r, String(i + 1), reached)
    ctx.restore()
    if (active) {
      const gr = ctx.createRadialGradient(xs[i], cy, 0, xs[i], cy, r * 1.8)
      gr.addColorStop(0, 'rgba(255,255,230,0.35)')
      gr.addColorStop(1, 'rgba(255,255,230,0)')
      ctx.fillStyle = gr
      ctx.fillRect(xs[i] - r * 1.8, cy - r * 1.8, r * 3.6, r * 3.6)
    }
    ctx.save()
    ctx.globalAlpha *= clamp01(k) * (reached || cur < 0 ? 1 : 0.6)
    let fs = Math.min(r * 0.62, S * 0.05)
    setFont(ctx, fs, { family: 'round', weight: 900 })
    const tw = ctx.measureText(label).width
    if (tw > (zone.w / n) * 0.95) fs *= ((zone.w / n) * 0.95) / tw
    roundLine(ctx, rgb, label, xs[i], cy + r * 1.6, fs, 1)
    ctx.restore()
  })
  ctx.restore()
}

// ── 云朵字带 ──────────────────────────────────────────────────────────

const paintMarquee: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { t, kOut } = lifeOf(v, item, 0.5, 0.35)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const pos = wstr(v, 'pos', 'auto')
  const text = wstr(v, 'text', '早睡').trim() || '早睡'
  const speed = clamp(wnum(v, 'speed', 1.6), 0, 10)
  const zone = zoneOf(pos, W, H, face, land, 0.15)
  const cy = pos === 'middle' ? H * 0.5 : zone.y + zone.h / 2
  const bh = S * 0.1
  const k = easeOut(clamp01(t / clamp(wnum(v, 'inSec', 0.5), 0.05, 3)))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut * clamp01(k * 1.5)
  ctx.translate(0, (1 - k) * S * 0.08)
  // 带子：一排白云连成一条（上下各一排云，中间白底）
  const w = S * 0.3
  const off = (t * S * 0.02) % (w * 0.7)
  for (let i = -1; i < W / (w * 0.7) + 2; i += 1) {
    const x = i * w * 0.7 - off
    cloud(ctx, x, cy - bh * 0.15 + Math.sin(i * 1.3) * S * 0.008, w, 3 + i * 5, rgb)
  }
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, cy - bh * 0.42, W, bh * 0.84)
  ctx.beginPath()
  ctx.rect(0, cy - bh * 0.42, W, bh * 0.84)
  ctx.clip()
  const unit = `${text.replace(/\*/g, '·')}   ·   `
  const fs = bh * 0.55
  setFont(ctx, fs, { family: 'round', weight: 900 })
  const uw = Math.max(1, ctx.measureText(unit).width)
  const o = (t * speed * fs) % uw
  ctx.fillStyle = shade(rgb, 0.3)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  for (let x = -uw + o; x < W + uw; x += uw) ctx.fillText(unit, x, cy + fs * 0.05)
  ctx.restore()
}

// ── 云朵气泡 ──────────────────────────────────────────────────────────

/** 云形气泡：一圈圆鼓起来的边 */
function cloudBubble(x: number, y: number, w: number, h: number): Path2D {
  const p = new Path2D()
  const n = Math.max(6, Math.round((w + h) / (Math.min(w, h) * 0.45)))
  p.addPath(rrPath(x + w * 0.06, y + h * 0.1, w * 0.88, h * 0.8, h * 0.35))
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU
    p.ellipse(x + w / 2 + Math.cos(a) * w * 0.43, y + h / 2 + Math.sin(a) * h * 0.38, Math.min(w, h) * 0.2, Math.min(w, h) * 0.2, 0, 0, TAU)
  }
  return p
}

const paintBubble: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S } = frameOf(work)
  const { t, kOut } = lifeOf(v, item, 0.5, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const variant = wstr(v, 'variant', 'comment')
  const sideArg = wstr(v, 'side', 'auto')
  const side = sideArg === 'left' ? -1 : sideArg === 'right' ? 1 : face.x + face.w / 2 < W / 2 ? 1 : -1
  const text = wstr(v, 'text', '').trim()
  const cps = clamp(wnum(v, 'cps', 14), 2, 60)
  const k = clamp(easeBack(t / clamp(wnum(v, 'inSec', 0.5), 0.05, 2), 1.4), 0, 1.1)
  const bw = Math.min(W * 0.66, S * 0.68)
  const bx = side > 0 ? clamp(face.x + face.w * 0.9, W * 0.06, W * 0.92 - bw) : clamp(face.x + face.w * 0.1 - bw, W * 0.06, W * 0.92 - bw)
  const fs = S * 0.048
  setFont(ctx, fs, { family: 'round', weight: 800 })
  // 折行（每行均分，标点不放行首）
  const lines = wrapLines(ctx, text, bw * (variant === 'comment' ? 0.64 : 0.66))
  const bh = Math.max(S * 0.16, lines.length * fs * 1.4 + S * (variant === 'comment' ? 0.12 : 0.09))
  // 气泡底边落在眉毛上方（头顶旁边），不压脸
  const by = clamp(face.y - face.h * 0.05 - bh, H * 0.08, H * 0.6)
  const shown = typed(text, t - 0.3, cps)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut * clamp01(k * 2)
  const ox = side > 0 ? bx : bx + bw
  ctx.translate(ox, by + bh + (1 - clamp01(k)) * S * 0.05)
  ctx.scale(k, k)
  ctx.translate(-ox, -(by + bh))
  const path = cloudBubble(bx, by, bw, bh)
  ctx.save()
  ctx.shadowColor = 'rgba(20,60,10,0.3)'
  ctx.shadowBlur = S * 0.03
  ctx.shadowOffsetY = S * 0.01
  ctx.fillStyle = '#ffffff'
  ctx.fill(path)
  ctx.restore()
  // 尾巴：三个小云点往人那边
  const tailX = side > 0 ? bx + bw * 0.1 : bx + bw * 0.9
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(tailX - side * S * (0.015 + i * 0.03), by + bh + S * (0.025 + i * 0.03), S * (0.018 - i * 0.004), 0, TAU)
    ctx.fill()
  }
  let tx = bx + bw * 0.15
  let ty = by + bh / 2 - ((lines.length - 1) * fs * 1.4) / 2 - fs * 0.5
  if (variant === 'comment') {
    const ar = S * 0.04
    const ax = bx + bw * 0.14 + ar * 0.5
    const ay = by + bh * 0.3
    leaf(ctx, rgb, ax, ay, ar, Array.from(wstr(v, 'name', '友').trim() || '友')[0] ?? '友', true)
    setFont(ctx, fs * 0.8, { family: 'round', weight: 800 })
    ctx.fillStyle = shade(rgb, 0.2)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(wstr(v, 'name', '网友').trim() || '网友', ax + ar * 1.3, ay)
    tx = ax + ar * 1.3
    ty = ay + ar * 0.9
  } else if (variant === 'question') {
    roundLine(ctx, rgb, '?', bx + bw * 0.16, by + bh / 2, Math.min(bh * 0.7, S * 0.12), 1)
    tx = bx + bw * 0.28
  }
  setFont(ctx, fs, { family: 'round', weight: 800 })
  ctx.fillStyle = shade(rgb, 0.55)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  let left = Array.from(shown).length
  lines.forEach((l, i) => {
    if (left <= 0) return
    ctx.fillText(Array.from(l).slice(0, left).join(''), tx, ty + i * fs * 1.4)
    left -= Array.from(l).length
  })
  ctx.restore()
}

// ── 发光评分 ──────────────────────────────────────────────────────────

const paintRating: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S, land } = frameOf(work)
  const { tin: t, kOut } = lifeOf(v, item, 0.5, 0.3)
  if (kOut <= 0.001) return
  const rgb = rgbOf(wstr(v, 'color', '#38a84a'))
  const face = faceRect(item, box, null)
  const zone = zoneOf(wstr(v, 'pos', 'auto'), W, H, face, land, 0.24)
  const max = Math.round(clamp(wnum(v, 'max', 5), 3, 10))
  const score = clamp(parseFloat(wstr(v, 'score', '4.5')) || 0, 0, max)
  const label = wstr(v, 'label', '').trim()
  const scoreW = zone.w * 0.3
  const r = Math.min(((zone.w - scoreW) / max) * 0.42, zone.h * 0.22)
  const cy = zone.y + zone.h * (label ? 0.4 : 0.5)
  const x0 = zone.x + scoreW + r
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  // 一张白牌垫底
  // 一张白牌垫底（连说明一起装进去），从中间横向展开
  const pk = easeOut(clamp01(t / 0.35))
  const py0 = zone.y + zone.h * (label ? 0.06 : 0.18)
  const ph = zone.h * (label ? 0.88 : 0.64)
  if (pk > 0.01) plate(ctx, rgb, zone.x + (zone.w * (1 - pk)) / 2, py0, zone.w * pk, ph, S, 'rgba(255,255,255,0.92)', 0)
  for (let i = 0; i < max; i += 1) {
    const x = x0 + i * r * 2.2
    const fill = clamp01(score - i)
    const k = clamp(easeBack((t - 0.25 - i * 0.12) / 0.35, 1.7), 0, 1.15)
    if (k <= 0.001) continue
    ctx.save()
    ctx.translate(x, cy)
    ctx.scale(k, k)
    leaf(ctx, rgb, 0, 0, r, '', false)
    if (fill > 0 && k > 0.5) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(-r * 1.2, -r * 1.2, r * 2.4 * fill * clamp01((k - 0.5) * 2), r * 2.4)
      ctx.clip()
      leaf(ctx, rgb, 0, 0, r, '', true)
      ctx.restore()
      if (fill >= 1) {
        const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.6)
        gr.addColorStop(0, 'rgba(255,255,220,0.35)')
        gr.addColorStop(1, 'rgba(255,255,220,0)')
        ctx.fillStyle = gr
        ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 3.2)
      }
    }
    ctx.restore()
  }
  const sk = clamp01((t - 0.25 - max * 0.12) / 0.4)
  roundLine(ctx, rgb, `**${score % 1 ? score.toFixed(1) : String(score)}**`, zone.x + scoreW * 0.5, cy, Math.min(scoreW * 0.55, zone.h * 0.42), sk)
  if (label) {
    ctx.save()
    ctx.globalAlpha *= clamp01((t - 0.4 - max * 0.12) / 0.4)
    setFont(ctx, Math.min(S * 0.042, zone.h * 0.15), { family: 'round', weight: 900 })
    ctx.fillStyle = shade(rgb, 0.4)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, zone.x + zone.w / 2, zone.y + zone.h * 0.76, zone.w * 0.9)
    ctx.restore()
  }
  ctx.restore()
}

// ── 工作入口 / 缩略图 ─────────────────────────────────────────────────

export const EB3S7B_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s7-layout': paintLayout,
  'fx-eb3s7-tag': paintTag,
  'fx-eb3s7-steps': paintSteps,
  'fx-eb3s7-marquee': paintMarquee,
  'fx-eb3s7-bubble': paintBubble,
  'fx-eb3s7-rating': paintRating
}

const THUMB: Record<string, string> = {
  'fx-eb3s7-layout': '版式',
  'fx-eb3s7-tag': '标注',
  'fx-eb3s7-steps': '步骤',
  'fx-eb3s7-marquee': '字带',
  'fx-eb3s7-bubble': '气泡',
  'fx-eb3s7-rating': '评分'
}

export function paintEb3s7bThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S7B_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const rgb: RGB = [56, 168, 74]
  const g = ctx.createLinearGradient(0, 0, W * 0.6, H)
  g.addColorStop(0, sunGreen(rgb))
  g.addColorStop(1, shade(rgb, 0.3))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  plate(ctx, rgb, W * 0.14, H * 0.14, W * 0.72, H * 0.46, S, '#ffffff', 0)
  cloud(ctx, W * 0.5, H * 0.86, W * 0.9, 7, rgb)
  roundLine(ctx, rgb, THUMB[id] ?? '风格7', W / 2, H * 0.37, S * 0.2, 1)
  return true
}
