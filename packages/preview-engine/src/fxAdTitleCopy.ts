/**
 * 立体标题卡（蓝阶实验室 title-01…20）：默认文案和每款自己的参数。
 */
import type { AdPreset } from '@kb/project-schema'
import { P } from './motionLib/kit'
import { strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { GLYPH_OPTIONS } from './fxAdGlyphs'
import { commonParams, type Copy } from './fxAdScene'

type Def = { title: string; note?: string; kicker?: string; yaw?: number; pitch?: number; multi?: boolean; enter?: string }

export const TITLE_DEFS: Def[] = [
  { kicker: 'AI EXPLAINER', title: 'AI 的五层蛋糕', note: '从能源到应用，一层托起一层', multi: true },
  { kicker: 'NVIDIA GTC', title: 'AI 不只是一个模型', note: '它是一整套工业基础设施', multi: true, enter: 'slide' },
  { kicker: '第一章', title: '一次提问的背后', note: '电力、芯片、机房都在工作', multi: true, pitch: 12, enter: 'unfold' },
  { kicker: 'AI FACTORY', title: 'AI 工厂', pitch: 14, enter: 'zoom' },
  { title: '第一层 · 能源', note: '一切计算的起点', multi: true },
  { title: '回答一个问题，要动用多少东西？', note: '从发电厂一直到你的手机屏幕', enter: 'rise' },
  { title: '每个成功的应用，都在调用它下面的每一层。', note: '— 黄仁勋 · GTC', multi: true },
  { kicker: 'TOKEN', title: '词元', note: '模型读写文字的最小单位，一段话会先被切成许多词元' },
  { title: '基础设施', note: 'INFRASTRUCTURE', enter: 'unfold' },
  { title: '五层结构', multi: true, enter: 'rise' },
  { title: '五层，缺一不可', note: '任何一层卡住，上面都跑不起来', multi: true },
  { kicker: 'CHIPS', title: 'GPU 芯片', note: '成千上万个核心同时计算', multi: true },
  { kicker: '第二层', title: '芯片', note: '把电力变成算力' },
  { kicker: 'KEY', title: '算力正在变成新的基础设施', yaw: 30, enter: 'slide' },
  { title: '算力', note: '新一代的电力', multi: true, yaw: 20 },
  { title: '这一层最贵', note: '已投入数千亿美元，还需要数万亿' },
  { kicker: 'BLUEPRINT', title: '从图纸到 AI 工厂', note: '土地、电力、冷却、网络一起设计', enter: 'fade' },
  { kicker: 'LIVE', title: '模型正在推理', note: '每秒生成成千上万个词元' },
  { title: '应用层', note: '用户真正看见的那一层', multi: true, enter: 'zoom' },
  { kicker: 'LAYER 03', title: '基础设施', note: '机房、网络、冷却与调度' }
]

/** 每款用到哪几段字 */
const USES: Array<Array<'kicker' | 'note'>> = [
  ['kicker', 'note'], ['kicker', 'note'], ['kicker', 'note'], ['kicker'], ['note'],
  ['note'], ['note'], ['kicker', 'note'], ['note'], [],
  ['note'], ['kicker', 'note'], ['kicker', 'note'], ['kicker'], ['note'],
  ['note'], ['kicker', 'note'], ['kicker', 'note'], ['note'], ['kicker', 'note']
]

const NOTE_LABEL: Record<number, string> = { 6: '出处', 8: '英文', 7: '释义' }
const KICKER_LABEL: Record<number, string> = { 7: '英文 / 读音', 13: '左侧色块文字' }

export function titleCopy(v: MotionValues, i: number): Copy {
  const d = TITLE_DEFS[i]!
  const use = USES[i]!
  return {
    title: strParam(v, 'title', d.title),
    ...(use.includes('note') ? { note: strParam(v, 'note', d.note ?? '') } : {}),
    ...(use.includes('kicker') ? { kicker: strParam(v, 'kicker', d.kicker ?? '') } : {})
  }
}

export function titleParams(p: AdPreset): MotionParamDef[] {
  const i = p.index
  const d = TITLE_DEFS[i]!
  const use = USES[i]!
  const extra: MotionParamDef[] = []
  if (i === 4) extra.push(P.text('badge', '编号', '01'))
  if (i === 9) extra.push(P.text('items', '标签（用 | 分开，1–4 个）', '能源|芯片|模型|应用'))
  if (i === 10) extra.push(P.text('big', '大号数字', '5'), P.flag('countUp', '数字滚动出现', true))
  if (i === 11) extra.push(P.pick('glyph', '图解', 'gpu', GLYPH_OPTIONS))
  if (i === 15) extra.push(P.num('pointX', '指向点水平位置', 0.5, 0, 1, 0.01), P.num('pointY', '指向点垂直位置', 0.42, 0, 1, 0.01))
  if (i === 16) extra.push(P.num('cells', '底纹网格密度', 9, 3, 24, 1))
  if (i === 17) extra.push(P.num('scanSec', '扫光周期', 2.4, 0.6, 6, 0.1, '秒', 'anim'))
  if (i === 18) extra.push(P.num('cubes', '小方块数量', 3, 0, 4, 1))
  if (i === 19) extra.push(P.num('layerNo', '第几层', 3, 1, 6, 1), P.num('layerCount', '总层数', 5, 3, 6, 1))
  return [
    P.text('title', i === 6 ? '引语' : i === 7 ? '术语' : '标题', d.title),
    ...(use.includes('note') ? [P.text('note', NOTE_LABEL[i] ?? '说明', d.note ?? '')] : []),
    ...(use.includes('kicker') ? [P.text('kicker', KICKER_LABEL[i] ?? '眉题', d.kicker ?? '')] : []),
    ...extra,
    ...commonParams({ yaw: d.yaw ?? 24, pitch: d.pitch ?? 8, multi: d.multi === true, enter: d.enter })
  ]
}
