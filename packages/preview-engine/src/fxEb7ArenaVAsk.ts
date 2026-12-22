/**
 * 三维动效 风格21 舞台 · 分镜 11 结尾问询的其余呈现方式（第 1 种「大字问题 + 打分框」在 fxEb7Arena.ts 的 drawWall）。
 * 和同屏对比同一张卡（不移镜头）：同屏对比那一版淡出、这一版淡入（fxEb7Arena.ts 的 drawScenes）。问题、提示文字都是文本参数。
 */
import type { ArenaScene, Box, Build, Cell } from './fxEb7Arena'
import { C, R, T } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { BX, K, P } from './fxEb7ArenaVarKit'
import { letter } from './fxEb7ArenaVWall'

type AskScene = Extract<ArenaScene, { k: 'ask' }>
type WallScene = Extract<ArenaScene, { k: 'wall' }>
export type AskVariant = { label: string; draw: (b: Build, s: AskScene, cell: Cell, wall: WallScene | null) => void }

/** 出场进度（问询开始后 d 秒起，0.6 秒出完） */
const inK = (b: Build, s: AskScene, d = 0): number => K.easeOut(K.seg(b.t, s.t0 + d, s.t0 + d + 0.6))

/** 大字问题 */
function question(b: Build, cell: Cell, k: number, v = b.look.land ? 0.15 : 0.15, size = 0.062): void {
  const L = b.look
  const [x, y] = P(cell, b, 0.5, v)
  K.text(b, K.wstr(b.v, 'question', '你觉得哪版剪得更好？'), { size: L.S * size, weight: 900, color: L.ink, maxW: L.W * 0.84, lines: 2, align: 'center' }, x, y + (1 - k) * L.S * 0.03, 'cc', { opacity: k, order: 50 })
}

/** 一排成片（按比例不裁），返回每条的框 */
function videoRow(b: Build, s: AskScene, cell: Cell, v0: number, v1: number, k: number, o: { u0?: number; u1?: number; order?: number } = {}): Box[] {
  const L = b.look
  const n = b.models.length
  const [ux0, ux1] = [o.u0 ?? 0.12, o.u1 ?? 0.88]
  const maxW = ((ux1 - ux0) * L.W) / n - L.S * 0.02
  const [w, h] = K.fitBox(maxW, (v1 - v0) * L.H, K.arOf(b, s.res[0] ?? '', 9 / 16))
  const [, cy] = P(cell, b, 0.5, (v0 + v1) / 2)
  return Array.from({ length: n }, (_, i) => {
    const x = cell.x + (i - (n - 1) / 2) * (w + L.S * 0.03)
    const f = K.fitIn({ x, y: cy, w, h }, K.arOf(b, s.res[i] ?? '', w / h))
    K.media(b, s.res[i] ?? '', f, { opacity: k * inK(b, s, i * 0.08), order: o.order ?? 13 })
    return f
  })
}

// ── 2 空投票条：每条成片下面一根空的投票条，等观众来投 ─────────────────

const votes: AskVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = inK(b, s)
  question(b, cell, k)
  const boxes = videoRow(b, s, cell, 0.25, 0.56, 1)
  boxes.forEach((f, i) => {
    const kk = inK(b, s, 0.4 + i * 0.12)
    letter(b, i, f.x, f.y + f.h / 2 + S * 0.035, kk, 0.028)
    // 空投票条：一根竖着的空槽，边框一呼一吸
    const bw = Math.min(f.w * 0.42, S * 0.11)
    const bh = L.H * 0.17
    const by = f.y - f.h / 2 - S * 0.04 - bh / 2
    const pulse = 0.6 + 0.4 * Math.sin((t - s.t0) * 3 + i)
    K.push(b, { kind: 'panel', x: f.x, y: by, w: bw, h: bh, fill: K.rgba(L.soft), radius: S * 0.02, border: Math.max(2, S * 0.004), borderColor: K.rgba(i % 2 ? L.accent2 : L.accent, pulse), opacity: kk, order: 20 })
    K.text(b, '0 票', { size: S * 0.03, weight: 900, color: L.muted }, f.x, by, 'cc', { opacity: kk, order: 22 })
    K.text(b, K.wstr(b.v, 'voteHint', '评论区投我'), { size: S * 0.022, weight: 700, color: L.muted, maxW: f.w * 1.2, shrink: true }, f.x, by - bh / 2 - S * 0.03, 'cc', { opacity: kk, order: 22 })
  })
}

// ── 3 示例弹幕：几条示例评论从右往左飘过 ─────────────────────────────

const danmaku: AskVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = inK(b, s)
  question(b, cell, k, L.land ? 0.14 : 0.13)
  const boxes = videoRow(b, s, cell, 0.3, 0.76, 1)
  boxes.forEach((f, i) => letter(b, i, f.x, f.y - f.h / 2 - S * 0.04, inK(b, s, 0.3), 0.028))
  const lines = K.wstr(b.v, 'danmaku', '我选 A|我选 B|我选 A，理由写在评论里|我选 B，说说为什么|还没想好，再看一遍').split('|').map((x) => x.trim()).filter(Boolean)
  const card = K.cardRect(L, cell)
  const left = card.x - card.w / 2 + L.cardInset + S * 0.02
  const right = card.x + card.w / 2 - L.cardInset - S * 0.02
  const speed = K.clamp(K.wnum(b.v, 'danmakuSpeed', 0.22), 0.05, 0.8) * L.W
  lines.forEach((txt, j) => {
    const lane = j % 4
    const y = P(cell, b, 0.5, 0.28 + lane * 0.13)[1]
    const t0 = s.t0 + 0.4 + j * 0.7
    const tt = K.textTex(txt, { size: S * 0.034 * L.ts, weight: 800, color: '#ffffff' })
    const w = tt.w + S * 0.05
    const x = right + w / 2 - (t - t0) * speed
    if (t < t0 || x < left - w) return
    // 两头淡入淡出（不压到卡片边）
    const a = K.seg(x, left + w / 2, left + w) * (1 - K.seg(x, right - w, right - w / 2))
    K.push(b, { kind: 'panel', x, y, w, h: tt.h + S * 0.025, fill: [0.07, 0.08, 0.1, 0.72], radius: (tt.h + S * 0.025) / 2, opacity: a, order: 60 })
    K.push(b, { kind: 'panel', x, y, w: tt.w, h: tt.h, src: tt.canvas, key: tt.key, fit: 'stretch', opacity: a, order: 61 })
  })
}

// ── 4 问号聚合：logo 一个个飞过去拼成一个大问号 ───────────────────────

/** 问号的点（以中心为原点，单位 1 = 问号高的一半），沿着弯钩 + 下面一点 */
function qPoints(N: number): Array<[number, number]> {
  const pts: Array<[number, number]> = []
  const hook = N - 1
  for (let j = 0; j < hook; j += 1) {
    const p = j / Math.max(1, hook - 1)
    if (p < 0.72) {
      // 上面的半圆弧：从左边绕过顶到右边再往下
      const a = Math.PI * (1.05 - (p / 0.72) * 1.55)
      pts.push([Math.cos(a) * 0.5, 0.45 + Math.sin(a) * 0.5])
    } else {
      const q = (p - 0.72) / 0.28
      pts.push([0.12 * (1 - q), 0.05 - q * 0.45])
    }
  }
  pts.push([0, -0.85])
  return pts
}

const qmark: AskVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = Math.max(1, b.models.length)
  const k = inK(b, s)
  const N = 14
  const pts = qPoints(N)
  const [cx, cy] = P(cell, b, L.land ? 0.3 : 0.5, L.land ? 0.48 : 0.36)
  const scale = L.H * (L.land ? 0.3 : 0.2)
  const ls = S * 0.07 * L.logoK
  pts.forEach(([px, py], j) => {
    const p = K.easeInOut(K.seg(t, s.t0 + 0.2 + j * 0.06, s.t0 + 0.9 + j * 0.06))
    const [sx, sy] = P(cell, b, 0.5, 0.86)
    const x = K.lerp(sx + (j - N / 2) * S * 0.03, cx + px * scale, p)
    const y = K.lerp(sy, cy + py * scale, p)
    K.logo(b, j % n, x, y, ls * (j === N - 1 ? 1.4 : 1), { opacity: k * Math.min(1, p * 2), order: 22, rz: (1 - p) * 1.2 })
  })
  if (L.land) {
    const [qx, qy] = P(cell, b, 0.7, 0.3)
    K.text(b, K.wstr(b.v, 'question', '你觉得哪版剪得更好？'), { size: S * 0.056, weight: 900, color: L.ink, maxW: L.W * 0.42, lines: 3, align: 'center' }, qx, qy, 'cc', { opacity: inK(b, s, 1), order: 50 })
    videoRow(b, s, cell, 0.46, 0.84, 1, { u0: 0.52, u1: 0.9 }).forEach((f, i) => letter(b, i, f.x, f.y - f.h / 2 - S * 0.035, inK(b, s, 1.2), 0.026))
  } else {
    question(b, cell, inK(b, s, 1), 0.66, 0.056)
    videoRow(b, s, cell, 0.72, 0.86, 1).forEach((f, i) => letter(b, i, f.x + f.w / 2 + S * 0.04, f.y, inK(b, s, 1.2), 0.026))
  }
}

// ── 5 评论区界面：模拟一个评论区，光标点「发送」 ───────────────────────

const comments: AskVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = inK(b, s)
  question(b, cell, k, 0.12, 0.054)
  const boxes = videoRow(b, s, cell, 0.2, 0.46, 1)
  boxes.forEach((f, i) => letter(b, i, f.x, f.y - f.h / 2 - S * 0.03, inK(b, s, 0.3), 0.026))
  const panel = L.land ? BX(cell, b, 0.12, 0.54, 0.88, 0.86) : BX(cell, b, 0.08, 0.53, 0.92, 0.86)
  const pk = inK(b, s, 0.4)
  K.push(b, { kind: 'panel', x: panel.x, y: panel.y, w: panel.w, h: panel.h, fill: K.rgba(L.soft), radius: S * 0.024, opacity: pk, order: 18 })
  const left = panel.x - panel.w / 2 + S * 0.03
  const top = panel.y + panel.h / 2 - S * 0.04
  K.text(b, K.wstr(b.v, 'commentHead', '评论区'), { size: S * 0.028, weight: 900, color: L.ink }, left, top, 'lc', { opacity: pk, order: 22 })
  // 两条灰色占位评论（不写别人的话）：头像圆 + 两根灰条
  for (let r = 0; r < 2; r += 1) {
    const y = top - S * 0.07 - r * S * 0.085
    const d = S * 0.05
    K.push(b, { kind: 'panel', x: left + d / 2, y, w: d, h: d, fill: K.rgba(L.line), radius: d / 2, opacity: pk, order: 20 })
    K.push(b, { kind: 'panel', x: left + d + S * 0.02 + panel.w * 0.15, y: y + S * 0.012, w: panel.w * 0.3, h: S * 0.016, fill: K.rgba(L.line), radius: S * 0.008, opacity: pk, order: 20 })
    K.push(b, { kind: 'panel', x: left + d + S * 0.02 + panel.w * 0.24, y: y - S * 0.014, w: panel.w * 0.48, h: S * 0.014, fill: K.rgba(L.line), radius: S * 0.007, opacity: pk * 0.7, order: 20 })
  }
  // 输入框：打出提示文字，光标过去点「发送」
  const ib = { x: panel.x - S * 0.06, y: panel.y - panel.h / 2 + S * 0.06, w: panel.w - S * 0.18, h: S * 0.075 }
  K.push(b, { kind: 'panel', x: ib.x, y: ib.y, w: ib.w, h: ib.h, fill: K.rgba(L.cardColor), radius: ib.h / 2, border: Math.max(1.5, S * 0.002), borderColor: K.rgba(L.line), opacity: pk, order: 21 })
  const hint = K.wstr(b.v, 'inputHint', '我选 __，因为……')
  const chars = Array.from(hint)
  const typed = chars.slice(0, Math.round(chars.length * K.seg(t, s.t0 + 1, s.t0 + 2.4))).join('')
  K.text(b, typed || ' ', { size: S * 0.028, weight: 700, color: L.ink }, ib.x - ib.w / 2 + S * 0.03, ib.y, 'lc', { opacity: pk, order: 22 })
  const bx = ib.x + ib.w / 2 + S * 0.07
  K.pill(b, K.wstr(b.v, 'sendText', '发送'), bx, ib.y, { size: S * 0.026, fill: K.rgba(L.accent), color: '#ffffff', anchor: 'cc', opacity: pk, order: 22 })
  K.cursor(b, P(cell, b, 0.6, 0.95), [bx + S * 0.01, ib.y - S * 0.01], s.t0 + 2.3, s.t0 + 3, s.t0 + 3.05, s.t0 + 3.6)
}

// ── 6 天平：成片放在天平两端，天平来回摆 ───────────────────────────────

const scale: AskVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = inK(b, s)
  question(b, cell, k)
  const [cx, cy] = P(cell, b, 0.5, L.land ? 0.36 : 0.33)
  const span = L.W * (L.land ? 0.26 : 0.28)
  const swing = K.clamp(K.wnum(b.v, 'scaleSwing', 0.08), 0, 0.3)
  const a = Math.sin((t - s.t0) * 1.6) * swing
  const ink = K.rgba(L.ink)
  // 立柱 + 底座 + 横梁（绕中间转）
  const [, baseY] = P(cell, b, 0.5, 0.84)
  K.push(b, { kind: 'panel', x: cx, y: (cy + baseY) / 2, w: Math.max(6, S * 0.012), h: cy - baseY, fill: ink, opacity: k, order: 14 })
  K.push(b, { kind: 'panel', x: cx, y: baseY, w: S * 0.2, h: S * 0.022, fill: ink, radius: S * 0.011, opacity: k, order: 14 })
  K.push(b, { kind: 'panel', x: cx, y: cy, w: span * 2, h: Math.max(6, S * 0.012), rz: a, fill: ink, radius: S * 0.006, opacity: k, order: 15 })
  K.push(b, { kind: 'panel', x: cx, y: cy, w: S * 0.04, h: S * 0.04, fill: K.rgba(L.accent2), radius: S * 0.02, opacity: k, order: 16 })
  // 横梁上均匀挂几个托盘（两个就是两头），成片站在托盘上
  const [w, h] = K.fitBox(Math.min(L.W * 0.2, ((span * 2) / Math.max(2, n)) * 0.8), L.H * 0.3, K.arOf(b, s.res[0] ?? '', 9 / 16))
  for (let i = 0; i < n; i += 1) {
    const rel = n > 1 ? i / (n - 1) * 2 - 1 : 0
    const hx = cx + Math.cos(a) * span * rel
    const hy = cy + Math.sin(a) * span * rel
    // 托盘挂在横梁下面，成片站在托盘上，两根吊绳从成片两边过
    const drop = h + S * 0.09
    for (const sg of [-1, 1]) K.vline(b, hx + sg * w * 0.62, hy, hy - drop, { width: Math.max(2, S * 0.003), color: L.ink, opacity: k, order: 14 })
    const panY = hy - drop
    K.push(b, { kind: 'panel', x: hx, y: panY, w: w * 1.2, h: S * 0.016, fill: ink, radius: S * 0.008, opacity: k, order: 14 })
    const f = K.fitIn({ x: hx, y: panY + h / 2 + S * 0.01, w, h }, K.arOf(b, s.res[i] ?? '', w / h))
    K.media(b, s.res[i] ?? '', f, { opacity: k * inK(b, s, i * 0.1), order: 13 })
    letter(b, i, hx, f.y + f.h / 2 + S * 0.035, inK(b, s, 0.3), 0.026)
  }
}

// ── 7 擂台：成片站上擂台，大字「你来当裁判」 ───────────────────────────

const arena: AskVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const k = inK(b, s)
  const [jx, jy] = P(cell, b, 0.5, L.land ? 0.14 : 0.13)
  K.text(b, K.wstr(b.v, 'judgeText', '你来当裁判'), { size: S * 0.07, weight: 900, color: L.accent2, maxW: L.W * 0.8, italic: true }, jx, jy, 'cc', { opacity: k, order: 50 })
  const [qx, qy] = P(cell, b, 0.5, L.land ? 0.24 : 0.215)
  K.text(b, K.wstr(b.v, 'question', '你觉得哪版剪得更好？'), { size: S * 0.034, weight: 800, color: L.ink, maxW: L.W * 0.8 }, qx, qy, 'cc', { opacity: inK(b, s, 0.3), order: 50 })
  // 擂台地面（往后倒）+ 四根角柱 + 三道围绳
  const floor = L.land ? BX(cell, b, 0.16, 0.7, 0.84, 0.86) : BX(cell, b, 0.08, 0.7, 0.92, 0.86)
  K.push(b, { kind: 'panel', x: floor.x, y: floor.y, w: floor.w, h: floor.h, fill: K.rgba(K.wstr(b.v, 'ringColor', '#2B5BE8')), radius: S * 0.01, opacity: k, order: 10 })
  const postH = L.H * 0.42
  const [, ropeTop] = [0, floor.y + floor.h / 2 + postH]
  for (const sg of [-1, 1]) K.push(b, { kind: 'panel', x: floor.x + sg * floor.w * 0.47, y: floor.y + floor.h / 2 + postH / 2, w: S * 0.022, h: postH, fill: K.rgba(L.ink), radius: S * 0.008, opacity: k, order: 11 })
  for (let r = 0; r < 3; r += 1) K.hline(b, floor.x - floor.w * 0.47, floor.x + floor.w * 0.47, ropeTop - postH * (0.15 + r * 0.25), { width: Math.max(3, S * 0.006), color: r % 2 ? '#ffffff' : L.accent2, opacity: k, order: r === 2 ? 16 : 11.5 })
  const n = b.models.length
  const [w, h] = K.fitBox((floor.w * 0.8) / n, postH * 0.86, K.arOf(b, s.res[0] ?? '', 9 / 16))
  for (let i = 0; i < n; i += 1) {
    const x = cell.x + (i - (n - 1) / 2) * (w + S * 0.08)
    const f = K.fitIn({ x, y: floor.y + floor.h * 0.2 + h / 2, w, h }, K.arOf(b, s.res[i] ?? '', w / h))
    const pop = K.backOut(K.seg(b.t, s.t0 + 0.3 + i * 0.2, s.t0 + 0.9 + i * 0.2), 1.2)
    K.media(b, s.res[i] ?? '', { ...f, y: f.y - (1 - pop) * S * 0.1 }, { opacity: k * Math.min(1, pop), order: 13 })
    letter(b, i, x, f.y + f.h / 2 + S * 0.04, pop, 0.03, 34)
  }
}

// ── 8 编号翻牌：每条下面一块编号牌，翻过来写「评论区见」 ───────────────

const flipPlates: AskVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const k = inK(b, s)
  question(b, cell, k)
  const boxes = videoRow(b, s, cell, 0.25, 0.6, 1)
  const back = K.wstr(b.v, 'flipText', '评论区见')
  boxes.forEach((f, i) => {
    const pw = Math.min(f.w, S * 0.26)
    const ph = S * 0.13
    const y = f.y - f.h / 2 - S * 0.05 - ph / 2
    const ang = K.easeInOut(K.seg(t, s.t0 + 1.2 + i * 0.4, s.t0 + 1.8 + i * 0.4)) * Math.PI
    const front = ang < Math.PI / 2
    const ry = front ? ang : ang - Math.PI
    const col = i % 2 ? L.accent2 : L.accent
    K.push(b, { kind: 'panel', x: f.x, y, w: pw, h: ph, ry, fill: K.rgba(front ? col : L.cardColor), radius: S * 0.02, border: Math.max(2, S * 0.004), borderColor: K.rgba(col), opacity: k, order: 20 })
    if (front) K.text(b, String.fromCharCode(65 + i), { size: ph * 0.62, weight: 900, color: '#ffffff' }, f.x, y, 'cc', { ry, opacity: k, order: 22 })
    else K.text(b, back, { size: ph * 0.3, weight: 900, color: col, maxW: pw * 0.9, shrink: true }, f.x, y, 'cc', { ry, opacity: k, order: 22 })
    K.logo(b, i, f.x, y - ph / 2 - S * 0.045, S * 0.055 * L.logoK, { opacity: k, order: 22 })
  })
}

// ── 9 倒数：3、2、1 以后出问题 ─────────────────────────────────────────

const countdown: AskVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const from = Math.round(K.clamp(K.wnum(b.v, 'countFrom', 3), 1, 9))
  const step = K.clamp(K.wnum(b.v, 'countStep', 0.7), 0.3, 1.5)
  const lt = t - s.t0 - 0.2
  const done = lt >= from * step
  if (!done && lt >= 0) {
    const idx = Math.floor(lt / step)
    const ph = (lt - idx * step) / step
    const [x, y] = P(cell, b, 0.5, 0.45)
    const sc = K.lerp(1.5, 1, K.easeOut(Math.min(1, ph * 2)))
    const d = S * 0.36 * sc
    K.push(b, { kind: 'panel', x, y, w: d, h: d, fill: [0, 0, 0, 0], radius: d / 2, border: Math.max(4, S * 0.01), borderColor: K.rgba(L.accent), opacity: 1 - ph * 0.6, order: 40 })
    K.text(b, String(from - idx), { size: S * 0.22 * sc, weight: 900, color: L.ink }, x, y, 'cc', { opacity: 1 - K.seg(ph, 0.7, 1), order: 41 })
  }
  const k = done ? K.easeOut(K.seg(lt, from * step, from * step + 0.5)) : 0
  if (k <= 0.003) return
  question(b, cell, k, L.land ? 0.15 : 0.16)
  videoRow(b, s, cell, 0.27, 0.74, k).forEach((f, i) => letter(b, i, f.x, f.y - f.h / 2 - S * 0.04, k, 0.03))
}

// ── 10 留言卡：一张大卡写问题，下面输入框光标闪 ───────────────────────

const note: AskVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const boxes = videoRow(b, s, cell, 0.09, 0.4, 1)
  boxes.forEach((f, i) => letter(b, i, f.x, f.y - f.h / 2 - S * 0.03, inK(b, s, 0.3), 0.026))
  const card = L.land ? BX(cell, b, 0.16, 0.48, 0.84, 0.86) : BX(cell, b, 0.08, 0.47, 0.92, 0.86)
  const ck = inK(b, s, 0.4)
  K.shadowOf(b, card.x, card.y, card.w, card.h, { radius: S * 0.03, order: 19, opacity: ck })
  K.push(b, { kind: 'panel', x: card.x, y: card.y - (1 - ck) * S * 0.04, w: card.w, h: card.h, fill: K.rgba(L.cardColor), radius: S * 0.03, border: Math.max(2, S * 0.004), borderColor: K.rgba(L.accent), opacity: ck, order: 20 })
  K.text(b, K.wstr(b.v, 'question', '你觉得哪版剪得更好？'), { size: S * 0.05, weight: 900, color: L.ink, maxW: card.w * 0.88, lines: 2, align: 'center' }, card.x, card.y + card.h * 0.2, 'cc', { opacity: ck, order: 22 })
  const ib = { x: card.x, y: card.y - card.h * 0.22, w: card.w * 0.84, h: S * 0.085 }
  K.push(b, { kind: 'panel', x: ib.x, y: ib.y, w: ib.w, h: ib.h, fill: K.rgba(L.soft), radius: S * 0.02, opacity: ck, order: 21 })
  const hint = K.wstr(b.v, 'inputHint', '我选 __，因为……')
  const tw = K.text(b, hint, { size: S * 0.03, weight: 700, color: L.muted, maxW: ib.w * 0.9, shrink: true }, ib.x - ib.w / 2 + S * 0.03, ib.y, 'lc', { opacity: ck, order: 22 }).w
  if (Math.floor(t * 2.2) % 2 === 0) K.push(b, { kind: 'panel', x: ib.x - ib.w / 2 + S * 0.035 + tw, y: ib.y, w: Math.max(2, S * 0.005), h: S * 0.04, fill: K.rgba(L.accent), opacity: ck, order: 23 })
}

// ── 登记 ───────────────────────────────────────────────────────────────

export const ASK_VARIANTS: Record<string, AskVariant> = {
  votes: { label: '空投票条（等观众来投）', draw: votes },
  danmaku: { label: '示例弹幕', draw: danmaku },
  qmark: { label: 'logo 聚成大问号', draw: qmark },
  comments: { label: '评论区界面', draw: comments },
  scale: { label: '天平来回摆', draw: scale },
  arena: { label: '擂台（你来当裁判）', draw: arena },
  plates: { label: '编号牌翻过来写「评论区见」', draw: flipPlates },
  countdown: { label: '倒数 3、2、1 后出问题', draw: countdown },
  note: { label: '留言卡（输入框光标闪）', draw: note }
}

const AK = 'vAsk'
export const ASK_PARAMS: MotionParamDef[] = [
  { ...T('voteHint', '结尾 · 投票条下面的字', '评论区投我'), when: [{ key: AK, is: ['votes'] }] },
  { ...T('danmaku', '结尾 · 示例弹幕（用 | 分开）', '我选 A|我选 B|我选 A，理由写在评论里|我选 B，说说为什么|还没想好，再看一遍'), when: [{ key: AK, is: ['danmaku'] }] },
  { ...R('danmakuSpeed', '结尾 · 弹幕速度（每秒走过画宽的几成）', 'anim', 0.05, 0.8, 0.01, 0.22), when: [{ key: AK, is: ['danmaku'] }] },
  { ...T('commentHead', '结尾 · 评论区标题', '评论区'), when: [{ key: AK, is: ['comments'] }] },
  { ...T('sendText', '结尾 · 发送键文字', '发送'), when: [{ key: AK, is: ['comments'] }] },
  { ...T('inputHint', '结尾 · 输入框里的提示', '我选 __，因为……'), when: [{ key: AK, is: ['comments', 'note'] }] },
  { ...R('scaleSwing', '结尾 · 天平摆动幅度', 'anim', 0, 0.3, 0.005, 0.08), when: [{ key: AK, is: ['scale'] }] },
  { ...T('judgeText', '结尾 · 擂台大字', '你来当裁判'), when: [{ key: AK, is: ['arena'] }] },
  { ...C('ringColor', '结尾 · 擂台颜色', '#2B5BE8'), when: [{ key: AK, is: ['arena'] }] },
  { ...T('flipText', '结尾 · 编号牌背面的字', '评论区见'), when: [{ key: AK, is: ['plates'] }] },
  { ...R('countFrom', '结尾 · 从几开始倒数', 'anim', 1, 9, 1, 3), when: [{ key: AK, is: ['countdown'] }] },
  { ...R('countStep', '结尾 · 每个数停多久', 'anim', 0.3, 1.5, 0.01, 0.7, '秒'), when: [{ key: AK, is: ['countdown'] }] }
]
/** 默认打分框的参数只有默认那一种用 */
export const ASK_USES: Record<string, [string, string[]]> = {
  stars: [AK, ['stars']],
  starColor: [AK, ['stars']]
}
