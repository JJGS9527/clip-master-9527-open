/**
 * 视频效果「多层版式」：第四十七种剪辑风格「靛蓝浪涌」（fx-eb3-tide）。
 *
 * 参考图是一张白底靛蓝的展览海报「汎濫」：大片留白，右下一个干笔扫出来的靛蓝大浪，
 * 浪身是一道道弧形笔触（同一圈漩涡，左上方延成淡灰的细弧），浪头碎成飞白和水沫；
 * 左上竖排宋体大标题，两侧细小的竖排字，最下面一行宋体日期（10.27 MON —— SUN 11.02）。
 *
 * 用到口播上，是一张会动的海报：
 * - **浪**：以画面中间偏左上为漩涡中心，几百道弧形干笔笔触沿着同一圈慢慢流，浪头边缘参差、带白色飞白和细水沫；
 *   漩涡的另一侧是淡灰的细弧线。浪往下淡出到白纸，给底下的日期留白。
 * - **主画面**：右边一块竖长画面（细靛蓝线框），按脸取景、不抠像。画面下半截「沉」在浪里——浪画在画面前面，
 *   但脸周围始终让开（不被浪和水沫压住）。
 * - **讲到素材 / MG**：浪头整个涌上来把画面淹没，退下去时画面已经换成素材；讲完再涌一次换回来。连着几张素材每张涌一次。
 * - **标题**：左边竖排宋体大字 + 下面一列小字；**重点词**出现时标题沉下去，浪头溅起一片水沫飞到左边，聚成竖排的重点词，
 *   停 hold 秒后又碎成水沫落回浪里，标题浮回来。
 * - **字幕**：浪身最深处一行白色宋体，换句时一个字一个字从浪里浮上来；** 标出的字是浅蓝。
 * - 左上「47th」+ 两行小字，两侧细竖排字，最下面一行宋体日期。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { withCards } from './fxEb3Cards'
import { trySubFx } from './fxEb3Subs'
import { strParam as wstr, numParam as wnum, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import { type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { B, C, I, R, T, clamp, clamp01, frameOf, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'
import {
  activeAt,
  autoLines,
  canvasOf,
  drawCover,
  drawFace,
  faceIn,
  faceYOf,
  fitText,
  hash,
  hold3,
  lerp,
  marks,
  matSpans,
  outCubic,
  smooth,
  subOf,
  wordSpans,
  type NordTools,
  type Span,
  type Word
} from './fxEb3Nord'

const INDIGO = '#2b3c9e'
const PAPER = '#fbfbfd'

export const EB3TIDE_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-tide',
    name: '靛蓝浪涌（整片：白纸上一个靛蓝干笔大浪，弧形笔触慢慢流、浪头飞白水沫；右边竖长主画面下半截沉在浪里；讲到素材浪头涌上来淹没画面、退下去换成素材；重点词时标题沉下去、水沫飞起聚成竖排宋体字；字幕是浪里浮上来的白色宋体。加在口播片段上）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '左边竖排宋体大标题（2–4 个字最好）', '浪涌'),
      T('kicker', '标题下面一列小字', 'TIDE'),
      T('no', '左上角大号字', '47th'),
      T('head', '左上角大号字旁边两行小字（| 分隔）', '多层版式 · 口播剪辑|Indigo Tide · Episode 47'),
      T('side', '左边细竖排字', '多层版式 · 靛蓝浪涌 · INDIGO TIDE'),
      T('tags', '右边细竖排字（| 分隔，隔开排）', '口播|剪辑|浪涌'),
      T('dates', '最下面一行日期（年|起|起的星期|止的星期|止，| 分隔）', '2026|11.09|MON|SUN|11.15'),
      T('words', '重点词（「秒 文字」用 | 分隔，水沫飞起聚成竖排字，停 hold 秒；字前面加 % = 大数字卡（数字/说明）、> = 清单卡（a/b/c）、" = 金句卡、= = 对比卡（左/右））', ''),
      C('color', '浪的颜色（靛蓝）', INDIGO),
      R('faceY', '主画面里脸的高度位置（× 框高）', 'transform', 0.2, 0.6, 0.01, 0.34),
      B('subs', '收时间线上的字幕（浪里浮上来的白色宋体）', 'look', true),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（按素材起点，浪头淹过画面后换成它）`)),
      R('ink', '浪的笔触多少', 'look', 0.4, 2, 0.01, 1),
      R('flow', '浪流动的速度（倍）', 'anim', 0, 3, 0.05, 1),
      R('spray', '水沫多少', 'look', 0, 2, 0.01, 1),
      sec(R('hold', '一张素材 / 一个重点词停多久', 'anim', 0.8, 12, 0.01, 3)),
      sec(R('surge', '浪头涌过画面一次用时', 'anim', 0.5, 2, 0.01, 0.9)),
      sec(R('inSec', '开场用时', 'anim', 0.3, 3, 0.01, 1.1))
    ]
  }
]

export const EB3TIDE_IDS: ReadonlySet<string> = new Set(EB3TIDE_EFFECT_ASSETS.map((item) => item.id))

// ── 小工具 ──────────────────────────────────────────────────────────

function rgb(h: string): [number, number, number] {
  const s = /^#?([0-9a-f]{6})$/i.exec(h.trim())?.[1] ?? '2b3c9e'
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) as [number, number, number]
}
function mix(a: string, b: string, k: number): string {
  const x = rgb(a)
  const y = rgb(b)
  return `#${x.map((v, i) => Math.round(lerp(v, y[i], k)).toString(16).padStart(2, '0')).join('')}`
}
const rgba = (h: string, a: number): string => {
  const [r, g, b] = rgb(h)
  return `rgba(${r},${g},${b},${clamp01(a).toFixed(3)})`
}
const smoothstep = (a: number, b: number, x: number): number => smooth((x - a) / (b - a))
/** 细的系统无衬线字（参考图两侧那种细竖排字） */
const thinFont = (px: number): string => `400 ${Math.max(6, px).toFixed(1)}px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif`

/** 竖排字（顺时针转 90°，从上往下读），返回实际长度 */
function vText(ctx: Ctx, s: string, x: number, y: number, px: number, color: string, maxLen: number): void {
  if (!s) return
  ctx.save()
  ctx.font = thinFont(px)
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.translate(x, y)
  ctx.rotate(Math.PI / 2)
  const w = ctx.measureText(s).width
  if (w > maxLen) ctx.scale(maxLen / w, 1)
  ctx.fillText(s, 0, 0)
  ctx.restore()
}

// ── 版式 ────────────────────────────────────────────────────────────

type Lay = {
  no: Box
  head: Box
  title: Box
  side: { x: number; y: number; len: number }
  tags: { x: number; y: number; len: number }
  frame: Box
  sub: Box
  dates: Box
  cx: number
  cy: number
  r0: number
  rMax: number
  th0: number
  th1: number
}

function layoutOf(W: number, H: number, land: boolean): Lay {
  if (!land) {
    const m = W * 0.06
    return {
      no: { x: m, y: H * 0.022, w: W * 0.2, h: H * 0.048 },
      head: { x: m + W * 0.215, y: H * 0.027, w: W * 0.46, h: H * 0.038 },
      title: { x: W * 0.08, y: H * 0.135, w: W * 0.17, h: H * 0.4 },
      side: { x: W * 0.035, y: H * 0.14, len: H * 0.46 },
      tags: { x: W * 0.968, y: H * 0.13, len: H * 0.34 },
      frame: { x: W * 0.3, y: H * 0.115, w: W * 0.635, h: H * 0.545 },
      sub: { x: W * 0.07, y: H * 0.705, w: W * 0.86, h: H * 0.09 },
      dates: { x: m, y: H * 0.858, w: W - m * 2, h: H * 0.11 },
      cx: W * 0.4,
      cy: H * 0.4,
      r0: W * 0.31,
      rMax: Math.hypot(W * 0.62, H * 0.62),
      th0: 0.0,
      th1: Math.PI * 0.76
    }
  }
  const m = W * 0.035
  return {
    no: { x: m, y: H * 0.04, w: W * 0.11, h: H * 0.085 },
    head: { x: m + W * 0.12, y: H * 0.05, w: W * 0.3, h: H * 0.065 },
    title: { x: W * 0.05, y: H * 0.2, w: W * 0.09, h: H * 0.6 },
    side: { x: W * 0.025, y: H * 0.22, len: H * 0.55 },
    tags: { x: W * 0.975, y: H * 0.08, len: H * 0.4 },
    frame: { x: W * 0.19, y: H * 0.07, w: W * 0.37, h: H * 0.74 },
    sub: { x: W * 0.4, y: H * 0.66, w: W * 0.55, h: H * 0.13 },
    dates: { x: W * 0.4, y: H * 0.84, w: W * 0.56, h: H * 0.14 },
    cx: W * 0.36,
    cy: H * 0.3,
    r0: H * 0.42,
    rMax: Math.hypot(W * 0.7, H * 0.75),
    th0: -0.05,
    th1: Math.PI * 0.72
  }
}

/** 浪头边缘：几层正弦叠出来的参差（随时间慢慢变） */
function edgeNoise(th: number, t: number): number {
  return 0.5 * Math.sin(3 * th + 1.3 + t * 0.21) + 0.3 * Math.sin(7 * th + 0.4 - t * 0.33) + 0.18 * Math.sin(17 * th + 2.1 + t * 0.5) + 0.1 * Math.sin(41 * th + 0.7)
}

// ── 重点词的水沫点：把竖排字画到小画布上取点（按文字缓存） ──
const glyphMemo = new Map<string, Array<[number, number]>>()
function glyphPoints(text: string, rows: number, cols: number): Array<[number, number]> {
  const key = `${text}|${rows}|${cols}`
  const hit = glyphMemo.get(key)
  if (hit) return hit
  const out: Array<[number, number]> = []
  const cell = 48
  const cv = canvasOf('eb3-tide-glyph', cell * cols, cell * rows)
  const g = cv?.getContext('2d', { willReadFrequently: true } as CanvasRenderingContext2DSettings) as CanvasRenderingContext2D | null
  if (!cv || !g) return out
  g.clearRect(0, 0, cv.width, cv.height)
  g.fillStyle = '#000'
  const chars = Array.from(text)
  chars.forEach((c, i) => {
    const cx = i % cols
    const cy = Math.floor(i / cols)
    fitText(g, c, { x: cx * cell + 2, y: cy * cell + 2, w: cell - 4, h: cell - 4 }, '#000', 'serif')
  })
  const d = g.getImageData(0, 0, cv.width, cv.height).data
  const step = 2
  for (let y = 0; y < cv.height; y += step)
    for (let x = 0; x < cv.width; x += step) if (d[(y * cv.width + x) * 4 + 3] > 120) out.push([x / cv.width, y / cv.height])
  // 点太多就均匀抽掉一些
  const max = 900
  const res = out.length > max ? out.filter((_, i) => i % Math.ceil(out.length / max) === 0) : out
  if (glyphMemo.size > 32) glyphMemo.clear()
  glyphMemo.set(key, res)
  return res
}

function paintTide(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: NordTools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb3-tide', work)
  if (!snap || typeof document === 'undefined') return
  const col = wstr(v, 'color', INDIGO) || INDIGO
  const deep = mix(col, '#0a1240', 0.35)
  const mid = mix(col, '#ffffff', 0.25)
  const pale = mix(col, '#ffffff', 0.72)
  const hold = hold3(v)
  const inSec = clamp(wnum(v, 'inSec', 1.1), 0.2, 4)
  const surgeSec = clamp(wnum(v, 'surge', 0.9), 0.3, 3)
  const ink = clamp(wnum(v, 'ink', 1), 0.2, 3)
  const flow = clamp(wnum(v, 'flow', 1), 0, 5)
  const sprayK = clamp(wnum(v, 'spray', 1), 0, 3)
  const fy = faceYOf(v)
  const L = layoutOf(W, H, land)
  // 弹信息卡：竖屏主画面往上收矮（脸跟着框重新取景），框下面到字幕之间空出一块放卡片；
  // 横屏主画面右边本来就空着（字幕上面那块），卡片放那里，主画面不动
  const cardK = smooth(clamp01(wnum(v, '__cardK', 0)))
  let F: Box = L.frame
  if (cardK > 0) {
    if (!land) {
      const F0 = L.frame
      F = { ...F0, h: lerp(F0.h, H * 0.3, cardK) }
      const sy = F0.y + H * 0.325
      v.__cardSlot = `${F0.x},${sy},${F0.w},${L.sub.y - H * 0.015 - sy}`
    } else {
      const sx = L.frame.x + L.frame.w + W * 0.035
      v.__cardSlot = `${sx},${H * 0.1},${W * 0.96 - sx},${L.sub.y - H * 0.04 - H * 0.1}`
    }
  }
  const intro = (d: number, len = inSec): number => outCubic(clamp01((t - d) / len))

  const mats = matSpans(v, tools, hold)
  const words = wordSpans(v, hold)

  // ── 浪头涌过：每张素材开始 / 讲完（下一张没接上）各涌一次；涌到最高时换画面 ──
  const rise = surgeSec * 0.38
  const fall = surgeSec - rise
  const surgeTimes: number[] = []
  mats.forEach((m, i) => {
    surgeTimes.push(m.a)
    const nx = mats[i + 1]
    if (!nx || nx.a > m.b + 0.05) surgeTimes.push(m.b)
  })
  let surge = 0
  for (const s of surgeTimes) {
    const d = t - s
    if (d < 0 || d > surgeSec) continue
    surge = Math.max(surge, d < rise ? smooth(d / rise) : 1 - smooth((d - rise) / fall))
  }
  // 画面里现在是哪张素材（涌到最高之后才换）
  const shown: Span | undefined = mats.find((m) => t >= m.a + rise && t < m.b + rise)

  const face = faceIn(item, box, F, fy)
  const intro0 = intro(0, inSec)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)

  const ang = t * 0.045 * flow

  // ── 漩涡另一侧：淡灰细弧（画在主画面后面） ──
  {
    ctx.save()
    ctx.globalAlpha = intro0
    ctx.lineCap = 'butt'
    const n = Math.round(70 * ink)
    for (let i = 0; i < n; i += 1) {
      const r = L.r0 * (0.75 + 1.6 * hash(i * 1.37 + 3))
      const span = L.th1 - L.th0
      const a0 = L.th1 + 0.1 + hash(i * 2.11) * (Math.PI * 2 - span - 0.5) + ang * (L.r0 / r)
      const len = 0.08 + 0.32 * hash(i * 5.3)
      ctx.strokeStyle = rgba(mix(col, '#9aa3b8', 0.6), 0.18 + 0.3 * hash(i * 7.1))
      ctx.lineWidth = Math.max(0.8, S * (0.0008 + 0.0018 * hash(i * 9.7)))
      ctx.beginPath()
      ctx.arc(L.cx, L.cy, r, a0, a0 + len)
      ctx.stroke()
    }
    ctx.restore()
  }

  // ── 主画面 / 素材 ──
  {
    const k = intro(0.15, inSec * 0.8)
    if (k > 0.01) {
      ctx.save()
      ctx.globalAlpha = k
      ctx.beginPath()
      ctx.rect(F.x, F.y, F.w, F.h)
      ctx.clip()
      ctx.fillStyle = '#fff'
      ctx.fillRect(F.x, F.y, F.w, F.h)
      if (shown?.pict) drawCover(ctx, shown.pict, F)
      else drawFace(ctx, snap, item, box, F, fy)
      ctx.restore()
      ctx.save()
      ctx.globalAlpha = k
      ctx.strokeStyle = col
      ctx.lineWidth = Math.max(1, S * 0.0014)
      ctx.strokeRect(F.x, F.y, F.w, F.h)
      // 框上沿外面一行细字：现在是主画面还是第几张素材
      ctx.font = thinFont(S * 0.017)
      ctx.fillStyle = col
      ctx.textBaseline = 'bottom'
      ctx.textAlign = 'right'
      const idx = shown ? mats.indexOf(shown) + 1 : 0
      ctx.fillText(shown ? `Scene ${String(idx).padStart(2, '0')} / ${String(mats.length).padStart(2, '0')}` : 'Live · Talking', F.x + F.w, F.y - S * 0.006)
      ctx.restore()
    }
  }

  // ── 浪：在一张离屏画布上画好（弧形笔触 + 浪身 + 飞白），往下淡出到白纸，脸周围让开 ──
  const sub = subOf(v, item, t)
  {
    const wc = canvasOf('eb3-tide-wave', W, H)
    const g = wc?.getContext('2d') as CanvasRenderingContext2D | null
    if (wc && g) {
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = 1
      g.clearRect(0, 0, W, H)
      // 开场：浪从画外卷进来；涌过：边缘往中心收、扇面变宽
      const inMul = 1 + 2.2 * (1 - intro0)
      const th0 = L.th0 - surge * Math.PI * 0.62
      const th1 = L.th1 + surge * Math.PI * 0.62
      const rIn = (th: number): number => {
        const base = L.r0 * (1 + 0.22 * edgeNoise(th, t * flow))
        // 扇面两头往外翘（浪头卷起来的样子）
        const curl = 1 + 1.25 * smoothstep(L.th1 - 0.45, L.th1 + 0.05, th) + 0.5 * smoothstep(L.th0 + 0.25, L.th0 - 0.2, th)
        return base * curl * inMul * (1 - 0.9 * surge)
      }
      const span = th1 - th0
      // 一笔弧形干笔：沿半径 r 从 a0 画 len 弧度，按 0.035 弧度一段段走，
      // 落在浪头边缘里面的段不画（浪头就是这样参差出来的）；粗的笔旁边带一道细毛边
      const brush = (r: number, a0: number, len: number, lw: number, color: string, alpha: number): void => {
        let runA: number | null = null
        const end = a0 + len
        const flush = (a1: number): void => {
          if (runA === null) return
          const ca = Math.max(runA, th0)
          const cb = Math.min(a1, th1)
          if (cb - ca < 0.008) return
          g.strokeStyle = rgba(color, alpha)
          g.lineWidth = lw
          g.beginPath()
          g.arc(L.cx, L.cy, r, ca, cb)
          g.stroke()
          if (lw > S * 0.004) {
            g.strokeStyle = rgba(color, alpha * 0.45)
            g.lineWidth = lw * 0.3
            g.beginPath()
            g.arc(L.cx, L.cy, r + lw * 0.85, ca + (cb - ca) * 0.12, cb - (cb - ca) * 0.08)
            g.stroke()
          }
        }
        for (let a = a0; a <= end + 1e-6; a += 0.035) {
          const inside = r >= rIn(a) && a >= th0 && a <= th1
          if (inside && runA === null) runA = a
          if (!inside && runA !== null) {
            flush(a)
            runA = null
          }
        }
        flush(end)
      }
      const flowPhase = (i: number, r: number, len: number): number => {
        const sp = (L.r0 / Math.max(r, 1)) * 0.6 + 0.4
        const phase = (hash(i * 7.31 + 2.3) + (ang * sp) / Math.max(span, 0.1)) % 1
        return th0 - len + phase * (span + len)
      }
      g.lineCap = 'butt'
      // 底色：几十道很宽、很淡的长笔触垫出浪身（越往外越深），没有硬边
      const nU = Math.round(120 * ink)
      for (let i = 0; i < nU; i += 1) {
        const r = lerp(L.r0 * 0.7, L.rMax, hash(i * 2.71 + 0.3) ** 0.6)
        const len = 0.5 + 0.9 * hash(i * 1.37 + 0.9)
        const deepK = clamp01((r - L.r0) / (L.rMax - L.r0))
        brush(r, flowPhase(i + 500, r, len), len, S * (0.04 + 0.05 * hash(i * 3.3)), deepK > 0.35 ? deep : col, 0.22 + 0.4 * deepK)
      }
      // 弧形干笔笔触：每笔一道弧，沿漩涡慢慢流（白笔是干笔留下的飞白）
      const n = Math.round(700 * ink)
      for (let i = 0; i < n; i += 1) {
        const r = lerp(L.r0 * 0.3, L.rMax, hash(i * 1.913 + 0.7) ** 0.7)
        const len = 0.05 + 0.33 * hash(i * 3.71 + 1.1)
        const lw = Math.max(0.8, S * (0.0018 + 0.016 * hash(i * 11.3 + 4.1) ** 2))
        const tone = hash(i * 13.7 + 5.5)
        const color = tone < 0.1 ? '#ffffff' : tone < 0.3 ? mid : tone < 0.66 ? col : deep
        const alpha = tone < 0.1 ? 0.45 + 0.3 * hash(i * 2.1) : 0.6 + 0.4 * hash(i * 17.9)
        brush(r, flowPhase(i, r, len), len, lw, color, alpha)
      }
      // 浪头上的飞白：贴着边缘一圈白色碎片
      for (let i = 0; i < 40; i += 1) {
        const th = th0 + (hash(i * 4.7 + 9) * span + ang * 0.6) % span
        const r = rIn(th) + S * (0.01 + 0.07 * hash(i * 6.1))
        const x = L.cx + Math.cos(th) * r
        const y = L.cy + Math.sin(th) * r
        const s = S * (0.004 + 0.014 * hash(i * 8.3) ** 2)
        g.fillStyle = `rgba(255,255,255,${(0.55 + 0.4 * hash(i * 2.9)).toFixed(3)})`
        g.beginPath()
        for (let j = 0; j < 5; j += 1) {
          const q = (j / 5) * Math.PI * 2 + hash(i * 3 + j)
          const rr = s * (0.5 + 0.7 * hash(i * 13 + j * 7))
          if (j === 0) g.moveTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr * 0.6)
          else g.lineTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr * 0.6)
        }
        g.closePath()
        g.fill()
      }
      // 往下淡出到白纸（给日期留白）；涌过时整张都淹
      g.globalCompositeOperation = 'destination-in'
      const fade0 = land ? H * 0.8 : H * 0.79
      const fade1 = land ? H * 0.9 : H * 0.855
      const lg = g.createLinearGradient(0, fade0, 0, fade1)
      lg.addColorStop(0, 'rgba(0,0,0,1)')
      lg.addColorStop(1, `rgba(0,0,0,${(surge * 0.9).toFixed(3)})`)
      g.fillStyle = lg
      g.fillRect(0, 0, W, H)
      // 画面上半截（脸以上到下巴往下一点）让开：人在画面里动一动也不会被浪压脸（涌过时不让）
      const keep = 1 - surge
      if (keep > 0.01) {
        g.globalCompositeOperation = 'destination-out'
        const cut = Math.min(F.y + F.h * 0.8, face.y + face.h * 1.45)
        const soft = H * 0.07
        const cg = g.createLinearGradient(0, cut, 0, cut + soft)
        cg.addColorStop(0, `rgba(0,0,0,${keep.toFixed(3)})`)
        cg.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = `rgba(0,0,0,${keep.toFixed(3)})`
        g.fillRect(F.x - 1, 0, F.w + 2, cut - 0)
        g.fillStyle = cg
        g.fillRect(F.x - 1, cut, F.w + 2, soft)
      }
      if (keep > 0.01 && !shown) {
        g.globalCompositeOperation = 'destination-out'
        const fx = face.x + face.w / 2
        const fyy = face.y + face.h / 2
        const fr = Math.max(face.w, face.h) * 0.95
        const hg = g.createRadialGradient(fx, fyy, fr * 0.55, fx, fyy, fr)
        hg.addColorStop(0, `rgba(0,0,0,${keep.toFixed(3)})`)
        hg.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = hg
        g.fillRect(fx - fr, fyy - fr, fr * 2, fr * 2)
      }
      // 字的地方浪也让开（涌起来也不压标题 / 小字 / 日期），两层软边
      g.globalCompositeOperation = 'destination-out'
      const pad = S * 0.012
      const clearBox = (b: { x: number; y: number; w: number; h: number }): void => {
        g.fillStyle = 'rgba(0,0,0,0.45)'
        g.fillRect(b.x - pad * 2.2, b.y - pad * 2.2, b.w + pad * 4.4, b.h + pad * 4.4)
        g.fillStyle = 'rgba(0,0,0,0.8)'
        g.fillRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2)
      }
      clearBox({ x: L.no.x, y: L.no.y, w: L.head.x + L.head.w - L.no.x, h: Math.max(L.no.h, L.head.h * 1.6) })
      clearBox({ x: L.title.x, y: L.title.y, w: L.title.w, h: L.title.h * (land ? 1.12 : 1.3) })
      clearBox(L.dates)
      g.globalCompositeOperation = 'source-over'
      ctx.drawImage(wc, 0, 0)
      // 涌到最高时画面整块被浪盖住（换画面的那一下看不见）
      if (surge > 0.01) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(F.x - 2, F.y - 2, F.w + 4, F.h + 4)
        ctx.clip()
        ctx.fillStyle = rgba(col, 0.94 * smoothstep(0.55, 1, surge))
        ctx.fillRect(F.x - 2, F.y - 2, F.w + 4, F.h + 4)
        ctx.restore()
      }

      // ── 水沫：浪头边缘往漩涡中心溅出来的小点，绕开脸 ──
      const nS = Math.round(160 * sprayK)
      const fm = Math.max(face.w, face.h) * 0.75
      const fcx = face.x + face.w / 2
      const fcy = face.y + face.h / 2
      for (let i = 0; i < nS; i += 1) {
        const per = 2.2 + 3 * hash(i * 1.7)
        const life = ((t + hash(i * 3.3) * per) % per) / per
        const th = L.th0 + hash(i * 5.9 + 1) * (L.th1 - L.th0) + ang * 0.5
        const base = rIn(th)
        const r = base - S * (0.005 + 0.09 * hash(i * 2.2) ** 1.6) * outCubic(life) * (0.5 + surge)
        const x = L.cx + Math.cos(th) * r
        const y = L.cy + Math.sin(th) * r - S * 0.02 * life
        if (!shown && Math.abs(x - fcx) < fm && Math.abs(y - fcy) < fm * 1.1) continue
        if (surge < 0.5 && x > F.x && x < F.x + F.w && y < face.y + face.h * 1.45) continue
        if (y > H * 0.86) continue
        const s = S * (0.0015 + 0.006 * hash(i * 7.7) ** 3) * (1 - 0.5 * life)
        ctx.fillStyle = rgba(hash(i * 9.1) < 0.6 ? col : mid, (1 - life) * 0.85 * intro0)
        ctx.fillRect(x - s / 2, y - s / 2, s, s * (0.7 + 0.6 * hash(i * 4.4)))
      }
    }
  }

  // ── 标题 / 重点词：左边竖排宋体 ──
  {
    const Tt = L.title
    let w: Word | undefined = activeAt(words, t)
    if (!w) {
      // 刚结束的那个还在散
      const done = [...words].reverse().find((x) => x.b <= t && t < x.b + 0.7)
      if (done && !activeAt(words, t)) w = done
    }
    const k = w ? t - w.a : 99
    const out = w ? clamp01((t - (w.b - 0.1)) / 0.7) : 0
    // 标题：重点词来时沉下去，走了浮回来
    const titleK = w ? (out > 0 ? smooth((out - 0.4) / 0.6) : 1 - smooth(k / 0.35)) : 1
    const tchars = Array.from(wstr(v, 'title', '浪涌').trim()).slice(0, 5)
    const tn = Math.max(1, tchars.length)
    const cs = Math.min(Tt.w, (Tt.h * 0.8) / tn)
    tchars.forEach((c, i) => {
      const ki = intro(0.25 + i * 0.12, inSec * 0.7) * titleK
      if (ki < 0.01) return
      const y = Tt.y + i * cs * 1.04 + (1 - ki) * cs * 0.35
      ctx.save()
      ctx.globalAlpha = ki
      fitText(ctx, c, { x: Tt.x + (Tt.w - cs) / 2, y, w: cs, h: cs }, col, 'serif')
      ctx.restore()
    })
    const kick = wstr(v, 'kicker', 'TIDE').trim()
    if (kick) {
      const kc = Array.from(kick).slice(0, 8)
      const ks = cs * 0.24
      const k2 = intro(0.6, inSec * 0.6) * titleK
      kc.forEach((c, i) => {
        ctx.save()
        ctx.globalAlpha = k2
        fitText(ctx, c, { x: Tt.x + (Tt.w - ks) / 2, y: Tt.y + tn * cs * 1.04 + cs * 0.2 + i * ks * 1.15, w: ks, h: ks }, col, 'serif')
        ctx.restore()
      })
    }
    // 重点词：浪头溅起水沫飞过来，聚成竖排字；走的时候碎回浪里
    if (w) {
      const chars = Array.from(w.text.replace(/\s+/g, '')).slice(0, 10)
      const cols = chars.length > 5 ? 2 : 1
      const rows = Math.ceil(chars.length / cols)
      const ws = Math.min(Tt.w * (cols > 1 ? 0.55 : 1), (Tt.h * 0.95) / rows)
      const KB: Box = { x: Tt.x + (Tt.w - ws * cols) / 2, y: Tt.y, w: ws * cols, h: ws * rows }
      const pts = glyphPoints(chars.join(''), rows, cols)
      const textK = smooth((k - 0.55) / 0.35) * (1 - smooth(out / 0.35))
      for (let i = 0; i < pts.length; i += 1) {
        const [px, py] = pts[i]
        const tx = KB.x + px * KB.w
        const ty = KB.y + py * KB.h
        // 起点：浪头边缘上的一点
        const th = L.th0 + hash(i * 1.31 + 7) * (L.th1 - L.th0) * 0.7 + (L.th1 - L.th0) * 0.3
        const sx = L.cx + Math.cos(th) * L.r0 * 1.15
        const sy = L.cy + Math.sin(th) * L.r0 * 1.15
        const d = hash(i * 2.77) * 0.3
        const u = outCubic(clamp01((k - d) / 0.55))
        let x = lerp(sx, tx, u)
        let y = lerp(sy, ty, u) - Math.sin(Math.PI * u) * S * 0.12
        let a = u > 0 ? Math.min(1, u * 3) * (1 - textK * 0.85) : 0
        if (out > 0) {
          // 碎开：往右下飘回浪里
          const o = outCubic(clamp01((out - hash(i * 4.1) * 0.3) / 0.7))
          x = tx + o * S * (0.08 + 0.2 * hash(i * 5.2))
          y = ty + o * S * (0.05 + 0.25 * hash(i * 6.3))
          a = (1 - o) * 0.9
        }
        if (a < 0.02) continue
        const s = S * (0.0035 + 0.003 * hash(i * 8.8))
        ctx.fillStyle = rgba(hash(i * 3.9) < 0.75 ? col : mid, a)
        ctx.fillRect(x - s / 2, y - s / 2, s, s)
      }
      if (textK > 0.01) {
        ctx.save()
        ctx.globalAlpha = textK
        chars.forEach((c, i) => {
          const cx = i % cols
          const cy = Math.floor(i / cols)
          fitText(ctx, c, { x: KB.x + cx * ws, y: KB.y + cy * ws, w: ws, h: ws }, col, 'serif')
        })
        ctx.restore()
      }
    }
  }

  // ── 字幕：浪身最深处一行白色宋体，一个字一个字浮上来 ──
  {
    const U = L.sub
    const k = intro(0.5, 0.5)
    // 选了别的字幕动画就照它画在字幕那一条（不垫深色浪带，改用深色描边保证白字读得清）
    let fxDone = false
    if (k > 0.01) {
      const fxSize = U.h * 0.4
      const fxH = Math.max(U.h, fxSize * 3)
      ctx.save()
      ctx.globalAlpha *= k
      fxDone = trySubFx(ctx, v, { x: U.x, y: U.y + U.h / 2 - fxH / 2, w: U.w, h: fxH }, { fg: '#ffffff', hl: pale, stroke: deep, family: 'serif', weight: 900, size: fxSize })
      ctx.restore()
    }
    if (k > 0.01 && sub.plain && !fxDone) {
      // 字后面垫一层更深的浪（保证白字读得清）
      ctx.save()
      const band = ctx.createLinearGradient(0, U.y - U.h * 0.5, 0, U.y + U.h * 1.5)
      band.addColorStop(0, rgba(deep, 0))
      band.addColorStop(0.3, rgba(deep, 0.72 * k))
      band.addColorStop(0.7, rgba(deep, 0.72 * k))
      band.addColorStop(1, rgba(deep, 0))
      ctx.fillStyle = band
      ctx.fillRect(0, U.y - U.h * 0.5, W, U.h * 2)
      ctx.restore()
      const lines = autoLines(sub.plain, 10, 2)
      // 带 ** 标记的字：按顺序对上
      const mk = marks(sub.text).filter((m) => m.c.trim())
      let mi = 0
      const lh = U.h / lines.length
      const px = Math.min(lh * 0.78, (U.w / Math.max(...lines.map((l) => Array.from(l).length), 1)) * 0.96)
      ctx.save()
      ctx.font = effectFont('serif', px)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      let ci = 0
      lines.forEach((ln, j) => {
        const cs = Array.from(ln)
        const ws = cs.map((c) => ctx.measureText(c).width)
        const total = ws.reduce((a, b) => a + b, 0)
        let x = U.x + (U.w - total) / 2
        const y = U.y + lh * (j + 0.5)
        cs.forEach((c, i) => {
          const hi = c.trim() ? (mk[mi++]?.hi ?? false) : false
          const u = outCubic(clamp01((sub.at - ci * 0.035) / 0.4))
          ci += 1
          if (u > 0.01) {
            ctx.globalAlpha = u * k
            ctx.fillStyle = hi ? pale : '#ffffff'
            ctx.fillText(c, x, y + (1 - u) * px * 0.45)
          }
          x += ws[i]
        })
      })
      ctx.restore()
    }
  }

  // ── 左上「47th」+ 两行小字，两侧细竖排字，最下面日期 ──
  {
    const f = intro(0.35, inSec * 0.7)
    if (f > 0.01) {
      ctx.save()
      ctx.globalAlpha = f
      fitText(ctx, wstr(v, 'no', '47th').trim(), L.no, col, 'serif', 'left')
      const hl = wstr(v, 'head', '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 2)
      ctx.font = thinFont(L.head.h * 0.4)
      ctx.fillStyle = col
      ctx.textBaseline = 'top'
      ctx.textAlign = 'left'
      hl.forEach((s, i) => ctx.fillText(s, L.head.x, L.head.y + i * L.head.h * 0.52, L.head.w))
      vText(ctx, wstr(v, 'side', '').trim(), L.side.x, L.side.y, S * 0.017, col, L.side.len)
      const tags = wstr(v, 'tags', '').split('|').map((x) => x.trim()).filter(Boolean)
      if (tags.length) {
        const seg = L.tags.len / tags.length
        tags.forEach((s, i) => vText(ctx, s, L.tags.x, L.tags.y + i * seg, S * 0.017, col, seg * 0.85))
      }
      // 日期：年 / 大字起 —— 星期 · 星期 —— 大字止
      const [yr, d1, w1, w2, d2] = wstr(v, 'dates', '2026|11.09|MON|SUN|11.15').split('|').map((x) => x.trim())
      const D = L.dates
      if (yr) fitText(ctx, yr, { x: D.x, y: D.y, w: D.w * 0.25, h: D.h * 0.26 }, col, 'serif', 'left')
      const bigY = D.y + D.h * 0.3
      const bigH = D.h * 0.62
      if (d1) fitText(ctx, d1, { x: D.x, y: bigY, w: D.w * 0.34, h: bigH }, col, 'serif', 'left')
      if (d2) fitText(ctx, d2, { x: D.x + D.w * 0.66, y: bigY, w: D.w * 0.34, h: bigH }, col, 'serif', 'right')
      const lx0 = D.x + D.w * 0.37
      const lx1 = D.x + D.w * 0.63
      const ly = bigY + bigH * 0.55
      ctx.strokeStyle = col
      ctx.lineWidth = Math.max(1, S * 0.0016)
      ctx.beginPath()
      ctx.moveTo(lx0, ly)
      ctx.lineTo(lx0 + (lx1 - lx0) * f, ly)
      ctx.stroke()
      if (w1) fitText(ctx, w1, { x: lx0, y: ly + bigH * 0.06, w: (lx1 - lx0) * 0.4, h: bigH * 0.32 }, col, 'serif', 'left')
      if (w2) fitText(ctx, w2, { x: lx1 - (lx1 - lx0) * 0.4, y: ly + bigH * 0.06, w: (lx1 - lx0) * 0.4, h: bigH * 0.32 }, col, 'serif', 'right')
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3TIDE_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-tide': withCards(paintTide, { paper: '#f4f6ff', edge: '#2b3a8f', fg: '#2b3a8f', accent: '#2b3a8f' }, 'words')
}

/** 效果面板缩略图：白纸 + 右下一团靛蓝弧形笔触 + 左上竖排两个方块字位 + 右边细线框 */
export function paintEb3TideThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3TIDE_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = INDIGO
  ctx.lineWidth = Math.max(1, S * 0.012)
  ctx.strokeRect(W * 0.42, H * 0.12, W * 0.5, H * 0.55)
  const cx = W * 0.38
  const cy = H * 0.38
  for (let i = 0; i < 60; i += 1) {
    const r = S * (0.35 + 0.9 * hash(i * 1.9))
    const a0 = hash(i * 3.1) * 1.8
    ctx.strokeStyle = rgba(hash(i * 5.7) < 0.2 ? '#ffffff' : INDIGO, 0.5 + 0.5 * hash(i * 7.3))
    ctx.lineWidth = Math.max(1, S * (0.01 + 0.03 * hash(i * 9.1)))
    ctx.beginPath()
    ctx.arc(cx, cy, r, a0, a0 + 0.3 + 0.6 * hash(i * 2.3))
    ctx.stroke()
  }
  ctx.fillStyle = INDIGO
  ctx.fillRect(W * 0.1, H * 0.14, W * 0.16, W * 0.16)
  ctx.fillRect(W * 0.1, H * 0.14 + W * 0.2, W * 0.16, W * 0.16)
  ctx.restore()
  return true
}
