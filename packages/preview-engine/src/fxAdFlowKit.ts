/**
 * 依赖接力（蓝阶实验室 flow-01…20）共用：默认条目、参数表、卡面、连线。
 */
import type { AdPreset } from '@kb/project-schema'
import { clamp, P, rgba } from './motionLib/kit'
import { boolParam, numParam, strParam, type MotionParamDef } from './motionParams'
import { commonParams, headerBar, itemsOf, shown, stackText, type Item, type Scene } from './fxAdScene'

const F4 = '电力:持续供能|芯片:并行计算|模型:理解生成|应用:交付结果'
const F5 = '电力:持续供能|芯片:并行计算|机房:协同调度|模型:理解生成|应用:交付结果'
const TRAIN = '收集数据:清洗与标注|训练:学会规律|评估:检查效果|部署:上线推理|反馈:继续改进'
const REQ = '用户提问:输入一句话|切成 Token:编码|GPU 推理:逐词生成|返回回答:显示在屏幕上'
const AGENT = '理解目标:读懂需求|规划步骤:拆成任务|调用工具:搜索 / 写代码|检查结果:不行就重来'
export const FLOW_ITEMS: string[] = [
  F4, TRAIN, F5 + '|用户:提出需求', REQ, AGENT,
  '能源|芯片|基础设施|模型', '医疗:读片辅助|金融:风险分析|法律:合同审阅|自动驾驶:感知决策', '2012:深度学习突破|2017:Transformer|2022:ChatGPT|2025:智能体', F5, TRAIN,
  'HBM 内存:喂数据|NVLink:互连|液冷:散热|电源:供电', '收集数据|训练模型|发布权重|用户提问|模型推理|返回答案', '海量数据:万亿 Token|训练:数月算力|模型:千亿参数', F4, REQ,
  TRAIN, F5, '电力|芯片|网络|存储|模型|应用', F5, AGENT
]
const TITLES = ['一次计算的接力', '模型是怎么来的', '从电力到用户', '一个问题的旅程', '智能体怎么干活', '都为应用服务', '一个模型，多种用途', 'AI 的几个节点', '源源不断', '训练五步',
  '围着 GPU 转', '训练和推理两条线', '越往下越少', '依次点亮', '一条光路', '一步比一步近', '一条弧线', '彼此相连', '需求一路往下传', '最后回到起点']

export function flowParams(p: AdPreset): MotionParamDef[] {
  const i = p.index
  const [lo, hi] = p.items ?? [3, 5]
  const extra: MotionParamDef[] = []
  if (i === 5 || i === 10) extra.push(P.text('center', '中心卡文字', i === 5 ? 'AI 应用' : 'GPU'))
  if (i === 6) extra.push(P.text('source', '源头卡文字', '基础模型'))
  if (i === 8) extra.push(P.num('beltSec', '传送一格用时', 1.6, 0.4, 6, 0.05, '秒', 'anim'))
  if (i === 11) extra.push(P.text('laneA', '上面一条的名字', '训练'), P.text('laneB', '下面一条的名字', '推理'))
  if (i === 12) extra.push(P.text('outcome', '漏斗出口文字', '一个回答'))
  if (i === 13) extra.push(P.num('holdSec', '每张点亮停留', 0.8, 0.2, 3, 0.05, '秒', 'anim'))
  if (i === 14) extra.push(P.num('beamSec', '光束走完用时', 1.6, 0.3, 5, 0.05, '秒', 'anim'))
  if (i === 10) extra.push(P.num('spinSec', '绕一圈用时', 16, 4, 40, 0.5, '秒', 'anim'))
  if (i !== 7 && i !== 6 && i !== 12) extra.push(P.flag('numbered', '显示序号', i !== 5 && i !== 10 && i !== 17))
  extra.push(P.num('dotSec', '流动光点一趟用时', 2.2, 0.5, 6, 0.05, '秒', 'anim'))
  return [
    P.text('title', '标题（留空 = 不要标题条）', TITLES[i]!),
    P.text('items', `步骤（名称:说明，用 | 分开，${lo}–${hi} 项）`, FLOW_ITEMS[i]!),
    ...extra,
    ...commonParams({ yaw: i === 15 ? 30 : 18, pitch: i === 9 ? 30 : 8, multi: true, enter: i === 9 ? 'unfold' : i === 3 || i === 18 ? 'rise' : 'flip' })
  ]
}

export type FlowCtx = { s: Scene; items: Item[]; n: number; top: number; bottom: number; room: number; cx: number; W: number; numbered: boolean }

export function flowCtx(s: Scene, p: AdPreset): FlowCtx {
  const [lo, hi] = p.items ?? [3, 5]
  const items = itemsOf({ ...s.v, items: strParam(s.v, 'items', FLOW_ITEMS[p.index]!) }, 'flow', lo, hi)
  const b = s.box
  const head = headerBar(s, strParam(s.v, 'title', TITLES[p.index]!))
  const top = b.y + head
  const dflt = p.index !== 5 && p.index !== 6 && p.index !== 10 && p.index !== 17
  return { s, items, n: items.length, top, bottom: b.y + b.h, room: b.y + b.h - top, cx: b.x + b.w / 2, W: Math.min(b.w * 0.98, b.h * 2.6), numbered: p.index !== 7 && p.index !== 6 && p.index !== 12 && boolParam(s.v, 'numbered', dflt) }
}

/** 步骤卡卡面：序号（眉题位置）+ 名称 + 说明 */
export function stepFace(F: FlowCtx, it: Item, k: number, o: { lit?: number; size?: number; align?: 'left' | 'center' } = {}) {
  const sk = F.s.sk
  return (g: CanvasRenderingContext2D, w: number, h: number): void => {
    stackText(g, w, h, sk, { kicker: F.numbered ? String(k + 1).padStart(2, '0') : undefined, title: it.name, note: it.note },
      { align: o.align ?? 'center', size: o.size ?? 0.26, lines: 2, color: (o.lit ?? 0) > 0.5 ? sk.accent : undefined })
  }
}

/** 流动光点在一条线上走到哪了（0..1，循环） */
export const dotAt = (s: Scene, phase = 0): number => ((s.t / Math.max(0.2, numParam(s.v, 'dotSec', 2.2)) + phase) % 1 + 1) % 1

/** 两点之间的连线（带箭头；dot ≥ 0 时画一个流动光点；bend 让线往旁边弯） */
export function link(s: Scene, x0: number, y0: number, x1: number, y1: number, delay: number,
  o: { dot?: number; bend?: number; dashed?: boolean; head?: boolean; width?: number } = {}): void {
  const a = shown(s, delay)
  if (a <= 0.01) return
  const c = s.c
  const mx = (x0 + x1) / 2 + (o.bend ?? 0) * -(y1 - y0)
  const my = (y0 + y1) / 2 + (o.bend ?? 0) * (x1 - x0)
  const grow = clamp((s.T - delay) / 0.45)
  const at = (q: number): [number, number] => {
    const u = 1 - q
    return [u * u * x0 + 2 * u * q * mx + q * q * x1, u * u * y0 + 2 * u * q * my + q * q * y1]
  }
  c.save()
  c.globalAlpha *= a
  c.strokeStyle = rgba(s.sk.accent, 0.8)
  c.lineWidth = Math.max(1.5, s.S * 0.0045 * (o.width ?? 1))
  c.lineCap = 'round'
  if (o.dashed) c.setLineDash([s.S * 0.012, s.S * 0.008])
  c.beginPath()
  c.moveTo(x0, y0)
  for (let q = 1; q <= 16; q += 1) {
    const [x, y] = at((q / 16) * grow)
    c.lineTo(x, y)
  }
  c.stroke()
  c.setLineDash([])
  if (o.head !== false && grow > 0.9) {
    const [px, py] = at(0.92)
    const ang = Math.atan2(y1 - py, x1 - px)
    const d = s.S * 0.016
    c.fillStyle = s.sk.accent
    c.beginPath()
    c.moveTo(x1, y1)
    c.lineTo(x1 - Math.cos(ang - 0.5) * d, y1 - Math.sin(ang - 0.5) * d)
    c.lineTo(x1 - Math.cos(ang + 0.5) * d, y1 - Math.sin(ang + 0.5) * d)
    c.closePath()
    c.fill()
  }
  if ((o.dot ?? -1) >= 0 && grow >= 1) {
    const [x, y] = at(o.dot!)
    const r = s.S * 0.022
    const glow = c.createRadialGradient(x, y, 0, x, y, r)
    glow.addColorStop(0, rgba(s.sk.accent2, 1))
    glow.addColorStop(1, rgba(s.sk.accent2, 0))
    c.fillStyle = glow
    c.fillRect(x - r, y - r, r * 2, r * 2)
    c.fillStyle = s.sk.accent
    c.beginPath(); c.arc(x, y, r * 0.3, 0, Math.PI * 2); c.fill()
  }
  c.restore()
}

/** 一排卡的中心横坐标 */
export function rowXs(F: FlowCtx, n: number, width = F.W, gapK = 0.035): { xs: number[]; cw: number; gap: number } {
  const gap = width * gapK
  const cw = (width - gap * (n - 1)) / n
  return { xs: Array.from({ length: n }, (_, k) => F.cx - width / 2 + cw / 2 + k * (cw + gap)), cw, gap }
}

export type Pt = { x: number; y: number; w: number; h: number }

/** 一串卡按顺序接力：光点从第一张走到最后一张（loop = 最后一张再接回第一张） */
export function relay(F: FlowCtx, pts: Pt[], o: { loop?: boolean; bend?: number; vertical?: boolean } = {}): void {
  const { s } = F
  const segs = pts.length - (o.loop ? 0 : 1)
  const q = dotAt(s) * segs
  for (let k = 0; k < segs; k += 1) {
    const a = pts[k]!
    const b = pts[(k + 1) % pts.length]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const horiz = !o.vertical && Math.abs(dx) * 0.8 > Math.abs(dy)
    const ex = (r: Pt, sign: number): [number, number] => horiz ? [r.x + sign * Math.sign(dx) * r.w * 0.5, r.y] : [r.x, r.y + sign * Math.sign(dy || 1) * r.h * 0.5]
    const [x0, y0] = ex(a, 1)
    const [x1, y1] = ex(b, -1)
    link(s, x0, y0, x1, y1, 0.2 + (k + 1) * s.stagger, { dot: Math.floor(q) === k ? q - k : -1, bend: o.bend })
  }
}

