/**
 * 卡片式口播的「装饰风格」：背景花纹 + 卡片边框 + 人像框花纹 + 格子间隙的线 + 空白处的小图形，37 套预设。
 * 纯数据 + 纯几何（不碰画布），画法在 splitTalkCardDecor.ts。
 *
 * 装饰只画在没有东西的地方，和人像 / 内容 / 字幕三块不重叠：
 * - 背景花纹：卡片外的背景 + 卡片四周那一圈边框带（卡片边到内框之间），不进内框；
 * - 卡片边框：同样只在边框带里；
 * - 人像框花纹：画在人像格里面（照片往里缩一圈，花纹在空出来的那一圈里），不出人像格；
 * - 间隙的线：只画在两个格子之间的空隙里（空隙中间夹着别的格子就不画），见 gapChannels；
 * - 空白处的小图形：只放在这个版式真正空着的区域（避开人像形状和所有格子再留边距），见 freeRegions。
 */
import type { CardLook, Rect } from './talkCardLayout'

export type TalkBgPattern =
  | 'none'
  | 'polka'
  | 'stripes'
  | 'pinstripe'
  | 'gingham'
  | 'confetti'
  | 'waves'
  | 'stars'
  | 'halftone'
  | 'sunburst'
  | 'chevron'
  | 'scales'
  | 'hearts'
  | 'petals'
  | 'leaves'
  | 'triangles'
  | 'rainbow'
  | 'hatch'
  | 'inkwash'
  | 'neongrid'
  | 'bubbles'
  | 'marine'
  | 'cross'
  | 'spark'

export type TalkFrameStyle = 'none' | 'line' | 'double' | 'dashed' | 'dots' | 'scallop' | 'stitch' | 'ring' | 'offset' | 'tape' | 'film' | 'bracket' | 'neon' | 'brush'
export type TalkGapStyle = 'none' | 'line' | 'dash' | 'dots' | 'wave' | 'zigzag' | 'stitch' | 'double'
export type TalkFreeStyle = 'none' | 'sparkles' | 'bubbles' | 'confetti' | 'geo' | 'hearts' | 'flowers' | 'leaves' | 'doodle' | 'plus' | 'stripes' | 'tape' | 'bursts' | 'scraps' | 'pixels'
export type TalkBorderStyle = 'none' | 'line' | 'dashed' | 'dots' | 'stitch' | 'double' | 'corners' | 'ticket' | 'scallop' | 'film'

export const TALK_BG_PATTERN_NAMES: Readonly<Record<TalkBgPattern, string>> = {
  none: '不要花纹',
  polka: '波点',
  stripes: '斜条纹',
  pinstripe: '细竖条',
  gingham: '格纹',
  confetti: '彩纸碎屑',
  waves: '波浪线',
  stars: '星星',
  halftone: '网点',
  sunburst: '放射光芒',
  chevron: '人字纹',
  scales: '海波纹',
  hearts: '爱心',
  petals: '花瓣',
  leaves: '叶子',
  triangles: '三角',
  rainbow: '彩虹条',
  hatch: '细斜线',
  inkwash: '水墨晕染',
  neongrid: '霓虹网格',
  bubbles: '泡泡',
  marine: '海军横条',
  cross: '十字',
  spark: '火花海报（红蓝色块 + 放射线 + 闪电）'
}
export const TALK_FRAME_NAMES: Readonly<Record<TalkFrameStyle, string>> = {
  none: '不要边框',
  line: '细线框',
  double: '双线框',
  dashed: '虚线框',
  dots: '圆点框',
  scallop: '花边',
  stitch: '缝线',
  ring: '撞色粗环',
  offset: '错位色块',
  tape: '拍立得 + 胶带',
  film: '胶片孔',
  bracket: '取景框角标',
  neon: '霓虹灯',
  brush: '毛笔圈'
}
export const TALK_GAP_NAMES: Readonly<Record<TalkGapStyle, string>> = {
  none: '不要',
  line: '细线',
  dash: '虚线',
  dots: '圆点',
  wave: '波浪',
  zigzag: '锯齿',
  stitch: '缝线',
  double: '双线'
}
export const TALK_FREE_NAMES: Readonly<Record<TalkFreeStyle, string>> = {
  none: '不要',
  sparkles: '闪光星星',
  bubbles: '泡泡',
  confetti: '彩纸',
  geo: '几何图形',
  hearts: '爱心',
  flowers: '小花',
  leaves: '叶子',
  doodle: '手绘涂鸦',
  plus: '加号 / 圆圈',
  stripes: '斜纹色块',
  tape: '纸胶带',
  bursts: '爆炸星',
  scraps: '撕纸片',
  pixels: '像素方块 + 小爆炸'
}
export const TALK_BORDER_NAMES: Readonly<Record<TalkBorderStyle, string>> = {
  none: '不要',
  line: '细线',
  dashed: '虚线',
  dots: '圆点',
  stitch: '缝线',
  double: '双线',
  corners: '四角花饰',
  ticket: '票根打孔',
  scallop: '蕾丝花边',
  film: '胶片条'
}

export type TalkDecor = {
  key: string
  name: string
  desc: string
  /** 配色 / 纹理 / 字体（空 = 跟题材模板） */
  theme: string
  texture: string
  font?: string
  bg: TalkBgPattern
  frame: TalkFrameStyle
  gap: TalkGapStyle
  free: TalkFreeStyle
  border: TalkBorderStyle
  /** 装饰用的几种颜色（第一种最常用） */
  colors: readonly string[]
  /** 卡片外框：poster = 海报版（上下留头带 / 脚带给背景设计，每个格子自己是一张小卡片） */
  look?: CardLook
}

export const TALK_DECOR_NONE: TalkDecor = {
  key: 'none',
  name: '不加装饰',
  desc: '只有纹理底和卡片（原来的样子）',
  theme: '',
  texture: '',
  bg: 'none',
  frame: 'none',
  gap: 'none',
  free: 'none',
  border: 'none',
  colors: []
}

const D = (
  key: string,
  name: string,
  desc: string,
  theme: string,
  texture: string,
  bg: TalkBgPattern,
  frame: TalkFrameStyle,
  gap: TalkGapStyle,
  free: TalkFreeStyle,
  border: TalkBorderStyle,
  colors: string[],
  font?: string
): TalkDecor => ({ key, name, desc, theme, texture, bg, frame, gap, free, border, colors, ...(font ? { font } : {}) })

/** 37 套装饰风格 */
export const TALK_DECORS: readonly TalkDecor[] = [
  D('polka', '圆点甜心', '樱花粉底上的白波点，人像一圈圆点，空白处飘泡泡', 'blush', 'plain', 'polka', 'dots', 'dots', 'bubbles', 'dashed', ['#e2577f', '#f7a8bf', '#ffd1dc', '#ffffff']),
  D('stripe', '斜纹条纹', '珊瑚橘斜条纹，人像双线框，空白处一块斜纹色块', 'coral', 'plain', 'stripes', 'double', 'dash', 'stripes', 'line', ['#e8603c', '#f6a58c', '#ffd8c8', '#ffffff']),
  D('gingham', '格纹野餐', '蜜桃格纹布，缝线边框，空白处开小花', 'peach', 'plain', 'gingham', 'stitch', 'stitch', 'flowers', 'stitch', ['#d0603a', '#f2b8a0', '#7aa874', '#ffffff']),
  D('memphis', '孟菲斯', '柠檬黄底撒彩纸，人像错位色块，空白处几何图形，间隙锯齿', 'lemon', 'plain', 'confetti', 'offset', 'zigzag', 'geo', 'none', ['#e0a100', '#ff6b8b', '#3ab0c8', '#2b2b2b', '#7c5cff']),
  D('waves', '波浪海风', '雾霾蓝波浪线，人像花边，间隙波浪，空白处泡泡', 'sky', 'plain', 'waves', 'scallop', 'wave', 'bubbles', 'line', ['#3a73b5', '#8fb8e6', '#cfe2f7', '#ffffff']),
  D('starry', '星空闪闪', '海军蓝夜空撒星星，人像金色圆点框，空白处闪光', 'navy', 'grain', 'stars', 'dots', 'dots', 'sparkles', 'dashed', ['#ffcf5a', '#ffffff', '#9ab6ff', '#ff9ec7']),
  D('film', '复古胶片', '深色颗粒底，人像嵌在胶片黑边里，卡片上下是胶片条', 'night', 'grain', 'none', 'film', 'double', 'none', 'film', ['#f0b25a', '#ffffff', '#3b3c46']),
  D('washi', '手账胶带', '纸纹底，人像拍立得白边 + 纸胶带，空白处贴胶带，边框圆点', 'cream', 'paper', 'none', 'tape', 'dash', 'tape', 'dots', ['#e7a07a', '#9cc5b8', '#f2d27a', '#c9a7d9']),
  D('lace', '花边蕾丝', '亚麻布撒花瓣，人像蕾丝花边，卡片花边框，空白处小花', 'blush', 'linen', 'petals', 'scallop', 'dots', 'flowers', 'scallop', ['#e2577f', '#f7c3d2', '#ffffff', '#f0a0b8']),
  D('viewfinder', '取景框', '黑白方格纸，人像取景框角标，空白处十字准星，卡片四角标', 'mono', 'grid', 'none', 'bracket', 'line', 'plus', 'corners', ['#e2522f', '#1c1c1e', '#9a9a9a']),
  D('magazine', '报纸杂志', '报纸白网点，人像双线框，间隙和卡片都是双线', 'press', 'paper', 'halftone', 'double', 'double', 'none', 'double', ['#c8102e', '#1a1a1a', '#6b6660']),
  D('chalkboard', '黑板粉笔', '墨绿黑板，粉笔虚线框，空白处粉笔涂鸦', 'chalk', 'felt', 'none', 'dashed', 'dash', 'doodle', 'dashed', ['#f5d76e', '#f3f1e7', '#9fd3c7', '#f2a7a0'], 'marker'),
  D('handmade', '牛皮纸手作', '牛皮纸底，缝线边框，空白处长叶子', 'butter', 'kraft', 'none', 'stitch', 'stitch', 'leaves', 'stitch', ['#e2661f', '#7a9a4a', '#c9a26a', '#fffaf0']),
  D('mint', '薄荷清新', '薄荷绿细竖条，人像撞色粗环，空白处泡泡', 'mint', 'plain', 'pinstripe', 'ring', 'dots', 'bubbles', 'line', ['#2f9e7e', '#9bd8c3', '#d8f2e8', '#ffffff']),
  D('dreamy', '香芋梦幻', '香芋紫泡泡底，圆点框，间隙波浪，空白处闪光', 'lavender', 'plain', 'bubbles', 'dots', 'wave', 'sparkles', 'dashed', ['#8a5cc7', '#c4a8ec', '#ffd6f0', '#ffffff']),
  D('soda', '柠檬汽水', '柠檬黄波点，薄荷色粗环，空白处冒泡', 'lemon', 'plain', 'polka', 'ring', 'dash', 'bubbles', 'dots', ['#e0a100', '#7fd1c7', '#fff1a8', '#ffffff']),
  D('sunset', '日落光芒', '珊瑚橘放射光芒，人像粗环', 'coral', 'plain', 'sunburst', 'ring', 'line', 'none', 'line', ['#e8603c', '#f7b267', '#f4845f', '#ffffff']),
  D('minimal', '极简留白', '黑白红纯色，细线框和细分隔线，别的都不要', 'mono', 'plain', 'none', 'line', 'line', 'none', 'none', ['#1c1c1e', '#9a9a9a']),
  D('cybergrid', '赛博网格', '暗夜青霓虹透视网格，取景框角标，空白处十字', 'cyber', 'plain', 'neongrid', 'bracket', 'dash', 'plus', 'corners', ['#2ee6d6', '#ff3cac', '#7b61ff']),
  D('lab', '实验方格', '实验蓝方格纸，虚线框，空白处加号，圆点分隔', 'lab', 'grid', 'none', 'dashed', 'dots', 'plus', 'dashed', ['#1f7ae0', '#8ab8f0', '#ff8a3d']),
  D('seigaiha', '国风海波', '宣纸色海波纹，人像双线框，卡片四角花饰', 'ink', 'paper', 'scales', 'double', 'double', 'none', 'corners', ['#a6262a', '#2c4a6b', '#c9b38a']),
  D('inkwash', '水墨留白', '宣纸水墨晕染，人像一圈毛笔圈，宋体', 'ink', 'paper', 'inkwash', 'brush', 'line', 'none', 'none', ['#1e1e1e', '#a6262a', '#8a857c'], 'serif'),
  D('sakura', '樱花飘落', '樱花粉底飘花瓣，人像花边，空白处开樱花', 'blush', 'plain', 'petals', 'scallop', 'dots', 'flowers', 'none', ['#f08fb0', '#ffd1df', '#e2577f', '#ffffff']),
  D('forest', '森系叶子', '鼠尾草绿亚麻布撒叶子，缝线框，间隙波浪，空白处长叶子', 'sage', 'linen', 'leaves', 'stitch', 'wave', 'leaves', 'line', ['#5c8a52', '#a9c99a', '#e2c27a', '#ffffff']),
  D('cafe', '咖啡馆', '驼色人字纹，人像双线框，卡片双线边', 'camel', 'plain', 'chevron', 'double', 'dash', 'none', 'double', ['#8c5a33', '#c9a27a', '#e8d8c0']),
  D('candy', '糖果彩虹', '彩虹斜条，彩色圆点框，间隙锯齿，空白处撒彩纸', 'peach', 'plain', 'rainbow', 'dots', 'zigzag', 'confetti', 'dashed', ['#ff6b8b', '#ffb347', '#ffe066', '#7bd389', '#6ec6ff', '#b28dff']),
  D('popart', '波普漫画', '柠檬黄大网点，人像黑边错位色块，空白处爆炸星，抖音体', 'lemon', 'plain', 'halftone', 'offset', 'zigzag', 'bursts', 'line', ['#ff3b5c', '#1c1c1e', '#2bb3ff', '#ffe14d'], 'douyin'),
  D('retro', '复古海报', '复古橙放射光芒，人像双线框，锯齿分隔，空白处爆炸星', 'retro', 'paper', 'sunburst', 'double', 'zigzag', 'bursts', 'double', ['#d9572b', '#f2a541', '#2f6f73', '#fffaf2']),
  D('marine', '海军条纹', '海军蓝横条纹，金色虚线框，缝线分隔，卡片双线边', 'navy', 'plain', 'marine', 'dashed', 'stitch', 'none', 'double', ['#ffcf5a', '#ffffff', '#e85d5d']),
  D('collage', '拼贴纸片', '皱纹纸底，拍立得 + 胶带，空白处撕纸片', 'cream', 'crumple', 'none', 'tape', 'dash', 'scraps', 'none', ['#e7a07a', '#9cc5b8', '#f2d27a', '#ffffff']),
  D('hearts', '心动粉', '樱花粉底撒爱心，圆点框，空白处飘爱心', 'blush', 'plain', 'hearts', 'dots', 'dots', 'hearts', 'dashed', ['#e2577f', '#ff9ab8', '#ffd1dc', '#ffffff']),
  D('festival', '节日彩带', '珊瑚橘底撒彩纸，彩色圆点框，卡片票根打孔，空白处彩纸', 'coral', 'plain', 'confetti', 'dots', 'zigzag', 'confetti', 'ticket', ['#e8603c', '#ffcf5a', '#3ab0c8', '#7bd389', '#b28dff']),
  D('business', '商务蓝灰', '冷灰细斜线，人像双线框，细线分隔', 'ledger', 'paper', 'hatch', 'double', 'line', 'none', 'line', ['#14233a', '#c08a1e', '#5d6b7d']),
  D('neon', '夜光霓虹', '暗夜十字底，人像霓虹灯圈，空白处霓虹十字', 'cyber', 'grain', 'cross', 'neon', 'dash', 'plus', 'none', ['#ff3cac', '#2ee6d6', '#ffe14d']),
  D('geo', '几何三角', '雾霾蓝三角纹，撞色粗环，空白处几何图形，卡片四角标', 'sky', 'plain', 'triangles', 'ring', 'line', 'geo', 'corners', ['#3a73b5', '#f2a541', '#e85d5d', '#7bd389']),
  // 海报版：头带斜体大字 + 脚带色块，每个格子是一张白色小卡（黑描边 + 红色细虚线花边 + 硬投影）
  {
    ...D('spark', '火花海报', '红蓝白色块海报：头带斜体大字、放射线和闪电，天蓝卡片里每格一张白色小卡（黑描边 + 细虚线花边），空白处像素方块', 'spark', 'plain', 'spark', 'offset', 'dash', 'pixels', 'dashed', ['#e8173f', '#3d9be0', '#141414', '#ffffff'], 'douyin'),
    look: 'poster'
  },
  D('ticket', '票根复古', '瓦楞纸板底，缝线框，卡片票根打孔，空白处斜纹色块', 'retro', 'cardboard', 'none', 'stitch', 'dash', 'stripes', 'ticket', ['#d9572b', '#2f6f73', '#f2a541'])
]

const DECOR_BY_KEY = new Map(TALK_DECORS.map((d) => [d.key, d]))

export const TALK_DECOR_KEYS: readonly string[] = TALK_DECORS.map((d) => d.key)

export const TALK_DECOR_OPTIONS: Array<[string, string]> = [['none', TALK_DECOR_NONE.name], ...TALK_DECORS.map((d): [string, string] => [d.key, d.name])]

export function talkDecor(key: unknown): TalkDecor {
  return (typeof key === 'string' && DECOR_BY_KEY.get(key)) || TALK_DECOR_NONE
}

export const TALK_BG_PATTERNS = Object.keys(TALK_BG_PATTERN_NAMES) as TalkBgPattern[]
export const TALK_FRAME_STYLES = Object.keys(TALK_FRAME_NAMES) as TalkFrameStyle[]
export const TALK_GAP_STYLES = Object.keys(TALK_GAP_NAMES) as TalkGapStyle[]
export const TALK_FREE_STYLES = Object.keys(TALK_FREE_NAMES) as TalkFreeStyle[]
export const TALK_BORDER_STYLES = Object.keys(TALK_BORDER_NAMES) as TalkBorderStyle[]

// ── 几何：格子间隙、空白区域 ──────────────────────────────────────────

/** 两个格子之间的一条空隙（dir h = 上下两格之间的横缝，v = 左右两格之间的竖缝） */
export type GapChannel = Rect & { dir: 'h' | 'v' }

const intersects = (a: Rect, b: Rect, pad = 0): boolean => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad

/**
 * 格子之间的空隙：两格上下（或左右）分开、对着的那一段至少 0.12 短边长、空隙至少 0.02 短边宽；
 * 空隙里夹着别的格子（三明治的上下两格之间隔着人像）就不算。
 */
export function gapChannels(slots: Rect[], S: number): GapChannel[] {
  const out: GapChannel[] = []
  const minGap = S * 0.02
  const minLen = S * 0.12
  const add = (c: GapChannel): void => {
    const core = { x: c.x + 0.5, y: c.y + 0.5, w: Math.max(0, c.w - 1), h: Math.max(0, c.h - 1) }
    if (slots.some((s) => intersects(core, s))) return
    if (out.some((o) => intersects(o, core))) return
    out.push(c)
  }
  for (let i = 0; i < slots.length; i += 1) {
    for (let j = 0; j < slots.length; j += 1) {
      if (i === j) continue
      const p = slots[i]
      const q = slots[j]
      const g = q.y - (p.y + p.h)
      const x0 = Math.max(p.x, q.x)
      const x1 = Math.min(p.x + p.w, q.x + q.w)
      if (g >= minGap && x1 - x0 >= minLen) add({ x: x0, y: p.y + p.h, w: x1 - x0, h: g, dir: 'h' })
      const g2 = q.x - (p.x + p.w)
      const y0 = Math.max(p.y, q.y)
      const y1 = Math.min(p.y + p.h, q.y + q.h)
      if (g2 >= minGap && y1 - y0 >= minLen) add({ x: p.x + p.w, y: y0, w: g2, h: y1 - y0, dir: 'v' })
    }
  }
  return out
}

const freeCache = new Map<string, Rect[]>()

/**
 * 卡片内框里真正空着的区域（放小图形用）：把内框切成 0.02 短边的小格，碰到人像形状 / 内容格 / 字幕格（各往外留 0.03 短边）的不算，
 * 剩下的里面反复找面积最大的矩形（宽高都 ≥ 0.09 短边），最多 4 块，块和块之间再隔两小格。按 key 缓存（版式 + 画幅 + 人像形状）。
 */
export function freeRegions(inner: Rect, S: number, blockers: Rect[], key: string): Rect[] {
  const hit = freeCache.get(key)
  if (hit) return hit
  const cell = Math.max(4, S * 0.02)
  const cols = Math.max(1, Math.floor(inner.w / cell))
  const rows = Math.max(1, Math.floor(inner.h / cell))
  const cw = inner.w / cols
  const ch = inner.h / rows
  const margin = S * 0.03
  const free = new Uint8Array(cols * rows)
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const rect = { x: inner.x + c * cw, y: inner.y + r * ch, w: cw, h: ch }
      free[r * cols + c] = blockers.some((b) => intersects(rect, b, margin)) ? 0 : 1
    }
  }
  const out: Rect[] = []
  const minPx = S * 0.09
  const hgt = new Int32Array(cols)
  for (let k = 0; k < 4; k += 1) {
    hgt.fill(0)
    let best = { score: 0, x: 0, y: 0, w: 0, h: 0 }
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) hgt[c] = free[r * cols + c] ? hgt[c] + 1 : 0
      const stack: number[] = []
      for (let c = 0; c <= cols; c += 1) {
        const hh = c < cols ? hgt[c] : 0
        while (stack.length && hgt[stack[stack.length - 1]] >= hh) {
          const top = stack.pop() as number
          const height = hgt[top]
          const left = stack.length ? stack[stack.length - 1] + 1 : 0
          const width = c - left
          const wpx = width * cw
          const hpx = height * ch
          if (wpx >= minPx && hpx >= minPx) {
            // 面积大的优先；太细长的打个折（一条缝里摆不开图形）
            const score = wpx * hpx * Math.min(1, (Math.min(wpx, hpx) / Math.max(wpx, hpx)) * 3)
            if (score > best.score) best = { score, x: left, y: r - height + 1, w: width, h: height }
          }
        }
        stack.push(c)
      }
    }
    if (!best.score) break
    const pad = S * 0.008
    out.push({ x: inner.x + best.x * cw + pad, y: inner.y + best.y * ch + pad, w: best.w * cw - 2 * pad, h: best.h * ch - 2 * pad })
    for (let r = Math.max(0, best.y - 2); r < Math.min(rows, best.y + best.h + 2); r += 1) {
      for (let c = Math.max(0, best.x - 2); c < Math.min(cols, best.x + best.w + 2); c += 1) free[r * cols + c] = 0
    }
  }
  if (freeCache.size > 300) freeCache.clear()
  freeCache.set(key, out)
  return out
}
