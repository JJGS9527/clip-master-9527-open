/**
 * 三维动效 风格21 舞台 · 分镜 3 原片介绍的其余呈现方式（第 1 种「原片 + 资料栏，推近播放」在 fxEb7Arena.ts 的 drawSource）。
 * 原片都按自己的比例放（不裁）；播放那 30 秒镜头推近到原片（focus 给出原片在画面里的位置），标题和资料淡掉，放完再回来。
 */
import type { ArenaScene, Box, Build, Cell, IconName, Look } from './fxEb7Arena'
import { C, R } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { BX, K, P, deviceFrame, enter, filmStrip } from './fxEb7ArenaVarKit'

type SourceScene = Extract<ArenaScene, { k: 'source' }>
type Focus = { u: number; v: number; w: number; h: number }
export type SourceVariant = { label: string; draw: (b: Build, s: SourceScene, cell: Cell) => void; focus?: (look: Look, aspect: number) => Focus }

/** 播放时用视频那一路，没播时用海报（第一帧） */
const slotAt = (s: SourceScene, t: number): string => (t >= s.play[0] && t < s.play[1]) || !s.poster ? s.video : s.poster
/** 开播前淡掉标题和资料，放完再淡回 */
const awayOf = (s: SourceScene, t: number): number => K.easeInOut(K.seg(t, s.play[0] - 0.4, s.play[0])) * (1 - K.easeInOut(K.seg(t, s.play[1] - 0.6, s.play[1])))

const ICONS: Array<[IconName, string]> = [
  ['list', '主题'],
  ['clock', '时长'],
  ['phone', '比例']
]
const infoOf = (b: Build): string[] => K.wstr(b.v, 'topic', '').split('|').map((x) => x.trim())

/** 画面比例坐标的一块 → 原片按比例放进去（不裁），返回比例坐标的中心和大小（镜头推近用） */
function fitRatio(look: Look, aspect: number, u0: number, v0: number, u1: number, v1: number, ax = 0.5, ay = 0.5): Focus {
  const W = (u1 - u0) * look.W
  const H = (v1 - v0) * look.H
  const [w, h] = K.fitBox(W, H, aspect)
  return { u: u0 + ((W - w) * ax + w / 2) / look.W, v: v0 + ((H - h) * ay + h / 2) / look.H, w, h }
}
const toBox = (cell: Cell, b: Build, f: Focus): Box => {
  const [x, y] = P(cell, b, f.u, f.v)
  return { x, y, w: f.w, h: f.h }
}

/** 播放按钮：按下 → 变暂停 → 淡出；放完回来（和默认一样） */
function playIcon(b: Build, s: SourceScene, x: number, y: number, k: number, size = 0.14): void {
  const t = b.t
  const S = b.look.S
  const press = K.seg(t, s.play[0] - 0.25, s.play[0] + 0.1)
  const gone = K.seg(t, s.play[0] + 0.35, s.play[0] + 0.9)
  const back = K.seg(t, s.play[1] - 0.1, s.play[1] + 0.3)
  const a = k * K.c01(1 - gone + back)
  if (a <= 0.01) return
  const d = S * size * (1 - 0.12 * K.bump(press))
  K.push(b, { kind: 'panel', x, y, w: d, h: d, fill: [0, 0, 0, 0.22], radius: d / 2, border: Math.max(2, S * 0.004), borderColor: [1, 1, 1, 0.95], opacity: a, order: 60 })
  const stop = t >= s.play[0] && t < s.play[1] - 0.1
  K.icon(b, stop ? 'pause' : 'play', '#ffffff', x + (stop ? 0 : d * 0.03), y, d * 0.5, { opacity: a, order: 61 })
}

/** 一条资料：图标 + 小标签，下面一行大字 */
function infoItem(b: Build, r: number, x: number, y: number, maxW: number, k: number, o: { size?: number; ink?: string; center?: boolean; order?: number } = {}): void {
  const L = b.look
  const S = L.S
  const [ic, label] = ICONS[r]
  const value = infoOf(b)[r] || '—'
  const fs = o.size ?? S * 0.03
  const order = o.order ?? 22
  const ink = o.ink ?? L.ink
  const lab = K.textTex(label, { size: fs * 0.85 * L.ts, weight: 700, color: ink })
  const isz = fs * 1.05
  const gx = o.center ? x - (isz + S * 0.01 + lab.w) / 2 : x
  K.icon(b, ic, L.accent, gx + isz / 2, y + fs * 0.75, isz, { opacity: k, order })
  K.push(b, { kind: 'panel', x: gx + isz + S * 0.01 + lab.w / 2, y: y + fs * 0.75, w: lab.w, h: lab.h, src: lab.canvas, key: lab.key, fit: 'stretch', opacity: k, order })
  K.text(b, value, { size: fs * 1.15, weight: 800, color: ink, maxW, shrink: true }, o.center ? x : x, y - fs * 0.55, o.center ? 'cc' : 'lc', { opacity: k, order })
}

/** 标题（「原始视频」），主强调色居中或左边竖条 */
function srcTitle(b: Build, s: SourceScene, cell: Cell, k: number, mode: 'center' | 'bar' = 'center', v = b.look.land ? 0.12 : 0.1): void {
  const L = b.look
  const text = K.wstr(b.v, 'sourceTitle', '原始视频')
  const a = k * (1 - awayOf(s, b.t))
  if (mode === 'bar') {
    const [x, y] = P(cell, b, L.land ? 0.09 : 0.1, v)
    K.barTitle(b, text, x, y, L.S * 0.046, a)
    return
  }
  const [x, y] = P(cell, b, 0.5, v)
  K.text(b, text, { size: L.S * (L.land ? 0.058 : 0.064), weight: 900, color: L.accent, maxW: L.W * 0.8 }, x, y, 'cc', { opacity: a, order: 30 })
}

/** 原片窗：按 f 放，出场时从小一点长到原大 */
function video(b: Build, s: SourceScene, bx: Box, k: number, o: { order?: number; radius?: number; dim?: number } = {}): void {
  K.media(b, slotAt(s, b.t), { x: bx.x, y: bx.y, w: bx.w * K.lerp(0.95, 1, k), h: bx.h * K.lerp(0.95, 1, k) }, { opacity: k, order: o.order ?? 12, ...(o.radius !== undefined ? { radius: o.radius } : {}), dim: o.dim ?? 0 })
}

/** 第 r 条资料出来的进度（标题进来后一条条出，播放时淡掉） */
const itemK = (b: Build, s: SourceScene, r: number): number => {
  const trans = K.clamp(K.wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  return K.easeOut(K.seg(b.t, s.t0 + trans + 0.3 + r * 0.25, s.t0 + trans + 0.8 + r * 0.25)) * (1 - awayOf(s, b.t))
}

// ── 2 左片右资料 ───────────────────────────────────────────────────────

const sideGeo = (look: Look, a: number): Focus => (look.land ? fitRatio(look, a, 0.09, 0.17, 0.52, 0.86, 1) : fitRatio(look, a, 0.1, 0.16, 0.55, 0.84, 1))
const side: SourceVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const k = enter(b, s.t0)
  const f = toBox(cell, b, sideGeo(L, K.sourceAspect(s)))
  srcTitle(b, s, cell, k, 'bar')
  video(b, s, f, k)
  playIcon(b, s, f.x, f.y, k)
  const x0 = f.x + f.w / 2 + L.S * 0.05
  const maxW = cell.x + L.W * 0.43 - x0
  for (let r = 0; r < 3; r += 1) {
    const y = f.y + f.h * 0.28 - r * f.h * 0.28
    const kk = itemK(b, s, r)
    infoItem(b, r, x0 + (1 - kk) * L.S * 0.04, y, maxW, kk, { size: L.S * 0.038 })
    if (r) K.hline(b, x0, x0 + maxW, y + f.h * 0.14, { opacity: kk, order: 21 })
  }
}

// ── 3 播放器界面：进度条、时长、比例都在播放器上 ─────────────────────

const playerGeo = (look: Look, a: number): Focus => (look.land ? fitRatio(look, a, 0.2, 0.17, 0.8, 0.74) : fitRatio(look, a, 0.12, 0.17, 0.88, 0.7))
const player: SourceVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = enter(b, s.t0)
  const f = toBox(cell, b, playerGeo(L, K.sourceAspect(s)))
  const frame = L.land ? BX(cell, b, 0.12, 0.15, 0.88, 0.86) : BX(cell, b, 0.07, 0.15, 0.93, 0.84)
  const dark = K.rgba(K.wstr(b.v, 'playerColor', '#16181D'))
  K.shadowOf(b, frame.x, frame.y, frame.w, frame.h, { radius: S * 0.028, order: 10, opacity: k })
  K.push(b, { kind: 'panel', x: frame.x, y: frame.y, w: frame.w, h: frame.h, fill: dark, radius: S * 0.028, opacity: k, order: 10 })
  video(b, s, f, k, { radius: S * 0.01 })
  playIcon(b, s, f.x, f.y, k)
  const info = infoOf(b)
  // 控制条：播放键、进度条（放原片这 30 秒时走）、时间、比例标签
  const by = frame.y - frame.h / 2 + S * 0.05
  const playing = t >= s.play[0] && t < s.play[1]
  const total = K.secondsOf(info[1] || '') || s.play[1] - s.play[0]
  const el = K.clamp(t - s.play[0], 0, s.play[1] - s.play[0])
  const mmss = (x: number): string => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`
  const left = frame.x - frame.w / 2 + S * 0.04
  K.icon(b, playing ? 'pause' : 'play', '#ffffff', left + S * 0.012, by, S * 0.03, { opacity: k, order: 30 })
  const tw = K.text(b, `${mmss(el)} / ${mmss(total)}`, { size: S * 0.022, weight: 700, color: '#E6E8EE' }, left + S * 0.05, by, 'lc', { opacity: k, order: 30 }).w
  const pw = K.pill(b, info[2] || '—', frame.x + frame.w / 2 - S * 0.04, by, { size: S * 0.022, fill: K.rgba(L.accent), color: '#ffffff', anchor: 'cc', opacity: itemK(b, s, 2) + awayOf(s, t), order: 31 }).w
  const b0 = left + S * 0.07 + tw
  const b1 = frame.x + frame.w / 2 - S * 0.07 - pw
  const bh = Math.max(4, S * 0.008)
  K.push(b, { kind: 'panel', x: (b0 + b1) / 2, y: by, w: b1 - b0, h: bh, fill: [1, 1, 1, 0.2], radius: bh / 2, opacity: k, order: 30 })
  const p = el / Math.max(1, total)
  if (p > 0) K.push(b, { kind: 'panel', x: b0 + ((b1 - b0) * p) / 2, y: by, w: (b1 - b0) * p, h: bh, fill: K.rgba(L.accent2), radius: bh / 2, opacity: k, order: 30.5 })
  // 上面：主题当片名
  const [tx, ty] = P(cell, b, 0.5, L.land ? 0.1 : 0.1)
  K.text(b, info[0] || K.wstr(b.v, 'sourceTitle', '原始视频'), { size: S * 0.046, weight: 900, color: L.ink, maxW: L.W * 0.8, shrink: true }, tx, ty, 'cc', { opacity: itemK(b, s, 0), order: 30 })
  K.text(b, K.wstr(b.v, 'sourceTitle', '原始视频'), { size: S * 0.024, weight: 700, color: L.accent }, frame.x - frame.w / 2 + S * 0.04, frame.y + frame.h / 2 - S * 0.04, 'lc', { opacity: k * (1 - awayOf(s, t)), order: 30 })
}

// ── 4 档案抽出：原片像照片从档案夹里抽出来，资料写在档案标签上 ─────────

const folderGeo = (look: Look, a: number): Focus => (look.land ? fitRatio(look, a, 0.32, 0.1, 0.68, 0.62) : fitRatio(look, a, 0.2, 0.1, 0.8, 0.6))
const folder: SourceVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = enter(b, s.t0)
  const g = toBox(cell, b, folderGeo(L, K.sourceAspect(s)))
  const col = K.wstr(b.v, 'folderColor', '#E9C987')
  const fb = L.land ? BX(cell, b, 0.16, 0.5, 0.84, 0.86) : BX(cell, b, 0.1, 0.5, 0.9, 0.86)
  // 照片从档案夹里往上抽：出场后 0.6 秒开始，1 秒抽到位
  const trans = K.clamp(K.wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const pull = K.easeInOut(K.seg(t, s.t0 + trans + 0.2, s.t0 + trans + 1.2))
  const photo = { ...g, y: K.lerp(fb.y, g.y, pull) }
  const border = S * 0.014
  // 档案夹后片 → 照片（白边）→ 档案夹前片（盖住照片下半截，抽出来以后就不盖了）
  K.push(b, { kind: 'panel', x: fb.x, y: fb.y + fb.h * 0.08, w: fb.w * 0.96, h: fb.h, fill: K.rgba(col), dim: 0.18, radius: S * 0.02, opacity: k, order: 10 })
  K.push(b, { kind: 'panel', x: fb.x - fb.w * 0.3, y: fb.y + fb.h * 0.55, w: fb.w * 0.3, h: fb.h * 0.16, fill: K.rgba(col), dim: 0.18, radius: S * 0.016, opacity: k, order: 10 })
  K.shadowOf(b, photo.x, photo.y, photo.w + border * 2, photo.h + border * 2, { radius: S * 0.008, order: 11, opacity: k })
  K.push(b, { kind: 'panel', x: photo.x, y: photo.y, w: photo.w + border * 2, h: photo.h + border * 2, fill: [1, 1, 1, 1], radius: S * 0.008, opacity: k, order: 11, rz: (1 - pull) * 0.04 })
  video(b, s, photo, k, { order: 11.5, radius: S * 0.004 })
  playIcon(b, s, photo.x, photo.y, k * pull)
  const front = { ...fb, y: fb.y - fb.h * 0.12, h: fb.h * 0.76 }
  K.push(b, { kind: 'panel', x: front.x, y: front.y, w: front.w, h: front.h, fill: K.rgba(col), radius: S * 0.02, opacity: k * (1 - awayOf(s, t)), order: 20 })
  const info = infoOf(b)
  K.text(b, info[0] || '—', { size: S * 0.04, weight: 900, color: '#3B2A10', maxW: front.w * 0.85, shrink: true }, front.x - front.w / 2 + S * 0.04, front.y + front.h * 0.22, 'lc', { opacity: itemK(b, s, 0), order: 22 })
  K.text(b, `${info[1] || '—'}　·　${info[2] || '—'}`, { size: S * 0.03, weight: 700, color: '#5A4420', maxW: front.w * 0.85, shrink: true }, front.x - front.w / 2 + S * 0.04, front.y - front.h * 0.05, 'lc', { opacity: itemK(b, s, 1), order: 22 })
  K.text(b, K.wstr(b.v, 'sourceTitle', '原始视频'), { size: S * 0.022, weight: 800, color: '#7A5C28' }, front.x - front.w / 2 + S * 0.04, front.y - front.h * 0.3, 'lc', { opacity: itemK(b, s, 2), order: 22 })
}

// ── 5 下三分之一条：原片大大的放中间，资料在下面一条信息条里依次出 ──────

const lowerGeo = (look: Look, a: number): Focus => (look.land ? fitRatio(look, a, 0.07, 0.1, 0.93, 0.86) : fitRatio(look, a, 0.08, 0.09, 0.92, 0.86))
const lower3: SourceVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const f = toBox(cell, b, lowerGeo(L, K.sourceAspect(s)))
  video(b, s, f, k)
  playIcon(b, s, f.x, f.y + f.h * 0.1, k)
  // 信息条横跨卡片，盖在原片下三分之一
  const bar = { x: cell.x, y: f.y - f.h * 0.3, w: L.W * 0.82, h: Math.max(S * 0.11, f.h * 0.13) }
  const bk = itemK(b, s, 0)
  const slide = (1 - bk) * L.W * 0.5
  K.push(b, { kind: 'panel', x: bar.x - slide, y: bar.y, w: bar.w, h: bar.h, fill: K.rgba(K.wstr(b.v, 'lowerColor', '#111318'), 0.86), radius: S * 0.016, opacity: bk, order: 30 })
  K.push(b, { kind: 'panel', x: bar.x - bar.w / 2 + S * 0.006 - slide, y: bar.y, w: Math.max(4, S * 0.01), h: bar.h, fill: K.rgba(L.accent), radius: S * 0.004, opacity: bk, order: 31 })
  for (let r = 0; r < 3; r += 1) {
    const kk = itemK(b, s, r)
    const x = bar.x - bar.w / 2 + S * 0.05 + (r * bar.w) / 3 - slide
    infoItem(b, r, x, bar.y + bar.h * 0.05, bar.w / 3 - S * 0.05, kk, { ink: '#ffffff', size: S * 0.026, order: 32 })
  }
  K.pill(b, K.wstr(b.v, 'sourceTitle', '原始视频'), f.x, f.y + f.h / 2 - S * 0.045, { size: S * 0.03, fill: K.rgba(L.accent), color: '#ffffff', anchor: 'cc', opacity: k * (1 - awayOf(s, b.t)), order: 33 })
}

// ── 6 胶片框：原片从胶片里滑出来，规格写在胶片边上 ─────────────────────

const filmGeo = (look: Look, a: number): Focus => (look.land ? fitRatio(look, a, 0.25, 0.26, 0.75, 0.8) : fitRatio(look, a, 0.17, 0.18, 0.83, 0.78))
const film: SourceVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = enter(b, s.t0)
  const f = toBox(cell, b, filmGeo(L, K.sourceAspect(s)))
  const trans = K.clamp(K.wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const slideK = K.easeInOut(K.seg(t, s.t0 + trans * 0.3, s.t0 + trans + 0.6))
  // 胶片竖着走（原片竖）或横着走（原片横），走到位停住；放映时齿孔继续走
  const tall = f.h > f.w
  const strip = tall ? { x: f.x, y: f.y, w: f.w * 1.34, h: f.h * 1.16 } : { x: f.x, y: f.y, w: f.w * 1.16, h: f.h * 1.36 }
  const playing = t >= s.play[0] && t < s.play[1]
  const run = (1 - slideK) * L.S * 2 + (playing ? (t - s.play[0]) * S * 0.4 : 0)
  filmStrip(b, strip, k, run, 10, { vertical: tall })

  const off = (1 - slideK) * (tall ? L.H : L.W) * 0.8
  const fbx = { ...f, x: f.x + (tall ? 0 : off), y: f.y + (tall ? off : 0) }
  video(b, s, fbx, k * slideK, { order: 12, radius: S * 0.004 })
  playIcon(b, s, fbx.x, fbx.y, k * slideK)
  const info = infoOf(b)
  const edge = `${info[0] || '—'}  ·  ${info[1] || '—'}  ·  ${info[2] || '—'}`
  const fs = S * 0.02
  const a = k * (1 - awayOf(s, t)) * slideK
  if (tall) K.text(b, edge, { size: fs, weight: 800, color: '#F2D27A', maxW: strip.h * 0.9, shrink: true }, f.x + strip.w / 2 + fs * 0.9, f.y, 'cc', { rz: -Math.PI / 2, opacity: a, order: 14 })
  else K.text(b, edge, { size: fs, weight: 800, color: '#F2D27A', maxW: strip.w * 0.9, shrink: true }, f.x, f.y - strip.h / 2 - fs * 0.9, 'cc', { opacity: a, order: 14 })
  srcTitle(b, s, cell, k)
}

// ── 7 连线标签：资料做成标签贴在片框四周，细线指向画面 ─────────────────

const calloutGeo = (look: Look, a: number): Focus => (look.land ? fitRatio(look, a, 0.32, 0.17, 0.68, 0.86) : fitRatio(look, a, 0.33, 0.19, 0.67, 0.84))
const callout: SourceVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const f = toBox(cell, b, calloutGeo(L, K.sourceAspect(s)))
  srcTitle(b, s, cell, k)
  video(b, s, f, k)
  playIcon(b, s, f.x, f.y, k)
  // 左上、右中、左下三张标签，线从标签连到片框边上的一点（线先画出来，标签再出）
  const spots: Array<[number, number, number]> = [
    [-1, 0.3, 0],
    [1, 0.02, 1],
    [-1, -0.3, 2]
  ]
  const tagW = Math.min(L.W * 0.2, (L.W * 0.86 - f.w) / 2 - S * 0.03)
  for (const [side, dy, r] of spots) {
    const kk = itemK(b, s, r)
    if (kk <= 0.01) continue
    const ex = f.x + side * f.w * 0.5
    const ey = f.y + dy * f.h
    const tx = f.x + side * (f.w / 2 + S * 0.05 + tagW / 2)
    const ty = ey + S * 0.04
    const lk = K.easeOut(K.seg(kk, 0, 0.6))
    const x0 = ex
    const x1 = K.lerp(ex, tx - side * tagW * 0.5, lk)
    K.push(b, { kind: 'panel', x: (x0 + x1) / 2, y: ey, w: Math.abs(x1 - x0), h: Math.max(2, S * 0.003), fill: K.rgba(L.accent), opacity: kk, order: 25 })
    const d = S * 0.014
    K.push(b, { kind: 'panel', x: ex, y: ey, w: d, h: d, fill: K.rgba(L.accent), radius: d / 2, border: Math.max(2, S * 0.003), borderColor: [1, 1, 1, 1], opacity: kk, order: 26 })
    const tb = { x: tx, y: ty, w: tagW, h: S * 0.11 }
    const tk = K.seg(kk, 0.5, 1)
    K.push(b, { kind: 'panel', x: tb.x, y: tb.y, w: tb.w, h: tb.h, fill: K.rgba(L.cardColor), radius: S * 0.016, border: Math.max(1.5, S * 0.002), borderColor: K.rgba(L.accent), opacity: tk, order: 26 })
    infoItem(b, r, tb.x - tb.w / 2 + S * 0.02, tb.y + S * 0.005, tb.w - S * 0.04, tk, { size: S * 0.028, order: 27 })
  }
}

// ── 8 设备框：竖的原片放进手机，横的放进显示器 ─────────────────────────

const deviceGeo = (look: Look, a: number): Focus => (a < 0.9 ? (look.land ? fitRatio(look, a, 0.3, 0.21, 0.62, 0.86) : fitRatio(look, a, 0.26, 0.15, 0.74, 0.72)) : look.land ? fitRatio(look, a, 0.12, 0.14, 0.66, 0.72) : fitRatio(look, a, 0.1, 0.16, 0.9, 0.56))
const device: SourceVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = enter(b, s.t0)
  const a = K.sourceAspect(s)
  const f = toBox(cell, b, deviceGeo(L, a))
  const body = deviceFrame(b, f, a < 0.9 ? 'phone' : 'monitor', k, 11)
  video(b, s, f, k, { order: 12, radius: a < 0.9 ? Math.min(f.w, f.h) * 0.1 : S * 0.004 })
  playIcon(b, s, f.x, f.y, k)
  srcTitle(b, s, cell, k)
  // 资料：横屏在设备右边一列，竖屏在设备下面一行（显示器）/ 右边一列（手机）
  const right = L.land || a < 0.9
  for (let r = 0; r < 3; r += 1) {
    const kk = itemK(b, s, r)
    if (right) {
      const x0 = body.x + body.w / 2 + S * 0.05
      const maxW = cell.x + L.W * 0.43 - x0
      infoItem(b, r, x0, body.y + body.h * 0.22 - r * body.h * 0.22, maxW, kk, { size: S * 0.036 })
    } else {
      const cx = cell.x + (r - 1) * L.W * 0.27
      infoItem(b, r, cx, body.y - body.h / 2 - S * 0.12, L.W * 0.24, kk, { size: S * 0.03, center: true })
    }
  }
}

// ── 9 缩略图合成：先出一排缩略图，再合成一整块原片 ─────────────────────

const thumbGeo = (look: Look, a: number): Focus => (look.land ? fitRatio(look, a, 0.2, 0.15, 0.8, 0.72) : fitRatio(look, a, 0.15, 0.15, 0.85, 0.7))
const thumbs: SourceVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = enter(b, s.t0)
  const f = toBox(cell, b, thumbGeo(L, K.sourceAspect(s)))
  const trans = K.clamp(K.wnum(b.v, 'transSec', 0.9), 0.3, 2.5)
  const N = Math.round(K.clamp(K.wnum(b.v, 'thumbCount', 5), 3, 9))
  // 0 – 1：缩略图一张张出来；1 – 2：往中间合成一整块
  const p1 = K.seg(t, s.t0 + trans * 0.3, s.t0 + trans + 0.4)
  const p2 = K.easeInOut(K.seg(t, s.t0 + trans + 0.6, s.t0 + trans + 1.4))
  const tw = Math.min((L.W * 0.76) / N - S * 0.012, f.w * 0.5)
  const th = tw / K.sourceAspect(s)
  for (let j = 0; j < N; j += 1) {
    const kk = K.easeOut(K.seg(p1, j / N, j / N + 0.4))
    if (kk <= 0.01) continue
    const x = K.lerp(cell.x + (j - (N - 1) / 2) * (tw + S * 0.012), f.x, p2)
    const y = K.lerp(f.y, f.y, p2)
    const w = K.lerp(tw, f.w, p2)
    const h = K.lerp(th, f.h, p2)
    // 合成到最后只剩中间那张（其余的叠在它下面淡掉）
    const op = j === Math.floor(N / 2) ? kk : kk * (1 - K.seg(p2, 0.6, 1))
    K.media(b, j === Math.floor(N / 2) ? slotAt(s, t) : s.poster || s.video, { x, y, w, h }, { opacity: op, order: 12 + (j === Math.floor(N / 2) ? 1 : 0), radius: S * 0.012 * (1 - p2) + L.panelR * p2 })
  }
  playIcon(b, s, f.x, f.y, k * p2)
  srcTitle(b, s, cell, k)
  for (let r = 0; r < 3; r += 1) {
    const kk = itemK(b, s, r) * p2
    const cx = cell.x + (r - 1) * L.W * 0.27
    infoItem(b, r, cx, f.y - f.h / 2 - S * 0.07, L.W * 0.24, kk, { size: S * 0.028, center: true })
  }
}

// ── 10 三格仪表：主题、时长、比例做成三块数据格依次点亮 ─────────────────

const tilesGeo = (look: Look, a: number): Focus => (look.land ? fitRatio(look, a, 0.07, 0.17, 0.6, 0.86) : fitRatio(look, a, 0.1, 0.16, 0.9, 0.62))
const tiles: SourceVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = enter(b, s.t0)
  const f = toBox(cell, b, tilesGeo(L, K.sourceAspect(s)))
  srcTitle(b, s, cell, k, 'bar')
  video(b, s, f, k)
  playIcon(b, s, f.x, f.y, k)
  const info = infoOf(b)
  for (let r = 0; r < 3; r += 1) {
    const kk = itemK(b, s, r)
    const tb = L.land ? BX(cell, b, 0.64, 0.17 + r * 0.235, 0.93, 0.385 + r * 0.235) : BX(cell, b, 0.08 + r * 0.285, 0.66, 0.34 + r * 0.285, 0.85)
    // 点亮：边框变主强调色、图标底变实色
    const lit = K.easeOut(K.seg(t, s.t0 + 1.6 + r * 0.45, s.t0 + 1.9 + r * 0.45)) * (1 - awayOf(s, t))
    K.push(b, { kind: 'panel', x: tb.x, y: tb.y, w: tb.w, h: tb.h, fill: K.rgba(lit > 0.5 ? L.hl : L.soft), radius: S * 0.022, border: Math.max(2, S * 0.003) * lit, borderColor: K.rgba(L.accent), opacity: kk, order: 20 })
    const [ic, label] = ICONS[r]
    const d = Math.min(tb.h * 0.34, S * 0.06)
    K.push(b, { kind: 'panel', x: tb.x - tb.w / 2 + S * 0.02 + d / 2, y: tb.y + tb.h / 2 - S * 0.02 - d / 2, w: d, h: d, fill: K.rgba(L.accent), radius: d * 0.3, opacity: kk * lit, order: 21 })
    K.icon(b, ic, lit > 0.5 ? '#ffffff' : L.accent, tb.x - tb.w / 2 + S * 0.02 + d / 2, tb.y + tb.h / 2 - S * 0.02 - d / 2, d * 0.6, { opacity: kk, order: 22 })
    K.text(b, label, { size: S * 0.022, weight: 700, color: L.muted }, tb.x - tb.w / 2 + S * 0.035 + d, tb.y + tb.h / 2 - S * 0.02 - d / 2, 'lc', { opacity: kk, order: 22 })
    K.text(b, info[r] || '—', { size: S * 0.036, weight: 900, color: L.ink, maxW: tb.w - S * 0.04, shrink: true }, tb.x - tb.w / 2 + S * 0.02, tb.y - tb.h * 0.18, 'lc', { opacity: kk, order: 22 })
  }
}

// ── 登记 ───────────────────────────────────────────────────────────────

export const SOURCE_VARIANTS: Record<string, SourceVariant> = {
  side: { label: '左片右资料', draw: side, focus: sideGeo },
  player: { label: '播放器界面（进度条、时长、比例在播放器上）', draw: player, focus: playerGeo },
  folder: { label: '档案抽出（原片像照片从档案夹里抽出）', draw: folder, focus: folderGeo },
  lower3: { label: '原片放大 + 下三分之一信息条', draw: lower3, focus: lowerGeo },
  film: { label: '胶片框（规格写在胶片边上）', draw: film, focus: filmGeo },
  callout: { label: '连线标签（标签贴在片框四周）', draw: callout, focus: calloutGeo },
  device: { label: '设备框（竖片放手机、横片放显示器）', draw: device, focus: deviceGeo },
  thumbs: { label: '缩略图合成一整块', draw: thumbs, focus: thumbGeo },
  tiles: { label: '三格仪表依次点亮', draw: tiles, focus: tilesGeo }
}

const SRC = 'vSource'
export const SOURCE_PARAMS: MotionParamDef[] = [
  { ...C('playerColor', '原片介绍 · 播放器底色', '#16181D'), when: [{ key: SRC, is: ['player'] }] },
  { ...C('folderColor', '原片介绍 · 档案夹颜色', '#E9C987'), when: [{ key: SRC, is: ['folder'] }] },
  { ...C('lowerColor', '原片介绍 · 信息条底色', '#111318'), when: [{ key: SRC, is: ['lower3'] }] },
  { ...R('thumbCount', '原片介绍 · 缩略图张数', 'look', 3, 9, 1, 5), when: [{ key: SRC, is: ['thumbs'] }] }
]
export const SOURCE_USES: Record<string, [string, string[]]> = {}
