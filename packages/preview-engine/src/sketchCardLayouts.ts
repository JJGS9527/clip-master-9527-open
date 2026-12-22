/**
 * 风格7「手绘卡片」的版式几何：一张表同时给引擎画法和编排工具摆位用。
 *
 * 每种版式写成「格子模板」（像 CSS grid-template-areas）：一行一串字母，字母相同的格子合成一块。
 *   H 主画面   M 主卡（标签 + 标题 + 演示）   S 要点卡（DONE / NOW 进度清单）   T 目录条（章节 + 计时）
 *   K 关键词卡   N 便签卡（小演示 / 大数字）   P 素材卡（B-roll 图片 / 视频）
 * 竖屏模板里有一行「~」：那一行是字幕带（9:16 离底部约 1/3 高），上面的行排在字幕带上方，下面的行排在字幕带下方。
 * 横屏、3:4、1:1 字幕在底部，模板里不写「~」。所有块之间留同样的缝，不会互相压，也不进字幕带。
 *
 * frame = 主画面作为一张卡摆在画面里（F01–F22）；pip = 主画面缩成小窗（P01–P22）。
 */
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'
import type { Box } from './sketchCardKit'

export type SkRole = 'H' | 'M' | 'S' | 'T' | 'K' | 'N' | 'P'
export const SK_ROLES: SkRole[] = ['T', 'M', 'S', 'K', 'N', 'P', 'H']
type Tpl = [areas: string, cols: number[], rows: number[]]
export type SkLayout = { id: string; name: string; kind: 'frame' | 'pip'; shape: string; land: Tpl; port: Tpl }

const L = (id: string, name: string, kind: 'frame' | 'pip', shape: string, land: Tpl, port: Tpl): SkLayout => ({ id, name, kind, shape, land, port })

export const SK_LAYOUTS: SkLayout[] = [
  // ── 主画面作为卡片（F） ──
  L('f01', '右下人像卡 · 左主卡 · 顶部目录', 'frame', 'round', ['T T / M S / M H', [1.75, 1], [0.13, 0.5, 0.66]], ['T T / M M / ~ ~ / S H', [1, 1], [0.1, 1, 0, 1]]),
  L('f02', '左侧人像卡 · 右侧大主卡', 'frame', 'round', ['T T / H M', [0.82, 1.9], [0.13, 1]], ['T / H / ~ / M', [1], [0.1, 1, 0, 1]]),
  L('f03', '右侧人像卡 · 左侧大主卡', 'frame', 'round', ['M H', [1.95, 0.85], [1]], ['M / ~ / H', [1], [1, 0, 1]]),
  L('f04', '人像居中 · 两侧要点和主卡', 'frame', 'round', ['S H M', [0.9, 0.95, 1.3], [1]], ['M M / H S / ~ ~ / N N', [1.1, 1], [1, 0.8, 0, 1]]),
  L('f05', '左上人像 · 左下便签 · 右侧主卡', 'frame', 'round', ['H M / N M', [1, 1.7], [1.15, 0.6]], ['H N / M M / ~ ~ / S S', [1.2, 1], [0.75, 1, 0, 1]]),
  L('f06', '右上人像 · 右下要点 · 左侧主卡', 'frame', 'round', ['M H / M S', [1.7, 1], [1.05, 0.8]], ['S H / M M / ~ ~ / N N', [1, 1.1], [0.7, 1, 0, 1]]),
  L('f07', '三栏：便签 · 人像 · 主卡', 'frame', 'round', ['T T T / N H M', [0.8, 0.95, 1.4], [0.13, 1]], ['T T / H N / ~ ~ / M M', [1.2, 1], [0.1, 1, 0, 1]]),
  L('f08', '宽幅人像在上 · 下排两卡', 'frame', 'round', ['H H S / M N S', [1, 1, 0.8], [1, 0.85]], ['H / M / ~ / S', [1], [0.75, 1, 0, 1]]),
  L('f09', '宽银幕人像在下 · 上排两卡', 'frame', 'round', ['M S / H H', [1.4, 1], [1, 0.62]], ['M S / ~ ~ / H H', [1.4, 1], [1, 0, 1]]),
  L('f10', '大人像 · 右侧叠两卡', 'frame', 'round', ['H M / H S', [1.45, 1], [1, 0.75]], ['H H / ~ ~ / M S', [1, 1], [1, 0, 1]]),
  L('f11', '大人像 · 右上目录 · 右主卡', 'frame', 'round', ['H T / H M', [1.35, 1], [0.15, 1]], ['T T / H H / ~ ~ / M M', [1, 1], [0.1, 1, 0, 1]]),
  L('f12', '拱形人像居中 · 两侧卡', 'frame', 'arch', ['M H S', [1.25, 0.8, 1], [1]], ['H M / ~ ~ / S S', [0.8, 1.2], [1, 0, 1]]),
  L('f13', '拍立得人像 · 主卡 · 关键词 · 便签', 'frame', 'polaroid', ['H M M / H K N', [0.95, 1, 1], [1, 0.45]], ['H M / H K / ~ ~ / N N', [1, 1.1], [1, 0.45, 0, 1]]),
  L('f14', '四宫格 · 人像占一格', 'frame', 'round', ['H M / S N', [1, 1.3], [1, 1]], ['H M / S N / ~ ~ / K K', [1, 1], [1, 1, 0, 0.8]]),
  L('f15', '右侧通高人像 · 左上主卡 · 左下便签', 'frame', 'round', ['M H / N H', [1.45, 1], [1, 0.6]], ['M M / ~ ~ / N H', [1, 1.2], [1, 0, 1]]),
  L('f16', '杂志式：大标题卡跨顶 · 人像 · 主卡 · 要点', 'frame', 'round', ['K K K / H M S', [0.9, 1.2, 0.8], [0.34, 1]], ['K K / H M / ~ ~ / S S', [1, 1], [0.38, 1, 0, 1]]),
  L('f17', '人像 · 窄要点 · 大主卡', 'frame', 'round', ['T T T / H S M', [1, 0.7, 1.5], [0.13, 1]], ['T T / S M / ~ ~ / H H', [0.8, 1.2], [0.1, 1, 0, 1]]),
  L('f18', '目录条在下 · 主卡 · 人像', 'frame', 'round', ['M H / T T', [1.6, 1], [1, 0.15]], ['M M / ~ ~ / H S / T T', [1, 1], [1, 0, 1, 0.28]]),
  L('f19', '手机竖屏人像 · 主卡 · 便签 · 要点', 'frame', 'phone', ['H M S / H N S', [0.6, 1.4, 0.9], [1, 0.6]], ['H M / H N / ~ ~ / S S', [0.75, 1.25], [1, 0.7, 0, 1]]),
  L('f20', '右侧满高人像 · 左侧目录 · 主卡 · 便签', 'frame', 'round', ['T H / M H / N H', [1.45, 1], [0.13, 1, 0.5]], ['T T / M H / ~ ~ / N N', [1.1, 0.9], [0.1, 1, 0, 1]]),
  L('f21', '右上人像 · 右下关键词 · 左主卡', 'frame', 'round', ['M H / M K', [1.6, 1], [1, 0.5]], ['M M / ~ ~ / H K', [1.05, 1], [1, 0, 1]]),
  L('f22', '人像 · 目录 · 素材卡 · 要点', 'frame', 'round', ['H T T / H P S', [1.05, 1.1, 0.85], [0.15, 1]], ['T T / P P / ~ ~ / H S', [1, 1], [0.1, 1, 0, 1]]),
  // ── 主画面小窗（P） ──
  L('p01', '右上角小窗 · 大主卡 · 要点', 'pip', 'round', ['M M H / M M S', [1, 1, 0.6], [0.62, 1]], ['M H / M S / ~ ~ / N N', [1.4, 0.6], [0.55, 1, 0, 1]]),
  L('p02', '左下圆窗 · 主卡在上 · 便签', 'pip', 'circle', ['M M M / H N N', [0.5, 1, 1], [1, 0.42]], ['M M / ~ ~ / H N', [0.55, 1], [1, 0, 1]]),
  L('p03', '右下小窗 · 目录 · 主卡 · 要点', 'pip', 'round', ['T T T / M M S / M M H', [1, 1, 0.7], [0.13, 1, 0.55]], ['T T / M M / ~ ~ / S H', [1.5, 0.6], [0.1, 1, 0, 1]]),
  L('p04', '左上拱窗 · 要点 · 大主卡', 'pip', 'arch', ['H M M / S M M', [0.55, 1, 1], [0.6, 1]], ['H S / M M / ~ ~ / N N', [0.6, 1.4], [0.5, 1, 0, 1]]),
  L('p05', '底部居中小窗 · 两侧便签', 'pip', 'round', ['M M S / N H K', [1, 1, 1], [1, 0.45]], ['M M M / ~ ~ ~ / N H K', [1, 0.8, 1], [1, 0, 1]]),
  L('p06', '顶部居中小窗 · 两侧便签 · 主卡', 'pip', 'round', ['N H K / M M M', [1, 0.7, 1], [0.42, 1]], ['N H K / M M M / ~ ~ ~ / S S S', [1, 0.8, 1], [0.45, 1, 0, 1]]),
  L('p07', '票根小窗 · 右侧三层', 'pip', 'ticket', ['M S / M H / M N', [1.8, 0.75], [1, 0.6, 0.6]], ['M M / ~ ~ / S H', [1.4, 0.6], [1, 0, 1]]),
  L('p08', '手机小窗 · 目录 · 主卡 · 要点', 'pip', 'phone', ['T T T / H M S', [0.42, 1.3, 0.8], [0.13, 1]], ['H M / ~ ~ / S S', [0.5, 1.5], [1, 0, 1]]),
  L('p09', '拍立得小窗 · 右下角', 'pip', 'polaroid', ['M M N / M M H', [1, 1, 0.75], [1, 0.75]], ['M M / ~ ~ / N H', [1.5, 0.62], [1, 0, 1]]),
  L('p10', '手绘圆角小窗 · 关键词在上', 'pip', 'blob', ['M K S / M H S', [1.3, 0.6, 1.1], [1, 0.55]], ['M M / K H / ~ ~ / S S', [1.4, 0.6], [1, 0.5, 0, 1]]),
  L('p11', '页签小窗 · 要点 · 大主卡', 'pip', 'tab', ['T T / M H / M S', [1.75, 0.65], [0.13, 0.7, 1]], ['T T / H S / M M / ~ ~ / N N', [0.6, 1.4], [0.1, 0.5, 1, 0, 1]]),
  L('p12', '右侧中段小窗 · 上便签下要点', 'pip', 'round', ['M N / M H / M S', [1.7, 0.8], [0.7, 0.8, 1]], ['M M M / ~ ~ ~ / S H N', [1, 0.7, 1], [1, 0, 1]]),
  L('p13', '左下圆窗 · 大素材卡 · 要点', 'pip', 'circle', ['P P S / H N S', [0.45, 1.2, 1], [1, 0.45]], ['P P / ~ ~ / H S', [0.6, 1.4], [1, 0, 1]]),
  L('p14', '左侧中段小窗 · 上关键词下便签', 'pip', 'round', ['K M M / H M M / N M M', [0.6, 1, 1], [0.5, 0.7, 0.5]], ['K H N / M M M / ~ ~ ~ / S S S', [1, 0.75, 1], [0.42, 1, 0, 1]]),
  L('p15', '右下圆窗 · 大主卡', 'pip', 'circle', ['M M S / M M H', [1, 1, 0.65], [1, 0.55]], ['M M / ~ ~ / S H', [1.45, 0.6], [1, 0, 1]]),
  L('p16', '小窗和目录同排', 'pip', 'round', ['T T H / M M S', [1, 1, 0.5], [0.3, 1]], ['T H / M M / ~ ~ / S S', [1.4, 0.6], [0.35, 1, 0, 1]]),
  L('p17', '大素材卡 · 右上小窗 · 要点', 'pip', 'round', ['P P H / P P S', [1, 1, 0.6], [0.6, 1]], ['P H / P S / ~ ~ / N N', [1.4, 0.6], [0.5, 1, 0, 1]]),
  L('p18', '右上拱窗 · 下排便签和关键词', 'pip', 'arch', ['M M H / N K K', [1, 1, 0.55], [1, 0.5]], ['M H / M S / ~ ~ / N K', [1.45, 0.55], [0.6, 1, 0, 1]]),
  L('p19', '左下手绘小窗 · 左上要点 · 大主卡', 'pip', 'blob', ['S M M / H M M', [0.65, 1, 1], [1, 0.6]], ['S S / M M / ~ ~ / H N', [0.7, 1.3], [0.6, 1, 0, 1]]),
  L('p20', '左上圆窗 · 中间主卡 · 右侧要点', 'pip', 'circle', ['H M S / N M S', [0.55, 1.5, 0.9], [0.6, 1]], ['H T / M M / ~ ~ / S S', [0.6, 1.4], [0.45, 1, 0, 1]]),
  L('p21', '目录下方右侧小窗 · 关键词', 'pip', 'round', ['T T T / M M H / M M K', [1, 1, 0.62], [0.13, 0.75, 1]], ['T T / M M / ~ ~ / K H', [1.4, 0.6], [0.1, 1, 0, 1]]),
  L('p22', '素材 · 主卡 · 右上小窗 · 要点', 'pip', 'round', ['P M H / P M S', [1, 1, 0.6], [0.6, 1]], ['P M / H S / ~ ~ / N N', [1, 1], [1, 0.5, 0, 1]])
]
export const SK_LAYOUT_BY_ID = new Map(SK_LAYOUTS.map((l) => [l.id, l]))
export const SK_FRAME_IDS = SK_LAYOUTS.filter((l) => l.kind === 'frame').map((l) => l.id)
export const SK_PIP_IDS = SK_LAYOUTS.filter((l) => l.kind === 'pip').map((l) => l.id)

/** 画面里的几块固定区域：内容区（横屏一块，竖屏字幕带上下两块）、字幕卡 */
export type SkFrame = { land: boolean; portrait: boolean; S: number; gap: number; upper: Box; lower: Box | null; sub: Box; area: Box }
export function skFrame(W: number, H: number, o: { margin?: number; gap?: number; subH?: number } = {}): SkFrame {
  const S = Math.min(W, H)
  const portrait = isShortVideoPortrait(W / H)
  const m = S * (o.margin ?? 0.035)
  const gap = S * (o.gap ?? 0.02)
  const [top, bottom] = editorCaptionRange(W / H)
  const cy = ((top + bottom) / 2) * H
  const sh = S * (o.subH ?? (portrait ? 0.118 : 0.085))
  const sub: Box = { x: m, y: cy - sh / 2, w: W - m * 2, h: sh }
  if (portrait) {
    const upper: Box = { x: m, y: H * 0.05, w: W - m * 2, h: sub.y - gap - H * 0.05 }
    const ly = sub.y + sub.h + gap
    const lower: Box = { x: m, y: ly, w: W - m * 2, h: H * 0.915 - ly }
    return { land: false, portrait, S, gap, upper, lower, sub, area: { x: m, y: upper.y, w: W - m * 2, h: lower.y + lower.h - upper.y } }
  }
  const upper: Box = { x: m, y: H * 0.045, w: W - m * 2, h: sub.y - gap * 1.1 - H * 0.045 }
  return { land: W > H * 1.05, portrait, S, gap, upper, lower: null, sub, area: upper }
}

/** 按模板把区域切成块（风格8「橙色章节卡」也用这个求解，字母是它自己的块名） */
export function solveTemplate(areas: string, cols: number[], rows: number[], fr: SkFrame): Partial<Record<string, Box>> {
  return solve(areas, cols, rows, fr) as Partial<Record<string, Box>>
}
function solve(areas: string, cols: number[], rows: number[], fr: SkFrame): Partial<Record<SkRole, Box>> {
  const grid = areas.split('/').map((r) => r.trim().split(/\s+/))
  const band = grid.findIndex((r) => r[0] === '~')
  const out: Partial<Record<SkRole, Box>> = {}
  const span = (ws: number[], len: number, gap: number): Array<[number, number]> => {
    const sum = ws.reduce((a, b) => a + b, 0) || 1
    const free = len - gap * Math.max(0, ws.length - 1)
    let p = 0
    return ws.map((w) => {
      const a = p,
        s = (free * w) / sum
      p += s + gap
      return [a, s]
    })
  }
  const xs = span(cols, fr.area.w, fr.gap).map(([a, s]) => [fr.area.x + a, s] as [number, number])
  const ys: Array<[number, number]> = []
  if (band >= 0 && fr.lower) {
    const up = rows.slice(0, band),
      lo = rows.slice(band + 1)
    span(up, fr.upper.h, fr.gap).forEach(([a, s]) => ys.push([fr.upper.y + a, s]))
    ys.push([fr.sub.y, 0])
    span(lo, fr.lower.h, fr.gap).forEach(([a, s]) => ys.push([fr.lower!.y + a, s]))
  } else {
    // 横屏用竖屏模板之外的那份；这里只会收到没有「~」的模板（竖屏模板在横屏下不会用）
    const rr = band >= 0 ? rows.filter((_, i) => i !== band) : rows
    const gg = band >= 0 ? grid.filter((_, i) => i !== band) : grid
    span(rr, fr.upper.h, fr.gap).forEach(([a, s]) => ys.push([fr.upper.y + a, s]))
    return cells(gg, xs, ys, out)
  }
  return cells(grid, xs, ys, out)
}
function cells(grid: string[][], xs: Array<[number, number]>, ys: Array<[number, number]>, out: Partial<Record<SkRole, Box>>): Partial<Record<SkRole, Box>> {
  const ext = new Map<string, [number, number, number, number]>()
  grid.forEach((row, r) =>
    row.forEach((ch, c) => {
      if (ch === '~' || ch === '.' || !xs[c] || !ys[r]) return
      const x0 = xs[c]![0],
        x1 = xs[c]![0] + xs[c]![1],
        y0 = ys[r]![0],
        y1 = ys[r]![0] + ys[r]![1]
      const e = ext.get(ch)
      ext.set(ch, e ? [Math.min(e[0], x0), Math.min(e[1], y0), Math.max(e[2], x1), Math.max(e[3], y1)] : [x0, y0, x1, y1])
    })
  )
  for (const [ch, e] of ext) out[ch as SkRole] = { x: e[0], y: e[1], w: e[2] - e[0], h: e[3] - e[1] }
  return out
}

export type SkGeom = { boxes: Partial<Record<SkRole, Box>>; frame: SkFrame; shape: string; kind: 'frame' | 'pip' }
const CACHE = new Map<string, SkGeom>()
export function skGeom(id: string, W: number, H: number, shapeOver = ''): SkGeom {
  const key = id + ':' + W + 'x' + H + ':' + shapeOver
  const hit = CACHE.get(key)
  if (hit) return hit
  const lay = SK_LAYOUT_BY_ID.get(id) ?? SK_LAYOUTS[0]!
  const fr = skFrame(W, H)
  const [areas, cols, rows] = fr.portrait ? lay.port : lay.land
  const g: SkGeom = { boxes: solve(areas, cols, rows, fr), frame: fr, shape: shapeOver || lay.shape, kind: lay.kind }
  if (CACHE.size > 400) CACHE.clear()
  CACHE.set(key, g)
  return g
}
