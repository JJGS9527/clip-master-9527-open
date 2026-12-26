/**
 * 人物叙事 风格14「夹层大字」（fx-e19-s14）：人夹在两层字中间。
 * - 身后层：小引子 + 超大彩色词，按遮挡量挑位置，人挡住一部分；
 * - 身前层：小白字 + 超大彩色词压在胸前；重点词出现时推近、只虚化背景，身后的字按较小倍率跟随（视差）；
 * - 大词从下方带竖向拖影升起，小字横向甩入，退场横向拉成色条；换镜头白色过曝。
 */
import { effectFontDef, effectFontOptions } from './effectFonts'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, frameOf, sec, timeOf, type Box, type Ctx } from './fxWgKit'
import {
  cellsOf, depthFace, depthFlash, depthPerson, depthPlate, depthSprite, depthStage, depthView, easeInOut, easeOut, fitInk, inkSize,
  paintShine, placeBehind, screenRows, silAt, smearSprite, putSprite, viewBox, withScale, type DepthBg, type DepthInk, type DepthSpot, type DepthSprite, type DepthStage, type DepthView
} from './editor19Depth'
import { drawMaterial, ringMaterial } from './editor19Ring'

export const E19_SAND_ID = 'fx-e19-s14'
export const E19_SAND_COLORS = ['cyan', 'pink', 'green', 'gold', 'white'] as const
export type SandColor = (typeof E19_SAND_COLORS)[number]
export const E19_SAND_BGS = ['none', 'blur', 'bw', 'dim'] as const
/** [上色, 下色, 圆点] */
const PALETTES: Record<SandColor, [string, string, string]> = {
  cyan: ['#2BE9FF', '#0A8BFF', '#0A5FD0'],
  pink: ['#FF9AB9', '#FF2D62', '#D10843'],
  green: ['#7CFF5E', '#12C41B', '#078F12'],
  gold: ['#FFE86A', '#FF931F', '#D96A00'],
  white: ['#FFFFFF', '#DDEBFF', '#A9C4EA']
}
const AUTO: SandColor[] = ['cyan', 'pink', 'green']
const BIG_STACK = '"KB Douyin", "KB Heavy SC", "Noto Sans SC", "Microsoft YaHei", sans-serif'
const SMALL_STACK = '"KB Heavy SC", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif'
const SHUTTER = 1 / 20

export type SandCard = {
  lead: string
  back: string
  mid: string
  front: string
  /** 各部分比卡起点晚几秒出 */
  dl?: number
  db?: number
  dm?: number
  df?: number
  color?: SandColor
  bg?: DepthBg
  /** 身前大词出现时推近（默认推） */
  punch: boolean
}
export type SandEvent =
  | { t: number; k: 'card'; card: SandCard }
  | { t: number; k: 'broll'; ids: string[]; words: Array<{ t: string; d?: number }> }
  | { t: number; k: 'cut' | 'host' | 'clear' }

const clip = (x: unknown, n: number): string => Array.from(String(x ?? '').replace(/[^\S\n]+/g, ' ').trim()).slice(0, n).join('')
const num = (x: unknown): number | undefined => {
  const n = Number(x)
  return x !== undefined && x !== '' && Number.isFinite(n) ? Math.max(0, n) : undefined
}

const beatCache = new Map<string, SandEvent[]>()
/** 编排工具写的时间串「秒 {json}」（| 分隔） */
export function parseSandBeats(raw: string): SandEvent[] {
  if (!raw) return []
  const hit = beatCache.get(raw)
  if (hit) return hit
  const out: SandEvent[] = []
  for (const row of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(\{.*\})\s*$/.exec(row)
    if (!m) continue
    let o: Record<string, unknown>
    try {
      o = JSON.parse(m[2]!) as Record<string, unknown>
    } catch {
      continue
    }
    const t = Number(m[1])
    if (o.k === 'card') {
      const card: SandCard = { lead: clip(o.lead, 24), back: clip(o.back, 16), mid: clip(o.mid, 24), front: clip(o.front, 16), punch: o.punch !== 0 && o.punch !== false }
      if (!card.back && !card.front) continue
      for (const key of ['dl', 'db', 'dm', 'df'] as const) {
        const d = num(o[key])
        if (d !== undefined) card[key] = d
      }
      if (E19_SAND_COLORS.includes(o.color as SandColor)) card.color = o.color as SandColor
      if (E19_SAND_BGS.includes(o.bg as DepthBg)) card.bg = o.bg as DepthBg
      out.push({ t, k: 'card', card })
    } else if (o.k === 'broll') {
      const words = Array.isArray(o.words)
        ? (o.words as Array<{ t?: unknown; d?: unknown }>).flatMap((w) => {
          const text = clip(w?.t, 24)
          const d = num(w?.d)
          return text ? [{ t: text, ...(d !== undefined ? { d } : {}) }] : []
        })
        : []
      out.push({ t, k: 'broll', ids: Array.isArray(o.ids) ? o.ids.map(String) : [], words })
    } else if (o.k === 'cut' || o.k === 'host' || o.k === 'clear') out.push({ t, k: o.k })
  }
  out.sort((a, b) => a.t - b.t)
  if (beatCache.size > 24) beatCache.clear()
  beatCache.set(raw, out)
  return out
}

export type SandPlaced = SandCard & { t: number; end: number; index: number; dl: number; db: number; dm: number; df: number; leaves: boolean }
export type SandRoll = { t: number; end: number; ids: string[]; words: Array<{ t: string; d?: number }> }
export type SandSchedule = { cards: SandPlaced[]; rolls: SandRoll[]; cuts: number[] }

/**
 * 每张卡到下一张卡 / cut / broll / clear 为止；没对上原话的部分按固定间隔出。
 * exitLast：最后一张也在片尾退场（面板单独使用时只有一张卡，不这样退场参数就没有作用）。
 */
export function sandSchedule(events: SandEvent[], dur: number, stagger: number, exitLast = false): SandSchedule {
  const cards: SandPlaced[] = []
  const rolls: SandRoll[] = []
  const cuts: number[] = []
  events.forEach((ev, i) => {
    if (ev.k === 'cut') cuts.push(ev.t)
    if (ev.k === 'broll') {
      const next = events.slice(i + 1).find((e) => e.k !== 'clear')
      rolls.push({ t: ev.t, end: next?.t ?? dur, ids: ev.ids, words: ev.words })
    }
    if (ev.k !== 'card') return
    const next = events.slice(i + 1).find((e) => e.k !== 'host')
    const end = next?.t ?? dur
    const c = ev.card
    const room = Math.max(0.2, end - ev.t - 0.35)
    const dl = Math.min(room, c.dl ?? 0)
    const db = Math.min(room, c.db ?? (c.lead ? stagger : 0))
    const dm = Math.min(room, c.dm ?? (c.back ? db + stagger * 4 : 0))
    const df = Math.min(room, c.df ?? (c.mid ? dm + stagger : c.back ? db + stagger * 4.5 : 0))
    cards.push({ ...c, t: ev.t, end, index: cards.length, dl, db, dm, df, leaves: Boolean(next) || exitLast })
  })
  return { cards, rolls, cuts }
}

// ── 外观与版式 ──────────────────────────────────────────────────────

export type SandLook = {
  palette: 'auto' | SandColor | 'custom'
  custom: [string, string, string]
  dots: number
  dotSize: number
  dropRefract: number
  dropShine: number
  dropShadow: number
  ink: string
  bigFamily: string
  bigWeight: number
  smallFamily: string
  smallWeight: number
  backSize: number
  frontSize: number
  leadSize: number
  midSize: number
  backWidth: number
  frontWidth: number
  shadow: number
  cover: number
  backX: number
  backY: number
  frontX: number
  frontY: number
}
export function sandLookOf(v: MotionValues): SandLook {
  const font = (key: string, stack: string, weight: number): { family: string; weight: number } => {
    if (!key) return { family: stack, weight }
    const def = effectFontDef(key)
    return { family: `"${def.family}", ${stack}`, weight: def.weight }
  }
  const big = font(strParam(v, 'bigFont', ''), BIG_STACK, 700)
  const small = font(strParam(v, 'smallFont', ''), SMALL_STACK, 900)
  const palette = strParam(v, 'palette', 'auto')
  return {
    palette: palette === 'custom' || (E19_SAND_COLORS as readonly string[]).includes(palette) ? (palette as SandLook['palette']) : 'auto',
    custom: [strParam(v, 'colorTop', '#2BE9FF'), strParam(v, 'colorBottom', '#0A8BFF'), strParam(v, 'dotColor', '#0A5FD0')],
    dots: numParam(v, 'dots', 0.6),
    dotSize: numParam(v, 'dotSize', 1),
    dropRefract: numParam(v, 'dropRefract', 1),
    dropShine: numParam(v, 'dropShine', 1),
    dropShadow: numParam(v, 'dropShadow', 0.6),
    ink: strParam(v, 'ink', '#FFFFFF'),
    bigFamily: big.family,
    bigWeight: big.weight,
    smallFamily: small.family,
    smallWeight: small.weight,
    backSize: numParam(v, 'backSize', 1),
    frontSize: numParam(v, 'frontSize', 1),
    leadSize: numParam(v, 'leadSize', 1),
    midSize: numParam(v, 'midSize', 1),
    backWidth: numParam(v, 'backWidth', 1),
    frontWidth: numParam(v, 'frontWidth', 1),
    shadow: numParam(v, 'shadow', 0.6),
    cover: numParam(v, 'cover', 0.22),
    backX: numParam(v, 'backX', 0),
    backY: numParam(v, 'backY', 0),
    frontX: numParam(v, 'frontX', 0),
    frontY: numParam(v, 'frontY', 0)
  }
}
const colorOf = (card: { color?: SandColor; index: number }, look: SandLook): [string, string, string] => {
  if (card.color) return PALETTES[card.color]
  if (look.palette === 'custom') return look.custom
  return PALETTES[look.palette === 'auto' ? AUTO[card.index % AUTO.length]! : look.palette]
}
const bigInk = (look: SandLook, colors: [string, string, string], shadow: number): DepthInk => ({
  family: look.bigFamily, weight: look.bigWeight, fill: colors[0], fill2: colors[1], gradient: 'v', dot: colors[2], dots: look.dots, dotSize: look.dotSize,
  dropRefract: look.dropRefract, dropShine: look.dropShine, dropShadow: look.dropShadow, shadow
})
const smallInk = (look: SandLook, shadow: number): DepthInk => ({ family: look.smallFamily, weight: look.smallWeight, fill: look.ink, shadow })

export type SandPiece = { key: 'lead' | 'back' | 'mid' | 'front'; text: string; size: number; ink: DepthInk; x: number; y: number; w: number; h: number }
export type SandLayout = { pieces: SandPiece[]; cover: number; worst: number; faceCx: number; faceCy: number }

/**
 * 一张卡的四个部分放哪（画面像素，x y = 墨迹左上角）。grow = 身后层这张卡里最大会绕脸放大多少；
 * near = 推近后人相对身后字大出多少（遮挡按推近后的样子算，不然推近一下字就认不出了）。
 */
export function layoutSandCard(st: DepthStage, view: DepthView, card: SandPlaced, face: Box, look: SandLook, behind: boolean, grow = 1, near = 1): SandLayout {
  const { W, H, S } = st
  const land = W > H * 1.05
  const f = viewBox(st, view, face)
  const faceCx = f.x + f.w / 2
  // 身后层推近时绕脸放大：引子和大词先留够边，放大后不出画
  const faceCy = f.y + f.h / 2
  const safeTop = faceCy - (faceCy - H * 0.015) / grow
  const safeLeft = faceCx - (faceCx - W * 0.02) / grow
  const safeRight = faceCx + (W * 0.98 - faceCx) / grow
  const colors = colorOf(card, look)
  const pieces: SandPiece[] = []
  let cover = 0
  let worst = 0
  if (card.back) {
    const ink = bigInk(look, colors, look.shadow * 0.75)
    const maxW = W * (land ? 0.64 : 0.92) * look.backWidth
    const sizeAt = (k: number): number => fitInk(card.back, S * 0.27 * look.backSize * k, ink, maxW)
    const leadInk = smallInk(look, look.shadow)
    const leadSize = card.lead ? fitInk(card.lead, S * 0.075 * look.leadSize, leadInk, W * 0.8) : 0
    const lm = card.lead ? inkSize(card.lead, leadSize, leadInk) : null
    const around = (v: number, c: number): number => c + (v - c) * near
    const rows = screenRows(st, view, silAt(st.sil, st.t0 + card.t + 0.4), face)
      .map((r) => ({ y0: around(r.y0, faceCy), y1: around(r.y1, faceCy), l: around(r.l, faceCx), r: around(r.r, faceCx) }))
    const findSpot = (top: number): DepthSpot | null => placeBehind({
      W, H, rows, face: f, cover: behind ? look.cover : 0, cells: cellsOf(card.back), guardTail: true, preferY: f.y - f.h * 0.25, top: Math.max(H * 0.03, top), bottom: H,
      ks: [1, 0.9, 0.8, 0.7, 0.6], size: (k) => inkSize(card.back, sizeAt(k), ink)
    })
    const leftOf = (s: DepthSpot): number => clamp(s.x, safeLeft, Math.max(safeLeft, safeRight - inkSize(card.back, sizeAt(s.k), ink).w))
    let spot = findSpot(safeTop + (lm ? lm.h * 0.74 : 0))
    // 顶着上沿还挡得认不出（横屏头顶地方小）：引子挪到大词左边、和上沿对齐，大词整体抬高
    let beside = false
    if (behind && lm && spot && spot.worst > 0.45) {
      const up = findSpot(safeTop)
      if (up && up.worst < spot.worst - 0.05 && leftOf(up) - lm.w - W * 0.015 >= safeLeft) {
        spot = up
        beside = true
      }
    }
    if (spot) {
      const size = sizeAt(spot.k)
      const m = inkSize(card.back, size, ink)
      const x = leftOf(spot) + look.backX * W
      const y = spot.y + look.backY * H
      cover = spot.cover
      worst = spot.worst
      pieces.push({ key: 'back', text: card.back, size, ink, x, y, w: m.w, h: m.h })
      if (lm) {
        // 引子靠离脸远的那一头，压住大词上沿
        const lx = beside ? x - lm.w - W * 0.015 : x + m.w / 2 >= faceCx ? x + m.w - lm.w - m.w * 0.02 : x + m.w * 0.02
        const ly = beside ? y + m.h * 0.04 : y - lm.h * 0.74
        pieces.push({ key: 'lead', text: card.lead, size: leadSize, ink: leadInk, x: clamp(lx, safeLeft, Math.max(safeLeft, safeRight - lm.w)), y: Math.max(safeTop, ly), w: lm.w, h: lm.h })
      }
    }
  }
  if (card.front || card.mid) {
    const ink = bigInk(look, colors, look.shadow)
    const maxW = W * (land ? 0.6 : 0.92) * look.frontWidth
    const size = card.front ? fitInk(card.front, S * 0.23 * look.frontSize, ink, maxW) : 0
    const m = card.front ? inkSize(card.front, size, ink) : { w: 0, h: S * 0.12 }
    const chin = f.y + f.h * 1.04
    const y = Math.min(Math.max(chin + f.h * 0.12, H * (land ? 0.66 : 0.64)), H * (land ? 0.95 : 0.84) - m.h) + look.frontY * H
    const x = card.front ? clamp(faceCx - m.w / 2 + look.frontX * W, W * 0.02, W * 0.98 - m.w) : faceCx + look.frontX * W
    if (card.front) pieces.push({ key: 'front', text: card.front, size, ink, x, y, w: m.w, h: m.h })
    if (card.mid) {
      const midInk = smallInk(look, look.shadow)
      const ms = fitInk(card.mid, S * 0.07 * look.midSize, midInk, W * 0.8)
      const mm = inkSize(card.mid, ms, midInk)
      const mx = card.front ? x + m.w * 0.02 : x - mm.w / 2
      pieces.push({ key: 'mid', text: card.mid, size: ms, ink: midInk, x: clamp(mx, W * 0.02, W * 0.98 - mm.w), y: card.front ? y - mm.h * 0.72 : y, w: mm.w, h: mm.h })
    }
  }
  return { pieces, cover, worst, faceCx, faceCy: f.y + f.h / 2 }
}

// ── 动画 ────────────────────────────────────────────────────────────

export type SandMotion = { enterSec: number; travel: number; smear: number; exit: 'stretch' | 'fade' | 'cut'; exitSec: number; blink: boolean; tilt: number }
type SandPose = { x: number; y: number; tx: number; ty: number; alpha: number; sx: number; sy: number; rot: number }
/** 一个部分这一刻的位置；null = 还没出或闪掉的那一帧 */
export function sandPose(p: SandPiece, card: SandPlaced, at: number, t: number, m: SandMotion, W: number): SandPose | null {
  if (t < at - 1e-6) return null
  const left = card.end - t
  if (m.blink && card.leaves && m.exit !== 'cut' && left < m.exitSec + 3 / 30 && left >= m.exitSec + 2 / 30) return null
  const big = p.key === 'back' || p.key === 'front'
  const q = clamp01((t - at) / Math.max(0.01, m.enterSec))
  const rest = (1 - q) ** 3
  const trail = q < 1 ? (m.smear * m.travel * 3 * (1 - q) ** 2 * SHUTTER) / Math.max(0.01, m.enterSec) : 0
  let x = p.x
  let y = p.y
  let tx = 0
  let ty = 0
  let alpha = q < 1 ? 0.6 + 0.4 * q : 1
  let sx = 1
  let sy = 1
  if (big) {
    y += m.travel * p.h * 1.1 * rest
    ty = trail * p.h
    sy = 1 + 0.3 * m.smear * rest
  } else {
    x -= m.travel * p.h * 2.4 * rest
    tx = -trail * p.h * 2
  }
  const dir = card.index % 2 ? -1 : 1
  if (card.leaves && m.exit !== 'cut' && left < m.exitSec) {
    const k = clamp01(1 - left / Math.max(0.01, m.exitSec))
    if (m.exit === 'stretch') {
      sx = 1 + 2.6 * k * k
      sy = 1 - 0.32 * k
      tx = -dir * k * W * 0.14
      ty = 0
      x += dir * k * W * 0.05
      alpha *= 1 - k * k * 0.85
    } else alpha *= 1 - k
  }
  const tilt = (m.tilt * Math.PI) / 180
  return { x, y, tx, ty, alpha, sx, sy, rot: big ? (p.key === 'back' ? dir * tilt : -dir * tilt * 0.6) : 0 }
}

function paintPiece(c: Ctx, p: SandPiece, pose: SandPose): DepthSprite | null {
  const sp = depthSprite(p.text, p.size, p.ink)
  if (!sp) return null
  const moving = Math.hypot(pose.tx, pose.ty) > sp.h * 0.06
  const flat = moving ? depthSprite(p.text, p.size, { ...p.ink, shadow: 0 }) : null
  smearSprite(c, sp, flat, pose.x, pose.y, pose.tx, pose.ty, { alpha: pose.alpha, sx: pose.sx, sy: pose.sy, rot: pose.rot })
  return sp
}

// ── 参数 ────────────────────────────────────────────────────────────

const fonts = effectFontOptions().map(([v, l]) => [v, l] as [string, string])
const hidden = (p: MotionParamDef): MotionParamDef => ({ ...p, hidden: true })
const solo = [{ key: 'planned', not: [true] }]
const custom = [{ key: 'palette', is: ['custom'] }]
const dotted = [{ key: 'dots', not: [0] }]
const behindOn = [{ key: 'behindOn', is: [true] }]
const roll = [{ key: 'hasBroll', is: [true] }]
const sweepOn = [{ key: 'sweep', is: [true] }]
// 换镜头只在整片编排里有，单独使用时不显示白闪那几项
const plannedOn = [{ key: 'planned', is: [true] }]
const flashOn = [...plannedOn, { key: 'flash', not: [0] }]
// 推近：编排里默认逐张开；单独使用时倍数大于 1 才推
const punched = [{ key: 'punch', not: [1] }]
export const E19_SAND_PARAMS: MotionParamDef[] = [
  hidden(T('beats', '分段参数（秒和 JSON，以 | 分隔）', '')),
  hidden(T('track', '头的位置（编排工具量好写进来：「秒,x,y,w,h;…」源画面 0–1）', '')),
  hidden(T('sil', '人物轮廓（编排工具按抠像层逐张量好写进来）', '')),
  hidden(R('trackBase', '头位置的时间偏移', 'anim', 0, 36000, 0.01, 0, '秒')),
  hidden(B('planned', '由编排工具生成', 'look', false)),
  hidden(B('hasBroll', '编排里有素材', 'look', false)),
  { ...T('lead', '身后引子', '你的产品'), when: solo },
  { ...T('back', '身后大词', '决定一切'), when: solo },
  { ...T('mid', '身前小字', '做出来的东西'), when: solo },
  { ...T('front', '身前大词', '卖得动'), when: solo },

  Sel('palette', '大词颜色', 'look', 'auto', [['auto', '按卡轮换（蓝 → 粉 → 绿）'], ['cyan', '天蓝'], ['pink', '玫红'], ['green', '荧光绿'], ['gold', '金黄'], ['white', '白'], ['custom', '自定义渐变']]),
  { ...C('colorTop', '大词上端颜色', '#2BE9FF'), when: custom },
  { ...C('colorBottom', '大词下端颜色', '#0A8BFF'), when: custom },
  R('dots', '大词水珠密度（0 = 不要）', 'look', 0, 2, 0.05, 0.6),
  { ...R('dotSize', '水珠大小（倍数）', 'look', 0.4, 2.5, 0.05, 1), when: dotted },
  { ...R('dropRefract', '水珠折射强度', 'look', 0, 2, 0.05, 1), when: dotted },
  { ...R('dropShine', '水珠高光', 'look', 0, 2, 0.05, 1), when: dotted },
  { ...R('dropShadow', '水珠落影', 'look', 0, 1, 0.01, 0.6), when: dotted },
  { ...C('dotColor', '水珠暗部颜色', '#0A5FD0'), when: [...custom, ...dotted] },
  C('ink', '小字颜色', '#FFFFFF'),
  Sel('bigFont', '大词字体', 'look', '', [['', '风格默认（抖音美好体）'], ...fonts]),
  Sel('smallFont', '小字字体', 'look', '', [['', '风格默认（思源黑体 Heavy）'], ...fonts]),
  R('backSize', '身后大词字号（倍数）', 'look', 0.5, 1.6, 0.01, 1),
  R('frontSize', '身前大词字号（倍数）', 'look', 0.5, 1.6, 0.01, 1),
  R('leadSize', '身后引子字号（倍数）', 'look', 0.5, 1.8, 0.01, 1),
  R('midSize', '身前小字字号（倍数）', 'look', 0.5, 1.8, 0.01, 1),
  R('backWidth', '身后大词最宽（倍数）', 'look', 0.5, 1.5, 0.01, 1),
  R('frontWidth', '身前大词最宽（倍数）', 'look', 0.5, 1.5, 0.01, 1),
  R('shadow', '字的柔和投影', 'look', 0, 1, 0.01, 0.6),
  R('tilt', '大词倾斜角度（逐卡左右交替）', 'look', 0, 12, 0.1, 2, '°'),

  B('behindOn', '身后大词放到人身后（要抠像）', 'look', true),
  { ...B('keepMain', '只留人物（去掉抠进来的沙发、家具）', 'look', true), when: behindOn },
  { ...R('cover', '身后大词让人挡住的比例', 'look', 0.05, 0.5, 0.01, 0.22), when: behindOn },
  R('backX', '身后大词左右微调', 'transform', -0.3, 0.3, 0.005, 0),
  R('backY', '身后大词上下微调', 'transform', -0.3, 0.3, 0.005, 0),
  R('frontX', '身前大词左右微调', 'transform', -0.3, 0.3, 0.005, 0),
  R('frontY', '身前大词上下微调', 'transform', -0.25, 0.15, 0.005, 0),
  R('zoom', '基础放大', 'transform', 1, 1.4, 0.01, 1),
  R('settle', '每张卡开头缓缓拉回（放大量）', 'transform', 0, 0.2, 0.005, 0.05),
  R('punch', '重点词推近到（倍数，1 = 不推）', 'transform', 1, 1.4, 0.01, 1.12),
  { ...sec(R('punchSec', '推近用时', 'anim', 0.08, 1, 0.01, 0.3)), when: punched },
  { ...R('punchBlur', '推近时背景虚化（0 = 不虚）', 'look', 0, 1, 0.01, 1), when: [...punched, ...behindOn] },
  { ...R('parallax', '身后大词跟随推拉的比例（越小层次越开）', 'transform', 0, 1, 0.01, 0.35), whenAny: [{ key: 'punch', not: [1] }, { key: 'settle', not: [0] }] },

  sec(R('enterSec', '入场用时', 'anim', 0.05, 0.6, 0.01, 0.17)),
  R('travel', '入场位移（倍数）', 'anim', 0, 2.5, 0.05, 1),
  R('smear', '拖影（0 = 不拖影）', 'anim', 0, 2, 0.05, 1),
  sec(R('stagger', '没对上原话时各部分间隔', 'anim', 0.02, 0.4, 0.01, 0.12)),
  Sel('exit', '退场方式', 'anim', 'stretch', [['stretch', '横向拉成色条'], ['fade', '淡出'], ['cut', '直接切掉']]),
  { ...sec(R('exitSec', '退场用时', 'anim', 0.05, 0.5, 0.01, 0.13)), when: [{ key: 'exit', not: ['cut'] }] },
  { ...B('blink', '退场前闪掉一帧', 'anim', true), when: [{ key: 'exit', not: ['cut'] }] },
  B('sweep', '身后大词扫一道白光', 'look', true),
  { ...C('sweepColor', '扫光颜色', '#FFFFFF'), when: sweepOn },
  { ...sec(R('sweepDelay', '大词出现后几秒扫光', 'anim', 0, 2, 0.05, 0.4)), when: sweepOn },
  { ...sec(R('sweepSec', '扫光用时', 'anim', 0.1, 1, 0.01, 0.4)), when: sweepOn },
  Sel('bg', '整片背景处理', 'look', 'auto', [['auto', '按编排逐张'], ['none', '原样'], ['blur', '一直虚化'], ['bw', '一直黑白'], ['dim', '一直压暗']]),
  { ...R('bgAmount', '背景处理强度', 'look', 0, 1, 0.01, 1), whenAny: [{ key: 'bg', not: ['none', 'auto'] }, { key: 'planned', is: [true] }] },
  { ...R('flash', 'cut 处白色过曝强度（0 = 纯硬切）', 'anim', 0, 1, 0.01, 0.85), when: plannedOn },
  { ...sec(R('flashSec', '过曝衰减时长', 'anim', 0.1, 0.8, 0.01, 0.3)), when: flashOn },
  { ...C('flashColor', '过曝颜色', '#FFFFFF'), when: flashOn },

  { ...Sel('brollFit', 'B-roll 适配', 'image', 'auto', [['auto', '自动'], ['cover', '铺满'], ['contain', '完整显示']]), when: roll },
  { ...R('brollPush', 'B-roll 慢推幅度', 'anim', 0, 0.2, 0.005, 0.04), when: roll },
  { ...R('wordSize', '素材上小字字号（倍数）', 'text', 0.6, 2, 0.01, 1), when: roll },
  { ...R('wordY', '素材上小字高度（画面比例）', 'text', 0.2, 0.85, 0.005, 0.6), when: roll },
  I('img', 'B-roll 素材 1'), I('img2', 'B-roll 素材 2'), I('img3', 'B-roll 素材 3'), I('img4', 'B-roll 素材 4'),

  // 由编排工具写：收没收字幕轨。面板上单独拨它画面不变，只用来决定小字幕那几项显不显示
  hidden(B('subs', '用字卡代替字幕（收走字幕轨）', 'text', true)),
  { ...B('subShow', '底部另加一行小字幕', 'text', false), when: [{ key: 'subs', is: [true] }] },
  { ...R('subSize', '小字幕字号（倍数）', 'text', 0.5, 1.6, 0.01, 0.85), when: [{ key: 'subs', is: [true] }, { key: 'subShow', is: [true] }] },
  { ...R('subY', '小字幕高度（画面比例）', 'text', 0.6, 0.97, 0.005, 0.92), when: [{ key: 'subs', is: [true] }, { key: 'subShow', is: [true] }] }
]
export const E19_SAND_EFFECT: Eb3EffectDef = {
  id: E19_SAND_ID,
  name: '人物叙事 · 夹层大字（整片：人夹在身后彩色大词和胸前大词之间，推近虚化背景）',
  category: 'eb3',
  durationFrames: 600,
  params: E19_SAND_PARAMS
}

// ── 画整片 ──────────────────────────────────────────────────────────

/** 面板单独使用（没有编排）：按文字参数出一张卡 */
function soloEvents(v: MotionValues): SandEvent[] {
  const card: SandCard = { lead: strParam(v, 'lead', '你的产品'), back: strParam(v, 'back', '决定一切'), mid: strParam(v, 'mid', '做出来的东西'), front: strParam(v, 'front', '卖得动'), punch: true }
  return card.back || card.front ? [{ t: 0.1, k: 'card', card }] : []
}
function softWord(c: Ctx, text: string, x: number, y: number, size: number, color: string): void {
  c.save()
  c.font = `900 ${size.toFixed(1)}px ${SMALL_STACK}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.shadowColor = 'rgba(0,0,0,0.6)'
  c.shadowBlur = size * 0.28
  c.shadowOffsetY = size * 0.05
  c.fillText(text, x, y)
  c.restore()
}

export const E19_SAND_PAINTER: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 6)
  const st = depthStage('e19sand', work, c, box, item, v, tools)
  if (!st) return
  const planned = parseSandBeats(strParam(v, 'beats', ''))
  const schedule = sandSchedule(planned.length ? planned : soloEvents(v), dur, numParam(v, 'stagger', 0.12), !planned.length)
  const card = schedule.cards.find((x) => t >= x.t - 1e-6 && t < x.end - 1e-6) ?? (planned.length ? undefined : schedule.cards[0])
  const roll = schedule.rolls.find((r) => t >= r.t - 1e-6 && t < r.end)
  const pic = roll ? ringMaterial(v, tools, { t: roll.t, k: 'broll', ids: roll.ids }) : null
  const look = sandLookOf(v)
  const zoom = numParam(v, 'zoom', 1)
  const settle = numParam(v, 'settle', 0.05)
  const punch = numParam(v, 'punch', 1.12)
  const punchSec = numParam(v, 'punchSec', 0.3)
  const parallax = numParam(v, 'parallax', 0.35)
  // 这一刻的镜头：开头缓缓拉回，身前大词出现时推近
  let ease = 1
  let pushed = 0
  if (card) {
    ease = 1 + settle * (1 - easeOut((t - card.t) / 0.55))
    if (card.punch && punch > 1 && card.front) pushed = easeInOut((t - card.t - card.df) / Math.max(0.05, punchSec))
  }
  const now = zoom * ease * (1 + (punch - 1) * pushed)
  const view = depthView(st, now)

  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'

  if (roll && pic) {
    drawMaterial(c, W, H, pic, strParam(v, 'brollFit', 'auto'), numParam(v, 'brollPush', 0.04) * clamp01((t - roll.t) / Math.max(1, roll.end - roll.t)))
    const step = (roll.end - roll.t) / Math.max(1, roll.words.length)
    let word = ''
    roll.words.forEach((w, j) => {
      if (t - roll.t >= (w.d ?? j * step) - 1e-6) word = w.t
    })
    if (word) softWord(c, word, W / 2, H * numParam(v, 'wordY', 0.6), st.S * 0.064 * numParam(v, 'wordSize', 1), look.ink)
  } else {
    // 背景：整片设定优先，否则按这张卡（推近时只虚背景）
    const forced = strParam(v, 'bg', 'auto')
    const amount = numParam(v, 'bgAmount', 1)
    let mode: DepthBg = forced !== 'auto' ? (forced as DepthBg) : card?.bg ?? 'none'
    let k = forced !== 'auto' ? 1 : card ? easeOut((t - card.t) / 0.25) : 0
    const blur = st.behind ? pushed * numParam(v, 'punchBlur', 1) : 0
    if (forced === 'auto' && (mode === 'none' || mode === 'blur') && blur > (mode === 'blur' ? k : 0)) {
      mode = 'blur'
      k = blur
    }
    depthPlate(c, st, view, mode, k * amount)

    if (card) {
      const behind = boolParam(v, 'behindOn', true) && st.behind
      if (!behind && st.loose) depthPerson(c, st, view)
      const face = depthFace(st, card.t, card.end)
      const ref = depthView(st, zoom)
      // 这张卡里身后层最多放大多少：开头拉回和身前大词推近里大的那个
      const grow = 1 + (Math.max(1 + settle, card.punch && card.front ? punch : 1) - 1) * parallax
      // 推近时人比身后字多放大的那一截
      const near = card.punch && card.front ? punch / (1 + (punch - 1) * parallax) : 1
      const layout = layoutSandCard(st, ref, card, face, look, behind, grow, near)
      const motion: SandMotion = {
        enterSec: numParam(v, 'enterSec', 0.17), travel: numParam(v, 'travel', 1), smear: numParam(v, 'smear', 1),
        exit: strParam(v, 'exit', 'stretch') as SandMotion['exit'], exitSec: numParam(v, 'exitSec', 0.13), blink: boolParam(v, 'blink', true), tilt: numParam(v, 'tilt', 2)
      }
      const at = { lead: card.t + card.dl, back: card.t + card.db, mid: card.t + card.dm, front: card.t + card.df }
      const refBox = viewBox(st, ref, face)
      const nowBox = viewBox(st, view, face)
      const nx = nowBox.x + nowBox.w / 2
      const ny = nowBox.y + nowBox.h / 2
      const rel = now / zoom
      // 身后层绕脸缩放得少一些，和人、背景错开
      const backK = 1 + (rel - 1) * parallax
      const frontK = ease
      const dx = nx - (refBox.x + refBox.w / 2)
      const dy = ny - (refBox.y + refBox.h / 2)
      const paint = (keys: SandPiece['key'][]): void => {
        for (const key of keys) {
          const p = layout.pieces.find((x) => x.key === key)
          if (!p) continue
          const pose = sandPose(p, card, at[key], t, motion, W)
          if (!pose) continue
          const sp = paintPiece(c, p, pose)
          if (sp && key === 'back' && boolParam(v, 'sweep', true)) {
            const u = (t - at.back - numParam(v, 'sweepDelay', 0.4)) / Math.max(0.05, numParam(v, 'sweepSec', 0.4))
            paintShine(c, sp, pose.x, pose.y, strParam(v, 'sweepColor', '#FFFFFF'), u, pose.alpha, { sx: pose.sx, sy: pose.sy, rot: pose.rot })
          }
        }
      }
      c.save()
      c.translate(dx * parallax, dy * parallax)
      withScale(c, layout.faceCx, layout.faceCy, backK, () => paint(['back', 'lead']))
      c.restore()
      if (behind) depthPerson(c, st, view)
      withScale(c, nx, ny, frontK, () => paint(['front', 'mid']))
    } else if (st.behind || st.loose) depthPerson(c, st, view)
  }
  const flashSec = numParam(v, 'flashSec', 0.3)
  for (const cut of schedule.cuts) {
    if (t >= cut && t - cut < flashSec) depthFlash(c, W, H, (t - cut) / Math.max(0.01, flashSec), numParam(v, 'flash', 0.85), strParam(v, 'flashColor', '#FFFFFF'))
  }
  if (boolParam(v, 'subs', true) && boolParam(v, 'subShow', false)) {
    const text = strParam(v, '__sub', '').replace(/\*\*/g, '').replace(/[。，、,.；;：:\s]+$/u, '')
    if (text) {
      let size = st.S * 0.04 * numParam(v, 'subSize', 0.85)
      c.font = `900 ${size.toFixed(1)}px ${SMALL_STACK}`
      const wide = c.measureText(text).width
      if (wide > W * 0.9) size *= (W * 0.9) / wide
      softWord(c, text, W / 2, H * numParam(v, 'subY', 0.92), size, look.ink)
    }
  }
  c.restore()
}

/** 效果窗口缩略图：身后彩色大词、人像、胸前大词 */
export function paintSandThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  if (id !== E19_SAND_ID) return false
  const S = Math.min(w, h)
  c.save()
  c.fillStyle = '#2b3a33'
  c.fillRect(0, 0, w, h)
  const look = sandLookOf({})
  const back = depthSprite('人身后', S * 0.3, bigInk(look, PALETTES.pink, 0.4))
  if (back) putSprite(c, back, w / 2 - back.w / 2, h * 0.16)
  c.fillStyle = '#e2c4a8'
  c.beginPath()
  c.ellipse(w / 2, h * 0.45, S * 0.14, S * 0.18, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#1d1c1e'
  c.beginPath()
  c.ellipse(w / 2, h * 1.08, S * 0.42, S * 0.44, 0, Math.PI, 0)
  c.fill()
  const front = depthSprite('胸前字', S * 0.25, bigInk(look, PALETTES.cyan, 0.7))
  if (front) putSprite(c, front, w / 2 - front.w / 2, h * 0.68)
  c.restore()
  return true
}
