/**
 * 层叠结构（蓝阶实验室 layer-01…20）共用：参数表、标题条、层板卡面、塔的排布。
 * 条目从底层写起：items 第一项是最底下那层。
 */
import { AD_DEFAULT_ITEMS, type AdPreset } from '@kb/project-schema'
import { clamp, mixColor, P } from './motionLib/kit'
import { boolParam, numParam, strParam, type MotionParamDef } from './motionParams'
import { write } from './fxAdKit'
import { card, commonParams, headerBar, itemsOf, pose, type Item, type Scene } from './fxAdScene'

/** 各款用的额外参数 */
const HOT_STATIC = new Set([0, 2, 4, 5, 8, 9, 10, 14, 15, 19])
const NUMBERED = new Set([0, 1, 2, 4, 5, 8, 9, 10, 12, 13, 14, 15, 16, 17, 18])

export function layerParams(p: AdPreset): MotionParamDef[] {
  const i = p.index
  const extra: MotionParamDef[] = []
  if (HOT_STATIC.has(i)) extra.push(P.num('hot', '高亮第几层（0 = 不高亮，从下往上数）', 0, 0, 6, 1))
  if (i === 18) extra.push(P.num('hot', '抽出第几层（从下往上数）', 3, 1, 6, 1))
  if (NUMBERED.has(i)) extra.push(P.flag('numbered', '显示层号', true))
  if (i === 1 || i === 16) extra.push(P.num('gapK', '层间距', i === 1 ? 0.6 : 0.45, 0.1, 1.4, 0.01))
  if (i === 7) extra.push(P.num('spinSec', '转一圈用时', 12, 4, 40, 0.5, '秒', 'anim'))
  if (i === 12) extra.push(P.num('holdSec', '每层高亮停留', 0.9, 0.3, 3, 0.05, '秒', 'anim'))
  if (i === 13) extra.push(P.num('pulseSec', '脉冲走一趟用时', 1.8, 0.6, 5, 0.05, '秒', 'anim'))
  if (i === 17) extra.push(P.num('closeSec', '合拢用时', 1.2, 0.3, 3, 0.05, '秒', 'anim'))
  if (i === 19) extra.push(P.text('leftHead', '左列标题', '硬件'), P.text('rightHead', '右列标题', '软件'), P.num('split', '左列放几层', 3, 1, 5, 1))
  return [
    P.text('title', '标题（留空 = 不要标题条）', 'AI 的五层蛋糕'),
    P.text('items', '各层（从底层写起，名称:说明，用 | 分开，3–6 层）', AD_DEFAULT_ITEMS.layer!),
    ...extra,
    ...commonParams({ yaw: i === 3 ? 40 : i === 7 ? 30 : 20, pitch: i === 8 ? -26 : i === 6 || i === 11 ? 6 : -16, multi: true, enter: i === 3 || i === 6 ? 'flip' : 'rise' })
  ]
}

export type LayerCtx = {
  s: Scene
  index: number
  items: Item[]
  n: number
  /** 堆叠区（标题条以下） */
  top: number
  bottom: number
  cx: number
  W: number
  numbered: boolean
  /** 高亮层下标（-1 = 不高亮） */
  hot: number
}

export function layerCtx(s: Scene, index: number): LayerCtx {
  const items = itemsOf(s.v, 'layer', 3, 6)
  const b = s.box
  const title = strParam(s.v, 'title', 'AI 的五层蛋糕')
  const head = title ? headerBar(s, title) : 0
  return {
    s, index, items, n: items.length,
    top: b.y + head, bottom: b.y + b.h,
    cx: b.x + b.w / 2,
    W: Math.min(b.w * 0.94, b.h * 1.55),
    numbered: boolParam(s.v, 'numbered', true),
    hot: Math.round(numParam(s.v, 'hot', index === 18 ? 3 : 0)) - 1
  }
}

/** 层板卡面：层号 · 名称 · 说明 */
export function slabFace(L: LayerCtx, it: Item, k: number, lit: number) {
  const sk = L.s.sk
  return (g: CanvasRenderingContext2D, w: number, h: number): void => {
    let x = Math.min(w * 0.05, h * 0.4)
    if (L.numbered) {
      write(g, String(k + 1).padStart(2, '0'), x, h / 2, h * 0.36, h, lit > 0.5 ? sk.face : sk.accent, 800, 'left', 'num')
      x += h * 0.95
    }
    const nameW = it.note ? (w - x) * 0.56 : w - x - w * 0.05
    write(g, it.name, x, h * 0.52, h * 0.5 * sk.titleScale, nameW, lit > 0.5 ? sk.face : sk.ink, 800, 'left', sk.font)
    if (it.note) write(g, it.note, w - w * 0.04, h * 0.52, h * 0.27, (w - x) * 0.4, lit > 0.5 ? mixColor(sk.face, sk.accent2, 0.3) : sk.sub, 650, 'right', sk.font)
  }
}

/** 层板卡面颜色：高亮层用主色铺底 */
export const slabFill = (L: LayerCtx, lit: number): string => lit > 0.5 ? mixColor(L.s.sk.face, L.s.sk.accent, clamp(lit)) : L.s.sk.face

export type TowerSpec = {
  /** 第 k 层的宽度（占 W 的比例） */
  width: (k: number) => number
  /** 第 k 层的水平偏移（占 W 的比例，正数朝画面内侧） */
  shift?: (k: number) => number
  /** 层与层之间的空隙（占层高的比例） */
  gap: number
  /** 层板厚度倍数 */
  depth?: number
  yaw?: number
  /** 第 k 层的亮度 0..1 */
  lit?: (k: number) => number
  /** 第 k 层的额外竖直偏移（像素） */
  lift?: (k: number) => number
  /** 第 k 层绕画面法线转的角度（弧度） */
  roll?: (k: number) => number
  /** 第 k 层往前（朝镜头）挪多少像素 */
  z?: (k: number) => number
  /** 画哪几层（默认 L.items）；numFrom = 层号从几开始数 */
  items?: Item[]
  numFrom?: number
  /** 按几层算层高（两列并排时取多的那列，两边层高一致） */
  slots?: number
  /** 层板上不写说明（说明另画在注释卡上） */
  bare?: boolean
  /** 堆叠区横向中心（默认 L.cx） */
  cx?: number
  /** 塔的宽度基准（默认 L.W） */
  W?: number
}

/** 从下往上画一座塔，返回每层的中心和尺寸（给连线、注释用） */
export function tower(L: LayerCtx, t: TowerSpec): Array<{ x: number; y: number; w: number; h: number }> {
  const { s } = L
  const items = t.items ?? L.items
  const n = items.length
  const from = t.numFrom ?? 0
  const room = L.bottom - L.top
  const m = Math.max(n, t.slots ?? 0)
  const sh = room / (m + (m - 1) * t.gap + 0.45)
  const W = t.W ?? L.W
  const cx = t.cx ?? L.cx
  const out: Array<{ x: number; y: number; w: number; h: number }> = []
  for (let k = 0; k < n; k += 1) {
    const w = W * t.width(k)
    const x = cx + s.F * W * (t.shift?.(k) ?? 0)
    const y = L.bottom - sh * (0.5 + k * (1 + t.gap)) - (t.lift?.(k) ?? 0)
    out.push({ x, y, w, h: sh })
  }
  for (let k = 0; k < n; k += 1) {
    const r = out[k]!
    const lit = t.lit?.(k) ?? (k + from === L.hot ? 1 : 0)
    const it = items[k]!
    card(s, k + from + 1, pose(s, r.x, r.y, r.w, r.h, { depth: t.depth ?? 11, yaw: s.F * (t.yaw ?? 0.6), roll: t.roll?.(k) ?? 0, z: t.z?.(k) ?? 0 }),
      slabFace(L, t.bare ? { ...it, note: '' } : it, k + from, lit), { delay: 0.12 + (k + from) * s.stagger, face: slabFill(L, lit), lit })
  }
  return out
}
