/**
 * 视频效果「多层版式」第二批（fx-eb3-*）：第三、四、五种剪辑风格。和 fxEb3.ts 共用一套小工具（卡片、
 * 便签、**词** 蓝色 3D、按讲到哪切的时间表），分派也走 fxEb3.ts 的 applyEb3Work（extra 表），效果条顺序不乱。
 *
 * - fx-eb3-behind 背后素材（风格 3）：人物抠像，素材 / MG 动画从人身后飞出、从上弹出、从左右飞入，停在头的上半部分，
 *   永远在人身后；重点字可以垫在身后，也可以叠在画面上。要「matte_layer」抠出一层（原画面留在下面），效果加在抠好的那层上。
 * - fx-eb3-shift  主画面移出 / 推移 / 收进窗口（风格 4）：插素材时主画面整个移出画面（左右上下）露出素材、演示完移回；
 *   或者主画面被素材推走（交界处可羽化）；或者主画面收进一个窗口，旁边排标题和要点，窗口背后垫一个大字。
 * - fx-eb3-flow   动效剪辑（风格 5）：主画面、文字、素材都当成动效里的「图层」，按镜头表一段段换版式（整屏 / 卡片 / 圆窗 /
 *   上下 / 素材主次 / 大字），版式之间所有东西连续地变形过去，背景和镜头一直在缓慢地动，没有硬切。
 *
 * 素材（B-roll、render_mg_scene 渲出来的 MG 视频）都走素材位：放到口播上方的画面轨、和效果条时间重叠，按轨道从下到上进 img、img2…
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { paintSpeaker } from './hostFraming'
import { numParam as wnum, strParam as wstr, type MotionParamDef, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { previewLog } from './previewLog'
import {
  cardRect,
  cueIndex,
  cueTimes,
  easeBack,
  easeInOut,
  easeOut,
  gridPaper,
  markupLine,
  pictFit,
  type Eb3EffectDef,
  type Eb3Painter
} from './fxEb3'
import {
  C,
  I,
  R,
  Sel,
  T,
  clamp,
  clamp01,
  faceRect,
  frameOf,
  isMatted,
  lerp,
  listOf,
  matteHead,
  pictOf,
  sec,
  setFont,
  timeOf,
  type Box,
  type Ctx,
  type FxItem,
  type Pict
} from './fxWgKit'

const TAU = Math.PI * 2
const IN_SEC = (def: number, label = '入场时长'): MotionParamDef => sec(R('inSec', label, 'anim', 0, 2, 0.01, def))
const IMGS = (n: number): MotionParamDef[] => Array.from({ length: n }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（素材位：图片 / 视频 / MG 渲染视频）`))

export const EB3B_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-behind',
    name: '背后素材（素材 / MG 从人身后飞出，停在头的上半部分）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      Sel('kind', '放什么', 'look', 'media', [
        ['media', '素材 / MG 动画（素材位，讲到第几个切第几个）'],
        ['keyword', '重点字（垫在身后或叠在画面上）']
      ]),
      Sel('enter', '怎么出来', 'anim', 'behind', [
        ['behind', '从人身后飞出（从头后面放大升起）'],
        ['drop', '从上面弹下来'],
        ['left', '从左边飞进来'],
        ['right', '从右边飞进来']
      ]),
      ...IMGS(4),
      T('items', '每个素材的小标签（| 分隔，可空）', ''),
      { ...T('text', '重点字（kind = 重点字时用，**词** 上蓝色）', '只看**三点**'), when: [{ key: 'kind', is: ['keyword'] }] },
      {
        ...Sel('layer', '重点字放哪层', 'look', 'behind', [
          ['behind', '人身后（头顶压住字的下沿）'],
          ['front', '叠在画面上（胸前位置）']
        ]),
        when: [{ key: 'kind', is: ['keyword'] }]
      },
      T('times', '讲到第几个的秒数（逗号分隔；空 = 按素材在轨道上的起点）', ''),
      sec(R('slideSec', '换下一个的时长', 'anim', 0.15, 1.2, 0.01, 0.5)),
      R('size', '素材宽度（占画面）', 'transform', 0.4, 1, 0.01, 0.86),
      R('top', '素材上沿（占画面高）', 'transform', 0, 0.3, 0.005, 0.07),
      R('dim', '背景压暗', 'look', 0, 0.7, 0.01, 0.25),
      Sel('card', '素材边框', 'look', 'white', [
        ['white', '白边圆角卡'],
        ['none', '无边框圆角'],
        ['glass', '玻璃边']
      ]),
      R('bounce', '弹跳幅度', 'anim', 0, 1, 0.01, 0.4),
      sec(R('outSec', '结尾收回（0 = 直接消失）', 'anim', 0, 1.5, 0.01, 0.4)),
      IN_SEC(0.55)
    ]
  },
  {
    id: 'fx-eb3-shift',
    name: '主画面移出 / 推移 / 收进窗口（插素材时）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      Sel('mode', '怎么让位', 'look', 'out', [
        ['out', '移出：主画面整个移出画面，露出后面的素材，演示完移回'],
        ['push', '推移：素材把主画面推走（交界处可羽化），演示完推回来'],
        ['window', '收进窗口：主画面缩进一个窗口，旁边排标题和要点']
      ]),
      Sel('dir', '往哪边', 'anim', 'left', [
        ['left', '向左'],
        ['right', '向右'],
        ['up', '向上'],
        ['down', '向下']
      ]),
      { ...R('feather', '推移交界羽化（0 = 硬边）', 'look', 0, 0.4, 0.005, 0.12), when: [{ key: 'mode', is: ['push'] }] },
      ...IMGS(4),
      T('title', '标题（| 分行，**词** 上蓝色）', ''),
      T('items', '素材标签 / 窗口模式的要点（| 分隔）', ''),
      { ...T('backText', '窗口模式背后的大字（空 = 不要）', ''), when: [{ key: 'mode', is: ['window'] }] },
      T('times', '讲到第几个的秒数（逗号分隔；空 = 按素材在轨道上的起点）', ''),
      sec(R('slideSec', '换下一个的时长', 'anim', 0.15, 1.2, 0.01, 0.5)),
      {
        ...Sel('bg', '窗口模式的底', 'look', 'blur', [
          ['blur', '主画面虚化压暗'],
          ['grid', '浅紫方格纸'],
          ['dark', '深色']
        ]),
        when: [{ key: 'mode', is: ['window'] }]
      },
      { ...R('round', '窗口圆角', 'look', 0, 0.2, 0.005, 0.05), when: [{ key: 'mode', is: ['window'] }] },
      IN_SEC(0.55, '让位用时'),
      sec(R('outSec', '移回用时（0 = 不移回）', 'anim', 0, 2, 0.01, 0.55))
    ]
  },
  {
    id: 'fx-eb3-flow',
    name: '动效剪辑（主画面 / 文字 / 素材按镜头表连续变形）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T(
        'shots',
        '镜头表：「秒 版式 文字」，| 分隔；版式 full 整屏 / card 卡片 / circle 圆窗 / top 上画下字 / bottom 下画上字 / left 左画右字 / right 右画左字 / mat 素材主次 / split 素材上人下 / word 大字（人缩成小圆）；文字里 / 换行、**词** 上强调色',
        '0 card 你买的口红|1.4 circle 九成都**选错了**|2.8 mat 先看/**肤色**|4.2 word 只看**三点**'
      ),
      Sel('palette', '配色', 'look', 'cream', [
        ['cream', '奶油白 + 橙红'],
        ['ink', '墨黑 + 薄荷绿'],
        ['pop', '电光蓝紫 + 柠檬黄'],
        ['lavender', '浅紫方格纸 + 蓝']
      ]),
      ...IMGS(4),
      sec(R('transSec', '版式之间变形用时', 'anim', 0.2, 1.5, 0.01, 0.6)),
      R('drift', '镜头缓动（0 = 不动）', 'anim', 0, 1, 0.01, 0.6),
      R('border', '画面白边', 'look', 0, 0.02, 0.0005, 0.006),
      C('accent', '强调色（空 = 跟配色）', ''),
      IN_SEC(0.6, '开场用时')
    ]
  }
]

export const EB3B_IDS: ReadonlySet<string> = new Set(EB3B_EFFECT_ASSETS.map((item) => item.id))

// ── 共用 ────────────────────────────────────────────────────────────

function picts(v: MotionValues, tools: { image: (path: string) => CanvasImageSource | null }, n: number): Array<Pict | null> {
  return Array.from({ length: n }, (_, i) => pictOf(tools.image(wstr(v, i ? `img${i + 1}` : 'img', '')) ?? null))
}

function lastIndex(list: Array<Pict | null>): number {
  let last = -1
  list.forEach((p, i) => {
    if (p) last = i
  })
  return last
}

/** 铺满一块区域（cover，居中裁），调用方负责 clip */
function cover(ctx: Ctx, pict: Pict, x: number, y: number, w: number, h: number): void {
  const s = Math.max(w / pict.iw, h / pict.ih)
  ctx.drawImage(pict.img, x + (w - pict.iw * s) / 2, y + (h - pict.ih * s) / 2, pict.iw * s, pict.ih * s)
}

const pool = new Map<string, HTMLCanvasElement>()
function scratch(slot: string, w: number, h: number): { c: HTMLCanvasElement; g: Ctx } | null {
  if (typeof document === 'undefined' || w < 1 || h < 1) return null
  let c = pool.get(slot)
  if (!c) {
    c = document.createElement('canvas')
    pool.set(slot, c)
  }
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  const g = c.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.clearRect(0, 0, w, h)
  return { c, g }
}

/** 一块画面（带圆角 / 白边 / 投影） */
function framedPict(ctx: Ctx, pict: Pict | null, x: number, y: number, w: number, h: number, S: number, look: string, label = ''): void {
  const r = Math.min(w, h) * 0.06
  const path = rrPath(x, y, w, h, r)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.38)'
  ctx.shadowBlur = S * 0.04
  ctx.shadowOffsetY = S * 0.012
  ctx.fillStyle = look === 'white' ? '#ffffff' : '#20232b'
  ctx.fill(path)
  ctx.restore()
  const inset = look === 'white' ? Math.max(2, S * 0.008) : 0
  if (pict) {
    ctx.save()
    ctx.clip(rrPath(x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(0, r - inset)))
    cover(ctx, pict, x + inset, y + inset, w - inset * 2, h - inset * 2)
    ctx.restore()
  } else pictFit(ctx, null, x + inset, y + inset, w - inset * 2, h - inset * 2, 0.06, label)
  if (look === 'glass') {
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'
    ctx.lineWidth = Math.max(2, S * 0.005)
    ctx.stroke(path)
    ctx.restore()
  }
  if (label && pict) {
    setFont(ctx, S * 0.034, { family: 'sans', weight: 800 })
    const tw = ctx.measureText(label).width
    const ph = S * 0.056
    const px = x + S * 0.02
    const py = y + S * 0.02
    ctx.save()
    ctx.fillStyle = 'rgba(20,22,30,0.82)'
    ctx.fill(rrPath(px, py, tw + ph * 0.8, ph, ph / 2))
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, px + ph * 0.4, py + ph * 0.53)
    ctx.restore()
  }
}

let warned = new Set<string>()
function warnOnce(key: string, msg: string): void {
  if (warned.has(key)) return
  if (warned.size > 64) warned = new Set()
  warned.add(key)
  previewLog.warnOnce(key, 'effects', msg)
}

// ── fx-eb3-behind 背后素材（风格 3） ─────────────────────────────────

function paintBehind(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('eb3-behind', work)
  if (!snap) return
  const face = faceRect(item, box, matted ? snap : null)
  const head = matted ? matteHead(snap, box) : null
  const headTop = head ? head.top : face.y - face.h * 0.3
  const fcx = face.x + face.w / 2
  const kind = wstr(v, 'kind', 'media')
  const enter = wstr(v, 'enter', 'behind')
  const inSec = Math.max(0.15, clamp(wnum(v, 'inSec', 0.55), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.4), 0, 1.5)
  const bounce = clamp01(wnum(v, 'bounce', 0.4))
  const slideSec = clamp(wnum(v, 'slideSec', 0.5), 0.15, 1.2)
  // 结尾收回：反着走一遍出场
  const kEnd = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  if (!matted) warnOnce(`eb3-behind-nomatte:${item.clipId ?? ''}`, '背后素材要人在素材前面：先用 matte_layer 抠出一层（原画面留在下面），效果加在抠好的那层上。当前缺少抠像，已为人物头部预留空间')

  // 素材区：头的上半部分，人头压住它的下沿
  let pw = clamp(wnum(v, 'size', 0.86), 0.3, 1) * (land ? W * 0.62 : W)
  let y0 = clamp(wnum(v, 'top', 0.07), 0, 0.4) * H
  let ph = Math.max(H * 0.18, face.y + face.h * 0.4 - y0)
  let px = clamp(fcx - pw / 2, W * 0.02, W * 0.98 - pw)
  // 缺少透明前景时，素材卡固定在平均头像外侧。进出场也只在预留区域内完成。
  const beside = !matted && kind === 'media'
  if (beside) {
    const edge = W * .04
    const safeLeft = fcx >= W / 2
    const room = (safeLeft ? fcx : W - fcx) - face.w * .8 - edge
    if (room > S * .2) {
      pw = Math.min(pw, room)
      px = safeLeft ? edge : W - edge - pw
      ph = Math.min(ph, pw * .85)
    } else {
      pw = Math.min(pw, W - edge * 2)
      px = (W - pw) / 2
      const above = face.y - face.h * .6 - H*.04
      const below = face.y + face.h * 1.19
      const useTop = above > H*.9 - below
      ph = Math.min(ph, useTop ? above : H*.9 - below)
      if (ph < S*.08) return
      y0 = useTop ? above - ph : below
    }
  }

  /** 出场姿态：e = 0..1（0 = 还在起点 / 已经收回，1 = 到位） */
  const pose = (e: number, outgoing: boolean): { dx: number; dy: number; s: number; a: number } => {
    const cx = px + pw / 2
    const cy = y0 + ph / 2
    const q = 1 - e
    if (beside) return { dx: 0, dy: 0, s: .68 + .32 * clamp01(e), a: clamp01(e * 3) }
    if (enter === 'drop') return { dx: 0, dy: -q * (cy + ph), s: 1, a: clamp01(e * 3) }
    if (enter === 'left') return { dx: (outgoing ? 1 : -1) * q * (W * 0.5 + pw), dy: 0, s: 1, a: clamp01(e * 3) }
    if (enter === 'right') return { dx: (outgoing ? -1 : 1) * q * (W * 0.5 + pw), dy: 0, s: 1, a: clamp01(e * 3) }
    // behind：从头后面（头中心）放大升起
    const hx = fcx
    const hy = face.y + face.h * 0.45
    return { dx: (hx - cx) * q, dy: (hy - cy) * q, s: 0.15 + 0.85 * e, a: clamp01(e * 2.2) }
  }
  const at = (draw: () => void, p: { dx: number; dy: number; s: number; a: number }): void => {
    if (p.a <= 0.002 || p.s <= 0.01) return
    const cx = px + pw / 2
    const cy = y0 + ph / 2
    ctx.save()
    ctx.globalAlpha *= p.a
    ctx.translate(cx + p.dx, cy + p.dy)
    ctx.scale(p.s, p.s)
    ctx.translate(-cx, -cy)
    draw()
    ctx.restore()
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (matted) ctx.clearRect(0, 0, W, H)
  const dim = clamp(wnum(v, 'dim', 0.25), 0, 0.8)
  const kFirst = clamp01(t / inSec) * kEnd
  if (matted && dim > 0.005) {
    // 压暗的是下面那层原画（这一层只剩人，透明处透出原画）：铺一层半透明黑，人一会儿画在它上面
    ctx.fillStyle = `rgba(8,10,16,${dim * kFirst})`
    ctx.fillRect(0, 0, W, H)
  }

  const front: Array<() => void> = []
  if (kind === 'keyword') {
    const text = wstr(v, 'text', '').trim()
    if (text) {
      const layer = wstr(v, 'layer', 'behind')
      const plain = text.replace(/\*\*/g, '')
      let size = S * (layer === 'behind' ? 0.2 : 0.085)
      setFont(ctx, size, { family: 'sans', weight: 900 })
      const tw = ctx.measureText(plain).width
      if (tw > W * 0.92) size *= (W * 0.92) / tw
      const e = easeBack(t / inSec, bounce) * (kEnd < 1 ? easeOut(kEnd) : 1)
      const draw = (): void => {
        ctx.save()
        ctx.shadowColor = 'rgba(0,0,0,0.45)'
        ctx.shadowBlur = size * 0.12
        ctx.shadowOffsetY = size * 0.04
        if (layer === 'front') {
          const cw = Math.min(W * 0.92, tw * (size / (S * 0.085)) + size * 1.4)
          cardRect(ctx, W / 2 - cw / 2, face.y + face.h * 1.55 - size, cw, size * 2, 'light', 0.25)
          ctx.shadowColor = 'rgba(0,0,0,0)'
          markupLine(ctx, text, W / 2, face.y + face.h * 1.55, size)
        } else markupLine(ctx, text, W / 2, headTop + size * 0.18, size, '#ffffff')
        ctx.restore()
      }
      const p = { ...pose(clamp01(e), false), s: 0.6 + 0.4 * clamp(e, 0, 1.2) }
      if (layer === 'front') front.push(() => at(draw, p))
      else at(draw, p)
    }
  } else {
    const list = picts(v, tools, 4)
    const labels = listOf(wstr(v, 'items', ''))
    const n = clamp(Math.max(lastIndex(list) + 1, labels.length, 1), 1, 4)
    const cues = cueTimes(v, n, dur, false)
    const c = cueIndex(cues, t)
    const look = wstr(v, 'card', 'white')
    const draw = (i: number) => (): void => framedPict(ctx, list[i] ?? null, px, y0, pw, ph, S, look, labels[i] ?? '')
    const since = t - cues[c]
    if (c > 0 && since < slideSec) {
      // 换下一个：上一个按原路收回 / 飞走，这一个出来
      const p = easeInOut(since / slideSec)
      at(draw(c - 1), pose(1 - p, true))
      at(draw(c), pose(easeBack(since / slideSec, bounce * 0.6), false))
    } else {
      const e = c === 0 ? easeBack(since / inSec, bounce) : 1
      const p = pose(clamp(e, 0, 1.15), false)
      at(draw(c), kEnd < 1 ? pose(easeOut(kEnd) * Math.min(1, e), false) : p)
    }
  }

  // 人：抠像层原样画回去（在素材前面）
  if (matted) ctx.drawImage(snap, 0, 0)
  for (const f of front) f()
  ctx.restore()
}

// ── fx-eb3-shift 主画面移出 / 推移 / 收进窗口（风格 4） ────────────────

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }

function dirVec(dir: string): [number, number] {
  return dir === 'right' ? [1, 0] : dir === 'up' ? [0, -1] : dir === 'down' ? [0, 1] : [-1, 0]
}

/** 标题（| 分行），白字黑影，**词** 蓝色 3D；k = 入场进度 */
function bigTitle(ctx: Ctx, raw: string, cx: number, cy: number, maxW: number, size0: number, k: number, fill = '#ffffff'): void {
  const lines = raw.split('|').map((s) => s.trim()).filter(Boolean)
  if (!lines.length || k <= 0.001) return
  let size = size0
  for (const line of lines) {
    setFont(ctx, size, { family: 'sans', weight: 900 })
    const w = ctx.measureText(line.replace(/\*\*/g, '')).width
    if (w > maxW) size *= maxW / w
  }
  const e = easeBack(k, 1.2)
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 2)
  ctx.translate(cx, cy + (1 - clamp01(e)) * size * 0.6)
  ctx.scale(clamp(e, 0.4, 1.1), clamp(e, 0.4, 1.1))
  ctx.shadowColor = fill === '#ffffff' ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0)'
  ctx.shadowBlur = size * 0.14
  ctx.shadowOffsetY = size * 0.05
  const lh = size * 1.2
  lines.forEach((line, i) => markupLine(ctx, line, 0, (i - (lines.length - 1) / 2) * lh, size, fill))
  ctx.restore()
}

function paintShift(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const snap = tools.snapshot('eb3-shift', work)
  if (!snap) return
  const mode = wstr(v, 'mode', 'out')
  const dir = wstr(v, 'dir', 'left')
  const [ux, uy] = dirVec(dir)
  const inSec = Math.max(0.1, clamp(wnum(v, 'inSec', 0.55), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.55), 0, 2)
  const kIn = easeInOut(t / inSec)
  const kOut = outSec > 0.01 ? easeInOut((dur - t) / outSec) : 1
  const k = Math.min(kIn, kOut)
  const list = picts(v, tools, 4)
  const labels = listOf(wstr(v, 'items', ''))
  const title = wstr(v, 'title', '')
  const slideSec = clamp(wnum(v, 'slideSec', 0.5), 0.15, 1.2)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)

  if (mode === 'window') {
    paintWindowMode(ctx, W, H, S, land, snap, box, item, v, t, dur, k, kIn, labels, title, dir)
    ctx.restore()
    return
  }

  const L = uy === 0 ? W : H
  const n = clamp(Math.max(lastIndex(list) + 1, 1), 1, 4)
  const cues = cueTimes(v, n, dur, false)
  const c = cueIndex(cues, t)
  const since = t - cues[c]
  /** 一张素材铺满整屏（off = 沿 dir 方向的偏移，像素） */
  const material = (i: number, ox: number, oy: number, settle: number): void => {
    const pict = list[i]
    ctx.save()
    ctx.translate(ox, oy)
    ctx.beginPath()
    ctx.rect(0, 0, W, H)
    ctx.clip()
    if (pict) {
      const s = 1 + 0.06 * (1 - settle)
      ctx.translate(W / 2, H / 2)
      ctx.scale(s, s)
      ctx.translate(-W / 2, -H / 2)
      cover(ctx, pict, 0, 0, W, H)
    } else {
      const g = ctx.createLinearGradient(0, 0, W, H)
      g.addColorStop(0, '#2b2f3a')
      g.addColorStop(1, '#4b5262')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
      if (labels[i]) {
        setFont(ctx, S * 0.08, { family: 'sans', weight: 900 })
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#ffffff'
        ctx.fillText(labels[i], W / 2, H / 2, W * 0.86)
      }
    }
    ctx.restore()
  }
  /** 当前要显示的素材（换下一个时在素材之间沿同一方向推过去） */
  const materials = (ox: number, oy: number): void => {
    const settle = clamp01((t - inSec * 0.5) / 1.2)
    if (c > 0 && since < slideSec) {
      const p = easeInOut(since / slideSec)
      material(c - 1, ox + ux * p * L, oy + uy * p * L, 1)
      material(c, ox + ux * (p - 1) * L, oy + uy * (p - 1) * L, p)
    } else material(c, ox, oy, settle)
  }
  const main = (ox: number, oy: number, s: number, shadow: boolean): void => {
    ctx.save()
    if (shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.5)'
      ctx.shadowBlur = S * 0.05
    }
    ctx.translate(W / 2 + ox, H / 2 + oy)
    ctx.scale(s, s)
    ctx.translate(-W / 2, -H / 2)
    ctx.fillStyle = '#000'
    ctx.drawImage(snap, 0, 0)
    ctx.restore()
  }

  if (mode === 'push') {
    const off = k * L
    const mx = ux * off
    const my = uy * off
    const feather = clamp(wnum(v, 'feather', 0.12), 0, 0.5) * L
    main(mx, my, 1, false)
    // 素材紧跟在主画面后面推进来；羽化时素材多伸出 feather 那么宽、边缘渐隐着压在主画面上
    const sx = mx - ux * L
    const sy = my - uy * L
    if (k > 0.001) {
      // 羽化只在推的过程中有：素材往主画面那边多压进去 f，压进去的那一条渐隐；推到位 / 推回原处时 f 收到 0，不留缝
      const f = feather * clamp01(Math.min(k, 1 - k) * 4)
      const sc = f > 1 ? scratch('eb3-shift-push', W, H) : null
      if (sc) {
        drawMaterialsInto(sc.g, list, labels, W, H, S, c, since, slideSec, ux, uy, L, t, inSec)
        // 前沿 = 朝主画面那一侧：向左推（ux = -1）素材从右边来，前沿是它的左边（x = 0）
        const ex = ux < 0 ? 0 : W
        const ey = uy < 0 ? 0 : H
        const grad =
          ux !== 0 ? sc.g.createLinearGradient(ex, 0, ex - (ux < 0 ? -f : f), 0) : sc.g.createLinearGradient(0, ey, 0, ey - (uy < 0 ? -f : f))
        grad.addColorStop(0, 'rgba(0,0,0,0)')
        grad.addColorStop(1, 'rgba(0,0,0,1)')
        sc.g.globalCompositeOperation = 'destination-in'
        sc.g.fillStyle = grad
        sc.g.fillRect(0, 0, W, H)
        sc.g.globalCompositeOperation = 'source-over'
        ctx.drawImage(sc.c, sx + ux * f, sy + uy * f)
      } else materials(sx, sy)
    }
  } else {
    // 移出：素材在后面不动，主画面整个移出画面（带一点缩小和投影，像一张卡片被抽走）
    materials(0, 0)
    if (k < 0.999) main(ux * k * L * 1.04, uy * k * L * 1.04, 1 - 0.05 * Math.sin(Math.PI * k), k > 0.01)
  }

  // 标题：主画面让开之后才出来，移回之前收掉
  if (title.trim()) {
    const kt = clamp01((t - inSec * 0.8) / 0.45) * clamp01((dur - outSec - t) / 0.25 + 1) * (k > 0.6 ? 1 : 0)
    if (kt > 0) {
      ctx.save()
      // 标题放在画面中间偏上（下方常常是字幕），后面垫一条柔和的压暗带
      const ty = H * (land ? 0.5 : 0.42)
      const g = ctx.createLinearGradient(0, ty - H * 0.16, 0, ty + H * 0.16)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.5, `rgba(0,0,0,${0.5 * kt})`)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, ty - H * 0.16, W, H * 0.32)
      ctx.restore()
      bigTitle(ctx, title, W / 2, ty, W * 0.88, S * (land ? 0.1 : 0.12), kt)
    }
  }
  if (labels[c] && list[c] && k > 0.9) {
    setFont(ctx, S * 0.036, { family: 'sans', weight: 800 })
    const tw = ctx.measureText(labels[c]).width
    const ph = S * 0.06
    ctx.fillStyle = 'rgba(20,22,30,0.82)'
    ctx.fill(rrPath(S * 0.05, S * 0.05, tw + ph * 0.8, ph, ph / 2))
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(labels[c], S * 0.05 + ph * 0.4, S * 0.05 + ph * 0.53)
  }
  ctx.restore()
}

/** 推移羽化用：把当前素材（含素材之间的切换）画进离屏，离屏坐标 = 素材自己的 [0,W]×[0,H] */
function drawMaterialsInto(
  g: Ctx,
  list: Array<Pict | null>,
  labels: string[],
  W: number,
  H: number,
  S: number,
  c: number,
  since: number,
  slideSec: number,
  ux: number,
  uy: number,
  L: number,
  t: number,
  inSec: number
): void {
  const one = (i: number, ox: number, oy: number, settle: number): void => {
    const pict = list[i]
    g.save()
    g.translate(ox, oy)
    g.beginPath()
    g.rect(0, 0, W, H)
    g.clip()
    if (pict) {
      const s = 1 + 0.06 * (1 - settle)
      g.translate(W / 2, H / 2)
      g.scale(s, s)
      g.translate(-W / 2, -H / 2)
      cover(g, pict, 0, 0, W, H)
    } else {
      const grad = g.createLinearGradient(0, 0, W, H)
      grad.addColorStop(0, '#2b2f3a')
      grad.addColorStop(1, '#4b5262')
      g.fillStyle = grad
      g.fillRect(0, 0, W, H)
      if (labels[i]) {
        setFont(g, S * 0.08, { family: 'sans', weight: 900 })
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillStyle = '#ffffff'
        g.fillText(labels[i], W / 2, H / 2, W * 0.86)
      }
    }
    g.restore()
  }
  if (c > 0 && since < slideSec) {
    const p = easeInOut(since / slideSec)
    one(c - 1, ux * p * L, uy * p * L, 1)
    one(c, ux * (p - 1) * L, uy * (p - 1) * L, p)
  } else one(c, 0, 0, clamp01((t - inSec * 0.5) / 1.2))
}

/** 收进窗口：主画面缩进一个圆角窗，另一侧排标题 + 要点，窗口背后垫一个大字 */
function paintWindowMode(
  ctx: Ctx,
  W: number,
  H: number,
  S: number,
  land: boolean,
  snap: HTMLCanvasElement,
  box: Box,
  item: FxItem,
  v: MotionValues,
  t: number,
  dur: number,
  k: number,
  kIn: number,
  labels: string[],
  title: string,
  dir: string
): void {
  // 底
  const bg = wstr(v, 'bg', 'blur')
  if (bg === 'grid') gridPaper(ctx, W, H, { bg: 'lavender' })
  else if (bg === 'dark') {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#15171d')
    g.addColorStop(1, '#262a34')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  } else {
    ctx.save()
    ctx.filter = `blur(${Math.round(S * 0.03)}px) brightness(0.55)`
    ctx.drawImage(snap, -S * 0.05, -S * 0.05, W + S * 0.1, H + S * 0.1)
    ctx.restore()
  }
  const dark = bg !== 'grid'
  const ink = dark ? '#ffffff' : '#12131a'
  // 窗口目标位置：up = 窗在上、字在下；down 反过来；left = 窗在左、字在右；right 反过来
  const vertical = dir === 'up' || dir === 'down' || (!land && dir !== 'left' && dir !== 'right')
  let win: Box
  let textZone: Box
  if (vertical) {
    const wh = H * 0.44
    const top = dir === 'down' ? H * 0.5 : H * 0.07
    win = { x: W * 0.07, y: top, w: W * 0.86, h: wh }
    textZone = dir === 'down' ? { x: W * 0.08, y: H * 0.06, w: W * 0.84, h: H * 0.4 } : { x: W * 0.08, y: H * 0.54, w: W * 0.84, h: H * 0.4 }
  } else {
    const ww = land ? W * 0.46 : W * 0.56
    const wh = land ? H * 0.74 : H * 0.5
    const left = dir === 'left'
    win = { x: left ? W * 0.05 : W * 0.95 - ww, y: (H - wh) / 2, w: ww, h: wh }
    textZone = left ? { x: win.x + ww + W * 0.04, y: H * 0.18, w: W * 0.95 - (win.x + ww + W * 0.04), h: H * 0.64 } : { x: W * 0.05, y: H * 0.18, w: win.x - W * 0.09, h: H * 0.64 }
  }
  // 背后大字（压在窗口下面）
  const back = wstr(v, 'backText', '').trim()
  if (back && k > 0.01) {
    let size = S * 0.42
    setFont(ctx, size, { family: 'sans', weight: 900 })
    const bw = ctx.measureText(back).width
    if (bw > W * 1.05) size *= (W * 1.05) / bw
    ctx.save()
    ctx.globalAlpha = 0.16 * k
    setFont(ctx, size, { family: 'sans', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = ink
    ctx.fillText(back, W / 2 + (1 - k) * W * 0.2, win.y + win.h / 2)
    ctx.restore()
  }
  // 主画面：从整屏变形到窗口
  const r = lerp(0, Math.min(win.w, win.h) * clamp(wnum(v, 'round', 0.05), 0, 0.3) * 2.2, k)
  const x = lerp(0, win.x, k)
  const y = lerp(0, win.y, k)
  const w = lerp(W, win.w, k)
  const h = lerp(H, win.h, k)
  const face = faceRect(item, box, null)

  const path = rrPath(x, y, w, h, r)
  ctx.save()
  ctx.shadowColor = `rgba(0,0,0,${0.45 * k})`
  ctx.shadowBlur = S * 0.05
  ctx.shadowOffsetY = S * 0.015
  ctx.fillStyle = '#000'
  ctx.fill(path)
  ctx.restore()
  ctx.save()
  ctx.clip(path)
  paintSpeaker(ctx, snap, box, face, {x,y,w,h}, .42, 0)
  ctx.restore()
  ctx.save()
  ctx.strokeStyle = `rgba(255,255,255,${0.85 * k})`
  ctx.lineWidth = Math.max(2, S * 0.006)
  ctx.stroke(path)
  ctx.restore()
  // 字：标题 + 要点，主画面收好之后依次出来
  const kt = clamp01((t - kIn * 0 - 0.35) / 0.4) * (k > 0.7 ? 1 : 0)
  const size = Math.min(S * 0.075, textZone.w / 7)
  let cy = textZone.y + size
  if (title.trim()) {
    const lines = title.split('|').filter((s0) => s0.trim()).length
    bigTitle(ctx, title, textZone.x + textZone.w / 2, cy + (lines - 1) * size * 0.6, textZone.w, size, kt, ink)
    cy += lines * size * 1.25 + size * 0.4
  }
  const n = labels.length
  const cues = cueTimes(v, n, dur, true).map((c0) => c0 + 0.5)
  labels.forEach((label, i) => {
    const e = easeBack((t - cues[i]) / 0.4, 1.1) * (k > 0.7 ? 1 : 0)
    if (e <= 0.001) return
    const ls = size * 0.62
    const ly = cy + i * ls * 2
    ctx.save()
    ctx.globalAlpha = clamp01(e * 2)
    ctx.translate((1 - clamp01(e)) * S * 0.06, 0)
    ctx.fillStyle = '#3a6bff'
    ctx.beginPath()
    ctx.arc(textZone.x + ls * 0.4, ly, ls * 0.28, 0, TAU)
    ctx.fill()
    setFont(ctx, ls, { family: 'sans', weight: 800 })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = ink
    ctx.fillText(label, textZone.x + ls * 1.1, ly + ls * 0.04, textZone.w - ls * 1.2)
    ctx.restore()
  })
}

// ── fx-eb3-flow 动效剪辑（风格 5） ───────────────────────────────────

type Shot = { at: number; layout: string; text: string }
type Rect = { x: number; y: number; w: number; h: number; r: number; rot: number; a: number }
type Layout = { main: Rect; mat: Rect | null; text: Box; size: number; align: 'center' | 'left' }

const PALETTES: Record<string, { bg: [string, string]; ink: string; accent: string; blob: string }> = {
  cream: { bg: ['#f6f1e7', '#e8dfcf'], ink: '#1a1a1f', accent: '#ff5a36', blob: 'rgba(255,170,120,0.35)' },
  ink: { bg: ['#101217', '#1d2230'], ink: '#ffffff', accent: '#6ff0c2', blob: 'rgba(90,120,255,0.28)' },
  pop: { bg: ['#2338ff', '#7a2cff'], ink: '#ffffff', accent: '#ffe14d', blob: 'rgba(255,90,200,0.35)' },
  lavender: { bg: ['#cfcdf0', '#f6f5fb'], ink: '#12131a', accent: '#2b3fd6', blob: 'rgba(150,140,255,0.3)' }
}

function parseShots(raw: string, dur: number): Shot[] {
  const out: Shot[] = []
  for (const part of raw.split('|')) {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+([a-z]+)\s*(.*)$/i)
    if (!m) continue
    out.push({ at: clamp(parseFloat(m[1]), 0, dur), layout: m[2].toLowerCase(), text: m[3].trim() })
  }
  out.sort((a, b) => a.at - b.at)
  if (!out.length) out.push({ at: 0, layout: 'card', text: '' })
  out[0].at = 0
  return out
}

const R0 = (x: number, y: number, w: number, h: number, r = 0.06, rot = 0, a = 1): Rect => ({ x, y, w, h, r, rot, a })

/** 版式表（画面比例坐标，按竖屏设计；横屏把左右版式用上） */
function layoutOf(name: string, land: boolean): Layout {
  const P = (main: Rect, text: Box, size: number, mat: Rect | null = null, align: 'center' | 'left' = 'center'): Layout => ({ main, mat, text, size, align })
  if (land) {
    switch (name) {
      case 'full':
        return P(R0(0, 0, 1, 1, 0), { x: 0.1, y: 0.7, w: 0.8, h: 0.24 }, 0.075)
      case 'circle':
        return P(R0(0.08, 0.2, 0.34, 0.6, 0.5), { x: 0.48, y: 0.25, w: 0.46, h: 0.5 }, 0.09, null, 'left')
      case 'left':
      case 'card':
        return P(R0(0.05, 0.12, 0.5, 0.76, 0.05, -0.02), { x: 0.6, y: 0.22, w: 0.36, h: 0.56 }, 0.08, null, 'left')
      case 'right':
        return P(R0(0.45, 0.12, 0.5, 0.76, 0.05, 0.02), { x: 0.05, y: 0.22, w: 0.36, h: 0.56 }, 0.08, null, 'left')
      case 'top':
      case 'bottom':
      case 'split':
      case 'mat':
        return P(R0(0.7, 0.58, 0.24, 0.34, 0.5), { x: 0.06, y: 0.76, w: 0.6, h: 0.18 }, 0.065, R0(0.05, 0.08, 0.62, 0.64, 0.04, -0.01), 'left')
      default:
        return P(R0(0.78, 0.06, 0.18, 0.32, 0.5), { x: 0.08, y: 0.2, w: 0.66, h: 0.6 }, 0.16)
    }
  }
  switch (name) {
    case 'full':
      return P(R0(0, 0, 1, 1, 0), { x: 0.08, y: 0.72, w: 0.84, h: 0.18 }, 0.11)
    case 'card':
      return P(R0(0.09, 0.14, 0.82, 0.5, 0.05, -0.025), { x: 0.08, y: 0.68, w: 0.84, h: 0.24 }, 0.13)
    case 'circle':
      return P(R0(0.15, 0.36, 0.7, 0.394, 0.5), { x: 0.08, y: 0.08, w: 0.84, h: 0.26 }, 0.14)
    case 'top':
      return P(R0(0.05, 0.05, 0.9, 0.52, 0.04), { x: 0.08, y: 0.62, w: 0.84, h: 0.3 }, 0.13)
    case 'bottom':
      return P(R0(0.05, 0.44, 0.9, 0.52, 0.04), { x: 0.08, y: 0.08, w: 0.84, h: 0.32 }, 0.13)
    case 'left':
      return P(R0(0.04, 0.2, 0.56, 0.5, 0.05, -0.03), { x: 0.6, y: 0.24, w: 0.36, h: 0.42 }, 0.1, null, 'left')
    case 'right':
      return P(R0(0.4, 0.2, 0.56, 0.5, 0.05, 0.03), { x: 0.04, y: 0.24, w: 0.36, h: 0.42 }, 0.1, null, 'left')
    case 'mat':
      return P(R0(0.6, 0.52, 0.34, 0.191, 0.5), { x: 0.08, y: 0.75, w: 0.84, h: 0.18 }, 0.12, R0(0.06, 0.1, 0.88, 0.46, 0.04, 0.015))
    case 'split':
      return P(R0(0.05, 0.53, 0.9, 0.42, 0.04), { x: 0.08, y: 0.44, w: 0.84, h: 0.08 }, 0.09, R0(0.05, 0.05, 0.9, 0.38, 0.04))
    default:
      // word：人缩成左上角小圆，大字占满中间
      return P(R0(0.06, 0.05, 0.28, 0.1575, 0.5), { x: 0.06, y: 0.3, w: 0.88, h: 0.42 }, 0.24)
  }
}

function lerpRect(a: Rect, b: Rect, e: number): Rect {
  return { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), w: lerp(a.w, b.w, e), h: lerp(a.h, b.h, e), r: lerp(a.r, b.r, e), rot: lerp(a.rot, b.rot, e), a: lerp(a.a, b.a, e) }
}

/** 缓动：先慢后快再慢，末尾带一点过冲（动效里「落位」那一下） */
function flowEase(p: number): number {
  const x = clamp01(p)
  const base = easeInOut(x)
  return base + Math.sin(Math.PI * Math.min(1, x * 1.15)) * 0.06 * x
}

/** 逐字动效：每个字从下面升起放大到位；出场整组往上飘走变淡 */
function kineticText(ctx: Ctx, raw: string, zone: Box, size0: number, align: 'center' | 'left', ink: string, accent: string, tIn: number, tOut: number): void {
  if (!raw.trim()) return
  const lines = raw.split('/').map((s) => s.trim()).filter(Boolean)
  // 一行里的字（带强调标记）
  const rows = lines.map((line) => {
    const chars: Array<{ ch: string; on: boolean }> = []
    line.split('**').forEach((seg, i) => {
      for (const ch of Array.from(seg)) chars.push({ ch, on: i % 2 === 1 })
    })
    return chars
  })
  let size = size0
  const widthOf = (row: Array<{ ch: string; on: boolean }>, s: number): number => {
    let w = 0
    for (const c of row) {
      setFont(ctx, c.on ? s * 1.18 : s, { family: 'sans', weight: 900 })
      w += ctx.measureText(c.ch).width
    }
    return w
  }
  for (const row of rows) {
    const w = widthOf(row, size)
    if (w > zone.w) size *= zone.w / w
  }
  const lh = size * 1.25
  if (lh * rows.length > zone.h) size *= zone.h / (lh * rows.length)
  const lineH = size * 1.25
  const total = lineH * rows.length
  let idx = 0
  const out = clamp01(tOut / 0.28)
  rows.forEach((row, r) => {
    const w = widthOf(row, size)
    let x = align === 'center' ? zone.x + (zone.w - w) / 2 : zone.x
    const y = zone.y + (zone.h - total) / 2 + lineH * (r + 0.5)
    for (const c of row) {
      const s = c.on ? size * 1.18 : size
      setFont(ctx, s, { family: 'sans', weight: 900 })
      const cw = ctx.measureText(c.ch).width
      const k = easeBack((tIn - idx * 0.035) / 0.38, 1.4)
      if (k > 0.001) {
        ctx.save()
        ctx.globalAlpha *= clamp01(k * 2) * out
        ctx.translate(x + cw / 2, y + (1 - clamp01(k)) * s * 0.6 - (1 - out) * s * 0.8)
        ctx.scale(clamp(k, 0.3, 1.15), clamp(k, 0.3, 1.15))
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        if (c.on) {
          ctx.fillStyle = 'rgba(0,0,0,0.18)'
          ctx.fillText(c.ch, s * 0.04, s * 0.06)
        }
        ctx.fillStyle = c.on ? accent : ink
        ctx.fillText(c.ch, 0, 0)
        ctx.restore()
      }
      x += cw
      idx += 1
    }
  })
}

function paintFlow(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 8)
  const snap = tools.snapshot('eb3-flow', work)
  if (!snap) return
  const pal = PALETTES[wstr(v, 'palette', 'cream')] ?? PALETTES.cream
  const accent = wstr(v, 'accent', '').trim() || pal.accent
  const shots = parseShots(wstr(v, 'shots', ''), dur)
  const trans = clamp(wnum(v, 'transSec', 0.6), 0.2, 1.5)
  const inSec = Math.max(0.1, clamp(wnum(v, 'inSec', 0.6), 0, 2))
  const drift = clamp01(wnum(v, 'drift', 0.6))
  const border = clamp(wnum(v, 'border', 0.006), 0, 0.03) * S
  const mats = picts(v, tools, 4)
  const face = faceRect(item, box, null)
  let c = 0
  for (let i = 1; i < shots.length; i += 1) if (t >= shots[i].at) c = i
  const usesMat = (s: Shot): boolean => s.layout === 'mat' || s.layout === 'split'
  const matIndex = (i: number): number => {
    let n = -1
    for (let j = 0; j <= i; j += 1) if (usesMat(shots[j])) n += 1
    return Math.max(0, n) % 4
  }
  const lay = (i: number): Layout => layoutOf(shots[i].layout, land)
  const cur = lay(c)
  const prev = c > 0 ? lay(c - 1) : null
  const p = c > 0 ? clamp01((t - shots[c].at) / trans) : 1
  const e = flowEase(p)
  // 开场：主画面从整屏收进第一个版式（或从小放大进来）
  const intro = easeInOut(t / inSec)
  const startRect = R0(0, 0, 1, 1, 0)
  let mainR = prev ? lerpRect(prev.main, cur.main, e) : lerpRect(startRect, cur.main, intro)
  if (!prev && shots[0].layout === 'full') mainR = cur.main

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  // 镜头：一直缓慢地漂；换版式时往前推一下
  const push = c > 0 ? Math.sin(Math.PI * p) * 0.035 : 0
  const camS = 1 + drift * 0.012 * Math.sin(t * 0.7) + push
  ctx.translate(W / 2 + drift * Math.sin(t * 0.43) * S * 0.006, H / 2 + drift * Math.cos(t * 0.37) * S * 0.006)
  ctx.rotate(drift * 0.006 * Math.sin(t * 0.5))
  ctx.scale(camS, camS)
  ctx.translate(-W / 2, -H / 2)

  // 背景：渐变 + 几团慢慢游的光 + 点阵
  if (wstr(v, 'palette', 'cream') === 'lavender') gridPaper(ctx, W * 1.1, H * 1.1, { bg: 'lavender' })
  else {
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H)
    g.addColorStop(0, pal.bg[0])
    g.addColorStop(1, pal.bg[1])
    ctx.fillStyle = g
    ctx.fillRect(-W * 0.1, -H * 0.1, W * 1.2, H * 1.2)
  }
  for (let b = 0; b < 3; b += 1) {
    const bx = W * (0.25 + 0.5 * ((Math.sin(t * (0.21 + b * 0.07) + b * 2.1) + 1) / 2))
    const by = H * (0.2 + 0.6 * ((Math.cos(t * (0.17 + b * 0.05) + b * 1.3) + 1) / 2))
    const br = S * (0.45 + b * 0.12)
    const rg = ctx.createRadialGradient(bx, by, 0, bx, by, br)
    rg.addColorStop(0, pal.blob)
    rg.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = rg
    ctx.fillRect(bx - br, by - br, br * 2, br * 2)
  }
  ctx.save()
  ctx.globalAlpha = 0.12
  ctx.fillStyle = pal.ink
  const step = S * 0.06
  const off = (t * S * 0.01) % step
  for (let y = -step; y < H + step; y += step) for (let x = -step; x < W + step; x += step) ctx.fillRect(x + off, y, Math.max(1, S * 0.003), Math.max(1, S * 0.003))
  ctx.restore()

  // 素材层：版式里有素材才出现；从上一个版式变形过来，没有就从小淡入
  const matR = (() => {
    const a = prev?.mat ?? null
    const b = cur.mat
    if (a && b) return lerpRect(a, b, e)
    if (b) return { ...b, a: e, w: b.w * (0.8 + 0.2 * e), h: b.h * (0.8 + 0.2 * e), x: b.x + b.w * 0.1 * (1 - e), y: b.y + b.h * 0.1 * (1 - e) }
    if (a) return { ...a, a: 1 - e, w: a.w * (1 - 0.2 * e), h: a.h * (1 - 0.2 * e), x: a.x + a.w * 0.1 * e, y: a.y + a.h * 0.1 * e }
    return null
  })()
  const drawRect = (r: Rect, paint: (x: number, y: number, w: number, h: number) => void): void => {
    if (r.a <= 0.003 || r.w <= 0.002 || r.h <= 0.002) return
    const x = r.x * W
    const y = r.y * H
    const w = r.w * W
    const h = r.h * H
    const rad = r.r >= 0.5 ? Math.min(w, h) / 2 : Math.min(w, h) * r.r
    ctx.save()
    ctx.globalAlpha *= r.a
    ctx.translate(x + w / 2, y + h / 2)
    ctx.rotate(r.rot)
    ctx.translate(-(x + w / 2), -(y + h / 2))
    const outer = rrPath(x - border, y - border, w + border * 2, h + border * 2, rad + border)
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.3)'
    ctx.shadowBlur = S * 0.05
    ctx.shadowOffsetY = S * 0.015
    ctx.fillStyle = border > 0.5 ? '#ffffff' : '#000000'
    ctx.fill(outer)
    ctx.restore()
    ctx.save()
    ctx.clip(rrPath(x, y, w, h, rad))
    paint(x, y, w, h)
    ctx.restore()
    ctx.restore()
  }
  if (matR) {
    const iNow = matIndex(c)
    const iPrev = c > 0 ? matIndex(c - 1) : iNow
    drawRect(matR, (x, y, w, h) => {
      const draw = (i: number): void => {
        const pict = mats[i]
        if (pict) cover(ctx, pict, x, y, w, h)
        else {
          const g = ctx.createLinearGradient(x, y, x + w, y + h)
          g.addColorStop(0, '#4b5262')
          g.addColorStop(1, '#2b2f3a')
          ctx.fillStyle = g
          ctx.fillRect(x, y, w, h)
        }
      }
      draw(iPrev)
      if (iNow !== iPrev && prev?.mat && cur.mat) {
        ctx.save()
        ctx.globalAlpha *= e
        draw(iNow)
        ctx.restore()
      } else if (iNow !== iPrev) draw(iNow)
    })
  }
  // 主画面层：按人脸取景（小窗推近到脸），从上一个版式连续变形过来
  drawRect(mainR, (x, y, w, h) => {
    const small = Math.min(w / W, h / H) < 0.45
    paintSpeaker(ctx, snap, box, face, {x,y,w,h}, small ? .48 : .42, small ? .66 : 0)
  })
  // 文字层：当前镜头的字逐字升起；换镜头时上一句往上飘走
  const textBox = (L0: Layout): Box => ({ x: L0.text.x * W, y: L0.text.y * H, w: L0.text.w * W, h: L0.text.h * H })
  const fullInk = (L0: Layout): string => (L0.main.w >= 0.99 ? '#ffffff' : pal.ink)
  if (prev && p < 1) {
    ctx.save()
    if (prev.main.w >= 0.99) {
      ctx.shadowColor = 'rgba(0,0,0,0.6)'
      ctx.shadowBlur = S * 0.02
    }
    kineticText(ctx, shots[c - 1].text, textBox(prev), prev.size * S, prev.align, fullInk(prev), accent, 99, Math.max(0, 0.28 - (t - shots[c].at)))
    ctx.restore()
  }
  ctx.save()
  if (cur.main.w >= 0.99) {
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = S * 0.02
  }
  const next = shots[c + 1]
  kineticText(ctx, shots[c].text, textBox(cur), cur.size * S, cur.align, fullInk(cur), accent, t - shots[c].at - (c > 0 ? trans * 0.35 : inSec * 0.4), next ? next.at - t : 99)
  ctx.restore()
  ctx.restore()
}

export const EB3B_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-behind': paintBehind,
  'fx-eb3-shift': paintShift,
  'fx-eb3-flow': paintFlow
}

// ── 面板缩略图 ──────────────────────────────────────────────────────

export function paintEb3bThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3B_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const person = (cx: number, cy: number, s: number): void => {
    ctx.fillStyle = '#3a3f4c'
    ctx.fill(rrPath(cx - s * 0.5, cy + s * 0.35, s, s * 1.2, s * 0.3))
    ctx.fillStyle = '#e8c4a8'
    ctx.beginPath()
    ctx.ellipse(cx, cy, s * 0.22, s * 0.28, 0, 0, TAU)
    ctx.fill()
  }
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#6b7284')
  bg.addColorStop(1, '#3b404c')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  if (id === 'fx-eb3-behind') {
    framedPict(ctx, null, W * 0.12, H * 0.08, W * 0.76, H * 0.42, S, 'white', 'B-ROLL')
    person(W / 2, H * 0.52, S * 0.5)
    return true
  }
  if (id === 'fx-eb3-shift') {
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#2b6cff')
    g.addColorStop(1, '#7a2cff')
    ctx.fillStyle = g
    ctx.fillRect(W * 0.4, 0, W * 0.6, H)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, W * 0.4, H)
    ctx.clip()
    ctx.fillStyle = '#5b6274'
    ctx.fillRect(0, 0, W * 0.4, H)
    person(W * 0.2, H * 0.4, S * 0.5)
    ctx.restore()
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(W * 0.62, H * 0.42)
    ctx.lineTo(W * 0.5, H * 0.5)
    ctx.lineTo(W * 0.62, H * 0.58)
    ctx.fill()
    return true
  }
  const pal = PALETTES.cream
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, pal.bg[0])
  g.addColorStop(1, pal.bg[1])
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.translate(W * 0.3, H * 0.42)
  ctx.rotate(-0.05)
  ctx.fillStyle = '#5b6274'
  ctx.fill(rrPath(-W * 0.22, -H * 0.3, W * 0.44, H * 0.6, S * 0.04))
  ctx.restore()
  person(W * 0.3, H * 0.36, S * 0.34)
  setFont(ctx, S * 0.14, { family: 'sans', weight: 900 })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = pal.ink
  ctx.fillText('MOTION', W * 0.56, H * 0.38)
  ctx.fillStyle = pal.accent
  ctx.fillText('EDIT', W * 0.56, H * 0.56)
  return true
}
