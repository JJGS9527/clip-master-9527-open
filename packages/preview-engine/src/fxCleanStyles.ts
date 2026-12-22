/**
 * 简约演示 风格1「素白讲述」（fx-er1-s1）、律动图文 风格1「规整律动」（fx-er2-s1）。
 * 两条都是一条效果条盖住整段口播，零件全部来自干净零件库（fxClean*.ts）：
 * 字幕 s01–s32、关键词 k01–k32、单素材 m01–m32、多素材 g01–g32、背景 b01–b32、情绪元素 e01–e32。
 *
 * 编排时间串 beats（「秒 内容」用 | 分隔，模型写 plan、工具换算成这个）：
 * - `#标题/小字`           开场 / 章节标题页（背景 + 大标题）
 * - `k07 主词/小字`        关键词（编号可省 = 用 kw 参数的默认设计）
 * - `m12 @` / `m12 @3`     单张素材（@ 后面的数字 = 第几张素材，按出现先后数；不写按起点对）
 * - `g05 @1+2+3` / `g05 @` 多张素材（不写编号 = 起点在这一步前后 0.6 秒内的几张）
 * - `~heart tr` / `e01 tr` 情绪元素（名字或编号 + 位置 tr tl top r l face）
 * - `b07`                  从这里起换背景
 * - `s12`                  从这里起换字幕设计
 *
 * 素白讲述：口播平时整屏、安安静静；关键词放在脸和字幕之间（横屏放在脸的另一侧），素材按设计换版式，背景只在需要时露出来。
 * 规整律动：背景一直在流动，口播装在一块圆角画框里，每换一句画框就规整地换一个位置（变形过去），
 *          关键词出来时画框让出一块整齐的格子，素材停着也在慢慢推移——画面任何时候都不是静止的。
 *          不画进度条、句子点、标题下的短横这类装饰线：看着像占位条和光标（用户反馈）。
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter, Eb3Tools } from './fxEb3'
import { B, I, R, Sel, T, faceRect, frameOf, isMatted, pictOf, sec, timeOf } from './fxWgKit'
import {
  PALETTES,
  circle,
  clamp,
  clamp01,
  drawLine,
  easeInOut,
  fillRR,
  hostInto,
  lerpBox,
  mkCanvas,
  palOf,
  prog,
  rgba,
  withAlpha,
  type Box,
  type Env,
  type Pict
} from './fxCleanKit'
import { SUB_DESIGNS, drawSub } from './fxCleanSubs'
import { KW_DESIGNS, drawKw } from './fxCleanWords'
import { MAT_DESIGNS, MULTI_DESIGNS, matDesign, type Scene } from './fxCleanMats'
import { BG_DESIGNS, drawBg } from './fxCleanBg'
import { drawEmo, emoDesign } from './fxCleanEmo'
import { drawCleanStory, storyItems } from './fxCleanStories'

const ID1 = 'fx-er1-s1'
const ID2 = 'fx-er2-s1'
const SLOTS = 8
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

const opts = (list: ReadonlyArray<{ id: string; name: string }>): Array<[string, string]> => list.map((d) => [d.id, `${d.id} ${d.name}`])

function paramsOf(er2: boolean) {
  return [
    ...(er2 ? [B('mg', '无真人口播（用 MG 演示和信息卡作主画面）', 'look', false)] : []),
    T(
      'beats',
      '编排（「秒 内容」用 | 分隔）：#标题/小字 = 标题页；k07 主词/小字 = 关键词；m12 @ = 单张素材；g05 @1+2 = 多张素材；a01 标题/说明：条目 = MG 演示；c01 标题/说明：条目 = 卡片（仅规整律动）；~heart tr = 情绪元素；b07 / s12 = 从这里换背景 / 字幕设计（编号不写用下面的默认）',
      ''
    ),
    T('moods', '情绪元素（「秒 ~名字 位置」| 分隔，和 beats 里写的一样，单独一条好排）', ''),
    T('looks', '换背景 / 字幕设计（「秒 b07」「秒 s12」| 分隔）', ''),
    T('title', '没写 #文字 时标题页用的字（/ 换行）', ''),
    T('kicker', '标题上面那行小字（栏目名 / 期数）', ''),
    T('sents', '每句开头的秒数（| 分隔，工具按转写自动填；规整律动按它换画框位置）', ''),
    Sel('palette', '配色（都是低饱和的）', 'look', er2 ? 'mist' : 'linen', PALETTES.map((p) => [p.id, p.name])),
    Sel('sub', '字幕设计（默认）', 'look', er2 ? 's10' : 's01', opts(SUB_DESIGNS)),
    Sel('kw', '关键词设计（默认）', 'look', er2 ? 'k04' : 'k02', opts(KW_DESIGNS)),
    Sel('mat', '单张素材的插入（默认）', 'look', er2 ? 'm11' : 'm03', opts(MAT_DESIGNS)),
    Sel('multi', '多张素材的插入（默认）', 'look', er2 ? 'g06' : 'g01', opts(MULTI_DESIGNS)),
    Sel('bg', '背景（默认）', 'look', er2 ? 'b10' : 'b02', opts(BG_DESIGNS)),
    R('energy', '动感（0 = 只有进出场在动，1 = 一直在动）', 'anim', 0, 1, 0.01, er2 ? 1 : 0),
    R('subSize', '字幕字号（占短边）', 'look', 0.03, 0.08, 0.001, er2 ? 0.052 : 0.056),
    B('subs', '字幕画进版面（收时间线上的字幕）', 'look', true),
    sec(R('hold', '关键词最多停多久', 'anim', 1, 10, 0.1, 3.2)),
    sec(R('matHold', '一组素材最多停多久', 'anim', 1, 15, 0.1, 5)),
    sec(R('titleHold', '标题页停多久', 'anim', 1, 8, 0.1, 2.6)),
    sec(R('emoHold', '情绪元素停多久', 'anim', 0.8, 6, 0.1, 2.2)),
    sec(R('inSec', '素材 / 版式变过去用多久', 'anim', 0.2, 1.2, 0.01, er2 ? 0.5 : 0.55)),
    ...Array.from({ length: er2 ? 9 : SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（按出现先后，配 m / g 行）`))
  ]
}

export const CLEAN_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: ID1,
    name: '简约演示·素白讲述（整片：干净正式的口播，字幕 / 关键词 / 素材 / 背景 / 情绪元素都从零件库按编号挑，字不描边、颜色不艳）',
    category: 'eb3',
    durationFrames: 300,
    params: paramsOf(false)
  },
  {
    id: ID2,
    name: '律动图文·规整律动（整片：背景一直流动，口播装在圆角画框里每句规整换位，关键词 / 素材让出整齐的格子，画面一直在动）',
    category: 'eb3',
    durationFrames: 300,
    params: paramsOf(true)
  }
]
export const CLEAN_IDS: ReadonlySet<string> = new Set(CLEAN_EFFECT_ASSETS.map((d) => d.id))


// ── 时间串 ───────────────────────────────────────────────────────────

type Row =
  | { t: number; kind: 'title'; text: string; note: string }
  | { t: number; kind: 'kw'; look: string; text: string; note: string }
  | { t: number; kind: 'mat'; look: string; multi: boolean; nums: number[]; label: string }
  | { t: number; kind: 'story'; look: string; text: string; note: string; items: string[] }
  | { t: number; kind: 'emo'; look: string; where: string }
  | { t: number; kind: 'bg'; look: string }
  | { t: number; kind: 'sub'; look: string }

const splitNote = (s: string): { text: string; note: string } => {
  const i = s.indexOf('/')
  return i < 0 ? { text: s.trim(), note: '' } : { text: s.slice(0, i).trim(), note: s.slice(i + 1).trim() }
}

function parseBeats(raw: string, er2: boolean): Row[] {
  const out: Row[] = []
  for (const part of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(.*)$/.exec(part)
    if (!m) continue
    const t = parseFloat(m[1] as string)
    const body = (m[2] as string).trim()
    if (!body) continue
    if (body.startsWith('#')) {
      out.push({ t, kind: 'title', ...splitNote(body.slice(1)) })
      continue
    }
    if (body.startsWith('~')) {
      const [name, where] = body.slice(1).trim().split(/\s+/)
      if (name && emoDesign(name)) out.push({ t, kind: 'emo', look: name, where: where ?? 'tr' })
      continue
    }
    const story = er2 ? /^([ac]\d{2})\s+(.*)$/i.exec(body) : null
    if (story) {
      const [head = '', ...items] = (story[2] ?? '').split('：')
      out.push({ t, kind: 'story', look: (story[1] ?? '').toLowerCase(), ...splitNote(head), items: storyItems(items.join('：')) })
      continue
    }
    const code = /^([kmgebs])(\d{2})\b\s*(.*)$/i.exec(body)
    const letter = code ? (code[1] as string).toLowerCase() : ''
    const look = code ? `${letter}${code[2]}` : ''
    const rest = code ? (code[3] as string).trim() : body
    if (letter === 'e') {
      if (emoDesign(look)) out.push({ t, kind: 'emo', look, where: rest.split(/\s+/)[0] || 'tr' })
    } else if (letter === 'b') out.push({ t, kind: 'bg', look })
    else if (letter === 's') out.push({ t, kind: 'sub', look })
    else if (letter === 'm' || letter === 'g' || rest.startsWith('@')) {
      const nums = (/^@\s*([\d+\s]*)/.exec(rest)?.[1] ?? '')
        .split('+')
        .map((x) => parseInt(x, 10))
        .filter((x) => Number.isFinite(x) && x > 0)
      // 「@+」= 多张、不点编号（按起点收这一步的几张）
      // @ 后面的编号之后还有字 = 素材说明（图注 / 标题条那几种设计用）
      const label = rest.replace(/^@[\d+\s]*/, '').trim()
      out.push({ t, kind: 'mat', look, multi: letter === 'g' || nums.length > 1 || /^@\s*\+/.test(rest), nums, label })
    } else out.push({ t, kind: 'kw', look, ...splitNote(rest) })
  }
  return out.sort((a, b) => a.t - b.t)
}

/** 一个「场景」：标题页 / 关键词 / 素材，一次只有一个；到下一个场景开始或停够了就收 */
type StoryRow = Extract<Row, { kind: 'title' | 'kw' | 'mat' | 'story' }>
type Scn = { row: StoryRow; t: number; end: number; slots: number[]; idx: number }

function scenesOf(rows: Row[], dur: number, v: MotionValues, slotsOn: boolean[], at: number[]): Scn[] {
  const hold = clamp(wnum(v, 'hold', 3.2), 0.8, 30)
  const matHold = clamp(wnum(v, 'matHold', 5), 0.8, 30)
  const titleHold = clamp(wnum(v, 'titleHold', 2.6), 0.8, 30)
  const list = rows.filter((r): r is StoryRow => r.kind === 'title' || r.kind === 'kw' || r.kind === 'mat' || r.kind === 'story')
  const used = new Set<number>()
  let kwN = 0
  const out: Scn[] = []
  list.forEach((r, i) => {
    const next = list[i + 1]?.t ?? dur
    const cap = r.kind === 'kw' ? hold : r.kind === 'mat' ? matHold : r.kind === 'story' ? 15 : titleHold
    let slots: number[] = []
    if (r.kind === 'mat') {
      if (r.nums.length) slots = r.nums.map((n) => n - 1).filter((k) => k >= 0 && slotsOn[k])
      else {
        slots = at.map((s, k) => ({ s, k })).filter((x) => slotsOn[x.k] && Number.isFinite(x.s) && Math.abs(x.s - r.t) <= 0.6 && !used.has(x.k)).map((x) => x.k)
        if (!slots.length) {
          const k = slotsOn.findIndex((on, kk) => on && !used.has(kk))
          if (k >= 0) slots = [k]
        }
        if (!r.multi) slots = slots.slice(0, 1)
      }
      slots.forEach((k) => used.add(k))
      // 素材已经删掉 / 一张都没对上：这一步不出（不然版式照样让位，只剩一道说明条、一块空卡）
      if (!slots.length) return
    }
    out.push({ row: r, t: r.t, end: Math.min(next, r.t + cap, dur), slots, idx: r.kind === 'kw' ? kwN++ : 0 })
  })
  return out
}

// ── 素材画面缓存（视频素材这一帧取不到时用上一张） ──────────────────

const lastFrame = new Map<string, { cv: HTMLCanvasElement; at: number }>()
function pictAt(tools: Eb3Tools, path: string, t: number): Pict | null {
  if (!path) return null
  const live = pictOf(tools.image(path) ?? null)
  const hit = lastFrame.get(path)
  if (live) {
    if (!hit || Math.abs(t - hit.at) > 0.5) {
      const s = Math.min(1, 960 / Math.max(live.iw, live.ih))
      const cv = hit?.cv ?? mkCanvas(live.iw * s, live.ih * s)
      if (cv) {
        cv.width = Math.max(2, Math.round(live.iw * s))
        cv.height = Math.max(2, Math.round(live.ih * s))
        cv.getContext('2d')?.drawImage(live.img, 0, 0, cv.width, cv.height)
        if (lastFrame.size > 32) lastFrame.clear()
        lastFrame.set(path, { cv, at: t })
      }
    }
    return live
  }
  return hit ? { img: hit.cv, iw: hit.cv.width, ih: hit.cv.height } : null
}

// ── 素材的设计里「全屏素材压在字幕下面」的那些：字幕按压在画面上画 ──

const DARK_BGS = new Set(['b18', 'b19', 'b31'])
const FULLISH = new Set(['m01', 'm02', 'm09', 'm10', 'm12', 'm14', 'm15', 'm16', 'm17', 'm22', 'm23', 'm28', 'm29', 'm30', 'm31', 'g09', 'g27'])

// ── 规整律动的画框位置（每句换一个，变形过去） ──────────────────────

function restBoxes(W: number, H: number, S: number, land: boolean): Box[] {
  const m = S * 0.045
  if (land) {
    const h = H * 0.78 - m
    return [
      { x: m, y: m, w: W * 0.64, h },
      { x: W - m - W * 0.64, y: m, w: W * 0.64, h },
      { x: (W - W * 0.72) / 2, y: m, w: W * 0.72, h }
    ]
  }
  const top = H * 0.07
  return [
    { x: m, y: top, w: W - m * 2, h: H * 0.66 },
    { x: m * 2.2, y: top + H * 0.02, w: W - m * 4.4, h: H * 0.62 },
    { x: m, y: top + H * 0.04, w: W - m * 2, h: H * 0.6 }
  ]
}

// ── 主画法 ───────────────────────────────────────────────────────────

function paintClean(er2: boolean): Eb3Painter {
  return (work, ctx, box, item, v, tools) => {
    const { W, H, S, land } = frameOf(work)
    const t = timeOf(item)
    const dur = Math.max(0.5, item.duration ?? 5)
    const pal = palOf(wstr(v, 'palette', er2 ? 'mist' : 'linen'))
    const energy = clamp01(wnum(v, 'energy', er2 ? 1 : 0))
    const e: Env = { ctx, W, H, S, land, t, dur, pal, energy }
    const inSec = clamp(wnum(v, 'inSec', 0.55), 0.15, 2)
    const mg = er2 && boolParam(v, 'mg', false)
    const matted = isMatted(work, ctx, box, item)
    const snap = tools.snapshot(er2 ? 'er2' : 'er1', work)
    const face = faceRect(item, box, matted ? snap : null)

    // 编排
    const rows = parseBeats([wstr(v, 'beats', ''), wstr(v, 'moods', ''), wstr(v, 'looks', '')].filter(Boolean).join('|'), er2)
    const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
    const slotsOn = Array.from({ length: er2 ? Math.max(9, at.length) : SLOTS }, (_, k) => !!wstr(v, slotKey(k), '').trim())
    const scenes = scenesOf(rows, dur, v, slotsOn, at)
    const cur = [...scenes].reverse().find((s) => s.t <= t + 1e-6 && t < s.end + 0.001) ?? null
    // 规整律动的关键词和画框错开时间：画框先让开、关键词再进；关键词先退完、画框再回来
    // （不然画框变回去时会压在还没退场的关键词上）。前后紧挨着另一个关键词时画框就停在让开的位置不来回跑。
    const kwWin = ((): { prevAdj: boolean; nextAdj: boolean; move: number; t0: number; t1: number } => {
      const ci = cur ? scenes.indexOf(cur) : -1
      if (!cur || cur.row.kind !== 'kw') return { prevAdj: false, nextAdj: false, move: inSec, t0: 0, t1: 0 }
      const prev = scenes[ci - 1]
      const next = scenes[ci + 1]
      const prevAdj = !!prev && prev.row.kind === 'kw' && Math.abs(prev.end - cur.t) < 0.05
      const nextAdj = !!next && next.row.kind === 'kw' && Math.abs(next.t - cur.end) < 0.05
      const life = cur.end - cur.t
      // 关键词至少留 0.8 秒；时间不够时画框动得快一点
      const move = clamp(Math.min(inSec, (life - 0.8) / 1.6), 0.2, inSec)
      const t0 = cur.t + (er2 && !prevAdj ? move * 0.75 : 0)
      const t1 = cur.end - (er2 && !nextAdj ? move : 0)
      return { prevAdj, nextAdj, move, t0, t1: Math.max(t0 + 0.4, t1) }
    })()
    const stateAt = (kind: 'bg' | 'sub', def: string): string => {
      const r = [...rows].reverse().find((x) => x.kind === kind && x.t <= t + 1e-6)
      return r && 'look' in r ? r.look : def
    }
    const bgId = stateAt('bg', wstr(v, 'bg', er2 ? 'b10' : 'b02'))
    const subId = stateAt('sub', wstr(v, 'sub', er2 ? 's10' : 's01'))
    const hostPict: Pict | null = snap ? { img: snap, iw: snap.width, ih: snap.height } : null
    // 浅色配色配了深色背景（暗化口播 / 单色口播 / 聚光）：压在背景上的字也要用浅色字 + 投影
    const darkBg = !pal.dark && DARK_BGS.has(bgId)
    const bgWith = (ee: Env): void => drawBg(ee, bgId, { host: hostPict, hostKey: `${item.clipId ?? item.id}` })
    const bg = (): void => bgWith(e)

    // 句子开头（规整律动换画框位置用）
    const sents = wstr(v, 'sents', '')
      .split('|')
      .map((s) => parseFloat(s))
      .filter((x) => Number.isFinite(x))
      .sort((a, b) => a - b)
    const sentIdx = sents.length ? Math.max(0, sents.filter((s) => s <= t + 1e-6).length - 1) : Math.floor(t / 4)
    const sentStart = sents.length ? (sents[sentIdx] ?? 0) : sentIdx * 4

    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'

    // ① 口播平时待在哪
    let rest: Box = { x: 0, y: 0, w: W, h: H }
    let restR = 0
    if (er2) {
      const boxes = restBoxes(W, H, S, land)
      const a = boxes[sentIdx % boxes.length] as Box
      const b = boxes[(sentIdx + boxes.length - 1) % boxes.length] as Box
      const k = sentIdx === 0 ? 1 : easeInOut(prog(t, sentStart, 0.6))
      rest = lerpBox(b, a, k)
      restR = S * 0.03
      // 停着也在动：画框一直轻轻呼吸（缩放 ±1.5%）+ 上下漂（框保持横平竖直，只是整体在动）
      const br = 1 + Math.sin(t * 1.25) * 0.015 * energy
      const fy = Math.sin(t * 0.9 + 0.6) * S * 0.008 * energy
      rest = { x: rest.x + (rest.w * (1 - br)) / 2, y: rest.y + (rest.h * (1 - br)) / 2 + fy, w: rest.w * br, h: rest.h * br }
      // 关键词出来时：画框让出一块整齐的格子
      if (cur && cur.row.kind === 'kw') {
        const kwRest = land ? { x: S * 0.045, y: S * 0.045, w: W * 0.54, h: H * 0.78 - S * 0.045 } : { x: S * 0.045, y: H * 0.07, w: W - S * 0.09, h: H * 0.44 }
        const kin = kwWin.prevAdj ? 1 : easeInOut(prog(t, cur.t, kwWin.move))
        const kout = kwWin.nextAdj ? 0 : easeInOut(prog(t, cur.end - kwWin.move, kwWin.move))
        rest = lerpBox(rest, kwRest, kin * (1 - kout))
      }
    }
    const hostR = (b: Box): number => (Math.abs(b.x - rest.x) < 2 && Math.abs(b.y - rest.y) < 2 && Math.abs(b.w - rest.w) < 2 ? restR : 0)
    // 字幕区底下压着多少画面（口播框 / 素材卡）：版式变到一半时口播框、滑进来的卡还压在字幕区上，
    // 这时要按「压在画面上」画字幕（浅色字 + 投影），不能按纸面画墨色字（深色画面上看不清）
    const subZone: Box = land ? { x: W * 0.1, y: H * 0.8, w: W * 0.8, h: H * 0.14 } : { x: W * 0.06, y: H * 0.76, w: W * 0.88, h: H * 0.13 }
    let subCover = 0
    const markCover = (b: Box, alpha: number): void => {
      if (alpha < 0.4 || b.w < 2 || b.h < 2) return
      const ix = Math.max(0, Math.min(b.x + b.w, subZone.x + subZone.w) - Math.max(b.x, subZone.x))
      const iy = Math.max(0, Math.min(b.y + b.h, subZone.y + subZone.h) - Math.max(b.y, subZone.y))
      subCover = Math.max(subCover, (ix * iy) / (subZone.w * subZone.h))
    }
    e.mark = markCover
    // 画框里的画面也一直在慢慢推（规整律动）
    // 每句里画面从 1.04 慢慢推到 1.12（下一句换位时重新开始），推近看得出来
    const hostZoom = er2 ? 1.04 + 0.08 * energy * easeInOut(clamp01((t - sentStart) / 4)) : 1
    const sc: Scene = {
      e,
      rest,
      restR,
      face,
      bg: er2 ? () => undefined : bg,
      host: (b, o = {}) => {
        if (mg || b.w < 2 || b.h < 2) return
        markCover(b, o.alpha ?? 1)
        const r = Math.max(o.r ?? 0, hostR(b))
        hostInto(ctx, snap, W, H, face, b, { r, alpha: o.alpha, faceFrac: o.faceFrac ?? (er2 ? 0.36 : 0.42), zoom: (o.zoom ?? 1) * hostZoom })
      }
    }

    // ② 底：规整律动每帧先铺流动背景；素白讲述口播整屏
    // 不画顶上的进度条、画框角上的句子点：看着像没填内容的占位条（用户反馈）
    if (er2) bg()

    // ③ 场景
    // 字幕按什么底画：标题页盖上来时定成纸面（titlePaper），其余按字幕区实际压了多少画面（subCover）定
    let titlePaper = false
    if (cur?.row.kind === 'story') {
      const { look, text, note, items } = cur.row
      // 没有真人：竖屏 / 3:4 占满上半部；横屏收在中间一块 4:3 上下的区域（铺满整宽时卡片又扁又空，字显得很小）
      const stage = mg ? (land ? { x: W * 0.17, y: H * 0.09, w: W * 0.66, h: H * 0.66 } : { x: W * 0.06, y: H * 0.12, w: W * 0.88, h: H * 0.58 })
        : land ? { x: W * 0.43, y: H * 0.09, w: W * 0.53, h: H * 0.66 }
          : { x: W * 0.06, y: H * 0.28, w: W * 0.88, h: H * 0.44 }
      if (!mg) {
        const host = land ? { x: W * 0.05, y: H * 0.16, w: W * 0.34, h: H * 0.52 }
          : { x: W * 0.29, y: H * 0.06, w: W * 0.42, h: H * 0.18 }
        sc.host(host, { r: restR })
      }
      drawCleanStory(e, look, { title: text, note, items, age: t - cur.t, life: cur.end - cur.t, box: stage })
    } else if (cur && cur.row.kind === 'mat') {
      // MG 演示素材整张放进框（裁掉一截字就看不懂了）
      const mgSlots = wstr(v, '__materialMg', '').split(',')
      const picts = cur.slots
        .map((k) => {
          const p = pictAt(tools, wstr(v, slotKey(k), ''), t)
          return p && mgSlots[k] === '1' ? { ...p, whole: true } : p
        })
        .filter((p): p is Pict => !!p)
      const look = cur.row.look && matDesign(cur.row.look) ? cur.row.look : wstr(v, cur.row.multi ? 'multi' : 'mat', cur.row.multi ? (er2 ? 'g06' : 'g01') : er2 ? 'm11' : 'm03')
      const d = matDesign(look) ?? matDesign(cur.row.multi ? 'g01' : 'm03')
      const life = cur.end - cur.t
      const age = t - cur.t
      const k = prog(age, 0, inSec)
      const o = prog(age, life - inSec * 0.85, inSec * 0.85)
      if (d) d.draw(sc, { pict: picts[0] ?? null, picts, k, o, age, life, label: cur.row.label })
      // 全屏铺素材的那几种：素材是直接铺满的（不走卡片），按版式权重算它压住了字幕区
      if (FULLISH.has(look)) subCover = Math.max(subCover, easeInOut(k) * (1 - easeInOut(o)) > 0.12 ? 1 : 0)
    } else if (cur && cur.row.kind === 'title') {
      const age = t - cur.t
      const life = cur.end - cur.t
      const w = easeInOut(prog(age, 0, 0.45)) * (1 - easeInOut(prog(age, life - 0.45, 0.45)))
      sc.host(rest, {})
      // 背景盖上来（背景零件里会自己设透明度，整层淡入走 withAlpha）
      withAlpha(e, w, bgWith)
      const text = cur.row.text || wstr(v, 'title', '')
      const tb = land ? { x: W * 0.12, y: H * 0.3, w: W * 0.76, h: H * 0.34 } : { x: W * 0.08, y: H * 0.3, w: W * 0.84, h: H * 0.22 }
      if (w > 0.01 && text) {
        const kicker = cur.row.note || wstr(v, 'kicker', '')
        ctx.save()
        ctx.globalAlpha = w
        if (kicker) drawLine(ctx, kicker, W / 2, tb.y - S * 0.03, 'center', { size: S * 0.032, weight: 600, color: pal.accent, spacing: 1.6 })
        ctx.restore()
        drawKw({ ...e, ctx }, 'k05', { text: text.replace(/\//g, ' '), note: '', age, life, box: tb, over: darkBg ? 'video' : 'paper', idx: 0 })
      }
      if (w > 0.5) titlePaper = true
    } else {
      sc.host(rest, {})
      if (mg && !cur) {
        drawCleanStory(e, 'c01', { title: wstr(v, 'title', ''), note: wstr(v, 'kicker', ''), items: [], age: t, life: dur, box: rest })
      }
    }

    // ④ 关键词（放在脸和字幕之间 / 脸的另一侧；规整律动放在画框让出来的格子里）
    if (cur && cur.row.kind === 'kw') {
      const look = cur.row.look || wstr(v, 'kw', er2 ? 'k04' : 'k02')
      let kb: Box
      let over: 'video' | 'paper' = 'video'
      if (er2) {
        kb = land ? { x: W * 0.58, y: H * 0.16, w: W * 0.38, h: H * 0.5 } : { x: W * 0.06, y: H * 0.53, w: W * 0.88, h: H * 0.2 }
        over = 'paper'
      } else if (land) {
        const fx = face.x + face.w / 2
        const right = fx < W * 0.5
        kb = right ? { x: Math.min(W * 0.55, face.x + face.w + S * 0.08), y: H * 0.18, w: 0, h: H * 0.42 } : { x: W * 0.05, y: H * 0.18, w: 0, h: H * 0.42 }
        kb.w = right ? W * 0.95 - kb.x : Math.max(W * 0.3, face.x - S * 0.08 - kb.x)
      } else {
        // 竖屏：脸上面和下巴到字幕之间，哪块空得多放哪块（近景口播脸很大，常常只有头顶上有地方）
        const chin = face.y + face.h * 1.2
        const subTop = H * 0.75
        const below = subTop - chin - S * 0.04
        const above = face.y - S * 0.05 - H * 0.05
        kb =
          above >= below
            ? { x: W * 0.07, y: H * 0.05, w: W * 0.86, h: clamp(above, H * 0.1, H * 0.24) }
            : { x: W * 0.07, y: chin + S * 0.02, w: W * 0.86, h: clamp(below, H * 0.1, H * 0.24) }
      }
      // 压在画面上：身后铺一团很柔的暗雾（羽化的椭圆，不是底块），亮背景上浅色字也看得清
      if (over === 'video') {
        const age = t - cur.t
        const a = easeInOut(prog(age, 0, 0.4)) * (1 - easeInOut(prog(age, cur.end - cur.t - 0.3, 0.3)))
        if (a > 0.01) {
          ctx.save()
          ctx.translate(kb.x + kb.w / 2, kb.y + kb.h / 2)
          ctx.scale(kb.w / Math.max(1, kb.h), 1)
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, kb.h * 0.62)
          g.addColorStop(0, `rgba(20,20,20,${(0.42 * a).toFixed(3)})`)
          g.addColorStop(0.6, `rgba(20,20,20,${(0.22 * a).toFixed(3)})`)
          g.addColorStop(1, 'rgba(20,20,20,0)')
          ctx.fillStyle = g
          ctx.fillRect(-kb.h * 0.62, -kb.h * 0.62, kb.h * 1.24, kb.h * 1.24)
          ctx.restore()
        }
      }
      // 素白讲述 t0 / t1 就是场景起止；规整律动按画框让开的时间收窄
      if (t >= kwWin.t0 && t < kwWin.t1) drawKw(e, look, { text: cur.row.text, note: cur.row.note, age: t - kwWin.t0, life: kwWin.t1 - kwWin.t0, box: kb, over, idx: cur.idx })
    }

    // ⑤ 情绪元素（独立一条线：和场景同时出现）
    const emoHold = clamp(wnum(v, 'emoHold', 2.2), 0.6, 10)
    for (const r of rows) {
      if (r.kind !== 'emo' || t < r.t || t > r.t + emoHold) continue
      // 口播在画框里时，脸的位置跟着画框换算
      const f = rest.w < W - 2 ? mapFace(face, W, H, rest, er2 ? 0.36 : 0.42) : face
      drawEmo(e, r.look, { face: f, where: r.where, age: t - r.t, life: emoHold })
    }

    // ⑥ 字幕
    const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
    if (sub) {
      // 压住一小截以上（12%）就按画面画：浅色字带投影落在纸面上也看得清，墨色字落在深色画面上看不清
      let over: 'video' | 'paper' = !titlePaper && subCover > 0.12 ? 'video' : 'paper'
      if (over === 'paper' && darkBg) over = 'video'
      const subT = Math.max(0, wnum(v, '__subT', 0))
      const subD = Math.max(0.3, wnum(v, '__subD', 2))
      const size = clamp(wnum(v, 'subSize', er2 ? 0.052 : 0.056), 0.02, 0.1) * S
      drawSub(e, subId, { raw: sub, t: subT, d: subD, zone: subZone, over, idx: sentIdx, backdrop: hostPict, size })
    }

    ctx.restore()
  }
}

/** 整帧里的脸框换算到画框里（hostInto 同一套取景） */
function mapFace(face: Box, W: number, H: number, b: Box, faceFrac: number): Box {
  const ar = b.w / b.h
  let sh = Math.min(H, Math.max(face.h * 1.3, face.h / faceFrac))
  let sw = sh * ar
  if (sw > W) {
    sw = W
    sh = sw / ar
  }
  const sx = clamp(face.x + face.w / 2 - sw / 2, 0, W - sw)
  const sy = clamp(face.y + face.h / 2 - sh * 0.4, 0, H - sh)
  const k = b.w / sw
  return { x: b.x + (face.x - sx) * k, y: b.y + (face.y - sy) * k, w: face.w * k, h: face.h * k }
}

export const CLEAN_PAINTERS: Record<string, Eb3Painter> = {
  [ID1]: paintClean(false),
  [ID2]: paintClean(true)
}

/** 效果面板缩略图 */
export function paintCleanThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (!CLEAN_IDS.has(id)) return false
  const er2 = id === ID2
  const pal = palOf(er2 ? 'mist' : 'linen')
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)
  if (er2) {
    const g = ctx.createRadialGradient(W * 0.3, H * 0.3, 0, W * 0.3, H * 0.3, W * 0.7)
    g.addColorStop(0, rgba(pal.accent, 0.35))
    g.addColorStop(1, rgba(pal.accent, 0))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    fillRR(ctx, { x: W * 0.08, y: H * 0.12, w: W * 0.56, h: H * 0.6 }, S * 0.06, pal.bg2)
    fillRR(ctx, { x: W * 0.68, y: H * 0.12, w: W * 0.24, h: H * 0.28 }, S * 0.04, pal.light)
    fillRR(ctx, { x: W * 0.68, y: H * 0.44, w: W * 0.24, h: H * 0.28 }, S * 0.04, rgba(pal.accent, 0.6))
  } else {
    fillRR(ctx, { x: W * 0.1, y: H * 0.1, w: W * 0.8, h: H * 0.56 }, S * 0.05, pal.bg2)
    circle(ctx, W * 0.5, H * 0.34, S * 0.14, rgba(pal.soft, 0.6))
  }
  drawLine(ctx, er2 ? '规整律动' : '素白讲述', W / 2, H * 0.84, 'center', { size: S * 0.15, weight: 700, color: pal.ink })
  ctx.restore()
  return true
}
