/**
 * 人像排版 风格24–28「跟头口播」整片效果（fx-e2t-s24 … fx-e2t-s28）：一条效果条盖住整段口播。
 *
 * 五种风格共用的机制（用户 2026-12-09 定的硬规则）：
 * - 主画面始终整屏。按头跟踪（编排工具隔 0.4 秒量一次头，写进 track）做丝滑的小幅晃动和跟随，
 *   缩放保证源画面一直盖满画面，任何时候都看不到画面外；关键词入场时主画面跟着小幅推一下（pulse）；
 * - 关键词只有两种位置：人后、头顶（抠像时被头挡住一点 overlap），或头的左右两侧；
 * - MG 两种：透明叠在主画面上（#back 头后 / #top 头顶 / #under 字幕下方），或 #full 全屏；
 * - B-roll 直接全屏；全屏的进出只有硬切、推入（上下左右）、甩镜；
 * - 字幕在胸前（按全片头的位置算一次，不跟着晃），字幕排版每种风格 20 种，一条片子用一种（subLook）。
 *
 * 编排时间串 plan（换行或 | 分隔）：
 *   「秒 K 摆法[@动画][#L|#R][~停多久] 词/词」关键词
 *   「秒 G 演示[@动画][#back|#top|#under|#full][^转场][~停多久] 字段/字段」MG
 *   「秒 B auto|素材位[^转场][~停多久] 图注」全屏 B-roll
 * 同一时刻只有一个关键词或叠加 MG（后一个出来前一个收掉）；全屏的那几秒不出主画面包装。
 */
import { E2T_CATALOG, type E2tStyleCatalog } from '@kb/project-schema'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { originalFrame } from './fxEb3'
import { effectFontOptions } from './effectFonts'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { faceRect, pictOf, timeOf, type FxItem } from './fxWgKit'
import { clamp, Ez, txt, type Box, type Ctx } from './fxE10HalfKit'
import { contentRect } from './hostFraming'
import type { E2tStyleMod, Env, G, KwFn, Pict } from './fxE2tTypes'
import { POP } from './fxE2tPop'
import { NEON } from './fxE2tNeon'
import { LAB } from './fxE2tLab'
import { COVER } from './fxE2tCover'
import { HABIT } from './fxE2tHabit'

const MODS: Record<number, E2tStyleMod> = { 24: POP, 25: NEON, 26: LAB, 27: COVER, 28: HABIT }
export const e2tEffectId = (n: number): string => `fx-e2t-s${n}`
export const E2T_IDS: ReadonlySet<string> = new Set(E2T_CATALOG.map((s) => e2tEffectId(s.number)))
const SLOTS = 24
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')
const TRANS = ['cut', 'pushL', 'pushR', 'pushU', 'pushD', 'whip', 'whipV'] as const

// 加载时自检：目录里的每个 id 都有画法
for (const cat of E2T_CATALOG) {
  const m = MODS[cat.number]
  if (!m) throw new Error(`fx-e2t：风格 ${cat.number} 没有画法`)
  const miss = [
    ...cat.keywords.filter(([id]) => !m.kws[id]).map(([id]) => `关键词 ${id}`),
    ...cat.subs.filter(([id]) => !m.subs[id]).map(([id]) => `字幕 ${id}`),
    ...cat.mgs.filter(([id]) => !m.mgs[id]).map(([id]) => `MG ${id}`),
    ...cat.anims.filter(([id]) => !m.anims[id]).map(([id]) => `动画 ${id}`)
  ]
  if (miss.length) throw new Error(`fx-e2t-s${cat.number} 缺画法：${miss.join('、')}`)
}

// ── 参数 ─────────────────────────────────────────────────────────────

const num = (key: string, label: string, def: number, min: number, max: number, step: number, unit?: string, group: MotionParamDef['group'] = 'look'): MotionParamDef => ({ key, label, type: 'range', group, default: def, min, max, step, ...(unit ? { unit } : {}) })
const sel = (key: string, label: string, def: string, options: ReadonlyArray<readonly [string, string]>, group: MotionParamDef['group'] = 'look'): MotionParamDef => ({ key, label, type: 'select', group, default: def, options: options.map(([value, l]) => ({ value, label: l })) })
const subOn = [{ key: 'subs', is: [true] }]
const shakeOn = [{ key: 'shake', not: [0] }]
const pulseOn = [{ key: 'pulse', not: [0] }]
const TRANS_NAMES: ReadonlyArray<readonly [string, string]> = [['cut', '硬切'], ['pushL', '向左推入'], ['pushR', '向右推入'], ['pushU', '向上推入'], ['pushD', '向下推入'], ['whip', '横向甩镜'], ['whipV', '竖向甩镜']]

function paramsOf(cat: E2tStyleCatalog, m: E2tStyleMod): MotionParamDef[] {
  const fonts = effectFontOptions()
  return [
    { key: 'plan', label: '编排（「秒 K 摆法 词/词」「秒 G 演示#back|#top|#under|#full 字段/字段」「秒 B auto 图注」，换行或 | 分隔）', type: 'text', group: 'text', default: '' },
    { key: 'track', label: '头的位置（编排工具量好写进来：「秒,x,y,w,h;…」源画面 0–1）', type: 'text', group: 'text', default: '' },
    num('trackBase', '头位置的时间偏移（这条效果从整段第几秒开始）', 0, 0, 36000, 0.01, '秒', 'anim'),
    ...m.params,
    sel('subLook', '字幕排版（一条片子用一种）', cat.defaultSub, cat.subs, 'text'),
    sel('anim', '默认入场动画', cat.defaultAnim, cat.anims, 'anim'),
    sel('trans', '全屏进出的默认转场', cat.defaultTrans, TRANS_NAMES, 'anim'),
    num('transSec', '转场时长', 0.4, 0.12, 1, 0.01, '秒', 'anim'),
    num('inSec', '入场时长', 0.42, 0.1, 1.5, 0.01, '秒', 'anim'),
    num('outSec', '退场时长', 0.22, 0.05, 1, 0.01, '秒', 'anim'),
    num('zoomBase', '主画面基础放大（给晃动留余量）', 1.1, 1, 1.5, 0.005),
    num('follow', '跟头程度（0 = 不跟，1 = 头一直在构图点上）', 0.35, 0, 1, 0.01, undefined, 'anim'),
    num('smoothSec', '跟头平滑时长（越大越稳）', 0.9, 0.2, 3, 0.05, '秒', 'anim'),
    num('shake', '手持晃动幅度（0 = 不晃）', 1, 0, 3, 0.05, undefined, 'anim'),
    { ...num('shakePeriod', '晃动周期', 7, 2, 20, 0.5, '秒', 'anim'), when: shakeOn },
    { ...num('roll', '晃动带的轻微倾斜', 0.25, 0, 1.5, 0.01, '°', 'anim'), when: shakeOn },
    num('pulse', '关键词入场时主画面推近幅度（0 = 不推）', 0.045, 0, 0.15, 0.002, undefined, 'anim'),
    { ...num('pulseSec', '推近后回落时长', 0.9, 0.2, 3, 0.05, '秒', 'anim'), when: pulseOn },
    num('overlap', '人后大字被头挡住多少（字高比例，抠像时才有；拆到头两边时是塞进头后多少）', 0.25, 0, 0.6, 0.01),
    num('compY', '头在画面里的构图高度', 0.36, 0.2, 0.55, 0.005),
    { key: 'subs', label: '效果自己画字幕（收字幕轨的字）', type: 'toggle', group: 'text', default: true },
    { key: 'subKeys', label: '字幕里要强调的词（/ 分隔；不填时自动挑数字）', type: 'text', group: 'text', default: '', when: subOn },
    { ...sel('subFont', '字幕字体', m.sub.font, fonts, 'text'), when: subOn },
    { key: 'subColor', label: '字幕颜色', type: 'color', group: 'look', default: m.sub.color, when: subOn },
    { key: 'subStroke', label: '字幕描边 / 衬底颜色', type: 'color', group: 'look', default: m.sub.stroke, when: subOn },
    { ...num('subSize', '字幕字号倍数', 1, 0.6, 1.6, 0.01, undefined, 'text'), when: subOn },
    { ...num('subY', '字幕高度（画面比例，0 = 自动放在胸前）', 0, 0, 0.92, 0.002, undefined, 'text'), when: subOn },
    ...Array.from({ length: SLOTS }, (_, k): MotionParamDef => ({ key: slotKey(k), label: `素材位 ${k + 1}（从时间线上收）`, type: 'image', group: 'image', default: '' }))
  ]
}

export const E2T_ASSETS: EffectAssetDef[] = E2T_CATALOG.map((cat) => ({
  id: e2tEffectId(cat.number),
  name: `跟头口播 · 风格${cat.number} ${cat.name}（整片：跟头运镜、关键词 ${cat.keywords.length} 种摆法、字幕排版 ${cat.subs.length} 种、MG ${cat.mgs.length} 种、入场 ${cat.anims.length} 种）`,
  category: 'editor2track',
  durationFrames: 600,
  params: paramsOf(cat, MODS[cat.number] as E2tStyleMod)
}))

// ── 编排时间串 ───────────────────────────────────────────────────────

type Op = 'K' | 'G' | 'B'
type Row = { t: number; op: Op; kind: string; anim: string; pos: string; trans: string; dur: number | null; data: string[]; idx: number }
function parsePlan(src: string): Row[] {
  const rows: Row[] = []
  src.split(/\n|\|/).forEach((ln, idx) => {
    const m = /^\s*(\d+(?:\.\d+)?)\s+([KGB])\b\s*(\S*)\s*(.*)$/.exec(ln)
    if (!m) return
    const spec = m[3] as string
    const kind = /^([A-Za-z0-9_-]+)/.exec(spec)?.[1] ?? ''
    const anim = /@([A-Za-z0-9_-]+)/.exec(spec)?.[1] ?? ''
    const pos = /#([A-Za-z]+)/.exec(spec)?.[1] ?? ''
    const trans = /\^([A-Za-z]+)/.exec(spec)?.[1] ?? ''
    const dm = /~(\d+(?:\.\d+)?)/.exec(spec)
    const rest = (m[4] as string).trim()
    rows.push({ t: parseFloat(m[1] as string), op: m[2] as Op, kind, anim, pos, trans, dur: dm ? parseFloat(dm[1] as string) : null, data: rest ? rest.split('/').map((s) => s.trim()) : [], idx })
  })
  return rows.sort((a, b) => a.t - b.t || a.idx - b.idx)
}
type El = { row: Row; t0: number; t1: number; full: boolean; seq: number }
/** 排程：全屏（B、G#full）之间、叠加包装（K、G 叠加）之间各自后一个出来时前一个收掉；全屏那几秒包装不出 */
function schedule(rows: Row[], dur: number): El[] {
  const els: El[] = rows.map((r, seq) => {
    const full = r.op === 'B' || (r.op === 'G' && r.pos === 'full')
    const def = r.op === 'K' ? 3.2 : r.op === 'G' ? 4.2 : 3.6
    return { row: r, t0: r.t, t1: Math.min(dur, r.t + (r.dur ?? def)), full, seq }
  })
  for (let i = 0; i < els.length; i += 1) {
    const e = els[i] as El
    for (let j = i + 1; j < els.length; j += 1) {
      const n = els[j] as El
      if (n.full === e.full && n.t0 < e.t1) {
        e.t1 = Math.max(e.t0 + 0.2, n.t0)
        break
      }
    }
  }
  return els.filter((e) => e.t1 - e.t0 >= 0.2)
}

// ── 头的位置 ─────────────────────────────────────────────────────────

type Sample = { t: number; x: number; y: number; w: number; h: number }
const trackCache = new Map<string, Sample[]>()
import { dropTrackOutliers } from './trackKit'
function parseTrack(s: string): Sample[] {
  let hit = trackCache.get(s)
  if (hit) return hit
  hit = s
    .split(';')
    .map((p) => p.split(',').map(Number))
    .filter((a) => a.length === 5 && a.every(Number.isFinite) && (a[3] as number) > 0.005)
    .map(([t, x, y, w, h]) => ({ t: t as number, x: x as number, y: y as number, w: w as number, h: h as number }))
    .sort((a, b) => a.t - b.t)
  hit = dropTrackOutliers(hit)
  if (trackCache.size > 30) trackCache.clear()
  trackCache.set(s, hit)
  return hit
}
/** 平滑后的头（源画面 0–1）：按时间做高斯加权平均，抖动和量测误差都被抹平 */
function smoothFace(ss: Sample[], t: number, sigma: number): Box | null {
  if (!ss.length) return null
  let sw = 0
  const acc = { x: 0, y: 0, w: 0, h: 0 }
  for (const s of ss) {
    const d = (s.t - t) / sigma
    if (d < -3 || d > 3) continue
    const w = Math.exp(-0.5 * d * d)
    sw += w
    acc.x += s.x * w
    acc.y += s.y * w
    acc.w += s.w * w
    acc.h += s.h * w
  }
  if (sw < 1e-6) {
    const near = ss.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a))
    return { x: near.x, y: near.y, w: near.w, h: near.h }
  }
  return { x: acc.x / sw, y: acc.y / sw, w: acc.w / sw, h: acc.h / sw }
}
function medianFace(ss: Sample[]): Box | null {
  if (!ss.length) return null
  const med = (k: 'x' | 'y' | 'w' | 'h'): number => {
    const a = ss.map((s) => s[k]).sort((m, n) => m - n)
    return a[Math.floor(a.length / 2)] as number
  }
  return { x: med('x'), y: med('y'), w: med('w'), h: med('h') }
}

// ── 运镜 ─────────────────────────────────────────────────────────────

type Cam = { z: number; ox: number; oy: number; rot: number }
/** 关键词入场推一下：0.22 秒推上去，pulseSec 里慢慢回落 */
function pulseAt(t: number, starts: number[], amt: number, sec: number): number {
  if (amt <= 0) return 0
  let p = 0
  for (const t0 of starts) {
    const d = t - t0
    if (d < 0 || d > 0.22 + sec) continue
    p = Math.max(p, d < 0.22 ? Ez.out3(d / 0.22) : 1 - Ez.io3((d - 0.22) / sec))
  }
  return p * amt
}
function cameraAt(t: number, face: Box, C: Box, W: number, H: number, v: MotionValues, pulse: number, sideShift: number, dropY = 0): Cam {
  const shake = numParam(v, 'shake', 1)
  const per = Math.max(1, numParam(v, 'shakePeriod', 7))
  const w = (Math.PI * 2) / per
  const S = Math.min(W, H)
  const covers = C.x <= 1 && C.y <= 1 && C.x + C.w >= W - 1 && C.y + C.h >= H - 1
  // 横拍单人转竖屏。主画面、人物遮罩与字的位置共用同一台相机。
  // 竖拍放横屏仍保留两侧背景，防止裁掉上下文。
  const crop = W < H && C.w >= W - 1 && C.h < H - 1 && C.h > 0
  const A: Box = covers || crop ? { x: 0, y: 0, w: W, h: H } : C
  const rot = shake > 0 ? ((numParam(v, 'roll', 0.25) * Math.PI) / 180) * shake * 0.6 * (Math.sin(t * w * 0.7 + 0.4) * 0.7 + Math.sin(t * w * 1.9) * 0.3) : 0
  const comp = Math.abs(rot) > 1e-5 ? Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot)) * Math.max(A.w / A.h, A.h / A.w) : 1
  const fill = crop ? H / C.h : 1
  const zoom = numParam(v, 'zoomBase', 1.1)
  let z = fill * (crop ? 1 + (zoom - 1) * .34 : zoom) * (1 + pulse)
  z = Math.max(z, comp * Math.max(A.w / C.w, A.h / C.h))
  const fc = { x: face.x + face.w / 2, y: face.y + face.h / 2 }
  const follow = numParam(v, 'follow', 0.35)
  const P = { x: W / 2 + sideShift, y: H * numParam(v, 'compY', 0.36) + face.h * 0.2 }
  const amp = S * 0.0045 * shake
  const sx = amp * (Math.sin(t * w + 1.3) + 0.45 * Math.sin(t * w * 2.3 + 0.2))
  const sy = amp * 0.8 * (Math.sin(t * w * 0.83 + 2.1) + 0.4 * Math.sin(t * w * 2.9 + 1))
  const Tx = (P.x - fc.x) * (crop ? 1 : follow) + sx
  const Ty = (P.y - fc.y) * follow + sy + dropY
  let ox = fc.x * (1 - z) + Tx
  let oy = fc.y * (1 - z) + Ty
  // 盖满：放大后的源画面要把 A 盖住（旋转时多放的那点 comp 已经算进 z）
  const slackX = crop ? (comp-1) * W * .5 : (z - z / comp) * C.w * 0.5
  const slackY = crop ? (comp-1) * H * .5 : (z - z / comp) * C.h * 0.5
  ox = clamp(ox, A.x + A.w - z * (C.x + C.w) + slackX, A.x - z * C.x - slackX)
  oy = clamp(oy, A.y + A.h - z * (C.y + C.h) + slackY, A.y - z * C.y - slackY)
  return { z, ox, oy, rot }
}
function applyCam(c: Ctx, cam: Cam, W: number, H: number): void {
  if (cam.rot) {
    c.translate(W / 2, H / 2)
    c.rotate(cam.rot)
    c.translate(-W / 2, -H / 2)
  }
  c.transform(cam.z, 0, 0, cam.z, cam.ox, cam.oy)
}
function camBox(b: Box, cam: Cam, W: number, H: number): Box {
  const pts = [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x, b.y + b.h],
    [b.x + b.w, b.y + b.h]
  ].map(([x, y]) => {
    const px = (x as number) * cam.z + cam.ox - W / 2
    const py = (y as number) * cam.z + cam.oy - H / 2
    const cs = Math.cos(cam.rot)
    const sn = Math.sin(cam.rot)
    return [px * cs - py * sn + W / 2, px * sn + py * cs + H / 2] as const
  })
  const xs = pts.map((q) => q[0])
  const ys = pts.map((q) => q[1])
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
}

// ── 区域 ─────────────────────────────────────────────────────────────

const tallOf = (e: { W: number; H: number }): boolean => e.H >= e.W * 1.5
/** 人脸检测框（眉毛到下巴，高约为宽的 1.3 倍）→ 头：往上补头发（约 0.22 个框高），左右各补一点耳朵和头发 */
const headOf = (f: Box): Box => ({ x: f.x - f.w * 0.12, y: f.y - f.h * 0.22, w: f.w * 1.24, h: f.h * 1.22 })
/** 字幕实际占的范围（量出来的；没量时用字幕带） */
const subOf = (e: Env): Box => e.sub ?? e.band
/** 头上方还剩多高（画面上） */
const roomAbove = (e: Env): number => e.head.y - e.H * 0.035

/** 头顶上方的区（叠加 MG 头顶放得下时）：宽，抠像时底边只压进头发一点 */
function aboveHeadBox(e: Env, tall: number, occluded: boolean): Box {
  const { W, H, S, head } = e
  const top0 = H * 0.035
  const w = Math.min(W * 0.88, Math.max(head.w * 3.8, S * 0.66))
  const bottom = occluded ? head.y + Math.min(head.h * 0.1, S * 0.04) : head.y - S * 0.015
  const top = Math.max(top0, bottom - head.h * tall)
  const h = Math.max(S * 0.08, bottom - top)
  const x = clamp(head.x + head.w / 2 - w / 2, W * 0.03, W * 0.97 - w)
  return { x, y: bottom - h, w, h }
}

// ── 量画出来的范围（人后大字、字幕排版各画法大小不一，按真画出来的像素算） ──

let measCv: HTMLCanvasElement | null = null
const inkCache = new Map<string, Box | null>()
/** 在离屏画布上画一遍，返回不透明像素的外框（缓存）；没有 document（非浏览器）时返回 null */
function inkOf(key: string, W: number, H: number, draw: (c: Ctx) => void, scan: Box): Box | null {
  if (inkCache.has(key)) return inkCache.get(key) ?? null
  if (typeof document === 'undefined') return null
  measCv ??= document.createElement('canvas')
  if (measCv.width !== W || measCv.height !== H) {
    measCv.width = W
    measCv.height = H
  }
  const g = measCv.getContext('2d', { willReadFrequently: true })
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.clearRect(0, 0, W, H)
  g.save()
  try {
    draw(g as unknown as Ctx)
  } catch {
    /* 量不出来就当没画 */
  }
  g.restore()
  const x0 = clamp(Math.floor(scan.x), 0, W - 1)
  const y0 = clamp(Math.floor(scan.y), 0, H - 1)
  const x1 = clamp(Math.ceil(scan.x + scan.w), x0 + 1, W)
  const y1 = clamp(Math.ceil(scan.y + scan.h), y0 + 1, H)
  const sw = x1 - x0
  const data = g.getImageData(x0, y0, sw, y1 - y0).data
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let y = 0; y < y1 - y0; y += 2) {
    for (let x = 0; x < sw; x += 2) {
      if ((data[(y * sw + x) * 4 + 3] as number) > 28) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  const box = maxX < 0 ? null : { x: x0 + minX, y: y0 + minY, w: maxX - minX + 2, h: maxY - minY + 2 }
  if (inkCache.size > 600) inkCache.clear()
  inkCache.set(key, box)
  return box
}

/** 字幕这一种排版实际占多高：拿一条带强调词、一条不带的示例字幕各画一遍量外框（同一排版整片只量一次） */
function subAreaOf(m: E2tStyleMod, v: MotionValues, env: Env): Box {
  const { W, H, S, band } = env
  if (!boolParam(v, 'subs', true)) return band
  const look = strParam(v, 'subLook', '')
  const fn = m.subs[look] ?? (Object.values(m.subs)[0] as E2tStyleMod['subs'][string])
  const key = `sub|${m.number}|${look}|${W}x${H}|${Math.round(band.y)}|${numParam(v, 'subSize', 1)}|${strParam(v, 'subFont', '')}`
  const g = { ...env, lt: 3, span: 3, rv: 1, seed: 12, image: () => null, slot: 0 }
  const ink = inkOf(key, W, H, (cc) => {
    fn({ ...g, c: cc }, '每天坚持练习这个关键方法', '关键方法', band)
    fn({ ...g, c: cc }, '我们先从这里开始说起吧', '', band)
  }, { x: 0, y: band.y - band.h * 3, w: W, h: band.h * 7 })
  if (!ink) return band
  const pad = S * 0.01
  return { x: ink.x - pad, y: ink.y - pad, w: ink.w + pad * 2, h: ink.h + pad * 2 }
}

// ── 人后关键词：大字，只被头挡住下沿一点；一行放不下（句子）就拆开放到头两边 ──

/** 量人后关键词时用的标准头和区（和画面上的头无关，量一次缓存；画的时候整体缩放 / 平移到真位置） */
const canonHead = (W: number, H: number, S: number): Box => ({ x: W / 2 - S * 0.15, y: H * 0.62, w: S * 0.3, h: S * 0.37 })
const faceIn = (h: Box): Box => ({ x: h.x + h.w * 0.1, y: h.y + h.h * 0.18, w: h.w * 0.8, h: h.h * 0.82 })
function canonBox(W: number, S: number, hc: Box): Box {
  const w = Math.min(W * 0.88, Math.max(hc.w * 3.8, S * 0.66))
  const h = hc.h * 1.35
  return { x: W / 2 - w / 2, y: hc.y - h, w, h }
}
/** plain：句子拆开后的素字（不画装饰） */
type KwSeg = { words: string[]; rect: Box; ink: Box; P: Box; plain: boolean }
const charsOf = (s: string): string[] => Array.from(s.replace(/[，,。.！!？?；;：:、…“”"（）()\s]/g, ''))
/** 句子拆成两半：有多个词按词分（两边字数尽量一样），一个词就从中间（标点处优先）切开 */
function halves(ws: string[]): [string[], string[]] {
  const words = ws.map((x) => x.trim()).filter(Boolean)
  if (words.length >= 2) {
    const len = words.map((x) => charsOf(x).length)
    const total = len.reduce((a, b) => a + b, 0)
    let best = 1
    let bd = Infinity
    let acc = 0
    for (let i = 1; i < words.length; i += 1) {
      acc += len[i - 1] as number
      const d = Math.abs(total - acc * 2)
      if (d < bd) {
        bd = d
        best = i
      }
    }
    return [words.slice(0, best), words.slice(best)]
  }
  const s = words[0] ?? ''
  const raw = Array.from(s)
  const mid = raw.length / 2
  let cut = Math.round(mid)
  let bd = Infinity
  raw.forEach((ch, i) => {
    if (/[，,。！？；：、\s]/.test(ch) && Math.abs(i + 1 - mid) < bd && i > 0 && i < raw.length - 1) {
      bd = Math.abs(i + 1 - mid)
      cut = i + 1
    }
  })
  if (bd > raw.length * 0.25) cut = Math.round(mid)
  return [[raw.slice(0, cut).join('').replace(/[，,。！？；：、\s]+$/, '')], [raw.slice(cut).join('').replace(/^[，,。！？；：、\s]+/, '')]]
}
/** 一段字切成 n 行（按字数平均） */
function linesOf(words: string[], n: number): string[] {
  if (n <= 1) return [words.join('')]
  if (words.length === n) return words
  const cs = charsOf(words.join(''))
  const per = Math.ceil(cs.length / n)
  return Array.from({ length: n }, (_, i) => cs.slice(i * per, (i + 1) * per).join('')).filter(Boolean)
}

function backKwLayout(g: G, kindKey: string, ws: string[], kw: KwFn, plainFn: KwFn): KwSeg[] {
  const { W, H, S, head, matted, v } = g
  const ov = numParam(v, 'overlap', 0.25)
  const hc = canonHead(W, H, S)
  const P0 = canonBox(W, S, hc)
  /** 量的区宽度跟字数走：横条 / 底块这类按区宽画的装饰才和字一样长，不会字小条长 */
  const boxFor = (words: string[]): Box => {
    const w = Math.min(P0.w, S * 0.16 * (charsOf(words.join('')).length + 1.2))
    return { ...P0, x: W / 2 - w / 2, w }
  }
  const measure = (words: string[], plain = false): Box | null =>
    inkOf(`kw|${kindKey}|${plain ? 'plain' : ''}|${words.join('/')}|${W}x${H}`, W, H, (cc) => (plain ? plainFn : kw)({ ...g, c: cc, head: hc, face: faceIn(hc), lt: 3, span: 6, rv: 1 }, boxFor(words), words, ''), { x: 0, y: 0, w: W, h: H })
  /** 一个字大概多大：外框面积 / 字数 开方（单行就是字高，带底块的稍大一点） */
  const charOf = (ink: Box, words: string[]): number => Math.sqrt((ink.w * ink.h) / Math.max(1, charsOf(words.join('')).length))
  const T = clamp(head.h * 0.42, S * 0.1, S * 0.15)
  const top0 = H * 0.035
  const hx = head.x + head.w / 2
  const all = measure(ws)
  if (!all) return []
  // ① 一整块放头顶：字号 T，底边压进头里 overlap 个字高（抠像时只挡住下沿）
  {
    let s = T / charOf(all, ws)
    s = Math.min(s, (W * 0.92) / all.w)
    const dipK = matted ? ov : 0
    const bottomOf = (sc: number): number => (matted ? head.y + dipK * charOf(all, ws) * sc : head.y - S * 0.015)
    if (bottomOf(s) - all.h * s < top0) {
      // 头顶的地方不够：往下压不行（会被头挡住更多），只能缩，缩太多就拆到头两边
      const k = matted ? (head.y - top0) / Math.max(1, all.h - dipK * charOf(all, ws)) : (head.y - S * 0.015 - top0) / all.h
      s = Math.min(s, Math.max(0, k))
    }
    if (charOf(all, ws) * s >= T * 0.72) {
      const w = all.w * s
      const h = all.h * s
      const bottom = bottomOf(s)
      return [{ words: ws, ink: all, P: boxFor(ws), plain: false, rect: { x: clamp(hx - w / 2, W * 0.03, W * 0.97 - w), y: bottom - h, w, h } }]
    }
  }
  // ② 拆开放到头两边：靠头那一边塞进头后一点（抠像时被头发挡住一点），和额头齐平
  const inset = matted ? head.w * 0.035 * (ov / 0.25) : -S * 0.02
  const slots = {
    L: { x0: W * 0.035, x1: head.x + inset },
    R: { x0: head.x + head.w - inset, x1: W * 0.965 }
  }
  const y0 = top0
  const y1 = Math.min(head.y + head.h * 0.6, subOf(g).y - S * 0.03)
  const narrow = (k: 'L' | 'R'): boolean => slots[k].x1 - slots[k].x0 < S * 0.16
  const wide: 'L' | 'R' = slots.L.x1 - slots.L.x0 >= slots.R.x1 - slots.R.x0 ? 'L' : 'R'
  const both = !narrow('L') && !narrow('R')
  const words = ws.map((x) => x.trim()).filter(Boolean)
  /**
   * 三种情况（用户 2026-12-11 定）：
   * - 并列词（两个以上）：按词分到头两边，每边照这种摆法画（带装饰）；
   * - 一个关键词 / 重点词：不拆，整个放到空的那一边，带装饰；
   * - 句子（一条超过 6 个字）：拆成两半放头两边，只画素字，不画装饰（不然两边各一个圆圈、场记板）。
   */
  const sentence = words.length === 1 && charsOf(words[0] ?? '').length > 6
  type Part = { side: 'L' | 'R'; words: string[]; plain: boolean }
  let parts: Part[]
  if (sentence) {
    const [l, r] = halves(words)
    parts = both && r.join('') ? [{ side: 'L', words: l, plain: true }, { side: 'R', words: r, plain: true }] : [{ side: wide, words, plain: true }]
  } else if (words.length >= 2 && both) {
    const [l, r] = halves(words)
    parts = [{ side: 'L', words: l, plain: false }, { side: 'R', words: r, plain: false }]
  } else parts = [{ side: wide, words, plain: false }]
  const segs: KwSeg[] = []
  for (const part of parts) {
    const sl = slots[part.side]
    const sw = Math.max(S * 0.1, sl.x1 - sl.x0)
    const sh = y1 - y0
    const placed: Array<{ words: string[]; ink: Box; w: number; h: number }> = []
    let size0 = T
    if (part.plain) {
      // 素字可以折成 1–3 行，挑字最大的那种
      const m = charsOf(part.words.join('')).length
      let bestL = 1
      let bestSize = 0
      for (let L = 1; L <= 3; L += 1) {
        const size = Math.min(T, (sw * 0.95) / Math.ceil(m / L), sh / (L * 1.22))
        if (size > bestSize * 1.08) {
          bestSize = size
          bestL = L
        }
      }
      size0 = bestSize
      for (const ln of linesOf(part.words, bestL)) {
        const ink = measure([ln], true)
        if (!ink) continue
        const sc = Math.min(bestSize / charOf(ink, [ln]), sw / ink.w)
        placed.push({ words: [ln], ink, w: ink.w * sc, h: ink.h * sc })
      }
    } else {
      // 带装饰的整块：按字号 T 放，放不下按这一边的宽 / 高缩
      const ink = measure(part.words)
      if (ink) {
        const sc = Math.min(T / charOf(ink, part.words), sw / ink.w, sh / ink.h)
        placed.push({ words: part.words, ink, w: ink.w * sc, h: ink.h * sc })
      }
    }
    const gap = size0 * 0.12
    const blockH = placed.reduce((acc, p) => acc + p.h, 0) + gap * Math.max(0, placed.length - 1)
    let y = clamp(head.y + head.h * 0.1 - blockH * 0.35, y0, Math.max(y0, y1 - blockH))
    for (const p of placed) {
      const x = part.side === 'L' ? sl.x1 - p.w : sl.x0
      segs.push({ words: p.words, ink: p.ink, P: boxFor(p.words), plain: part.plain, rect: { x, y, w: p.w, h: p.h } })
      y += p.h + gap
    }
  }
  return segs
}

// ── 叠加 MG 的位置 ──────────────────────────────────────────────────

type MgPlace = { box: Box; behind: boolean; clip: 'below' | 'above' | '' }
/** 叠加 MG 要的大小（9:16 字幕上下放得下才放，不然缩到 3/4 再试） */
const mgNeed = (e: Env): { w: number; h: number } => ({ w: e.W * 0.78, h: e.S * 0.42 })
/** 9:16 字幕下方（不是字幕下层）：从字幕实际的底边往下，放得下原大或 3/4 才放 */
function belowSub(e: Env): Box | null {
  if (!tallOf(e)) return null
  const sb = subOf(e)
  const top = sb.y + sb.h + e.S * 0.03
  const avail = e.H * 0.965 - top
  const need = mgNeed(e)
  for (const k of [1, 0.75]) {
    if (avail >= need.h * k) return { x: e.W / 2 - (need.w * k) / 2, y: top, w: need.w * k, h: need.h * k }
  }
  return null
}
/** 9:16 字幕上方（下巴到字幕之间，人前）：原大或 3/4 */
function aboveSub(e: Env): Box | null {
  if (!tallOf(e)) return null
  const sb = subOf(e)
  const y0 = e.head.y + e.head.h + e.S * 0.02
  const y1 = sb.y - e.S * 0.03
  const need = mgNeed(e)
  for (const k of [1, 0.75]) {
    if (y1 - y0 >= need.h * k) return { x: e.W / 2 - (need.w * k) / 2, y: y1 - need.h * k, w: need.w * k, h: need.h * k }
  }
  return null
}
/** 头旁边空的那一侧，靠头的那条边伸进头后一点，高度到字幕上沿为止 */
function besideHead(e: Env, pos: string, occluded: boolean): Box {
  const { W, H, S, head } = e
  const hx = head.x + head.w / 2
  const right = W - hx >= hx
  const into = occluded && pos === 'back' ? head.w * 0.18 : -S * 0.02
  const w = Math.min(W * 0.46, Math.max(S * 0.4, right ? W * 0.96 - (head.x + head.w - into) : head.x + into - W * 0.04))
  const x = right ? Math.min(W * 0.96 - w, head.x + head.w - into) : Math.max(W * 0.04, head.x + into - w)
  const y = Math.max(H * 0.05, head.y)
  const y1 = Math.min(subOf(e).y - S * 0.03, head.y + head.h * 1.25)
  return { x, y, w, h: Math.max(S * 0.2, y1 - y) }
}
/**
 * 叠加 MG 放哪：
 * - #under（字幕下方）只在 9:16 有：字幕实际底边下面放得下原大 / 3/4 就放，放不下改放字幕上方（下巴到字幕之间），都不行再放头顶 / 头旁边；
 *   横屏字幕下面不可能放东西，#under 和 #top 一样处理；
 * - #back / #top：头顶上方够高就放头顶（#back 抠像时压在头后一点）；9:16 头顶没地方、头两边又窄，改放字幕下方 / 上方；横屏放头旁边空的那一侧。
 * 放在字幕上下的 MG 都裁在字幕范围外面，入场动画也不会压到字幕。
 */
function mgPlace(e: Env, pos: string, occluded: boolean): MgPlace {
  const tall = tallOf(e)
  const nearSub = (): MgPlace | null => {
    const b = belowSub(e)
    if (b) return { box: b, behind: false, clip: 'below' }
    const a = aboveSub(e)
    if (a) return { box: a, behind: false, clip: 'above' }
    return null
  }
  if (pos === 'under' && tall) {
    const ns = nearSub()
    if (ns) return ns
  }
  if (roomAbove(e) >= e.S * 0.26) return { box: aboveHeadBox(e, 2.1, occluded && pos === 'back'), behind: pos === 'back', clip: 'above' }
  if (tall) {
    const ns = nearSub()
    if (ns) return ns
  }
  return { box: besideHead(e, pos, occluded), behind: pos === 'back', clip: 'above' }
}

function sideBox(e: Env, want: '' | 'L' | 'R'): { box: Box; side: 'L' | 'R'; neck?: boolean } {
  const { W, H, S, head } = e
  const subTop = subOf(e).y
  const gap = S * 0.035
  const y0 = Math.max(H * 0.06, head.y + head.h * 0.05 - head.h * 0.35)
  const y1 = Math.min(subTop - S * 0.03, head.y + head.h * 1.55)
  const L: Box = { x: W * 0.04, y: y0, w: Math.max(0, head.x - gap - W * 0.04), h: Math.max(S * 0.1, y1 - y0) }
  const R: Box = { x: head.x + head.w + gap, y: y0, w: Math.max(0, W * 0.96 - head.x - head.w - gap), h: Math.max(S * 0.1, y1 - y0) }
  const min = S * 0.2
  // 竖屏头大、两侧都只剩一条缝：改放头的斜下方（下巴到字幕之间、脖子两边），不压脸
  if (tallOf(e) && Math.max(L.w, R.w) < S * 0.3) {
    const ly0 = head.y + head.h * 0.95
    const ly1 = subTop - S * 0.03
    if (ly1 - ly0 >= S * 0.2) {
      const mid = head.x + head.w / 2
      const lx1 = mid - S * 0.06
      const rx0 = mid + S * 0.06
      const LL: Box = { x: W * 0.04, y: ly0, w: Math.max(0, lx1 - W * 0.04), h: ly1 - ly0 }
      const RR: Box = { x: rx0, y: ly0, w: Math.max(0, W * 0.96 - rx0), h: ly1 - ly0 }
      let s2: 'L' | 'R' = want || (LL.w >= RR.w ? 'L' : 'R')
      if ((s2 === 'L' ? LL.w : RR.w) < min && (s2 === 'L' ? RR.w : LL.w) > (s2 === 'L' ? LL.w : RR.w)) s2 = s2 === 'L' ? 'R' : 'L'
      return { box: s2 === 'L' ? LL : RR, side: s2, neck: true }
    }
  }
  let side: 'L' | 'R' = want || (L.w >= R.w ? 'L' : 'R')
  if ((side === 'L' ? L.w : R.w) < min && (side === 'L' ? R.w : L.w) > (side === 'L' ? L.w : R.w)) side = side === 'L' ? 'R' : 'L'
  const b = side === 'L' ? L : R
  // 太宽的一侧（头在一边时）收一点，别把字摆到老远
  const maxW = W * 0.42
  if (b.w > maxW) {
    if (side === 'L') b.x = b.x + b.w - maxW
    b.w = maxW
  }
  return { box: b, side }
}

// ── 字幕 ─────────────────────────────────────────────────────────────

/** 这条字幕里强调哪个词：subKeys 里出现在这条里的最长那个；都没有就挑数字（含单位） */
function keyOf(text: string, keys: string[]): string {
  // 强调词要短（2–6 字、不超过这条字幕的一半），太长就没有「放大一个词」的效果
  const ok = (k: string): boolean => k.length >= 1 && Array.from(k).length <= 6 && Array.from(k).length <= Array.from(text).length * 0.5
  const hit = keys.filter((k) => k && ok(k) && text.includes(k)).sort((a, b) => b.length - a.length)[0]
  if (hit) return hit
  const m = /(\d[\d,.]*\s*[%％万千百亿秒分钟天个倍次年]*)|([一二三四五六七八九十百千万两]+[个秒分天倍次步年])/.exec(text)
  const n = m ? (m[0] as string).trim() : ''
  return n && ok(n) ? n : ''
}

// ── 主画法 ───────────────────────────────────────────────────────────

let offA: HTMLCanvasElement | null = null
let offB: HTMLCanvasElement | null = null
const off = (which: 'A' | 'B', W: number, H: number): HTMLCanvasElement => {
  let cv = which === 'A' ? offA : offB
  if (!cv) {
    cv = document.createElement('canvas')
    if (which === 'A') offA = cv
    else offB = cv
  }
  if (cv.width !== W || cv.height !== H) {
    cv.width = W
    cv.height = H
  }
  return cv
}
const schedCache = new Map<string, El[]>()

type Frame = {
  W: number
  H: number
  S: number
  t: number
  dur: number
  v: MotionValues
  cat: E2tStyleCatalog
  m: E2tStyleMod
  p: Record<string, string | number | boolean>
  snap: CanvasImageSource | null
  orig: CanvasImageSource | null
  box: Box
  face0: Box
  image: (n: number) => Pict | null
}

function autoSlot(v: MotionValues, t: number, order: number): number {
  const at = strParam(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  let best = -1
  let bd = 1.5
  at.forEach((x, i) => {
    if (Number.isFinite(x) && Math.abs(x - t) <= bd) {
      bd = Math.abs(x - t)
      best = i
    }
  })
  return best >= 0 ? best : Math.max(0, Math.min(SLOTS - 1, order - 1))
}

function paintFrame(c: Ctx, f: Frame): void {
  const { W, H, S, t, v, cat, m } = f
  const k = S / 1080
  const plan = strParam(v, 'plan', '')
  const key = `${cat.number}|${f.dur.toFixed(2)}|${plan}`
  let els = schedCache.get(key)
  if (!els) {
    els = schedule(parsePlan(plan), f.dur)
    if (schedCache.size > 40) schedCache.clear()
    schedCache.set(key, els)
  }
  const inSec = numParam(v, 'inSec', 0.42)
  const outSec = numParam(v, 'outSec', 0.22)
  const transSec = numParam(v, 'transSec', 0.4)
  // 头：track（整段的秒 = 效果条内秒 + trackBase）平滑后映射到画布；没有 track 用片段人脸框
  const ss = parseTrack(strParam(v, 'track', ''))
  const base = numParam(v, 'trackBase', 0)
  const toCanvas = (b: Box): Box => ({ x: f.box.x + b.x * f.box.w, y: f.box.y + b.y * f.box.h, w: b.w * f.box.w, h: b.h * f.box.h })
  const sm = smoothFace(ss, t + base, Math.max(0.1, numParam(v, 'smoothSec', 0.9)) / 2)
  const face = sm ? toCanvas(sm) : f.face0
  const med = medianFace(ss)
  const faceMed = med ? toCanvas(med) : f.face0
  const C = contentRect(f.box, W, H)
  const fullEls = els.filter((e) => e.full)
  const overEls = els.filter((e) => !e.full)
  const fullAt = (tt: number): El | null => fullEls.find((e) => e.t0 <= tt && tt < e.t1) ?? null
  const kwStarts = overEls.filter((e) => e.row.op === 'K').map((e) => e.t0)
  const pulse = pulseAt(t, kwStarts, numParam(v, 'pulse', 0.045), numParam(v, 'pulseSec', 0.9))
  // 头侧有关键词时，人往另一边让一点
  const liveOver = overEls.find((e) => e.t0 <= t && t < e.t1 && !fullAt(t)) ?? null
  const sideKw = liveOver && liveOver.row.op === 'K' && cat.keywords.find((x) => x[0] === liveOver.row.kind)?.[2] === 'side'
  const shiftTarget = sideKw ? (liveOver?.row.pos === 'L' ? 1 : liveOver?.row.pos === 'R' ? -1 : face.x + face.w / 2 < W / 2 ? -1 : 1) * W * 0.05 : 0
  // 人后头顶有字 / 头顶有 MG 时，画面往下让一点给头顶腾地方（只在放大留出的余量里挪，不露画面外）
  const topKw = liveOver && ((liveOver.row.op === 'K' && cat.keywords.find((x) => x[0] === liveOver.row.kind)?.[2] === 'back') || (liveOver.row.op === 'G' && liveOver.row.pos !== 'under'))
  const ease = Ez.out3(clamp(liveOver ? (t - liveOver.t0) / 0.5 : 0)) * Ez.out3(clamp(liveOver ? (liveOver.t1 - t) / 0.5 : 0))
  const cam = cameraAt(t, face, C, W, H, v, pulse, shiftTarget * ease, topKw ? S * 0.12 * ease : 0)
  const fScreen = camBox(face, cam, W, H)
  // 字幕带：按全片头的中位位置算一次（基础放大、不带晃动），不跟着晃
  const camMed = cameraAt(0, faceMed, C, W, H, { ...v, shake: 0, pulse: 0 }, 0, 0)
  const fm = camBox(faceMed, camMed, W, H)
  const tall = H >= W * 1.5
  const subY = numParam(v, 'subY', 0)
  const chest = subY > 0 ? subY * H : clamp(fm.y + fm.h * 2.35, H * (tall ? 0.56 : 0.6), H * (tall ? 0.74 : 0.86))
  const bh = S * (tall ? 0.15 : 0.14)
  const band: Box = { x: W * 0.05, y: chest - bh / 2, w: W * 0.9, h: bh }
  const matted = Boolean(f.orig)
  const env: Env = { c, W, H, S, k, t, v, p: f.p, head: headOf(fScreen), face: fScreen, band, matted }
  env.sub = subAreaOf(m, v, env)
  const subA = env.sub
  const gOf = (lt: number, span: number, rv: number, seed: number, slot: number): G => ({ ...env, lt, span, rv, seed, image: f.image, slot })
  const mOrder = new Map<El, number>()
  els.filter((e) => e.row.op === 'B').forEach((e, i) => mOrder.set(e, i + 1))
  const slotOf = (e: El): number => (/^\d+$/.test(e.row.kind) ? clamp(parseInt(e.row.kind, 10) - 1, 0, SLOTS - 1) : autoSlot(v, e.row.t, mOrder.get(e) ?? 1))
  const animOf = (r: Row) => m.anims[r.anim] ?? m.anims[strParam(v, 'anim', cat.defaultAnim)] ?? (m.anims[cat.defaultAnim] as E2tStyleMod['anims'][string])

  /** 画一个叠加包装（关键词 / 叠加 MG），层：back = 人后（抠像时画在人下面），front = 人前 */
  const drawOver = (cc: Ctx, e: El, layer: 'back' | 'front'): void => {
    const r = e.row
    const lt = t - e.t0
    const seed = e.seq * 7 + r.idx
    const g = { ...gOf(lt, e.t1 - e.t0, 1, seed, slotOf(e)), c: cc }
    let box: Box
    let side: '' | 'L' | 'R' = ''
    let clip: MgPlace['clip'] = ''
    const pIn = clamp(lt / inSec)
    const q = clamp((e.t1 - t) / outSec)
    const fadeOut = (): void => {
      if (q < 1) {
        cc.globalAlpha *= Ez.out2(q)
        cc.translate(0, (1 - q) * S * 0.02)
      }
    }
    if (r.op === 'K') {
      const place = cat.keywords.find((x) => x[0] === r.kind)?.[2] ?? 'back'
      if (place === 'back') {
        if (layer !== (matted ? 'back' : 'front')) return
        // 人后：大字，按真画出来的大小整体缩放到位（句子拆到头两边），每一块各自入场
        const kw = m.kws[r.kind] ?? (Object.values(m.kws)[0] as E2tStyleMod['kws'][string])
        const segs = backKwLayout(g, `${cat.number}|${r.kind}`, r.data, kw, m.plain)
        const hc = canonHead(W, H, S)
        segs.forEach((sg, i) => {
          cc.save()
          fadeOut()
          const rv = animOf(r)(cc, sg.rect, clamp((lt - i * 0.08) / inSec), S, seed + i)
          const s = sg.rect.w / Math.max(1, sg.ink.w)
          cc.translate(sg.rect.x - sg.ink.x * s, sg.rect.y - sg.ink.y * s)
          cc.scale(s, s)
          const draw = sg.plain ? m.plain : kw
          draw({ ...g, rv, head: hc, face: faceIn(hc), lt: lt - i * 0.08 }, sg.P, sg.words, '')
          cc.restore()
        })
        return
      }
      if (layer !== 'front') return
      const sb = sideBox(g, r.pos === 'L' || r.pos === 'R' ? r.pos : '')
      box = sb.box
      side = sb.side
      clip = 'above'
      // 9:16 放到脖子两边时：头侧摆法很多按头的高度定位，给它一个和这块区一样高的「头」，不然字跑回脸上
      if (sb.neck) g.head = { x: g.head.x + g.head.w / 2 - S * 0.06, y: box.y, w: S * 0.12, h: box.h }
    } else {
      const pl = mgPlace(g, r.pos || 'back', matted)
      if ((pl.behind && matted ? 'back' : 'front') !== layer) return
      box = pl.box
      clip = pl.clip
    }
    cc.save()
    // 放在字幕上下的 MG 裁在字幕外面：入场的过冲 / 位移也压不到字幕
    if (clip) {
      cc.beginPath()
      if (clip === 'below') cc.rect(0, subA.y + subA.h + S * 0.012, W, H)
      else cc.rect(0, 0, W, subA.y - S * 0.012)
      cc.clip()
    }
    fadeOut()
    const rv = animOf(r)(cc, box, pIn, S, seed)
    const gg = { ...g, rv }
    if (r.op === 'K') (m.kws[r.kind] ?? (Object.values(m.kws)[0] as E2tStyleMod['kws'][string]))(gg, box, r.data, side)
    else (m.mgs[r.kind] ?? (Object.values(m.mgs)[0] as E2tStyleMod['mgs'][string]))(gg, box, r.data, false)
    cc.restore()
  }

  /** 主画面这一屏：原画（抠像时）→ 人后包装 → 人 → 调子 → 人前包装 */
  const paintHost = (cc: Ctx): void => {
    cc.save()
    cc.setTransform(1, 0, 0, 1, 0, 0)
    const covers = C.x <= 1 && C.y <= 1 && C.x + C.w >= W - 1 && C.y + C.h >= H - 1
    const plate = f.orig ?? f.snap
    if (!covers && plate && !(W < H && C.w >= W - 1 && C.h > 0)) {
      cc.save()
      cc.filter = `blur(${Math.round(S * 0.03)}px) brightness(0.8)`
      const s = Math.max(W / C.w, H / C.h) * 1.06
      cc.drawImage(plate, C.x, C.y, C.w, C.h, W / 2 - (C.w * s) / 2, H / 2 - (C.h * s) / 2, C.w * s, C.h * s)
      cc.restore()
    } else {
      cc.fillStyle = '#000'
      cc.fillRect(0, 0, W, H)
    }
    if (plate) {
      cc.save()
      applyCam(cc, cam, W, H)
      cc.drawImage(plate, 0, 0, W, H)
      cc.restore()
    }
    const live = fullAt(t) ? [] : overEls.filter((e) => e.t0 <= t && t < e.t1)
    if (f.orig) {
      for (const e of live) drawOver(cc, e, 'back')
      if (f.snap) {
        cc.save()
        applyCam(cc, cam, W, H)
        cc.drawImage(f.snap, 0, 0, W, H)
        cc.restore()
      }
    }
    m.hostTone({ ...env, c: cc })
    for (const e of live) drawOver(cc, e, 'front')
    cc.restore()
  }
  /** 全屏：B-roll 素材铺满慢推 / MG 画在风格的底上 */
  const paintFull = (cc: Ctx, e: El, tt: number): void => {
    const r = e.row
    const lt = tt - e.t0
    const seed = e.seq * 7 + r.idx
    const g = { ...gOf(lt, e.t1 - e.t0, 1, seed, slotOf(e)), c: cc, t: tt }
    cc.save()
    cc.setTransform(1, 0, 0, 1, 0, 0)
    if (r.op === 'B') {
      const pict = f.image(g.slot)
      if (pict) {
        const s0 = Math.max(W / pict.iw, H / pict.ih)
        const s = s0 * (1.04 + 0.05 * clamp(lt / Math.max(1, e.t1 - e.t0)))
        const dx = (W - pict.iw * s) / 2 + Math.sin(seed) * W * 0.012 * clamp(lt / 3)
        cc.drawImage(pict.img, dx, (H - pict.ih * s) / 2, pict.iw * s, pict.ih * s)
      } else {
        m.fullBg({ ...env, c: cc })
      }
      m.brollCaption(g, r.data[0] ?? '')
    } else {
      m.fullBg({ ...env, c: cc })
      const box: Box = { x: W * 0.08, y: H * 0.1, w: W * 0.84, h: Math.min(subA.y - S * 0.03, H * 0.9) - H * 0.1 }
      cc.save()
      const rv = animOf(r)(cc, box, clamp(lt / inSec), S, seed)
        ; (m.mgs[r.kind] ?? (Object.values(m.mgs)[0] as E2tStyleMod['mgs'][string]))({ ...g, rv }, box, r.data, true)
      cc.restore()
    }
    cc.restore()
  }
  const paintScene = (cc: Ctx, e: El | null, tt: number): void => (e ? paintFull(cc, e, tt) : paintHost(cc))

  // 转场：全屏的起点 / 终点附近 transSec 里，两屏按类型合成
  const bounds: Array<{ b: number; a: El | null; n: El | null; kind: string }> = []
  for (const e of fullEls) {
    const prev = fullEls.find((x) => Math.abs(x.t1 - e.t0) < 0.05) ?? null
    if (!prev) bounds.push({ b: e.t0, a: null, n: e, kind: e.row.trans || strParam(v, 'trans', cat.defaultTrans) })
    else bounds.push({ b: e.t0, a: prev, n: e, kind: e.row.trans || strParam(v, 'trans', cat.defaultTrans) })
    const next = fullEls.find((x) => Math.abs(x.t0 - e.t1) < 0.05)
    if (!next) bounds.push({ b: e.t1, a: e, n: null, kind: e.row.trans || strParam(v, 'trans', cat.defaultTrans) })
  }
  const tr = bounds.find((x) => x.kind !== 'cut' && t >= x.b - transSec / 2 && t < x.b + transSec / 2)
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.filter = 'none'
  if (!tr || typeof document === 'undefined') {
    paintScene(c, fullAt(t), t)
  } else {
    const kk = clamp((t - (tr.b - transSec / 2)) / transSec)
    const A = off('A', W, H)
    const B = off('B', W, H)
    const ga = A.getContext('2d') as Ctx
    const gb = B.getContext('2d') as Ctx
    ga.clearRect(0, 0, W, H)
    gb.clearRect(0, 0, W, H)
    paintScene(ga, tr.a, Math.min(t, (tr.a?.t1 ?? t) - 0.001))
    paintScene(gb, tr.n, Math.max(t, tr.n?.t0 ?? t))
    compose(c, A, B, kk, (TRANS as readonly string[]).includes(tr.kind) ? tr.kind : 'pushL', W, H, m.whipTint)
  }
  drawSubs(c, m, v, env, band)
  // 调试（效果图脚本用，不在参数表里）：画出头框、人后区、头侧区、字幕带
  if (strParam(v, '__debugBoxes', '') === '1') {
    const dbg = (b: Box, col: string): void => {
      c.strokeStyle = col
      c.lineWidth = 3
      c.strokeRect(b.x, b.y, b.w, b.h)
    }
    dbg(env.head, '#ff0')
    dbg(env.face, '#f80')
    dbg(aboveHeadBox(env, 1.35, matted), '#0f0')
    dbg(subA, '#f00')
    dbg(sideBox(env, '').box, '#0ff')
    dbg(band, '#f0f')
    txt(c, `matted=${matted} track=${ss.length}`, 20, 30, 'heavy', 22, '#fff', { align: 'left', stroke: '#000', strokeW: 4 })
  }
  c.restore()
}

/** 两屏合成：推入 = 旧屏推出、新屏跟进；甩镜 = 更快的推入 + 运动模糊 + 拖影 */
function compose(c: Ctx, A: HTMLCanvasElement, B: HTMLCanvasElement, k: number, kind: string, W: number, H: number, tint: string): void {
  const dir: [number, number] = kind === 'pushL' || kind === 'whip' ? [-1, 0] : kind === 'pushR' ? [1, 0] : kind === 'pushU' || kind === 'whipV' ? [0, -1] : [0, 1]
  const whip = kind === 'whip' || kind === 'whipV'
  const e = whip ? (k < 0.5 ? 8 * k ** 4 : 1 - 8 * (1 - k) ** 4) : Ez.io3(k)
  const L = dir[0] ? W : H
  const draw = (cv: HTMLCanvasElement, off0: number): void => {
    if (!whip) {
      c.drawImage(cv, dir[0] * off0, dir[1] * off0)
      return
    }
    // 运动模糊：中段速度最快，沿方向叠几层
    const blur = Math.sin(Math.PI * k) * L * 0.06
    const n = 6
    c.save()
    c.globalAlpha = 1 / n + 0.08
    for (let i = 0; i < n; i += 1) {
      const d = off0 + (i / (n - 1) - 0.5) * blur
      c.drawImage(cv, dir[0] * d, dir[1] * d)
    }
    c.restore()
  }
  draw(A, e * L)
  draw(B, (e - 1) * L)
  if (whip) {
    c.save()
    c.globalAlpha = Math.sin(Math.PI * k) * 0.35
    c.fillStyle = tint
    c.fillRect(0, 0, W, H)
    c.restore()
  }
}

function drawSubs(c: Ctx, m: E2tStyleMod, v: MotionValues, env: Env, band: Box): void {
  if (!boolParam(v, 'subs', true)) return
  const raw = strParam(v, '__sub', '').replace(/\*\*/g, '').trim()
  if (!raw) return
  const keys = strParam(v, 'subKeys', '').split('/').map((s) => s.trim()).filter(Boolean)
  const look = strParam(v, 'subLook', '')
  const fn = m.subs[look] ?? (Object.values(m.subs)[0] as E2tStyleMod['subs'][string])
  const lt = Math.max(0, numParam(v, '__subT', 1))
  c.save()
  fn({ ...env, lt, span: 3, rv: 1, seed: raw.length, image: () => null, slot: 0 }, raw, keyOf(raw, keys), band)
  c.restore()
}

export const E2T_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(
  E2T_CATALOG.map((cat) => [
    e2tEffectId(cat.number),
    ((work, ctx, box, item, v, tools) => {
      const snap = tools.snapshot('e2t', work)
      const it = item as FxItem
      const m = MODS[cat.number] as E2tStyleMod
      const orig = originalFrame(tools, v, box, work.width, work.height)
      const image = (k: number): Pict | null => {
        const path = strParam(v, slotKey(k), '')
        return path ? pictOf(tools.image(path) ?? null) : null
      }
      const W = work.width
      const H = work.height
      paintFrame(ctx, {
        W,
        H,
        S: Math.min(W, H),
        t: timeOf(it),
        dur: Math.max(0.5, it.duration ?? 20),
        v,
        cat,
        m,
        p: m.palette(v),
        snap,
        orig,
        box,
        face0: faceRect(it, box),
        image
      })
    }) satisfies Eb3Painter
  ])
)

/** 缩略图：灰色人像剪影当主画面 + 这一风格的一个关键词 */
export function paintE2tThumb(c: Ctx, id: string, w: number, h: number): boolean {
  const cat = E2T_CATALOG.find((s) => e2tEffectId(s.number) === id)
  if (!cat || typeof document === 'undefined') return false
  const fake = document.createElement('canvas')
  fake.width = w
  fake.height = h
  const g = fake.getContext('2d') as Ctx
  g.fillStyle = '#6d7480'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#c9b8a6'
  g.beginPath()
  g.arc(w * 0.5, h * 0.4, Math.min(w, h) * 0.14, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#3d4552'
  g.beginPath()
  g.ellipse(w * 0.5, h * 1.02, Math.min(w, h) * 0.36, Math.min(w, h) * 0.4, 0, Math.PI, 0)
  g.fill()
  const m = MODS[cat.number] as E2tStyleMod
  const v: MotionValues = { plan: m.thumbPlan, subs: false, shake: 0 }
  paintFrame(c, { W: w, H: h, S: Math.min(w, h), t: 1.6, dur: 6, v, cat, m, p: m.palette(v), snap: fake, orig: null, box: { x: 0, y: 0, w, h }, face0: { x: w * 0.43, y: h * 0.3, w: w * 0.14, h: h * 0.2 }, image: () => null })
  return true
}
