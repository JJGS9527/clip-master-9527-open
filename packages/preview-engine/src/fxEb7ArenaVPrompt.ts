/**
 * 三维动效 风格21 舞台 · 分镜 4 提示词的其余呈现方式（第 1 种「logo 一列 + 输入框打字」在 fxEb7Arena.ts 的 drawPrompt）。
 * 都跟着配音打字（type 那一段）、到 send 那一刻发出去，发出去以后每个 logo 依次跳一下（同一句发给了每一个）。
 */
import type { ArenaScene, Box, Build, Cell, TextOpts } from './fxEb7Arena'
import { C, T } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { BX, K, P, enter } from './fxEb7ArenaVarKit'
import { terminalWin } from './fxEb7ArenaVIntro'

type PromptScene = Extract<ArenaScene, { k: 'prompt' }>
export type PromptVariant = { label: string; draw: (b: Build, s: PromptScene, cell: Cell) => void }

const MONO = '"Cascadia Mono","Consolas","Noto Sans SC",monospace'

/** 打到第几个字 */
function shownOf(b: Build, s: PromptScene): string {
  const chars = Array.from(K.wstr(b.v, 'prompt', ''))
  return chars.slice(0, Math.round(chars.length * K.seg(b.t, s.type[0], s.type[1]))).join('')
}

/** 在 bx 里左上角起打字（打到框底往上滚），带光标竖线；返回字块大小 */
function typeIn(b: Build, s: PromptScene, bx: Box, o: { size: number; color: string; font?: string; lines: number; pad: number; caret?: string; opacity?: number; order?: number; prefix?: string; weight?: number }): { w: number; h: number } {
  const L = b.look
  const t = b.t
  const maxW = bx.w - o.pad * 2
  const opts: TextOpts = { size: o.size, weight: o.weight ?? 800, color: o.color, lineH: 1.4, ...(o.font ? { font: o.font } : {}) }
  const rows = K.typedRows((o.prefix ?? '') + shownOf(b, s), { ...opts, size: o.size * L.ts }, maxW, o.lines)
  const op = o.opacity ?? 1
  const order = o.order ?? 26
  const tt = K.text(b, rows || ' ', { ...opts, maxW, lines: o.lines }, bx.x - bx.w / 2 + o.pad, bx.y + bx.h / 2 - o.pad, 'lt', { opacity: op, order })
  if (t < s.send && (t < s.type[1] || Math.floor(t * 2.2) % 2 === 0)) {
    const last = rows.split('\n').pop() ?? ''
    const lw = last ? K.textTex(last, { ...opts, size: o.size * L.ts }).w : 0
    K.push(b, { kind: 'panel', x: bx.x - bx.w / 2 + o.pad + lw + L.S * 0.006, y: bx.y + bx.h / 2 - o.pad - tt.h + o.size * L.ts * 0.72, w: Math.max(2, L.S * 0.005), h: o.size * L.ts * 1.05, fill: K.rgba(o.caret ?? L.accent), opacity: op, order: order + 1 })
  }
  return tt
}

/** 发出去以后第 i 个 logo 跳一下的幅度 */
const hopOf = (b: Build, s: PromptScene, i: number): number => K.bump(K.seg(b.t, s.send + 0.15 + i * 0.12, s.send + 0.55 + i * 0.12))
/** 发送进度（0 – 1） */
const sentOf = (b: Build, s: PromptScene): number => K.seg(b.t, s.send, s.send + 0.5)

/** 左上角小标题（「剪辑提示词」） */
function head(b: Build, s: PromptScene, cell: Cell, k: number): void {
  const L = b.look
  const [x, y] = P(cell, b, L.land ? 0.08 : 0.1, L.land ? 0.125 : 0.11)
  K.barTitle(b, K.wstr(b.v, 'promptTitle', '剪辑提示词'), x, y, L.S * 0.042, k)
  void s
}

/** 发送键（主强调色圆角方块 + 纸飞机），光标过去点一下 */
function sendKey(b: Build, s: PromptScene, cell: Cell, x: number, y: number, k: number, size = 0.08): void {
  const L = b.look
  const bs = L.S * size
  const press = 1 - 0.12 * K.bump(K.seg(b.t, s.send - 0.05, s.send + 0.2))
  K.push(b, { kind: 'panel', x, y, w: bs * press, h: bs * press, fill: K.rgba(L.accent), radius: L.S * 0.02, opacity: k, order: 28 })
  K.icon(b, 'send', '#ffffff', x - bs * 0.02, y, bs * 0.5 * press, { opacity: k, order: 29 })
  K.cursor(b, P(cell, b, L.land ? 0.8 : 0.7, L.land ? 0.86 : 0.92), [x + bs * 0.1, y - bs * 0.1], s.send - 0.9, s.send - 0.08, s.send, s.send + 0.5)
}

/** 白底圆角框（输入框、卡片） */
function boxPanel(b: Build, bx: Box, k: number, o: { order?: number; fill?: string; border?: string; rz?: number; radius?: number } = {}): void {
  const L = b.look
  const r = o.radius ?? L.S * 0.03
  K.shadowOf(b, bx.x, bx.y, bx.w, bx.h, { radius: r, order: (o.order ?? 24) - 0.5, opacity: k, rz: o.rz })
  K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, rz: o.rz, fill: K.rgba(o.fill ?? L.cardColor), radius: r, border: Math.max(1.5, L.S * 0.002), borderColor: K.rgba(o.border ?? L.line), opacity: k, order: o.order ?? 24 })
}

/** 一排 logo 的位置（u0 – u1 之间均匀摆，v 这一行） */
const rowPos = (cell: Cell, b: Build, n: number, u0: number, u1: number, v: number) => (i: number): [number, number] => P(cell, b, n > 1 ? K.lerp(u0, u1, i / (n - 1)) : (u0 + u1) / 2, v)

// ── 2 居中大输入框，logo 在框上面排一排 ───────────────────────────────

const center: PromptVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const bx = L.land ? BX(cell, b, 0.16, 0.42, 0.84, 0.8) : BX(cell, b, 0.08, 0.4, 0.92, 0.72)
  const pos = rowPos(cell, b, n, 0.5 - Math.min(0.3, 0.1 * (n - 1)), 0.5 + Math.min(0.3, 0.1 * (n - 1)), L.land ? 0.28 : 0.27)
  const ls = S * 0.11 * L.logoK
  for (let i = 0; i < n; i += 1) {
    const [x, y] = pos(i)
    const p = K.easeOut(K.seg(b.t, s.t0 + 0.3 + i * 0.12, s.t0 + 1.1 + i * 0.12))
    K.logo(b, i, x, y + (1 - p) * S * 0.05 + hopOf(b, s, i) * S * 0.02, ls * (1 + 0.12 * hopOf(b, s, i)), { opacity: p, order: 22 })
  }
  boxPanel(b, bx, k)
  const sent = sentOf(b, s)
  typeIn(b, s, bx, { size: S * 0.04, color: L.ink, lines: 4, pad: S * 0.045, opacity: k * (1 - K.easeOut(sent) * 0.85) })
  sendKey(b, s, cell, bx.x + bx.w / 2 - S * 0.07, bx.y - bx.h / 2 + S * 0.07, k)
  // 发出去：一道主强调色的线从框顶分到每个 logo
  for (let i = 0; i < n; i += 1) {
    const [x, y] = pos(i)
    const p = K.easeOut(K.seg(b.t, s.send + i * 0.08, s.send + 0.4 + i * 0.08)) * (1 - K.seg(b.t, s.send + 0.9, s.send + 1.4))
    if (p <= 0.01) continue
    const y0 = bx.y + bx.h / 2
    const y1 = K.lerp(y0, y - ls * 0.6, p)
    K.push(b, { kind: 'panel', x: K.lerp(bx.x, x, p), y: (y0 + y1) / 2, w: Math.max(3, S * 0.005), h: Math.abs(y1 - y0), fill: K.rgba(L.accent), opacity: p, order: 21 })
  }
}

// ── 3 聊天气泡：提示词是用户的气泡，每个 logo 头像依次回「已收到」 ─────

const bubble: PromptVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const chat = L.land ? BX(cell, b, 0.14, 0.18, 0.86, 0.86) : BX(cell, b, 0.08, 0.17, 0.92, 0.86)
  K.push(b, { kind: 'panel', x: chat.x, y: chat.y, w: chat.w, h: chat.h, fill: K.rgba(L.soft), radius: S * 0.03, opacity: k, order: 10 })
  // 用户气泡（右边、主强调色、白字），高度跟着字长
  const bw = chat.w * 0.72
  const fs = S * 0.034
  const rows = K.typedRows(shownOf(b, s), { size: fs * L.ts, weight: 700, color: '#fff', lineH: 1.4 }, bw - S * 0.06, 6)
  const lines = Math.max(1, rows.split('\n').length)
  const bh = lines * fs * L.ts * 1.4 + S * 0.06
  const bxB = { x: chat.x + chat.w / 2 - S * 0.03 - bw / 2, y: chat.y + chat.h / 2 - S * 0.04 - bh / 2, w: bw, h: bh }
  const bk = K.easeOut(K.seg(t, s.type[0] - 0.3, s.type[0]))
  K.push(b, { kind: 'panel', x: bxB.x, y: bxB.y, w: bxB.w, h: bxB.h, fill: K.rgba(L.accent), radius: S * 0.03, opacity: k * bk, order: 20 })
  typeIn(b, s, bxB, { size: fs, color: '#ffffff', lines: 6, pad: S * 0.03, caret: '#ffffff', opacity: k * bk, weight: 700 })
  // 发出去打个勾
  if (t >= s.send) K.text(b, '已发送 ✓', { size: S * 0.02, weight: 700, color: L.muted }, bxB.x + bxB.w / 2, bxB.y - bxB.h / 2 - S * 0.02, 'rc', { opacity: k * sentOf(b, s), order: 22 })
  // 每个模型：左边头像 + 「已收到，开始剪辑」小气泡，依次冒出来
  const ls = S * 0.075 * L.logoK
  const replyText = K.wstr(b.v, 'replyText', '已收到，开始剪辑')
  for (let i = 0; i < n; i += 1) {
    const p = K.backOut(K.seg(t, s.send + 0.4 + i * 0.35, s.send + 0.8 + i * 0.35), 1.2)
    if (p <= 0.01) continue
    const y = bxB.y - bxB.h / 2 - S * 0.1 - i * S * 0.11
    const x = chat.x - chat.w / 2 + S * 0.03 + ls / 2
    K.logo(b, i, x, y, ls * p, { order: 22 })
    const rt = K.textTex(replyText, { size: S * 0.03 * L.ts, weight: 700, color: L.ink })
    const rw = rt.w + S * 0.05
    K.push(b, { kind: 'panel', x: x + ls / 2 + S * 0.02 + rw / 2, y, w: rw * p, h: rt.h + S * 0.035, fill: K.rgba(L.cardColor), radius: S * 0.025, border: Math.max(1.5, S * 0.002), borderColor: K.rgba(L.line), opacity: k * Math.min(1, p), order: 21 })
    K.push(b, { kind: 'panel', x: x + ls / 2 + S * 0.02 + rw / 2, y, w: rt.w, h: rt.h, src: rt.canvas, key: rt.key, fit: 'stretch', opacity: k * K.seg(p, 0.6, 1), order: 22 })
  }
}

// ── 4 终端命令：像在终端里敲一条命令回车 ─────────────────────────────

const terminal: PromptVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const win = L.land ? BX(cell, b, 0.12, 0.2, 0.88, 0.86) : BX(cell, b, 0.09, 0.18, 0.91, 0.84)
  const inner = terminalWin(b, win, k, 'ai-eval — 发送提示词')
  const ink = K.wstr(b.v, 'termInk', '#D7F5DD')
  const fs = S * 0.032
  const area = { x: inner.x, y: inner.y + inner.h * 0.12, w: inner.w, h: inner.h * 0.72 }
  typeIn(b, s, area, { size: fs, color: ink, font: MONO, lines: 6, pad: S * 0.035, caret: ink, prefix: '$ ai-eval send --all "', weight: 600, opacity: k })
  // 回车：每个模型一行「→ 已发送」
  for (let i = 0; i < n; i += 1) {
    const p = K.seg(t, s.send + 0.25 + i * 0.3, s.send + 0.3 + i * 0.3)
    if (p <= 0) continue
    const y = inner.y - inner.h / 2 + S * 0.05 + (n - 1 - i) * fs * 1.6
    K.logo(b, i, inner.x - inner.w / 2 + S * 0.05, y, fs * 1.2, { opacity: k * p, order: 31 })
    K.text(b, `→ ${b.models[i]?.model ?? ''}  已发送`, { size: fs, weight: 600, color: '#8FD3FF', font: MONO, maxW: inner.w * 0.8, shrink: true }, inner.x - inner.w / 2 + S * 0.08, y, 'lc', { opacity: k * p, order: 30 })
  }
  const press = K.bump(K.seg(t, s.send - 0.05, s.send + 0.25))
  if (press > 0.01) K.pill(b, '⏎ Enter', win.x + win.w / 2 - S * 0.1, win.y + win.h / 2 - S * 0.026, { size: S * 0.024, fill: K.rgba(L.accent), color: '#ffffff', anchor: 'cc', opacity: press, order: 34 })
}

// ── 5 便签：提示词写在便签上，复制成几张贴到每个 logo 上 ───────────────

function note(b: Build, bx: Box, k: number, rz: number, order: number): void {
  const L = b.look
  const col = K.wstr(b.v, 'noteColor', '#FFE48A')
  K.shadowOf(b, bx.x, bx.y, bx.w, bx.h, { radius: L.S * 0.006, order: order - 0.5, opacity: k, rz })
  K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, rz, fill: K.rgba(col), radius: L.S * 0.006, opacity: k, order })
  // 顶上一条胶带
  K.push(b, { kind: 'panel', x: bx.x, y: bx.y + bx.h / 2, w: bx.w * 0.34, h: L.S * 0.03, rz: rz - 0.05, fill: [1, 1, 1, 0.55], opacity: k, order: order + 0.3 })
}

const sticky: PromptVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const big = L.land ? BX(cell, b, 0.3, 0.18, 0.7, 0.7) : BX(cell, b, 0.15, 0.17, 0.85, 0.6)
  const sent = sentOf(b, s)
  note(b, big, k * (1 - sent * 0.3), -0.03, 24)
  typeIn(b, s, big, { size: S * 0.038, color: '#3B2F0A', lines: 6, pad: S * 0.045, caret: '#3B2F0A', opacity: k * (1 - sent * 0.5), weight: 700 })
  sendKey(b, s, cell, big.x + big.w / 2 - S * 0.05, big.y - big.h / 2 + S * 0.05, k * (1 - sent), 0.07)
  // 每个 logo 一张小便签：从大便签上复制出来飞过去贴上
  const pos = rowPos(cell, b, n, 0.5 - Math.min(0.32, 0.13 * (n - 1)), 0.5 + Math.min(0.32, 0.13 * (n - 1)), L.land ? 0.8 : 0.78)
  const ls = S * 0.1 * L.logoK
  for (let i = 0; i < n; i += 1) {
    const [x, y] = pos(i)
    K.logo(b, i, x, y + hopOf(b, s, i) * S * 0.02, ls, { opacity: k, order: 22 })
    const p = K.easeInOut(K.seg(t, s.send + 0.1 + i * 0.2, s.send + 0.7 + i * 0.2))
    if (p <= 0.01) continue
    const w = K.lerp(big.w, ls * 1.1, p)
    const h = K.lerp(big.h, ls * 0.75, p)
    note(b, { x: K.lerp(big.x, x + ls * 0.5, p), y: K.lerp(big.y, y + ls * 0.45, p), w, h }, k, K.lerp(-0.03, 0.18, p), 30 + i)
  }
}

// ── 6 信封分发：写好装进信封，分发给每个 logo ─────────────────────────

function envelope(b: Build, x: number, y: number, w: number, k: number, order: number, open = 0): void {
  const L = b.look
  const col = K.wstr(b.v, 'envColor', '#F3E3C3')
  const h = w * 0.62
  K.shadowOf(b, x, y, w, h, { radius: L.S * 0.006, order: order - 0.5, opacity: k })
  K.push(b, { kind: 'panel', x, y, w, h, fill: K.rgba(col), radius: L.S * 0.006, border: Math.max(1, L.S * 0.0016), borderColor: K.rgba(L.line), opacity: k, order })
  // 封口：一块转 45° 的方块，露出下半个三角（开着的时候翻上去）
  const d = w * 0.5
  K.push(b, { kind: 'panel', x, y: y + h / 2 - d * 0.36 + open * d * 0.6, w: d, h: d, rz: Math.PI / 4, fill: K.rgba(col), dim: 0.12, opacity: k * (1 - open * 0.6), order: order + 0.2 })
  K.push(b, { kind: 'panel', x, y: y + h * 0.05, w: w * 0.12, h: w * 0.12, fill: K.rgba(L.accent2), radius: w * 0.06, opacity: k * (1 - open), order: order + 0.4 })
}

const letter: PromptVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const paper = L.land ? BX(cell, b, 0.3, 0.17, 0.7, 0.66) : BX(cell, b, 0.14, 0.16, 0.86, 0.56)
  // 发送：信纸缩进信封（0 – 0.5 秒），信封合上，再复制成几封飞到每个 logo
  const fold = K.easeInOut(K.seg(t, s.send, s.send + 0.5))
  const fly = (i: number): number => K.easeInOut(K.seg(t, s.send + 0.6 + i * 0.18, s.send + 1.2 + i * 0.18))
  const ew = paper.w * 0.55
  const ey = paper.y - paper.h * 0.18
  if (fold < 1) {
    const pb = { x: paper.x, y: K.lerp(paper.y, ey, fold), w: paper.w * K.lerp(1, 0.5, fold), h: paper.h * K.lerp(1, 0.3, fold) }
    boxPanel(b, pb, k * (1 - fold), { radius: S * 0.008 })
    for (let r = 1; r <= 6; r += 1) K.hline(b, pb.x - pb.w * 0.44, pb.x + pb.w * 0.44, pb.y + pb.h / 2 - (pb.h * r) / 7, { opacity: k * 0.4 * (1 - fold), order: 25 })
    typeIn(b, s, pb, { size: S * 0.034, color: L.ink, lines: 6, pad: S * 0.04, opacity: k * (1 - fold), weight: 700 })
    sendKey(b, s, cell, paper.x + paper.w / 2 - S * 0.05, paper.y - paper.h / 2 + S * 0.05, k * (1 - fold), 0.07)
  }
  if (fold > 0) envelope(b, paper.x, ey, ew, k * Math.min(1, fold * 2) * (1 - K.seg(t, s.send + 0.6, s.send + 0.9)), 26, 1 - fold)
  const pos = rowPos(cell, b, n, 0.5 - Math.min(0.32, 0.13 * (n - 1)), 0.5 + Math.min(0.32, 0.13 * (n - 1)), L.land ? 0.8 : 0.78)
  const ls = S * 0.1 * L.logoK
  for (let i = 0; i < n; i += 1) {
    const [x, y] = pos(i)
    K.logo(b, i, x, y + hopOf(b, s, i - 4) * S * 0.02, ls, { opacity: k, order: 22 })
    const p = fly(i)
    if (p <= 0.01) continue
    envelope(b, K.lerp(paper.x, x + ls * 0.55, p), K.lerp(ey, y + ls * 0.5, p) + K.bump(p) * S * 0.08, K.lerp(ew, ls * 0.8, p), k, 30 + i)
  }
}

// ── 7 广播：提示词从中间发出，一道道光线连到每个 logo ─────────────────

const beam: PromptVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const card = L.land ? BX(cell, b, 0.3, 0.3, 0.7, 0.66) : BX(cell, b, 0.14, 0.33, 0.86, 0.6)
  // logo 围在卡片四周（上下左右轮着放）
  const R = L.land ? L.W * 0.36 : L.W * 0.4
  const ls = S * 0.1 * L.logoK
  const at = (i: number): [number, number] => {
    const a = Math.PI / 2 + (i / n) * Math.PI * 2
    return [card.x + Math.cos(a) * R, card.y + Math.sin(a) * Math.min(L.H * 0.27, R * (L.land ? 0.7 : 0.9))]
  }
  for (let i = 0; i < n; i += 1) {
    const [x, y] = at(i)
    const p = K.easeOut(K.seg(t, s.send + 0.1 + i * 0.12, s.send + 0.5 + i * 0.12))
    // 光线：从卡片中心长到 logo，到了以后 logo 亮一圈
    if (p > 0.01) {
      const len = Math.hypot(x - card.x, y - card.y) * p
      const ang = Math.atan2(y - card.y, x - card.x)
      K.push(b, { kind: 'panel', x: card.x + (Math.cos(ang) * len) / 2, y: card.y + (Math.sin(ang) * len) / 2, w: len, h: Math.max(3, S * 0.006), rz: ang, fill: K.rgba(L.accent), opacity: k * 0.8, order: 20 })
      const ring = K.seg(t, s.send + 0.5 + i * 0.12, s.send + 1.1 + i * 0.12)
      if (ring > 0 && ring < 1) K.push(b, { kind: 'panel', x, y, w: ls * (1.2 + ring), h: ls * (1.2 + ring), fill: [0, 0, 0, 0], radius: ls, border: Math.max(2, S * 0.004), borderColor: K.rgba(L.accent), opacity: 1 - ring, order: 21 })
    }
    K.push(b, { kind: 'panel', x, y, w: ls * 1.3, h: ls * 1.3, fill: K.rgba(L.cardColor), radius: ls * 0.65, border: Math.max(1.5, S * 0.002), borderColor: K.rgba(p > 0.95 ? L.accent : L.line), opacity: k, order: 22 })
    K.logo(b, i, x, y + hopOf(b, s, i) * S * 0.015, ls * 0.8, { opacity: k, order: 23 })
  }
  boxPanel(b, card, k, { order: 24 })
  typeIn(b, s, card, { size: S * 0.034, color: L.ink, lines: 5, pad: S * 0.04, opacity: k })
  sendKey(b, s, cell, card.x + card.w / 2 - S * 0.05, card.y - card.h / 2 + S * 0.05, k, 0.07)
}

// ── 8 代码编辑器：带行号和光标的编辑器里打出提示词 ─────────────────────

const editor: PromptVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const win = L.land ? BX(cell, b, 0.1, 0.19, 0.9, 0.86) : BX(cell, b, 0.09, 0.18, 0.91, 0.8)
  const inner = terminalWin(b, win, k, 'prompt.txt — 剪辑高手9527')
  const ink = K.wstr(b.v, 'termInk', '#D7F5DD')
  const fs = S * 0.03
  const lh = fs * L.ts * 1.4
  const gutter = S * 0.07
  const area = { x: inner.x + gutter / 2, y: inner.y, w: inner.w - gutter, h: inner.h - S * 0.06 }
  const tt = typeIn(b, s, area, { size: fs, color: ink, font: MONO, lines: 9, pad: S * 0.03, caret: ink, weight: 600, opacity: k })
  // 行号：跟着打出来的行数
  const rows = Math.max(1, Math.round(tt.h / lh))
  for (let r = 0; r < Math.max(rows, 3); r += 1) {
    const y = area.y + area.h / 2 - S * 0.03 - lh * (r + 0.5) + fs * L.ts * 0.12
    K.text(b, String(r + 1), { size: fs * 0.9, weight: 600, color: '#5C6370', font: MONO }, inner.x - inner.w / 2 + gutter * 0.7, y, 'rc', { opacity: k * (r < rows ? 1 : 0.5), order: 30 })
  }
  K.vline(b, inner.x - inner.w / 2 + gutter * 0.9, inner.y - inner.h / 2, inner.y + inner.h / 2, { color: '#2E323B', opacity: k, order: 29 })
  // 状态栏：发送后写「已发给 N 个模型」，logo 依次亮
  const sy = win.y - win.h / 2 + S * 0.028
  K.push(b, { kind: 'panel', x: win.x, y: sy, w: win.w - S * 0.01, h: S * 0.05, fill: K.rgba(L.accent), radius: S * 0.012, opacity: k * (0.35 + 0.65 * sentOf(b, s)), order: 29 })
  K.text(b, t >= s.send ? `已发给 ${n} 个模型` : `UTF-8 · ${Array.from(shownOf(b, s)).length} 字`, { size: S * 0.022, weight: 700, color: '#ffffff' }, win.x - win.w / 2 + S * 0.03, sy, 'lc', { opacity: k, order: 30 })
  for (let i = 0; i < n; i += 1) {
    const on = K.seg(t, s.send + 0.2 + i * 0.15, s.send + 0.4 + i * 0.15)
    K.logo(b, i, win.x + win.w / 2 - S * 0.04 - (n - 1 - i) * S * 0.05, sy, S * 0.036, { opacity: k * K.lerp(0.35, 1, on), order: 30 })
  }
  K.cursor(b, P(cell, b, 0.7, 0.92), [win.x + win.w / 2 - S * 0.05, sy], s.send - 0.9, s.send - 0.08, s.send, s.send + 0.5)
}

// ── 9 复印分发：同一张提示卡复制几份，飞到每个 logo 下面 ───────────────

const copies: PromptVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const card = L.land ? BX(cell, b, 0.28, 0.18, 0.72, 0.56) : BX(cell, b, 0.12, 0.17, 0.88, 0.5)
  boxPanel(b, card, k)
  typeIn(b, s, card, { size: S * 0.034, color: L.ink, lines: 5, pad: S * 0.04, opacity: k })
  sendKey(b, s, cell, card.x + card.w / 2 - S * 0.05, card.y - card.h / 2 + S * 0.05, k, 0.07)
  const pos = rowPos(cell, b, n, 0.5 - Math.min(0.32, 0.17 * (n - 1)), 0.5 + Math.min(0.32, 0.17 * (n - 1)), L.land ? 0.66 : 0.6)
  const ls = S * 0.09 * L.logoK
  const cw = Math.min(card.w * 0.42, (L.W * 0.8) / n)
  const ch = (cw * card.h) / card.w
  for (let i = 0; i < n; i += 1) {
    const [x, y] = pos(i)
    K.logo(b, i, x, y + hopOf(b, s, i) * S * 0.02, ls, { opacity: k, order: 22 })
    // 复印：一份份从卡片上「印」出来（先叠在原位，再落到 logo 下面）
    const p = K.easeInOut(K.seg(t, s.send + 0.15 + i * 0.25, s.send + 0.75 + i * 0.25))
    if (p <= 0.01) continue
    const bx = { x: K.lerp(card.x, x, p), y: K.lerp(card.y, y - ls * 0.6 - ch / 2 - S * 0.02, p), w: K.lerp(card.w, cw, p), h: K.lerp(card.h, ch, p) }
    boxPanel(b, bx, k, { order: 30 + i, rz: K.bump(p) * 0.06 * (i % 2 ? 1 : -1) })
    const text = K.typedRows(K.wstr(b.v, 'prompt', ''), { size: S * 0.034 * L.ts * (bx.w / card.w), weight: 800, color: L.ink, lineH: 1.4 }, bx.w - S * 0.06 * (bx.w / card.w), 5)
    K.text(b, text.split('\n').slice(0, 5).join('\n'), { size: S * 0.034 * (bx.w / card.w), weight: 800, color: L.ink, lineH: 1.4, maxW: bx.w - S * 0.06 * (bx.w / card.w), lines: 5 }, bx.x - bx.w / 2 + S * 0.03 * (bx.w / card.w), bx.y + bx.h / 2 - S * 0.03 * (bx.w / card.w), 'lt', { opacity: k, order: 30.5 + i })
  }
}

// ── 10 三维键盘：键盘按键随打字按下，上面屏幕出字 ─────────────────────

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']

const keyboard: PromptVariant['draw'] = (b, s, cell) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const n = b.models.length
  const k = enter(b, s.t0)
  head(b, s, cell, k)
  const screen = L.land ? BX(cell, b, 0.22, 0.17, 0.78, 0.5) : BX(cell, b, 0.1, 0.16, 0.9, 0.46)
  boxPanel(b, screen, k)
  typeIn(b, s, screen, { size: S * 0.034, color: L.ink, lines: 5, pad: S * 0.04, opacity: k })
  // 键盘：往后倒一点（rx），按键是一格格圆角方块；打字时按「当前这个字」对应的一个键（按字的编码挑一个）
  const kb = L.land ? BX(cell, b, 0.22, 0.55, 0.78, 0.84) : BX(cell, b, 0.08, 0.53, 0.92, 0.8)
  const tilt = 0.5
  K.push(b, { kind: 'panel', x: kb.x, y: kb.y, w: kb.w, h: kb.h, rx: tilt, fill: K.rgba(K.wstr(b.v, 'keyColor', '#2A2D35')), radius: S * 0.02, opacity: k, order: 12 })
  const chars = Array.from(shownOf(b, s))
  const typing = t >= s.type[0] && t < s.type[1]
  const cur = chars.length ? chars[chars.length - 1].codePointAt(0) ?? 0 : 0
  const ksz = Math.min((kb.w * 0.92) / 10.5, (kb.h * 0.8) / 4.4)
  ROWS.forEach((row, r) => {
    Array.from(row).forEach((ch, j) => {
      const x = kb.x + (j - (row.length - 1) / 2) * ksz * 1.06
      const y = kb.y + kb.h * 0.32 - r * ksz * 1.06
      const hit = typing && (cur + chars.length) % 26 === (r * 10 + j) % 26
      K.push(b, { kind: 'panel', x, y: y - (hit ? ksz * 0.06 : 0), w: ksz * 0.94, h: ksz * 0.94, rx: tilt, fill: K.rgba(hit ? L.accent : '#3A3E48'), radius: ksz * 0.16, opacity: k, order: 13 })
      K.text(b, ch, { size: ksz * 0.38, weight: 700, color: '#E6E8EE' }, x, y - (hit ? ksz * 0.06 : 0), 'cc', { rx: tilt, opacity: k, order: 14 })
    })
  })
  // 空格和回车：回车在发送那一刻按下
  const sp = { x: kb.x - ksz * 0.6, y: kb.y + kb.h * 0.32 - 3 * ksz * 1.06, w: ksz * 5.2, h: ksz * 0.94 }
  K.push(b, { kind: 'panel', x: sp.x, y: sp.y, w: sp.w, h: sp.h, rx: tilt, fill: K.rgba('#3A3E48'), radius: ksz * 0.16, opacity: k, order: 13 })
  const ent = K.bump(K.seg(t, s.send - 0.05, s.send + 0.25))
  K.push(b, { kind: 'panel', x: sp.x + sp.w / 2 + ksz * 1.6, y: sp.y - ent * ksz * 0.06, w: ksz * 2.2, h: ksz * 0.94, rx: tilt, fill: K.rgba(ent > 0.05 ? L.accent : '#4A4F5B'), radius: ksz * 0.16, opacity: k, order: 13 })
  K.text(b, '⏎', { size: ksz * 0.5, weight: 800, color: '#ffffff' }, sp.x + sp.w / 2 + ksz * 1.6, sp.y - ent * ksz * 0.06, 'cc', { rx: tilt, opacity: k, order: 14 })
  // 发出去以后屏幕下沿一排 logo 依次亮
  for (let i = 0; i < n; i += 1) {
    const on = K.seg(t, s.send + 0.2 + i * 0.15, s.send + 0.45 + i * 0.15)
    K.logo(b, i, screen.x + screen.w / 2 - S * 0.05 - (n - 1 - i) * S * 0.065, screen.y - screen.h / 2 + S * 0.045, S * 0.05, { opacity: k * K.lerp(0.3, 1, on), order: 27 })
  }
}

// ── 登记 ───────────────────────────────────────────────────────────────

export const PROMPT_VARIANTS: Record<string, PromptVariant> = {
  center: { label: '居中大输入框，logo 在上面一排', draw: center },
  bubble: { label: '聊天气泡（每个模型回「已收到」）', draw: bubble },
  terminal: { label: '终端命令', draw: terminal },
  sticky: { label: '便签（复制几张贴到每个 logo 上）', draw: sticky },
  letter: { label: '信封分发', draw: letter },
  beam: { label: '广播（光线连到每个 logo）', draw: beam },
  editor: { label: '代码编辑器（带行号）', draw: editor },
  copies: { label: '复印分发', draw: copies },
  keyboard: { label: '三维键盘', draw: keyboard }
}

const PR = 'vPrompt'
export const PROMPT_PARAMS: MotionParamDef[] = [
  { ...T('replyText', '提示词 · 模型回的那句', '已收到，开始剪辑'), when: [{ key: PR, is: ['bubble'] }] },
  { ...C('noteColor', '提示词 · 便签颜色', '#FFE48A'), when: [{ key: PR, is: ['sticky'] }] },
  { ...C('envColor', '提示词 · 信封颜色', '#F3E3C3'), when: [{ key: PR, is: ['letter'] }] },
  { ...C('keyColor', '提示词 · 键盘底色', '#2A2D35'), when: [{ key: PR, is: ['keyboard'] }] }
]
/** 默认编排的光标参数：默认、居中框、便签、信封、广播、复印、编辑器都画光标 */
export const PROMPT_USES: Record<string, [string, string[]]> = {}
