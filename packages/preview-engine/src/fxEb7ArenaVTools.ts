/**
 * 三维动效 风格21 舞台 · 分镜 1.5 工具介绍的其余呈现方式（第 1 种「工具白卡 + 连接线」在 fxEb7ArenaTools.ts 的 drawTools）。
 * 内容都一样：每个工具的图标、名字、一句话介绍、要点（参数 tools / toolIcon1…），连接线上的字（toolLink），这次参赛的模型；
 * 出现时间也一样：cues.a 第一个工具、cues.b 第二个工具（念到它的名字）、cues.link 连接线（念到「连接」）。
 */
import type { ArenaScene, Box, Build, Cell } from './fxEb7Arena'
import { C, R, T, sec } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { BX, K, P, enter } from './fxEb7ArenaVarKit'
import { drawModelRow, link, linkAt, logosGone, modelsAt, toolAt, toolBody, toolColor, toolIcon, toolsHead, toolsOf, type Tool, type ToolsScene } from './fxEb7ArenaTools'

export type ToolsVariant = {
  label: string
  draw: (b: Build, s: ToolsScene, cell: Cell, next: ArenaScene | undefined) => void
  /** 第 i 个模型 logo 在这一格的位置（下一格选手介绍的 logo 从这里飞过去）；不写就用最下面那排的位置 */
  logoPos?: (b: Build, s: ToolsScene, cell: Cell, i: number, t: number) => [number, number]
}
const TV = 'vTools'
const deg = (d: number): number => (d * Math.PI) / 180
const linkLabel = (b: Build): string => K.wstr(b.v, 'toolLink', '连接器（MCP）')
/** 第 i 个工具的出场进度 */
const kOf = (b: Build, s: ToolsScene, n: number, i: number, d = 0.5): number => {
  const a = toolAt(s, n)(i)
  return K.easeOut(K.seg(b.t, a, a + d))
}

// ── 整组变换：from 之后加进清单的几块一起挪 ─────────────────────────────
/** 绕竖轴转（刚体）：横向位置按 cos 收拢，前后错开，每块再转同样的角度 */
function rotY(b: Build, from: number, cx: number, a: number): void {
  const c = Math.cos(a)
  const s = Math.sin(a)
  for (let j = from; j < b.q.length; j += 1) {
    const q = b.q[j]
    const dx = q.x - cx
    q.x = cx + dx * c
    q.z = (q.z ?? 0) - dx * s
    q.ry = (q.ry ?? 0) + a
  }
}
/** 绕 (px, py) 在画面里转 a（弧度） */
function rotZ(b: Build, from: number, px: number, py: number, a: number): void {
  const c = Math.cos(a)
  const s = Math.sin(a)
  for (let j = from; j < b.q.length; j += 1) {
    const q = b.q[j]
    const dx = q.x - px
    const dy = q.y - py
    q.x = px + dx * c - dy * s
    q.y = py + dx * s + dy * c
    q.rz = (q.rz ?? 0) + a
  }
}
/** 横向压扁到 c 倍（翻牌） */
function squashX(b: Build, from: number, cx: number, c: number): void {
  for (let j = from; j < b.q.length; j += 1) {
    const q = b.q[j]
    q.x = cx + (q.x - cx) * c
    q.w *= c
  }
}
/** 把这几块的层次整体抬高 d（后出来的压在前面的上面） */
function raise(b: Build, from: number, d: number): void {
  for (let j = from; j < b.q.length; j += 1) b.q[j].order = (b.q[j].order ?? 20) + d
}
/** 一块白底圆角卡（带投影和描边） */
function plate(b: Build, bx: Box, k: number, o: { fill?: string; border?: string; radius?: number; order?: number } = {}): void {
  const { S } = b.look
  const r = o.radius ?? S * 0.03
  const order = o.order ?? 20
  K.shadowOf(b, bx.x, bx.y, bx.w, bx.h, { radius: r, order: order - 1, opacity: k })
  K.push(b, { kind: 'panel', x: bx.x, y: bx.y, w: bx.w, h: bx.h, fill: K.rgba(o.fill ?? b.look.cardColor), radius: r, ...(o.border ? { border: Math.max(2, S * 0.003), borderColor: K.rgba(o.border) } : {}), opacity: k, order })
}
/** 默认那套卡片位置：横屏左右排、竖屏上下排 */
function cardBoxes(b: Build, cell: Cell, n: number, land: [number, number] = [0.22, 0.66], port: [number, number] = [0.17, 0.79]): Box[] {
  return Array.from({ length: n }, (_, i) => {
    if (b.look.land) {
      const gap = n > 1 ? (n > 2 ? 0.08 : 0.16) : 0
      const w = (0.88 - gap * (n - 1)) / n
      return BX(cell, b, 0.06 + i * (w + gap), land[0], 0.06 + i * (w + gap) + w, land[1])
    }
    const gap = n > 1 ? 0.09 : 0
    const h = (port[1] - port[0] - gap * (n - 1)) / n
    return BX(cell, b, 0.08, port[0] + i * (h + gap), 0.92, port[0] + i * (h + gap) + h)
  })
}
/** 相邻两块之间的连接线（横屏左右、竖屏上下），从后一块连到前一块 */
function linkBoxes(b: Build, boxes: Box[], k: number, o: { speed?: number; vertical?: boolean } = {}): void {
  const v = o.vertical ?? !b.look.land
  for (let i = 1; i < boxes.length; i += 1) {
    const a = boxes[i - 1]
    const c = boxes[i]
    const from: [number, number] = v ? [c.x, c.y + c.h / 2] : [c.x - c.w / 2, c.y]
    const to: [number, number] = v ? [a.x, a.y - a.h / 2] : [a.x + a.w / 2, a.y]
    link(b, from, to, k, i === 1 ? linkLabel(b) : '', { speed: o.speed })
  }
}
const linkK = (b: Build, s: ToolsScene, n: number, d = 0): number => {
  const la = linkAt(s, n) + d
  return K.easeOut(K.seg(b.t, la, la + 0.6))
}

// ── 2 卫星图：剪辑软件和 AI 客户端两个圆点，参赛模型像卫星绕着客户端转 ─────────
type OrbitNode = { x: number; y: number; r: number; info: Box }
/** 各工具圆点和介绍的位置：剪辑软件（第一个）单独一处，AI 客户端（其余）排在另一边；模型绕最后一个转 */
function orbitNodes(b: Build, cell: Cell, n: number): OrbitNode[] {
  const L = b.look
  const { S } = L
  if (L.land) {
    // 从左到右：客户端…剪辑软件；介绍在圆点下面（卫星轨道下面留出位置）
    const r = S * 0.09
    return Array.from({ length: n }, (_, i) => {
      const j = n - 1 - i
      const u = 0.06 + ((j + 0.5) * 0.88) / n
      const half = 0.44 / n - 0.015
      const [x, y] = P(cell, b, u, 0.42)
      return { x, y, r, info: BX(cell, b, u - half, 0.655, u + half, 0.9) }
    })
  }
  // 竖屏：剪辑软件在左上（介绍在它右边），客户端在下面一排（介绍在轨道下面）
  const r = S * 0.085
  if (n === 1) {
    const [x, y] = P(cell, b, 0.5, 0.42)
    return [{ x, y, r, info: BX(cell, b, 0.1, 0.6, 0.9, 0.82) }]
  }
  const [x0, y0] = P(cell, b, 0.2, 0.27)
  const nodes: OrbitNode[] = [{ x: x0, y: y0, r, info: BX(cell, b, 0.32, 0.15, 0.95, 0.4) }]
  for (let j = 0; j < n - 1; j += 1) {
    const u = 0.08 + ((j + 0.5) * 0.84) / (n - 1)
    const half = 0.42 / (n - 1) - 0.01
    const [x, y] = P(cell, b, u, 0.58)
    nodes.push({ x, y, r: r * (n > 2 ? 0.8 : 1), info: BX(cell, b, u - half, 0.74, u + half, 0.9) })
  }
  return nodes
}
const orbitR = (b: Build, node: OrbitNode): number => node.r * 1.75 * K.clamp(K.wnum(b.v, 'tlOrbitR', 1), 0.6, 1.6)
const orbitAngle = (b: Build, i: number, m: number, t: number): number => Math.PI * 2 * (i / Math.max(1, m) + K.clamp(K.wnum(b.v, 'tlOrbitSpeed', 0.08), 0, 0.5) * t) + Math.PI / 2
const orbitLogo: NonNullable<ToolsVariant['logoPos']> = (b, _s, cell, i, t) => {
  const nodes = orbitNodes(b, cell, Math.max(1, toolsOf(b).length))
  const c = nodes[nodes.length - 1]
  const a = orbitAngle(b, i, b.models.length, t)
  const ro = orbitR(b, c)
  return [c.x + Math.cos(a) * ro, c.y + Math.sin(a) * ro]
}
const orbit: ToolsVariant['draw'] = (b, s, cell, next) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const tools = toolsOf(b)
  const n = tools.length
  if (!n) return
  toolsHead(b, s, cell)
  const nodes = orbitNodes(b, cell, n)
  tools.forEach((tool, i) => {
    const k = kOf(b, s, n, i)
    if (k <= 0.003) return
    const nd = nodes[i]
    const sc = K.backOut(K.c01(k), 1.4)
    const d = nd.r * 2 * sc
    K.shadowOf(b, nd.x, nd.y, d, d, { radius: d / 2, order: 21, opacity: k })
    K.push(b, { kind: 'panel', x: nd.x, y: nd.y, w: d, h: d, fill: K.rgba(L.cardColor), radius: d / 2, border: Math.max(3, S * 0.006), borderColor: K.rgba(toolColor(b, i)), opacity: k, order: 22 })
    toolIcon(b, i, tool.name, nd.x, nd.y, d * 0.58, k, 24, false)
    // 竖屏剪辑软件的介绍在圆点右边（左对齐），别的在圆点下面（居中）
    const side = !L.land && n > 1 && i === 0
    // 竖屏右边那块偏窄（宽按短边算只有 0.6 左右），字号再放大一档，排不下时 toolBody 会自己缩回来
    toolBody(b, i, tool, { ...nd.info, y: nd.info.y - (1 - k) * S * 0.03 }, k, { mode: side ? 'wide' : 'tall', icon: false, z: side ? 1.45 : L.land ? 1.3 : 1.15 })
  })
  // 连接线：客户端 → 剪辑软件（圆点边上连到圆点边上）
  if (n > 1) {
    const lk = linkK(b, s, n)
    for (let i = 1; i < n; i += 1) {
      const a = nodes[0]
      const c = nodes[i]
      const ang = Math.atan2(a.y - c.y, a.x - c.x)
      link(b, [c.x + Math.cos(ang) * c.r * 1.05, c.y + Math.sin(ang) * c.r * 1.05], [a.x - Math.cos(ang) * a.r * 1.05, a.y - Math.sin(ang) * a.r * 1.05], lk, i === 1 ? linkLabel(b) : '', { dots: false })
    }
  }
  // 卫星：参赛模型绕最后一个工具（AI 客户端）转，轨道一圈细线
  const m = b.models.length
  if (!m) return
  const ma = modelsAt(s, n)
  const c = nodes[n - 1]
  const ro = orbitR(b, c)
  const rk = K.easeOut(K.seg(t, ma - 0.3, ma + 0.3))
  K.push(b, { kind: 'panel', x: c.x, y: c.y, w: ro * 2, h: ro * 2, fill: [0, 0, 0, 0], radius: ro, border: Math.max(2, S * 0.003), borderColor: K.rgba(L.line), opacity: rk, order: 18 })
  const gone = logosGone(b, next)
  b.models.forEach((_, i) => {
    const p = K.seg(t, ma + i * 0.15, ma + 0.5 + i * 0.15)
    if (p <= 0) return
    const a = orbitAngle(b, i, m, t)
    const x = c.x + Math.cos(a) * ro
    const y = c.y + Math.sin(a) * ro
    const d = S * 0.075 * L.logoK * K.backOut(p, 1.6)
    K.shadowOf(b, x, y, d, d, { radius: d / 2, order: 27, opacity: K.c01(p) })
    K.push(b, { kind: 'panel', x, y, w: d, h: d, fill: K.rgba(L.cardColor), radius: d / 2, border: Math.max(2, S * 0.003), borderColor: K.rgba(L.line), opacity: K.c01(p), order: 28 })
    if (!gone) K.logo(b, i, x, y, d * 0.7, { opacity: K.c01(p), order: 29 })
  })
  // 模型名不跟着卫星转（转到连接线、标题、介绍旁边会挤在一起）：轨道正下方一排图例，小 logo + 名字
  const fs = S * 0.022
  const ls = S * 0.032 * L.logoK
  const gap = S * 0.03
  const items = b.models.map((md) => K.textTex(md.model, { size: fs * L.ts, weight: 800, color: L.ink }).w + ls + S * 0.012)
  const total0 = items.reduce((a, w) => a + w, 0) + gap * (m - 1)
  const zk = Math.min(1, (c.info.w * 1.1) / Math.max(1, total0))
  const ly = c.y - ro - (S * 0.075 * L.logoK) / 2 - S * 0.032
  let lx = c.x - (total0 * zk) / 2
  b.models.forEach((md, i) => {
    const p = K.c01(K.seg(t, ma + i * 0.15, ma + 0.5 + i * 0.15))
    if (p <= 0.003) {
      lx += (items[i] + gap) * zk
      return
    }
    if (!gone) K.logo(b, i, lx + (ls * zk) / 2, ly, ls * zk, { opacity: p, order: 27 })
    K.text(b, md.model, { size: fs * zk, weight: 800, color: L.ink }, lx + (ls + S * 0.012) * zk, ly, 'lc', { opacity: p, order: 27 })
    lx += (items[i] + gap) * zk
  })
}

// ── 3 流程图：参赛模型 → AI 客户端 → 剪辑软件 → 成片，一路箭头流过去 ───────────
type FlowItem = { kind: 'models' } | { kind: 'tool'; i: number } | { kind: 'result' }
const flowItems = (n: number): FlowItem[] => [{ kind: 'models' }, ...Array.from({ length: n }, (_, j): FlowItem => ({ kind: 'tool', i: n - 1 - j })), { kind: 'result' }]
/** 第 j 个节点的中心、节点大小和下面（竖屏是右边）那一块说明的位置 */
function flowGeom(b: Build, cell: Cell, c: number, j: number): { x: number; y: number; ns: number; info: Box } {
  const L = b.look
  const { S } = L
  if (L.land) {
    const span = 0.88 / c
    const u = 0.06 + (j + 0.5) * span
    const [x, y] = P(cell, b, u, 0.33)
    return { x, y, ns: Math.min(S * 0.13, (L.W * span) * 0.5), info: BX(cell, b, u - span / 2 + 0.008, 0.43, u + span / 2 - 0.008, 0.82) }
  }
  const span = 0.68 / c
  const v = 0.17 + (j + 0.5) * span
  const [x, y] = P(cell, b, 0.19, v)
  return { x, y, ns: Math.min(S * 0.14, L.H * span * 0.6), info: BX(cell, b, 0.31, v - span / 2 + 0.006, 0.93, v + span / 2 - 0.006) }
}
/** 模型节点里每个 logo 的位置（几行几列排在节点里） */
function flowLogoAt(x: number, y: number, ns: number, i: number, m: number): [number, number, number] {
  const g = Math.max(1, Math.ceil(Math.sqrt(m)))
  const cs = (ns * 0.82) / g
  const row = Math.floor(i / g)
  const col = i % g
  const rows = Math.ceil(m / g)
  const inRow = row === rows - 1 ? m - row * g : g
  return [x + (col - (inRow - 1) / 2) * cs, y - (row - (rows - 1) / 2) * cs, cs * 0.8]
}
const flowLogo: NonNullable<ToolsVariant['logoPos']> = (b, _s, cell, i) => {
  const n = Math.max(1, toolsOf(b).length)
  const g = flowGeom(b, cell, n + 2, 0)
  const [x, y] = flowLogoAt(g.x, g.y, g.ns, i, b.models.length)
  return [x, y]
}
const flow: ToolsVariant['draw'] = (b, s, cell, next) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const tools = toolsOf(b)
  const n = tools.length
  if (!n) return
  toolsHead(b, s, cell)
  const items = flowItems(n)
  const c = items.length
  const at = toolAt(s, n)
  const ma = modelsAt(s, n)
  const ra = Math.max(linkAt(s, n), ma) + 0.5
  const kAt = (it: FlowItem): number => {
    const a = it.kind === 'tool' ? at(it.i) : it.kind === 'models' ? ma : ra
    return K.easeOut(K.seg(t, a, a + 0.5))
  }
  const speed = K.clamp(K.wnum(b.v, 'tlFlowSpeed', 1), 0, 3)
  const gone = logosGone(b, next)
  items.forEach((it, j) => {
    const g = flowGeom(b, cell, c, j)
    const k = kAt(it)
    if (k <= 0.003) return
    const sc = K.backOut(K.c01(k), 1.3)
    const ns = g.ns * sc
    if (it.kind === 'tool') {
      toolIcon(b, it.i, tools[it.i].name, g.x, g.y, ns, k)
      toolBody(b, it.i, tools[it.i], g.info, k, { mode: L.land ? 'tall' : 'wide', icon: false, z: L.land ? 1.2 : 0.85 })
    } else if (it.kind === 'models') {
      plate(b, { x: g.x, y: g.y, w: ns, h: ns }, k, { border: L.line, radius: ns * 0.22, order: 22 })
      b.models.forEach((_, i) => {
        const [lx, ly, ls] = flowLogoAt(g.x, g.y, ns, i, b.models.length)
        if (!gone) K.logo(b, i, lx, ly, ls * L.logoK, { opacity: k, order: 24 })
      })
      const pseudo: Tool = { name: K.wstr(b.v, 'toolModels', '这次参赛的模型'), desc: '', points: b.models.map((m) => m.model) }
      toolBody(b, 0, pseudo, g.info, k, { mode: L.land ? 'tall' : 'wide', icon: false, z: L.land ? 1.2 : 0.85 })
    } else {
      K.shadowOf(b, g.x, g.y, ns, ns, { radius: ns / 2, order: 21, opacity: k })
      K.push(b, { kind: 'panel', x: g.x, y: g.y, w: ns, h: ns, fill: K.rgba(L.accent), radius: ns / 2, opacity: k, order: 22 })
      K.icon(b, 'play', '#ffffff', g.x + ns * 0.04, g.y, ns * 0.45, { opacity: k, order: 24 })
      toolBody(b, 0, { name: K.wstr(b.v, 'tlFlowEnd', '剪出成片'), desc: '', points: [] }, g.info, k, { mode: L.land ? 'tall' : 'wide', icon: false, z: L.land ? 1.2 : 0.85 })
    }
  })
  // 箭头：相邻两个节点都出来了才连；客户端 → 剪辑软件那一段念到「连接」才连，线上写连接器
  for (let j = 1; j < c; j += 1) {
    const a = flowGeom(b, cell, c, j - 1)
    const z = flowGeom(b, cell, c, j)
    const p = items[j - 1]
    const q = items[j]
    const isLink = p.kind === 'tool' && q.kind === 'tool' && q.i === 0
    const k = Math.min(kAt(p), kAt(q), isLink ? linkK(b, s, n) : 1)
    const gap = S * 0.02
    const from: [number, number] = L.land ? [a.x + a.ns / 2 + gap, a.y] : [a.x, a.y - a.ns / 2 - gap]
    const to: [number, number] = L.land ? [z.x - z.ns / 2 - gap, z.y] : [z.x, z.y + z.ns / 2 + gap]
    link(b, from, to, k, isLink ? linkLabel(b) : '', { speed, dots: false })
  }
}

// ── 4 桌面窗口：每个工具一扇应用窗口（标题栏三个圆点 + 软件名），两扇窗朝中间侧一点 ──
const windows: ToolsVariant['draw'] = (b, s, cell, next) => {
  const L = b.look
  const { S } = L
  const tools = toolsOf(b)
  const n = tools.length
  if (!n) return
  toolsHead(b, s, cell)
  const boxes = cardBoxes(b, cell, n, [0.22, 0.68], [0.17, 0.78])
  const tilt = deg(K.clamp(K.wnum(b.v, 'tlWinTilt', 8), 0, 25))
  const barCol = K.wstr(b.v, 'tlWinBar', '#2A2D35')
  const bh = S * 0.05
  tools.forEach((tool, i) => {
    const k = kOf(b, s, n, i, 0.6)
    if (k <= 0.003) return
    const bx = { ...boxes[i], y: boxes[i].y - (1 - k) * S * 0.08 }
    const at0 = b.q.length
    const top = bx.y + bx.h / 2
    plate(b, bx, k, { radius: S * 0.018, border: L.line })
    // 标题栏：上面两个角圆、下面两个角方
    K.push(b, { kind: 'panel', x: bx.x, y: top - bh / 2, w: bx.w, h: bh, fill: K.rgba(barCol), radius: S * 0.018, opacity: k, order: 21 })
    K.push(b, { kind: 'panel', x: bx.x, y: top - bh * 0.75, w: bx.w, h: bh * 0.5, fill: K.rgba(barCol), opacity: k, order: 21 })
      ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, j) => K.push(b, { kind: 'panel', x: bx.x - bx.w / 2 + S * 0.03 + j * S * 0.028, y: top - bh / 2, w: S * 0.018, h: S * 0.018, fill: K.rgba(col), radius: S * 0.009, opacity: k, order: 22 }))
    K.text(b, tool.name, { size: S * 0.024, weight: 700, color: '#ffffff', maxW: bx.w * 0.55, shrink: true }, bx.x, top - bh / 2, 'cc', { opacity: k, order: 22 })
    toolBody(b, i, tool, { x: bx.x, y: bx.y - bh / 2, w: bx.w, h: bx.h - bh }, k)
    // 横屏左边那扇往右侧、右边那扇往左侧；竖屏一左一右交替
    const dir = n === 1 ? 0 : L.land ? (i - (n - 1) / 2 < 0 ? 1 : i - (n - 1) / 2 > 0 ? -1 : 0) : i % 2 ? -1 : 1
    rotY(b, at0, bx.x, dir * tilt * (0.6 + 0.4 * k))
  })
  if (n > 1) linkBoxes(b, boxes, linkK(b, s, n))
  drawModelRow(b, cell, modelsAt(s, n), next)
}

// ── 5 程序坞：下面一条程序坞放着工具图标和参赛模型，念到谁谁的图标跳一下、上面弹出介绍卡 ──
/** 从 from 之后加进来的几块以 (px, py) 为中心缩放到 s 倍 */
function scaleAt(b: Build, from: number, px: number, py: number, s: number): void {
  for (let j = from; j < b.q.length; j += 1) {
    const q = b.q[j]
    q.x = px + (q.x - px) * s
    q.y = py + (q.y - py) * s
    q.w *= s
    q.h *= s
    if (q.radius) q.radius *= s
  }
}
type DockGeom = { bar: Box; tools: Array<[number, number, number]>; models: Array<[number, number, number]>; sep: number }
function dockGeom(b: Build, cell: Cell, n: number, m: number): DockGeom {
  const L = b.look
  const { S } = L
  const [, y] = P(cell, b, 0.5, L.land ? 0.83 : 0.875)
  const ti = S * (L.land ? 0.095 : 0.1) * L.logoK
  const mi = ti * 0.78
  const g = S * 0.03
  const pad = S * 0.03
  const sepW = m ? g * 1.6 : 0
  const w = n * ti + (n - 1) * g + (m ? sepW + m * mi + (m - 1) * g : 0) + pad * 2
  let x = cell.x - w / 2 + pad
  const tools: Array<[number, number, number]> = []
  for (let i = 0; i < n; i += 1) {
    tools.push([x + ti / 2, y, ti])
    x += ti + g
  }
  const sep = x - g + sepW / 2
  x += sepW
  const models: Array<[number, number, number]> = []
  for (let i = 0; i < m; i += 1) {
    models.push([x + mi / 2, y, mi])
    x += mi + g
  }
  return { bar: { x: cell.x, y, w, h: ti + pad * 1.2 }, tools, models, sep }
}
const dockLogo: NonNullable<ToolsVariant['logoPos']> = (b, _s, cell, i) => {
  const d = dockGeom(b, cell, Math.max(1, toolsOf(b).length), b.models.length)
  const p = d.models[i] ?? d.tools[0]
  return [p[0], p[1]]
}
const dock: ToolsVariant['draw'] = (b, s, cell, next) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const tools = toolsOf(b)
  const n = tools.length
  if (!n) return
  toolsHead(b, s, cell)
  const k0 = enter(b, s.t0)
  const m = b.models.length
  const d = dockGeom(b, cell, n, m)
  const at = toolAt(s, n)
  const bounce = K.clamp(K.wnum(b.v, 'tlDockBounce', 1), 0, 2)
  plate(b, { ...d.bar, y: d.bar.y - (1 - k0) * S * 0.05 }, k0, { fill: K.wstr(b.v, 'tlDockColor', '#EEF1F6'), radius: S * 0.035, border: L.line, order: 40 })
  if (m) K.push(b, { kind: 'panel', x: d.sep, y: d.bar.y, w: Math.max(2, S * 0.003), h: d.bar.h * 0.6, fill: K.rgba(L.line), opacity: k0, order: 41 })
  const cards = cardBoxes(b, cell, n, [0.2, 0.64], [0.16, 0.76])
  tools.forEach((tool, i) => {
    const [ix, iy0, isz] = d.tools[i]
    // 念到它：图标跳两下（越跳越低）
    const p = K.seg(t, at(i), at(i) + 0.9)
    const iy = iy0 + Math.abs(Math.sin(p * Math.PI * 2)) * (1 - p) * S * 0.06 * bounce - (1 - k0) * S * 0.05
    toolIcon(b, i, tool.name, ix, iy, isz, k0, 43)
    // 跳完弹出介绍卡（从图标那里放大出来），图标下面亮一个小圆点（在用）
    const ck = K.easeOut(K.seg(t, at(i) + 0.25, at(i) + 0.75))
    if (ck <= 0.003) return
    K.push(b, { kind: 'panel', x: ix, y: iy0 - isz / 2 - S * 0.014, w: S * 0.01, h: S * 0.01, fill: K.rgba(L.ink), radius: S * 0.005, opacity: ck, order: 44 })
    const cb = cards[i]
    const at0 = b.q.length
    plate(b, cb, ck, { border: toolColor(b, i) })
    toolBody(b, i, tool, cb, ck)
    // 横屏：卡片下沿一根细线连到图标
    if (L.land) {
      const fx = cb.x
      const fy = cb.y - cb.h / 2
      const tx = ix
      const ty = iy0 + isz / 2 + S * 0.01
      const len = Math.hypot(tx - fx, ty - fy)
      K.push(b, { kind: 'panel', x: (fx + tx) / 2, y: (fy + ty) / 2, w: len, h: Math.max(2, S * 0.003), rz: Math.atan2(ty - fy, tx - fx), fill: K.rgba(toolColor(b, i)), opacity: ck * 0.8, order: 18 })
    }
    scaleAt(b, at0, ix, iy0, K.lerp(0.25, 1, ck))
  })
  if (n > 1) linkBoxes(b, cards, linkK(b, s, n))
  // 程序坞右边：参赛模型一个个弹进来
  const ma = modelsAt(s, n)
  const gone = logosGone(b, next)
  b.models.forEach((_, i) => {
    const [mx, my, ms] = d.models[i]
    const pk = K.seg(t, ma + i * 0.15, ma + 0.5 + i * 0.15)
    if (pk <= 0) return
    const sz = ms * K.backOut(pk, 1.6)
    K.push(b, { kind: 'panel', x: mx, y: my, w: sz, h: sz, fill: K.rgba(L.cardColor), radius: sz * 0.22, border: Math.max(2, S * 0.003), borderColor: K.rgba(L.line), opacity: K.c01(pk), order: 42 })
    if (!gone) K.logo(b, i, mx, my, sz * 0.72, { opacity: K.c01(pk), order: 43 })
  })
}

// ── 6 搜索框：像系统搜索一样一个个打出工具名，下面列出结果（图标、名字、介绍、要点）──
const search: ToolsVariant['draw'] = (b, s, cell, next) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const tools = toolsOf(b)
  const n = tools.length
  if (!n) return
  toolsHead(b, s, cell)
  const k0 = enter(b, s.t0)
  const at = toolAt(s, n)
  const cps = K.clamp(K.wnum(b.v, 'tlTypeSpeed', 12), 4, 30)
  const durOf = (i: number): number => Array.from(tools[i].name).length / cps
  const doneAt = (i: number): number => at(i) + durOf(i)
  // 搜索框里现在是什么：还没开始打 / 全搜完一会儿以后显示提示字，中间是正在打（或刚打完）的那个名字
  let cur = -1
  for (let i = 0; i < n; i += 1) if (t >= at(i)) cur = i
  const allDone = doneAt(n - 1) + 0.9
  const typing = cur >= 0 && t < allDone
  const typed = typing ? Array.from(tools[cur].name).slice(0, Math.floor((t - at(cur)) * cps + 1e-6)).join('') : ''
  const bar = L.land ? BX(cell, b, 0.2, 0.19, 0.8, 0.28) : BX(cell, b, 0.08, 0.16, 0.92, 0.235)
  const by = bar.y - (1 - k0) * S * 0.03
  K.shadowOf(b, bar.x, by, bar.w, bar.h, { radius: bar.h / 2, order: 21, opacity: k0 })
  K.push(b, { kind: 'panel', x: bar.x, y: by, w: bar.w, h: bar.h, fill: K.rgba(L.cardColor), radius: bar.h / 2, border: Math.max(2, S * 0.004), borderColor: K.rgba(typing ? L.accent : L.line), opacity: k0, order: 22 })
  // 放大镜：一个圈 + 一个把
  const mr = bar.h * 0.2
  const mx = bar.x - bar.w / 2 + bar.h * 0.55
  K.push(b, { kind: 'panel', x: mx, y: by + mr * 0.15, w: mr * 2, h: mr * 2, fill: [0, 0, 0, 0], radius: mr, border: Math.max(2, S * 0.005), borderColor: K.rgba(L.muted), opacity: k0, order: 23 })
  K.push(b, { kind: 'panel', x: mx + mr * 1.05, y: by - mr * 0.95, w: mr * 0.95, h: Math.max(2, S * 0.005), rz: -Math.PI / 4, fill: K.rgba(L.muted), radius: S * 0.002, opacity: k0, order: 23 })
  const tx = mx + mr * 2.2
  const fs = bar.h * 0.42
  if (typed) {
    const w = K.text(b, typed, { size: fs, weight: 800, color: L.ink, maxW: bar.w - bar.h * 1.6 }, tx, by, 'lc', { opacity: k0, order: 24 }).w
    if (t < doneAt(cur) + 0.4 && Math.floor(t * 2.4) % 2 === 0) K.push(b, { kind: 'panel', x: tx + w + S * 0.008, y: by, w: Math.max(2, S * 0.004), h: fs * 1.1, fill: K.rgba(L.accent), opacity: k0, order: 24 })
  } else K.text(b, K.wstr(b.v, 'tlSearchHint', '搜索这次用的工具'), { size: fs, weight: 600, color: L.muted, maxW: bar.w - bar.h * 1.6 }, tx, by, 'lc', { opacity: k0, order: 24 })
  // 结果：打完名字出来一条（竖屏一行行往下排，横屏一列列往右排）
  const gap = n > 1 ? 0.045 : 0
  const rh = (0.79 - 0.29 - gap * (n - 1)) / n
  const rows = L.land ? cardBoxes(b, cell, n, [0.33, 0.69]) : tools.map((_, i) => BX(cell, b, 0.08, 0.29 + i * (rh + gap), 0.92, 0.29 + i * (rh + gap) + rh))
  tools.forEach((tool, i) => {
    const k = K.easeOut(K.seg(t, doneAt(i) + 0.1, doneAt(i) + 0.5))
    if (k <= 0.003) return
    const rb = { ...rows[i], y: rows[i].y + (1 - k) * S * 0.03 }
    plate(b, rb, k, { border: L.line, radius: S * 0.022 })
    // 左边（横屏是上边）一道工具颜色，像选中的搜索结果
    if (L.land) K.push(b, { kind: 'panel', x: rb.x, y: rb.y + rb.h / 2 - S * 0.006, w: rb.w * 0.7, h: S * 0.008, fill: K.rgba(toolColor(b, i)), radius: S * 0.004, opacity: k, order: 21 })
    else K.push(b, { kind: 'panel', x: rb.x - rb.w / 2 + S * 0.006, y: rb.y, w: S * 0.008, h: rb.h * 0.7, fill: K.rgba(toolColor(b, i)), radius: S * 0.004, opacity: k, order: 21 })
    toolBody(b, i, tool, rb, k, { mode: L.land ? 'tall' : 'wide' })
  })
  if (n > 1) linkBoxes(b, rows, Math.min(linkK(b, s, n), K.easeOut(K.seg(t, doneAt(n - 1) + 0.5, doneAt(n - 1) + 1))))
  drawModelRow(b, cell, Math.max(modelsAt(s, n), doneAt(n - 1) + 0.6), next)
}

// ── 7 翻牌：正面是工具颜色的底 + 大图标和名字，出来一会儿翻过来是介绍 ────────────
const flip: ToolsVariant['draw'] = (b, s, cell, next) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const tools = toolsOf(b)
  const n = tools.length
  if (!n) return
  toolsHead(b, s, cell)
  const boxes = cardBoxes(b, cell, n)
  const fsec = K.clamp(K.wnum(b.v, 'tlFlipSec', 0.6), 0.2, 1.5)
  const back = K.wstr(b.v, 'tlFlipBack', '#FFFFFF')
  const at = toolAt(s, n)
  let lastFlip = 0
  tools.forEach((tool, i) => {
    const k = kOf(b, s, n, i)
    const f0 = at(i) + 0.7
    lastFlip = Math.max(lastFlip, f0 + fsec)
    if (k <= 0.003) return
    const bx = { ...boxes[i], y: boxes[i].y - (1 - k) * S * 0.05 }
    const p = K.easeInOut(K.seg(t, f0, f0 + fsec))
    const at0 = b.q.length
    if (p < 0.5) {
      plate(b, bx, k, { fill: toolColor(b, i) })
      const isz = Math.min(bx.h * 0.46, bx.w * 0.36, S * 0.2) * L.logoK
      const iy = bx.y + bx.h * 0.1
      K.push(b, { kind: 'panel', x: bx.x, y: iy, w: isz * 1.12, h: isz * 1.12, fill: [1, 1, 1, 1], radius: isz * 0.26, opacity: k, order: 21 })
      toolIcon(b, i, tool.name, bx.x, iy, isz, k, 23, false)
      K.text(b, tool.name, { size: S * 0.05, weight: 900, color: '#ffffff', maxW: bx.w * 0.85, shrink: true }, bx.x, iy - isz * 0.56 - S * 0.022, 'ct', { opacity: k, order: 30 })
    } else {
      plate(b, bx, k, { fill: back, border: toolColor(b, i) })
      toolBody(b, i, tool, bx, k)
    }
    // 翻：横向压扁到看不见再展开，翻到一半稍微抬起来
    squashX(b, at0, bx.x, Math.max(0.02, Math.abs(Math.cos(Math.PI * p))))
    if (p > 0 && p < 1) scaleAt(b, at0, bx.x, bx.y, 1 + 0.06 * K.bump(p))
  })
  if (n > 1) linkBoxes(b, boxes, Math.min(linkK(b, s, n), K.easeOut(K.seg(t, lastFlip, lastFlip + 0.4))))
  drawModelRow(b, cell, modelsAt(s, n), next)
}

// ── 8 工牌：挂绳从上面一根横杆吊下来，工牌掉下来晃几下，之后轻轻摇 ──────────────
const badge: ToolsVariant['draw'] = (b, s, cell, next) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const tools = toolsOf(b)
  const n = tools.length
  if (!n) return
  toolsHead(b, s, cell)
  const k0 = enter(b, s.t0)
  const at = toolAt(s, n)
  const amp = deg(K.clamp(K.wnum(b.v, 'tlSwing', 6), 0, 20))
  const strap = K.wstr(b.v, 'tlLanyard', '#2563EB')
  const railV = L.land ? 0.2 : 0.165
  const [, railY] = P(cell, b, 0.5, railV)
  const [rx0] = P(cell, b, 0.1, railV)
  const [rx1] = P(cell, b, 0.9, railV)
  K.hline(b, rx0, rx1, railY, { color: L.line, width: Math.max(3, S * 0.006), opacity: k0, order: 18 })
  const bw = L.land ? Math.min(0.28, 0.8 / n) : Math.min(0.37, 0.8 / n)
  const [v0, v1] = L.land ? [0.3, 0.71] : [0.245, 0.77]
  const boxes = tools.map((_, i) => {
    const u = 0.5 + (i - (n - 1) / 2) * (bw + (L.land ? 0.1 : 0.07))
    return BX(cell, b, u - bw / 2, v0, u + bw / 2, v1)
  })
  tools.forEach((tool, i) => {
    const p = K.seg(t, at(i), at(i) + 0.6)
    if (p <= 0) return
    const k = K.easeOut(p)
    const bx0 = boxes[i]
    const drop = (1 - K.backOut(p, 1.2)) * S * 0.45
    const bx = { ...bx0, y: bx0.y + drop }
    const top = bx.y + bx.h / 2
    const at0 = b.q.length
    // 挂绳：两根从工牌顶上的夹子往上收到横杆上的一点
    for (const side of [-1, 1]) {
      const fx = bx.x + side * bx.w * 0.1
      const fy = top + S * 0.012
      const tx = bx.x + side * S * 0.008
      const len = Math.hypot(tx - fx, railY - fy)
      K.push(b, { kind: 'panel', x: (fx + tx) / 2, y: (fy + railY) / 2, w: len, h: Math.max(4, S * 0.012), rz: Math.atan2(railY - fy, tx - fx), fill: K.rgba(strap), radius: S * 0.004, opacity: k, order: 19 })
    }
    K.push(b, { kind: 'panel', x: bx.x, y: top + S * 0.01, w: bx.w * 0.26, h: S * 0.03, fill: K.rgba(L.ink), radius: S * 0.008, opacity: k, order: 22 })
    // 工牌：顶上一条工具颜色（中间一个挂孔），下面是图标、名字、介绍、要点
    const band = Math.min(bx.h * 0.14, S * 0.07)
    plate(b, bx, k, { border: L.line, radius: S * 0.025 })
    K.push(b, { kind: 'panel', x: bx.x, y: top - band / 2, w: bx.w, h: band, fill: K.rgba(toolColor(b, i)), radius: S * 0.025, opacity: k, order: 21 })
    K.push(b, { kind: 'panel', x: bx.x, y: top - band * 0.75, w: bx.w, h: band * 0.5, fill: K.rgba(toolColor(b, i)), opacity: k, order: 21 })
    K.push(b, { kind: 'panel', x: bx.x, y: top - band / 2, w: bx.w * 0.22, h: band * 0.3, fill: K.rgba(L.cardColor), radius: band * 0.15, opacity: k, order: 22 })
    toolBody(b, i, tool, { x: bx.x, y: bx.y - band / 2, w: bx.w, h: bx.h - band }, k, { mode: 'tall' })
    // 掉下来晃几下（越晃越小），之后一直轻轻摇
    const dt = Math.max(0, t - at(i))
    const ang = amp * (2 * Math.sin(dt * 4.2) * Math.exp(-dt * 1.6) + 0.3 * Math.sin(t * 1.3 + i * 1.7))
    rotZ(b, at0, bx.x, railY, ang)
  })
  // 连接线走在横杆上：从后一个工牌的挂点连到前一个的挂点
  if (n > 1) {
    const lk = linkK(b, s, n)
    for (let i = 1; i < n; i += 1) link(b, [boxes[i].x, railY], [boxes[i - 1].x, railY], lk, i === 1 ? linkLabel(b) : '', { order: 20 })
  }
  drawModelRow(b, cell, modelsAt(s, n), next)
}

// ── 9 半屏对开：一个工具占一半画面（横屏左右、竖屏上下），各自从自己那边滑进来 ──────
const split: ToolsVariant['draw'] = (b, s, cell, next) => {
  const L = b.look
  const { S } = L
  const tools = toolsOf(b)
  const n = tools.length
  if (!n) return
  toolsHead(b, s, cell)
  const area = L.land ? BX(cell, b, 0.045, 0.2, 0.955, 0.68) : BX(cell, b, 0.05, 0.155, 0.95, 0.785)
  const tint = K.clamp(K.wnum(b.v, 'tlSplitTint', 0.12), 0, 0.4)
  const iconK = K.clamp(K.wnum(b.v, 'tlSplitIcon', 1.3), 0.6, 1.6)
  const seam = S * 0.008
  const halves = tools.map((_, i): Box => {
    if (L.land) {
      const w = area.w / n
      return { x: area.x - area.w / 2 + w * (i + 0.5), y: area.y, w: w - seam, h: area.h }
    }
    const h = area.h / n
    return { x: area.x, y: area.y + area.h / 2 - h * (i + 0.5), w: area.w, h: h - seam }
  })
  tools.forEach((tool, i) => {
    const k = kOf(b, s, n, i, 0.6)
    if (k <= 0.003) return
    // 第一个从左（上）边滑进来，其余从右（下）边
    const dir = i === 0 ? -1 : 1
    const off = (1 - k) * S * 0.25 * dir
    const hb = L.land ? { ...halves[i], x: halves[i].x + off } : { ...halves[i], y: halves[i].y - off }
    K.push(b, { kind: 'panel', x: hb.x, y: hb.y, w: hb.w, h: hb.h, fill: K.rgba(toolColor(b, i), tint), radius: S * 0.025, opacity: k, order: 19 })
    // 外侧一道工具颜色的粗边
    const edge = Math.max(4, S * 0.01)
    if (L.land) K.push(b, { kind: 'panel', x: hb.x + (dir * (hb.w - edge)) / 2, y: hb.y, w: edge, h: hb.h * 0.6, fill: K.rgba(toolColor(b, i)), radius: edge / 2, opacity: k, order: 20 })
    else K.push(b, { kind: 'panel', x: hb.x, y: hb.y - (dir * (hb.h - edge)) / 2, w: hb.w * 0.5, h: edge, fill: K.rgba(toolColor(b, i)), radius: edge / 2, opacity: k, order: 20 })
    // 内容离中缝留出连接线那个胶囊的位置
    const inset = S * (L.land ? 0.07 : 0.045)
    toolBody(b, i, tool, L.land ? { ...hb, w: hb.w - inset * 2 } : { ...hb, h: hb.h - inset * 2 }, k, { mode: 'tall', iconK, z: 1.1 })
  })
  // 中缝：连接线横跨中缝，线上写连接器
  if (n > 1) {
    const lk = linkK(b, s, n)
    for (let i = 1; i < n; i += 1) {
      const a = halves[i - 1]
      const reach = S * 0.08
      const [cx, cy] = L.land ? [a.x + a.w / 2 + seam / 2, a.y] : [a.x, a.y - a.h / 2 - seam / 2]
      const from: [number, number] = L.land ? [cx + reach, cy] : [cx, cy - reach]
      const to: [number, number] = L.land ? [cx - reach, cy] : [cx, cy + reach]
      link(b, from, to, lk, i === 1 ? linkLabel(b) : '', { order: 40 })
    }
  }
  drawModelRow(b, cell, modelsAt(s, n), next)
}

// ── 10 叠卡：一张压一张（后来的压在前面），念到「连接」时摊开、连上线 ───────────────
const deck: ToolsVariant['draw'] = (b, s, cell, next) => {
  const L = b.look
  const { S } = L
  const t = b.t
  const tools = toolsOf(b)
  const n = tools.length
  if (!n) return
  toolsHead(b, s, cell)
  const spread = cardBoxes(b, cell, n)
  const F = L.land ? BX(cell, b, 0.24, 0.21, 0.76, 0.67) : BX(cell, b, 0.08, 0.2, 0.92, 0.6)
  const depth = K.clamp(K.wnum(b.v, 'tlDeckDepth', 0.86), 0.6, 0.95)
  const tilt = deg(K.clamp(K.wnum(b.v, 'tlDeckTilt', 5), 0, 15))
  const at = toolAt(s, n)
  const sp0 = Math.max(linkAt(s, n), at(n - 1) + 0.5)
  const sp = n > 1 ? K.easeInOut(K.seg(t, sp0, sp0 + 0.8)) : 0
  tools.forEach((tool, i) => {
    const k = kOf(b, s, n, i)
    if (k <= 0.003) return
    // 后面又压上来几张（按进度算），这张就缩小几次、往上退、斜一点
    let behind = 0
    for (let j = i + 1; j < n; j += 1) behind += kOf(b, s, n, j)
    const sc = depth ** behind
    const slide = (1 - k) * S * 0.45
    const deckBox: Box = { x: F.x + (L.land ? slide : 0), y: F.y + behind * S * 0.07 - (L.land ? 0 : slide), w: F.w * sc, h: F.h * sc }
    const tb = n > 1 ? spread[i] : F
    const bx: Box = { x: K.lerp(deckBox.x, tb.x, sp), y: K.lerp(deckBox.y, tb.y, sp), w: K.lerp(deckBox.w, tb.w, sp), h: K.lerp(deckBox.h, tb.h, sp) }
    const ang = K.lerp(-tilt * behind * (i % 2 ? -1 : 1), 0, sp)
    const at0 = b.q.length
    plate(b, bx, k, { border: toolColor(b, i) })
    toolBody(b, i, tool, bx, k, { mode: L.land ? 'tall' : 'wide' })
    rotZ(b, at0, bx.x, bx.y, ang)
    raise(b, at0, i * 15)
  })
  if (n > 1) linkBoxes(b, spread, K.easeOut(K.seg(t, sp0 + 0.8, sp0 + 1.4)))
  drawModelRow(b, cell, modelsAt(s, n), next)
}

// ── 登记 ───────────────────────────────────────────────────────────────
export const TOOLS_VARIANTS: Record<string, ToolsVariant> = {
  orbit: { label: '卫星图（参赛模型绕着 AI 客户端转，连线到剪辑软件）', draw: orbit, logoPos: orbitLogo },
  flow: { label: '流程图（模型 → AI 客户端 → 剪辑软件 → 成片）', draw: flow, logoPos: flowLogo },
  windows: { label: '桌面窗口（每个工具一扇应用窗口）', draw: windows },
  dock: { label: '程序坞（图标跳一下、弹出介绍卡）', draw: dock, logoPos: dockLogo },
  search: { label: '搜索框（打出工具名、列出结果）', draw: search },
  flip: { label: '翻牌（正面大图标，翻过来是介绍）', draw: flip },
  badge: { label: '工牌（挂绳吊下来、轻轻摇）', draw: badge },
  split: { label: '半屏对开（一个工具占一半画面）', draw: split },
  deck: { label: '叠卡（一张压一张，念到连接时摊开）', draw: deck }
}
const only = (...ids: string[]): Pick<MotionParamDef, 'when'> => ({ when: [{ key: TV, is: ids }] })
export const TOOLS_VAR_PARAMS: MotionParamDef[] = [
  { ...R('tlOrbitSpeed', '工具介绍 · 卫星公转速度（圈 / 秒）', 'anim', 0, 0.5, 0.01, 0.08), ...only('orbit') },
  { ...R('tlOrbitR', '工具介绍 · 卫星轨道大小倍数', 'look', 0.6, 1.6, 0.01, 1), ...only('orbit') },
  { ...T('tlFlowEnd', '工具介绍 · 流程最后一格的字', '剪出成片'), ...only('flow') },
  { ...R('tlFlowSpeed', '工具介绍 · 箭头流动速度倍数', 'anim', 0, 3, 0.01, 1), ...only('flow') },
  { ...C('tlWinBar', '工具介绍 · 窗口标题栏颜色', '#2A2D35'), ...only('windows') },
  { ...R('tlWinTilt', '工具介绍 · 窗口侧转角度', 'look', 0, 25, 0.5, 8, '°'), ...only('windows') },
  { ...C('tlDockColor', '工具介绍 · 程序坞底色', '#EEF1F6'), ...only('dock') },
  { ...R('tlDockBounce', '工具介绍 · 图标跳起高度倍数', 'anim', 0, 2, 0.01, 1), ...only('dock') },
  { ...T('tlSearchHint', '工具介绍 · 搜索框里的提示字', '搜索这次用的工具'), ...only('search') },
  { ...R('tlTypeSpeed', '工具介绍 · 打字速度（字 / 秒）', 'anim', 4, 30, 0.5, 12), ...only('search') },
  { ...C('tlFlipBack', '工具介绍 · 翻过来那一面的底色', '#FFFFFF'), ...only('flip') },
  { ...sec(R('tlFlipSec', '工具介绍 · 翻牌用时', 'anim', 0.2, 1.5, 0.01, 0.6)), ...only('flip') },
  { ...C('tlLanyard', '工具介绍 · 工牌挂绳颜色', '#2563EB'), ...only('badge') },
  { ...R('tlSwing', '工具介绍 · 工牌摇摆幅度', 'anim', 0, 20, 0.5, 6, '°'), ...only('badge') },
  { ...R('tlSplitTint', '工具介绍 · 两半底色浓度', 'look', 0, 0.4, 0.01, 0.12), ...only('split') },
  { ...R('tlSplitIcon', '工具介绍 · 半屏图标大小倍数', 'look', 0.6, 1.6, 0.01, 1.3), ...only('split') },
  { ...R('tlDeckDepth', '工具介绍 · 压在后面的卡缩小到', 'look', 0.6, 0.95, 0.01, 0.86), ...only('deck') },
  { ...R('tlDeckTilt', '工具介绍 · 压在后面的卡斜放角度', 'look', 0, 15, 0.5, 5, '°'), ...only('deck') }
]
export const TOOLS_USES: Record<string, [string, string[]]> = {}
