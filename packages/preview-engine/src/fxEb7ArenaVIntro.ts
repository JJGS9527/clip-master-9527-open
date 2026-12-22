/**
 * 三维动效 风格21 舞台 · 分镜 2 模型介绍的其余呈现方式（第 1 种「logo 竖列 + 点名弹资料卡」在 fxEb7Arena.ts 的 drawIntro）。
 * 每种都按配音的时刻走：念到厂商名（p）、模型名（m）、点开资料（c）、讲完收起（x）；资料卡下面或旁边是排行截图框。
 */
import type { ArenaCue, ArenaModel, ArenaScene, Box, Build, Cell } from './fxEb7Arena'
import { C } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { BX, K, P, canvasTex, enter } from './fxEb7ArenaVarKit'

type IntroScene = Extract<ArenaScene, { k: 'intro' }>
export type IntroVariant = { label: string; draw: (b: Build, s: IntroScene, cell: Cell, prev: ArenaScene | undefined, prevCell: Cell | undefined) => void }

const MONO = '"Cascadia Mono","Consolas","Noto Sans SC",monospace'

/** 最近一次点开的那个（下一次点之前一直是它） */
const clickedOf = (s: IntroScene, t: number): ArenaCue | null => s.cues.filter((c) => t >= c.c).sort((p, q) => q.c - p.c)[0] ?? null
/** 正在讲的那个（念到厂商名起，到讲完收起） */
const speakingOf = (s: IntroScene, t: number): ArenaCue | null => s.cues.filter((c) => t >= c.p - 0.4).sort((p, q) => q.p - p.p)[0] ?? null
/** 资料出现的进度：点开后 0.4 秒出来，讲完 0.3 秒收起 */
const openK = (cue: ArenaCue, t: number): number => K.easeOut(K.seg(t, cue.c + 0.02, cue.c + 0.4)) * (1 - K.seg(t, cue.x, cue.x + 0.3))

/** 资料四行 */
const rowsOf = (m: ArenaModel): Array<[string, string]> => [
  ['参数量', m.params],
  ['上下文', m.ctx],
  ['输入价格', m.priceIn],
  ['输出价格', m.priceOut]
]

/** 一块资料：模型名（长的折两行）、厂商、分隔线、四行资料（逐行出） */
function infoBlock(b: Build, m: ArenaModel, bx: Box, k: number, t0: number, o: { ink?: string; muted?: string; order?: number; head?: boolean } = {}): void {
  const L = b.look
  const { S } = L
  const ink = o.ink ?? L.ink
  const muted = o.muted ?? L.muted
  const order = o.order ?? 45
  const pad = Math.min(S * 0.03, bx.w * 0.07)
  const left = bx.x - bx.w / 2 + pad
  const right = bx.x + bx.w / 2 - pad
  let y = bx.y + bx.h / 2 - pad
  const op = { opacity: k, order }
  if (o.head !== false) {
    const nameSize = Math.min(S * 0.042, bx.h * 0.11)
    y -= K.text(b, m.model, { size: nameSize, weight: 900, color: ink, maxW: bx.w - pad * 2, lines: 2, lineH: 1.12 }, left, y, 'lt', op).h
    y -= K.text(b, m.provider, { size: nameSize * 0.52, weight: 600, color: muted, maxW: bx.w - pad * 2 }, left, y - S * 0.002, 'lt', op).h + S * 0.012
    K.hline(b, left, right, y, { opacity: k * 0.9, order, color: o.muted ? muted : undefined })
  }
  const rows = rowsOf(m)
  const bottom = bx.y - bx.h / 2 + pad * 0.6
  const rowH = (y - bottom) / rows.length
  const fs = Math.min(S * 0.03, rowH * 0.42)
  rows.forEach(([label, value], r) => {
    const rk = K.easeOut(K.seg(b.t, t0 + 0.2 + r * 0.1, t0 + 0.55 + r * 0.1)) * k
    const ry = y - rowH * (r + 0.5)
    K.text(b, label, { size: fs, weight: 700, color: ink }, left, ry, 'lc', { opacity: rk, order })
    K.text(b, value, { size: fs, weight: 800, color: ink, maxW: bx.w * 0.5, shrink: true }, right, ry, 'rc', { opacity: rk, order })
    if (r < rows.length - 1) K.hline(b, left, right, ry - rowH / 2, { opacity: rk * 0.6, order, color: o.muted ? muted : undefined })
  })
}

/** 排行截图框（默认编排同一个画法，框放在 bx） */
const board = (b: Build, bx: Box, clicked: ArenaCue | null, k0: number, lift = 0): void => K.drawBoard(b, { board: bx } as ReturnType<typeof K.introGeom>, clicked, k0, lift)

/** 资料来源小字（右下角） */
function note(b: Build, cell: Cell, k: number): void {
  const s = K.wstr(b.v, 'source', '')
  if (!s) return
  const [x, y] = P(cell, b, b.look.land ? 0.925 : 0.912, 0.86)
  K.text(b, s, { size: b.look.S * 0.017, weight: 500, color: b.look.muted, maxW: b.look.W * 0.8 }, x, y, 'rc', { opacity: k, order: 30 })
}

/** logo 从前一格飞过来（前一格是开场或工具介绍时），返回这一刻的位置；还没轮到它出现时返回 null */
function flyIn(b: Build, s: IntroScene, prev: ArenaScene | undefined, prevCell: Cell | undefined, i: number, to: [number, number]): [number, number] | null {
  const t = b.t
  const trans = K.clamp(K.wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const f0 = s.t0 + 0.1 * i
  const f1 = f0 + trans + 0.3
  const from = K.handoffLogoPos(b, prev, prevCell, i, s.t0)
  if (from && t < f1) {
    const [sx, sy] = from
    const p = K.easeInOut(K.seg(t, f0, f1))
    return [K.lerp(sx, to[0], p), K.lerp(sy, to[1], p) + K.bump(p) * b.look.S * 0.05]
  }
  if (!from && t < s.t0 + 0.1 * i) return null
  return to
}

/** 念到厂商名时 logo 放大回弹一下 */
const hopOf = (cue: ArenaCue | undefined, t: number): number => (cue ? K.bump(K.seg(t, cue.p, cue.p + 0.45)) : 0)

/** 白底资料卡（带描边和投影），k 是出现进度 */
function whiteCard(b: Build, bx: Box, k: number, order = 40): void {
  const L = b.look
  const r = L.S * 0.028
  K.shadowOf(b, bx.x, bx.y, bx.w, bx.h, { radius: r, order: order - 1, opacity: k })
  K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, fill: K.rgba(L.cardColor), radius: r, border: Math.max(1.5, L.S * 0.0018), borderColor: K.rgba(L.line), opacity: k, order })
}

// ── 2 底部横排：点到的升起放大，资料卡在上面展开 ───────────────────────

const dock: IntroVariant['draw'] = (b, s, cell, prev, prevCell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k0 = enter(b, s.t0)
  const clicked = clickedOf(s, t)
  const ls = S * 0.09 * L.logoK
  const rowV = L.land ? 0.78 : 0.765
  const span = Math.min(L.land ? 0.5 : 0.7, 0.16 * n)
  const pos = (i: number): [number, number] => P(cell, b, 0.5 + (n > 1 ? (i / (n - 1) - 0.5) * span : 0), rowV)
  for (let i = 0; i < n; i += 1) {
    const at = flyIn(b, s, prev, prevCell, i, pos(i))
    if (!at) continue
    const cue = s.cues.find((c) => c.i === i)
    const hk = clicked?.i === i ? K.easeOut(K.seg(t, clicked.c, clicked.c + 0.3)) * (1 - K.seg(t, clicked.x, clicked.x + 0.3)) : 0
    K.push(b, { kind: 'panel', x: at[0], y: at[1] - ls * 0.75, w: ls * 0.9, h: Math.max(3, S * 0.006), fill: K.rgba(L.accent), radius: S * 0.003, opacity: hk, order: 18 })
    K.logo(b, i, at[0], at[1] + hk * S * 0.035, ls * (1 + 0.25 * hk + 0.2 * hopOf(cue, t)), { order: 22 })
  }
  s.cues.forEach((cue, j) => {
    const [lx, ly] = pos(cue.i)
    const pc = s.cues[j - 1]
    const from: [number, number] = pc ? pos(pc.i) : P(cell, b, 0.7, 0.92)
    K.cursor(b, [from[0] + ls * 0.2, from[1] - ls * 0.3], [lx + ls * 0.18, ly - ls * 0.18], cue.c - 0.85, cue.c - 0.08, cue.c, cue.c + 0.45)
  })
  const cardB = L.land ? BX(cell, b, 0.08, 0.12, 0.5, 0.66) : BX(cell, b, 0.1, 0.08, 0.9, 0.41)
  const boardB = L.land ? BX(cell, b, 0.53, 0.12, 0.92, 0.66) : BX(cell, b, 0.1, 0.44, 0.9, 0.67)
  for (const cue of s.cues) {
    const k = openK(cue, t)
    const m = b.models[cue.i]
    if (k <= 0.003 || !m) continue
    // 从点到的那个 logo 往上展开
    const [lx] = pos(cue.i)
    const bx = { ...cardB, x: K.lerp(lx, cardB.x, K.easeOut(k)), y: cardB.y - (1 - k) * S * 0.06, w: cardB.w * K.lerp(0.3, 1, k), h: cardB.h * K.lerp(0.3, 1, k) }
    whiteCard(b, bx, k)
    if (k > 0.6) infoBlock(b, m, cardB, K.seg(k, 0.6, 1), cue.c + 0.2)
  }
  board(b, boardB, clicked, k0)
  note(b, cell, k0)
}

// ── 3 名片翻转：正面 logo + 名字，点开翻到背面是资料 ──────────────────

const flipcard: IntroVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k0 = enter(b, s.t0)
  const cardB = L.land ? BX(cell, b, 0.08, 0.14, 0.48, 0.8) : BX(cell, b, 0.16, 0.1, 0.84, 0.5)
  const boardB = L.land ? BX(cell, b, 0.53, 0.14, 0.92, 0.8) : BX(cell, b, 0.1, 0.55, 0.9, 0.8)
  for (const [j, cue] of s.cues.entries()) {
    const m = b.models[cue.i]
    if (!m) continue
    const start = j ? s.cues[j - 1].x + 0.2 : s.t0 + 0.5
    const inK = K.easeOut(K.seg(t, start, start + 0.45))
    const out = K.easeInOut(K.seg(t, cue.x, cue.x + 0.45))
    if (inK <= 0.003 || out >= 0.997) continue
    const ang = K.easeInOut(K.seg(t, cue.c, cue.c + 0.55)) * Math.PI
    const x = cardB.x + (1 - inK) * L.W * 0.5 - out * L.W * 0.6
    const front = ang < Math.PI / 2
    const ry = front ? ang : ang - Math.PI
    const bx = { ...cardB, x }
    const r = S * 0.03
    const op = inK * (1 - out)
    K.shadowOf(b, bx.x, bx.y, bx.w, bx.h, { ry, radius: r, order: 39, opacity: op })
    K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, ry, fill: K.rgba(L.cardColor), radius: r, border: Math.max(2, S * 0.003), borderColor: K.rgba(front ? L.accent : L.line), opacity: op, order: 40 })
    if (front) {
      K.logo(b, cue.i, bx.x, bx.y + bx.h * 0.12, Math.min(bx.w, bx.h) * 0.36 * (1 + 0.15 * hopOf(cue, t)), { ry, order: 42, opacity: op })
      K.text(b, m.provider, { size: S * 0.03, weight: 700, color: L.muted, maxW: bx.w * 0.85 }, bx.x, bx.y - bx.h * 0.18, 'cc', { ry, order: 42, opacity: op })
      K.text(b, m.model, { size: S * 0.046, weight: 900, color: L.ink, maxW: bx.w * 0.88, lines: 2, align: 'center', lineH: 1.1 }, bx.x, bx.y - bx.h * 0.32, 'cc', { ry, order: 42, opacity: op * K.easeOut(K.seg(t, cue.m - 0.1, cue.m + 0.3)) })
    } else {
      // 背面：资料（卡片转角减 180°，不镜像；字在快转正时才出来）
      const kk = op * K.seg(ang, Math.PI * 0.85, Math.PI)
      infoBlock(b, m, bx, kk, cue.c + 0.3, { order: 42 })
    }
  }
  board(b, boardB, clickedOf(s, t), k0)
  note(b, cell, k0)
}

// ── 4 侧抽屉：logo 在左列，资料和排行从右边整条抽屉滑出来 ─────────────

const drawer: IntroVariant['draw'] = (b, s, cell, prev, prevCell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k0 = enter(b, s.t0)
  const clicked = clickedOf(s, t)
  const ls = S * 0.085 * L.logoK
  // 原片在 logo 和抽屉中间（按原比例），抽屉拉开时也看得到
  const area = L.land ? BX(cell, b, 0.17, 0.1, 0.48, 0.84) : BX(cell, b, 0.23, 0.12, 0.51, 0.84)
  // 后面是原片（按原比例），抽屉拉开时压暗
  const open = Math.max(0, ...s.cues.map((c) => openK(c, t)))
  K.media(b, s.bg ?? '', K.fitIn(area, K.arOf(b, s.bg ?? '', 9 / 16)), { opacity: k0, order: 12, dim: 0.35 * open })
  const step = Math.min(L.land ? 0.14 : 0.11, 0.6 / Math.max(1, n))
  const pos = (i: number): [number, number] => P(cell, b, L.land ? 0.1 : 0.14, 0.47 + (i - (n - 1) / 2) * step)
  for (let i = 0; i < n; i += 1) {
    const at = flyIn(b, s, prev, prevCell, i, pos(i))
    if (!at) continue
    const on = clicked?.i === i ? K.easeOut(K.seg(t, clicked.c, clicked.c + 0.25)) : 0
    const side = ls * 1.42
    K.push(b, { kind: 'panel', x: at[0], y: at[1], w: side, h: side, fill: K.rgba(L.hl), radius: S * 0.024, opacity: on, order: 18 })
    K.logo(b, i, at[0], at[1], ls * (1 + 0.2 * hopOf(s.cues.find((c) => c.i === i), t)), { order: 22 })
  }
  s.cues.forEach((cue, j) => {
    const [lx, ly] = pos(cue.i)
    const pc = s.cues[j - 1]
    const from: [number, number] = pc ? pos(pc.i) : P(cell, b, 0.5, 0.8)
    K.cursor(b, [from[0] + ls * 0.2, from[1] - ls * 0.2], [lx + ls * 0.18, ly - ls * 0.18], cue.c - 0.85, cue.c - 0.08, cue.c, cue.c + 0.45)
  })
  const dB = L.land ? BX(cell, b, 0.51, 0.09, 0.93, 0.86) : BX(cell, b, 0.53, 0.09, 0.93, 0.86)
  for (const cue of s.cues) {
    const k = openK(cue, t)
    const m = b.models[cue.i]
    if (k <= 0.003 || !m) continue
    const bx = { ...dB, x: dB.x + (1 - K.easeOut(k)) * L.W * 0.55 }
    whiteCard(b, bx, Math.min(1, k * 2), 40)
    K.push(b, { kind: 'panel', x: bx.x - bx.w / 2 + S * 0.006, y: bx.y, w: Math.max(3, S * 0.008), h: bx.h * 0.9, fill: K.rgba(L.accent), radius: S * 0.004, opacity: k, order: 41 })
    const top = { ...bx, y: bx.y + bx.h * 0.2, h: bx.h * 0.58 }
    infoBlock(b, m, top, k, cue.c + 0.2, { order: 45 })
    board(b, { ...bx, y: bx.y - bx.h * 0.31, w: bx.w - S * 0.04, h: bx.h * 0.34 }, cue, k, 30)
  }
  note(b, cell, k0)
}

// ── 5 聚光舞台：logo 走到中间的聚光下，资料卡从地面升起 ───────────────

function glow(b: Build, x: number, y: number, w: number, h: number, k: number, order = 13): void {
  const col = K.wstr(b.v, 'introSpot', '#FFF1C9')
  const { src, key } = canvasTex(`introspot:${col}`, 256, 256, (g, cw, ch) => {
    const gr = g.createRadialGradient(cw / 2, ch * 0.1, 0, cw / 2, ch * 0.55, ch * 0.62)
    gr.addColorStop(0, col)
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.beginPath()
    g.moveTo(cw * 0.42, 0)
    g.lineTo(cw * 0.58, 0)
    g.lineTo(cw * 0.98, ch)
    g.lineTo(cw * 0.02, ch)
    g.closePath()
    g.fill()
  })
  K.push(b, { kind: 'panel', x, y, w, h, src, key, fit: 'stretch', opacity: k, order })
}

const spotlight: IntroVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k0 = enter(b, s.t0)
  const stage = L.land ? BX(cell, b, 0.07, 0.1, 0.6, 0.86) : BX(cell, b, 0.08, 0.1, 0.92, 0.66)
  K.push(b, { kind: 'panel', x: stage.x, y: stage.y, w: stage.w, h: stage.h, fill: K.rgba(K.wstr(b.v, 'stageColor', '#1C1F26')), radius: S * 0.03, opacity: k0, order: 10 })
  const sp = speakingOf(s, t)
  const ls = S * 0.12 * L.logoK
  const floorY = stage.y - stage.h * 0.3
  glow(b, stage.x - stage.w * 0.12, stage.y + stage.h * 0.02, stage.w * 0.5, stage.h * 0.96, k0 * (sp ? 1 : 0.4))
  // 地面一道亮线
  K.push(b, { kind: 'panel', x: stage.x, y: floorY - ls * 0.55, w: stage.w * 0.86, h: Math.max(2, S * 0.003), fill: [1, 1, 1, 0.25], opacity: k0, order: 11 })
  for (let i = 0; i < n; i += 1) {
    const cue = s.cues.find((c) => c.i === i)
    // 没轮到：在左边排队（小、暗）；轮到：走到聚光下；讲完：往右走下台
    const waitX = stage.x - stage.w * 0.42 + i * ls * 0.5
    const spotX = stage.x - stage.w * 0.12
    const go = cue ? K.easeInOut(K.seg(t, cue.p - 0.35, cue.p + 0.45)) : 0
    const off = cue ? K.easeInOut(K.seg(t, cue.x, cue.x + 0.5)) : 0
    const x = K.lerp(waitX, spotX, go) + off * stage.w * 0.6
    const hop = Math.abs(Math.sin(K.seg(t, (cue?.p ?? 0) - 0.35, (cue?.p ?? 0) + 0.45) * Math.PI * 3)) * S * 0.02 * (go < 1 ? 1 : 0)
    const sc = K.lerp(0.45, 1, go) * (1 - off * 0.5)
    const op = k0 * (1 - K.seg(off, 0.6, 1))
    if (op > 0.01) K.logo(b, i, x, floorY + hop + (ls * sc) / 2 - ls * 0.5, ls * sc, { opacity: op, order: 22, dim: go < 0.5 ? 0.4 : 0 })
  }
  for (const cue of s.cues) {
    const k = openK(cue, t)
    const m = b.models[cue.i]
    if (k <= 0.003 || !m) continue
    const cb = { x: stage.x + stage.w * 0.24, y: stage.y + stage.h * 0.04, w: stage.w * 0.44, h: stage.h * 0.82 }
    const bx = { ...cb, y: cb.y - (1 - K.easeOut(k)) * stage.h * 0.5 }
    K.glassCard(b, bx, k, 40)
    infoBlock(b, m, bx, k, cue.c + 0.2)
  }
  board(b, L.land ? BX(cell, b, 0.63, 0.1, 0.93, 0.86) : BX(cell, b, 0.08, 0.69, 0.92, 0.86), clickedOf(s, t), k0)
  note(b, cell, k0)
}

// ── 6 规格总表：每个厂商一行，讲到哪行哪行展开 ───────────────────────

const table: IntroVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k0 = enter(b, s.t0)
  const tb = L.land ? BX(cell, b, 0.06, 0.12, 0.62, 0.84) : BX(cell, b, 0.06, 0.1, 0.94, 0.56)
  const sp = speakingOf(s, t)
  const cols: Array<[string, (m: ArenaModel) => string, number]> = [
    ['模型', (m) => m.model, 2.3],
    ['参数量', (m) => m.params, 1],
    ['上下文', (m) => m.ctx, 1],
    ['输入', (m) => m.priceIn, 1.1],
    ['输出', (m) => m.priceOut, 1.1]
  ]
  const unit = tb.w / cols.reduce((a, c) => a + c[2], 0)
  const colX = (j: number): number => tb.x - tb.w / 2 + unit * cols.slice(0, j).reduce((a, c) => a + c[2], 0)
  const headH = Math.min(tb.h * 0.14, S * 0.07)
  // 讲到的那一行高一倍
  const grow = s.cues.map((c) => K.easeInOut(K.seg(t, c.p - 0.3, c.p + 0.2)) * (1 - K.easeInOut(K.seg(t, c.x, c.x + 0.3))))
  const weight = Array.from({ length: n }, (_, i) => 1 + 0.9 * (grow[s.cues.findIndex((c) => c.i === i)] ?? 0))
  const rowUnit = (tb.h - headH) / weight.reduce((a, w) => a + w, 0)
  const top = tb.y + tb.h / 2
  K.shadowOf(b, tb.x, tb.y, tb.w, tb.h, { radius: S * 0.024, order: 14, opacity: k0 }, 0.6)
  K.push(b, { kind: 'panel', x: tb.x, y: tb.y, w: tb.w, h: tb.h, fill: K.rgba(L.cardColor), radius: S * 0.024, border: Math.max(1.5, S * 0.0018), borderColor: K.rgba(L.line), opacity: k0, order: 14 })
  K.push(b, { kind: 'panel', x: tb.x, y: top - headH / 2, w: tb.w - 3, h: headH - 3, fill: K.rgba(L.soft), radius: S * 0.02, opacity: k0, order: 14.2 })
  cols.forEach(([label, , w], j) => K.text(b, label, { size: S * 0.028, weight: 800, color: L.ink, maxW: unit * w * 0.9, shrink: true }, colX(j) + (unit * w) / 2, top - headH / 2, 'cc', { opacity: k0, order: 30 }))
  let y = top - headH
  for (let i = 0; i < n; i += 1) {
    const m = b.models[i]
    const h = rowUnit * weight[i]
    const cy = y - h / 2
    const on = sp?.i === i
    const g = weight[i] - 1
    if (g > 0.01) K.push(b, { kind: 'panel', x: tb.x, y: cy, w: tb.w - 4, h: h - 3, fill: K.rgba(L.hl), opacity: k0 * Math.min(1, g * 1.5), order: 15 })
    if (i) K.hline(b, tb.x - tb.w / 2, tb.x + tb.w / 2, y, { opacity: k0, order: 16 })
    const ls = Math.min(h * 0.6, S * 0.06) * L.logoK
    K.logo(b, i, colX(0) + S * 0.02 + ls / 2, cy, ls, { opacity: k0, order: 22 })
    cols.forEach(([, get, w], j) => {
      const reveal = !on || !s.cues.find((c) => c.i === i) ? 1 : K.easeOut(K.seg(t, (s.cues.find((c) => c.i === i)?.c ?? 0) + j * 0.12, (s.cues.find((c) => c.i === i)?.c ?? 0) + 0.3 + j * 0.12))
      const x = j ? colX(j) + (unit * w) / 2 : colX(0) + S * 0.03 + ls
      const said = s.cues.find((c) => c.i === i)
      const shown = !said || t >= said.c || j === 0
      K.text(b, shown ? get(m) : '·', { size: S * (on ? 0.03 : 0.026), weight: j ? 800 : 900, color: L.ink, maxW: unit * w * (j ? 0.9 : 0.95) - (j ? 0 : ls + S * 0.02), shrink: true }, x, cy, j ? 'cc' : 'lc', { opacity: k0 * (j && on ? reveal : 1), order: 30 })
    })
    y -= h
  }
  board(b, L.land ? BX(cell, b, 0.65, 0.12, 0.94, 0.84) : BX(cell, b, 0.1, 0.6, 0.9, 0.85), clickedOf(s, t), k0)
  note(b, cell, k0)
}

// ── 7 选手卡：像球员卡，价格、上下文、排行画成能力条 ───────────────────

const numIn = (s: string): number => {
  const m = /(\d+(?:\.\d+)?)/.exec(s.replace(/,/g, ''))
  if (!m) return Number.NaN
  const n = Number(m[1])
  return /M\b|百万/i.test(s) ? n * 1000 : n
}

const player: IntroVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k0 = enter(b, s.t0)
  const cardB = L.land ? BX(cell, b, 0.08, 0.1, 0.42, 0.86) : BX(cell, b, 0.2, 0.08, 0.8, 0.6)
  // 能力条按这几位里谁最好算长短：价格越低越长，上下文越大越长，名次越靠前越长
  const all = b.models
  const score = (vals: number[], v: number, lowBetter: boolean): number => {
    const ok = vals.filter(Number.isFinite)
    if (!Number.isFinite(v) || !ok.length) return 0
    return lowBetter ? Math.min(...ok) / Math.max(1e-6, v) : v / Math.max(1e-6, Math.max(...ok))
  }
  for (const [j, cue] of s.cues.entries()) {
    const m = all[cue.i]
    if (!m) continue
    const start = j ? s.cues[j - 1].x + 0.15 : s.t0 + 0.4
    const inK = K.easeOut(K.seg(t, start, start + 0.45))
    const out = K.easeInOut(K.seg(t, cue.x, cue.x + 0.4))
    const op = inK * (1 - out)
    if (op <= 0.003) continue
    const bx = { ...cardB, x: cardB.x + (1 - inK) * L.W * 0.5 - out * L.W * 0.5, rz: (1 - inK) * 0.2 }
    const r = S * 0.03
    K.shadowOf(b, bx.x, bx.y, bx.w, bx.h, { radius: r, order: 39, opacity: op, rz: bx.rz })
    K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, rz: bx.rz, fill: K.rgba(L.cardColor), radius: r, border: Math.max(2, S * 0.004), borderColor: K.rgba(L.accent), opacity: op, order: 40 })
    const headH = bx.h * 0.36
    K.push(b, { kind: 'panel', x: bx.x, y: bx.y + bx.h / 2 - headH / 2 - S * 0.008, w: bx.w - S * 0.016, h: headH, rz: bx.rz, fill: K.rgba(L.accent), radius: r * 0.8, opacity: op, order: 41 })
    const d = headH * 0.62
    K.push(b, { kind: 'panel', x: bx.x, y: bx.y + bx.h / 2 - headH * 0.46, w: d, h: d, rz: bx.rz, fill: [1, 1, 1, 1], radius: d / 2, opacity: op, order: 42 })
    K.logo(b, cue.i, bx.x, bx.y + bx.h / 2 - headH * 0.46, d * 0.7 * (1 + 0.15 * hopOf(cue, t)), { rz: bx.rz, opacity: op, order: 43 })
    let y = bx.y + bx.h / 2 - headH - S * 0.04
    y -= K.text(b, m.model, { size: S * 0.04, weight: 900, color: L.ink, maxW: bx.w * 0.9, lines: 2, align: 'center', lineH: 1.1 }, bx.x, y, 'ct', { opacity: op * K.easeOut(K.seg(t, cue.m - 0.1, cue.m + 0.3)), order: 44 }).h
    K.text(b, m.provider, { size: S * 0.022, weight: 700, color: L.muted }, bx.x, y - S * 0.012, 'cc', { opacity: op, order: 44 })
    const stats: Array<[string, string, number]> = [
      ['输入价', m.priceIn, score(all.map((x) => numIn(x.priceIn)), numIn(m.priceIn), true)],
      ['输出价', m.priceOut, score(all.map((x) => numIn(x.priceOut)), numIn(m.priceOut), true)],
      ['上下文', m.ctx, score(all.map((x) => numIn(x.ctx)), numIn(m.ctx), false)],
      ['排行', m.rank, score(all.map((x) => numIn(x.rank)), numIn(m.rank), true)]
    ]
    const y0 = y - S * 0.05
    const rowH = (y0 - (bx.y - bx.h / 2 + S * 0.03)) / stats.length
    stats.forEach(([label, val, sc], r) => {
      const ry = y0 - rowH * (r + 0.5)
      const p = K.easeOut(K.seg(t, cue.c + r * 0.15, cue.c + 0.6 + r * 0.15))
      const left = bx.x - bx.w / 2 + S * 0.03
      const right = bx.x + bx.w / 2 - S * 0.03
      K.text(b, label, { size: S * 0.024, weight: 800, color: L.ink }, left, ry + rowH * 0.18, 'lc', { opacity: op, order: 44 })
      K.text(b, p > 0.2 ? val : '—', { size: S * 0.024, weight: 800, color: L.accent, maxW: bx.w * 0.5, shrink: true }, right, ry + rowH * 0.18, 'rc', { opacity: op, order: 44 })
      const bh = Math.max(5, S * 0.012)
      K.push(b, { kind: 'panel', x: (left + right) / 2, y: ry - rowH * 0.18, w: right - left, h: bh, fill: K.rgba(L.soft), radius: bh / 2, opacity: op, order: 44 })
      const w = (right - left) * Math.max(0.04, sc) * p
      if (sc > 0) K.push(b, { kind: 'panel', x: left + w / 2, y: ry - rowH * 0.18, w, h: bh, fill: K.rgba(L.accent2), radius: bh / 2, opacity: op, order: 44.5 })
    })
  }
  board(b, L.land ? BX(cell, b, 0.47, 0.1, 0.93, 0.86) : BX(cell, b, 0.1, 0.64, 0.9, 0.86), clickedOf(s, t), k0)
  note(b, cell, k0)
}

// ── 8 终端打印：资料在终端窗口里一行行打出来 ─────────────────────────

/** 深色终端窗：标题栏三个圆点 + 标题，返回内容区 */
export function terminalWin(b: Build, bx: Box, k: number, titleText: string, order = 20): Box {
  const L = b.look
  const { S } = L
  const bg = K.rgba(K.wstr(b.v, 'termBg', '#14161B'))
  const barH = Math.max(S * 0.045, bx.h * 0.08)
  K.shadowOf(b, bx.x, bx.y, bx.w, bx.h, { radius: S * 0.022, order, opacity: k })
  K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, fill: bg, radius: S * 0.022, opacity: k, order })
  K.push(b, { kind: 'panel', x: bx.x, y: bx.y + bx.h / 2 - barH / 2, w: bx.w, h: barH, fill: [1, 1, 1, 0.07], radius: S * 0.022, opacity: k, order: order + 0.1 })
    ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((c, j) => {
      const d = barH * 0.32
      K.push(b, { kind: 'panel', x: bx.x - bx.w / 2 + barH * 0.5 + j * d * 1.7, y: bx.y + bx.h / 2 - barH / 2, w: d, h: d, fill: K.rgba(c), radius: d / 2, opacity: k, order: order + 0.2 })
    })
  K.text(b, titleText, { size: barH * 0.36, weight: 600, color: '#9AA0AC', font: MONO, maxW: bx.w * 0.6 }, bx.x, bx.y + bx.h / 2 - barH / 2, 'cc', { opacity: k, order: order + 0.2 })
  return { x: bx.x, y: bx.y - barH / 2, w: bx.w, h: bx.h - barH }
}

const terminal: IntroVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k0 = enter(b, s.t0)
  const win = L.land ? BX(cell, b, 0.06, 0.12, 0.56, 0.84) : BX(cell, b, 0.07, 0.1, 0.93, 0.54)
  const ink = K.wstr(b.v, 'termInk', '#D7F5DD')
  const sp = speakingOf(s, t)
  const inner = terminalWin(b, win, k0, sp ? `ai-eval — ${b.models[sp.i]?.provider ?? ''}` : 'ai-eval')
  if (sp && b.models[sp.i]) {
    const m = b.models[sp.i]
    const fs = Math.min(S * 0.03, inner.h / 11)
    const lh = fs * 1.55
    const left = inner.x - inner.w / 2 + S * 0.03
    let y = inner.y + inner.h / 2 - S * 0.03 - lh / 2
    const cmd = `$ ai-eval info "${m.model}"`
    const typed = Array.from(cmd).slice(0, Math.round(Array.from(cmd).length * K.seg(t, sp.p - 0.3, sp.c - 0.1))).join('')
    const out = 1 - K.seg(t, sp.x, sp.x + 0.25)
    const cw = K.text(b, typed || ' ', { size: fs, weight: 700, color: ink, font: MONO, maxW: inner.w - S * 0.06 }, left, y, 'lc', { opacity: k0 * out, order: 30 }).w
    if (t < sp.c + 0.1 && Math.floor(t * 2.4) % 2 === 0) K.push(b, { kind: 'panel', x: left + cw + fs * 0.35, y, w: fs * 0.55, h: fs * 1.05, fill: K.rgba(ink), opacity: k0 * out, order: 31 })
    const lines: Array<[string, string]> = [['厂商', m.provider], ['模型', m.model], ...rowsOf(m), ['排行', m.rank]]
    lines.forEach(([label, val], r) => {
      y -= lh
      const lk = K.seg(t, sp.c + 0.15 + r * 0.22, sp.c + 0.25 + r * 0.22)
      if (lk <= 0) return
      K.text(b, `${label.padEnd(4, '　')}  ${val}`, { size: fs, weight: 600, color: r < 2 ? '#8FD3FF' : ink, font: MONO, maxW: inner.w - S * 0.06, shrink: true }, left, y, 'lc', { opacity: k0 * out * lk, order: 30 })
    })
    K.logo(b, sp.i, win.x + win.w / 2 - S * 0.05, inner.y + inner.h / 2 - S * 0.05, S * 0.06 * L.logoK, { opacity: k0 * out, order: 32 })
  }
  board(b, L.land ? BX(cell, b, 0.6, 0.12, 0.94, 0.84) : BX(cell, b, 0.1, 0.58, 0.9, 0.85), clickedOf(s, t), k0)
  note(b, cell, k0)
}

// ── 9 半圆转盘：logo 围成半圆，转到正上方的那个展开资料 ───────────────

const dial: IntroVariant['draw'] = (b, s, cell, prev, prevCell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k0 = enter(b, s.t0)
  const sp = speakingOf(s, t)
  const [cx, cy] = P(cell, b, 0.5, 0.86)
  const R = L.land ? L.H * 0.28 : L.W * 0.3
  const ls = S * 0.085 * L.logoK
  const gapA = Math.min(0.55, Math.PI / Math.max(2, n))
  // 转盘：讲到谁谁转到正上方（每次转动 0.6 秒，过头回弹一点）
  const target = sp ? s.cues.findIndex((c) => c === sp) : -0.6
  const tk = sp ? K.backOut(K.seg(t, sp.p - 0.4, sp.p + 0.2), 1.2) : 1
  const prevIdx = target > 0 ? target - 1 : target
  const rotIdx = K.lerp(prevIdx, target, tk)
  // 一道半圆底盘
  const disc = canvasTex(`dial:${L.soft}:${L.line}`, 512, 256, (g, w, h) => {
    g.fillStyle = L.soft
    g.strokeStyle = L.line
    g.lineWidth = 3
    g.beginPath()
    g.arc(w / 2, h, h - 3, Math.PI, 0)
    g.closePath()
    g.fill()
    g.stroke()
  })
  K.push(b, { kind: 'panel', x: cx, y: cy + R * 0.6, w: R * 2.4, h: R * 1.2, src: disc.src, key: disc.key, fit: 'stretch', opacity: k0, order: 10 })
  for (let i = 0; i < n; i += 1) {
    const j = s.cues.findIndex((c) => c.i === i)
    const a = Math.PI / 2 - ((j < 0 ? i : j) - rotIdx) * gapA
    const to: [number, number] = [cx + Math.cos(a) * R, cy + Math.sin(a) * R]
    const at = flyIn(b, s, prev, prevCell, i, to)
    if (!at) continue
    const front = Math.max(0, 1 - Math.abs(a - Math.PI / 2) / gapA)
    if (front > 0.5) K.push(b, { kind: 'panel', x: at[0], y: at[1], w: ls * 1.5, h: ls * 1.5, fill: K.rgba(L.cardColor), radius: ls * 0.75, border: Math.max(2, S * 0.004), borderColor: K.rgba(L.accent), opacity: k0 * front, order: 18 })
    K.logo(b, i, at[0], at[1], ls * (0.8 + 0.4 * front), { order: 22, opacity: k0 * K.lerp(0.5, 1, front) })
  }
  const cardB = L.land ? BX(cell, b, 0.08, 0.1, 0.48, 0.48) : BX(cell, b, 0.12, 0.08, 0.88, 0.38)
  for (const cue of s.cues) {
    const k = openK(cue, t)
    const m = b.models[cue.i]
    if (k <= 0.003 || !m) continue
    whiteCard(b, { ...cardB, y: cardB.y - (1 - k) * S * 0.05 }, k)
    infoBlock(b, m, { ...cardB, y: cardB.y - (1 - k) * S * 0.05 }, k, cue.c + 0.2)
  }
  board(b, L.land ? BX(cell, b, 0.52, 0.1, 0.92, 0.48) : BX(cell, b, 0.12, 0.41, 0.88, 0.57), clickedOf(s, t), k0)
  note(b, cell, k0)
}

// ── 10 拼合卡：资料卡由几块从四面飞来拼上，排行截图从卡后面抽出来 ───────

const puzzle: IntroVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k0 = enter(b, s.t0)
  const cardB = L.land ? BX(cell, b, 0.08, 0.12, 0.46, 0.84) : BX(cell, b, 0.14, 0.09, 0.86, 0.5)
  const boardTo = L.land ? BX(cell, b, 0.5, 0.12, 0.93, 0.84) : BX(cell, b, 0.1, 0.54, 0.9, 0.85)
  const sp = speakingOf(s, t)
  for (const cue of s.cues) {
    const m = b.models[cue.i]
    if (!m || cue !== sp) continue
    const out = K.easeInOut(K.seg(t, cue.x, cue.x + 0.35))
    // 头一块（logo + 名字）念到厂商名时飞进来，下面四块资料点开时一块块飞进来
    const pieces = 5
    const ph = cardB.h / pieces
    for (let r = 0; r < pieces; r += 1) {
      const t0 = r === 0 ? cue.p - 0.2 : cue.c + (r - 1) * 0.14
      const p = K.backOut(K.seg(t, t0, t0 + 0.5), 1.1)
      if (p <= 0.003) continue
      const dirs: Array<[number, number]> = [[0, 1], [-1, 0], [1, 0], [-1, -0.4], [1, -0.4]]
      const [dx, dy] = dirs[r]
      const y = cardB.y + cardB.h / 2 - ph * (r + 0.5)
      const bx = { x: cardB.x + dx * (1 - p) * L.W * 0.6, y: y + dy * (1 - p) * L.H * 0.4, w: cardB.w, h: ph - S * 0.006 }
      const op = Math.min(1, p * 1.5) * (1 - out)
      const rz = (1 - p) * (r % 2 ? 0.25 : -0.25)
      K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, rz, fill: K.rgba(r ? L.cardColor : L.hl), radius: S * 0.016, border: Math.max(1.5, S * 0.002), borderColor: K.rgba(L.line), opacity: op, order: 40 + r * 0.1 })
      if (r === 0) {
        const ls = bx.h * 0.62
        K.logo(b, cue.i, bx.x - bx.w / 2 + S * 0.025 + ls / 2, bx.y, ls, { rz, opacity: op, order: 41 })
        K.text(b, m.model, { size: Math.min(S * 0.036, bx.h * 0.3), weight: 900, color: L.ink, maxW: bx.w - ls - S * 0.07, lines: 2, lineH: 1.08 }, bx.x - bx.w / 2 + S * 0.05 + ls, bx.y + bx.h * 0.06, 'lc', { rz, opacity: op, order: 41 })
        K.text(b, m.provider, { size: S * 0.02, weight: 600, color: L.muted }, bx.x - bx.w / 2 + S * 0.05 + ls, bx.y - bx.h * 0.3, 'lc', { rz, opacity: op, order: 41 })
      } else {
        const [label, val] = rowsOf(m)[r - 1]
        K.text(b, label, { size: S * 0.03, weight: 700, color: L.ink }, bx.x - bx.w / 2 + S * 0.03, bx.y, 'lc', { rz, opacity: op, order: 41 })
        K.text(b, val, { size: S * 0.03, weight: 800, color: L.ink, maxW: bx.w * 0.5, shrink: true }, bx.x + bx.w / 2 - S * 0.03, bx.y, 'rc', { rz, opacity: op, order: 41 })
      }
    }
    // 排行截图：拼好以后从卡片后面抽出来（往右 / 往下）
    const pull = K.easeInOut(K.seg(t, cue.c + 0.9, cue.c + 1.5))
    const bb = { x: K.lerp(cardB.x, boardTo.x, pull), y: K.lerp(cardB.y, boardTo.y, pull), w: K.lerp(cardB.w * 0.9, boardTo.w, pull), h: K.lerp(cardB.h * 0.6, boardTo.h, pull) }
    if (pull > 0.003) board(b, bb, cue, pull * (1 - out))
  }
  note(b, cell, k0)
}

// ── 登记 ───────────────────────────────────────────────────────────────

export const INTRO_VARIANTS: Record<string, IntroVariant> = {
  dock: { label: '底部横排，点到的升起，资料卡在上面展开', draw: dock },
  flipcard: { label: '名片翻转（正面 logo，背面资料）', draw: flipcard },
  drawer: { label: '侧抽屉（资料和排行从右边滑出）', draw: drawer },
  spotlight: { label: '聚光舞台（logo 走到聚光下）', draw: spotlight },
  table: { label: '规格总表（讲到哪行展开哪行）', draw: table },
  player: { label: '选手卡（价格、上下文、排行画成能力条）', draw: player },
  terminal: { label: '终端打印', draw: terminal },
  dial: { label: '半圆转盘', draw: dial },
  puzzle: { label: '拼合卡（排行截图从卡后抽出）', draw: puzzle }
}

const INTRO = 'vIntro'
export const INTRO_PARAMS: MotionParamDef[] = [
  { ...C('introSpot', '模型介绍 · 聚光颜色', '#FFF1C9'), when: [{ key: INTRO, is: ['spotlight'] }] },
  { ...C('stageColor', '模型介绍 · 舞台底色', '#1C1F26'), when: [{ key: INTRO, is: ['spotlight'] }] },
  // 终端窗模型介绍、提示词（终端命令、代码编辑器）都用
]
export const TERM_PARAMS: MotionParamDef[] = [
  { ...C('termBg', '终端 / 代码窗底色', '#14161B'), whenAny: [{ key: INTRO, is: ['terminal'] }, { key: 'vPrompt', is: ['terminal', 'editor'] }] },
  { ...C('termInk', '终端 / 代码窗字色', '#D7F5DD'), whenAny: [{ key: INTRO, is: ['terminal'] }, { key: 'vPrompt', is: ['terminal', 'editor'] }] }
]
export const INTRO_USES: Record<string, [string, string[]]> = {}
