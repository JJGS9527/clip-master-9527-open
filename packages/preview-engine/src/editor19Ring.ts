/**
 * 人物叙事 风格10「重点环绕」（fx-e19-s10）：口播主画面，简洁字幕（纯色字 + 柔和投影，不描边，重点词低饱和黄），
 * 并列重点词按说到的时间逐个摆在头顶或头两侧；B-roll 与全屏 MG 演示只做硬切。
 * 9:16 的字幕在下三分之一（subtitleLayout 的竖屏字幕带），其他画幅在底部。
 * 重点词排版（ringPlan / paintRingWords）和动效「并列重点词」(e19-ring-words) 共用。
 */
import { effectFontDef, effectFontOptions } from './effectFonts'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, faceRect, frameOf, pictOf, sec, timeOf } from './fxWgKit'
import { contentRect } from './hostFraming'
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'
import { E, c01, drawDemo, geoOf, type DemoData, type DemoKind, type Pict } from './pushKit'
import { TRACK_STYLES, style as trackStyle, type TrackStyle } from './trackStyles'
import { dropTrackOutliers } from './trackKit'

export const E19_RING_ID = 'fx-e19-s10'
/** 低饱和黄：看得出是黄色，但不刺眼 */
export const E19_RING_ACCENT = '#E8CC6F'

export type RingLayout = 'auto' | 'arc' | 'top' | 'sides' | 'left' | 'right' | 'vertical'
export type RingBox = { x: number; y: number; w: number; h: number }
export type RingCircle = { cx: number; cy: number; r: number }
export type RingWord = { text: string; at: number }
export type RingSlot = { i: number; x: number; y: number; size: number; align: CanvasTextAlign; vertical?: 'stack' | 'turn'; len?: number }
export type RingPlan = { layout: Exclude<RingLayout, 'auto'>; slots: RingSlot[]; title?: { x: number; y: number; size: number; align: CanvasTextAlign } }
/**
 * face = 画面上的脸框（像素）；floor = 字幕上沿，重点词不越过它。
 * circle = 重点词要沿着排的圆（风格11 的圆形遮罩），给了它 auto 优先走圆弧；keep = 头顶一排放不下时最多让到哪。
 */
export type RingPlace = { W: number; H: number; face: RingBox; size: number; gap: number; headGap: number; dx: number; dy: number; floor: number; circle?: RingCircle; keep?: number }
export type RingWordLook = {
  ink: string; accent: string; family: string; weight: number; shadow: number
  color: 'accent' | 'latest' | 'white'
  enter: 'rise' | 'fade' | 'pop' | 'cut'; enterSec: number
  leave: 'cut' | 'fade'; leaveSec: number
}
export type RingSubLook = {
  ink: string; accent: string; family: string; weight: number; keyWeight: number; shadow: number
  size: number; shift: number; maxW: number; keyScale: number
  punct: 'trim' | 'space' | 'keep'; enter: 'cut' | 'fade' | 'rise'
}

const clamp = (v: number, a: number, b: number): number => Math.min(Math.max(a, b), Math.max(a, v))
const isLatin = (s: string): boolean => /^[\x20-\x7e’‘“”]+$/u.test(s)

const WORD_FAMILY = '"KB Heavy SC", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif'
const SUB_FAMILY = '"Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif'
/** 面板选了字体就整套用它；不选时重点词用随包粗黑，字幕用系统黑体加粗 */
export function ringFont(key: string, role: 'word' | 'sub'): { family: string; weight: number } {
  if (key) {
    const def = effectFontDef(key)
    return { family: `"${def.family}", ${WORD_FAMILY}`, weight: def.weight }
  }
  return role === 'word' ? { family: WORD_FAMILY, weight: 900 } : { family: SUB_FAMILY, weight: 700 }
}

/** 只用柔和投影把字和画面分开，不描边 */
function paintSoftText(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, strength: number): void {
  const k = c01(strength)
  c.save()
  if (k > 0) {
    c.shadowColor = `rgba(0,0,0,${(0.3 + 0.45 * k).toFixed(3)})`
    c.shadowBlur = size * (0.16 + 0.26 * k)
    c.shadowOffsetY = size * 0.05
    c.fillText(text, x, y)
    c.shadowBlur = size * 0.09
    c.shadowOffsetY = size * 0.04
    c.shadowColor = `rgba(0,0,0,${(0.2 + 0.4 * k).toFixed(3)})`
  }
  c.fillText(text, x, y)
  c.restore()
}

// ── 重点词排版 ───────────────────────────────────────────────────────
type Measure = (text: string, size: number) => number
/** 头顶一排 / 头两侧交错 / 单侧一列 / 头两侧竖写；auto 按头顶和两侧的空地挑 */
export function ringPlan(measure: Measure, words: string[], title: string, layout: RingLayout, p: RingPlace): RingPlan {
  const { W, H, face } = p
  const S = Math.min(W, H)
  const tall = isShortVideoPortrait(W / H)
  const base = S * (tall ? 0.078 : 0.066) * p.size
  const m = S * 0.045
  const topSafe = H * (tall ? 0.085 : 0.045)
  const floor = Math.max(topSafe + base * 2, p.floor - S * 0.015)
  // 软件的人脸框已经带到额头；蓬发、卷发再往上约 0.4 个框高
  const hairTop = face.y - face.h * 0.42
  const hx0 = face.x - face.w * 0.2
  const hx1 = face.x + face.w * 1.2
  const cx = face.x + face.w / 2
  const eye = face.y + face.h * 0.4
  const gapY = H * p.headGap
  const gapX = S * 0.012 + W * p.headGap
  const roomL = hx0 - gapX - m
  const roomR = W - m - hx1 - gapX
  const n = words.length
  const widths = words.map((w) => measure(w, base))
  const widest = Math.max(1, ...widths)
  const sep = base * 0.8 * p.gap
  const total = widths.reduce((a, b) => a + b, 0) + sep * Math.max(0, n - 1)
  const avail = W - 2 * m
  const titleH = title ? base * 0.8 : 0
  const topRoom = hairTop - gapY - topSafe
  const topFits = (rows: number): boolean => topRoom >= rows * base * 1.34 * 0.86 + titleH
  const oneRow = total <= avail / 0.78

  const vertical = (only?: 'left' | 'right'): RingPlan => {
    const sides: Array<'left' | 'right'> = words.map((_, i) => only ?? (i % 2 === 0 ? 'left' : 'right'))
    const need = base * 1.05
    if (!only) {
      if (roomL < need && roomR >= need) sides.fill('right')
      else if (roomR < need && roomL >= need) sides.fill('left')
    }
    const step = base * 1.4 * p.gap
    const span = Math.max(1, floor - topSafe - titleH)
    const slots: RingSlot[] = []
    for (const side of ['left', 'right'] as const) {
      const mine = words.map((_, i) => i).filter((i) => sides[i] === side)
      if (!mine.length) continue
      // 这一侧够宽就并排成几列，窄了就在同一列里上下叠
      const room = side === 'left' ? roomL : roomR
      const cols = Math.min(mine.length, Math.max(1, Math.floor((room - base * 1.1) / step) + 1))
      for (let col = 0; col < cols; col++) {
        const stack = mine.filter((_, j) => j % cols === col)
        const raw = stack.map((i) => (isLatin(words[i]!) ? widths[i]! : Array.from(words[i]!).length * base * 1.08))
        const between = base * 0.55 * p.gap
        const total = raw.reduce((a, b) => a + b, 0) + between * (stack.length - 1)
        const k = Math.min(1, Math.max(0.5, span / Math.max(1, total)))
        const size = base * k
        const x0 = side === 'left' ? hx0 - gapX - size * 0.55 - col * step : hx1 + gapX + size * 0.55 + col * step
        const x = clamp(x0, m * 0.5 + size * 0.55, W - m * 0.5 - size * 0.55)
        let y = clamp(eye - (total * k) / 2 + (side === 'right' ? size * 0.45 : 0), topSafe + titleH, floor - total * k)
        stack.forEach((i, j) => {
          const len = raw[j]! * k
          slots.push({ i, x, y, size, align: 'center', vertical: isLatin(words[i]!) ? 'turn' : 'stack', len })
          y += len + between * k
        })
      }
    }
    slots.sort((a, b) => a.i - b.i)
    const head = slots[0]!
    return { layout: 'vertical', slots, ...(title ? { title: { x: head.x, y: head.y - head.size * 0.7, size: head.size * 0.6, align: 'center' } } : {}) }
  }

  const beside = (kind: 'sides' | 'left' | 'right'): RingPlan => {
    const list: Array<{ side: 'left' | 'right'; i: number }> = words.map((_, i) => ({ side: kind === 'sides' ? (i % 2 === 0 ? 'left' : 'right') : kind, i }))
    if (kind === 'sides') {
      if (roomL < base * 1.2) for (const x of list) x.side = 'right'
      else if (roomR < base * 1.2) for (const x of list) x.side = 'left'
    }
    let k = 1
    for (const x of list) k = Math.min(k, (x.side === 'left' ? roomL : roomR) / Math.max(1, widths[x.i]!))
    if (k < 0.62) return vertical(kind === 'sides' ? undefined : kind)
    const size = base * k
    const lineH = size * 1.5 * p.gap
    const slots: RingSlot[] = []
    let head: RingSlot | undefined
    const hasLeft = list.some((x) => x.side === 'left')
    for (const side of ['left', 'right'] as const) {
      const group = list.filter((x) => x.side === side)
      if (!group.length) continue
      const mid = eye + (side === 'right' && hasLeft ? size * 0.6 : 0)
      const y0 = clamp(mid - (lineH * (group.length - 1)) / 2, topSafe + titleH + size * 0.5, floor - size * 0.5 - lineH * (group.length - 1))
      group.forEach((x, j) => {
        const slot: RingSlot = { i: x.i, x: side === 'left' ? hx0 - gapX : hx1 + gapX, y: y0 + lineH * j, size, align: side === 'left' ? 'right' : 'left' }
        slots.push(slot)
        head ??= slot
      })
    }
    return { layout: kind, slots, ...(title && head ? { title: { x: head.x, y: head.y - size * 1.05, size: size * 0.6, align: head.align } } : {}) }
  }

  const top = (): RingPlan => {
    let rows: number[][] = [words.map((_, i) => i)]
    let k = Math.min(1, avail / Math.max(1, total))
    if (k < 0.78 && n > 1) {
      const half = Math.ceil(n / 2)
      rows = [rows[0]!.slice(0, half), rows[0]!.slice(half)]
      k = Math.min(1, avail / Math.max(1, ...rows.map((row) => row.reduce((a, i) => a + widths[i]!, 0) + sep * (row.length - 1))))
    }
    let size = base * k
    const blockH = (): number => rows.length * size * 1.34 + (title ? size * 0.8 : 0)
    let y0 = hairTop - gapY - blockH()
    // 头顶放不下：先往下让到安全区，仍放不下再缩小，不盖住脸
    if (y0 < topSafe) {
      const room = (p.keep ?? face.y) - topSafe
      if (blockH() > room) size *= Math.max(0.55, room / blockH())
      y0 = topSafe
    }
    const titleHeight = title ? size * 0.8 : 0
    const scale = size / base
    const slots: RingSlot[] = []
    let first = cx
    rows.forEach((row, r) => {
      const rowW = row.reduce((a, i) => a + widths[i]! * scale, 0) + sep * scale * (row.length - 1)
      const center = rowW >= avail ? W / 2 : clamp(cx, m + rowW / 2, W - m - rowW / 2)
      if (!r) first = center
      let x = center - rowW / 2
      const y = y0 + titleHeight + size * 1.34 * (r + 0.5)
      for (const i of row) {
        const w = widths[i]! * scale
        slots.push({ i, x: x + w / 2, y, size, align: 'center' })
        x += w + sep * scale
      }
    })
    return { layout: 'top', slots, ...(title ? { title: { x: first, y: y0 + titleHeight * 0.45, size: size * 0.6, align: 'center' } } : {}) }
  }

  // 圆弧：圆两侧够宽时顺着弧线排成一列，竖屏这类两侧窄的画幅沿上半弧排开；排不下返回 null 走别的排法
  const ring = p.circle ?? { cx, cy: face.y + face.h * 0.3, r: face.h * 0.95 }
  const arc = (): RingPlan | null => {
    if (!n || n > 4) return null
    const columns = Math.min(ring.cx - ring.r, W - ring.cx - ring.r) >= S * 0.22
    const gapPx = S * (0.012 + p.headGap)
    const size0 = S * (tall ? 0.072 : 0.064) * p.size
    for (let step = 0; step <= 7; step++) {
      const size = size0 * (1 - step * 0.05)
      const h = size * 1.22
      const titleRoom = title ? size * 0.85 : 0
      const widths = words.map((w) => measure(w, size))
      let boxes: Array<{ x0: number; y0: number; w: number; align: CanvasTextAlign }>
      if (columns) {
        const angles = [[-24], [-156, -24], [-36, 0, 36], [-156, -24, 156, 24]][n - 1]!
        boxes = widths.map((tw, i) => {
          // 间距倍数调的是词和词之间张开的角度
          const mid = Math.abs(angles[i]!) > 90 ? Math.sign(angles[i]!) * 180 : 0
          const a = ((mid + (angles[i]! - mid) * p.gap) * Math.PI) / 180
          const px = ring.cx + (ring.r + gapPx) * Math.cos(a)
          const py = ring.cy + (ring.r + gapPx) * Math.sin(a)
          const align: CanvasTextAlign = Math.cos(a) > 0 ? 'left' : 'right'
          const y0 = Math.sin(a) < -0.5 ? py - h : Math.sin(a) > 0.5 ? py : py - h / 2
          return { x0: align === 'left' ? px : px - tw, y0, w: tw, align }
        })
      } else {
        // 两侧窄：从左到右铺在圆上方，每个词贴着自己下面那段圆弧，中间高、两边低
        const total = widths.reduce((a, b) => a + b, 0)
        const room = W - 2 * m
        if (total + size * 0.4 * (n - 1) > room) continue
        const span = Math.min(room, Math.max(total + size * 0.6 * p.gap * (n - 1), ring.r * 2.3 * Math.min(1.2, p.gap)))
        const between = n > 1 ? (span - total) / (n - 1) : 0
        let x = n > 1 ? clamp(ring.cx - span / 2, m, W - m - span) : ring.cx - widths[0]! / 2
        boxes = widths.map((tw) => {
          const dx = Math.max(0, Math.abs(x + tw / 2 - ring.cx) - tw / 2)
          const edge = dx < ring.r ? ring.cy - Math.sqrt(ring.r * ring.r - dx * dx) : ring.cy
          const box = { x0: x, y0: edge - gapPx - h, w: tw, align: 'center' as CanvasTextAlign }
          x += tw + between
          return box
        })
      }
      const fits = boxes.every((b) =>
        b.x0 >= m - 0.5 && b.x0 + b.w <= W - m + 0.5 && b.y0 >= topSafe + titleRoom && b.y0 + h <= floor &&
        Math.hypot(clamp(ring.cx, b.x0, b.x0 + b.w) - ring.cx, clamp(ring.cy, b.y0, b.y0 + h) - ring.cy) >= ring.r + gapPx * 0.4) &&
        boxes.every((a, i) => boxes.slice(i + 1).every((b) => a.x0 + a.w + size * 0.3 <= b.x0 || b.x0 + b.w + size * 0.3 <= a.x0 || a.y0 + h <= b.y0 || b.y0 + h <= a.y0))
      if (!fits) continue
      const slots: RingSlot[] = boxes.map((b, i) => ({ i, x: b.align === 'left' ? b.x0 : b.align === 'right' ? b.x0 + b.w : b.x0 + b.w / 2, y: b.y0 + h / 2, size, align: b.align }))
      if (!title) return { layout: 'arc', slots }
      const first = slots[0]!
      return {
        layout: 'arc', slots,
        title: columns
          ? { x: first.x, y: first.y - size * 1.0, size: size * 0.6, align: first.align }
          : { x: ring.cx, y: Math.min(...boxes.map((b) => b.y0)) - size * 0.4, size: size * 0.6, align: 'center' }
      }
    }
    return null
  }

  const shifted = (plan: RingPlan): RingPlan => {
    const dx = W * p.dx
    const dy = H * p.dy
    return {
      layout: plan.layout,
      slots: plan.slots.map((s) => ({ ...s, x: s.x + dx, y: s.y + dy })),
      ...(plan.title ? { title: { ...plan.title, x: plan.title.x + dx, y: plan.title.y + dy } } : {})
    }
  }
  let pick: RingLayout = layout
  if (pick === 'arc' || (pick === 'auto' && p.circle)) {
    const hit = arc()
    if (hit) return shifted(hit)
    // 弧上排不下：有圆时竖屏退到圆上方一排（会自动缩小换行），别的画幅退到圆的一侧
    pick = p.circle ? (tall ? 'top' : roomR >= roomL ? 'right' : 'left') : 'auto'
  }
  if (pick === 'auto') {
    const both = Math.min(roomL, roomR)
    const one = Math.max(roomL, roomR)
    const wider: 'left' | 'right' = roomR >= roomL ? 'right' : 'left'
    if (tall) pick = oneRow && topFits(1) ? 'top' : both >= widest * 0.7 ? 'sides' : topFits(2) ? 'top' : 'vertical'
    else pick = n >= 3 && one >= widest * 0.8 ? wider : oneRow && topFits(1) ? 'top' : n === 2 && both >= widest * 0.7 ? 'sides' : one >= widest * 0.62 ? wider : 'vertical'
  }
  const plan: RingPlan = !n ? { layout: 'top', slots: [] } : pick === 'top' ? top() : pick === 'vertical' ? vertical() : beside(pick as 'sides' | 'left' | 'right')
  return shifted(plan)
}

/** t = 这一组开始后的秒数，dur = 这一组的长度（退场淡出按它算） */
export function paintRingWords(c: CanvasRenderingContext2D, plan: RingPlan, words: RingWord[], title: string, t: number, dur: number, look: RingWordLook): void {
  const shown = words.map((w, i) => ({ i, at: w.at })).filter((w) => t >= w.at - 1e-6)
  if (!shown.length) return
  const latest = shown.reduce((a, b) => (b.at >= a.at ? b : a)).i
  const leave = look.leave === 'fade' ? c01((dur - t) / Math.max(0.01, look.leaveSec)) : 1
  c.save()
  c.textBaseline = 'middle'
  if (title && plan.title) {
    const { x, y, size, align } = plan.title
    c.font = `700 ${size}px ${look.family}`
    c.textAlign = align
    c.fillStyle = look.ink
    c.globalAlpha = leave * (look.enter === 'cut' ? 1 : c01((t - shown[0]!.at) / Math.max(0.01, look.enterSec)))
    // 标题贴边时往里收
    const half = c.measureText(title).width / 2
    const edge = size * 0.6
    const tx = align === 'center' ? clamp(x, edge + half, c.canvas.width - edge - half) : x
    paintSoftText(c, title, tx, y, size, look.shadow)
  }
  for (const slot of plan.slots) {
    const word = words[slot.i]
    if (!word) continue
    const age = t - word.at
    if (age < -1e-6) continue
    const p = look.enter === 'cut' ? 1 : c01(age / Math.max(0.01, look.enterSec))
    c.save()
    c.globalAlpha = leave * (look.enter === 'rise' ? E.out(p) : look.enter === 'pop' ? c01(p * 2) : p)
    c.fillStyle = look.color === 'accent' || (look.color === 'latest' && slot.i === latest) ? look.accent : look.ink
    c.font = `${look.weight} ${slot.size}px ${look.family}`
    const midY = slot.vertical ? slot.y + (slot.len ?? 0) / 2 : slot.y
    if (look.enter === 'rise') c.translate(0, (1 - E.out(p)) * slot.size * 0.35)
    if (look.enter === 'pop') {
      const k = 0.6 + 0.4 * E.back(p)
      c.translate(slot.x, midY)
      c.scale(k, k)
      c.translate(-slot.x, -midY)
    }
    if (slot.vertical === 'stack') {
      const chars = Array.from(word.text)
      const adv = (slot.len ?? chars.length * slot.size) / chars.length
      c.textAlign = 'center'
      chars.forEach((ch, j) => paintSoftText(c, ch, slot.x, slot.y + adv * (j + 0.5), slot.size, look.shadow))
    } else if (slot.vertical === 'turn') {
      c.translate(slot.x, midY)
      c.rotate(Math.PI / 2)
      c.textAlign = 'center'
      paintSoftText(c, word.text, 0, 0, slot.size, look.shadow)
    } else {
      c.textAlign = slot.align
      paintSoftText(c, word.text, slot.x, slot.y, slot.size, look.shadow)
    }
    c.restore()
  }
  c.restore()
}

// ── 字幕 ─────────────────────────────────────────────────────────────
export function cleanRingSubtitle(raw: string, punct: RingSubLook['punct']): string {
  let s = raw.replace(/\*\*/g, '').trim()
  if (punct === 'keep') return s
  if (punct === 'space') s = s.replace(/[，、,；;：:]\s*/gu, ' ')
  return s.replace(/[。，、,.；;：:\s]+$/u, '').trim()
}
export type RingToken = { t: string; key: boolean }
/** 重点词整块不拆行；英文按单词匹配，避免把 art 标进 start */
export function ringTokens(text: string, keys: string[]): RingToken[] {
  const sorted = [...new Set(keys.map((k) => k.trim()).filter(Boolean))].sort((a, b) => b.length - a.length)
  const lower = text.toLowerCase()
  const word = /[A-Za-z0-9]/
  const out: RingToken[] = []
  let i = 0
  while (i < text.length) {
    const hit = sorted.find((k) => lower.startsWith(k.toLowerCase(), i) &&
      !(word.test(k[0]!) && word.test(text[i - 1] ?? '')) && !(word.test(k[k.length - 1]!) && word.test(text[i + k.length] ?? '')))
    if (hit) {
      out.push({ t: text.slice(i, i + hit.length), key: true })
      i += hit.length
      continue
    }
    const piece = /^(?:[A-Za-z0-9$]+(?:[.,'’-][A-Za-z0-9]+)*%?|\s+|[\s\S])/u.exec(text.slice(i))![0]
    out.push({ t: piece, key: false })
    i += piece.length
  }
  return out
}
const NO_START = /^[，。、！？,.!?；;：:）)】」』”’%]/u
const NO_END = /[（(【「『“‘]$/u
/** 最多两行：两行尽量一样长，优先在标点和空格处断 */
export function ringWrap(tokens: RingToken[], widths: number[], maxW: number): number[][] {
  const trim = (ids: number[]): number[] => {
    let a = 0
    let b = ids.length
    while (a < b && !tokens[ids[a]!]!.t.trim()) a++
    while (b > a && !tokens[ids[b - 1]!]!.t.trim()) b--
    return ids.slice(a, b)
  }
  const all = tokens.map((_, i) => i)
  const sum = (ids: number[]): number => ids.reduce((v, i) => v + widths[i]!, 0)
  if (sum(all) <= maxW || all.length < 2) return [trim(all)]
  let best: number[][] = [all]
  let cost = Infinity
  for (let cut = 1; cut < all.length; cut++) {
    if (NO_START.test(tokens[cut]!.t) || NO_END.test(tokens[cut - 1]!.t)) continue
    const rows = [trim(all.slice(0, cut)), trim(all.slice(cut))]
    const soft = !tokens[cut - 1]!.t.trim() || !tokens[cut]!.t.trim() || /[，。、！？,.!?；;]$/u.test(tokens[cut - 1]!.t)
    const value = Math.max(sum(rows[0]!), sum(rows[1]!)) - (soft ? maxW * 0.16 : 0)
    if (value < cost) {
      cost = value
      best = rows
    }
  }
  return best.filter((r) => r.length)
}
export const ringSubSize = (W: number, H: number, size: number): number => Math.min(W, H) * (isShortVideoPortrait(W / H) ? 0.056 : 0.05) * size
/**
 * 字幕带位置：9:16 用项目的竖屏字幕带（离底部约三分之一），下巴压进来时往下让；
 * 其他画幅在底部。face 用整条片子的同一个框，字幕不会跟着人上下跳。
 */
export function ringSubtitleBox(W: number, H: number, lines: number, size: number, keyScale: number, shift: number, face?: RingBox): { mid: number; top: number; bottom: number; lh: number } {
  const S = Math.min(W, H)
  const tall = isShortVideoPortrait(W / H)
  const [a, b] = editorCaptionRange(W / H)
  const lh = size * 1.36 * Math.max(1, keyScale * 0.94)
  const h = lh * lines
  let mid = ((a + b) / 2) * H
  if (tall && face) {
    const lowest = face.y + face.h * 1.05 + S * 0.02 + h / 2
    if (mid < lowest) mid = Math.min(H * 0.69, lowest)
  }
  mid = Math.min(mid + H * shift, H - h / 2 - S * 0.02)
  return { mid, top: mid - h / 2, bottom: mid + h / 2, lh }
}
export function paintRingSubtitle(c: CanvasRenderingContext2D, W: number, H: number, raw: string, keys: string[], age: number, look: RingSubLook, face?: RingBox): void {
  const marked = [...raw.matchAll(/\*\*(.+?)\*\*/g)].map((x) => x[1]!)
  const text = cleanRingSubtitle(raw, look.punct)
  if (!text) return
  const maxW = W * look.maxW
  let size = ringSubSize(W, H, look.size)
  const tokens = ringTokens(text, [...keys, ...marked])
  const fontOf = (tk: RingToken, sz: number): string => `${tk.key ? look.keyWeight : look.weight} ${tk.key ? sz * look.keyScale : sz}px ${look.family}`
  c.save()
  const measure = (sz: number): number[] => tokens.map((tk) => {
    c.font = fontOf(tk, sz)
    return c.measureText(tk.t).width
  })
  let widths = measure(size)
  const lines = ringWrap(tokens, widths, maxW)
  const longest = Math.max(1, ...lines.map((row) => row.reduce((v, i) => v + widths[i]!, 0)))
  if (longest > maxW) {
    size *= maxW / longest
    widths = measure(size)
  }
  const box = ringSubtitleBox(W, H, lines.length, size, look.keyScale, look.shift, face)
  const p = look.enter === 'cut' ? 1 : c01(age / 0.22)
  c.globalAlpha = look.enter === 'cut' ? 1 : E.out(p)
  const dy = look.enter === 'rise' ? (1 - E.out(p)) * size * 0.4 : 0
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  lines.forEach((row, r) => {
    let x = W / 2 - row.reduce((v, i) => v + widths[i]!, 0) / 2
    const y = box.top + box.lh * (r + 0.5) + size * 0.36 + dy
    for (const i of row) {
      const tk = tokens[i]!
      c.font = fontOf(tk, size)
      c.fillStyle = tk.key ? look.accent : look.ink
      paintSoftText(c, tk.t, x, y, tk.key ? size * look.keyScale : size, look.shadow)
      x += widths[i]!
    }
  })
  c.restore()
}

// ── 主画面取景与人脸 ─────────────────────────────────────────────────
/** 按画布比例从有画的那一块里取景并对准脸；已经铺满且不放大时返回 null（保留原画质） */
export function ringCrop(box: RingBox, W: number, H: number, face: RingBox, zoom: number): RingBox | null {
  const src = contentRect(box, W, H)
  const ar = W / H
  const z = Math.max(1, zoom)
  let w = Math.min(src.w, src.h * ar)
  let h = w / ar
  if (z <= 1.001 && w >= W - 0.5 && h >= H - 0.5) return null
  w /= z
  h /= z
  return { x: clamp(face.x + face.w / 2 - w / 2, src.x, src.x + src.w - w), y: clamp(face.y + face.h / 2 - h * 0.4, src.y, src.y + src.h - h), w, h }
}
export const ringMapFace = (f: RingBox, crop: RingBox | null, W: number, H: number): RingBox =>
  crop ? { x: ((f.x - crop.x) * W) / crop.w, y: ((f.y - crop.y) * H) / crop.h, w: (f.w * W) / crop.w, h: (f.h * H) / crop.h } : f

export type RingSample = RingBox & { t: number }
const trackCache = new Map<string, RingSample[]>()
/** 编排工具写的「整段秒,x,y,w,h;…」（源画面 0–1） */
export function parseRingTrack(raw: string): RingSample[] {
  if (!raw) return []
  let hit = trackCache.get(raw)
  if (!hit) {
    hit = dropTrackOutliers(raw.split(';').map((p) => p.split(',').map(Number))
      .filter((a) => a.length === 5 && a.every(Number.isFinite) && a[3]! > 0.005)
      .map(([t, x, y, w, h]) => ({ t: t!, x: x!, y: y!, w: w!, h: h! }))
      .sort((a, b) => a.t - b.t))
    if (trackCache.size > 30) trackCache.clear()
    trackCache.set(raw, hit)
  }
  return hit
}
const median = (a: number[]): number => {
  const s = [...a].sort((x, y) => x - y)
  return s[Math.floor(s.length / 2)] ?? 0
}
export function ringMedianFace(samples: RingSample[], from: number, to: number): RingBox | null {
  if (!samples.length) return null
  let inside = samples.filter((s) => s.t >= from - 0.05 && s.t <= to + 0.05)
  if (!inside.length) inside = [samples.reduce((a, b) => (Math.abs(b.t - from) < Math.abs(a.t - from) ? b : a))]
  return { x: median(inside.map((s) => s.x)), y: median(inside.map((s) => s.y)), w: median(inside.map((s) => s.w)), h: median(inside.map((s) => s.h)) }
}
/** 取景跟随用的缓慢跟踪：高斯平滑，不抖也不跳 */
export function ringSmoothFace(samples: RingSample[], at: number, sigma = 1.5): RingBox | null {
  if (!samples.length) return null
  let sum = 0
  const acc = { x: 0, y: 0, w: 0, h: 0 }
  for (const s of samples) {
    const d = (s.t - at) / sigma
    if (Math.abs(d) > 3) continue
    const k = Math.exp(-0.5 * d * d)
    sum += k
    acc.x += s.x * k
    acc.y += s.y * k
    acc.w += s.w * k
    acc.h += s.h * k
  }
  if (!sum) return ringMedianFace(samples, at, at)
  return { x: acc.x / sum, y: acc.y / sum, w: acc.w / sum, h: acc.h / sum }
}

// ── 编排时间串 ───────────────────────────────────────────────────────
export type RingScene = {
  t: number
  k: 'host' | 'words' | 'broll' | 'mg'
  words?: Array<{ t: string; d?: number }>
  title?: string
  pos?: RingLayout
  close?: boolean
  /** 风格11：这一镜圈不圈头（不写跟着参数 circleWhen） */
  circle?: boolean
  ids?: string[]
  mg?: string
  data?: DemoData
  /** MG 各项出现的时刻（相对这一段开始，按原话算）：对比是 [a 栏, b 栏]，清单是逐条 */
  delays?: number[]
  bg?: string
}
export const RING_LAYOUTS: Array<[RingLayout, string]> = [['auto', '按编排 / 自动'], ['top', '头顶一排'], ['sides', '头两侧交错'], ['left', '头左侧一列'], ['right', '头右侧一列'], ['vertical', '头两侧竖写']]
/** 风格11 和「并列重点词」动效多一种：沿圆弧排开 */
export const RING_ARC_LAYOUTS: Array<[RingLayout, string]> = [RING_LAYOUTS[0]!, ['arc', '沿圆弧排开'], ...RING_LAYOUTS.slice(1)]
export const RING_MGS: Array<[DemoKind, string]> = [['compare', '对比'], ['steps', '步骤'], ['check', '清单'], ['flow', '流程'], ['bigNum', '大数字'], ['bars', '柱状图'], ['curve', '曲线'], ['pyramid', '金字塔'], ['cycle', '循环'], ['matrix', '四象限'], ['question', '提问'], ['quote', '引言'], ['mindmap', '导图']]
const MG_IDS = new Set<string>(RING_MGS.map((x) => x[0]))
export const RING_BGS: Array<[string, string]> = [['dark', '深色'], ['blur', '口播虚化'], ['grid', '深色网格'], ['paper', '浅色纸面']]
const list = (x: unknown): string[] => (Array.isArray(x) ? x.map(String) : typeof x === 'string' ? x.split(/[|；;]/) : []).map((s) => s.trim()).filter(Boolean)
export function ringData(o: Record<string, unknown>): DemoData {
  const raw = list(o.items)
  const nums = raw.map((s) => Number(s.split('=')[1])).filter((n) => Number.isFinite(n))
  const items = raw.map((s) => s.split('=')[0]!.trim())
  return {
    ...(o.title ? { title: String(o.title) } : {}),
    ...(items.length ? { items } : {}),
    ...(raw.length && nums.length === raw.length ? { nums } : {}),
    ...(o.a ? { a: String(o.a) } : {}),
    ...(o.b ? { b: String(o.b) } : {}),
    ...(o.note ? { note: String(o.note) } : {}),
    ...(o.unit !== undefined && o.unit !== '' ? { unit: String(o.unit) } : {})
  }
}
const beatCache = new Map<string, RingScene[]>()
export function parseRingBeats(raw: string): RingScene[] {
  if (!raw) return []
  const hit = beatCache.get(raw)
  if (hit) return hit
  const out: RingScene[] = []
  for (const row of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(row)
    if (!m) continue
    try {
      const o = JSON.parse(m[2]!) as Record<string, unknown>
      const k = o.k === 'words' || o.k === 'broll' || o.k === 'mg' ? o.k : 'host'
      const words = Array.isArray(o.words)
        ? (o.words as unknown[]).flatMap((w) => {
          const it = typeof w === 'string' ? { t: w } : (w as { t?: unknown; d?: unknown })
          const t = String(it?.t ?? '').trim()
          const d = Number((it as { d?: unknown }).d)
          return t ? [{ t, ...(Number.isFinite(d) ? { d } : {}) }] : []
        })
        : []
      out.push({
        t: Number(m[1]),
        k,
        ...(words.length ? { words } : {}),
        ...(typeof o.title === 'string' && k === 'words' ? { title: o.title } : {}),
        ...(typeof o.pos === 'string' && RING_ARC_LAYOUTS.some((x) => x[0] === o.pos) ? { pos: o.pos as RingLayout } : {}),
        ...(o.close ? { close: true } : {}),
        ...(o.circle !== undefined ? { circle: Boolean(o.circle) } : {}),
        ...(Array.isArray(o.ids) ? { ids: o.ids.map(String) } : {}),
        ...(typeof o.mg === 'string' && MG_IDS.has(o.mg) ? { mg: o.mg, data: ringData((o.data ?? {}) as Record<string, unknown>) } : {}),
        ...(Array.isArray(o.d) ? { delays: o.d.map((n) => Number(n)) } : {}),
        ...(typeof o.bg === 'string' && RING_BGS.some((x) => x[0] === o.bg) ? { bg: o.bg } : {})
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
/** 面板单独使用（没有编排）：按参数拼出一段 */
function soloScene(v: MotionValues): RingScene {
  const kind = strParam(v, 'scene', 'host')
  if (kind === 'broll') return { t: 0, k: 'broll' }
  if (kind === 'mg') return { t: 0, k: 'mg', mg: strParam(v, 'mg', 'compare'), data: ringData({ title: strParam(v, 'mgTitle', ''), items: strParam(v, 'mgItems', ''), a: strParam(v, 'mgA', ''), b: strParam(v, 'mgB', '') }) }
  const words = list(strParam(v, 'words', '')).slice(0, 6)
  return { t: 0, k: words.length ? 'words' : 'host', words: words.map((t) => ({ t })), title: strParam(v, 'title', ''), ...(strParam(v, 'framing', 'normal') === 'close' ? { close: true } : {}) }
}

// ── 素材与 MG ────────────────────────────────────────────────────────
export function ringMaterial(v: MotionValues, tools: Parameters<Eb3Painter>[5], s: RingScene): Pict | null {
  const ids = strParam(v, '__storyIds', '').split(',')
  const at = strParam(v, '__materialAt', '').split(',').map((x) => (x.trim() ? Number(x) : NaN))
  const n = Math.max(4, ids.length, at.length)
  const keys = Array.from({ length: n }, (_, i) => (i ? `img${i + 1}` : 'img'))
  let pick = -1
  if (s.ids?.length) {
    let best = Infinity
    ids.forEach((id, i) => {
      const d = Math.abs((Number.isFinite(at[i]) ? at[i]! : 0) - s.t)
      if (s.ids!.includes(id) && d < best) {
        best = d
        pick = i
      }
    })
  }
  if (pick < 0) pick = at.findIndex((a) => Number.isFinite(a) && a >= s.t - 0.1 && a < s.t + 0.5)
  // 面板单独使用：取第一个填了的素材位
  if (pick < 0 && !strParam(v, 'beats', '')) pick = keys.findIndex((k) => Boolean(strParam(v, k, '')))
  if (pick < 0) return null
  const token = strParam(v, keys[pick]!, '')
  return token ? pictOf(tools.image(token) ?? null) : null
}
export function drawMaterial(c: CanvasRenderingContext2D, W: number, H: number, pic: Pict, fit: string, push: number): void {
  const ar = pic.iw / pic.ih
  const tar = W / H
  const contain = fit === 'contain' || (fit !== 'cover' && Math.max(ar / tar, tar / ar) > 1.9)
  const cover = Math.max(W / pic.iw, H / pic.ih)
  c.save()
  c.fillStyle = '#000000'
  c.fillRect(0, 0, W, H)
  if (contain) {
    c.save()
    c.filter = `blur(${(Math.min(W, H) * 0.035).toFixed(1)}px) brightness(0.55)`
    const k = cover * 1.12
    c.drawImage(pic.img, (W - pic.iw * k) / 2, (H - pic.ih * k) / 2, pic.iw * k, pic.ih * k)
    c.restore()
  }
  const s = (contain ? Math.min(W / pic.iw, H / pic.ih) : cover) * (1 + push)
  // 完整显示的横画面在竖屏里放在字幕上方
  const cy = contain && H > W * 1.3 ? H * 0.4 : H / 2
  c.drawImage(pic.img, (W - pic.iw * s) / 2, cy - (pic.ih * s) / 2, pic.iw * s, pic.ih * s)
  c.restore()
}
export const shade = (hex: string, k: number): string => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1]!, 16)
  const ch = (v: number): string => Math.round(v * k).toString(16).padStart(2, '0')
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`
}
const penCache = new Map<string, TrackStyle>()
/** 全屏 MG 用素净的笔：细线、淡填充、不发光不描边 */
function mgStyle(ink: string, accent: string, family: string): TrackStyle {
  const key = `${ink}|${accent}|${family}`
  let st = penCache.get(key)
  if (!st) {
    const src = TRACK_STYLES[0]!
    st = trackStyle({
      ...src,
      number: 10,
      cfg: {
        ...src.cfg, text: ink, accent, accent2: '#FFFFFF', glow: accent, glowK: 0, head: family, family, headW: 900, bodyW: 700, spacing: 0,
        textShadow: 0, brightShadow: 1, lineW: 3, dash: false, radius: 0.022, paper: '#F3F0E8', paperLine: '#DCD6C8', paperTone: 'light', ink: '#1C1C1E', inkAccent: shade(accent, 0.66)
      }
    }, false)
    if (penCache.size > 16) penCache.clear()
    penCache.set(key, st)
  }
  return st
}
function mgBackground(c: CanvasRenderingContext2D, W: number, H: number, kind: string, snap: CanvasImageSource | null, crop: RingBox | null): void {
  const S = Math.min(W, H)
  c.save()
  if (kind === 'paper') {
    c.fillStyle = '#F3F0E8'
    c.fillRect(0, 0, W, H)
    c.strokeStyle = '#E3DED2'
    c.lineWidth = Math.max(1, S / 900)
    for (let y = S * 0.08; y < H; y += S * 0.07) {
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(W, y)
      c.stroke()
    }
  } else if (kind === 'blur' && snap) {
    c.fillStyle = '#000000'
    c.fillRect(0, 0, W, H)
    c.filter = `blur(${(S * 0.022).toFixed(1)}px) brightness(0.42)`
    const src = crop ?? { x: 0, y: 0, w: W, h: H }
    c.drawImage(snap, src.x, src.y, src.w, src.h, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1)
  } else {
    c.fillStyle = '#16181D'
    c.fillRect(0, 0, W, H)
    const g = c.createRadialGradient(W / 2, H * 0.36, 0, W / 2, H * 0.36, Math.hypot(W, H) * 0.62)
    g.addColorStop(0, 'rgba(255,255,255,0.07)')
    g.addColorStop(1, 'rgba(0,0,0,0.28)')
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
    if (kind === 'grid') {
      c.strokeStyle = 'rgba(255,255,255,0.07)'
      c.lineWidth = Math.max(1, S / 1080)
      const step = S * 0.065
      for (let x = (W % step) / 2; x < W; x += step) {
        c.beginPath()
        c.moveTo(x, 0)
        c.lineTo(x, H)
        c.stroke()
      }
      for (let y = (H % step) / 2; y < H; y += step) {
        c.beginPath()
        c.moveTo(0, y)
        c.lineTo(W, y)
        c.stroke()
      }
    }
  }
  c.restore()
}

// ── 对比与清单：大字号版式（手机上看得清） ───────────────────────────
type MgLook = { ink: string; accent: string; family: string; paper: boolean }
const hexAlpha = (hex: string, a: number): string => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1]!, 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}
function mgPanel(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, hot: boolean, look: MgLook): void {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = hot ? hexAlpha(look.accent, look.paper ? 0.16 : 0.14) : hexAlpha(look.ink, 0.06)
  c.fill()
  c.lineWidth = Math.max(1.5, r * (hot ? 0.11 : 0.06))
  c.strokeStyle = hot ? look.accent : hexAlpha(look.ink, 0.22)
  c.stroke()
}
function mgMark(c: CanvasRenderingContext2D, x: number, y: number, s: number, ok: boolean, color: string): void {
  c.save()
  c.strokeStyle = color
  c.lineWidth = s * 0.16
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  if (ok) {
    c.moveTo(x - s * 0.42, y)
    c.lineTo(x - s * 0.1, y + s * 0.32)
    c.lineTo(x + s * 0.45, y - s * 0.34)
  } else {
    c.moveTo(x - s * 0.32, y - s * 0.32)
    c.lineTo(x + s * 0.32, y + s * 0.32)
    c.moveTo(x + s * 0.32, y - s * 0.32)
    c.lineTo(x - s * 0.32, y + s * 0.32)
  }
  c.stroke()
  c.restore()
}
/** 缩到宽度内的单行字 */
function mgText(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, maxW: number, weight: number, family: string, color: string, align: CanvasTextAlign): void {
  c.font = `${weight} ${size}px ${family}`
  const w = c.measureText(text).width
  if (w > maxW) c.font = `${weight} ${(size * maxW) / w}px ${family}`
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillText(text, x, y)
}
const RING_LIST_MGS = new Set(['steps', 'check', 'flow'])
export function paintRingMg(c: CanvasRenderingContext2D, W: number, H: number, mg: string, data: DemoData, lt: number, scale: number, look: MgLook, delays?: number[]): boolean {
  const list = RING_LIST_MGS.has(mg)
  if (mg !== 'compare' && !list) return false
  const items = data.items ?? []
  const tall = H > W * 1.2
  const S = Math.min(W, H)
  const u = S * (tall ? 1 : 0.9)
  const head = u * 0.058
  const body = u * 0.052
  const title = data.title ?? ''
  const titleSize = u * 0.064
  const titleH = title ? titleSize * 1.9 : 0
  // 硬切进来的第一帧就要有画面：最早出现的那一项直接显示
  const enter = (at: number): number => (at <= 0.001 ? 1 : E.out(c01((lt - at) / 0.28)))
  const timed = (i: number, fallback: number): number => (delays && Number.isFinite(delays[i]) ? Math.max(0, delays[i]!) : fallback)
  const half = Math.ceil(items.length / 2)
  const cols = mg === 'compare' ? [items.slice(0, half), items.slice(half)] : [items]
  const rowH = body * 2.1
  const cardW = tall ? W * 0.82 : mg === 'compare' ? W * 0.34 : W * 0.5
  const cardH = (n: number): number => (mg === 'compare' ? head * 2.3 + Math.max(1, n) * rowH + body * 0.5 : body * 2.6)
  const gap = u * 0.034
  const blockH = mg === 'compare'
    ? tall ? cardH(cols[0]!.length) + cardH(cols[1]!.length) + gap : Math.max(cardH(cols[0]!.length), cardH(cols[1]!.length))
    : items.length * cardH(1) + Math.max(0, items.length - 1) * gap
  const cy = tall ? H * 0.35 : H * 0.43
  const fit = Math.min(1, (tall ? H * 0.5 : H * 0.72) / Math.max(1, blockH + titleH)) * scale
  c.save()
  c.translate(W / 2, cy)
  c.scale(fit, fit)
  let y = -(blockH + titleH) / 2
  if (title) {
    c.globalAlpha = enter(0)
    mgText(c, title, 0, y + titleSize * 0.6, titleSize, W * 0.86, 900, look.family, look.ink, 'center')
    y += titleH
  }
  if (mg === 'compare') {
    const labels = [data.a ?? '', data.b ?? '']
    // 先说到的一栏放上面（竖屏）或左边，跟着原话出现
    const order = timed(1, 0.5) < timed(0, 0) ? [1, 0] : [0, 1]
    const first = Math.min(timed(0, 0), timed(1, 0.5))
    order.forEach((k, slot) => {
      const rows = cols[k]!
      const good = k === 1
      const h = tall ? cardH(rows.length) : Math.max(cardH(cols[0]!.length), cardH(cols[1]!.length))
      const x = tall ? -cardW / 2 : slot === 0 ? -cardW - gap / 2 : gap / 2
      const top = tall && slot === 1 ? y + cardH(cols[order[0]!]!.length) + gap : y
      const at = timed(k, slot * 0.5) - first
      const p = enter(at)
      if (p <= 0) return
      c.save()
      c.globalAlpha = p
      c.translate(0, (1 - p) * body)
      mgPanel(c, x, top, cardW, h, u * 0.028, good, look)
      mgText(c, labels[k]!, x + cardW / 2, top + head * 1.25, head, cardW * 0.86, 900, look.family, good ? look.accent : look.ink, 'center')
      rows.forEach((text, i) => {
        const q = enter(at <= 0.001 && i === 0 ? 0 : at + 0.12 + i * 0.14)
        const ry = top + head * 2.3 + rowH * (i + 0.5)
        c.globalAlpha = p * q
        mgMark(c, x + body * 1.5, ry, body * 0.95, good, good ? look.accent : hexAlpha(look.ink, 0.6))
        mgText(c, text, x + body * 2.7, ry, body, cardW - body * 3.4, 700, look.family, look.ink, 'left')
      })
      c.restore()
    })
  } else {
    const first = Math.min(...items.map((_, i) => timed(i, i * 0.32)))
    const atOf = (i: number): number => timed(i, i * 0.32) - first
    const shownNow = items.map((_, i) => i).filter((i) => lt >= atOf(i) - 1e-6)
    const latest = shownNow.length ? shownNow.reduce((a, b) => (atOf(b) >= atOf(a) ? b : a)) : 0
    items.forEach((text, i) => {
      const p = enter(atOf(i))
      if (p <= 0) return
      const top = y + i * (cardH(1) + gap)
      const newest = i === latest
      c.save()
      c.globalAlpha = p
      c.translate((1 - p) * body * 1.4, 0)
      mgPanel(c, -cardW / 2, top, cardW, cardH(1), u * 0.028, newest, look)
      const mx = -cardW / 2 + body * 1.6
      const my = top + cardH(1) / 2
      if (mg === 'check') mgMark(c, mx, my, body * 1.1, true, look.accent)
      else mgText(c, String(i + 1), mx, my, body * 1.15, body * 2, 900, look.family, look.accent, 'center')
      mgText(c, text, mx + body * 1.5, my, body, cardW - body * 4, 700, look.family, look.ink, 'left')
      c.restore()
    })
  }
  c.restore()
  return true
}

// ── 效果 ─────────────────────────────────────────────────────────────
const fonts = effectFontOptions().map(([v, l]) => [v, l] as [string, string])
const solo = { key: 'planned', not: [true] }
const soloHost = [solo, { key: 'scene', is: ['host'] }]
const soloMg = [solo, { key: 'scene', is: ['mg'] }]
// 带 B-roll 的编排由工具写 scene = 'broll'（有时间串时画法不看 scene），单独使用时就是画面选项
const onBroll = [{ key: 'scene', is: ['broll'] }]
const anyMg = [{ key: 'scene', is: ['mg'] }, { key: 'hasMg', is: [true] }]
const hidden = (p: MotionParamDef): MotionParamDef => ({ ...p, hidden: true })
export const E19_RING_PARAMS: MotionParamDef[] = [
  hidden(T('beats', '分段参数（秒和 JSON，以 | 分隔）', '')),
  hidden(T('track', '头的位置（编排工具量好写进来：「秒,x,y,w,h;…」源画面 0–1）', '')),
  hidden(R('trackBase', '头位置的时间偏移', 'anim', 0, 36000, 0.01, 0, '秒')),
  hidden(T('subKeys', '字幕里要强调的词（/ 分隔）', '')),
  hidden(B('planned', '由编排工具生成', 'look', false)),

  hidden(B('hasMg', '编排里有 MG', 'look', false)),
  hidden(B('hasClose', '编排里有近景', 'look', false)),
  hidden(B('hasUntimed', '编排里有没对上原话的词', 'look', false)),
  { ...C('ink', '文字颜色', '#FFFFFF'), whenAny: [{ key: 'subs', is: [true] }, { key: 'title', not: [''] }, { key: 'kwColor', not: ['accent'] }] },
  C('accent', '重点词颜色（低饱和黄）', E19_RING_ACCENT),
  Sel('font', '文字字体', 'look', '', [['', '风格默认'], ...fonts]),
  R('shadow', '文字柔和投影（0 = 不加）', 'look', 0, 1, 0.01, 0.6),
  Sel('kwLayout', '重点词排法', 'look', 'auto', RING_LAYOUTS),
  R('kwSize', '重点词字号（倍数）', 'look', 0.6, 1.6, 0.01, 1),
  R('kwGap', '重点词间距（倍数）', 'look', 0.5, 2, 0.01, 1),
  R('headGap', '重点词离头的距离（画面比例）', 'look', -0.02, 0.12, 0.002, 0.012),
  R('kwX', '重点词整体左右移动（画面比例）', 'transform', -0.3, 0.3, 0.005, 0),
  R('kwY', '重点词整体上下移动（画面比例）', 'transform', -0.3, 0.3, 0.005, 0),
  Sel('kwColor', '重点词着色', 'look', 'accent', [['accent', '全部用重点色'], ['latest', '只亮最新一个'], ['white', '全部用文字色']]),
  Sel('kwIn', '重点词入场', 'anim', 'rise', [['rise', '上浮'], ['fade', '淡入'], ['pop', '弹出'], ['cut', '直接出现']]),
  { ...sec(R('kwInSec', '重点词入场用时', 'anim', 0.05, 0.8, 0.01, 0.2)), when: [{ key: 'kwIn', not: ['cut'] }] },
  Sel('kwOut', '重点词退场', 'anim', 'cut', [['cut', '跟着画面切走'], ['fade', '淡出']]),
  { ...sec(R('kwOutSec', '重点词淡出用时', 'anim', 0.05, 0.8, 0.01, 0.2)), when: [{ key: 'kwOut', is: ['fade'] }] },
  { ...sec(R('kwStagger', '依次出现间隔（没对上原话时）', 'anim', 0, 1.5, 0.01, 0.35)), whenAny: [solo, { key: 'hasUntimed', is: [true] }] },
  { ...T('words', '重点词（| 分隔，1–4 个）', '运动服|街头潮服|宗教服饰'), when: soloHost },
  { ...T('title', '重点词小标题（可空）', ''), when: soloHost },
  { ...Sel('framing', '主画面景别', 'transform', 'normal', [['normal', '原景别'], ['close', '近景']]), when: soloHost },
  { ...Sel('scene', '单独使用时的画面', 'look', 'host', [['host', '口播'], ['broll', '素材'], ['mg', 'MG 演示']]), when: [solo] },
  { ...Sel('mg', 'MG 演示类型', 'look', 'compare', RING_MGS), when: soloMg },
  { ...T('mgTitle', 'MG 标题', '结果怎么看'), when: soloMg },
  { ...T('mgItems', 'MG 条目（| 分隔；图表写「名称=数值」）', '回去重画|多半能卖'), when: soloMg },
  { ...T('mgA', '对比左栏标题（打叉）', '说不行'), when: [...soloMg, { key: 'mg', is: ['compare'] }] },
  { ...T('mgB', '对比右栏标题（打勾）', '说行'), when: [...soloMg, { key: 'mg', is: ['compare'] }] },
  R('hostZoom', '主画面放大（倍数）', 'transform', 1, 1.5, 0.01, 1),
  { ...R('closeZoom', '近景放大（倍数）', 'transform', 1, 1.6, 0.01, 1.14), whenAny: [{ key: 'framing', is: ['close'] }, { key: 'hasClose', is: [true] }] },
  B('subs', '效果自己画字幕（收字幕轨的字）', 'text', true),
  { ...R('subSize', '字幕字号（倍数）', 'text', 0.6, 1.8, 0.01, 1), when: [{ key: 'subs', is: [true] }] },
  { ...R('subShift', '字幕上下微调（画面比例，正值下移）', 'text', -0.2, 0.1, 0.002, 0), when: [{ key: 'subs', is: [true] }] },
  { ...R('subMaxW', '字幕最大宽度（画面宽比例）', 'text', 0.4, 0.94, 0.01, 0.86), when: [{ key: 'subs', is: [true] }] },
  { ...R('keyScale', '字幕重点词放大（倍数）', 'text', 1, 1.6, 0.01, 1.1), when: [{ key: 'subs', is: [true] }] },
  { ...Sel('punct', '字幕标点', 'text', 'trim', [['trim', '去掉句末标点'], ['space', '逗号换空格'], ['keep', '保留原样']]), when: [{ key: 'subs', is: [true] }] },
  { ...Sel('subIn', '字幕入场', 'text', 'cut', [['cut', '直接出现'], ['fade', '淡入'], ['rise', '上浮']]), when: [{ key: 'subs', is: [true] }] },
  { ...Sel('brollFit', 'B-roll 适配', 'image', 'auto', [['auto', '自动'], ['cover', '铺满'], ['contain', '完整显示']]), when: onBroll },
  { ...R('brollPush', 'B-roll 慢推幅度', 'anim', 0, 0.2, 0.005, 0.04), when: onBroll },
  { ...Sel('mgBg', 'MG 底色', 'look', '', [['', '按编排（默认深色）'], ...RING_BGS]), whenAny: anyMg },
  { ...R('mgSize', 'MG 大小（倍数）', 'look', 0.7, 1.2, 0.01, 1), whenAny: anyMg },
  { ...R('mgSpeed', 'MG 动画速度（倍数）', 'anim', 0.5, 2, 0.01, 1), whenAny: anyMg },
  I('img', 'B-roll 素材 1'), I('img2', 'B-roll 素材 2'), I('img3', 'B-roll 素材 3'), I('img4', 'B-roll 素材 4')
]
export const E19_RING_EFFECT: Eb3EffectDef = {
  id: E19_RING_ID,
  name: '人物叙事 · 重点环绕（整片：重点词环绕头部、简洁字幕、B-roll / MG 硬切）',
  category: 'eb3',
  durationFrames: 600,
  params: E19_RING_PARAMS
}

/** 风格11 接手主画面时拿到的东西；坐标都是画布像素 */
export type RingShotCtx = {
  c: CanvasRenderingContext2D
  W: number
  H: number
  box: RingBox
  snap: HTMLCanvasElement | null
  v: MotionValues
  t: number
  dur: number
  scenes: RingScene[]
  i: number
  samples: RingSample[]
  base: number
  /** 这一镜原本的全画面取景（null = 原样铺满） */
  crop: RingBox | null
  /** 源画面里的脸框换到画布上（没量到时用默认人像位置） */
  pick: (f: RingBox | null) => RingBox
}
export type RingFocus = {
  /** 字幕避让框：整条片子一个，字幕不跟着镜头跳 */
  anchor: (o: RingShotCtx) => RingBox
  /** 画口播主画面；返回重点词要贴着的圆（null = 按头摆）和圈外是不是浅色纸面 */
  host: (o: RingShotCtx) => { words: { face: RingBox; circle: RingCircle; keep: number } | null; paper: boolean }
}

function lookOf(v: MotionValues): { word: RingWordLook; sub: RingSubLook } {
  const ink = strParam(v, 'ink', '#FFFFFF')
  const accent = strParam(v, 'accent', E19_RING_ACCENT)
  const shadow = numParam(v, 'shadow', 0.6)
  const wordFont = ringFont(strParam(v, 'font', ''), 'word')
  const subFont = ringFont(strParam(v, 'font', ''), 'sub')
  return {
    word: {
      ink, accent, shadow, family: wordFont.family, weight: wordFont.weight,
      color: strParam(v, 'kwColor', 'accent') as RingWordLook['color'],
      enter: strParam(v, 'kwIn', 'rise') as RingWordLook['enter'],
      enterSec: numParam(v, 'kwInSec', 0.2),
      leave: strParam(v, 'kwOut', 'cut') as RingWordLook['leave'],
      leaveSec: numParam(v, 'kwOutSec', 0.2)
    },
    sub: {
      ink, accent, shadow, family: subFont.family, weight: subFont.weight, keyWeight: Math.max(subFont.weight, 900),
      size: numParam(v, 'subSize', 1),
      shift: numParam(v, 'subShift', 0),
      maxW: numParam(v, 'subMaxW', 0.86),
      keyScale: numParam(v, 'keyScale', 1.1),
      punct: strParam(v, 'punct', 'trim') as RingSubLook['punct'],
      enter: strParam(v, 'subIn', 'cut') as RingSubLook['enter']
    }
  }
}

/** focus 给了（风格11）时主画面由它画，其余（B-roll、MG、重点词、字幕）和风格10 一样 */
export const makeRingPaint = (focus?: RingFocus): Eb3Painter => (work, c, box, item, v, tools) => {
  const { W, H } = frameOf(work)
  const S = Math.min(W, H)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 6)
  const planned = parseRingBeats(strParam(v, 'beats', ''))
  const scenes = planned.length ? planned : [soloScene(v)]
  let i = 0
  for (let k = 0; k < scenes.length; k++) if (scenes[k]!.t <= t + 1e-6) i = k
  const s = scenes[i]!
  const end = scenes[i + 1]?.t ?? dur
  const look = lookOf(v)

  const snap = tools.snapshot('e19ring', work)
  const samples = parseRingTrack(strParam(v, 'track', ''))
  const base = numParam(v, 'trackBase', 0)
  const still = faceRect(item, box, snap)
  const onCanvas = (f: RingBox): RingBox => ({ x: box.x + f.x * box.w, y: box.y + f.y * box.h, w: f.w * box.w, h: f.h * box.h })
  const pick = (f: RingBox | null): RingBox => (f ? onCanvas(f) : still)
  const baseZoom = numParam(v, 'hostZoom', 1)
  const closeZoom = numParam(v, 'closeZoom', 1.14)
  const zoom = baseZoom * (s.close ? closeZoom : 1)
  const crop = ringCrop(box, W, H, pick(ringSmoothFace(samples, base + t)), zoom)
  // 重点词按这一段的中位脸框摆，不跟着头晃
  const here = pick(ringMedianFace(samples, base + s.t, base + end))
  const head = ringMapFace(here, ringCrop(box, W, H, here, zoom), W, H)
  // 字幕按整条片子的脸框定位，全程不跳
  const whole = pick(ringMedianFace(samples, base, base + dur))
  const tightest = baseZoom * (scenes.some((x) => x.close) ? closeZoom : 1)
  const shotCtx: RingShotCtx = { c, W, H, box, snap, v, t, dur, scenes, i, samples, base, crop, pick }
  const anchor = focus ? focus.anchor(shotCtx) : ringMapFace(whole, ringCrop(box, W, H, whole, tightest), W, H)

  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  const pic = s.k === 'broll' ? ringMaterial(v, tools, s) : null
  let showHost = false
  let onPaper = false
  let shot: ReturnType<RingFocus['host']> | null = null
  if (pic) {
    drawMaterial(c, W, H, pic, strParam(v, 'brollFit', 'auto'), numParam(v, 'brollPush', 0.04) * c01((t - s.t) / Math.max(1, end - s.t)))
  } else if (s.k === 'mg' && s.mg) {
    const bg = strParam(v, 'mgBg', '') || s.bg || 'dark'
    mgBackground(c, W, H, bg, snap, crop)
    onPaper = bg === 'paper'
    const fontKey = strParam(v, 'font', '')
    // MG 的笔会给字体名加引号，只能传单个字体名
    const st = mgStyle(look.word.ink, look.word.accent, fontKey ? effectFontDef(fontKey).family : 'KB Heavy SC')
    const pen = bg === 'paper' ? st.penFull : st.pen
    const k = numParam(v, 'mgSize', 1)
    const speed = numParam(v, 'mgSpeed', 1)
    const tall = H > W * 1.2
    const bw = (tall ? W - S * 0.1 : W * 0.66) * k
    const bh = Math.min((tall ? H * 0.42 : H * 0.68) * k, bw * (tall ? 0.86 : 0.6))
    const cx = W / 2
    const cy = tall ? H * 0.36 : H * 0.43
    const lt = (t - s.t) * speed
    const paper = bg === 'paper'
    const mgLook = { ink: paper ? '#1C1C1E' : look.word.ink, accent: paper ? shade(look.word.accent, 0.66) : look.word.accent, family: look.word.family, paper }
    // 图表类从第一帧就带着一部分内容，硬切进来不会是空底
    if (!paintRingMg(c, W, H, s.mg, s.data ?? {}, lt, k, mgLook, s.delays?.map((d) => d * speed))) drawDemo(c, s.mg as DemoKind, { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh }, s.data ?? {}, c01((lt + 0.25) / 1.2), lt, pen, geoOf(W, H))
  } else {
    showHost = true
    if (focus) {
      shot = focus.host(shotCtx)
      onPaper = shot.paper
    } else if (snap && crop) {
      c.clearRect(0, 0, W, H)
      c.drawImage(snap, crop.x, crop.y, crop.w, crop.h, 0, 0, W, H)
    }
  }

  // 浅色纸面上白字和浅黄看不清，改深色字
  const sub = onPaper ? { ...look.sub, ink: '#1C1C1E', accent: shade(look.sub.accent, 0.66), shadow: 0 } : look.sub
  const wordLook = shot?.paper ? { ...look.word, ink: '#1C1C1E', accent: shade(look.word.accent, 0.66), shadow: 0 } : look.word
  const floor = ringSubtitleBox(W, H, 2, ringSubSize(W, H, sub.size), sub.keyScale, sub.shift, anchor).top
  if (showHost && s.words?.length) {
    const stagger = numParam(v, 'kwStagger', 0.35)
    const words: RingWord[] = s.words.map((w, k) => ({ text: w.t, at: w.d ?? 0.1 + k * stagger }))
    const chosen = strParam(v, 'kwLayout', 'auto') as RingLayout
    const layout = chosen !== 'auto' ? chosen : s.pos ?? 'auto'
    c.save()
    const measure: Measure = (text, size) => {
      c.font = `${look.word.weight} ${size}px ${look.word.family}`
      return c.measureText(text).width
    }
    const title = s.title ?? ''
    const around = shot?.words
    const plan = ringPlan(measure, words.map((w) => w.text), title, layout, {
      W, H, face: around?.face ?? head, size: numParam(v, 'kwSize', 1), gap: numParam(v, 'kwGap', 1), headGap: numParam(v, 'headGap', 0.012),
      dx: numParam(v, 'kwX', 0), dy: numParam(v, 'kwY', 0), floor, ...(around ? { circle: around.circle, keep: around.keep } : {})
    })
    c.restore()
    paintRingWords(c, plan, words, title, t - s.t, end - s.t, wordLook)
  }
  if (boolParam(v, 'subs', true)) {
    const keys = strParam(v, 'subKeys', '').split('/').map((x) => x.trim()).filter(Boolean)
    const autoKeys = planned.length ? keys : [...keys, ...list(strParam(v, 'words', ''))]
    paintRingSubtitle(c, W, H, strParam(v, '__sub', ''), autoKeys, numParam(v, '__subT', 1), sub, anchor)
  }
  c.restore()
}
export const E19_RING_PAINTER: Eb3Painter = makeRingPaint()

/** 效果窗口缩略图：灰色人像 + 头顶并列词 + 底部字幕 */
export function paintRingThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  if (id !== E19_RING_ID) return false
  const S = Math.min(w, h)
  c.save()
  c.fillStyle = '#4c525b'
  c.fillRect(0, 0, w, h)
  const face = { x: w / 2 - S * 0.11, y: h * 0.34, w: S * 0.22, h: S * 0.28 }
  c.fillStyle = '#c9b8a6'
  c.beginPath()
  c.ellipse(w / 2, face.y + face.h * 0.5, face.w * 0.55, face.h * 0.55, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#2f3540'
  c.beginPath()
  c.ellipse(w / 2, h * 1.04, S * 0.4, S * 0.4, 0, Math.PI, 0)
  c.fill()
  const words = ['重点', '并列', '环绕']
  const look: RingWordLook = { ink: '#FFFFFF', accent: E19_RING_ACCENT, family: WORD_FAMILY, weight: 900, shadow: 0.6, color: 'accent', enter: 'cut', enterSec: 0.2, leave: 'cut', leaveSec: 0.2 }
  const measure: Measure = (text, size) => {
    c.font = `900 ${size}px ${WORD_FAMILY}`
    return c.measureText(text).width
  }
  const plan = ringPlan(measure, words, '', 'top', { W: w, H: h, face, size: 1.5, gap: 1, headGap: 0.012, dx: 0, dy: 0, floor: h * 0.8 })
  paintRingWords(c, plan, words.map((text) => ({ text, at: 0 })), '', 1, 2, look)
  paintRingSubtitle(c, w, h, '字幕里的**重点词**', [], 1, { ink: '#FFFFFF', accent: E19_RING_ACCENT, family: SUB_FAMILY, weight: 700, keyWeight: 900, shadow: 0.6, size: 1.7, shift: -0.04, maxW: 0.9, keyScale: 1.1, punct: 'trim', enter: 'cut' })
  c.restore()
  return true
}
