/**
 * 人物叙事 风格12「滚轮填空」（fx-e19-s12）：每段的关键句做成带空格的大字，讲到答案时像滚轮一样滚进空格，
 * 肯定的答案盖成朱红印块，否定的划掉掉下去；素材硬切盖住主画面，关键句一直留着。横屏时人往一边让位。
 * 单独用的动效「填空句」(e19-slot-sentence) 和整片效果共用版面与画法。
 */
import { effectFontDef, effectFontOptions } from './effectFonts'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, faceRect, frameOf, sec, timeOf } from './fxWgKit'
import { contentRect } from './hostFraming'
import { isShortVideoPortrait } from './subtitleLayout'
import { E, c01 } from './pushKit'
import {
  E19_RING_PARAMS, drawMaterial, paintRingSubtitle, parseRingTrack, ringCrop, ringFont, ringMapFace, ringMaterial,
  ringMedianFace, ringSmoothFace, ringSubSize, ringSubtitleBox, type RingBox, type RingSubLook
} from './editor19Ring'

export const E19_SLOT_ID = 'fx-e19-s12'
export const E19_SLOT_ACCENT = '#E0472F'

export type SlotVerdict = 'yes' | 'no' | 'keep'
/** d = 从这句关键句出现起第几秒滚进来；b = 第几个空格 */
export type SlotFill = { t: string; d: number; b: number; v: SlotVerdict }
export type SlotBeat = { t: number; k: 'frame' | 'broll' | 'host' | 'clear'; text?: string; fills?: SlotFill[]; ids?: string[]; close?: boolean }
/** 上一个答案被划掉时，先让它掉下去，新答案晚这么久滚进来 */
export const SLOT_FALL_WAIT = 0.16
export type SlotLook = {
  ink: string; accent: string; sealInk: string; family: string; weight: number; shadow: number
  rollSec: number; trail: number; sealPop: boolean; grain: number; history: boolean; mark: string; lineW: number; entry: 'roll' | 'cut'
}

const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(a, b), Math.max(a, v))

// ── 关键句模板 ───────────────────────────────────────────────────────
type Seg = { blank: false; s: string } | { blank: true; i: number }
const BLANK = /【[^】]*】|_{2,}|＿{2,}/g
/** 【】或 __ 是空格，换行分行 */
export function slotTemplate(text: string): { lines: Seg[][]; blanks: number } {
  let n = 0
  const lines = text.split('\n').map((line) => {
    const segs: Seg[] = []
    let last = 0
    for (const m of line.matchAll(BLANK)) {
      if (m.index! > last) segs.push({ blank: false, s: line.slice(last, m.index) })
      segs.push({ blank: true, i: n++ })
      last = m.index! + m[0].length
    }
    if (last < line.length) segs.push({ blank: false, s: line.slice(last) })
    return segs
  }).filter((l) => l.length)
  return { lines, blanks: n }
}

// ── 版面 ─────────────────────────────────────────────────────────────
type Measure = (s: string, size: number) => number
type Placed = Seg & { x: number; w: number }
export type SlotLine = { y: number; items: Placed[] }
export type SlotLayout = { lines: SlotLine[]; size: number; left: number; right: number; top: number; bottom: number }
export type SlotBox = { x: number; y: number; w: number; anchor: 'top' | 'middle'; align: 'left' | 'center' }

/** 空格按这一格里最长的答案定宽，滚动时框不变宽；放不下先在空格前换行，再整体缩字 */
export function slotLayout(measure: Measure, text: string, fills: SlotFill[], box: SlotBox, size: number, lineGap: number, history: boolean): SlotLayout {
  const tpl = slotTemplate(text)
  const answers = (i: number): SlotFill[] => fills.filter((f) => f.b === i)
  const widthOf = (seg: Seg, s: number): number => {
    if (!seg.blank) return measure(seg.s, s)
    const widest = Math.max(0, ...answers(seg.i).map((f) => measure(f.t, s)))
    return Math.max(s * 1.6, widest ? widest + s * 0.36 : s * 2.2)
  }
  const gap = 0.1
  const lineWidth = (segs: Seg[], s: number): number => segs.reduce((v, g) => v + widthOf(g, s), 0) + s * gap * Math.max(0, segs.length - 1)
  let lines = tpl.lines
  for (let pass = 0; pass < 4; pass++) {
    const next: Seg[][] = []
    let split = false
    for (const line of lines) {
      const at = line.findIndex((g, i) => g.blank && i > 0)
      if (!split && at > 0 && lineWidth(line, size * 0.82) > box.w) {
        next.push(line.slice(0, at), line.slice(at))
        split = true
      } else next.push(line)
    }
    lines = next
    if (!split) break
  }
  const widest = Math.max(1, ...lines.map((l) => lineWidth(l, size)))
  const s = size * Math.max(0.55, Math.min(1, box.w / widest))
  const extra = (line: Seg[]): number => (history && line.some((g) => g.blank && answers(g.i).length > 1) ? s * 0.54 : 0)
  const total = lines.reduce((v, l) => v + s * lineGap + extra(l), 0)
  const top = box.anchor === 'middle' ? box.y - total / 2 : box.y
  let y = top
  let left = Infinity
  let right = -Infinity
  const placed = lines.map((line) => {
    const w = lineWidth(line, s)
    let x = box.align === 'center' ? box.x + box.w / 2 - w / 2 : box.x
    left = Math.min(left, x)
    right = Math.max(right, x + w)
    const items = line.map((g) => {
      const gw = widthOf(g, s)
      const item = { ...g, x, w: gw } as Placed
      x += gw + s * gap
      return item
    })
    const row = { y: y + (s * lineGap) / 2, items }
    y += s * lineGap + extra(line)
    return row
  })
  return { lines: placed, size: s, left: Number.isFinite(left) ? left : box.x, right: Number.isFinite(right) ? right : box.x, top, bottom: top + total }
}

// ── 画法 ─────────────────────────────────────────────────────────────
function softFill(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, k: number): void {
  c.save()
  if (k > 0) {
    c.shadowColor = `rgba(0,0,0,${(0.3 + 0.4 * k).toFixed(3)})`
    c.shadowBlur = size * (0.14 + 0.2 * k)
    c.shadowOffsetY = size * 0.045
  }
  c.fillText(text, x, y)
  c.restore()
}
const seedOf = (s: string): number => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
const rand = (seed: number, i: number): number => {
  let x = Math.imul(seed ^ Math.imul(i + 1, 2654435761), 2246822519)
  x ^= x >>> 15
  x = Math.imul(x, 3266489917)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
/** 朱红印块：直角色块 + 印泥里深浅不匀的颗粒 */
function paintSeal(c: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, word: string, look: SlotLook, scale: number): void {
  c.save()
  c.translate(cx, cy)
  c.scale(scale, scale)
  c.shadowColor = 'rgba(0,0,0,0.32)'
  c.shadowBlur = h * 0.16
  c.shadowOffsetY = h * 0.06
  c.fillStyle = look.accent
  c.beginPath()
  c.roundRect(-w / 2, -h / 2, w, h, h * 0.045)
  c.fill()
  c.shadowColor = 'transparent'
  if (look.grain > 0) {
    c.clip()
    const seed = seedOf(word)
    const n = Math.round(240 * look.grain)
    for (let i = 0; i < n; i++) {
      const light = rand(seed, i * 4 + 3) > 0.45
      c.fillStyle = light ? `rgba(255,236,222,${(0.1 + 0.3 * rand(seed, i * 4 + 2)) * look.grain})` : `rgba(90,10,0,${(0.12 + 0.25 * rand(seed, i * 4 + 2)) * look.grain})`
      const r = h * (0.006 + 0.022 * rand(seed, i * 4 + 2) ** 2)
      c.fillRect(-w / 2 + w * rand(seed, i * 4), -h / 2 + h * rand(seed, i * 4 + 1), r * 2, r)
    }
  }
  c.restore()
}
/** 手划的一道删除线：略歪、两头收 */
function paintStrike(c: CanvasRenderingContext2D, x: number, y: number, w: number, size: number, p: number, color: string): void {
  if (p <= 0) return
  c.save()
  c.strokeStyle = color
  c.lineCap = 'round'
  c.lineWidth = size * 0.085
  c.shadowColor = 'rgba(0,0,0,0.45)'
  c.shadowBlur = size * 0.08
  c.beginPath()
  const steps = 24
  for (let i = 0; i <= steps * p; i++) {
    const u = i / steps
    const px = x + w * u
    const py = y + size * (0.05 - 0.1 * u + 0.018 * Math.sin(u * 9))
    if (i) c.lineTo(px, py)
    else c.moveTo(px, py)
  }
  c.stroke()
  c.restore()
}
function paintBlank(c: CanvasRenderingContext2D, item: Placed & { blank: true }, y: number, s: number, fills: SlotFill[], lt: number, t: number, look: SlotLook, measure: Measure): void {
  const list = fills.filter((f) => f.b === item.i).sort((a, b) => a.d - b.d)
  let k = -1
  for (let j = 0; j < list.length; j++) if (list[j]!.d <= lt + 1e-6) k = j
  const { x, w } = item
  const cx = x + w / 2
  const font = (size: number): string => `${look.weight} ${size}px ${look.family}`
  const f = k >= 0 ? list[k]! : null
  const before = k > 0 ? list[k - 1]! : null
  const start = f ? f.d + (before?.v === 'no' ? SLOT_FALL_WAIT : 0) : 0
  const landed = start + look.rollSec
  const sealed = Boolean(f && f.v === 'yes' && lt >= landed)
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  // 划掉的词下面不再留空格线，免得看着像还没填
  const struck = Boolean(f && f.v === 'no' && lt >= landed)
  if (!sealed && !struck) {
    c.save()
    c.fillStyle = look.accent
    const th = Math.max(2, s * 0.075 * look.lineW)
    c.fillRect(x, y + s * 0.6, w, th)
    c.restore()
  }
  if (look.history && k >= 1) {
    // 填过的答案按顺序记在空格下面，划掉的带一道线
    const small = s * 0.42
    c.save()
    c.font = font(small)
    c.textAlign = 'left'
    const sep = small * 0.9
    const widths = list.slice(0, k).map((o) => measure(o.t, small))
    let hx = cx - (widths.reduce((a, b) => a + b, 0) + sep * (k - 1)) / 2
    for (let j = 0; j < k; j++) {
      const old = list[j]!
      c.globalAlpha = old.v === 'no' ? 0.6 : 0.86
      c.fillStyle = look.ink
      softFill(c, old.t, hx, y + s * 0.99, small, look.shadow)
      if (old.v === 'no') paintStrike(c, hx - small * 0.1, y + s * 0.99, widths[j]! + small * 0.2, small, 1, look.ink)
      hx += widths[j]! + sep
    }
    c.restore()
  }
  if (!f) {
    if (!look.mark) return
    c.save()
    c.font = font(s * 0.86)
    c.fillStyle = look.accent
    c.globalAlpha *= 0.68 + 0.32 * Math.sin(t * 5.2)
    softFill(c, look.mark, cx, y, s, look.shadow)
    c.restore()
    return
  }
  const prev = before
  const r = c01((lt - start) / Math.max(0.01, look.rollSec))
  if (prev && prev.v === 'no') {
    // 被否掉的答案带着删除线掉下去
    const q = c01((lt - f.d) / 0.36)
    if (q < 1) {
      c.save()
      c.translate(cx - q * s * 0.7, y + q * q * s * 2.4)
      c.rotate(-q * 0.3)
      c.globalAlpha *= 0.75 * (1 - q)
      c.font = font(s)
      c.fillStyle = look.ink
      softFill(c, prev.t, 0, 0, s, look.shadow)
      paintStrike(c, -measure(prev.t, s) / 2 - s * 0.08, 0, measure(prev.t, s) + s * 0.16, s, 1, look.ink)
      c.restore()
    }
  }
  c.save()
  c.font = font(s)
  // 下落还没让开时，空格里先空着
  if (lt < start) {
    c.restore()
    return
  }
  if (r < 1) {
    c.beginPath()
    c.rect(x - s * 0.15, y - s * 0.7, w + s * 0.3, s * 1.28)
    c.clip()
    const e = E.out(r)
    const travel = s * 1.2
    c.fillStyle = look.ink
    if (prev && prev.v !== 'no') {
      c.save()
      c.globalAlpha *= 1 - r
      softFill(c, prev.t, cx, y - e * travel, s, look.shadow)
      c.restore()
    }
    // 滚轮拖影：比落点晚几拍的几层淡字
    for (let g = 3; g >= 1; g--) {
      const back = c01(r - g * 0.13)
      const a = look.trail * 0.3 * (1 - r) * (1 - g / 4)
      if (a <= 0.005) continue
      c.save()
      c.globalAlpha *= a
      c.fillText(f.t, cx, y + (1 - E.out(back)) * travel)
      c.restore()
    }
    softFill(c, f.t, cx, y + (1 - e) * travel, s, look.shadow)
  } else if (sealed) {
    const pop = look.sealPop ? 1 + 0.28 * (1 - E.out(c01((lt - landed) / 0.16))) : 1
    paintSeal(c, cx, y, measure(f.t, s) + s * 0.34, s * 1.22, f.t, look, pop)
    c.translate(cx, y)
    c.scale(pop, pop)
    c.fillStyle = look.sealInk
    c.fillText(f.t, 0, 0)
  } else if (f.v === 'no') {
    c.globalAlpha *= 0.78
    c.fillStyle = look.ink
    softFill(c, f.t, cx, y, s, look.shadow)
    c.globalAlpha /= 0.78
    const tw = measure(f.t, s)
    paintStrike(c, cx - tw / 2 - s * 0.08, y, tw + s * 0.16, s, c01((lt - landed - 0.12) / 0.2), look.ink)
  } else {
    c.fillStyle = look.ink
    softFill(c, f.t, cx, y, s, look.shadow)
  }
  c.restore()
}
/** lt = 这句出现后的秒数（Infinity = 定稿状态）；exit = 0..1 换句时旧句向上滚走；wait = 等旧句走完再进场的秒数 */
export function paintSlotSentence(c: CanvasRenderingContext2D, layout: SlotLayout, fills: SlotFill[], lt: number, t: number, look: SlotLook, measure: Measure, exit = 0, wait = 0): void {
  const s = layout.size
  c.save()
  layout.lines.forEach((line, n) => {
    const p = look.entry === 'cut' ? 1 : c01((lt - wait - n * 0.05) / 0.2)
    if (p <= 0 || exit >= 1) return
    c.save()
    c.globalAlpha *= p * (1 - exit)
    c.translate(0, (1 - E.out(p)) * s * 0.7 - E.in(exit) * s * 0.9)
    for (const item of line.items) {
      if (item.blank) paintBlank(c, item, line.y, s, fills, lt, t, look, measure)
      else {
        c.font = `${look.weight} ${s}px ${look.family}`
        c.textBaseline = 'middle'
        c.textAlign = 'left'
        c.fillStyle = look.ink
        softFill(c, item.s, item.x, line.y, s, look.shadow)
      }
    }
    c.restore()
  })
  c.restore()
}

// ── 时间串 ───────────────────────────────────────────────────────────
const VERDICTS = new Set(['yes', 'no', 'keep'])
const beatCache = new Map<string, SlotBeat[]>()
export function parseSlotBeats(raw: string): SlotBeat[] {
  if (!raw) return []
  const hit = beatCache.get(raw)
  if (hit) return hit
  const out: SlotBeat[] = []
  for (const row of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(row)
    if (!m) continue
    try {
      const o = JSON.parse(m[2]!) as Record<string, unknown>
      const k = o.k === 'frame' || o.k === 'broll' || o.k === 'clear' ? o.k : 'host'
      const fills = Array.isArray(o.fills)
        ? (o.fills as Array<Record<string, unknown>>).flatMap((f): SlotFill[] => {
          const word = String(f?.t ?? '').trim()
          const d = Number(f?.d)
          const b = Number(f?.b)
          return word ? [{ t: word, d: Number.isFinite(d) ? Math.max(0, d) : 0.4, b: Number.isFinite(b) ? b : 0, v: VERDICTS.has(String(f?.v)) ? (f.v as SlotVerdict) : 'keep' }] : []
        })
        : []
      out.push({
        t: Number(m[1]), k,
        ...(k === 'frame' && typeof o.text === 'string' ? { text: o.text, fills } : {}),
        ...(Array.isArray(o.ids) ? { ids: o.ids.map(String) } : {}),
        ...(o.close ? { close: true } : {})
      })
    } catch {
      continue
    }
  }
  out.sort((a, b) => a.t - b.t)
  if (beatCache.size > 24) beatCache.clear()
  beatCache.set(raw, out)
  return out
}
/** 面板单独使用时的答案：末尾 √ 盖印、× 划掉 */
export function slotAnswers(raw: string, blanks: number, delay: number, gap: number): SlotFill[] {
  const list = raw.split(/[|｜]/).map((s) => s.trim()).filter(Boolean)
  return list.map((word, i) => {
    const yes = /[√✓]$/.test(word)
    const no = /[×✗]$/.test(word)
    return { t: word.replace(/[√✓×✗]+$/u, '').trim(), d: delay + i * gap, b: list.length === blanks ? i : 0, v: yes ? 'yes' as const : no ? 'no' as const : 'keep' as const }
  }).filter((f) => f.t)
}
const soloText = (raw: string): string => raw.replace(/\s*[\/／]\s*/g, '\n')
function soloBeats(v: MotionValues): SlotBeat[] {
  const text = soloText(strParam(v, 'sentence', ''))
  if (!text) return []
  const fills = slotAnswers(strParam(v, 'answers', ''), slotTemplate(text).blanks, numParam(v, 'answerDelay', 0.6), numParam(v, 'answerGap', 1))
  const frame: SlotBeat = { t: 0, k: 'frame', text, fills }
  const close = strParam(v, 'framing', 'normal') === 'close' ? { close: true } : {}
  return strParam(v, 'scene', 'host') === 'broll' ? [{ ...frame, ...close }, { t: 0, k: 'broll', ...close }] : [{ ...frame, ...close }]
}
/** 当前这一刻：画面是哪种、屏上是哪句关键句、关键句从什么时候起一直在屏上 */
export function slotState(beats: SlotBeat[], t: number): { beat: SlotBeat; frame: SlotBeat | null; prev: SlotBeat | null; on: boolean; since: number } {
  let beat = beats[0]!
  let frame: SlotBeat | null = null
  let prev: SlotBeat | null = null
  let on = false
  let since = -1e9
  for (const b of beats) {
    if (b.t > t + 1e-6) break
    beat = b
    if (b.k === 'frame') {
      prev = frame
      frame = b
      if (!on) since = b.t
      on = true
    } else if (b.k === 'clear') {
      prev = frame
      frame = null
      if (on) since = b.t
      on = false
    }
  }
  return { beat, frame, prev, on, since }
}

// ── 版面位置 ─────────────────────────────────────────────────────────
export type SlotPlace = { size: number; lineGap: number; align: 'auto' | 'left' | 'center'; dx: number; dy: number; width: number; history: boolean }
/** 横屏放侧栏，竖屏放字幕下面，方形放顶部；subBottom = 字幕带下沿（像素） */
export function slotBox(W: number, H: number, p: SlotPlace, subBottom: number): { box: SlotBox; size: number; floor: number } {
  const aspect = W / H
  const tall = isShortVideoPortrait(aspect)
  const S = Math.min(W, H)
  if (tall) {
    const align = p.align === 'auto' ? 'center' : p.align
    return { box: { x: W * (0.07 + p.dx), y: Math.max(subBottom + H * 0.012, H * 0.7) + H * p.dy, w: Math.min(W * 0.93, W * 0.86 * p.width), anchor: 'top', align }, size: S * 0.098 * p.size, floor: H * 0.866 }
  }
  if (aspect >= 1.2) {
    const align = p.align === 'auto' ? 'left' : p.align
    return { box: { x: W * (0.06 + p.dx), y: H * (0.45 + p.dy), w: W * 0.4 * p.width, anchor: 'middle', align }, size: H * 0.092 * p.size, floor: H * 0.84 }
  }
  const align = p.align === 'auto' ? 'center' : p.align
  return { box: { x: W * (0.07 + p.dx), y: H * (0.06 + p.dy), w: W * 0.86 * p.width, anchor: 'top', align }, size: S * 0.08 * p.size, floor: H * 0.4 }
}
/** 版面放不下（竖屏字幕下面很矮）时整体缩小，保证不出安全区 */
export function fitSlot(measure: Measure, text: string, fills: SlotFill[], W: number, H: number, p: SlotPlace, subBottom: number): SlotLayout {
  const { box, size, floor } = slotBox(W, H, p, subBottom)
  // 竖屏字幕下面矮，行距收一点
  const gap = isShortVideoPortrait(W / H) ? p.lineGap * 0.89 : p.lineGap
  let layout = slotLayout(measure, text, fills, box, size, gap, p.history)
  if (layout.bottom > floor && box.anchor === 'top') {
    const k = Math.max(0.55, (floor - layout.top) / Math.max(1, layout.bottom - layout.top))
    // 按版面实际用的字号缩：原字号可能已经因为太宽缩过一次
    layout = slotLayout(measure, text, fills, box, layout.size * k, gap, p.history)
  }
  return layout
}
/** 关键句一侧压暗一层渐变（不是底板），白字压在亮处也看得清 */
export function paintScrim(c: CanvasRenderingContext2D, W: number, H: number, layout: SlotLayout, strength: number): void {
  if (strength <= 0) return
  c.save()
  const tall = isShortVideoPortrait(W / H)
  const flat = W / H >= 1.2
  let g: CanvasGradient
  if (tall) {
    const y0 = Math.max(0, layout.top - H * 0.13)
    g = c.createLinearGradient(0, y0, 0, H)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(0.32, `rgba(0,0,0,${(strength * 0.72).toFixed(3)})`)
    g.addColorStop(1, `rgba(0,0,0,${strength.toFixed(3)})`)
    c.fillStyle = g
    c.fillRect(0, y0, W, H - y0)
  } else if (flat) {
    const right = (layout.left + layout.right) / 2 > W / 2
    const edge = right ? Math.max(0, layout.left - W * 0.16) : Math.min(W, layout.right + W * 0.16)
    g = c.createLinearGradient(right ? W : 0, 0, edge, 0)
    g.addColorStop(0, `rgba(0,0,0,${strength.toFixed(3)})`)
    g.addColorStop(0.55, `rgba(0,0,0,${(strength * 0.7).toFixed(3)})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
  } else {
    const y1 = Math.min(H, layout.bottom + H * 0.12)
    g = c.createLinearGradient(0, 0, 0, y1)
    g.addColorStop(0, `rgba(0,0,0,${strength.toFixed(3)})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = g
    c.fillRect(0, 0, W, y1)
  }
  c.restore()
}

// ── 参数 ─────────────────────────────────────────────────────────────
const solo = { key: 'planned', not: [true] }
const onShift = [{ key: 'shiftZoom', not: [1] }]
const hidden = (p: MotionParamDef): MotionParamDef => ({ ...p, hidden: true })
const FONTS = effectFontOptions()
/** 关键句自己的外观和动作参数，整片效果和单独的动效共用 */
export const SLOT_LOOK_PARAMS: MotionParamDef[] = [
  C('ink', '文字颜色', '#FFFFFF'),
  C('accent', '印块和空格颜色（朱红）', E19_SLOT_ACCENT),
  C('sealInk', '印块上的字色', '#FFFFFF'),
  Sel('font', '关键句字体', 'look', 'serif', FONTS),
  R('shadow', '文字柔和投影（0 = 不加）', 'look', 0, 1, 0.01, 0.65),
  R('titleSize', '关键句字号（倍数）', 'look', 0.6, 1.5, 0.01, 1),
  R('lineGap', '关键句行距（倍数）', 'look', 1.05, 1.9, 0.01, 1.36),
  Sel('textAlign', '关键句对齐', 'look', 'auto', [['auto', '自动（横屏靠左、竖屏居中）'], ['left', '左对齐'], ['center', '居中']]),
  R('colX', '关键句左右移动（画面比例）', 'transform', -0.3, 0.6, 0.005, 0),
  R('colY', '关键句上下移动（画面比例）', 'transform', -0.3, 0.3, 0.005, 0),
  R('colW', '关键句最大宽度（倍数）', 'transform', 0.6, 1.5, 0.01, 1),
  R('scrim', '关键句一侧压暗（0 = 不压）', 'look', 0, 0.9, 0.01, 0.55),
  sec(R('rollSec', '答案滚入用时', 'anim', 0.05, 0.6, 0.01, 0.22)),
  R('trail', '滚动拖影', 'anim', 0, 1, 0.01, 0.6),
  B('sealPop', '印块落下时弹一下', 'anim', true),
  R('grain', '印泥颗粒', 'look', 0, 1, 0.01, 0.5),
  B('history', '空格下面记下填过的答案', 'look', true),
  T('markText', '空格里没答案时的提示符（可空）', '？'),
  R('lineW', '空格下划线粗细（倍数）', 'look', 0.4, 2.4, 0.01, 1),
  Sel('entry', '换句方式', 'anim', 'roll', [['roll', '滚动换句'], ['cut', '直接换']])
]
const fromRing = (key: string): MotionParamDef => E19_RING_PARAMS.find((p) => p.key === key)!
export const E19_SLOT_PARAMS: MotionParamDef[] = [
  hidden(T('beats', '分段参数（秒和 JSON，以 | 分隔）', '')),
  hidden(fromRing('track')),
  hidden(fromRing('trackBase')),
  hidden(B('planned', '由编排工具生成', 'look', false)),
  hidden(B('hasClose', '编排里有近景', 'look', false)),
  { ...T('sentence', '关键句（【】是空格，/ 换行）', '作品要做给/【】看'), when: [solo] },
  { ...T('answers', '空格答案（| 分隔；末尾 √ 盖印、× 划掉）', '所有人×|某一群人√'), when: [solo] },
  { ...sec(R('answerDelay', '第一个答案几秒滚进来', 'anim', 0, 5, 0.05, 0.6)), when: [solo] },
  { ...sec(R('answerGap', '下一个答案隔多久', 'anim', 0.1, 4, 0.05, 1)), when: [solo] },
  { ...Sel('scene', '单独使用时的画面', 'look', 'host', [['host', '口播'], ['broll', '素材']]), when: [solo] },
  { ...Sel('framing', '主画面景别', 'transform', 'normal', [['normal', '原景别'], ['close', '近景']]), when: [solo] },
  ...SLOT_LOOK_PARAMS,
  Sel('side', '横屏时关键句放哪边', 'look', 'auto', [['auto', '自动（避开人）'], ['left', '左边'], ['right', '右边']]),
  R('shiftZoom', '让位时放大（1 = 不让位）', 'transform', 1, 1.35, 0.01, 1.12),
  { ...R('shiftX', '横屏让位后人物的左右位置（画面比例）', 'transform', 0.5, 0.72, 0.005, 0.6), when: onShift },
  { ...R('chinY', '竖屏让位后下巴的高度（画面比例）', 'transform', 0.48, 0.66, 0.005, 0.585), when: onShift },
  { ...sec(R('shiftSec', '横屏让位用时', 'anim', 0, 1.2, 0.01, 0.45)), when: onShift },
  fromRing('hostZoom'),
  { ...fromRing('closeZoom') },
  fromRing('subs'), fromRing('subSize'), fromRing('subShift'), fromRing('subMaxW'), fromRing('punct'), fromRing('subIn'),
  fromRing('brollFit'), fromRing('brollPush'),
  I('img', 'B-roll 素材 1'), I('img2', 'B-roll 素材 2'), I('img3', 'B-roll 素材 3'), I('img4', 'B-roll 素材 4')
]
export const E19_SLOT_EFFECT: Eb3EffectDef = {
  id: E19_SLOT_ID,
  name: '人物叙事 · 滚轮填空（整片：关键句填空、答案滚入盖印、B-roll 硬切、横屏人物让位）',
  category: 'eb3',
  durationFrames: 600,
  params: E19_SLOT_PARAMS
}

export function slotLookOf(v: MotionValues): SlotLook {
  const def = effectFontDef(strParam(v, 'font', 'serif'))
  return {
    ink: strParam(v, 'ink', '#FFFFFF'),
    accent: strParam(v, 'accent', E19_SLOT_ACCENT),
    sealInk: strParam(v, 'sealInk', '#FFFFFF'),
    family: `"${def.family}", "KB Serif SC", "Noto Serif SC", serif`,
    weight: def.weight,
    shadow: numParam(v, 'shadow', 0.65),
    rollSec: numParam(v, 'rollSec', 0.22),
    trail: numParam(v, 'trail', 0.6),
    sealPop: boolParam(v, 'sealPop', true),
    grain: numParam(v, 'grain', 0.5),
    history: boolParam(v, 'history', true),
    mark: strParam(v, 'markText', '？'),
    lineW: numParam(v, 'lineW', 1),
    entry: strParam(v, 'entry', 'roll') === 'cut' ? 'cut' : 'roll'
  }
}
export const slotPlaceOf = (v: MotionValues): SlotPlace => ({
  size: numParam(v, 'titleSize', 1),
  lineGap: numParam(v, 'lineGap', 1.36),
  align: strParam(v, 'textAlign', 'auto') as SlotPlace['align'],
  dx: numParam(v, 'colX', 0),
  dy: numParam(v, 'colY', 0),
  width: numParam(v, 'colW', 1),
  history: boolParam(v, 'history', true)
})

/** 软件的脸框上沿大约在额头，头发再往上约 0.45 个框高；取景不能裁掉 */
const headTop = (face: RingBox): number => face.y - face.h * 0.45
/** 竖屏让位：人往上挪，下巴落在字幕带上方，下面腾给字幕和关键句（整片一个取法，字幕不跳） */
function liftedCrop(box: RingBox, W: number, H: number, face: RingBox, zoom: number, shiftZoom: number, chinY: number): RingBox {
  const src = contentRect(box, W, H)
  const ar = W / H
  const w = Math.min(src.w, src.h * ar) / (Math.max(1, zoom) * Math.max(1, shiftZoom))
  const h = w / ar
  const chin = face.y + face.h * 1.02
  return { x: clamp(face.x + face.w / 2 - w / 2, src.x, src.x + src.w - w), y: clamp(Math.min(chin - chinY * h, headTop(face) - h * 0.025), src.y, src.y + src.h - h), w, h }
}

/** 横屏关键句放哪一边：side 没指定时，人在画面偏左就放右边 */
export function slotOnRight(side: string, box: RingBox, W: number, H: number, face: RingBox, zoom: number): boolean {
  if (W / H < 1.2) return false
  if (side === 'left' || side === 'right') return side === 'right'
  const at = ringMapFace(face, ringCrop(box, W, H, face, zoom), W, H)
  return (at.x + at.w / 2) / W < 0.47
}
/** 右侧栏相对左侧栏要挪多远（画面宽度比例） */
const rightShift = (width: number): number => 1 - 0.06 * 2 - 0.4 * width

/** 横屏让位：人往远离关键句的一侧挪（已经够远就原地不动）；放大倍数不够挪到位时按位置补足 */
function shiftedCrop(box: RingBox, W: number, H: number, face: RingBox, zoom: number, shiftZoom: number, shiftX: number, textRight: boolean): RingBox {
  const src = contentRect(box, W, H)
  const ar = W / H
  const at = c01((face.x + face.w / 2 - src.x) / Math.max(1, src.w))
  const to = textRight ? Math.min(1 - shiftX, at) : Math.max(shiftX, at)
  const need = to >= at ? to / Math.max(0.05, at) : (1 - to) / Math.max(0.05, 1 - at)
  const w = Math.min(src.w, src.h * ar) / (Math.max(1, zoom) * Math.min(1.6, Math.max(1, shiftZoom, need)))
  const h = w / ar
  return { x: clamp(face.x + face.w / 2 - to * w, src.x, src.x + src.w - w), y: clamp(Math.min(face.y + face.h / 2 - h * 0.43, headTop(face) - h * 0.025), src.y, src.y + src.h - h), w, h }
}

const paint: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 6)
  const planned = parseSlotBeats(strParam(v, 'beats', ''))
  const beats = planned.length ? planned : soloBeats(v)
  const state = beats.length ? slotState(beats, t) : null
  const look = slotLookOf(v)
  const wide = W / H >= 1.2

  const snap = tools.snapshot('e19slot', work)
  const samples = parseRingTrack(strParam(v, 'track', ''))
  const base = numParam(v, 'trackBase', 0)
  const still = faceRect(item, box, snap)
  const onCanvas = (f: RingBox): RingBox => ({ x: box.x + f.x * box.w, y: box.y + f.y * box.h, w: f.w * box.w, h: f.h * box.h })
  const pick = (f: RingBox | null): RingBox => (f ? onCanvas(f) : still)
  const baseZoom = numParam(v, 'hostZoom', 1)
  const closeZoom = numParam(v, 'closeZoom', 1.14)
  const zoom = baseZoom * (state?.beat.close ? closeZoom : 1)
  // 字幕按整条片子的脸框定位，全程不跳
  const whole = pick(ringMedianFace(samples, base, base + dur))
  const shiftZoom = numParam(v, 'shiftZoom', 1.12)
  const tall = isShortVideoPortrait(W / H)
  const lift = tall && shiftZoom > 1.001
  // 竖屏按常规景别定字幕：按近景定会把字幕和关键句一起压低，关键句就得缩小
  const tightest = baseZoom * (!lift && beats.some((b) => b.close) ? closeZoom : 1)
  const chinY = numParam(v, 'chinY', 0.585)
  const anchor = ringMapFace(whole, lift ? liftedCrop(box, W, H, whole, tightest, shiftZoom, chinY) : ringCrop(box, W, H, whole, tightest), W, H)

  const subFont = ringFont('', 'sub')
  const sub: RingSubLook = {
    ink: look.ink, accent: look.ink, shadow: look.shadow, family: subFont.family, weight: subFont.weight, keyWeight: subFont.weight,
    size: numParam(v, 'subSize', 1), shift: numParam(v, 'subShift', 0), maxW: numParam(v, 'subMaxW', 0.86), keyScale: 1,
    punct: strParam(v, 'punct', 'trim') as RingSubLook['punct'], enter: strParam(v, 'subIn', 'cut') as RingSubLook['enter']
  }
  const subBox = ringSubtitleBox(W, H, 2, ringSubSize(W, H, sub.size), 1, sub.shift, anchor)
  const place = slotPlaceOf(v)
  // 按整条片子的脸框定哪一边，全程不换边
  if (slotOnRight(strParam(v, 'side', 'auto'), box, W, H, whole, baseZoom)) place.dx += rightShift(place.width)

  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  const beat = state?.beat
  const pic = beat?.k === 'broll' ? ringMaterial(v, tools, { t: beat.t, k: 'broll', ...(beat.ids ? { ids: beat.ids } : {}) }) : null
  if (pic && beat) {
    const next = beats.find((b) => b.t > beat.t + 1e-6 && b.k !== 'frame' && b.k !== 'clear')
    drawMaterial(c, W, H, pic, strParam(v, 'brollFit', 'auto'), numParam(v, 'brollPush', 0.04) * c01((t - beat.t) / Math.max(1, (next?.t ?? dur) - beat.t)))
  } else if (snap) {
    const face = pick(ringSmoothFace(samples, base + t, 2.2))
    let crop = (lift ? liftedCrop(box, W, H, face, zoom, shiftZoom, chinY) : ringCrop(box, W, H, face, zoom)) ?? { x: 0, y: 0, w: W, h: H }
    if (wide && shiftZoom > 1.001 && state) {
      const sec = numParam(v, 'shiftSec', 0.45)
      const p = sec <= 0 ? 1 : E.inOut(c01((t - state.since) / sec))
      const k = state.on ? p : state.since > -1e8 ? 1 - p : 0
      if (k > 0) {
        const right = 0.06 + place.dx + 0.2 * place.width > 0.5
        const to = shiftedCrop(box, W, H, face, zoom, shiftZoom, numParam(v, 'shiftX', 0.6), right)
        crop = { x: crop.x + (to.x - crop.x) * k, y: crop.y + (to.y - crop.y) * k, w: crop.w + (to.w - crop.w) * k, h: crop.h + (to.h - crop.h) * k }
      }
    }
    c.clearRect(0, 0, W, H)
    c.drawImage(snap, crop.x, crop.y, crop.w, crop.h, 0, 0, W, H)
  }

  const measure: Measure = (text, size) => {
    c.font = `${look.weight} ${size}px ${look.family}`
    return c.measureText(text).width
  }
  if (state) {
    const scrim = numParam(v, 'scrim', 0.55)
    const frame = state.frame
    const lt = frame ? t - frame.t : 0
    const layoutOf = (f: SlotBeat): SlotLayout => fitSlot(measure, f.text ?? '', f.fills ?? [], W, H, place, subBox.bottom)
    const layout = frame ? layoutOf(frame) : null
    const changedAt = frame ? frame.t : state.since
    const exit = look.entry === 'cut' ? 1 : c01((t - changedAt) / 0.12)
    const old = exit < 1 && state.prev && state.prev !== frame ? layoutOf(state.prev) : null
    // 片头第一句直接在位：第一帧常被拿去当封面
    const opening = planned.length > 0 && !state.prev && frame !== null && frame.t < 0.1
    // 压暗层跟着关键句淡入淡出
    const fade = opening ? 1 : state.on ? c01((t - state.since) / 0.25) : 1 - c01((t - state.since) / 0.25)
    const shade = layout ?? old
    if (shade && fade > 0) paintScrim(c, W, H, shade, scrim * fade)
    if (old && state.prev) paintSlotSentence(c, old, state.prev.fills ?? [], Infinity, t, look, measure, exit)
    if (layout && frame) paintSlotSentence(c, layout, frame.fills ?? [], lt, t, opening ? { ...look, entry: 'cut' } : look, measure, 0, state.prev ? 0.1 : 0)
  }
  if (boolParam(v, 'subs', true)) paintRingSubtitle(c, W, H, strParam(v, '__sub', ''), [], numParam(v, '__subT', 1), sub, anchor)
  c.restore()
}
export const E19_SLOT_PAINTER: Eb3Painter = paint

/** 效果窗口缩略图：示意主画面 + 一句带印块的填空 */
export function paintSlotThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  if (id !== E19_SLOT_ID) return false
  const S = Math.min(w, h)
  c.save()
  const bg = c.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#9a8f82')
  bg.addColorStop(1, '#56504a')
  c.fillStyle = bg
  c.fillRect(0, 0, w, h)
  const hx = w * 0.72
  c.fillStyle = '#2f3540'
  c.beginPath()
  c.ellipse(hx, h * 1.02, S * 0.4, S * 0.4, 0, Math.PI, 0)
  c.fill()
  c.fillStyle = '#c9a78e'
  c.beginPath()
  c.ellipse(hx, h * 0.45, S * 0.12, S * 0.155, 0, 0, Math.PI * 2)
  c.fill()
  const look = slotLookOf({ titleSize: 1 } as unknown as MotionValues)
  const measure: Measure = (text, size) => {
    c.font = `${look.weight} ${size}px ${look.family}`
    return c.measureText(text).width
  }
  const fills: SlotFill[] = [{ t: '运动服', d: 0, b: 0, v: 'keep' }, { t: '那个人', d: 0.3, b: 0, v: 'yes' }]
  const layout = slotLayout(measure, '卖给\n【】', fills, { x: w * 0.07, y: h * 0.46, w: w * 0.5, anchor: 'middle', align: 'left' }, h * 0.17, 1.4, true)
  paintScrim(c, w, h, layout, 0.45)
  paintSlotSentence(c, layout, fills, 10, 1, { ...look, sealPop: false }, measure)
  c.restore()
  return true
}
