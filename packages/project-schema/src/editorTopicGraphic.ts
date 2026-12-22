export const TOPIC_GRAPHIC_KINDS = ['metric', 'bars', 'trend', 'share', 'waterfall', 'timeline', 'mechanism', 'evidence'] as const
export type TopicGraphicKind = typeof TOPIC_GRAPHIC_KINDS[number]

export const TOPIC_GRAPHIC_NAMES: Record<TopicGraphicKind, string> = {
  metric: '关键指标', bars: '数值对比', trend: '趋势折线', share: '构成占比',
  waterfall: '增减拆解', timeline: '时间轴', mechanism: '机制链', evidence: '证据卡'
}

export type TopicItem = { label: string; value?: number; detail?: string }
export type TopicGraphic = { kind: TopicGraphicKind; items: TopicItem[]; unit?: string; source?: string }
type Result = { graphic: TopicGraphic; error?: never } | { graphic?: never; error: string }

const LIMITS: Record<TopicGraphicKind, readonly [number, number]> = {
  metric: [1,3], bars: [2,7], trend: [2,8], share: [2,6],
  waterfall: [2,7], timeline: [2,6], mechanism: [2,6], evidence: [1,4]
}

export const TOPIC_GRAPHIC_NUMERIC: ReadonlySet<TopicGraphicKind> = new Set<TopicGraphicKind>(['metric','bars','trend','share','waterfall'])
const length = (s: string): number => Array.from(s).length
const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}
const read = (v: unknown): string => typeof v === 'string' ? v.trim() : ''

export function parseTopicGraphic(input: unknown): Result {
  const src = record(input)
  const kind = TOPIC_GRAPHIC_KINDS.find(x => src.kind === x)
  if (!kind) return { error: 'graphic.kind 可填 ' + TOPIC_GRAPHIC_KINDS.join(' / ') }
  const [min, max] = LIMITS[kind]
  if (!Array.isArray(src.items) || src.items.length < min || src.items.length > max)
    return { error: `graphic.items 应填 ${min === max ? min : min + '–' + max} 项` }
  if (src.unit !== undefined && (typeof src.unit !== 'string' || length(read(src.unit)) > 12))
    return { error: 'graphic.unit 应为 12 字符以内的单位' }
  if (src.source !== undefined && (typeof src.source !== 'string' || length(read(src.source)) > 76))
    return { error: 'graphic.source 应为 76 字符以内的来源或统计口径' }
  if (!TOPIC_GRAPHIC_NUMERIC.has(kind) && read(src.unit)) return { error: `${TOPIC_GRAPHIC_NAMES[kind]}无需填写数字单位` }
  const items: TopicItem[] = []
  for (const [index, item] of src.items.entries()) {
    const row = record(item)
    const label = read(row.label)
    const detail = read(row.detail)
    const field = `graphic.items 第 ${index+1} 项`
    if (!label || length(label)>24) return { error: field + '的 label 要填 1–24 字符' }
    if (row.detail !== undefined && (typeof row.detail !== 'string' || length(detail)>52)) return { error: field + '的 detail 最多 52 字符' }
    if (detail && TOPIC_GRAPHIC_NUMERIC.has(kind) && kind!=='metric') return { error: field + '请把图表说明填入 graphic.source' }
    const value = row.value
    if (TOPIC_GRAPHIC_NUMERIC.has(kind)) {
      if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value)>1e12)
        return { error: field + '的 value 要填有限数字，绝对值不超过 1 万亿' }
      if (kind==='share' && value<0) return { error: '构成占比不得使用负数' }
      items.push({ label, value, ...(detail ? { detail } : {}) })
    } else {
      if (value !== undefined) return { error: field + '请把日期、阶段或原话写在 label / detail 中' }
      if (kind==='evidence' && !detail) return { error: field + '请补上证据、判断依据或上下文 detail' }
      items.push({ label, ...(detail ? { detail } : {}) })
    }
  }
  const unit=read(src.unit)
  const source=read(src.source)
  if (kind==='share' && !items.some(x=>x.value!>0)) return { error: '构成数据合计须大于零' }
  if (kind==='share' && (unit==='%' || unit==='％')) {
    const total=items.reduce((s,x)=>s+x.value!,0)
    if (Math.abs(total-100)>.25) return { error:'以 % 为单位时各项应合计为 100%，缺少的份额请单列' }
  }
  return { graphic: { kind, items, ...(unit?{unit}:{}), ...(source?{source}:{}) } }
}
