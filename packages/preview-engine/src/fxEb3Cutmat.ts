/**
 * 视频效果「多层版式」第五十二种剪辑风格「切割垫玻璃」（fx-eb3-cutmat）。
 *
 * 画面：相机在正上方往下拍一张绿色切割垫（细网格每格 1 cm、每 5 格一道粗线、角度线和量角弧、格子边上印着数字），
 * 垫上压着一块比内容大一圈的玻璃板（透明、边上一道亮光、斜着一条反光，在垫上投下影子）。
 * 所有东西都贴在玻璃上：主画面是一块圆角矩形放在正中，字幕是主画面正下方一块圆角矩形；
 * 素材 / MG 动画 / 关键词 / 重点句 / 标题贴在主画面的正左右侧（横屏）或正上下侧（竖屏）——要展示它们时，
 * 相机**快速平移**过去（带一点拉远和运动模糊），每块内容下面也有一块同样的字幕牌，讲完再平移回主画面。
 *
 * 编排时间串 beats（「秒 内容」| 分隔，「编排工具」按 plan 换算），和风格 51 一样：
 * - `文字//小字` 关键词卡；`"一句话` 重点句卡；`#标题//小字` 标题卡；
 * - `@入场` 单张素材（drop / right / left / rise / zoom / wipe / flip / split / iris / blinds）；`@@入场` 多张素材（2–4 张拼格）。
 * 位置自动排：第 1 块在右（竖屏在下）、第 2 块在左（上）、第 3 块更右（更下）、第 4 块更左（更上），之后轮着用。
 */
import { strParam as wstr, numParam as wnum } from './motionParams'
import { trySubFx } from './fxEb3Subs'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { C, I, R, Sel, T, faceRect, frameOf, sec, timeOf } from './fxWgKit'
import {
  breakLines,
  clamp,
  clamp01,
  drawLine,
  easeInOut,
  easeOut,
  fillRR,
  fitText,
  hostInto,
  lerp,
  mkCanvas,
  prog,
  rgba,
  rrPath,
  soft,
  type Box,
  type Ctx,
  type TextOpt
} from './fxCleanKit'
import { ENTERS, SLOTS, drawEnter, enterOf, parseBeats, pictAt, scenesOf, slotKey, type Enter, type Scene } from './fxEb3Engrave'

const ID = 'fx-eb3-cutmat'

const MATS: Record<string, { base: string; base2: string; line: string; num: string }> = {
  green: { base: '#2f7a58', base2: '#276b4c', line: '255,255,255', num: '#d8f0e2' },
  blue: { base: '#2c5f8a', base2: '#244f75', line: '255,255,255', num: '#d6e6f5' },
  black: { base: '#1f2124', base2: '#18191c', line: '255,255,255', num: '#c9cdd2' },
  pink: { base: '#c96f86', base2: '#b65f76', line: '255,255,255', num: '#ffe9ef' }
}

export const EB3CUTMAT_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: ID,
    name: '切割垫玻璃（整片，加在口播片段上，不抠像：相机正上方拍绿色网格切割垫，内容都贴在一块玻璃上——主画面在中间、字幕在正下方，素材 / 关键词贴在正左右侧（竖屏正上下侧），展示时相机快速平移过去）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('beats', '编排（「秒 内容」| 分隔）：文字//小字 = 关键词（/ 换行）；"一句话 = 重点句；#标题//小字 = 标题；@drop = 单张素材（@ 后写入场方式）；@@right = 多张素材', ''),
      T('title', '玻璃左上角贴的小标签（空 = 不要）', ''),
      Sel('mat', '切割垫颜色', 'look', 'green', [
        ['green', '绿色'],
        ['blue', '蓝色'],
        ['black', '黑色'],
        ['pink', '粉色']
      ]),
      Sel('enter', '素材入场方式（默认）', 'anim', 'zoom', ENTERS.map((x) => [x, x])),
      C('accent', '强调色（**词**、标签）', '#ffcc33'),
      R('subSize', '字幕字号（占短边）', 'look', 0.03, 0.08, 0.001, 0.046),
      sec(R('panSec', '相机平移用多久', 'anim', 0.15, 1.2, 0.01, 0.42)),
      R('blur', '平移时的运动模糊', 'anim', 0, 1, 0.01, 0.7),
      sec(R('hold', '关键词 / 重点句最多停多久（停完相机回主画面）', 'anim', 1, 10, 0.1, 2.8)),
      sec(R('matHold', '素材最多停多久（停完相机回主画面）', 'anim', 1, 15, 0.1, 3.8)),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `素材 ${i + 1}（按出现先后，配 @ 行）`))
    ]
  }
]
export const EB3CUTMAT_IDS: ReadonlySet<string> = new Set([ID])

type Pt = { x: number; y: number }
/** 第 i 块内容贴在玻璃上的位置（单位：一块内容的间距；竖屏上下、横屏左右） */
const SLOT_POS = [1, -1, 2, -2]

// ── 切割垫 + 玻璃 ────────────────────────────────────────────────────

function drawMat(ctx: Ctx, W: number, H: number, S: number, cam: Pt, z: number, mat: (typeof MATS)['green']): void {
  ctx.fillStyle = mat.base
  ctx.fillRect(0, 0, W, H)
  const u = S * 0.04 * z
  // 世界坐标 → 屏幕：sx = W/2 + (x - cam.x) * z
  const ox = W / 2 - cam.x * z
  const oy = H / 2 - cam.y * z
  const i0 = Math.floor(-ox / u) - 1
  const i1 = Math.ceil((W - ox) / u) + 1
  const j0 = Math.floor(-oy / u) - 1
  const j1 = Math.ceil((H - oy) / u) + 1
  for (let i = i0; i <= i1; i += 1) {
    const x = ox + i * u
    const major = i % 5 === 0
    ctx.fillStyle = `rgba(${mat.line},${major ? 0.34 : 0.14})`
    ctx.fillRect(x - (major ? 1 : 0.5), 0, major ? 2 : 1, H)
  }
  for (let j = j0; j <= j1; j += 1) {
    const y = oy + j * u
    const major = j % 5 === 0
    ctx.fillStyle = `rgba(${mat.line},${major ? 0.34 : 0.14})`
    ctx.fillRect(0, y - (major ? 1 : 0.5), W, major ? 2 : 1)
  }
  // 数字：每 5 格一个
  ctx.font = `600 ${Math.max(8, Math.round(u * 0.42))}px "Inter", "Noto Sans SC", sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = rgba(mat.num, 0.45)
  for (let i = Math.ceil(i0 / 5) * 5; i <= i1; i += 5)
    for (let j = Math.ceil(j0 / 5) * 5; j <= j1; j += 10) ctx.fillText(String(Math.abs(i)), ox + i * u + u * 0.12, oy + j * u + u * 0.1)
  // 45° 角度线 + 量角弧（世界原点附近）
  ctx.strokeStyle = `rgba(${mat.line},0.12)`
  ctx.lineWidth = 1
  for (let k = -6; k <= 6; k += 1) {
    const c = k * u * 10
    ctx.beginPath()
    ctx.moveTo(ox + c - H, oy - H)
    ctx.lineTo(ox + c + H, oy + H)
    ctx.stroke()
  }
  for (const rr of [16, 24]) {
    ctx.beginPath()
    ctx.arc(ox - u * 20, oy + u * 22, u * rr, -Math.PI / 2, 0)
    ctx.stroke()
  }
}

function drawGlass(ctx: Ctx, S: number, g: Box, accent: string): void {
  const r = S * 0.03
  soft(ctx, S * 0.05, 0.4, S * 0.025, () => fillRR(ctx, g, r, 'rgba(0,0,0,0.25)'))
  ctx.save()
  rrPath(ctx, g.x, g.y, g.w, g.h, r)
  ctx.clip()
  ctx.fillStyle = 'rgba(225,245,250,0.13)'
  ctx.fillRect(g.x, g.y, g.w, g.h)
  // 一道斜反光
  const gr = ctx.createLinearGradient(g.x, g.y, g.x + g.w * 0.6, g.y + g.h * 0.6)
  gr.addColorStop(0, 'rgba(255,255,255,0)')
  gr.addColorStop(0.42, 'rgba(255,255,255,0)')
  gr.addColorStop(0.5, 'rgba(255,255,255,0.12)')
  gr.addColorStop(0.58, 'rgba(255,255,255,0)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gr
  ctx.fillRect(g.x, g.y, g.w, g.h)
  ctx.restore()
  // 玻璃边：外圈亮边 + 内圈一道细线（厚度感）
  rrPath(ctx, g.x, g.y, g.w, g.h, r)
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
  ctx.lineWidth = Math.max(1.5, S * 0.003)
  ctx.stroke()
  rrPath(ctx, g.x + S * 0.008, g.y + S * 0.008, g.w - S * 0.016, g.h - S * 0.016, r * 0.8)
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'
  ctx.lineWidth = 1
  ctx.stroke()
  void accent
}

/** 贴在玻璃上的一块：底下一层小投影 + 圆角裁切 */
function stuck(ctx: Ctx, S: number, b: Box, r: number, fn: () => void, a = 1): void {
  if (b.w < 2 || b.h < 2 || a <= 0.01) return
  ctx.save()
  ctx.globalAlpha *= a
  soft(ctx, S * 0.02, 0.35, S * 0.008, () => fillRR(ctx, b, r, '#000'))
  ctx.save()
  rrPath(ctx, b.x, b.y, b.w, b.h, r)
  ctx.clip()
  fn()
  ctx.restore()
  rrPath(ctx, b.x, b.y, b.w, b.h, r)
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'
  ctx.lineWidth = Math.max(1.5, S * 0.003)
  ctx.stroke()
  ctx.restore()
}

// ── 主画法 ───────────────────────────────────────────────────────────

let blurCv: HTMLCanvasElement | null = null

const paintCutmat: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 5)
  const mat = MATS[wstr(v, 'mat', 'green')] ?? (MATS.green as (typeof MATS)['green'])
  const accent = wstr(v, 'accent', '#ffcc33') || '#ffcc33'
  const snap = tools.snapshot('eb3-cutmat', work)
  const face = faceRect(item, box, null)
  const rows = parseBeats(wstr(v, 'beats', ''))
  const slotsOn = Array.from({ length: SLOTS }, (_, k) => !!wstr(v, slotKey(k), '').trim())
  const at = wstr(v, '__materialAt', '').split(',').map((s) => (s.trim() ? parseFloat(s) : Number.NaN))
  const scenes = scenesOf(rows, dur, v, slotsOn, at)
  const panSec = clamp(wnum(v, 'panSec', 0.42), 0.12, 2)
  const sub = wstr(v, '__sub', '').trim()
  const subT = Math.max(0, wnum(v, '__subT', 0))

  // 世界坐标（原点 = 主画面那一组的中心）：主画面 + 正下方字幕牌；每块内容同样大小，按 SLOT_POS 排开
  const hw = land ? W * 0.6 : W * 0.86
  const hh = land ? H * 0.62 : H * 0.5
  const gap = S * 0.03
  const sh = land ? H * 0.13 : H * 0.1
  const groupH = hh + gap + sh
  const stepX = land ? hw + W * 0.2 : 0
  const stepY = land ? 0 : groupH + H * 0.2
  const posOf = (slot: number): Pt => ({ x: slot * stepX, y: slot * stepY })
  const unitAt = (p: Pt): { main: Box; plate: Box } => ({
    main: { x: p.x - hw / 2, y: p.y - groupH / 2, w: hw, h: hh },
    plate: { x: p.x - hw / 2, y: p.y - groupH / 2 + hh + gap, w: hw, h: sh }
  })
  const slotOfScene = (i: number): number => SLOT_POS[i % SLOT_POS.length] as number
  // 相机：在场景上就停在它那块；没场景回主画面。换的时候快速平移（中间拉远一点）
  const camFor = (sc: Scene | null): Pt => (sc ? posOf(slotOfScene(sc.idx)) : { x: 0, y: 0 })
  let cam: Pt
  let moving = 0
  let vel: Pt = { x: 0, y: 0 }
  {
    // 找最近一次「相机要去的地方变了」的时刻
    const marks: Array<{ t: number; to: Pt }> = [{ t: -1, to: { x: 0, y: 0 } }]
    scenes.forEach((s, i) => {
      marks.push({ t: s.t, to: camFor(s) })
      const nx = scenes[i + 1]
      if (!nx || nx.t - s.end > 0.05) marks.push({ t: s.end, to: { x: 0, y: 0 } })
    })
    marks.sort((a, b) => a.t - b.t)
    let k = 0
    for (let i = 0; i < marks.length; i += 1) if ((marks[i] as (typeof marks)[number]).t <= t + 1e-6) k = i
    const m = marks[k] as (typeof marks)[number]
    const from = k > 0 ? (marks[k - 1] as (typeof marks)[number]).to : m.to
    const u = clamp01((t - m.t) / panSec)
    const e = easeInOut(u)
    cam = { x: lerp(from.x, m.to.x, e), y: lerp(from.y, m.to.y, e) }
    const dist = Math.hypot(m.to.x - from.x, m.to.y - from.y)
    moving = u < 1 && dist > 1 ? Math.sin(Math.PI * u) : 0
    const de = u < 1 ? (easeInOut(Math.min(1, u + 0.02)) - e) / 0.02 : 0
    vel = { x: ((m.to.x - from.x) * de) / Math.max(0.01, panSec), y: ((m.to.y - from.y) * de) / Math.max(0.01, panSec) }
  }
  // 停着时轻轻浮一点（手持感很轻）
  const drift = { x: Math.sin(t * 0.7) * S * 0.004, y: Math.cos(t * 0.53) * S * 0.004 }
  const z = 1 - 0.12 * moving
  const camP = { x: cam.x + drift.x, y: cam.y + drift.y }

  // 玻璃：包住用到的每一块 + 主画面，比内容大一圈
  const used = new Set<number>([0])
  scenes.forEach((s) => used.add(slotOfScene(s.idx)))
  const xs = [...used].map((s) => posOf(s))
  const mg = S * 0.07
  const glassW: Box = {
    x: Math.min(...xs.map((p) => p.x)) - hw / 2 - mg,
    y: Math.min(...xs.map((p) => p.y)) - groupH / 2 - mg,
    w: Math.max(...xs.map((p) => p.x)) - Math.min(...xs.map((p) => p.x)) + hw + mg * 2,
    h: Math.max(...xs.map((p) => p.y)) - Math.min(...xs.map((p) => p.y)) + groupH + mg * 2
  }
  const toS = (b: Box): Box => ({ x: W / 2 + (b.x - camP.x) * z, y: H / 2 + (b.y - camP.y) * z, w: b.w * z, h: b.h * z })

  const blurAmt = clamp01(wnum(v, 'blur', 0.7)) * moving
  const off = blurAmt > 0.05 && typeof document !== 'undefined' ? (blurCv ??= mkCanvas(W, H)) : null
  if (off && (off.width !== W || off.height !== H)) {
    off.width = W
    off.height = H
  }
  const g0 = off?.getContext('2d') ?? null
  const c = g0 ?? ctx
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  drawMat(c, W, H, S, camP, z, mat)
  drawGlass(c, S, toS(glassW), accent)

  // 玻璃左上角小标签
  const title = wstr(v, 'title', '').trim()
  if (title) {
    const gb = toS(glassW)
    const fs = S * 0.026 * z
    c.font = `800 ${Math.round(fs)}px "Noto Sans SC", sans-serif`
    const tw = c.measureText(title).width + fs * 1.6
    stuck(c, S, { x: gb.x + S * 0.03 * z, y: gb.y + S * 0.02 * z, w: tw, h: fs * 1.9 }, fs * 0.4, () => {
      fillRR(c, { x: gb.x + S * 0.03 * z, y: gb.y + S * 0.02 * z, w: tw, h: fs * 1.9 }, 0, accent)
      drawLine(c, title, gb.x + S * 0.03 * z + tw / 2, gb.y + S * 0.02 * z + fs * 0.95, 'center', { size: fs, weight: 800, fam: 'sans', color: '#1a1a1a' })
    })
  }

  // 每块字幕牌（主画面 + 每个用到的位置下面都有一块，相机在哪块就读哪块）
  const plate = (b: Box): void => {
    const r = Math.min(b.h * 0.4, S * 0.03)
    stuck(c, S, b, r, () => {
      fillRR(c, b, 0, 'rgba(255,255,255,0.94)')
      const size = clamp(wnum(v, 'subSize', 0.046), 0.02, 0.1) * S * z
      // 选了别的字幕动画就照它画在字幕牌里（native = 照原样，trySubFx 返回 false）
      if (trySubFx(c, v, { x: b.x + b.w * 0.05, y: b.y, w: b.w * 0.9, h: b.h }, { fg: '#1d2a24', hl: mat.base, family: 'sans', weight: 800, size })) return
      if (!sub) return
      const o: TextOpt = { size, weight: 800, fam: 'sans', color: '#1d2a24', accent: mat.base }
      const lines = breakLines(c, sub, o, b.w * 0.9, 2)
      o.size = Math.min(size, fitText(c, lines, o, b.w * 0.9), (b.h * 0.8) / Math.max(1, lines.length) / 1.2)
      const k = easeOut(prog(subT, 0, 0.25))
      const lh = o.size * 1.2
      lines.forEach((ln, i) => {
        c.save()
        c.globalAlpha *= k
        drawLine(c, ln, b.x + b.w / 2, b.y + b.h / 2 - ((lines.length - 1) * lh) / 2 + i * lh + (1 - k) * o.size * 0.3, 'center', o)
        c.restore()
      })
    })
  }

  // 主画面
  const home = unitAt({ x: 0, y: 0 })
  const hb = toS(home.main)
  stuck(c, S, hb, S * 0.025 * z, () => {
    c.fillStyle = '#111'
    c.fillRect(hb.x, hb.y, hb.w, hb.h)
    hostInto(c, snap, W, H, face, hb, { faceFrac: 0.4 })
  })
  plate(toS(home.plate))

  // 各个位置上的内容：每个位置显示「最近一次分到这里、已经开始」的场景（讲过的留在玻璃上）
  const latest = new Map<number, Scene>()
  for (const s of scenes) if (s.t <= t + 1e-6) latest.set(slotOfScene(s.idx), s)
  for (const [slot, s] of latest) {
    const u = unitAt(posOf(slot))
    const mb = toS(u.main)
    if (mb.x > W || mb.x + mb.w < 0 || mb.y > H || mb.y + mb.h < 0) continue
    const age = t - s.t
    drawItem(c, S, mb, s, age, panSec, v, tools, accent, mat.base)
    plate(toS(u.plate))
  }
  c.restore()

  if (off && g0) {
    // 运动模糊：沿着平移方向叠几层错开的
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.drawImage(off, 0, 0)
    const sp = Math.hypot(vel.x, vel.y)
    if (sp > 1) {
      const dx = (vel.x / sp) * S * 0.018 * blurAmt
      const dy = (vel.y / sp) * S * 0.018 * blurAmt
      for (let i = 1; i <= 3; i += 1) {
        ctx.globalAlpha = 0.16
        ctx.drawImage(off, -dx * i, -dy * i)
        ctx.drawImage(off, dx * i, dy * i)
      }
    }
    ctx.restore()
  }
}

/** 一块内容（关键词 / 重点句 / 标题 / 单张 / 多张素材）贴在玻璃上 */
function drawItem(c: Ctx, S: number, b: Box, s: Scene, age: number, panSec: number, v: Parameters<Eb3Painter>[4], tools: Parameters<Eb3Painter>[5], accent: string, matBase: string): void {
  const r = s.row
  const k0 = prog(age, panSec * 0.55, 0.45)
  if (r.kind === 'mat') {
    const n = Math.max(1, s.slots.length)
    const g = S * 0.02
    const cells: Box[] =
      n === 1
        ? [b]
        : n === 2
          ? b.w > b.h
            ? [{ ...b, w: (b.w - g) / 2 }, { ...b, x: b.x + (b.w + g) / 2, w: (b.w - g) / 2 }]
            : [{ ...b, h: (b.h - g) / 2 }, { ...b, y: b.y + (b.h + g) / 2, h: (b.h - g) / 2 }]
          : n === 3
            ? [{ ...b, w: (b.w - g) * 0.6 }, { x: b.x + (b.w - g) * 0.6 + g, y: b.y, w: (b.w - g) * 0.4, h: (b.h - g) / 2 }, { x: b.x + (b.w - g) * 0.6 + g, y: b.y + (b.h + g) / 2, w: (b.w - g) * 0.4, h: (b.h - g) / 2 }]
            : [
              { x: b.x, y: b.y, w: (b.w - g) / 2, h: (b.h - g) / 2 },
              { x: b.x + (b.w + g) / 2, y: b.y, w: (b.w - g) / 2, h: (b.h - g) / 2 },
              { x: b.x, y: b.y + (b.h + g) / 2, w: (b.w - g) / 2, h: (b.h - g) / 2 },
              { x: b.x + (b.w + g) / 2, y: b.y + (b.h + g) / 2, w: (b.w - g) / 2, h: (b.h - g) / 2 }
            ]
    const how = enterOf(r.enter, enterOf(wstr(v, 'enter', 'zoom'), 'zoom'))
    const hows: Enter[] = r.multi ? [how, ...ENTERS.filter((x) => x !== how)] : [how]
    cells.forEach((cb, i) => {
      const ki = prog(age, panSec * 0.55 + i * 0.14, 0.5)
      if (ki <= 0) return
      const kslot = s.slots[i]
      const p = kslot === undefined ? null : pictAt(tools, wstr(v, slotKey(kslot), ''))
      stuck(c, S, cb, S * 0.02, () => drawEnter(c, p, cb, ki, hows[i % hows.length] as Enter, 0, 'rgba(255,255,255,0.12)', 1.03 + 0.04 * clamp01(age / 5)), Math.min(1, ki * 3))
    })
    return
  }
  if (k0 <= 0) return
  // 文字卡：白卡（重点句是深色卡），落下来贴上
  const dark = r.kind === 'phrase'
  const e = easeOut(k0)
  const bb = { x: b.x + (b.w * (1 - lerp(1.06, 1, e))) / 2, y: b.y + (b.h * (1 - lerp(1.06, 1, e))) / 2, w: b.w * lerp(1.06, 1, e), h: b.h * lerp(1.06, 1, e) }
  stuck(c, S, bb, S * 0.025, () => {
    fillRR(c, bb, 0, dark ? 'rgba(18,24,22,0.92)' : 'rgba(255,255,255,0.95)')
    const ink = dark ? '#ffffff' : '#16201b'
    const pad = Math.min(bb.w, bb.h) * 0.1
    const inner = { x: bb.x + pad, y: bb.y + pad, w: bb.w - pad * 2, h: bb.h - pad * 2 }
    // 角上一条胶带
    c.save()
    c.translate(bb.x + bb.w * 0.5, bb.y + S * 0.004)
    c.fillStyle = rgba(accent, 0.75)
    c.fillRect(-S * 0.06, -S * 0.012, S * 0.12, S * 0.026)
    c.restore()
    const rise = (i: number, n: number): { a: number; dy: number } => {
      const q = clamp01((age - panSec * 0.6) * 3 - i * (1.5 / Math.max(4, n)))
      return { a: q, dy: (1 - easeOut(q)) * S * 0.03 }
    }
    if (r.kind === 'phrase') {
      const o: TextOpt = { size: S * 0.07, weight: 800, fam: 'sans', color: ink, accent }
      const lines = breakLines(c, r.text, o, inner.w * 0.9, 3)
      o.size = Math.min(o.size, fitText(c, lines, o, inner.w * 0.9), (inner.h * 0.75) / Math.max(1, lines.length) / 1.25)
      drawLine(c, '“', inner.x + o.size * 0.3, inner.y + o.size * 0.45, 'center', { size: o.size * 2, weight: 900, fam: 'serif', color: accent })
      const lh = o.size * 1.25
      lines.forEach((ln, i) => drawLine(c, ln, inner.x + inner.w / 2, inner.y + inner.h / 2 - ((lines.length - 1) * lh) / 2 + i * lh, 'center', o, (gi, gn) => rise(gi + i * 6, gn)))
      if (r.note) drawLine(c, `— ${r.note}`, inner.x + inner.w, inner.y + inner.h, 'right', { size: Math.min(S * 0.03, o.size * 0.5), weight: 600, fam: 'sans', color: 'rgba(255,255,255,0.7)' })
      return
    }
    const big: TextOpt = { size: S * 0.13, weight: 900, fam: 'heavy', color: ink, accent: matBase }
    const lines = r.text.split('/').map((x) => x.trim()).filter(Boolean).slice(0, 2)
    const noteH = r.note ? inner.h * 0.2 : 0
    big.size = Math.min(big.size, fitText(c, lines, big, inner.w * 0.94), (inner.h - noteH) / Math.max(1, lines.length) / 1.15)
    const lh = big.size * 1.12
    const cy = inner.y + (inner.h - noteH) / 2
    lines.forEach((ln, i) => drawLine(c, ln, inner.x + inner.w / 2, cy - ((lines.length - 1) * lh) / 2 + i * lh, 'center', big, (gi, gn) => rise(gi + i * 4, gn)))
    if (r.note) {
      const ns = Math.min(noteH * 0.5, S * 0.034)
      const ny = inner.y + inner.h - noteH / 2
      const nw = drawLine(c, r.note, inner.x + inner.w / 2, ny, 'center', { size: ns, weight: 700, fam: 'sans', color: '#5d6b64' })
      fillRR(c, { x: inner.x + inner.w / 2 - nw / 2 - ns * 0.6, y: ny + ns * 0.75, w: (nw + ns * 1.2) * easeOut(prog(age, panSec + 0.3, 0.4)), h: Math.max(2, S * 0.004) }, 1, matBase)
    }
    if (r.kind === 'title') {
      // 标题卡：四角刻度线
      c.strokeStyle = rgba('#16201b', 0.4)
      c.lineWidth = 1
      const L = Math.min(bb.w, bb.h) * 0.08
      for (const [x, y, sx, sy] of [[bb.x + pad * 0.5, bb.y + pad * 0.5, 1, 1], [bb.x + bb.w - pad * 0.5, bb.y + pad * 0.5, -1, 1], [bb.x + pad * 0.5, bb.y + bb.h - pad * 0.5, 1, -1], [bb.x + bb.w - pad * 0.5, bb.y + bb.h - pad * 0.5, -1, -1]] as Array<[number, number, number, number]>) {
        c.beginPath()
        c.moveTo(x, y + sy * L)
        c.lineTo(x, y)
        c.lineTo(x + sx * L, y)
        c.stroke()
      }
    }
  })
}

export const EB3CUTMAT_PAINTERS: Record<string, Eb3Painter> = { [ID]: paintCutmat }

/** 效果面板缩略图：绿网格垫 + 玻璃 + 中间一块主画面 + 下面一条字幕 */
export function paintEb3CutmatThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (id !== ID) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  drawMat(ctx, W, H, S * 2.5, { x: 0, y: 0 }, 1, MATS.green as (typeof MATS)['green'])
  drawGlass(ctx, S, { x: W * 0.12, y: H * 0.08, w: W * 0.76, h: H * 0.84 }, '#ffcc33')
  fillRR(ctx, { x: W * 0.22, y: H * 0.16, w: W * 0.56, h: H * 0.46 }, S * 0.04, '#3a3d42')
  fillRR(ctx, { x: W * 0.22, y: H * 0.68, w: W * 0.56, h: H * 0.14 }, S * 0.04, '#ffffff')
  ctx.restore()
  return true
}

