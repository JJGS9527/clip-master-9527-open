/**
 * 立体数据（蓝阶实验室 data-01…20）共用：默认数据、参数表、数字格式、图表画在卡面上的小工具。
 * 默认数据只是示例，编排时换成有出处的数字。
 */
import type { AdPreset } from '@kb/project-schema'
import { clamp, E, fam, P } from './motionLib/kit'
import { boolParam, numParam, strParam, type MotionParamDef } from './motionParams'
import { fmtValue } from './fxAdKit'
import { card, commonParams, headerBar, itemsOf, pose, shown, type Item, type Scene } from './fxAdScene'

type Def = { items: string; title: string; unit?: string }
export const DATA_DEFS: Def[] = [
  { items: '全年增长:86', title: '一个关键数字', unit: '%' },
  { items: '第一季:32|第二季:45|第三季:61|第四季:78', title: '季度变化' },
  { items: '方案 A:72|方案 B:48|方案 C:35', title: '三种方案' },
  { items: '完成度:68', title: '进度' },
  { items: '1月:12|2月:18|3月:15|4月:26|5月:31|6月:44', title: '半年趋势' },
  { items: '以前:12|现在:96', title: '前后对比' },
  { items: 'A:92|B:85|C:77|D:64', title: '排行' },
  { items: '占比:42', title: '占了多少' },
  { items: '利用率:76', title: '负载' },
  { items: '用户:1200|订单:860|留存:64|评分:4.8', title: '核心指标' },
  { items: '能源:20|芯片:30|基础设施:25|模型:15|应用:10', title: '构成' },
  { items: '周一:20|周二:28|周三:25|周四:36|周五:42|周六:50|周日:58', title: '一周走势' },
  { items: '增长:240', title: '增长了多少', unit: '%' },
  { items: '总数:2048', title: '累计' },
  { items: 'A:80|B:45|C:30|D:18', title: '体量对比' },
  { items: '训练:55|推理:30|存储:15', title: '用在哪里' },
  { items: '指标 A:92|指标 B:78|指标 C:66|指标 D:51', title: '逐项数值' },
  { items: '速度:80|成本:60|质量:90|稳定:70|易用:75', title: '五项能力' },
  { items: '一季:30|二季:42|三季:55|四季:61|五季:74', title: '规模与增速' },
  { items: '2021:12|2022:20|2023:35|2024:58|2025:80', title: '逐年变化' }
]

/** 多项、可以高亮其中一项的图 */
const HI = new Set([1, 2, 4, 5, 6, 9, 10, 11, 14, 15, 16, 18, 19])

export function dataParams(p: AdPreset): MotionParamDef[] {
  const d = DATA_DEFS[p.index]!
  const [lo, hi] = p.items ?? [1, 1]
  return [
    P.text('title', '标题（留空 = 不要标题条）', d.title),
    P.text('items', p.percent ? `数据（名称:0–100 的百分比，用 | 分开，${lo === hi ? lo : `${lo}–${hi}`} 项）` : `数据（名称:数值，用 | 分开，${lo === hi ? lo : `${lo}–${hi}`} 项）`, d.items),
    ...(p.percent ? [] : [P.text('unit', '数值单位', d.unit ?? '')]),
    P.text('note', '数据来源 / 备注（留空不显示）', '示例数据'),
    ...(p.index === 4 ? [] : [P.flag('countUp', '数字滚动出现', true)]),
    P.num('growSec', '图形生长用时', 1.2, 0.2, 3, 0.05, '秒', 'anim'),
    ...(HI.has(p.index) ? [P.pick('hiMode', '高亮哪一项', 'max', [['max', '最大的一项'], ['last', '最后一项'], ['first', '第一项'], ['none', '不高亮']])] : []),
    ...commonParams({ yaw: 18, pitch: p.index === 6 || p.index === 1 ? -10 : 8, multi: [1, 5, 6, 9, 13].includes(p.index), enter: p.index === 1 || p.index === 6 ? 'rise' : 'flip' })
  ]
}

export type DataCtx = {
  s: Scene
  items: Item[]
  n: number
  top: number
  bottom: number
  room: number
  cx: number
  W: number
  unit: string
  note: string
  /** 生长进度 0..1 */
  grow: (delay?: number) => number
  /** 数字滚动进度 0..1 */
  roll: (delay?: number) => number
  /** 高亮的下标（-1 = 不高亮） */
  hi: number
  max: number
}

export function dataCtx(s: Scene, p: AdPreset): DataCtx {
  const d = DATA_DEFS[p.index]!
  const [lo, hi] = p.items ?? [1, 1]
  const items = itemsOf({ ...s.v, items: strParam(s.v, 'items', d.items) }, 'data', lo, hi).map((it) => ({ ...it, value: Math.max(0, it.value ?? 0) }))
  const b = s.box
  const head = headerBar(s, strParam(s.v, 'title', d.title))
  const top = b.y + head
  const growSec = Math.max(0.1, numParam(s.v, 'growSec', 1.2))
  const countUp = boolParam(s.v, 'countUp', true)
  const values = items.map((it) => it.value ?? 0)
  const max = Math.max(1e-6, ...values)
  const mode = HI.has(p.index) ? strParam(s.v, 'hiMode', 'max') : 'none'
  const hiIdx = mode === 'max' ? values.indexOf(Math.max(...values)) : mode === 'last' ? items.length - 1 : mode === 'first' ? 0 : -1
  return {
    s, items, n: items.length, top, bottom: b.y + b.h, room: b.y + b.h - top, cx: b.x + b.w / 2, W: Math.min(b.w * 0.96, b.h * 2.4),
    unit: p.percent ? '%' : strParam(s.v, 'unit', d.unit ?? ''),
    note: strParam(s.v, 'note', '示例数据'),
    grow: (delay = 0.35) => E.out3(clamp((s.T - delay) / growSec)),
    roll: (delay = 0.35) => (countUp ? E.out3(clamp((s.T - delay) / growSec)) : 1),
    hi: hiIdx,
    max
  }
}

/** 数值文案：原文里的小数位 + 单位 */
export function valueText(D: DataCtx, it: Item, k: number): string {
  return fmtValue(it.note || String(it.value ?? 0), k) + D.unit
}

/** 卡面底部的出处小字 */
export function sourceLine(g: CanvasRenderingContext2D, D: DataCtx, w: number, h: number, size: number): void {
  if (!D.note) return
  g.font = `500 ${size}px ${fam(D.s.sk.font)}`
  g.fillStyle = D.s.sk.sub
  g.textAlign = 'right'
  g.textBaseline = 'middle'
  g.fillText(D.note, w * 0.96, h - size * 1.1, w * 0.6)
}

/** 一张铺满构图区的图表卡，图表在 inside 里画 */
export function chartCard(D: DataCtx, inside: (g: CanvasRenderingContext2D, w: number, h: number) => void, o: { w?: number; h?: number } = {}): void {
  const { s } = D
  const W = D.W * (o.w ?? 0.96)
  const H = Math.min(D.room * (o.h ?? 0.96), W * 0.66)
  card(s, 0, pose(s, D.cx, D.top + D.room / 2, W, H), (g, w, h) => {
    inside(g, w, h)
    sourceLine(g, D, w, h, Math.max(8, h * 0.045))
  }, { delay: 0.05 })
}


/** 卡面放不下出处时：画在构图区右上角（标题条下面） */
export function sourceScreen(D: DataCtx): void {
  if (!D.note) return
  const { s } = D
  const a = shown(s, 0.4)
  if (a <= 0.01) return
  const size = Math.max(9, s.S * 0.022)
  const c = s.c
  c.save()
  c.globalAlpha *= a
  c.font = `500 ${size}px ${fam(s.sk.font)}`
  c.fillStyle = s.sk.sub
  c.textAlign = 'right'
  c.textBaseline = 'top'
  c.fillText(D.note, s.box.x + s.box.w - size * 0.4, D.top - size * 0.2, s.box.w * 0.6)
  c.restore()
}