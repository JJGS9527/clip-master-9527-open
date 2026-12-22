/**
 * 律动图文 风格6「手绘讲解台」整片效果 fx-er2-s6 的画法：
 * 点阵纸 → 栏目条 → 主画面（大框 / 小窗，版式之间连续变形）→ 各格内容（入场、停留、出场；都带轻微摇晃）→ 9:16 副栏 → 字幕。
 * 版式几何在 fxHdLayouts.ts，外观在 fxHdFrames.ts，内容画法在 fxHdWords / fxHdCards / fxHdTopics.ts。
 */
import { paintSpeaker } from './hostFraming'
import type { Eb3Painter } from './fxEb3'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { faceRect, frameOf, timeOf } from './fxWgKit'
import { easeInOut, lerpBox, rrPath, type Box } from './fxCleanKit'
import { areaOf, mediaAll } from './fxWcardHost'
import { ANIM_LEN, chars, charsW, clamp01, dots3, fontOf, hdBox, hdLine, hdPaper, hdTheme, hits, mascot, pill, present, prog, sway, wrap, type Ctx, type HdEnv, type Theme } from './fxHdKit'
import { hdGeo, placeLayout, type Geo, type Placed } from './fxHdLayouts'
import { drawFrame, drawPip, type FrameInfo } from './fxHdFrames'
import { hdPlan, hdDemoRows, hdSegments, SLOTS, type Scene, type Seg } from './fxHdPlan'
import { HD_WORD_PAINTERS, type HdItem, type HdPainter } from './fxHdWords'
import { HD_CARD_PAINTERS } from './fxHdCards'
import { HD_TOPIC_PAINTERS } from './fxHdTopics'
import { HD_TOPIC_PAINTERS2 } from './fxHdTopics2'
type Tools = Parameters<Eb3Painter>[5]
export const HD_PAINTERS_ALL: Record<string, HdPainter> = { ...HD_WORD_PAINTERS, ...HD_CARD_PAINTERS, ...HD_TOPIC_PAINTERS, ...HD_TOPIC_PAINTERS2 }
/** 没写入场时按场景轮换，整片不会全是同一种 */
const AUTO_ANIMS = ['A01', 'A03', 'A14', 'A02', 'A05', 'A12', 'A07', 'A09', 'A06', 'A13', 'A17', 'A20', 'A21', 'A23', 'A24', 'A15', 'A10', 'A04', 'A19', 'A08', 'A22', 'A18', 'A16', 'A11']
export function hdEnv(S: number, th: Theme, v: MotionValues, time: number): HdEnv {
  return {
    t: 0, time, S, th, seed: 1,
    lw: S * 0.0058 * numParam(v, 'lineW', 1),
    sh: S * 0.008 * numParam(v, 'shadow', 1),
    r: S * 0.022 * numParam(v, 'corner', 1),
    font: fontOf(strParam(v, 'titleFont', 'marker')),
    body: fontOf(strParam(v, 'bodyFont', 'marker')),
    wob: numParam(v, 'wobble', 1),
    wobSec: numParam(v, 'wobSec', 2.6),
    boil: boolParam(v, 'boil', false),
    hatch: numParam(v, 'hatchGap', 1)
  }
}
/** 口播按脸取景进屏幕（只从口播片段自己的区域取） */
function hostFit(c: Ctx, src: HTMLCanvasElement, area: Box, face: Box, scr: Box, clip: Path2D, zoom: number): void {
  c.save()
  c.clip(clip)
  const small = scr.w < area.w*.45
  paintSpeaker(c, src, area, face, scr, small ? .48 : .4, small ? .64 : .48, zoom, small)
  c.restore()
}
/** 没人画面时的占位（效果面板缩略图 / 审核图） */
function hostDummy(c: Ctx, scr: Box, clip: Path2D): void {
  c.save()
  c.clip(clip)
  c.fillStyle = '#6d6a64'
  c.fillRect(scr.x, scr.y, scr.w, scr.h)
  const s = Math.min(scr.w, scr.h)
  c.fillStyle = '#c9c3b8'
  c.beginPath()
  c.arc(scr.x + scr.w / 2, scr.y + scr.h * 0.42, s * 0.18, 0, Math.PI * 2)
  c.fill()
  c.beginPath()
  c.ellipse(scr.x + scr.w / 2, scr.y + scr.h * 1.02, s * 0.4, s * 0.36, 0, Math.PI, Math.PI * 2)
  c.fill()
  c.restore()
}
const union = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
}
/** 空着的格子并进旁边有内容的格子（并完不能压到主画面和别的格子），版面不留空洞 */
function mergeEmpty(zones: Box[], used: boolean[], host: Box | null): Box[] {
  const out = zones.map((z) => ({ ...z }))
  for (let i = 0; i < zones.length; i++) {
    if (used[i]) continue
    let best = -1
    let area = Infinity
    for (let j = 0; j < zones.length; j++) {
      if (!used[j]) continue
      const u = union(out[j] as Box, zones[i] as Box)
      const blocked = (host && hits(u, host, -2)) || out.some((o, k) => k !== j && k !== i && used[k] && hits(u, o, -2))
      const extra = u.w * u.h - (out[j] as Box).w * (out[j] as Box).h - (zones[i] as Box).w * (zones[i] as Box).h
      if (!blocked && extra < area) {
        area = extra
        best = j
      }
    }
    if (best >= 0 && area < (zones[i] as Box).w * (zones[i] as Box).h * 0.6) out[best] = union(out[best] as Box, zones[i] as Box)
  }
  return out
}
/** 栏目条：●●● | 标题 [小标签]；右边可带「第 N 期」 */
function header(c: Ctx, g: Geo, e: HdEnv, title: string, tag: string, issue: string, a: number): void {
  if (!g.head || !title || a <= 0.01) return
  const h = g.head.h
  const fs = h * 0.46
  const r = h * 0.12
  const tw = charsW(c, chars(title), fs, e.font)
  const tagW = tag ? charsW(c, chars(tag), fs * 0.72, e.font) + fs * 1.1 : 0
  const w = Math.min(g.head.w * (issue ? 0.66 : 0.9), h * 0.4 + r * 8 + h * 0.5 + tw + (tag ? tagW + h * 0.3 : 0) + h * 0.45)
  const b = { x: g.head.x, y: g.head.y, w, h }
  c.save()
  c.globalAlpha *= a
  sway(c, b, e, 91, 0.6)
  hdBox(c, b, e, { fill: e.th.card, r: h * 0.28 })
  const x = dots3(c, b.x + h * 0.32, b.y + h / 2, r, e)
  c.save()
  c.fillStyle = e.th.ink
  c.fillRect(x + h * 0.22, b.y + h * 0.22, Math.max(1.5, e.lw * 0.6), h * 0.56)
  c.restore()
  hdLine(c, title, x + h * 0.5, b.y + h / 2, fs, e, { maxW: b.x + b.w - x - h * 0.7 - (tag ? tagW + h * 0.3 : 0) })
  if (tag) pill(c, tag, b.x + b.w - h * 0.25, b.y + h / 2, fs * 0.72, e.th.yellow, e, 'right', { shadow: 0.3 })
  c.restore()
  if (issue) {
    c.save()
    c.globalAlpha *= a
    const iw = charsW(c, chars(issue), fs * 0.8, e.font) + fs * 1.4
    const ib = { x: g.head.x + g.head.w - iw, y: g.head.y + h * 0.12, w: iw, h: h * 0.76 }
    sway(c, ib, e, 93, 0.6)
    hdBox(c, ib, e, { fill: e.th.yellow, r: ib.h / 2, shadow: 0.6 })
    hdLine(c, issue, ib.x + ib.w / 2, ib.y + ib.h / 2, fs * 0.8, e, { align: 'center' })
    c.restore()
  }
}
/** 字幕：手写字、墨色、不带底条；放不下先缩字（最多缩到 0.72），还不行折两行 */
function caption(c: Ctx, g: Geo, e: HdEnv, raw: string, ts: number, v: MotionValues): void {
  if (!raw.trim()) return
  const font = fontOf(strParam(v, 'subFont', 'marker'))
  let size = g.cap.size
  const full = charsW(c, chars(raw), size, font)
  let lines = [chars(raw)]
  if (full > g.cap.w) {
    if (full * 0.72 <= g.cap.w) size *= g.cap.w / full
    else {
      size *= 0.82
      lines = wrap(c, raw, size, font, g.cap.w, 2)
    }
  }
  const anim = strParam(v, 'subAnim', 'pop')
  const p = clamp01(ts / 0.28)
  const k = anim === 'none' ? 1 : easeInOut(p)
  c.save()
  if (anim === 'fade' || anim === 'pop' || anim === 'rise') c.globalAlpha *= clamp01(p * 1.6)
  if (anim === 'pop') {
    c.translate(g.cap.x, g.cap.y)
    c.scale(0.86 + 0.14 * k, 0.86 + 0.14 * k)
    c.translate(-g.cap.x, -g.cap.y)
  } else if (anim === 'rise') c.translate(0, (1 - k) * size * 0.5)
  const color = strParam(v, 'subColor', '') || e.th.ink
  const hot = strParam(v, 'subHot', '') || e.th.red
  const lh = size * 1.22
  lines.forEach((l, i) => {
    const y = g.cap.y + (i - (lines.length - 1) / 2) * lh
    const shown = anim === 'type' ? l.slice(0, Math.ceil(l.length * clamp01(ts / Math.max(0.3, l.length * 0.06)))) : l
    hdLine(c, shown, anim === 'type' ? g.cap.x - charsW(c, l, size, font) / 2 : g.cap.x, y, size, { ...e, font }, { align: anim === 'type' ? 'left' : 'center', color, hot })
  })
  c.restore()
}
const MEDIA_IDS = new Set(['D02', 'D14', 'D25', 'D26', 'X17'])
const ORD = new WeakMap<Scene[], Map<Scene, number>>()
/** 这一场之前用过几个素材位（素材起点对不上时按顺序取） */
function ordinal(scenes: Scene[], s: Scene): number {
  let m = ORD.get(scenes)
  if (!m) {
    m = new Map()
    let n = 0
    for (const x of scenes) {
      m.set(x, n)
      n += Object.values(x.items).filter((it) => it && MEDIA_IDS.has(it.id)).length
    }
    ORD.set(scenes, m)
  }
  return m.get(s) ?? 0
}
function demoScenes(v: MotionValues, dur: number): Scene[] {
  const one = (id: string, title: string, items: string): HdItem | undefined =>
    /^[DKX]\d\d$/.test(id) ? { id, title, items: items.split(/[；;]/).map((s) => s.trim()).filter(Boolean), note: '', value: '', tag: '', mood: '', anim: '', out: '' } : undefined
  const main = one(strParam(v, 'demoMain', 'D03'), strParam(v, 'demoTitle', ''), strParam(v, 'demoItems', ''))
  const side = one(strParam(v, 'demoSide', 'K02'), '', '')
  const items = { ...(main ? { main } : {}), ...(side ? { side } : {}) }
  return hdDemoRows(v, dur).map(row => ({ ...row, items }))
}
type Run = { c: Ctx; g: Geo; e: HdEnv; v: MotionValues; tools: Tools; t: number; dur: number; scenes: Scene[] }
function drawItems(r: Run, seg: Seg, P: Placed, moved: boolean): void {
  const { c, g, e, v, t } = r
  const sc = seg.scene
  const zones = P.zones
  const used = zones.map(() => false)
  const lowUsed = P.lowZones.map(() => false)
  const jobs: Array<{ it: HdItem; box: Box; order: number; avoid: Box | null }> = []
  const plain = SLOTS.filter((s) => s !== 'low' && sc?.items[s])
  plain.forEach((s, order) => {
    const it = sc?.items[s] as HdItem
    const zi = used.findIndex((u) => !u)
    if (zi >= 0) {
      used[zi] = true
      jobs.push({ it, box: zones[zi] as Box, order, avoid: null })
    } else {
      const li = lowUsed.findIndex((u) => !u)
      if (li >= 0) {
        lowUsed[li] = true
        jobs.push({ it, box: P.lowZones[li] as Box, order, avoid: null })
      }
    }
  })
  const low = sc?.items.low
  if (low) {
    const li = lowUsed.findIndex((u) => !u)
    const zi = used.findIndex((u) => !u)
    if (li >= 0) {
      lowUsed[li] = true
      jobs.push({ it: low, box: P.lowZones[li] as Box, order: plain.length, avoid: null })
    } else if (zi >= 0) {
      used[zi] = true
      jobs.push({ it: low, box: zones[zi] as Box, order: plain.length, avoid: null })
    }
  }
  const merged = mergeEmpty(zones, used, P.host)
  for (const j of jobs) {
    const zi = zones.indexOf(j.box)
    if (zi >= 0) j.box = merged[zi] as Box
  }
  // 中央环绕：关键词绕着小窗排满整个版面，别的格子只能去 9:16 副栏，不进版面（不然压到环上的词）
  const ring = P.ring && P.host ? jobs.find((j) => j.order === 0 && j.it.id.startsWith('K')) : undefined
  if (ring) {
    ring.box = g.body
    ring.avoid = P.host
    for (let i = jobs.length - 1; i >= 0; i--) {
      const j = jobs[i] as (typeof jobs)[number]
      if (j !== ring && !P.lowZones.includes(j.box)) jobs.splice(i, 1)
    }
  }
  const gap = numParam(v, 'gapIn', 0.22)
  const morph = numParam(v, 'morph', 0.5)
  const inSec = numParam(v, 'inSec', 0.45)
  const outSec = numParam(v, 'outSec', 0.3)
  for (const j of jobs) {
    const paint = HD_PAINTERS_ALL[j.it.id]
    if (!paint || !sc) continue
    const delay = 0.12 + j.order * gap + (moved ? morph * 0.35 : 0)
    const te = t - seg.t - delay
    const def = strParam(v, 'anim', 'auto')
    const anim = j.it.anim || (def === 'auto' ? (AUTO_ANIMS[(seg.idx * 3 + j.order) % AUTO_ANIMS.length] as string) : def)
    const p = te / Math.max(0.05, inSec * (ANIM_LEN[anim] ?? 1))
    const q = seg.end < r.dur - 0.05 && outSec > 0 ? prog(t, seg.end - outSec, outSec) : 0
    const seed = seg.idx * 7 + j.order * 3 + 1
    const env: HdEnv = { ...e, t: te, seed }
    const pics = mediaAll(v, sc.t, j.it.media, 2, r.tools, ordinal(r.scenes, sc))
    present(c, j.box, env, { anim, p, out: j.it.out || strParam(v, 'outAnim', 'fade'), q, seed }, () => paint(c, j.box, j.it, env, { avoid: j.avoid, pics }))
  }
  // 9:16 副栏空着：放场记板小人（可关）
  const li = lowUsed.findIndex((u) => !u)
  const fill = strParam(v, 'lowFill', 'mascot')
  if (li >= 0 && fill === 'mascot') {
    const lb = P.lowZones[li] as Box
    const mb = { x: lb.x + lb.w / 2 - lb.h * 0.45, y: lb.y, w: lb.h * 0.9, h: lb.h }
    const moods = ['confused', 'happy', 'think', 'wow', 'cheer']
    const mood = strParam(v, 'mood', 'auto')
    c.save()
    sway(c, mb, e, 77, 1)
    mascot(c, mb, { ...e, seed: 55 }, mood === 'auto' ? (moods[Math.max(0, seg.idx) % moods.length] as string) : mood)
    c.restore()
  }
}
export const paintHandWhole: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 5)
  const plan = hdPlan(v)
  const state: Record<string, string> = {}
  for (const l of plan.looks) {
    if (l.t > t) break
    Object.assign(state, l.set)
  }
  const th = hdTheme(state.paper || strParam(v, 'paper', 'dot'), state.accent || strParam(v, 'accent', 'warm'))
  const mg = boolParam(v, 'mg', false)
  const scenes = plan.scenes.length ? plan.scenes : demoScenes(v, dur)
  const segs = hdSegments(scenes, dur, numParam(v, 'hold', 6), mg)
  const after = segs.findIndex((s) => s.t > t + 1e-6)
  const ci = Math.max(0, (after < 0 ? segs.length : after) - 1)
  const cur = segs[ci] as Seg
  const prev = segs[ci - 1]
  const hd = plan.heads.filter((h) => h.t <= t).at(-1)
  const headTitle = hd ? hd.title : strParam(v, 'headTitle', '')
  const headTag = hd ? hd.tag : strParam(v, 'headTag', '')
  const g = hdGeo(W, H, { head: Boolean(headTitle), capY: numParam(v, 'capY', 0.667), capYB: numParam(v, 'capYB', 0.91), capSize: numParam(v, 'capSize', 1) })
  const e = hdEnv(S, th, v, t)
  const host = mg ? null : tools.snapshot('er2-hand', work)
  const area = areaOf(box, W, H)
  const face = faceRect(item, box)
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  hdPaper(c, W, H, th, t, numParam(v, 'dotGap', 1), numParam(v, 'drift', 0))
  header(c, g, e, headTitle, headTag, strParam(v, 'issue', ''), hd ? prog(t, hd.t, 0.35) : 1)
  const layOf = (s: Seg): string => (s.scene ? s.scene.lay : mg ? 'M1' : 'T0')
  const P1 = placeLayout(layOf(cur), g, mg)
  const P0 = prev ? placeLayout(layOf(prev), g, mg) : P1
  const morph = numParam(v, 'morph', 0.5)
  const k = prev ? easeInOut(prog(t - cur.t, 0, morph)) : 1
  const lookOf = (P: Placed, s: Seg | undefined): string => {
    const over = s?.scene?.look ?? ''
    const base = strParam(v, P.kind === 'pip' ? 'pipLook' : 'frameLook', 'auto')
    return over || (base !== 'auto' ? base : P.look)
  }
  const info: FrameInfo = {
    label: strParam(v, 'frameLabel', '预览'), caption: strParam(v, 'caption', ''), rec: boolParam(v, 'rec', true), tc: boolParam(v, 'tc', true),
    tape: boolParam(v, 'tape', true), ring: strParam(v, 'ringColor', ''), name: strParam(v, 'hostName', '主讲')
  }
  const baseZoom = numParam(v, 'hostZoom', 1)
  const hb0 = P0.host
  const hb1 = P1.host
  if (hb0 || hb1) {
    const b = lerpBox(hb0 ?? (hb1 as Box), hb1 ?? (hb0 as Box), k)
    const l0 = lookOf(P0, prev)
    const l1 = lookOf(P1, cur)
    const paint = (look: string, kind: Placed['kind'], a: number): void => {
      if (a <= 0.01) return
      c.save()
      c.globalAlpha *= a
      const pip = kind === 'pip'
      const zoom = pip ? baseZoom : baseZoom * (1 + 0.025 * (0.5 - 0.5 * Math.cos(t * 0.35)))
      const draw = (scr: Box, clip: Path2D): void => (host ? hostFit(c, host, area, face, scr, clip, zoom) : hostDummy(c, scr, clip))
      if (!pip) sway(c, b, e, 7, 1)
      if (pip) drawPip(c, look, b, { ...e, seed: 17 }, draw, info)
      else drawFrame(c, look, b, { ...e, seed: 13 }, draw, info)
      c.restore()
    }
    const a0 = hb0 ? 1 : 0
    const a1 = hb1 ? 1 : 0
    if (k >= 1 || (l0 === l1 && P0.kind === P1.kind && hb0 && hb1)) paint(l1, P1.kind, k >= 1 ? a1 : 1)
    else {
      paint(l0, P0.kind, a0 * (1 - k))
      paint(l1, P1.kind, a1 * k)
    }
  }
  const run: Run = { c, g, e, v, tools, t, dur, scenes }
  drawItems(run, cur, P1, Boolean(prev && (hb0 || hb1) && P0.id !== P1.id))
  const sub = boolParam(v, 'subs', true) ? strParam(v, '__sub', '') : ''
  caption(c, g, e, sub || strParam(v, 'sampleSub', ''), sub ? numParam(v, '__subT', 1) : 1, v)
  c.restore()
}
/** 效果面板缩略图：P01 版式 + 一张横条对比卡 + 副栏小人 */
export function paintHandThumbInto(c: Ctx, W: number, H: number): void {
  const S = Math.min(W, H)
  const th = hdTheme('dot', 'warm')
  const v: MotionValues = { wobble: 0 }
  const e = hdEnv(S, th, v, 2)
  hdPaper(c, W, H, th, 0)
  const g = hdGeo(W, H, { head: true })
  header(c, g, e, '卡在哪', '难点', '', 1)
  const P = placeLayout('P01', g, false)
  if (P.host) drawPip(c, 'o01', P.host, e, (scr, clip) => hostDummy(c, scr, clip), { label: '', caption: '', rec: false, tc: false, tape: false, ring: '', name: '' })
  const z = P.zones[0]
  if (z) HD_CARD_PAINTERS.D03?.(c, z, { id: 'D03', title: '', items: [], note: '', value: '', tag: '', mood: '', anim: '', out: '' }, { ...e, t: 3 }, { avoid: null, pics: [] })
  void rrPath
}
