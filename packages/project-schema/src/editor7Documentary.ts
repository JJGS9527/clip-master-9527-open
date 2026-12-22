/** Public parts and chapter roles for Editor 7 style 20. */
export const E7_DOCUMENTARY_PARTS = [
  { key: 'hook', name: '档案开场 · 前景揭题', alt: true, copy: '为何值得再看|档案开场' },
  { key: 'track', name: '横移拼贴 · 主体与景层', alt: true, copy: '同一地点|不同视角' },
  { key: 'dossier', name: '证据纸页 · 局部手绘圈', alt: false, copy: '证据一|局部放大' },
  { key: 'contact', name: '胶片档案 · 两张照片接力', alt: true, copy: '原始画面|局部线索' },
  { key: 'proof', name: '证物台 · 年份和标牌先后出场', alt: false, copy: '样本 A|同一机位' },
  { key: 'chart', name: '纸面曲线 · 数据逐点揭示', alt: false, copy: '测量示意|示例数据' },
  { key: 'type', name: '断句标题 · 关键词逐行推进', alt: false, copy: '看见|然后|验证' },
  { key: 'scan', name: '地表下剖面 · 扫描轨迹', alt: true, copy: '外部|内部结构' },
  { key: 'portal', name: '内景推镜 · 门框掠过', alt: false, copy: '镜头进入内部' }
] as const
export const E7_DOCUMENTARY_REMAKE_PARTS = [
  { key: 'road-flip', name: '汽车 · 纸面翻车与街景揭示', alt: true, third: false, copy: '从纸面出发|汽车档案' },
  { key: 'desk-props', name: '汽车 · 道具、纸证据与手绘圈', alt: true, third: true, copy: '零件档案|局部记号' },
  { key: 'price-show', name: '商品 · 橱窗、金台与绿底价签', alt: true, third: false, copy: '2019|$5,800|经典款' },
  { key: 'price-chart', name: '商品 · 桌面图表与后置结论', alt: false, third: false, copy: '价格变化|原片起止标价|同款对照' },
  { key: 'price-tick', name: '商品 · 红游标跳格', alt: true, third: false, copy: '价格刻度|阶段推进' },
  { key: 'stone-wipe', name: '探索 · 近处石墙完全遮挡换景', alt: true, third: true, copy: '走到门前|地表线索' },
  { key: 'ground-drop', name: '探索 · 地面下落与扫描穿透', alt: true, third: false, copy: '从天空|看向内部' },
  { key: 'room-reveal', name: '探索 · 内腔退入多层门洞', alt: true, third: false, copy: '看见|内部|通道' }
] as const
export type E7DocRemakePart = typeof E7_DOCUMENTARY_REMAKE_PARTS[number]
export const E7_DOCUMENTARY_ALL_PARTS = [...E7_DOCUMENTARY_PARTS, ...E7_DOCUMENTARY_REMAKE_PARTS] as const
export type E7DocPart = typeof E7_DOCUMENTARY_ALL_PARTS[number]
export type E7DocKey = E7DocPart['key']
export const e7DocEffectId = (key: E7DocKey): string => 'fx-eb7doc-' + key

export type E7DocPoint = { label: string; value: number }
export function parseE7DocSeries(text: string): E7DocPoint[] {
  const pieces = text.split('|')
  if (pieces.length < 2 || pieces.length > 7) return []
  const points: E7DocPoint[] = []
  for (const piece of pieces) {
    const match = /^\s*([^:：]{1,18})\s*[:：]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(piece)
    if (!match || !match[1]!.trim()) return []
    const value = Number(match[2])
    if (!Number.isFinite(value) || Math.abs(value) > 1e9) return []
    points.push({ label: match[1]!.trim(), value })
  }
  return points
}
