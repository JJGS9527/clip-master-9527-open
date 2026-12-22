/**
 * 简约演示 风格4「霓光快剪」（fx-er1-s4）：快节奏、全程在动的口播。一条效果条盖住整段口播。
 *
 * 画面语言：
 * - 开场缩小入场：第一帧画面是放大的，很快缩回正常大小（带一点转角回正）；
 * - 镜头一直在动：慢慢的呼吸推拉 + 轻微平移；每条字幕出来轻轻一弹；讲到重点句 / 新章节推近，那句讲完慢慢退回原大小；
 * - 字幕：发光白字，重点词换成更大的发光黄字（hot 参数里的词 + 数字），逐字往上弹出来、落位时果冻一下；
 * - 视频钩子：开场那句话拆成上下两块，上块从上面掉下来、压在人身后（抠了像），下块从下面弹上来；12 种底（fxR4Parts.ts h01–h12）；
 * - 素材：1–4 张从上 / 从下弹进来，14 种排法（m01–m14），出素材时口播稍稍缩小、虚化压暗；
 * - 演示 MG：从主画面甩镜切到整屏的演示动画，讲完再甩回来；
 * - 转场：甩镜（横向动感模糊）、左右飞出飞入、人物从上面飞进来（背景先虚化，抠了像才有）、放大带抖动。
 *
 * 编排时间串 beats（「秒 内容」用 | 分隔）：
 * - `h05 上小字/上大字/下小字/下大字`   视频钩子（开场用；四段都可空）
 * - `z` / `z 3.5`                       重点句推近（不写秒数 = 推到这句讲完）
 * - `c 章节名`                          新章节（推近 + 左上角章节标签）
 * - `m04 @1+2 说明` / `m00 @+`         素材（1–4 张，编号 m01–m14；00 = 默认）
 * - `d @3 说明`                         演示 MG（整屏，甩镜切进切出）
 * - `x whip` / `x fly` / `x drop` / `x shake`   转场（甩镜 / 左右飞 / 人物从上飞入 / 放大抖动）
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import type { Eb3EffectDef, Eb3Painter, Eb3Tools } from './fxEb3'
import { B, I, R, Sel, T, faceRect, frameOf, isMatted, pictOf, sec, timeOf } from './fxWgKit'
import { mkCanvas } from './fxCleanKit'
import { backOut, bounceOut, c01, chunksOf, clamp, cleanCap, cubicIn, cubicInOut, cubicOut, expoOut, hash, lerp, prog, rgba, rrPath, type Box, type Pict } from './fxR3Kit'
import { HOOK_DESIGNS, MATS_DESIGNS, R4_KEYS, gFont, hookDesign, keyHex, layoutGlow, matsDesign, paintGlow, popJelly, type GLine } from './fxR4Parts'

const ID = 'fx-er1-s4'
const SLOTS = 8
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')
type Ctx = CanvasRenderingContext2D

const opts = (list: ReadonlyArray<{ id: string; name: string }>): Array<[string, string]> => list.map((d) => [d.id, `${d.id} ${d.name.split('（')[0]}`])
const TRANS: Array<[string, string]> = [
  ['whip', '甩镜'],
  ['fly', '左右飞出飞入'],
  ['drop', '人物从上飞入（背景虚化）'],
  ['shake', '放大抖动']
]

export const ER1S4_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: ID,
    name: '简约演示·霓光快剪（整片：开场缩小入场，全程推拉不停；发光字幕逐字往上弹、重点词大黄字；上下两块的视频钩子；素材从上下弹入；甩镜 / 飞出 / 人物飞入 / 放大抖动转场；重点句推近；演示 MG 甩进整屏）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('beats', '编排（「秒 内容」| 分隔）：h05 上小/上大/下小/下大 钩子；m04 @1+2 说明 素材；d @3 说明 演示 MG；c 章节名', ''),
      T('overlays', '叠加（「秒 z」推近重点句 / 「秒 z 3.5」推近 3.5 秒 / 「秒 x whip|fly|drop|shake」转场）', ''),
      T('hot', '重点词（顿号分隔：字幕里出现就换成大黄字；数字自动算重点）', ''),
      T('sents', '每句开头的秒数（| 分隔，工具按转写自动填；重点句推近到这句讲完）', ''),
      T('title', '没写钩子字时用的标题', ''),
      Sel('key', '重点词颜色', 'look', 'yellow', R4_KEYS.map(([id, n]) => [id, n])),
      Sel('hook', '钩子样式（默认）', 'look', 'h01', opts(HOOK_DESIGNS)),
      Sel('mat', '素材入场（默认）', 'look', 'm01', opts(MATS_DESIGNS)),
      Sel('trans', '没写转场名时用', 'look', 'whip', TRANS),
      R('glow', '发光强度', 'look', 0, 1.6, 0.01, 1),
      R('subSize', '字幕大小', 'look', 0.6, 1.6, 0.01, 1),
      R('energy', '动感（镜头呼吸推拉 / 字幕弹镜头的幅度）', 'anim', 0, 1.5, 0.01, 1),
      R('zoom', '重点句推近多少', 'anim', 0, 0.4, 0.005, 0.16),
      R('intro', '开场从多大缩回来（1 = 不缩）', 'anim', 1, 2.5, 0.01, 1.55),
      sec(R('inSec', '开场缩小用多久', 'anim', 0.1, 2, 0.01, 0.75)),
      sec(R('hookHold', '钩子停多久', 'anim', 1, 8, 0.1, 3)),
      sec(R('matHold', '一组素材最多停多久', 'anim', 1, 15, 0.1, 3.4)),
      sec(R('demoHold', '演示 MG 最多停多久', 'anim', 1, 30, 0.1, 6)),
      B('subs', '字幕画进版面（收时间线上的字幕）', 'look', true),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（按出现先后，配 m / d 行）`))
    ]
  }
]
export const ER1S4_IDS: ReadonlySet<string> = new Set([ID])

// ── 编排 ─────────────────────────────────────────────────────────────

type Row =
  | { t: number; kind: 'hook'; look: string; parts: string[] }
  | { t: number; kind: 'focus'; sec: number }
  | { t: number; kind: 'chapter'; text: string }
  | { t: number; kind: 'mat'; look: string; nums: number[]; multi: boolean; label: string }
  | { t: number; kind: 'demo'; nums: number[]; label: string }
  | { t: number; kind: 'trans'; look: string }

const numsOf = (s: string): number[] =>
  (/@\s*([\d+\s]*)/.exec(s)?.[1] ?? '')
    .split('+')
    .map((x) => parseInt(x, 10))
    .filter((x) => Number.isFinite(x) && x > 0)

export function parseEr1s4(raw: string): Row[] {
  const out: Row[] = []
  for (const part of raw.split('|')) {
    const m = /^\s*(\d+(?:\.\d+)?)\s*(.*)$/.exec(part)
    if (!m) continue
    const t = parseFloat(m[1] as string)
    const body = (m[2] as string).trim()
    if (!body) continue
    let x: RegExpExecArray | null
    if ((x = /^h(\d{2})\s*(.*)$/i.exec(body))) out.push({ t, kind: 'hook', look: x[1] === '00' ? '' : `h${x[1]}`, parts: (x[2] as string).split('/').map((s) => s.trim()) })
    else if ((x = /^z(?:\s+(\d+(?:\.\d+)?))?\s*$/i.exec(body))) out.push({ t, kind: 'focus', sec: x[1] ? parseFloat(x[1]) : 0 })
    else if ((x = /^c\s+(.+)$/i.exec(body))) out.push({ t, kind: 'chapter', text: (x[1] as string).trim() })
    else if ((x = /^x\s*(\w*)\s*$/i.exec(body))) out.push({ t, kind: 'trans', look: ((x[1] as string) || '').toLowerCase() })
    else if ((x = /^d\s*(@.*)$/i.exec(body))) out.push({ t, kind: 'demo', nums: numsOf(x[1] as string), label: (x[1] as string).replace(/@[\d+\s]*/, '').trim() })
    else if ((x = /^m(\d{2})?\s*(@.*)$/i.exec(body))) {
      const rest = x[2] as string
      const nums = numsOf(rest)
      out.push({ t, kind: 'mat', look: x[1] && x[1] !== '00' ? `m${x[1]}` : '', nums, multi: nums.length > 1 || /@\s*\+/.test(rest), label: rest.replace(/@[\d+\s]*\+?/, '').trim() })
    }
  }
  return out.sort((a, b) => a.t - b.t)
}

type Scene = { row: Extract<Row, { kind: 'mat' | 'demo' }>; t: number; end: number; slots: number[] }

/** 素材 / 演示：一次一组；素材位按编号或按时间收（__materialAt） */
function scenesOf(rows: Row[], dur: number, v: MotionValues, slotsOn: boolean[], at: number[]): Scene[] {
  const matHold = clamp(wnum(v, 'matHold', 3.4), 0.8, 30)
  const demoHold = clamp(wnum(v, 'demoHold', 6), 0.8, 60)
  const list = rows.filter((r): r is Scene['row'] => r.kind === 'mat' || r.kind === 'demo')
  const used = new Set<number>()
  // 转场是剪辑点：素材 / 演示最晚停到下一个转场（不然转场被整屏素材盖住看不见）
  const cuts = rows.filter((r) => r.kind === 'trans').map((r) => r.t)
  return list.map((r, i) => {
    const nextCut = cuts.find((c) => c > r.t + 0.6) ?? dur
    const next = Math.min(list[i + 1]?.t ?? dur, nextCut - 0.05)
    let slots: number[] = r.nums.map((n) => n - 1).filter((k) => k >= 0 && k < SLOTS && slotsOn[k])
    if (!slots.length) {
      slots = at.map((s, k) => ({ s, k })).filter((x) => slotsOn[x.k] && Number.isFinite(x.s) && Math.abs(x.s - r.t) <= 0.8 && !used.has(x.k)).map((x) => x.k)
      if (!slots.length) {
        const k = slotsOn.findIndex((on, kk) => on && !used.has(kk))
        if (k >= 0) slots = [k]
      }
    }
    slots = slots.slice(0, r.kind === 'mat' && r.multi ? 4 : 1)
    slots.forEach((k) => used.add(k))
    return { row: r, t: r.t, end: Math.min(next, r.t + (r.kind === 'demo' ? demoHold : matHold), dur), slots }
  })
}

// ── 画面缓存 ─────────────────────────────────────────────────────────

const lastFrame = new Map<string, HTMLCanvasElement>()
function pictAt(tools: Eb3Tools, path: string): Pict | null {
  if (!path) return null
  const live = pictOf(tools.image(path) ?? null)
  if (live) {
    const s = Math.min(1, 1280 / Math.max(live.iw, live.ih))
    let cv = lastFrame.get(path) ?? null
    if (!cv) {
      cv = mkCanvas(live.iw * s, live.ih * s)
      if (cv) {
        if (lastFrame.size > 24) lastFrame.clear()
        lastFrame.set(path, cv)
      }
    }
    if (cv) {
      cv.width = Math.max(2, Math.round(live.iw * s))
      cv.height = Math.max(2, Math.round(live.ih * s))
      cv.getContext('2d')?.drawImage(live.img, 0, 0, cv.width, cv.height)
    }
    return live
  }
  const hit = lastFrame.get(path)
  return hit ? { img: hit, iw: hit.width, ih: hit.height } : null
}

const pool = new Map<string, HTMLCanvasElement>()
function scratch(name: string, w: number, h: number): { cv: HTMLCanvasElement; g: Ctx } | null {
  let cv = pool.get(name) ?? null
  if (!cv) {
    cv = mkCanvas(w, h)
    if (!cv) return null
    pool.set(name, cv)
  }
  if (cv.width !== Math.round(w) || cv.height !== Math.round(h)) {
    cv.width = Math.max(1, Math.round(w))
    cv.height = Math.max(1, Math.round(h))
  }
  const g = cv.getContext('2d')
  if (!g) return null
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.filter = 'none'
  g.clearRect(0, 0, cv.width, cv.height)
  return { cv, g }
}

/** 便宜的大虚化：先缩到 1/6 再模糊再放大（转场背景、素材时的口播用） */
function blurredOf(img: CanvasImageSource, W: number, H: number, px: number, name: string): HTMLCanvasElement | null {
  const s = scratch(name, Math.max(2, W / 6), Math.max(2, H / 6))
  if (!s) return null
  s.g.filter = `blur(${Math.max(0.5, px / 6).toFixed(1)}px)`
  s.g.drawImage(img, -2, -2, s.cv.width + 4, s.cv.height + 4)
  s.g.filter = 'none'
  return s.cv
}

function coverAll(g: Ctx, p: Pict, W: number, H: number, z: number): void {
  const s = Math.max(W / p.iw, H / p.ih) * z
  g.drawImage(p.img, (W - p.iw * s) / 2, (H - p.ih * s) / 2, p.iw * s, p.ih * s)
}

// ── 字幕：重点词 → 大黄字 ───────────────────────────────────────────

const NUM_RE = /\d+(?:\.\d+)?\s*(?:%|％|万|千|百|亿|倍|个|种|步|点|年|天|岁|块|元|分钟|秒|小时|次|件)?/

function capLines(text0: string, hot: string[], S: number, scale: number, land: boolean): GLine[] {
  const text = cleanCap(text0)
  if (!text) return []
  const big = S * (land ? 0.11 : 0.13) * scale
  const small = big * 0.5
  let hit = ''
  let at = -1
  for (const w of hot) {
    const i = text.indexOf(w)
    if (w && i >= 0 && w.length > hit.length) {
      hit = w
      at = i
    }
  }
  if (!hit) {
    const m = NUM_RE.exec(text)
    if (m && m[0].trim()) {
      hit = m[0].trim()
      at = text.indexOf(hit)
    }
  }
  if (hit && at >= 0) {
    const pre = text.slice(0, at).trim()
    const post = text.slice(at + hit.length).trim()
    return [...(pre ? [{ text: pre, size: small, key: false }] : []), { text: hit, size: big, key: true }, ...(post ? [{ text: post, size: small, key: false }] : [])]
  }
  const n = Array.from(text).length
  const mid = S * (land ? 0.065 : 0.078) * scale
  return (n > (land ? 14 : 9) ? chunksOf(text, 2) : [text]).map((s) => ({ text: s, size: mid, key: false }))
}

// ── 主画法 ───────────────────────────────────────────────────────────

const paintEr1s4: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const key = keyHex(wstr(v, 'key', 'yellow'))
  const glow = clamp(wnum(v, 'glow', 1), 0, 2)
  const energy = clamp(wnum(v, 'energy', 1), 0, 2)
  const matted = isMatted(work, ctx, box, item)
  const snap = tools.snapshot('er1s4', work)
  if (!snap) return
  const origTok = wstr(v, '__orig', '')
  const orig = matted && origTok ? pictOf(tools.image(origTok) ?? null) : null
  const face = faceRect(item, box, matted ? snap : null)
  const fcx = face.x + face.w / 2
  const fcy = face.y + face.h / 2
  const seed = Math.floor(t * 30)

  const rows = parseEr1s4([wstr(v, 'beats', ''), wstr(v, 'overlays', '')].filter(Boolean).join('|'))
  const slotsOn = Array.from({ length: SLOTS }, (_, k) => !!wstr(v, slotKey(k), '').trim())
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const scenes = scenesOf(rows, dur, v, slotsOn, at)
  const cur = [...scenes].reverse().find((s) => s.t <= t + 1e-6 && t < s.end + 1e-3) ?? null
  const sents = wstr(v, 'sents', '')
    .split('|')
    .map((s) => parseFloat(s))
    .filter((x) => Number.isFinite(x))
    .sort((a, b) => a - b)
  const sentIdx = sents.length ? Math.max(0, sents.filter((s) => s <= t + 1e-6).length - 1) : Math.floor(t / 4)
  const sentStart = sents.length ? (sents[sentIdx] ?? 0) : sentIdx * 4

  // ① 镜头：开场缩小入场 + 一直在呼吸推拉 + 重点句推近 + 字幕弹一下
  const inSec = clamp(wnum(v, 'inSec', 0.75), 0.05, 3)
  const introFrom = clamp(wnum(v, 'intro', 1.55), 1, 3)
  const ki = inSec > 0.15 ? expoOut(c01(t / inSec)) : 1
  let zoom = lerp(introFrom, 1, ki)
  let rot = (1 - ki) * 0.05
  zoom *= 1 + energy * (0.025 + 0.018 * Math.sin(t * 0.55) + 0.012 * cubicInOut(c01((t - sentStart) / 4)))
  let panX = Math.sin(t * 0.33) * S * 0.008 * energy
  let panY = Math.sin(t * 0.27 + 1.1) * S * 0.006 * energy
  const zoomAmt = clamp(wnum(v, 'zoom', 0.16), 0, 0.6)
  let zf = 0
  for (const r of rows) {
    if (r.kind !== 'focus' && r.kind !== 'chapter') continue
    if (t < r.t) continue
    const end = r.kind === 'focus' && r.sec > 0 ? r.t + r.sec : (sents.find((s) => s > r.t + 0.6) ?? r.t + 3.5)
    if (t > end + 1.8) continue
    zf = Math.max(zf, cubicOut(prog(t, r.t, 0.45)) * (1 - cubicInOut(prog(t, end, 1.6))))
  }
  zoom *= 1 + zoomAmt * zf
  const subT = Math.max(0, wnum(v, '__subT', 9))
  zoom *= 1 + energy * 0.014 * Math.sin(c01(subT / 0.28) * Math.PI)

  // 素材 / 演示在场时口播：稍稍缩小 + 虚化压暗（让素材跳出来）
  let wMat = 0
  let wDemo = 0
  let demoX = 0
  if (cur) {
    const age = t - cur.t
    const span = cur.end - cur.t
    if (cur.row.kind === 'mat') wMat = Math.min(cubicOut(c01(age / 0.4)), 1 - cubicInOut(prog(age, span - 0.35, 0.35)))
    else {
      const inK = cubicInOut(c01(age / 0.45))
      const outK = cubicInOut(prog(age, span - 0.45, 0.45))
      wDemo = Math.min(inK, 1 - outK)
      // 甩进：主画面往左甩出去、演示从右边甩进来；甩出反过来
      demoX = outK > 0 ? -W * outK : W * (1 - inK)
      panX += outK > 0 ? W * (1 - outK) : -W * inK
    }
  }
  zoom *= 1 - 0.05 * wMat

  // ② 转场
  let smear = 0
  let flyCard = 0
  let bgBlur = 0
  let personDy = 0
  let flash = 0
  let shake = 0
  const defTrans = wstr(v, 'trans', 'whip')
  rows.forEach((r, idx) => {
    if (r.kind !== 'trans') return
    const look = ['whip', 'fly', 'drop', 'shake'].includes(r.look) ? r.look : defTrans
    const dir = idx % 2 ? 1 : -1
    const dt = t - r.t
    if (look === 'whip' && Math.abs(dt) < 0.22) {
      const p = dt / 0.22
      panX += p < 0 ? dir * W * 1.05 * cubicIn(p + 1) : -dir * W * 1.05 * (1 - cubicOut(p))
      smear = Math.max(smear, Math.cos(p * Math.PI * 0.5)) * dir
    } else if (look === 'fly' && Math.abs(dt) < 0.36) {
      const p = dt / 0.36
      const a = p < 0 ? cubicIn(p + 1) : 1 - cubicOut(p)
      panX += (p < 0 ? dir : -dir) * W * 1.08 * a
      zoom *= 1 - 0.2 * a
      rot += (p < 0 ? dir : -dir) * 0.09 * a
      flyCard = Math.max(flyCard, c01(a * 3))
    } else if (look === 'drop' && dt > -0.32 && dt < 0.62) {
      bgBlur = Math.max(bgBlur, Math.sin(c01((dt + 0.32) / 0.94) * Math.PI))
      // 上一段的人往下掉出去，下一段的人从上面飞进来（一路往下，动作连贯）
      if (dt < 0) personDy = H * cubicIn(c01((dt + 0.32) / 0.32))
      else personDy = -H * (1 - bounceOut(c01(dt / 0.5)))
      if (!matted) flyCard = Math.max(flyCard, c01(bgBlur * 3))
    } else if (look === 'shake' && dt > -0.12 && dt < 0.6) {
      const up = backOut(c01((dt + 0.12) / 0.14), 2)
      const down = cubicInOut(c01((dt - 0.05) / 0.5))
      zoom *= 1 + 0.26 * up * (1 - down)
      shake = Math.max(shake, 1 - c01((dt + 0.05) / 0.6))
      flash = Math.max(flash, 1 - c01((dt + 0.02) / 0.16))
    }
  })
  if (shake > 0) {
    panX += (hash(seed * 1.7) - 0.5) * S * 0.04 * shake
    panY += (hash(seed * 2.3 + 1) - 0.5) * S * 0.04 * shake
    rot += (hash(seed * 3.1 + 2) - 0.5) * 0.03 * shake
  }

  const cam = (g: Ctx, z: number, dy = 0): void => {
    g.translate(fcx + panX, fcy + panY + dy)
    g.rotate(rot)
    g.scale(z, z)
    g.translate(-fcx, -fcy)
  }

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.fillStyle = '#0c0d11'
  ctx.fillRect(0, 0, W, H)

  // ③ 背后垫一层虚化的大图（画面缩小 / 飞走 / 甩镜时露出来，不留黑边）
  const bgSrc: CanvasImageSource | null = matted ? (orig?.img ?? null) : snap
  const needBack = zoom < 1.02 || Math.abs(panX) > 2 || flyCard > 0 || bgBlur > 0 || wMat > 0
  if (needBack && bgSrc) {
    const bl = blurredOf(bgSrc, W, H, S * 0.06, 'er1s4-back')
    if (bl) {
      ctx.save()
      ctx.filter = 'brightness(0.55)'
      ctx.drawImage(bl, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1)
      ctx.restore()
    }
  }

  // ④ 口播（抠了像：背景层 → 钩子上块 → 人；没抠像：整幅）
  const hookRow = [...rows].reverse().find((r): r is Extract<Row, { kind: 'hook' }> => r.kind === 'hook' && r.t <= t + 1e-6 && t < r.t + clamp(wnum(v, 'hookHold', 3), 0.8, 20))
  const hookEnd = hookRow ? hookRow.t + clamp(wnum(v, 'hookHold', 3), 0.8, 20) : 0
  const hParts = hookRow ? hookRow.parts : []
  const topText = { small: hParts[0] ?? '', big: hParts[1] || (hookRow && !hParts.join('') ? wstr(v, 'title', '') : '') }
  const botText = { small: hParts[2] ?? '', big: hParts[3] ?? '' }
  const hDesign = hookDesign(hookRow?.look || wstr(v, 'hook', 'h01'))
  const hookZone = (part: 'top' | 'bot'): Box => {
    if (land) return part === 'top' ? { x: W * 0.18, y: H * 0.06, w: W * 0.64, h: H * 0.26 } : { x: W * 0.18, y: H * 0.66, w: W * 0.64, h: H * 0.26 }
    if (part === 'bot') return { x: W * 0.05, y: H * 0.64, w: W * 0.9, h: H * 0.2 }
    // 上块：抠了像就压在头顶后面（头挡住字的下半截）；没抠像放在头顶上面
    // 抠像：字的中心在头顶稍上（大字的下沿压进头发里一截，字还读得出来）
    const cy = matted ? clamp(face.y - face.h * 0.5, H * 0.11, H * 0.32) : clamp(face.y - face.h * 0.75, H * 0.11, H * 0.3)
    return { x: W * 0.05, y: cy - H * 0.09, w: W * 0.9, h: H * 0.18 }
  }
  const drawHook = (part: 'top' | 'bot'): void => {
    if (!hookRow) return
    const text = part === 'top' ? topText : botText
    if (!text.small && !text.big) return
    const k = (t - hookRow.t - (part === 'top' ? 0.12 + inSec * 0.4 : 0.32 + inSec * 0.4)) / 0.55
    const o = prog(t, hookEnd - 0.35, 0.35)
    hDesign.draw(ctx, { part, text, k, o, zone: hookZone(part), t, key, glow, S })
  }
  const hostFilter = (extra = ''): string => {
    const b = wMat * S * 0.012 + bgBlur * S * 0.03
    const dark = wMat * 0.3
    return `${b > 0.5 ? `blur(${b.toFixed(1)}px) ` : ''}${dark > 0.01 ? `brightness(${(1 - dark).toFixed(3)}) ` : ''}${extra}`.trim() || 'none'
  }
  const drawHost = (alpha: number, dx: number): void => {
    if (wDemo >= 0.999) return
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(dx, 0)
    if (flyCard > 0) {
      // 飞行中的画面是一张带圆角和投影的卡
      ctx.save()
      cam(ctx, zoom, personDy)
      ctx.shadowColor = 'rgba(0,0,0,0.6)'
      ctx.shadowBlur = S * 0.05
      rrPath(ctx, { x: 0, y: 0, w: W, h: H }, S * 0.05 * flyCard / Math.max(0.5, zoom))
      ctx.fillStyle = '#000'
      ctx.fill()
      ctx.clip()
      if (matted && orig) ctx.drawImage(orig.img, box.x, box.y, box.w, box.h)
      ctx.drawImage(snap, 0, 0)
      ctx.restore()
    } else if (matted) {
      ctx.save()
      cam(ctx, zoom)
      ctx.filter = hostFilter()
      if (orig) ctx.drawImage(orig.img, box.x, box.y, box.w, box.h)
      else {
        const g = ctx.createRadialGradient(fcx, fcy, 0, fcx, fcy, Math.max(W, H))
        g.addColorStop(0, '#2b2d38')
        g.addColorStop(1, '#0c0d11')
        ctx.fillStyle = g
        ctx.fillRect(-W, -H, W * 3, H * 3)
      }
      ctx.restore()
      if (alpha >= 0.99) drawHook('top')
      // 人在飞的时候：人像层底边（画面下沿切开的那一刀）渐隐，不露一条硬边
      let person: CanvasImageSource = snap
      if (Math.abs(personDy) > 1) {
        const fade = scratch('er1s4-person', W, H)
        if (fade) {
          fade.g.drawImage(snap, 0, 0)
          fade.g.globalCompositeOperation = 'destination-out'
          const g = fade.g.createLinearGradient(0, H * 0.82, 0, H)
          g.addColorStop(0, 'rgba(0,0,0,0)')
          g.addColorStop(1, 'rgba(0,0,0,1)')
          fade.g.fillStyle = g
          fade.g.fillRect(0, H * 0.82, W, H * 0.18)
          person = fade.cv
        }
      }
      ctx.save()
      cam(ctx, zoom, personDy)
      ctx.filter = wMat > 0.01 ? hostFilter() : 'none'
      ctx.drawImage(person, 0, 0)
      ctx.restore()
    } else {
      ctx.save()
      cam(ctx, zoom, personDy)
      ctx.filter = hostFilter()
      ctx.drawImage(snap, 0, 0)
      ctx.restore()
    }
    ctx.restore()
  }
  if (Math.abs(smear) > 0.02) {
    // 甩镜：几份错开的画面叠出横向动感模糊
    const n = 6
    for (let i = n - 1; i >= 0; i -= 1) drawHost(i === 0 ? 1 : 0.22, smear * W * 0.05 * i)
  } else drawHost(1, 0)
  if (!matted) drawHook('top')

  // ⑤ 演示 MG（整屏）
  if (cur && cur.row.kind === 'demo') {
    const p = pictAt(tools, wstr(v, slotKey(cur.slots[0] ?? 0), ''))
    if (p && wDemo > 0.001) {
      ctx.save()
      ctx.translate(demoX, 0)
      ctx.fillStyle = '#0c0d11'
      ctx.fillRect(0, 0, W, H)
      coverAll(ctx, p, W, H, 1.02 + 0.04 * c01((t - cur.t) / Math.max(1, cur.end - cur.t)))
      ctx.restore()
      if (cur.row.label) chip(ctx, cur.row.label, S * 0.05 + demoX, S * 0.06, S, key, c01((t - cur.t - 0.4) / 0.3))
    }
  }

  // ⑥ 素材（从上 / 从下弹进来）
  if (cur && cur.row.kind === 'mat') {
    const picts = cur.slots.map((k) => pictAt(tools, wstr(v, slotKey(k), '')))
    // 卡片会转角度、会冲过头：区域四周留一圈，不出画
    const zone: Box = land ? { x: W * 0.12, y: H * 0.12, w: W * 0.76, h: H * 0.56 } : { x: W * 0.1, y: H * 0.15, w: W * 0.8, h: H * 0.42 }
    const age = t - cur.t
    const o = prog(age, cur.end - cur.t - 0.32, 0.32)
    matsDesign(cur.row.look || wstr(v, 'mat', 'm01')).draw(ctx, { picts: picts.length ? picts : [null], age, o, zone, t, key, S })
    if (cur.row.label) chip(ctx, cur.row.label, zone.x, zone.y + zone.h + S * 0.02, S, key, c01((age - 0.5) / 0.3) * (1 - o))
  }

  // ⑦ 钩子下块
  drawHook('bot')

  // ⑧ 章节标签（左上角滑进来）
  for (const r of rows) {
    if (r.kind !== 'chapter' || t < r.t || t > r.t + 2.6) continue
    const k = c01((t - r.t) / 0.45)
    const o = prog(t, r.t + 2.2, 0.4)
    const n = rows.filter((x) => x.kind === 'chapter' && x.t <= r.t).length
    ctx.save()
    ctx.globalAlpha = 1 - o
    ctx.translate(-(1 - backOut(k, 1.4)) * W * 0.6, 0)
    const lay = layoutGlow(
      ctx,
      [
        { text: `PART ${String(n).padStart(2, '0')}`, size: S * 0.032, key: true },
        { text: r.text, size: S * 0.07, key: false }
      ],
      W * 0.5,
      land ? H * 0.16 : H * 0.12,
      W * 0.84,
      0.15
    )
    paintGlow(ctx, lay.glyphs, key, glow, (g, nn) => popJelly((k * 1.5 - (g.gi / Math.max(1, nn)) * 0.5) / 0.6, g.line.size))
    const lw = lay.box.w * cubicOut(c01(k * 1.3 - 0.2))
    ctx.shadowColor = rgba(key, 1)
    ctx.shadowBlur = S * 0.02
    ctx.fillStyle = key
    ctx.fillRect(W / 2 - lw / 2, lay.box.y + lay.box.h + S * 0.015, lw, Math.max(2, S * 0.004))
    ctx.restore()
  }

  // ⑨ 字幕（钩子在的时候不出，钩子就是这句话）
  const sub = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim() : ''
  const hookOn = hookRow ? t < hookEnd - 0.2 : false
  if (sub && !hookOn) {
    const hot = wstr(v, 'hot', '')
      .split(/[、,，|/\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const subD = Math.max(0.3, wnum(v, '__subD', 2))
    const lines = capLines(sub, hot, S, clamp(wnum(v, 'subSize', 1), 0.4, 2), land)
    const cy = land ? H * 0.8 : wMat > 0.5 ? H * 0.74 : H * 0.71
    const lay = layoutGlow(ctx, lines, W / 2, cy, W * (land ? 0.8 : 0.9), 0.02)
    const n = Math.max(1, lay.glyphs.length)
    const stagger = Math.min(0.045, 0.42 / n)
    const out = c01((subT - (subD - 0.12)) / 0.12)
    ctx.save()
    ctx.globalAlpha = 1 - out
    ctx.translate(0, -out * S * 0.02)
    paintGlow(ctx, lay.glyphs, key, glow, (g) => popJelly((subT - g.gi * stagger) / 0.3, g.line.size))
    ctx.restore()
  }

  // ⑩ 闪白
  if (flash > 0) {
    ctx.fillStyle = rgba('#ffffff', flash * 0.45)
    ctx.fillRect(0, 0, W, H)
  }
  ctx.restore()
}

/** 小标签（暗底胶囊 + 主色点 + 白字） */
function chip(ctx: Ctx, text: string, x: number, y: number, S: number, key: string, k: number): void {
  if (k <= 0 || !text) return
  const h = S * 0.05
  ctx.save()
  ctx.font = gFont(h * 0.5)
  const w = ctx.measureText(text).width + h * 1.3
  ctx.globalAlpha *= c01(k)
  ctx.translate(0, (1 - backOut(c01(k), 2)) * h)
  rrPath(ctx, { x, y, w, h }, h / 2)
  ctx.fillStyle = 'rgba(10,10,16,0.7)'
  ctx.fill()
  ctx.fillStyle = key
  ctx.shadowColor = rgba(key, 1)
  ctx.shadowBlur = h * 0.4
  ctx.beginPath()
  ctx.arc(x + h * 0.42, y + h / 2, h * 0.13, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + h * 0.75, y + h / 2)
  ctx.restore()
}

export const ER1S4_PAINTERS: Record<string, Eb3Painter> = { [ID]: paintEr1s4 }

/** 效果面板缩略图：深色画面 + 发光大黄字 */
export function paintEr1s4Thumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (id !== ID) return false
  const S = Math.min(width, height)
  ctx.save()
  const g = ctx.createLinearGradient(0, 0, 0, height)
  g.addColorStop(0, '#2a2c38')
  g.addColorStop(1, '#0c0d11')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  ctx.beginPath()
  ctx.ellipse(width / 2, height * 0.62, S * 0.22, S * 0.3, 0, 0, Math.PI * 2)
  ctx.fill()
  const lay = layoutGlow(
    ctx,
    [
      { text: 'we have', size: S * 0.1, key: false },
      { text: '霓光快剪', size: S * 0.2, key: true }
    ],
    width / 2,
    height * 0.5,
    width * 0.9
  )
  paintGlow(ctx, lay.glyphs, '#ffe14d', 1)
  ctx.restore()
  return true
}
