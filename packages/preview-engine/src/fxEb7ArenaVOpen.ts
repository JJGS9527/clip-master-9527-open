/**
 * 三维动效 风格21 舞台 · 分镜 1 开场的其余呈现方式（第 1 种「时钟环」在 fxEb7Arena.ts 的 drawOpen）。
 * 都是正面看的成片卡片（白卡片，上面成片按原比例不裁，下面一条白边放 logo），转到背面前淡出，不会看到镜像的字。
 */
import type { ArenaScene, Build, Cell } from './fxEb7Arena'
import { C, R, sec } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { K, P, canvasTex, filmStrip, stepper } from './fxEb7ArenaVarKit'

type OpenScene = Extract<ArenaScene, { k: 'open' }>
export type OpenVariant = { label: string; draw: (b: Build, s: OpenScene, cell: Cell, next: ArenaScene | undefined) => void; logoPos?: (b: Build, s: OpenScene, cell: Cell, i: number, t: number) => [number, number] }

const STRIP = 0.22
const PAD = 0.024

/** 开场的卡片张数（不到 3 个模型补原片）和第 j 张放哪一路 */
function facesOf(b: Build, s: OpenScene): { F: number; n: number; slot: (j: number) => string } {
  const n = Math.max(1, b.models.length)
  const F = Math.max(3, n)
  return { F, n, slot: (j) => (j < n ? s.faces[j] ?? '' : s.src ?? s.faces[j % n] ?? '') }
}

/** 卡片大小：高按画幅定（再乘「卡片大小倍数」和 k），宽按第一条成片的比例 */
function faceSize(b: Build, s: OpenScene, k = 1): [number, number] {
  const L = b.look
  let fh = (L.land ? L.H * 0.56 : L.H * 0.4) * K.clamp(K.wnum(b.v, 'ringSize', 1), 0.6, 1.4) * k
  const a0 = K.arOf(b, s.faces[0] || s.src || '', 9 / 16)
  let fw = fh * ((1 - STRIP - PAD) * a0 + PAD * 2)
  const maxW = fh * (L.land ? 1.5 : 1.05)
  if (fw > maxW) {
    fh *= maxW / fw
    fw = maxW
  }
  return [fw, fh]
}

type Face = { j?: number; x: number; y: number; z?: number; rx?: number; ry?: number; rz?: number; w: number; h: number; op: number; blur?: number; dim?: number; order: number }

/** 画一张成片卡片，返回 logo 的位置（不算旋转） */
function face(b: Build, s: OpenScene, j: number, f: Face, logoGone: boolean, showLogo = true): [number, number] {
  const L = b.look
  const { n, slot } = facesOf(b, s)
  const sl = slot(j)
  const pad = f.h * PAD
  const strip = f.h * STRIP
  const cr = Math.min(f.w, f.h) * 0.1
  const o3 = { z: f.z, rx: f.rx, ry: f.ry, rz: f.rz, opacity: f.op }
  if (f.op <= 0.005) return [f.x, f.y - f.h / 2 + strip / 2]
  K.shadowOf(b, f.x, f.y, f.w, f.h, { ...o3, radius: cr, order: f.order })
  K.push(b, { kind: 'panel', x: f.x, y: f.y, w: f.w, h: f.h, ...o3, fill: K.rgba(L.cardColor), radius: cr, border: Math.max(1, L.S * 0.0018), borderColor: K.rgba(L.line), order: f.order })
  const vh = f.h - strip - pad
  const area = { x: f.x, y: f.y + f.h / 2 - pad - vh / 2, w: f.w - pad * 2, h: vh }
  K.media(b, sl, K.fitIn(area, K.arOf(b, sl, area.w / area.h)), { ...o3, radius: cr * 0.75, blur: f.blur ?? 0, dim: f.dim ?? 0, order: f.order + 0.2 }, 0)
  const ly = f.y - f.h / 2 + strip / 2
  if (j < n && showLogo && !logoGone) K.logo(b, j, f.x, ly, strip * 0.62, { ...o3, order: f.order + 0.4 })
  else if (j >= n) K.text(b, K.wstr(b.v, 'origLabel', '原片'), { size: strip * 0.32, weight: 800, color: L.muted }, f.x, ly, 'cc', { ...o3, order: f.order + 0.4 })
  return [f.x, ly]
}

/** 片名 + 副标题（和默认一样在上面） */
function openTitle(b: Build, s: OpenScene, cell: Cell, v = b.look.land ? 0.15 : 0.165): void {
  const { S, land, muted } = b.look
  const k = K.easeOut(K.seg(b.t, s.t0 + 0.3, s.t0 + 1.2))
  const [tx, ty] = P(cell, b, 0.5, v)
  K.title(b, K.wstr(b.v, 'title', 'AI 剪辑大测评'), tx, ty + (1 - k) * S * 0.03, S * (land ? 0.08 : 0.088), k)
  K.text(b, K.wstr(b.v, 'subtitle', ''), { size: S * 0.032, weight: 600, color: muted, maxW: b.look.W * 0.8 }, tx, ty - S * 0.075, 'cc', { opacity: k, order: 50 })
}

const pop = (b: Build, s: OpenScene, j: number): number => K.backOut(K.seg(b.t, s.t0 + 0.12 * j, s.t0 + 0.12 * j + 0.6), 1.4)
const gone = (b: Build, next: ArenaScene | undefined): boolean => next?.k === 'intro' && b.t >= next.t0
const dirOf = (b: Build): number => (K.wstr(b.v, 'ringDir', 'cw') === 'ccw' ? -1 : 1)
/** 折到 -F/2..F/2 */
const wrapRel = (x: number, F: number): number => x - F * Math.round(x / F)

// ── 2 中心大屏 + 后排轮换 ─────────────────────────────────────────────

function stageLayout(b: Build, s: OpenScene, cell: Cell, t: number): Face[] {
  const L = b.look
  const { F } = facesOf(b, s)
  const [fw, fh] = faceSize(b, s, 1.05)
  const rot = stepper(b, t, s.t0 + 0.9) * dirOf(b)
  const dim = K.clamp(K.wnum(b.v, 'openDim', 0.45), 0, 0.9)
  const blur = K.clamp(K.wnum(b.v, 'ringBlur', 0.55), 0, 1)
  const cy = cell.y - L.H * (L.land ? 0.08 : 0.04)
  return Array.from({ length: F }, (_, j) => {
    // 一圈俯看是椭圆：正前方大、清楚；后面半圈小、压暗、往上抬一点（卡片一直正对镜头）
    const th = (wrapRel(j - rot, F) / F) * Math.PI * 2
    const front = (1 + Math.cos(th)) / 2
    const sc = K.lerp(0.5, 1.25, front ** 1.6)
    return { x: cell.x + Math.sin(th) * L.W * 0.33, y: cy + (1 - front) * fh * 0.42, z: -(1 - front) * L.S * 0.3, w: fw * sc, h: fh * sc, op: 1, dim: dim * (1 - front ** 2), blur: blur * (1 - front ** 3), order: 10 + front * 8 }
  })
}

// ── 3 主卡 + 两侧小卡斜放，整排左右滑 ────────────────────────────────

function flowLayout(b: Build, s: OpenScene, cell: Cell, t: number): Face[] {
  const L = b.look
  const { F } = facesOf(b, s)
  const [fw, fh] = faceSize(b, s, 1.05)
  const rot = stepper(b, t, s.t0 + 0.9) * dirOf(b)
  const ang = (K.clamp(K.wnum(b.v, 'ringSpread', 30), 10, 60) * Math.PI) / 180
  const cy = cell.y - L.H * (L.land ? 0.07 : 0.025)
  return Array.from({ length: F }, (_, j) => {
    const rel = wrapRel(j - rot, F)
    const a = Math.min(1, Math.abs(rel))
    const sg = Math.sign(rel)
    const sc = K.lerp(1.22, 0.8, a)
    const x = sg * (a * fw * 0.78 + Math.max(0, Math.abs(rel) - 1) * fw * 0.3)
    return { x: cell.x + x, y: cy, z: -a * L.S * 0.16, ry: -sg * a * Math.min(1.2, ang * 2.2), w: fw * sc, h: fh * sc, op: 1 - K.seg(Math.abs(rel), Math.min(1.25, F / 2 - 0.2), F / 2), order: 18 - a * 6 }
  })
}

// ── 4 多面棱柱 ─────────────────────────────────────────────────────────

function prismLayout(b: Build, s: OpenScene, cell: Cell, t: number): Face[] {
  const L = b.look
  const { F } = facesOf(b, s)
  const [fw, fh] = faceSize(b, s, 1.1)
  const rot = stepper(b, t, s.t0 + 0.9) * dirOf(b)
  // 至少五面（卡片不够时轮着放）：正面一张，两边各露出一面斜着的，看得出是棱柱
  const NF = Math.max(5, F)
  const a = (Math.PI * 2) / NF
  // 每一面贴着棱柱的一个面：中心到面的距离按面宽和面数算，相邻两面正好接上
  const R = fw / (2 * Math.tan(Math.PI / NF))
  const cy = cell.y - L.H * (L.land ? 0.07 : 0.025)
  return Array.from({ length: NF }, (_, q) => {
    const th = wrapRel(q - rot, NF) * a
    const c = Math.cos(th)
    return { j: q % F, x: cell.x + R * Math.sin(th), y: cy, z: R * c - R, ry: th, w: fw, h: fh, op: K.seg(c, 0.05, 0.3), order: 10 + c * 8 }
  })
}

// ── 5 扇形牌阵（展开 → 合拢 → 再展开） ─────────────────────────────────

function fanLayout(b: Build, s: OpenScene, cell: Cell, t: number): Face[] {
  const L = b.look
  const { F } = facesOf(b, s)
  const [fw, fh] = faceSize(b, s, 0.95)
  const spread = (K.clamp(K.wnum(b.v, 'fanSpread', 16), 4, 40) * Math.PI) / 180
  const cyc = K.clamp(K.wnum(b.v, 'fanCycle', 4), 1.5, 12)
  // 开合：0.6 秒展开，停一会儿，合拢，再展开（一个来回 fanCycle 秒）
  const lt = Math.max(0, t - s.t0 - 0.3)
  const ph = (lt % cyc) / cyc
  const open = lt < cyc * 0.2 ? K.easeOut(lt / (cyc * 0.2)) : K.lerp(1, 0.15, K.easeInOut(K.seg(ph, 0.55, 0.75)) * (1 - K.easeInOut(K.seg(ph, 0.82, 1))))
  const pivotY = cell.y - L.H * (L.land ? 0.07 : 0.03) - fh * 1.1
  const R = fh * 1.1
  return Array.from({ length: F }, (_, j) => {
    const a = (j - (F - 1) / 2) * spread * open
    return { x: cell.x + Math.sin(a) * R, y: pivotY + Math.cos(a) * R, rz: -a, w: fw, h: fh, op: 1, order: 10 + j * 0.5 + (j === Math.floor(F / 2) ? 2 : 0) }
  })
}

// ── 6 景深隧道（卡片一层层往纵深排，镜头一层层穿过去） ─────────────────

function tunnelLayout(b: Build, s: OpenScene, cell: Cell, t: number): Face[] {
  const L = b.look
  const { F } = facesOf(b, s)
  const [fw, fh] = faceSize(b, s, 0.95)
  const D = L.S * K.clamp(K.wnum(b.v, 'tunnelDepth', 0.9), 0.3, 2)
  const rot = stepper(b, t, s.t0 + 0.9)
  const blur = K.clamp(K.wnum(b.v, 'ringBlur', 0.55), 0, 1)
  const cy = cell.y - L.H * (L.land ? 0.07 : 0.03)
  return Array.from({ length: F }, (_, j) => {
    // 第 j 层离镜头几层（循环，-0.5 – F-0.5）：0 是正前方最清楚的一层，往负走就是穿过镜头（变大、淡掉），最远那层从深处淡入
    const d = ((((j - rot + 0.5) % F) + F) % F) - 0.5
    const far = Math.max(0, d)
    const side = j % 2 ? -1 : 1
    return { j, x: cell.x + side * L.W * 0.24 * Math.min(1, far), y: cy + side * Math.min(1, far) * fh * 0.12, z: -d * D, w: fw, h: fh, op: K.seg(d, -0.5, -0.12) * (1 - K.seg(d, F - 1.5, F - 0.6)), blur: blur * Math.min(1, far) * 0.8, order: 18 - d * 3 }
  })
}

// ── 7 聚光墙（成片排成一面墙，聚光逐个照亮，照到的变清楚、往前凑） ────

function spotLayout(b: Build, s: OpenScene, cell: Cell, t: number): Face[] {
  const L = b.look
  const { F } = facesOf(b, s)
  const cols = F <= 4 ? F : Math.ceil(F / 2)
  const rows = Math.ceil(F / cols)
  const [fw0, fh0] = faceSize(b, s, 1)
  const k = Math.min(1, (L.W * 0.8) / (cols * fw0 * 1.08), (L.H * (L.land ? 0.62 : 0.56)) / (rows * fh0 * 1.08))
  const fw = fw0 * k
  const fh = fh0 * k
  const step = stepper(b, t, s.t0 + 1.1)
  const cur = Math.floor(step) % F
  const ph = step - Math.floor(step)
  const dim = K.clamp(K.wnum(b.v, 'openDim', 0.45), 0, 0.9)
  const cy = cell.y - L.H * (L.land ? 0.08 : 0.04)
  return Array.from({ length: F }, (_, j) => {
    const r = Math.floor(j / cols)
    const c = j % cols
    const inRow = Math.min(cols, F - r * cols)
    const on = t >= s.t0 + 1.1 ? (j === cur ? Math.min(1, ph * 1.4) : j === (cur - 1 + F) % F ? 1 - Math.min(1, ph * 1.4) : 0) : 0
    return { x: cell.x + (c - (inRow - 1) / 2) * fw * 1.08, y: cy - (r - (rows - 1) / 2) * fh * 1.08, z: on * L.S * 0.06, w: fw * (1 + 0.12 * on), h: fh * (1 + 0.12 * on), op: 1, dim: dim * (1 - on), order: 10 + on * 6 }
  })
}

/** 聚光：一圈柔和的亮光（Canvas2D 径向渐变），照在当前那张后面 */
function spotGlow(b: Build, x: number, y: number, r: number, k: number): void {
  const col = K.wstr(b.v, 'spotColor', '#FFF4D6')
  const { src, key } = canvasTex(`spot:${col}`, 256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    gr.addColorStop(0, col)
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  })
  K.push(b, { kind: 'panel', x, y, w: r * 2, h: r * 2, src, key, fit: 'stretch', opacity: k, order: 9 })
}

// ── 8 胶片传送带（横着走一格停一下） ───────────────────────────────────

function beltLayout(b: Build, s: OpenScene, cell: Cell, t: number): Face[] {
  const L = b.look
  const { F } = facesOf(b, s)
  const [fw, fh] = faceSize(b, s, 0.85)
  const gapW = fw * 1.12
  const rot = stepper(b, t, s.t0 + 0.9) * dirOf(b)
  const cy = cell.y - L.H * (L.land ? 0.07 : 0.03)
  const show = Math.ceil(L.W / gapW) + 2
  const out: Face[] = []
  for (let q = -Math.ceil(show / 2); q <= Math.ceil(show / 2); q += 1) {
    const j = ((((q + Math.floor(rot)) % F) + F) % F)
    const x = (q - (rot - Math.floor(rot))) * gapW
    // 走出胶片两头前淡掉（胶片和卡片内描边一样宽）
    const half = K.cardRect(L, cell).w / 2 - L.cardInset - L.cardEdgeW - fw * 0.5
    out.push({ j, x: cell.x + x, y: cy, w: fw, h: fh, op: 1 - K.seg(Math.abs(x), half - fw * 0.35, half), order: 12 })
  }
  return out
}

// ── 9 星轨公转（片名在中间，卡片在倾斜的轨道上绕着它转） ───────────────

function orbitLayout(b: Build, s: OpenScene, cell: Cell, _t: number): Face[] {
  const L = b.look
  const { F } = facesOf(b, s)
  const [fw, fh] = faceSize(b, s, L.land ? 0.62 : 0.7)
  const tilt = K.clamp(K.wnum(b.v, 'orbitTilt', 0.55), 0.05, 0.8)
  const speed = K.clamp(K.wnum(b.v, 'orbitSpeed', 0.18), 0, 1)
  const blur = K.clamp(K.wnum(b.v, 'ringBlur', 0.55), 0, 1)
  const rot = (b.t - s.t0) * speed * Math.PI * 2 * dirOf(b)
  const cy = cell.y - L.H * 0.03
  return Array.from({ length: F }, (_, j) => {
    const th = (j / F) * Math.PI * 2 + rot
    const front = (1 + Math.cos(th)) / 2
    const sc = K.lerp(0.6, 1.05, front)
    return { x: cell.x + Math.sin(th) * L.W * (L.land ? 0.34 : 0.37), y: cy - Math.cos(th) * L.H * tilt * (L.land ? 0.3 : 0.5), z: -(1 - front) * L.S * 0.2, w: fw * sc, h: fh * sc, op: 1, blur: blur * (1 - front) * 0.8, order: front > 0.5 ? 60 + front : 10 + front }
  })
}

// ── 10 翻牌阵（一排卡片依次翻面：背面 logo，正面成片） ────────────────

function flipAngle(b: Build, s: OpenScene, j: number, F: number): number {
  const gap = K.clamp(K.wnum(b.v, 'flipGap', 0.5), 0.1, 2)
  const per = 0.55
  const cyc = F * gap * 2 + 5
  const lt = Math.max(0, b.t - s.t0 - 0.9)
  const ph = lt % cyc
  // 前半依次翻到正面（成片），停一会儿，后半依次翻回 logo
  const a = K.easeInOut(K.seg(ph, j * gap, j * gap + per))
  const back = K.easeInOut(K.seg(ph, cyc / 2 + 1.5 + j * gap, cyc / 2 + 1.5 + j * gap + per))
  return (a - back) * Math.PI
}

function flipLayout(b: Build, s: OpenScene, cell: Cell): Face[] {
  const L = b.look
  const { F } = facesOf(b, s)
  const [fw0, fh0] = faceSize(b, s, 1)
  const k = Math.min(1, (L.W * 0.84) / (F * fw0 * 1.1))
  const cy = cell.y - L.H * (L.land ? 0.07 : 0.03)
  return Array.from({ length: F }, (_, j) => ({ x: cell.x + (j - (F - 1) / 2) * fw0 * k * 1.1, y: cy, ry: flipAngle(b, s, j, F), w: fw0 * k, h: fh0 * k, op: 1, order: 12 }))
}

/** 翻牌的一张：转过 90° 前画背面（logo），之后画正面（成片，转角减 180° 不镜像） */
function flipFace(b: Build, s: OpenScene, j: number, f: Face, logoGone: boolean): [number, number] {
  const L = b.look
  const { n } = facesOf(b, s)
  const ry = f.ry ?? 0
  if (ry < Math.PI / 2) {
    const cr = Math.min(f.w, f.h) * 0.1
    K.shadowOf(b, f.x, f.y, f.w, f.h, { ry, radius: cr, order: f.order, opacity: f.op })
    K.push(b, { kind: 'panel', x: f.x, y: f.y, w: f.w, h: f.h, ry, fill: K.rgba(L.cardColor), radius: cr, border: Math.max(1, L.S * 0.0018), borderColor: K.rgba(L.line), order: f.order, opacity: f.op })
    if (j < n && !logoGone) K.logo(b, j, f.x, f.y, f.w * 0.5, { ry, order: f.order + 0.4, opacity: f.op })
    else if (j >= n) K.text(b, K.wstr(b.v, 'origLabel', '原片'), { size: f.w * 0.16, weight: 900, color: L.muted }, f.x, f.y, 'cc', { ry, order: f.order + 0.4, opacity: f.op })
    return [f.x, f.y]
  }
  return face(b, s, j, { ...f, ry: ry - Math.PI }, logoGone)
}

// ── 登记 ───────────────────────────────────────────────────────────────

type Layout = (b: Build, s: OpenScene, cell: Cell, t: number) => Face[]

/** 按排法画：先出场弹一下，按前后顺序画，片名在上面 */
function drawWith(layout: Layout, opts: { titleV?: number; glow?: boolean; film?: boolean; flip?: boolean } = {}): OpenVariant['draw'] {
  return (b, s, cell, next) => {
    const L = b.look
    const faces = layout(b, s, cell, b.t)
    const lg = gone(b, next)
    if (opts.film && faces.length) {
      const fh = faces[0].h
      const rot = stepper(b, b.t, s.t0 + 0.9) * dirOf(b)
      filmStrip(b, { x: cell.x, y: faces[0].y, w: K.cardRect(L, cell).w - (L.cardInset + L.cardEdgeW) * 2 - L.S * 0.01, h: fh * 1.22 }, K.easeOut(K.seg(b.t, s.t0, s.t0 + 0.6)), -rot * faces[0].w * 1.12, 8)
    }
    faces
      .map((f, q) => ({ f, j: f.j ?? q }))
      .sort((p, q) => p.f.order - q.f.order)
      .forEach(({ f, j }) => {
        const k = pop(b, s, j % 8)
        if (k <= 0.01) return
        const ff = { ...f, w: f.w * k, h: f.h * k }
        if (opts.flip) flipFace(b, s, j, ff, lg)
        else face(b, s, j, ff, lg)
        if (opts.glow && (f.dim ?? 1) < 0.05) spotGlow(b, f.x, f.y, Math.max(f.w, f.h) * 0.5, k * 0.8)
      })
    openTitle(b, s, cell, opts.titleV)
  }
}

function logoAt(layout: Layout, flip = false): NonNullable<OpenVariant['logoPos']> {
  return (b, s, cell, i, t) => {
    const faces = layout(b, s, cell, t)
    const f = faces.find((x, q) => (x.j ?? q) === i && x.op > 0.3) ?? faces.find((x, q) => (x.j ?? q) === i)
    if (!f) return [cell.x, cell.y]
    if (flip && (f.ry ?? 0) < Math.PI / 2) return [f.x, f.y]
    return [f.x, f.y - f.h / 2 + (f.h * STRIP) / 2]
  }
}

const flipL: Layout = (b, s, cell) => flipLayout(b, s, cell)

export const OPEN_VARIANTS: Record<string, OpenVariant> = {
  stage: { label: '中心大屏 + 后排半圈轮换', draw: drawWith(stageLayout), logoPos: logoAt(stageLayout) },
  coverflow: { label: '主卡 + 两侧小卡斜放，整排滑动', draw: drawWith(flowLayout), logoPos: logoAt(flowLayout) },
  prism: { label: '多面棱柱步进转', draw: drawWith(prismLayout), logoPos: logoAt(prismLayout) },
  fan: { label: '扇形牌阵开合', draw: drawWith(fanLayout), logoPos: logoAt(fanLayout) },
  tunnel: { label: '景深隧道逐层穿过', draw: drawWith(tunnelLayout), logoPos: logoAt(tunnelLayout) },
  spot: { label: '聚光墙逐个照亮', draw: drawWith(spotLayout, { glow: true }), logoPos: logoAt(spotLayout) },
  belt: { label: '胶片传送带', draw: drawWith(beltLayout, { film: true }), logoPos: logoAt(beltLayout) },
  orbit: { label: '星轨公转（片名在中间）', draw: drawWith(orbitLayout, { titleV: 0.5 }), logoPos: logoAt(orbitLayout) },
  flip: { label: '翻牌阵（背面 logo，正面成片）', draw: drawWith(flipL, { flip: true }), logoPos: logoAt(flipL, true) }
}

const OPEN = 'vOpen'
export const OPEN_PARAMS: MotionParamDef[] = [
  { ...R('openDim', '开场 · 后排 / 没照到的卡片压暗', 'look', 0, 0.9, 0.01, 0.45), when: [{ key: OPEN, is: ['stage', 'spot'] }] },
  { ...R('fanSpread', '开场 · 扇形每张错开角度', 'look', 4, 40, 0.5, 16, '°'), when: [{ key: OPEN, is: ['fan'] }] },
  { ...sec(R('fanCycle', '开场 · 扇形开合一个来回', 'anim', 1.5, 12, 0.1, 4)), when: [{ key: OPEN, is: ['fan'] }] },
  { ...R('tunnelDepth', '开场 · 隧道层距（占短边）', 'transform', 0.3, 2, 0.01, 0.9), when: [{ key: OPEN, is: ['tunnel'] }] },
  { ...R('orbitTilt', '开场 · 公转轨道倾斜', 'look', 0.05, 0.8, 0.01, 0.55), when: [{ key: OPEN, is: ['orbit'] }] },
  { ...R('orbitSpeed', '开场 · 公转速度（圈 / 秒）', 'anim', 0, 1, 0.01, 0.18), when: [{ key: OPEN, is: ['orbit'] }] },
  { ...sec(R('flipGap', '开场 · 翻牌一张接一张的间隔', 'anim', 0.1, 2, 0.01, 0.5)), when: [{ key: OPEN, is: ['flip'] }] },
  { ...C('spotColor', '开场 · 聚光颜色', '#FFF4D6'), when: [{ key: OPEN, is: ['spot'] }] }
]

/** 默认编排的开场参数里，哪几种呈现方式也用得上（其余的挂「选了这几种才显示」） */
const STEP_IDS = ['ring', 'stage', 'coverflow', 'prism', 'tunnel', 'spot', 'belt']
export const OPEN_USES: Record<string, [string, string[]]> = {
  ringStep: [OPEN, STEP_IDS],
  ringHold: [OPEN, STEP_IDS],
  ringOvershoot: [OPEN, STEP_IDS],
  ringDir: [OPEN, ['ring', 'stage', 'coverflow', 'prism', 'belt', 'orbit']],
  ringBlur: [OPEN, ['ring', 'stage', 'tunnel', 'orbit']],
  ringFront: [OPEN, ['ring']],
  ringTilt: [OPEN, ['ring']],
  ringSpread: [OPEN, ['ring', 'coverflow']],
  ringSide: [OPEN, ['ring']]
}
