/**
 * 三维动效「十万个不小心 · 二维 MG」整集动效（eb7o-episode）：3D 版（风格 7，3D合成三渲二）的二维 MG 版本。
 *
 * 一整集是一段动效片段，编排 plan 是 JSON（编排工具 配音版 / 编排工具 说唱版按配音 / 歌词时间生成）：
 *   横版侧视的扁平 MG 布景（地面以下是剖面：粪坑、池塘里看得见）+ 二维小人主角（走位、19 个动作、18 种表情）
 *   + 场景里的讲解（标签、分子球棍、冒气泡、臭气、苍蝇、细菌、箭头、道具、对白气泡、放大镜看器官）
 *   + 每句一个机位（全景 / 中景 / 近景 / 剖面 / 低机位 / 慢摇，句与句之间推拉摇移）
 *   + 屏幕上的卡通卡片（节目角标、开场大标题、章节牌 + 进度条、学科标签、知识卡、警告牌、建议清单、大字）；
 * 说唱版另外：镜头和主角跟着拍子顿、副歌时主角跳舞 + 背后放射光、卡拉 OK 式的歌词（唱到哪个字亮到哪个字）。
 *
 * 卡片的画法和 3D 版同一份（scene3d/toonCard.ts），两个版本的片头、章节、知识卡长得一样。
 */
import type { MotionAssetDef } from './motion'
import { motion, P, type M } from './motionLib/kit'
import { effectFont } from './effectFonts'
import { drawToonCard, subjectColor, toonCardSizeWith, type ToonCardDesc, type ToonCardKind } from './scene3d/toonCard'
import {
  O2_ACTS,
  O2_INK,
  O2_LOOKS,
  O2_MOLS,
  O2_ORGANS,
  O2_PROPS,
  backOut,
  clamp,
  disc,
  drawFly,
  drawGerm,
  drawHero,
  drawMol,
  drawOrgan,
  drawProp,
  easeIn,
  easeOut,
  faceExpressionOf,
  hash,
  lerp,
  mixPose,
  organBg,
  poseOf,
  rgba,
  seg,
  smooth,
  type FaceExpression,
  type G,
  type O2HeroLook
} from './fxEb7Oops2dKit'
import { O2_SETS, o2Set, type O2Hole, type O2SetDef, type O2View } from './fxEb7Oops2dSets'

export { O2_ACTS, O2_LOOKS, O2_MOLS, O2_ORGANS, O2_PROPS, O2_SETS }
export type { O2SetDef }

export const EB7O_MOTION_ID = 'eb7o-episode'

// ── 编排（工具写、动效读）────────────────────────────────────────────

export type O2Part = 'hook' | 'what' | 'process' | 'result' | 'advice'
export const O2_PARTS: ReadonlyArray<{ id: O2Part; cn: string }> = [
  { id: 'hook', cn: '开场' },
  { id: 'what', cn: '会发生什么' },
  { id: 'process', cn: '过程' },
  { id: 'result', cn: '结果' },
  { id: 'advice', cn: '总结和建议' }
]

export type O2Move = 'fall' | 'sink' | 'emerge' | 'climb' | 'jump' | 'faint' | 'shake' | 'hide' | 'show' | 'spin'
export const O2_MOVES: ReadonlyArray<{ id: O2Move; cn: string }> = [
  { id: 'fall', cn: '掉下去（往后一倒、整个人没进坑里 / 水里：布景有坑就掉进坑）' },
  { id: 'sink', cn: '慢慢往下沉' },
  { id: 'emerge', cn: '冒出头来（露出头和肩膀扑腾）' },
  { id: 'climb', cn: '爬上来（回到坑边地面）' },
  { id: 'jump', cn: '原地跳一下' },
  { id: 'faint', cn: '晕倒（往后倒在地上）' },
  { id: 'shake', cn: '吓得发抖' },
  { id: 'hide', cn: '消失（缩没）' },
  { id: 'show', cn: '出现（弹出来）' },
  { id: 'spin', cn: '原地转一圈（晕头转向）' }
]

export type O2Cam = 'wide' | 'mid' | 'close' | 'top' | 'low' | 'orbit'
export const O2_CAMS: ReadonlyArray<{ id: O2Cam; cn: string }> = [
  { id: 'wide', cn: '全景（交代环境）' },
  { id: 'mid', cn: '中景（人和身边的东西）' },
  { id: 'close', cn: '近景（看表情）' },
  { id: 'top', cn: '剖面（镜头往地下沉，看坑里 / 水下）' },
  { id: 'low', cn: '低机位（地平线压低、画面微斜，紧张）' },
  { id: 'orbit', cn: '慢摇（讲原理时镜头慢慢横移）' }
]

export type O2Item =
  | { k: 'label'; text: string; sub: string; at: string | null }
  | { k: 'mol'; id: string; at: string | null }
  | { k: 'gas'; at: string | null; color: string; n: number }
  | { k: 'stink'; at: string | null }
  | { k: 'flies'; at: string | null; n: number }
  | { k: 'germ'; at: string | null; n: number }
  | { k: 'arrow'; at: string | null }
  | { k: 'prop'; id: string; at: string | null; scale: number }
  | { k: 'bubble'; text: string }
  | { k: 'zoom'; id: string; text: string }
  | { k: 'fact'; big: string; text: string; sub: string }
  | { k: 'warn'; text: string }
  | { k: 'tip'; text: string }
  | { k: 'big'; text: string }

export const O2_ITEM_KINDS: ReadonlyArray<{ id: O2Item['k']; cn: string }> = [
  { id: 'label', cn: '场景里的标签（text 主字、sub 第二行，at 钉在哪）' },
  { id: 'mol', cn: '分子球棍（id：h2s / ch4 / nh3 / co2 / co / o2 / h2o，会慢慢转）' },
  { id: 'gas', cn: '往上冒的气泡（毒气、沼气；color 气泡颜色，n 几个）' },
  { id: 'stink', cn: '飘着的臭气（绿色波浪线）' },
  { id: 'flies', cn: '绕圈飞的苍蝇（n 几只）' },
  { id: 'germ', cn: '细菌（n 几个，会扭）' },
  { id: 'arrow', cn: '指着那里的大箭头' },
  { id: 'prop', cn: '临时摆一个道具（id 见道具表，scale 百分比）' },
  { id: 'bubble', cn: '主角头上的对白气泡（text）' },
  { id: 'zoom', cn: '放大镜看身体里面（id：lung 肺 / heart 心脏 / brain 大脑 / stomach 胃 / blood 血液 / skin 皮肤 / nose 鼻子 / cell 细胞，text 说明）' },
  { id: 'fact', cn: '屏幕上的知识卡（big 大数字、text 一句话、sub 学科）' },
  { id: 'warn', cn: '屏幕上的警告牌（text）' },
  { id: 'tip', cn: '建议清单的一条（text；出来以后一直留到片尾）' },
  { id: 'big', cn: '屏幕正中砸下来的大字（text，4–8 个字最好）' }
]

export type O2Beat = {
  say: string
  part: O2Part
  act: string
  face: string
  go: string | null
  run: boolean
  move: O2Move | ''
  cam: O2Cam | ''
  on: string | null
  cut: boolean
  talk: boolean
  subject: string
  show: O2Item[]
  /** 片段内秒：这一句开始（镜头、讲解换上）/ 结束（下一句开始） */
  t0: number
  t1: number
  /** move / act 晚多少秒开始（念到 when 那几个字） */
  moveAt: number
  /** 这一句真正开口 / 唱到的时间（嘴动、歌词亮） */
  s0: number
  s1: number
  /** 说唱：这一句是副歌 */
  hook?: boolean
}

/** 说唱版的一行歌词（副歌那几行不属于任何一句讲解） */
export type O2Line = { t0: number; t1: number; text: string; hook: boolean }

export type O2Plan = {
  v: 1
  mode: 'voice' | 'rap'
  set: string
  title: string
  badge: string
  hero: { look: string; shirt?: string; pants?: string; skin?: string; hatColor?: string; hat?: boolean | null; mustache?: boolean | null; name?: string }
  duration: number
  beats: O2Beat[]
  lines?: O2Line[]
  bpm?: number
  /** 第一拍在几秒（说唱：歌的第一个重拍） */
  beat0?: number
  accent?: string
}

// ── 预先排好的时间轴 ──────────────────────────────────────────────────

type Key = { t: number; v: number; ease?: 'out' | 'in' | 'linear' }
type Track = Key[]

function at(track: Track, t: number, def = 0): number {
  if (!track.length) return def
  const first = track[0] as Key
  if (t <= first.t) return first.v
  for (let i = 1; i < track.length; i += 1) {
    const b = track[i] as Key
    if (t <= b.t) {
      const a = track[i - 1] as Key
      const u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1
      const k = b.ease === 'linear' ? u : b.ease === 'out' ? easeOut(u) : b.ease === 'in' ? easeIn(u) : smooth(u)
      return a.v + (b.v - a.v) * k
    }
  }
  return (track[track.length - 1] as Key).v
}

function holdAt<T>(list: Array<[number, T]>, t: number, def: T): [number, T, number, T] {
  let cur: [number, T] = [-1, def]
  let prev: [number, T] = [-1, def]
  for (const x of list) {
    if (x[0] > t) break
    prev = cur
    cur = x
  }
  return [cur[0], cur[1], prev[0], prev[1]]
}

type Cue = { at: number; id: string; volume: number }

type Item = O2Item & { s0: number; s1: number; beat: number; slot: number }

type Model = {
  plan: O2Plan
  set: O2SetDef
  hole: O2Hole | null
  xs: Track
  ys: Track
  scale: Track
  dirs: Array<[number, number]>
  spins: Array<[number, number]>
  shakes: Array<[number, number]>
  acts: Array<[number, string]>
  faces: Array<[number, FaceExpression]>
  items: Item[]
  sfx: Cue[]
  bpm: number
  beat0: number
}

const HERO_H = 210
const WALK = 360
const RUN = 720

function spotX(set: O2SetDef, ref: string | null | undefined): number | null {
  if (!ref) return null
  const s = set.spots[ref]
  return s ? s.x : null
}

function build(plan: O2Plan): Model {
  const set = o2Set(plan.set)
  const hole = set.hole ? (set.holes[set.hole] ?? null) : null
  const beats = plan.beats
  const xs: Track = []
  const ys: Track = []
  const scale: Track = [{ t: 0, v: 1 }]
  const dirs: Array<[number, number]> = [[0, 1]]
  const spins: Array<[number, number]> = []
  const shakes: Array<[number, number]> = []
  const acts: Array<[number, string]> = []
  const faces: Array<[number, FaceExpression]> = [[0, 'neutral']]
  const sfx: Cue[] = []
  const start = spotX(set, set.start) ?? 0
  let x = start
  let y = 0
  let under = false
  const push = (t: number, nx: number, ny: number, ease?: Key['ease']): void => {
    while (xs.length > 1 && (xs[xs.length - 1] as Key).t > t - 0.01) {
      xs.pop()
      ys.pop()
    }
    xs.push({ t, v: nx, ease })
    ys.push({ t, v: ny, ease })
    x = nx
    y = ny
  }
  push(0, start, 0)
  const walkTo = (t: number, to: number, run: boolean, maxDur: number): number => {
    const dist = Math.abs(to - x)
    if (dist < 24) return t
    const dur = Math.min(maxDur, Math.max(0.5, dist / (run ? RUN : WALK)))
    dirs.push([t, Math.sign(to - x)])
    push(t, x, y)
    push(t + dur, to, y, 'linear')
    acts.push([t, run ? 'run' : 'walk'])
    return t + dur
  }
  const defaultAct = plan.mode === 'rap' ? 'rap' : 'idle'
  /** 每句的 move 真正开始的时刻（走到坑边、念到 when 之后）：大字「扑通！」对着它砸下来 */
  const moveT: number[] = []
  beats.forEach((b) => {
    const dur = Math.max(0.6, b.t1 - b.t0)
    let t = b.t0
    let act = b.act
    let walked = false
    const dest = spotX(set, b.go)
    if (dest !== null && !under) {
      const t2 = walkTo(t, dest, b.run, dur * 0.85)
      walked = t2 > t
      t = t2
    }
    const tm = b.t0 + b.moveAt
    if (b.moveAt > 0 && tm > t) {
      push(tm, x, y)
      t = tm
    }
    // 掉下去 / 沉下去：布景有坑就走到坑边掉进坑里
    let hx = x
    if ((b.move === 'fall' || b.move === 'sink') && !under && hole) {
      hx = clamp(x, hole.x0 + 70, hole.x1 - 70)
      if (Math.abs(hx - x) > 60) {
        const edge = x < hole.x0 ? hole.x0 - 34 : hole.x1 + 34
        t = walkTo(t, edge, b.run, Math.min(dur * 0.5, 2.2))
        walked = true
        hx = clamp(edge, hole.x0 + 70, hole.x1 - 70)
      }
    }
    moveT.push(b.move ? t + (b.move === 'fall' ? 0.95 : b.move === 'sink' ? 0.6 : 0.1) : -1)
    const deep = hole ? Math.min(hole.surface + 236, hole.depth - 6) : 236
    const emergeY = hole ? hole.surface + 116 : 116
    switch (b.move) {
      case 'fall':
        dirs.push([t, Math.sign(hx - x) || 1])
        push(t + 0.25, x, y)
        push(t + 0.48, (x + hx) / 2, y - 46, 'out')
        push(t + 1.0, hx, hole ? deep : y, 'in')
        acts.push([t + 0.2, 'fallBack'])
        if (!b.face) faces.push([t, 'shocked'])
        sfx.push({ at: t + 0.25, id: 'whoosh-down', volume: 0.45 }, { at: t + 0.98, id: hole ? 'bubble' : 'thud', volume: 0.5 })
        if (hole) {
          under = true
          if (!act) acts.push([t + 1.05, 'flail'])
          push(t + 1.6, hx, emergeY + 40)
        }
        break
      case 'sink':
        push(t, x, y)
        push(t + Math.min(dur, 1.8), hx, hole ? deep : y + 120)
        if (!act) acts.push([t, 'flail'])
        under = Boolean(hole)
        break
      case 'emerge':
        push(t, x, y)
        push(t + 0.45, x, emergeY, 'out')
        if (!act) acts.push([t, 'flail'])
        sfx.push({ at: t + 0.1, id: 'bubble', volume: 0.45 })
        under = Boolean(hole)
        break
      case 'climb': {
        const to = dest !== null ? dest : hole ? (x - hole.x0 < hole.x1 - x ? hole.x0 - 70 : hole.x1 + 70) : x
        dirs.push([t, Math.sign(to - x) || 1])
        push(t, x, y)
        push(t + 0.6, lerp(x, to, 0.35), hole ? hole.surface - 10 : y - 40, 'out')
        push(t + 1.2, to, 0)
        acts.push([t, 'jump'])
        if (!act) act = 'idle'
        t += 1.2
        under = false
        break
      }
      case 'jump':
        push(t, x, y)
        push(t + 0.32, x, y - 76, 'out')
        push(t + 0.65, x, y + 76, 'in')
        acts.push([t, 'jump'])
        sfx.push({ at: t + 0.05, id: 'jump', volume: 0.35 })
        break
      case 'faint':
        acts.push([t, 'fallBack'])
        if (!b.face) faces.push([t, 'dizzy'])
        sfx.push({ at: t + 0.45, id: 'thud', volume: 0.45 })
        break
      case 'shake':
        if (!act) act = 'scared'
        shakes.push([t, b.t1])
        break
      case 'spin':
        spins.push([t, t + 0.9])
        if (!act) act = 'dizzy'
        break
      case 'hide':
        scale.push({ t, v: 1 }, { t: t + 0.25, v: 0, ease: 'in' })
        sfx.push({ at: t + 0.05, id: 'poof', volume: 0.4 })
        break
      case 'show':
        scale.push({ t: t - 0.01, v: 0 }, { t: t + 0.2, v: 1.12, ease: 'out' }, { t: t + 0.34, v: 1 })
        sfx.push({ at: t + 0.05, id: 'pop', volume: 0.4 })
        break
      default:
        break
    }
    if (act) acts.push([b.move === 'fall' ? t + 1.05 : t, act])
    else if (walked && !b.move) acts.push([t, under ? 'flail' : defaultAct])
    else if (!b.move && !under) acts.push([b.t0, plan.mode === 'rap' && b.hook ? 'dance' : defaultAct])
    if (b.face) faces.push([b.t0, faceExpressionOf(b.face)])
  })
  acts.sort((a, b) => a[0] - b[0])
  faces.sort((a, b) => a[0] - b[0])
  dirs.sort((a, b) => a[0] - b[0])

  // 讲解元素：每句开头 0.2 秒以后一个个弹出来，到这一句结束收回去（建议清单留到片尾）
  const items: Item[] = []
  beats.forEach((b, bi) => {
    const t0 = b.t0 + 0.2
    const t1 = Math.max(t0 + 1, b.t1 - 0.05)
    let slot = 0
    b.show.forEach((it, ii) => {
      const hit = moveT[bi] ?? -1
      // 大字对着动作落地那一刻砸下来；这句太短放不下就挤到这句末尾前 0.4 秒（说唱版一句只有两三秒），别提前在动作之前出
      const s0 = it.k === 'big' && hit > t0 ? Math.min(hit, Math.max(t0, t1 - 0.4)) : t0 + Math.min(0.6, ii * 0.18)
      // 大字至少停 1.4 秒（可以压到下一句开头）
      const s1 = it.k === 'tip' ? plan.duration + 1 : it.k === 'big' ? Math.min(plan.duration, Math.max(t1, s0 + 1.4)) : t1
      items.push({ ...it, s0, s1, beat: bi, slot: it.k === 'label' || it.k === 'fact' ? slot++ : 0 } as Item)
      if (it.k === 'fact') sfx.push({ at: s0 + 0.2, id: 'number-roll', volume: 0.3 })
      else if (it.k === 'warn') sfx.push({ at: s0 + 0.05, id: 'warning', volume: 0.3 })
      else if (it.k === 'tip') sfx.push({ at: s0 + 0.05, id: 'ding', volume: 0.3 })
      else if (it.k === 'big') sfx.push({ at: s0 + 0.12, id: 'title-hit', volume: 0.4 })
      else if (it.k === 'zoom') sfx.push({ at: s0 + 0.05, id: 'whoosh', volume: 0.3 })
      else if (it.k === 'label' || it.k === 'bubble' || it.k === 'prop') sfx.push({ at: s0 + 0.05, id: 'pop', volume: 0.3 })
    })
  })
  sfx.push({ at: 0.32, id: 'title-hit', volume: 0.45 })
  let prev: O2Part = 'hook'
  beats.forEach((b) => {
    if (b.part !== prev && b.part !== 'hook') sfx.push({ at: b.t0 + 0.02, id: 'whoosh', volume: 0.35 }, { at: b.t0 + 0.2, id: 'title-hit', volume: 0.3 })
    prev = b.part
  })
  sfx.sort((a, b) => a.at - b.at)
  return { plan, set, hole, xs, ys, scale, dirs, spins, shakes, acts, faces, items, sfx, bpm: plan.bpm && plan.bpm > 40 ? plan.bpm : 0, beat0: plan.beat0 ?? 0 }
}

let cacheKey = ''
let cacheModel: Model | null = null

function readPlan(raw: string): O2Plan | null {
  try {
    const j = JSON.parse(raw) as O2Plan
    if (!j || !Array.isArray(j.beats)) return null
    return j
  } catch {
    return null
  }
}

function modelOf(raw: string): Model {
  if (raw && raw === cacheKey && cacheModel) return cacheModel
  const plan = (raw && readPlan(raw)) || DEMO
  const m = build(plan)
  cacheKey = raw
  cacheModel = m
  return m
}

/** 给工具用：这份编排的音效点（掉下去、弹出、章节…），和画面同一套时间算法 */
export function oops2dCues(plan: O2Plan): Cue[] {
  return build(plan).sfx
}

// ── 镜头 ─────────────────────────────────────────────────────────────

type Cam = { cx: number; cy: number; zoom: number; rot: number }

function heroX(m: Model, t: number): number {
  return at(m.xs, t, 0)
}
function heroY(m: Model, t: number): number {
  return at(m.ys, t, 0)
}

function camFor(m: Model, i: number, t: number, H: number, S0: number, portrait: boolean): Cam {
  const b = m.plan.beats[i]
  if (!b) return { cx: 0, cy: -((0.22 * H) / S0), zoom: 1, rot: 0 }
  const kind: O2Cam = b.cam || (i === 0 ? 'wide' : b.move === 'fall' || b.move === 'emerge' ? 'mid' : (['wide', 'mid', 'mid', 'close'] as O2Cam[])[i % 4] as O2Cam)
  const tx = spotX(m.set, b.on) ?? heroX(m, t)
  const hy = heroY(m, t)
  const under = m.hole !== null && hy > 40
  const dir = holdAt(m.dirs, t, 1)[1]
  const groundAt = (z: number, frac: number): number => -((frac - 0.5) * H) / (S0 * z)
  const prog = seg(t, b.t0, b.t1)
  switch (kind) {
    case 'mid': {
      const z = portrait ? 1.7 : 1.9
      const cy = under && m.hole ? m.hole.surface - ((0.6 - 0.5) * H) / (S0 * z) : groundAt(z, portrait ? 0.7 : 0.8) + Math.min(0, hy) * 0.6
      return { cx: tx + dir * 30, cy, zoom: z, rot: 0 }
    }
    case 'close': {
      const z = portrait ? 2.7 : 3.1
      const head = under && m.hole ? Math.min(hy - 165, m.hole.surface - 40) : hy - 165
      return { cx: tx + dir * 14, cy: head - ((0.42 - 0.5) * H) / (S0 * z), zoom: z, rot: 0 }
    }
    case 'top': {
      const z = portrait ? 1.25 : 1.35
      const cx = m.hole ? (m.hole.x0 + m.hole.x1) / 2 : tx
      // 地平线放在画面中间偏上：下面一半看剖面，上面留给钉在坑上的标签（再往上是章节牌）
      return { cx: lerp(cx, tx, 0.3), cy: groundAt(z, portrait ? 0.48 : 0.47), zoom: z, rot: 0 }
    }
    case 'low': {
      const z = portrait ? 2 : 2.3
      return { cx: tx, cy: groundAt(z, portrait ? 0.82 : 0.88) + Math.min(0, hy) * 0.5, zoom: z, rot: 0.05 * (i % 2 ? 1 : -1) }
    }
    case 'orbit': {
      const z = portrait ? 1.45 : 1.6
      return { cx: tx + lerp(-150, 150, smooth(prog)), cy: groundAt(z, portrait ? 0.7 : 0.76), zoom: z, rot: lerp(-0.025, 0.025, smooth(prog)) }
    }
    default: {
      const z = 1
      return { cx: portrait ? tx * 0.85 : tx * 0.45, cy: groundAt(z, portrait ? 0.64 : 0.72), zoom: z, rot: 0 }
    }
  }
}

function beatIndex(m: Model, t: number): number {
  const beats = m.plan.beats
  let i = 0
  for (let k = 0; k < beats.length; k += 1) if ((beats[k] as O2Beat).t0 <= t) i = k
  return i
}

function camAt(m: Model, t: number, W: number, H: number, S0: number, portrait: boolean): Cam {
  const i = beatIndex(m, t)
  const b = m.plan.beats[i]
  let c = camFor(m, i, t, H, S0, portrait)
  if (b && i > 0 && !b.cut) {
    const k = smooth(seg(t, b.t0, b.t0 + 0.75))
    if (k < 1) {
      const p = camFor(m, i - 1, t, H, S0, portrait)
      c = { cx: lerp(p.cx, c.cx, k), cy: lerp(p.cy, c.cy, k), zoom: Math.exp(lerp(Math.log(p.zoom), Math.log(c.zoom), k)), rot: lerp(p.rot, c.rot, k) }
    }
  }
  // 别拍到布景外面
  const S = S0 * c.zoom
  const hw = W / (2 * S)
  const bound = 1180
  c.cx = hw < bound ? clamp(c.cx, -bound + hw, bound - hw) : 0
  return c
}

function toScreen(v: O2View, wx: number, wy: number): [number, number] {
  const dx = (wx - v.cx) * v.S
  const dy = (wy - v.cy) * v.S
  const c = Math.cos(v.rot)
  const s = Math.sin(v.rot)
  return [v.W / 2 + dx * c - dy * s, v.H / 2 + dx * s + dy * c]
}

function world(g: G, v: O2View, fn: () => void): void {
  g.save()
  g.translate(v.W / 2, v.H / 2)
  if (v.rot) g.rotate(v.rot)
  g.scale(v.S, v.S)
  g.translate(-v.cx, -v.cy)
  try {
    fn()
  } finally {
    g.restore()
  }
}

// ── 卡片 ─────────────────────────────────────────────────────────────

const CARD_DEF: Omit<ToonCardDesc, 'kind'> = { text: '', sub: '', big: '', index: 1, accent: '#e8573a', paper: '#fff6df', ink: O2_INK, size: 1, reveal: 1, tail: 'down' }
const sizeCache = new Map<string, { width: number; height: number }>()

function cardSize(g: G, d: ToonCardDesc): { width: number; height: number } {
  const key = `${d.kind}|${d.text}|${d.sub}|${d.big}|${d.size}|${d.tail}|${d.index}`
  const hit = sizeCache.get(key)
  if (hit) return hit
  const s = toonCardSizeWith(g, { ...d, reveal: 1 })
  if (sizeCache.size > 400) sizeCache.clear()
  sizeCache.set(key, s)
  return s
}

function card(kind: ToonCardKind, o: Partial<ToonCardDesc>): ToonCardDesc {
  return { ...CARD_DEF, ...o, kind }
}

/** 卡片比 maxW 宽就整体缩小（竖屏的长标题、长警告） */
function fit(g: G, d: ToonCardDesc, maxW: number): ToonCardDesc {
  const { width } = cardSize(g, d)
  return width > maxW ? { ...d, size: d.size * (maxW / width) } : d
}

/** 弹出（冲过头）→ 停住 → 缩回去 */
function popScale(t: number, s0: number, s1: number): number {
  if (t < s0 || t > s1) return 0
  const inT = Math.min(0.32, (s1 - s0) * 0.3)
  if (t < s0 + inT) return backOut((t - s0) / inT)
  if (t > s1 - 0.22) return easeOut((s1 - t) / 0.22)
  return 1
}

/** 画一张卡（cx, cy = 卡片中心在画面上的位置；k = 弹出缩放） */
function drawCard(g: G, d: ToonCardDesc, cx: number, cy: number, k: number, alpha = 1): void {
  if (k <= 0.001 || alpha <= 0.001) return
  const { width, height } = cardSize(g, d)
  g.save()
  g.globalAlpha *= clamp(alpha)
  g.translate(cx, cy)
  g.scale(k, k)
  g.translate(-width / 2, -height / 2)
  drawToonCard(g, d)
  g.restore()
}

// ── 画一帧 ───────────────────────────────────────────────────────────

function beatPhase(m: Model, t: number): number {
  const bpm = m.bpm || 120
  const p = ((t - m.beat0) * bpm) / 60
  return p - Math.floor(p)
}

/** Uses the same computed reveal windows as the renderer, including hit offsets and overlapping tips. */
export function episodeParts(raw: string, hud: boolean, lyrics: boolean) {
  const plan = readPlan(raw)
  if (!plan?.beats.length || !(plan.duration > 0)) return []
  const model = modelOf(raw)
  const out: { part:string; label:string; start:number; end:number; lane:string; row?:number }[] = []
  const add = (part:string,label:string,start=0,end=plan.duration,lane=part,row?:number) =>
    out.push({part,label,start,end,lane,row})
  add('back','布景')
  if (plan.mode === 'rap') {
    // A rehearsal without a chorus must not leave an empty all-show strip.
    // Mirror the first matching line and beat lookup used by the painter.
    const lines = plan.lines ?? []
    const changes = [...new Set([0, plan.duration, ...plan.beats.map(b=>b.t0),
      ...lines.flatMap(l=>[l.t0,l.t1+.25])])].filter(t=>t>=0 && t<=plan.duration).sort((a,b)=>a-b)
    let on: number|undefined
    for (const t of changes) {
      const active = t<plan.duration && (plan.beats[beatIndex(model,t)]?.hook ||
        lines.find(l=>l.t0<=t && t<l.t1+.25)?.hook)
      if (active && on===undefined) on = t
      else if (!active && on!==undefined) {
        add('rays','放射光',on,t)
        on = undefined
      }
    }
  }
  plan.beats.forEach((b,i) => add('hero','主角 · '+(b.say || b.act || b.move || String(i+1)),i ? b.t0 : 0,
    plan.beats[i+1]?.t0 ?? plan.duration,'hero',i))
  add('front','前景')
  const cards = ['tip','fact','warn','big']
  function items(onScreen:boolean) {
    model.items.forEach((it,i) => {
      if (cards.includes(it.k) !== onScreen) return
      add('item'+i,('text' in it && it.text) || it.k,it.s0,it.s1,onScreen?'card':'prop',i)
    })
  }
  items(false)
  if (hud) {
    if (plan.badge) add('badge','角标 · '+plan.badge)
    add('title','标题 · '+plan.title,0,Math.max(2.6,Math.min(4.2,plan.beats[0].t1+.2))+.1)
    const first = plan.beats.find(b=>b.part!=='hook')
    if (first) {
      plan.beats.forEach((b,i) => {
        if (b.part!=='hook' && b.part!==plan.beats[i-1]?.part) add('chapter','章节牌',b.t0,b.t0+2.5,'chapter',i)
      })
      add('steps','进度条',first.t0)
    }
    plan.beats.forEach((b,i) => { if(b.subject) add('tag','学科 · '+b.subject,b.t0,plan.beats[i+1]?.t0??plan.duration,'tag',i) })
    items(true)
  }
  if (plan.mode === 'rap' && lyrics) {
    add('meterLeft','左侧均衡器')
    add('meterRight','右侧均衡器')
    plan.lines?.forEach((line,i)=>add('line'+i,line.text || '字幕',line.t0-.15,line.t1+.25,'line',i))
  }
  return out
}

function drawEpisode(mm: M): void {
  const g = mm.c
  const W = mm.w
  const H = mm.h
  const t = mm.t
  const m = modelOf(mm.s('plan', ''))
  const plan = m.plan
  const portrait = mm.P
  const S0 = portrait ? W / 1150 : W / 2000
  const rap = plan.mode === 'rap'
  const pulseOn = rap && m.bpm > 0 ? clamp(mm.n('beatPulse', 1), 0, 2) : 0
  const ph = beatPhase(m, t)
  const pulse = Math.pow(1 - ph, 4) * pulseOn
  const cam = camAt(m, t, W, H, S0, portrait)
  const v: O2View = { W, H, cx: cam.cx, cy: cam.cy, zoom: cam.zoom * (1 + 0.016 * pulse), S: S0 * cam.zoom * (1 + 0.016 * pulse), rot: cam.rot }
  const u = Math.min(W, H) / 100
  const bi = beatIndex(m, t)
  const beat = plan.beats[bi]
  const lineNow = rap ? (plan.lines ?? []).find((l) => t >= l.t0 && t < l.t1 + 0.25) : undefined
  const hookNow = Boolean(lineNow?.hook || (rap && beat?.hook))

  // ① 布景（后面）
  const part = mm.s('__elementPart', '')
  if (!part || part === 'back') m.set.back(g, v, t)

  // 副歌：主角背后一圈放射光（跟着拍子转）
  const hx = heroX(m, t)
  const hy = heroY(m, t)
  if (hookNow && (!part || part === 'rays')) {
    const [sx, sy] = toScreen(v, hx, hy - 110)
    g.save()
    g.translate(sx, sy)
    g.rotate(t * 0.4)
    const R = Math.max(W, H)
    for (let i = 0; i < 16; i += 1) {
      g.beginPath()
      g.moveTo(0, 0)
      g.arc(0, 0, R, (i / 16) * Math.PI * 2, ((i + 0.5) / 16) * Math.PI * 2)
      g.closePath()
      g.fillStyle = rgba('#ffd23f', 0.16 + pulse * 0.12)
      g.fill()
    }
    g.restore()
  }

  // ② 主角
  const sc = at(m.scale, t, 1)
  if (sc > 0.01 && (!part || part === 'hero')) {
    const [ta, act, pa, prevAct] = holdAt(m.acts, t, 'idle')
    const bp = m.bpm ? ph : (t * 2) % 1
    let pose = poseOf(act, t - Math.max(0, ta), bp)
    const blend = seg(t, ta, ta + 0.18)
    if (blend < 1 && pa >= -0.5) pose = mixPose(poseOf(prevAct, t - Math.max(0, pa), bp), pose, blend)
    const face = holdAt(m.faces, t, 'neutral' as FaceExpression)[1]
    const dir = holdAt(m.dirs, t, 1)[1]
    let sx = 1
    for (const [a, b] of m.spins) if (t >= a && t <= b) sx = Math.cos(((t - a) / (b - a)) * Math.PI * 2)
    let jx = 0
    for (const [a, b] of m.shakes) if (t >= a && t <= b) jx = Math.sin(t * 70) * 3
    // 嘴：主角自己开口（talk）或者说唱版唱到这一句
    const speaking = beat ? (rap ? Boolean(lineNow) : beat.talk && t >= beat.s0 && t <= beat.s1) : false
    const mouth = speaking ? 0.35 + 0.35 * Math.abs(Math.sin(t * 19)) : 0
    const blink = (t % 3.3) < 0.12 ? 1 : 0
    const look: O2HeroLook = {
      look: plan.hero.look || 'farmer',
      shirt: plan.hero.shirt ?? '',
      pants: plan.hero.pants ?? '',
      skin: plan.hero.skin ?? '',
      hatColor: plan.hero.hatColor ?? '',
      hat: plan.hero.hat ?? null,
      mustache: plan.hero.mustache ?? null
    }
    world(g, v, () => {
      // 影子（站在地面上才有）
      if (hy <= 2 && hy > -200) {
        g.fillStyle = rgba(O2_INK, 0.18 * (1 + hy / 200))
        g.beginPath()
        g.ellipse(hx, 4, 48 * sc, 9 * sc, 0, 0, Math.PI * 2)
        g.fill()
      }
      g.save()
      // 人在地面以下：只露在地面以上和坑 / 水的空腔里（往后倒的身子不能画进泥土里）
      if (hy > 4) {
        g.beginPath()
        g.rect(-5000, -5000, 10000, 5000)
        for (const h of Object.values(m.set.holes)) {
          g.moveTo(h.x0, 0)
          g.lineTo(h.x0 + 14, h.depth)
          g.lineTo(h.x1 - 14, h.depth)
          g.lineTo(h.x1, 0)
          g.closePath()
        }
        g.clip()
      }
      g.translate(hx + jx, hy)
      g.scale(dir * sx * sc, sc)
      drawHero(g, { pose, face, mouth, blink, look, time: t })
      g.restore()
      if (plan.hero.name && sc > 0.5 && bi === 0 && t < 3) {
        g.font = effectFont('kuaile', 26)
        g.textAlign = 'center'
        g.lineWidth = 6
        g.strokeStyle = O2_INK
        g.strokeText(plan.hero.name, hx, hy - HERO_H - 30)
        g.fillStyle = '#ffffff'
        g.fillText(plan.hero.name, hx, hy - HERO_H - 30)
      }
    })
  }

  // ③ 前景（坑里的液体盖在人身上）
  if (!part || part === 'front') m.set.front(g, v, t)

  // ④ 场景里的讲解
  const anchor = (ref: string | null): [number, number, boolean] => {
    if (ref && m.set.spots[ref]) {
      const x = (m.set.spots[ref] as { x: number }).x
      const h = m.hole && m.set.hole === ref ? m.hole : null
      return [x, h ? h.surface : 0, false]
    }
    // 主角身边（人在坑里：水面那一截）
    const top = m.hole && hy > 40 ? m.hole.surface : hy
    return [hx, top, true]
  }
  // 卡片基准大小：按 1080 短边设计，二维版画面元素比 3D 版小，卡片整体放大一档才看得清
  const hudS = (Math.min(W, H) / 1080) * (portrait ? 1.15 : 1.3)
  for (const [i,it] of m.items.entries()) {
    if (part && part !== 'item'+i) continue
    if (t < it.s0 - 0.05 || t > it.s1 + 0.05) continue
    const k = popScale(t, it.s0, it.s1)
    if (k <= 0) continue
    const lt = t - it.s0
    switch (it.k) {
      case 'gas': {
        const [ax, ay] = anchor(it.at)
        world(g, v, () => {
          for (let i = 0; i < it.n; i += 1) {
            const cyc = 2.2 + hash(i, 1)
            const q = ((lt + hash(i, 2) * cyc) % cyc) / cyc
            const bx = ax + (hash(i, 3) - 0.5) * 140 + Math.sin(lt * 3 + i) * 10
            const by = ay - q * 260
            const r = (8 + hash(i, 4) * 12) * (0.6 + q * 0.6) * k
            g.globalAlpha = (1 - Math.pow(q, 3)) * 0.9
            disc(g, bx, by, r, it.color, 2.5)
            disc(g, bx - r * 0.35, by - r * 0.35, r * 0.25, 'rgba(255,255,255,0.7)', 0)
          }
          g.globalAlpha = 1
        })
        break
      }
      case 'stink': {
        const [ax, ay] = anchor(it.at)
        world(g, v, () => {
          for (let i = 0; i < 3; i += 1) {
            const q = ((lt * 0.5 + i / 3) % 1)
            g.globalAlpha = Math.sin(q * Math.PI) * k
            g.beginPath()
            const x0 = ax - 50 + i * 50
            for (let s = 0; s <= 12; s += 1) {
              const yy = ay - 30 - q * 160 - s * 12
              const xx = x0 + Math.sin(s * 0.9 + lt * 4 + i) * 12
              if (s === 0) g.moveTo(xx, yy)
              else g.lineTo(xx, yy)
            }
            g.lineWidth = 9
            g.lineCap = 'round'
            g.strokeStyle = '#8bc34a'
            g.stroke()
          }
          g.globalAlpha = 1
        })
        break
      }
      case 'flies': {
        const [ax, ay] = anchor(it.at)
        world(g, v, () => {
          for (let i = 0; i < it.n; i += 1) {
            const a = lt * (2.6 + i * 0.4) + (i * Math.PI * 2) / it.n
            g.save()
            g.translate(ax + Math.cos(a) * 90, ay - 150 + Math.sin(a * 1.3) * 40)
            g.scale(1.3 * k, 1.3 * k)
            drawFly(g, lt + i)
            g.restore()
          }
        })
        break
      }
      case 'germ': {
        const [ax, ay] = anchor(it.at)
        world(g, v, () => {
          for (let i = 0; i < it.n; i += 1) {
            const a = (i / it.n) * Math.PI * 2 + lt * 0.6
            g.save()
            g.translate(ax + Math.cos(a) * 110, ay - 110 + Math.sin(a) * 60 + Math.sin(lt * 3 + i) * 8)
            g.scale(1.5 * k, 1.5 * k)
            drawGerm(g, lt, i)
            g.restore()
          }
        })
        break
      }
      case 'arrow': {
        const [ax, ay, isHero] = anchor(it.at)
        const [sx, sy] = toScreen(v, ax, ay - (isHero ? HERO_H + 40 : 60))
        const bob = Math.abs(Math.sin(lt * 5)) * u * 2
        g.save()
        g.translate(sx, sy - bob - u * 4)
        g.scale(k * u * 0.11, k * u * 0.11)
        g.beginPath()
        g.moveTo(-22, -110)
        g.lineTo(22, -110)
        g.lineTo(22, -40)
        g.lineTo(50, -40)
        g.lineTo(0, 0)
        g.lineTo(-50, -40)
        g.lineTo(-22, -40)
        g.closePath()
        g.fillStyle = '#e8573a'
        g.fill()
        g.lineWidth = 6
        g.lineJoin = 'round'
        g.strokeStyle = O2_INK
        g.stroke()
        g.restore()
        break
      }
      case 'prop': {
        const [ax, ay, isHero] = anchor(it.at)
        world(g, v, () => {
          g.save()
          g.translate(isHero ? ax + 110 : ax, ay)
          const s = (it.scale / 100) * k
          g.scale(s, s)
          drawProp(g, it.id, lt)
          g.restore()
        })
        break
      }
      case 'mol': {
        const [ax, ay, isHero] = anchor(it.at)
        world(g, v, () => {
          g.save()
          // 放在钉的位置右边（正上方留给标签）
          g.translate(ax + (isHero ? 160 : 170), ay - 170 + Math.sin(lt * 2) * 8)
          g.scale(1.15 * k, 1.15 * k)
          drawMol(g, it.id, lt * 1.2, effectFont('kuaile', 30))
          g.restore()
        })
        break
      }
      case 'label': {
        const [ax, ay, isHero] = anchor(it.at)
        const [sx, sy] = toScreen(v, ax, ay - (isHero ? HERO_H + 30 : 80))
        const d = card('label', { text: it.text, sub: it.sub, size: hudS * 0.85, tail: 'down' })
        const { height } = cardSize(g, d)
        drawCard(g, d, sx, sy - height / 2 - it.slot * height * 1.05, k)
        break
      }
      case 'bubble': {
        const [sx, sy] = toScreen(v, hx + 40, (m.hole && hy > 40 ? m.hole.surface - 60 : hy) - HERO_H - 20)
        const d = card('bubble', { text: it.text, size: hudS * 0.8, tail: 'down' })
        const { height } = cardSize(g, d)
        drawCard(g, d, sx, sy - height / 2, k)
        break
      }
      case 'zoom': {
        // 放大镜：画面左上（竖屏在上半部中间），一条虚线连到主角
        // 竖屏：左下（上面是知识卡、中间是主角、再往下是字幕）
        const R = Math.min(W, H) * (portrait ? 0.17 : 0.17) * k
        const cx = portrait ? W * 0.22 : W * 0.24
        const cy = portrait ? H * 0.66 : H * 0.38
        const [px, py] = toScreen(v, hx, (m.hole && hy > 40 ? m.hole.surface : hy) - 150)
        g.save()
        g.setLineDash([u * 1.4, u * 1.2])
        g.beginPath()
        g.moveTo(px, py)
        g.lineTo(cx, cy)
        g.lineWidth = u * 0.5
        g.strokeStyle = rgba(O2_INK, 0.6 * k)
        g.stroke()
        g.setLineDash([])
        // 把手
        g.save()
        g.translate(cx, cy)
        g.rotate(0.8)
        g.fillStyle = '#8a5a35'
        g.strokeStyle = O2_INK
        g.lineWidth = u * 0.5
        g.beginPath()
        g.rect(R * 0.95, -R * 0.12, R * 0.7, R * 0.24)
        g.fill()
        g.stroke()
        g.restore()
        g.beginPath()
        g.arc(cx, cy, R, 0, Math.PI * 2)
        g.fillStyle = organBg(it.id)
        g.fill()
        g.save()
        g.beginPath()
        g.arc(cx, cy, R, 0, Math.PI * 2)
        g.clip()
        g.translate(cx, cy)
        g.scale(R / 115, R / 115)
        drawOrgan(g, it.id, lt)
        g.restore()
        g.beginPath()
        g.arc(cx, cy, R, 0, Math.PI * 2)
        g.lineWidth = u * 1.1
        g.strokeStyle = O2_INK
        g.stroke()
        g.beginPath()
        g.arc(cx, cy, R * 0.93, -2.6, -1.9)
        g.lineWidth = u * 0.8
        g.strokeStyle = 'rgba(255,255,255,0.7)'
        g.stroke()
        g.restore()
        if (it.text) {
          const d = card('tag', { text: it.text, size: hudS * 0.75, accent: '#4f8fd8' })
          drawCard(g, d, cx, cy + R + cardSize(g, d).height * 0.45, k)
        }
        break
      }
      default:
        break
    }
  }

  // ⑤ 屏幕上的卡片
  if (mm.b('hud', true)) drawHud(g, m, t, W, H, hudS, portrait, u, part)

  // ⑥ 说唱：歌词 + 小均衡器
  if ((!part || part === 'lyrics' || part.startsWith('meter') || part.startsWith('line')) && rap && mm.b('lyrics', true))
    drawLyrics(g, m, t, W, H, u, portrait, pulse, part==='lyrics'?'':part)
}

function drawHud(g: G, m: Model, t: number, W: number, H: number, s: number, portrait: boolean, u: number, part: string): void {
  const plan = m.plan
  const beats = plan.beats
  const D = plan.duration
  const M0 = u * (portrait ? 3.4 : 4)
  const left = (w: number): number => M0 + w / 2
  const right = (w: number): number => W - M0 - w / 2
  const top = (h: number): number => M0 + h / 2
  const accent = plan.accent || '#e8573a'
  // 节目角标（整集）
  let badgeH = 0
  if (plan.badge) {
    const d = card('badge', { text: plan.badge, size: s * 0.82, accent })
    const { width, height } = cardSize(g, d)
    badgeH = height
    const k = t < 0.3 ? 0 : t < 0.75 ? backOut((t - 0.3) / 0.45) : 1
    if (!part || part === 'badge') drawCard(g, d, left(width), top(height), k)
  }
  // 开场大标题（只盖第一句）
  const hookEnd = Math.max(2.6, Math.min(4.2, (beats[0]?.t1 ?? 4) + 0.2))
  if ((!part || part === 'title') && t < hookEnd + 0.1) {
    const d = fit(g, card('title', { text: plan.title, sub: plan.badge || '十万个不小心', size: s, accent }), W * 0.92)
    const { height } = cardSize(g, d)
    drawCard(g, d, W / 2, portrait ? H * 0.3 : Math.max(top(height) + u * 3, H * 0.28), popScale(t, 0.15, hookEnd))
  }
  // 章节牌 + 进度条
  const used = O2_PARTS.filter((p) => p.id !== 'hook' && beats.some((b) => b.part === p.id))
  const first = beats.find((b) => b.part !== 'hook')
  let chapterIdx = 0
  let chapterT = -1
  let prev: O2Part = 'hook'
  for (const b of beats) {
    if (b.t0 > t) break
    if (b.part !== prev && b.part !== 'hook') {
      chapterIdx = used.findIndex((p) => p.id === b.part) + 1
      chapterT = b.t0
    }
    prev = b.part
  }
  if ((!part || part === 'chapter') && chapterT >= 0 && t < chapterT + 2.5) {
    const p = used[chapterIdx - 1]
    if (p) {
      const d = card('chapter', { text: p.cn, index: chapterIdx, sub: `第 ${chapterIdx} 部分`, size: s, accent })
      const { height } = cardSize(g, d)
      // 横屏放在角标和进度条中间偏左（右上是进度条）；竖屏在进度条下面
      drawCard(g, d, portrait ? W / 2 : W * 0.4, top(height) + (portrait ? u * 18 : 0), popScale(t, chapterT, Math.min(chapterT + 2.4, D)))
    }
  }
  if ((!part || part === 'steps') && first && used.length && t >= first.t0) {
    const d = card('steps', { text: used.map((p) => (p.id === 'advice' ? '建议' : p.cn)).join('/'), index: Math.max(1, chapterIdx), size: s * (portrait ? 0.8 : 0.72), accent })
    const { width, height } = cardSize(g, d)
    drawCard(g, d, portrait ? W / 2 : right(width), portrait ? top(height) + u * 9 : top(height), 1, clamp((t - first.t0) / 0.4))
  }
  // 每句：学科标签、知识卡、警告、大字
  const b = beats[beatIndex(m, t)]
  if ((!part || part === 'tag') && b && b.subject) {
    const t0 = b.t0 + 0.2
    const t1 = Math.max(t0 + 1, b.t1 - 0.05)
    const d = card('tag', { text: b.subject, size: s, accent })
    const { width, height } = cardSize(g, d)
    drawCard(g, d, left(width), top(height) + (badgeH ? badgeH * 0.95 : 0), popScale(t, t0, t1))
  }
  let factN = 0
  const tips: Array<{ text: string; s0: number; index:number }> = []
  for (const [index,it] of m.items.entries()) {
    if (it.k === 'tip') {
      if (t >= it.s0 - 0.01) tips.push({ text: it.text, s0: it.s0, index })
      continue
    }
    if (t < it.s0 || t > it.s1) continue
    if (part && part !== 'item'+index) { if (it.k === 'fact') factN++; continue }
    const k = popScale(t, it.s0, it.s1)
    if (it.k === 'fact') {
      const reveal = clamp((t - it.s0 - 0.2) / 0.9)
      const d = fit(g, card('fact', { big: it.big, text: it.text, sub: it.sub, reveal: easeOut(reveal), size: s * (portrait ? 0.92 : 1), accent }), portrait ? W * 0.9 : W * 0.4)
      const { width, height } = cardSize(g, d)
      const slot = factN
      factN += 1
      drawCard(g, d, portrait ? W / 2 : right(width), (portrait ? H * 0.3 : H * 0.44) + slot * (height + u * 2), k)
    } else if (it.k === 'warn') {
      const d = fit(g, card('warn', { text: it.text, size: s, accent }), W * 0.92)
      const { height } = cardSize(g, d)
      drawCard(g, d, W / 2, portrait ? H * 0.36 : H * 0.3 + height * 0.1, k)
    } else if (it.k === 'big') {
      // 大字：砸下来（从 1.6 倍缩到 1，再震一下）
      const q = t - it.s0
      const z = q < 0.16 ? lerp(1.7, 1, easeIn(q / 0.16)) : 1
      const shake = q > 0.16 && q < 0.4 ? Math.sin(q * 90) * u * 0.6 * (1 - (q - 0.16) / 0.24) : 0
      const out = t > it.s1 - 0.22 ? easeOut((it.s1 - t) / 0.22) : 1
      const text = it.text
      const size = Math.min(u * (portrait ? 13 : 15), (W * 0.86) / Math.max(2, [...text].length))
      g.save()
      g.translate(W / 2 + shake, H * 0.3)
      g.scale(z * out, z * out)
      g.rotate(-0.04)
      g.font = effectFont('kuaile', size)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.lineJoin = 'round'
      g.lineWidth = size * 0.22
      g.strokeStyle = O2_INK
      g.strokeText(text, 0, size * 0.08)
      g.strokeText(text, 0, 0)
      g.fillStyle = accent === '#e8573a' ? '#ffd23f' : accent
      g.fillText(text, 0, 0)
      g.restore()
    }
  }
  // 建议清单：一条条往下排，出来以后一直留到最后
  let y = portrait ? H * 0.2 : H * 0.38
  const n = tips.length
  for (const tip of tips) {
    const d = fit(g, card('tip', { text: tip.text, size: s * (n > 4 ? 0.8 : 0.92), accent }), portrait ? W * 0.92 : W * 0.46)
    const { width, height } = cardSize(g, d)
    const q = t - tip.s0
    const k = q < 0 ? 0 : q < 0.34 ? backOut(q / 0.34) : 1
    if (!part || part === 'item'+tip.index) drawCard(g, d, portrait ? W / 2 : left(width), y + height / 2, k)
    y += height * 0.92
  }
}

/** 说唱歌词：当前这一行卡拉 OK（唱到哪个字亮到哪个字，刚唱到的字弹一下）；副歌更大、居中偏上 */
function drawLyrics(g: G, m: Model, t: number, W: number, H: number, u: number, portrait: boolean, pulse: number, part:string): void {
  const lines = m.plan.lines ?? []
  const cur = lines.find((l) => t >= l.t0 - 0.15 && t < l.t1 + 0.25)
  // 小均衡器（左下、右下）
  for (const side of [-1, 1]) {
    if(part && part!==(side<0?'meterLeft':'meterRight'))continue
    for (let i = 0; i < 6; i += 1) {
      const h = u * (1.2 + 4 * Math.abs(Math.sin(t * (5 + i) + i * 1.7)) * (0.5 + pulse * 0.6))
      const x = side < 0 ? u * 3 + i * u * 1.6 : W - u * 3 - i * u * 1.6
      g.fillStyle = i % 2 ? '#ffd23f' : '#e8573a'
      g.fillRect(x - u * 0.55, H - u * 3 - h, u * 1.1, h)
    }
  }
  if (!cur || (part && part!=='line'+lines.indexOf(cur))) return
  const chars = [...cur.text]
  const n = chars.length || 1
  const size = Math.min(cur.hook ? u * (portrait ? 8.4 : 9.6) : u * (portrait ? 6.2 : 6.8), (W * 0.9) / n)
  const yBase = cur.hook ? (portrait ? H * 0.62 : H * 0.2) : portrait ? H * 0.8 : H * 0.88
  const prog = clamp((t - cur.t0) / Math.max(0.3, cur.t1 - cur.t0))
  const sung = prog * n
  const fade = clamp((t - (cur.t0 - 0.15)) / 0.15) * (t > cur.t1 ? 1 - clamp((t - cur.t1) / 0.25) : 1)
  g.save()
  g.globalAlpha *= fade
  g.font = effectFont('kuaile', size)
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  const widths = chars.map((c) => g.measureText(c).width)
  const total = widths.reduce((a, b) => a + b, 0)
  let x = W / 2 - total / 2
  chars.forEach((c, i) => {
    const w = widths[i] as number
    const on = i < sung
    const just = clamp(1 - (sung - i) / 1.6)
    const pop = on ? 1 + 0.28 * just * just : 1
    const jump = on ? -size * 0.16 * just : 0
    g.save()
    g.translate(x + w / 2, yBase + jump + (cur.hook ? Math.sin(t * 6 + i) * size * 0.04 : 0))
    g.scale(pop, pop)
    if (cur.hook) g.rotate(Math.sin(i * 1.3) * 0.06)
    g.lineWidth = size * 0.2
    g.strokeStyle = O2_INK
    g.strokeText(c, -w / 2, 0)
    g.fillStyle = on ? (cur.hook ? '#ffd23f' : '#ffd23f') : '#ffffff'
    g.fillText(c, -w / 2, 0)
    g.restore()
    x += w
  })
  g.restore()
}

// ── 动效窗口里的预览（没有编排时）：一小段「掉进粪坑」 ────────────────

const DEMO: O2Plan = {
  v: 1,
  mode: 'voice',
  set: 'farm',
  title: '如果你不小心掉进粪坑，会怎样？',
  badge: '十万个不小心',
  hero: { look: 'farmer' },
  duration: 14,
  beats: [
    { say: '', part: 'hook', act: 'walk', face: 'happy', go: 'edge', run: false, move: '', cam: 'wide', on: null, cut: false, talk: false, subject: '', show: [], t0: 0, t1: 4, moveAt: 0, s0: 0, s1: 4 },
    { say: '', part: 'what', act: '', face: 'shocked', go: null, run: false, move: 'fall', cam: 'mid', on: null, cut: false, talk: false, subject: '化学', show: [{ k: 'gas', at: 'pit', color: '#bfe08a', n: 7 }, { k: 'label', text: '硫化氢', sub: 'H₂S', at: 'pit' }], t0: 4, t1: 9, moveAt: 0.2, s0: 4, s1: 9 },
    { say: '', part: 'process', act: '', face: 'sick', go: null, run: false, move: '', cam: 'top', on: 'pit', cut: false, talk: false, subject: '医学', show: [{ k: 'mol', id: 'h2s', at: 'pit' }, { k: 'fact', big: '1000ppm', text: '几秒内就会昏迷', sub: '医学' }], t0: 9, t1: 14, moveAt: 0, s0: 9, s1: 14 }
  ]
}

export const EB7O_MOTIONS: MotionAssetDef[] = [
  motion({
    id: EB7O_MOTION_ID,
    name: '十万个不小心·二维 MG（整集）',
    cat: 'oops-2d',
    sec: 14,
    note: '「如果你不小心……会怎样」的二维 MG 科普动画：侧视扁平布景（地下是剖面）+ 二维小人主角 + 场景讲解 + 卡通卡片；编排写在 plan（JSON）',
    params: [
      P.text('plan', '编排（JSON；空 = 演示片段）', ''),
      P.flag('hud', '屏幕上的卡片（角标、标题、章节、知识卡、警告、建议）', true),
      P.flag('lyrics', '说唱版：卡拉 OK 歌词 + 均衡器', true),
      P.num('beatPulse', '说唱版：镜头跟拍子顿的力度', 1, 0, 2, 0.05, '', 'anim')
    ],
    build: 0.01,
    exit: 0.01,
    exitMode: 'self',
    draw: drawEpisode
  })
]

export const EB7O_IDS: ReadonlySet<string> = new Set(EB7O_MOTIONS.map((m) => m.id))

/** 主色给 subjectColor 之类用（外面拿去配字幕色） */
export { subjectColor as oops2dSubjectColor }
