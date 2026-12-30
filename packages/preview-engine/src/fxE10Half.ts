/**
 * 旅行影像 风格10–14「半长篇幅剪辑」整片效果（fx-e10h-s10 … fx-e10h-s14）：一条效果条盖住整段口播（或纯 MG 段）。
 *
 * 五种风格各是一套独立设计，组件不互通：
 * - 风格10 信息图财经台（fxE10hInfo.ts）：主讲整屏 + 浮卡、斜放 3D 白板图表、金色数据卡竖排、截图斜放红框圈重点；
 * - 风格11 拼贴手账（fxE10hCollage.ts）：剪报、撕页日历、便利贴、橡皮章、纸牌，元素拍上来歪着落定，主画面是贴在纸上的照片；
 * - 风格12 手绘剪辑台（fxE10hDesk.ts）：整片在手绘剪辑软件里，监视器、时间线轨道、刀口小旗、场记板吉祥物；
 * - 风格13 白棚测评（fxE10hReview.ts）：实物居中、放大镜圈细节、参数表高亮一列、两件并排，字最少、硬切；
 * - 风格14 杂志社论（fxE10hEditorial.ts）：12 栏网格、首字下沉、大号引语、图注 / 页眉 / 页码、翻页和分栏推移。
 *
 * 这里只做共用的机制：参数、版式分段和主画面连续变形、每段量出的人脸取景（头顶留白、左右居中）、
 * 排程（元素互不重叠）、入场 / 退场、轻微摇晃、字幕（9:16 在距底部三分之一，其余画幅在底部）。
 */
import { E10H_CATALOG, type E10hStyleCatalog } from '@kb/project-schema'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { effectFontOptions } from './effectFonts'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { faceRect, pictOf, timeOf, type FxItem } from './fxWgKit'
import { buildLayout, clamp, Ez, fillBelow, lerp, lerpBox, parsePlan, schedule, segAt, segmentsOf, subBand, tallOf, txt, wrapLines, type Box, type Ctx, type El, type Layout, type Seg } from './fxE10HalfKit'
import type { Env, G, HostState, Pict, StyleMod } from './fxE10hTypes'
import { drawHostFramed, headFracOf } from './hostFraming'
import { INFO } from './fxE10hInfo'
import { COLLAGE } from './fxE10hCollage'
import { DESK } from './fxE10hDesk'
import { REVIEW } from './fxE10hReview'
import { EDITORIAL } from './fxE10hEditorial'

const MODS: Record<number, StyleMod> = { 10: INFO, 11: COLLAGE, 12: DESK, 13: REVIEW, 14: EDITORIAL }
export const e10hEffectId = (n: number): string => `fx-e10h-s${n}`
export const E10H_IDS: ReadonlySet<string> = new Set(E10H_CATALOG.map((s) => e10hEffectId(s.number)))
const SLOTS = 24
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

// 加载时自检：目录里的每个 id 都有画法（缺了说明引擎和目录没对上）
for (const cat of E10H_CATALOG) {
  const m = MODS[cat.number]
  if (!m) throw new Error(`fx-e10h：风格 ${cat.number} 没有画法`)
  const specIds = new Set(m.specs.map((s) => s.id))
  const miss = [
    ...[...cat.framed, ...cat.windows, ...cat.mg].filter(([id]) => !specIds.has(id)).map(([id]) => `版式 ${id}`),
    ...cat.keywords.filter(([id]) => !m.kws[id]).map(([id]) => `关键词 ${id}`),
    ...cat.anims.filter(([id]) => !m.anims[id]).map(([id]) => `动画 ${id}`),
    ...cat.cards.filter(([id]) => !m.cards[id]).map(([id]) => `卡片 ${id}`)
  ]
  if (miss.length) throw new Error(`fx-e10h-s${cat.number} 缺画法：${miss.join('、')}`)
}

// ── 参数 ─────────────────────────────────────────────────────────────

const num = (key: string, label: string, def: number, min: number, max: number, step: number, unit?: string, group: MotionParamDef['group'] = 'look'): MotionParamDef => ({ key, label, type: 'range', group, default: def, min, max, step, ...(unit ? { unit } : {}) })
const sel = (key: string, label: string, def: string, options: ReadonlyArray<readonly [string, string]>, group: MotionParamDef['group'] = 'look'): MotionParamDef => ({ key, label, type: 'select', group, default: def, options: options.map(([value, l]) => ({ value, label: l })) })
const subOn = [{ key: 'subs', is: [true] }]

function paramsOf(cat: E10hStyleCatalog, m: StyleMod): MotionParamDef[] {
  const fonts = effectFontOptions()
  return [
    { key: 'plan', label: '编排（「秒 L 版式」「秒 K 摆法 词/词」「秒 C 卡片 字段/字段」「秒 M 素材位 图注' + (m.number === 13 ? '/型号' : '') + '」「秒 T 编号/标题/小字」，换行或 | 分隔）', type: 'text', group: 'text', default: '' },
    sel('layout0', '开场版式', cat.framed[0]?.[0] ?? 'f01', [...cat.framed, ...cat.windows, ...cat.mg]),
    { key: 'brand', label: '栏目名（空 = 不显示）', type: 'text', group: 'text', default: '' },
    ...m.params,
    sel('anim', '默认入场动画', cat.defaultAnim, cat.anims, 'anim'),
    num('inSec', '入场时长', 0.45, 0.1, 1.5, 0.01, '秒', 'anim'),
    num('outSec', '退场时长', 0.22, 0.05, 1, 0.01, '秒', 'anim'),
    num('morphSec', '版式过渡时长', 0.55, 0.15, 1.5, 0.01, '秒', 'anim'),
    num('drift', '镜头呼吸幅度', 1, 0, 3, 0.05, undefined, 'anim'),
    num('sway', '轻微摇晃幅度（卡片、关键词、主画面框，0 = 不晃）', 1, 0, 3, 0.05, undefined, 'anim'),
    { ...num('swayPeriod', '摇晃周期', 11, 2, 30, 0.5, '秒', 'anim'), when: [{ key: 'sway', not: [0] }] },
    num('hostZoom', '主画面取景放大', 1, 0.6, 1.8, 0.01),
    num('headroom', '头顶留白（窗口高度比例）', 0.1, 0, 0.3, 0.01),
    { key: 'subs', label: '效果自己画字幕（收字幕轨的字）', type: 'toggle', group: 'text', default: true },
    { ...sel('subFont', '字幕字体', m.sub.font, fonts, 'text'), when: subOn },
    { key: 'subColor', label: '字幕颜色', type: 'color', group: 'look', default: m.sub.color, when: subOn },
    { key: 'subStroke', label: '字幕描边颜色', type: 'color', group: 'look', default: m.sub.stroke, when: subOn },
    { ...num('subSize', '字幕字号倍数', 1, 0.6, 1.6, 0.01, undefined, 'text'), when: subOn },
    { ...num('subYLand', '横屏字幕中线高度（画面比例）', 0.915, 0.82, 0.96, 0.002, undefined, 'text'), when: subOn },
    { ...num('subYPort', '竖屏 9:16 字幕中线高度（画面比例，默认距底部三分之一）', 0.667, 0.6, 0.74, 0.002, undefined, 'text'), when: subOn },
    ...Array.from({ length: SLOTS }, (_, k): MotionParamDef => ({ key: slotKey(k), label: `素材位 ${k + 1}（从时间线上收）`, type: 'image', group: 'image', default: '' }))
  ]
}

export const E10H_ASSETS: EffectAssetDef[] = E10H_CATALOG.map((cat) => ({
  id: e10hEffectId(cat.number),
  name: `半长篇幅 · 风格${cat.number} ${cat.name}（整片：主画面框 ${cat.framed.length} 种 / 小窗 ${cat.windows.length} 种版式、关键词 ${cat.keywords.length} 种摆法、${cat.anims.length} 种入场、${cat.cards.length} 种演示卡）`,
  category: 'editor10half',
  durationFrames: 600,
  params: paramsOf(cat, MODS[cat.number] as StyleMod)
}))

// ── 主画面 ───────────────────────────────────────────────────────────

type Radii = [number, number, number, number]
function radiiOf(shape: string, box: Box, S: number, W: number): Radii {
  const r = S * 0.016
  const m = Math.min(box.w, box.h) / 2
  switch (shape) {
    case 'rect':
      return [r * 0.25, r * 0.25, r * 0.25, r * 0.25]
    case 'circle':
    case 'stamp':
    case 'pill':
      return [m, m, m, m]
    case 'arch':
      return [box.w / 2, box.w / 2, r, r]
    case 'tab':
      return box.x + box.w >= W - 2 ? [m * 0.5, 0, 0, m * 0.5] : [0, m * 0.5, m * 0.5, 0]
    case 'tv':
      return [r * 2, r * 2, r * 2, r * 2]
    default:
      return [r, r, r, r]
  }
}
function hostAt(seg: Seg, t: number, morph: number, W: number, S: number): HostState | null {
  const cur = seg.layout
  const prev = seg.prev
  const k = prev ? Ez.io3((t - seg.t) / morph) : 1
  const rOf = (l: Layout): Radii => (l.host ? (l.full ? [0, 0, 0, 0] : radiiOf(l.shape, l.host, S, W)) : [0, 0, 0, 0])
  if (cur.host && (!prev || !prev.host || k >= 1)) {
    if (prev && !prev.host && k < 1) {
      const s = lerp(0.85, 1, k)
      const c0 = cur.host
      return { box: { x: c0.x + (c0.w * (1 - s)) / 2, y: c0.y + (c0.h * (1 - s)) / 2, w: c0.w * s, h: c0.h * s }, radii: rOf(cur), shape: cur.shape, alpha: k, full: cur.full ? 1 : 0, layout: cur, morph: 1 }
    }
    return { box: cur.host, radii: rOf(cur), shape: cur.shape, alpha: 1, full: cur.full ? 1 : 0, layout: cur, morph: 1 }
  }
  if (cur.host && prev && prev.host) {
    const a = rOf(prev)
    const b = rOf(cur)
    return { box: lerpBox(prev.host, cur.host, k), radii: a.map((x, i) => lerp(x, b[i] as number, k)) as Radii, shape: 'round', alpha: 1, full: lerp(prev.full ? 1 : 0, cur.full ? 1 : 0, k), layout: cur, morph: k }
  }
  if (!cur.host && prev && prev.host && k < 1) {
    const p0 = prev.host
    const s = lerp(1, 0.85, k)
    return { box: { x: p0.x + (p0.w * (1 - s)) / 2, y: p0.y + (p0.h * (1 - s)) / 2, w: p0.w * s, h: p0.h * s }, radii: rOf(prev), shape: prev.shape, alpha: 1 - k, full: prev.full ? 1 : 0, layout: prev, morph: k }
  }
  return null
}

// ── 退场（共用） ─────────────────────────────────────────────────────

function applyExit(c: Ctx, _box: Box, q: number, S: number): void {
  const k = clamp(q)
  if (k >= 1) return
  c.globalAlpha *= Ez.out2(k)
  c.translate(0, (1 - k) * S * 0.02)
}

/** M auto：起点离 t 最近（1.5 秒以内）的素材位；没有起点信息时用第 order 个 */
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

// ── 字幕 ─────────────────────────────────────────────────────────────

function drawSubs(c: Ctx, m: StyleMod, v: MotionValues, W: number, H: number, S: number): void {
  if (!boolParam(v, 'subs', true)) return
  const raw = strParam(v, '__sub', '').trim()
  if (!raw) return
  const band = subBand(W, H, v)
  const font = strParam(v, 'subFont', m.sub.font) || m.sub.font
  const size0 = S * (tallOf(W, H) ? 0.056 : 0.05) * numParam(v, 'subSize', 1)
  const { lines, size } = wrapLines(c, raw.replace(/\*\*/g, ''), font, size0, band.w * 0.94, 2)
  const lh = size * 1.22
  const y0 = band.y + band.h / 2 - ((lines.length - 1) * lh) / 2
  const k = Ez.out3(clamp(Math.max(0, numParam(v, '__subT', 1)) / 0.18))
  lines.forEach((ln, i) => {
    txt(c, ln, W / 2, y0 + i * lh + (1 - k) * S * 0.01, font, size, strParam(v, 'subColor', m.sub.color), { stroke: strParam(v, 'subStroke', m.sub.stroke), strokeW: size * 0.2, alpha: k })
  })
}

// ── 主画法 ───────────────────────────────────────────────────────────

type Sched = { segs: Seg[]; els: El[] }
const schedCache = new Map<string, Sched>()
const layoutCache = new Map<string, Layout>()

function paintAt(c: Ctx, W: number, H: number, cat: E10hStyleCatalog, v: MotionValues, t: number, dur: number, snap: CanvasImageSource | null, src: Box, face: Box, image: (k: number) => Pict | null): void {
  const m = MODS[cat.number] as StyleMod
  const S = Math.min(W, H)
  const k = S / 1080
  const p = m.palette(v)
  const morph = numParam(v, 'morphSec', 0.55)
  const inSec = numParam(v, 'inSec', 0.45)
  const outSec = numParam(v, 'outSec', 0.22)
  const drift = numParam(v, 'drift', 1)
  const sway = numParam(v, 'sway', 1)
  const sw = (Math.PI * 2) / Math.max(0.5, numParam(v, 'swayPeriod', 11))
  const band = subBand(W, H, v)
  const names = new Map([...cat.framed, ...cat.windows, ...cat.mg])
  const getLayout = (id: string): Layout => {
    const spec = m.specs.find((s) => s.id === id) ?? (m.specs[0] as (typeof m.specs)[number])
    const key = `${cat.number}|${spec.id}|${W}x${H}`
    let l = layoutCache.get(key)
    if (!l) {
      l = buildLayout(spec, names.get(spec.id) ?? spec.id, W, H)
      if (layoutCache.size > 600) layoutCache.clear()
      layoutCache.set(key, l)
    }
    return l
  }
  const plan = strParam(v, 'plan', '')
  const layout0 = strParam(v, 'layout0', cat.framed[0]?.[0] ?? 'f01')
  const around = new Set(cat.keywords.filter((x) => x[2]).map((x) => x[0]))
  const baseEnv = (lay: Layout): Env => ({ c, W, H, S, k, t, v, p, band, layout: lay, host: lay.host && !lay.full ? lay.host : null })
  const gOf = (e: Env, lt: number, span: number, rv: number, seed: number, slot: number): G => ({ ...e, lt, span, rv, seed, image, slot })
  const key = `${cat.number}|${W}x${H}|${dur.toFixed(2)}|${morph}|${layout0}|${band.y.toFixed(1)}|${JSON.stringify(p)}|${plan}`
  let sc = schedCache.get(key)
  if (!sc) {
    const rows = parsePlan(plan)
    const segs = segmentsOf(rows, layout0, getLayout, dur)
    const els0 = schedule(rows, segs, dur, morph, (row, lay, zone) => {
      if (!around.has(row.kind) || !zone || !lay.host || lay.full) return null
      const fn = m.kws[row.kind]
      return fn ? fn(gOf(baseEnv(lay), 0, 1, 1, row.idx, 0), zone, row.data).boxes : null
    })
    // 竖屏字幕下面那条空着时补重点词（横屏没有那一条，不加）
    const els = fillBelow(els0, segs, dur, morph)
    sc = { segs, els }
    if (schedCache.size > 40) schedCache.clear()
    schedCache.set(key, sc)
  }
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  const seg = segAt(sc.segs, t)
  const env = baseEnv(seg.layout)
  m.bg(env)
  // 主画面
  const hs = hostAt(seg, t, morph, W, S)
  if (hs && snap) {
    const windowish = hs.layout.id.startsWith('w')
    // 小窗整段固定机位，版式切换仍保留原过渡。呼吸和摆动只影响其他景别与装饰。
    if (!windowish && hs.full < 0.99) hs.box = { ...hs.box, x: hs.box.x + Math.sin(t * sw) * S * 0.0024 * sway, y: hs.box.y + Math.cos(t * sw * 0.8 + 1) * S * 0.002 * sway }
    env.host = hs.full < 0.99 ? hs.box : null
    m.hostBefore(env, hs)
    c.save()
    c.globalAlpha *= hs.alpha
    m.hostPath(c, hs, env)
    c.clip()
    const headFrac = hs.full >= 0.99 ? 0 : headFracOf(hs.box, windowish, S) * numParam(v, 'hostZoom', 1)
    const toCanvas = (f: Box): Box => ({ x: src.x + f.x * src.w, y: src.y + f.y * src.h, w: f.w * src.w, h: f.h * src.h })
    const curF = seg.face ? toCanvas(seg.face) : face
    const prevF = seg.prevFace ? toCanvas(seg.prevFace) : face
    const segFace = hs.morph < 1 ? lerpBox(prevF, curF, hs.morph) : curF
    drawHostFramed(c, snap, src, W, H, segFace, hs.box, headFrac, numParam(v, 'headroom', 0.1), windowish ? 1 : 1 + 0.012 * drift * Math.sin(t * 0.45))
    c.restore()
    m.hostAfter(env, hs)
  }
  // 常驻的区底（剪辑软件的面板一直在）
  const live = sc.els.filter((e) => e.t0 <= t + 1e-6 && t < e.t1)
  if (m.persistent) for (const z of seg.layout.zones) m.furniture(gOf(env, 99, 99, 1, 7, 0), z, live.some((e) => e.zone === z))
  const mOrder = new Map<El, number>()
  sc.els.filter((e) => e.row.op === 'M').forEach((e, i) => mOrder.set(e, i + 1))
  for (const e of live) {
    const lt = t - e.t0
    const r = e.row
    const anim = r.anim && m.anims[r.anim] ? r.anim : strParam(v, 'anim', cat.defaultAnim)
    const enter = m.anims[anim] ?? (m.anims[cat.defaultAnim] as StyleMod['anims'][string])
    const pIn = clamp(lt / inSec)
    const q = clamp((e.t1 - t) / outSec)
    const seed = e.seq * 7 + r.idx
    const slot = r.op === 'M' && /^\d+$/.test(r.kind) ? Math.max(0, Math.min(SLOTS - 1, parseInt(r.kind, 10) - 1)) : autoSlot(v, r.t, mOrder.get(e) ?? 1)
    const eEnv = baseEnv(e.layout)
    eEnv.host = env.host
    if (r.op === 'T') {
      c.save()
      c.globalAlpha *= Ez.out2(clamp(lt / 0.3)) * Ez.out2(q)
      m.chapter(gOf(eEnv, lt, e.t1 - e.t0, 1, seed, slot), r.data)
      c.restore()
      continue
    }
    const zone = e.zone
    if (!zone) continue
    c.save()
    applyExit(c, zone, q, S)
    if (pIn >= 1) c.translate(Math.cos(t * sw * 0.9 + e.seq * 2.3) * S * 0.0014 * sway, Math.sin(t * sw + e.seq * 1.7) * S * 0.0024 * sway)
    if (r.op === 'K') {
      const fn = (r.kind === '__fill' ? m.kws[m.fillKw ?? ''] : m.kws[r.kind]) ?? (Object.values(m.kws)[0] as StyleMod['kws'][string])
      const rv = r.anim ? enter(c, zone, pIn, S, seed) : 1
      const g = gOf(eEnv, lt, e.t1 - e.t0, rv, seed, slot)
      fn(g, zone, r.data).draw(clamp(lt / (inSec * 1.8)) * rv)
    } else {
      const rv = enter(c, zone, pIn, S, seed)
      const g = gOf(eEnv, lt, e.t1 - e.t0, rv, seed, slot)
      const inner = m.persistent ? m.furniture(g, zone, true) : m.furniture(g, zone, true)
      if (r.op === 'C') {
        const fn = m.cards[r.kind] ?? (Object.values(m.cards)[0] as StyleMod['cards'][string])
        fn(g, inner, r.data)
      } else m.material(g, inner, image(slot), r.data[0] ?? '', r.data[1])
    }
    c.restore()
  }
  if (seg.prev && m.morphFx) {
    const mk = (t - seg.t) / morph
    if (mk >= 0 && mk < 1) m.morphFx(env, seg, mk)
  }
  drawSubs(c, m, v, W, H, S)
  c.restore()
}

export const E10H_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(
  E10H_CATALOG.map((cat) => [
    e10hEffectId(cat.number),
    ((work, ctx, box, item, v, tools) => {
      const snap = tools.snapshot('e10h', work)
      const it = item as FxItem
      const image = (k: number): Pict | null => {
        const path = strParam(v, slotKey(k), '')
        return path ? pictOf(tools.image(path) ?? null) : null
      }
      paintAt(ctx, work.width, work.height, cat, v, timeOf(it), Math.max(0.5, it.duration ?? 20), snap, box, faceRect(it, box), image)
    }) satisfies Eb3Painter
  ])
)

/** 缩略图：灰色人像剪影当主画面 + 这一风格的一张代表卡 */
export function paintE10HalfThumb(c: Ctx, id: string, w: number, h: number): boolean {
  const cat = E10H_CATALOG.find((s) => e10hEffectId(s.number) === id)
  if (!cat) return false
  const fake = document.createElement('canvas')
  fake.width = w
  fake.height = h
  const g = fake.getContext('2d') as Ctx
  g.fillStyle = '#6d7480'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#c9b8a6'
  g.beginPath()
  g.arc(w * 0.5, h * 0.36, Math.min(w, h) * 0.13, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#3d4552'
  g.beginPath()
  g.ellipse(w * 0.5, h * 0.95, Math.min(w, h) * 0.32, Math.min(w, h) * 0.36, 0, Math.PI, 0)
  g.fill()
  const mod = MODS[cat.number] as StyleMod
  paintAt(c, w, h, cat, { plan: mod.thumbPlan, subs: false, __sub: '' }, 1.8, 6, fake, { x: 0, y: 0, w, h }, { x: w * 0.42, y: h * 0.24, w: w * 0.16, h: h * 0.24 }, () => null)
  return true
}
