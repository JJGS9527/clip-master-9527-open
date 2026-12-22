/**
 * 每个落点引用剪辑高手中一个可见片段的边界。两张图来自同一个工程窗口，
 * 只逐块揭开原有画面。没有工程数据时不绘制示意轨道或模拟缩略图。
 */
import { motionPicture } from '../motionImages'
import type { MotionAssetDef } from '../motion'
import type { MotionParamCond, MotionParamDef, MotionValues } from '../motionParams'

export const CURSOR_FLEET_ID = 'intro-cursor-fleet'

type C = CanvasRenderingContext2D
type When = MotionParamCond[]
type Pt = { x: number; y: number }
export type FleetClip = Pt & {
  id: string
  track: string
  kind: string
  w: number
  h: number
}
type Block = FleetClip & { key: number; at: number; together: FleetClip[] }

const cond = (key: string, ...is: (string | boolean)[]): When => [{ key, is }]
const range = (
  key: string, label: string, lo: number, hi: number, value: number,
  step = 1, unit = '', when?: When, group: 'anim' | 'look' = 'look'
): MotionParamDef => ({
  key, label, group, type: 'range', min: lo, max: hi, hardMin: lo, hardMax: hi, step, unit, default: value, when
})
const hue = (key: string, label: string, value: string, when?: When): MotionParamDef =>
  ({ key, label, group: 'look', type: 'color', default: value, when })
const choice = (key: string, label: string, pairs: string[][], when?: When): MotionParamDef =>
  ({ key, label, group: 'look', type: 'select', default: pairs[0][0], options: pairs.map(([value, name]) => ({ value, label: name })), when })
const toggle = (key: string, label: string, value: boolean, when?: When): MotionParamDef =>
  ({ key, label, group: 'look', type: 'toggle', default: value, when })
const ring = cond('click', true)
const trail = cond('trail', true)
const showPalette = cond('palette', 'mix')

const params: MotionParamDef[] = [
  { key: 'fleetBefore', label: '工程底图', type: 'image', group: 'image', default: '', hidden: true, material: false },
  { key: 'fleetAfter', label: '原工程画面', type: 'image', group: 'image', default: '', hidden: true, material: false },
  { key: 'fleetMap', label: '原片段位置', type: 'text', group: 'text', default: '', hidden: true },
  choice('layout', '叠加方式', [['project', '显示原工程'], ['arrows', '透明 · 只叠鼠标']]),
  range('count', '鼠标上限', 1, 64, 24),
  range('size', '鼠标尺寸', 10, 130, 37, 1, 'px'),
  range('pointerAngle', '鼠标朝向', -180, 180, -10, 1, '°'),
  range('border', '描边宽度', 0, 10, 3, 0.5, 'px'),
  { ...hue('edge', '描边与波纹色', '#ffffff'), whenAny: [{ key: 'border', not: [0] }, ...ring] },
  range('shadow', '鼠标投影', 0, 24, 7, 1, 'px'),
  choice('palette', '鼠标配色', [['mix', '四色交替'], ['solid', '统一颜色']]),
  hue('pointer', '统一指针色', '#fc555e', cond('palette', 'solid')),
  { ...hue('mint', '薄荷色', '#35edbf'), when: showPalette },
  { ...hue('gold', '琥珀色', '#ffbb4a'), when: showPalette },
  { ...hue('pink', '珊瑚色', '#ff657e'), when: showPalette },
  { ...hue('iris', '蓝紫色', '#928aff'), when: showPalette },
  toggle('trail', '飞行拖尾', true),
  range('trailLength', '拖尾长度', 1, 24, 9, 1, '%', trail),
  range('trailAlpha', '拖尾不透明度', 0, 100, 42, 1, '%', trail),
  toggle('click', '点击波纹', true),
  range('ringSize', '波纹半径', 10, 150, 35, 1, 'px', ring),
  range('ringWidth', '波纹线宽', 1, 12, 3, 1, 'px', ring),
  range('seed', '飞行变化', 1, 999, 37),
  { ...choice('order', '落点顺序', [['forward', '从左到右'], ['back', '从右到左'], ['middle', '中间散开'], ['random', '全屏交错']]), group: 'anim' },
  { ...choice('from', '飞入方向', [['edges', '四面飞入'], ['top', '从上方'], ['below', '从下方'], ['center', '从中心']]), group: 'anim' },
  range('delay', '开始延迟', 0, 35, 0, 0.5, '%', undefined, 'anim'),
  range('hold', '结尾定格', 0, 30, 4, 0.5, '%', undefined, 'anim'),
  range('flight', '首批飞入用时', 4, 32, 12, 0.5, '%', undefined, 'anim'),
  range('stagger', '落点错开时长', 15, 66, 64, 1, '%', undefined, 'anim'),
  range('bend', '飞行弧度', -1, 1, 0.42, 0.01, '', undefined, 'anim'),
  range('zoom', '跟拍推近幅度', 0, 240, 101, 1, '%', undefined, 'anim'),
  range('grow', '片段展开用时', 1, 18, 4, 0.5, '%', cond('layout', 'project'), 'anim'),
  { ...choice('finish', '鼠标收尾', [['leave', '飞出画面'], ['stay', '停在落点'], ['fade', '原地淡出']]), group: 'anim' },
  range('departure', '退场用时', 2, 25, 14, 0.5, '%', cond('finish', 'leave', 'fade'), 'anim')
]
const fields = new Map(params.map((p) => [p.key, p]))
const clamp = (v: number, min = 0, max = 1): number => Math.min(max, Math.max(min, v))
const smooth = (v: number): number => {
  const p = clamp(v)
  return p * p * (3 - 2 * p)
}
const fast = (v: number): number => 1 - (1 - clamp(v)) ** 3
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
// 可跳帧。按索引取伪随机数，改变位置、色彩或视窗分辨率不会重排剪点。
function noise(seed: number, n: number): number {
  let z = Math.imul(seed ^ n, 0x45d9f3b)
  z = Math.imul(z ^ (z >>> 16), 0x45d9f3b)
  return ((z ^ (z >>> 16)) >>> 0) / 4294967296
}
function read(values: MotionValues) {
  const num = (k: string): number => {
    const spec = fields.get(k)!
    const v = Number(values[k] ?? spec.default)
    return Number.isFinite(v) ? clamp(v, spec.min, spec.max) : Number(spec.default)
  }
  const str = (k: string): string => String(values[k] || fields.get(k)!.default)
  const yes = (k: string): boolean => Boolean(values[k] ?? fields.get(k)!.default)
  return { num, str, yes }
}

function flight(a: Pt, b: Pt, progress: number, bend: number): Pt {
  const t = smooth(progress)
  const k = 0.82 * t * (1 - t) * bend
  return { x: mix(a.x, b.x, t) - (b.y - a.y) * k, y: mix(a.y, b.y, t) + (b.x - a.x) * k }
}

function pointer(c: C, pos: Pt, size: number, angle: number, color: string, edge: string, border: number, shadow: number): void {
  c.save()
  c.translate(pos.x, pos.y)
  c.rotate(angle)
  c.scale(size, size)
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(0.82, 0.58)
  c.lineTo(0.46, 0.64)
  c.lineTo(0.66, 1.01)
  c.lineTo(0.43, 1.11)
  c.lineTo(0.24, 0.73)
  c.lineTo(0.015, 0.97)
  c.closePath()
  c.lineJoin = 'round'
  c.shadowColor = 'rgba(0,0,0,.65)'
  c.shadowBlur = shadow
  c.shadowOffsetY = shadow * 0.48
  c.fillStyle = color
  c.fill()
  c.shadowColor = 'transparent'
  if (border > 0) {
    c.strokeStyle = edge
    c.lineWidth = border / size
    c.stroke()
  }
  c.restore()
}

function clipRects(raw: unknown): FleetClip[] {
  if (!raw || typeof raw !== 'string') return []
  try {
    const list: FleetClip[] = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    return list.filter(b => b && typeof b.id === 'string' && typeof b.track === 'string' &&
      [b.x, b.y, b.w, b.h].every(Number.isFinite) && b.x >= 0 && b.y >= 0 && b.w > 0 && b.h > 0 &&
      b.x + b.w <= 1.00001 && b.y + b.h <= 1.00001)
  } catch {
    return []
  }
}

/** 归一化的工程坐标和动画时间。相邻的窄字幕成组显现，每组首句是点击目标。 */
export function cursorFleetPlan(values: MotionValues = {}): Block[][] {
  const { num, str } = read(values)
  const seed = Math.round(num('seed'))
  const count = Math.round(num('count'))
  const order = str('order')
  const sorted: Block[] = []
  const clips = clipRects(values.fleetMap).sort((a, b) => a.track.localeCompare(b.track) || a.x - b.x)
  for (const clip of clips) {
    const last = sorted[sorted.length - 1]
    const prev = last?.together.at(-1) ?? last
    if (clip.kind === 'subtitle' && last && last.kind === clip.kind && last.track === clip.track &&
        clip.x + clip.w - last.x < 0.052 && clip.x - prev.x - prev.w < 0.006) {
      last.together.push(clip)
      continue
    }
    const key = sorted.length
    const p = clip.x + Math.min(clip.w / 2, 0.01)
    const rank = order === 'middle' ? Math.abs(2 * p - 1) : order === 'back' ? 1 - p : p
    const variation = noise(seed, key + 18)
    const at = order === 'random' ? variation : rank + (variation - 0.5) * 0.31
    sorted.push({ ...clip, key, at, together: [] })
  }
  sorted.sort((a, b) => a.at - b.at || a.key - b.key)
  const batches: Block[][] = []
  const first = num('flight') / 100
  const period = Math.min(num('stagger') / 100, 0.81 - first)
  sorted.forEach((b, i) => {
    b.at = first + period * i / Math.max(1, sorted.length - 1)
    const owner = i % count
    if (!batches[owner]) batches[owner] = []
    batches[owner].push(b)
  })
  return batches
}

export function drawCursorFleet(c: C, progress: number, w: number, h: number, values: MotionValues = {}): void {
  if (!(w > 0 && h > 0)) return
  const { num, str, yes } = read(values)
  const plate = motionPicture(str('fleetAfter'))
  const before = motionPicture(str('fleetBefore'))
  const plan = cursorFleetPlan(values)
  if (!plan.length || !plate || !before || plate.width <= 0 || plate.height <= 0) return
  const delay = num('delay') / 100
  const t = Math.min(1, (clamp(progress) - delay) / (1 - delay - num('hold') / 100))
  const u = Math.min(w, h) / 1080
  const colors = [str('mint'), str('gold'), str('pink'), str('iris')]
  const clips = plan.flat()
  const total = clips.length
  const start = num('flight') / 100
  const end = Math.max(...plan.map((p) => p[p.length - 1].at))
  const scan = clamp((t - start) / Math.max(end - start, 0.01))
  const phase = str('order') === 'back' ? 1 - scan : scan
  const camera = str('order') === 'forward' || str('order') === 'back' ? phase : 0.5
  const seed = Math.round(num('seed'))
  const sw = plate.width, sh = plate.height
  const scale = Math.min(w / sw, h / sh)
  const extent = clips.reduce((p, b) => ({ top: Math.min(p.top, b.y), bottom: Math.max(p.bottom, b.y + b.h) }), { top: 1, bottom: 0 })
  const approach = smooth((t - 0.13) / 0.22) * (1 - smooth((t - 0.59) / 0.28))
  const zoom = 1 + num('zoom') / 100 * approach
  const z = scale * zoom
  // 先看到完整窗口，再沿原轨道跟拍。焦点钳在图内，横竖切换时不拉伸 UI。
  const pan = (view: number, size: number, focus: number): number => {
    // 竖屏里放宽窗口时，将剪点保持在阅读区，避免底部波形被切断。
    const target = view / 2 - size * focus
    if (size >= view) return clamp(target, view - size, 0)
    return mix((view - size) / 2, clamp(target, 0, view - size), clamp(zoom - 1))
  }
  const ox = pan(w, sw * z, 0.16 + 0.68 * camera)
  const oy = pan(h, sh * z, (extent.top + extent.bottom) / 2)
  const anchor = (b: Block): Pt => ({
    x: b.x * sw + Math.min(0.36 * b.w * sw, sh * 0.009), y: (b.y + 0.5 * b.h) * sh
  })
  const scene = (pt: Pt): Pt => ({ x: ox + pt.x * z, y: oy + pt.y * z })
  c.save()
  if (str('layout') !== 'arrows') {
    c.save()
    c.translate(ox, oy)
    c.scale(z, z)
    const reveal = num('grow') / 100
    if (t < end + reveal) {
      c.drawImage(before.image, 0, 0, sw, sh)
      c.beginPath()
      for (const block of clips) {
        const age = t - block.at
        if (age < 0) continue
        const open = 0.07 + fast(age / reveal) * 0.93
        const mark = (b: FleetClip): void => c.rect(b.x * sw - 1, b.y * sh - 1, (b.w * sw + 2) * open, b.h * sh + 2)
        mark(block)
        block.together.forEach(mark)
      }
      c.clip()
    }
    c.drawImage(plate.image, 0, 0, sw, sh)
    c.restore()
  }
  if (yes('click')) for (const block of clips) {
    const age = t - block.at
    if (age < 0 || age >= 0.037) continue
    const pos = scene(anchor(block))
    const p = age / 0.037
    c.save()
    c.globalAlpha *= (1 - p) ** 1.3
    c.strokeStyle = str('edge')
    c.lineWidth = num('ringWidth') * u
    c.beginPath()
    c.arc(pos.x, pos.y, (0.22 + fast(p) * 0.78) * num('ringSize') * u, 0, Math.PI * 2)
    c.stroke()
    c.restore()
  }
  const edgePoint = (i: number, dir: string): Pt => {
    const a = noise(seed, i + 1129)
    const pad = num('size') * u * 1.6
    if (dir === 'center') return { x: w / 2, y: h / 2 }
    const side = dir === 'top' ? 0 : dir === 'below' ? 2 : i % 4
    if (side % 2 === 0) return { x: w * a, y: side ? h + pad : -pad }
    return { x: side === 1 ? w + pad : -pad, y: a * h }
  }
  const outMode = str('finish')
  const leave = 1 - num('departure') / 100
  plan.forEach((seq, i) => {
    const phaseOffset = noise(seed, 117 * i + total)
    const color = str('palette') === 'solid' ? str('pointer') : colors[(i + 1) % 4]
    const first = seq[0].at
    const born = Math.min(first - 0.02, (first - start) * 0.5)
    if (t < born) return
    const target = seq.findIndex((b) => t < b.at)
    const last = target === -1 ? seq.length - 1 : target - 1
    const prior = last < 0 ? null : seq[last]
    const age = prior ? t - prior.at : 1
    const a = prior ? scene(anchor(prior)) : edgePoint(i, str('from'))
    let b = target < 0 ? a : scene(anchor(seq[target]))
    const arrive = target < 0 ? 1 : seq[target].at
    const begin = prior ? prior.at + Math.min(0.026, (arrive - prior.at) * 0.29) : born
    let alpha = smooth((t - born) / 0.025)
    let q = clamp((t - begin) / Math.max(0.001, arrive - begin))
    if (target < 0 && outMode !== 'stay') {
      const exit = Math.min(0.968, Math.max(leave, end + 0.012) + phaseOffset * (1 - leave) * 0.26)
      q = clamp((t - exit) / (1 - exit))
      b = outMode === 'leave' ? edgePoint(i + 19, 'edges') : a
      alpha *= 1 - smooth(q)
    }
    const bend = (phaseOffset * 1.5 + 0.25) * (i % 2 ? -1 : 1) * num('bend')
    const pos = flight(a, b, q, bend)
    const pulse = age < 0.048 ? Math.sin(Math.PI * age / 0.048) : 0
    const size = u * num('size') * (0.86 + 0.29 * phaseOffset) * (1 - 0.235 * pulse)
    c.save()
    c.globalAlpha *= alpha
    if (yes('trail') && q > 0 && q < 1 && (a.x !== b.x || a.y !== b.y)) {
      const span = num('trailLength') / 100
      const root = flight(a, b, q - span, bend)
      const grad = c.createLinearGradient(root.x, root.y, pos.x, pos.y)
      grad.addColorStop(0, 'transparent')
      grad.addColorStop(1, color)
      c.save()
      c.globalAlpha *= num('trailAlpha') / 100
      c.strokeStyle = grad
      c.lineCap = 'round'
      c.lineWidth = size * 0.145
      c.beginPath()
      c.moveTo(root.x, root.y)
      for (let j = 1; j <= 6; j++) {
        const pt = flight(a, b, q - span * (1 - j / 6), bend)
        c.lineTo(pt.x, pt.y)
      }
      c.stroke()
      c.restore()
    }
    const angle = (num('pointerAngle') + (phaseOffset - 0.5) * 17 + 8 * pulse) * Math.PI / 180
    pointer(c, pos, size, angle, color, str('edge'), num('border') * u, num('shadow') * u)
    c.restore()
  })
  c.restore()
}

export const CURSOR_FLEET: MotionAssetDef = {
  id: CURSOR_FLEET_ID, name: '鼠标集群片头', category: 'title', durationFrames: 180,
  animated: true, transparent: true, ownsText: true, ownParams: params,
  note: '在已打开的工程里点「鼠标片头」生成。显示保存时可见的真实轨道，原剪辑保持不变。',
  draw: drawCursorFleet
}


