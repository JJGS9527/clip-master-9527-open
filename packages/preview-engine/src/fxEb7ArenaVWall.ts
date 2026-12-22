/**
 * 三维动效 风格21 舞台 · 分镜 10 同屏对比的其余呈现方式（第 1 种「一排成片轮流放原声」在 fxEb7Arena.ts 的 drawWall）。
 * 从左到右每条成片轮流放一段原声（turns）：轮到的那条用带声音的那一段画面、描主强调色边、右上角喇叭和底下进度，别的压暗。
 * 成片都按自己的比例放（不裁）。
 */
import type { ArenaScene, ArenaTurn, Box, Build, Cell } from './fxEb7Arena'
import { R } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { BX, K, P, deviceFrame, enter, filmStrip } from './fxEb7ArenaVarKit'

type WallScene = Extract<ArenaScene, { k: 'wall' }>
export type WallVariant = { label: string; draw: (b: Build, s: WallScene, cell: Cell, turns: ArenaTurn[]) => void }

/** 现在轮到谁放原声，和「轮到」的进度（进来 0.35 秒、出去 0.25 秒） */
export function activeOf(b: Build, turns: ArenaTurn[]): { u: ArenaTurn | undefined; focus: number } {
  const t = b.t
  const u = turns.find((x) => t >= x.t0 && t < x.t1)
  return { u, focus: u ? K.easeOut(K.seg(t, u.t0, u.t0 + 0.35)) * (1 - K.seg(t, u.t1 - 0.25, u.t1)) : 0 }
}

/** 一条成片：按比例放进 bx（不裁），轮到的描边 + 喇叭 + 进度，没轮到的压暗；返回实际画面那一块 */
export function wallItem(b: Build, s: { res: string[] }, turns: ArenaTurn[], i: number, bx: Box, k: number, o: { order?: number; z?: number; rx?: number; ry?: number; rz?: number; radius?: number; scaleOn?: number } = {}): Box {
  const L = b.look
  const { S } = L
  const { u, focus } = activeOf(b, turns)
  const on = u?.i === i
  const slot = on && u?.slot ? u.slot : s.res[i] ?? ''
  const dimAll = K.clamp(K.wnum(b.v, 'wallDim', 0.45), 0, 0.9)
  const sc = on ? 1 + (o.scaleOn ?? 0.04) * focus : 1 - 0.02 * focus
  const f = K.fitIn({ ...bx, w: bx.w * sc, h: bx.h * sc }, K.arOf(b, slot, K.arOf(b, s.res[0] ?? '', 9 / 16)))
  const rot = { z: o.z, rx: o.rx, ry: o.ry, rz: o.rz }
  K.media(b, slot, f, { ...rot, opacity: k, order: (o.order ?? 13) + (on ? 2 : 0), dim: on ? 0 : dimAll * focus, ...(o.radius !== undefined ? { radius: o.radius } : {}), ...(on ? { border: Math.max(2, S * 0.005) * focus, borderColor: K.rgba(L.accent) } : {}) })
  if (on && focus > 0.01 && u) {
    const d = S * 0.05
    const ord = (o.order ?? 13) + 4
    K.push(b, { kind: 'panel', x: f.x + f.w / 2 - d * 0.8, y: f.y + f.h / 2 - d * 0.8, w: d, h: d, ...rot, fill: K.rgba(L.accent), radius: d / 2, opacity: focus * k, order: ord })
    K.icon(b, 'speaker', '#ffffff', f.x + f.w / 2 - d * 0.8, f.y + f.h / 2 - d * 0.8, d * 0.58, { ...rot, opacity: focus * k, order: ord + 1 })
    const p = K.seg(b.t, u.t0, u.t1)
    const bh = Math.max(4, S * 0.008)
    K.push(b, { kind: 'panel', x: f.x - f.w / 2 + (f.w * p) / 2, y: f.y - f.h / 2 - S * 0.018, w: f.w * p, h: bh, ...rot, fill: K.rgba(L.accent), radius: bh / 2, opacity: focus * k, order: ord })
  }
  return f
}

/** 编号胶囊 A / B / C */
export function letter(b: Build, i: number, x: number, y: number, k: number, size = 0.034, order = 34): void {
  const L = b.look
  K.pill(b, String.fromCharCode(65 + i), x, y, { size: L.S * size, fill: K.rgba(i % 2 ? L.accent2 : L.accent), color: '#ffffff', anchor: 'cc', minW: L.S * size * 3, opacity: k, order })
}

/** 同屏对比的标题（空着不画） */
function wallTitle(b: Build, cell: Cell, k: number): void {
  const s = K.wstr(b.v, 'wallTitle', '')
  if (!s) return
  const [x, y] = P(cell, b, 0.5, b.look.land ? 0.1 : 0.12)
  K.text(b, s, { size: b.look.S * 0.05, weight: 900, color: b.look.ink, maxW: b.look.W * 0.8 }, x, y, 'cc', { opacity: k, order: 30 })
}

const aspect0 = (b: Build, s: WallScene): number => K.arOf(b, s.res[0] ?? '', 9 / 16)
/** 成片框大小：在 maxW × maxH 里按比例 */
// 横屏上下空间少：框再矮一点，上下的编号、logo 不压卡片边
const sizeIn = (b: Build, s: WallScene, maxW: number, maxH: number): [number, number] => K.fitBox(maxW, maxH * (b.look.land ? 0.84 : 1), aspect0(b, s))

// ── 2 宫格墙：两条一行、四条 2×2、六条 3×2 ────────────────────────────

const grid: WallVariant['draw'] = (b, s, cell, turns) => {
  const L = b.look
  const { S } = L
  const n = b.models.length
  const k = enter(b, s.t0)
  wallTitle(b, cell, k)
  const cols = n <= 2 ? 2 : n <= 4 ? 2 : 3
  const rows = Math.ceil(n / cols)
  const area = L.land ? BX(cell, b, 0.12, 0.12, 0.88, 0.86) : BX(cell, b, 0.09, 0.14, 0.91, 0.86)
  const cw = area.w / cols
  const ch = area.h / rows
  for (let i = 0; i < n; i += 1) {
    const r = Math.floor(i / cols)
    const c = i % cols
    const inRow = Math.min(cols, n - r * cols)
    const x = area.x + (c - (inRow - 1) / 2) * cw
    const y = area.y + area.h / 2 - ch * (r + 0.5)
    const kk = enter(b, s.t0, i * 0.08)
    // 每格：白底卡片，上面成片，下面一条 logo + 编号
    const tile = { x, y, w: cw - S * 0.025, h: ch - S * 0.025 }
    K.push(b, { kind: 'panel', x: tile.x, y: tile.y, w: tile.w, h: tile.h, fill: K.rgba(L.soft), radius: S * 0.02, opacity: kk, order: 11 })
    const foot = Math.min(S * 0.09, tile.h * 0.16)
    wallItem(b, s, turns, i, { x: tile.x, y: tile.y + foot / 2, w: tile.w - S * 0.03, h: tile.h - foot - S * 0.03 }, kk)
    K.logo(b, i, tile.x - S * 0.03, tile.y - tile.h / 2 + foot * 0.55, foot * 0.62, { opacity: kk, order: 22 })
    letter(b, i, tile.x + S * 0.05, tile.y - tile.h / 2 + foot * 0.55, kk, 0.026)
  }
}

// ── 3 弧形屏：成片沿弧形排开，像环幕影院 ───────────────────────────────

const arc: WallVariant['draw'] = (b, s, cell, turns) => {
  const L = b.look
  const { S } = L
  const n = b.models.length
  const k = enter(b, s.t0)
  wallTitle(b, cell, k)
  const ang = (K.clamp(K.wnum(b.v, 'wallArc', 22), 0, 50) * Math.PI) / 180
  const [w, h] = sizeIn(b, s, (L.W * 0.78) / n, L.H * (L.land ? 0.58 : 0.5))
  const [, cy] = P(cell, b, 0.5, L.land ? 0.45 : 0.44)
  for (let i = 0; i < n; i += 1) {
    const rel = n > 1 ? i / (n - 1) - 0.5 : 0
    const x = cell.x + rel * (n - 1) * w * 1.04
    const kk = enter(b, s.t0, i * 0.08)
    // 两边的往里转、往前凑一点（像弯过来的银幕）
    const f = wallItem(b, s, turns, i, { x, y: cy, w, h }, kk, { ry: -rel * ang * 2, z: Math.abs(rel) * S * 0.12 })
    letter(b, i, x, f.y + f.h / 2 + S * 0.05, kk)
    K.logo(b, i, x, f.y - f.h / 2 - S * 0.08, S * 0.08 * L.logoK, { opacity: kk, order: 22 })
  }
}

// ── 4 轮流放大：轮到的那条放大到中间，别的缩成一排在下面 ───────────────

const zoom: WallVariant['draw'] = (b, s, cell, turns) => {
  const L = b.look
  const { S } = L
  const n = b.models.length
  const k = enter(b, s.t0)
  wallTitle(b, cell, k)
  const { u, focus } = activeOf(b, turns)
  const [bw, bh] = sizeIn(b, s, L.W * (L.land ? 0.5 : 0.6), L.H * (L.land ? 0.56 : 0.5))
  const [sw, sh] = sizeIn(b, s, (L.W * 0.7) / Math.max(2, n), L.H * 0.2)
  const [, bigY] = P(cell, b, 0.5, L.land ? 0.4 : 0.38)
  const [, rowY] = P(cell, b, 0.5, L.land ? 0.79 : 0.76)
  // 没轮到谁时一排大的并排；轮到谁，谁放大到中间、别的缩到下面一排
  const [iw, ih] = sizeIn(b, s, (L.W * 0.8) / n - S * 0.03, L.H * (L.land ? 0.56 : 0.48))
  const [, midY] = P(cell, b, 0.5, L.land ? 0.45 : 0.44)
  const f0 = K.easeInOut(focus)
  for (let i = 0; i < n; i += 1) {
    const on = u?.i === i
    const ix = cell.x + (i - (n - 1) / 2) * (iw + S * 0.03)
    const rx = cell.x + (i - (n - 1) / 2) * (sw + S * 0.03)
    const [tx, ty, tw, th] = on ? [cell.x, bigY, bw, bh] : [rx, rowY, sw, sh]
    const kk = enter(b, s.t0, i * 0.08)
    const f = wallItem(b, s, turns, i, { x: K.lerp(ix, tx, f0), y: K.lerp(midY, ty, f0), w: K.lerp(iw, tw, f0), h: K.lerp(ih, th, f0) }, kk, { order: on ? 16 : 13, scaleOn: 0 })
    letter(b, i, f.x - f.w / 2 + S * 0.04, f.y + f.h / 2 - S * 0.03, kk, 0.026, 40)
    K.logo(b, i, f.x, f.y - f.h / 2 - S * 0.045, S * (on ? 0.07 : 0.05) * L.logoK, { opacity: kk, order: 22 })
  }
}

// ── 5 高低错落：一高一低交错排 ─────────────────────────────────────────

const stagger: WallVariant['draw'] = (b, s, cell, turns) => {
  const L = b.look
  const { S } = L
  const n = b.models.length
  const k = enter(b, s.t0)
  wallTitle(b, cell, k)
  const off = K.clamp(K.wnum(b.v, 'staggerOff', 0.08), 0, 0.2)
  const [w, h] = sizeIn(b, s, (L.W * 0.8) / n - S * 0.02, L.H * (L.land ? 0.56 : 0.5))
  const [, cy] = P(cell, b, 0.5, L.land ? 0.46 : 0.45)
  for (let i = 0; i < n; i += 1) {
    const x = cell.x + (i - (n - 1) / 2) * (w + S * 0.03)
    const y = cy + (i % 2 ? -1 : 1) * L.H * off
    const kk = enter(b, s.t0, i * 0.08)
    const f = wallItem(b, s, turns, i, { x, y, w, h }, kk, { rz: (i % 2 ? 1 : -1) * 0.02 })
    letter(b, i, x, i % 2 ? f.y - f.h / 2 - S * 0.045 : f.y + f.h / 2 + S * 0.045, kk)
    K.logo(b, i, x, i % 2 ? f.y + f.h / 2 + S * 0.06 : f.y - f.h / 2 - S * 0.06, S * 0.07 * L.logoK, { opacity: kk, order: 22 })
  }
}

// ── 6 叠放轮换：前后叠成一摞，轮到的移到最前面 ─────────────────────────

const deck: WallVariant['draw'] = (b, s, cell, turns) => {
  const L = b.look
  const { S } = L
  const n = b.models.length
  const k = enter(b, s.t0)
  wallTitle(b, cell, k)
  const { u } = activeOf(b, turns)
  // 叠放顺序：轮到的在最前；没轮到时第一条在前（换的时候用 0.4 秒挪过去）
  const front = u?.i ?? 0
  const sw = u ? K.easeInOut(K.seg(b.t, u.t0, u.t0 + 0.45)) : 1
  const [w, h] = sizeIn(b, s, L.W * (L.land ? 0.4 : 0.6), L.H * (L.land ? 0.58 : 0.52))
  const [, cy] = P(cell, b, 0.5, L.land ? 0.45 : 0.44)
  const depthOf = (i: number, f0: number): number => (((i - f0) % n) + n) % n
  const prevFront = u ? (u.i - 1 + n) % n : 0
  const items = Array.from({ length: n }, (_, i) => ({ i, d: K.lerp(depthOf(i, prevFront), depthOf(i, front), sw) }))
  items.sort((p, q) => q.d - p.d)
  for (const { i, d } of items) {
    const kk = enter(b, s.t0, i * 0.08)
    const x = cell.x + d * w * 0.22
    const y = cy + d * S * 0.025
    const sc = 1 - d * 0.1
    const f = wallItem(b, s, turns, i, { x, y, w: w * sc, h: h * sc }, kk, { order: 20 - d * 2, rz: d * 0.04 })
    letter(b, i, f.x - f.w / 2 + S * 0.05, f.y + f.h / 2 - S * 0.035, kk, 0.026, 40 - d)
  }
  const ls = S * 0.07 * L.logoK
  for (let i = 0; i < n; i += 1) {
    const [x, y] = P(cell, b, n > 1 ? 0.5 + (i / (n - 1) - 0.5) * 0.3 : 0.5, L.land ? 0.84 : 0.8)
    K.logo(b, i, x, y, ls * (i === front ? 1.2 : 0.9), { opacity: k * (i === front ? 1 : 0.5), order: 22 })
  }
}

// ── 7 胶片条：成片嵌在胶片格里横排，轮到的那格走到中间 ─────────────────

const film: WallVariant['draw'] = (b, s, cell, turns) => {
  const L = b.look
  const { S } = L
  const n = b.models.length
  const k = enter(b, s.t0)
  wallTitle(b, cell, k)
  const [w, h] = sizeIn(b, s, L.W * 0.36, L.H * (L.land ? 0.5 : 0.44))
  const gap = w * 1.12
  const { u } = activeOf(b, turns)
  const want = u ? u.i : (n - 1) / 2
  const prev = u ? Math.max(0, u.i - 1) : want
  const shift = K.lerp(u && u.i > 0 ? prev : want, want, u ? K.easeInOut(K.seg(b.t, u.t0, u.t0 + 0.6)) : 1)
  const [, cy] = P(cell, b, 0.5, L.land ? 0.46 : 0.44)
  const strip = { x: cell.x, y: cy, w: K.cardRect(L, cell).w - (L.cardInset + L.cardEdgeW) * 2 - S * 0.01, h: h * 1.3 }
  filmStrip(b, strip, k, -shift * gap, 10)
  for (let i = 0; i < n; i += 1) {
    const x = cell.x + (i - shift) * gap
    const op = 1 - K.seg(Math.abs(x - cell.x), strip.w * 0.38, strip.w * 0.5)
    const kk = enter(b, s.t0, i * 0.08) * op
    wallItem(b, s, turns, i, { x, y: cy, w, h }, kk, { radius: S * 0.004 })
    letter(b, i, x, cy - strip.h / 2 - S * 0.045, kk)
    K.logo(b, i, x, cy + strip.h / 2 + S * 0.05, S * 0.06 * L.logoK, { opacity: kk, order: 22 })
  }
}

// ── 8 手机一排：每条成片放进一部手机，轮到的那部抬起来 ─────────────────

const phones: WallVariant['draw'] = (b, s, cell, turns) => {
  const L = b.look
  const { S } = L
  const n = b.models.length
  const k = enter(b, s.t0)
  wallTitle(b, cell, k)
  const [w, h] = sizeIn(b, s, (L.W * 0.7) / n - S * 0.04, L.H * (L.land ? 0.56 : 0.46))
  const [, cy] = P(cell, b, 0.5, L.land ? 0.45 : 0.44)
  const { u, focus } = activeOf(b, turns)
  for (let i = 0; i < n; i += 1) {
    const lift = u?.i === i ? focus * S * 0.04 : 0
    const x = cell.x + (i - (n - 1) / 2) * (w + S * 0.08)
    const kk = enter(b, s.t0, i * 0.08)
    const screen = { x, y: cy + lift, w, h }
    deviceFrame(b, screen, 'phone', kk, 11)
    wallItem(b, s, turns, i, screen, kk, { order: 12, radius: Math.min(w, h) * 0.1, scaleOn: 0 })
    letter(b, i, x, cy - h / 2 - S * 0.075, kk)
    K.logo(b, i, x, cy + h / 2 + S * 0.075 + lift, S * 0.06 * L.logoK, { opacity: kk, order: 22 })
  }
}

// ── 9 投票板：每条下面一块大编号牌，轮到的那块亮 ───────────────────────

const plates: WallVariant['draw'] = (b, s, cell, turns) => {
  const L = b.look
  const { S } = L
  const n = b.models.length
  const k = enter(b, s.t0)
  wallTitle(b, cell, k)
  const [w, h] = sizeIn(b, s, (L.W * 0.8) / n - S * 0.03, L.H * (L.land ? 0.5 : 0.44))
  const [, cy] = P(cell, b, 0.5, L.land ? 0.38 : 0.37)
  const { u, focus } = activeOf(b, turns)
  for (let i = 0; i < n; i += 1) {
    const x = cell.x + (i - (n - 1) / 2) * (w + S * 0.04)
    const kk = enter(b, s.t0, i * 0.08)
    const f = wallItem(b, s, turns, i, { x, y: cy, w, h }, kk)
    const on = u?.i === i ? focus : 0
    const pw = Math.min(w, S * 0.2)
    const ph = S * 0.12
    const py = f.y - f.h / 2 - S * 0.04 - ph / 2
    K.push(b, { kind: 'panel', x, y: py, w: pw, h: ph, fill: K.rgba(on > 0.5 ? (i % 2 ? L.accent2 : L.accent) : L.soft), radius: S * 0.02, border: Math.max(2, S * 0.003), borderColor: K.rgba(i % 2 ? L.accent2 : L.accent), opacity: kk, order: 20 })
    K.text(b, String.fromCharCode(65 + i), { size: ph * 0.62, weight: 900, color: on > 0.5 ? '#ffffff' : i % 2 ? L.accent2 : L.accent }, x, py, 'cc', { opacity: kk, order: 22 })
    K.logo(b, i, x, py - ph / 2 - S * 0.05, S * 0.06 * L.logoK, { opacity: kk, order: 22 })
  }
}

// ── 10 圆桌：成片围成一圈朝向中心，镜头慢慢绕着转（转到背面的淡掉） ─────

const round: WallVariant['draw'] = (b, s, cell, turns) => {
  const L = b.look
  const { S } = L
  const n = b.models.length
  const k = enter(b, s.t0)
  wallTitle(b, cell, k)
  const F = Math.max(3, n)
  const [w, h] = sizeIn(b, s, L.W * 0.3, L.H * (L.land ? 0.5 : 0.4))
  const speed = K.clamp(K.wnum(b.v, 'roundSpeed', 0.05), 0, 0.3)
  const { u, focus } = activeOf(b, turns)
  // 平时慢慢转；轮到谁放原声就把谁转到正前方
  const idle = (b.t - s.t0) * speed * Math.PI * 2
  const target = u ? (-u.i / F) * Math.PI * 2 : idle
  const rot = u ? K.lerp(idle, target, focus) : idle
  const R = L.W * 0.3
  const [, cy] = P(cell, b, 0.5, L.land ? 0.45 : 0.44)
  const items = Array.from({ length: n }, (_, i) => {
    const th = (i / F) * Math.PI * 2 + rot
    return { i, th, c: Math.cos(th) }
  }).sort((p, q) => p.c - q.c)
  for (const { i, th, c } of items) {
    const kk = enter(b, s.t0, i * 0.08)
    const x = cell.x + Math.sin(th) * R
    // 像从斜上方看圆桌：后面的小、往上抬、压在后面；卡片朝圆心转一点（最多 35°，不会转到背面看到镜像）
    const wr = Math.atan2(Math.sin(th), Math.cos(th))
    const sc = K.lerp(0.62, 1, (1 + c) / 2)
    const f = wallItem(b, s, turns, i, { x, y: cy + (1 - c) * h * 0.22, w: w * sc, h: h * sc }, kk, { ry: K.clamp(wr, -0.6, 0.6), order: 12 + c * 4 })
    letter(b, i, x, f.y + f.h / 2 + S * 0.05, kk)
    K.logo(b, i, x, f.y - f.h / 2 - S * 0.07, S * 0.06 * L.logoK, { opacity: kk, order: 22 })
  }
}

// ── 登记 ───────────────────────────────────────────────────────────────

export const WALL_VARIANTS: Record<string, WallVariant> = {
  grid: { label: '宫格墙（四条 2×2、六条 3×2）', draw: grid },
  arc: { label: '弧形屏', draw: arc },
  zoom: { label: '轮流放大到中间', draw: zoom },
  stagger: { label: '高低错落', draw: stagger },
  deck: { label: '叠放轮换', draw: deck },
  film: { label: '胶片条', draw: film },
  phones: { label: '手机一排', draw: phones },
  plates: { label: '投票板（大编号牌）', draw: plates },
  round: { label: '圆桌（转到轮到的那条）', draw: round }
}

const WL = 'vWall'
export const WALL_PARAMS: MotionParamDef[] = [
  { ...R('wallArc', '同屏对比 · 弧形屏弯度', 'look', 0, 50, 1, 22, '°'), when: [{ key: WL, is: ['arc'] }] },
  { ...R('staggerOff', '同屏对比 · 高低错开多少', 'transform', 0, 0.2, 0.005, 0.08), when: [{ key: WL, is: ['stagger'] }] },
  { ...R('roundSpeed', '同屏对比 · 圆桌慢转速度（圈 / 秒）', 'anim', 0, 0.3, 0.005, 0.05), when: [{ key: WL, is: ['round'] }] }
]
export const WALL_USES: Record<string, [string, string[]]> = {}
