/**
 * 网感口播包装效果（学自剪辑博主「Z嗯」的五支教程：制造画面空间变化 / 开场黄金三秒 / 画面处理方式 /
 * 并列句排版 / 高级感包装）。都在 work 阶段改写本层画面，预览与导出同一条管线。
 *
 * - fx-focus-frame 聚焦虚线框：框外压暗 / 模糊 / 去色，框内原画面，白色虚线框（可流动）；框在圆角矩形 ↔ 圆之间
 *   变形、移动（打关键帧），文字吸附在框的上下左右 / 四角 / 圆弧上跟着走。
 *   （「利用蒙版制造视觉焦点，哪里需要看哪里」「蒙版缩圈开篇主题」「出其不意按节奏变形」）
 * - fx-orbit-text 环绕文字：字绕人物头部转圈（平面环或 3D 光环）；3D 光环的后半圈被抠像人物挡住，前半圈压在身前。
 *   （「活泼有网感」绕头旋转、「动画效果」文字环）
 * - fx-popout-frame 出框相框：在背景层与人像层之间插入宝丽来 / 圆形 / 卡片边框，头部越出框外；框外换背景纸。
 *   （「在背景层与人像层之间插入边框贴纸，通过错落分层，3D 效果立马显现」）——作用在抠像片段上，框里透出下层原画面
 * - fx-device-frame 样机框：画面缩进手机 / 浏览器窗口 / 圆角卡片 / 宝丽来，底下垫同画面虚化或纯色、网点背景。
 *   （「示例叮 / 示例咚」手机样机、「高级感预设橱窗」卡片、浏览器窗口）
 */

import { EffectMembers } from './effectMembers'
import type { ObjectChange, ObjectDescriptor } from './objectLayers'
import { fontString } from './fontKit'
import { HAND_STYLES, handSpec, paintHandText, type HandStyle } from './handLetter'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'

type Box = { x: number; y: number; w: number; h: number }
type FxItem = { id: string; params?: MotionValues; progress?: number; time?: number; duration?: number; clipId?: string }
type EffectDef = { id: string; name: string; category: 'mask' | 'style' | 'layout'; durationFrames: number; params: MotionParamDef[] }

export interface ZenTools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
}

// ── 参数小工具 ──────────────────────────────────────────────────────

const R = (key: string, label: string, group: MotionParamDef['group'], min: number, max: number, step: number, def: number, unit?: string): MotionParamDef => ({
  key,
  label,
  type: 'range',
  group,
  min,
  max,
  step,
  default: def,
  ...(unit ? { unit } : {})
})
const C = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const T = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'text', group: 'text', default: def })
const B = (key: string, label: string, group: MotionParamDef['group'], def: boolean): MotionParamDef => ({ key, label, type: 'toggle', group, default: def })
const S = (key: string, label: string, group: MotionParamDef['group'], def: string, options: Array<[string, string]>): MotionParamDef => ({
  key,
  label,
  type: 'select',
  group,
  default: def,
  options: options.map(([value, name]) => ({ value, label: name }))
})

const LETTERING: Array<[string, string]> = [
  ['font', '字库粗体（快）'],
  ['bubble', '笔画·泡泡胖字'],
  ['brush', '笔画·毛笔'],
  ['marker', '笔画·马克笔'],
  ['neon', '笔画·霓虹'],
  ['block', '笔画·立体块字'],
  ['crayon', '笔画·蜡笔']
]

export const ZEN_EFFECT_ASSETS: EffectDef[] = [
  {
    id: 'fx-focus-frame',
    name: '聚焦虚线框（蒙版视觉焦点）',
    category: 'mask',
    durationFrames: 150,
    params: [
      S('shape', '框形', 'look', 'rect', [
        ['rect', '圆角矩形'],
        ['circle', '圆形']
      ]),
      R('cx', '中心水平', 'transform', 0, 1, 0.005, 0.5),
      R('cy', '中心垂直', 'transform', 0, 1, 0.005, 0.4),
      R('w', '框宽（画面宽比例）', 'transform', 0.05, 1.2, 0.005, 0.62),
      R('h', '框高（画面高比例）', 'transform', 0.03, 1.2, 0.005, 0.36),
      R('size', '圆直径（短边比例，圆形用）', 'transform', 0.05, 1.4, 0.005, 0.62),
      R('round', '圆角（1=胶囊/圆）', 'look', 0, 1, 0.01, 0.08),
      R('dim', '框外亮度', 'look', 0, 1, 0.01, 0.35),
      R('blur', '框外模糊（px@1080）', 'look', 0, 60, 1, 0),
      R('gray', '框外去色', 'look', 0, 1, 0.01, 0),
      S('border', '边框', 'look', 'dash', [
        ['dash', '虚线'],
        ['solid', '实线'],
        ['dots', '圆点线'],
        ['none', '无']
      ]),
      C('borderColor', '边框颜色', '#ffffff'),
      R('borderWidth', '边框粗细（px@1080）', 'look', 1, 30, 0.5, 6),
      R('dashLen', '虚线段长（px@1080）', 'look', 2, 120, 1, 30),
      R('dashGap', '虚线间隔（px@1080）', 'look', 2, 120, 1, 18),
      R('flow', '虚线流动（px/秒，0=静止）', 'anim', -400, 400, 1, 0),
      T('labels', '吸附文字（| 分段；**字**=强调色）', ''),
      S('labelMode', '文字位置', 'look', 'sides', [
        ['sides', '上|下|左|右'],
        ['corners', '左上|右上|左下|右下'],
        ['arcTop', '沿框顶弧形'],
        ['arcBottom', '沿框底弧形']
      ]),
      R('labelSize', '文字大小（短边比例）', 'look', 0.02, 0.2, 0.002, 0.085),
      R('labelGap', '文字离框距离（短边比例）', 'look', -0.1, 0.2, 0.002, 0.012),
      C('labelColor', '文字颜色', '#ffffff'),
      C('accentColor', '强调色', '#ffd400'),
      C('labelStroke', '文字描边色', '#111111'),
      R('labelStrokeWidth', '文字描边（px@1080）', 'look', 0, 30, 0.5, 8),
      S('enter', '入场', 'anim', 'shrink', [
        ['shrink', '从全屏收缩到框'],
        ['grow', '从中心放大'],
        ['none', '直接出现']
      ]),
      { ...R('inSec', '入场时长', 'anim', 0.05, 3, 0.05, 0.45), unit: '秒' },
      { ...R('labelDelay', '文字出现延迟', 'anim', 0, 5, 0.05, 0.2), unit: '秒' }
    ]
  },
  {
    id: 'fx-orbit-text',
    name: '环绕文字（绕头转圈 / 3D 光环）',
    category: 'style',
    durationFrames: 150,
    params: [
      T('text', '文字（**字**=第二色）', '活泼有网感'),
      S('mode', '方式', 'look', 'flat', [
        ['flat', '平面绕圈（字沿切线）'],
        ['ring3d', '3D 光环（后半圈被人物挡住）']
      ]),
      R('cx', '圆心水平', 'transform', 0, 1, 0.005, 0.5),
      R('cy', '圆心垂直', 'transform', 0, 1, 0.005, 0.3),
      R('radius', '半径（短边比例）', 'transform', 0.05, 0.9, 0.005, 0.3),
      R('tilt', '3D 倾角（光环压扁程度）', 'look', 0, 0.95, 0.01, 0.78),
      R('arc', '铺开角度（360=整圈均分）', 'look', 20, 360, 1, 200, '°'),
      R('startAngle', '起始角（-90=正上方）', 'look', -180, 180, 1, -90, '°'),
      R('speed', '转速（度/秒，0=不转）', 'anim', -360, 360, 1, 50),
      S('lettering', '字形', 'look', 'font', LETTERING),
      R('size', '字号（短边比例）', 'look', 0.02, 0.2, 0.002, 0.075),
      C('color', '文字颜色', '#ffffff'),
      C('color2', '第二色（隔字 / 强调）', '#ffd23a'),
      B('alternate', '隔字换色', 'look', true),
      C('stroke', '描边色', '#1b2a4a'),
      R('strokeWidth', '描边（px@1080）', 'look', 0, 30, 0.5, 9),
      B('occlude', '后半圈藏到人物身后（需抠像片段）', 'look', true),
      { ...R('stagger', '逐字弹出间隔', 'anim', 0, 0.5, 0.01, 0.06), unit: '秒' },
      { ...R('delay', '开始延迟', 'anim', 0, 5, 0.05, 0), unit: '秒' }
    ]
  },
  {
    id: 'fx-popout-frame',
    name: '出框相框（人像压出边框）',
    category: 'style',
    durationFrames: 150,
    params: [
      S('frame', '边框', 'look', 'polaroid', [
        ['polaroid', '宝丽来（底边加宽）'],
        ['rect', '直角白框'],
        ['round', '圆角卡片框'],
        ['circle', '圆形']
      ]),
      R('x', '框中心水平', 'transform', 0, 1, 0.005, 0.5),
      R('y', '框中心垂直', 'transform', 0, 1, 0.005, 0.56),
      R('w', '窗口宽（画面宽比例；圆形=直径）', 'transform', 0.1, 1, 0.005, 0.72),
      R('h', '窗口高（画面高比例）', 'transform', 0.1, 1, 0.005, 0.5),
      R('tilt', '旋转', 'transform', -30, 30, 0.5, 0, '°'),
      R('border', '边框宽（px@1080）', 'look', 0, 120, 1, 26),
      R('bottomExtra', '宝丽来底边加宽（px@1080）', 'look', 0, 400, 1, 110),
      R('radius', '圆角（px@1080）', 'look', 0, 200, 1, 36),
      C('borderColor', '边框颜色', '#ffffff'),
      C('shadowColor', '硬投影颜色', '#3b1340'),
      R('shadowOpacity', '投影不透明度', 'look', 0, 1, 0.01, 0.55),
      R('shadowX', '投影偏移 X（px@1080）', 'look', -80, 80, 1, 16),
      R('shadowY', '投影偏移 Y（px@1080）', 'look', -80, 80, 1, 18),
      S('popout', '出框方式', 'look', 'top', [
        ['top', '只从上边出框（头部越出）'],
        ['all', '上 / 左 / 右都能出框'],
        ['none', '不出框（完全装在框里）']
      ]),
      S('bg', '框外背景', 'look', 'halftone', [
        ['halftone', '网点纸'],
        ['paper', '皱纹纸'],
        ['grid', '方格纸'],
        ['color', '纯色'],
        ['none', '透出下层']
      ]),
      C('bgColor', '背景主色', '#c86a9a'),
      C('bgColor2', '背景花纹色', '#a24a7a'),
      S('inside', '框里', 'look', 'lower', [
        ['lower', '透出下层原画面（推荐，下层放原片）'],
        ['color', '纯色底']
      ]),
      C('insideColor', '框里纯色', '#1d1630'),
      T('caption', '底边文字（宝丽来）', ''),
      C('captionColor', '底边文字颜色', '#e8336f'),
      R('captionSize', '底边文字大小（短边比例）', 'look', 0.02, 0.16, 0.002, 0.07),
      S('enter', '入场', 'anim', 'pop', [
        ['pop', '弹出'],
        ['drop', '从上方落下'],
        ['none', '直接出现']
      ]),
      { ...R('inSec', '入场时长', 'anim', 0.05, 3, 0.05, 0.4), unit: '秒' }
    ]
  },
  {
    id: 'fx-device-frame',
    name: '样机框（手机 / 浏览器 / 卡片）',
    category: 'layout',
    durationFrames: 150,
    params: [
      S('device', '样机', 'look', 'phone', [
        ['phone', '手机'],
        ['browser', '浏览器窗口'],
        ['card', '圆角卡片'],
        ['polaroid', '宝丽来']
      ]),
      R('scale', '大小', 'transform', 0.2, 1, 0.005, 0.74),
      R('x', '水平偏移', 'transform', -0.5, 0.5, 0.005, 0),
      R('y', '垂直偏移', 'transform', -0.5, 0.5, 0.005, 0),
      R('tilt', '旋转', 'transform', -30, 30, 0.5, 0, '°'),
      S('bg', '背景', 'look', 'blur', [
        ['blur', '同画面虚化压暗'],
        ['gradient', '渐变'],
        ['dots', '星点网格'],
        ['color', '纯色'],
        ['none', '透出下层']
      ]),
      C('bgColor', '背景色', '#141b3f'),
      C('bgColor2', '渐变终色 / 点色', '#6676a6'),
      R('bgBlur', '虚化程度（px@1080）', 'look', 0, 120, 1, 42),
      R('bgDim', '虚化背景亮度', 'look', 0, 1, 0.01, 0.55),
      C('bodyColor', '机身 / 边框颜色', '#111114'),
      B('shadow', '投影', 'look', true),
      T('title', '浏览器地址栏文字', 'kb-clip.com'),
      S('enter', '入场', 'anim', 'pop', [
        ['pop', '弹出'],
        ['zoom', '从全屏缩进来'],
        ['slide', '从下方滑入'],
        ['none', '直接出现']
      ]),
      { ...R('inSec', '入场时长', 'anim', 0.05, 3, 0.05, 0.45), unit: '秒' }
    ]
  }
]

/**
 * 只在某种设置下才有用的参数（2026-11-28 参数体检：样机框的背景色 / 地址栏、出框相框的圆角 / 框里纯色、
 * 聚焦框的吸附文字那一组在默认设置下拖了没反应）。
 */
type Cond = NonNullable<MotionParamDef['when']>[number]
const ZEN_WHEN: Readonly<Record<string, Readonly<Record<string, Cond[]>>>> = {
  'fx-focus-frame': {
    size: [{ key: 'shape', is: ['circle'] }],
    w: [{ key: 'shape', is: ['rect'] }],
    h: [{ key: 'shape', is: ['rect'] }],
    round: [{ key: 'shape', is: ['rect'] }],
    borderColor: [{ key: 'border', not: ['none'] }],
    borderWidth: [{ key: 'border', not: ['none'] }],
    dashLen: [{ key: 'border', is: ['dash', 'dots'] }],
    dashGap: [{ key: 'border', is: ['dash', 'dots'] }],
    flow: [{ key: 'border', is: ['dash', 'dots'] }],
    labelMode: [{ key: 'labels', not: [''] }],
    labelSize: [{ key: 'labels', not: [''] }],
    labelGap: [{ key: 'labels', not: [''] }],
    labelColor: [{ key: 'labels', not: [''] }],
    accentColor: [{ key: 'labels', has: '**' }],
    labelStroke: [{ key: 'labels', not: [''] }, { key: 'labelStrokeWidth', not: [0] }],
    labelStrokeWidth: [{ key: 'labels', not: [''] }],
    labelDelay: [{ key: 'labels', not: [''] }]
  },
  'fx-orbit-text': {
    tilt: [{ key: 'mode', is: ['ring3d'] }],
    occlude: [{ key: 'mode', is: ['ring3d'] }]
  },
  'fx-popout-frame': {
    bottomExtra: [{ key: 'frame', is: ['polaroid'] }],
    radius: [{ key: 'frame', is: ['round'] }],
    bgColor: [{ key: 'bg', not: ['none'] }],
    bgColor2: [{ key: 'bg', not: ['color', 'none'] }],
    insideColor: [{ key: 'inside', is: ['color'] }],
    caption: [{ key: 'frame', is: ['polaroid'] }],
    captionColor: [{ key: 'frame', is: ['polaroid'] }, { key: 'caption', not: [''] }],
    captionSize: [{ key: 'frame', is: ['polaroid'] }, { key: 'caption', not: [''] }]
  },
  'fx-device-frame': {
    bgColor: [{ key: 'bg', is: ['gradient', 'dots', 'color'] }],
    bgColor2: [{ key: 'bg', is: ['gradient', 'dots'] }],
    bgBlur: [{ key: 'bg', is: ['blur'] }],
    bgDim: [{ key: 'bg', is: ['blur'] }],
    title: [{ key: 'device', is: ['browser'] }]
  }
}
for (const def of ZEN_EFFECT_ASSETS) {
  const table = ZEN_WHEN[def.id]
  if (table) def.params = def.params.map((p) => (table[p.key] ? { ...p, when: [...(p.when ?? []), ...table[p.key]] } : p))
}

export const ZEN_IDS: ReadonlySet<string> = new Set(ZEN_EFFECT_ASSETS.map((item) => item.id))

// ── 通用绘制 ────────────────────────────────────────────────────────

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const clamp01 = (v: number): number => clamp(v, 0, 1)
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3
function easeOutBack(t: number): number {
  const c1 = 1.70158
  const p = clamp01(t) - 1
  return 1 + (c1 + 1) * p * p * p + c1 * p * p
}
function easeOutBounce(t: number): number {
  const x = clamp01(t)
  const n = 7.5625
  const d = 2.75
  if (x < 1 / d) return n * x * x
  if (x < 2 / d) return n * (x - 1.5 / d) * (x - 1.5 / d) + 0.75
  if (x < 2.5 / d) return n * (x - 2.25 / d) * (x - 2.25 / d) + 0.9375
  return n * (x - 2.625 / d) * (x - 2.625 / d) + 0.984375
}

export function rrPath(x: number, y: number, w: number, h: number, r: number, path = new Path2D()): Path2D {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
  path.moveTo(x + rr, y)
  path.arcTo(x + w, y, x + w, y + h, rr)
  path.arcTo(x + w, y + h, x, y + h, rr)
  path.arcTo(x, y + h, x, y, rr)
  path.arcTo(x, y, x + w, y, rr)
  path.closePath()
  return path
}

/** 「**重点**」标记 → 逐字（带强调标记） */
function markup(text: string): Array<{ ch: string; accent: boolean }> {
  const out: Array<{ ch: string; accent: boolean }> = []
  let accent = false
  for (let i = 0; i < text.length;) {
    if (text.startsWith('**', i)) {
      accent = !accent
      i += 2
      continue
    }
    const cp = text.codePointAt(i) ?? 32
    const ch = String.fromCodePoint(cp)
    out.push({ ch, accent })
    i += ch.length
  }
  return out
}

/**
 * 一个字：描边 + 填充，中心对齐；rot 弧度、sx 横向缩放（3D 光环用，负数 = 背面镜像）。
 * 当前合成模式是 destination-over（画到人物后面）时先填后描 —— 后画的会垫在下面，顺序反过来才是「描边在字下」。
 */
function drawChar(ctx: CanvasRenderingContext2D, ch: string, x: number, y: number, size: number, fill: string, stroke: string, strokeW: number, rot = 0, scale = 1, sx = 1): void {
  if (!ch.trim() || scale <= 0.01) return
  ctx.save()
  ctx.translate(x, y)
  if (rot) ctx.rotate(rot)
  ctx.scale(scale * sx, scale)
  ctx.font = fontString({ family: 'sans', size, weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  const under = ctx.globalCompositeOperation === 'destination-over'
  const strokeIt = (): void => {
    if (strokeW <= 0) return
    ctx.strokeStyle = stroke
    ctx.lineWidth = strokeW * 2
    ctx.strokeText(ch, 0, 0)
  }
  if (!under) strokeIt()
  ctx.fillStyle = fill
  ctx.fillText(ch, 0, 0)
  if (under) strokeIt()
  ctx.restore()
}

/** 笔画艺术字版的单字（环绕文字可选）：与 drawChar 同一套定位参数 */
function drawArtChar(ctx: CanvasRenderingContext2D, ch: string, style: HandStyle, x: number, y: number, size: number, fill: string, stroke: string, strokeW: number, rot: number, scale: number, sx: number, seed: number): void {
  if (!ch.trim() || scale <= 0.01) return
  ctx.save()
  ctx.translate(x, y)
  if (rot) ctx.rotate(rot)
  ctx.scale(scale * sx, scale)
  paintHandText(
    ctx,
    handSpec({ text: ch, size, style, fill, edge: strokeW > 0 ? stroke : '', edgeWidth: strokeW / Math.max(1, size), reveal: 'none', seed, jitter: 0.003 }),
    { write: 1, time: 0 }
  )
  ctx.restore()
}

// ── 背景纸（框外背景、样机背景共用；程序生成，缓存成图案） ─────────────

const bgCache = new Map<string, HTMLCanvasElement>()

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

function patternCanvas(kind: string, c1: string, c2: string, unit: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const u = Math.max(4, Math.round(unit))
  const key = `${kind}|${c1}|${c2}|${u}`
  const hit = bgCache.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  const g = canvas.getContext('2d')
  if (!g) return null
  if (kind === 'halftone') {
    // 网点纸：错位圆点 + 细颗粒（复古印刷感）
    canvas.width = u * 2
    canvas.height = u * 2
    g.fillStyle = c1
    g.fillRect(0, 0, u * 2, u * 2)
    g.fillStyle = c2
    for (const [x, y] of [[0, 0], [u, u], [u * 2, 0], [0, u * 2], [u * 2, u * 2]] as Array<[number, number]>) {
      g.beginPath()
      g.arc(x, y, u * 0.26, 0, Math.PI * 2)
      g.fill()
    }
  } else if (kind === 'grid') {
    canvas.width = u * 2
    canvas.height = u * 2
    g.fillStyle = c1
    g.fillRect(0, 0, u * 2, u * 2)
    g.strokeStyle = c2
    g.lineWidth = Math.max(1, u * 0.04)
    g.beginPath()
    g.moveTo(0, 0.5)
    g.lineTo(u * 2, 0.5)
    g.moveTo(0.5, 0)
    g.lineTo(0.5, u * 2)
    g.stroke()
  } else if (kind === 'paper') {
    // 皱纹纸：纸色 + 大块明暗折面 + 细纹
    canvas.width = 512
    canvas.height = 512
    g.fillStyle = c1
    g.fillRect(0, 0, 512, 512)
    for (let k = 0; k < 70; k += 1) {
      const x = hash(k * 3.1) * 512
      const y = hash(k * 5.7) * 512
      const a = hash(k * 7.3) * Math.PI
      const len = 120 + hash(k * 9.9) * 260
      g.save()
      g.translate(x, y)
      g.rotate(a)
      const grad = g.createLinearGradient(0, -40, 0, 40)
      const light = hash(k * 2.2) > 0.5
      grad.addColorStop(0, 'rgba(0,0,0,0)')
      grad.addColorStop(0.5, light ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.035)')
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = grad
      g.fillRect(-len / 2, -40, len, 80)
      g.strokeStyle = light ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.05)'
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(-len / 2, 0)
      g.lineTo(len / 2, (hash(k) - 0.5) * 30)
      g.stroke()
      g.restore()
    }
    for (let k = 0; k < 2500; k += 1) {
      g.fillStyle = `rgba(0,0,0,${0.02 + hash(k * 1.3) * 0.04})`
      g.fillRect(hash(k * 4.4) * 512, hash(k * 6.6) * 512, 1.2, 1.2)
    }
  } else return null
  bgCache.set(key, canvas)
  while (bgCache.size > 24) {
    const first = bgCache.keys().next()
    if (first.done) break
    bgCache.delete(first.value)
  }
  return canvas
}

function fillBackground(ctx: CanvasRenderingContext2D, kind: string, c1: string, c2: string, W: number, H: number, clip?: Path2D): void {
  if (kind === 'none') return
  ctx.save()
  if (clip) ctx.clip(clip, 'evenodd')
  if (kind === 'color') {
    ctx.fillStyle = c1
    ctx.fillRect(0, 0, W, H)
  } else if (kind === 'gradient') {
    const grad = ctx.createLinearGradient(0, 0, 0, H)
    grad.addColorStop(0, c1)
    grad.addColorStop(1, c2)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, W, H)
  } else if (kind === 'dots') {
    // 星点网格：深底 + 小亮点（高级感预设橱窗）
    const grad = ctx.createLinearGradient(0, 0, 0, H)
    grad.addColorStop(0, '#05070f')
    grad.addColorStop(0.35, c1)
    grad.addColorStop(1, c2)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, W, H)
    const step = Math.min(W, H) * 0.034
    ctx.fillStyle = 'rgba(190,205,255,0.4)'
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) ctx.fillRect(x, y, Math.max(1, step * 0.08), Math.max(1, step * 0.08))
  } else {
    const unit = Math.min(W, H) * (kind === 'paper' ? 1 : kind === 'grid' ? 0.045 : 0.016)
    const pc = patternCanvas(kind, c1, c2, unit)
    if (pc) {
      const pat = ctx.createPattern(pc, 'repeat')
      if (pat) {
        if (kind === 'paper') pat.setTransform(new DOMMatrix([W / 512, 0, 0, W / 512, 0, 0]))
        ctx.fillStyle = pat
        ctx.fillRect(0, 0, W, H)
      }
    }
  }
  ctx.restore()
}

// ── 抠像检测：本层四角是不是透明（用来决定能不能「藏到人物身后」） ───────

// Alpha may change at a cut or when the user hides the host layer. A cache
// keyed by clip id and wall-clock time gives different output on a seek and in export.
export function looksMatted(work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, _clipId: string | undefined): boolean {
  let matted = false
  try {
    const pts: Array<[number, number]> = [
      [box.x + 2, box.y + 2],
      [box.x + box.w - 3, box.y + 2],
      [box.x + 2, box.y + box.h * 0.5],
      [box.x + box.w - 3, box.y + box.h * 0.5]
    ]
    for (const [x, y] of pts) {
      const px = Math.round(clamp(x, 0, work.width - 1))
      const py = Math.round(clamp(y, 0, work.height - 1))
      if (ctx.getImageData(px, py, 1, 1).data[3] < 200) {
        matted = true
        break
      }
    }
  } catch {
    matted = false
  }
  return matted
}

// ── fx-focus-frame ────────────────────────────────────────────────────

function focusFrame(work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, item: FxItem, v: MotionValues, tools: ZenTools): void {
  const W = work.width
  const H = work.height
  const Smin = Math.min(W, H)
  const k = Smin / 1080
  const t = Math.max(0, item.time ?? 0)
  const circle = strParam(v, 'shape', 'rect') === 'circle'
  let cx = numParam(v, 'cx', 0.5) * W
  let cy = numParam(v, 'cy', 0.4) * H
  let w = circle ? numParam(v, 'size', 0.62) * Smin : numParam(v, 'w', 0.62) * W
  let h = circle ? w : numParam(v, 'h', 0.36) * H
  let r = circle ? w / 2 : clamp01(numParam(v, 'round', 0.08)) * Math.min(w, h) / 2
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.45))
  const enter = strParam(v, 'enter', 'shrink')
  const u = easeOutCubic(t / inSec)
  if (u < 1 && enter === 'shrink') {
    cx = lerp(box.x + box.w / 2, cx, u)
    cy = lerp(box.y + box.h / 2, cy, u)
    w = lerp(box.w, w, u)
    h = lerp(box.h, h, u)
    r = lerp(0, r, u)
  } else if (u < 1 && enter === 'grow') {
    w *= u
    h *= u
    r *= u
  }
  if (w < 1 || h < 1) return
  const snap = tools.snapshot('zen-focus', work)
  if (!snap) return
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  const filters: string[] = []
  const blur = numParam(v, 'blur', 0) * k
  if (blur > 0.3) filters.push(`blur(${blur.toFixed(1)}px)`)
  const gray = clamp01(numParam(v, 'gray', 0))
  if (gray > 0.001) filters.push(`grayscale(${gray.toFixed(2)})`)
  filters.push(`brightness(${clamp01(numParam(v, 'dim', 0.35)).toFixed(3)})`)
  ctx.filter = filters.join(' ')
  ctx.drawImage(snap, 0, 0)
  ctx.filter = 'none'
  const path = rrPath(cx - w / 2, cy - h / 2, w, h, r)
  ctx.save()
  ctx.clip(path)
  ctx.drawImage(snap, 0, 0)
  ctx.restore()

  const border = strParam(v, 'border', 'dash')
  if (border !== 'none') {
    ctx.save()
    ctx.strokeStyle = strParam(v, 'borderColor', '#ffffff')
    ctx.lineWidth = Math.max(1, numParam(v, 'borderWidth', 6) * k)
    if (border === 'dash') {
      ctx.setLineDash([Math.max(1, numParam(v, 'dashLen', 30) * k), Math.max(1, numParam(v, 'dashGap', 18) * k)])
      ctx.lineCap = 'butt'
    } else if (border === 'dots') {
      ctx.setLineDash([0.01, Math.max(2, numParam(v, 'dashGap', 18) * k + ctx.lineWidth)])
      ctx.lineCap = 'round'
    }
    ctx.lineDashOffset = -numParam(v, 'flow', 0) * k * t
    ctx.stroke(path)
    ctx.restore()
  }

  const raw = strParam(v, 'labels', '').trim()
  if (!raw) return
  const mode = strParam(v, 'labelMode', 'sides')
  const size = Math.max(8, numParam(v, 'labelSize', 0.085) * Smin)
  const gap = numParam(v, 'labelGap', 0.012) * Smin
  const col = strParam(v, 'labelColor', '#ffffff')
  const acc = strParam(v, 'accentColor', '#ffd400')
  const stroke = strParam(v, 'labelStroke', '#111111')
  const sw = numParam(v, 'labelStrokeWidth', 8) * k
  const appear0 = numParam(v, 'labelDelay', 0.2) + (enter === 'none' ? 0 : inSec * 0.6)
  const pop = (i: number): number => {
    const q = (t - appear0 - i * 0.07) / 0.25
    return q <= 0 ? 0 : easeOutBack(q)
  }
  const left = cx - w / 2
  const right = cx + w / 2
  const top = cy - h / 2
  const bottom = cy + h / 2
  if (mode === 'arcTop' || mode === 'arcBottom') {
    const chars = markup(raw.replace(/\|/g, ''))
    const rx = w / 2 + gap + size * 0.55
    const ry = h / 2 + gap + size * 0.55
    const step = (size * 1.02) / ((rx + ry) / 2)
    const n = chars.length
    const centerA = mode === 'arcTop' ? -Math.PI / 2 : Math.PI / 2
    chars.forEach((c, i) => {
      const off = (i - (n - 1) / 2) * step
      const a = mode === 'arcTop' ? centerA + off : centerA - off
      const x = cx + Math.cos(a) * rx
      const y = cy + Math.sin(a) * ry
      const rot = mode === 'arcTop' ? a + Math.PI / 2 : a - Math.PI / 2
      drawChar(ctx, c.ch, x, y, size, c.accent ? acc : col, stroke, sw, rot, pop(i))
    })
    return
  }
  const parts = raw.split('|').slice(0, 4).map((part) => markup(part.trim()))
  const horizontal = (chars: Array<{ ch: string; accent: boolean }>, x: number, y: number, i: number): void => {
    const step = size * 1.02
    chars.forEach((c, j) => drawChar(ctx, c.ch, x + (j - (chars.length - 1) / 2) * step, y, size, c.accent ? acc : col, stroke, sw, 0, pop(i)))
  }
  const vertical = (chars: Array<{ ch: string; accent: boolean }>, x: number, y: number, i: number): void => {
    const step = size * 1.02
    chars.forEach((c, j) => drawChar(ctx, c.ch, x, y + (j - (chars.length - 1) / 2) * step, size, c.accent ? acc : col, stroke, sw, 0, pop(i)))
  }
  if (mode === 'corners') {
    const o = size * 0.32
    const spots: Array<[number, number]> = [
      [left - o, top - o],
      [right + o, top - o],
      [left - o, bottom + o],
      [right + o, bottom + o]
    ]
    parts.forEach((chars, i) => horizontal(chars, spots[i][0] + (i % 2 ? -1 : 1) * (chars.length - 1) * size * 0.5, spots[i][1], i))
    return
  }
  parts.forEach((chars, i) => {
    if (i === 0) horizontal(chars, cx, top - gap - size * 0.55, i)
    else if (i === 1) horizontal(chars, cx, bottom + gap + size * 0.55, i)
    else if (i === 2) vertical(chars, left - gap - size * 0.55, cy, i)
    else vertical(chars, right + gap + size * 0.55, cy, i)
  })
}

// ── fx-orbit-text ─────────────────────────────────────────────────────

const orbitChars = (v: MotionValues) => markup(strParam(v, 'text', '活泼有网感')).filter(c => c.ch.trim())

export function orbitElements(v: MotionValues, fps: number): ObjectDescriptor[] {
  const delay = Math.max(0, numParam(v, 'delay', 0))
  const stagger = Math.max(0, numParam(v, 'stagger', 0.06))
  const alt = boolParam(v, 'alternate', true)
  return orbitChars(v).map(({ch,accent}, i) => ({
    key: 'orbit-' + i, name: '环绕文字 · ' + ch, text: ch, kind: 'text', children: [],
    color: accent || alt && i % 2 === 1 ? strParam(v, 'color2', '#ffd23a') : strParam(v, 'color', '#ffffff'),
    startFrame: Math.max(0, Math.floor((delay + i * stagger) * fps))
  }))
}

function orbitText(work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, item: FxItem, v: MotionValues): void {
  const chars = orbitChars(v)
  const n = chars.length
  if (!n) return
  const W = work.width
  const H = work.height
  const Smin = Math.min(W, H)
  const k = Smin / 1080
  const t = Math.max(0, item.time ?? 0)
  const cx = numParam(v, 'cx', 0.5) * W
  const cy = numParam(v, 'cy', 0.3) * H
  const Rr = numParam(v, 'radius', 0.3) * Smin
  const ring = strParam(v, 'mode', 'flat') === 'ring3d'
  const ry = ring ? Rr * (1 - clamp(numParam(v, 'tilt', 0.78), 0, 0.95)) : Rr
  const arc = (clamp(numParam(v, 'arc', 200), 20, 360) * Math.PI) / 180
  const step = arc >= Math.PI * 2 - 0.01 ? (Math.PI * 2) / n : arc / Math.max(1, n - 1)
  const delay = numParam(v, 'delay', 0)
  const size = Math.max(8, numParam(v, 'size', 0.075) * Smin)
  const col = strParam(v, 'color', '#ffffff')
  const col2 = strParam(v, 'color2', '#ffd23a')
  const alt = boolParam(v, 'alternate', true)
  const stroke = strParam(v, 'stroke', '#1b2a4a')
  const sw = numParam(v, 'strokeWidth', 9) * k
  const lettering = strParam(v, 'lettering', 'font')
  const art = (HAND_STYLES as readonly string[]).includes(lettering) ? (lettering as HandStyle) : null
  const stagger = Math.max(0, numParam(v, 'stagger', 0.06))
  const occlude = ring && boolParam(v, 'occlude', true) && looksMatted(work, ctx, box, item.clipId)
  // 起始角对着中间那个字：整圈时第一个字在起始角，弧形铺开时整段居中在起始角
  const centerOff = arc >= Math.PI * 2 - 0.01 ? 0 : -((n - 1) * step) / 2
  type Spot = { i: number; x: number; y: number; rot: number; sc: number; sx: number; back: boolean; edit: ObjectChange }
  const spots: Spot[] = []
  const parts = new EffectMembers(v)
  for (let i = 0; i < chars.length; i++) {
    for (const edit of parts.at('orbit-' + i, t)) {
      if (edit.alpha === 0 || edit.text === '') continue
      const live = Math.max(0, edit.time - delay)
      const q = (live - i * stagger) / 0.28
      const sc = q <= 0 ? 0 : easeOutBack(q)
      if (sc <= 0.01) continue
      const base = ((numParam(v, 'startAngle', -90) + numParam(v, 'speed', 50) * live) * Math.PI) / 180
      if (!ring) {
        const a = base + centerOff + i * step
        spots.push({ i, x: cx + Math.cos(a) * Rr, y: cy + Math.sin(a) * Rr, rot: a + Math.PI / 2, sc, sx: 1, back: false, edit })
        continue
      }
      // The rear half is mirrored and occluded by the foreground matte.
      const a = base + Math.PI - (centerOff + i * step)
      const s = Math.sin(a)
      const c = Math.cos(a)
      let rot = Math.atan2(-ry * c, Rr * s)
      if (s < 0) rot += Math.PI
      spots.push({ i, x: cx + c * Rr, y: cy + s * ry, rot, sc: sc * (0.8 + 0.2 * s), sx: s >= 0 ? Math.max(0.14, s) : Math.min(-0.14, s), back: s < 0, edit })
    }
  }
  if (parts.state?.reordered) spots.sort((a,b) => (parts.order.get(a.edit) ?? 0) - (parts.order.get(b.edit) ?? 0))
  const paint = (sp: Spot): void => {
    const c = chars[sp.i]
    const e = sp.edit
    const ch = e.text ?? c.ch
    const fill = e.tint ?? (c.accent || (alt && sp.i % 2 === 1) ? col2 : col)
    const x = sp.x + (e.x ?? 0) * W, y = sp.y + (e.y ?? 0) * H
    const rot = sp.rot + (e.angle ?? 0) * Math.PI / 180
    const scale = sp.sc * (e.size ?? 1)
    const px = size * (e.fontSize ?? 1)
    ctx.save()
    ctx.globalAlpha *= e.alpha ?? 1
    if (art) drawArtChar(ctx, ch, art, x, y, px, fill, stroke, sw, rot, scale, sp.sx, 11 + sp.i)
    else drawChar(ctx, ch, x, y, px, fill, stroke, sw, rot, scale, sp.sx)
    ctx.restore()
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 后半圈：抠像片段上画到人物「后面」（只落在透明处），没抠像就照常画但压暗一点
  for (const sp of spots.filter((s) => s.back)) {
    ctx.save()
    if (occlude) ctx.globalCompositeOperation = 'destination-over'
    else ctx.globalAlpha *= 0.7
    paint(sp)
    ctx.restore()
  }
  for (const sp of spots.filter((s) => !s.back)) paint(sp)
  ctx.restore()
}

// ── fx-popout-frame ───────────────────────────────────────────────────

function popoutFrame(work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, item: FxItem, v: MotionValues): void {
  const W = work.width
  const H = work.height
  const Smin = Math.min(W, H)
  const k = Smin / 1080
  const t = Math.max(0, item.time ?? 0)
  const kind = strParam(v, 'frame', 'polaroid')
  const isCircle = kind === 'circle'
  const iw = numParam(v, 'w', 0.72) * W
  const ih = isCircle ? iw : numParam(v, 'h', 0.5) * H
  const b = numParam(v, 'border', 26) * k
  const extra = kind === 'polaroid' ? numParam(v, 'bottomExtra', 110) * k : 0
  const rad = kind === 'round' ? numParam(v, 'radius', 36) * k : 0
  let fx = numParam(v, 'x', 0.5) * W
  let fy = numParam(v, 'y', 0.56) * H
  let fs = 1
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.4))
  const enter = strParam(v, 'enter', 'pop')
  if (enter === 'pop') fs = lerp(0.55, 1, easeOutBack(t / inSec))
  else if (enter === 'drop') fy = lerp(-ih, fy, easeOutBounce(t / inSec))
  const tilt = (numParam(v, 'tilt', 0) * Math.PI) / 180
  // 框的局部坐标：原点在窗口中心，未旋转；M 把局部坐标变到画布
  const M = new DOMMatrix().translateSelf(fx, fy).rotateSelf((tilt * 180) / Math.PI).scaleSelf(fs, fs)
  const local = (build: (p: Path2D) => void): Path2D => {
    const p = new Path2D()
    build(p)
    const out = new Path2D()
    out.addPath(p, M)
    return out
  }
  const inner = local((p) => {
    if (isCircle) p.arc(0, 0, iw / 2, 0, Math.PI * 2)
    else rrPath(-iw / 2, -ih / 2, iw, ih, rad, p)
  })
  const outer = local((p) => {
    if (isCircle) p.arc(0, 0, iw / 2 + b, 0, Math.PI * 2)
    else rrPath(-iw / 2 - b, -ih / 2 - b, iw + b * 2, ih + b * 2 + extra, rad ? rad + b : 0, p)
  })
  // 1) 人物只保留「允许出框」的区域
  const popout = strParam(v, 'popout', 'top')
  const huge = Math.max(W, H) * 4
  const allowed = local((p) => {
    if (isCircle) p.arc(0, 0, iw / 2, 0, Math.PI * 2)
    else rrPath(-iw / 2, -ih / 2, iw, ih, rad, p)
    if (popout === 'top') p.rect(-huge, -huge, huge * 2, huge - (isCircle ? 0 : ih / 2))
    else if (popout === 'all') p.rect(-huge, -huge, huge * 2, huge + (isCircle ? 0 : ih / 2))
  })
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = '#000'
  ctx.fill(allowed, 'nonzero')
  ctx.restore()
  // 2) 从上往下依次「垫」到人物后面（destination-over：只画在透明处）：底边文字 → 边框 → 框里底色 → 投影 → 框外背景
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'destination-over'
  const caption = strParam(v, 'caption', '').trim()
  if (caption && !isCircle) {
    const cs = numParam(v, 'captionSize', 0.07) * Smin * fs
    const by = ih / 2 + (b + extra) / 2
    const pos = M.transformPoint(new DOMPoint(0, by))
    const chars = markup(caption)
    const step = cs * 1.02
    chars.forEach((c, j) =>
      drawChar(ctx, c.ch, pos.x + (j - (chars.length - 1) / 2) * step * Math.cos(tilt), pos.y + (j - (chars.length - 1) / 2) * step * Math.sin(tilt), cs, strParam(v, 'captionColor', '#e8336f'), '#ffffff', cs * 0.06, tilt)
    )
  }
  const ringPath = new Path2D()
  ringPath.addPath(outer)
  ringPath.addPath(inner)
  ctx.fillStyle = strParam(v, 'borderColor', '#ffffff')
  ctx.fill(ringPath, 'evenodd')
  if (strParam(v, 'inside', 'lower') === 'color') {
    ctx.fillStyle = strParam(v, 'insideColor', '#1d1630')
    ctx.fill(inner)
  }
  const shOp = clamp01(numParam(v, 'shadowOpacity', 0.55))
  if (shOp > 0.001) {
    const sx = numParam(v, 'shadowX', 16) * k
    const sy = numParam(v, 'shadowY', 18) * k
    const sh = new Path2D()
    sh.addPath(outer, new DOMMatrix().translateSelf(sx, sy))
    ctx.save()
    // 投影只落在框外（框里是透出去的照片，投影不该盖上去）
    const outside = new Path2D()
    outside.rect(0, 0, W, H)
    outside.addPath(outer)
    ctx.clip(outside, 'evenodd')
    ctx.globalAlpha = shOp
    ctx.fillStyle = strParam(v, 'shadowColor', '#3b1340')
    ctx.fill(sh)
    ctx.restore()
  }
  const outside = new Path2D()
  outside.rect(0, 0, W, H)
  outside.addPath(outer)
  fillBackground(ctx, strParam(v, 'bg', 'halftone'), strParam(v, 'bgColor', '#c86a9a'), strParam(v, 'bgColor2', '#a24a7a'), W, H, outside)
  ctx.restore()
}

// ── fx-device-frame ───────────────────────────────────────────────────

function deviceFrame(work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, item: FxItem, v: MotionValues, tools: ZenTools): void {
  const W = work.width
  const H = work.height
  const Smin = Math.min(W, H)
  const k = Smin / 1080
  const t = Math.max(0, item.time ?? 0)
  if (box.w < 2 || box.h < 2) return
  const snap = tools.snapshot('zen-device', work)
  if (!snap) return
  const device = strParam(v, 'device', 'phone')
  const aspect = box.w / box.h
  const scale = clamp(numParam(v, 'scale', 0.74), 0.1, 1.2)
  // 屏幕尺寸：按素材比例，整台机器（含边框 / 标题栏 / 宝丽来底边）放得进画面
  const chromeTop = device === 'browser' ? 0.075 : device === 'polaroid' ? 0.055 : device === 'phone' ? 0.045 : 0
  const chromeBottom = device === 'polaroid' ? 0.2 : device === 'phone' ? 0.045 : 0
  const side = device === 'phone' ? 0.045 : device === 'polaroid' ? 0.055 : 0
  let sw = Math.min((W * 0.92 * scale) / (1 + side * 2), (H * 0.9 * scale) / (1 / aspect + chromeTop + chromeBottom))
  let sh = sw / aspect
  const inSec = Math.max(0.05, numParam(v, 'inSec', 0.45))
  const enter = strParam(v, 'enter', 'pop')
  const u = clamp01(t / inSec)
  let ox = numParam(v, 'x', 0) * W
  let oy = numParam(v, 'y', 0) * H
  let es = 1
  let alpha = 1
  if (enter === 'pop') {
    es = lerp(0.6, 1, easeOutBack(u))
    alpha = clamp01(u * 3)
  } else if (enter === 'slide') {
    oy += (1 - easeOutCubic(u)) * H * 0.7
  } else if (enter === 'zoom') {
    // 从「铺满画面」缩成样机：屏幕从全幅尺寸插值到目标尺寸
    const full = Math.max(W / sw, H / sh)
    es = lerp(full, 1, easeOutCubic(u))
  }
  sw *= es
  sh *= es
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  const bg = strParam(v, 'bg', 'blur')
  if (bg === 'blur') {
    const cover = Math.max(W / box.w, H / box.h) * 1.08
    ctx.filter = `blur(${(numParam(v, 'bgBlur', 42) * k).toFixed(1)}px) brightness(${clamp01(numParam(v, 'bgDim', 0.55)).toFixed(3)})`
    ctx.drawImage(snap, box.x, box.y, box.w, box.h, W / 2 - (box.w * cover) / 2, H / 2 - (box.h * cover) / 2, box.w * cover, box.h * cover)
    ctx.filter = 'none'
  } else fillBackground(ctx, bg, strParam(v, 'bgColor', '#141b3f'), strParam(v, 'bgColor2', '#6676a6'), W, H)
  const body = strParam(v, 'bodyColor', '#111114')
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(W / 2 + ox, H / 2 + oy)
  ctx.rotate((numParam(v, 'tilt', 0) * Math.PI) / 180)
  const bw = sw * (1 + side * 2)
  const bh = sh + sw * (chromeTop + chromeBottom)
  const bx = -bw / 2
  const by = -bh / 2
  const screenX = -sw / 2
  const screenY = by + sw * chromeTop
  const outerR = device === 'phone' ? sw * 0.13 : device === 'browser' ? sw * 0.03 : device === 'card' ? sw * 0.05 : sw * 0.012
  const screenR = device === 'phone' ? sw * 0.1 : device === 'card' ? sw * 0.05 : device === 'browser' ? 0 : 0
  const outerPath = rrPath(bx, by, bw, bh, outerR)
  if (boolParam(v, 'shadow', true)) {
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = Smin * 0.05
    ctx.shadowOffsetY = Smin * 0.018
    ctx.fillStyle = device === 'polaroid' ? '#fbfaf7' : device === 'browser' ? '#f3f3f5' : device === 'card' ? '#000' : body
    ctx.fill(outerPath)
    ctx.restore()
  }
  if (device === 'phone') {
    ctx.fillStyle = body
    ctx.fill(outerPath)
    // 银色边框
    ctx.strokeStyle = 'rgba(210,214,222,0.85)'
    ctx.lineWidth = Math.max(1, sw * 0.008)
    ctx.stroke(rrPath(bx + ctx.lineWidth / 2, by + ctx.lineWidth / 2, bw - ctx.lineWidth, bh - ctx.lineWidth, outerR))
  } else if (device === 'browser') {
    ctx.fillStyle = '#f3f3f5'
    ctx.fill(outerPath)
    const barH = sw * chromeTop
    const dotR = barH * 0.13
      ;['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
        ctx.fillStyle = c
        ctx.beginPath()
        ctx.arc(bx + barH * 0.45 + i * dotR * 3.2, by + barH / 2, dotR, 0, Math.PI * 2)
        ctx.fill()
      })
    const pillW = bw * 0.5
    ctx.fillStyle = '#e2e3e8'
    ctx.fill(rrPath(-pillW / 2, by + barH * 0.24, pillW, barH * 0.52, barH * 0.26))
    const title = strParam(v, 'title', '').trim()
    if (title) {
      ctx.fillStyle = '#7a7d88'
      ctx.font = fontString({ family: 'sans', size: barH * 0.3, weight: 500 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, 0, by + barH / 2, pillW * 0.9)
    }
  } else if (device === 'polaroid') {
    ctx.fillStyle = '#fbfaf7'
    ctx.fill(outerPath)
  }
  // 屏幕
  ctx.save()
  ctx.clip(rrPath(screenX, screenY, sw, sh, screenR))
  ctx.drawImage(snap, box.x, box.y, box.w, box.h, screenX, screenY, sw, sh)
  ctx.restore()
  if (device === 'phone') {
    // 灵动岛
    ctx.fillStyle = body
    ctx.fill(rrPath(-sw * 0.14, screenY + sw * 0.025, sw * 0.28, sw * 0.07, sw * 0.035))
  } else if (device === 'card') {
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.lineWidth = Math.max(1, sw * 0.004)
    ctx.stroke(rrPath(screenX, screenY, sw, sh, screenR))
  }
  ctx.restore()
}

// ── 入口 ──────────────────────────────────────────────────────────────

/** work 阶段：按效果条顺序逐个改写本层画面 */
export function applyZenWork(work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, box: Box, effects: FxItem[], tools: ZenTools): void {
  for (const item of effects) {
    if (!ZEN_IDS.has(item.id)) continue
    const v = tools.values(item)
    ctx.save()
    try {
      if (item.id === 'fx-focus-frame') focusFrame(work, ctx, box, item, v, tools)
      else if (item.id === 'fx-orbit-text') orbitText(work, ctx, box, item, v)
      else if (item.id === 'fx-popout-frame') popoutFrame(work, ctx, item, v)
      else if (item.id === 'fx-device-frame') deviceFrame(work, ctx, box, item, v, tools)
    } finally {
      ctx.restore()
    }
  }
}

/** 面板缩略图 */
export function paintZenThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (!ZEN_IDS.has(id)) return false
  const g = ctx.createLinearGradient(0, 0, 0, height)
  g.addColorStop(0, '#334155')
  g.addColorStop(1, '#0f172a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)
  const cx = width / 2
  const cy = height / 2
  const s = Math.min(width, height)
  ctx.save()
  if (id === 'fx-focus-frame') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#64748b'
    ctx.fill(rrPath(cx - s * 0.36, cy - s * 0.24, s * 0.72, s * 0.48, s * 0.04))
    ctx.setLineDash([s * 0.06, s * 0.04])
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = Math.max(1, s * 0.025)
    ctx.stroke(rrPath(cx - s * 0.36, cy - s * 0.24, s * 0.72, s * 0.48, s * 0.04))
  } else if (id === 'fx-orbit-text') {
    ctx.fillStyle = '#94a3b8'
    ctx.beginPath()
    ctx.arc(cx, cy, s * 0.16, 0, Math.PI * 2)
    ctx.fill()
      ;['网', '感', '环', '绕', '字'].forEach((ch, i) => {
        const a = -Math.PI / 2 + (i / 5) * Math.PI * 2
        drawChar(ctx, ch, cx + Math.cos(a) * s * 0.32, cy + Math.sin(a) * s * 0.32, s * 0.16, i % 2 ? '#ffd23a' : '#ffffff', '#1b2a4a', s * 0.015, a + Math.PI / 2)
      })
  } else if (id === 'fx-popout-frame') {
    ctx.fillStyle = '#c86a9a'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(cx - s * 0.3, cy - s * 0.22, s * 0.6, s * 0.56)
    ctx.fillStyle = '#334155'
    ctx.fillRect(cx - s * 0.25, cy - s * 0.17, s * 0.5, s * 0.36)
    ctx.fillStyle = '#e2e8f0'
    ctx.beginPath()
    ctx.arc(cx, cy - s * 0.2, s * 0.12, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.fillStyle = '#111114'
    ctx.fill(rrPath(cx - s * 0.17, cy - s * 0.36, s * 0.34, s * 0.72, s * 0.05))
    ctx.fillStyle = '#64748b'
    ctx.fill(rrPath(cx - s * 0.15, cy - s * 0.34, s * 0.3, s * 0.68, s * 0.04))
  }
  ctx.restore()
  return true
}
