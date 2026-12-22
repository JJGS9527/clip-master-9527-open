/**
 * 三维动效 风格21 舞台 · 分镜 5 剪辑过程的其余呈现方式（第 1 种「两路录屏 + 进度条 + 用时卡」在 fxEb7Arena.ts 的 drawRun）。
 * 两路录屏（剪辑高手9527、AI 客户端）都按录屏本身的比例放（不裁）；进度条在 bar 那几秒走完，走完后用时卡的数字一行行出来。
 */
import type { ArenaScene, Box, Build, Cell } from './fxEb7Arena'
import type { Rgba } from './fxEb7ArenaGl'
import { C, R } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { BX, K, P, bar, canvasTex, deviceFrame, enter, statCard } from './fxEb7ArenaVarKit'

type RunScene = Extract<ArenaScene, { k: 'run' }>
export type RunVariant = { label: string; draw: (b: Build, s: RunScene, cell: Cell) => void }

const progOf = (b: Build, s: RunScene): number => K.easeInOut(K.seg(b.t, s.bar[0], s.bar[1]))
const labels = (b: Build): Array<[string, Rgba]> => [
  [K.wstr(b.v, 'editorLabel', '剪辑高手 9527'), K.rgba(b.look.accent)],
  [K.wstr(b.v, 'clientLabel', '豆包电脑版'), K.rgba(b.look.accent2)]
]

/** 一路录屏（深色框按录屏比例收窄），标签贴在框左上方 */
function rec(b: Build, s: RunScene, j: number, bx: Box, k: number, o: { order?: number; label?: boolean } = {}): Box {
  const L = b.look
  const panel = K.recPanel(b, j ? s.b : s.a, bx, k, o.order ?? 12, 'fit')
  if (o.label !== false) {
    const [txt, fill] = labels(b)[j]
    K.pill(b, txt, panel.x - panel.w / 2, panel.y + panel.h / 2 + L.S * 0.032, { size: L.S * 0.028, fill, color: '#ffffff', opacity: k, order: (o.order ?? 12) + 22 })
  }
  return panel
}

/** logo + 厂商名 / 模型名（左对齐，名字宽度不超过 maxW） */
function nameTag(b: Build, i: number, x: number, y: number, ls: number, maxW: number, k: number): void {
  const L = b.look
  const m = b.models[i]
  if (!m) return
  K.logo(b, i, x + ls / 2, y, ls, { opacity: k, order: 22 })
  K.text(b, m.provider, { size: L.S * 0.038, weight: 900, color: L.accent, maxW, shrink: true }, x + ls * 1.15, y + L.S * 0.012, 'lc', { opacity: k, order: 30 })
  K.text(b, m.model, { size: L.S * 0.019, weight: 600, color: L.muted, maxW, shrink: true }, x + ls * 1.15, y - L.S * 0.026, 'lc', { opacity: k, order: 30 })
}

/** 下面一排：logo + 名字 | 进度条 + 百分比 | 用时卡（和默认一样的几样东西，摆在给的这一行） */
function bottomRow(b: Build, s: RunScene, cell: Cell, v: number, k: number, o: { u0?: number; u1?: number } = {}): void {
  const L = b.look
  const { S } = L
  const u0 = o.u0 ?? (L.land ? 0.08 : 0.1)
  const u1 = o.u1 ?? (L.land ? 0.92 : 0.9)
  const [x0, y] = P(cell, b, u0, v)
  const [x1] = P(cell, b, u1, v)
  const span = x1 - x0
  const ls = S * 0.08 * L.logoK
  nameTag(b, s.i, x0, y, ls, span * 0.22, k)
  const b0 = x0 + span * 0.34
  const b1 = x0 + span * 0.58
  const p = progOf(b, s)
  bar(b, b0, b1, y, p, k)
  K.text(b, `${Math.round(p * 100)}%`, { size: S * 0.028, weight: 800, color: L.accent, maxW: span * 0.07, shrink: true }, b1 + S * 0.012, y, 'lc', { opacity: k, order: 30 })
  statCard(b, s.i, { x: x0 + span * 0.83, y, w: span * 0.34, h: Math.min(S * 0.12, L.H * 0.09) }, k, s.bar[1] + 0.2)
}

// ── 2 左右双屏 + 底下进度条 ─────────────────────────────────────────────

const duo: RunVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const k = enter(b, s.t0)
  const boxes = L.land ? [BX(cell, b, 0.07, 0.17, 0.495, 0.74), BX(cell, b, 0.505, 0.17, 0.93, 0.74)] : [BX(cell, b, 0.09, 0.2, 0.495, 0.66), BX(cell, b, 0.505, 0.2, 0.91, 0.66)]
  boxes.forEach((bx, j) => rec(b, s, j, bx, enter(b, s.t0, j * 0.12)))
  bottomRow(b, s, cell, L.land ? 0.82 : 0.76, k)
}

// ── 3 主屏 + 画中画：软件录屏为主，AI 客户端在角上小窗 ─────────────────

const pip: RunVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const main = rec(b, s, 0, L.land ? BX(cell, b, 0.08, 0.15, 0.92, 0.74) : BX(cell, b, 0.09, 0.15, 0.91, 0.7), k)
  // 小窗：主屏右下角，白边，晚 0.3 秒弹出来
  const pk = K.backOut(K.seg(b.t, s.t0 + 1, s.t0 + 1.5), 1.3)
  const sw = main.w * 0.38
  const small = { x: main.x + main.w / 2 - sw / 2 - S * 0.02, y: main.y - main.h / 2 + sw * 0.4 + S * 0.02, w: sw, h: sw * 0.8 }
  K.push(b, { kind: 'panel', x: small.x, y: small.y, w: small.w + S * 0.012, h: small.h + S * 0.012, fill: [1, 1, 1, 1], radius: S * 0.02, opacity: pk, order: 30 })
  rec(b, s, 1, small, pk, { order: 31 })
  bottomRow(b, s, cell, L.land ? 0.82 : 0.79, k)
}

// ── 4 斜放双屏：两块屏在空间里斜着相对 ─────────────────────────────────

const angled: RunVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const ang = (K.clamp(K.wnum(b.v, 'runAngle', 28), 5, 60) * Math.PI) / 180
    ;[0, 1].forEach((j) => {
      const kk = enter(b, s.t0, j * 0.12)
      const bx = L.land ? BX(cell, b, j ? 0.5 : 0.08, 0.17, j ? 0.92 : 0.5, 0.72) : BX(cell, b, j ? 0.5 : 0.08, 0.22, j ? 0.92 : 0.5, 0.64)
      const a = K.arOf(b, j ? s.b : s.a, 16 / 10)
      const f = K.fitIn(bx, a)
      const sg = j ? -1 : 1
      const o = { ry: sg * ang, z: -S * 0.05 }
      K.shadowOf(b, f.x, f.y, f.w, f.h, { ...o, radius: S * 0.02, order: 12, opacity: kk })
      K.push(b, { kind: 'panel', x: f.x, y: f.y, w: f.w + S * 0.016, h: f.h + S * 0.016, ...o, fill: [0.09, 0.098, 0.12, 1], radius: S * 0.02, opacity: kk, order: 12 })
      K.media(b, j ? s.b : s.a, f, { ...o, opacity: kk, order: 12.2, fit: 'stretch', radius: S * 0.012 }, 0)
      const [txt, fill] = labels(b)[j]
      K.pill(b, txt, f.x, f.y + f.h / 2 + S * 0.045, { size: S * 0.028, fill, color: '#ffffff', anchor: 'cc', opacity: kk, order: 34 })
    })
  bottomRow(b, s, cell, L.land ? 0.82 : 0.76, k)
}

// ── 5 监控墙：两路录屏 + 进度格 + 用时格，像监控宫格 ───────────────────

const monitor: RunVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = enter(b, s.t0)
  const grid = BX(cell, b, 0.08, 0.12, 0.92, L.land ? 0.86 : 0.84)
  K.push(b, { kind: 'panel', x: grid.x, y: grid.y, w: grid.w, h: grid.h, fill: K.rgba(K.wstr(b.v, 'monitorColor', '#101216')), radius: S * 0.024, opacity: k, order: 10 })
  const g = S * 0.012
  const cw = (grid.w - g * 3) / 2
  const ch = (grid.h - g * 3) / 2
  const cellAt = (c: number, r: number): Box => ({ x: grid.x - grid.w / 2 + g + cw / 2 + c * (cw + g), y: grid.y + grid.h / 2 - g - ch / 2 - r * (ch + g), w: cw, h: ch })
  const pane = (bx: Box, txt: string, kk: number): void => {
    K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, fill: [0.06, 0.065, 0.08, 1], radius: S * 0.01, opacity: kk, order: 11 })
    K.text(b, txt, { size: S * 0.018, weight: 800, color: '#C9CED8', maxW: bx.w * 0.8, shrink: true }, bx.x - bx.w / 2 + S * 0.016, bx.y + bx.h / 2 - S * 0.018, 'lc', { opacity: kk, order: 40 })
    // 录制红点一闪一闪
    if (Math.floor(t * 1.6) % 2 === 0) K.push(b, { kind: 'panel', x: bx.x + bx.w / 2 - S * 0.02, y: bx.y + bx.h / 2 - S * 0.018, w: S * 0.012, h: S * 0.012, fill: [0.95, 0.2, 0.2, 1], radius: S * 0.006, opacity: kk, order: 40 })
  }
    ;[0, 1].forEach((j) => {
      const bx = cellAt(j, 0)
      const kk = enter(b, s.t0, j * 0.1)
      pane(bx, `CAM 0${j + 1} · ${labels(b)[j][0]}`, kk)
      const f = K.fitIn({ ...bx, h: bx.h - S * 0.05, y: bx.y - S * 0.012 }, K.arOf(b, j ? s.b : s.a, 16 / 10))
      K.media(b, j ? s.b : s.a, f, { opacity: kk, order: 12, fit: 'stretch', radius: S * 0.006 }, 0)
    })
  const c3 = cellAt(0, 1)
  const k3 = enter(b, s.t0, 0.2)
  pane(c3, 'CAM 03 · 进度', k3)
  K.logo(b, s.i, c3.x, c3.y + c3.h * 0.12, Math.min(c3.h * 0.36, S * 0.1) * L.logoK, { opacity: k3, order: 22 })
  const p = progOf(b, s)
  bar(b, c3.x - c3.w * 0.38, c3.x + c3.w * 0.38, c3.y - c3.h * 0.22, p, k3, { color: L.accent2 })
  K.text(b, `${Math.round(p * 100)}%`, { size: S * 0.03, weight: 900, color: '#ffffff' }, c3.x, c3.y - c3.h * 0.36, 'cc', { opacity: k3, order: 30 })
  const c4 = cellAt(1, 1)
  const k4 = enter(b, s.t0, 0.3)
  pane(c4, 'CAM 04 · 用时', k4)
  statCard(b, s.i, { x: c4.x, y: c4.y - S * 0.012, w: c4.w * 0.86, h: c4.h * 0.66 }, k4, s.bar[1] + 0.2, { order: 20 })
}

// ── 6 笔记本 + 平板：软件录屏放进笔记本屏幕，AI 客户端放进平板 ─────────

const laptop: RunVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const areas = L.land ? [BX(cell, b, 0.1, 0.17, 0.58, 0.66), BX(cell, b, 0.64, 0.2, 0.9, 0.66)] : [BX(cell, b, 0.12, 0.14, 0.88, 0.44), BX(cell, b, 0.24, 0.5, 0.76, 0.7)]
  areas.forEach((area, j) => {
    const kk = enter(b, s.t0, j * 0.12)
    const f = K.fitIn(area, K.arOf(b, j ? s.b : s.a, 16 / 10))
    const body = deviceFrame(b, f, j ? 'tablet' : 'laptop', kk, 11)
    K.media(b, j ? s.b : s.a, f, { opacity: kk, order: 12, fit: 'stretch', radius: S * 0.006 }, 0)
    const [txt, fill] = labels(b)[j]
    K.pill(b, txt, body.x - body.w / 2, body.y + body.h / 2 + S * 0.03, { size: S * 0.026, fill, color: '#ffffff', opacity: kk, order: 34 })
  })
  bottomRow(b, s, cell, 0.8, k)
}

// ── 7 时间卷轴：录屏在上，下面一条时间轴，一根扫描线跟着进度走 ─────────

const scroll: RunVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const boxes = L.land ? [BX(cell, b, 0.08, 0.15, 0.495, 0.6), BX(cell, b, 0.505, 0.15, 0.92, 0.6)] : [BX(cell, b, 0.09, 0.12, 0.91, 0.35), BX(cell, b, 0.09, 0.4, 0.91, 0.63)]
  boxes.forEach((bx, j) => rec(b, s, j, bx, enter(b, s.t0, j * 0.12)))
  const m = b.models[s.i]
  const [x0, y] = P(cell, b, 0.1, L.land ? 0.71 : 0.69)
  const [x1] = P(cell, b, 0.9, 0)
  const p = progOf(b, s)
  K.hline(b, x0, x1, y, { width: Math.max(3, S * 0.005), color: L.ink, opacity: k, order: 20 })
  // 十格刻度，走过的变主强调色
  for (let q = 0; q <= 10; q += 1) K.vline(b, K.lerp(x0, x1, q / 10), y - S * (q % 5 ? 0.012 : 0.022), y + S * (q % 5 ? 0.012 : 0.022), { width: Math.max(2, S * 0.003), color: q / 10 <= p ? L.accent : L.muted, opacity: k, order: 20 })
  const xp = K.lerp(x0, x1, p)
  K.push(b, { kind: 'panel', x: (x0 + xp) / 2, y, w: xp - x0, h: Math.max(6, S * 0.01), fill: K.rgba(L.accent), radius: S * 0.005, opacity: k, order: 21 })
  K.vline(b, xp, y - S * 0.05, y + S * 0.05, { width: Math.max(3, S * 0.005), color: L.accent2, opacity: k, order: 22 })
  K.logo(b, s.i, xp, y + S * 0.08, S * 0.06 * L.logoK, { opacity: k, order: 23 })
  K.text(b, '0:00', { size: S * 0.022, weight: 700, color: L.muted }, x0, y - S * 0.05, 'lc', { opacity: k, order: 30 })
  K.text(b, p >= 1 ? m?.time ?? '' : '…', { size: S * 0.026, weight: 900, color: L.ink }, x1, y - S * 0.05, 'rc', { opacity: k, order: 30 })
  statCard(b, s.i, BX(cell, b, 0.55, L.land ? 0.77 : 0.76, 0.9, L.land ? 0.86 : 0.85), k, s.bar[1] + 0.2)
  const [nx, ny] = P(cell, b, 0.1, L.land ? 0.815 : 0.805)
  nameTag(b, s.i, nx, ny, S * 0.07 * L.logoK, L.W * 0.3, k)
}

// ── 8 跑道：进度条做成跑道，logo 跑到终点线 ─────────────────────────────

const track: RunVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = enter(b, s.t0)
  const boxes = L.land ? [BX(cell, b, 0.08, 0.13, 0.495, 0.55), BX(cell, b, 0.505, 0.13, 0.92, 0.55)] : [BX(cell, b, 0.09, 0.12, 0.91, 0.32), BX(cell, b, 0.09, 0.37, 0.91, 0.57)]
  boxes.forEach((bx, j) => rec(b, s, j, bx, enter(b, s.t0, j * 0.12)))
  const tr = L.land ? BX(cell, b, 0.09, 0.62, 0.66, 0.84) : BX(cell, b, 0.1, 0.61, 0.9, 0.75)
  const col = K.wstr(b.v, 'trackColor', '#D9583B')
  K.push(b, { kind: 'panel', x: tr.x, y: tr.y, w: tr.w, h: tr.h, fill: K.rgba(col), radius: tr.h / 2, opacity: k, order: 14 })
  // 跑道线：三条白线分出两条道
  for (const f of [-0.33, 0, 0.33]) K.hline(b, tr.x - tr.w / 2 + tr.h * 0.4, tr.x + tr.w / 2 - tr.h * 0.4, tr.y + f * tr.h, { width: Math.max(2, S * 0.003), color: '#ffffff', opacity: k * 0.85, order: 15 })
  // 终点线：黑白格
  const fx = tr.x + tr.w / 2 - tr.h * 0.55
  const q = tr.h / 6
  for (let r = 0; r < 6; r += 1) for (let c = 0; c < 2; c += 1) K.push(b, { kind: 'panel', x: fx + (c - 0.5) * q, y: tr.y + tr.h / 2 - q * (r + 0.5), w: q, h: q, fill: (r + c) % 2 ? [1, 1, 1, 1] : [0.08, 0.08, 0.1, 1], opacity: k, order: 16 })
  const p = progOf(b, s)
  const x = K.lerp(tr.x - tr.w / 2 + tr.h * 0.5, fx - q * 1.5, p)
  const hop = p > 0 && p < 1 ? Math.abs(Math.sin(t * 12)) * S * 0.012 : 0
  const ls = tr.h * 0.62 * L.logoK
  K.push(b, { kind: 'panel', x, y: tr.y + tr.h * 0.17 + hop, w: ls * 1.15, h: ls * 1.15, fill: [1, 1, 1, 1], radius: ls * 0.6, opacity: k, order: 17 })
  K.logo(b, s.i, x, tr.y + tr.h * 0.17 + hop, ls * 0.85, { opacity: k, order: 18 })
  K.text(b, `${Math.round(p * 100)}%`, { size: S * 0.026, weight: 900, color: '#ffffff' }, x, tr.y - tr.h * 0.25, 'cc', { opacity: k, order: 18 })
  const cb = L.land ? BX(cell, b, 0.69, 0.62, 0.92, 0.84) : BX(cell, b, 0.5, 0.77, 0.92, 0.86)
  statCard(b, s.i, cb, k, s.bar[1] + 0.2)
  if (!L.land) {
    const [nx, ny] = P(cell, b, 0.09, 0.815)
    nameTag(b, s.i, nx, ny, S * 0.065 * L.logoK, L.W * 0.26, k)
  }
}

// ── 9 环形进度：中间一个圆环进度，两块录屏在两边 ───────────────────────

function ringTex(b: Build, p: number): { src: HTMLCanvasElement; key: string } {
  const L = b.look
  const q = Math.round(p * 100)
  return canvasTex(`ring:${q}:${L.accent}:${L.soft}`, 256, 256, (g, w) => {
    g.lineCap = 'round'
    g.lineWidth = w * 0.1
    g.strokeStyle = L.soft
    g.beginPath()
    g.arc(w / 2, w / 2, w * 0.42, 0, Math.PI * 2)
    g.stroke()
    if (q > 0) {
      g.strokeStyle = L.accent
      g.beginPath()
      g.arc(w / 2, w / 2, w * 0.42, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * q) / 100)
      g.stroke()
    }
  })
}

const ring: RunVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const boxes = L.land ? [BX(cell, b, 0.07, 0.17, 0.36, 0.7), BX(cell, b, 0.64, 0.17, 0.93, 0.7)] : [BX(cell, b, 0.09, 0.12, 0.91, 0.33), BX(cell, b, 0.09, 0.65, 0.91, 0.86)]
  boxes.forEach((bx, j) => rec(b, s, j, bx, enter(b, s.t0, j * 0.12)))
  const p = progOf(b, s)
  const [cx, cy] = P(cell, b, 0.5, L.land ? 0.44 : 0.48)
  const d = L.land ? L.H * 0.34 : L.H * 0.17
  const tex = ringTex(b, p)
  K.push(b, { kind: 'panel', x: cx, y: cy, w: d, h: d, src: tex.src, key: tex.key, fit: 'stretch', opacity: k, order: 20 })
  K.logo(b, s.i, cx, cy + d * 0.12, d * 0.3 * L.logoK, { opacity: k, order: 21 })
  K.text(b, `${Math.round(p * 100)}%`, { size: d * 0.16, weight: 900, color: L.accent }, cx, cy - d * 0.16, 'cc', { opacity: k, order: 21 })
  // 用时卡：横屏在圆环下面，竖屏在圆环右边
  const cb = L.land ? BX(cell, b, 0.36, 0.76, 0.64, 0.86) : { x: cx + d * 0.5 + L.W * 0.17, y: cy, w: L.W * 0.3, h: d * 0.6 }
  statCard(b, s.i, cb, k, s.bar[1] + 0.2)
  const m = b.models[s.i]
  if (m && !L.land) K.text(b, m.provider, { size: S * 0.034, weight: 900, color: L.accent, maxW: L.W * 0.26, shrink: true }, cx - d * 0.5 - S * 0.03, cy, 'rc', { opacity: k, order: 30 })
}

// ── 10 秒表：大秒表走一圈，录屏在上面 ──────────────────────────────────

function watchTex(b: Build, p: number): { src: HTMLCanvasElement; key: string } {
  const L = b.look
  const q = Math.round(p * 120)
  return canvasTex(`watch:${q}:${L.ink}:${L.accent2}:${L.cardColor}`, 320, 360, (g, w, h) => {
    const r = w * 0.44
    const cx = w / 2
    const cy = h - r - w * 0.04
    g.fillStyle = L.ink
    g.fillRect(cx - w * 0.05, cy - r - w * 0.12, w * 0.1, w * 0.08)
    g.fillRect(cx - w * 0.1, cy - r - w * 0.16, w * 0.2, w * 0.05)
    g.fillStyle = L.cardColor
    g.strokeStyle = L.ink
    g.lineWidth = w * 0.035
    g.beginPath()
    g.arc(cx, cy, r, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    for (let i = 0; i < 60; i += 1) {
      const a = (i / 60) * Math.PI * 2
      const l = i % 5 ? 0.06 : 0.12
      g.lineWidth = i % 5 ? w * 0.008 : w * 0.016
      g.beginPath()
      g.moveTo(cx + Math.sin(a) * r * 0.9, cy - Math.cos(a) * r * 0.9)
      g.lineTo(cx + Math.sin(a) * r * (0.9 - l), cy - Math.cos(a) * r * (0.9 - l))
      g.stroke()
    }
    // 走过的扇形 + 指针
    const a = (q / 120) * Math.PI * 2
    g.fillStyle = L.accent2 + '33'
    g.beginPath()
    g.moveTo(cx, cy)
    g.arc(cx, cy, r * 0.78, -Math.PI / 2, -Math.PI / 2 + a)
    g.closePath()
    g.fill()
    g.strokeStyle = L.accent2
    g.lineWidth = w * 0.018
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(cx, cy)
    g.lineTo(cx + Math.sin(a) * r * 0.78, cy - Math.cos(a) * r * 0.78)
    g.stroke()
    g.fillStyle = L.accent2
    g.beginPath()
    g.arc(cx, cy, w * 0.03, 0, Math.PI * 2)
    g.fill()
  })
}

const watch: RunVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const boxes = L.land ? [BX(cell, b, 0.08, 0.15, 0.4, 0.62), BX(cell, b, 0.42, 0.15, 0.74, 0.62)] : [BX(cell, b, 0.09, 0.12, 0.91, 0.32), BX(cell, b, 0.09, 0.37, 0.91, 0.57)]
  boxes.forEach((bx, j) => rec(b, s, j, bx, enter(b, s.t0, j * 0.12)))
  const p = progOf(b, s)
  const tex = watchTex(b, p)
  const wb = L.land ? BX(cell, b, 0.76, 0.14, 0.92, 0.62) : BX(cell, b, 0.1, 0.6, 0.37, 0.86)
  const [w, h] = K.fitBox(wb.w, wb.h, 320 / 360)
  K.push(b, { kind: 'panel', x: wb.x, y: wb.y, w, h, src: tex.src, key: tex.key, fit: 'stretch', opacity: k, order: 20 })
  const m = b.models[s.i]
  // 秒表旁边：数字计时（走完停在总用时）、logo、用时卡
  const sec = K.secondsOf(m?.time ?? '') || 0
  const shown = Math.round(sec * p)
  const clock = `${Math.floor(shown / 60)} 分 ${shown % 60} 秒`
  const [tx, ty] = L.land ? P(cell, b, 0.08, 0.72) : P(cell, b, 0.4, 0.66)
  K.text(b, p > 0 ? clock : '0 分 0 秒', { size: S * 0.05, weight: 900, color: L.ink }, tx, ty, 'lc', { opacity: k, order: 30 })
  const [nx, ny] = L.land ? P(cell, b, 0.08, 0.82) : P(cell, b, 0.4, 0.74)
  nameTag(b, s.i, nx, ny, S * 0.06 * L.logoK, L.W * 0.22, k)
  statCard(b, s.i, L.land ? BX(cell, b, 0.56, 0.7, 0.92, 0.86) : BX(cell, b, 0.4, 0.79, 0.92, 0.87), k, s.bar[1] + 0.2)
}

// ── 登记 ───────────────────────────────────────────────────────────────

export const RUN_VARIANTS: Record<string, RunVariant> = {
  duo: { label: '左右双屏 + 底下进度条', draw: duo },
  pip: { label: '主屏 + 画中画', draw: pip },
  angled: { label: '斜放双屏', draw: angled },
  monitor: { label: '监控墙（四宫格）', draw: monitor },
  laptop: { label: '笔记本 + 平板', draw: laptop },
  scroll: { label: '时间卷轴（扫描线跟着进度走）', draw: scroll },
  track: { label: '跑道（logo 跑到终点）', draw: track },
  ring: { label: '环形进度', draw: ring },
  watch: { label: '秒表', draw: watch }
}

const RN = 'vRun'
export const RUN_PARAMS: MotionParamDef[] = [
  { ...C('monitorColor', '剪辑过程 · 监控墙底色', '#101216'), when: [{ key: RN, is: ['monitor'] }] },
  { ...C('trackColor', '剪辑过程 · 跑道颜色', '#D9583B'), when: [{ key: RN, is: ['track'] }] },
  { ...R('runAngle', '剪辑过程 · 两块屏斜着的角度', 'look', 5, 60, 1, 28, '°'), when: [{ key: RN, is: ['angled'] }] }
]
export const RUN_USES: Record<string, [string, string[]]> = {}
