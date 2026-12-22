/**
 * 视频效果「多层版式」第五十一种剪辑风格「版画镶嵌」（fx-eb3-engrave）。
 *
 * 画面：整屏是一张铜版画 / 木刻版画——纸上一道道随形起伏、粗细变化的雕刻线（暗处线粗、亮处线细）。
 * 所有东西都是**嵌进版画里的一块块凹槽**：主画面（矩形或圆形）、单张 / 多张素材（矩形）、关键词、重点句、标题、字幕各占一块，
 * 横平竖直、互不重叠，凹槽有一圈刻出来的墨线边和一道亮边；空出来的地方才露出版画纹路。
 * 换内容时凹槽整体规整地挪位置（主画面让出地方），新凹槽从中心长出来，素材再按入场方式进到凹槽里：
 * 从上到下弹出（drop）、从右往左飞入（right）、从左往右飞入（left）、从下往上升起（rise）、中心放大弹出（zoom）、
 * 从左擦开（wipe）、横向翻开（flip）、上下两半合拢（split）、圆形扩开（iris）、百叶展开（blinds）。
 *
 * 编排时间串 beats（「秒 内容」| 分隔，「编排工具」按 plan 换算）：
 * - `文字//小字`       关键词凹槽（大字 + 小字；/ 换行；**词** 朱红）
 * - `"一句话`          重点句凹槽（大引号 + 两三行字；**词** 朱红）
 * - `#标题//小字`      标题凹槽
 * - `@drop` …          单张素材（@ 后面是入场方式，不写 = 默认 enter）
 * - `@@right` …        多张素材（起点在这一步前后 0.6 秒内的几张，2–4 张拼格，一张张按入场方式进来）
 * - `~round` / `~rect` 从这里起主画面换成圆形 / 矩形
 * 字幕由效果收走，画在底部那块字幕凹槽里。
 */
import { strParam as wstr, numParam as wnum, type MotionValues } from './motionParams'
import { trySubFx } from './fxEb3Subs'
import type { Eb3EffectDef, Eb3Painter, Eb3Tools } from './fxEb3'
import { C, I, R, Sel, T, faceRect, frameOf, pictOf, sec, timeOf } from './fxWgKit'
import {
  breakLines,
  clamp,
  clamp01,
  coverPict,
  drawLine,
  easeInOut,
  easeOut,
  fitText,
  hash,
  hostInto,
  lerp,
  lerpBox,
  mkCanvas,
  prog,
  rgba,
  rrPath,
  type Box,
  type Ctx,
  type Pict,
  type TextOpt
} from './fxCleanKit'

const ID = 'fx-eb3-engrave'
export const SLOTS = 8
export const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

export const ENTERS = ['drop', 'right', 'left', 'rise', 'zoom', 'wipe', 'flip', 'split', 'iris', 'blinds'] as const
export type Enter = (typeof ENTERS)[number]
const ENTER_OPTS: Array<[string, string]> = [
  ['drop', '从上到下弹出'],
  ['right', '从右往左飞入'],
  ['left', '从左往右飞入'],
  ['rise', '从下往上升起'],
  ['zoom', '中心放大弹出'],
  ['wipe', '从左擦开'],
  ['flip', '横向翻开'],
  ['split', '上下两半合拢'],
  ['iris', '圆形扩开'],
  ['blinds', '百叶展开']
]
export const enterOf = (s: string, def: Enter): Enter => ((ENTERS as readonly string[]).includes(s) ? (s as Enter) : def)

const TONES: Record<string, { paper: string; ink: string; panel: string; accent: string }> = {
  sepia: { paper: '#ebe1cb', ink: '#2a231c', panel: '#f5eedd', accent: '#a8322a' },
  indigo: { paper: '#e7e5dc', ink: '#1e2c48', panel: '#f3f1e8', accent: '#b2382b' },
  green: { paper: '#e6e7d6', ink: '#1d3a2e', panel: '#f2f2e6', accent: '#a83a2a' },
  noir: { paper: '#dcd8d0', ink: '#141414', panel: '#efece6', accent: '#b0302a' }
}

export const EB3ENGRAVE_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: ID,
    name: '版画镶嵌（整片，加在口播片段上，不抠像：整屏铜版画雕刻纹路，主画面 / 素材 / 关键词 / 字幕都是嵌进版画的一块块规整凹槽，互不重叠，空处露出纹路；素材按入场方式进凹槽）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('beats', '编排（「秒 内容」| 分隔）：文字//小字 = 关键词（/ 换行）；"一句话 = 重点句；#标题//小字 = 标题；@drop = 单张素材（@ 后写入场方式）；@@right = 多张素材；~round / ~rect = 主画面换圆形 / 矩形', ''),
      T('title', '顶上铭牌里的标题（空 = 没有铭牌）', ''),
      Sel('shape', '主画面形状（默认）', 'look', 'rect', [
        ['rect', '矩形'],
        ['round', '圆形']
      ]),
      Sel('enter', '素材入场方式（默认）', 'anim', 'drop', ENTER_OPTS),
      Sel('tone', '版画墨色', 'look', 'sepia', [
        ['sepia', '赭墨（米黄纸）'],
        ['indigo', '靛蓝'],
        ['green', '墨绿'],
        ['noir', '纯黑']
      ]),
      C('accent', '强调色（**词**、编号）', ''),
      R('density', '雕刻线密度', 'look', 0.5, 2, 0.01, 1),
      R('subSize', '字幕字号（占短边）', 'look', 0.03, 0.08, 0.001, 0.05),
      sec(R('hold', '关键词 / 重点句最多停多久', 'anim', 1, 10, 0.1, 3.4)),
      sec(R('matHold', '素材最多停多久', 'anim', 1, 15, 0.1, 5)),
      sec(R('moveSec', '凹槽挪位置用多久', 'anim', 0.2, 1.2, 0.01, 0.5)),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（按出现先后，配 @ 行）`))
    ]
  }
]
export const EB3ENGRAVE_IDS: ReadonlySet<string> = new Set([ID])

// ── 时间串 / 场景（风格 51、52 共用） ─────────────────────────────────

export type Row =
  | { t: number; kind: 'kw'; text: string; note: string }
  | { t: number; kind: 'phrase'; text: string; note: string }
  | { t: number; kind: 'title'; text: string; note: string }
  | { t: number; kind: 'mat'; multi: boolean; enter: string; label: string }
  | { t: number; kind: 'shape'; round: boolean }

/** 「字 // 小字」：// 后面是小字；字里的 / 是换行 */
const splitNote = (s: string): { text: string; note: string } => {
  const i = s.indexOf('//')
  return i < 0 ? { text: s.trim(), note: '' } : { text: s.slice(0, i).trim(), note: s.slice(i + 2).trim() }
}

export function parseBeats(raw: string): Row[] {
  const out: Row[] = []
  for (const part of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s*(.*)$/.exec(part)
    if (!m) continue
    const t = parseFloat(m[1] as string)
    const body = (m[2] as string).trim()
    if (!body) continue
    if (body.startsWith('#')) out.push({ t, kind: 'title', ...splitNote(body.slice(1)) })
    else if (body.startsWith('"') || body.startsWith('“')) out.push({ t, kind: 'phrase', ...splitNote(body.slice(1)) })
    else if (body.startsWith('~')) out.push({ t, kind: 'shape', round: /round|circle|圆/i.test(body) })
    else if (body.startsWith('@')) {
      const multi = body.startsWith('@@')
      const rest = body.slice(multi ? 2 : 1).trim()
      const [enter, ...lab] = rest.split(/\s+/)
      out.push({ t, kind: 'mat', multi, enter: (enter ?? '').toLowerCase(), label: lab.join(' ') })
    } else out.push({ t, kind: 'kw', ...splitNote(body) })
  }
  return out.sort((a, b) => a.t - b.t)
}

export type Scene = { row: Exclude<Row, { kind: 'shape' }>; t: number; end: number; slots: number[]; idx: number }

/** 场景：关键词 / 重点句 / 标题 / 素材一次一个，到下一个开始或停够了就收；素材按起点（±0.6 秒）收进素材位 */
export function scenesOf(rows: Row[], dur: number, v: MotionValues, slotsOn: boolean[], at: number[]): Scene[] {
  const hold = clamp(wnum(v, 'hold', 3.4), 0.8, 30)
  const matHold = clamp(wnum(v, 'matHold', 5), 0.8, 30)
  const list = rows.filter((r): r is Scene['row'] => r.kind !== 'shape')
  const used = new Set<number>()
  return list.map((r, i) => {
    const next = list[i + 1]?.t ?? dur
    let slots: number[] = []
    if (r.kind === 'mat') {
      slots = at.map((s, k) => ({ s, k })).filter((x) => slotsOn[x.k] && Number.isFinite(x.s) && Math.abs(x.s - r.t) <= 0.6 && !used.has(x.k)).map((x) => x.k)
      if (!slots.length) {
        const k = slotsOn.findIndex((on, kk) => on && !used.has(kk))
        if (k >= 0) slots = [k]
      }
      slots = slots.slice(0, r.multi ? 4 : 1)
      slots.forEach((k) => used.add(k))
    }
    const cap = r.kind === 'mat' ? matHold : r.kind === 'title' ? hold * 0.85 : hold
    return { row: r, t: r.t, end: Math.min(next, r.t + cap, dur), slots, idx: i }
  })
}

/** 素材画面（视频这一帧没解出来时用上一张） */
const lastFrame = new Map<string, HTMLCanvasElement>()
export function pictAt(tools: Eb3Tools, path: string): Pict | null {
  if (!path) return null
  const live = pictOf(tools.image(path) ?? null)
  if (live) {
    let cv = lastFrame.get(path)
    if (!cv) {
      cv = mkCanvas(2, 2) ?? undefined
      if (cv) {
        if (lastFrame.size > 40) lastFrame.clear()
        lastFrame.set(path, cv)
      }
    }
    if (cv) {
      const s = Math.min(1, 1280 / Math.max(live.iw, live.ih))
      cv.width = Math.max(2, Math.round(live.iw * s))
      cv.height = Math.max(2, Math.round(live.ih * s))
      cv.getContext('2d')?.drawImage(live.img, 0, 0, cv.width, cv.height)
    }
    return live
  }
  const hit = lastFrame.get(path)
  return hit ? { img: hit, iw: hit.width, ih: hit.height } : null
}

/**
 * 素材按入场方式进框 b（k 0..1，0 = 还没进来）。画面始终裁在框里（素材不出框、不压别的块）。
 */
export function drawEnter(ctx: Ctx, p: Pict | null, b: Box, k: number, how: Enter, r = 0, fill = '#d9d2c2', zoom = 1): void {
  if (k <= 0 || b.w < 2 || b.h < 2) return
  const e = easeOut(k)
  ctx.save()
  rrPath(ctx, b.x, b.y, b.w, b.h, r)
  ctx.clip()
  ctx.fillStyle = fill
  ctx.fillRect(b.x, b.y, b.w, b.h)
  const pic = (bb: Box, a = 1): void => {
    if (p) coverPict(ctx, p, bb, { zoom, alpha: a })
  }
  // 回弹：先过头一点再落定
  const back = (u: number): number => {
    const x = clamp01(u) - 1
    return 1 + 2.4 * x * x * x + 1.4 * x * x
  }
  if (how === 'drop') pic({ ...b, y: b.y - (1 - back(k)) * b.h * 1.05 })
  else if (how === 'rise') pic({ ...b, y: b.y + (1 - back(k)) * b.h * 1.05 })
  else if (how === 'right') pic({ ...b, x: b.x + (1 - e) * b.w * 1.1 })
  else if (how === 'left') pic({ ...b, x: b.x - (1 - e) * b.w * 1.1 })
  else if (how === 'zoom') {
    const s = lerp(0.2, 1, back(k))
    pic({ x: b.x + (b.w * (1 - s)) / 2, y: b.y + (b.h * (1 - s)) / 2, w: b.w * s, h: b.h * s }, Math.min(1, k * 2.5))
  } else if (how === 'wipe') {
    ctx.beginPath()
    ctx.rect(b.x, b.y, b.w * e, b.h)
    ctx.clip()
    pic(b)
  } else if (how === 'flip') {
    const s = Math.max(0.02, e)
    ctx.translate(b.x + b.w / 2, 0)
    ctx.scale(s, 1)
    ctx.translate(-(b.x + b.w / 2), 0)
    pic(b)
  } else if (how === 'split') {
    ctx.save()
    ctx.beginPath()
    ctx.rect(b.x, b.y, b.w, b.h / 2)
    ctx.clip()
    pic({ ...b, y: b.y - (1 - e) * b.h * 0.55 })
    ctx.restore()
    ctx.beginPath()
    ctx.rect(b.x, b.y + b.h / 2, b.w, b.h / 2)
    ctx.clip()
    pic({ ...b, y: b.y + (1 - e) * b.h * 0.55 })
  } else if (how === 'iris') {
    ctx.beginPath()
    ctx.arc(b.x + b.w / 2, b.y + b.h / 2, (Math.hypot(b.w, b.h) / 2) * e, 0, Math.PI * 2)
    ctx.clip()
    pic(b)
  } else {
    // blinds：横向一条条百叶展开
    const n = 6
    const h = b.h / n
    ctx.beginPath()
    for (let i = 0; i < n; i += 1) {
      const kk = clamp01(e * 1.5 - (i / n) * 0.5)
      ctx.rect(b.x, b.y + i * h, b.w, h * kk)
    }
    ctx.clip()
    pic(b)
  }
  ctx.restore()
}

// ── 版画纹路（缓存一张整帧） ─────────────────────────────────────────

let tex: { key: string; cv: HTMLCanvasElement } | null = null
function engraving(W: number, H: number, S: number, paper: string, ink: string, density: number): HTMLCanvasElement | null {
  const key = `${W}x${H}:${paper}:${ink}:${density.toFixed(2)}`
  if (tex && tex.key === key) return tex.cv
  const cv = mkCanvas(W, H)
  const g = cv?.getContext('2d')
  if (!cv || !g) return null
  g.fillStyle = paper
  g.fillRect(0, 0, W, H)
  // 纸纹：一点点深浅
  for (let i = 0; i < 900; i += 1) {
    g.fillStyle = `rgba(80,60,30,${(0.02 + hash(i * 3.1) * 0.04).toFixed(3)})`
    g.fillRect(hash(i * 1.7) * W, hash(i * 2.3) * H, 1 + hash(i) * 2, 1 + hash(i * 5) * 2)
  }
  /** 明暗：几团起伏 + 四周压暗（暗处雕刻线粗） */
  const tone = (x: number, y: number): number => {
    const u = x / S
    const w = y / S
    const a = 0.5 + 0.22 * Math.sin(u * 3.1 + w * 1.7) + 0.18 * Math.sin(u * 1.3 - w * 2.6 + 1.2) + 0.12 * Math.sin((u + w) * 5.2)
    const edge = Math.min(x, W - x, y, H - y) / (S * 0.5)
    return clamp01(a + (1 - clamp01(edge)) * 0.35)
  }
  // 线距约短边 1.7%（1080 宽约 18 像素一道），不密
  const d = (S * 0.017) / density
  g.strokeStyle = ink
  g.lineCap = 'round'
  const seg = S * 0.018
  let li = 0
  for (let y0 = -d * 4; y0 < H + d * 4; y0 += d) {
    li += 1
    let px = 0
    let py = y0
    for (let x = seg; x <= W + seg; x += seg) {
      // 雕刻线随形起伏
      const y = y0 + Math.sin(x / (S * 0.19) + y0 / (S * 0.31)) * S * 0.018 + Math.sin(x / (S * 0.07) + li * 0.37) * S * 0.0025
      const tn = tone(x, y)
      const lw = d * (0.05 + 0.4 * tn * tn)
      if (lw > d * 0.07) {
        g.globalAlpha = 0.4 + 0.35 * tn
        g.lineWidth = lw
        g.beginPath()
        g.moveTo(px, py)
        g.lineTo(x, y)
        g.stroke()
      }
      px = x
      py = y
    }
  }
  // 暗处再交叉一层斜线（版画的交叉排线）
  g.globalAlpha = 0.32
  const d2 = d * 1.8
  for (let c = -H; c < W + H; c += d2) {
    for (let s = 0; s < 1; s += 0.02) {
      const x0 = c + s * H
      const y0 = s * H
      const x1 = x0 + H * 0.02
      const y1 = y0 + H * 0.02
      const tn = tone(x0, y0)
      if (tn < 0.82) continue
      g.lineWidth = d * 0.25 * (tn - 0.7)
      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x1, y1)
      g.stroke()
    }
  }
  g.globalAlpha = 1
  tex = { key, cv }
  return cv
}

// ── 凹槽 ─────────────────────────────────────────────────────────────

type Tone = (typeof TONES)['sepia']

/** 一块嵌进版画的凹槽：外圈刻线墨边 + 一道亮边 + 内侧上沿阴影；fn 在凹槽里画内容（已裁好） */
function recess(ctx: Ctx, S: number, b: Box, tone: Tone, round: boolean, fill: string, fn: (inner: Box) => void, a = 1): void {
  if (b.w < 3 || b.h < 3 || a <= 0.01) return
  const e = S * 0.011
  ctx.save()
  ctx.globalAlpha *= a
  const path = (bb: Box): void => {
    if (round) {
      ctx.beginPath()
      ctx.arc(bb.x + bb.w / 2, bb.y + bb.h / 2, Math.min(bb.w, bb.h) / 2, 0, Math.PI * 2)
    } else rrPath(ctx, bb.x, bb.y, bb.w, bb.h, S * 0.006)
  }
  // 凹槽四周铲掉一圈纹路（纸色），再刻墨边
  const out = { x: b.x - e * 1.6, y: b.y - e * 1.6, w: b.w + e * 3.2, h: b.h + e * 3.2 }
  path(out)
  ctx.fillStyle = tone.paper
  ctx.fill()
  const edge = { x: b.x - e * 0.9, y: b.y - e * 0.9, w: b.w + e * 1.8, h: b.h + e * 1.8 }
  path(edge)
  ctx.fillStyle = tone.ink
  ctx.fill()
  path(b)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.save()
  path(b)
  ctx.clip()
  fn(b)
  // 内侧上沿 / 左沿一道阴影（凹进去的感觉）
  const gg = ctx.createLinearGradient(0, b.y, 0, b.y + Math.min(b.h * 0.12, S * 0.03))
  gg.addColorStop(0, 'rgba(0,0,0,0.28)')
  gg.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gg
  ctx.fillRect(b.x, b.y, b.w, b.h)
  ctx.restore()
  // 亮边
  path({ x: b.x - e * 0.25, y: b.y - e * 0.25, w: b.w + e * 0.5, h: b.h + e * 0.5 })
  ctx.strokeStyle = rgba(tone.panel, 0.55)
  ctx.lineWidth = Math.max(1, e * 0.22)
  ctx.stroke()
  ctx.restore()
}

// ── 版式 ─────────────────────────────────────────────────────────────

type Lay = { host: Box; items: Map<string, Box> }

function layouts(W: number, H: number, S: number, land: boolean, hasTitle: boolean): {
  sub: Box
  head: Box | null
  of: (sc: Scene | null, round: boolean) => Lay
} {
  const m = S * 0.05
  const g = S * 0.032
  const sub: Box = land ? { x: W * 0.12, y: H - m - H * 0.15, w: W * 0.76, h: H * 0.15 } : { x: m, y: H - m - H * 0.12, w: W - m * 2, h: H * 0.12 }
  const head: Box | null = hasTitle ? (land ? { x: W * 0.3, y: m * 0.8, w: W * 0.4, h: H * 0.09 } : { x: W * 0.18, y: m, w: W * 0.64, h: H * 0.06 }) : null
  const top = head ? head.y + head.h + g : m
  const A: Box = { x: m, y: top, w: W - m * 2, h: sub.y - g - top }
  const fitRound = (b: Box, round: boolean): Box => {
    if (!round) return b
    const d = Math.min(b.w, b.h)
    return { x: b.x + (b.w - d) / 2, y: b.y + (b.h - d) / 2, w: d, h: d }
  }
  const of = (sc: Scene | null, round: boolean): Lay => {
    const items = new Map<string, Box>()
    if (!sc) {
      const hb = land ? { x: A.x + A.w * 0.15, y: A.y, w: A.w * 0.7, h: A.h } : { x: A.x + A.w * 0.04, y: A.y, w: A.w * 0.92, h: A.h }
      return { host: fitRound(hb, round), items }
    }
    const r = sc.row
    if (r.kind === 'kw' || r.kind === 'phrase' || r.kind === 'title') {
      if (land) {
        const hw = (A.w - g) * 0.5
        items.set(r.kind, { x: A.x + hw + g, y: A.y + A.h * 0.12, w: A.w - hw - g, h: A.h * 0.76 })
        return { host: fitRound({ x: A.x, y: A.y, w: hw, h: A.h }, round), items }
      }
      const hh = (A.h - g) * (r.kind === 'title' ? 0.5 : 0.6)
      items.set(r.kind, { x: A.x + A.w * 0.04, y: A.y + hh + g, w: A.w * 0.92, h: A.h - hh - g })
      return { host: fitRound({ x: A.x, y: A.y, w: A.w, h: hh }, round), items }
    }
    // 素材：主画面让到一角，素材占大块
    const n = Math.max(1, sc.slots.length)
    if (land) {
      const hw = A.w * 0.3
      const host = fitRound({ x: A.x + A.w - hw, y: A.y, w: hw, h: A.h * 0.56 }, round)
      const M: Box = { x: A.x, y: A.y, w: A.w - hw - g, h: A.h }
      cells(M, n, g, true).forEach((b, i) => items.set(`m${i}`, b))
      return { host, items }
    }
    const hh = A.h * 0.34
    const host = fitRound({ x: A.x, y: A.y, w: A.w * 0.56, h: hh }, round)
    const M: Box = { x: A.x, y: A.y + hh + g, w: A.w, h: A.h - hh - g }
    cells(M, n, g, false).forEach((b, i) => items.set(`m${i}`, b))
    return { host, items }
  }
  return { sub, head, of }
}
/** 素材格：1 张整块；2 张并排（竖屏上下）；3 张一大两小；4 张田字 */
function cells(M: Box, n: number, g: number, land: boolean): Box[] {
  if (n <= 1) return [M]
  if (n === 2)
    return land
      ? [{ ...M, w: (M.w - g) / 2 }, { ...M, x: M.x + (M.w + g) / 2, w: (M.w - g) / 2 }]
      : [{ ...M, h: (M.h - g) / 2 }, { ...M, y: M.y + (M.h + g) / 2, h: (M.h - g) / 2 }]
  if (n === 3) {
    if (land) {
      const bw = (M.w - g) * 0.6
      return [{ ...M, w: bw }, { x: M.x + bw + g, y: M.y, w: M.w - bw - g, h: (M.h - g) / 2 }, { x: M.x + bw + g, y: M.y + (M.h + g) / 2, w: M.w - bw - g, h: (M.h - g) / 2 }]
    }
    const bh = (M.h - g) * 0.58
    return [{ ...M, h: bh }, { x: M.x, y: M.y + bh + g, w: (M.w - g) / 2, h: M.h - bh - g }, { x: M.x + (M.w + g) / 2, y: M.y + bh + g, w: (M.w - g) / 2, h: M.h - bh - g }]
  }
  const w = (M.w - g) / 2
  const h = (M.h - g) / 2
  return [
    { x: M.x, y: M.y, w, h },
    { x: M.x + w + g, y: M.y, w, h },
    { x: M.x, y: M.y + h + g, w, h },
    { x: M.x + w + g, y: M.y + h + g, w, h }
  ]
}
const shrink = (b: Box): Box => ({ x: b.x + b.w / 2, y: b.y + b.h / 2, w: 0, h: 0 })

// ── 主画法 ───────────────────────────────────────────────────────────

const paintEngrave: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const tone0 = TONES[wstr(v, 'tone', 'sepia')] ?? (TONES.sepia as Tone)
  const tone: Tone = { ...tone0, accent: wstr(v, 'accent', '') || tone0.accent }
  const snap = tools.snapshot('eb3-engrave', work)
  const face = faceRect(item, box, null)
  const rows = parseBeats(wstr(v, 'beats', ''))
  const slotsOn = Array.from({ length: SLOTS }, (_, k) => !!wstr(v, slotKey(k), '').trim())
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const scenes = scenesOf(rows, dur, v, slotsOn, at)
  const moveSec = clamp(wnum(v, 'moveSec', 0.5), 0.15, 2)
  const title = wstr(v, 'title', '').trim()
  const L = layouts(W, H, S, land, !!title)
  const roundAt = (tt: number): boolean => {
    const r = [...rows].reverse().find((x) => x.kind === 'shape' && x.t <= tt + 1e-6)
    return r && r.kind === 'shape' ? r.round : wstr(v, 'shape', 'rect') === 'round'
  }
  const ci = scenes.findIndex((s) => s.t <= t + 1e-6 && t < s.end)
  const cur = ci >= 0 ? (scenes[ci] as Scene) : null
  // 版式：从上一个（紧挨着的场景 / 没场景）挪到这一个；场景收了、后面隔了一段才有下一个就挪回原位
  let lay: Lay
  let kin = 1
  if (cur) {
    const prev = scenes[ci - 1]
    const adjPrev = prev && Math.abs(prev.end - cur.t) < 0.05 ? prev : null
    const next = scenes[ci + 1]
    const adjNext = next && Math.abs(next.t - cur.end) < 0.05
    const from = L.of(adjPrev ?? null, roundAt(cur.t - 0.01))
    const to = L.of(cur, roundAt(t))
    const base = L.of(null, roundAt(t))
    kin = easeInOut(prog(t, cur.t, moveSec))
    const kout = adjNext ? 0 : easeInOut(prog(t, cur.end - moveSec, moveSec))
    lay = mixLay(mixLay(from, to, kin), base, kout)
  } else lay = L.of(null, roundAt(t))
  const round = roundAt(t)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  const bg = engraving(W, H, S, tone.paper, tone.ink, clamp(wnum(v, 'density', 1), 0.4, 3))
  if (bg) ctx.drawImage(bg, 0, 0)
  else {
    ctx.fillStyle = tone.paper
    ctx.fillRect(0, 0, W, H)
  }
  // 顶上铭牌
  if (L.head) {
    recess(ctx, S, L.head, tone, false, tone.panel, (b) => {
      const o: TextOpt = { size: b.h * 0.5, weight: 800, fam: 'serif', color: tone.ink, accent: tone.accent, spacing: 1.12 }
      o.size = Math.min(o.size, fitText(ctx, [title], o, b.w * 0.86))
      drawLine(ctx, title, b.x + b.w / 2, b.y + b.h / 2, 'center', o)
      ctx.fillStyle = tone.ink
      for (const x of [b.x + b.w * 0.05, b.x + b.w * 0.95]) {
        ctx.beginPath()
        ctx.arc(x, b.y + b.h / 2, Math.max(1.5, b.h * 0.06), 0, Math.PI * 2)
        ctx.fill()
      }
    })
  }
  // 主画面
  recess(ctx, S, lay.host, tone, round, '#1b1b1b', (b) => hostInto(ctx, snap, W, H, face, b, { faceFrac: round ? 0.5 : 0.4 }))
  // 内容凹槽
  if (cur) {
    const r = cur.row
    const age = t - cur.t
    for (const [id, b] of lay.items) {
      const a = clamp01((Math.min(b.w, b.h) - S * 0.04) / (S * 0.08))
      if (id.startsWith('m') && r.kind === 'mat') {
        const i = Number(id.slice(1))
        const k = cur.slots[i]
        const p = k === undefined ? null : pictAt(tools, wstr(v, slotKey(k), ''))
        const how = enterOf(r.enter, enterOf(wstr(v, 'enter', 'drop'), 'drop'))
        const hows: Enter[] = r.multi ? [how, ...ENTERS.filter((x) => x !== how)] : [how]
        const pe = prog(age, moveSec * 0.7 + i * 0.16, 0.6)
        recess(ctx, S, b, tone, false, tone.panel, (bb) => {
          drawEnter(ctx, p, bb, pe, hows[i % hows.length] as Enter, 0, tone.panel, 1.02 + 0.05 * clamp01(age / 5))
          // 角上编号章
          if (pe > 0.6 && r.multi) {
            const cs = S * 0.03
            ctx.fillStyle = tone.accent
            ctx.fillRect(bb.x + cs * 0.4, bb.y + cs * 0.4, cs * 1.6, cs * 1.2)
            drawLine(ctx, String(i + 1).padStart(2, '0'), bb.x + cs * 1.2, bb.y + cs, 'center', { size: cs * 0.7, weight: 800, fam: 'mono', color: tone.panel })
          }
        }, a)
      } else if (r.kind === 'kw' || r.kind === 'phrase' || r.kind === 'title') {
        recess(ctx, S, b, tone, false, tone.panel, (bb) => textPanel(ctx, S, bb, r, age, tone), a)
      }
    }
  }
  // 字幕凹槽
  const sub = wstr(v, '__sub', '').trim()
  recess(ctx, S, L.sub, tone, false, tone.panel, (b) => {
    const size = clamp(wnum(v, 'subSize', 0.05), 0.02, 0.1) * S
    // 选了别的字幕动画就照它画在字幕凹槽里（native = 照原样，trySubFx 返回 false）
    if (trySubFx(ctx, v, { x: b.x + b.w * 0.05, y: b.y, w: b.w * 0.9, h: b.h }, { fg: tone.ink, hl: tone.accent, family: 'serif', weight: 800, size })) return
    if (!sub) return
    const st = Math.max(0, wnum(v, '__subT', 0))
    const o: TextOpt = { size, weight: 800, fam: 'serif', color: tone.ink, accent: tone.accent }
    const lines = breakLines(ctx, sub, o, b.w * 0.9, 2)
    o.size = Math.min(size, fitText(ctx, lines, o, b.w * 0.9), (b.h * 0.82) / Math.max(1, lines.length) / 1.2)
    const k = easeOut(prog(st, 0, 0.3))
    const lh = o.size * 1.22
    lines.forEach((ln, i) => {
      const y = b.y + b.h / 2 - ((lines.length - 1) * lh) / 2 + i * lh + (1 - k) * o.size * 0.4
      ctx.save()
      ctx.globalAlpha *= k
      drawLine(ctx, ln, b.x + b.w / 2, y, 'center', o)
      ctx.restore()
    })
  })
  ctx.restore()
  void kin
}

function mixLay(a: Lay, b: Lay, k: number): Lay {
  if (k <= 0) return a
  if (k >= 1) return b
  const items = new Map<string, Box>()
  for (const [id, bb] of b.items) items.set(id, lerpBox(a.items.get(id) ?? shrink(bb), bb, k))
  for (const [id, ab] of a.items) if (!b.items.has(id)) items.set(id, lerpBox(ab, shrink(ab), k))
  return { host: lerpBox(a.host, b.host, k), items }
}

/** 关键词 / 重点句 / 标题凹槽里的字 */
function textPanel(ctx: Ctx, S: number, b: Box, r: Extract<Row, { kind: 'kw' | 'phrase' | 'title' }>, age: number, tone: Tone): void {
  const pad = Math.min(b.w, b.h) * 0.1
  const inner = { x: b.x + pad, y: b.y + pad, w: b.w - pad * 2, h: b.h - pad * 2 }
  // 刻线细框
  ctx.strokeStyle = rgba(tone.ink, 0.55)
  ctx.lineWidth = Math.max(1, S * 0.0018)
  ctx.strokeRect(b.x + pad * 0.45, b.y + pad * 0.45, b.w - pad * 0.9, b.h - pad * 0.9)
  const rise = (i: number, n: number): { a: number; dy: number } => {
    const q = clamp01((age - 0.25) * 3 - i * (1.6 / Math.max(4, n)))
    return { a: q, dy: (1 - easeOut(q)) * S * 0.03 }
  }
  if (r.kind === 'phrase') {
    const o: TextOpt = { size: S * 0.07, weight: 800, fam: 'serif', color: tone.ink, accent: tone.accent }
    const lines = breakLines(ctx, r.text, o, inner.w * 0.9, 3)
    o.size = Math.min(o.size, fitText(ctx, lines, o, inner.w * 0.9), (inner.h * 0.78) / Math.max(1, lines.length) / 1.25)
    drawLine(ctx, '“', inner.x + o.size * 0.3, inner.y + o.size * 0.4, 'center', { size: o.size * 2, weight: 800, fam: 'serif', color: rgba(tone.accent, 0.7) })
    const lh = o.size * 1.25
    lines.forEach((ln, i) => drawLine(ctx, ln, inner.x + inner.w / 2, inner.y + inner.h / 2 - ((lines.length - 1) * lh) / 2 + i * lh, 'center', o, (gi, gn) => rise(gi + i * 6, gn)))
    if (r.note) drawLine(ctx, `— ${r.note}`, inner.x + inner.w, inner.y + inner.h - S * 0.01, 'right', { size: Math.min(S * 0.03, o.size * 0.5), weight: 600, fam: 'serif', color: rgba(tone.ink, 0.7) })
    return
  }
  const big: TextOpt = { size: S * (r.kind === 'title' ? 0.12 : 0.11), weight: 900, fam: r.kind === 'title' ? 'serif' : 'heavy', color: tone.ink, accent: tone.accent, spacing: 1.05 }
  const lines = r.text.split('/').map((s) => s.trim()).filter(Boolean).slice(0, 2)
  const noteH = r.note ? inner.h * 0.2 : 0
  big.size = Math.min(big.size, fitText(ctx, lines, big, inner.w * 0.94), (inner.h - noteH) / Math.max(1, lines.length) / 1.15)
  const lh = big.size * 1.12
  const cy = inner.y + (inner.h - noteH) / 2
  lines.forEach((ln, i) => drawLine(ctx, ln, inner.x + inner.w / 2, cy - ((lines.length - 1) * lh) / 2 + i * lh, 'center', big, (gi, gn) => rise(gi + i * 4, gn)))
  // 小字 + 两边刻线
  if (r.note) {
    const ny = inner.y + inner.h - noteH / 2
    const ns = Math.min(noteH * 0.55, S * 0.034)
    const nw = drawLine(ctx, r.note, inner.x + inner.w / 2, ny, 'center', { size: ns, weight: 600, fam: 'serif', color: rgba(tone.ink, 0.78), spacing: 1.15 })
    ctx.fillStyle = tone.accent
    const lw = Math.min(inner.w * 0.18, S * 0.08) * easeOut(prog(age, 0.5, 0.4))
    ctx.fillRect(inner.x + inner.w / 2 - nw / 2 - lw - ns * 0.6, ny - 1, lw, Math.max(2, S * 0.003))
    ctx.fillRect(inner.x + inner.w / 2 + nw / 2 + ns * 0.6, ny - 1, lw, Math.max(2, S * 0.003))
  }
}

export const EB3ENGRAVE_PAINTERS: Record<string, Eb3Painter> = { [ID]: paintEngrave }

/** 效果面板缩略图：雕刻线 + 两块凹槽 */
export function paintEb3EngraveThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (id !== ID) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const tn = TONES.sepia as Tone
  ctx.save()
  ctx.fillStyle = tn.paper
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = tn.ink
  for (let y = 2; y < H; y += Math.max(2, S * 0.05)) {
    ctx.lineWidth = Math.max(0.6, S * 0.012 * (0.4 + 0.6 * Math.abs(Math.sin(y * 0.08))))
    ctx.beginPath()
    for (let x = 0; x <= W; x += 4) {
      const yy = y + Math.sin(x * 0.06 + y * 0.03) * S * 0.03
      if (x) ctx.lineTo(x, yy)
      else ctx.moveTo(x, yy)
    }
    ctx.stroke()
  }
  recess(ctx, S, { x: W * 0.1, y: H * 0.12, w: W * 0.5, h: H * 0.5 }, tn, false, '#3a3a3a', () => undefined)
  recess(ctx, S, { x: W * 0.66, y: H * 0.12, w: W * 0.24, h: H * 0.5 }, tn, false, tn.panel, () => undefined)
  recess(ctx, S, { x: W * 0.1, y: H * 0.72, w: W * 0.8, h: H * 0.16 }, tn, false, tn.panel, () => undefined)
  ctx.restore()
  return true
}
