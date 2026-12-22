/**
 * 视频效果「多层版式」第十一批：第十四种剪辑风格「点开文件夹」（fx-eb3-folder）。
 *
 * 照一张毕业展海报提炼：浅灰的纸上排满一格格半透明的浅蓝文件夹图标，中间一个文件夹是实心的蓝，旁边停着一个鼠标箭头。
 * （海报上的字不要。）
 *
 * 整条片子是一只鼠标在点文件夹：
 * - 光标是**正着的箭头**（尖朝上 = 前面），光标后面（尾巴那边 = 下面）是**圆形的主画面**，跟着光标走；
 * - 每点一下文件夹，文件夹上方（光标前面）弹出一个鲜红的字（关键词 / 重点词，偶尔一句话），像游戏里点出来的金币：
 *   弹上去、飘一下、缩小消失；连着点就连着弹；
 * - 连着点的那一串有时会「出 bug」：字一个比一个大 / 圆形主画面一下比一下大 / 字大小乱跳（按概率随机，seed 定死）；
 * - 素材 / MG 动画也是点出来的，但大小固定、不出 bug；有时一下点出好几张（像 bug 一样一下弹出一堆）；
 * - 字幕嵌在文件夹格子的空隙里：一句拆成两三段错开放（左边中间一段、右边中上一段），每段从上面滑下来带一点回弹；
 *   素材在的时候字幕挪到素材框上面，原来嵌字幕的地方空着；
 * - 光标挪到偏上 / 偏下的文件夹时，圆形主画面会被裁掉：这时前后交换（光标后面是素材，光标前面是主画面）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { paintSpeaker } from './hostFraming'
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import { easeBack, easeInOut, easeOut, type Eb3EffectDef, type Eb3Painter } from './fxEb3'
import { rand } from './fxEb3c'
import { trySubFx } from './fxEb3Subs'
import { B, C, I, R, T, clamp, clamp01, faceRect, frameOf, hash, pictOf, sec, setFont, timeOf, type Box, type Ctx, type FxItem, type Pict } from './fxWgKit'

const RED = '#ff1e1e'

export const EB3K_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-folder',
    name: '点开文件夹（整片：文件夹格子 + 正箭头光标点文件夹弹出红字 / 素材，光标后面是圆形主画面，字幕嵌在格子里）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T(
        'clicks',
        '点击表（「秒 内容」用 | 分隔；内容：文字 = 弹出这个字 / @ = 弹出一张素材 / @3 = 一下弹出 3 张 / go 列,行 = 光标挪到那个文件夹（后面加 ! 强制前后交换）；#标题/一行/一行 = 弹出一个系统小窗、%93%/说明 = 弹出一个进度条窗）',
        '0.3 豆沙色|0.6 豆沙色|0.9 豆沙色|1.6 @|3 go 1,5|3.4 黄皮必看'
      ),
      R('cols', '每行几个文件夹', 'look', 3, 9, 1, 5),
      T('start', '光标一开始在哪个文件夹（列,行，从 0 数）', '2,3'),
      R('circle', '圆形主画面半径（占画面宽）', 'transform', 0.15, 0.45, 0.005, 0.3),
      R('bugGrow', '连点时字一个比一个大的概率', 'anim', 0, 1, 0.01, 0.35),
      R('bugCircle', '连点时圆形主画面一下比一下大的概率', 'anim', 0, 1, 0.01, 0.3),
      R('bugSize', '连点时字大小乱跳的概率', 'anim', 0, 1, 0.01, 0.2),
      R('seed', '随机种子（换一个数，出 bug 的那几串就换）', 'anim', 0, 999, 1, 7),
      C('color', '弹出来的字的颜色', RED),
      B('subs', '字幕嵌进文件夹格子（收时间线上的字幕，字幕层不再单独画）', 'look', true),
      R('subSize', '字幕字号（占短边）', 'look', 0.025, 0.07, 0.001, 0.054),
      ...Array.from({ length: 6 }, (_, i) => I(i ? `img${i + 1}` : 'img', `素材 ${i + 1}（素材位：@ 按素材起点认）`)),
      sec(R('popSec', '一个字弹出来停多久', 'anim', 0.5, 2.5, 0.01, 1.1)),
      sec(R('mediaSec', '素材最多停多久（下一次点出素材 / 挪光标时也会收走）', 'anim', 0.8, 6, 0.01, 2.4))
    ]
  }
]

export const EB3K_IDS: ReadonlySet<string> = new Set(EB3K_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
type Pt = { x: number; y: number }

// ── 点击表 ──────────────────────────────────────────────────────────

type Ev =
  | { t: number; kind: 'text'; text: string; idx: number }
  | { t: number; kind: 'media'; n: number; media: number[]; idx: number }
  | { t: number; kind: 'go'; col: number; row: number; force: boolean; idx: number }

function parseClicks(raw: string, rawAt: string, dur: number): Ev[] {
  const out: Ev[] = []
  raw.split('|').forEach((part) => {
    const m = part.trim().match(/^(\d+(?:\.\d+)?)\s+(.+)$/)
    if (!m) return
    const t = parseFloat(m[1])
    const body = m[2].trim()
    const go = body.match(/^go\s+(\d+)\s*[,，]\s*(\d+)\s*(!?)$/i)
    if (go) out.push({ t, kind: 'go', col: parseInt(go[1], 10), row: parseInt(go[2], 10), force: go[3] === '!', idx: 0 })
    else if (/^@\d*$/.test(body)) out.push({ t, kind: 'media', n: clamp(parseInt(body.slice(1) || '1', 10), 1, 4), media: [], idx: 0 })
    else out.push({ t, kind: 'text', text: body, idx: 0 })
  })
  out.sort((a, b) => a.t - b.t)
  out.forEach((e, i) => (e.idx = i))
  // 素材归哪一下：素材起点（引擎填的 __materialAt）落在这一下附近（前 0.3 秒到下一次点素材之前）的那几张
  const at = rawAt.split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const has = at.some((x) => Number.isFinite(x))
  const used = new Set<number>()
  let seq = 0
  const medias = out.filter((e): e is Extract<Ev, { kind: 'media' }> => e.kind === 'media')
  medias.forEach((e, i) => {
    const end = i + 1 < medias.length ? medias[i + 1].t : dur
    if (has) {
      const mine = at
        .map((x, k) => ({ x, k }))
        .filter(({ x, k }) => Number.isFinite(x) && !used.has(k) && x >= e.t - 0.3 && x < end - 0.05)
        .slice(0, e.n)
        .map(({ k }) => k)
      mine.forEach((k) => used.add(k))
      e.media = mine
    } else e.media = Array.from({ length: e.n }, () => seq++)
  })
  return out
}

// ── 纸 + 文件夹格子 ───────────────────────────────────────────────────

const paperCache = new Map<string, HTMLCanvasElement>()
/** 浅灰的纸：细颗粒 + 几道很淡的白色枝杈纹（海报背景里那种） */
function paperOf(W: number, H: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const key = `${W}x${H}`
  const hit = paperCache.get(key)
  if (hit) return hit
  if (paperCache.size > 4) paperCache.clear()
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  if (!g) return null
  const S = Math.min(W, H)
  g.fillStyle = '#e4e5e6'
  g.fillRect(0, 0, W, H)
  const r = rand(19)
  for (let i = 0; i < (W * H) / (S * S * 0.0006); i += 1) {
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(120,124,130,0.08)'
    g.fillRect(r() * W, r() * H, Math.max(1, S * 0.002), Math.max(1, S * 0.002))
  }
  // 枝杈：几根随机游走的白线，分叉一两次
  g.strokeStyle = 'rgba(255,255,255,0.55)'
  g.lineCap = 'round'
  const branch = (x: number, y: number, a: number, len: number, wdt: number, depth: number): void => {
    let px = x
    let py = y
    g.lineWidth = wdt
    g.beginPath()
    g.moveTo(px, py)
    const steps = 18
    for (let s = 0; s < steps; s += 1) {
      a += (r() - 0.5) * 0.5
      px += Math.cos(a) * (len / steps)
      py += Math.sin(a) * (len / steps)
      g.lineTo(px, py)
      if (depth < 2 && r() < 0.08) {
        g.stroke()
        branch(px, py, a + (r() > 0.5 ? 0.7 : -0.7), len * 0.45, wdt * 0.6, depth + 1)
        g.lineWidth = wdt
        g.beginPath()
        g.moveTo(px, py)
      }
    }
    g.stroke()
  }
  for (let i = 0; i < 4; i += 1) branch(r() * W, H * (0.2 + r() * 0.8), -Math.PI / 2 + (r() - 0.5) * 1.2, S * (0.6 + r() * 0.5), Math.max(1, S * 0.003), 0)
  paperCache.set(key, c)
  return c
}

type Grid = { cols: number; rows: number; px: number; py: number; ox: number; oy: number; fw: number; fh: number }
function gridOf(W: number, H: number, cols0: number): Grid {
  const cols = clamp(Math.round(cols0), 3, 10)
  const px = (W * 0.94) / cols
  const fw = px * 0.66
  const fh = fw * 0.76
  const py = Math.max(fh * 1.6, px * 0.86)
  const rows = Math.max(3, Math.floor((H * 0.96) / py))
  return { cols, rows, px, py, ox: (W - px * cols) / 2, oy: (H - py * rows) / 2, fw, fh }
}
const cellBox = (g: Grid, c: number, r: number): Box => ({ x: g.ox + g.px * c + (g.px - g.fw) / 2, y: g.oy + g.py * r + (g.py - g.fh) / 2, w: g.fw, h: g.fh })

/** 一个文件夹图标：后片带标签页 + 前片，浅蓝渐变；active = 实心蓝；press 0..1 = 按下去（压扁一点、深一点） */
function folderIcon(ctx: Ctx, b: Box, alpha: number, active: boolean, press = 0): void {
  const { x, w } = b
  const h = b.h * (1 - press * 0.08)
  const y = b.y + b.h - h
  const r = w * 0.06
  ctx.save()
  ctx.globalAlpha *= alpha
  const back = active ? '#3f86c9' : '#a9c8e6'
  const front0 = active ? '#79b8ee' : '#cfe2f4'
  const front1 = active ? '#5a9fe0' : '#b8d3ec'
  // 后片 + 标签
  ctx.fillStyle = back
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w * 0.36, y)
  ctx.lineTo(x + w * 0.42, y + h * 0.1)
  ctx.lineTo(x + w - r, y + h * 0.1)
  ctx.quadraticCurveTo(x + w, y + h * 0.1, x + w, y + h * 0.1 + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.lineTo(x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
  ctx.fill()
  // 前片
  const g = ctx.createLinearGradient(0, y + h * 0.2, 0, y + h)
  g.addColorStop(0, front0)
  g.addColorStop(1, front1)
  ctx.fillStyle = g
  ctx.fill(rrPath(x, y + h * 0.22, w, h * 0.78, r))
  if (press > 0) {
    ctx.fillStyle = `rgba(20,60,110,${0.18 * press})`
    ctx.fill(rrPath(x, y + h * 0.22, w, h * 0.78, r))
  }
  ctx.restore()
}

/** 正着的鼠标箭头：尖朝上，尖在 tip，白底黑边；press 0..1 按下去（缩一点） */
function cursorIcon(ctx: Ctx, tip: Pt, size: number, press: number): void {
  const s = size * (1 - press * 0.12)
  const pts: Array<[number, number]> = [
    [0, 0],
    [0.5, 0.62],
    [0.18, 0.62],
    [0.18, 1],
    [-0.18, 1],
    [-0.18, 0.62],
    [-0.5, 0.62]
  ]
  ctx.save()
  ctx.translate(tip.x, tip.y)
  ctx.shadowColor = 'rgba(0,0,0,0.28)'
  ctx.shadowBlur = s * 0.12
  ctx.shadowOffsetY = s * 0.05
  ctx.beginPath()
  pts.forEach(([u, v], i) => (i ? ctx.lineTo(u * s, v * s) : ctx.moveTo(u * s, v * s)))
  ctx.closePath()
  ctx.fillStyle = '#111214'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  // 里面一圈白（黑边白芯）
  ctx.beginPath()
  const k = 0.72
  pts.forEach(([u, v], i) => {
    const uu = u * k
    const vv = 0.12 + v * k * 0.92
    if (i) ctx.lineTo(uu * s, vv * s)
    else ctx.moveTo(uu * s, vv * s)
  })
  ctx.closePath()
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.restore()
}

// ── 光标在哪、前后交换 ────────────────────────────────────────────────

type Pose = { tip: Pt; swap: number; folder: Box; col: number; row: number }

/** 光标这一刻在哪个文件夹（go 事件之间滑过去 0.5 秒），要不要前后交换（圆形主画面放不下就换，换的时候 0.4 秒过渡） */
function poseAt(evs: Ev[], t: number, g: Grid, start: [number, number], R0: number, H: number): Pose {
  const tipOf = (c: number, r: number): Pt => {
    const b = cellBox(g, clamp(c, 0, g.cols - 1), clamp(r, 0, g.rows - 1))
    return { x: b.x + b.w * 0.62, y: b.y + b.h * 0.72 }
  }
  /**
   * 要不要前后交换：上面（光标前面）和下面（光标后面）各有多少地方；圆形主画面要 2R、弹出来的东西（素材 + 上面一行字幕）要 0.36 画面高。
   * 两种摆法各算一下放不下的量，交换后放不下的少就换（光标点到偏上 / 偏下的文件夹时，原来的摆法会把一边裁掉）。
   */
  const needSwap = (c: number, r: number, force: boolean): number => {
    if (force) return 1
    const tp = tipOf(c, r)
    const fb0 = cellBox(g, clamp(c, 0, g.cols - 1), clamp(r, 0, g.rows - 1))
    const up = fb0.y
    const down = H - tp.y - g.fh * 0.4
    // 圆形主画面优先：后面（下面）放不下、前面（上面）放得下就换；弹出来的东西会按自己那边的地方缩小
    const needC = R0 * 2 + H * 0.02
    return down < needC && up >= needC + g.fh * 0.3 ? 1 : 0
  }
  let col = start[0]
  let row = start[1]
  let sw = needSwap(col, row, false)
  let from = tipOf(col, row)
  let fromSw = sw
  let moveT = -99
  for (const e of evs) {
    if (e.kind !== 'go' || e.t > t) continue
    from = tipOf(col, row)
    fromSw = sw
    col = e.col
    row = e.row
    sw = needSwap(col, row, e.force)
    moveT = e.t
  }
  const to = tipOf(col, row)
  const k = easeInOut((t - moveT) / 0.5)
  const ks = easeInOut((t - moveT - 0.1) / 0.45)
  return { tip: { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }, swap: fromSw + (sw - fromSw) * ks, folder: cellBox(g, clamp(col, 0, g.cols - 1), clamp(row, 0, g.rows - 1)), col, row }
}

// ── 连点的「bug」 ─────────────────────────────────────────────────────

type Streak = { mode: 'none' | 'grow' | 'circle' | 'size'; start: number; end: number }

/** 连着点（两下之间 ≤ 0.75 秒）的字算一串；每串按概率挑一种 bug（seed + 串的序号定死） */
function streaksOf(evs: Ev[], seed: number, pg: number, pc: number, ps: number): Map<number, { streak: Streak; n: number }> {
  const out = new Map<number, { streak: Streak; n: number }>()
  let cur: Ev[] = []
  const flush = (si: number): void => {
    if (!cur.length) return
    const u = hash(seed * 7.31 + si * 13.7)
    const mode: Streak['mode'] = cur.length < 2 ? 'none' : u < pg ? 'grow' : u < pg + pc ? 'circle' : u < pg + pc + ps ? 'size' : 'none'
    const st: Streak = { mode, start: cur[0].t, end: cur[cur.length - 1].t }
    cur.forEach((e, n) => out.set(e.idx, { streak: st, n }))
    cur = []
  }
  let si = 0
  let last = -99
  for (const e of evs) {
    if (e.kind !== 'text') continue
    if (e.t - last > 0.75) {
      flush(si)
      si += 1
    }
    cur.push(e)
    last = e.t
  }
  flush(si)
  return out
}

// ── 字幕：拆段、嵌进格子 ───────────────────────────────────────────────

/** 一句拆成 1–3 段：6 个字以内一段；再长按标点 / 空格拆，没有就按字数平分 */
function splitSub(s: string): string[] {
  const chars = Array.from(s)
  if (chars.length <= 6) return [s]
  const n = chars.length > 15 ? 3 : 2
  const parts = s.split(/(?<=[，,。！？!?、；;：: ])/).map((x) => x.trim()).filter(Boolean)
  if (parts.length >= n) {
    // 合并成 n 段（尽量均匀）
    const out: string[] = []
    const per = Math.ceil(parts.length / n)
    for (let i = 0; i < parts.length; i += per) out.push(parts.slice(i, i + per).join(''))
    return out.slice(0, 3)
  }
  const per = Math.ceil(chars.length / n)
  const out: string[] = []
  for (let i = 0; i < chars.length; i += per) out.push(chars.slice(i, i + per).join(''))
  return out
}

/**
 * 字幕各段的位置：第 1 段左边中间、第 2 段右边中上、第 3 段左边比第 1 段低一行；行高是字幕自己的（字号 × 1.7），不跟文件夹走。
 * 返回每段的框（字 + 一圈纸底），宽按字量。
 */
function subSlots(ctx: Ctx, segs: string[], W: number, H: number, size: number, avoid: { x: number; y: number; r: number } | null): Box[] {
  setFont(ctx, size, { family: 'sans', weight: 800 })
  const rowH = size * 1.7
  const pad = size * 0.5
  const hitsCircle = (b: Box): boolean => {
    if (!avoid) return false
    const nx = clamp(avoid.x, b.x, b.x + b.w)
    const ny = clamp(avoid.y, b.y, b.y + b.h)
    return Math.hypot(nx - avoid.x, ny - avoid.y) < avoid.r + size * 0.3
  }
  const out: Box[] = []
  segs.forEach((s, i) => {
    const w = Math.min(W * 0.46, ctx.measureText(s).width + pad * 2)
    const h = rowH
    const x = i === 1 ? W * 0.95 - w : W * 0.05
    const y0 = i === 1 ? H * 0.4 - h / 2 : i === 2 ? H * 0.52 + rowH * 1.25 - h / 2 : H * 0.52 - h / 2
    // 压到圆形主画面就在同一边上下挪几行（字幕行高，不是文件夹行距），找最近的空位；也不和前面几段叠
    let best: Box = { x, y: y0, w, h }
    for (const step of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) {
      const b: Box = { x, y: clamp(y0 + step * rowH * 1.1, H * 0.12, H * 0.86 - h), w, h }
      if (!hitsCircle(b) && !out.some((o) => o.y < b.y + b.h && b.y < o.y + o.h && o.x < b.x + b.w && b.x < o.x + o.w)) {
        best = b
        break
      }
    }
    out.push(best)
  })
  return out
}

/**
 * 选了别的字幕动画（subFx）时整句放一块：先找一整行宽（左右各留 5%）、高放得下两行、不压圆形主画面的空当（离中线最近的）；
 * 找不到就用第 1 段那个位置（左边中间），高度往上下撑到放得下两行。格子里压在这块上的文件夹照样不画。
 */
function subFxZone(ctx: Ctx, text: string, W: number, H: number, size: number, avoid: { x: number; y: number; r: number }): Box {
  const h = size * 3
  const hitsCircle = (b: Box): boolean => {
    const nx = clamp(avoid.x, b.x, b.x + b.w)
    const ny = clamp(avoid.y, b.y, b.y + b.h)
    return Math.hypot(nx - avoid.x, ny - avoid.y) < avoid.r + size * 0.3
  }
  // 先找圆形主画面正下方（字幕贴着人，像说话气泡），放不下再往下 / 往上挪
  const y0 = clamp(avoid.y + avoid.r + size * 0.5, H * 0.12, H * 0.86 - h)
  for (let step = 0; step <= 12; step += 1) {
    for (const dir of step ? [1, -1] : [1]) {
      const y = y0 + dir * step * h * 0.5
      if (y < H * 0.12 || y > H * 0.86 - h) continue
      const b: Box = { x: W * 0.05, y, w: W * 0.9, h }
      if (!hitsCircle(b)) return b
    }
  }
  // 上下都没空当（横屏圆形主画面撑满高度）：用圆左右两边更宽的那条竖空当，整块不压圆（字放不下由 trySubFx 缩 / 拆两行）
  const gapL = avoid.x - avoid.r - size * 0.4 - W * 0.03
  const gapR = W * 0.97 - (avoid.x + avoid.r + size * 0.4)
  const gw = Math.max(gapL, gapR)
  if (gw > size * 3) {
    const hh = Math.min(H * 0.3, size * 4.2)
    const x = gapL >= gapR ? W * 0.03 : avoid.x + avoid.r + size * 0.4
    return { x, y: clamp(avoid.y + avoid.r * 0.2, H * 0.12, H * 0.86 - hh), w: gw, h: hh }
  }
  const s = subSlots(ctx, [text], W, H, size, avoid)[0]
  const hh = Math.max(s.h, h)
  return { x: s.x, y: s.y + s.h / 2 - hh / 2, w: s.w, h: hh }
}

// ── 卡片 ────────────────────────────────────────────────────────────

/**
 * 系统小窗（原点 = 窗中心）：「#标题/一行/一行」= 标题栏 + 几行字；「%93%/正在下载」= 进度条窗，数字一格格涨上去（age = 弹出了几秒）。
 */
function dialogCard(ctx: Ctx, raw: string, S: number, color: string, w: number, age: number): void {
  const parts = raw.slice(1).split('/').map((s) => s.trim()).filter(Boolean)
  const prog = raw[0] === '%'
  const barH = S * 0.062
  const lines = prog ? parts.slice(1, 2) : parts.slice(1, 4)
  const lh = S * 0.09
  const h = barH + S * 0.04 + (prog ? S * 0.17 : 0) + lines.length * lh + S * 0.03
  const x0 = -w / 2
  const y0 = -h / 2
  const r = S * 0.016
  ctx.save()
  ctx.shadowColor = 'rgba(20,40,70,0.28)'
  ctx.shadowBlur = S * 0.03
  ctx.shadowOffsetY = S * 0.01
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(x0, y0, w, h, r)
  ctx.fill()
  ctx.restore()
  // 标题栏：浅蓝 + 三个小圆点 + 标题
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x0, y0, w, h, r)
  ctx.clip()
  ctx.fillStyle = '#dfeaf6'
  ctx.fillRect(x0, y0, w, barH)
  ctx.restore()
    ;['#ff6159', '#ffbd2e', '#28c941'].forEach((c, i) => {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(x0 + S * 0.03 + i * S * 0.028, y0 + barH / 2, S * 0.008, 0, Math.PI * 2)
      ctx.fill()
    })
  const title = prog ? parts[1] ?? '' : parts[0] ?? ''
  setFont(ctx, S * 0.03, { family: 'sans', weight: 800 })
  ctx.fillStyle = '#1f2a3a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(prog ? '正在处理…' : title, 0, y0 + barH / 2, w * 0.6)
  let y = y0 + barH + S * 0.04
  if (prog) {
    const m = /^(\D*)(\d+(?:\.\d+)?)(.*)$/.exec(parts[0] ?? '')
    const target = m ? parseFloat(m[2]) : 100
    const k = Math.min(1, Math.floor((age / 0.9) * 10) / 10)
    const val = m ? `${m[1]}${(target * k).toFixed((m[2].split('.')[1] ?? '').length)}${m[3]}` : parts[0] ?? ''
    setFont(ctx, S * 0.11, { family: 'douyin', weight: 900 })
    ctx.fillStyle = color
    ctx.textAlign = 'left'
    ctx.fillText(val, x0 + S * 0.035, y + S * 0.045)
    const bx = x0 + S * 0.035
    const bw = w - S * 0.07
    const by = y + S * 0.12
    ctx.fillStyle = '#e6ebf0'
    ctx.fillRect(bx, by, bw, S * 0.026)
    ctx.fillStyle = color
    const frac = clamp01((m ? target / Math.max(target, 100) : 1) * k)
    ctx.fillRect(bx, by, bw * frac, S * 0.026)
    y += S * 0.17
  }
  // 正文：大一号的粗字；清单（不是进度条）每行前面一个强调色小方块，像文件列表
  setFont(ctx, S * 0.056, { family: 'sans', weight: 800 })
  ctx.textAlign = 'left'
  lines.forEach((l, i) => {
    const ly = y + lh * (i + 0.5)
    let tx = x0 + S * 0.035
    if (!prog) {
      ctx.fillStyle = color
      ctx.fillRect(tx, ly - S * 0.014, S * 0.028, S * 0.028)
      tx += S * 0.05
    }
    ctx.fillStyle = '#1f2a3a'
    ctx.fillText(l, tx, ly, x0 + w - S * 0.035 - tx)
  })
}

function mediaCard(ctx: Ctx, p: Pict | null, w: number, h: number, S: number): void {
  const path = rrPath(-w / 2, -h / 2, w, h, S * 0.022)
  ctx.save()
  ctx.shadowColor = 'rgba(20,40,70,0.3)'
  ctx.shadowBlur = S * 0.03
  ctx.shadowOffsetY = S * 0.01
  ctx.fillStyle = '#ffffff'
  ctx.fill(path)
  ctx.restore()
  ctx.save()
  ctx.clip(path)
  if (p) {
    const s = Math.max(w / p.iw, h / p.ih)
    ctx.drawImage(p.img, -p.iw * s * 0.5, -p.ih * s * 0.5, p.iw * s, p.ih * s)
  } else {
    ctx.fillStyle = '#b8d3ec'
    ctx.fillRect(-w / 2, -h / 2, w, h)
  }
  ctx.restore()
  ctx.save()
  ctx.lineWidth = Math.max(2, S * 0.005)
  ctx.strokeStyle = '#ffffff'
  ctx.stroke(path)
  ctx.restore()
}

// ── fx-eb3-folder ───────────────────────────────────────────────────

function paintFolder(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = item.duration ?? 99
  const snap = tools.snapshot('eb3-folder', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const evs = parseClicks(wstr(v, 'clicks', ''), wstr(v, '__materialAt', ''), dur)
  const g = gridOf(W, H, wnum(v, 'cols', 5))
  const st0 = wstr(v, 'start', '2,3').split(/[,，]/).map((s) => parseInt(s, 10))
  const start: [number, number] = [Number.isFinite(st0[0]) ? st0[0] : 2, Number.isFinite(st0[1]) ? st0[1] : 3]
  const R0base = clamp(wnum(v, 'circle', 0.3), 0.1, 0.5) * W
  const pose = poseAt(evs, t, g, start, R0base, H)
  const seed = wnum(v, 'seed', 7)
  const streaks = streaksOf(evs, seed, clamp01(wnum(v, 'bugGrow', 0.35)), clamp01(wnum(v, 'bugCircle', 0.3)), clamp01(wnum(v, 'bugSize', 0.2)))
  const popSec = clamp(wnum(v, 'popSec', 1.1), 0.3, 4)
  const mediaSec = clamp(wnum(v, 'mediaSec', 2.4), 0.5, 8)
  const color = wstr(v, 'color', RED)
  const pick = (k: number): Pict | null => pictOf(tools.image(wstr(v, k ? `img${k + 1}` : 'img', '')) ?? null)
  // 最近一次点击（按下去的动画 0.16 秒）
  let lastClick = -99
  for (const e of evs) if (e.kind !== 'go' && e.t <= t) lastClick = e.t
  const press = t - lastClick < 0.16 ? Math.sin(((t - lastClick) / 0.16) * Math.PI) : 0
  // 圆形主画面：连点「圆变大」那一串，每点一下大 14%，串结束后 0.6 秒缩回去
  let grow = 0
  for (const e of evs) {
    if (e.kind !== 'text' || e.t > t) continue
    const s = streaks.get(e.idx)
    if (!s || s.streak.mode !== 'circle') continue
    const decay = t > s.streak.end ? 1 - clamp01((t - s.streak.end - 0.25) / 0.6) : 1
    grow = Math.max(grow, (s.n + 1) * 0.14 * easeOut(clamp01((t - e.t) / 0.15)) * decay)
  }
  const R0 = R0base * (1 + grow)
  const landWide = W > H * 1.2
  // 前后：swap = 0 → 圆在光标后面（下面）、弹出的东西在前面（上面）；1 → 反过来
  const sw = pose.swap
  const tip = pose.tip
  const fb = pose.folder
  const behindC: Pt = { x: tip.x, y: tip.y + S * 0.06 + R0 }
  const frontC: Pt = { x: tip.x, y: fb.y - S * 0.02 - R0 }
  // 圆整个留在画面里（放不下的那一点让它压住光标那一格，也不出画）
  const circleC: Pt = {
    x: clamp(behindC.x + (frontC.x - behindC.x) * sw, R0 + S * 0.02, W - R0 - S * 0.02),
    y: clamp(behindC.y + (frontC.y - behindC.y) * sw, R0 + S * 0.02, H - R0 - S * 0.02)
  }
  // 弹出的方向：没交换往上（前面），交换了往下（后面）
  const popDir = 1 - 2 * sw > 0 ? -1 : 1
  const popBase: Pt = { x: fb.x + fb.w / 2, y: popDir < 0 ? fb.y : tip.y + S * 0.08 }
  // 弹出那一边有多少地方（素材卡按它定大小，字按它限高度）
  const popRoom = popDir < 0 ? popBase.y - S * 0.03 : H - popBase.y - S * 0.03

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  const paper = paperOf(W, H)
  if (paper) ctx.drawImage(paper, 0, 0)
  else {
    ctx.fillStyle = '#e4e5e6'
    ctx.fillRect(0, 0, W, H)
  }

  // 字幕（先算好段的位置：格子里压在这些位置上的文件夹不画 = 字幕嵌在空隙里）
  const subRaw = boolParam(v, 'subs', true) ? wstr(v, '__sub', '').trim().replace(/\*\*/g, '') : ''
  const subSize = clamp(wnum(v, 'subSize', 0.054), 0.02, 0.08) * S
  // 选了别的字幕动画（subFx 不是 native）：不拆段，整句放一块空当里（见 subFxZone），由 trySubFx 画
  const subFxMode = wstr(v, 'subFx', 'native')
  const fxZone: Box | null = subRaw && subFxMode && subFxMode !== 'native' ? subFxZone(ctx, subRaw, W, H, subSize, { x: circleC.x, y: circleC.y, r: R0 }) : null
  const subLook = { fg: '#1f2a3a', hl: color, stroke: 'rgba(244,245,246,0.95)', family: 'sans', weight: 800, size: subSize }
  const segs = subRaw && !fxZone ? splitSub(subRaw) : []
  const slots = fxZone ? [fxZone] : subSlots(ctx, segs.length ? segs : ['', ''], W, H, subSize, { x: circleC.x, y: circleC.y, r: R0 })
  // 素材在不在：在的话字幕挪到素材框上面，嵌字幕的位置空着
  let mediaOn: { e: Extract<Ev, { kind: 'media' }>; k: number; out: number } | null = null
  for (let i = 0; i < evs.length; i += 1) {
    const e = evs[i]
    if (e.kind !== 'media' || e.t > t) continue
    const next = evs.slice(i + 1).find((x) => x.kind === 'media' || x.kind === 'go')
    const end = Math.min(next ? next.t : Infinity, e.t + mediaSec)
    const out = clamp01((t - end) / 0.3)
    if (out >= 1) continue
    mediaOn = { e, k: clamp01((t - e.t) / 0.4), out }
  }
  // ① 文件夹格子（避开字幕段、光标那个文件夹另画）
  const skip = slots.map((s) => ({ x: s.x - g.fw * 0.2, y: s.y - g.fh * 0.15, w: s.w + g.fw * 0.4, h: s.h + g.fh * 0.3 }))
  const hit = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  for (let r = 0; r < g.rows; r += 1) {
    for (let c = 0; c < g.cols; c += 1) {
      if (c === pose.col && r === pose.row) continue
      const b = cellBox(g, c, r)
      if (subRaw && skip.some((s) => hit(s, b))) continue
      folderIcon(ctx, b, 0.55, false)
    }
  }
  // ② 圆形主画面（按人脸取景，脸在圆心）
  ctx.save()
  ctx.beginPath()
  ctx.arc(circleC.x, circleC.y, R0, 0, Math.PI * 2)
  ctx.save()
  ctx.shadowColor = 'rgba(20,40,70,0.3)'
  ctx.shadowBlur = S * 0.03
  ctx.shadowOffsetY = S * 0.01
  ctx.fillStyle = '#202022'
  ctx.fill()
  ctx.restore()
  ctx.clip()
  paintSpeaker(ctx, snap, box, face, { x:circleC.x-R0, y:circleC.y-R0, w:R0*2, h:R0*2 }, .54, .64, 1, true)
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.arc(circleC.x, circleC.y, R0, 0, Math.PI * 2)
  ctx.lineWidth = Math.max(2, S * 0.005)
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.stroke()
  ctx.restore()
  // ③ 光标那个文件夹（实心蓝，点一下压一下）+ 点击的波纹
  folderIcon(ctx, fb, 1, true, press)
  if (t - lastClick < 0.35 && lastClick > -90) {
    const k = (t - lastClick) / 0.35
    ctx.save()
    ctx.strokeStyle = `rgba(63,134,201,${0.7 * (1 - k)})`
    ctx.lineWidth = Math.max(2, S * 0.004)
    ctx.beginPath()
    ctx.arc(tip.x, tip.y, S * (0.02 + 0.06 * k), 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }
  // ④ 字幕：嵌在格子里的几段（素材在的时候这些位置空着，字幕挪到素材框上面）
  const subT = Math.max(0, wnum(v, '__subT', 0))
  const subD = Math.max(0.2, wnum(v, '__subD', 2))
  const subOut = clamp01((subT - (subD - 0.12)) / 0.12)
  const subVis = mediaOn ? 1 - clamp01(mediaOn.k * 2) * (1 - mediaOn.out) : 1
  if (fxZone && subVis > 0.01) {
    // 选了别的字幕动画：整句画在格子空当里（素材在的时候一样淡掉，挪到素材框上面见 ⑧）
    ctx.save()
    ctx.globalAlpha *= subVis
    trySubFx(ctx, v, fxZone, subLook)
    ctx.restore()
  }
  if (segs.length && subVis > 0.01) {
    segs.forEach((s, i) => {
      const b = slots[i]
      // 下滑入场 + 轻微回弹（一段一段错开 0.08 秒）
      const k = clamp01((subT - i * 0.08) / 0.32)
      if (k <= 0) return
      const e = clamp(easeBack(k, 1.8), 0, 1.15)
      ctx.save()
      ctx.globalAlpha *= clamp01(k * 3) * (1 - subOut) * subVis
      ctx.translate(0, -(1 - e) * subSize * 1.1)
      setFont(ctx, subSize, { family: 'sans', weight: 800 })
      ctx.fillStyle = '#1f2a3a'
      ctx.textBaseline = 'middle'
      ctx.textAlign = i === 1 ? 'right' : 'left'
      ctx.fillText(s, i === 1 ? b.x + b.w - subSize * 0.5 : b.x + subSize * 0.5, b.y + b.h / 2, b.w - subSize)
      ctx.restore()
    })
  }
  // ⑤ 光标
  cursorIcon(ctx, tip, S * 0.075, press)
  // ⑥ 弹出来的字：像金币一样弹上去、飘一下、缩小消失；连点的 bug 改大小
  for (const e of evs) {
    if (e.kind !== 'text') continue
    let age = t - e.t
    if (age < 0 || age > popSec) continue
    // 后面点出了素材：还没消失的字马上缩小收走（素材弹在同一块地方，不叠在一起）
    const kill = evs.find((x) => x.kind === 'media' && x.t > e.t && x.t <= t)
    if (kill) age = Math.max(age, popSec - 0.25 + (t - kill.t))
    if (age > popSec) continue
    const sInfo = streaks.get(e.idx)
    const n = sInfo?.n ?? 0
    const mode = sInfo?.streak.mode ?? 'none'
    const sentence = Array.from(e.text).length > 8
    let size = S * (sentence ? 0.058 : 0.1)
    if (mode === 'grow') size *= 1 + n * 0.38
    else if (mode === 'size') size *= 0.6 + hash(seed + e.idx * 3.7) * 1.3
    setFont(ctx, size, { family: 'douyin', weight: 900 })
    const tw = ctx.measureText(e.text).width
    if (tw > W * 0.9) size *= (W * 0.9) / tw
    // 字高不超过弹出那一边的 45%（连点变大那串也不会顶出画）
    size = Math.min(size, popRoom * 0.45)
    setFont(ctx, size, { family: 'douyin', weight: 900 })
    const tw2 = ctx.measureText(e.text).width
    const jx = (hash(seed * 1.3 + e.idx * 9.1) - 0.5) * W * 0.22
    const rise = Math.min(S * (0.14 + hash(seed + e.idx * 5.3) * 0.08) + size * 0.4, Math.max(size * 0.2, popRoom - size * 1.1))
    const kUp = clamp(easeBack(clamp01(age / 0.26), 2.2), 0, 1.15)
    const drift = clamp01((age - 0.26) / Math.max(0.1, popSec - 0.5)) * S * 0.03
    const kOut = clamp01((age - (popSec - 0.25)) / 0.25)
    const scale = Math.max(0.01, (age < 0.26 ? 0.3 + 0.7 * kUp : 1) * (1 - easeInOut(kOut)))
    const x = clamp(popBase.x + jx * kUp, tw2 * 0.5 + S * 0.02, W - tw2 * 0.5 - S * 0.02)
    const y = clamp(popBase.y + popDir * (rise * kUp + drift) - (popDir < 0 ? size * 0.5 : -size * 0.5), size * 0.65 + S * 0.01, H - size * 0.65 - S * 0.01)
    if (/^[#%]/.test(e.text)) {
      // 第二批：# 弹出一个系统小窗（标题栏 + 几行字）、% 弹出一个进度条窗（数字一格格涨上去）
      ctx.save()
      if (landWide) {
        const dw = W * 0.3
        const sx = circleC.x > W / 2 ? circleC.x - R0 - S * 0.03 - dw / 2 : circleC.x + R0 + S * 0.03 + dw / 2
        ctx.translate(clamp(sx, dw / 2 + S * 0.02, W - dw / 2 - S * 0.02), H * 0.45 - drift)
      } else ctx.translate(popBase.x + jx * kUp * 0.3, clamp(popBase.y + popDir * (S * 0.2 * kUp + drift), S * 0.16, H - S * 0.16))
      ctx.scale(Math.max(0.01, (age < 0.26 ? 0.3 + 0.7 * kUp : 1) * (1 - easeInOut(kOut))), Math.max(0.01, (age < 0.26 ? 0.3 + 0.7 * kUp : 1) * (1 - easeInOut(kOut))))
      dialogCard(ctx, e.text, S, color, landWide ? W * 0.3 : Math.min(W * 0.78, S * 0.78), age)
      ctx.restore()
      continue
    }
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate((hash(e.idx * 2.9 + seed) - 0.5) * 0.25 * (1 - kUp * 0.5))
    ctx.scale(scale, scale)
    setFont(ctx, size, { family: 'douyin', weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = size * 0.16
    ctx.strokeStyle = '#ffffff'
    ctx.strokeText(e.text, 0, 0)
    ctx.fillStyle = color
    ctx.fillText(e.text, 0, 0)
    ctx.restore()
  }
  // ⑦ 素材：大小固定；一下弹出多张时像 bug 一样散开（错开一点、转一点、先闪一下）
  let cardTop = -1
  let cardMid = W / 2
  if (mediaOn) {
    const { e, out } = mediaOn
    const n = Math.max(1, e.media.length || e.n)
    const age = t - e.t
    // 卡片大小固定（不出 bug），但要放得进弹出那一边：卡高 ≤ 那一边减掉上面一行字幕
    const roomH = Math.max(H * 0.12, popRoom - subSize * 2.4 - S * 0.04)
    for (let j = 0; j < n; j += 1) {
      const p = pick(e.media[j] ?? -1)
      // 素材片段已经结束（收走的那 0.3 秒里没画面了）：不画空卡
      if (!p) continue
      const ar = clamp(p.iw / p.ih, 0.7, 2)
      let cw = W * (n > 1 ? 0.5 : 0.62)
      if (landWide) {
        // 横屏：宽不超过圆旁边那块，高不超过 0.62 屏
        const side = Math.max(circleC.x - R0, W - circleC.x - R0) - S * 0.06
        cw = Math.min(W * 0.4, Math.max(W * 0.22, side))
        if (cw / ar > H * 0.62) cw = H * 0.62 * ar
      } else if (cw / ar > roomH) cw = roomH * ar
      const ch = cw / ar
      const k = clamp01((age - j * 0.06) / 0.38)
      if (k <= 0) continue
      const pop = clamp(easeBack(k, 1.7), 0, 1.1)
      const sc = Math.max(0.01, (0.15 + 0.85 * pop) * (1 - easeInOut(out)))
      // 落点：一张 = 文件夹前面（没交换上面、交换了下面）；多张 = 扇开
      const spread = n > 1 ? (j - (n - 1) / 2) : 0
      // 横屏：圆（人脸）旁边那块空地更大，素材放到圆的另一侧、竖着居中（不压脸）
      const sideX = landWide ? (circleC.x > W / 2 ? circleC.x - R0 - S * 0.03 - cw / 2 : circleC.x + R0 + S * 0.03 + cw / 2) : 0
      const tx = landWide ? clamp(sideX + spread * cw * 0.3, cw / 2 + S * 0.02, W - cw / 2 - S * 0.02) : clamp(popBase.x + spread * cw * 0.42, cw / 2 + S * 0.02, W - cw / 2 - S * 0.02)
      // 往弹出那边推出去；多张时两边的低一点（扇形）；上面要留一行字幕的地方
      const ty0 = popBase.y + popDir * (S * 0.04 + ch / 2) + Math.abs(spread) * ch * 0.12
      const ty = landWide ? clamp(H * 0.5 + Math.abs(spread) * ch * 0.12, ch / 2 + subSize * 2.4 + S * 0.02, H - ch / 2 - S * 0.02) : clamp(ty0, ch / 2 + subSize * 2.4 + S * 0.02, H - ch / 2 - S * 0.02)
      const x = popBase.x + (tx - popBase.x) * pop
      const y = popBase.y + (ty - popBase.y) * pop
      ctx.save()
      // 多张的时候先「抽」一下（像点出了 bug）
      if (n > 1 && k < 0.5 && Math.floor(age * 30) % 2 === 0) ctx.translate((hash(j + Math.floor(age * 30)) - 0.5) * S * 0.03, 0)
      ctx.translate(x, y)
      ctx.rotate(spread * 0.08)
      ctx.scale(sc, sc)
      mediaCard(ctx, p, cw, ch, S)
      ctx.restore()
      if (cardTop < 0 || y - ch / 2 < cardTop) {
        cardTop = y - ch / 2
        cardMid = x
      }
    }
  }
  // ⑧ 素材在的时候：整句字幕挪到素材框上面（一行，放不下缩字）
  if (mediaOn && subRaw && cardTop > 0 && fxZone) {
    // 选了别的字幕动画：素材框上面一整行宽的一块（出场淡出 trySubFx 自己管）
    const k = clamp01(mediaOn.k * 2) * (1 - mediaOn.out)
    if (k > 0.01) {
      const zh = subSize * 3
      ctx.save()
      ctx.globalAlpha *= k
      trySubFx(ctx, v, { x: W * 0.05, y: Math.max(S * 0.01, cardTop - S * 0.02 - zh), w: W * 0.9, h: zh }, subLook)
      ctx.restore()
    }
  } else if (mediaOn && subRaw && cardTop > 0) {
    const k = clamp01(mediaOn.k * 2) * (1 - mediaOn.out) * (1 - subOut)
    if (k > 0.01) {
      let fs = subSize * 1.05
      setFont(ctx, fs, { family: 'sans', weight: 800 })
      const tw = ctx.measureText(subRaw).width
      if (tw > W * 0.9) fs *= (W * 0.9) / tw
      setFont(ctx, fs, { family: 'sans', weight: 800 })
      const e = clamp(easeBack(clamp01(subT / 0.32), 1.8), 0, 1.15)
      ctx.save()
      ctx.globalAlpha *= k
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.lineJoin = 'round'
      ctx.lineWidth = fs * 0.22
      ctx.strokeStyle = 'rgba(244,245,246,0.95)'
      const sx = clamp(cardMid, W * 0.3, W * 0.7)
      const sy = Math.max(fs * 1.2, cardTop - S * 0.02) - (1 - e) * fs
      ctx.strokeText(subRaw, sx, sy)
      ctx.fillStyle = '#1f2a3a'
      ctx.fillText(subRaw, sx, sy)
      ctx.restore()
    }
  }
  ctx.restore()
}

export const EB3K_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3-folder': paintFolder
}

/** 效果面板缩略图：一格格浅蓝文件夹 + 一个实心蓝文件夹 + 正箭头 + 一个红字 */
export function paintEb3kThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3K_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#e4e5e6'
  ctx.fillRect(0, 0, W, H)
  const g = gridOf(W, H, 5)
  for (let r = 0; r < g.rows; r += 1) for (let c = 0; c < g.cols; c += 1) folderIcon(ctx, cellBox(g, c, r), c === 2 && r === Math.floor(g.rows / 2) ? 1 : 0.55, c === 2 && r === Math.floor(g.rows / 2))
  const b = cellBox(g, 2, Math.floor(g.rows / 2))
  cursorIcon(ctx, { x: b.x + b.w * 0.62, y: b.y + b.h * 0.72 }, S * 0.12, 0)
  setFont(ctx, S * 0.14, { family: 'douyin', weight: 900 })
  ctx.fillStyle = RED
  ctx.textAlign = 'center'
  ctx.fillText('CLICK', b.x + b.w / 2, b.y - S * 0.06)
  ctx.restore()
  return true
}
