/**
 * 色彩分割卡点（fx-color-split，effects.ts 的 'mask' 分类）：一张图上画几组遮罩，遮罩里是原色、遮罩外是黑白，
 * 按音乐拍点一组组切换，最后一拍整张恢复原色。
 *
 * - 遮罩（masks，隐藏参数）：几组「状态」，每组是几个形状的并集。坐标是**源画面归一化**（0..1）——
 *   画面被缩放 / 挪位 / 镜像 / 放进别的画幅，遮罩跟着画面内容走，不用重画。形状三种：
 *   - 矩形 {t:'rect', b:[x0,y0,x1,y1], r?: 圆角（短边比例 0..0.5）, a?: 绕中心旋转（度，画面像素空间）}
 *   - 椭圆 {t:'ellipse', b:[x0,y0,x1,y1], a?: 旋转（度）}
 *   - 多边形 {t:'poly', p:[x,y, x,y, …]}
 * - 切换时间（beats，隐藏参数）：「t1,t2,…」相对效果条起点的秒数。S 组遮罩有 S 个切换点：
 *   第 k 个从第 k 组切到第 k+1 组，最后一个切到整张原色（finale=full）。缺的按剩下的时长平均补。
 * - 开头整张黑白（introSec）：效果条开头这么多秒整张黑白，之后才亮第一组（参考片 7 张里 5 张这样开场）。
 * - 成组逐个点亮（reveal，隐藏参数）：[[0, 0.1, 0.2…], …] 每组里每个形状在这一组开始后多少秒亮（一排灯笼、
 *   一排拱门由近到远 / 从左到右一个个亮）。没写 = 一组里的形状一起亮。
 * - 推进方式（build）：switch 切换（上一组变回黑白）/ stack 累加（亮过的留着，越亮越多，最后整张原色）。
 * - 回原图（finaleAnim）：auto 跟切换方式（旧工程口径）/ cut 直接切 / fade 淡入 / spread 颜色从遮罩向外扩散 / wipe 斜向擦开。
 * - 由对话里的「色彩分割遮罩卡点」工具（apps/desktop 的 colorSplitTools.ts）按画面内容和拍点写入；
 *   直接从效果面板拖进来时用三组示例遮罩（中间椭圆 / 左上圆角矩形 / 右下星形）。
 *
 * work 阶段整层改写：快照原色 → 画回黑白（filter grayscale + contrast + brightness）→ 原色按遮罩 destination-in 盖回去 →
 * 描边 / 发光。遮罩画布按参数缓存（一种静止状态一张），切换动画 / 扩散那几帧现画。预览和导出同一条管线。
 *
 * id / 参数名 / 选项值会存进工程，发布后不能改。
 */
import { EffectMembers } from './effectMembers'
import type { ObjectChange, ObjectDescriptor } from './objectLayers'
import { numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { C, R, Sel, T, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'

export const COLOR_SPLIT_ID = 'fx-color-split'

export type ColorSplitBox = [number, number, number, number]
export type ColorSplitShape =
  | { t: 'rect'; b: ColorSplitBox; r?: number; a?: number }
  | { t: 'ellipse'; b: ColorSplitBox; a?: number }
  | { t: 'poly'; p: number[] }
/** 一组遮罩 = 几个形状的并集（同一拍里一起亮的那几处） */
export type ColorSplitState = ColorSplitShape[]

export type ColorSplitEffectDef = { id: string; name: string; category: 'mask'; durationFrames: number; params: MotionParamDef[] }

// ── 参数 ──────────────────────────────────────────────────────────────

export const COLOR_SPLIT_SWITCHES: Array<[string, string]> = [
  ['none', '直接切（卡点最干脆）'],
  ['fade', '淡入淡出'],
  ['pop', '弹出（遮罩从小弹到原大）']
]

export const COLOR_SPLIT_FINALES: Array<[string, string]> = [
  ['full', '整张恢复原色'],
  ['hold', '停在最后一组遮罩']
]

export const COLOR_SPLIT_EDGES: Array<[string, string]> = [
  ['none', '无'],
  ['outline', '描边'],
  ['glow', '发光描边']
]

export const COLOR_SPLIT_BUILDS: Array<[string, string]> = [
  ['switch', '切换（每拍换一处，上一处变回黑白）'],
  ['stack', '累加（亮过的留着，越亮越多）']
]

export const COLOR_SPLIT_FINALE_ANIMS: Array<[string, string]> = [
  ['auto', '跟切换方式'],
  ['cut', '直接切回原图'],
  ['fade', '淡入原色'],
  ['spread', '颜色从遮罩向外扩散'],
  ['wipe', '斜向擦开']
]

const COLOR_SPLIT_PARAMS: MotionParamDef[] = [
  { ...T('__pictureClipId', '原照片片段', ''), hidden:true },
  { ...T('__framingClipId', '原取景片段', ''), hidden:true },
  { ...T('masks', '遮罩（对话里的工具按画面内容写入）', ''), hidden: true },
  { ...T('beats', '切换时间（秒，相对效果条起点）', ''), hidden: true },
  R('gray', '遮罩外黑白程度', 'look', 0, 1, 0.01, 1),
  R('dim', '遮罩外压暗', 'look', 0, 0.8, 0.01, 0),
  R('feather', '遮罩边缘羽化', 'look', 0, 40, 0.5, 2),
  Sel('switchAnim', '切换方式', 'anim', 'none', COLOR_SPLIT_SWITCHES),
  // 细项只在对应选项下起作用（参数体检 12-01）
  { ...sec(R('animSec', '切换用时', 'anim', 0.04, 0.6, 0.01, 0.12)), when: [{ key: 'switchAnim', not: ['none'] }] },
  Sel('finale', '最后一拍', 'anim', 'full', COLOR_SPLIT_FINALES),
  Sel('edge', '遮罩边', 'look', 'none', COLOR_SPLIT_EDGES),
  { ...C('edgeColor', '遮罩边颜色', '#FFFFFF'), when: [{ key: 'edge', not: ['none'] }] },
  { ...R('edgeWidth', '遮罩边粗细', 'look', 0.5, 12, 0.5, 3), when: [{ key: 'edge', not: ['none'] }] },
  // ↓ 参考片拆解后加的（默认值 = 原来的样子，旧的效果条画面不变）
  R('contrast', '遮罩外对比度', 'look', 0.5, 2, 0.01, 1),
  sec(R('introSec', '开头整张黑白', 'anim', 0, 4, 0.01, 0)),
  Sel('build', '遮罩怎么推进', 'anim', 'switch', COLOR_SPLIT_BUILDS),
  { ...T('reveal', '成组逐个点亮的时间（对话里的工具写入）', ''), hidden: true },
  Sel('finaleAnim', '怎么回到原图', 'anim', 'auto', COLOR_SPLIT_FINALE_ANIMS),
  { ...sec(R('finaleSec', '回原图用时', 'anim', 0.08, 1.2, 0.01, 0.3)), when: [{ key: 'finaleAnim', is: ['fade', 'spread', 'wipe'] }] },
  { ...R('wipeAngle', '擦开方向（度，0 向右，-90 向上）', 'anim', -180, 180, 1, -60), when: [{ key: 'finaleAnim', is: ['wipe'] }] }
]

export const COLOR_SPLIT_ASSETS: ColorSplitEffectDef[] = [
  { id: COLOR_SPLIT_ID, name: '色彩分割卡点（遮罩里原色 · 外面黑白）', category: 'mask', durationFrames: 150, params: COLOR_SPLIT_PARAMS }
]

export const COLOR_SPLIT_IDS: ReadonlySet<string> = new Set([COLOR_SPLIT_ID])

// ── 小工具 ────────────────────────────────────────────────────────────

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
function easeOutBack(t: number): number {
  const c1 = 1.70158
  const p = clamp01(t) - 1
  return 1 + (c1 + 1) * p * p * p + c1 * p * p
}
const easeInOut = (v: number): number => {
  const x = clamp01(v)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}
const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const q4 = (v: number): number => Math.round(v * 10000) / 10000

// ── 编码 / 解码（工具写、引擎读，同一份） ─────────────────────────────

/** 坐标允许略出画（贴边的区域膨胀一点、斜线分开的半边画到画外），再远就是坏数据 */
const LIM = 0.5

function boxOf(raw: unknown): ColorSplitBox | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null
  const n = raw.map(finite)
  if (n.some((x) => x === null)) return null
  const [a, b, c, d] = n as number[]
  const x0 = clamp(Math.min(a, c), -LIM, 1 + LIM)
  const x1 = clamp(Math.max(a, c), -LIM, 1 + LIM)
  const y0 = clamp(Math.min(b, d), -LIM, 1 + LIM)
  const y1 = clamp(Math.max(b, d), -LIM, 1 + LIM)
  if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4) return null
  return [x0, y0, x1, y1]
}

function shapeOf(raw: unknown): ColorSplitShape | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (o.t === 'rect' || o.t === 'ellipse') {
    const b = boxOf(o.b)
    if (!b) return null
    const a = clamp(finite(o.a) ?? 0, -360, 360)
    if (o.t === 'ellipse') return a ? { t: 'ellipse', b, a } : { t: 'ellipse', b }
    const r = clamp(finite(o.r) ?? 0, 0, 0.5)
    return { t: 'rect', b, ...(r ? { r } : {}), ...(a ? { a } : {}) }
  }
  if (o.t === 'poly' && Array.isArray(o.p)) {
    const p = o.p.map(finite)
    if (p.length < 6 || p.length % 2 || p.some((x) => x === null)) return null
    return { t: 'poly', p: (p as number[]).map((x) => clamp(x, -LIM, 1 + LIM)) }
  }
  return null
}

const decodeCache = new Map<string, { states: ColorSplitState[]; key: string }>()

function hashText(text: string): string {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return `${(h >>> 0).toString(36)}:${text.length}`
}

function decodeEntry(raw: unknown): { states: ColorSplitState[]; key: string } {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) return { states: [], key: '' }
  const hit = decodeCache.get(text)
  if (hit) return hit
  let states: ColorSplitState[] = []
  try {
    const parsed: unknown = JSON.parse(text)
    if (Array.isArray(parsed)) {
      states = parsed
        .map((s) => (Array.isArray(s) ? s : [s]).map(shapeOf).filter((x): x is ColorSplitShape => Boolean(x)))
        .filter((s) => s.length > 0)
    }
  } catch {
    states = []
  }
  const entry = { states, key: hashText(text) }
  decodeCache.set(text, entry)
  while (decodeCache.size > 64) decodeCache.delete(decodeCache.keys().next().value as string)
  return entry
}

/** 参数 masks → 几组遮罩（坏的形状丢掉，空组丢掉；解析结果按字符串缓存） */
export function decodeColorSplitMasks(raw: unknown): ColorSplitState[] {
  return decodeEntry(raw).states
}

/** 几组遮罩 → 参数 masks（坐标保留 4 位小数） */
export function encodeColorSplitMasks(states: ColorSplitState[]): string {
  const out = states
    .map((state) =>
      state
        .map((sh): ColorSplitShape | null => {
          if (sh.t === 'poly') return sh.p.length >= 6 ? { t: 'poly', p: sh.p.map(q4) } : null
          const b = sh.b.map(q4) as ColorSplitBox
          const a = sh.a ? Math.round(sh.a * 10) / 10 : 0
          if (sh.t === 'ellipse') return a ? { t: 'ellipse', b, a } : { t: 'ellipse', b }
          const r = sh.r ? q4(sh.r) : 0
          return { t: 'rect', b, ...(r ? { r } : {}), ...(a ? { a } : {}) }
        })
        .filter((x): x is ColorSplitShape => Boolean(x))
    )
    .filter((s) => s.length > 0)
  return JSON.stringify(out)
}

/** 切换时间（秒）→ 参数 beats */
export function encodeColorSplitBeats(times: number[]): string {
  return times
    .filter((t) => Number.isFinite(t) && t >= 0)
    .map((t) => String(Math.round(t * 1000) / 1000))
    .join(',')
}

/** 参数 beats → 切换时间（秒，升序） */
export function decodeColorSplitBeats(raw: unknown): number[] {
  const text = typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : ''
  return text
    .split(/[\s,，;；|]+/)
    .map((s) => Number(s))
    .filter((t) => Number.isFinite(t) && t >= 0)
    .sort((a, b) => a - b)
}

const revealCache = new Map<string, number[][]>()

/** 参数 reveal → 每组里每个形状的点亮时间（秒，相对这一组开始；坏数据当没写） */
export function decodeColorSplitReveal(raw: unknown): number[][] {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) return []
  const hit = revealCache.get(text)
  if (hit) return hit
  let out: number[][] = []
  try {
    const parsed: unknown = JSON.parse(text)
    if (Array.isArray(parsed)) {
      out = parsed.map((row) => (Array.isArray(row) ? row.map((t) => clamp(finite(t) ?? 0, 0, 30)) : []))
    }
  } catch {
    out = []
  }
  revealCache.set(text, out)
  while (revealCache.size > 64) revealCache.delete(revealCache.keys().next().value as string)
  return out
}

/** 每组里每个形状的点亮时间 → 参数 reveal（全是 0 = 一起亮，写空串） */
export function encodeColorSplitReveal(offsets: number[][]): string {
  if (!offsets.some((row) => row.some((t) => t > 1e-4))) return ''
  return JSON.stringify(offsets.map((row) => row.map((t) => Math.round(Math.max(0, t) * 1000) / 1000)))
}

/**
 * 切换时间表：S 组遮罩 → S 个切换点（第 k 个从第 k 组切到第 k+1 组，最后一个切到原色）。
 * 给了的照用（不递增 / 早于 start / 超出效果条的丢掉）；缺的从最后一个给定点到效果条结尾平均分，结尾那一份留给原色。
 * start = 开头整张黑白的那段（第一组从这里开始亮）。
 */
export function colorSplitSchedule(stateCount: number, beats: number[], durationSec: number, start = 0): number[] {
  const S = Math.max(0, Math.floor(stateCount))
  if (!S) return []
  const dur = Math.max(0.04, durationSec)
  const out: number[] = []
  let last = clamp(start, 0, dur)
  for (const t of beats) {
    if (out.length >= S) break
    if (!(t > last + 1e-4) || t >= dur - 1e-4) continue
    out.push(t)
    last = t
  }
  const missing = S - out.length
  if (missing > 0) {
    const step = (dur - last) / (missing + 1)
    for (let i = 1; i <= missing; i += 1) out.push(last + step * i)
  }
  return out
}

/** t 秒时在第几组（index = 切换点个数 → 已经是原色），since = 进这一组多久了；start = 第一组从哪开始 */
export function colorSplitPhaseAt(t: number, schedule: number[], start = 0): { index: number; since: number } {
  let index = 0
  while (index < schedule.length && t >= schedule[index]) index += 1
  return { index, since: index ? t - schedule[index - 1] : t - start }
}

type Phase = { kind: 'intro' } | { kind: 'state'; index: number; since: number } | { kind: 'final'; since: number }

/** 这一帧在哪一段：开头黑白 / 第几组 / 回原图之后 */
function phaseOf(item: FxItem, v: MotionValues, stateCount: number): Phase {
  const dur = Math.max(0.04, item.duration ?? 5)
  const intro = clamp(numParam(v, 'introSec', 0), 0, dur * 0.9)
  const hold = strParam(v, 'finale', 'full') === 'hold'
  const full = colorSplitSchedule(stateCount, decodeColorSplitBeats(v.beats), dur, intro)
  // 停在最后一组：最后那个「切到原色」的点不用
  const schedule = hold ? full.slice(0, stateCount - 1) : full
  const t = timeOf(item)
  if (t < intro) return { kind: 'intro' }
  const { index, since } = colorSplitPhaseAt(t, schedule, intro)
  if (index >= stateCount) return { kind: 'final', since }
  return { kind: 'state', index, since }
}

type FinaleKind = 'cut' | 'fade' | 'burst' | 'spread' | 'wipe'

/** 回原图的方式和用时。auto = 旧工程口径：直接切 → 切、淡入淡出 → 淡入、弹出 → 圆形炸开 */
function finaleOf(v: MotionValues): { kind: FinaleKind; sec: number } {
  const anim = strParam(v, 'switchAnim', 'none')
  const animSec = clamp(numParam(v, 'animSec', 0.12), 0.02, 2)
  const legacySec = Math.max(animSec * 2, 0.16)
  const secOf = clamp(numParam(v, 'finaleSec', 0.3), 0.04, 3)
  const f = strParam(v, 'finaleAnim', 'auto')
  if (f === 'cut') return { kind: 'cut', sec: 0 }
  if (f === 'fade' || f === 'spread' || f === 'wipe') return { kind: f, sec: secOf }
  if (anim === 'none') return { kind: 'cut', sec: 0 }
  if (anim === 'fade') return { kind: 'fade', sec: legacySec }
  return { kind: 'burst', sec: legacySec }
}

/**
 * 这一帧已经走到「整张原色」而且收尾动画也结束了吗？
 *
 * effects.ts 用它在末拍把 fx-color-split 从本帧效果链里摘掉：如果剩下只有 fx-transform，图片就能重新走直绘，
 * 不会因为一条已经什么都不做的效果仍绕一次 work 离屏画布、让高分辨率照片多一次双线性取样而变软。
 */
/** Time intervals use the same frame centres, wave quantization and crossfades
 * as planAt. A stack keeps earlier masks alive while the next ones appear. */
export function colorSplitElements(v: MotionValues, total: number, fps: number): ObjectDescriptor[] {
  const decoded = decodeColorSplitMasks(v.masks)
  const states = decoded.length ? decoded : DEMO_STATES
  const dur = Math.max(.04, total / fps)
  const intro = clamp(numParam(v, 'introSec', 0), 0, dur * .9)
  const cuts = colorSplitSchedule(states.length, decodeColorSplitBeats(v.beats), dur, intro)
  const reveal = decodeColorSplitReveal(v.reveal)
  const frameAt = (t: number) => clamp(Math.ceil(t * fps - .5 - 1e-9), 0, total)
  const hold = strParam(v, 'finale', 'full') === 'hold'
  const stack = strParam(v, 'build', 'switch') === 'stack'
  const fade = strParam(v, 'switchAnim', 'none') === 'fade' ? clamp(numParam(v, 'animSec', .12), .02, 2) : 0
  const final = cuts[cuts.length - 1]
  const endMasks = hold ? total : frameAt(final + finaleOf(v).sec)
  const nodes: ObjectDescriptor[] = [{key:'cs-base', name:'底片 · 去色与压暗', kind:'image', children:[]}]
  let earliest = total
  for (const [i,state] of states.entries()) {
    const begin = i ? cuts[i - 1] : intro
    const last = i === states.length - 1
    const until = stack || last ? endMasks : frameAt(Math.min(cuts[i] + fade, hold && i === states.length - 2 ? dur : cuts[i + 1]))
    for (const j of state.keys()) {
      const delta = Math.round(Math.max(0, reveal[i]?.[j] ?? 0) * 1000) / 1000
      let start = frameAt(begin + delta - 1e-6)
      // Once a wave becomes a background or fading mask, the renderer
      // includes every shape, even if an authored offset exceeded the beat.
      if (!last || !hold) start = Math.min(start, frameAt(cuts[i]))
      if (start >= until) continue
      earliest = Math.min(earliest, start)
      nodes.push({key:'cs-mask/'+i+'/'+j, name:'第 '+(i+1)+' 拍 · 彩色遮罩 '+(j+1),
        kind:'image', children:[], startFrame:start, endFrame:until})
    }
  }
  if (earliest < endMasks && ['outline','glow'].includes(strParam(v,'edge','none'))) {
    nodes.push({key:'cs-edge', name:v.edge === 'glow' ? '遮罩发光' : '遮罩描边', kind:'shape',
      color:strParam(v,'edgeColor','#ffffff'), children:[], startFrame:earliest, endFrame:endMasks})
  }
  if (!hold && frameAt(final) < total) {
    nodes.push({key:'cs-finale', name:'恢复原色', kind:'image', children:[], startFrame:frameAt(final), endFrame:total})
  }
  return nodes
}

export function colorSplitPassThrough(item: FxItem, v: MotionValues): boolean {
  if (strParam(v, 'finale', 'full') === 'hold') return false
  const stateCount = decodeColorSplitMasks(v.masks).length || DEMO_STATES.length
  if (v.__objectState) {
    const parts = membersOf(item,v)
    if (parts.keys.has('cs-finale')) {
      const active = parts.at('cs-finale',timeOf(item)).find(e => (e.alpha ?? 1) > 0)
      if (!active || (active.alpha ?? 1) < 1) return false
      item = {...item,time:active.time,frameSec:0}
    }
  }
  const phase = phaseOf(item, v, stateCount)
  if (phase.kind !== 'final') return false
  const fin = finaleOf(v)
  return fin.kind === 'cut' || phase.since >= fin.sec
}

/** 没写遮罩（从面板直接拖进来）时的三组示例 */
function starPoly(cx: number, cy: number, r: number, ri: number): number[] {
  const p: number[] = []
  for (let i = 0; i < 10; i += 1) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? ri : r
    p.push(q4(cx + Math.cos(ang) * rr), q4(cy + Math.sin(ang) * rr))
  }
  return p
}

const DEMO_STATES: ColorSplitState[] = [
  [{ t: 'ellipse', b: [0.3, 0.3, 0.7, 0.7] }],
  [{ t: 'rect', b: [0.08, 0.08, 0.48, 0.42], r: 0.08 }],
  [{ t: 'poly', p: starPoly(0.64, 0.64, 0.24, 0.1) }]
]

// ── 几何：源画面归一化 → work 画布 ───────────────────────────────────

/** 和 fxTrack.SrcMap 同一口径：画面画在 box 里，镜像效果再整张翻 */
export type ColorSplitMap = { box: Box; W: number; H: number; flipX: boolean; flipY: boolean }

function toWork(m: ColorSplitMap, u: number, v: number): [number, number] {
  let x = m.box.x + u * m.box.w
  let y = m.box.y + v * m.box.h
  if (m.flipX) x = m.W - x
  if (m.flipY) y = m.H - y
  return [x, y]
}

function roundRect(p: Path2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  if (rr < 0.5) {
    p.rect(x, y, w, h)
    return
  }
  p.moveTo(x + rr, y)
  p.arcTo(x + w, y, x + w, y + h, rr)
  p.arcTo(x + w, y + h, x, y + h, rr)
  p.arcTo(x, y + h, x, y, rr)
  p.arcTo(x, y, x + w, y, rr)
  p.closePath()
}

/** 形状的外接框（源画面归一化） */
function shapeBox(sh: ColorSplitShape): ColorSplitBox {
  if (sh.t !== 'poly') return sh.b
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (let i = 0; i + 1 < sh.p.length; i += 2) {
    x0 = Math.min(x0, sh.p[i])
    x1 = Math.max(x1, sh.p[i])
    y0 = Math.min(y0, sh.p[i + 1])
    y1 = Math.max(y1, sh.p[i + 1])
  }
  return [x0, y0, x1, y1]
}

/** 形状的中心（work 像素） */
function centerOf(sh: ColorSplitShape, m: ColorSplitMap): [number, number] {
  const b = shapeBox(sh)
  return toWork(m, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
}

/**
 * 一个形状的路径（work 像素），scale = 绕自己中心缩放（弹出动画）。
 * 所有形状都按屏幕上的顺时针走：一组遮罩合成一条路径按 nonzero 填，重叠处不会挖出洞。
 */
function shapePath(sh: ColorSplitShape, m: ColorSplitMap, scale: number, into: Path2D): void {
  if (sh.t === 'poly') {
    const n = Math.floor(sh.p.length / 2)
    const pts: Array<[number, number]> = []
    for (let i = 0; i < n; i += 1) pts.push(toWork(m, sh.p[i * 2], sh.p[i * 2 + 1]))
    let area = 0
    for (let i = 0; i < n; i += 1) {
      const [ax, ay] = pts[i]
      const [bx, by] = pts[(i + 1) % n]
      area += ax * by - bx * ay
    }
    if (area < 0) pts.reverse()
    const [cx, cy] = centerOf(sh, m)
    pts.forEach(([x, y], i) => {
      const X = cx + (x - cx) * scale
      const Y = cy + (y - cy) * scale
      if (i) into.lineTo(X, Y)
      else into.moveTo(X, Y)
    })
    into.closePath()
    return
  }
  const [x0, y0, x1, y1] = sh.b
  const [cx, cy] = toWork(m, (x0 + x1) / 2, (y0 + y1) / 2)
  const w = Math.max(1, Math.abs(x1 - x0) * m.box.w * scale)
  const h = Math.max(1, Math.abs(y1 - y0) * m.box.h * scale)
  // 镜像一次，转向就反过来（翻两次等于转 180°，方向不变）
  const deg = (sh.a ?? 0) * (m.flipX !== m.flipY ? -1 : 1)
  const ang = (deg * Math.PI) / 180
  if (sh.t === 'ellipse') {
    into.moveTo(cx + Math.cos(ang) * (w / 2), cy + Math.sin(ang) * (w / 2))
    into.ellipse(cx, cy, w / 2, h / 2, ang, 0, Math.PI * 2)
    into.closePath()
    return
  }
  const r = Math.min(w, h) * clamp(sh.r ?? 0, 0, 0.5)
  if (!deg) {
    roundRect(into, cx - w / 2, cy - h / 2, w, h, r)
    return
  }
  const local = new Path2D()
  roundRect(local, -w / 2, -h / 2, w, h, r)
  into.addPath(local, new DOMMatrix().translate(cx, cy).rotate(deg))
}

function shapesPath(shapes: ColorSplitShape[], m: ColorSplitMap, scale: number): Path2D {
  const path = new Path2D()
  for (const sh of shapes) shapePath(sh, m, scale, path)
  return path
}

/** 一组形状在 work 上的外接框（像素） */
function shapesWorkBox(shapes: ColorSplitShape[], m: ColorSplitMap): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const sh of shapes) {
    const b = shapeBox(sh)
    for (const [u, v] of [
      [b[0], b[1]],
      [b[2], b[3]]
    ]) {
      const [x, y] = toWork(m, u, v)
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  }
  if (!Number.isFinite(x0)) return { x0: m.W / 2, y0: m.H / 2, x1: m.W / 2, y1: m.H / 2 }
  return { x0, y0, x1, y1 }
}

/** 一组遮罩在 work 上的中心（收尾「颜色从遮罩炸开 / 扩散」的圆心）：各形状中心按面积加权 */
function stateCenter(shapes: ColorSplitShape[], m: ColorSplitMap): [number, number] {
  let sx = 0
  let sy = 0
  let sw = 0
  for (const sh of shapes) {
    const b = shapeBox(sh)
    const w = Math.max(1e-4, (b[2] - b[0]) * (b[3] - b[1]))
    const [x, y] = centerOf(sh, m)
    sx += x * w
    sy += y * w
    sw += w
  }
  return sw > 0 ? [sx / sw, sy / sw] : [m.W / 2, m.H / 2]
}

// ── 遮罩画布 ──────────────────────────────────────────────────────────

/** 遮罩画布里的一层：几个形状 × 透明度 × 缩放（淡入淡出 = 两层按 lighter 相加 = 线性插值） */
type MaskLayer = { shapes: ColorSplitShape[]; alpha: number; scale: number; edit?: ObjectChange }

/** 收尾时额外画进遮罩的部分：圆形炸开（硬边）/ 柔边圆扩散 / 斜向擦开 */
type Extra =
  | { t: 'burst'; x: number; y: number; r: number }
  | { t: 'spread'; x: number; y: number; r: number; soft: number }
  | { t: 'wipe'; dx: number; dy: number; front: number; soft: number }

function paintMask(c: CanvasRenderingContext2D, W: number, H: number, layers: MaskLayer[], m: ColorSplitMap, featherPx: number, extra?: Extra, extraOpacity = 1): void {
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = 1
  c.filter = 'none'
  c.clearRect(0, 0, W, H)
  if (featherPx > 0.3) c.filter = `blur(${featherPx.toFixed(2)}px)`
  c.fillStyle = '#ffffff'
  let drawn = 0
  for (const layer of layers) {
    if (layer.alpha <= 0.002 || !layer.shapes.length) continue
    c.globalCompositeOperation = drawn ? 'lighter' : 'source-over'
    c.globalAlpha = clamp01(layer.alpha)
    const path = layerPath(layer, m)
    if (extra?.t === 'burst' && extra.r > 0.5 && layers.length === 1 && layer.alpha === 1 && extraOpacity === 1) {
      // 单独起一段子路径：不然 arc 会从上一个形状的起点连一条线过来，填出一块楔形
      path.moveTo(extra.x + extra.r, extra.y)
      path.arc(extra.x, extra.y, extra.r, 0, Math.PI * 2)
      path.closePath()
    }
    c.fill(path, 'nonzero')
    drawn += 1
  }
  if (extra?.t === 'burst' && extra.r > .5 && (!drawn || layers.length !== 1 || layers[0].alpha !== 1 || extraOpacity !== 1)) {
    c.globalCompositeOperation = drawn ? 'lighter' : 'source-over'
    c.globalAlpha = extraOpacity
    c.beginPath()
    c.arc(extra.x, extra.y, extra.r, 0, Math.PI * 2)
    c.fill()
  }
  if (extra && extra.t !== 'burst') {
    // 柔边本身就是渐变，不再叠羽化（也省一次整幅模糊）
    c.filter = 'none'
    c.globalCompositeOperation = drawn ? 'lighter' : 'source-over'
    c.globalAlpha = extraOpacity
    let g: CanvasGradient
    if (extra.t === 'spread') {
      g = c.createRadialGradient(extra.x, extra.y, Math.max(0, extra.r - extra.soft), extra.x, extra.y, Math.max(1, extra.r))
    } else {
      const a = extra.front - extra.soft
      g = c.createLinearGradient(extra.dx * a, extra.dy * a, extra.dx * extra.front, extra.dy * extra.front)
    }
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
  }
  c.restore()
}

/** 静止的遮罩（不在切换动画里）按参数缓存：一种状态一张画布，参数 / 画幅 / 摆放不变就逐帧复用 */
type MaskCacheEntry = { key: string; canvas: HTMLCanvasElement }
const maskCache: MaskCacheEntry[] = []
const MASK_CACHE_MAX = 6
const MASK_PIXELS = 12 * 1024 * 1024

export function disposeColorMasks() {
  for (const {canvas} of maskCache.splice(0)) canvas.width = canvas.height = 0
}

function cachedMask(key: string, W: number, H: number, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement | null {
  const at = maskCache.findIndex((e) => e.key === key)
  if (at >= 0) {
    const hit = maskCache[at]
    if (at) {
      maskCache.splice(at, 1)
      maskCache.unshift(hit)
    }
    return hit.canvas
  }
  if (typeof document === 'undefined') return null
  const reuse = maskCache.length >= MASK_CACHE_MAX ? maskCache.pop() : undefined
  const canvas = reuse?.canvas ?? document.createElement('canvas')
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  const c = canvas.getContext('2d')
  if (!c) return null
  paint(c)
  maskCache.unshift({ key, canvas })
  let pixels = maskCache.reduce((n,e)=>n+e.canvas.width*e.canvas.height,0)
  while (pixels > MASK_PIXELS && maskCache.length > 1) {
    const old = maskCache.pop()!.canvas
    pixels -= old.width * old.height
    old.width = old.height = 0
  }
  return canvas
}

// ── 渲染 ──────────────────────────────────────────────────────────────

export interface ColorSplitTools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
  scratch: (slot: string, w: number, h: number) => { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null
  map: ColorSplitMap
}

type Plan = {
  layers: MaskLayer[]
  /** 收尾：原色整张盖回来的程度（淡入原色） */
  full: number
  /** 收尾：炸开 / 扩散 / 擦开 */
  extra?: Extra
  extraOpacity?: number
  /** 描边透明度 */
  edge: number
  /** 可缓存（静止状态）时的键 */
  cacheKey: string | null
}

/**
 * 一组里这一刻已经亮了哪些形状，按点亮时间分成几「波」（同一时刻亮的一波）。
 * reveal 没写 / 写短了 = 那些形状在这一组一开始就亮。
 */
function wavesOf(state: ColorSplitState, offsets: number[] | undefined, since: number): Array<{ shapes: ColorSplitShape[]; at: number }> {
  const waves = new Map<number, ColorSplitShape[]>()
  state.forEach((sh, i) => {
    const at = Math.round(Math.max(0, offsets?.[i] ?? 0) * 1000) / 1000
    if (at > since + 1e-6) return
    const list = waves.get(at) ?? []
    list.push(sh)
    waves.set(at, list)
  })
  return [...waves.entries()].sort((a, b) => a[0] - b[0]).map(([at, shapes]) => ({ at, shapes }))
}

function planAt(item: FxItem, v: MotionValues, m: ColorSplitMap): Plan | null {
  const entry = decodeEntry(v.masks)
  const states = entry.states.length ? entry.states : DEMO_STATES
  const maskKey = entry.states.length ? entry.key : 'demo'
  const S = states.length
  const phase = phaseOf(item, v, S)
  // 开头整张黑白：没有遮罩
  if (phase.kind === 'intro') return { layers: [], full: 0, edge: 0, cacheKey: null }
  const stack = strParam(v, 'build', 'switch') === 'stack'
  const buildKey = stack ? 's' : 'w'
  const anim = strParam(v, 'switchAnim', 'none')
  const animSec = clamp(numParam(v, 'animSec', 0.12), 0.02, 2)
  if (phase.kind === 'final') {
    const fin = finaleOf(v)
    if (fin.kind === 'cut') return null
    const p = clamp01(phase.since / fin.sec)
    if (p >= 1) return null
    // 累加：回原图之前亮着的是全部几组；切换：只有最后一组
    const lastShapes = stack ? states.flat() : states[S - 1]
    const base: MaskLayer = { shapes: lastShapes, alpha: 1, scale: 1 }
    if (fin.kind === 'fade') return { layers: [base], full: easeInOut(p), edge: 1 - p, cacheKey: `${maskKey}|${buildKey}|fin` }
    const [x, y] = stateCenter(lastShapes, m)
    const corners: Array<[number, number]> = [
      [m.box.x, m.box.y],
      [m.box.x + m.box.w, m.box.y],
      [m.box.x, m.box.y + m.box.h],
      [m.box.x + m.box.w, m.box.y + m.box.h]
    ]
    const reach = Math.max(...corners.map(([cx, cy]) => Math.hypot(cx - x, cy - y)), 1)
    if (fin.kind === 'burst') return { layers: [base], full: 0, extra: { t: 'burst', x, y, r: reach * easeInOut(p) }, edge: 1 - p, cacheKey: null }
    if (fin.kind === 'spread') {
      // 颜色从遮罩向外扩散（参考片月亮门：圆里先亮，柔边一圈圈往外推，0.3 秒铺满）
      const wb = shapesWorkBox(lastShapes, m)
      const r0 = 0.35 * Math.hypot(wb.x1 - wb.x0, wb.y1 - wb.y0)
      const soft = Math.max(8, 0.22 * reach)
      const r = r0 + (reach + soft - r0) * easeInOut(p)
      return { layers: [base], full: 0, extra: { t: 'spread', x, y, r, soft }, edge: 1 - p, cacheKey: null }
    }
    // 斜向擦开（参考片茶园：顺着茶垄从左下推到右上）
    const ang = (clamp(numParam(v, 'wipeAngle', -60), -360, 360) * Math.PI) / 180
    const dx = Math.cos(ang)
    const dy = Math.sin(ang)
    const proj = corners.map(([cx, cy]) => cx * dx + cy * dy)
    const lo = Math.min(...proj)
    const hi = Math.max(...proj)
    const soft = Math.max(8, 0.1 * (hi - lo))
    const front = lo + (hi - lo + soft) * easeInOut(p)
    return { layers: [base], full: 0, extra: { t: 'wipe', dx, dy, front, soft }, edge: 1 - p, cacheKey: null }
  }
  const k = phase.index
  const since = phase.since
  const reveal = decodeColorSplitReveal(v.reveal)
  const layers: MaskLayer[] = []
  let moving = false
  // 累加：前面几组一直亮着
  if (stack && k > 0) layers.push({ shapes: states.slice(0, k).flat(), alpha: 1, scale: 1 })
  // 切换 + 淡入淡出：上一组在这一组开头慢慢收掉
  if (!stack && k > 0 && anim === 'fade' && since < animSec) {
    layers.push({ shapes: states[k - 1], alpha: 1 - since / animSec, scale: 1 })
    moving = true
  }
  const waves = wavesOf(states[k], reveal[k], since)
  for (const w of waves) {
    if (anim === 'none') {
      layers.push({ shapes: w.shapes, alpha: 1, scale: 1 })
      continue
    }
    const p = clamp01((since - w.at) / animSec)
    if (p < 1) moving = true
    if (anim === 'fade') layers.push({ shapes: w.shapes, alpha: p, scale: 1 })
    // 弹出：新遮罩从 0.7 倍弹到原大（略冲过头再落定）
    else layers.push({ shapes: w.shapes, alpha: clamp01(p * 4), scale: 0.7 + 0.3 * easeOutBack(p) })
  }
  const shown = waves.reduce((n, w) => n + w.shapes.length, 0)
  return { layers, full: 0, edge: 1, cacheKey: moving ? null : `${maskKey}|${buildKey}|${k}|${shown}|${hashText(String(v.reveal ?? ''))}` }
}

function membersOf(item: FxItem, v: MotionValues) {
  return new EffectMembers({...v, __sampleCenter:(item.frameSec ?? 0) / 2})
}

function layerPath(layer: MaskLayer, m: ColorSplitMap): Path2D {
  const path = shapesPath(layer.shapes, m, layer.scale)
  const e = layer.edit
  if (!e || !(e.x || e.y || e.angle || e.size !== undefined)) return path
  const [cx,cy] = centerOf(layer.shapes[0], m)
  const out = new Path2D()
  const matrix = new DOMMatrix().translate(cx + (e.x ?? 0) * m.box.w, cy + (e.y ?? 0) * m.box.h)
    .rotate(e.angle ?? 0).scale(e.size ?? 1).translate(-cx,-cy)
  out.addPath(path, matrix)
  return out
}

/** Preserve native compound paths for unchanged waves (including overlapping
 * polygons). Only edited instances get a new path and their own source clock. */
function editablePlan(item: FxItem, v: MotionValues, m: ColorSplitMap, parts: EffectMembers): Plan | null {
  if (!parts.keys.has('cs-base')) return planAt(item,v,m)
  const time = timeOf(item)
  const decoded = decodeColorSplitMasks(v.masks)
  const states = decoded.length ? decoded : DEMO_STATES
  const local = (t:number): FxItem => ({...item, time:t, frameSec:0})
  const memo = new Map<number,Plan | null>()
  function sample(t:number): Plan | null {
    if (!memo.has(t)) memo.set(t,planAt(local(t),v,m))
    return memo.get(t) ?? null
  }
  const finals = parts.keys.has('cs-finale') ? parts.at('cs-finale',time) : []
  const active = finals.find(e => (e.alpha ?? 1) > 0)
  const isFinal = phaseOf(item,v,states.length).kind === 'final'
  const source = active ? sample(active.time) : isFinal ? planAt(item,{...v,finale:'hold'},m) : sample(time)
  const amount = active ? clamp01(active.alpha ?? 1) : 0
  if (!source && amount === 1) return null
  const plan: Plan = source ? {...source} : {layers:[],full:1,edge:0,cacheKey:null}
  if (active && amount < 1) {
    plan.full *= amount
    plan.edge = 1 - (1 - plan.edge) * amount
    plan.extraOpacity = amount
  }
  const visible = new Map<ColorSplitShape,MaskLayer>()
  for (const layer of plan.layers) for (const shape of layer.shapes) visible.set(shape,layer)
  const keep = new Set<ColorSplitShape>()
  const extra: MaskLayer[] = []
  for (const [i,state] of states.entries()) for (const [j,shape] of state.entries()) {
    const key = 'cs-mask/'+i+'/'+j
    if (!parts.keys.has(key)) continue
    const native = visible.get(shape)
    for (const edit of parts.at(key,time)) {
      if (edit.alpha === 0) continue
      const same = Math.abs(edit.time - time) < 1e-6
      const layer = same ? native : sample(edit.time)?.layers.find(l => l.shapes.includes(shape))
      if (!layer) continue
      if (same && !keep.has(shape) && Object.keys(edit).length === 2) keep.add(shape)
      else extra.push({...layer, shapes:[shape], alpha:layer.alpha * (edit.alpha ?? 1), edit})
    }
  }
  if (extra.length || keep.size !== visible.size) {
    plan.layers = plan.layers.map(l=>({...l,shapes:l.shapes.filter(sh=>keep.has(sh))}))
      .filter(l=>l.shapes.length).concat(extra)
    plan.cacheKey = null
  }
  return plan
}

function strokeEdges(ctx: Ctx, plan: Plan, m: ColorSplitMap, v: MotionValues, k: number): void {
  const kind = strParam(v, 'edge', 'none')
  if (kind !== 'outline' && kind !== 'glow') return
  if (plan.edge <= 0.01) return
  const color = strParam(v, 'edgeColor', '#FFFFFF') || '#FFFFFF'
  const width = Math.max(0.75, clamp(numParam(v, 'edgeWidth', 3), 0.25, 40) * k)
  // 只描在画面范围里（贴边的遮罩不把线画到画外的透明处）
  const [ax, ay] = toWork(m, 0, 0)
  const [bx, by] = toWork(m, 1, 1)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.beginPath()
  ctx.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay))
  ctx.clip()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineJoin = 'round'
  ctx.globalCompositeOperation = 'source-over'
  if (kind === 'glow') {
    ctx.shadowColor = color
    ctx.shadowBlur = width * 4
  }
  for (const layer of plan.layers) {
    const a = clamp01(layer.alpha * plan.edge)
    if (a <= 0.01 || !layer.shapes.length) continue
    ctx.globalAlpha = a
    ctx.stroke(layerPath(layer,m))
  }
  ctx.restore()
}

/** 色彩分割卡点：取这一层最后一个（同一层叠两个没有意义） */
export function applyColorSplitWork(work: HTMLCanvasElement, ctx: Ctx, effects: FxItem[], tools: ColorSplitTools): void {
  let item: FxItem | undefined
  for (const e of effects) if (e.id === COLOR_SPLIT_ID) item = e
  if (!item) return
  const W = work.width
  const H = work.height
  const m = tools.map
  if (W < 2 || H < 2 || m.box.w < 2 || m.box.h < 2) return
  const v = tools.values(item)
  const parts = membersOf(item,v)
  const plan = editablePlan(item, v, m, parts)
  if (!plan) return
  const base = parts.first('cs-base',timeOf(item))
  const amount = clamp01(base.alpha ?? 1)
  const gray = clamp01(numParam(v, 'gray', 1)) * amount
  const dim = clamp(numParam(v, 'dim', 0), 0, 0.95) * amount
  const contrast = 1 + (clamp(numParam(v,'contrast',1)*(base.contrast ?? 1),0.2,3) - 1) * amount
  const k = Math.min(W, H) / 1080
  const featherPx = clamp(numParam(v, 'feather', 2), 0, 80) * k
  const snap = tools.snapshot('color-split', work)
  if (!snap) return
  const needMask = plan.layers.some((l) => l.alpha > 0.002 && l.shapes.length > 0) || Boolean(plan.extra)
  let mask: HTMLCanvasElement | null = null
  if (needMask && plan.cacheKey) {
    const b = m.box
    const key = [W, H, b.x.toFixed(2), b.y.toFixed(2), b.w.toFixed(2), b.h.toFixed(2), m.flipX ? 1 : 0, m.flipY ? 1 : 0, featherPx.toFixed(2), plan.cacheKey].join('|')
    mask = cachedMask(key, W, H, (c) => paintMask(c, W, H, plan.layers, m, featherPx))
  } else if (needMask) {
    const scratch = tools.scratch('color-split-mask', W, H)
    if (scratch) {
      paintMask(scratch.ctx, W, H, plan.layers, m, featherPx, plan.extra, plan.extraOpacity)
      mask = scratch.canvas
    }
  }
  const fg = mask ? tools.scratch('color-split-fg', W, H) : null
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  try {
    // 遮罩外：同一幅画面去色 / 提对比 / 压暗（参考片口径：黑白底压到原亮度的四五成，彩色那一处才跳出来）
    ctx.clearRect(0, 0, W, H)
    const filters: string[] = []
    if (gray > 0.001) filters.push(`grayscale(${gray.toFixed(3)})`)
    if (Math.abs(contrast - 1) > 0.001) filters.push(`contrast(${contrast.toFixed(3)})`)
    if (dim > 0.001) filters.push(`brightness(${(1 - dim).toFixed(3)})`)
    ctx.filter = filters.length ? filters.join(' ') : 'none'
    ctx.drawImage(snap, 0, 0)
    ctx.filter = 'none'
    // 遮罩里：原色盖回去
    if (mask && fg) {
      fg.ctx.drawImage(snap, 0, 0)
      fg.ctx.globalCompositeOperation = 'destination-in'
      fg.ctx.drawImage(mask, 0, 0)
      fg.ctx.globalCompositeOperation = 'source-over'
      ctx.drawImage(fg.canvas, 0, 0)
    }
    if (plan.full > 0.001) {
      ctx.globalAlpha = clamp01(plan.full)
      ctx.drawImage(snap, 0, 0)
      ctx.globalAlpha = 1
    }
  } finally {
    ctx.restore()
  }
  for (const e of parts.at('cs-edge',timeOf(item))) {
    const edge = plan.edge * (e.alpha ?? 1)
    if (edge > .01) strokeEdges(ctx, {...plan,edge}, m, e.tint ? {...v,edgeColor:e.tint} : v, k*(e.size ?? 1))
  }
}

// ── 缩略图（没有示例素材时） ──────────────────────────────────────────

function thumbScene(ctx: Ctx, w: number, h: number, color: boolean): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, color ? '#6EC3FF' : '#B4B4B4')
  sky.addColorStop(1, color ? '#FFD39A' : '#DADADA')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  const bx = w * 0.22
  const by = h * 0.2
  const bw = w * 0.56
  const bh = h * 0.8
  ctx.fillStyle = color ? '#D9714A' : '#7E7E7E'
  ctx.fillRect(bx, by, bw, bh)
  ctx.fillStyle = color ? '#2F7D5B' : '#5A5A5A'
  ctx.fillRect(0, h * 0.86, w, h * 0.14)
  const cols = 3
  const rows = 4
  const ww = (bw * 0.6) / cols
  const wh = (bh * 0.5) / rows
  for (let r = 0; r < rows; r += 1)
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = color ? ((r + c) % 2 ? '#FFE27A' : '#7FD6FF') : (r + c) % 2 ? '#D2D2D2' : '#B0B0B0'
      ctx.fillRect(bx + bw * 0.12 + c * (ww * 1.35), by + bh * 0.1 + r * (wh * 1.45), ww, wh)
    }
}

export function paintColorSplitThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (id !== COLOR_SPLIT_ID) return false
  ctx.save()
  thumbScene(ctx, width, height, false)
  // 两扇窗 + 一块天空透出原色
  const bx = width * 0.22
  const by = height * 0.2
  const bw = width * 0.56
  const bh = height * 0.8
  const ww = (bw * 0.6) / 3
  const wh = (bh * 0.5) / 4
  const clip = new Path2D()
  clip.rect(bx + bw * 0.12, by + bh * 0.1, ww, wh)
  clip.rect(bx + bw * 0.12 + 2 * (ww * 1.35), by + bh * 0.1 + 2 * (wh * 1.45), ww, wh)
  clip.ellipse(width * 0.86, height * 0.14, width * 0.12, height * 0.1, 0, 0, Math.PI * 2)
  ctx.clip(clip)
  thumbScene(ctx, width, height, true)
  ctx.restore()
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.lineWidth = Math.max(1, Math.min(width, height) * 0.012)
  ctx.stroke(clip)
  ctx.restore()
  return true
}
