/**
 * 倾斜对照（蓝阶实验室 compare-01…20）共用：默认条目、参数表、卡面。
 */
import type { AdPreset } from '@kb/project-schema'
import { mixColor, P } from './motionLib/kit'
import { strParam, type MotionParamDef } from './motionParams'
import { write } from './fxAdKit'
import { commonParams, headerBar, itemsOf, stackText, type Item, type Scene } from './fxAdScene'

const TWO = '训练:教模型学会能力|推理:让模型回答问题'
export const COMPARE_ITEMS: string[] = [
  TWO, '芯片:负责计算|内存:负责喂数据', '传统数据中心:存储和检索|AI 工厂:生产 Token', '你看到的:一个回答|背后发生的:成千上万次计算',
  '算力需求:指数级增长|能源供给:需要提前建设', '一次提问:几百个 Token|一次训练:数万亿个 Token', '过去:数据中心存数据|现在:AI 工厂产出智能',
  '模型:提供通用能力|应用:定义具体任务|基础设施:组织大规模算力', '电力:输入|智能:输出', '模型:通用能力|应用:具体场景',
  '闭源模型:能力领先|开源模型:人人可改', 'GPU:并行计算|CPU:通用控制', 'AI 只是一个聊天软件|AI 是五层协作的产业',
  '芯片:算得快|网络:传得快|冷却:散得快', '训练:一次性大投入|推理:每天持续发生', '硬件:能源 · 芯片 · 机房|软件:模型 · 应用',
  '以前:软件跑在电脑上|现在:电脑为 AI 而建', '能源:供电|芯片:计算|模型:理解', '能用:跑通一个演示|好用:稳定服务很多人|离不开:变成基础设施',
  '语言模型:读写文字|生物模型:理解蛋白质|物理模型:模拟世界'
]
const TITLES = ['训练和推理', '芯片和内存', '数据中心变了', '一个回答的背后', '供需在拉扯', '数量级的差别', '它变成了什么',
  '三层各管什么', '从电力到智能', '模型与应用', '两条路线', '分工不同', '常见误区', '三个「快」', '两笔账', '一分为二',
  '角色互换', '轮到谁', '三个阶段', '不只是语言']

export function compareParams(p: AdPreset): MotionParamDef[] {
  const i = p.index
  const [lo, hi] = p.items ?? [2, 2]
  const extra: MotionParamDef[] = []
  if (i === 3) extra.push(P.num('flipAt', '翻面时刻', 1.5, 0.4, 4, 0.05, '秒', 'anim'))
  if (i === 4) extra.push(P.pick('heavy', '天平偏向', 'b', [['b', '第二项更重'], ['a', '第一项更重'], ['even', '持平']]))
  if (i === 6) extra.push(P.text('beforeTag', '前一张的标签', '之前'), P.text('afterTag', '后一张的标签', '之后'))
  if (i === 8) extra.push(P.text('arrowText', '箭头上的字', '转化'))
  if (i === 12) extra.push(P.text('wrongTag', '误区标签', '误区'), P.text('rightTag', '正解标签', '正解'))
  if (i === 13) extra.push(P.text('baseText', '底座上的字', 'AI 基础设施'))
  if (i === 16) extra.push(P.num('swapAt', '互换时刻', 1.6, 0.4, 4, 0.05, '秒', 'anim'))
  if (i === 17) extra.push(P.num('holdSec', '每张聚光停留', 1, 0.3, 3, 0.05, '秒', 'anim'))
  if (i === 19) extra.push(P.num('spinSec', '转一圈用时', 14, 4, 40, 0.5, '秒', 'anim'))
  return [
    P.text('title', '标题（留空 = 不要标题条）', TITLES[i]!),
    P.text('items', `对照项（名称:说明，用 | 分开，${lo === hi ? lo : `${lo}–${hi}`} 项）`, COMPARE_ITEMS[i]!),
    ...extra,
    ...commonParams({ yaw: i === 9 ? 26 : 22, pitch: i === 13 ? 4 : 8, multi: i !== 3 && i !== 15, enter: i === 3 ? 'zoom' : i === 9 ? 'fade' : 'flip' })
  ]
}

export type CmpCtx = { s: Scene; items: Item[]; n: number; top: number; bottom: number; cx: number; W: number; room: number }

export function cmpCtx(s: Scene, p: AdPreset): CmpCtx {
  const [lo, hi] = p.items ?? [2, 2]
  const raw = strParam(s.v, 'items', COMPARE_ITEMS[p.index]!)
  const items = itemsOf({ ...s.v, items: raw }, 'compare', lo, hi)
  const b = s.box
  const head = headerBar(s, strParam(s.v, 'title', TITLES[p.index]!))
  const top = b.y + head
  return { s, items, n: items.length, top, bottom: b.y + b.h, cx: b.x + b.w / 2, W: Math.min(b.w * 0.96, b.h * 2.4), room: b.y + b.h - top }
}

/** 对照卡卡面：可选标签胶囊 + 名称 + 说明 */
export function itemFace(s: Scene, it: Item, o: { tag?: string; tagColor?: string; dim?: number; size?: number; align?: 'left' | 'center' } = {}) {
  const sk = s.sk
  return (g: CanvasRenderingContext2D, w: number, h: number): void => {
    let top = 0
    if (o.tag) {
      const ph = Math.min(h * 0.16, w * 0.1)
      g.font = `700 ${ph * 0.6}px sans-serif`
      const pw = Math.min(w * 0.6, g.measureText(o.tag).width + ph * 1.4)
      g.fillStyle = o.tagColor ?? sk.accent
      g.fillRect(w * 0.07, h * 0.08, pw, ph)
      write(g, o.tag, w * 0.07 + pw / 2, h * 0.08 + ph / 2, ph * 0.6, pw * 0.86, sk.face, 700, 'center', sk.font)
      top = h * 0.08 + ph
    }
    stackText(g, w, h, sk, { title: it.name, note: it.note }, { align: o.align ?? 'center', size: o.size ?? 0.24, top, lines: 3, color: o.dim ? mixColor(sk.ink, sk.face, o.dim) : undefined })
  }
}
