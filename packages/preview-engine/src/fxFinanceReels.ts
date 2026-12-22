import { FINANCE_BY_ID, FINANCE_CARDS, FINANCE_LAYOUTS } from '@kb/project-schema'
import { boolParam, strParam } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, Sel, T, faceRect, frameOf, isMatted, timeOf } from './fxWgKit'
import { hostInto, lerpBox, rrPath, type Box } from './fxCleanKit'
import {
  FINANCE_PALETTES,
  financeAccent,
  financeBoxes,
  financeCard,
  financeStage,
  type FinanceContent
} from './financeReelsScene'
import { financeType } from './financeReelsPlot'

const whole = 'fx-er2-s4'
const layoutPrefix = 'fx-er2-finance-'
const layoutOptions = FINANCE_LAYOUTS.map(([id, name]): [string, string] => [id, name])
const cardOptions = FINANCE_CARDS.map(([id, name]): [string, string] => [id, name])
const layoutIds = new Set(layoutOptions.map(([id]) => id))
type Cue = FinanceContent & { t: number; id: string }
function parseCues(raw: string, mode: 'card' | 'layout'): Cue[] {
  const key = mode + raw
  const cached = cueCache.get(key)
  if (cached) return cached
  const cues: Cue[] = []
  for (const row of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(.+)$/.exec(row)
    if (!m) continue
    if (mode === 'layout') {
      if (layoutIds.has(m[2].trim())) cues.push({ t: Number(m[1]), id: m[2].trim() })
      continue
    }
    try {
      const obj = JSON.parse(m[2])
      if (!obj || !FINANCE_BY_ID.has(obj.id)) continue
      const field = (key: string) => (typeof obj[key] === 'string' ? obj[key] : '')
      cues.push({
        t: Number(m[1]),
        id: obj.id,
        title: field('title'),
        series: field('series'),
        source: field('source')
      })
    } catch {
      continue
    }
  }
  cues.sort((a, b) => a.t - b.t)
  if (cueCache.size >= 32) cueCache.delete(cueCache.keys().next().value!)
  cueCache.set(key, cues)
  return cues
}
const cueCache = new Map<string, Cue[]>()
const common = [
  Sel('card', '金融动效', 'look', 'price', cardOptions),
  Sel('palette', '金属色', 'look', 'mint', FINANCE_PALETTES),
  T('title', '卡片标题', ''),
  T('series', '数据（标签=数值；多项用分号）', ''),
  T('source', '数据来源', ''),
  B('showCard', '显示金融卡片', 'look', true)
]
export const FINANCE_EFFECTS: Eb3EffectDef[] = [
  {
    id: whole,
    name: '律动图文 · 财经 Reels 3D（整片）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      Sel('layout', '人物排版', 'look', 'stage', layoutOptions),
      ...common,
      T('beats', '金融卡片编排', ''),
      T('layouts', '人物排版编排', ''),
      B('mg', '纯配音', 'look', false),
      B('subs', '显示时间线字幕', 'look', true)
    ]
  },
  ...layoutOptions.map(
    ([id, name]): Eb3EffectDef => ({
      id: layoutPrefix + id,
      name: '财经 Reels 3D · ' + name,
      category: 'eb3',
      durationFrames: 150,
      params: [...common]
    })
  )
]
export const FINANCE_EFFECT_IDS = new Set(FINANCE_EFFECTS.map((d) => d.id))
function hostPath(c: CanvasRenderingContext2D, b: Box, frame: string) {
  if (frame === 'arch') {
    const r = Math.min(b.w / 2, b.h * 0.5)
    c.beginPath()
    c.roundRect(b.x, b.y, b.w, b.h, [r, r, r * 0.14, r * 0.14])
  } else
    rrPath(
      c,
      b.x,
      b.y,
      b.w,
      b.h,
      frame === 'round' ? b.w * 0.5 : Math.min(b.w, b.h) * (frame === 'screen' ? 0.018 : 0.09)
    )
}

const paint: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H, S } = frameOf(work),
    t = timeOf(item),
    full = item.id === whole
  const layouts = full ? parseCues(strParam(v, 'layouts'), 'layout') : []
  const active = layouts.filter((cue) => cue.t <= t)
  const base = full ? strParam(v, 'layout', 'stage') : item.id.slice(layoutPrefix.length)
  const here = active.at(-1)
  const target = financeBoxes(here?.id ?? base, W, H)
  if (here && t - here.t < 0.5) {
    const prev = financeBoxes(active.at(-2)?.id ?? base, W, H)
    const k = 1 - (1 - (t - here.t) / 0.5) ** 3
    target.host = lerpBox(prev.host, target.host, k)
    target.card = lerpBox(prev.card, target.card, k)
  }
  const accent = financeAccent(strParam(v, 'palette'))
  const voiceOnly = full && boolParam(v, 'mg', false)
  const snap = voiceOnly ? null : tools.snapshot('finance-reels-source', work)
  const cut = Boolean(snap && target.frame === 'cut' && isMatted(work, c, box, item))
  const face = faceRect(item, box, cut ? snap : null)
  const beats = full ? parseCues(strParam(v, 'beats'), 'card') : []
  const cue = beats.filter((row) => row.t <= t).at(-1)
  const card = FINANCE_BY_ID.get(cue?.id ?? strParam(v, 'card', 'price')) ?? FINANCE_CARDS[0]
  const content = cue ?? {
    title: strParam(v, 'title'),
    series: strParam(v, 'series') || undefined,
    source: strParam(v, 'source')
  }
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  financeStage(c, W, H, t, accent)
  if (boolParam(v, 'showCard', true) && (cue || !beats.length)) {
    const bounds = voiceOnly ? { x: W * 0.07, y: H * 0.14, w: W * 0.86, h: H * 0.65 } : target.card
    financeCard(c, card, content, bounds, t - (cue?.t ?? 0), accent)
  }
  if (snap) {
    const b = target.host
    c.save()
    if (!cut) {
      hostPath(c, b, target.frame)
      c.fillStyle = '#263c48'
      c.shadowColor = '#030d16aa'
      c.shadowBlur = S * 0.018
      c.shadowOffsetY = S * 0.01
      c.fill()
      c.shadowColor = 'transparent'
      c.strokeStyle = accent + 'ab'
      c.lineWidth = S * 0.005
      c.stroke()
      c.clip()
    }
    hostInto(c, snap, W, H, face, b, { faceFrac: cut ? 0.3 : 0.43, fy: cut ? 0.31 : 0.42 })
    c.restore()
  }
  const sub = full && boolParam(v, 'subs', true) ? strParam(v, '__sub') : ''
  if (sub) {
    const y = H * 0.925
    rrPath(c, W * 0.075, y - S * 0.037, W * 0.85, S * 0.074, S * 0.026)
    c.fillStyle = '#0b141ee8'
    c.fill()
    financeType(c, sub, W / 2, y, W * 0.79, S * 0.043, '#f3fbfb', 'center', 650)
  }
  c.restore()
}
export const FINANCE_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(
  FINANCE_EFFECTS.map((def) => [def.id, paint])
)
export function paintFinanceThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number) {
  if (!FINANCE_EFFECT_IDS.has(id)) return false
  const b = financeBoxes(id === whole ? 'stage' : id.slice(layoutPrefix.length), w, h)
  const accent = financeAccent('mint')
  c.save()
  financeStage(c, w, h, 1.5, accent)
  financeCard(c, FINANCE_CARDS[id === whole ? 5 : 0], {}, b.card, 2, accent)
  const host = b.host,
    r = Math.min(host.w, host.h)
  c.save()
  hostPath(c, host, b.frame)
  c.clip()
  if (b.frame !== 'cut') {
    c.fillStyle = '#456071'
    c.fillRect(host.x, host.y, host.w, host.h)
  }
  c.fillStyle = '#bdcfd5'
  c.beginPath()
  c.ellipse(host.x + host.w * 0.5, host.y + host.h * 0.34, r * 0.15, r * 0.19, 0, 0, 2 * Math.PI)
  c.fill()
  c.beginPath()
  c.ellipse(host.x + host.w * 0.5, host.y + host.h * 0.85, r * 0.38, host.h * 0.35, 0, 0, 2 * Math.PI)
  c.fill()
  c.restore()
  c.restore()
  return true
}
