/**
 * 律动图文 风格2「便利签」（fx-er2-s2）：一条效果条盖住整段口播，纸面背景 + 手绘便利贴式的 B-roll。
 *
 * - 平时口播整屏；讲到关键句（z 行）时整屏推近，各带一种手绘强调（z01–z10）；
 * - 出关键词 / 笔记 / 流程 / 数据 / 素材 / 标题页时，口播缩成角落里的小窗（圆形 / 方形，w01–w10），
 *   整块纸面让给内容，内容在纸上一笔一笔画出来；内容外沿配两个手绘小装饰（h01–h12），不压住内容；
 * - B-roll 主力是 MG 演示 a01–a24（干净的界面演示动画：时间线剪一刀、声波去口误、AI 对话、大纲生成……）
 *   和软件录屏 r01–r10（record_screen 录的软件操作，装进窗口 / 笔记本 / 手机里慢推），每 1–3 句话就有一段；
 * - 没有真人（mg = true）：B-roll 占满整张纸（不缩小窗），一段接一段；两段之间的空档，当前这句话用句子版式 v01–v10 写在纸中间；
 *   关键句时整张纸推近。
 * - 竖屏：内容在上半屏、口播小窗在下面（小窗放上面的角时反过来），字幕在最下面。
 *
 * 编排时间串 beats（「秒 内容」用 | 分隔，工具从 plan 换算）：
 * - `t03 #标题/小字`                 标题页（编号可省）
 * - `k05 主词/小字`                  关键词
 * - `n02 标题/小字：要点1；要点2`     笔记（p 流程、d 数据同样写法；数据的每条写「名字=数值」）
 * - `m04 @2 说明` / `g03 @1+2+3`     单张 / 多张素材（@ 后面是第几张素材；不写按起点对）
 * - `a05 标题/小字：项1；项2`         MG 演示（写法同笔记；每个演示怎么用 items 见它的名字）
 * - `r03 @2 说明/重点标签`            软件录屏（素材写法同 m）
 * - `z03 关键句`                     关键句推近（只在没有内容时生效）
 * - `b07` `s04` `w03` `v02` `h05`    从这里起换背景 / 字幕 / 小窗 / 句子版式 / 手绘装饰
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter, Eb3Tools } from './fxEb3'
import { B, I, R, Sel, T, faceRect, frameOf, pictOf, sec, timeOf } from './fxWgKit'
import {
  NOTE_PALS,
  clamp,
  clamp01,
  easeInOut,
  hand,
  inset,
  lerp,
  lerpBox,
  mkCanvas,
  notePalOf,
  prog,
  rrPath,
  shadowOn,
  shadowOff,
  sticky,
  type Box,
  type NE,
  type NotePal,
  type Pict
} from './fxNoteKit'
import { NOTE_BG_DESIGNS, drawNoteBg, isDarkBg, notePalOn } from './fxNoteBgs'
import { NOTE_KW_DESIGNS, NOTE_SUB_DESIGNS, NOTE_TITLE_DESIGNS, noteKw, noteSub, noteTitle } from './fxNoteWords'
import { NOTE_DATA_DESIGNS, NOTE_FLOW_DESIGNS, NOTE_NOTE_DESIGNS, noteData, noteFlow, noteNote } from './fxNoteInfo'
import { NOTE_DEMO_DESIGNS, noteDemo } from './fxNoteDemo'
import { NOTE_REC_DESIGNS, noteRec } from './fxNoteRec'
import {
  NOTE_DOODLE_DESIGNS,
  NOTE_MAT_DESIGNS,
  NOTE_MULTI_DESIGNS,
  NOTE_NARR_DESIGNS,
  NOTE_WIN_DESIGNS,
  NOTE_ZOOM_DESIGNS,
  noteDoodle,
  noteMat,
  noteNarr,
  noteWin,
  noteZoom
} from './fxNoteMedia'

const ID = 'fx-er2-s2'
/** 素材位个数：整篇口播 1–3 句就有一段 B-roll，录屏 / 素材一条片子十几二十段很常见（素材位不够的会单独铺满整屏） */
const SLOTS = 24
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')
const opts = (list: ReadonlyArray<{ id: string; name: string }>): Array<[string, string]> => list.map((d) => [d.id, `${d.id} ${d.name.split('（')[0]}`])

export const ER2S2_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: ID,
    name: '律动图文·便利签（整片：纸面背景，MG 演示 / 软件录屏 / 关键词 / 笔记 / 流程 / 数据 / 素材轮流上，口播缩成圆形 / 方形小窗；关键句推近；没有真人时 B-roll 占满整张纸）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('beats', '编排（「秒 内容」用 | 分隔）：t03 #标题/小字；k05 主词/小字；n02 标题：要点1；要点2（p 流程、d 数据、a MG 演示同样写法，数据写「名字=数值」）；m04 @ 说明 / g03 @1+2 / r03 @2 说明/重点（录屏）；z03 关键句 = 推近；b07 s04 w03 v02 h05 = 从这里换背景 / 字幕 / 小窗 / 句子版式 / 装饰', ''),
      T('looks', '换背景 / 字幕 / 小窗 / MG 演示 / 装饰（「秒 b07」这样，| 分隔）', ''),
      T('title', '标题页没写字时用的标题（/ 换行）', ''),
      T('kicker', '标题页上的小字（栏目名）', ''),
      B('mg', '没有真人：主画面用 MG 演示动画（工具按有没有口播画面自动设）', 'look', false),
      Sel('pal', '笔色（墨色、红笔、荧光笔、便利贴的颜色）', 'look', 'classic', NOTE_PALS.map((p) => [p.id, p.name])),
      Sel('bg', '纸面背景（默认）', 'look', 'b01', opts(NOTE_BG_DESIGNS)),
      Sel('sub', '字幕（默认）', 'look', 's01', opts(NOTE_SUB_DESIGNS)),
      Sel('kw', '关键词（默认）', 'look', 'k01', opts(NOTE_KW_DESIGNS)),
      Sel('note', '笔记（默认）', 'look', 'n01', opts(NOTE_NOTE_DESIGNS)),
      Sel('flow', '流程（默认）', 'look', 'p01', opts(NOTE_FLOW_DESIGNS)),
      Sel('data', '数据（默认）', 'look', 'd01', opts(NOTE_DATA_DESIGNS)),
      Sel('mat', '单张素材（默认）', 'look', 'm01', opts(NOTE_MAT_DESIGNS)),
      Sel('multi', '多张素材（默认）', 'look', 'g01', opts(NOTE_MULTI_DESIGNS)),
      Sel('demo', 'MG 演示（默认）', 'look', 'a01', opts(NOTE_DEMO_DESIGNS)),
      Sel('rec', '软件录屏（默认）', 'look', 'r01', opts(NOTE_REC_DESIGNS)),
      Sel('titleLook', '标题页（默认）', 'look', 't02', opts(NOTE_TITLE_DESIGNS)),
      Sel('win', '口播小窗（默认）', 'look', 'w01', opts(NOTE_WIN_DESIGNS)),
      Sel('zoom', '关键句推近（默认）', 'look', 'z01', opts(NOTE_ZOOM_DESIGNS)),
      { ...Sel('narr', '没有真人时两段 B-roll 之间的句子版式（默认）', 'look', 'v01', opts(NOTE_NARR_DESIGNS)), when: [{ key: 'mg', is: [true] }] },
      Sel('pip', '小窗放在哪个角', 'look', 'br', [['br', '右下'], ['bl', '左下'], ['tr', '右上'], ['tl', '左上']]),
      B('doodles', '内容外沿画手绘装饰', 'look', true),
      R('subSize', '字幕字号（占短边）', 'look', 0.03, 0.08, 0.001, 0.05),
      B('subs', '字幕画进版面（收时间线上的字幕）', 'look', true),
      sec(R('hold', '关键词最多停多久', 'anim', 1, 10, 0.1, 3.4)),
      sec(R('infoHold', '笔记 / 流程 / 数据最多停多久', 'anim', 1, 20, 0.1, 7)),
      sec(R('matHold', '素材最多停多久', 'anim', 1, 15, 0.1, 5)),
      sec(R('demoHold', 'MG 演示 / 录屏最多停多久', 'anim', 2, 20, 0.1, 8)),
      sec(R('titleHold', '标题页停多久', 'anim', 1, 8, 0.1, 2.8)),
      sec(R('zoomHold', '关键句推近最多多久', 'anim', 0.8, 8, 0.1, 3)),
      sec(R('inSec', '口播缩成小窗 / 变回整屏用多久', 'anim', 0.2, 1.2, 0.01, 0.55)),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（按出现先后，配 m / g 行）`))
    ]
  }
]
export const ER2S2_IDS: ReadonlySet<string> = new Set([ID])

// ── 时间串 ───────────────────────────────────────────────────────────

type InfoKind = 'note' | 'flow' | 'data'
type Row =
  | { t: number; kind: 'title'; look: string; text: string; note: string }
  | { t: number; kind: 'kw'; look: string; text: string; note: string }
  | { t: number; kind: InfoKind; look: string; title: string; note: string; items: string[] }
  | { t: number; kind: 'mat'; look: string; multi: boolean; nums: number[]; label: string }
  | { t: number; kind: 'rec'; look: string; multi: boolean; nums: number[]; label: string; title: string }
  | { t: number; kind: 'demo'; look: string; title: string; note: string; items: string[] }
  | { t: number; kind: 'zoom'; look: string; text: string }
  | { t: number; kind: 'state'; key: 'bg' | 'sub' | 'win' | 'narr' | 'doodle'; look: string }
type SceneRow = Extract<Row, { kind: 'title' | 'kw' | 'mat' | 'rec' | 'demo' | InfoKind }>

const splitNote = (s: string): { text: string; note: string } => {
  const i = s.indexOf('/')
  return i < 0 ? { text: s.trim(), note: '' } : { text: s.slice(0, i).trim(), note: s.slice(i + 1).trim() }
}
/** 「标题/小字：项1；项2」→ 标题、小字、条目（没有冒号 = 整段都是条目） */
export function parseInfo(rest: string): { title: string; note: string; items: string[] } {
  const m = /^([^：:]*?)\s*[：:]\s*([\s\S]*)$/.exec(rest)
  const head = m && !/=/.test(m[1] as string) ? (m[1] as string) : ''
  const body = m && !/=/.test(m[1] as string) ? (m[2] as string) : rest
  const { text, note } = splitNote(head)
  return { title: text, note, items: body.split(/[；;]/).map((x) => x.trim()).filter(Boolean) }
}

const STATE_KEYS: Record<string, 'bg' | 'sub' | 'win' | 'narr' | 'doodle'> = { b: 'bg', s: 'sub', w: 'win', v: 'narr', h: 'doodle' }

export function parseEr2s2(raw: string): Row[] {
  const out: Row[] = []
  for (const part of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s+(.*)$/.exec(part)
    if (!m) continue
    const t = parseFloat(m[1] as string)
    const body = (m[2] as string).trim()
    if (!body) continue
    const code = /^([tknpdmgzbswvhar])(\d{2})\b\s*(.*)$/i.exec(body)
    const letter = code ? (code[1] as string).toLowerCase() : ''
    // 编号 00 = 这一类、用默认设计（工具没写 look 时这样写，好让这一行认得出是哪一类）
    const look = code && code[2] !== '00' ? `${letter}${code[2]}` : ''
    const rest = code ? (code[3] as string).trim() : body
    if (body.startsWith('#') || letter === 't') {
      out.push({ t, kind: 'title', look: letter === 't' ? look : '', ...splitNote(rest.replace(/^#/, '')) })
    } else if (letter === 'k') out.push({ t, kind: 'kw', look, ...splitNote(rest) })
    else if (letter === 'n' || letter === 'p' || letter === 'd') out.push({ t, kind: letter === 'n' ? 'note' : letter === 'p' ? 'flow' : 'data', look, ...parseInfo(rest) })
    else if (letter === 'a') out.push({ t, kind: 'demo', look, ...parseInfo(rest) })
    else if (letter === 'r') {
      const nums = (/^@\s*([\d+\s]*)/.exec(rest)?.[1] ?? '')
        .split('+')
        .map((x) => parseInt(x, 10))
        .filter((x) => Number.isFinite(x) && x > 0)
      const { text, note } = splitNote(rest.replace(/^@[\d+\s]*/, ''))
      out.push({ t, kind: 'rec', look, multi: nums.length > 1, nums, label: text, title: note })
    }
    else if (letter === 'm' || letter === 'g' || rest.startsWith('@')) {
      const nums = (/^@\s*([\d+\s]*)/.exec(rest)?.[1] ?? '')
        .split('+')
        .map((x) => parseInt(x, 10))
        .filter((x) => Number.isFinite(x) && x > 0)
      const label = rest.replace(/^@[\d+\s]*/, '').trim()
      out.push({ t, kind: 'mat', look, multi: letter === 'g' || nums.length > 1 || /^@\s*\+/.test(rest), nums, label })
    } else if (letter === 'z') out.push({ t, kind: 'zoom', look, text: rest })
    else if (STATE_KEYS[letter]) out.push({ t, kind: 'state', key: STATE_KEYS[letter] as 'bg', look })
    else out.push({ t, kind: 'kw', look: '', ...splitNote(body) })
  }
  return out.sort((a, b) => a.t - b.t)
}

/** idx：第几段内容（换花样用）；nth：同一类里的第几个（标题页的章节号用） */
type Scn = { row: SceneRow; t: number; end: number; slots: number[]; idx: number; nth: number }

function scenesOf(rows: Row[], dur: number, v: MotionValues, slotsOn: boolean[], at: number[], mg = false): Scn[] {
  // 没有真人：一段 B-roll 一直放到下一段（最长 16 秒），整条片子基本都是 MG 演示 / 录屏在动
  const cap = (r: SceneRow): number =>
    mg
      ? 16
      : r.kind === 'kw'
        ? wnum(v, 'hold', 3.4)
        : r.kind === 'mat'
          ? wnum(v, 'matHold', 5)
          : r.kind === 'demo' || r.kind === 'rec'
            ? wnum(v, 'demoHold', 8)
            : r.kind === 'title'
              ? wnum(v, 'titleHold', 2.8)
              : wnum(v, 'infoHold', 7)
  const list = rows.filter((r): r is SceneRow => r.kind === 'title' || r.kind === 'kw' || r.kind === 'mat' || r.kind === 'rec' || r.kind === 'demo' || r.kind === 'note' || r.kind === 'flow' || r.kind === 'data')
  // 一段内容到下一段内容、或者下一个关键句推近为止（推近要整屏口播，内容得先收）
  const stops = rows.filter((r) => r.kind !== 'state').map((r) => r.t)
  const used = new Set<number>()
  const seen = new Map<string, number>()
  return list.map((r, i) => {
    const nth = seen.get(r.kind) ?? 0
    seen.set(r.kind, nth + 1)
    const next = Math.min(list[i + 1]?.t ?? dur, stops.find((s) => s > r.t + 1e-3) ?? dur)
    let slots: number[] = []
    if (r.kind === 'mat' || r.kind === 'rec') {
      if (r.nums.length) slots = r.nums.map((n) => n - 1).filter((k) => k >= 0 && k < SLOTS && slotsOn[k])
      else {
        slots = at.map((s, k) => ({ s, k })).filter((x) => slotsOn[x.k] && Number.isFinite(x.s) && Math.abs(x.s - r.t) <= 0.6 && !used.has(x.k)).map((x) => x.k)
        if (!slots.length) {
          const k = slotsOn.findIndex((on, kk) => on && !used.has(kk))
          if (k >= 0) slots = [k]
        }
        if (!r.multi) slots = slots.slice(0, 1)
      }
      slots.forEach((k) => used.add(k))
    }
    return { row: r, t: r.t, end: Math.min(next, r.t + clamp(cap(r), 0.8, 30), dur), slots, idx: i, nth }
  })
}

// ── 素材画面缓存（视频这一帧取不到时用上一张） ──────────────────────

const lastFrame = new Map<string, HTMLCanvasElement>()
function pictAt(tools: Eb3Tools, path: string): Pict | null {
  if (!path) return null
  const live = pictOf(tools.image(path) ?? null)
  if (live) {
    const s = Math.min(1, 720 / Math.max(live.iw, live.ih))
    const cv = lastFrame.get(path) ?? mkCanvas(live.iw * s, live.ih * s)
    if (cv) {
      cv.width = Math.max(2, Math.round(live.iw * s))
      cv.height = Math.max(2, Math.round(live.ih * s))
      cv.getContext('2d')?.drawImage(live.img, 0, 0, cv.width, cv.height)
      if (lastFrame.size > 24) lastFrame.clear()
      lastFrame.set(path, cv)
    }
    return live
  }
  const hit = lastFrame.get(path)
  return hit ? { img: hit, iw: hit.width, ih: hit.height } : null
}

// ── 版面 ─────────────────────────────────────────────────────────────

type Corner = 'br' | 'bl' | 'tr' | 'tl'
/** 小窗：横屏边长是高的 34%，竖屏是宽的 36%（都是正方形，圆窗就是它的内切圆） */
function pipBox(W: number, H: number, S: number, land: boolean, corner: Corner, t: number): Box {
  const size = land ? H * 0.34 : W * 0.42
  const m = S * 0.05
  const right = corner === 'br' || corner === 'tr'
  const bottom = corner === 'br' || corner === 'bl'
  const x = right ? W - m - size : m
  // 竖屏：小窗在内容下面（放上面的角时在内容上面），不和内容、字幕重叠
  const y = land ? (bottom ? H - m - size : m) : bottom ? H * 0.565 : H * 0.06
  return { x, y: y + Math.sin(t * 0.9) * S * 0.004, w: size, h: size }
}
/** 内容那块纸：避开小窗那一侧 / 那一头；没有真人（mg）时占满整张纸 */
function contentBox(W: number, H: number, land: boolean, corner: Corner, mg = false): Box {
  if (mg) return land ? { x: W * 0.07, y: H * 0.07, w: W * 0.86, h: H * 0.74 } : { x: W * 0.06, y: H * 0.1, w: W * 0.88, h: H * 0.64 }
  if (land) {
    const right = corner === 'br' || corner === 'tr'
    return right ? { x: W * 0.05, y: H * 0.07, w: W * 0.64, h: H * 0.75 } : { x: W * 0.31, y: H * 0.07, w: W * 0.64, h: H * 0.75 }
  }
  const top = corner === 'tr' || corner === 'tl'
  return top ? { x: W * 0.05, y: H * 0.32, w: W * 0.9, h: H * 0.44 } : { x: W * 0.05, y: H * 0.07, w: W * 0.9, h: H * 0.46 }
}
function subZoneOf(W: number, H: number, land: boolean, corner: Corner, board: number, mg = false): Box {
  if (!land) return { x: W * 0.06, y: H * 0.8, w: W * 0.88, h: H * 0.1 }
  if (mg) return { x: W * 0.1, y: H * 0.84, w: W * 0.8, h: H * 0.11 }
  const full = { x: W * 0.1, y: H * 0.84, w: W * 0.8, h: H * 0.11 }
  const right = corner === 'br' || corner === 'tr'
  const side = right ? { x: W * 0.05, y: H * 0.85, w: W * 0.64, h: H * 0.1 } : { x: W * 0.31, y: H * 0.85, w: W * 0.64, h: H * 0.1 }
  return lerpBox(full, side, board)
}

/**
 * 口播画进 rect：k = 变成小窗的进度（0 整帧原样 → 1 按脸取景），zoom > 1 往脸推近，rot 歪一点；r = 圆角（圆窗 = 半边长）。
 * 源区域在「整帧铺满」和「脸居中」之间插值，缩成小窗的整个过程画面不跳。返回推近后脸在画面上的位置（装饰用）。
 */
function hostDraw(c: CanvasRenderingContext2D, snap: HTMLCanvasElement | null, W: number, H: number, face: Box, rect: Box, r: number, k: number, zoom: number, rot: number, dx = 0, vb: Box = { x: 0, y: 0, w: W, h: H }): Box {
  if (!snap || rect.w < 2 || rect.h < 2) return face
  // vb = 口播画面在这一帧里实际占的那块（竖屏工程放横版素材时只有中间一条），只从这块里取
  const ar = rect.w / rect.h
  let fw = vb.w
  let fh = vb.w / ar
  if (fh > vb.h) {
    fh = vb.h
    fw = vb.h * ar
  }
  let ph = clamp(face.h / 0.42, face.h * 1.3, vb.h)
  let pw = ph * ar
  if (pw > vb.w) {
    pw = vb.w
    ph = pw / ar
  }
  const sw = lerp(fw, pw, k) / Math.max(1, zoom)
  const sh = lerp(fh, ph, k) / Math.max(1, zoom)
  const cx = face.x + face.w / 2
  const cy = face.y + face.h / 2
  const sx = clamp(cx - sw / 2, vb.x, vb.x + vb.w - sw)
  const sy = clamp(cy - sh * 0.42, vb.y, vb.y + vb.h - sh)
  c.save()
  if (rot) {
    c.translate(rect.x + rect.w / 2, rect.y + rect.h / 2)
    c.rotate(rot)
    c.translate(-(rect.x + rect.w / 2), -(rect.y + rect.h / 2))
  }
  rrPath(c, rect, r)
  c.clip()
  const over = rot ? 1.04 : 1
  const ox = (rect.w * (over - 1)) / 2
  const oy = (rect.h * (over - 1)) / 2
  c.drawImage(snap, sx, sy, sw, sh, rect.x - ox + dx, rect.y - oy, rect.w * over, rect.h * over)
  c.restore()
  const kx = rect.w / sw
  return { x: rect.x + (face.x - sx) * kx, y: rect.y + (face.y - sy) * kx, w: face.w * kx, h: face.h * kx }
}

/** 深色纸（蓝图 / 黑板 / 夜读本）：笔色换成浅色 */
function palFor(p: NotePal, bgId: string): NotePal {
  return notePalOn(p, bgId)
}

// ── 主画法 ───────────────────────────────────────────────────────────

const paintEr2s2: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const inSec = clamp(wnum(v, 'inSec', 0.55), 0.15, 2)
  const mg = boolParam(v, 'mg', false)
  const snap = mg ? null : tools.snapshot('er2s2', work)
  const face = faceRect(item, box, null)
  const rows = parseEr2s2([wstr(v, 'beats', ''), wstr(v, 'looks', '')].filter(Boolean).join('|'))
  const slotsOn = Array.from({ length: SLOTS }, (_, k) => !!wstr(v, slotKey(k), '').trim())
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const scenes = scenesOf(rows, dur, v, slotsOn, at, mg)
  const state = (key: 'bg' | 'sub' | 'win' | 'narr' | 'doodle', def: string): string => {
    const r = [...rows].reverse().find((x) => x.kind === 'state' && x.key === key && x.t <= t + 1e-6)
    return r && r.kind === 'state' ? r.look : def
  }
  const bgId = state('bg', wstr(v, 'bg', 'b01'))
  const pal = palFor(notePalOf(wstr(v, 'pal', 'classic')), bgId)
  const e: NE = { ctx, W, H, S, land, t, pal }
  const corner = (['br', 'bl', 'tr', 'tl'].includes(wstr(v, 'pip', 'br')) ? wstr(v, 'pip', 'br') : 'br') as Corner
  const win = noteWin(state('win', wstr(v, 'win', 'w01')))

  // 现在在哪一段内容里；口播缩成小窗的程度（前后紧挨着的两段之间不变回整屏）
  const ci = scenes.findIndex((s) => s.t <= t + 1e-6 && t < s.end + 1e-3)
  const cur = ci >= 0 ? (scenes[ci] as Scn) : null
  let board = 0
  let cAlpha = 0
  let cAge = 0
  let cLife = 1
  // 挨着的两段交叉淡化：新一段淡入的 XF 秒里旧的一段接着淡出，中间不闪一下空纸
  const XF = 0.28
  const span = (k: number): { c0: number; c1: number } => {
    const sc = scenes[k] as Scn
    const pa = k > 0 && Math.abs((scenes[k - 1] as Scn).end - sc.t) < 0.05
    const na = k + 1 < scenes.length && Math.abs((scenes[k + 1] as Scn).t - sc.end) < 0.05
    return { c0: sc.t + (pa ? 0 : inSec * 0.55), c1: sc.end - (na ? 0 : inSec * 0.7) }
  }
  let fadeOut: { s: Scn; a: number; age: number; life: number } | null = null
  if (cur) {
    const prev = scenes[ci - 1]
    const next = scenes[ci + 1]
    const prevAdj = !!prev && Math.abs(prev.end - cur.t) < 0.05
    const nextAdj = !!next && Math.abs(next.t - cur.end) < 0.05
    const kin = prevAdj ? 1 : easeInOut(prog(t, cur.t, inSec))
    const kout = nextAdj ? 0 : easeInOut(prog(t, cur.end - inSec, inSec))
    board = kin * (1 - kout)
    // 内容在口播让开一半以后进；挨着上一段时和它交叉淡化
    const { c0, c1 } = span(ci)
    cAge = t - c0
    cLife = Math.max(0.6, c1 - c0)
    cAlpha = prevAdj ? easeInOut(prog(t, c0, XF)) : clamp01(prog(t, c0, 0.12))
    if (!nextAdj) cAlpha *= 1 - easeInOut(prog(t, c1 - 0.05, 0.3))
    if (prevAdj && prev && t < c0 + XF) {
      const ps = span(ci - 1)
      fadeOut = { s: prev, a: 1 - easeInOut(prog(t, c0, XF)), age: t - ps.c0, life: Math.max(0.6, ps.c1 - ps.c0) }
    }
  }
  // 关键句推近：只在没有内容时
  const zRow = [...rows].reverse().find((r): r is Extract<Row, { kind: 'zoom' }> => r.kind === 'zoom' && r.t <= t + 1e-6)
  const zNext = zRow ? rows.find((r) => r.t > zRow.t + 1e-3 && r.kind !== 'state' && r.kind !== 'zoom')?.t ?? dur : dur
  const zEnd = zRow ? Math.min(zNext, zRow.t + wnum(v, 'zoomHold', 3)) : 0
  const zActive = !!zRow && t < zEnd && board < 0.01
  const zd = noteZoom(zRow?.look || wstr(v, 'zoom', 'z01'))
  const zAge = zRow ? t - zRow.t : 0
  const zLife = zRow ? Math.max(0.6, zEnd - zRow.t) : 1
  const zoom = zActive ? zd.zoom(zAge, zLife) : 1
  const zRot = zActive && zd.rot ? zd.rot(zAge, zLife) : 0
  const zShake = zActive && zd.shake && zAge < 0.4 ? Math.sin(zAge * 70) * S * 0.006 * (1 - zAge / 0.4) : 0

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'

  // ① 纸面（整屏口播时被盖住；缩成小窗 / 没有真人时露出来）
  drawNoteBg(e, bgId)

  // ② 主画面
  const full: Box = { x: 0, y: 0, w: W, h: H }
  const pip = pipBox(W, H, S, land, corner, t)
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  const subT = Math.max(0, wnum(v, '__subT', 0))
  const subD = Math.max(0.3, wnum(v, '__subD', 2))
  if (!mg) {
    // 竖屏工程放横版口播（画面只占中间一条）：平时口播是纸上一张 4:5 的大卡片（按脸取景），不硬拉满整屏（会糊）
    const band = !land && box.w > box.h * 1.15
    const home: Box = band ? { x: W * 0.05, y: H * 0.15, w: W * 0.9, h: W * 0.9 * 1.25 } : full
    const rect = lerpBox(home, pip, board)
    const r = band ? lerp(S * 0.035, win.shape === 'circle' ? rect.w / 2 : rect.w * win.r, board) : lerp(0, win.shape === 'circle' ? rect.w / 2 : rect.w * win.r, board)
    if (band && board < 0.98) {
      ctx.save()
      ctx.globalAlpha *= 1 - board
      shadowOn(ctx, S * 0.05, S * 0.018, 0.25)
      ctx.fillStyle = '#ffffff'
      rrPath(ctx, inset(rect, -S * 0.012), r + S * 0.012)
      ctx.fill()
      shadowOff(ctx)
      ctx.restore()
    }
    if (board > 0.02) win.under(e, rect, board)
    const f2 = hostDraw(ctx, snap, W, H, face, rect, r, band ? Math.max(board, 0.35) : board, zoom, zRot, zShake, band ? box : undefined)
    if (board > 0.02) win.over(e, rect, board, t)
    if (zActive && zd.deco) zd.deco(e, f2, zAge, zLife, zRow?.text ?? '')
  } else {
    paintMgStage(e, state('narr', wstr(v, 'narr', 'v01')), board, sub, subT, subD, zActive ? { zoom, rot: zRot, dx: zShake, deco: zd.deco, age: zAge, life: zLife, text: zRow?.text ?? '' } : null)
  }

  // ③ 内容 + 外沿的手绘装饰（挨着的上一段还在淡出时先画它）
  if (fadeOut && fadeOut.a > 0.003) {
    const fa = fadeOut.s.row.kind === 'title' ? inset(contentBox(W, H, land, corner, mg), -S * 0.01) : contentBox(W, H, land, corner, mg)
    ctx.save()
    ctx.globalAlpha *= fadeOut.a
    drawScene(e, fadeOut.s, inset(fa, Math.min(fa.w, fa.h) * 0.06), fadeOut.age, fadeOut.life, v, tools)
    ctx.restore()
  }
  if (cur && cAlpha > 0.003) {
    const area = cur.row.kind === 'title' ? inset(contentBox(W, H, land, corner, mg), -S * 0.01) : contentBox(W, H, land, corner, mg)
    const inner = inset(area, Math.min(area.w, area.h) * 0.06)
    ctx.save()
    ctx.globalAlpha *= cAlpha
    ctx.translate(0, (1 - cAlpha) * S * 0.015)
    drawScene(e, cur, inner, cAge, cLife, v, tools)
    ctx.restore()
    if (boolParam(v, 'doodles', true) && cAlpha > 0.05) {
      const forced = state('doodle', '')
      const ids = forced ? [forced, forced] : [NOTE_DOODLE_DESIGNS[(cur.idx * 2) % 12]?.id ?? 'h01', NOTE_DOODLE_DESIGNS[(cur.idx * 2 + 5) % 12]?.id ?? 'h02']
      const spots = doodleSpots(area, inner, mg ? { x: -W, y: -H, w: 1, h: 1 } : pip, cur.idx)
      spots.forEach((p, i) => {
        const d = noteDoodle(ids[i] ?? 'h01')
        if (!d) return
        ctx.save()
        ctx.globalAlpha *= cAlpha
        d.draw(e, p[0], p[1], S * 0.065, easeInOut(prog(cAge, 0.5 + i * 0.25, 0.5)), t, cur.idx * 7 + i)
        ctx.restore()
      })
    }
  }

  // ④ 字幕（整屏口播压在画面上；缩成小窗 / 纸面上用墨色；没有真人又没出内容时，这句已经写在纸中间了）
  if (sub) {
    const mgStage = mg ? 1 - board : 0
    const a = 1 - mgStage
    if (a > 0.02) {
      const zone = subZoneOf(W, H, land, corner, board, mg)
      const onPaper = mg || board > 0.5
      const over: 'paper' | 'video' = onPaper && !isDarkBg(bgId) ? 'paper' : 'video'
      const d = noteSub(state('sub', wstr(v, 'sub', 's01'))) ?? noteSub('s01')
      const sentIdx = Math.floor(t / Math.max(0.5, subD))
      ctx.save()
      ctx.globalAlpha *= a
      d?.draw(e, { raw: sub, t: subT, d: subD, zone, over, idx: sentIdx, size: clamp(wnum(v, 'subSize', 0.05), 0.02, 0.1) * S })
      ctx.restore()
    }
  }
  ctx.restore()
}

function drawScene(e: NE, s: Scn, box: Box, age: number, life: number, v: MotionValues, tools: Eb3Tools): void {
  const r = s.row
  if (r.kind === 'title') {
    const d = noteTitle(r.look || wstr(v, 'titleLook', 't02')) ?? noteTitle('t02')
    // 标题页的序号（t04 CHAPTER n、t09 圆圈序号）按「第几个标题页」数，不按第几段内容
    d?.draw(e, { text: r.text || wstr(v, 'title', ''), note: r.note || wstr(v, 'kicker', ''), age, life, box, idx: s.nth })
  } else if (r.kind === 'kw') {
    const d = noteKw(r.look || wstr(v, 'kw', 'k01')) ?? noteKw('k01')
    d?.draw(e, { text: r.text, note: r.note, age, life, box, idx: s.idx })
  } else if (r.kind === 'demo') {
    const d = noteDemo(r.look || wstr(v, 'demo', 'a01')) ?? noteDemo('a01')
    d?.draw(e, { title: r.title, note: r.note, items: r.items, age, life, box, idx: s.idx, picts: [] })
  } else if (r.kind === 'rec') {
    const picts = s.slots.map((k) => pictAt(tools, wstr(v, slotKey(k), ''))).filter((p): p is Pict => !!p)
    const d = noteRec(r.look || wstr(v, 'rec', 'r01')) ?? noteRec('r01')
    d?.draw(e, { picts, label: r.label, title: r.title, age, life, box, idx: s.idx })
  } else if (r.kind === 'mat') {
    const picts = s.slots.map((k) => pictAt(tools, wstr(v, slotKey(k), ''))).filter((p): p is Pict => !!p)
    const d = noteMat(r.look || wstr(v, r.multi ? 'multi' : 'mat', r.multi ? 'g01' : 'm01')) ?? noteMat(r.multi ? 'g01' : 'm01')
    d?.draw(e, { picts, label: r.label, age, life, box, idx: s.idx })
  } else {
    const find = r.kind === 'note' ? noteNote : r.kind === 'flow' ? noteFlow : noteData
    const def = r.kind === 'note' ? 'n01' : r.kind === 'flow' ? 'p01' : 'd01'
    const d = find(r.look || wstr(v, r.kind, def)) ?? find(def)
    d?.draw(e, { title: r.title, note: r.note, items: r.items, age, life, box, idx: s.idx })
  }
}

/** 装饰放在内容框和零件之间那一圈（四个角挑两个，避开小窗那个角） */
function doodleSpots(area: Box, inner: Box, pip: Box, idx: number): Array<[number, number]> {
  const gx = (inner.x - area.x) * 0.5
  const gy = (inner.y - area.y) * 0.5
  const cs: Array<[number, number]> = [
    [inner.x + inner.w + gx * 0.2, inner.y - gy * 0.2],
    [inner.x - gx * 0.2, inner.y + inner.h + gy * 0.2],
    [inner.x - gx * 0.2, inner.y - gy * 0.2],
    [inner.x + inner.w + gx * 0.2, inner.y + inner.h + gy * 0.2]
  ]
  const far = (p: [number, number]): boolean => p[0] < pip.x - pip.w * 0.15 || p[0] > pip.x + pip.w * 1.15 || p[1] < pip.y - pip.h * 0.15 || p[1] > pip.y + pip.h * 1.15
  const order = [0, 1, 2, 3].map((i) => cs[(i + idx) % 4] as [number, number]).filter(far)
  return order.slice(0, 2)
}

type ZoomArg = { zoom: number; rot: number; dx: number; deco?: (e: NE, face: Box, age: number, life: number, text: string) => void; age: number; life: number; text: string } | null

/**
 * 没有真人：两段 B-roll 之间的空档，当前这句话用句子版式（v01–v10）写在纸中间；出 B-roll 时句子淡掉（B-roll 占满整张纸，见 contentBox）。
 * 关键句时整张纸推近。
 */
function paintMgStage(e: NE, narrId: string, board: number, sub: string, subT: number, subD: number, z: ZoomArg): void {
  const { ctx: c, W, H, land } = e
  const narr = noteNarr(narrId)
  const stage: Box = land ? { x: W * 0.1, y: H * 0.14, w: W * 0.8, h: H * 0.66 } : { x: W * 0.07, y: H * 0.22, w: W * 0.86, h: H * 0.5 }
  c.save()
  if (z) {
    c.translate(W / 2, H / 2)
    c.rotate(z.rot)
    c.scale(z.zoom, z.zoom)
    c.translate(-W / 2 + z.dx, -H / 2)
  }
  if (sub && board < 0.98) {
    c.save()
    c.globalAlpha *= 1 - board
    const k = clamp01(subT / Math.max(0.5, subD))
    const n = Math.floor(e.t / Math.max(0.5, subD))
    narr.draw(e, stage, e.t, sub.replace(/\*\*/g, ''), k, n)
    c.restore()
  }
  if (z?.deco) z.deco(e, { x: stage.x + stage.w * 0.3, y: stage.y + stage.h * 0.25, w: stage.w * 0.4, h: stage.h * 0.5 }, z.age, z.life, z.text)
  c.restore()
}

export const ER2S2_PAINTERS: Record<string, Eb3Painter> = { [ID]: paintEr2s2 }

/** 效果面板缩略图：黄色横线本上一张便利贴 + 右下角一个圆形小窗 */
export function paintEr2s2Thumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (id !== ID) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const e: NE = { ctx, W, H, S, land: W > H, t: 0, pal: notePalOf('classic') }
  ctx.save()
  drawNoteBg(e, 'b01')
  sticky(ctx, { x: W * 0.12, y: H * 0.16, w: S * 0.5, h: S * 0.5 }, e.pal.note)
  hand(ctx, '便利签', W * 0.12 + S * 0.25, H * 0.16 + S * 0.25, { size: S * 0.12, color: '#26303f', align: 'center' })
  ctx.fillStyle = '#9fb3c8'
  ctx.beginPath()
  ctx.arc(W * 0.78, H * 0.7, S * 0.18, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = e.pal.ink
  ctx.lineWidth = Math.max(1.5, S * 0.012)
  ctx.beginPath()
  ctx.arc(W * 0.78, H * 0.7, S * 0.2, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
  return true
}
