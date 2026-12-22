/**
 * 三维动效 风格21 舞台 · 开场后面的「工具介绍」分镜：本次用了哪几个工具（剪辑高手9527、豆包电脑版…），
 * 每个一张白卡：图标、名字、一句话介绍、几个要点；两张卡之间一条连接线（AI 客户端经连接器操作剪辑软件），
 * 最后一张卡下面是这次参赛的模型（在这个客户端里切换的那几个）。
 *
 * 数据：文本参数 tools（一行一个工具：名字|一句话介绍|要点1/要点2…）、图片参数 toolIcon1…，连接线上的字 toolLink。
 * 时间：分镜表里 cues.a 第一张卡出来、cues.b 第二张卡出来（念到它的名字）、cues.link 连接线（念到「连接」）。
 */
import type { ArenaScene, Box, Build, Cell } from './fxEb7Arena'
import { I, T } from './fxWgKit'
import type { MotionParamDef } from './motionParams'
import { BX, K, P, enter } from './fxEb7ArenaVarKit'

export type ToolsScene = Extract<ArenaScene, { k: 'tools' }>
export const ARENA_MAX_TOOLS = 3

export const DEFAULT_TOOLS = ['剪辑高手 9527|AI 视频剪辑软件：口播、Vlog、短剧、宣传片，什么视频都能剪|剪辑功能开放给 AI 调用/剪辑、字幕、导出', '豆包电脑版|字节跳动的 AI 助手电脑版|通过连接器操作剪辑高手9527/能切换不同的大模型来剪'].join('\n')

export type Tool = { name: string; desc: string; points: string[] }
/** 这一格的工具（参数 tools，一行一个） */
export const toolsOf = (b: Build): Tool[] => parseTools(K.wstr(b.v, 'tools', DEFAULT_TOOLS))
/** 第 i 个工具什么时候出来：第一张跟着镜头进来，第二张念到它的名字时（分镜表 cues.b），没写就均分 */
export function toolAt(s: ToolsScene, n: number): (i: number) => number {
  const dur = Math.max(2, s.t1 - s.t0)
  return (i) => (i === 0 ? s.cues?.a ?? s.t0 + 0.6 : i === 1 && s.cues?.b ? s.cues.b : s.t0 + 0.6 + (dur * 0.45 * i) / Math.max(1, n - 1))
}
/** 连接线什么时候画（念到「连接」，没写就在最后一个工具出来后 0.6 秒） */
export const linkAt = (s: ToolsScene, n: number): number => s.cues?.link ?? toolAt(s, n)(n - 1) + 0.6
/** 参赛模型那一排什么时候出来 */
export const modelsAt = (s: ToolsScene, n: number): number => toolAt(s, n)(Math.max(0, n - 1)) + 0.9
/** 下一格是选手介绍、镜头已经在移：模型 logo 交给下一格飞过去，这一格不再画 */
export const logosGone = (b: Build, next: ArenaScene | undefined): boolean => next?.k === 'intro' && b.t >= next.t0
/** 第 i 个工具的颜色（第一个主强调色、第二个副强调色…） */
export const toolColor = (b: Build, i: number): string => (i % 2 ? b.look.accent2 : b.look.accent)
/** 标题「本次使用的工具」 */
export function toolsHead(b: Build, s: ToolsScene, cell: Cell, v = b.look.land ? 0.12 : 0.105, o: { color?: string } = {}): void {
  const L = b.look
  const { S } = L
  const k0 = enter(b, s.t0)
  const [tx, ty] = P(cell, b, 0.5, v)
  K.text(b, K.wstr(b.v, 'toolTitle', '本次使用的工具'), { size: S * (L.land ? 0.058 : 0.064), weight: 900, color: o.color ?? L.accent, maxW: L.W * 0.8 }, tx, ty + (1 - k0) * S * 0.02, 'cc', { opacity: k0, order: 30 })
}
export function parseTools(raw: string): Tool[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, ARENA_MAX_TOOLS)
    .map((l) => {
      const [name, desc, pts] = l.split('|').map((x) => x.trim())
      return { name: name || '工具', desc: desc || '', points: (pts || '').split(/[\/、]/).map((x) => x.trim()).filter(Boolean).slice(0, 4) }
    })
}

/** 工具图标：给了图片用图片，没给画一个主强调色圆角方块 + 名字首字；order 是图标那一层（投影在下面一层） */
export function toolIcon(b: Build, i: number, name: string, x: number, y: number, size: number, k: number, order = 22, shadow = true): void {
  const L = b.look
  const path = K.wstr(b.v, `toolIcon${i + 1}`, '').trim()
  const img = path ? b.image(path) : null
  if (shadow) K.shadowOf(b, x, y, size, size, { radius: size * 0.22, order: order - 1, opacity: k })
  if (img) {
    K.push(b, { kind: 'panel', x, y, w: size, h: size, src: img, key: `toolicon:${path}`, fit: 'contain', fill: K.rgba(L.cardColor), radius: size * 0.22, opacity: k, order })
    return
  }
  K.push(b, { kind: 'panel', x, y, w: size, h: size, fill: K.rgba(toolColor(b, i)), radius: size * 0.22, opacity: k, order })
  K.text(b, Array.from(name)[0] ?? '?', { size: size * 0.5, weight: 900, color: '#ffffff' }, x, y, 'cc', { opacity: k, order: order + 1 })
}

/** 工具内容的排法：wide 图标在左、字在右（扁长的卡）；tall 图标、名字、介绍、要点从上往下居中（偏高的卡） */
export type ToolBodyOpts = { mode?: 'wide' | 'tall'; icon?: boolean; iconK?: number; ink?: string; muted?: string; pill?: string; z?: number }

/** 一张工具卡：上面图标 + 名字 + 一句话介绍，下面一排要点胶囊；k 出场进度 */
function toolCard(b: Build, i: number, tool: Tool, bx: Box, k: number): void {
  const L = b.look
  const { S } = L
  if (k <= 0.003) return
  const r = S * 0.03
  const bb = { ...bx, y: bx.y - (1 - k) * S * 0.05 }
  K.shadowOf(b, bb.x, bb.y, bb.w, bb.h, { radius: r, order: 19, opacity: k })
  K.push(b, { kind: 'panel', x: bb.x, y: bb.y, w: bb.w, h: bb.h, fill: K.rgba(L.cardColor), radius: r, border: Math.max(2, S * 0.003), borderColor: K.rgba(toolColor(b, i)), opacity: k, order: 20 })
  toolBody(b, i, tool, bb, k)
}

/**
 * 工具的内容（图标、名字、介绍、要点）排进 bb 里，不画底：排不下（要点多、介绍长）就整块缩小重排，排好后上下居中。
 * 横屏卡片偏高偏窄时从上往下居中排，扁长时图标在左、字在右（o.mode 可以指定）。
 */
export function toolBody(b: Build, i: number, tool: Tool, bb: Box, k: number, o: ToolBodyOpts = {}): void {
  const { S } = b.look
  const pad = S * 0.04
  const room = bb.h - pad * 2
  const tall = o.mode ? o.mode === 'tall' : bb.h > bb.w * 0.6
  let z = (o.z ?? 1) * K.clamp(tall ? Math.min(bb.w / (S * 0.5), bb.h / (S * 0.4)) : Math.min(bb.w / (S * 0.8), bb.h / (S * 0.3)), 0.75, 1.25)
  const at0 = b.q.length
  for (let tries = 0; ; tries += 1) {
    b.q.length = at0
    const used = tall ? cardBodyTall(b, i, tool, bb, pad, z, k, o) : cardBody(b, i, tool, bb, pad, z, k, o)
    if (used <= room || tries >= 3) {
      const dy = Math.max(0, (room - used) / 2)
      for (let j = at0; j < b.q.length; j += 1) b.q[j].y -= dy
      return
    }
    z *= Math.max(0.6, Math.sqrt(room / used))
  }
}

/** 卡片里的内容从顶上往下排，返回用掉的高度 */
function cardBody(b: Build, i: number, tool: Tool, bb: Box, pad: number, z: number, k: number, o: ToolBodyOpts): number {
  const L = b.look
  const { S } = L
  const ink = o.ink ?? L.ink
  const isz = o.icon === false ? 0 : Math.min(bb.h * 0.5, bb.w * 0.26, S * 0.15 * z) * L.logoK * (o.iconK ?? 1)
  const x0 = bb.x - bb.w / 2 + pad
  const x1 = bb.x + bb.w / 2 - pad
  const top = bb.y + bb.h / 2 - pad
  if (isz) toolIcon(b, i, tool.name, x0 + isz / 2, top - isz / 2, isz, k)
  const left = x0 + (isz ? isz + S * 0.03 : 0)
  const maxW = x1 - left
  let y = top - S * 0.004
  y -= K.text(b, tool.name, { size: S * 0.054 * z, weight: 900, color: ink, maxW, shrink: true }, left, y, 'lt', { opacity: k, order: 30 }).h
  if (tool.desc) y -= K.text(b, tool.desc, { size: S * 0.03 * z, weight: 600, color: o.muted ?? L.muted, maxW, lines: 3, lineH: 1.3 }, left, y - S * 0.01, 'lt', { opacity: k, order: 30 }).h + S * 0.01
  const head = Math.max(isz, top - y)
  if (!tool.points.length) return head
  // 要点：图标和名字下面一排胶囊（放不下换行），一个个出来
  const ps = S * 0.027 * z
  const ph = K.textTex('要点', { size: ps * L.ts, weight: 800, color: ink }).h + ps * 0.55
  const gap = S * 0.012
  let px = x0
  let py = top - head - S * 0.024 - ph / 2
  tool.points.forEach((pt, j) => {
    const w = K.textTex(pt, { size: ps * L.ts, weight: 800, color: ink }).w + ps * 1.2
    if (px + w > x1 && px > x0) {
      px = x0
      py -= ph + gap
    }
    const pk = K.easeOut(K.seg(k, 0.4 + j * 0.15, 1))
    K.pill(b, pt, px, py, { size: ps, fill: K.rgba(o.pill ?? L.soft), color: ink, opacity: pk, order: 31 })
    px += w + gap
  })
  return top - (py - ph / 2)
}

/** 偏高的卡片（横屏）：图标、名字、介绍、要点从上往下居中排，返回用掉的高度 */
function cardBodyTall(b: Build, i: number, tool: Tool, bb: Box, pad: number, z: number, k: number, o: ToolBodyOpts): number {
  const L = b.look
  const { S } = L
  const ink = o.ink ?? L.ink
  const isz = o.icon === false ? 0 : Math.min(bb.h * 0.34, bb.w * 0.32, S * 0.15 * z) * L.logoK * (o.iconK ?? 1)
  const top = bb.y + bb.h / 2 - pad
  const maxW = bb.w - pad * 2
  if (isz) toolIcon(b, i, tool.name, bb.x, top - isz / 2, isz, k)
  let y = top - (isz ? isz + S * 0.024 : 0)
  y -= K.text(b, tool.name, { size: S * 0.054 * z, weight: 900, color: ink, maxW, shrink: true }, bb.x, y, 'ct', { opacity: k, order: 30 }).h
  if (tool.desc) y -= K.text(b, tool.desc, { size: S * 0.03 * z, weight: 600, color: o.muted ?? L.muted, maxW, lines: 3, lineH: 1.3, align: 'center' }, bb.x, y - S * 0.012, 'ct', { opacity: k, order: 30 }).h + S * 0.012
  if (!tool.points.length) return top - y
  // 要点胶囊：先分好行，每行居中
  const ps = S * 0.027 * z
  const ph = K.textTex('要点', { size: ps * L.ts, weight: 800, color: ink }).h + ps * 0.55
  const gap = S * 0.012
  const rows: Array<Array<{ s: string; w: number; j: number }>> = [[]]
  let rw = 0
  tool.points.forEach((pt, j) => {
    const w = K.textTex(pt, { size: ps * L.ts, weight: 800, color: ink }).w + ps * 1.2
    if (rw + w > maxW && rows[rows.length - 1].length) {
      rows.push([])
      rw = 0
    }
    rows[rows.length - 1].push({ s: pt, w, j })
    rw += w + gap
  })
  let py = y - S * 0.026 - ph / 2
  for (const row of rows) {
    const total = row.reduce((a, p) => a + p.w, 0) + gap * (row.length - 1)
    let px = bb.x - total / 2
    for (const p of row) {
      const pk = K.easeOut(K.seg(k, 0.4 + p.j * 0.15, 1))
      K.pill(b, p.s, px, py, { size: ps, fill: K.rgba(o.pill ?? L.soft), color: ink, opacity: pk, order: 31 })
      px += p.w + gap
    }
    py -= ph + gap
  }
  return top - (py + gap + ph / 2)
}

/**
 * 连接线：一段段虚线从 from 往 to 流动（客户端 → 软件），两头圆点，中间一个写着「连接器」的胶囊。
 * speed 流动快慢（1 = 默认），order 线那一层。
 */
export function link(b: Build, from: [number, number], to: [number, number], k: number, label: string, o: { speed?: number; color?: string; order?: number; dots?: boolean } = {}): void {
  const L = b.look
  const { S } = L
  if (k <= 0.003) return
  const order = o.order ?? 24
  const col = K.rgba(o.color ?? L.accent)
  const len = Math.hypot(to[0] - from[0], to[1] - from[1])
  const ang = Math.atan2(to[1] - from[1], to[0] - from[0])
  const dash = S * 0.022
  const step = dash * 1.9
  const drawn = len * K.easeOut(k)
  const flow = ((b.t * S * 0.12 * (o.speed ?? 1)) % step + step) % step
  for (let d = flow - step; d < drawn; d += step) {
    const a = Math.max(0, d)
    const e = Math.min(drawn, d + dash)
    if (e <= a) continue
    const m = (a + e) / 2
    K.push(b, { kind: 'panel', x: from[0] + Math.cos(ang) * m, y: from[1] + Math.sin(ang) * m, w: e - a, h: Math.max(4, S * 0.007), rz: ang, fill: col, radius: S * 0.004, opacity: 1, order })
  }
  // 两头的圆点
  if (o.dots !== false) for (const p of [from, to]) K.push(b, { kind: 'panel', x: p[0], y: p[1], w: S * 0.022, h: S * 0.022, fill: col, radius: S * 0.011, border: Math.max(2, S * 0.004), borderColor: [1, 1, 1, 1], opacity: k, order: order + 1 })
  const mx = (from[0] + to[0]) / 2
  const my = (from[1] + to[1]) / 2
  if (label) K.pill(b, label, mx, my, { size: S * 0.026, fill: col, color: '#ffffff', anchor: 'cc', opacity: K.seg(k, 0.5, 1), order: order + 2 })
}

/** 最下面那排参赛模型的版位（标题宽、每一项宽、logo 大小、起点、高度） */
function modelRow(b: Build, cell: Cell): { label: string; lw: number; ls: number; fs: number; z: number; items: number[]; x0: number; my: number } {
  const L = b.look
  const { S } = L
  const [, my] = P(cell, b, 0.5, L.land ? 0.75 : 0.835)
  const label = K.wstr(b.v, 'toolModels', '这次参赛的模型')
  const row = (z: number): { lw: number; ls: number; fs: number; items: number[]; total: number } => {
    const fs = S * 0.028 * z
    const lw = K.textTex(label, { size: fs * L.ts, weight: 700, color: L.muted }).w
    const ls = S * 0.058 * L.logoK * z
    const items = b.models.map((m) => K.textTex(m.model, { size: fs * L.ts, weight: 800, color: L.ink }).w + ls + S * 0.05 * z)
    return { lw, ls, fs, items, total: lw + S * 0.03 * z + items.reduce((a, w) => a + w, 0) }
  }
  // 一排放不下（模型多、名字长）就整排缩小，不超出白卡
  const maxW = K.cardRect(L, cell).w * 0.88
  let z = 1
  let r = row(z)
  if (r.total > maxW) {
    z = Math.max(0.5, maxW / r.total)
    r = row(z)
  }
  return { label, lw: r.lw, ls: r.ls, fs: r.fs, z, items: r.items, x0: cell.x - r.total / 2, my }
}

/** 第 i 个模型 logo 在最下面那排的位置：下一格选手介绍的 logo 从这里飞过去 */
export function toolsLogoPos(b: Build, cell: Cell, i: number): [number, number] {
  const S = b.look.S
  const r = modelRow(b, cell)
  let x = r.x0 + r.lw + S * 0.03 * r.z
  for (let j = 0; j < i && j < r.items.length; j += 1) x += r.items[j]
  return [x + r.ls * 0.5 + S * 0.01 * r.z, r.my]
}

/** 最下面一排：这次参赛的模型（都在 AI 客户端里切换），at 起出来 */
export function drawModelRow(b: Build, cell: Cell, at: number, next: ArenaScene | undefined, o: { ink?: string; muted?: string; fill?: string } = {}): void {
  const L = b.look
  const { S } = L
  const t = b.t
  const models = b.models
  if (!models.length) return
  const mk = K.easeOut(K.seg(t, at, at + 0.6))
  const { label, lw, ls, fs, z, items, x0, my } = modelRow(b, cell)
  // 下一格是选手介绍：镜头一动，logo 交给下一格飞过去，这里只留胶囊和名字
  const gone = logosGone(b, next)
  let x = x0
  K.text(b, label, { size: fs, weight: 700, color: o.muted ?? L.muted }, x, my, 'lc', { opacity: mk, order: 30 })
  x += lw + S * 0.03 * z
  models.forEach((m, i) => {
    const ik = mk * K.easeOut(K.seg(t, at + 0.1 + i * 0.15, at + 0.6 + i * 0.15))
    K.push(b, { kind: 'panel', x: x + items[i] / 2 - S * 0.01 * z, y: my, w: items[i] - S * 0.02 * z, h: ls * 1.2, fill: K.rgba(o.fill ?? L.soft), radius: ls * 0.6, opacity: ik, order: 28 })
    if (!gone) K.logo(b, i, x + ls * 0.5 + S * 0.01 * z, my, ls * 0.8, { opacity: ik, order: 30 })
    K.text(b, m.model, { size: fs, weight: 800, color: o.ink ?? L.ink }, x + ls + S * 0.02 * z, my, 'lc', { opacity: ik, order: 30 })
    x += items[i]
  })
}

/** 默认呈现方式「工具白卡 + 连接线」 */
export function drawTools(b: Build, s: ToolsScene, cell: Cell, next?: ArenaScene): void {
  const L = b.look
  const t = b.t
  const tools = toolsOf(b)
  const n = tools.length
  if (!n) return
  toolsHead(b, s, cell)
  const at = toolAt(s, n)
  // 卡片之间留出连接线（和线上「连接器」那个胶囊）的位置
  const boxes: Box[] = L.land
    ? tools.map((_, i) => {
      const gapH = n > 1 ? (n > 2 ? 0.08 : 0.16) : 0
      const w = (0.88 - gapH * (n - 1)) / n
      return BX(cell, b, 0.06 + i * (w + gapH), 0.22, 0.06 + i * (w + gapH) + w, 0.66)
    })
    : tools.map((_, i) => {
      // 竖屏一张张往下排
      const gapV = n > 1 ? 0.09 : 0
      const h = (0.62 - gapV * (n - 1)) / n
      return BX(cell, b, 0.08, 0.17 + i * (h + gapV), 0.92, 0.17 + i * (h + gapV) + h)
    })
  tools.forEach((tool, i) => {
    const k = K.easeOut(K.seg(t, at(i), at(i) + 0.5))
    toolCard(b, i, tool, boxes[i], k)
  })
  // 连接线：从后一张（AI 客户端）连到前一张（剪辑软件）
  if (n > 1) {
    const la = linkAt(s, n)
    const lk = K.easeOut(K.seg(t, la, la + 0.6))
    for (let i = 1; i < n; i += 1) {
      const a = boxes[i - 1]
      const c = boxes[i]
      const from: [number, number] = L.land ? [c.x - c.w / 2, c.y] : [c.x, c.y + c.h / 2]
      const to: [number, number] = L.land ? [a.x + a.w / 2, a.y] : [a.x, a.y - a.h / 2]
      link(b, from, to, lk, i === 1 ? K.wstr(b.v, 'toolLink', '连接器（MCP）') : '')
    }
  }
  drawModelRow(b, cell, modelsAt(s, n), next)
}

export const TOOLS_PARAMS: MotionParamDef[] = [
  T('toolTitle', '工具介绍 · 标题', '本次使用的工具'),
  T('tools', '工具介绍 · 工具（一行一个：名字|一句话介绍|要点1/要点2…）', DEFAULT_TOOLS),
  T('toolLink', '工具介绍 · 连接线上的字（空着不写）', '连接器（MCP）'),
  // 卫星图、程序坞不写这一排的标题
  { ...T('toolModels', '工具介绍 · 参赛模型那一排的标题', '这次参赛的模型'), when: [{ key: 'vTools', not: ['orbit', 'dock'] }] },
  ...Array.from({ length: ARENA_MAX_TOOLS }, (_, i): MotionParamDef => ({ ...I(`toolIcon${i + 1}`, `工具介绍 · 第 ${i + 1} 个工具的图标`), material: false }))
]
